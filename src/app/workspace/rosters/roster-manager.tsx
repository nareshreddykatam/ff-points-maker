"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  importRosterRows,
  parseCsv,
  type RosterTeam,
} from "@/lib/events/roster-import";
import { decodeTeamCards, encodeTeamCards } from "@/lib/events/team-card-file";
import { moveRosterPlayer, saveRosters } from "./actions";

const blank = () => ({
  ign: "",
  uid: "",
  substitute: false,
  aliases: [] as string[],
});
export function RosterManager({
  teams,
  organisations,
}: {
  teams: (RosterTeam & { id: string; organisation: string | null })[];
  organisations: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState("");
  const [draft, setDraft] = useState<RosterTeam>({
    name: "",
    tag: "",
    players: [blank()],
  });
  const [imported, setImported] = useState<RosterTeam[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(items: RosterTeam[]) {
    setBusy(true);
    setMessage("");
    try {
      const response = await saveRosters(scope || null, items);
      setMessage(response.error ?? "Saved " + response.count + " roster(s).");
      if (!response.error) {
        setImported([]);
        router.refresh();
      }
    } catch {
      setMessage("Roster save failed.");
    } finally {
      setBusy(false);
    }
  }
  function downloadCard(team: RosterTeam) {
    setMessage("");
    try {
      const url = URL.createObjectURL(
        new Blob([encodeTeamCards([team])], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download =
        "ffpm-team-" +
        (team.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "card") +
        ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not export this team card.",
      );
    }
  }
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-3xl font-black">Team and player rosters</h1>
        <p className="mt-2 text-sm text-slate-400">
          Register a roster once and link it to event teams before scoring.
        </p>
      </header>
      <label>
        Search team or player
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search team, tag, IGN or UID"
        />
      </label>
      <section className="grid gap-3 md:grid-cols-2">
        {teams
          .filter((team) =>
            [
              team.name,
              team.tag,
              ...team.players.flatMap((p) => [p.ign, p.uid ?? ""]),
            ].some((value) =>
              value.toLowerCase().includes(search.toLowerCase()),
            ),
          )
          .map((team) => (
            <article key={team.id} className="panel space-y-2">
              <div className="flex justify-between gap-2">
                <h2 className="font-bold">
                  {team.name}{" "}
                  {team.tag && <span className="badge">{team.tag}</span>}
                </h2>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setScope(team.organisation ?? "");
                    setDraft(team);
                    document.getElementById("roster-editor")?.scrollIntoView();
                  }}
                >
                  Edit roster
                </button>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={() => downloadCard(team)}
              >
                Export team card
              </button>
              <ul className="text-sm text-slate-300">
                {team.players.map((p, i) => (
                  <li key={i}>
                    {p.ign}
                    {p.uid ? " · UID " + p.uid : ""}
                    {p.substitute ? " · Substitute" : ""}
                  </li>
                ))}
              </ul>
            </article>
          ))}
      </section>
      <details className="panel">
        <summary className="cursor-pointer font-bold">
          Transfer a registered player
        </summary>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const result = await moveRosterPlayer(
              String(form.get("target")),
              String(form.get("player")),
            );
            setMessage(
              result.error ??
                "Player transferred. Existing event rosters are unchanged.",
            );
            if (!result.error) router.refresh();
          }}
        >
          <label>
            Player
            <select name="player" required>
              <option value="">Choose player</option>
              {teams.flatMap((team) =>
                team.players.map((player) =>
                  player.id ? (
                    <option key={player.id} value={player.id}>
                      {player.ign} · {team.name}
                    </option>
                  ) : null,
                ),
              )}
            </select>
          </label>
          <label>
            Destination team
            <select name="target" required>
              <option value="">Choose destination</option>
              {teams.map((team) => (
                <option value={team.id} key={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary self-end">Transfer player</button>
        </form>
      </details>
      <section className="panel space-y-4" id="roster-editor">
        <h2 className="text-lg font-bold">Register or update a team</h2>
        <label>
          Workspace
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">Personal workspace</option>
            {organisations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </label>
        {message && <p role="status">{message}</p>}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save([draft]);
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              Team name
              <input
                value={draft.name}
                required
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              Team tag
              <input
                value={draft.tag}
                maxLength={24}
                onChange={(e) => setDraft({ ...draft, tag: e.target.value })}
              />
            </label>
          </div>
          {draft.players.map((player, i) => (
            <fieldset
              className="space-y-2 rounded border border-slate-800 p-3"
              key={i}
            >
              <legend>Player {i + 1}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(["ign", "uid", "aliases"] as const).map((key) => {
                  const field = (
                    <label key={key}>
                      {key === "ign"
                        ? "IGN"
                        : key === "uid"
                          ? "Free Fire UID"
                          : "Aliases (semicolon-separated)"}
                      <input
                        required={key === "ign"}
                        inputMode={key === "uid" ? "numeric" : "text"}
                        value={
                          key === "aliases"
                            ? player.aliases.join(";")
                            : (player[key] ?? "")
                        }
                        onChange={(e) => {
                          const value = e.target.value;
                          setDraft({
                            ...draft,
                            players: draft.players.map((p, j) =>
                              j === i
                                ? {
                                    ...p,
                                    [key]:
                                      key === "aliases"
                                        ? value.split(";")
                                        : value,
                                  }
                                : p,
                            ),
                          });
                        }}
                      />
                    </label>
                  );
                  return key === "ign" ? (
                    <div key={key}>{field}</div>
                  ) : (
                    <details key={key} className="settings-disclosure">
                      <summary>
                        {key === "uid" ? "Player ID" : "Aliases"}
                      </summary>
                      {field}
                    </details>
                  );
                })}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={player.substitute}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        players: draft.players.map((p, j) =>
                          j === i ? { ...p, substitute: e.target.checked } : p,
                        ),
                      })
                    }
                  />
                  Substitute
                </label>
              </div>
              {draft.players.length > 1 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      players: draft.players.filter((_, j) => j !== i),
                    })
                  }
                >
                  Remove slot
                </button>
              )}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              className="secondary"
              type="button"
              disabled={draft.players.length >= 6}
              onClick={() =>
                setDraft({ ...draft, players: [...draft.players, blank()] })
              }
            >
              Add player
            </button>
            <button className="action" disabled={busy}>
              Save roster
            </button>
          </div>
        </form>
        <details className="border-t border-slate-800 pt-3">
          <summary className="cursor-pointer font-bold">
            Import team cards, Excel or CSV
          </summary>
          <p className="my-3 text-sm text-slate-400">
            Use headers Team, Tag, IGN, UID, Substitute and Aliases. Importing
            an existing team replaces its active roster. A matching UID moves
            that player to the new team while retaining membership history.
          </p>
          <label>
            Roster workbook
            <input
              type="file"
              accept=".json,.csv,.xlsx"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setMessage("");
                setImported([]);
                try {
                  if (file.size > 2097152)
                    throw new Error("Use a workbook up to 2 MB.");
                  const name = file.name.toLowerCase();
                  if (name.endsWith(".json")) {
                    setImported(decodeTeamCards(await file.text()));
                    return;
                  }
                  const rows = name.endsWith(".csv")
                    ? parseCsv(await file.text())
                    : await (
                        await import("read-excel-file/browser")
                      ).readSheet(file, 1);
                  setImported(importRosterRows(rows));
                } catch (error) {
                  setMessage(
                    error instanceof Error ? error.message : "Import failed.",
                  );
                }
              }}
            />
          </label>
          {!!imported.length && (
            <div className="mt-3 space-y-2">
              <ul>
                {imported.map((team) => (
                  <li key={team.name}>
                    {team.name} · {team.players.length} players
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="action"
                disabled={busy}
                onClick={() => void save(imported)}
              >
                Confirm roster import
              </button>
            </div>
          )}
        </details>
      </section>
    </div>
  );
}
