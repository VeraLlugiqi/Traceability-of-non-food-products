// Browser/API integration with deterministic chain and IPFS fixtures; no real wallet is used.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright-core";

const backendRequire = createRequire(
  new URL("../../backend/package.json", import.meta.url),
);
const unregister = backendRequire("tsx/cjs/api").register();
const { createApp } = backendRequire("./src/app.ts");
const { TraceabilityService } = backendRequire("./src/service.ts");
const { ReportService } = backendRequire("./src/reports.ts");
const { ApiError } = backendRequire("./src/errors.ts");
const root = fileURLToPath(new URL("../", import.meta.url));
const wallets = [1, 2, 3, 4].map((n) => "0x" + String(n).padStart(40, "0"));
const cidA = "b" + "a".repeat(58),
  cidB = "b" + "b".repeat(58);
const pdfA = Buffer.from("%PDF-1.4\nFixture report A\n%%EOF");
const pdfB = Buffer.from("%PDF-1.4\nFixture report B\n%%EOF");
let reportRef = cidA,
  collision = false,
  unavailable = false;
const batch = (id) => ({
  batchId: id,
  model: id === "BATCH-A" ? "Alpha Laptop" : "Beta Laptop",
  quantity: 1n,
  manufacturedAt: 1700000000n,
  createdAt: 1700000100n,
  manufacturer: wallets[0],
  custodian: id === "BATCH-A" ? wallets[3] : wallets[0],
  status: id === "BATCH-A" ? 2 : 1,
  stage: id === "BATCH-A" ? 2 : 0,
  exists: true,
});
function check(id) {
  if (unavailable) throw new ApiError(503, "Blockchain network is unavailable");
  if (!["BATCH-A", "BATCH-B"].includes(id))
    throw new ApiError(404, "Batch not found", { batchId: id });
}
const gateway = {
  async getBatchIdBySerial(serial) {
    if (unavailable)
      throw new ApiError(503, "Blockchain network is unavailable");
    if (serial === "SERIAL-A") return "BATCH-A";
    if (collision && serial === "BATCH-A") return "BATCH-B";
    throw new ApiError(404, "Serial number not found", {
      serialNumber: serial,
    });
  },
  async getBatch(id) {
    check(id);
    return batch(id);
  },
  async getSerials(id) {
    check(id);
    return [id === "BATCH-A" ? "SERIAL-A" : collision ? "BATCH-A" : "SERIAL-B"];
  },
  async getInspections(id) {
    check(id);
    return id === "BATCH-A"
      ? [
          {
            inspector: wallets[1],
            passed: true,
            reportRef: "ipfs://" + reportRef,
            inspectedAt: 1700000200n,
          },
        ]
      : [];
  },
  async getTransfers(id) {
    check(id);
    return id === "BATCH-A"
      ? [
          {
            id: 1n,
            from: wallets[0],
            to: wallets[2],
            status: 2,
            initiatedAt: 1700000300n,
            acceptedAt: 1700000400n,
          },
          {
            id: 2n,
            from: wallets[2],
            to: wallets[3],
            status: 2,
            initiatedAt: 1700000500n,
            acceptedAt: 1700000600n,
          },
        ]
      : [];
  },
  async getOrganization(address) {
    const index = wallets.indexOf(address);
    return {
      name: [
        "Test Manufacturer",
        "Test Inspector",
        "Test Distributor",
        "Test Retailer",
      ][index],
      role: index + 1,
      active: true,
    };
  },
};
const service = new TraceabilityService(gateway);
const reports = new ReportService(
  {
    async add() {
      return cidA;
    },
    async cat(cid) {
      return cid === cidA ? pdfA : pdfB;
    },
  },
  service,
  10485760,
);
let api, vite, browser, page;
try {
  api = createApp(service, reports).listen(13002, "127.0.0.1");
  await new Promise((resolve, reject) => {
    api.once("listening", resolve);
    api.once("error", reject);
  });
  vite = await createServer({
    root,
    configFile: root + "vite.config.ts",
    server: {
      host: "127.0.0.1",
      port: 15174,
      strictPort: true,
      proxy: {
        "/api": { target: "http://127.0.0.1:13002", changeOrigin: true },
      },
    },
  });
  await vite.listen();
  const executablePath =
    process.env.BROWSER_EXECUTABLE ||
    [
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/google-chrome",
    ].find((file) => existsSync(file));
  if (!executablePath)
    throw new Error("Set BROWSER_EXECUTABLE to an installed Chromium browser.");
  browser = await chromium.launch({ executablePath, headless: true });
  page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.walletReads = 0;
    Object.defineProperty(window, "ethereum", {
      get() {
        window.walletReads++;
        throw new Error("Public verification must not access the wallet.");
      },
    });
  });
  const origin = "http://127.0.0.1:15174";
  await page.goto(origin + "/verify/serials/SERIAL-A");
  await page.getByRole("heading", { name: "SERIAL-A", exact: true }).waitFor();
  await page.getByText("Passed inspection", { exact: true }).waitFor();
  const pdfLink = await page
    .getByRole("link", { name: "Open inspection report (PDF)" })
    .getAttribute("href");
  assert.equal(pdfLink, "/api/reports/" + cidA);
  await page
    .getByLabel("Certificate PDF")
    .setInputFiles({
      name: "fixture.pdf",
      mimeType: "application/pdf",
      buffer: pdfA,
    });
  await page
    .getByText("Match: this file is identical to the stored certificate.", {
      exact: true,
    })
    .waitFor();
  await page
    .getByLabel("Certificate PDF")
    .setInputFiles({
      name: "changed.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.concat([pdfA, Buffer.from("changed")]),
    });
  await page
    .getByText("No match: this file differs from the stored certificate.", {
      exact: true,
    })
    .waitFor();
  await page.getByLabel("Search by").selectOption("batch");
  await page.getByLabel("Serial number or batch ID").fill("BATCH-B");
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await page.getByRole("heading", { name: "BATCH-B", exact: true }).waitFor();
  await page.getByText("Not inspected yet", { exact: true }).waitFor();
  await page.goBack();
  await page.getByRole("heading", { name: "SERIAL-A", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/verify/serials/SERIAL-A");
  assert.equal(await page.getByLabel("Search by").inputValue(), "serial");
  await page.goForward();
  await page.getByRole("heading", { name: "BATCH-B", exact: true }).waitFor();
  assert.equal(await page.getByLabel("Search by").inputValue(), "batch");

  await page.goto(origin + "/verify/batches/BATCH-A");
  await page.getByRole("heading", { name: "BATCH-A", exact: true }).waitFor();
  const latestUrl = "/api/batches/BATCH-A/report";
  const first = await page.evaluate(
    async (url) => await (await fetch(url)).text(),
    latestUrl,
  );
  assert.equal(first, pdfA.toString());
  reportRef = cidB;
  const second = await page.evaluate(async (url) => {
    const r = await fetch(url);
    return { text: await r.text(), cache: r.headers.get("cache-control") };
  }, latestUrl);
  assert.equal(second.text, pdfB.toString());
  assert.equal(second.cache, "no-store");
  const original = await page.evaluate(async (url) => {
    const r = await fetch(url);
    return { text: await r.text(), cache: r.headers.get("cache-control") };
  }, "/api/reports/" + cidA);
  assert.equal(original.text, pdfA.toString());
  assert.equal(original.cache, "public, max-age=31536000, immutable");
  await page
    .getByLabel("Certificate PDF")
    .setInputFiles({
      name: "latest.pdf",
      mimeType: "application/pdf",
      buffer: pdfB,
    });
  await page
    .getByText("Match: this file is identical to the stored certificate.", {
      exact: true,
    })
    .waitFor();
  reportRef = cidA;

  collision = true;
  const verification = await vite.ssrLoadModule("/src/verification.ts");
  const batchUrl = verification.verifyUrl("BATCH-A", origin, "batch");
  const serialUrl = verification.verifyUrl("BATCH-A", origin, "serial");
  assert.notEqual(batchUrl, serialUrl);
  await page.goto(batchUrl);
  await page.getByText("Alpha Laptop", { exact: true }).waitFor();
  await page.goto(serialUrl);
  await page.getByText("Beta Laptop", { exact: true }).waitFor();
  await page.goto(origin + "/verify/BATCH-A");
  await page
    .getByRole("alert")
    .filter({ hasText: "Choose Serial number or Batch ID" })
    .waitFor();
  await page.getByLabel("Search by").selectOption("batch");
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await page.getByText("Alpha Laptop", { exact: true }).waitFor();
  collision = false;

  await page.goto(origin + "/verify/MISSING");
  await page
    .getByRole("alert")
    .filter({ hasText: "No product matches" })
    .waitFor();
  unavailable = true;
  await page.goto(origin + "/verify/serials/SERIAL-A");
  await page
    .getByRole("alert")
    .filter({ hasText: "blockchain network is unavailable" })
    .waitFor();
  unavailable = false;
  await page.goto(origin + "/verify/serials/SERIAL-A");
  await page.getByRole("heading", { name: "SERIAL-A", exact: true }).waitFor();
  mkdirSync(root + "test-results", { recursive: true });
  await page.screenshot({
    path: root + "test-results/public-verification-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.screenshot({
    path: root + "test-results/public-verification-mobile.png",
    fullPage: true,
  });
  assert.equal(await page.evaluate(() => window.walletReads), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: public serial/batch routes, overlapping identifiers, Back/Forward, report refresh and CID caching, PDF match/mismatch, service errors, no-wallet access, and mobile layout.",
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await vite?.close();
  if (api?.listening) await new Promise((resolve) => api.close(resolve));
  unregister();
}
