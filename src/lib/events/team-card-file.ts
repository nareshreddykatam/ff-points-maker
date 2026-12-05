import { validateRosters, type RosterTeam } from "./roster-import.ts";

function portableTeams(teams: RosterTeam[]): RosterTeam[] {
  return teams.map(({ name, tag, players }) => ({
    name,
    tag,
    players: players.map(({ ign, uid, substitute, aliases }) => ({
      ign,
      uid,
      substitute,
      aliases: [...aliases],
    })),
  }));
}

export function encodeTeamCards(teams: RosterTeam[]) {
  const issue = validateRosters(teams);
  if (issue) throw new Error(issue);
  return JSON.stringify(
    {
      format: "ff-points-maker-team-cards",
      version: 1,
      teams: portableTeams(teams),
    },
    null,
    2,
  );
}

export function decodeTeamCards(text: string): RosterTeam[] {
  const parsed: unknown = JSON.parse(text);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("format" in parsed) ||
    parsed.format !== "ff-points-maker-team-cards" ||
    !("version" in parsed) ||
    parsed.version !== 1 ||
    !("teams" in parsed) ||
    !Array.isArray(parsed.teams)
  ) {
    throw new Error("This is not a supported FF Points Maker team card file.");
  }
  const issue = validateRosters(parsed.teams);
  if (issue) throw new Error(issue);
  return portableTeams(parsed.teams);
}
