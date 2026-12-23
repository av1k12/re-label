import type { Prisma } from "@prisma/client";
import { departmentLabel, isDepartment } from "@/lib/catalog";
import { initialsMatchValues, monogramInitials, normalizeInitials } from "@/lib/initials";

export type ListingSort = "newest" | "price-asc" | "price-desc";

export function normalizeSort(value: string | undefined): ListingSort {
  if (value === "price-asc" || value === "price-desc") return value;
  return "newest";
}

export const SORT_LABELS: Record<ListingSort, string> = {
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
};

const SORT_ORDER: Record<ListingSort, Prisma.ListingOrderByWithRelationInput> = {
  newest: { createdAt: "desc" },
  "price-asc": { priceCents: "asc" },
  "price-desc": { priceCents: "desc" },
};

export function listingFilters(input: { q?: string; initials?: string; department?: string; sort?: string }) {
  const q = (input.q ?? "").trim();
  const initials = normalizeInitials(input.initials ?? "");
  const department = input.department && isDepartment(input.department) ? input.department : "";
  const sort = normalizeSort(input.sort);

  const where: Prisma.ListingWhereInput = {
    status: { in: ["active", "reserved"] },
  };

  if (department) where.department = department;

  if (initials.length === 1) where.initials = { startsWith: initials };
  if (initials.length >= 2) {
    // Prefix matching: typing a name matches items whose stored initials are
    // a prefix of what was typed ("EMM" finds stored "E" or "EM") and items
    // whose stored initials start with what was typed ("EM" finds "EMA").
    // The monogram rearrangement is checked the same way for 3-letter
    // searches, so "ABC" also finds stored "ACB".
    const matchValues = initialsMatchValues(initials);
    const prefixes = new Set<string>();
    for (const value of matchValues) {
      for (let length = 1; length <= value.length; length++) {
        prefixes.add(value.slice(0, length));
      }
    }
    const initialsOr: Prisma.ListingWhereInput[] = [
      { initials: { in: [...prefixes] } },
      ...matchValues.map((value) => ({ initials: { startsWith: value } })),
    ];
    const andConditions: Prisma.ListingWhereInput[] = [{ OR: initialsOr }];

    if (q) {
      const departmentSlugs = ["clothing", "bags", "home", "accessories", "stationery", "other"].filter(
        (slug) =>
          slug.includes(q.toLowerCase()) || departmentLabel(slug).toLowerCase().includes(q.toLowerCase()),
      );
      andConditions.push({
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          ...(departmentSlugs.length > 0 ? [{ department: { in: departmentSlugs } }] : []),
        ],
      });
    }

    where.AND = andConditions;
  } else if (q) {
    const departmentSlugs = ["clothing", "bags", "home", "accessories", "stationery", "other"].filter(
      (slug) =>
        slug.includes(q.toLowerCase()) || departmentLabel(slug).toLowerCase().includes(q.toLowerCase()),
    );
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      ...(departmentSlugs.length > 0 ? [{ department: { in: departmentSlugs } }] : []),
    ];
  }

  return { q, initials, department, sort, where, orderBy: SORT_ORDER[sort] };
}

export function resultsSummary(count: number, q: string, initials: string, department: string) {
  const noun = count === 1 ? "result" : "results";
  const parts = [`${count} ${noun}`];
  if (q) parts.push(`for “${q}”`);
  if (initials.length === 1) parts.push(`starting with ${initials}`);
  if (initials.length >= 2) {
    const monogram = monogramInitials(initials);
    const monogramNote = monogram === initials ? "" : `, including monogram ${monogram}`;
    parts.push(`matching initials ${initials}${monogramNote}`);
  }
  if (department) parts.push(`in ${departmentLabel(department)}`);
  return parts.join(" ");
}
