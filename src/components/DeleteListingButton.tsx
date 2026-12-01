"use client";

import { deleteListing } from "@/lib/actions/listings";
import { secondaryButton } from "@/lib/styles";

export function DeleteListingButton({ listingId, prominent = false }: { listingId: string; prominent?: boolean }) {
  return (
    <form
      action={deleteListing}
      onSubmit={(event) => {
        if (!confirm("Delete this listing?")) event.preventDefault();
      }}
    >
      <input type="hidden" name="listingId" value={listingId} />
      <button type="submit" className={prominent ? secondaryButton : "text-sm font-semibold text-danger"}>
        Delete
      </button>
    </form>
  );
}
