import type {
  BatchDetails,
  BatchHistory,
  OrganizationView,
  PublicProduct,
} from "../../backend/src/types";

export const manufacturer: OrganizationView = {
  address: "0x0000000000000000000000000000000000000001",
  name: "Test Manufacturer",
  role: "Manufacturer",
  active: true,
};
const inspector: OrganizationView = {
  ...manufacturer,
  address: "0x0000000000000000000000000000000000000002",
  name: "Test Inspector",
  role: "QualityInspector",
};
export const certificate = new TextEncoder().encode(
  "%PDF-1.4\nTest inspection certificate\n%%EOF",
);
export const reportRef = "ipfs://b" + "a".repeat(58);
export const batchA: BatchDetails = {
  batchId: "BATCH-A",
  model: "Alpha Laptop",
  quantity: 1,
  manufacturedAt: 1700000000,
  createdAt: 1700000100,
  status: "Approved",
  stage: "Manufacturer",
  manufacturer,
  custodian: manufacturer,
  serials: ["SERIAL-A"],
};
export const batchB: BatchDetails = {
  ...batchA,
  batchId: "BATCH-B",
  model: "Beta Laptop",
  status: "Registered",
  serials: ["SHARED"],
};
export function history(batchId: string): BatchHistory {
  return {
    batchId,
    events: [
      { type: "batchCreated", timestamp: 1700000100, actor: manufacturer },
      ...(batchId === "BATCH-B"
        ? []
        : [
            {
              type: "inspection" as const,
              timestamp: 1700000200,
              inspector,
              passed: true,
              reportRef,
            },
          ]),
    ],
  };
}
export function serialProduct(
  serialNumber: string,
  batch: BatchDetails,
): PublicProduct {
  return { ...batch, serialNumber, quality: null };
}
export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** SHARED is both a batch ID and a serial belonging to a different batch. */
export const fixtureFetch: typeof fetch = async (input) => {
  const path =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.pathname
        : input.url;
  if (path.startsWith("/api/serials/")) {
    const id = decodeURIComponent(path.slice("/api/serials/".length));
    if (id === "SERIAL-A") return json(serialProduct(id, batchA));
    if (id === "SHARED") return json(serialProduct(id, batchB));
    return json({ error: "Serial number not found", serialNumber: id }, 404);
  }
  const match = /^\/api\/batches\/([^/]+)(\/history|\/report)?$/.exec(path);
  if (match) {
    const id = decodeURIComponent(match[1]);
    const batch =
      id === "BATCH-A"
        ? batchA
        : id === "BATCH-B"
          ? batchB
          : id === "SHARED"
            ? { ...batchA, batchId: id }
            : null;
    if (!batch) return json({ error: "Batch not found", batchId: id }, 404);
    if (match[2] === "/history") return json(history(id));
    if (match[2] === "/report")
      return new Response(certificate, {
        headers: { "Content-Type": "application/pdf" },
      });
    return json(batch);
  }
  return json({ error: "Not found" }, 404);
};
