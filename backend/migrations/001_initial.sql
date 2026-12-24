CREATE TABLE IF NOT EXISTS receipts (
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
CREATE INDEX IF NOT EXISTS receipts_scanned_at_idx ON receipts (scanned_at DESC, id);

CREATE TABLE IF NOT EXISTS receipt_items (
  receipt_id uuid NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  qty numeric(12,3) NOT NULL,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  vat_rate numeric(5,2) CHECK (vat_rate IS NULL OR vat_rate >= 0),
  PRIMARY KEY (receipt_id, position)
);
CREATE INDEX IF NOT EXISTS receipt_items_name_idx ON receipt_items (name);
