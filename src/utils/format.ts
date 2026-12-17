export function formatPrice(value: number, currency: string): string {
  if (!Number.isFinite(value)) return "-";
  if (currency === "KRW") {
    return `₩${Math.round(value).toLocaleString("en-US")}`;
  }
  return `HK$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.00%";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatSentiment(value: number): string {
  if (!Number.isFinite(value)) return "0.000";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(3)}`;
}

export function formatUtcShort(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return `${d.toISOString().slice(5, 10)} ${d.toISOString().slice(11, 16)} UTC`;
}
