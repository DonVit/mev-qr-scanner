// Runs inside the WebView. Keep its DOM assumptions isolated here.
export const extractReceiptData = String.raw`
(function () {
  if (window.__mevqrExtracting) return;
  window.__mevqrExtracting = true;

  function text(node) {
    return (node?.innerText ?? node?.textContent ?? "").trim();
  }

  function label(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  function amount(value) {
    const match = /^\s*(-?(?:\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d+)(?:[.,]\d+)?)\s*(?:%|MDL|RON|EUR|USD|lei|€|\$)?\s*$/i.exec(value);
    if (!match) return undefined;

    const raw = match[1].replace(/\s/g, "");
    const separator = Math.max(raw.lastIndexOf(","), raw.lastIndexOf("."));
    let normalized = raw;
    if (separator >= 0) {
      const left = raw.slice(0, separator);
      const right = raw.slice(separator + 1);
      // Mixed separators use the last separator for decimals.
      const repeatedSeparator = left.includes(raw[separator]);
      normalized = repeatedSeparator && right.length === 3
        ? raw.replace(/[.,]/g, "")
        : left.replace(/[.,]/g, "") + "." + right;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  const headers = {
    name: /\b(name|item|product|description|denumir\w*|produs\w*|articol\w*)\b|наименование|товар/,
    qty: /\b(qty|quantity|cantitate\w*|cant)\b|количество|кол-во/,
    unitPrice: /\b(unit price|price|pret\w*)\b|цена/,
    total: /\b(total|suma|amount|valoare\w*)\b|сумма|итого/,
    vatRate: /\b(vat|tva)\b|ндс/,
  };
  const labels = {
    merchant: /^(merchant|seller|comerciant|vanzator|unitatea comerciala|продавец):?$/,
    address: /^(address|adresa|адрес):?$/,
    subtotal: /^(subtotal|total fara tva|итого без ндс):?$/,
    tax: /^(vat|tva|tax|total tva|ндс):?$/,
    total: /^(total|grand total|total de plata|total spre plata|итого|к оплате):?$/,
    currency: /^(currency|valuta|moneda|валюта):?$/,
  };

  function readItems() {
    for (const table of document.querySelectorAll("table, [role='table']")) {
      const rows = Array.from(table.querySelectorAll("tr, [role='row']"));
      const headingIndex = rows.findIndex((row) =>
        row.querySelector("th, [role='columnheader']"),
      );
      if (headingIndex < 0) continue;

      const values = Array.from(rows[headingIndex].children, (cell) => label(text(cell)));
      const column = (key) => values.findIndex((value) => headers[key].test(value));
      const nameColumn = column("name");
      const qtyColumn = column("qty");
      const priceColumn = column("unitPrice");
      const totalColumn = column("total");
      const vatColumn = column("vatRate");
      const required = [nameColumn, qtyColumn, priceColumn, totalColumn];
      if (required.includes(-1) || new Set(required).size !== required.length) continue;

      const items = [];
      for (const row of rows.slice(headingIndex + 1)) {
        if (row.closest("tfoot")) continue;
        const cells = Array.from(row.querySelectorAll("td, [role='cell']"), text);
        const name = cells[nameColumn];
        const qty = amount(cells[qtyColumn]);
        const unitPrice = amount(cells[priceColumn]);
        const total = amount(cells[totalColumn]);
        if (name && qty !== undefined && unitPrice !== undefined && total !== undefined) {
          const vatRate = vatColumn < 0 ? undefined : amount(cells[vatColumn]);
          items.push({ index: items.length + 1, name, qty, unitPrice, total, vatRate });
        }
      }
      if (items.length) return items;
    }
    return [];
  }

  function readField(field, selector) {
    const marked = text(document.querySelector(selector));
    if (marked) return marked;

    for (const node of document.querySelectorAll("dt, tr > th:first-child, tr > td:first-child")) {
      if (labels[field].test(label(text(node))) && node.nextElementSibling) {
        const value = text(node.nextElementSibling);
        if (value) return value;
      }
    }
    return "";
  }

  function readPrintedReceipt() {
    const receipt = document.querySelector("#newFormTest .font-monospace");
    if (!receipt) return undefined;

    // Each product uses two adjacent rows: name and quantity × price, then amount and VAT code.
    const rows = Array.from(receipt.children, (row) =>
      row.children.length === 2 &&
      row.firstElementChild.tagName === "SPAN" &&
      row.lastElementChild.tagName === "SPAN"
        ? [text(row.firstElementChild), text(row.lastElementChild)]
        : ["", ""],
    );

    const vatRates = new Map();
    let subtotal;
    let tax;
    let total;
    let date;
    let receiptNumber;
    for (const [caption, value] of rows) {
      const description = label(caption);
      if (labels.total.test(description)) total = amount(value);
      if (labels.subtotal.test(description)) subtotal = amount(value);
      const receiptDate = /^data\s*:?\s*(\d{2})[.-](\d{2})[.-](\d{4})$/.exec(description);
      if (receiptDate) date = receiptDate[3] + "-" + receiptDate[2] + "-" + receiptDate[1];
      if (description === "bon fiscal") {
        receiptNumber = /^(?:(?:№|#|nr\.?)\s*)?:?\s*(\d+)$/i.exec(value)?.[1];
      }
      const vat = /^tva\s+([a-z])\s+([\d.,]+)\s*%$/.exec(description);
      if (!vat) continue;
      vatRates.set(vat[1], amount(vat[2]));
      const vatAmount = amount(value);
      if (vatAmount !== undefined) tax = (tax ?? 0) + vatAmount;
    }

    const items = [];
    for (let index = 0; index + 1 < rows.length; index++) {
      const [name, breakdown] = rows[index];
      const [nextCaption, nextValue] = rows[index + 1];
      if (!name || nextCaption || !nextValue) continue;
      const parts = breakdown.split(/\s*[x×]\s*/i);
      if (parts.length !== 2) continue;
      const qty = amount(parts[0]);
      const unitPrice = amount(parts[1]);
      const line = /^(.+?)(?:\s+([a-z]|_))?$/i.exec(nextValue);
      const lineTotal = line && amount(line[1]);
      if (qty === undefined || unitPrice === undefined || lineTotal == null) continue;
      const vatRate = line[2] === "_" ? undefined : vatRates.get(line[2]?.toLowerCase());
      items.push({ index: items.length + 1, name, qty, unitPrice, total: lineTotal, vatRate });
    }
    if (!items.length) return undefined;

    const heading = Array.from(receipt.querySelectorAll(":scope > div > p"), text);
    const fiscalCode = heading.findIndex((value) => /^cod fiscal\s*:/.test(label(value)));
    const register = heading.findIndex((value) => /^numarul de inregistrare\s*:/.test(label(value)));
    const merchant = fiscalCode > 0 ? heading[fiscalCode - 1] : undefined;
    const address = fiscalCode >= 0 && register > fiscalCode
      ? heading.slice(fiscalCode + 1, register).filter(Boolean).join(", ")
      : undefined;
    return {
      items, merchant, address, subtotal,
      tax: tax === undefined ? undefined : Number(tax.toFixed(2)),
      total, date, receiptNumber,
      fiscalCode: fiscalCode >= 0 ? heading[fiscalCode].split(":")[1].trim() : undefined,
      registrationNumber: register >= 0 ? heading[register].split(":")[1].trim() : undefined,
    };
  }

  function readReceipt() {
    const printed = readPrintedReceipt();
    if (printed) return printed;

    const items = readItems();
    if (!items.length) return undefined;
    const merchant = readField("merchant", "[data-merchant], .merchant-name");
    const address = readField("address", "[data-merchant-address], .merchant-address");
    const subtotal = amount(readField("subtotal", "[data-subtotal], .receipt-subtotal"));
    const tax = amount(readField("tax", "[data-tax], .receipt-tax"));
    const rawTotal = readField("total", "[data-grand-total], .receipt-total");
    const total = amount(rawTotal);
    const currency = readField("currency", "[data-currency]") || rawTotal.match(/\b[A-Z]{3}\b/)?.[0];
    return { items, merchant, address, subtotal, tax, total, currency };
  }

  let previous;
  function poll() {
    try {
      const result = readReceipt();
      const payload = result && JSON.stringify(result);
      if (payload && payload === previous) {
        window.ReactNativeWebView.postMessage(payload);
        return;
      }
      previous = payload;
      window.setTimeout(poll, 300);
    } catch {
      window.ReactNativeWebView.postMessage(JSON.stringify({ error: "parse" }));
    }
  }
  poll();
})();
true;
`;
