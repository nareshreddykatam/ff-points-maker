import Link from "next/link";
import { requireSession } from "@/lib/auth/session";

type Event = {
  id: string;
  kind: string;
  name: string;
  event_date: string;
  completed: number;
  scheduled: number;
};
type Activity = {
  id: number;
  action: string;
  name: string;
  occurred_at: string;
};

export default async function Dashboard() {
  const { client } = await requireSession();
  const { data, error } = await client.rpc("workspace_overview");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl font-black tracking-tight">Dashboard</h1>
        <div className="flex flex-wrap gap-2">
          <Link className="action" href="/workspace/scrims">
            Daily Scrims
          </Link>
          <Link className="action" href="/workspace/tournaments">
            Tournaments
          </Link>
        </div>
      </div>
      {error ? (
        <p className="panel" role="alert">
          Workspace statistics could not be loaded.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              ["Active scrims", data.active_scrims],
              ["Active tournaments", data.active_tournaments],
              ["Completed matches", data.completed_matches],
              ["Organisations", data.organisations],
            ].map(([label, count]) => (
              <div key={label} className="panel">
                <dt className="text-sm text-zinc-300">{label}</dt>
                <dd className="mt-2 text-3xl font-black text-lime-300">
                  {count}
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="panel">
              <h2 className="mb-3 text-xl font-bold">Recent events</h2>
              {!data.recent_events.length ? (
                <p className="text-zinc-300">
                  Create your first scrim or tournament to start tracking
                  results.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-800">
                  {data.recent_events.map((event: Event) => (
                    <li key={event.id}>
                      <Link
                        className="block py-3 hover:text-lime-300"
                        href={`/workspace/${event.kind === "scrim" ? "scrims" : "tournaments"}/${event.id}`}
                      >
                        <strong>{event.name}</strong>
                        <span className="block text-sm text-zinc-300">
                          {event.event_date} · {event.completed}/
                          {event.scheduled} matches
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="panel">
              <h2 className="mb-3 text-xl font-bold">Organisation activity</h2>
              {!data.organisation_activity.length ? (
                <p className="text-zinc-300">
                  Recent actions from organisations you own will appear here.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-800">
                  {data.organisation_activity.map((activity: Activity) => (
                    <li key={activity.id} className="py-3">
                      <strong>{activity.name}</strong>
                      <span className="block text-sm text-zinc-300">
                        {activity.action.replaceAll("_", " ")} ·{" "}
                        {activity.occurred_at.slice(0, 10)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
