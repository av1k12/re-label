export function formatMoney(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function percentOff(originalCents: number, priceCents: number) {
  if (originalCents <= 0) return 0;
  return Math.round(((originalCents - priceCents) / originalCents) * 100);
}

export function dollarsToCents(input: string) {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [dollars, fraction = ""] = trimmed.split(".");
  const cents = Number((fraction + "00").slice(0, 2));
  return Number(dollars) * 100 + cents;
}

export function centsToDollarInput(cents: number) {
  return (cents / 100).toFixed(2);
}

export function platformFeeBps() {
  const parsed = Number(process.env.PLATFORM_FEE_BPS ?? "800");
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 5000) return 800;
  return Math.round(parsed);
}

export function platformFeeCents(priceCents: number) {
  return Math.round((priceCents * platformFeeBps()) / 10000);
}

export function feePercentLabel() {
  const bps = platformFeeBps();
  const percent = bps / 100;
  return Number.isInteger(percent) ? `${percent}%` : `${percent.toFixed(1)}%`;
}
