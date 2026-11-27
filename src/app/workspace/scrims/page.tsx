import Link from "next/link";
import { ScrimWizard } from "./wizard";
import { EventCards } from "@/components/event-cards";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { createScrim } from "./actions";

export default async function Scrims({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; org?: string; create?: string }>;
}) {
  const { notice, org, create } = await searchParams;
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
  const list = organisation
    ? `/workspace/scrims?org=${organisation}`
    : "/workspace/scrims";
  if (canCreate && (create === "1" || notice)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link className="back-link" href={list}>
          ← Back to scrims
        </Link>
        {notice && (
          <p role="alert" className="panel text-amber-200">
            The scrim could not be created. Check the details and team names.
          </p>
        )}
        <ScrimWizard
          draftKey={`ff-scrim-setup-${organisation ?? "personal"}`}
          action={createScrim.bind(null, organisation)}
        />
      </div>
    );
  }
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
      <header className="page-header">
        <h1 className="page-title">Daily Scrims</h1>
        {canCreate && (
          <Link
            className="action"
            href={list + (organisation ? "&" : "?") + "create=1"}
          >
            Create scrim
          </Link>
        )}
      </header>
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
    </div>
  );
}
