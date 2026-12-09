import type { Prisma } from "@prisma/client";
import type Stripe from "stripe";

export type ShippingAddress = {
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

export function addressFromStripe(session: Stripe.Checkout.Session): ShippingAddress | null {
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  if (!address?.line1) return null;
  return {
    name: shipping?.name || session.customer_details?.name || "",
    line1: address.line1,
    line2: address.line2,
    city: address.city ?? "",
    state: address.state ?? "",
    postalCode: address.postal_code ?? "",
    country: address.country ?? "",
  };
}

export function addressFromForm(formData: FormData): ShippingAddress | null {
  const name = String(formData.get("shipName") ?? "").trim();
  const line1 = String(formData.get("line1") ?? "").trim();
  const line2 = String(formData.get("line2") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const state = String(formData.get("state") ?? "").trim().toUpperCase();
  const postalCode = String(formData.get("postalCode") ?? "").trim();
  if (!name || !line1 || !city || !/^[A-Z]{2}$/.test(state) || !/^\d{5}(-\d{4})?$/.test(postalCode)) {
    return null;
  }
  return { name, line1, line2: line2 || null, city, state, postalCode, country: "US" };
}

export function readAddress(value: Prisma.JsonValue | null): ShippingAddress | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, Prisma.JsonValue>;
  if (typeof record.line1 !== "string") return null;
  return {
    name: typeof record.name === "string" ? record.name : "",
    line1: record.line1,
    line2: typeof record.line2 === "string" ? record.line2 : null,
    city: typeof record.city === "string" ? record.city : "",
    state: typeof record.state === "string" ? record.state : "",
    postalCode: typeof record.postalCode === "string" ? record.postalCode : "",
    country: typeof record.country === "string" ? record.country : "",
  };
}

export function formatAddress(address: ShippingAddress) {
  return [
    address.name,
    address.line1,
    address.line2 ?? "",
    [address.city, address.state, address.postalCode].filter(Boolean).join(", "),
    address.country,
  ]
    .filter((line) => line.trim().length > 0)
    .join("\n");
}
