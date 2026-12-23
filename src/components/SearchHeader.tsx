"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DEPARTMENTS, isDepartment } from "@/lib/catalog";
import { normalizeInitials } from "@/lib/initials";
import { InitialsInput } from "@/components/InitialsInput";

export function SearchHeader() {
  const router = useRouter();
  const params = useSearchParams();
  const paramQuery = params.get("q") ?? "";
  const paramInitials = normalizeInitials(params.get("initials") ?? "");
  const department = params.get("department") ?? "";
  const activeDepartment = isDepartment(department) ? department : "";
  const [query, setQuery] = useState(paramQuery);
  const [initials, setInitials] = useState(paramInitials);
  const [synced, setSynced] = useState({ paramQuery, paramInitials });
  if (synced.paramQuery !== paramQuery || synced.paramInitials !== paramInitials) {
    setSynced({ paramQuery, paramInitials });
    setQuery(paramQuery);
    setInitials(paramInitials);
  }

  function hrefFor(nextDepartment: string) {
    const next = new URLSearchParams();
    if (paramQuery) next.set("q", paramQuery);
    if (paramInitials) next.set("initials", paramInitials);
    if (nextDepartment) next.set("department", nextDepartment);
    const value = next.toString();
    return value ? `/?${value}` : "/";
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams();
    const trimmed = query.trim();
    if (trimmed) next.set("q", trimmed);
    if (initials) next.set("initials", initials);
    if (activeDepartment) next.set("department", activeDepartment);
    const value = next.toString();
    router.push(value ? `/?${value}` : "/");
  }

  return (
    <div>
      <form onSubmit={onSubmit} className="flex flex-col gap-2 pb-1 sm:gap-3">
        <div className="flex">
          <label className="sr-only" htmlFor="q">
            Search items
          </label>
          <input
            id="q"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sweatshirts, backpacks, pillows…"
            className="h-11 min-w-0 flex-1 rounded-l-full border border-line bg-white px-4 text-base outline-none focus:border-rose focus:ring-2 focus:ring-rose/15 sm:h-12 sm:px-5 md:text-sm"
          />
          <button
            type="submit"
            className="h-11 shrink-0 rounded-r-full bg-rose px-4 text-sm font-semibold text-white hover:bg-rose-hover sm:h-12"
          >
            Search
          </button>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <span className="text-xs font-semibold tracking-wide text-muted">Letters</span>
          <InitialsInput value={initials} onChange={setInitials} />
        </div>
      </form>
      <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 pt-1 md:mx-0 md:px-0 md:pb-3 md:pt-2" aria-label="Departments">
        <Link
          href={hrefFor("")}
          className={chipClass(activeDepartment === "")}
          aria-current={activeDepartment === "" ? "page" : undefined}
        >
          All
        </Link>
        {DEPARTMENTS.map((item) => (
          <Link
            key={item.slug}
            href={hrefFor(item.slug)}
            className={chipClass(activeDepartment === item.slug)}
            aria-current={activeDepartment === item.slug ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function chipClass(active: boolean) {
  return active
    ? "shrink-0 rounded-full bg-blush px-3 py-2 text-sm font-semibold text-rose"
    : "shrink-0 rounded-full px-3 py-2 text-sm text-muted hover:bg-blush hover:text-foreground";
}

export function SearchHeaderFallback() {
  return (
    <div aria-hidden="true">
      <div className="flex flex-col gap-2 pb-1 sm:gap-3">
        <div className="h-11 animate-pulse rounded-full bg-gray-200 sm:h-12" />
        <div className="flex items-center gap-3">
          <div className="h-4 w-10 animate-pulse rounded bg-gray-200" />
          <div className="h-9 w-32 animate-pulse rounded-full bg-gray-200" />
        </div>
      </div>
      <div className="flex gap-1 overflow-hidden px-0 pb-2 pt-1 md:pb-3 md:pt-2">
        {[64, 84, 56, 64, 104, 92, 64].map((width, index) => (
          <div
            key={index}
            style={{ width }}
            className="h-9 shrink-0 animate-pulse rounded-full bg-gray-200"
          />
        ))}
      </div>
    </div>
  );
}
