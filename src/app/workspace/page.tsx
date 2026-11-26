import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Crosshair,
  Trophy,
  ArrowUpRight,
  Plus,
} from "lucide-react";
import { requireSession } from "@/lib/auth/session";

type Event = {
  id: string;
  kind: string;
  name: string;
  event_date: string;
  completed?: number;
  scheduled?: number;
};
type Activity = {
  id: number;
  action: string;
  name: string;
  occurred_at: string;
};
type Progress = { event_id: string; scheduled: number; completed: number };
const href = (event: Event) =>
  `/workspace/${event.kind === "scrim" ? "scrims" : "tournaments"}/${event.id}`;

function Events({
  title,
  events,
  empty,
}: {
  title: string;
  events: Event[];
  empty: string;
}) {
  return (
    <section className="panel">
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {events.length ? (
        <ul className="divide-y divide-slate-800">
          {events.map((event) => (
            <li key={event.id}>
              <Link
                className="flex items-center justify-between gap-3 py-3 hover:text-indigo-200"
                href={href(event)}
              >
                <div className="min-w-0">
                  <strong className="break-words">{event.name}</strong>
                  <p className="text-xs text-slate-400">
                    {event.event_date}
                    {event.scheduled !== undefined
                      ? ` · ${event.completed}/${event.scheduled} matches`
                      : ""}
                  </p>
                </div>
                <ArrowUpRight size={16} className="shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-400">{empty}</p>
      )}
    </section>
  );
}

export default async function Dashboard() {
  const { client, userId } = await requireSession();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [overview, profile, future, progress] = await Promise.all([
    client.rpc("workspace_overview"),
    client
      .from("profiles")
      .select("display_name")
      .eq("user_id", userId)
      .maybeSingle(),
    client
      .from("events")
      .select("id,kind,name,event_date")
      .gte("event_date", today)
      .order("event_date")
      .limit(20),
    client.rpc("group_progress"),
  ]);
  const data = overview.data;
  const totals = new Map<string, { done: number; scheduled: number }>();
  for (const row of (progress.data ?? []) as Progress[]) {
    const current = totals.get(row.event_id) ?? { done: 0, scheduled: 0 };
    totals.set(row.event_id, {
      done: current.done + row.completed,
      scheduled: current.scheduled + row.scheduled,
    });
  }
  const completed = [...totals.values()].filter(
    (row) => row.scheduled > 0 && row.done === row.scheduled,
  ).length;
  const upcoming = (future.data ?? [])
    .filter((event) => {
      const result = totals.get(event.id);
      return !result || result.done < result.scheduled;
    })
    .slice(0, 5);
  const recent = (data?.recent_events ?? []) as Event[];
  const next =
    recent.find((event) => (event.completed ?? 0) < (event.scheduled ?? 0)) ??
    recent[0];
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-indigo-300/20 bg-[#171d37] p-5 sm:p-8">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-indigo-100/85">
          {profile.data?.display_name
            ? `Welcome, ${profile.data.display_name}.`
            : "Welcome to FF Points Maker."}{" "}
          Manage events and keep scores moving.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link className="action gap-2" href="/workspace/scrims#create-scrim">
            <Plus size={17} />
            Create scrim
          </Link>
          <Link
            className="secondary"
            href="/workspace/tournaments#create-tournament"
          >
            <Plus size={17} />
            Create tournament
          </Link>
          {next && (
            <Link className="secondary" href={href(next)}>
              Continue recent event
            </Link>
          )}
        </div>
      </header>
      {overview.error ? (
        <p className="panel" role="alert">
          Workspace statistics could not be loaded.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              {
                label: "Active scrims",
                value: data.active_scrims,
                Icon: Crosshair,
              },
              {
                label: "Active tournaments",
                value: data.active_tournaments,
                Icon: Trophy,
              },
              {
                label: "Completed events",
                value: progress.error ? "—" : completed,
                Icon: CheckCircle2,
              },
              {
                label: "Completed matches",
                value: data.completed_matches,
                Icon: CalendarClock,
              },
            ].map(({ label, value, Icon }) => (
              <div className="panel" key={label}>
                <Icon size={20} className="mb-3 text-indigo-300" />
                <dt className="text-xs text-slate-300 sm:text-sm">{label}</dt>
                <dd className="mt-1 text-2xl font-black">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 xl:grid-cols-2">
            <Events
              title="Recent events"
              events={recent}
              empty="Create a scrim or tournament to start tracking results."
            />
            <Events
              title="Upcoming events"
              events={upcoming}
              empty="No upcoming events are scheduled."
            />
          </div>
          <section className="panel">
            <h2 className="mb-3 text-xl font-bold">Organisation activity</h2>
            {data.organisation_activity.length ? (
              <ul className="divide-y divide-slate-800">
                {data.organisation_activity.map((item: Activity) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap justify-between gap-2 py-3"
                  >
                    <strong>{item.name}</strong>
                    <span className="text-sm text-slate-400">
                      {item.action.replaceAll("_", " ")} ·{" "}
                      {item.occurred_at.slice(0, 10)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">
                Recent activity from organisations you own will appear here.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
