import { describe, expect, it } from "vitest";
import {
  address,
  batchPermissions,
  createBatchInput,
  readConfig,
  type BatchDetails,
  type Identity,
  type TransferEvent,
} from "../src/domain";

const manufacturer = "0x0000000000000000000000000000000000000001";
const distributor = "0x0000000000000000000000000000000000000003";
const retailer = "0x0000000000000000000000000000000000000004";
const identity = (
  role: number,
  wallet = manufacturer,
  active = true,
): Identity => ({
  role,
  address: wallet,
  active,
  isAdmin: false,
  name: "Test",
});
const batch = {
  batchId: "LAP-1",
  status: "Approved",
  stage: "Manufacturer",
  custodian: { address: manufacturer },
} as BatchDetails;
const pending = {
  type: "transfer",
  status: "Pending",
  to: { address: distributor },
} as TransferEvent;

describe("supply chain action permissions", () => {
  it("allows only the active inspector before a transfer begins", () => {
    expect(batchPermissions(identity(2), batch).inspect).toBe(true);
    expect(batchPermissions(identity(1), batch).inspect).toBe(false);
    expect(
      batchPermissions(identity(2, manufacturer, false), batch).inspect,
    ).toBe(false);
    expect(batchPermissions(identity(2), batch, pending).inspect).toBe(false);
    expect(
      batchPermissions(identity(2), { ...batch, status: "Rejected" }).inspect,
    ).toBe(false);
    expect(
      batchPermissions(identity(2), { ...batch, stage: "Distributor" }).inspect,
    ).toBe(false);
  });
  it("allows initiation only by the active current custodian with an approved batch", () => {
    expect(batchPermissions(identity(1), batch).initiate).toBe(true);
    expect(batchPermissions(identity(1, distributor), batch).initiate).toBe(
      false,
    );
    expect(
      batchPermissions(identity(1, manufacturer, false), batch).initiate,
    ).toBe(false);
    expect(
      batchPermissions(identity(1), { ...batch, status: "Registered" })
        .initiate,
    ).toBe(false);
    expect(batchPermissions(identity(1), batch, pending).initiate).toBe(false);
    expect(
      batchPermissions(identity(3, distributor), {
        ...batch,
        stage: "Distributor",
        custodian: { ...batch.custodian, address: distributor },
      }).initiate,
    ).toBe(true);
    expect(
      batchPermissions(identity(4, retailer), {
        ...batch,
        stage: "Retailer",
        custodian: { ...batch.custodian, address: retailer },
      }).initiate,
    ).toBe(false);
  });
  it("requires the active designated recipient with the next role", () => {
    expect(
      batchPermissions(identity(3, distributor), batch, pending).accept,
    ).toBe(true);
    expect(batchPermissions(identity(3, retailer), batch, pending).accept).toBe(
      false,
    );
    expect(
      batchPermissions(identity(4, distributor), batch, pending).accept,
    ).toBe(false);
    expect(
      batchPermissions(identity(3, distributor, false), batch, pending).accept,
    ).toBe(false);
    expect(batchPermissions(identity(3, distributor), batch).accept).toBe(
      false,
    );
  });
});

function input(values: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    batchId: " LAP-1 ",
    model: "Model X",
    quantity: "2",
    manufacturedAt: "2026-01-01",
    serials: "SN-1\nSN-2",
    ...values,
  }))
    form.set(key, value);
  return form;
}
describe("batch input and configuration", () => {
  it("trims identifiers and parses serials and a UTC date", () => {
    const result = createBatchInput(input());
    expect(result.batchId).toBe("LAP-1");
    expect(result.serials).toEqual(["SN-1", "SN-2"]);
    expect(result.manufacturedAt).toBe(
      Date.parse("2026-01-01T00:00:00Z") / 1000,
    );
  });
  it("rejects duplicate or missing serials, fractional quantities, and future dates", () => {
    expect(() => createBatchInput(input({ serials: "SN-1,SN-1" }))).toThrow(
      "unique serial",
    );
    expect(() => createBatchInput(input({ quantity: "3" }))).toThrow(
      "serial count",
    );
    expect(() => createBatchInput(input({ quantity: "1.5" }))).toThrow(
      "whole number",
    );
    expect(() =>
      createBatchInput(input({ manufacturedAt: "2099-01-01" })),
    ).toThrow("future");
  });
  it("rejects missing, invalid and zero deployment addresses", () => {
    expect(() => readConfig({})).toThrow("Registry address");
    expect(() => address("0x0000000000000000000000000000000000000000")).toThrow(
      "non-zero",
    );
    expect(() => readConfig({ VITE_CHAIN_ID: "nope" })).toThrow("chain ID");
    expect(
      readConfig({
        VITE_PARTICIPANT_REGISTRY_ADDRESS: manufacturer,
        VITE_PRODUCT_TRACEABILITY_ADDRESS: distributor,
      }).chainId,
    ).toBe(31337);
  });
});
