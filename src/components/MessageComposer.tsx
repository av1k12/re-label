"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { sendMessage, type MessageState } from "@/lib/actions/messages";
import { primaryButton, secondaryButton, textArea } from "@/lib/styles";

const initialState: MessageState = { error: null, sent: 0 };

export function MessageComposer({ conversationId, onSent }: { conversationId: string; onSent: () => void }) {
  const [state, action, pending] = useActionState(sendMessage, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const handled = useRef(0);

  useEffect(() => {
    if (!state.sent || state.sent === handled.current) return;
    handled.current = state.sent;
    formRef.current?.reset();
    setFileName(null);
    onSent();
  }, [onSent, state.sent]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <input type="hidden" name="conversationId" value={conversationId} />
      <label className="block text-sm font-medium">
        Message
        <textarea name="body" maxLength={2000} rows={3} className={`${textArea} mt-1 min-h-24`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => fileRef.current?.click()} className={secondaryButton}>
          {fileName ? "Change photo" : "Add photo"}
        </button>
        <input
          ref={fileRef}
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
        />
        {fileName ? (
          <>
            <span className="max-w-48 truncate text-sm text-muted">{fileName}</span>
            <button
              type="button"
              className="text-sm font-semibold text-rose"
              onClick={() => {
                if (fileRef.current) fileRef.current.value = "";
                setFileName(null);
              }}
            >
              Remove
            </button>
          </>
        ) : null}
      </div>
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
