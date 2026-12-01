"use client";

import { useFormStatus } from "react-dom";
import { primaryButton, secondaryButton } from "@/lib/styles";

export function MarkShippedButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${primaryButton} shrink-0 whitespace-nowrap`} disabled={pending}>
      {pending ? "Saving…" : "Mark shipped"}
    </button>
  );
}

export function RefundButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${secondaryButton} shrink-0 whitespace-nowrap`} disabled={pending}>
      {pending ? "Refunding…" : "Refund buyer"}
    </button>
  );
}
