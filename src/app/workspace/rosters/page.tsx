import { requireSession } from "@/lib/auth/session";
import { RosterManager } from "./roster-manager";

export default async function Rosters() {
  const { client } = await requireSession();
  const [teams, organisations] = await Promise.all([
    client
      .from("registered_teams")
      .select(
        "id,name,tag,organisation_id,registered_memberships(slot,substitute,left_at,registered_players(id,ign,uid,aliases))",
      )
      .order("name"),
    client.from("organisations").select("id,name").order("name"),
  ]);
  if (teams.error || organisations.error)
    return (
      <p className="panel" role="alert">
        Rosters could not be loaded.
      </p>
    );
  const mapped = teams.data.map((team) => ({
    id: team.id,
    name: team.name,
    tag: team.tag ?? "",
    organisation: team.organisation_id,
    players: team.registered_memberships
      .filter((m) => !m.left_at)
      .sort((a, b) => a.slot - b.slot)
      .flatMap((m) => {
        const player = (
          Array.isArray(m.registered_players)
            ? m.registered_players[0]
            : m.registered_players
        ) as {
          id: string;
          ign: string;
          uid: string | null;
          aliases: string[];
        } | null;
        return player
          ? [
              {
                ign: player.ign,
                id: player.id,
                uid: player.uid ?? undefined,
                aliases: player.aliases,
                substitute: m.substitute,
              },
            ]
          : [];
      }),
  }));
  return <RosterManager teams={mapped} organisations={organisations.data} />;
}
