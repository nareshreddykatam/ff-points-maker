import { EventCards } from "@/components/event-cards";
import { TournamentWizard } from "./wizard";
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
      .select(
        "id,name,event_date,published_at,registered_slots,logo_path,tournament_rounds(id,name,ordinal,event_groups(id))",
      )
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
  const progress = await client.rpc("group_progress");
  const cards = await Promise.all(
    (events.data ?? []).map(async (event) => {
      const matches = (progress.data ?? []).filter(
        (row: { event_id: string }) => row.event_id === event.id,
      ) as { group_id: string; scheduled: number; completed: number }[];
      const totals = matches.reduce(
        (total, row) => ({
          scheduled: total.scheduled + row.scheduled,
          completed: total.completed + row.completed,
        }),
        { scheduled: 0, completed: 0 },
      );
      const round = event.tournament_rounds
        .sort((a, b) => a.ordinal - b.ordinal)
        .find((r) =>
          r.event_groups.some((g) =>
            matches.some(
              (m) => m.group_id === g.id && m.completed < m.scheduled,
            ),
          ),
        );
      const logo = event.logo_path
        ? (
            await client.storage
              .from("event-branding")
              .createSignedUrl(event.logo_path, 600)
          ).data?.signedUrl
        : undefined;
      return {
        ...event,
        ...totals,
        teams: event.registered_slots ?? 0,
        currentRound: round?.name,
        logo,
        status: !event.published_at
          ? "Draft"
          : totals.scheduled > 0 && totals.completed === totals.scheduled
            ? "Completed"
            : "In progress",
      };
    }),
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          Tournaments
        </h1>
        <a href="#create-tournament" className="action">
          Create tournament
        </a>
      </div>
      {notice && (
        <p role="alert" className="panel text-amber-200">
          Check the dates, roles, registered slots and scoring values.
        </p>
      )}
      {events.error ? (
        <p role="alert">Tournaments are unavailable.</p>
      ) : (
        <EventCards items={cards} kind="tournaments" />
      )}
      <TournamentWizard
        action={createTournament}
        organisations={canCreate}
        selected={org}
      />
    </div>
  );
}
