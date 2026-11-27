export type ShadowPlayer = {
  id: string;
  kills: number | null;
  uncertain?: boolean;
};
export type ShadowTeam = {
  id: string;
  name: string;
  placement: number | null;
  players: ShadowPlayer[];
  complete?: boolean;
};
export type OfficialTeam = {
  id: string;
  placement: number;
  players: { id: string; kills: number }[];
  points: number;
  rank: number;
};
export type ShadowRules = { placements: number[]; multiplier: number };

export function compareShadowMatch(
  observed: ShadowTeam[],
  official: OfficialTeam[],
  rules: ShadowRules,
) {
  const actual = new Map(observed.map((team) => [team.id, team]));
  const fields: {
    team: string;
    player?: string;
    kind: string;
    expected: number | string;
    actual?: number | string;
    status: string;
  }[] = [];
  const add = (
    team: string,
    kind: string,
    expected: number | string,
    value?: number | string,
    player?: string,
  ) => {
    fields.push({
      team,
      kind,
      expected,
      actual: value,
      player,
      status:
        value === undefined
          ? "missing"
          : value === expected
            ? "correct"
            : "incorrect",
    });
  };
  const scores = new Map<
    string,
    {
      points: number;
      kills: number;
      booyah: number;
      placementPoints: number;
      name: string;
    }
  >();
  for (const truth of official) {
    const team = actual.get(truth.id);
    add(truth.id, "placement", truth.placement, team?.placement ?? undefined);
    const reads = new Map(
      team?.players.filter((p) => !p.uncertain).map((p) => [p.id, p]),
    );
    for (const player of truth.players) {
      const read = reads.get(player.id);
      add(truth.id, "identity", player.id, read?.id, player.id);
      add(
        truth.id,
        "individualKills",
        player.kills,
        read?.kills ?? undefined,
        player.id,
      );
    }
    for (const id of reads.keys())
      if (!truth.players.some((p) => p.id === id))
        add(truth.id, "unexpectedIdentity", "none", id, id);
    if (
      team?.complete &&
      team.placement !== null &&
      team.players.length &&
      team.players.every((player) => !player.uncertain && player.kills !== null)
    ) {
      const kills = team.players.reduce(
        (total, player) => total + player.kills!,
        0,
      );
      const placementPoints = rules.placements[team.placement - 1];
      if (placementPoints !== undefined)
        scores.set(team.id, {
          points: placementPoints + kills * rules.multiplier,
          kills,
          booyah: Number(team.placement === 1),
          placementPoints,
          name: team.name,
        });
    }
    add(truth.id, "points", truth.points, scores.get(truth.id)?.points);
  }
  for (const team of observed)
    if (!official.some((item) => item.id === team.id))
      add(team.id, "unexpectedTeam", "none", team.id);
  const ranked =
    scores.size === official.length &&
    !fields.some((field) => field.kind === "unexpectedTeam")
      ? [...scores.entries()].sort(
          ([id, a], [other, b]) =>
            b.points - a.points ||
            b.kills - a.kills ||
            b.booyah - a.booyah ||
            b.placementPoints - a.placementPoints ||
            (a.name.toLowerCase() < b.name.toLowerCase()
              ? -1
              : a.name.toLowerCase() > b.name.toLowerCase()
                ? 1
                : 0) ||
            (id < other ? -1 : id > other ? 1 : 0),
        )
      : [];
  for (const team of official) {
    const index = ranked.findIndex(([id]) => id === team.id);
    add(team.id, "ranking", team.rank, index < 0 ? undefined : index + 1);
  }
  const expectedFields = fields.filter(
    (field) => !field.kind.startsWith("unexpected"),
  );
  return {
    fields,
    coverage: {
      covered: expectedFields.filter((field) => field.status !== "missing")
        .length,
      total: expectedFields.length,
    },
    corrections: fields.filter((field) => field.status !== "correct"),
  };
}
