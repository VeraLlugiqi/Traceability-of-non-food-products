import { readFileSync, writeFileSync } from "node:fs";

const contracts = {};
for (const name of ["ParticipantRegistry", "ProductTraceability"]) {
  const artifact = new URL(
    `../../smart-contracts/artifacts/contracts/${name}.sol/${name}.json`,
    import.meta.url,
  );
  contracts[name] = JSON.parse(readFileSync(artifact, "utf8")).abi;
}
writeFileSync(
  new URL("../src/contracts.json", import.meta.url),
  JSON.stringify(contracts, null, 2) + "\n",
);
console.log("Updated frontend ABIs from compiled contract artifacts.");
