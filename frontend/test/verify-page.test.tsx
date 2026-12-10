// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VerifyPage } from "../src/VerifyPage";
import { QrCode } from "../src/QrCode";
import { verifyUrl } from "../src/verification";
import { fixtureFetch } from "./verification-fixtures";

beforeEach(() => {
  window.history.replaceState(null, "", "/verify");
  vi.stubGlobal("fetch", vi.fn(fixtureFetch));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function moveHistory(direction: "back" | "forward") {
  await act(async () => {
    const moved = new Promise<void>((resolve) =>
      window.addEventListener("popstate", () => resolve(), { once: true }),
    );
    window.history[direction]();
    await moved;
  });
}

describe("wallet-free product page", () => {
  it("keeps the search, type and displayed record synchronized through Back and Forward", async () => {
    window.history.replaceState(null, "", "/verify/serials/SERIAL-A");
    render(<VerifyPage initial="SERIAL-A" initialKind="serial" />);
    await screen.findByRole("heading", { name: "SERIAL-A" });
    await userEvent.selectOptions(screen.getByLabelText("Search by"), "batch");
    await userEvent.clear(screen.getByLabelText("Serial number or batch ID"));
    await userEvent.type(
      screen.getByLabelText("Serial number or batch ID"),
      "BATCH-B",
    );
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { name: "BATCH-B" });
    expect(window.location.pathname).toBe("/verify/batches/BATCH-B");
    await moveHistory("back");
    await screen.findByRole("heading", { name: "SERIAL-A" });
    expect(
      (screen.getByLabelText("Search by") as HTMLSelectElement).value,
    ).toBe("serial");
    expect(
      (screen.getByLabelText("Serial number or batch ID") as HTMLInputElement)
        .value,
    ).toBe("SERIAL-A");
    await moveHistory("forward");
    await screen.findByRole("heading", { name: "BATCH-B" });
    expect(
      (screen.getByLabelText("Search by") as HTMLSelectElement).value,
    ).toBe("batch");
  });
  it("clears the result when Back returns to the empty search page", async () => {
    render(<VerifyPage initial={null} />);
    await userEvent.type(
      screen.getByLabelText("Serial number or batch ID"),
      "SERIAL-A",
    );
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { name: "SERIAL-A" });
    await moveHistory("back");
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Verification result" }),
      ).toBeNull(),
    );
    expect(
      (screen.getByLabelText("Serial number or batch ID") as HTMLInputElement)
        .value,
    ).toBe("");
  });
  it("refreshes a repeated search without adding duplicate browser history entries", async () => {
    render(<VerifyPage initial={null} />);
    await userEvent.type(
      screen.getByLabelText("Serial number or batch ID"),
      "SERIAL-A",
    );
    for (let attempt = 0; attempt < 2; attempt++) {
      await userEvent.click(screen.getByRole("button", { name: "Verify" }));
      await screen.findByRole("heading", { name: "SERIAL-A" });
    }
    expect(
      vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/serials/SERIAL-A"),
    ).toHaveLength(2);
    await moveHistory("back");
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Verification result" }),
      ).toBeNull(),
    );
    expect(window.location.pathname).toBe("/verify");
  });
  it("lets the visitor choose the intended type for an ambiguous identifier", async () => {
    render(<VerifyPage initial="SHARED" />);
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain(
      "Choose Serial number or Batch ID",
    );
    await userEvent.selectOptions(screen.getByLabelText("Search by"), "batch");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { name: "SHARED" });
    expect(screen.getByText("Alpha Laptop")).toBeDefined();
    expect(screen.queryByText("Beta Laptop")).toBeNull();
  });
  it("shows the current inspection certificate via its CID", async () => {
    render(<VerifyPage initial="SERIAL-A" initialKind="serial" />);
    const link = await screen.findByRole("link", {
      name: "Open inspection report (PDF)",
    });
    expect(link.getAttribute("href")).toMatch(/^\/api\/reports\/b/);
    expect(screen.queryByRole("button", { name: /MetaMask/ })).toBeNull();
  });
  it("generates downloadable QR images with distinct links for identical serial and batch text", () => {
    const batchUrl = verifyUrl("SHARED", "https://trace.example", "batch");
    const serialUrl = verifyUrl("SHARED", "https://trace.example", "serial");
    const view = render(
      <QrCode url={batchUrl} label="Batch SHARED" filename="batch.svg" />,
    );
    const original = screen
      .getByRole("link", { name: "Download SVG" })
      .getAttribute("href");
    expect(original).toContain("data:image/svg+xml");
    expect(screen.getByText(batchUrl)).toBeDefined();
    view.rerender(
      <QrCode url={serialUrl} label="Laptop SHARED" filename="serial.svg" />,
    );
    expect(screen.getByText(serialUrl)).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Download SVG" }).getAttribute("href"),
    ).not.toBe(original);
  });
});
