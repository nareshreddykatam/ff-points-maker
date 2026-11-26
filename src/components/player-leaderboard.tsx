export type PlayerStanding = {
  rank: number;
  player_id: string;
  player_name: string;
  team_name: string;
  matches: number;
  kills: number;
  average: number;
};
export function PlayerLeaderboard({ rows }: { rows: PlayerStanding[] }) {
  return (
    <section className="panel space-y-4">
      <h2 className="text-xl font-bold">Player leaderboard</h2>
      {!rows.length ? (
        <p className="text-sm text-slate-400">
          Player statistics appear after results with recorded lineups are
          submitted and approved where required.
        </p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {rows.slice(0, 3).map((row) => (
              <article
                className="rounded-xl border border-indigo-400/20 bg-indigo-400/10 p-3"
                key={row.player_id}
              >
                <p className="text-xs font-semibold text-indigo-200">
                  Top fragger · {row.rank}
                </p>
                <h3 className="mt-1 break-words font-bold">
                  {row.player_name}
                </h3>
                <p className="text-sm text-slate-300">
                  {row.kills} kills · {row.team_name}
                </p>
              </article>
            ))}
          </div>
          <ol className="divide-y divide-slate-800">
            {rows.map((row) => (
              <li
                className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-2 py-3"
                key={row.player_id}
              >
                <span className="font-bold text-indigo-300">{row.rank}</span>
                <div className="min-w-0 break-words font-semibold">
                  {row.player_name}
                  <div className="text-xs font-normal text-slate-400">
                    {row.team_name} · {row.matches} matches
                  </div>
                </div>
                <div className="text-right font-bold">
                  {row.kills} kills
                  <span className="block text-xs font-normal text-slate-400">
                    {row.average} avg.
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
