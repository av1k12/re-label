import { isCondition, isDepartment, isSize } from "@/lib/catalog";
import { normalizeInitials } from "@/lib/initials";
import { dollarsToCents } from "@/lib/money";

export type ParsedListing = {
  initials: string;
  title: string;
  description: string;
  department: string;
  condition: string;
  size: string;
  priceCents: number;
  shippingCents: number;
  quantity: number;
};

export function parseListingForm(formData: FormData) {
  const initials = normalizeInitials(String(formData.get("initials") ?? ""));
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const department = String(formData.get("department") ?? "");
  const condition = String(formData.get("condition") ?? "");
  const size = String(formData.get("size") ?? "").trim() || "Not applicable";
  const priceCents = dollarsToCents(String(formData.get("price") ?? ""));
  const shippingCents = dollarsToCents(String(formData.get("shipping") ?? ""));
  const quantity = Number(String(formData.get("quantity") ?? ""));

  if (initials.length < 1) return { error: "Add at least one initial." };
  if (title.length < 3 || title.length > 80) {
    return { error: "Give the item a title between 3 and 80 characters." };
  }
  if (description.length < 10 || description.length > 4000) {
    return { error: "Describe the item in 10 to 4000 characters." };
  }
  if (!isDepartment(department)) return { error: "Choose a department." };
  if (!isCondition(condition)) return { error: "Choose a condition." };
  if (!isSize(size)) return { error: "Choose a size." };
  if (priceCents === null || priceCents < 100) {
    return { error: "Enter an item price of at least $1.00." };
  }
  if (priceCents > 1_000_000) {
    return { error: "Enter an item price of $10,000 or less." };
  }
  if (shippingCents === null) return { error: "Enter a shipping price, or 0 for free shipping." };
  if (shippingCents > 50_000) {
    return { error: "Enter a shipping price of $500 or less." };
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return { error: "Quantity must be a whole number from 1 to 99." };
  }

  const listing: ParsedListing = {
    initials,
    title,
    description,
    department,
    condition,
    size,
    priceCents,
    shippingCents,
    quantity,
  };
  return { listing };
}
