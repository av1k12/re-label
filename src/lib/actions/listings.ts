"use server";

import { notFound, redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { isRedirectError } from "@/lib/http";
import { parseListingForm, type ParsedListing } from "@/lib/listing-form";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";
import { deleteStoredImage, filesFromForm, saveListingImage } from "@/lib/storage";
import { deriveListingStatus } from "@/lib/holds";
import { countListingForPromo } from "@/lib/promo";
import { listingIsPublic, notifyInitialWatches } from "@/lib/initial-watches";
import { emailVerified } from "@/lib/verification";

export type ListingFormState = { error: string | null };

const MAX_IMAGES = 5;

function isNextControlFlow(error: unknown) {
  if (typeof error !== "object" || error === null || !("digest" in error)) return false;
  const digest = String((error as { digest: unknown }).digest);
  return digest.startsWith("NEXT_NOT_FOUND") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK");
}

export async function saveListing(
  _state: ListingFormState,
  formData: FormData,
): Promise<ListingFormState> {
  const user = await requireUser();
  const parsed = parseListingForm(formData);
  if ("error" in parsed) return { error: parsed.error ?? "Check the form and try again." };
  const input = parsed.listing;
  if (!input) return { error: "Check the form and try again." };

  const listingId = String(formData.get("listingId") ?? "");
  const intent = String(formData.get("intent") ?? "draft");
  if (intent === "publish" && !emailVerified(user)) {
    return { error: "Verify your email before publishing a listing." };
  }
  const files = filesFromForm(formData);

  try {
    if (listingId) {
      const listing = await prisma.listing.findUnique({
        where: { id: listingId },
        include: { images: true },
      });
      if (!listing || listing.sellerId !== user.id) notFound();
      if (listing.status === "sold" || listing.quantity === 0) {
        return { error: "Sold listings stay as they are." };
      }
      if (input.quantity < listing.held) {
        return { error: "Quantity can't drop below the number of checkouts in progress." };
      }

      const keepIds = new Set(formData.getAll("keepImage").map(String));
      const kept = listing.images.filter((image) => keepIds.has(image.id));
      const removed = listing.images.filter((image) => !keepIds.has(image.id));
      if (kept.length + files.length > MAX_IMAGES) {
        return { error: `Use up to ${MAX_IMAGES} photos.` };
      }

      let status = listing.status;
      if (intent === "publish") {
        status = deriveListingStatus(input.quantity, listing.held);
      } else if (intent === "draft") {
        if (listing.held > 0) return { error: "Wait until the open checkout finishes before unpublishing." };
        status = "draft";
      } else if (listing.status !== "draft") {
        status = deriveListingStatus(input.quantity, listing.held);
      }

      if (status !== "draft" && kept.length + files.length < 1) {
        return { error: "Add a photo before publishing." };
      }

      const uploaded: string[] = [];
      try {
        for (const file of files) uploaded.push(await saveListingImage(file));
      } catch (error) {
        await Promise.all(uploaded.map((url) => deleteStoredImage(url)));
        return { error: error instanceof Error ? error.message : "Couldn't save that photo." };
      }

      await prisma.$transaction(async (tx) => {
        await tx.listing.update({
          where: { id: listing.id },
          data: {
            ...input,
            status,
            reservedUntil: status === "reserved" ? listing.reservedUntil : null,
          },
        });
        if (removed.length > 0) {
          await tx.listingImage.deleteMany({ where: { id: { in: removed.map((image) => image.id) } } });
        }
        const ordered = [...kept.map((image) => image.id)];
        for (const [index, id] of ordered.entries()) {
          await tx.listingImage.update({ where: { id }, data: { sortOrder: index } });
        }
        if (uploaded.length > 0) {
          await tx.listingImage.createMany({
            data: uploaded.map((url, index) => ({
              listingId: listing.id,
              url,
              sortOrder: ordered.length + index,
            })),
          });
        }
      });
      await Promise.all(removed.map((image) => deleteStoredImage(image.url)));
      const nowPublic = listingIsPublic(status);
      const initialsChanged = input.initials !== listing.initials;
      const publishing = intent === "publish";
      if (nowPublic && !listingIsPublic(listing.status)) {
        await countListingForPromo(listing.id);
      }
      if (nowPublic && (!listingIsPublic(listing.status) || initialsChanged || publishing)) {
        await notifyInitialWatches({
          id: listing.id,
          initials: input.initials,
          title: input.title,
          priceCents: input.priceCents,
          sellerEmail: user.email,
        });
      }
      revalidatePath("/");
      revalidatePath(`/listing/${listing.id}`);
      revalidatePath("/account/listings");
      redirect(status === "draft" ? "/account/listings" : `/listing/${listing.id}`);
    }

    if (files.length > MAX_IMAGES) return { error: `Use up to ${MAX_IMAGES} photos.` };
    const publish = intent === "publish";
    if (publish && files.length < 1) return { error: "Add a photo before publishing." };

    const status = publish ? "active" : "draft";
    const createdId = await createListingRecord(user.id, input, files, status);
    if (listingIsPublic(status)) {
      await countListingForPromo(createdId);
      await notifyInitialWatches({
        id: createdId,
        initials: input.initials,
        title: input.title,
        priceCents: input.priceCents,
        sellerEmail: user.email,
      });
    }
    revalidatePath("/");
    revalidatePath("/account/listings");
    redirect(status === "draft" ? "/account/listings" : `/listing/${createdId}`);
  } catch (error) {
    if (isRedirectError(error) || isNextControlFlow(error)) throw error;
    return { error: error instanceof Error ? error.message : "Couldn't save the listing." };
  }
}

async function createListingRecord(sellerId: string, input: ParsedListing, files: File[], status: string) {
  const uploaded: string[] = [];
  try {
    for (const file of files) uploaded.push(await saveListingImage(file));
  } catch (error) {
    await Promise.all(uploaded.map((url) => deleteStoredImage(url)));
    throw error;
  }

  const listing = await prisma.listing.create({
    data: {
      sellerId,
      ...input,
      status,
      images: {
        create: uploaded.map((url, index) => ({ url, sortOrder: index })),
      },
    },
  });
  return listing.id;
}

export async function deleteListing(formData: FormData) {
  const user = await requireUser();
  const listingId = String(formData.get("listingId") ?? "");
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: { images: true, _count: { select: { orders: true } } },
  });
  if (!listing || listing.sellerId !== user.id) notFound();
  if (listing.held > 0) {
    redirect("/account/listings?error=A%20buyer%20is%20checking%20out.%20Try%20again%20in%20a%20few%20minutes");
  }

  if (listing._count.orders > 0) {
    await prisma.listing.update({
      where: { id: listing.id },
      data: { status: "removed", quantity: 0, reservedUntil: null },
    });
    await Promise.all(listing.images.map((image) => deleteStoredImage(image.url)));
  } else {
    await prisma.listing.delete({ where: { id: listing.id } });
    await Promise.all(listing.images.map((image) => deleteStoredImage(image.url)));
  }

  revalidatePath("/");
  revalidatePath("/account");
  revalidatePath("/account/listings");
  revalidatePath(`/listing/${listing.id}`);
  revalidatePath(`/seller/${user.id}`);
  refresh();
  redirect("/account/listings");
}

export async function toggleSaved(formData: FormData) {
  const listingId = String(formData.get("listingId") ?? "");
  const user = await requireUser();
  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing || listing.status === "draft") notFound();

  const { allowed } = await checkRateLimit(`saved:${user.id}`, 30, 60 * 60 * 1000);
  if (!allowed) {
    revalidatePath(`/listing/${listingId}`);
    return;
  }

  const existing = await prisma.savedListing.findUnique({
    where: { userId_listingId: { userId: user.id, listingId } },
  });
  if (existing) {
    await prisma.savedListing.delete({ where: { id: existing.id } });
  } else {
    await prisma.savedListing.create({ data: { userId: user.id, listingId } });
  }
  revalidatePath(`/listing/${listingId}`);
  revalidatePath("/account");
}
