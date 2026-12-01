import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function datasourceUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  const next = new URL(url);
  if (!next.searchParams.has("connection_limit")) next.searchParams.set("connection_limit", "1");
  return next.toString();
}

const url = datasourceUrl();
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(url ? { datasources: { db: { url } } } : undefined);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
