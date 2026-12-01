export function ImagePlaceholder({ initials, title }: { initials: string; title: string }) {
  return (
    <div
      role="img"
      aria-label={title}
      className="grid aspect-square place-items-center bg-blush font-serif text-3xl font-semibold tracking-wide text-rose"
    >
      {initials}
    </div>
  );
}
