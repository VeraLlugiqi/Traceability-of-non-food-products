export const productTraceabilityAbi = [
  {
    type: "function",
    name: "getBatchIdBySerial",
    stateMutability: "view",
    inputs: [{ name: "serial", type: "string" }],
    outputs: [{ name: "batchId", type: "string" }],
  },
  {
    type: "function",
    name: "getBatch",
    stateMutability: "view",
    inputs: [{ name: "batchId", type: "string" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "batchId", type: "string" },
          { name: "model", type: "string" },
          { name: "quantity", type: "uint256" },
          { name: "manufacturedAt", type: "uint64" },
          { name: "manufacturer", type: "address" },
          { name: "custodian", type: "address" },
          { name: "status", type: "uint8" },
          { name: "stage", type: "uint8" },
          { name: "createdAt", type: "uint64" },
          { name: "exists", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getSerials",
    stateMutability: "view",
    inputs: [{ name: "batchId", type: "string" }],
    outputs: [{ name: "", type: "string[]" }],
  },
  {
    type: "function",
    name: "getInspections",
    stateMutability: "view",
    inputs: [{ name: "batchId", type: "string" }],
    outputs: [
      {
        name: "",
        type: "tuple[]",
        components: [
          { name: "inspector", type: "address" },
          { name: "passed", type: "bool" },
          { name: "reportRef", type: "string" },
          { name: "inspectedAt", type: "uint64" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getTransfers",
    stateMutability: "view",
    inputs: [{ name: "batchId", type: "string" }],
    outputs: [
      {
        name: "",
        type: "tuple[]",
        components: [
          { name: "id", type: "uint256" },
          { name: "batchId", type: "string" },
          { name: "from", type: "address" },
          { name: "to", type: "address" },
          { name: "status", type: "uint8" },
          { name: "initiatedAt", type: "uint64" },
          { name: "acceptedAt", type: "uint64" },
        ],
      },
    ],
  },
  {
    type: "error",
    name: "SerialNotFound",
    inputs: [{ name: "serial", type: "string" }],
  },
  {
    type: "error",
    name: "BatchNotFound",
    inputs: [{ name: "batchId", type: "string" }],
  },
] as const;

export const participantRegistryAbi = [
  {
    type: "function",
    name: "getOrganization",
    stateMutability: "view",
    inputs: [{ name: "wallet", type: "address" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "name", type: "string" },
          { name: "role", type: "uint8" },
          { name: "active", type: "bool" },
          { name: "registeredAt", type: "uint64" },
        ],
      },
    ],
  },
] as const;
