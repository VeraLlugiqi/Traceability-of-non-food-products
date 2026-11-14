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

  console.log(`ParticipantRegistry deployed to: ${registryAddress}`);
  console.log(`ProductTraceability deployed to: ${await traceability.getAddress()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
