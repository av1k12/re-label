"use client";

import { useActionState } from "react";
import Link from "next/link";
import { addToCart, type CartState } from "@/lib/actions/cart";
import { secondaryButton } from "@/lib/styles";

const initialState: CartState = { error: null, message: null };

export function AddToCartButton({ listingId }: { listingId: string }) {
  const [state, action, pending] = useActionState(addToCart, initialState);
  const inCart = state.message === "Already in your cart" || state.message === "Added to your cart";

  if (inCart) {
    return (
      <Link href="/cart" className={`${secondaryButton} w-full`}>
        {state.message === "Added to your cart" ? "Added to your cart — View cart" : "In your cart — View cart"}
      </Link>
    );
  }

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="listingId" value={listingId} />
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className={`${secondaryButton} w-full`}>
        {pending ? "Adding…" : "Add to Cart"}
      </button>
    </form>
  );
}
