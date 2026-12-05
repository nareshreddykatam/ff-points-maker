export const teamLeaderboardMetrics = {
  warheads: {
    title: "Top Teams / Warheads",
    field: "total_points",
    label: "Total points",
    accent: "#fbbf24",
  },
  highest_kills: {
    title: "Highest Kill Teams",
    field: "raw_kills",
    label: "Kills",
    accent: "#67e8f9",
  },
  highest_placement: {
    title: "Highest Placement Points Teams",
    field: "placement_points",
    label: "Placement points",
    accent: "#c4b5fd",
  },
} as const;

export function isTeamLeaderboard(
  kind: string,
): kind is keyof typeof teamLeaderboardMetrics {
  return Object.hasOwn(teamLeaderboardMetrics, kind);
}

type ScoredRow = {
  rank: number | null;
  matches_played?: number;
  raw_kills?: number;
  placement_points?: number;
  total_points?: number;
};

export function rankPosterTeams<T extends ScoredRow>(
  rows: readonly T[],
  field: (typeof teamLeaderboardMetrics)[keyof typeof teamLeaderboardMetrics]["field"],
) {
  return rows
    .filter(
      (row) => (row.matches_played ?? 0) > 0 && Number.isFinite(row[field]),
    )
    .sort(
      (a, b) =>
        b[field]! - a[field]! || (a.rank ?? Infinity) - (b.rank ?? Infinity),
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));
}
