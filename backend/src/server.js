import Fastify from "fastify";
import pg from "pg";

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = Fastify({ logger: true, bodyLimit: 256 * 1024 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isSfsHostname(hostname) {
  return hostname === "sfs.md" || hostname.endsWith(".sfs.md");
}

function canonicalReceiptUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.port || !isSfsHostname(url.hostname) || url.username || url.password || url.search || url.hash) return null;
  const path = url.pathname.startsWith("/receipt-verifier/") ? "/receipt-verifier" :
    url.pathname.startsWith("/receipt/") ? "/receipt" : null;
  if (!path) return null;
  const parts = url.pathname.split("/");
  if (parts[1] !== path.slice(1)) return null;
  const identifier = parts[2];
  if (!identifier || /[\\?#\s]/.test(identifier) || /^\.{1,2}$/.test(identifier)) return null;
  try {
    const decoded = decodeURIComponent(identifier);
    if (!decoded || /[/\\?#\s]/.test(decoded) || /^\.{1,2}$/.test(decoded)) return null;
  } catch { return null; }
  if (parts.length === 3) {
    if (!/^[0-9a-f]{32}$/i.test(identifier)) return null;
  } else if (parts.length !== 6 || !/^\d+(?:\.\d+)?$/.test(parts[3]) || !/^\d+$/.test(parts[4]) || !validDate(parts[5])) {
    return null;
  }
  return `https://${url.hostname}${url.pathname}`;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function metadataFromUrl(value) {
  const url = new URL(value);
  const parts = url.pathname.split("/");
  if (parts.length !== 6) return { currency: "MDL" };
  return {
    ...(parts[1] === "receipt-verifier" ? { fiscalCode: decodeURIComponent(parts[2]) } : { registrationNumber: decodeURIComponent(parts[2]) }),
    total: parts[3], receiptNumber: parts[4], receiptDate: parts[5], currency: "MDL",
  };
}

function asReceipt(row, items = []) {
  return {
    id: row.id,
    sourceUrl: row.source_url,
    scannedAt: row.scanned_at,
    fiscalCode: row.fiscal_code,
    registrationNumber: row.registration_number,
    receiptNumber: row.receipt_number,
    receiptDate: row.receipt_date,
    currency: row.currency.trim(),
    total: row.total,
    merchant: row.merchant,
    address: row.address,
    subtotal: row.subtotal,
    tax: row.tax,
    items: items.map((item) => ({
      index: item.position, name: item.name, qty: item.qty,
      unitPrice: item.unit_price, total: item.total, vatRate: item.vat_rate,
    })),
    parsedAt: row.parsed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function fullReceipt(id) {
  const { rows } = await pool.query("SELECT * FROM receipts WHERE id = $1", [id]);
  if (!rows[0]) return null;
  const result = await pool.query("SELECT * FROM receipt_items WHERE receipt_id = $1 ORDER BY position", [id]);
  return asReceipt(rows[0], result.rows);
}

app.setErrorHandler((error, request, reply) => {
  request.log.error(error);
  const status = error.statusCode && error.statusCode < 500 ? error.statusCode : 500;
  reply.code(status).send({ error: { code: status === 500 ? "INTERNAL_ERROR" : "INVALID_REQUEST", message: status === 500 ? "Request could not be completed." : error.message } });
});

app.get("/health", async () => ({ status: "ok" }));
app.get("/ready", async (_request, reply) => {
  try { await pool.query("SELECT 1"); return { status: "ready" }; }
  catch { return reply.code(503).send({ status: "unavailable" }); }
});

async function googleClaims(idToken) {
  const allowedAudiences = (process.env.GOOGLE_OAUTH_CLIENT_IDS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!idToken || !allowedAudiences.length) return null;
  const verification = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!verification.ok) return null;
  const claims = await verification.json();
  return allowedAudiences.includes(claims.aud) && claims.sub && claims.email && claims.email_verified === "true" ? claims : null;
}

app.post("/api/v1/auth/google", async (request, reply) => {
  const { idToken } = request.body ?? {};
  if (typeof idToken !== "string" || !idToken || !process.env.GOOGLE_OAUTH_CLIENT_IDS) {
    return reply.code(400).send({ error: { code: "GOOGLE_AUTH_UNAVAILABLE", message: "Google sign-in is not configured." } });
  }
  const claims = await googleClaims(idToken);
  if (!claims) {
    return reply.code(401).send({ error: { code: "INVALID_GOOGLE_TOKEN", message: "Google sign-in could not be verified." } });
  }
  const name = typeof claims.name === "string" && claims.name.trim() ? claims.name.trim() : claims.email;
  const { rows } = await pool.query(
    `INSERT INTO users (google_sub, email, name) VALUES ($1,$2,$3)
     ON CONFLICT (google_sub) DO UPDATE SET email=EXCLUDED.email, name=EXCLUDED.name, updated_at=now()
     RETURNING id, email, name`, [claims.sub, claims.email, name],
  );
  return { user: rows[0] };
});

app.post("/api/v1/receipts", async (request, reply) => {
  const { localId, sourceUrl, scannedAt, device } = request.body ?? {};
  const canonical = canonicalReceiptUrl(sourceUrl);
  const scanTime = typeof scannedAt === "string" ? new Date(scannedAt) : new Date(NaN);
  if (!canonical || !Number.isFinite(scanTime.getTime())) {
    return reply.code(400).send({ error: { code: "INVALID_RECEIPT", message: "A supported receipt URL and ISO scan timestamp are required." } });
  }
  if (localId !== undefined && (typeof localId !== "string" || localId.length > 64)) {
    return reply.code(400).send({ error: { code: "INVALID_RECEIPT", message: "localId must be a string of at most 64 characters." } });
  }
  if (!device || !UUID.test(device.deviceId ?? "") || typeof device.name !== "string" || !device.name.trim() || device.name.length > 80 || !["ios", "android"].includes(device.platform)) {
    return reply.code(400).send({ error: { code: "INVALID_DEVICE_IDENTITY", message: "Device ID, name, and supported platform are required." } });
  }
  const meta = metadataFromUrl(canonical);
  const bearer = request.headers.authorization?.startsWith("Bearer ") ? request.headers.authorization.slice(7) : null;
  const claims = bearer ? await googleClaims(bearer) : null;
  const userId = claims ? (await pool.query("SELECT id FROM users WHERE google_sub = $1", [claims.sub])).rows[0]?.id ?? null : null;
  const client = await pool.connect();
  let receiptId;
  let created = false;
  try {
    await client.query("BEGIN");
    const identity = await client.query(
      `INSERT INTO identities (device_id, name, platform, device_model, os_version, app_version)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (device_id) DO UPDATE SET name=EXCLUDED.name, platform=EXCLUDED.platform,
       device_model=COALESCE(EXCLUDED.device_model, identities.device_model),
       os_version=COALESCE(EXCLUDED.os_version, identities.os_version),
       app_version=COALESCE(EXCLUDED.app_version, identities.app_version),
       updated_at=now(), last_seen_at=now() RETURNING id`,
      [device.deviceId, device.name.trim(), device.platform, device.deviceModel ?? null, device.osVersion == null ? null : String(device.osVersion), device.appVersion ?? null],
    );
    const inserted = await client.query(
      `INSERT INTO receipts (source_url, scanned_at, fiscal_code, registration_number, receipt_number, receipt_date, currency, total, user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (source_url) DO NOTHING RETURNING *`,
      [canonical, scanTime.toISOString(), meta.fiscalCode ?? null, meta.registrationNumber ?? null, meta.receiptNumber ?? null, meta.receiptDate ?? null, meta.currency, meta.total ?? null, userId],
    );
    created = inserted.rowCount === 1;
    const row = inserted.rows[0] ?? (await client.query("SELECT * FROM receipts WHERE source_url = $1", [canonical])).rows[0];
    receiptId = row.id;
    await client.query(
      `INSERT INTO receipt_scans (identity_id, receipt_id, first_scanned_at, last_scanned_at)
       VALUES ($1,$2,$3,$3)
       ON CONFLICT (identity_id, receipt_id) DO UPDATE
       SET last_scanned_at=EXCLUDED.last_scanned_at, scan_count=receipt_scans.scan_count+1`,
      [identity.rows[0].id, receiptId, scanTime.toISOString()],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  return reply.code(created ? 201 : 200).send({ receipt: await fullReceipt(receiptId), created, scanRecorded: true });
});

app.put("/api/v1/receipts/:id/data", async (request, reply) => {
  const { id } = request.params;
  const body = request.body ?? {};
  const items = body.items;
  if (!Array.isArray(items) || items.length < 1 || items.length > 1000 || items.some((item) => !item || typeof item.name !== "string" || !item.name.trim() || !Number.isFinite(Number(item.qty)) || Number(item.qty) <= 0 || !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0 || !Number.isFinite(Number(item.total)) || Number(item.total) < 0 || (item.vatRate != null && (!Number.isFinite(Number(item.vatRate)) || Number(item.vatRate) < 0)))) {
    return reply.code(400).send({ error: { code: "INVALID_RECEIPT_DATA", message: "Receipt data must contain valid items." } });
  }
  const client = await pool.connect();
  let updated = false;
  try {
    await client.query("BEGIN");
    const { rows } = await client.query("SELECT * FROM receipts WHERE id = $1 FOR UPDATE", [id]);
    const receipt = rows[0];
    if (!receipt) { await client.query("ROLLBACK"); return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Receipt not found." } }); }
    if (!receipt.parsed_at) {
      await client.query("DELETE FROM receipt_items WHERE receipt_id = $1", [id]);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        await client.query("INSERT INTO receipt_items (receipt_id, position, name, qty, unit_price, total, vat_rate) VALUES ($1,$2,$3,$4,$5,$6,$7)", [id, i + 1, item.name.trim(), item.qty, item.unitPrice, item.total, item.vatRate ?? null]);
      }
      const currency = typeof body.currency === "string" && /^[A-Za-z]{3}$/.test(body.currency) ? body.currency.toUpperCase() : receipt.currency;
      await client.query(
        `UPDATE receipts SET merchant=$2,address=$3,subtotal=$4,tax=$5,
         total=COALESCE(total,$6),receipt_number=COALESCE(receipt_number,$7),
         receipt_date=COALESCE(receipt_date,$8),fiscal_code=COALESCE(fiscal_code,$9),
         registration_number=COALESCE(registration_number,$10),currency=$11,
         parsed_at=now(),updated_at=now() WHERE id=$1`,
        [id, body.merchant ?? null, body.address ?? null, body.subtotal ?? null, body.tax ?? null, body.total ?? null, body.receiptNumber ?? null, body.date ?? null, body.fiscalCode ?? null, body.registrationNumber ?? null, currency],
      );
      updated = true;
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  return { receipt: await fullReceipt(id), updated };
});

app.get("/api/v1/receipts", async (request) => {
  const limit = Math.min(Math.max(Number(request.query.limit) || 50, 1), 100);
  let cursor;
  if (request.query.cursor) {
    try { cursor = JSON.parse(Buffer.from(request.query.cursor, "base64url").toString("utf8")); }
    catch { return { receipts: [], nextCursor: null }; }
    if (!cursor || typeof cursor.time !== "string" || !UUID.test(cursor.id)) return { receipts: [], nextCursor: null };
  }
  const query = cursor
    ? await pool.query("SELECT * FROM receipts WHERE (scanned_at, id) < ($1::timestamptz, $2::uuid) ORDER BY scanned_at DESC, id LIMIT $3", [cursor.time, cursor.id, limit + 1])
    : await pool.query("SELECT * FROM receipts ORDER BY scanned_at DESC, id LIMIT $1", [limit + 1]);
  const hasMore = query.rows.length > limit;
  const rows = query.rows.slice(0, limit);
  const last = rows.at(-1);
  return {
    receipts: rows.map((row) => asReceipt(row)),
    nextCursor: hasMore && last ? Buffer.from(JSON.stringify({ time: last.scanned_at, id: last.id })).toString("base64url") : null,
  };
});

app.get("/api/v1/receipts/:id", async (request, reply) => {
  if (!UUID.test(request.params.id)) return reply.code(400).send({ error: { code: "INVALID_ID", message: "Receipt ID must be a UUID." } });
  const receipt = await fullReceipt(request.params.id);
  return receipt ? { receipt } : reply.code(404).send({ error: { code: "NOT_FOUND", message: "Receipt not found." } });
});

app.addHook("onClose", async () => pool.end());
try {
  await app.listen({ host: process.env.HOST ?? "0.0.0.0", port: Number(process.env.PORT ?? 3000) });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
