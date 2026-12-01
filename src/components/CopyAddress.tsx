"use client";

import { useState } from "react";
import { secondaryButton } from "@/lib/styles";

export function CopyAddress({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className={secondaryButton}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
        });
      }}
    >
      {copied ? "Copied" : "Copy address"}
    </button>
  );
}
