import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { requireSession } from "@/lib/auth/session";

type Event = {
  id: string;
  name: string;
  kind: string;
  published_at: string | null;
  event_teams: { count: number }[];
};
type Progress = { event_id: string; scheduled: number; completed: number };
const eventPath = (event: Event) =>
  `/workspace/${event.kind === "scrim" ? "scrims" : "tournaments"}/${event.id}`;
export default async function Dashboard() {
  const { client } = await requireSession();
  const [events, progress] = await Promise.all([
    client
      .from("events")
      .select("id,name,kind,published_at,event_teams(count)")
      .order("event_date", { ascending: false })
      .limit(30),
    client.rpc("group_progress"),
  ]);
  const totals = new Map<string, { scheduled: number; completed: number }>();
  for (const row of (progress.data ?? []) as Progress[]) {
    const current = totals.get(row.event_id) ?? { scheduled: 0, completed: 0 };
    totals.set(row.event_id, {
      scheduled: current.scheduled + row.scheduled,
      completed: current.completed + row.completed,
    });
  }
  const items = ((events.data ?? []) as Event[]).map((event) => {
    const { scheduled, completed } = totals.get(event.id) ?? {
      scheduled: 0,
      completed: 0,
    };
    return {
      event,
      scheduled,
      completed,
      status:
        event.kind === "tournament" && !event.published_at
          ? "Draft"
          : scheduled && completed === scheduled
            ? "Completed"
            : completed
              ? "In progress"
              : "Scheduled",
    };
  });
  const ongoing = items
    .filter((item) => item.status === "In progress")
    .slice(0, 4);
  const recent = items.filter((item) => !ongoing.includes(item)).slice(0, 5);
  function list(title: string, rows: typeof items, empty: string) {
    return (
      <section className="panel">
        <h2 className="text-base font-bold">{title}</h2>
        {rows.length ? (
          <ul className="mt-2 divide-y divide-zinc-800">
            {rows.map(({ event, scheduled, completed, status }) => (
              <li key={event.id}>
                <Link
                  href={eventPath(event)}
                  className="flex min-h-16 items-center gap-3 py-3 hover:text-lime-300"
                >
                  <div className="min-w-0 grow">
                    <strong className="block break-words">{event.name}</strong>
                    <span className="text-xs text-slate-400">
                      {event.event_teams[0]?.count ?? 0} teams · {completed}/
                      {scheduled} matches
                    </span>
                  </div>
                  <span className="badge">{status}</span>
                  <ArrowRight
                    size={16}
                    className="shrink-0"
                    aria-label={
                      status === "Completed" ? "View event" : "Continue event"
                    }
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-400">{empty}</p>
        )}
      </section>
    );
  }
  return (
    <div className="space-y-6">
      <header className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="mt-2 text-sm text-slate-400">
            Start an event or pick up where you left off.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="action gap-2" href="/workspace/scrims?create=1">
            <Plus size={16} aria-hidden="true" />
            Create scrim
          </Link>
          <Link className="secondary" href="/workspace/tournaments?create=1">
            Create tournament
          </Link>
        </div>
      </header>
      {events.error || progress.error ? (
        <p className="panel" role="alert">
          Events or match progress could not be loaded. Refresh to try again.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list(
            "Ongoing events",
            ongoing,
            "Events appear here once matches are complete.",
          )}
          {list(
            "Recent events",
            recent,
            "Create a scrim or tournament to get started.",
          )}
        </div>
      )}
    </div>
  );
}
