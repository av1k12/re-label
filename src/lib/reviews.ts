import { prisma } from "@/lib/prisma";

export async function sellerRating(sellerId: string) {
  const summary = await prisma.review.aggregate({
    where: { sellerId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  return {
    average: summary._avg.rating,
    count: summary._count.rating,
  };
}
