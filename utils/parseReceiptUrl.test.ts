import {
  isReceiptOrigin,
  isReceiptQrCandidate,
  parseReceiptUrl,
} from "@/utils/parseReceiptUrl";

const prefix = "https://mev.sfs.md/receipt-verifier";
const siftReceipt =
  "https://sift-mev.sfs.md/receipt/H123456789/12.50/0042/2026-12-17";

test("parses receipt metadata and retains leading zeroes in the receipt number", () => {
  expect(
    parseReceiptUrl(`${prefix}/J702001462/1646.86/013366/2026-11-07`),
  ).toEqual({
    fiscalCode: "J702001462",
    total: 1646.86,
    receiptNumber: "013366",
    date: "2026-11-07",
    currency: "MDL",
  });
});

test("accepts the SIFT receipt QR format and reads its register number", () => {
  expect(isReceiptQrCandidate(siftReceipt)).toBe(true);
  expect(parseReceiptUrl(siftReceipt)).toEqual({
    registrationNumber: "H123456789",
    total: 12.5,
    receiptNumber: "0042",
    date: "2026-12-17",
    currency: "MDL",
  });
});

test.each(["https://sift-mev.sfs.md/receipt", prefix])(
  "accepts a short SFS lookup URL at %s",
  (base) => {
    const url = base + "/0123456789ABCDEF0123456789ABCDEF";
    expect(isReceiptQrCandidate(url)).toBe(true);
    expect(parseReceiptUrl(url)).toEqual({ currency: "MDL" });
  },
);

test.each([
  `${prefix}/J702001462/1646.86/13366`,
  `${prefix}/J702001462/1.6.4/13366/2026-11-07`,
  `${prefix}/J702001462/1/13366/2026-02-29`,
  `${prefix}/%2E%2E/1/13366/2026-11-07`,
  `${prefix}/J702001462/1/13366/2026-11-07?extra`,
  `${prefix}/J702001462/1/13366/2026-11-07\n`,
  "https://mev.sfs.md.example/receipt-verifier/J702001462/1/13366/2026-11-07",
  siftReceipt.replace("sift-mev.sfs.md", "sift-mev.sfs.md.example"),
  siftReceipt.replace("https://", "http://"),
  siftReceipt.replace("/receipt/", "/receipt-verifier/"),
  `${prefix}/0123456789ABCDEF0123456789ABCDE`,
  `${prefix}/0123456789ABCDEF0123456789ABCDEG`,
  `${prefix}/0123456789ABCDEF0123456789ABCDEF?extra`,
])("rejects invalid receipt URL %s", (url) => {
  expect(parseReceiptUrl(url)).toBeNull();
});

test.each(["receipts.sfs.md", "archive.gov.sfs.md", "sfs.md"])(
  "accepts receipt URLs hosted at %s",
  (hostname) => {
    const url = prefix.replace("mev.sfs.md", hostname) +
      "/J702001462/1646.86/13366/2026-11-07";
    expect(isReceiptQrCandidate(url)).toBe(true);
    expect(parseReceiptUrl(url)).toMatchObject({
      fiscalCode: "J702001462",
      receiptNumber: "13366",
    });
  },
);

test("distinguishes a malformed SFS receipt link from unrelated QR data", () => {
  expect(isReceiptQrCandidate(prefix)).toBe(true);
  expect(isReceiptQrCandidate(`${prefix}/missing-fields`)).toBe(true);
  expect(isReceiptQrCandidate("https://mev.sfs.md/")).toBe(false);
  expect(isReceiptQrCandidate("https://sift-mev.sfs.md/receipt/invalid")).toBe(
    true,
  );
  expect(isReceiptQrCandidate("https://example.com/receipt-verifier/123")).toBe(
    false,
  );
  expect(isReceiptQrCandidate("Plain QR text")).toBe(false);
});

test("allows HTTPS origins inside the SFS domain in the receipt viewer", () => {
  expect(isReceiptOrigin(prefix)).toBe(true);
  expect(isReceiptOrigin(siftReceipt)).toBe(true);
  expect(isReceiptOrigin("https://archive.gov.sfs.md/receipt/example")).toBe(
    true,
  );
  expect(isReceiptOrigin(siftReceipt.replace("https://", "http://"))).toBe(
    false,
  );
  expect(
    isReceiptOrigin(
      siftReceipt.replace("sift-mev.sfs.md", "sift-mev.sfs.md:8443"),
    ),
  ).toBe(false);
  expect(
    isReceiptOrigin(
      siftReceipt.replace("sift-mev.sfs.md", "sift-mev.sfs.md.example"),
    ),
  ).toBe(false);
});
