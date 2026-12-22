/** A price with its currency sign, or the bare number when the currency is unknown. */
export function formatPrice(value: number, currency?: string | null, { round = false } = {}): string {
  const digits = round ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
  if (!currency) return value.toFixed(round ? 0 : 2);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, ...digits }).format(value);
}
