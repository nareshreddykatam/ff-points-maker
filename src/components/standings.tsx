export type Standing = {
  rank: number | null;
  participation?: "played" | "absent" | "pending";
  matches_completed?: number;
  matches_scheduled?: number;
  team_id: string;
  team_name: string;
  matches_played: number;
  booyahs: number;
  placement_points: number;
  raw_kills: number;
  kill_points: number;
  total_points: number;
  logo?: string;
};
const columns = [
  ["matches_played", "MP"],
  ["booyahs", "Booyahs"],
  ["placement_points", "Placement"],
  ["raw_kills", "Raw kills"],
  ["kill_points", "Kill points"],
] as const;
function Logo({ url }: { url?: string }) {
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="size-7 shrink-0 rounded object-contain" />
  );
}
export function Standings({
  rows,
  title,
}: {
  rows: Standing[];
  title: string;
}) {
  const progress = rows[0];
  return (
    <section className="panel min-w-0">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {progress?.matches_scheduled !== undefined && (
        <p className="mb-3 text-sm text-slate-300">
          {progress.matches_completed === progress.matches_scheduled &&
          progress.matches_scheduled > 0
            ? "Final"
            : "Provisional"}{" "}
          · Matches completed: {progress.matches_completed}/
          {progress.matches_scheduled}
        </p>
      )}
      {!rows.length ? (
        <p className="text-sm text-slate-400">No teams are assigned.</p>
      ) : (
        <>
          <div className="divide-y divide-slate-800 lg:hidden">
            {rows.map((row) => (
              <details key={row.team_id} className="py-2">
                <summary className="grid min-h-12 cursor-pointer list-none grid-cols-[1.8rem_minmax(0,1fr)_auto] items-center gap-2">
                  <span className="font-mono text-indigo-300">
                    {row.rank ?? "—"}
                  </span>
                  <span className="flex min-w-0 items-center gap-2 break-words font-semibold">
                    <Logo url={row.logo} />
                    {row.team_name}
                    {row.participation && row.participation !== "played" && (
                      <small className="text-slate-400 capitalize">
                        {row.participation}
                      </small>
                    )}
                  </span>
                  <span className="badge">
                    {row.matches_played} MP · {row.total_points} pts
                  </span>
                </summary>
                <dl className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950/50 p-3 text-xs sm:grid-cols-5">
                  {columns.map(([field, label]) => (
                    <div key={field}>
                      <dt className="text-slate-400">{label}</dt>
                      <dd className="font-bold">{row[field]}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {[
                    "Rank",
                    "Team",
                    ...columns.map(([, label]) => label),
                    "Total",
                  ].map((label) => (
                    <th
                      className="whitespace-nowrap p-2"
                      key={label}
                      scope="col"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr className="border-t border-slate-800" key={row.team_id}>
                    <td className="p-2 font-mono text-indigo-300">
                      {row.rank ?? "—"}
                    </td>
                    <th className="p-2" scope="row">
                      <span className="flex items-center gap-2">
                        <Logo url={row.logo} />
                        {row.team_name}
                        {row.participation &&
                          row.participation !== "played" && (
                            <small className="text-slate-400 capitalize">
                              {row.participation}
                            </small>
                          )}
                      </span>
                    </th>
                    {columns.map(([field]) => (
                      <td key={field} className="p-2">
                        {row[field]}
                      </td>
                    ))}
                    <td className="p-2 font-bold">{row.total_points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
