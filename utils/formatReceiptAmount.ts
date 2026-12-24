export function formatReceiptAmount(amount: number, currency?: string): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...(currency
      ? { style: "currency", currency, currencyDisplay: "code" }
      : {}),
  }).format(amount);
}
