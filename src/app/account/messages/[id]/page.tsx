import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MessageComposer } from "@/components/MessageComposer";
import { findConversation, markConversationRead, messageText, otherPerson } from "@/lib/messages";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Message" };

export default function MessageThreadPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading message…</p>}>
      <MessageThread params={params} />
    </Suspense>
  );
}

async function MessageThread({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const user = await requireUser();
  const { id } = await params;
  const conversation = await findConversation(id, user.id);
  if (!conversation) notFound();
  await markConversationRead(conversation.id, user.id);

  const messages = await prisma.message.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "asc" },
  });
  const other = otherPerson(conversation, user.id);
  const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted">
          <Link href="/account/messages" className="hover:text-rose">
            Messages
          </Link>
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{other.name}</h1>
        <p className="mt-1 text-sm">
          {conversation.listing.status === "removed" ? (
            <span>
              {conversation.listing.initials} {conversation.listing.title}
            </span>
          ) : (
            <Link href={`/listing/${conversation.listing.id}`} className="font-medium text-rose">
              {conversation.listing.initials} {conversation.listing.title}
            </Link>
          )}
        </p>
      </div>
      {messages.length === 0 ? (
        <p className="text-sm text-muted">No messages yet. Say hello.</p>
      ) : (
        <ol className="space-y-3">
          {messages.map((message) => {
            const mine = message.senderId === user.id;
            let text = "";
            let locked = false;
            try {
              text = messageText(message);
            } catch {
              locked = true;
            }
            return (
              <li
                key={message.id}
                className={
                  mine
                    ? "ml-auto max-w-[36rem] rounded-lg bg-rose px-3 py-2 text-white"
                    : "mr-auto max-w-[36rem] rounded-lg border border-line bg-white px-3 py-2"
                }
              >
                {locked ? (
                  <p className="text-sm">This message could not be opened.</p>
                ) : text ? (
                  <p className="whitespace-pre-wrap text-sm leading-6">{text}</p>
                ) : null}
                {message.imagePath ? (
                  // The route decrypts the photo only for the two people in this thread.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/messages/${message.id}/image`}
                    alt=""
                    className="mt-2 max-h-80 rounded-md"
                  />
                ) : null}
                <p className={`mt-1 text-xs ${mine ? "text-white/80" : "text-muted"}`}>{when.format(message.createdAt)}</p>
              </li>
            );
          })}
        </ol>
      )}
      <MessageComposer conversationId={conversation.id} />
    </div>
  );
}
