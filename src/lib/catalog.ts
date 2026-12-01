export const DEPARTMENTS = [
  { slug: "clothing", label: "Clothing" },
  { slug: "bags", label: "Bags" },
  { slug: "home", label: "Home and decor" },
  { slug: "accessories", label: "Accessories" },
  { slug: "stationery", label: "Stationery" },
  { slug: "other", label: "Other" },
] as const;

export const CONDITIONS = ["New", "Like new", "Good", "Fair"] as const;

export type DepartmentSlug = (typeof DEPARTMENTS)[number]["slug"];
export type Condition = (typeof CONDITIONS)[number];

export function departmentLabel(slug: string) {
  return DEPARTMENTS.find((department) => department.slug === slug)?.label ?? slug;
}

export function isDepartment(value: string): value is DepartmentSlug {
  return DEPARTMENTS.some((department) => department.slug === value);
}

export function isCondition(value: string): value is Condition {
  return CONDITIONS.some((condition) => condition === value);
}
