"use client";

import { useState } from "react";
import { primaryButton } from "@/lib/styles";

export function CopyInviteLink({ code, className = primaryButton }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const link = `${window.location.origin}/signup?ref=${encodeURIComponent(code)}`;
        void navigator.clipboard.writeText(link).then(() => setCopied(true));
      }}
    >
      {copied ? "Link copied" : "Copy invite link"}
    </button>
  );
}
