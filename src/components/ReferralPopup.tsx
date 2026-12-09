"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CopyInviteLink } from "@/components/CopyInviteLink";
import { primaryButton } from "@/lib/styles";

const STORAGE_KEY = "relabel-referral-popup-seen";
const HIDDEN_PREFIXES = ["/signin", "/signup", "/admin"];

export function ReferralPopup({ signedIn, referralCode }: { signedIn: boolean; referralCode: string | null }) {
  const pathname = usePathname();
  const hidden = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (hidden) return;
    let seen = false;
    try {
      seen = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      seen = true;
    }
    if (seen) return;
    const timer = window.setTimeout(() => setOpen(true), 1500);
    return () => window.clearTimeout(timer);
  }, [hidden]);

  function close() {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Storage can be blocked; the popup then simply shows once per page load.
    }
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || hidden) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="referral-popup-title"
        className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-xl text-muted hover:bg-blush"
        >
          ×
        </button>
        <p className="text-sm font-semibold text-rose">Welcome to Re-Label</p>
        <h2 id="referral-popup-title" className="mt-2 font-serif text-2xl font-medium">
          Refer a friend, ship free
        </h2>
        <p className="mt-2 text-sm text-muted">
          Invite a friend. When they buy, your next order ships free, and so does theirs.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          {signedIn && referralCode ? (
            <CopyInviteLink code={referralCode} className={`${primaryButton} w-full`} />
          ) : (
            <Link href="/signup" onClick={close} className={`${primaryButton} w-full`}>
              Create account to get your link
            </Link>
          )}
          <button type="button" onClick={close} className="h-11 text-sm font-medium text-muted hover:text-foreground">
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
