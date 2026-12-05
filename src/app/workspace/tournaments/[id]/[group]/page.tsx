import { recognitionEnabled } from "@/lib/events/recognition-feature";
import { loadRecognition } from "@/lib/events/recognition-data";
import { RecognitionWorkspace } from "../../../scrims/[id]/recognition-workspace";
import { MatchSelector } from "@/components/match-selector";
import { StandingsTabs } from "@/components/standings-tabs";
import { readMatchExtras } from "@/lib/events/match-data";
import { PlayerLeaderboard } from "@/components/player-leaderboard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { Standings, type Standing } from "@/components/standings";
import { MatchEditor } from "../../../scrims/[id]/match-editor";

import { manageResult } from "./actions";

type Outcome = Standing & { qualified: boolean; destination_id: string | null };
const notices: Record<string, string> = {
  draft: "Draft saved.",
  submitted: "Submitted for approval.",
  approve: "Match approved.",
  finalise: "Qualification finalised.",
  resolve: "Correction authorised. Downstream slots are preserved.",
  invalid: "Check your score inputs.",
  image: "Screenshot upload failed.",
  conflict:
    "The operation failed. Check your permissions and the latest result.",
};

export default async function GroupResults({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; group: string }>;
  searchParams: Promise<{ match?: string; notice?: string; detail?: string }>;
}) {
  const { id, group } = await params;
  const { client, userId } = await requireSession();
  if (!uuidPattern.test(id) || !uuidPattern.test(group)) notFound();
  const [event, groupInfo, rules, slots, teams, run] = await Promise.all([
    client
      .from("events")
      .select("name,owner_id,organisation_id,published_at,strict_approval")
      .eq("id", id)
      .eq("kind", "tournament")
      .maybeSingle(),
    client
      .from("event_groups")
      .select("name,match_count,qualifiers,round_id")
      .eq("event_id", id)
      .eq("id", group)
      .maybeSingle(),
    client
      .from("scoring_rules")
      .select("placement,kill_multiplier")
      .eq("event_id", id)
      .maybeSingle(),
    client
      .from("group_teams")
      .select("team_id,slot")
      .eq("group_id", group)
      .order("slot"),
    client.from("event_teams").select("id,name").eq("event_id", id),
    client
      .from("qualification_runs")
      .select("outcomes,completed_at")
      .eq("group_id", group)
      .maybeSingle(),
  ]);
  if (!event.data?.published_at || !groupInfo.data || !rules.data) notFound();
  if (slots.error || teams.error || run.error)
    throw Error("Group data unavailable.");
  const { match: requested, notice, detail } = await searchParams;
  const candidate = Number(requested ?? 1);
  const match =
    Number.isSafeInteger(candidate) &&
    candidate >= 1 &&
    candidate <= groupInfo.data.match_count
      ? candidate
      : 1;
  const [revisions, standings, matchStandings, preview, round, org, grants] =
    await Promise.all([
      client
        .from("result_revisions")
        .select("version,submitted,approved_at,screenshot_path,created_at")
        .eq("group_id", group)
        .eq("match_number", match)
        .order("version", { ascending: false })
        .limit(25),
      client.rpc("workspace_standings", { target: id, target_group: group }),
      client.rpc("workspace_standings", {
        target: id,
        target_group: group,
        match_no: match,
      }),
      groupInfo.data.qualifiers
        ? client.rpc("preview_qualification", { target_group: group })
        : null,
      client
        .from("tournament_rounds")
        .select("name")
        .eq("id", groupInfo.data.round_id)
        .maybeSingle(),
      event.data.organisation_id
        ? client
            .from("organisations")
            .select("owner_id")
            .eq("id", event.data.organisation_id)
            .maybeSingle()
        : null,
      event.data.organisation_id
        ? client
            .from("member_permissions")
            .select("permission")
            .eq("organisation_id", event.data.organisation_id)
            .eq("user_id", userId)
        : null,
    ]);
  if (revisions.error || standings.error || matchStandings.error)
    throw Error("Group results unavailable.");
  const revision = revisions.data[0];
  const submission = revisions.data.find((row) => row.submitted);
  const version = revision?.version ?? 0;
  const object = revision?.screenshot_path ?? null;
  const [previous, extras, recognition] = await Promise.all([
    client
      .from("match_results")
      .select("team_id,team_name,placement,raw_kills")
      .eq("group_id", group)
      .eq("match_number", match)
      .eq("version", version),
    readMatchExtras(client, id, group, match, version, object),
    loadRecognition(client, id, group, match),
  ]);
  if (previous.error) throw Error("Result revision unavailable.");
  const record = new Map(previous.data.map((row) => [row.team_id, row]));
  const rosterIds = [
    ...new Set([...slots.data.map((row) => row.team_id), ...record.keys()]),
  ];
  const lobbySlots = new Map(
    slots.data.map(({ team_id, slot }) => [team_id, slot]),
  );
  const roster = rosterIds.map((teamId) => {
    const saved = record.get(teamId);
    return {
      id: teamId,
      slot: lobbySlots.get(teamId) ?? null,
      name:
        saved?.team_name ??
        teams.data.find((team) => team.id === teamId)?.name ??
        "Team",
      selected: !version || !!saved,
      placement: saved?.placement ?? null,
      kills: saved?.raw_kills ?? null,
    };
  });
  const owner =
    event.data.owner_id === userId || org?.data?.owner_id === userId;
  const can = (permission: string) =>
    owner ||
    Boolean(grants?.data?.some((row) => row.permission === permission));
  const canManage = can("manage_events") && can("approve_results");
  const base = `/workspace/tournaments/${id}/${group}`;
  const outcomes = (preview?.data ?? []) as Outcome[];
  return (
    <div className="space-y-5">
      <Link
        className="text-lime-300 underline"
        href={`/workspace/tournaments/${id}`}
      >
        {event.data.name}
      </Link>
      <h1 className="page-title break-words">
        {round.data?.name} · {groupInfo.data.name}
      </h1>
      {notice && Object.hasOwn(notices, notice) && (
        <p className="panel" role="status">
          {detail || notices[notice]}
        </p>
      )}
      <MatchSelector
        base={base}
        current={match}
        completed={extras.completed}
        count={groupInfo.data.match_count}
      />
      {can("enter_points") && (!submission || can("edit_results")) && (
        <div className="space-y-4">
          {recognitionEnabled && (
            <RecognitionWorkspace
              key={`${id}-${match}-${version}`}
              event={id}
              group={group}
              match={match}
              version={version}
              points={rules.data.placement}
              multiplier={rules.data.kill_multiplier}
              {...recognition}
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
              tournament
            />
          )}
          <details className="panel">
            <summary className="cursor-pointer font-bold">Points Entry</summary>
            <div className="mt-3">
              <MatchEditor
                strictApproval={event.data.strict_approval}
                eventId={id}
                groupId={group}
                match={match}
                version={version}
                screenshot={extras.screenshot}
                savedReferences={extras.references}
                savedTags={extras.tags}
                savedAbsences={extras.absentTeams}
                object={extras.object}
                lineup={extras.lineup}
                defaults={extras.defaults}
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
      )}
      <section className="panel space-y-3">
        <h2 className="text-lg font-bold">Result verification</h2>
        <p>
          {submission?.approved_at
            ? "Latest submission approved"
            : submission
              ? "Awaiting approval"
              : "No submitted result"}
        </p>
        {can("approve_results") && submission && !submission.approved_at && (
          <form
            action={manageResult.bind(
              null,
              id,
              group,
              match,
              submission.version,
              "approve",
            )}
          >
            <button className="action">Approve submission</button>
          </form>
        )}
        {run.data && canManage && revision && (
          <form
            className="grid gap-3"
            action={manageResult.bind(
              null,
              id,
              group,
              match,
              version,
              "resolve",
            )}
          >
            <label>
              Reason for correcting the score while retaining advancement
              <input name="reason" maxLength={400} required />
            </label>
            <button className="action justify-self-start">
              Authorise correction
            </button>
          </form>
        )}
        {!!revisions.data.length && (
          <details>
            <summary className="cursor-pointer">Revision history</summary>
            <ul className="mt-3 space-y-1">
              {revisions.data.map((row) => (
                <li key={row.version}>
                  Revision {row.version} ·{" "}
                  {row.approved_at
                    ? "Approved"
                    : row.submitted
                      ? "Submitted"
                      : "Draft"}{" "}
                  · {row.created_at}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <StandingsTabs
        match={
          <Standings
            title={`Match ${match} approved standings`}
            rows={(matchStandings.data ?? []).map(
              (row: import("@/components/standings").Standing) => ({
                ...row,
                logo: extras.logos[row.team_id],
              }),
            )}
          />
        }
        overall={
          <Standings
            title="Group standings"
            rows={(standings.data ?? []).map(
              (row: import("@/components/standings").Standing) => ({
                ...row,
                logo: extras.logos[row.team_id],
              }),
            )}
          />
        }
        players={<PlayerLeaderboard rows={extras.leaders} />}
      />
      {can("download_tables") && (
        <div className="flex flex-wrap gap-3">
          <Link
            className="action"
            href={`/workspace/posters/${id}?kind=match&group=${group}&match=${match}`}
          >
            Match poster
          </Link>
          <Link
            className="action"
            href={`/workspace/posters/${id}?kind=overall&group=${group}`}
          >
            Group poster
          </Link>
          {run.data && (
            <Link
              className="action"
              href={`/workspace/posters/${id}?kind=qualification&group=${group}`}
            >
              Qualification poster
            </Link>
          )}
        </div>
      )}
      {groupInfo.data.qualifiers > 0 && (
        <section className="panel space-y-4">
          <h2 className="text-xl font-bold">
            {run.data ? "Finalised qualification" : "Qualification preview"}
          </h2>
          {preview?.error ? (
            <p>
              {preview.error.code === "P0001"
                ? preview.error.message
                : "Qualification is unavailable."}
            </p>
          ) : (
            <ol className="space-y-2">
              {outcomes.map((row) => (
                <li key={row.team_id} className="flex justify-between gap-3">
                  <span>
                    {row.rank}. {row.team_name}
                  </span>
                  <span
                    className={
                      row.qualified ? "text-lime-300" : "text-zinc-400"
                    }
                  >
                    {row.qualified ? "Qualified" : "Eliminated"}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {!run.data && canManage && outcomes.length > 0 && (
            <form
              action={manageResult.bind(
                null,
                id,
                group,
                match,
                version,
                "finalise",
              )}
            >
              <button className="action">Finalise qualification</button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
