import { describe, expect, it, vi } from "vitest";
import {
  checkDocument,
  parseVerifyPath,
  publicBaseUrl,
  reportUrl,
  verifyProduct,
  verifyUrl,
} from "../src/verification";
import {
  certificate,
  fixtureFetch,
  json,
  reportRef,
} from "./verification-fixtures";

describe("public verification routes", () => {
  it("encodes identifiers and distinguishes batch and serial QR targets", () => {
    const id = "LAP /+#é";
    for (const kind of ["serial", "batch", "auto"] as const) {
      const url = verifyUrl(id, "https://trace.example/", kind);
      const route = parseVerifyPath(new URL(url).pathname);
      expect(route).toEqual({ identifier: id, kind });
    }
    expect(verifyUrl("SHARED", "https://trace.example", "batch")).not.toBe(
      verifyUrl("SHARED", "https://trace.example", "serial"),
    );
  });
  it("supports empty and existing generic URLs and handles malformed encoding", () => {
    expect(parseVerifyPath("/verify")).toEqual({
      identifier: null,
      kind: "auto",
    });
    expect(parseVerifyPath("/verify/LAP-1")).toEqual({
      identifier: "LAP-1",
      kind: "auto",
    });
    expect(parseVerifyPath("/verify/batches/")).toEqual({
      identifier: null,
      kind: "batch",
    });
    expect(parseVerifyPath("/verify/serials/%E0%A4%A")).toEqual({
      identifier: null,
      kind: "serial",
    });
    expect(parseVerifyPath("/organization")).toBeNull();
    expect(
      publicBaseUrl(
        { VITE_PUBLIC_BASE_URL: " https://trace.example/// " },
        "http://localhost",
      ),
    ).toBe("https://trace.example");
  });
});

describe("identifier selection", () => {
  it("resolves serial and batch searches without requiring a wallet", async () => {
    expect((await verifyProduct(" SERIAL-A ", fixtureFetch)).batchId).toBe(
      "BATCH-A",
    );
    expect(
      (await verifyProduct("BATCH-A", fixtureFetch)).serialNumber,
    ).toBeNull();
  });
  it("requires a type when an identifier belongs to two different batches", async () => {
    await expect(verifyProduct("SHARED", fixtureFetch)).rejects.toThrow(
      "Choose Serial number or Batch ID",
    );
    const batchFetch = vi.fn(fixtureFetch);
    expect((await verifyProduct("SHARED", batchFetch, "batch")).batchId).toBe(
      "SHARED",
    );
    expect(
      batchFetch.mock.calls.some(([url]) =>
        String(url).startsWith("/api/serials/"),
      ),
    ).toBe(false);
    const serialFetch = vi.fn(fixtureFetch);
    expect((await verifyProduct("SHARED", serialFetch, "serial")).batchId).toBe(
      "BATCH-B",
    );
    expect(
      serialFetch.mock.calls.some(
        ([url]) => String(url) === "/api/batches/SHARED",
      ),
    ).toBe(false);
  });
  it("does not fall back to another type for a typed URL", async () => {
    await expect(
      verifyProduct("SERIAL-A", fixtureFetch, "batch"),
    ).rejects.toThrow("No product matches");
    await expect(
      verifyProduct("BATCH-A", fixtureFetch, "serial"),
    ).rejects.toThrow("No product matches");
  });
  it("distinguishes missing records, unavailable services and an invalid API route", async () => {
    await expect(verifyProduct("MISSING", fixtureFetch)).rejects.toThrow(
      "No product matches",
    );
    await expect(verifyProduct("", fixtureFetch)).rejects.toThrow(
      "Enter a serial number",
    );
    await expect(
      verifyProduct("A", async () => json({ error: "down" }, 503)),
    ).rejects.toThrow("blockchain network is unavailable");
    await expect(
      verifyProduct("A", async () => json({ error: "Not found" }, 404)),
    ).rejects.toThrow("service had a problem (404)");
    await expect(
      verifyProduct("A", async () => {
        throw new Error("network");
      }),
    ).rejects.toThrow("could not be reached");
  });
});

describe("inspection documents", () => {
  it("links the displayed inspection to its immutable CID", () => {
    expect(reportUrl("BATCH-A", reportRef)).toBe(
      "/api/reports/" + reportRef.slice(7),
    );
    expect(reportUrl("BATCH/A")).toBe("/api/batches/BATCH%2FA/report");
  });
  it("compares matching and altered copies against a fresh latest report", async () => {
    const fetchFn = vi.fn(fixtureFetch);
    expect(
      (await checkDocument(new Blob([certificate]), "BATCH-A", fetchFn)).match,
    ).toBe(true);
    expect(fetchFn).toHaveBeenCalledWith("/api/batches/BATCH-A/report", {
      cache: "no-store",
    });
    expect(
      (
        await checkDocument(
          new Blob([certificate, "altered"]),
          "BATCH-A",
          fetchFn,
        )
      ).match,
    ).toBe(false);
  });
});
