import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { createScrim } from "./actions";

export default async function Scrims({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; org?: string }>;
}) {
  const { notice, org } = await searchParams;
  const { client, userId } = await requireSession();
  const workspace =
    org && uuidPattern.test(org)
      ? (
          await client
            .from("organisations")
            .select("id,name,owner_id")
            .eq("id", org)
            .maybeSingle()
        ).data
      : null;
  const organisation = workspace?.id ?? null;
  const canCreate =
    !workspace ||
    workspace.owner_id === userId ||
    Boolean(
      (
        await client
          .from("member_permissions")
          .select("permission")
          .eq("organisation_id", workspace.id)
          .eq("user_id", userId)
          .eq("permission", "create_scrim")
          .maybeSingle()
      ).data,
    );
  const query = client
    .from("events")
    .select("id,name,event_date")
    .eq("kind", "scrim")
    .order("event_date", { ascending: false });
  const { data, error } = await (organisation
    ? query.eq("organisation_id", organisation)
    : query);
  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black tracking-tight">Daily Scrims</h1>
      {workspace && (
        <p className="text-zinc-300">Workspace · {workspace.name}</p>
      )}
      <section className="panel">
        <h2 className="mb-4 text-xl font-bold">Your scrims</h2>
        {error ? (
          <p role="alert">Scrims are unavailable.</p>
        ) : data?.length ? (
          <ul className="divide-y divide-zinc-800">
            {data.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/workspace/scrims/${event.id}`}
                  className="flex flex-wrap justify-between gap-2 py-3 font-semibold hover:text-lime-300"
                >
                  <span>{event.name}</span>
                  <time className="text-zinc-400">{event.event_date}</time>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-zinc-300">
            Create a scrim to enter results and calculate standings.
          </p>
        )}
      </section>
      {canCreate && (
        <section className="panel">
          <h2 className="mb-4 text-xl font-bold">Create scrim</h2>
          {notice && (
            <p role="alert" className="mb-4 text-amber-200">
              Check the date, team names, match count and scoring values.
              Duplicate team names are rejected.
            </p>
          )}
          <form
            action={createScrim.bind(null, organisation)}
            className="grid gap-5"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <label>
                Scrim name
                <input name="name" required maxLength={120} />
              </label>
              <label>
                Date
                <input name="date" type="date" required />
              </label>
              <label>
                Matches
                <input
                  name="matches"
                  type="number"
                  min={1}
                  step={1}
                  required
                  defaultValue={1}
                />
              </label>
            </div>
            <label>
              Teams, one name per line{" "}
              <textarea
                name="teams"
                rows={5}
                className="rounded-md border border-zinc-700 bg-zinc-950 p-3"
                required
              />
            </label>
            <label className="max-w-xs">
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
            <fieldset>
              <legend className="mb-3 font-bold">Placement points</legend>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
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
            <button className="action justify-self-start">Create scrim</button>
          </form>
        </section>
      )}
    </div>
  );
}
