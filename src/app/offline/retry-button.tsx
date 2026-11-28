"use client";

export function RetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="mt-6 h-12 w-full rounded-xl bg-ink text-base font-semibold text-surface"
    >
      Reintentar
    </button>
  );
}
