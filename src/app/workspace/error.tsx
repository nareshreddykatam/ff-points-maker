"use client";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className="panel space-y-3" role="alert">
      <h1 className="text-lg font-bold">This page could not be loaded</h1>
      <p className="text-sm text-slate-300">
        Check your connection and try again.
      </p>
      <button type="button" className="action" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
