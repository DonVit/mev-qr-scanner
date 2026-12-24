import { CURRENCY_DEFAULT, RECEIPT_SITES } from "@/constants/config";
import type { ReceiptData, ReceiptMeta } from "@/types/models";

const RECEIPT_URL =
  /^https:\/\/([^/?#\\\s]+)(\/[^/?#\\\s]+)\/([^/?#\\\s]+)(?:\/(\d+(?:\.\d+)?)\/(\d+)\/(\d{4}-\d{2}-\d{2}))?$/;

function isSfsHostname(hostname: string): boolean {
  return RECEIPT_SITES.some(
    ({ hostname: domain }) =>
      hostname === domain || hostname.endsWith("." + domain),
  );
}

export function isReceiptQrCandidate(value: string): boolean {
  try {
    const { hostname, pathname } = new URL(value);
    return RECEIPT_SITES.some(
      (site) =>
        isSfsHostname(hostname) &&
        (pathname === site.path || pathname.startsWith(site.path + "/")),
    );
  } catch {
    return false;
  }
}

export function isReceiptOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && isSfsHostname(url.hostname);
  } catch {
    return false;
  }
}

export function isReceiptDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function parseReceiptUrl(url: string): ReceiptMeta | null {
  if (url !== url.trim()) return null;
  const match = RECEIPT_URL.exec(url);
  if (!match) return null;

  const [, hostname, path, encodedIdentifier, amount, receiptNumber, date] =
    match;
  const site = RECEIPT_SITES.find(
    (site) => isSfsHostname(hostname) && path === site.path,
  );
  if (!site) return null;

  // Short SFS links carry only a lookup identifier. The verifier supplies the receipt fields.
  if (amount === undefined) {
    return /^[0-9a-f]{32}$/i.test(encodedIdentifier)
      ? { currency: CURRENCY_DEFAULT }
      : null;
  }

  const total = Number(amount);
  if (!Number.isFinite(total) || !isReceiptDate(date)) return null;

  let identifier: string;
  try {
    identifier = decodeURIComponent(encodedIdentifier);
  } catch {
    return null;
  }
  if (
    /^\.\.?$/.test(identifier) ||
    /[/\\?#\s]/.test(identifier) ||
    [...identifier].some((character) => character.charCodeAt(0) < 32)
  ) {
    return null;
  }

  return {
    ...(site.path === "/receipt"
      ? { registrationNumber: identifier }
      : { fiscalCode: identifier }),
    total,
    receiptNumber,
    date,
    currency: CURRENCY_DEFAULT,
  };
}

export function mergeReceiptMeta(
  meta: ReceiptMeta,
  data?: ReceiptData,
): ReceiptMeta {
  if (!data) return meta;
  return {
    currency: data.currency ?? meta.currency,
    total: data.total ?? meta.total,
    receiptNumber: meta.receiptNumber ?? data.receiptNumber,
    date: meta.date ?? data.date,
    fiscalCode: meta.fiscalCode ?? data.fiscalCode,
    registrationNumber: meta.fiscalCode
      ? undefined
      : (meta.registrationNumber ?? data.registrationNumber),
  };
}
