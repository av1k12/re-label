export const GIFT_CENTS = 1000;
export const GIFT_LIMIT = 15;
export const GIFT_LISTINGS = 5;
export const GIFT_SALES = 2;
const MIN_CHARGE_CENTS = 50;

export function creditToApply(balanceCents: number, totalCents: number) {
  const balance = Math.max(0, balanceCents);
  const total = Math.max(0, totalCents);
  const requested = Math.min(balance, total);
  const due = total - requested;
  if (due > 0 && due < MIN_CHARGE_CENTS) return Math.max(0, total - MIN_CHARGE_CENTS);
  return requested;
}

export function sellerPayoutCents(amountCents: number, shippingCents: number, feeCents: number) {
  return amountCents - feeCents + shippingCents;
}

export function chargeSplit(amountCents: number, shippingCents: number, feeCents: number, creditCents: number) {
  const payout = sellerPayoutCents(amountCents, shippingCents, feeCents);
  const buyerPays = amountCents + shippingCents - creditCents;
  if (buyerPays >= payout) {
    return { buyerPays, applicationFee: buyerPays - payout, platformTransfer: 0 };
  }
  return { buyerPays, applicationFee: 0, platformTransfer: payout - buyerPays };
}

export function chargeLines(amountCents: number, shippingCents: number, creditCents: number) {
  let item = amountCents;
  let shipping = shippingCents;
  let credit = creditCents;
  const itemOff = Math.min(item, credit);
  item -= itemOff;
  credit -= itemOff;
  shipping -= Math.min(shipping, credit);
  return { item, shipping };
}
