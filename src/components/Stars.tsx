function formatRating(average: number | null, count: number) {
  if (!count || average === null) return null;
  const rounded = Math.round(average * 10) / 10;
  return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
}

export function Stars({
  average,
  count,
  summary = true,
}: {
  average: number | null;
  count: number;
  summary?: boolean;
}) {
  const label = formatRating(average, count);
  if (!label || average === null) {
    return <span className="text-sm text-muted">No reviews yet</span>;
  }
  const filled = Math.max(0, Math.min(5, Math.round(average)));
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="tracking-tight text-rose" aria-hidden="true">
        {"★".repeat(filled)}
        {"☆".repeat(5 - filled)}
      </span>
      {summary ? (
        <>
          <span className="font-semibold">{label}</span>
          <span className="text-muted">({count})</span>
        </>
      ) : null}
    </span>
  );
}
