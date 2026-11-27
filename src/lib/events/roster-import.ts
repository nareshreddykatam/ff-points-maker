import { normalizeIgn } from "./recognition.ts";

export type RosterPlayer = {
  id?: string;
  ign: string;
  uid?: string;
  substitute: boolean;
  aliases: string[];
};
export type RosterTeam = { name: string; tag: string; players: RosterPlayer[] };

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else value += char;
  }
  if (quoted) throw new Error("A CSV value has an unclosed quote.");
  if (row.length || value) rows.push([...row, value]);
  return rows;
}

export function importRosterRows(rows: unknown[][]): RosterTeam[] {
  if (!rows.length || rows.length > 601)
    throw new Error("Import up to 600 players with a header row.");
  const headers = rows[0].map((x) =>
    String(x ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z]/g, ""),
  );
  const col = (...keys: string[]) => headers.findIndex((x) => keys.includes(x));
  const team = col("team", "teamname"),
    ign = col("ign", "player", "playername"),
    tag = col("tag", "teamtag"),
    uid = col("uid", "freefireuid"),
    alias = col("aliases", "alias"),
    sub = col("substitute", "sub");
  if (team < 0 || ign < 0)
    throw new Error("The header must include Team and IGN.");
  const teams = new Map<string, RosterTeam>();
  for (const [i, row] of rows.slice(1).entries()) {
    const val = (index: number) => String(row[index] ?? "").trim();
    if (row.every((value) => !String(value ?? "").trim())) continue;
    const name = val(team),
      player = val(ign);
    if (!name || !player)
      throw new Error("Row " + (i + 2) + ": team and IGN are required.");
    const key = name.toLowerCase();
    const item = teams.get(key) ?? { name, tag: val(tag), players: [] };
    item.players.push({
      ign: player,
      uid: val(uid) || undefined,
      substitute: /^(yes|true|1|sub)$/i.test(val(sub)),
      aliases: val(alias)
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean),
    });
    teams.set(key, item);
  }
  const result = [...teams.values()];
  const issue = validateRosters(result);
  if (issue) throw new Error(issue);
  return result;
}

export function validateRosters(teams: RosterTeam[]): string | null {
  if (!Array.isArray(teams) || !teams.length || teams.length > 100)
    return "Enter one to 100 teams.";
  const names = new Set<string>(),
    uids = new Set<string>();
  for (const team of teams) {
    if (
      !team ||
      typeof team.name !== "string" ||
      !team.name.trim() ||
      team.name.length > 80 ||
      typeof team.tag !== "string" ||
      team.tag.length > 24 ||
      !Array.isArray(team.players) ||
      team.players.length < 1 ||
      team.players.length > 6
    )
      return "Each team needs a name and one to six players.";
    const name = team.name.trim().toLowerCase();
    if (names.has(name)) return "Duplicate team name.";
    names.add(name);
    const players = new Set<string>();
    for (const p of team.players) {
      if (
        !p ||
        typeof p.ign !== "string" ||
        !normalizeIgn(p.ign) ||
        p.ign.length > 80 ||
        typeof p.substitute !== "boolean" ||
        !Array.isArray(p.aliases) ||
        p.aliases.length > 12 ||
        p.aliases.some((a) => typeof a !== "string" || a.length > 80) ||
        (p.uid && !/^[0-9]{4,24}$/.test(p.uid))
      )
        return "Check player names, UID digits and aliases.";
      const n = normalizeIgn(p.ign);
      if (players.has(n) || (p.uid && uids.has(p.uid)))
        return "Duplicate player in the roster or import.";
      players.add(n);
      if (p.uid) uids.add(p.uid);
    }
  }
  return null;
}
