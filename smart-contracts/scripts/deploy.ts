import { ethers, network } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Network:  ${network.name}`);
  console.log(`Deployer (admin): ${deployer.address}`);

  const registry = await ethers.deployContract("ParticipantRegistry", [deployer.address]);
  await registry.waitForDeployment();
  const registryAddress = await registry.getAddress();

  const traceability = await ethers.deployContract("ProductTraceability", [registryAddress]);
  await traceability.waitForDeployment();

  const traceabilityAddress = await traceability.getAddress();
  console.log(`ParticipantRegistry deployed to: ${registryAddress}`);
  console.log(`ProductTraceability deployed to: ${traceabilityAddress}`);

  if (network.name === "localhost") {
    console.log("\nCopy into backend/.env:");
    console.log("RPC_URL=http://127.0.0.1:8545");
    console.log(`PARTICIPANT_REGISTRY_ADDRESS=${registryAddress}`);
    console.log(`PRODUCT_TRACEABILITY_ADDRESS=${traceabilityAddress}`);
  }

  const { chainId } = await ethers.provider.getNetwork();
  console.log("\nCopy into frontend/.env:");
  console.log(`VITE_CHAIN_ID=${chainId}`);
  console.log(`VITE_CHAIN_NAME=${network.name === "localhost" ? "Hardhat Local" : network.name}`);
  console.log(`VITE_PARTICIPANT_REGISTRY_ADDRESS=${registryAddress}`);
  console.log(`VITE_PRODUCT_TRACEABILITY_ADDRESS=${traceabilityAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
