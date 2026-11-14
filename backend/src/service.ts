import { ApiError, toApiError } from "./errors";
import type {
  BatchDetails,
  BatchHistory,
  ChainGateway,
  HistoryEvent,
  OrganizationView,
  PublicProduct,
  QualityView,
  RawBatch,
  RawInspection,
  RawTransfer,
} from "./types";

const BATCH_STATUS = ["Unknown", "Registered", "Approved", "Rejected"] as const;
const CUSTODY_STAGE = ["Manufacturer", "Distributor", "Retailer"] as const;
const TRANSFER_STATUS = ["Unknown", "Pending", "Accepted"] as const;
const ROLES = ["None", "Manufacturer", "QualityInspector", "Distributor", "Retailer"] as const;
const ACCEPTED = 2;

const EVENT_ORDER = { batchCreated: 0, inspection: 1, transfer: 2 } as const;

export class TraceabilityService {
  constructor(private readonly chain: ChainGateway) {}

  async getPublicProduct(serialNumber: string): Promise<PublicProduct> {
    const serial = required(serialNumber, "Serial number is required");
    try {
      const batchId = await this.chain.getBatchIdBySerial(serial);
      const [batch, inspections] = await Promise.all([
        this.chain.getBatch(batchId),
        this.chain.getInspections(batchId),
      ]);
      const organization = this.organizations();
      const latest = latestInspection(inspections);
      const quality: QualityView | null = latest
        ? {
            passed: latest.passed,
            reportRef: latest.reportRef,
            inspectedAt: Number(latest.inspectedAt),
            inspector: await organization(latest.inspector),
          }
        : null;

      return {
        serialNumber: serial,
        ...presentBatch(batch),
        manufacturer: await organization(batch.manufacturer),
        custodian: await organization(batch.custodian),
        quality,
      };
    } catch (error) {
      throw toApiError(error, { serialNumber: serial });
    }
  }

  async getBatch(batchId: string): Promise<BatchDetails> {
    const id = required(batchId, "Batch id is required");
    try {
      const [batch, serials] = await Promise.all([this.chain.getBatch(id), this.chain.getSerials(id)]);
      const organization = this.organizations();
      return {
        ...presentBatch(batch),
        manufacturer: await organization(batch.manufacturer),
        custodian: await organization(batch.custodian),
        serials: [...serials],
      };
    } catch (error) {
      throw toApiError(error, { batchId: id });
    }
  }

  async getLatestReportRef(batchId: string): Promise<string | null> {
    const id = required(batchId, "Batch id is required");
    try {
      const latest = latestInspection(await this.chain.getInspections(id));
      return latest?.reportRef ?? null;
    } catch (error) {
      throw toApiError(error, { batchId: id });
    }
  }

  async getHistory(batchId: string): Promise<BatchHistory> {
    const id = required(batchId, "Batch id is required");
    try {
      const [batch, inspections, transfers] = await Promise.all([
        this.chain.getBatch(id),
        this.chain.getInspections(id),
        this.chain.getTransfers(id),
      ]);
      const organization = this.organizations();
      const events: HistoryEvent[] = [
        {
          type: "batchCreated",
          timestamp: Number(batch.createdAt),
          actor: await organization(batch.manufacturer),
        },
        ...(await Promise.all(inspections.map((inspection) => this.inspectionEvent(inspection, organization)))),
        ...(await Promise.all(transfers.map((transfer) => this.transferEvent(transfer, organization)))),
      ];
      events.sort(compareEvents);
      return { batchId: batch.batchId, events };
    } catch (error) {
      throw toApiError(error, { batchId: id });
    }
  }

  private organizations() {
    const cache = new Map<string, Promise<OrganizationView>>();
    return (wallet: string): Promise<OrganizationView> => {
      const key = wallet.toLowerCase();
      const cached = cache.get(key);
      if (cached) return cached;
      const pending = this.chain.getOrganization(wallet).then((organization) => ({
        address: wallet,
        name: organization?.name || null,
        role: organization && organization.role > 0 ? (ROLES[organization.role] ?? null) : null,
        active: organization?.active ?? false,
      }));
      cache.set(key, pending);
      return pending;
    };
  }

  private async inspectionEvent(
    inspection: RawInspection,
    organization: (wallet: string) => Promise<OrganizationView>,
  ): Promise<HistoryEvent> {
    return {
      type: "inspection",
      timestamp: Number(inspection.inspectedAt),
      passed: inspection.passed,
      reportRef: inspection.reportRef,
      inspector: await organization(inspection.inspector),
    };
  }

  private async transferEvent(
    transfer: RawTransfer,
    organization: (wallet: string) => Promise<OrganizationView>,
  ): Promise<HistoryEvent> {
    const accepted = transfer.status === ACCEPTED && transfer.acceptedAt > 0n;
    return {
      type: "transfer",
      timestamp: Number(accepted ? transfer.acceptedAt : transfer.initiatedAt),
      id: Number(transfer.id),
      status: TRANSFER_STATUS[transfer.status] ?? "Unknown",
      from: await organization(transfer.from),
      to: await organization(transfer.to),
      initiatedAt: Number(transfer.initiatedAt),
      acceptedAt: accepted ? Number(transfer.acceptedAt) : null,
    };
  }
}

function required(value: string, message: string): string {
  const id = value.trim();
  if (!id) throw new ApiError(400, message);
  return id;
}

function presentBatch(batch: RawBatch) {
  return {
    batchId: batch.batchId,
    model: batch.model,
    quantity: Number(batch.quantity),
    manufacturedAt: Number(batch.manufacturedAt),
    createdAt: Number(batch.createdAt),
    status: BATCH_STATUS[batch.status] ?? "Unknown",
    stage: CUSTODY_STAGE[batch.stage] ?? "Unknown",
  };
}

function latestInspection(inspections: RawInspection[]): RawInspection | null {
  return inspections.reduce<RawInspection | null>((latest, inspection) => {
    if (!latest || inspection.inspectedAt >= latest.inspectedAt) return inspection;
    return latest;
  }, null);
}

function compareEvents(left: HistoryEvent, right: HistoryEvent): number {
  return left.timestamp - right.timestamp || EVENT_ORDER[left.type] - EVENT_ORDER[right.type];
}
