import Link from "next/link";
import { notFound } from "next/navigation";
import { PosterCanvas, type PosterData } from "@/components/poster-canvas";
import { requireSession } from "@/lib/auth/session";
import {
  isTeamLeaderboard,
  rankPosterTeams,
  teamLeaderboardMetrics,
} from "@/lib/posters/team-leaderboards";
import {
  roadmapPoster,
  scrimSlotPoster,
  teamPosterRoster,
} from "@/lib/posters/event-graphics";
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
    recipient?: string;
    achievement?: string;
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
    client
      .from("poster_templates")
      .select("id,name,version,owner_organisation_id")
      .eq("published", true)
      .order("name"),
  ]);
  if (!events.data) notFound();
  const kind = [
    "overall",
    "match",
    "qualification",
    "slots",
    "players",
    "team_cards",
    "team_intro",
    "certificate",
    ...(events.data.kind === "tournament" ? ["roadmap"] : []),
    ...Object.keys(teamLeaderboardMetrics),
  ].includes(options.kind ?? "")
    ? options.kind!
    : "overall";
  const leaderboard = isTeamLeaderboard(kind)
    ? teamLeaderboardMetrics[kind]
    : null;
  const rosterGraphic = ["team_cards", "team_intro", "certificate"].includes(
    kind,
  );
  const roadmap = kind === "roadmap";
  const scrimSlots = kind === "slots" && events.data.kind === "scrim";
  const group =
    options.group && uuidPattern.test(options.group) ? options.group : null;
  const match = Number(options.match);
  const matchScope =
    group && Number.isSafeInteger(match) && match > 0 ? match : null;
  const scopedLeaderboard =
    (leaderboard && kind !== "warheads") || kind === "players";
  const visible = templates.data ?? [];
  const revisions = visible.length
    ? await client
        .from("poster_template_versions")
        .select("template_id,version,design")
        .in(
          "template_id",
          visible.map((item) => item.id),
        )
    : null;
  const gallery = await Promise.all(
    visible.flatMap((item) => {
      const revision = revisions?.data?.find(
        (row) => row.template_id === item.id && row.version === item.version,
      );
      const design = revision?.design;
      const custom = typeof design?.template_path === "string";
      if (
        (custom || item.owner_organisation_id) &&
        design?.category &&
        design.category !== kind
      )
        return [];
      if (
        design?.global_gfx?.game &&
        !["any", "free-fire"].includes(design.global_gfx.game)
      )
        return [];
      return [
        (async () => ({
          ...item,
          gallery: item.owner_organisation_id
            ? "My Templates"
            : custom
              ? "Custom GFX"
              : "Free Templates",
          color:
            typeof design?.accent === "string" &&
            /^#[a-f0-9]{6}$/i.test(design.accent)
              ? design.accent
              : "#ff7a1a",
          thumbnail: custom
            ? (
                await client.storage
                  .from("restricted-template-assets")
                  .createSignedUrl(design.template_path, 180)
              ).data?.signedUrl
            : undefined,
          capacity: design?.global_gfx?.capacity,
        }))(),
      ];
    }),
  );
  const template =
    gallery.find((item) => item.id === options.template)?.id ??
    gallery.find((item) => item.gallery === "Free Templates")?.id ??
    gallery[0]?.id;
  const output = template
    ? await client.rpc("poster_payload", {
        target: id,
        template,
        poster_type:
          kind === "players" ||
          leaderboard ||
          rosterGraphic ||
          roadmap ||
          scrimSlots
            ? "overall"
            : kind,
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
          match_no:
            kind === "match" ? match : scopedLeaderboard ? matchScope : null,
        })
      : null;
  const roster =
    output?.data && (rosterGraphic || scrimSlots)
      ? await client
          .from("event_teams")
          .select("id,name,player_tags")
          .eq("event_id", id)
          .eq("active", true)
          .order("name")
      : null;
  const recipient =
    roster?.data?.find((team) => team.id === options.recipient) ??
    roster?.data?.[0];
  const achievement =
    options.achievement?.trim().slice(0, 80) || "Participation";
  let graphicRows: PosterData["rows"] | null = null;
  if (roster?.data && rosterGraphic && recipient) {
    const players =
      kind === "certificate"
        ? { data: [], error: null }
        : await client
            .from("event_roster_snapshot")
            .select("team_id,ign,slot,substitute")
            .eq("event_id", id)
            .eq("team_id", recipient.id);
    if (!players.error)
      graphicRows = teamPosterRoster([recipient], players.data ?? []);
  }
  if (roster?.data && scrimSlots) {
    const slots = await client
      .from("group_teams")
      .select("team_id,slot")
      .eq("event_id", id)
      .order("slot");
    if (!slots.error)
      graphicRows = scrimSlotPoster(roster.data, slots.data ?? []);
  }
  if (roadmap && output?.data) {
    const [rounds, groups] = await Promise.all([
      client
        .from("tournament_rounds")
        .select("id,name,ordinal")
        .eq("event_id", id),
      client
        .from("event_groups")
        .select("round_id,capacity,match_count,qualifiers")
        .eq("event_id", id),
    ]);
    if (!rounds.error && !groups.error)
      graphicRows = roadmapPoster(rounds.data ?? [], groups.data ?? []);
  }
  let data: PosterData | null = null;
  if (
    output?.data &&
    !standings?.error &&
    (!(rosterGraphic || scrimSlots || roadmap) || graphicRows?.length)
  ) {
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
      ...(leaderboard && !raw.design.template_path
        ? { design: { accent: leaderboard.accent }, match: undefined }
        : {}),
      ...(scopedLeaderboard && matchScope ? { match: matchScope } : {}),
      achievement_title: kind === "certificate" ? achievement : undefined,
      rows:
        graphicRows ??
        (leaderboard
          ? rankPosterTeams(rows, leaderboard.field)
          : kind === "slots"
            ? raw.rows.map((row: PosterData["rows"][number]) => ({
                ...row,
                slot_number: row.rank,
              }))
            : rows),
      logos,
      backgroundUrl: await sign(
        leaderboard && !raw.design.template_path
          ? undefined
          : raw.design.background_path,
        "restricted-template-assets",
      ),
      sponsorUrl: await sign(
        leaderboard && !raw.design.template_path
          ? undefined
          : raw.design.sponsor_path,
        "restricted-template-assets",
      ),
      templateUrl: await sign(
        leaderboard && !raw.design.template_path
          ? undefined
          : raw.design.template_path,
        "restricted-template-assets",
      ),
    };
    if (kind === "players") {
      const leaders = await client.rpc("player_leaderboard", {
        target: id,
        target_group: group,
        match_no: matchScope,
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
              player_name: player.player_name,
              player_kills: player.kills,
              matches_played: player.matches,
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
            <option value="slots">Slot List</option>
            <option value="team_cards">Team Cards</option>
            <option value="team_intro">Team Introduction</option>
            <option value="certificate">Certificates</option>
            {events.data.kind === "tournament" && (
              <option value="roadmap">Tournament Roadmap</option>
            )}
          </select>
        </label>
        {group && <input type="hidden" name="group" value={group} />}
        {group &&
          options.match &&
          (scopedLeaderboard ? (
            <label>
              Results scope
              <select name="match" defaultValue={matchScope ?? ""}>
                <option value="">All matches</option>
                {matchScope && (
                  <option value={matchScope}>Match {matchScope}</option>
                )}
              </select>
            </label>
          ) : (
            <input type="hidden" name="match" value={options.match} />
          ))}
        <button className="secondary">Show templates</button>
      </form>
      {rosterGraphic && !!roster?.data?.length && (
        <form className="panel flex flex-wrap items-end gap-3">
          <input type="hidden" name="kind" value={kind} />
          {template && <input type="hidden" name="template" value={template} />}
          <label>
            {kind === "certificate" ? "Recipient team" : "Team"}
            <select name="recipient" defaultValue={recipient?.id}>
              {roster.data.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
          {kind === "certificate" && (
            <label>
              Achievement
              <input
                name="achievement"
                maxLength={80}
                defaultValue={achievement}
                required
              />
            </label>
          )}
          <button className="secondary">Update preview</button>
        </form>
      )}
      {["Free Templates", "Custom GFX", "My Templates"].map((section) => {
        const items = gallery.filter((item) => item.gallery === section);
        if (!items.length) return null;
        return (
          <section className="panel min-w-0 space-y-3" key={section}>
            <h2 className="text-base font-bold">{section}</h2>
            <div className="flex min-w-0 gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-3 lg:grid-cols-4">
              {items.map((item) => {
                const query = new URLSearchParams({ kind, template: item.id });
                if (group) query.set("group", group);
                if (recipient) query.set("recipient", recipient.id);
                if (kind === "certificate")
                  query.set("achievement", achievement);
                if (options.match) query.set("match", options.match);
                return (
                  <Link
                    className="w-36 shrink-0 overflow-hidden rounded-xl border border-[var(--ff-border)] md:w-auto aria-[current=true]:border-orange-400"
                    key={item.id}
                    aria-current={template === item.id ? "true" : undefined}
                    href={"/workspace/posters/" + id + "?" + query.toString()}
                  >
                    {item.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private expiring preview URL
                      <img
                        alt=""
                        src={item.thumbnail}
                        loading="lazy"
                        className="aspect-video w-full bg-slate-950 object-contain"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="grid aspect-video place-items-center bg-slate-950"
                      >
                        <div
                          className="grid w-3/4 gap-2"
                          style={{ color: item.color }}
                        >
                          <span className="h-1 w-full bg-current"></span>
                          {[1, 2, 3].map((line) => (
                            <span
                              className="h-1 w-full bg-current opacity-40"
                              key={line}
                            ></span>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="p-3">
                      <p className="break-words text-sm font-bold">
                        {item.name}
                      </p>
                      {item.capacity && (
                        <p className="text-xs text-slate-400">
                          {item.capacity} teams
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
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
          key={[kind, template, data.version, recipient?.id, achievement].join(
            "-",
          )}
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
