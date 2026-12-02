"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MessageComposer } from "@/components/MessageComposer";
import type { ThreadMessage } from "@/lib/thread-messages";

const POLL_MS = 1500;

export function MessageThread({
  conversationId,
  initialMessages,
}: {
  conversationId: string;
  initialMessages: ThreadMessage[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const seen = useRef(initialMessages.map((message) => message.id).join(","));

  const applyMessages = useCallback((next: ThreadMessage[]) => {
    const signature = next.map((message) => message.id).join(",");
    if (signature === seen.current) return;
    seen.current = signature;
    setMessages(next);
  }, []);

  const load = useCallback(async () => {
    const response = await fetch(`/api/messages/conversations/${conversationId}`, { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as { messages?: ThreadMessage[] };
    if (Array.isArray(data.messages)) applyMessages(data.messages);
  }, [applyMessages, conversationId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    function onVisible() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    function onScroll() {
      const distance = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      nearBottom.current = distance < 160;
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (photoId || !nearBottom.current) return;
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, photoId]);

  return (
    <div className="space-y-6">
      {messages.length === 0 ? (
        <p className="text-sm text-muted">No messages yet. Say hello.</p>
      ) : (
        <ol className="space-y-3">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} onOpenPhoto={setPhotoId} />
          ))}
        </ol>
      )}
      <MessageComposer
        conversationId={conversationId}
        onSent={() => {
          nearBottom.current = true;
          void load();
        }}
      />
      <div ref={bottomRef} />
      {photoId ? <PhotoViewer messageId={photoId} onClose={() => setPhotoId(null)} /> : null}
    </div>
  );
}

function MessageBubble({
  message,
  onOpenPhoto,
}: {
  message: ThreadMessage;
  onOpenPhoto: (messageId: string) => void;
}) {
  return (
    <li
      className={
        message.mine
          ? "ml-auto max-w-[36rem] rounded-lg bg-rose px-3 py-2 text-white"
          : "mr-auto max-w-[36rem] rounded-lg border border-line bg-white px-3 py-2"
      }
    >
      {message.locked ? (
        <p className="text-sm">This message could not be opened.</p>
      ) : message.text ? (
        <p className="whitespace-pre-wrap text-sm leading-6">{message.text}</p>
      ) : null}
      {message.hasImage ? (
        <button type="button" onClick={() => onOpenPhoto(message.id)} className="mt-2 block" aria-label="View photo">
          {/* The route decrypts the photo only for the two people in this thread. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/messages/${message.id}/image`}
            alt=""
            className="max-h-64 cursor-zoom-in rounded-md"
          />
        </button>
      ) : null}
      <MessageTime iso={message.createdAt} mine={message.mine} />
    </li>
  );
}

function MessageTime({ iso, mine }: { iso: string; mine: boolean }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    setLabel(
      new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
        new Date(iso),
      ),
    );
  }, [iso]);
  return <p className={`mt-1 text-xs ${mine ? "text-white/80" : "text-muted"}`}>{label || "\u00a0"}</p>;
}

function PhotoViewer({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      onClick={onClose}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 rounded-full bg-white px-4 py-2 text-sm font-semibold text-foreground"
      >
        Close
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/messages/${messageId}/image`}
        alt=""
        className="max-h-[90vh] max-w-[90vw] object-contain"
        onClick={(event) => event.stopPropagation()}
      />
    </div>,
    document.body,
  );
}
