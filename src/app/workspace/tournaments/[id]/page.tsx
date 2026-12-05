import { EventSections } from "@/components/event-sections";
import { setCompetitiveApproval } from "../../scrims/competitive-actions";
import { BooyahLeaderboard } from "@/components/booyah-leaderboard";
import { PlayerLeaderboard } from "@/components/player-leaderboard";
import { Standings } from "@/components/standings";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { tournamentAction, uploadTournamentLogo } from "../actions";
import { TournamentSlotPaste } from "../slot-paste";
import { ImportPreview } from "./import-preview";

function Payment({ value = "not_applicable" }: { value?: string }) {
  return (
    <label>
      Manual payment status
      <select name="payment" defaultValue={value}>
        <option value="not_applicable">Not applicable</option>
        <option value="pending">Pending</option>
        <option value="paid">Paid</option>
      </select>
    </label>
  );
}

export default async function Tournament({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; detail?: string; view?: string }>;
}) {
  const { id } = await params;
  const { notice, detail, view } = await searchParams;
  const { client, userId } = await requireSession();
  if (!uuidPattern.test(id)) notFound();
  const { data: event } = await client
    .from("events")
    .select(
      "id,name,owner_id,organisation_id,published_at,registered_slots,event_date,ends_on,strict_approval",
    )
    .eq("id", id)
    .eq("kind", "tournament")
    .maybeSingle();
  if (!event) notFound();
  const [rounds, groups, routes, teams, slots, org, grants, progress] =
    await Promise.all([
      client
        .from("tournament_rounds")
        .select("id,name,ordinal")
        .eq("event_id", id)
        .order("ordinal"),
      client
        .from("event_groups")
        .select("id,name,round_id,capacity,qualifiers,match_count")
        .eq("event_id", id)
        .order("name"),
      client
        .from("advancement_routes")
        .select("source_id,destination_id,ordinal,seats")
        .eq("event_id", id)
        .order("ordinal"),
      client
        .from("event_teams")
        .select("id,name,entry_type,payment_status")
        .eq("event_id", id)
        .eq("active", true)
        .order("name"),
      client
        .from("group_teams")
        .select("group_id,team_id,slot")
        .eq("event_id", id)
        .order("slot"),
      event.organisation_id
        ? client
            .from("organisations")
            .select("owner_id")
            .eq("id", event.organisation_id)
            .maybeSingle()
        : null,
      event.organisation_id
        ? client
            .from("member_permissions")
            .select("permission")
            .eq("organisation_id", event.organisation_id)
            .eq("user_id", userId)
        : null,
      client.rpc("group_progress", { target: id }),
    ]);
  if (
    rounds.error ||
    groups.error ||
    routes.error ||
    teams.error ||
    slots.error ||
    progress.error
  )
    throw Error("Tournament data is unavailable.");
  const [overall, leaders] = await Promise.all([
    client.rpc("workspace_standings", { target: id }),
    client.rpc("player_leaderboard", { target: id }),
  ]);
  const owns = event.owner_id === userId || org?.data?.owner_id === userId;
  const can = (capability: string) =>
    owns || Boolean(grants?.data?.some((row) => row.permission === capability));
  const edit = can("manage_events") && !event.published_at;
  const manage = can("manage_slots");
  const action = (operation: string) =>
    tournamentAction.bind(null, id, operation);
  const roundName = (round: string) =>
    rounds.data.find((row) => row.id === round)?.name ?? "Round";
  const groupProgress = new Map<
    string,
    { completed: number; scheduled: number; qualified: boolean }
  >(
    (progress.data ?? []).map(
      (row: {
        group_id: string;
        completed: number;
        scheduled: number;
        qualified: boolean;
      }) => [row.group_id, row],
    ),
  );
  const complete = (roundId: string) =>
    groups.data
      .filter((group) => group.round_id === roundId)
      .every((group) => {
        const status = groupProgress.get(group.id);
        return (
          status &&
          status.completed === status.scheduled &&
          (!group.qualifiers || status.qualified)
        );
      });
  const currentRound = rounds.data.find((round) => !complete(round.id))?.id;
  const groupLabel = (key: string) => {
    const group = groups.data.find((g) => g.id === key);
    return group ? `${roundName(group.round_id)} · ${group.name}` : "Group";
  };
  const groupSelect = (name: string) => (
    <select name={name} required>
      <option value="">Choose a group</option>
      {groups.data.map((group) => (
        <option key={group.id} value={group.id}>
          {groupLabel(group.id)}
        </option>
      ))}
    </select>
  );
  const unassigned = teams.data.filter(
    (t) => !slots.data.some((s) => s.team_id === t.id),
  );
  return (
    <div className="space-y-6">
      <Link className="text-lime-300 underline" href="/workspace/tournaments">
        Tournaments
      </Link>
      <header>
        <h1 className="page-title break-words">{event.name}</h1>
        <p className="mt-2 text-zinc-300">
          {event.published_at ? "Published" : "Draft"} ·{" "}
          {event.registered_slots} registered slots · {event.event_date}
          {event.ends_on ? ` to ${event.ends_on}` : ""}
        </p>
      </header>
      {notice && (
        <p role="status" className="panel">
          {["saved", "strict-saved"].includes(notice)
            ? "Changes saved."
            : detail ||
              "The operation failed. Check inputs, permissions and group capacity."}
        </p>
      )}

      {can("manage_events") && (
        <details className="settings-disclosure">
          <summary>Tournament settings</summary>
          <div className="mt-3 space-y-3">
            {event.organisation_id && can("manage_events") && (
              <form
                action={setCompetitiveApproval.bind(null, id, "tournaments")}
                className="panel flex flex-wrap gap-2"
              >
                <label>
                  <input
                    name="strict"
                    type="checkbox"
                    defaultChecked={event.strict_approval}
                  />{" "}
                  Require a second organiser
                </label>
                <button className="secondary">Save approval mode</button>
              </form>
            )}
            {can("manage_events") && (
              <form
                className="panel flex flex-wrap items-end gap-4"
                action={uploadTournamentLogo.bind(null, id)}
              >
                <label>
                  Tournament logo
                  <input
                    type="file"
                    name="logo"
                    accept="image/png,image/jpeg,image/webp"
                    required
                  />
                </label>
                <button className="action">Upload logo</button>
              </form>
            )}
          </div>
        </details>
      )}
      <EventSections
        key={view ?? "rounds"}
        initial={view === "teams" ? "Teams" : undefined}
        sections={[
          {
            name: "Rounds and groups",
            content: (
              <>
                {" "}
                <section id="roadmap" className="panel scroll-mt-20">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-bold">Tournament roadmap</h2>
                    {edit && rounds.data.length > 0 && (
                      <form action={action("publish")}>
                        <button className="action">Publish roadmap</button>
                      </form>
                    )}
                  </div>
                  {rounds.data.length === 0 ? (
                    <p>Add a round to start the roadmap.</p>
                  ) : (
                    <div className="grid gap-4 xl:grid-cols-2">
                      {rounds.data.map((round, index) => (
                        <article
                          key={round.id}
                          className="rounded-md border border-zinc-700 bg-zinc-950 p-4"
                        >
                          <h3 className="mb-3 text-lg font-bold text-lime-300">
                            {round.name}
                            {event.published_at && (
                              <span className="ml-2 text-xs text-zinc-300">
                                {complete(round.id)
                                  ? "Completed"
                                  : currentRound === round.id
                                    ? "Current"
                                    : "Upcoming"}
                              </span>
                            )}
                            {index === rounds.data.length - 1 &&
                              event.published_at &&
                              " · Final"}
                          </h3>
                          <ul className="space-y-3">
                            {groups.data
                              .filter((group) => group.round_id === round.id)
                              .map((group) => (
                                <li
                                  key={group.id}
                                  className="rounded-md bg-zinc-900 p-3"
                                >
                                  <p className="font-bold">{group.name}</p>
                                  <p className="text-sm text-zinc-300">
                                    {
                                      slots.data.filter(
                                        (s) => s.group_id === group.id,
                                      ).length
                                    }
                                    /{group.capacity} teams ·{" "}
                                    {group.match_count} matches ·{" "}
                                    {group.qualifiers} qualifiers
                                    {" · "}
                                    {groupProgress.get(group.id)?.completed ??
                                      0}{" "}
                                    completed
                                  </p>
                                  {routes.data
                                    .filter(
                                      (route) => route.source_id === group.id,
                                    )
                                    .map((route) => (
                                      <p
                                        className="text-sm text-lime-300"
                                        key={route.destination_id}
                                      >
                                        → {groupLabel(route.destination_id)} ·{" "}
                                        {route.seats} teams
                                      </p>
                                    ))}
                                  {event.published_at && (
                                    <Link
                                      className="inline-block py-2 text-sm underline"
                                      href={`/workspace/tournaments/${id}/${group.id}`}
                                    >
                                      Open group results
                                    </Link>
                                  )}
                                  {!!slots.data.find(
                                    (slot) => slot.group_id === group.id,
                                  ) && (
                                    <ol className="mt-2 space-y-1 text-sm">
                                      {slots.data
                                        .filter(
                                          (slot) => slot.group_id === group.id,
                                        )
                                        .map((slot) => (
                                          <li key={slot.slot}>
                                            {slot.slot}.{" "}
                                            {
                                              teams.data.find(
                                                (team) =>
                                                  team.id === slot.team_id,
                                              )?.name
                                            }
                                          </li>
                                        ))}
                                    </ol>
                                  )}
                                  {edit && (
                                    <details className="mt-3">
                                      <summary className="cursor-pointer text-sm">
                                        Edit group
                                      </summary>
                                      <form
                                        action={action("group")}
                                        className="mt-3 grid gap-2 sm:grid-cols-2"
                                      >
                                        <input
                                          type="hidden"
                                          name="group"
                                          value={group.id}
                                        />
                                        <label>
                                          Name
                                          <input
                                            name="name"
                                            maxLength={80}
                                            defaultValue={group.name}
                                            required
                                          />
                                        </label>
                                        <label>
                                          Capacity
                                          <input
                                            name="capacity"
                                            type="number"
                                            min={1}
                                            max={12}
                                            defaultValue={group.capacity}
                                            required
                                          />
                                        </label>
                                        <label>
                                          Matches
                                          <input
                                            name="matches"
                                            type="number"
                                            min={1}
                                            defaultValue={group.match_count}
                                            required
                                          />
                                        </label>
                                        <label>
                                          Qualifiers
                                          <input
                                            name="qualifiers"
                                            type="number"
                                            min={0}
                                            max={12}
                                            defaultValue={group.qualifiers}
                                            required
                                          />
                                        </label>
                                        <button className="action">
                                          Save group
                                        </button>
                                      </form>
                                    </details>
                                  )}
                                </li>
                              ))}
                          </ul>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
                {edit && (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <form className="panel grid gap-3" action={action("round")}>
                      <h2 className="text-xl font-bold">Add round</h2>
                      <label>
                        Round name
                        <input name="name" required maxLength={80} />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label>
                          Groups
                          <input
                            name="groups"
                            type="number"
                            min={1}
                            max={500}
                            defaultValue={1}
                            required
                          />
                        </label>
                        <label>
                          Capacity per group
                          <input
                            name="capacity"
                            type="number"
                            min={1}
                            max={12}
                            defaultValue={12}
                            required
                          />
                        </label>
                        <label>
                          Matches per group
                          <input
                            name="matches"
                            type="number"
                            min={1}
                            defaultValue={1}
                            required
                          />
                        </label>
                        <label>
                          Qualifiers per group
                          <input
                            name="qualifiers"
                            type="number"
                            min={0}
                            max={12}
                            defaultValue={0}
                            required
                          />
                        </label>
                      </div>
                      <button className="action justify-self-start">
                        Add round
                      </button>
                    </form>
                    {rounds.data.length > 1 && (
                      <form
                        className="panel grid gap-3"
                        action={action("route")}
                      >
                        <h2 className="text-xl font-bold">
                          Configure advancement route
                        </h2>
                        <label>Source group{groupSelect("source")}</label>
                        <label>
                          Next-round destination{groupSelect("destination")}
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                          <label>
                            Seats (0 removes route)
                            <input
                              name="seats"
                              type="number"
                              min={0}
                              max={12}
                              required
                            />
                          </label>
                          <label>
                            Route order
                            <input
                              name="sequence"
                              type="number"
                              min={1}
                              defaultValue={1}
                              required
                            />
                          </label>
                        </div>
                        <button className="action justify-self-start">
                          Save route
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </>
            ),
          },
          {
            name: "Teams",
            content: (
              <>
                {" "}
                <section id="slots" className="panel scroll-mt-20 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-bold">
                      Team registration and slots
                    </h2>
                    {can("download_tables") && (
                      <a
                        className="action"
                        href={`/workspace/tournaments/${id}/slots.xlsx`}
                      >
                        Download Excel slots
                      </a>
                    )}
                  </div>
                  <p>
                    {
                      teams.data.filter(
                        (team) => team.entry_type === "registered",
                      ).length
                    }{" "}
                    registered · {unassigned.length} unassigned
                  </p>
                  {unassigned.length > 0 && (
                    <details>
                      <summary className="cursor-pointer">
                        Unassigned teams
                      </summary>
                      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
                        {unassigned.map((team) => (
                          <li key={team.id}>{team.name}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {manage && (
                    <>
                      <TournamentSlotPaste
                        action={action("register")}
                        capacity={event.registered_slots}
                      />
                      <details className="border-t border-zinc-800 pt-3">
                        <summary className="mb-4 cursor-pointer font-bold">
                          Import XLSX
                        </summary>
                        <ImportPreview
                          action={action("register")}
                          existing={teams.data.map((team) => team.name)}
                        />
                      </details>
                      {!!groups.data.length && (
                        <div className="grid gap-4 border-t border-zinc-800 pt-4 lg:grid-cols-2">
                          <form action={action("slot")} className="grid gap-3">
                            <h3 className="font-bold">
                              Assign, swap or replace a slot
                            </h3>
                            <label>Group{groupSelect("group")}</label>
                            <label>
                              Slot
                              <input
                                name="slot"
                                type="number"
                                min={1}
                                max={12}
                                required
                              />
                            </label>
                            <label>
                              Team
                              <select name="team" required>
                                <option value="">Choose a team</option>
                                {teams.data.map((team) => (
                                  <option key={team.id} value={team.id}>
                                    {team.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button className="action justify-self-start">
                              Save slot
                            </button>
                          </form>
                          <form
                            action={action("direct")}
                            className="grid gap-3"
                          >
                            <h3 className="font-bold">Add direct entry</h3>
                            <label>Group{groupSelect("group")}</label>
                            <label>
                              Slot
                              <input
                                name="slot"
                                type="number"
                                min={1}
                                max={12}
                                required
                              />
                            </label>
                            <label>
                              Team name
                              <input name="name" maxLength={80} required />
                            </label>
                            <Payment />
                            <button className="action justify-self-start">
                              Add direct entry
                            </button>
                          </form>
                          <form action={action("allocate")}>
                            <button className="action">
                              Randomise first-round groups
                            </button>
                          </form>
                        </div>
                      )}
                      {!!teams.data.length && (
                        <details className="border-t border-zinc-800 pt-3">
                          <summary className="cursor-pointer font-bold">
                            Edit registered teams
                          </summary>
                          <div className="mt-3 grid gap-3">
                            {teams.data.map((team) => (
                              <form
                                key={team.id}
                                action={action("team")}
                                className="flex flex-wrap items-end gap-2"
                              >
                                <input
                                  type="hidden"
                                  name="team"
                                  value={team.id}
                                />
                                <label>
                                  Team name
                                  <input
                                    name="name"
                                    maxLength={80}
                                    defaultValue={team.name}
                                    required
                                  />
                                </label>
                                {team.entry_type === "direct" ? (
                                  <Payment value={team.payment_status} />
                                ) : (
                                  <input
                                    type="hidden"
                                    name="payment"
                                    value="not_applicable"
                                  />
                                )}
                                <button className="action">Save team</button>
                              </form>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  )}
                </section>
              </>
            ),
          },
          {
            name: "Standings",
            content: (
              <>
                {" "}
                <section id="standings" className="space-y-4 scroll-mt-20">
                  <Standings
                    title="Tournament standings"
                    rows={overall.data ?? []}
                  />
                  <PlayerLeaderboard rows={leaders.data ?? []} />
                  {can("download_tables") && (
                    <Link
                      className="action"
                      href={`/workspace/posters/${id}?kind=players`}
                    >
                      Top fraggers poster
                    </Link>
                  )}
                </section>
                <BooyahLeaderboard rows={overall.data ?? []} />
              </>
            ),
          },
          {
            name: "Posters",
            content: (
              <section className="panel space-y-3">
                <h2 className="text-lg font-bold">Choose a poster</h2>{" "}
                <div id="posters" className="flex scroll-mt-20 flex-wrap gap-3">
                  {can("download_tables") && (
                    <Link
                      className="action"
                      href={`/workspace/posters/${id}?kind=slots`}
                    >
                      Group slot poster
                    </Link>
                  )}
                  {can("download_tables") && (
                    <Link
                      className="action"
                      href={`/workspace/posters/${id}?kind=overall`}
                    >
                      Overall poster
                    </Link>
                  )}
                </div>
              </section>
            ),
          },
        ]}
      />
    </div>
  );
}
