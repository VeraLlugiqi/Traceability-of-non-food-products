// Browser integration against real local contracts and the real backend.
// The wallet bridge is simulated; --real-ipfs uses Kubo instead of a simulated upload.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { ContractFactory, JsonRpcProvider, getAddress } from "ethers";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const frontend = fileURLToPath(new URL("../", import.meta.url));
const root = path.dirname(frontend.replace(/[\\/]$/, ""));
const rpcUrl = "http://127.0.0.1:18545";
const processes = [];
const realIpfs = process.argv.includes("--real-ipfs");
const kuboApiUrl = process.env.SMOKE_KUBO_API_URL || "http://127.0.0.1:5001";
const reportPdf = Buffer.from("%PDF-1.4\nTest report\n%%EOF");
let server, browser, page;
const provider = new JsonRpcProvider(rpcUrl);
function start(args, cwd, env = {}) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    windowsHide: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  child.errorOutput = "";
  child.stderr.on("data", (data) => {
    child.errorOutput = (child.errorOutput + data).slice(-4000);
  });
  processes.push(child);
  return child;
}
async function ready(url, child) {
  for (let i = 0; i < 100; i++) {
    if (child?.exitCode !== null && child?.exitCode !== undefined)
      throw new Error("Service exited: " + child.errorOutput);
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {}
    await delay(200);
  }
  throw new Error("Service did not start: " + url);
}
function artifact(name) {
  return JSON.parse(
    readFileSync(
      path.join(
        root,
        "smart-contracts/artifacts/contracts",
        name + ".sol",
        name + ".json",
      ),
      "utf8",
    ),
  );
}
try {
  if (realIpfs) {
    const response = await fetch(kuboApiUrl + "/api/v0/version", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.ok, true, "Start Kubo before running test:e2e");
  }
  const edge =
    process.env.BROWSER_EXECUTABLE ||
    [
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/google-chrome",
    ].find((file) => existsSync(file));
  if (!edge)
    throw new Error("Set BROWSER_EXECUTABLE to an installed Chromium browser.");
  // Do not attach to an existing development chain or reset someone else's data.
  try {
    await fetch(rpcUrl);
    throw new Error(
      "Port 18545 is already in use. Stop that service before this isolated test.",
    );
  } catch (error) {
    if (error.message.includes("already in use")) throw error;
  }
  const chain = start(
    [
      "node_modules/hardhat/internal/cli/cli.js",
      "node",
      "--hostname",
      "127.0.0.1",
      "--port",
      "18545",
    ],
    path.join(root, "smart-contracts"),
  );
  await ready(rpcUrl, chain);
  const accounts = (await provider.send("eth_accounts", [])).map(getAddress);
  const admin = await provider.getSigner(accounts[0]);
  const registryArtifact = artifact("ParticipantRegistry"),
    traceArtifact = artifact("ProductTraceability");
  const registry = await new ContractFactory(
    registryArtifact.abi,
    registryArtifact.bytecode,
    admin,
  ).deploy(admin.address);
  await registry.waitForDeployment();
  const traceability = await new ContractFactory(
    traceArtifact.abi,
    traceArtifact.bytecode,
    admin,
  ).deploy(await registry.getAddress());
  await traceability.waitForDeployment();
  const backend = start(
    ["--require", "./node_modules/tsx/dist/cjs/index.cjs", "src/index.ts"],
    path.join(root, "backend"),
    {
      PORT: "13001",
      RPC_URL: rpcUrl,
      PARTICIPANT_REGISTRY_ADDRESS: await registry.getAddress(),
      PRODUCT_TRACEABILITY_ADDRESS: await traceability.getAddress(),
      IPFS_PROVIDER: "kubo",
      KUBO_API_URL: kuboApiUrl,
    },
  );
  await ready("http://127.0.0.1:13001/api/batches/MISSING", backend);
  Object.assign(process.env, {
    VITE_CHAIN_ID: "31337",
    VITE_CHAIN_NAME: "Hardhat Local",
    VITE_PUBLIC_BASE_URL: "http://127.0.0.1:15173",
    VITE_PARTICIPANT_REGISTRY_ADDRESS: await registry.getAddress(),
    VITE_PRODUCT_TRACEABILITY_ADDRESS: await traceability.getAddress(),
  });
  server = await createServer({
    root: frontend,
    configFile: path.join(frontend, "vite.config.ts"),
    server: {
      host: "127.0.0.1",
      port: 15173,
      strictPort: true,
      proxy: {
        "/api": { target: "http://127.0.0.1:13001", changeOrigin: true },
      },
    },
  });
  await server.listen();
  browser = await chromium.launch({ executablePath: edge, headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15_000);
  const browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  await page.exposeFunction("testRpc", ({ method, params }) =>
    provider.send(method, params || []),
  );
  await page.addInitScript(
    ({ accounts }) => {
      let selected = null,
        chainId = "0x7a69",
        rejectNext = false;
      const listeners = new Map();
      window.ethereum = {
        async request({ method, params }) {
          if (method === "eth_accounts") return selected ? [selected] : [];
          if (method === "eth_requestAccounts") {
            selected ||= accounts[0];
            return [selected];
          }
          if (method === "eth_chainId") return chainId;
          if (method === "eth_sendTransaction" && rejectNext) {
            rejectNext = false;
            throw Object.assign(new Error("User rejected transaction"), {
              code: 4001,
            });
          }
          return window.testRpc({ method, params });
        },
        on(event, listener) {
          if (!listeners.has(event)) listeners.set(event, new Set());
          listeners.get(event).add(listener);
        },
        removeListener(event, listener) {
          listeners.get(event)?.delete(listener);
        },
      };
      window.setTestAccount = (index) => {
        selected = index === null ? null : accounts[index];
        for (const listener of listeners.get("accountsChanged") || [])
          listener(selected ? [selected] : []);
      };
      window.setTestChain = (value) => {
        chainId = value;
        for (const listener of listeners.get("chainChanged") || [])
          listener(value);
      };
      window.rejectTestTransaction = () => {
        rejectNext = true;
      };
    },
    { accounts },
  );
  const cid = "b" + "a".repeat(58);
  if (!realIpfs)
    await page.route("**/api/reports?*", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ cid, reportRef: "ipfs://" + cid }),
      }),
    );
  await page.goto("http://127.0.0.1:15173");
  await page
    .getByRole("heading", { name: "Your organization starts here." })
    .waitFor();
  mkdirSync(path.join(frontend, "test-results"), { recursive: true });
  await page.screenshot({
    path: path.join(frontend, "test-results/connect-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Connect MetaMask" }).first().click();
  await page.getByRole("heading", { name: "Registry administrator" }).waitFor();
  console.log("Wallet connected; registering organizations.");
  const confirmed = () =>
    page
      .getByRole("status")
      .filter({ hasText: "Transaction confirmed." })
      .waitFor();
  for (const [index, name] of [
    [1, "Demo Manufacturer"],
    [2, "Demo Inspector"],
    [3, "Demo Distributor"],
    [4, "Demo Retailer"],
  ]) {
    await page.getByLabel("Organization name", { exact: true }).fill(name);
    await page
      .getByLabel("Wallet address", { exact: true })
      .fill(accounts[index]);
    await page.getByLabel("Organization role").selectOption(String(index));
    await page
      .getByRole("button", { name: "Register organization", exact: true })
      .click();
    await confirmed();
    assert.equal((await registry.getOrganization(accounts[index])).name, name);
  }
  async function switchAccount(index, name) {
    await page.evaluate((index) => window.setTestAccount(index), index);
    await page.getByRole("heading", { name, exact: true }).waitFor();
  }
  async function openBatch() {
    await page.getByLabel("Batch ID", { exact: true }).fill("DAPP-SMOKE");
    await page.getByRole("button", { name: "Open batch", exact: true }).click();
    await page
      .getByRole("heading", { name: "DAPP-SMOKE", exact: true })
      .waitFor();
  }
  await switchAccount(1, "Demo Manufacturer");
  console.log("Organizations registered; creating batch.");
  await page
    .locator("summary")
    .filter({ hasText: "Create a laptop batch" })
    .click();
  await page.getByLabel("New batch ID", { exact: true }).fill("DAPP-SMOKE");
  await page.getByLabel("Laptop model", { exact: true }).fill("ThinkPad T14");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await page.getByLabel("Manufacturing date (UTC)").fill("2026-01-01");
  await page
    .getByLabel("Serial numbers", { exact: true })
    .fill("DAPP-SN-1\nDAPP-SN-2");
  await page.evaluate(() => window.rejectTestTransaction());
  await page.getByRole("button", { name: "Create batch", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Transaction rejected" })
    .waitFor();
  await page.getByRole("button", { name: "Create batch", exact: true }).click();
  await confirmed();
  await page
    .getByRole("heading", { name: "DAPP-SMOKE", exact: true })
    .waitFor();
  await switchAccount(2, "Demo Inspector");
  console.log("Batch created; recording inspection.");
  await openBatch();
  await page.getByLabel("Inspection report (PDF)").setInputFiles({
    name: "inspection.pdf",
    mimeType: "application/pdf",
    buffer: reportPdf,
  });
  await page.getByRole("button", { name: "Upload PDF to IPFS" }).click();
  await page.waitForFunction(() =>
    document
      .querySelector('input[placeholder="ipfs://CID"]')
      ?.value.startsWith("ipfs://"),
  );
  await page
    .getByRole("button", { name: "Record inspection", exact: true })
    .click();
  await confirmed();
  assert.equal((await traceability.getBatch("DAPP-SMOKE")).status, 2n);
  assert.equal(
    await page
      .getByRole("button", { name: "Initiate transfer", exact: true })
      .count(),
    0,
  );
  await switchAccount(1, "Demo Manufacturer");
  console.log("Inspection recorded; testing custody handoffs.");
  await openBatch();
  await page.getByLabel("Recipient wallet address").fill(accounts[3]);
  await page
    .getByRole("button", { name: "Initiate transfer", exact: true })
    .click();
  await confirmed();
  assert.equal(
    (await traceability.getBatch("DAPP-SMOKE")).custodian,
    accounts[1],
  );
  await switchAccount(3, "Demo Distributor");
  await openBatch();
  await page.getByRole("button", { name: "Accept custody transfer" }).click();
  await confirmed();
  assert.equal(
    (await traceability.getBatch("DAPP-SMOKE")).custodian,
    accounts[3],
  );
  await page.getByLabel("Recipient wallet address").fill(accounts[4]);
  await page
    .getByRole("button", { name: "Initiate transfer", exact: true })
    .click();
  await confirmed();
  await switchAccount(4, "Demo Retailer");
  await openBatch();
  await page.getByRole("button", { name: "Accept custody transfer" }).click();
  await confirmed();
  assert.equal((await traceability.getBatch("DAPP-SMOKE")).stage, 2n);
  await page
    .getByRole("heading", { name: "At the final supply chain stage" })
    .waitFor();
  await page.screenshot({
    path: path.join(frontend, "test-results/retailer-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(frontend, "test-results/retailer-mobile.png"),
    fullPage: true,
  });
  if (realIpfs) {
    const publicContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await publicContext.addInitScript(() => {
      Object.defineProperty(window, "ethereum", {
        get() {
          throw new Error("Public verification accessed a wallet");
        },
      });
    });
    const publicPage = await publicContext.newPage();
    publicPage.on("pageerror", (error) => browserErrors.push(error.message));
    const origin = "http://127.0.0.1:15173";
    const qrUrls = await page.locator(".qr-url").allTextContents();
    assert(qrUrls.includes(origin + "/verify/batches/DAPP-SMOKE"));
    assert(qrUrls.includes(origin + "/verify/serials/DAPP-SN-1"));
    for (const [kind, identifier] of [
      ["batches", "DAPP-SMOKE"],
      ["serials", "DAPP-SN-1"],
    ]) {
      await publicPage.goto(`${origin}/verify/${kind}/${identifier}`);
      await publicPage
        .getByRole("heading", { name: identifier, exact: true })
        .waitFor();
      await publicPage
        .getByText("Passed inspection", { exact: true })
        .waitFor();
      await publicPage.getByText("Demo Retailer", { exact: true }).waitFor();
      assert.equal(
        await publicPage.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }
    const reportLink = await publicPage
      .getByRole("link", { name: "Open inspection report (PDF)" })
      .getAttribute("href");
    assert(reportLink.startsWith("/api/reports/"));
    const downloaded = await publicPage.request.get(origin + reportLink);
    assert.equal(downloaded.status(), 200);
    assert.match(downloaded.headers()["content-type"], /application\/pdf/);
    assert.deepEqual(await downloaded.body(), reportPdf);
    await publicPage.getByLabel("Certificate PDF").setInputFiles({
      name: "inspection.pdf",
      mimeType: "application/pdf",
      buffer: reportPdf,
    });
    await publicPage
      .getByText("Match: this file is identical to the stored certificate.", {
        exact: true,
      })
      .waitFor();
    await publicPage.getByLabel("Certificate PDF").setInputFiles({
      name: "changed.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.concat([reportPdf, Buffer.from("changed")]),
    });
    await publicPage
      .getByText("No match: this file differs from the stored certificate.", {
        exact: true,
      })
      .waitFor();
    await publicPage.screenshot({
      path: path.join(frontend, "test-results/public-real-mobile.png"),
      fullPage: true,
    });
    await publicContext.close();
    console.log(
      "PASS: real Kubo upload/download, on-chain inspection, typed public QR URLs, wallet-free serial/batch verification, PDF match/mismatch, and mobile layout.",
    );
  }
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    false,
    "Mobile layout must not overflow horizontally",
  );
  await page.evaluate(() => window.setTestChain("0x1"));
  await page
    .getByRole("alert")
    .filter({ hasText: "Select Hardhat Local" })
    .waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Accept custody transfer" }).count(),
    0,
  );
  await page.evaluate(() => window.setTestChain("0x7a69"));
  await page
    .getByRole("heading", { name: "Demo Retailer", exact: true })
    .waitFor();
  await switchAccount(0, "Registry administrator");
  await page
    .getByRole("button", { name: "Deactivate Demo Manufacturer", exact: true })
    .click();
  await confirmed();
  await switchAccount(1, "Demo Manufacturer");
  await page.getByText(/Your organization is inactive/).waitFor();
  assert.equal(
    await page.getByText("Create a laptop batch", { exact: true }).count(),
    0,
  );
  await page.evaluate(() => window.setTestAccount(5));
  await page.getByText(/This wallet is not registered/).waitFor();
  await page.evaluate(() => window.setTestAccount(null));
  await page
    .getByRole("heading", { name: "Your organization starts here." })
    .waitFor();
  assert.deepEqual(browserErrors, []);
  console.log(
    "PASS: admin registration/deactivation, manufacturer creation, rejection recovery, inspector PDF/reference, both custody handoffs, account/network changes, inactive/unregistered wallets, and mobile layout.",
  );
} catch (error) {
  console.error(error);
  if (page && !page.isClosed()) {
    console.error(
      "Visible alerts:",
      await page
        .getByRole("alert")
        .allTextContents()
        .catch(() => []),
    );
    await page
      .screenshot({
        path: path.join(frontend, "test-results/failure.png"),
        fullPage: true,
      })
      .catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  provider.destroy();
  for (const child of processes.reverse()) child.kill();
}
