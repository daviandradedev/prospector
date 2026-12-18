import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
      <p className="text-sm font-extrabold text-[var(--accent)]">404</p>
      <h1 className="mt-2 text-2xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        The address you opened does not exist in Prospector.
      </p>
      <Link href="/" className="btn-primary mt-6">
        Back to board
      </Link>
    </section>
  );
}
