export const MIN_INITIAL_CIRCLES = 3;
export const MAX_INITIALS = 6;

export function normalizeInitials(input: string) {
  return input.toUpperCase().replace(/[^A-Z]/g, "").slice(0, MAX_INITIALS);
}

export function visibleCircleCount(value: string) {
  if (value.length < MIN_INITIAL_CIRCLES) return MIN_INITIAL_CIRCLES;
  return Math.min(MAX_INITIALS, value.length + 1);
}

/** Traditional stitch order: first, last, middle. Only three letters rearrange. */
export function monogramInitials(initials: string) {
  if (initials.length !== 3) return initials;
  const [first, middle, last] = initials;
  return `${first}${last}${middle}`;
}

export function initialsMatchValues(initials: string) {
  const monogram = monogramInitials(initials);
  if (monogram === initials) return [initials];
  return [initials, monogram];
}
