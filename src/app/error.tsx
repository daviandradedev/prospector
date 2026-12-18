"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
      <p className="text-sm font-extrabold text-[var(--accent)]">500</p>
      <h1 className="mt-2 text-2xl font-extrabold">Something went wrong</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        An unexpected error occurred while loading the prospecting board.
      </p>
      <button type="button" onClick={reset} className="btn-primary mt-6">
        Try again
      </button>
    </section>
  );
}
