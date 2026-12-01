import { decryptMessageField } from "@/lib/message-crypto";
import { downloadMessageCipher } from "@/lib/message-images";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/session";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(_request: Request, context: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await context.params;
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: { conversation: { select: { buyerId: true, sellerId: true } } },
  });
  if (!message?.imagePath || !message.imageIv || !message.imageType || !TYPES.has(message.imageType)) {
    return new Response(null, { status: 404 });
  }
  const allowed = message.conversation.buyerId === user.id || message.conversation.sellerId === user.id;
  if (!allowed) return new Response(null, { status: 404 });

  try {
    const cipher = await downloadMessageCipher(message.imagePath);
    const bytes = decryptMessageField(cipher, message.imageIv, message.id, "image");
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": message.imageType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
