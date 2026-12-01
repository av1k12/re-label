"use client";

import { useActionState, useEffect, useRef } from "react";
import { sendMessage, type MessageState } from "@/lib/actions/messages";
import { primaryButton, textArea } from "@/lib/styles";

const initialState: MessageState = { error: null, sent: 0 };

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const [state, action, pending] = useActionState(sendMessage, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.sent) formRef.current?.reset();
  }, [state.sent]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <input type="hidden" name="conversationId" value={conversationId} />
      <label className="block text-sm font-medium">
        Message
        <textarea name="body" maxLength={2000} rows={3} className={`${textArea} mt-1`} />
      </label>
      <label className="block text-sm font-medium">
        Photo
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm" />
      </label>
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
