// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Workspace } from "../src/App";
import type { Session } from "../src/wallet";

afterEach(cleanup);
function session(role: number, active = true, isAdmin = false): Session {
  return {
    address: "0x0000000000000000000000000000000000000001",
    role,
    active,
    isAdmin,
    name: "Test organization",
    registry: { getOrganizationCount: vi.fn(async () => 0) },
  } as unknown as Session;
}
describe("role-based workspace", () => {
  it("shows manufacturer tools only to an active manufacturer", () => {
    const view = render(<Workspace session={session(1)} />);
    expect(screen.queryByText("Create a laptop batch")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Organizations/ })).toBeNull();
    view.rerender(<Workspace session={session(1, false)} />);
    expect(screen.queryByText("Create a laptop batch")).toBeNull();
    expect(screen.getByText(/Your organization is inactive/)).toBeDefined();
  });
  it("explains registration for an unknown wallet without offering write tools", () => {
    render(<Workspace session={session(0, false)} />);
    expect(screen.getByText(/This wallet is not registered/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Create batch" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Organizations/ })).toBeNull();
  });
  it("provides registry management to the administrator", async () => {
    render(<Workspace session={session(0, false, true)} />);
    expect(
      await screen.findByRole("button", { name: "Register organization" }),
    ).toBeDefined();
    await userEvent.click(
      screen.getByRole("button", { name: "Batch workspace" }),
    );
    expect(screen.getByRole("button", { name: "Open batch" })).toBeDefined();
    expect(screen.queryByText("Create a laptop batch")).toBeNull();
  });
});
