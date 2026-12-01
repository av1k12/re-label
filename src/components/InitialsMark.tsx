export function InitialsMark({
  initials,
  size = "md",
}: {
  initials: string;
  size?: "sm" | "md" | "lg";
}) {
  const dimension = size === "lg" ? "h-12 w-12 text-lg" : size === "sm" ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm";
  return (
    <span className="inline-flex flex-wrap gap-1.5" aria-label={`Initials ${initials}`}>
      {initials.split("").map((letter, index) => (
        <span
          key={`${letter}-${index}`}
          className={`grid place-items-center rounded-full bg-rose font-semibold text-white ${dimension}`}
        >
          {letter}
        </span>
      ))}
    </span>
  );
}
