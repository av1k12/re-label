import type { Prisma } from "@prisma/client";
import { departmentLabel, isDepartment } from "@/lib/catalog";
import { initialsMatchValues, monogramInitials, normalizeInitials } from "@/lib/initials";

export function listingFilters(input: { q?: string; initials?: string; department?: string }) {
  const q = (input.q ?? "").trim();
  const initials = normalizeInitials(input.initials ?? "");
  const department = input.department && isDepartment(input.department) ? input.department : "";

  const where: Prisma.ListingWhereInput = {
    status: { in: ["active", "reserved"] },
  };

  if (department) where.department = department;

  if (initials.length === 1) where.initials = { startsWith: initials };
  if (initials.length >= 2) {
    const matches = initialsMatchValues(initials);
    where.initials = matches.length === 1 ? matches[0] : { in: matches };
  }

  if (q) {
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

  return { q, initials, department, where };
}

export function resultsSummary(count: number, q: string, initials: string, department: string) {
  const noun = count === 1 ? "result" : "results";
  const parts = [`${count} ${noun}`];
  if (q) parts.push(`for “${q}”`);
  if (initials.length === 1) parts.push(`starting with ${initials}`);
  if (initials.length >= 2) {
    const monogram = monogramInitials(initials);
    const monogramNote = monogram === initials ? "" : `, including monogram ${monogram}`;
    parts.push(`for initials ${initials}${monogramNote}`);
  }
  if (department) parts.push(`in ${departmentLabel(department)}`);
  return parts.join(" ");
}
