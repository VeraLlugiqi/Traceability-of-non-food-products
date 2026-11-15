import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError } from "../src/errors";
import { createIpfsGateway, isCid, KuboGateway, PinataGateway, type FetchFn } from "../src/ipfs";
import { fakeCid, pdfBytes } from "./support";

const cid = fakeCid(pdfBytes);

interface Call {
  url: string;
  init: RequestInit;
}

function stubFetch(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchFn: FetchFn = async (input, init) => {
    const call = { url: String(input), init: init ?? {} };
    calls.push(call);
    return respond(call);
  };
  return { calls, fetchFn };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, "expected an ApiError");
    return error;
  }
  assert.fail("expected the promise to reject");
}

describe("KuboGateway", () => {
  it("adds a pinned file through the RPC API and returns the CID", async () => {
    const { calls, fetchFn } = stubFetch(() => json({ Hash: cid, Name: "r.pdf", Size: "10" }));
    const result = await new KuboGateway("http://kubo:5001", fetchFn).add(pdfBytes, "r.pdf");

    assert.equal(result, cid);
    assert.equal(calls[0].url, "http://kubo:5001/api/v0/add?pin=true&cid-version=1");
    assert.equal(calls[0].init.method, "POST");
    assert.ok(calls[0].init.body instanceof FormData);
  });

  it("reads a file by CID", async () => {
    const { calls, fetchFn } = stubFetch(() => new Response(pdfBytes));
    const data = await new KuboGateway("http://kubo:5001", fetchFn).cat(cid);

    assert.deepEqual(data, pdfBytes);
    assert.equal(calls[0].url, `http://kubo:5001/api/v0/cat?arg=${cid}`);
    assert.equal(calls[0].init.method, "POST");
  });

  it("maps connection failures to 503 and provider errors to 502", async () => {
    const down = new KuboGateway("http://kubo:5001", async () => {
      throw new TypeError("fetch failed");
    });
    assert.equal((await rejection(down.add(pdfBytes, "r.pdf"))).status, 503);

    const broken = stubFetch(() => new Response("boom", { status: 500 }));
    assert.equal((await rejection(new KuboGateway("http://kubo:5001", broken.fetchFn).cat(cid))).status, 502);
  });

  it("maps a timeout to 504 and a missing CID to 404", async () => {
    const slow = new KuboGateway("http://kubo:5001", async () => {
      throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
    });
    assert.equal((await rejection(slow.cat(cid))).status, 504);

    const missing = stubFetch(() => new Response("not found", { status: 404 }));
    assert.equal((await rejection(new KuboGateway("http://kubo:5001", missing.fetchFn).cat(cid))).status, 404);
  });

  it("rejects a malformed add response", async () => {
    const { fetchFn } = stubFetch(() => json({ Hash: "not-a-cid" }));
    const error = await rejection(new KuboGateway("http://kubo:5001", fetchFn).add(pdfBytes, "r.pdf"));
    assert.equal(error.status, 502);
  });
});

describe("PinataGateway", () => {
  it("pins with a bearer token and returns the CID", async () => {
    const { calls, fetchFn } = stubFetch(() => json({ IpfsHash: cid }));
    const gateway = new PinataGateway("test-jwt", "https://gw.example", fetchFn, "https://api.example");

    assert.equal(await gateway.add(pdfBytes, "r.pdf"), cid);
    assert.equal(calls[0].url, "https://api.example/pinning/pinFileToIPFS");
    assert.deepEqual(calls[0].init.headers, { Authorization: "Bearer test-jwt" });
  });

  it("reads through the configured gateway", async () => {
    const { calls, fetchFn } = stubFetch(() => new Response(pdfBytes));
    const gateway = new PinataGateway("test-jwt", "https://gw.example", fetchFn);

    assert.deepEqual(await gateway.cat(cid), pdfBytes);
    assert.equal(calls[0].url, `https://gw.example/ipfs/${cid}`);
    assert.equal(calls[0].init.method, "GET");
  });

  it("maps an authentication failure to 502", async () => {
    const { fetchFn } = stubFetch(() => json({ error: "unauthorized" }, 401));
    const gateway = new PinataGateway("bad", "https://gw.example", fetchFn);
    assert.equal((await rejection(gateway.add(pdfBytes, "r.pdf"))).status, 502);
  });
});

describe("createIpfsGateway and isCid", () => {
  const base = { kuboApiUrl: "http://k", pinataJwt: "j", pinataGatewayUrl: "http://g", maxReportBytes: 1 };

  it("selects the adapter from the configured provider", () => {
    assert.ok(createIpfsGateway({ ...base, provider: "kubo" }) instanceof KuboGateway);
    assert.ok(createIpfsGateway({ ...base, provider: "pinata" }) instanceof PinataGateway);
  });

  it("recognizes CIDv0 and CIDv1 and rejects everything else", () => {
    assert.ok(isCid("QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG"));
    assert.ok(isCid(cid));
    assert.equal(isCid("ipfs://" + cid), false);
    assert.equal(isCid("../etc/passwd"), false);
    assert.equal(isCid(""), false);
  });
});
