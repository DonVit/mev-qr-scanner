import { parseWebViewMessage } from "@/utils/parseWebViewMessage";

const line = { name: "Pâine", qty: 2, unitPrice: 12.5, total: 25, vatRate: 0 };

test("validates the payload and preserves zero-valued tax and VAT", () => {
  const raw = JSON.stringify({
    items: [line],
    tax: 0,
    total: 25,
    currency: "mdl",
  });
  expect(parseWebViewMessage(raw)).toMatchObject({
    items: [{ ...line, index: 1 }],
    tax: 0,
    total: 25,
    currency: "MDL",
  });
});

test.each([
  "",
  "null",
  "{}",
  '{"items":[]}',
  JSON.stringify({ items: [line, { name: "Invalid" }] }),
])("rejects malformed or empty payload %s", (message) =>
  expect(parseWebViewMessage(message)).toBeNull(),
);
