import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MessageThread } from "@/components/MessageThread";
import { findConversation, markConversationRead, otherPerson } from "@/lib/messages";
import { listThreadMessages } from "@/lib/thread-messages";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Message" };

export default function MessageThreadPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading message…</p>}>
      <ThreadContent params={params} />
    </Suspense>
  );
}

async function ThreadContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const user = await requireUser();
  const { id } = await params;
  const conversation = await findConversation(id, user.id);
  if (!conversation) notFound();
  await markConversationRead(conversation.id, user.id);
  const messages = await listThreadMessages(conversation.id, user.id);
  const other = otherPerson(conversation, user.id);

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
      <MessageThread conversationId={conversation.id} initialMessages={messages} />
    </div>
  );
}
