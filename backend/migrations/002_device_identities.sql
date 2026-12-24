CREATE TABLE IF NOT EXISTS identities (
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

CREATE TABLE IF NOT EXISTS receipt_scans (
  identity_id uuid NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
  receipt_id uuid NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  first_scanned_at timestamptz NOT NULL,
  last_scanned_at timestamptz NOT NULL,
  scan_count integer NOT NULL DEFAULT 1 CHECK (scan_count > 0),
  PRIMARY KEY (identity_id, receipt_id)
);
CREATE INDEX IF NOT EXISTS receipt_scans_receipt_idx ON receipt_scans (receipt_id);
