"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isRedirectError } from "@/lib/http";
import { encryptMessageField, messageEncryptionConfigured } from "@/lib/message-crypto";
import { deleteMessageCipher, messageImageType, uploadMessageCipher } from "@/lib/message-images";
import {
  findConversation,
  MESSAGE_MAX,
  notifyMessageRecipient,
  otherPerson,
  recipientAlreadyUnread,
} from "@/lib/messages";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";

const OPENABLE = new Set(["active", "reserved", "sold"]);

export type MessageState = { error: string | null; sent: number };

function isUnique(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export async function openSellerThread(formData: FormData) {
  const user = await requireUser();
  const listingId = String(formData.get("listingId") ?? "");
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, sellerId: true, status: true },
  });
  if (!listing || listing.sellerId === user.id) notFound();

  const existing = await prisma.conversation.findUnique({
    where: { listingId_buyerId: { listingId: listing.id, buyerId: user.id } },
  });
  if (existing) redirect(`/account/messages/${existing.id}`);
  if (!OPENABLE.has(listing.status)) notFound();

  try {
    const created = await prisma.conversation.create({
      data: { listingId: listing.id, buyerId: user.id, sellerId: listing.sellerId },
    });
    redirect(`/account/messages/${created.id}`);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (!isUnique(error)) throw error;
    const conversation = await prisma.conversation.findUnique({
      where: { listingId_buyerId: { listingId: listing.id, buyerId: user.id } },
    });
    if (!conversation) throw error;
    redirect(`/account/messages/${conversation.id}`);
  }
}

export async function sendMessage(_state: MessageState, formData: FormData): Promise<MessageState> {
  const user = await requireUser();
  if (!messageEncryptionConfigured()) {
    return { error: "Messages are not available yet.", sent: 0 };
  }

  const conversationId = String(formData.get("conversationId") ?? "");
  const conversation = await findConversation(conversationId, user.id);
  if (!conversation) notFound();

  const body = String(formData.get("body") ?? "").trim();
  const image = formData.get("image");
  const file = image instanceof File && image.size > 0 ? image : null;
  if (!body && !file) return { error: "Write a message or add a photo.", sent: 0 };
  if (body.length > MESSAGE_MAX) return { error: "Keep the message under 2,000 characters.", sent: 0 };

  let imageType: string | null = null;
  if (file) {
    try {
      imageType = await messageImageType(file);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Use a JPG, PNG, or WebP image.", sent: 0 };
    }
  }

  const limited = await checkRateLimit(`message:${user.id}`, 10, 60 * 60 * 1000);
  if (!limited.allowed) {
    return { error: "You're sending messages too quickly. Try again later.", sent: 0 };
  }

  const messageId = randomUUID();
  const recipient = otherPerson(conversation, user.id);
  const alreadyUnread = await recipientAlreadyUnread(conversation.id, recipient.id);
  let imagePath: string | null = null;

  try {
    const text = body ? encryptMessageField(Buffer.from(body, "utf8"), messageId, "body") : null;
    let imageIv: Uint8Array<ArrayBuffer> | null = null;
    if (file && imageType) {
      const encrypted = encryptMessageField(new Uint8Array(await file.arrayBuffer()), messageId, "image");
      imagePath = await uploadMessageCipher(encrypted.ciphertext);
      imageIv = encrypted.iv;
    }
    await prisma.message.create({
      data: {
        id: messageId,
        conversationId: conversation.id,
        senderId: user.id,
        bodyCipher: text?.ciphertext ?? null,
        bodyIv: text?.iv ?? null,
        imagePath,
        imageIv,
        imageType,
      },
    });
  } catch (error) {
    if (imagePath) {
      const saved = await prisma.message.findUnique({ where: { id: messageId }, select: { id: true } });
      if (!saved) await deleteMessageCipher(imagePath).catch(() => undefined);
    }
    console.error(error);
    return { error: "The message could not be sent.", sent: 0 };
  }

  await prisma.$executeRaw`UPDATE "Conversation" SET "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ${conversation.id}`;
  if (!alreadyUnread) {
    await notifyMessageRecipient({
      conversationId: conversation.id,
      recipientEmail: recipient.email,
      senderName: user.name,
      listingInitials: conversation.listing.initials,
      listingTitle: conversation.listing.title,
    });
  }

  revalidatePath("/account/messages");
  revalidatePath(`/account/messages/${conversation.id}`);
  revalidatePath("/", "layout");
  revalidatePath("/account", "layout");
  return { error: null, sent: Date.now() };
}
