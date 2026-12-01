import { prisma } from "@/lib/prisma";

const unreadWhere = (sellerId: string) => ({
  listing: { sellerId },
  status: { in: ["paid", "shipped"] },
  sellerSeenAt: null,
});

export async function unreadSales(sellerId: string) {
  return prisma.order.findMany({
    where: unreadWhere(sellerId),
    include: { listing: true, buyer: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 8,
  });
}

export async function unreadSaleCount(sellerId: string) {
  return prisma.order.count({ where: unreadWhere(sellerId) });
}

export async function markSalesSeen(sellerId: string) {
  await prisma.order.updateMany({
    where: unreadWhere(sellerId),
    data: { sellerSeenAt: new Date() },
  });
}
