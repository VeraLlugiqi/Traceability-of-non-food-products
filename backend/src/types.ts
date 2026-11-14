export interface RawBatch {
  batchId: string;
  model: string;
  quantity: bigint;
  manufacturedAt: bigint;
  manufacturer: string;
  custodian: string;
  status: number;
  stage: number;
  createdAt: bigint;
  exists: boolean;
}

export interface RawInspection {
  inspector: string;
  passed: boolean;
  reportRef: string;
  inspectedAt: bigint;
}

export interface RawTransfer {
  id: bigint;
  from: string;
  to: string;
  status: number;
  initiatedAt: bigint;
  acceptedAt: bigint;
}

export interface RawOrganization {
  name: string;
  role: number;
  active: boolean;
}

export interface ChainGateway {
  getBatchIdBySerial(serialNumber: string): Promise<string>;
  getBatch(batchId: string): Promise<RawBatch>;
  getSerials(batchId: string): Promise<string[]>;
  getInspections(batchId: string): Promise<RawInspection[]>;
  getTransfers(batchId: string): Promise<RawTransfer[]>;
  getOrganization(wallet: string): Promise<RawOrganization | null>;
}

export interface OrganizationView {
  address: string;
  name: string | null;
  role: string | null;
  active: boolean;
}

export interface QualityView {
  passed: boolean;
  reportRef: string;
  inspectedAt: number;
  inspector: OrganizationView;
}

export interface PublicProduct {
  serialNumber: string;
  batchId: string;
  model: string;
  quantity: number;
  manufacturedAt: number;
  createdAt: number;
  status: string;
  stage: string;
  manufacturer: OrganizationView;
  custodian: OrganizationView;
  quality: QualityView | null;
}

export interface BatchDetails {
  batchId: string;
  model: string;
  quantity: number;
  manufacturedAt: number;
  createdAt: number;
  status: string;
  stage: string;
  manufacturer: OrganizationView;
  custodian: OrganizationView;
  serials: string[];
}

export interface BatchCreatedEvent {
  type: "batchCreated";
  timestamp: number;
  actor: OrganizationView;
}

export interface InspectionEvent {
  type: "inspection";
  timestamp: number;
  passed: boolean;
  reportRef: string;
  inspector: OrganizationView;
}

export interface TransferEvent {
  type: "transfer";
  timestamp: number;
  id: number;
  status: string;
  from: OrganizationView;
  to: OrganizationView;
  initiatedAt: number;
  acceptedAt: number | null;
}

export type HistoryEvent = BatchCreatedEvent | InspectionEvent | TransferEvent;

export interface BatchHistory {
  batchId: string;
  events: HistoryEvent[];
}
