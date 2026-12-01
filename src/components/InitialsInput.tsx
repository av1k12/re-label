"use client";

import { useRef } from "react";
import { MAX_INITIALS, visibleCircleCount } from "@/lib/initials";

type InitialsInputProps = {
  value: string;
  onChange: (value: string) => void;
};

export function InitialsInput({ value, onChange }: InitialsInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const count = visibleCircleCount(value);

  function commit(next: string, focusIndex: number | null) {
    const normalized = next.toUpperCase().replace(/[^A-Z]/g, "").slice(0, MAX_INITIALS);
    onChange(normalized);
    if (focusIndex === null) return;
    const target = Math.min(focusIndex, visibleCircleCount(normalized) - 1);
    requestAnimationFrame(() => refs.current[target]?.focus());
  }

  function writeAt(index: number, raw: string) {
    const char = raw.toUpperCase().replace(/[^A-Z]/g, "").slice(-1);
    if (raw && !char) return;
    if (!char) {
      commit(value.slice(0, index) + value.slice(index + 1), Math.max(0, index - 1));
      return;
    }
    const writeIndex = Math.min(index, value.length);
    const chars = value.split("");
    chars[writeIndex] = char;
    commit(chars.join(""), writeIndex + 1);
  }

  return (
    <div className="flex w-full min-w-0 flex-nowrap gap-2 overflow-x-auto sm:w-auto" role="group" aria-label="Initials">
      {Array.from({ length: count }, (_, index) => (
        <input
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          value={value[index] ?? ""}
          aria-label={`Initial ${index + 1}`}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={1}
          onChange={(event) => writeAt(index, event.target.value)}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            if (!text) return;
            event.preventDefault();
            const writeIndex = Math.min(index, value.length);
            commit(value.slice(0, writeIndex) + text, writeIndex + text.length);
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !value[index] && index > 0) {
              event.preventDefault();
              commit(value.slice(0, index - 1) + value.slice(index), index - 1);
            }
            if (event.key === "ArrowLeft" && index > 0) {
              event.preventDefault();
              refs.current[index - 1]?.focus();
            }
            if (event.key === "ArrowRight" && index < count - 1) {
              event.preventDefault();
              refs.current[index + 1]?.focus();
            }
          }}
          className="h-10 w-10 shrink-0 rounded-full border border-line bg-white text-center text-base font-semibold text-foreground outline-none focus:border-rose focus:ring-2 focus:ring-rose/20 sm:h-11 sm:w-11"
        />
      ))}
    </div>
  );
}
