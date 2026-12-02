import { listThreadMessages } from "@/lib/thread-messages";
import { markConversationRead } from "@/lib/messages";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/session";

export async function GET(_request: Request, context: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await context.params;
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, buyerId: true, sellerId: true },
  });
  const allowed = conversation && (conversation.buyerId === user.id || conversation.sellerId === user.id);
  if (!allowed) return Response.json({ error: "Not found." }, { status: 404 });

  const read = await prisma.conversationRead.findUnique({
    where: { conversationId_userId: { conversationId, userId: user.id } },
    select: { lastReadAt: true },
  });
  const unread = await prisma.message.findFirst({
    where: {
      conversationId,
      senderId: { not: user.id },
      ...(read ? { createdAt: { gt: read.lastReadAt } } : {}),
    },
    select: { id: true },
  });
  if (unread || !read) await markConversationRead(conversationId, user.id);

  const messages = await listThreadMessages(conversationId, user.id);
  return Response.json(
    { messages },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
