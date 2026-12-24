export const RECEIPT_SITES = [
  { hostname: "mev.sfs.md", path: "/receipt-verifier" },
  { hostname: "sift-mev.sfs.md", path: "/receipt" },
] as const;
export const WEBVIEW_TIMEOUT_MS = 15_000;
export const STORAGE_KEY = "mevqr_entries";
export const CURRENCY_DEFAULT = "MDL";
