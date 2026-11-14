"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <h1 className="text-4xl">Something went sideways</h1>
      <p className="mt-3 text-muted-foreground">The page did not load. Nothing was deleted.</p>
      <button type="button" onClick={reset} className="mt-6 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
        Try again
      </button>
    </div>
  );
}
