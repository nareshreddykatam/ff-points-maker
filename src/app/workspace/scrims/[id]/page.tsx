import { BooyahLeaderboard } from "@/components/booyah-leaderboard";
import { loadRecognition } from "@/lib/events/recognition-data";
import { ConsolidatedReview } from "./consolidated-review";
import { RecognitionWorkspace } from "./recognition-workspace";
import { MatchSelector } from "@/components/match-selector";
import { StandingsTabs } from "@/components/standings-tabs";
import { readMatchExtras } from "@/lib/events/match-data";
import { PlayerLeaderboard } from "@/components/player-leaderboard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { Standings } from "@/components/standings";
import {
  approveScrimRevision,
  setCompetitiveApproval,
} from "../competitive-actions";
import { updateTeam, uploadTeamLogo } from "../actions";
import { MatchEditor } from "./match-editor";
import { RemoveTeam } from "./team-remove";

const alerts: Record<string, string> = {
  invalid:
    "Check selected teams, unique placements and non-negative whole kills.",
  image:
    "The screenshot could not be uploaded. Use a supported image up to 10 MB.",
  conflict:
    "The result could not be saved. Review the latest revision and your permissions.",
  draft: "Draft saved.",
  submitted: "Result submitted.",
  "team-error":
    "The team could not be saved. Check capacity and duplicate names.",
  "strict-error":
    "Could not change approval mode. Check permissions and pending submissions.",
  "strict-saved": "Approval mode saved.",
  "approval-error":
    "Approval requires another authorised organiser and the latest revision.",
  approved: "Revision approved.",
  "team-saved": "Team updated.",
};

export default async function Scrim({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ match?: string; notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { client, userId } = await requireSession();
  if (!uuidPattern.test(id)) notFound();
  const [event, group, rules, teams] = await Promise.all([
    client
      .from("events")
      .select("name,event_date,strict_approval,organisation_id")
      .eq("id", id)
      .eq("kind", "scrim")
      .maybeSingle(),
    client
      .from("event_groups")
      .select("id,match_count")
      .eq("event_id", id)
      .maybeSingle(),
    client
      .from("scoring_rules")
      .select("placement,kill_multiplier")
      .eq("event_id", id)
      .maybeSingle(),
    client
      .from("event_teams")
      .select("id,name,active")
      .eq("event_id", id)
      .order("name"),
  ]);
  if (!event.data || !group.data || !rules.data) notFound();
  if (teams.error) throw Error("Unable to load the scrim roster.");
  const groupId = group.data.id;
  const matchCount = group.data.match_count;
  const requested = Number(query.match ?? 1);
  const match =
    Number.isSafeInteger(requested) && requested >= 1 && requested <= matchCount
      ? requested
      : 1;
  const [revisions, overall, individual, allRevisions] = await Promise.all([
    client
      .from("result_revisions")
      .select(
        "version,submitted,screenshot_path,created_at,strict_approval,approved_at,actor_id",
      )
      .eq("group_id", groupId)
      .eq("match_number", match)
      .order("version", { ascending: false })
      .limit(25),
    client.rpc("event_standings", { target: id }),
    client.rpc("event_standings", {
      target: id,
      target_group: groupId,
      match_no: match,
    }),
    client
      .from("result_revisions")
      .select("match_number,submitted,strict_approval,approved_at")
      .eq("group_id", groupId)
      .order("version", { ascending: false }),
  ]);
  const latestByMatch = new Map<
    number,
    NonNullable<typeof allRevisions.data>[number]
  >();
  for (const revision of allRevisions.data ?? [])
    if (!latestByMatch.has(revision.match_number))
      latestByMatch.set(revision.match_number, revision);
  if (revisions.error || overall.error || individual.error)
    throw Error("Unable to load match results.");
  const revision = revisions.data[0];
  const version = revision?.version ?? 0;
  const object = revision?.screenshot_path ?? null;
  const [previous, extras, recognition, assignments, reviewSources] =
    await Promise.all([
      client
        .from("match_results")
        .select("team_id,team_name,placement,raw_kills")
        .eq("group_id", groupId)
        .eq("match_number", match)
        .eq("version", version),
      readMatchExtras(client, id, groupId, match, version, object),
      loadRecognition(client, id, groupId, match),
      client
        .from("group_teams")
        .select("slot,team_id")
        .eq("group_id", groupId)
        .order("slot"),
      client
        .from("screenshot_recognition")
        .select("id,match_number,object_path,extraction")
        .eq("group_id", groupId)
        .order("created_at")
        .limit(120),
    ]);
  if (assignments.error) throw Error("Unable to load scrim slots.");
  if (previous.error) throw Error("Unable to load this revision.");
  if (reviewSources.error) throw Error("Unable to load scrim review evidence.");
  const allSources = reviewSources.data.filter(
    (item) => item.extraction?.status === "ready",
  );
  const reviewRows = allSources.filter(
    (item, index) =>
      !item.extraction.scoreboardBatch ||
      allSources.findIndex(
        (other) =>
          other.match_number === item.match_number &&
          other.extraction.scoreboardBatch === item.extraction.scoreboardBatch,
      ) === index,
  );
  const signedReviews = reviewRows.length
    ? await client.storage.from("match-screenshots").createSignedUrls(
        allSources.map((item) => item.object_path),
        600,
      )
    : null;
  const old = new Map(previous.data.map((row) => [row.team_id, row]));
  const active = teams.data.filter((team) => team.active);
  const roster = [
    ...active.map((team) => ({
      id: team.id,
      name: old.get(team.id)?.team_name ?? team.name,
      selected: version === 0 || old.has(team.id),
      placement: old.get(team.id)?.placement ?? null,
      kills: old.get(team.id)?.raw_kills ?? null,
    })),
    ...previous.data
      .filter((row) => !active.some((team) => team.id === row.team_id))
      .map((row) => ({
        id: row.team_id,
        name: row.team_name,
        selected: true,
        placement: row.placement,
        kills: row.raw_kills,
      })),
  ];
  const base = `/workspace/scrims/${id}`;
  return (
    <div className="space-y-5">
      <Link
        href="/workspace/scrims"
        className="text-sm text-lime-300 underline"
      >
        Daily Scrims
      </Link>
      <header>
        <h1 className="text-4xl font-black tracking-tight">
          {event.data.name}
        </h1>
        <p className="mt-2 text-zinc-300">{event.data.event_date}</p>
      </header>
      {query.notice && Object.hasOwn(alerts, query.notice) && (
        <p role="status" className="rounded border border-zinc-700 p-3">
          {alerts[query.notice]}
        </p>
      )}
      <section className="panel space-y-3">
        <h2 className="text-lg font-bold">Scrim review</h2>
        <p>
          {
            recognition.eventTeams.filter((team) => team.registered_team_id)
              .length
          }
          /{recognition.eventTeams.length} linked rosters · {matchCount}{" "}
          scheduled matches
        </p>
        <ul className="flex flex-wrap gap-2 text-sm">
          {recognition.eventTeams
            .filter((team) => !team.registered_team_id)
            .map((team) => (
              <li key={team.id} className="rounded bg-slate-800 px-2 py-1">
                {team.name} needs a roster
              </li>
            ))}
        </ul>
        <ol className="flex flex-wrap gap-2">
          {Array.from({ length: matchCount }, (_, i) => {
            const result = latestByMatch.get(i + 1);
            const state = !result
              ? "No result"
              : !result.submitted
                ? "Draft"
                : result.strict_approval && !result.approved_at
                  ? "Awaiting approval"
                  : "Published";
            return (
              <li key={i}>
                <Link className="secondary" href={base + "?match=" + (i + 1)}>
                  Match {i + 1} · {state}
                </Link>
              </li>
            );
          })}
        </ol>
        {event.data.organisation_id && (
          <form
            action={setCompetitiveApproval.bind(null, id, "scrims")}
            className="flex flex-wrap gap-2"
          >
            <label>
              <input
                type="checkbox"
                name="strict"
                defaultChecked={event.data.strict_approval}
              />{" "}
              Require a second organiser
            </label>
            <button className="secondary">Save approval mode</button>
          </form>
        )}
        {revision?.submitted &&
          revision.strict_approval &&
          !revision.approved_at && (
            <form
              action={approveScrimRevision.bind(
                null,
                id,
                groupId,
                match,
                revision.version,
              )}
              className="space-y-2"
            >
              <p>Match {match} is awaiting independent approval.</p>
              <button
                className="action"
                disabled={revision.actor_id === userId}
              >
                Approve verified revision
              </button>
            </form>
          )}
      </section>
      <ConsolidatedReview
        roster={recognition.roster}
        teams={recognition.eventTeams}
        sources={reviewRows.map((item) => ({
          id: item.id,
          match: item.match_number,
          url:
            signedReviews?.data?.[
              allSources.findIndex((source) => source.id === item.id)
            ]?.signedUrl ?? "",
          originals: item.extraction.scoreboardBatch
            ? allSources.flatMap((source, position) => {
                const url = signedReviews?.data?.[position]?.signedUrl;
                return source.extraction.scoreboard &&
                  source.match_number === item.match_number &&
                  source.extraction.scoreboardBatch ===
                    item.extraction.scoreboardBatch
                  ? [url ?? ""]
                  : [];
              })
            : undefined,
          extraction: item.extraction,
          scans: item.extraction.scoreboardBatch
            ? allSources
                .filter(
                  (other) =>
                    other.match_number === item.match_number &&
                    other.extraction.scoreboardBatch ===
                      item.extraction.scoreboardBatch,
                )
                .map((other) => other.extraction.scoreboard)
                .filter(Boolean)
            : undefined,
        }))}
      />
      <MatchSelector
        base={base}
        current={match}
        completed={extras.completed}
        count={matchCount}
      />
      <div className="space-y-4">
        <RecognitionWorkspace
          key={`${id}-${match}-${version}`}
          event={id}
          group={groupId}
          match={match}
          matchCount={matchCount}
          strictApproval={event.data.strict_approval}
          version={version}
          points={rules.data.placement}
          multiplier={rules.data.kill_multiplier}
          {...recognition}
          lobbySlots={assignments.data.flatMap(({ slot, team_id }) => {
            const team = recognition.eventTeams.find(
              (item) => item.id === team_id,
            );
            return team
              ? [
                  {
                    number: slot,
                    id: team.id,
                    name: team.name,
                    linked: !!team.registered_team_id,
                  },
                ]
              : [];
          })}
          previous={roster
            .filter(
              (row) =>
                row.selected && row.placement !== null && row.kills !== null,
            )
            .map((row) => ({
              team_id: row.id,
              placement: row.placement!,
              kills: row.kills,
              players: extras.lineup.some((player) => player.team_id === row.id)
                ? extras.lineup
                    .filter((player) => player.team_id === row.id)
                    .map((player) => ({
                      id: player.player_id,
                      name: player.player_name,
                      kills: player.kills ?? 0,
                      slot: player.slot,
                    }))
                : null,
            }))}
        />
        <details className="panel">
          <summary className="cursor-pointer font-bold">
            Manual score entry
          </summary>
          <div className="mt-3">
            <MatchEditor
              eventId={id}
              groupId={groupId}
              match={match}
              version={version}
              screenshot={extras.screenshot}
              object={extras.object}
              lineup={extras.lineup}
              defaults={extras.defaults}
              strictApproval={event.data.strict_approval}
              key={`${match}-${version}`}
              roster={roster.map((team) => ({
                ...team,
                logo: extras.logos[team.id],
              }))}
              points={rules.data.placement}
              multiplier={rules.data.kill_multiplier}
            />
          </div>
        </details>
      </div>
      <StandingsTabs
        match={
          <Standings
            title={`Match ${match} standings`}
            rows={(individual.data ?? []).map(
              (row: import("@/components/standings").Standing) => ({
                ...row,
                logo: extras.logos[row.team_id],
              }),
            )}
          />
        }
        overall={
          <Standings
            title="Overall standings"
            rows={(overall.data ?? []).map(
              (row: import("@/components/standings").Standing) => ({
                ...row,
                logo: extras.logos[row.team_id],
              }),
            )}
          />
        }
        players={<PlayerLeaderboard rows={extras.leaders} />}
      />
      <div className="flex flex-wrap gap-3">
        <Link
          className="action"
          href={`/workspace/posters/${id}?kind=match&group=${groupId}&match=${match}`}
        >
          Match poster
        </Link>
        <Link className="action" href={`/workspace/posters/${id}?kind=overall`}>
          Overall poster
        </Link>
        <Link className="action" href={`/workspace/posters/${id}?kind=players`}>
          Top Fraggers poster
        </Link>
      </div>
      <details className="panel">
        <summary className="cursor-pointer font-bold">Revision history</summary>
        {revisions.data.length ? (
          <ul className="mt-3 space-y-2">
            {revisions.data.map((saved) => (
              <li key={saved.version}>
                Revision {saved.version} ·{" "}
                {saved.submitted ? "Submitted" : "Draft"} ·{" "}
                <time>{saved.created_at}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-zinc-400">
            No saved revisions for this match.
          </p>
        )}
      </details>
      <details className="panel">
        <summary className="cursor-pointer font-bold">Manage roster</summary>
        <div className="mt-4 grid gap-3">
          {active.map((team) => (
            <div
              key={team.id}
              className="grid gap-2 border-b border-zinc-800 pb-4"
            >
              <form
                action={updateTeam.bind(null, id, groupId, team.id)}
                className="flex flex-wrap items-end gap-2"
              >
                <label>
                  Team name
                  <input
                    name="name"
                    defaultValue={team.name}
                    maxLength={80}
                    required
                  />
                </label>
                <button className="action">Rename</button>
                <RemoveTeam name={team.name} />
              </form>
              <form
                action={uploadTeamLogo.bind(null, id, team.id)}
                className="flex flex-wrap items-end gap-2"
              >
                <label>
                  Team logo
                  <input
                    type="file"
                    name="logo"
                    accept="image/png,image/jpeg,image/webp"
                    required
                  />
                </label>
                <button className="action">Upload logo</button>
              </form>
            </div>
          ))}
          {active.length < 12 && (
            <form
              action={updateTeam.bind(null, id, groupId, null)}
              className="flex flex-wrap items-end gap-2"
            >
              <label>
                New team
                <input name="name" maxLength={80} required />
              </label>
              <button className="action">Add team</button>
            </form>
          )}
        </div>
      </details>
      <BooyahLeaderboard rows={overall.data ?? []} />
    </div>
  );
}
