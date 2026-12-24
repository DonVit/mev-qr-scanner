# Product — mevqr

## Purpose
mevqr is a mobile utility app that turns a receipt's QR code into structured, readable data. The user scans the QR code printed on a receipt, the app fetches the receipt URL, parses the page content, and displays the line items in a sortable table.

## Target Users
Individuals who want a quick way to review, verify, or audit their receipts without squinting at paper — shoppers, expense reporters, small business owners.

## Core User Flow
1. **Scan** — user points camera at a receipt QR code
2. **Fetch** — app opens the URL encoded in the QR code and retrieves the receipt page
3. **Parse** — receipt HTML/JSON is parsed into structured line-item data
4. **Review** — data is displayed in a sortable table; user can sort by any column

## Screens

### 1. Scanner
- Full-screen camera with QR detection overlay
- Auto-triggers on a valid QR code (no button tap needed)
- Shows a brief loading state while fetching + parsing the receipt URL
- Error states: invalid QR (not a receipt URL), network failure, parse failure

### 2. Receipt Table
- Displays parsed receipt as a data table
- **Columns** (standard set; adapt to what the receipt provides):
  | Column | Description |
  |---|---|
  | # | Line item index |
  | Name | Product / item description |
  | Qty | Quantity |
  | Unit Price | Price per unit |
  | Total | Line total |
- Column headers are tappable to sort ascending / descending
- Summary row at the bottom: subtotal, tax, grand total
- "Scan Another" button returns to the Scanner screen

### 3. History *(future)*
- List of previously scanned receipts
- Tap to reopen the parsed table view

## Data Model

### Receipt
```ts
interface Receipt {
  id: string;           // UUID generated at scan time
  scannedAt: Date;
  sourceUrl: string;    // The URL decoded from the QR code
  merchant?: string;
  date?: string;        // Date on the receipt
  items: ReceiptItem[];
  subtotal?: number;
  tax?: number;
  total?: number;
  currency: string;     // e.g. "USD", "EUR"
}
```

### ReceiptItem
```ts
interface ReceiptItem {
  index: number;
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
}
```

## Parsing Strategy
- Fetch the receipt URL as plain HTML/text
- Attempt structured parse first (JSON-LD, embedded JSON, known receipt formats)
- Fall back to HTML scraping heuristics (table rows, price patterns)
- If parsing yields no items, show a "Could not parse receipt" error with a link to open the URL in the browser

## Sorting Behaviour
- Single-column sort at a time
- Toggle direction (asc → desc → default) on repeated taps of the same header
- Default order is the original line-item order from the receipt

## Out of Scope (v1)
- Editing or annotating receipt data
- Exporting to CSV / PDF
- User accounts or cloud sync
- OCR scanning of paper receipts without a QR code
- Splitting bills or expense categorisation
