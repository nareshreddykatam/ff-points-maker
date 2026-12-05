import "server-only";
import { readFileSync, writeFileSync } from "node:fs";

/* eslint-disable @typescript-eslint/no-explicit-any -- dynamic PostgREST test double */

export const localUiFixtureUserId = "00000000-0000-4000-8000-000000000001";
export const localUiFixtureRole = "owner";

type FixtureEvent = {
  id: string;
  name: string;
  kind: "scrim" | "tournament";
  event_date: string | null;
  organiser_name?: string;
  stage_name?: string;
  event_time_ist?: string;
  published_at: string | null;
  owner_id: string;
  organisation_id: null;
  registered_slots?: number;
  ends_on?: string | null;
  strict_approval: boolean;
};
type FixtureGroup = {
  round_id?: string;
  qualifiers?: number;
  capacity?: number;
  id: string;
  event_id: string;
  match_count: number;
  name: string;
};
type FixtureTeam = {
  id: string;
  event_id: string;
  name: string;
  active: boolean;
  logo_path: string | null;
  player_tags?: string[];
};
type FixtureRow = {
  team_id: string;
  placement: number;
  kills: number;
  players: { id?: string; name: string; kills: number; slot: number }[] | null;
};
type FixtureState = {
  poster_templates?: {
    id: string;
    name: string;
    owner_organisation_id?: string;
    version: number;
    published: boolean;
  }[];
  poster_template_versions?: {
    template_id: string;
    version: number;
    design: Record<string, unknown>;
  }[];
  tournament_rounds?: {
    id: string;
    event_id: string;
    ordinal: number;
    name: string;
  }[];
  events: FixtureEvent[];
  groups: FixtureGroup[];
  teams: FixtureTeam[];
  scoring: Map<string, { placement: number[]; multiplier: number }>;
  assignments: { group_id: string; slot: number; team_id: string }[];
  revisions: {
    event_id: string;
    group_id: string;
    match_number: number;
    version: number;
    submitted: boolean;
    strict_approval: boolean;
    approved_at: string | null;
    actor_id: string;
    screenshot_path: string | null;
    created_at: string;
  }[];
  results: (FixtureRow & {
    event_id: string;
    group_id: string;
    match_number: number;
    version: number;
    team_name: string;
    raw_kills: number;
    placement_points: number;
    kill_points: number;
    total_points: number;
  })[];
  lineups: {
    group_id: string;
    match_number: number;
    version: number;
    team_id: string;
    slot: number;
    player_id: string;
    player_name: string;
    kills: number;
  }[];
  screenshots: {
    group_id: string;
    match_number: number;
    object_path: string;
  }[];
  assets: Map<string, string>;
  match_absences?: {
    group_id: string;
    match_number: number;
    version: number;
    team_id: string;
  }[];
  match_screenshot_references?: FixtureState["screenshots"];
};

const stateKey = Symbol.for("ffpm.localUiFixture.v1");
type FixtureGlobal = typeof globalThis & { [stateKey]?: FixtureState };
function state(): FixtureState {
  const storePath = process.env.FF_LOCAL_UI_FIXTURE_STORE;
  if (storePath) {
    try {
      const saved = JSON.parse(readFileSync(storePath, "utf8"));
      return {
        ...saved,
        scoring: new Map(saved.scoring ?? []),
        assets: new Map(saved.assets ?? []),
      } as FixtureState;
    } catch {
      return {
        events: [],
        groups: [],
        teams: [],
        scoring: new Map(),
        assignments: [],
        revisions: [],
        results: [],
        lineups: [],
        screenshots: [],
        assets: new Map(),
      };
    }
  }
  const root = globalThis as FixtureGlobal;
  root[stateKey] ??= {
    events: [],
    groups: [],
    teams: [],
    scoring: new Map(),
    assignments: [],
    revisions: [],
    results: [],
    lineups: [],
    screenshots: [],
    assets: new Map(),
  };
  return root[stateKey]!;
}

function persist(db = state()) {
  const storePath = process.env.FF_LOCAL_UI_FIXTURE_STORE;
  if (storePath)
    writeFileSync(
      storePath,
      JSON.stringify({
        ...db,
        scoring: [...db.scoring],
        assets: [...db.assets],
      }),
    );
}

const templateList = [
  {
    id: "7b200000-0000-4000-8000-000000000001",
    name: "Minimal",
    slug: "minimal",
    version: 1,
    visibility: "restricted",
  },
  {
    id: "7b200000-0000-4000-8000-000000000002",
    name: "Competitive",
    slug: "competitive",
    version: 1,
    visibility: "restricted",
  },
  {
    id: "7b200000-0000-4000-8000-000000000003",
    name: "Cinematic",
    slug: "cinematic",
    version: 1,
    visibility: "restricted",
  },
];
const ok = <T>(data: T) => ({ data, error: null });
const err = (message: string, code = "P0001") => ({
  data: null,
  error: { message, code },
});

function standings(
  eventId: string,
  groupId?: string | null,
  match?: number | null,
) {
  const db = state();
  const totals = new Map<
    string,
    {
      team_name: string;
      matches_played: number;
      booyahs: number;
      placement_points: number;
      raw_kills: number;
      kill_points: number;
      total_points: number;
    }
  >();
  const revisions = db.revisions.filter(
    (r) =>
      r.event_id === eventId &&
      r.submitted &&
      (!r.strict_approval || !!r.approved_at) &&
      (!groupId || r.group_id === groupId) &&
      (!match || r.match_number === match),
  );
  for (const revision of revisions) {
    for (const row of db.results.filter(
      (m) =>
        m.group_id === revision.group_id &&
        m.match_number === revision.match_number &&
        m.version === revision.version,
    )) {
      const item = totals.get(row.team_id) ?? {
        team_name: row.team_name,
        matches_played: 0,
        booyahs: 0,
        placement_points: 0,
        raw_kills: 0,
        kill_points: 0,
        total_points: 0,
      };
      item.matches_played++;
      item.booyahs += row.placement === 1 ? 1 : 0;
      item.placement_points += row.placement_points;
      item.raw_kills += row.raw_kills;
      item.kill_points += row.kill_points;
      item.total_points += row.total_points;
      totals.set(row.team_id, item);
    }
  }
  return [...totals.entries()]
    .map(([team_id, value]) => ({ team_id, ...value }))
    .sort(
      (a, b) =>
        b.total_points - a.total_points ||
        b.raw_kills - a.raw_kills ||
        b.booyahs - a.booyahs ||
        b.placement_points - a.placement_points ||
        a.team_name
          .toLowerCase()
          .localeCompare(b.team_name.toLowerCase(), "en") ||
        a.team_id.localeCompare(b.team_id),
    )
    .map((row, i) => ({ rank: i + 1, ...row }));
}

class FixtureQuery implements PromiseLike<{ data: any; error: any }> {
  private filters: { key: string; op: string; value: unknown }[] = [];
  private sorter: { key: string; ascending: boolean } | null = null;
  private take: number | null = null;
  private mode: "select" | "insert" | "update" | "delete" = "select";
  private values: any;
  private singleResult: "one" | "maybe" | null = null;
  constructor(private table: string) {}
  select(columns?: string) {
    void columns;
    return this;
  }
  insert(values: any) {
    this.mode = "insert";
    this.values = values;
    return this;
  }
  upsert(values: any) {
    this.mode = "insert";
    this.values = values;
    return this;
  }
  update(values: any) {
    this.mode = "update";
    this.values = values;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  eq(key: string, value: unknown) {
    this.filters.push({ key, op: "eq", value });
    return this;
  }
  neq(key: string, value: unknown) {
    this.filters.push({ key, op: "neq", value });
    return this;
  }
  in(key: string, value: unknown[]) {
    this.filters.push({ key, op: "in", value });
    return this;
  }
  not(key: string, op: string, value: unknown) {
    this.filters.push({ key, op: `not-${op}`, value });
    return this;
  }
  order(key: string, options?: { ascending?: boolean }) {
    this.sorter = { key, ascending: options?.ascending !== false };
    return this;
  }
  limit(value: number) {
    this.take = value;
    return this;
  }
  maybeSingle() {
    this.singleResult = "maybe";
    return this.execute();
  }
  single() {
    this.singleResult = "one";
    return this.execute();
  }
  then<TResult1 = { data: any; error: any }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
  private execute() {
    const db = state();
    let rows: any[] = this.rowsForTable();
    const matches = (row: any) =>
      this.filters.every((f) =>
        f.op === "eq"
          ? row[f.key] === f.value
          : f.op === "neq"
            ? row[f.key] !== f.value
            : f.op === "in"
              ? (f.value as unknown[]).includes(row[f.key])
              : f.op === "not-is"
                ? row[f.key] !== f.value
                : true,
      );
    if (this.mode === "insert") {
      const added = (
        Array.isArray(this.values) ? this.values : [this.values]
      ).map((item) => ({ ...item, id: item.id ?? crypto.randomUUID() }));
      const target = (db as any)[this.table];
      if (Array.isArray(target)) target.push(...added);
      persist(db);
      rows = added;
    } else if (this.mode === "update") {
      rows = rows.filter(matches);
      for (const row of rows) Object.assign(row, this.values);
      persist(db);
      return Promise.resolve(ok(rows));
    } else if (this.mode === "delete") {
      const target = (db as any)[this.table] as any[] | undefined;
      const removed = target?.filter(matches) ?? [];
      if (target)
        (db as any)[this.table] = target.filter((r: any) => !matches(r));
      persist(db);
      return Promise.resolve(ok(removed));
    } else rows = rows.filter(matches);
    const sorter = this.sorter;
    if (sorter)
      rows.sort(
        (a, b) =>
          (a[sorter.key] > b[sorter.key]
            ? 1
            : a[sorter.key] < b[sorter.key]
              ? -1
              : 0) * (sorter.ascending ? 1 : -1),
      );
    if (this.take !== null) rows = rows.slice(0, this.take);
    if (this.singleResult) {
      if (!rows.length && this.singleResult === "maybe")
        return Promise.resolve(ok(null));
      if (rows.length !== 1)
        return Promise.resolve(err("Expected one fixture row.", "PGRST116"));
      return Promise.resolve(ok(rows[0]));
    }
    return Promise.resolve(ok(rows));
  }
  private rowsForTable(): any[] {
    const db = state();
    if (this.table === "poster_templates")
      return [
        ...templateList.map((template) => ({ ...template, published: true })),
        ...(db.poster_templates ?? []),
      ];
    if (this.table === "poster_template_versions")
      return db.poster_template_versions ?? [];
    if (this.table === "scoring_rules") {
      return db.events.flatMap((event) => {
        const rules = db.scoring.get(event.id);
        return rules
          ? [
              {
                event_id: event.id,
                placement: rules.placement,
                kill_multiplier: rules.multiplier,
              },
            ]
          : [];
      });
    }
    if (this.table === "match_screenshot_latest")
      return db.screenshots.map((item) => ({
        object_path: item.object_path,
        group_id: item.group_id,
        match_number: item.match_number,
      }));
    const tableName: Record<string, string> = {
      event_groups: "groups",
      event_teams: "teams",
      group_teams: "assignments",
      result_revisions: "revisions",
      match_results: "results",
      match_lineups: "lineups",
    };
    const table = (db as any)[tableName[this.table] ?? this.table];
    const rows = Array.isArray(table) ? table : [];
    if (this.table === "events")
      return rows.map((event: FixtureEvent) => ({
        ...event,
        event_groups: db.groups
          .filter((g) => g.event_id === event.id)
          .map((g) => ({ ...g, event_groups: undefined })),
        tournament_rounds:
          db.tournament_rounds?.filter((r) => r.event_id === event.id) ?? [],
        event_teams: db.teams.filter((t) => t.event_id === event.id && t.active)
          .length
          ? [
              {
                count: db.teams.filter(
                  (t) => t.event_id === event.id && t.active,
                ).length,
              },
            ]
          : [],
        registered_slots:
          event.registered_slots ??
          db.teams.filter((t) => t.event_id === event.id && t.active).length,
      }));
    if (this.table === "event_groups")
      return rows.map((group: FixtureGroup) => ({
        ...group,
        group_teams: db.assignments
          .filter((a) => a.group_id === group.id)
          .map((a) => ({ slot: a.slot, team_id: a.team_id })),
      }));
    if (this.table === "result_revisions")
      return rows.map((r: any) => ({ ...r, actor_id: r.actor_id }));
    if (this.table === "match_results")
      return rows.map((r: any) => ({ ...r, raw_kills: r.kills }));
    if (this.table === "group_progress") return rows;
    return rows;
  }
}

function makeEvent(args: any) {
  const db = state();
  const eventId = crypto.randomUUID(),
    groupId = crypto.randomUUID();
  const event: FixtureEvent = {
    id: eventId,
    name: args.event_name,
    kind: "scrim",
    event_date: args.starts_on,
    organiser_name: args.organiser,
    stage_name: args.stage,
    event_time_ist: args.starts_at,
    published_at: null,
    owner_id: localUiFixtureUserId,
    organisation_id: null,
    strict_approval: false,
  };
  const group: FixtureGroup = {
    id: groupId,
    event_id: eventId,
    match_count: args.matches,
    name: "Group A",
  };
  db.events.push(event);
  db.groups.push(group);
  db.scoring.set(eventId, {
    placement: args.points,
    multiplier: Number(args.multiplier),
  });
  args.team_names.forEach((name: string, index: number) => {
    const id = crypto.randomUUID();
    db.teams.push({
      id,
      event_id: eventId,
      name,
      active: true,
      logo_path: null,
    });
    db.assignments.push({ group_id: groupId, slot: index + 1, team_id: id });
  });
  persist(db);
  return eventId;
}

function saveRows(
  groupId: string,
  match: number,
  expected: number,
  rows: FixtureRow[],
  submit: boolean,
  screenshot: string | null,
  absent: string[] = [],
) {
  const db = state();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) return err("Match group not found.");
  const current = db.revisions
    .filter((r) => r.group_id === groupId && r.match_number === match)
    .sort((a, b) => b.version - a.version)[0];
  if ((current?.version ?? 0) !== expected)
    return err("A newer revision exists.", "40001");
  const places = rows.map((r) => r.placement);
  if (new Set(places).size !== places.length)
    return err("Placements must be unique.", "23505");
  if (
    submit &&
    (db.assignments.some(
      (a) =>
        a.group_id === groupId &&
        !absent.includes(a.team_id) &&
        !rows.some((row) => row.team_id === a.team_id),
    ) ||
      rows.some(
        (r) =>
          !Number.isInteger(r.placement) ||
          !Number.isInteger(r.kills) ||
          r.placement < 1 ||
          r.placement > 12 ||
          r.kills < 0,
      ))
  )
    return err("Complete and valid results are required before submission.");
  const version = expected + 1;
  const event = db.events.find((e) => e.id === group.event_id)!;
  const scoring = db.scoring.get(group.event_id)!;
  db.results = db.results.filter(
    (r) => !(r.group_id === groupId && r.match_number === match),
  );
  db.lineups = db.lineups.filter(
    (r) => !(r.group_id === groupId && r.match_number === match),
  );
  for (const row of rows) {
    const team = db.teams.find((t) => t.id === row.team_id);
    if (!team) return err("Unknown fixture team.");
    const placementPoints = scoring.placement[row.placement - 1] ?? 0;
    const killPoints = row.kills * scoring.multiplier;
    db.results.push({
      ...row,
      event_id: group.event_id,
      group_id: groupId,
      match_number: match,
      version,
      team_name: team.name,
      raw_kills: row.kills,
      placement_points: placementPoints,
      kill_points: killPoints,
      total_points: placementPoints + killPoints,
    });
    for (const player of row.players ?? [])
      db.lineups.push({
        group_id: groupId,
        match_number: match,
        version,
        team_id: row.team_id,
        slot: player.slot,
        player_id: player.id ?? crypto.randomUUID(),
        player_name: player.name,
        kills: player.kills,
      });
  }
  db.revisions.push({
    event_id: event.id,
    group_id: groupId,
    match_number: match,
    version,
    submitted: submit,
    strict_approval: event.strict_approval,
    approved_at: event.strict_approval
      ? null
      : submit
        ? new Date().toISOString()
        : null,
    actor_id: localUiFixtureUserId,
    screenshot_path: screenshot,
    created_at: new Date().toISOString(),
  });
  persist(db);
  return ok(version);
}

async function rpc(name: string, args: any) {
  const db = state();
  if (name === "create_tournament_plan") {
    if (
      args.target_org ||
      !Array.isArray(args.rounds) ||
      args.rounds.length > 50 ||
      !Number.isInteger(args.slots) ||
      args.slots < 1 ||
      args.rounds.some(
        (r: any) =>
          !r.name?.trim() ||
          ![r.groups, r.capacity, r.matches, r.qualifiers].every(
            Number.isInteger,
          ) ||
          r.groups < 1 ||
          r.groups > 500 ||
          r.capacity < 1 ||
          r.capacity > 12 ||
          r.matches < 1 ||
          r.qualifiers < 0 ||
          r.qualifiers > r.capacity,
      )
    )
      return err("Invalid local tournament plan.");
    const id = crypto.randomUUID();
    db.events.push({
      id,
      name: args.event_name,
      kind: "tournament",
      event_date: args.starts_on,
      organiser_name: args.organiser,
      stage_name: args.stage,
      event_time_ist: args.starts_at,
      ends_on: args.ends,
      registered_slots: args.slots,
      published_at: null,
      owner_id: localUiFixtureUserId,
      organisation_id: null,
      strict_approval: false,
    });
    db.scoring.set(id, {
      placement: args.points,
      multiplier: Number(args.multiplier),
    });
    db.tournament_rounds ??= [];
    for (const [index, round] of args.rounds.entries()) {
      const roundId = crypto.randomUUID();
      db.tournament_rounds.push({
        id: roundId,
        event_id: id,
        ordinal: index + 1,
        name: round.name,
      });
      for (let n = 1; n <= round.groups; n++)
        db.groups.push({
          id: crypto.randomUUID(),
          event_id: id,
          round_id: roundId,
          name: "Group " + n,
          capacity: round.capacity,
          match_count: round.matches,
          qualifiers: round.qualifiers,
        });
    }
    persist(db);
    return ok(id);
  }
  if (
    name === "create_scrim" ||
    name === "create_org_scrim" ||
    name === "create_scheduled_scrim"
  )
    return ok(makeEvent(args));
  if (name === "tournament_slot_export") {
    const rounds = (db.tournament_rounds ?? [])
      .filter((round) => round.event_id === args.target)
      .sort((a, b) => a.ordinal - b.ordinal);
    return ok(
      rounds.flatMap((round) =>
        db.groups
          .filter((group) => group.round_id === round.id)
          .sort((a, b) => a.name.localeCompare(b.name))
          .flatMap((group) =>
            db.assignments
              .filter((slot) => slot.group_id === group.id)
              .sort((a, b) => a.slot - b.slot)
              .flatMap((slot) => {
                const team = db.teams.find((item) => item.id === slot.team_id);
                return team
                  ? [
                      {
                        round_name: round.name,
                        group_name: group.name,
                        slot: slot.slot,
                        team_name: team.name,
                      },
                    ]
                  : [];
              }),
          ),
      ),
    );
  }
  if (name === "group_progress")
    return ok(
      db.groups
        .filter((g) => !args?.target || g.event_id === args.target)
        .map((group) => ({
          event_id: group.event_id,
          group_id: group.id,
          scheduled: group.match_count,
          completed: db.revisions.filter(
            (r) =>
              r.group_id === group.id &&
              r.submitted &&
              (!r.strict_approval || r.approved_at),
          ).length,
        })),
    );
  if (name === "player_defaults" || name === "player_leaderboard")
    return ok([]);
  if (name === "workspace_standings") {
    const groups = db.groups.filter(
      (group) =>
        group.event_id === args.target &&
        (!args.target_group || group.id === args.target_group) &&
        (!args.match_no || args.match_no <= group.match_count),
    );
    const latest = new Map<string, FixtureState["revisions"][number]>();
    for (const revision of db.revisions) {
      if (
        !groups.some(
          (group) =>
            group.id === revision.group_id &&
            revision.match_number <= group.match_count,
        ) ||
        (args.match_no && revision.match_number !== args.match_no) ||
        (revision.strict_approval &&
          (!revision.submitted || !revision.approved_at))
      )
        continue;
      const key = revision.group_id + ":" + revision.match_number;
      if ((latest.get(key)?.version ?? 0) < revision.version)
        latest.set(key, revision);
    }
    const revisions = [...latest.values()];
    const scheduled = groups.reduce(
      (sum, group) => sum + (args.match_no ? 1 : group.match_count),
      0,
    );
    const completed = revisions.filter((revision) => revision.submitted).length;
    const teams = db.teams
      .filter((team) => team.event_id === args.target && team.active)
      .map((team) => ({
        ...team,
        slot: Math.min(
          ...db.assignments
            .filter(
              (assignment) =>
                assignment.team_id === team.id &&
                groups.some((group) => group.id === assignment.group_id),
            )
            .map((assignment) => assignment.slot),
        ),
      }))
      .filter(
        (team) =>
          !(args.target_group || args.match_no) || Number.isFinite(team.slot),
      )
      .sort((a, b) =>
        a.slot === b.slot ? a.name.localeCompare(b.name) : a.slot - b.slot,
      );
    const rows = teams.map((team) => {
      const results = db.results.filter(
        (row) =>
          row.team_id === team.id &&
          revisions.some(
            (revision) =>
              row.group_id === revision.group_id &&
              row.match_number === revision.match_number &&
              row.version === revision.version,
          ),
      );
      const absent =
        args.match_no &&
        db.match_absences?.some(
          (row) =>
            row.team_id === team.id &&
            revisions.some(
              (revision) =>
                row.group_id === revision.group_id &&
                row.match_number === revision.match_number &&
                row.version === revision.version,
            ),
        );
      return {
        rank: null as number | null,
        team_id: team.id,
        team_name: team.name,
        matches_played: results.length,
        booyahs: results.filter((row) => row.placement === 1).length,
        placement_points: results.reduce(
          (sum, row) => sum + row.placement_points,
          0,
        ),
        raw_kills: results.reduce((sum, row) => sum + row.raw_kills, 0),
        kill_points: results.reduce((sum, row) => sum + row.kill_points, 0),
        total_points: results.reduce((sum, row) => sum + row.total_points, 0),
        participation: results.length
          ? "played"
          : absent
            ? "absent"
            : "pending",
        matches_completed: completed,
        matches_scheduled: scheduled,
      };
    });
    const played = rows
      .filter((row) => row.matches_played)
      .sort(
        (a, b) =>
          b.total_points - a.total_points ||
          b.raw_kills - a.raw_kills ||
          b.booyahs - a.booyahs ||
          b.placement_points - a.placement_points ||
          a.team_name.localeCompare(b.team_name) ||
          a.team_id.localeCompare(b.team_id),
      );
    played.forEach((row, index) => {
      row.rank = index + 1;
    });
    return ok([...played, ...rows.filter((row) => !row.matches_played)]);
  }
  if (name === "event_standings")
    return ok(standings(args.target, args.target_group, args.match_no));
  if (name === "set_event_team_tags") {
    const team = db.teams.find(
      (item) => item.id === args.team && item.event_id === args.target,
    );
    if (!team) return err("Team unavailable.");
    team.player_tags = args.tags;
    persist(db);
    return ok(null);
  }
  if (name === "save_manual_match") {
    const result = saveRows(
      args.target_group,
      args.match_no,
      args.expected_version,
      args.rows,
      args.finalize,
      args.screenshot,
      args.absent,
    );
    if (result.error) return result;
    const saved = state();
    saved.match_absences ??= [];
    for (const team_id of args.absent)
      saved.match_absences.push({
        group_id: args.target_group,
        match_number: args.match_no,
        version: result.data!,
        team_id,
      });
    persist(saved);
    return result;
  }
  if (name === "save_player_match" || name === "submit_verified_player_match")
    return saveRows(
      args.target_group,
      args.match_no,
      args.expected_version,
      args.rows,
      name === "submit_verified_player_match" || args.finalize === true,
      args.screenshot ?? null,
    );
  if (name === "attach_match_screenshot") {
    db.match_screenshot_references ??= [];
    if (
      !db.match_screenshot_references.some(
        (ref) =>
          ref.group_id === args.target_group &&
          ref.match_number === args.match_no &&
          ref.object_path === args.object,
      )
    )
      db.match_screenshot_references.push({
        group_id: args.target_group,
        match_number: args.match_no,
        object_path: args.object,
      });
    db.screenshots = db.screenshots.filter(
      (r) =>
        !(r.group_id === args.target_group && r.match_number === args.match_no),
    );
    db.screenshots.push({
      group_id: args.target_group,
      match_number: args.match_no,
      object_path: args.object,
    });
    persist(db);
    return ok(true);
  }
  if (name === "is_platform_admin")
    return ok(process.env.FF_LOCAL_UI_FIXTURE_ROLE === "admin");
  if (name === "platform_overview")
    return ok({
      users: [],
      organisations: [],
      activity: [],
      templates: [
        ...templateList.map((t) => ({
          ...t,
          published: false,
          design: { style: t.slug },
          grants: [],
          versions: [1],
        })),
        ...(db.poster_templates ?? []).map((t) => ({
          ...t,
          design:
            db.poster_template_versions?.find(
              (v) => v.template_id === t.id && v.version === t.version,
            )?.design ?? {},
          grants: [],
          versions: [t.version],
        })),
      ],
    });
  if (name === "poster_payload") {
    const event = db.events.find((e) => e.id === args.target);
    if (!event) return err("Fixture event unavailable.");
    return ok({
      event_name: event.name,
      date: event.event_date,
      round: null,
      group: null,
      match: args.poster_type === "match" ? args.match_no : null,
      rows: standings(
        event.id,
        args.target_group,
        args.poster_type === "match" ? args.match_no : null,
      ).map((row) => ({ ...row, context: "", qualified: false })),
      design: db.poster_template_versions?.find(
        (version) => version.template_id === args.template,
      )?.design ?? {
        style: "competitive",
        accent: "#bef264",
        background: "#121714",
        text: "#f4f8f0",
        font: "system-ui",
      },
      version: 1,
      team_logos: {},
      event_logo: null,
      organisation_logo: null,
    });
  }
  if (name === "update_scrim_team") {
    const team = db.teams.find((t) => t.id === args.team_key && t.active);
    if (!team) return err("Team unavailable.");
    if (!args.remove_team) team.name = args.team_name;
    else team.active = false;
    persist(db);
    return ok(team.id);
  }
  if (name === "set_event_strict_approval") {
    const event = db.events.find((e) => e.id === args.target);
    if (!event) return err("Event unavailable.");
    event.strict_approval = args.enabled;
    persist(db);
    return ok(true);
  }
  if (name === "approve_scrim_revision") {
    const revision = db.revisions.find(
      (r) =>
        r.group_id === args.target_group &&
        r.match_number === args.match_no &&
        r.version === args.version_no,
    );
    if (!revision) return err("Revision unavailable.");
    revision.approved_at = new Date().toISOString();
    persist(db);
    return ok(true);
  }
  if (name === "save_match")
    return saveRows(
      args.target_group,
      args.match_no,
      args.expected_version,
      args.rows.map((r: any) => ({ ...r, players: null })),
      args.finalize,
      args.screenshot,
    );
  if (name === "set_team_logo" || name === "invite_member") return ok(true);
  return ok(null);
}

export function createLocalUiFixtureClient() {
  return {
    from: (table: string) => new FixtureQuery(table),
    rpc,
    storage: {
      from: (bucket: string) => {
        void bucket;
        return {
          upload: async (path: string, file: File) => {
            const db = state();
            db.assets.set(
              path,
              `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`,
            );
            persist(db);
            return ok({ path });
          },
          createSignedUrl: async (path: string) =>
            ok({ signedUrl: state().assets.get(path) ?? "" }),
          createSignedUrls: async (paths: string[]) =>
            ok(
              paths.map((path) => ({
                path,
                signedUrl: state().assets.get(path) ?? "",
              })),
            ),
          remove: async (paths: string[]) => {
            const db = state();
            paths.forEach((path) => db.assets.delete(path));
            persist(db);
            return ok({});
          },
        };
      },
    },
    auth: {
      getClaims: async () => ({
        data: {
          claims: {
            sub: localUiFixtureUserId,
            email: "fixture@example.invalid",
            app_metadata: {},
          },
        },
        error: null,
      }),
    },
  };
}
