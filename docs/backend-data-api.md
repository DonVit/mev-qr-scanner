# Backend data model and REST API

**Status:** Proposed v1 contract

**Date:** 2026-12-24

This contract maps the current mobile app data to PostgreSQL and a Fastify REST API. It builds on [node-fastify-vm-requirements.md](./node-fastify-vm-requirements.md), which specifies a single-VM PostgreSQL deployment.

## Scope and deduplication behavior

The app stores a `ScannedEntry` with an ID, original URL, scan timestamp, and optional parsed `ReceiptData`. Receipt data includes merchant/address/totals/identifiers/currency and ordered items with quantity, unit price, total, and optional VAT rate. Metadata such as fiscal code, receipt number, date, total, and default currency may be derived from the URL.

Local and backend storage have different deduplication rules:

- Each phone keeps a valid scan in AsyncStorage and Redux according to its current local URL deduplication behavior.
- The backend stores only one shared record for a canonical SFS receipt URL across all users and installations.
- A backend duplicate is a successful result: return the existing backend receipt and leave the new local scan intact.
- The first valid parsed payload wins. Later clients cannot overwrite the shared receipt items.

SFS verifier receipt data is treated as shared public receipt data. A stable device identity is recorded now, but it is a tracking key rather than authentication. Account-specific private history or annotations, if added later, should be separate authenticated records linked to the shared receipt.

## Entity: Identity

One app installation represented by a client-generated stable device ID. The ID is generated once and stored in AsyncStorage; it is not a hardware identifier and can be reset by clearing app data or reinstalling. `name`, platform, OS version, and app version provide a readable device record. The default name is `mevqr ios` or `mevqr android`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | UUID | Server primary key |
| `device_id` | UUID | Client-generated stable key; unique |
| `name` | text | Required display label |
| `platform` | text | `ios` or `android` |
| `device_model` | text nullable | Optional model label |
| `os_version` | text nullable | Platform version |
| `app_version` | text nullable | Expo app version |
| `created_at`, `updated_at`, `last_seen_at` | timestamptz | Server managed |

### Identity to receipts relationship

Each identity can have many receipt scans. Because a receipt URL is globally unique and can be scanned by several devices, store that one-to-many relationship in `receipt_scans` rather than placing a single `identity_id` on `receipts`. Each scan row belongs to one identity and one shared receipt; `PRIMARY KEY (identity_id, receipt_id)` collapses repeat scans from the same identity while retaining other identities. It also records first/last scan time and scan count.

## Entity: Receipt

One globally unique validated SFS receipt URL. URL-derived values are authoritative; parsed fields are nullable because WebView loading can fail or remain pending.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | UUID | Server generated canonical backend ID |
| `source_url` | text | Canonical validated URL, globally unique |
| `scanned_at` | timestamptz | Timestamp from first submission |
| `fiscal_code` | text nullable | URL or parsed data |
| `registration_number` | text nullable | For `/receipt` URLs |
| `receipt_number` | text nullable | Text preserves identifier formatting |
| `receipt_date` | date nullable | Receipt date |
| `currency` | char(3) | ISO 4217 code; defaults to `MDL` |
| `total` | numeric(14,2) nullable | URL or parsed value |
| `merchant` | text nullable | Parsed value |
| `address` | text nullable | Parsed value |
| `subtotal` | numeric(14,2) nullable | Parsed value |
| `tax` | numeric(14,2) nullable | Parsed value |
| `parsed_at` | timestamptz nullable | Null means no valid item payload is stored |
| `created_at`, `updated_at` | timestamptz | Server managed |

## Entity: Receipt item

Ordered line item belonging to a receipt. Use PostgreSQL numeric types for money and quantity, not binary floating point.

| Field | Type | Notes |
| --- | --- | --- |
| `receipt_id` | UUID | FK to receipt with cascade delete |
| `position` | integer | 1-based source order; maps to `ReceiptItem.index` |
| `name` | text | Required and non-empty after trim |
| `qty` | numeric(12,3) | Required |
| `unit_price` | numeric(14,2) | Required |
| `total` | numeric(14,2) | Required |
| `vat_rate` | numeric(5,2) nullable | Percentage, e.g. 20 |

No separate merchant or product entity is justified by current code. The app treats merchant text as receipt-specific and groups item price history by normalized name and currency in memory.

## PostgreSQL schema

```sql
CREATE TABLE receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_url text NOT NULL UNIQUE,
  scanned_at timestamptz NOT NULL,
  fiscal_code text,
  registration_number text,
  receipt_number text,
  receipt_date date,
  currency char(3) NOT NULL DEFAULT 'MDL',
  total numeric(14,2),
  merchant text,
  address text,
  subtotal numeric(14,2),
  tax numeric(14,2),
  parsed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT receipts_currency_format CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT receipts_total_nonnegative CHECK (total IS NULL OR total >= 0),
  CONSTRAINT receipts_subtotal_nonnegative CHECK (subtotal IS NULL OR subtotal >= 0),
  CONSTRAINT receipts_tax_nonnegative CHECK (tax IS NULL OR tax >= 0)
);

CREATE INDEX receipts_scanned_at_idx ON receipts (scanned_at DESC, id);

CREATE TABLE identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL UNIQUE,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  device_model text,
  os_version text,
  app_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE receipt_items (
  receipt_id uuid NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  qty numeric(12,3) NOT NULL,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  vat_rate numeric(5,2) CHECK (vat_rate IS NULL OR vat_rate >= 0),
  PRIMARY KEY (receipt_id, position)
);

CREATE INDEX receipt_items_name_idx ON receipt_items (name);

CREATE TABLE receipt_scans (
  identity_id uuid NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
  receipt_id uuid NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  first_scanned_at timestamptz NOT NULL,
  last_scanned_at timestamptz NOT NULL,
  scan_count integer NOT NULL DEFAULT 1 CHECK (scan_count > 0),
  PRIMARY KEY (identity_id, receipt_id)
);
CREATE INDEX receipt_scans_receipt_idx ON receipt_scans (receipt_id);
```

`receipt_items_name_idx` is a starting point for item search. If substring search moves to the server, enable `pg_trgm` and use a trigram index. Current search is case/diacritic-insensitive substring matching in the client.

## REST API v1

Base path: `/api/v1`. JSON uses camelCase to match TypeScript. Dates are `YYYY-MM-DD`; timestamps are ISO 8601 UTC. Receipt resources are shared. Validate all requests and use HTTPS. Device identity is not authentication and can be forged by a client.

### `POST /receipts`

Submit a scanned URL with device identity. Upsert the identity by `deviceId`, then create or find the globally unique receipt and upsert that identity's `receipt_scans` row in one transaction. The client may include its local ID and scan timestamp, but the backend receipt ID is canonical and may differ when the URL already exists. First receipt submission returns `201` and `created: true`; a duplicate returns `200` and `created: false`. Both cases record the scanning identity. Concurrent submissions converge on one receipt row. The mobile app must save the scan locally regardless of this result.

Request:

```json
{
  "localId": "8ed23b25-1682-4f45-8a3b-b1f20b1ad3ab",
  "sourceUrl": "https://mev.sfs.md/receipt-verifier/J702001462/1646.86/13366/2026-11-07",
  "scannedAt": "2026-12-24T10:30:00.000Z",
  "device": {
    "deviceId": "4855f473-4fd3-4374-85d4-419f278bfb6d",
    "name": "mevqr android",
    "platform": "android",
    "osVersion": "15",
    "appVersion": "1.0.0"
  }
}
```

Response (duplicate case):

```json
{
  "receipt": {
    "id": "2f9ebec2-1c50-44cb-9e4f-31c2379558bc",
    "sourceUrl": "https://mev.sfs.md/receipt-verifier/J702001462/1646.86/13366/2026-11-07",
    "scannedAt": "2026-12-24T10:30:00.000Z",
    "fiscalCode": "J702001462",
    "receiptNumber": "13366",
    "receiptDate": "2026-11-07",
    "currency": "MDL",
    "total": "1646.86",
    "merchant": null,
    "address": null,
    "subtotal": null,
    "tax": null,
    "items": [],
    "parsedAt": null,
    "createdAt": "2026-12-24T10:30:02.000Z",
    "updatedAt": "2026-12-24T10:30:02.000Z"
  },
  "created": false,
  "scanRecorded": true
}
```

The first submission returns the same shape with `201` and `created: true`. Numeric database values are serialized as decimal strings to avoid precision loss. Convert to numbers only at the existing mobile UI/domain boundary.

URL canonicalization must be conservative and consistent: accept HTTPS on `sfs.md` or a hostname ending in `.sfs.md` and a supported receipt path, normalize host case and harmless URL encoding, reject credentials, fragments, unexpected query parameters, and malformed path fields. Store the canonical URL used for uniqueness.

### `PUT /receipts/:id/data`

Save parsed WebView data against the backend receipt ID returned from `POST /receipts`. Accept only a valid non-empty item array, assign `position` from array order, and replace the empty parsed state atomically. The first valid payload wins globally. Later payloads return `200` with the existing receipt and `updated: false`; do not overwrite its metadata or items. If a future correction/re-parse feature is needed, add an explicit versioned update contract.

Request:

```json
{
  "merchant": "Example Market",
  "address": "Chisinau",
  "subtotal": "1372.38",
  "tax": "274.48",
  "total": "1646.86",
  "receiptNumber": "13366",
  "date": "2026-11-07",
  "fiscalCode": "J702001462",
  "currency": "MDL",
  "items": [
    { "name": "Apples", "qty": "2.000", "unitPrice": "12.50", "total": "25.00", "vatRate": "20.00" }
  ]
}
```

Return `200` with the full receipt and `updated: true` for the first accepted payload. Unknown IDs return `404`.

### `GET /receipts`

List globally stored receipt summaries ordered by `scannedAt DESC, id`. Support `limit` (default 50, max 100) and opaque `cursor`; return a `nextCursor` or `null`. Omit full items from summaries. The current app can continue using local history; this endpoint supports a future shared catalogue or administration.

### `GET /receipts/:id`

Return one complete shared receipt including ordered items, or `404` when absent.

### `DELETE /receipts/:id` (not exposed to clients)

The app has no delete flow, and records are shared. Do not expose deletion to ordinary clients. Use a protected administrative process if removal is ever needed.

### `GET /health`

Return `200` when the API process is ready. A separate readiness check should verify PostgreSQL connectivity without exposing database details.

## Validation and error format

```json
{ "error": { "code": "INVALID_RECEIPT_URL", "message": "Receipt URL is not supported." } }
```

Use `400` for malformed requests or field validation, `404` for missing resources, `413` for oversized payloads, and `500` for unexpected failures. Cap request bodies (for example 256 KiB), validate strings and numbers, reject non-finite values, and parameterize SQL. Apply rate limits to prevent storage abuse.

## Transaction and consistency rules

- Receipt insertion uses the global unique `source_url`; a conflict returns the existing row and `created: false`.
- The device identity upsert, receipt insert/find, and identity-receipt scan upsert run in one transaction.
- Repeated scans by one identity update `last_scanned_at` and increment `scan_count`; scans by another identity add another `receipt_scans` row without duplicating the receipt.
- Parse submission locks the receipt row and checks `parsed_at`. Items and receipt metadata update in one transaction. A concurrent losing writer returns the stored data unchanged.
- Derive URL metadata server-side from the validated URL rather than trusting client-supplied values.
- URL metadata is authoritative when URL and WebView fields disagree, matching `mergeReceiptMeta`; page data may supply missing values and currency.
- Keep `scanned_at` from the first successful backend submission and `created_at` as server insertion time.
- Sorting state is transient UI state and is not stored. Preserve original item order so reset sorting restores receipt order.

## Client mapping and duplicate handling

| Current client type | API/database mapping |
| --- | --- |
| `ScannedEntry.id` | Local scan ID; retain separately from backend receipt ID |
| `ScannedEntry.url` | Canonical `receipts.source_url` |
| `ScannedEntry.timestamp` | `receipts.scanned_at` on first submission |
| persisted device UUID | `identities.device_id` |
| device name/platform/version | `identities.name`, `platform`, `os_version`, `app_version` |
| each device scan | `receipt_scans` linking `identities` to shared `receipts` |
| `ScannedEntry.data` | Receipt metadata plus ordered `receipt_items` |
| `ReceiptItem.index` | `receipt_items.position` |
| `ReceiptItem.vatRate` | `receipt_items.vat_rate` |
| `ReceiptData.tax` | `receipts.tax` |

On a valid scan, save locally first, then submit to the API. `created: false` means the backend already has the URL and is a successful sync outcome; never remove the local entry. Store the returned backend ID for parsed-data submission. If the duplicate response contains parsed data, the client may hydrate its local entry from that shared data. The unique database constraint is the final guard against duplicates across simultaneous users.
