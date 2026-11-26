import { ScrimWizard } from "./wizard";
import { EventCards } from "@/components/event-cards";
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
    .select("id,name,event_date,event_groups(match_count),event_teams(count)")
    .eq("kind", "scrim")
    .order("event_date", { ascending: false });
  const { data, error } = await (organisation
    ? query.eq("organisation_id", organisation)
    : query);
  const progress = await client.rpc("group_progress");
  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black tracking-tight">Daily Scrims</h1>
      {workspace && (
        <p className="text-zinc-300">Workspace · {workspace.name}</p>
      )}
      {error ? (
        <p role="alert">Scrims are unavailable.</p>
      ) : (
        <EventCards
          kind="scrims"
          items={data.map((event) => {
            const scheduled = event.event_groups[0]?.match_count ?? 0;
            const completed =
              progress.data?.find(
                (row: { event_id: string }) => row.event_id === event.id,
              )?.completed ?? 0;
            return {
              ...event,
              scheduled,
              completed,
              teams: event.event_teams[0]?.count ?? 0,
              status:
                scheduled > 0 && scheduled === completed
                  ? "Completed"
                  : completed
                    ? "In progress"
                    : "Scheduled",
            };
          })}
        />
      )}
      {canCreate && (
        <section className="panel">
          <h2 className="mb-4 text-xl font-bold">Create scrim</h2>
          {notice && (
            <p role="alert" className="mb-4 text-amber-200">
              Check the date, team names, match count and scoring values.
              Duplicate team names are rejected.
            </p>
          )}
          <ScrimWizard action={createScrim.bind(null, organisation)} />
        </section>
      )}
    </div>
  );
}
