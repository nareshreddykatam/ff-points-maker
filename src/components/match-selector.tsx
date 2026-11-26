import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function MatchSelector({
  base,
  current,
  count,
  completed,
}: {
  base: string;
  current: number;
  count: number;
  completed?: number;
}) {
  const start = Math.max(1, current - 8);
  const nearby = Array.from(
    { length: Math.min(count - start + 1, 17) },
    (_, i) => start + i,
  );
  const matches = [...new Set([1, ...nearby, count])];
  return (
    <nav aria-label="Matches" className="panel grid gap-3">
      <div className="flex items-center justify-between gap-2">
        {current > 1 ? (
          <Link
            className="icon-action"
            aria-label="Previous match"
            href={`${base}?match=${current - 1}`}
          >
            <ChevronLeft size={20} />
          </Link>
        ) : (
          <span className="size-10" />
        )}
        <p className="text-center text-sm font-bold">
          Match {current} of {count}
        </p>
        {current < count ? (
          <Link
            className="icon-action"
            aria-label="Next match"
            href={`${base}?match=${current + 1}`}
          >
            <ChevronRight size={20} />
          </Link>
        ) : (
          <span className="size-10" />
        )}
      </div>
      {completed !== undefined && (
        <div className="flex items-center gap-3">
          <progress
            aria-label="Scheduled matches completed"
            className="h-1.5 grow accent-indigo-400"
            value={completed}
            max={count}
          />
          <span className="text-xs text-slate-400">{completed} complete</span>
        </div>
      )}
      <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
        {matches.map((number) => (
          <Link
            key={number}
            href={`${base}?match=${number}`}
            aria-current={number === current ? "page" : undefined}
            className={
              number === current ? "action shrink-0" : "secondary shrink-0"
            }
          >
            {number}
          </Link>
        ))}
      </div>
    </nav>
  );
}
