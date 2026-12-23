"use client";

import { startTransition, useActionState, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { saveListing, type ListingFormState } from "@/lib/actions/listings";
import { DeleteListingButton } from "@/components/DeleteListingButton";
import { InitialsInput } from "@/components/InitialsInput";
import { CONDITIONS, DEPARTMENTS, SIZES } from "@/lib/catalog";
import { centsToDollarInput } from "@/lib/money";
import { primaryButton, secondaryButton, textArea, textInput } from "@/lib/styles";

const initialState: ListingFormState = { error: null };

export type SellFormValues = {
  id?: string;
  initials: string;
  title: string;
  description: string;
  department: string;
  condition: string;
  size: string;
  priceCents: number;
  shippingCents: number;
  quantity: number;
  status: string;
  images: { id: string; url: string }[];
};

export function SellForm({ listing, feeLabel }: { listing?: SellFormValues; feeLabel: string }) {
  const [state, action, pending] = useActionState(saveListing, initialState);
  const [initials, setInitials] = useState(listing?.initials ?? "");
  const [photoNames, setPhotoNames] = useState<string[]>([]);
  const [keptIds, setKeptIds] = useState(() => listing?.images.map((image) => image.id) ?? []);
  const hasPhoto = photoNames.length > 0 || keptIds.length > 0;
  const photosRef = useRef<HTMLInputElement>(null);
  const active = listing?.status === "active" || listing?.status === "reserved";

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter instanceof HTMLElement ? submitter : null);
    startTransition(() => {
      action(data);
    });
  }

  function onPhotos(event: ChangeEvent<HTMLInputElement>) {
    setPhotoNames(Array.from(event.target.files ?? []).map((file) => file.name));
  }

  const formId = "sell-form";

  return (
    <>
    <form id={formId} className="space-y-5" onSubmit={onSubmit}>
      {listing?.id ? <input type="hidden" name="listingId" value={listing.id} /> : null}
      <input type="hidden" name="initials" value={initials} />
      {state.error ? (
        <p className="rounded-md border border-danger/30 bg-white px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}

      <div>
        <p className="text-sm font-medium">Initials</p>
        <p className="mb-2 text-sm text-muted">These letters are saved on their own, separate from the title.</p>
        <InitialsInput value={initials} onChange={setInitials} />
      </div>

      <label className="block text-sm font-medium">
        Title
        <input name="title" required defaultValue={listing?.title ?? ""} maxLength={80} className={`${textInput} mt-1`} />
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium">
          Department
          <select
            name="department"
            defaultValue={listing?.department ?? "clothing"}
            className={`${textInput} mt-1`}
          >
            {DEPARTMENTS.map((department) => (
              <option key={department.slug} value={department.slug}>
                {department.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Condition
          <select name="condition" defaultValue={listing?.condition ?? "Good"} className={`${textInput} mt-1`}>
            {CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>
                {condition}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Size
          <select name="size" defaultValue={listing?.size ?? "Not applicable"} className={`${textInput} mt-1`}>
            {SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <label className="block text-sm font-medium">
          Price (USD)
          <input
            name="price"
            inputMode="decimal"
            required
            defaultValue={listing ? centsToDollarInput(listing.priceCents) : ""}
            placeholder="28.00"
            className={`${textInput} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          Shipping (USD)
          <input
            name="shipping"
            inputMode="decimal"
            required
            defaultValue={listing ? centsToDollarInput(listing.shippingCents) : "0.00"}
            className={`${textInput} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          Quantity
          <input
            name="quantity"
            type="number"
            min={1}
            max={99}
            required
            defaultValue={listing?.quantity ?? 1}
            className={`${textInput} mt-1`}
          />
        </label>
      </div>

      <label className="block text-sm font-medium">
        Description
        <textarea
          name="description"
          required
          defaultValue={listing?.description ?? ""}
          className={`${textArea} mt-1`}
        />
      </label>

      {listing && listing.images.length > 0 ? (
        <fieldset>
          <legend className="text-sm font-medium">Current photos</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {listing.images.map((image) => (
              <label key={image.id} className="block text-xs text-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt="" className="h-24 w-24 rounded-md border border-line object-cover" />
                <span className="mt-1 flex items-center gap-1">
                  <input
                    type="checkbox"
                    name="keepImage"
                    value={image.id}
                    defaultChecked
                    onChange={(event) => {
                      setKeptIds((current) =>
                        event.target.checked
                          ? [...current, image.id]
                          : current.filter((id) => id !== image.id),
                      );
                    }}
                  />
                  Keep
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div>
        <p className="text-sm font-medium">Photos</p>
        <input
          ref={photosRef}
          name="images"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={onPhotos}
        />
        <button type="button" className={`${secondaryButton} mt-1`} onClick={() => photosRef.current?.click()}>
          Add photos
        </button>
        <p className="mt-2 text-sm text-foreground">
          {photoNames.length > 0 ? photoNames.join(", ") : "No photo selected yet."}
        </p>
        <p className="mt-1 text-xs text-muted">Up to 5 photos, JPG, PNG, or WebP, 4MB each.</p>
      </div>

      <p className="text-sm text-muted">
        Re-Label keeps {feeLabel} of the item price. You receive the rest, plus whatever the buyer pays for
        shipping. Buyers can purchase after you add a bank account.
      </p>

    </form>
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <div className="flex flex-wrap gap-3">
        {active ? (
          <button type="submit" form={formId} name="intent" value="save" disabled={pending} className={primaryButton}>
            {pending ? "Saving…" : "Save changes"}
          </button>
        ) : (
          <>
            <button type="submit" form={formId} name="intent" value="draft" disabled={pending} className={secondaryButton}>
              Save draft
            </button>
            <button type="submit" form={formId} name="intent" value="publish" disabled={pending || !hasPhoto} className={primaryButton}>
              {pending ? "Saving…" : "Publish"}
            </button>
          </>
        )}
      </div>
      {listing?.id ? (
        <div className="ml-auto">
          <DeleteListingButton listingId={listing.id} prominent />
        </div>
      ) : null}
    </div>
    </>
  );
}
