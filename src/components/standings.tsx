export type Standing = {
  rank: number;
  team_id: string;
  team_name: string;
  matches_played: number;
  booyahs: number;
  placement_points: number;
  raw_kills: number;
  kill_points: number;
  total_points: number;
};

export function Standings({
  rows,
  title,
}: {
  rows: Standing[];
  title: string;
}) {
  return (
    <section className="panel min-w-0">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-300">
              <tr>
                {[
                  "Rank",
                  "Team",
                  "Matches",
                  "Booyahs",
                  "Placement",
                  "Raw kills",
                  "Kill points",
                  "Total",
                ].map((label) => (
                  <th key={label} className="whitespace-nowrap p-2" scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.team_id} className="border-t border-zinc-800">
                  {[
                    row.rank,
                    row.team_name,
                    row.matches_played,
                    row.booyahs,
                    row.placement_points,
                    row.raw_kills,
                    row.kill_points,
                    row.total_points,
                  ].map((value, index) => (
                    <td key={index} className="p-2">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-zinc-300">
          Standings appear after a match is submitted.
        </p>
      )}
    </section>
  );
}
