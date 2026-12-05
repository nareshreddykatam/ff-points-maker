import type { Standing } from "./standings";

export function BooyahLeaderboard({ rows }: { rows: Standing[] }) {
  const leaders = rows
    .filter((row) => row.booyahs > 0)
    .sort(
      (a, b) =>
        b.booyahs - a.booyahs || (a.rank ?? Infinity) - (b.rank ?? Infinity),
    );
  if (!leaders.length) return null;
  return (
    <details className="panel">
      <summary className="cursor-pointer text-lg font-bold">
        Booyah leaderboard
      </summary>
      <ol className="mt-3 divide-y divide-slate-800">
        {leaders.map((row) => (
          <li key={row.team_id} className="flex justify-between gap-3 py-2">
            <span>{row.team_name}</span>
            <strong>
              {row.booyahs} Booyah{row.booyahs === 1 ? "" : "s"}
            </strong>
          </li>
        ))}
      </ol>
    </details>
  );
}
