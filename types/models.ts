export interface ScannedEntry {
  id: string;
  url: string;
  timestamp: string;
  backendId?: string;
  backendDataSynced?: boolean;
  backendSyncStatus?: "syncing" | "synced" | "failed";
  downloadFailed?: boolean;
  downloadError?: string;
  data?: ReceiptData;
}

export interface ReceiptMeta {
  total?: number;
  receiptNumber?: string;
  date?: string;
  fiscalCode?: string;
  registrationNumber?: string;
  currency: string;
}

export interface ReceiptItem {
  index: number;
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
  vatRate?: number;
}

export interface ReceiptData {
  items: ReceiptItem[];
  merchant?: string;
  address?: string;
  subtotal?: number;
  tax?: number;
  total?: number;
  receiptNumber?: string;
  date?: string;
  fiscalCode?: string;
  registrationNumber?: string;
  currency?: string;
}

export type SortableColumn = "index" | "name" | "qty" | "unitPrice" | "total";
export type SortDirection = "asc" | "desc";
export type ReceiptSort = { column: SortableColumn; direction: SortDirection };
