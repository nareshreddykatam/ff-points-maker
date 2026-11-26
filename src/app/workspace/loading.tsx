export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading workspace"
      className="grid gap-4 motion-safe:animate-pulse"
    >
      <div className="h-9 w-48 rounded bg-zinc-800" />
      <div className="h-28 rounded bg-zinc-900" />
    </div>
  );
}
