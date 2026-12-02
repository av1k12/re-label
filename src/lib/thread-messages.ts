import { messageText } from "@/lib/messages";
import { prisma } from "@/lib/prisma";

export type ThreadMessage = {
  id: string;
  mine: boolean;
  text: string;
  locked: boolean;
  hasImage: boolean;
  createdAt: string;
};

export async function listThreadMessages(conversationId: string, userId: string): Promise<ThreadMessage[]> {
  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
  });
  return messages.map((message) => {
    let text = "";
    let locked = false;
    try {
      text = messageText(message);
    } catch {
      locked = true;
    }
    return {
      id: message.id,
      mine: message.senderId === userId,
      text,
      locked,
      hasImage: Boolean(message.imagePath),
      createdAt: message.createdAt.toISOString(),
    };
  });
}
