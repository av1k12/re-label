import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose text-[11px] font-semibold tracking-tight text-white" aria-hidden>
        R | L
      </span>
      <span className="flex flex-col">
        <span className="font-serif text-xl leading-none tracking-tight">
          <span className="text-rose">Re</span>
          <span className="text-teal">-Label</span>
        </span>
        <span className="font-script text-base leading-none text-script sm:text-lg">for your letters</span>
      </span>
    </Link>
  );
}
