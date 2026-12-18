"use client";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "3rem", textAlign: "center" }}>
        <h1>Unexpected error</h1>
        <button type="button" onClick={reset} style={{ marginTop: "1rem", padding: "0.6rem 1.2rem" }}>
          Reload
        </button>
      </body>
    </html>
  );
}
