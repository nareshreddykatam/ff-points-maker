import { recognitionEnabled } from "@/lib/events/recognition-feature";
import { BooyahLeaderboard } from "@/components/booyah-leaderboard";
import { loadRecognition } from "@/lib/events/recognition-data";
import { ConsolidatedReview } from "./consolidated-review";
import { RecognitionWorkspace } from "./recognition-workspace";
import { EventSections } from "@/components/event-sections";
import { LayoutReview } from "./layout-review";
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
  "roster-setup":
    "The scrim was created. Some rosters could not be saved. Check team names and complete those rosters below.",
};

export default async function Scrim({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ match?: string; notice?: string; view?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { client, userId } = await requireSession();
  if (!uuidPattern.test(id)) notFound();
  const [event, group, rules, teams] = await Promise.all([
    client
      .from("events")
      .select(
        "name,event_date,organiser_name,stage_name,event_time_ist,strict_approval,organisation_id",
      )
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
    client.rpc("workspace_standings", { target: id }),
    client.rpc("workspace_standings", {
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
  const lobbySlots = new Map(
    assignments.data.map(({ team_id, slot }) => [team_id, slot]),
  );
  const roster = [
    ...active.map((team) => ({
      id: team.id,
      slot: lobbySlots.get(team.id) ?? null,
      name: old.get(team.id)?.team_name ?? team.name,
      selected: version === 0 || old.has(team.id),
      placement: old.get(team.id)?.placement ?? null,
      kills: old.get(team.id)?.raw_kills ?? null,
    })),
    ...previous.data
      .filter((row) => !active.some((team) => team.id === row.team_id))
      .map((row) => ({
        id: row.team_id,
        slot: lobbySlots.get(row.team_id) ?? null,
        name: row.team_name,
        selected: true,
        placement: row.placement,
        kills: row.raw_kills,
      })),
  ];
  const base = `/workspace/scrims/${id}`;
  const published = extras.completed;
  const completedMatches = new Set(
    (allRevisions.data ?? [])
      .filter(
        (result) =>
          result.submitted && (!result.strict_approval || result.approved_at),
      )
      .map((result) => result.match_number),
  );
  const isMatch = query.match !== undefined;
  const nextMatch = Array.from({ length: matchCount }, (_, i) => i + 1).find(
    (number) => !completedMatches.has(number),
  );
  const selectedView =
    query.view === "standings"
      ? "Standings"
      : query.view === "teams" || query.notice?.startsWith("team")
        ? "Teams"
        : "Matches";
  const consolidated = (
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
  );
  const matches = (
    <>
      {!isMatch ? (
        <section className="panel">
          <h2 className="text-lg font-bold">Scheduled matches</h2>
          <ul className="mt-2 divide-y divide-zinc-800">
            {Array.from({ length: matchCount }, (_, i) => {
              const number = i + 1;
              const latest = latestByMatch.get(number);
              const review = reviewRows.some(
                (item) => item.match_number === number,
              );
              const state = latest?.submitted
                ? latest.strict_approval && !latest.approved_at
                  ? "Needs review"
                  : "Completed"
                : review
                  ? "Needs review"
                  : latest
                    ? "Draft"
                    : "Not started";
              return (
                <li key={number}>
                  <Link
                    className="flex min-h-16 flex-wrap items-center gap-2 py-3 hover:text-lime-300"
                    href={`${base}?match=${number}`}
                  >
                    <strong className="mr-auto">Match {number}</strong>
                    <span className="badge">{state}</span>
                    <span className="text-sm">
                      {state === "Completed"
                        ? "View results"
                        : state === "Not started"
                          ? "Enter results"
                          : "Continue review"}{" "}
                      →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <>
          <Link href={base} className="back-link">
            ← All matches
          </Link>
          <header className="page-header">
            <h2 className="text-xl font-bold">Match {match}</h2>
            {match < matchCount && (
              <Link className="secondary" href={`${base}?match=${match + 1}`}>
                Next match
              </Link>
            )}
          </header>
          {revision?.submitted &&
            revision.strict_approval &&
            !revision.approved_at && (
              <form
                className="panel space-y-2"
                action={approveScrimRevision.bind(
                  null,
                  id,
                  groupId,
                  match,
                  revision.version,
                )}
              >
                <p>This match is awaiting independent approval.</p>
                <button
                  className="action"
                  disabled={revision.actor_id === userId}
                >
                  Approve verified revision
                </button>
              </form>
            )}
          {recognitionEnabled && (
            <details className="settings-disclosure">
              <summary>Review saved screenshot drafts</summary>
              <div className="mt-3">{consolidated}</div>
            </details>
          )}
          <div className="space-y-4">
            {revision?.submitted && (
              <p role="status" className="text-sm text-slate-300">
                {revision.strict_approval && !revision.approved_at
                  ? "Match result submitted. Awaiting approval."
                  : "Match result submitted."}
              </p>
            )}
            {completedMatches.has(match) && (
              <Standings
                title={`Match ${match} standings`}
                rows={individual.data ?? []}
              />
            )}
            <details className="panel" open>
              <summary className="cursor-pointer font-bold">
                Points Entry
              </summary>
              <div className="mt-3">
                <MatchEditor
                  eventId={id}
                  groupId={groupId}
                  match={match}
                  version={version}
                  screenshot={extras.screenshot}
                  savedReferences={extras.references}
                  savedTags={extras.tags}
                  savedAbsences={extras.absentTeams}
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
            {recognitionEnabled && (
              <RecognitionWorkspace
                key={`${id}-${match}-${version}`}
                event={id}
                group={groupId}
                match={match}
                matchCount={matchCount}
                lobbyManagedSeparately
                strictApproval={event.data.strict_approval}
                version={version}
                points={rules.data.placement}
                multiplier={rules.data.kill_multiplier}
                {...recognition}
                matchLineup={extras.lineup.map((player) => ({
                  team_id: player.team_id,
                  player_id: player.player_id,
                  slot: player.slot,
                }))}
                previous={roster
                  .filter(
                    (row) =>
                      row.selected &&
                      row.placement !== null &&
                      row.kills !== null,
                  )
                  .map((row) => ({
                    team_id: row.id,
                    placement: row.placement!,
                    kills: row.kills,
                    players: extras.lineup.some(
                      (player) => player.team_id === row.id,
                    )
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
            )}
          </div>
          <details className="panel">
            <summary className="cursor-pointer font-bold">
              Revision history
            </summary>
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
        </>
      )}
      {recognitionEnabled && !isMatch && (
        <details className="settings-disclosure">
          <summary>Review saved screenshot drafts</summary>
          <div className="mt-3">{consolidated}</div>
        </details>
      )}
    </>
  );
  const teamPanel = (
    <>
      {recognitionEnabled && (
        <LayoutReview
          kind="lobby"
          lobby={{
            group: groupId,
            slots: assignments.data.flatMap(({ slot, team_id }) => {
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
            }),
          }}
        />
      )}
      <section className="panel">
        <div className="page-header">
          <h2 className="text-lg font-bold">Teams and rosters</h2>
          <Link className="secondary" href="/workspace/rosters">
            Open player directory
          </Link>
        </div>
        <ul className="mt-3 divide-y divide-zinc-800">
          {recognition.eventTeams.map((team) => (
            <li
              key={team.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <strong>{team.name}</strong>
              <span className="badge">
                {team.registered_team_id ? "Roster linked" : "Needs roster"}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <details className="panel">
        <summary className="cursor-pointer font-bold">
          Edit teams and logos
        </summary>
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
    </>
  );
  const standings = (
    <>
      <form className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="view" value="standings" />
        <label>
          Match for match standings
          <select name="match" defaultValue={match}>
            {Array.from({ length: matchCount }, (_, i) => (
              <option key={i} value={i + 1}>
                Match {i + 1}
              </option>
            ))}
          </select>
        </label>
        <button className="secondary">Show match</button>
      </form>
      <StandingsTabs
        initial={query.view === "standings" && isMatch ? 1 : 0}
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
      <details className="settings-disclosure">
        <summary>Booyah leaderboard</summary>
        <div className="mt-3">
          <BooyahLeaderboard rows={overall.data ?? []} />
        </div>
      </details>
    </>
  );
  const posters = (
    <section className="panel space-y-4">
      <h2 className="text-lg font-bold">Choose a poster</h2>
      <div className="flex flex-wrap gap-2">
        <Link className="action" href={`/workspace/posters/${id}?kind=overall`}>
          Overall standings
        </Link>
        <Link
          className="secondary"
          href={`/workspace/posters/${id}?kind=match&group=${groupId}&match=${match}`}
        >
          Match {match} results
        </Link>
        <Link
          className="secondary"
          href={`/workspace/posters/${id}?kind=players`}
        >
          Top Fraggers
        </Link>
      </div>
    </section>
  );
  return (
    <div className="space-y-5">
      <Link className="back-link" href="/workspace/scrims">
        ← Scrims
      </Link>
      <header className="page-header">
        <div className="min-w-0">
          <h1 className="page-title break-words">{event.data.name}</h1>
          <p className="text-sm text-slate-300">
            {[
              event.data.organiser_name,
              event.data.stage_name,
              event.data.event_date,
              event.data.event_time_ist
                ? event.data.event_time_ist.slice(0, 5) + " IST"
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {published}/{matchCount} matches complete ·{" "}
            {published === matchCount
              ? "Completed"
              : published
                ? "In progress"
                : "Scheduled"}
          </p>
        </div>
        {!isMatch && nextMatch && (
          <Link className="action" href={`${base}?match=${nextMatch}`}>
            {latestByMatch.has(nextMatch) ? "Continue" : "Enter results for"}{" "}
            match {nextMatch}
          </Link>
        )}
      </header>
      {query.notice && Object.hasOwn(alerts, query.notice) && (
        <p role="status" className="panel">
          {alerts[query.notice]}
        </p>
      )}
      {event.data.organisation_id && (
        <details className="settings-disclosure">
          <summary>Event settings</summary>
          <form
            action={setCompetitiveApproval.bind(null, id, "scrims")}
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="strict"
                defaultChecked={event.data.strict_approval}
              />
              Require a second organiser
            </label>
            <button className="secondary">Save approval mode</button>
          </form>
        </details>
      )}
      <EventSections
        key={`${selectedView}-${match}-${isMatch}`}
        initial={selectedView}
        sections={[
          { name: "Matches", content: matches },
          { name: "Teams", content: teamPanel },
          { name: "Standings", content: standings },
          { name: "Posters", content: posters },
        ]}
      />
    </div>
  );
}
