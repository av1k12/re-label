"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">Reload this page and try the action again.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 inline-flex h-11 items-center rounded-full bg-rose px-5 text-sm font-semibold text-white"
      >
        Try again
      </button>
    </div>
  );
}
