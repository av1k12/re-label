import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { messageText } from "@/lib/messages";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Messages" };

export default function MessagesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading messages…</p>}>
      <MessagesContent />
    </Suspense>
  );
}

async function MessagesContent() {
  await connection();
  const user = await requireUser();
  const conversations = await prisma.conversation.findMany({
    where: { OR: [{ buyerId: user.id }, { sellerId: user.id }] },
    include: {
      listing: { select: { initials: true, title: true } },
      buyer: { select: { id: true, name: true } },
      seller: { select: { id: true, name: true } },
      reads: { where: { userId: user.id }, select: { lastReadAt: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
      {conversations.length === 0 ? (
        <p className="text-sm text-muted">Message a seller from a listing and the thread will show up here.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {conversations.map((conversation) => {
            const other = conversation.buyerId === user.id ? conversation.seller : conversation.buyer;
            const latest = conversation.messages[0];
            const readAt = conversation.reads[0]?.lastReadAt;
            const unread = Boolean(latest && latest.senderId !== user.id && (!readAt || latest.createdAt > readAt));
            let preview = "No messages yet";
            if (latest) {
              try {
                const text = messageText(latest);
                preview = text || (latest.imagePath ? "Photo" : "Message");
              } catch {
                preview = "Message";
              }
            }
            return (
              <li key={conversation.id}>
                <Link href={`/account/messages/${conversation.id}`} className="block px-4 py-3 hover:bg-blush">
                  <p className="flex items-center justify-between gap-3">
                    <span className={unread ? "font-semibold" : "font-medium"}>{other.name}</span>
                    <span className="text-sm text-rose">
                      {conversation.listing.initials} {conversation.listing.title}
                    </span>
                  </p>
                  <p className={`mt-1 truncate text-sm ${unread ? "text-foreground" : "text-muted"}`}>{preview}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
