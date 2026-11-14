import { Contract, FetchRequest, JsonRpcProvider } from "ethers";
import { participantRegistryAbi, productTraceabilityAbi } from "./abi";
import type { AppConfig } from "./config";
import type { ChainGateway, RawBatch, RawInspection, RawOrganization, RawTransfer } from "./types";

export class EthersChainGateway implements ChainGateway {
  private readonly provider: JsonRpcProvider;
  private readonly traceability: Contract;
  private readonly registry: Contract;

  constructor(config: Pick<AppConfig, "rpcUrl" | "participantRegistryAddress" | "productTraceabilityAddress">) {
    const request = new FetchRequest(config.rpcUrl);
    request.timeout = 10_000;
    const provider = new JsonRpcProvider(request);
    this.provider = provider;
    this.traceability = new Contract(config.productTraceabilityAddress, productTraceabilityAbi, provider);
    this.registry = new Contract(config.participantRegistryAddress, participantRegistryAbi, provider);
  }

  destroy(): void {
    this.provider.destroy();
  }

  async getBatchIdBySerial(serialNumber: string): Promise<string> {
    return this.traceability.getBatchIdBySerial(serialNumber);
  }

  async getBatch(batchId: string): Promise<RawBatch> {
    const batch = await this.traceability.getBatch(batchId);
    return {
      batchId: batch.batchId,
      model: batch.model,
      quantity: batch.quantity,
      manufacturedAt: batch.manufacturedAt,
      manufacturer: batch.manufacturer,
      custodian: batch.custodian,
      status: Number(batch.status),
      stage: Number(batch.stage),
      createdAt: batch.createdAt,
      exists: batch.exists,
    };
  }

  async getSerials(batchId: string): Promise<string[]> {
    return this.traceability.getSerials(batchId);
  }

  async getInspections(batchId: string): Promise<RawInspection[]> {
    const rows = await this.traceability.getInspections(batchId);
    return rows.map((row: RawInspection) => ({
      inspector: row.inspector,
      passed: row.passed,
      reportRef: row.reportRef,
      inspectedAt: row.inspectedAt,
    }));
  }

  async getTransfers(batchId: string): Promise<RawTransfer[]> {
    const rows = await this.traceability.getTransfers(batchId);
    return rows.map((row: RawTransfer & { batchId: string }) => ({
      id: row.id,
      from: row.from,
      to: row.to,
      status: Number(row.status),
      initiatedAt: row.initiatedAt,
      acceptedAt: row.acceptedAt,
    }));
  }

  async getOrganization(wallet: string): Promise<RawOrganization | null> {
    const organization = await this.registry.getOrganization(wallet);
    if (Number(organization.role) === 0 && organization.name === "") return null;
    return {
      name: organization.name,
      role: Number(organization.role),
      active: organization.active,
    };
  }
}
