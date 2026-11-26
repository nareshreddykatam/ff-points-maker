import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { createTournament } from "./actions";

export default async function Tournaments({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; org?: string }>;
}) {
  const { notice, org } = await searchParams;
  const { client, userId } = await requireSession();
  const [events, organisations, grants] = await Promise.all([
    client
      .from("events")
      .select("id,name,event_date,published_at")
      .eq("kind", "tournament")
      .order("event_date", { ascending: false }),
    client.from("organisations").select("id,name,owner_id").order("name"),
    client
      .from("member_permissions")
      .select("organisation_id")
      .eq("user_id", userId)
      .eq("permission", "create_tournament"),
  ]);
  const canCreate =
    organisations.data?.filter(
      (o) =>
        o.owner_id === userId ||
        grants.data?.some((g) => g.organisation_id === o.id),
    ) ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black tracking-tight">Tournaments</h1>
      {notice && (
        <p className="panel text-amber-200" role="alert">
          Check dates, registered slots and scoring values.
        </p>
      )}
      <section className="panel">
        <h2 className="mb-4 text-xl font-bold">Your tournaments</h2>
        {events.error ? (
          <p role="alert">Tournaments are unavailable.</p>
        ) : events.data.length ? (
          <ul className="divide-y divide-zinc-800">
            {events.data.map((event) => (
              <li key={event.id}>
                <Link
                  className="flex justify-between gap-4 py-3 font-semibold hover:text-lime-300"
                  href={`/workspace/tournaments/${event.id}`}
                >
                  {event.name}
                  <span className="text-zinc-400">
                    {event.published_at ? "Published" : "Draft"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>Set up a tournament to start building its roadmap.</p>
        )}
      </section>
      <form className="panel grid gap-4" action={createTournament}>
        <h2 className="text-xl font-bold">Create tournament</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <label>
            Tournament name
            <input name="name" maxLength={120} required />
          </label>
          <label>
            Workspace
            <select
              name="organisation"
              defaultValue={canCreate.some((o) => o.id === org) ? org : ""}
            >
              <option value="">Personal workspace</option>
              {canCreate.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Registered slots
            <input name="slots" type="number" min={1} step={1} required />
          </label>
          <label>
            Start date
            <input name="date" type="date" required />
          </label>
          <label>
            End date
            <input name="end" type="date" />
          </label>
          <label>
            Points per kill
            <input
              name="multiplier"
              type="number"
              min={0}
              step="any"
              defaultValue={1}
              required
            />
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 font-bold">Placement points</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <label key={i}>
                Place {i + 1}
                <input
                  name={`p${i + 1}`}
                  type="number"
                  step={1}
                  defaultValue={0}
                  required
                />
              </label>
            ))}
          </div>
        </fieldset>
        <button className="action justify-self-start">Create tournament</button>
      </form>
    </div>
  );
}
