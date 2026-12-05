import Link from "next/link";
import { notFound } from "next/navigation";
import { PosterCanvas, type PosterData } from "@/components/poster-canvas";
import { requireSession } from "@/lib/auth/session";
import {
  isTeamLeaderboard,
  rankPosterTeams,
  teamLeaderboardMetrics,
} from "@/lib/posters/team-leaderboards";
import { uuidPattern } from "@/lib/events/input";

export default async function Poster({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    template?: string;
    kind?: string;
    group?: string;
    match?: string;
  }>;
}) {
  const { id } = await params;
  const options = await searchParams;
  const { client } = await requireSession();
  if (!uuidPattern.test(id)) notFound();
  const [events, templates] = await Promise.all([
    client
      .from("events")
      .select("name,kind,organiser_name,stage_name,event_time_ist")
      .eq("id", id)
      .maybeSingle(),
    client.from("poster_templates").select("id,name,version").order("name"),
  ]);
  if (!events.data) notFound();
  const template =
    options.template && uuidPattern.test(options.template)
      ? options.template
      : templates.data?.[0]?.id;
  const kind = [
    "overall",
    "match",
    "qualification",
    "slots",
    "players",
    ...Object.keys(teamLeaderboardMetrics),
  ].includes(options.kind ?? "")
    ? options.kind!
    : "overall";
  const leaderboard = isTeamLeaderboard(kind)
    ? teamLeaderboardMetrics[kind]
    : null;
  const group =
    options.group && uuidPattern.test(options.group) ? options.group : null;
  const match = Number(options.match);
  const output = template
    ? await client.rpc("poster_payload", {
        target: id,
        template,
        poster_type: kind === "players" || leaderboard ? "overall" : kind,
        target_group: group,
        match_no:
          !leaderboard && Number.isInteger(match) && match > 0 ? match : null,
      })
    : null;
  const standings =
    output?.data && (kind === "overall" || kind === "match" || leaderboard)
      ? await client.rpc("workspace_standings", {
          target: id,
          target_group: group,
          match_no: kind === "match" ? match : null,
        })
      : null;
  let data: PosterData | null = null;
  if (output?.data && !standings?.error) {
    const raw = output.data;
    const rows = standings?.data ?? raw.rows;
    const progress = standings?.data?.[0];
    const provisional =
      progress &&
      (!progress.matches_scheduled ||
        progress.matches_completed < progress.matches_scheduled);
    const sign = async (path: string | undefined, bucket: string) =>
      path
        ? (await client.storage.from(bucket).createSignedUrl(path, 600)).data
            ?.signedUrl
        : undefined;
    const refs: Record<string, string> = {
      ...raw.team_logos,
      event: raw.event_logo,
      organisation: raw.organisation_logo,
    };
    const logos = Object.fromEntries(
      (
        await Promise.all(
          Object.entries(refs)
            .filter(([, path]) => Boolean(path))
            .map(
              async ([key, path]) =>
                [
                  key,
                  await sign(
                    path,
                    key === "organisation"
                      ? "organisation-branding"
                      : "event-branding",
                  ),
                ] as const,
            ),
        )
      ).filter((entry): entry is readonly [string, string] =>
        Boolean(entry[1]),
      ),
    );
    data = {
      ...raw,
      organiser_name: events.data.organiser_name,
      stage: events.data.stage_name,
      event_time: events.data.event_time_ist,
      provisional,
      ...(leaderboard
        ? { design: { accent: leaderboard.accent }, match: undefined }
        : {}),
      rows: leaderboard
        ? rankPosterTeams(rows, leaderboard.field)
        : kind === "slots"
          ? raw.rows.map((row: PosterData["rows"][number]) => ({
              ...row,
              slot_number: row.rank,
            }))
          : rows,
      logos,
      backgroundUrl: await sign(
        leaderboard ? undefined : raw.design.background_path,
        "restricted-template-assets",
      ),
      sponsorUrl: await sign(
        leaderboard ? undefined : raw.design.sponsor_path,
        "restricted-template-assets",
      ),
      templateUrl: await sign(
        leaderboard ? undefined : raw.design.template_path,
        "restricted-template-assets",
      ),
    };
    if (kind === "players") {
      const leaders = await client.rpc("player_leaderboard", {
        target: id,
        target_group: group,
      });
      if (!leaders.error)
        data = {
          ...data!,
          rows: leaders.data.map(
            (player: {
              rank: number;
              player_id: string;
              player_name: string;
              team_name: string;
              kills: number;
              matches: number;
              average: number;
            }) => ({
              rank: player.rank,
              team_id: player.player_id,
              team_name: player.player_name,
              context: player.team_name,
              booyahs: player.matches,
              placement_points: player.average,
              kill_points: player.kills,
              total_points: player.kills,
            }),
          ),
        };
    }
  }
  const exports = new URLSearchParams();
  if (template) exports.set("template", template);
  if (group) exports.set("group", group);
  if (kind === "match") exports.set("match", String(match));
  const back =
    events.data.kind === "scrim"
      ? `/workspace/scrims/${id}`
      : group
        ? `/workspace/tournaments/${id}/${group}`
        : `/workspace/tournaments/${id}`;
  return (
    <div className="space-y-5">
      <Link className="text-lime-300 underline" href={back}>
        {events.data.name}
      </Link>
      <h1 className="page-title">Create poster</h1>
      <form className="panel flex flex-wrap items-end gap-4">
        <label>
          Poster type
          <select name="kind" defaultValue={kind}>
            <option value="overall">Overall standings</option>
            {(kind === "match" || group) && (
              <option value="match">Match results</option>
            )}
            {(kind === "qualification" ||
              (group && events.data.kind === "tournament")) && (
              <option value="qualification">Qualification</option>
            )}
            <option value="players">Top Fraggers</option>
            {Object.entries(teamLeaderboardMetrics).map(([value, metric]) => (
              <option key={value} value={value}>
                {metric.title}
              </option>
            ))}
            {(kind === "slots" || events.data.kind === "tournament") && (
              <option value="slots">Group slots</option>
            )}
          </select>
        </label>
        {group && <input type="hidden" name="group" value={group} />}
        {options.match && (
          <input type="hidden" name="match" value={options.match} />
        )}
        <label>
          {leaderboard
            ? "Base template (built-in leaderboard layout)"
            : "Template"}
          <select name="template" defaultValue={template}>
            {templates.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · v{item.version}
              </option>
            ))}
          </select>
        </label>
        <button className="secondary">Update preview</button>
      </form>
      {data?.provisional && (
        <p role="status">
          Provisional standings · {standings?.data?.[0]?.matches_completed}/
          {standings?.data?.[0]?.matches_scheduled} matches complete
        </p>
      )}
      {data && standings && template && !leaderboard && (
        <div className="flex flex-wrap gap-2">
          <a
            className="secondary"
            href={`/workspace/posters/${id}/standings?${exports}`}
          >
            Download Excel
          </a>
          <a
            className="secondary"
            href={`/workspace/posters/${id}/standings?${exports}&format=csv`}
          >
            Download CSV
          </a>
        </div>
      )}
      {data ? (
        <PosterCanvas
          key={`${kind}-${template}-${data.version}`}
          data={data}
          kind={kind}
          downloadTarget={template ? { event: id, template } : undefined}
        />
      ) : (
        <p className="panel" role="alert">
          This poster is unavailable. Check permissions, template access and
          whether results are ready.
        </p>
      )}
    </div>
  );
}
