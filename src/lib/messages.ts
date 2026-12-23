import { getOrigin } from "@/lib/http";
import { sendEmail } from "@/lib/email";
import { decryptMessageField } from "@/lib/message-crypto";
import { prisma } from "@/lib/prisma";

export const MESSAGE_MAX = 2000;

const participantSelect = { id: true, name: true, email: true } as const;

export async function findConversation(conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      listing: { select: { id: true, title: true, initials: true, status: true } },
      buyer: { select: participantSelect },
      seller: { select: participantSelect },
    },
  });
  if (!conversation) return null;
  if (conversation.buyerId !== userId && conversation.sellerId !== userId) return null;
  return conversation;
}

export function otherPerson(
  conversation: {
    buyerId: string;
    buyer: { id: string; name: string; email: string };
    seller: { id: string; name: string; email: string };
  },
  userId: string,
) {
  return conversation.buyerId === userId ? conversation.seller : conversation.buyer;
}

export function messageText(message: { id: string; bodyCipher: Uint8Array | null; bodyIv: Uint8Array | null }) {
  if (!message.bodyCipher || !message.bodyIv) return "";
  return decryptMessageField(message.bodyCipher, message.bodyIv, message.id, "body").toString("utf8");
}

export async function unreadMessageCount(userId: string) {
  const conversations = await prisma.conversation.findMany({
    where: { OR: [{ buyerId: userId }, { sellerId: userId }] },
    select: {
      reads: { where: { userId }, select: { lastReadAt: true } },
      messages: {
        where: { senderId: { not: userId } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
  return conversations.filter((conversation) => {
    const latest = conversation.messages[0];
    if (!latest) return false;
    const readAt = conversation.reads[0]?.lastReadAt;
    return !readAt || latest.createdAt > readAt;
  }).length;
}

export async function recipientAlreadyUnread(conversationId: string, recipientId: string) {
  const read = await prisma.conversationRead.findUnique({
    where: { conversationId_userId: { conversationId, userId: recipientId } },
  });
  const newer = await prisma.message.findFirst({
    where: {
      conversationId,
      senderId: { not: recipientId },
      ...(read ? { createdAt: { gt: read.lastReadAt } } : {}),
    },
    select: { id: true },
  });
  return Boolean(newer);
}

export async function markConversationRead(conversationId: string, userId: string) {
  const now = new Date();
  await prisma.conversationRead.upsert({
    where: { conversationId_userId: { conversationId, userId } },
    create: { conversationId, userId, lastReadAt: now },
    update: { lastReadAt: now },
  });
}

export async function notifyMessageRecipient(input: {
  conversationId: string;
  recipientEmail: string;
  senderName: string;
  listingInitials: string;
  listingTitle: string;
}) {
  try {
    // Cap notification emails to one per conversation per hour. The
    // newest message is the one being notified about; if the message
    // before it arrived within the last hour, the recipient was already
    // emailed about this conversation recently, so skip this one — the
    // in-app unread badge still surfaces the new message.
    const recent = await prisma.message.findMany({
      where: { conversationId: input.conversationId },
      orderBy: { createdAt: "desc" },
      take: 2,
      select: { createdAt: true },
    });
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    if (recent.length > 1 && recent[1].createdAt > hourAgo) return;

    const origin = await getOrigin();
    await sendEmail({
      to: input.recipientEmail,
      subject: `New message about ${input.listingTitle}`,
      text: [
        `${input.senderName} sent you a message about ${input.listingInitials} ${input.listingTitle}.`,
        `${origin}/account/messages/${input.conversationId}`,
      ].join("\n"),
    });
  } catch (error) {
    console.error("Message email failed", error);
  }
}
