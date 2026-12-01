"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export async function leaveReview(formData: FormData) {
  const user = await requireUser();
  const orderId = String(formData.get("orderId") ?? "");
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim().slice(0, 500);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    redirect("/account/orders?error=Choose%20a%20rating%20from%201%20to%205");
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { listing: true, review: true },
  });
  if (!order || order.buyerId !== user.id) {
    redirect("/account/orders?error=That%20order%20was%20not%20found");
  }
  if (order.status !== "paid" && order.status !== "shipped") {
    redirect("/account/orders?error=You%20can%20review%20this%20after%20the%20seller%20is%20paid");
  }
  if (order.review) {
    redirect("/account/orders?error=You%20already%20reviewed%20this%20order");
  }

  await prisma.review.create({
    data: {
      orderId: order.id,
      buyerId: user.id,
      sellerId: order.listing.sellerId,
      rating,
      comment,
    },
  });
  revalidatePath("/account/orders");
  revalidatePath(`/listing/${order.listingId}`);
  revalidatePath(`/seller/${order.listing.sellerId}`);
  redirect("/account/orders");
}
