export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-[1480px] space-y-4 px-[var(--page-padding-x)] py-8"
    >
      <div className="h-8 w-56 animate-pulse rounded-lg bg-[var(--bg-accent)]" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-20 animate-pulse rounded-xl bg-[var(--bg-accent)]" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-[var(--bg-accent)]" />
    </div>
  );
}
