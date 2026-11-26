import Link from "next/link";
import { requireSession } from "@/lib/auth/session";

export default async function History({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { client } = await requireSession();
  const n = Number((await searchParams).page ?? 1);
  const page = Number.isInteger(n) && n > 0 && n < 100001 ? n : 1;
  const start = (page - 1) * 30;
  const { data, error, count } = await client
    .from("events")
    .select("id,name,kind,event_date,published_at", { count: "exact" })
    .order("event_date", { ascending: false })
    .order("id")
    .range(start, start + 29);
  return (
    <div className="space-y-5">
      <h1 className="text-4xl font-black tracking-tight">Event History</h1>
      <section className="panel">
        {error ? (
          <p role="alert">Event history is unavailable.</p>
        ) : data.length ? (
          <ul className="divide-y divide-zinc-800">
            {data.map((event) => (
              <li key={event.id}>
                <Link
                  className="flex flex-wrap justify-between gap-3 py-3 font-bold hover:text-lime-300"
                  href={`/workspace/${event.kind === "scrim" ? "scrims" : "tournaments"}/${event.id}`}
                >
                  {event.name}
                  <span className="text-sm font-normal text-zinc-300">
                    {event.kind === "scrim"
                      ? "Scrim"
                      : event.published_at
                        ? "Tournament"
                        : "Tournament draft"}{" "}
                    · {event.event_date}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>No events on this page.</p>
        )}
      </section>
      <nav className="flex gap-4" aria-label="Event history pages">
        {page > 1 && (
          <Link className="underline" href={`?page=${page - 1}`}>
            Previous
          </Link>
        )}
        {(count ?? 0) > start + 30 && (
          <Link className="underline" href={`?page=${page + 1}`}>
            Next
          </Link>
        )}
      </nav>
    </div>
  );
}
