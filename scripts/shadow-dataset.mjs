import fs from "node:fs/promises";
import path from "node:path";

export async function loadShadowDataset(folder, config, resultCount) {
  const keys = [
    "registry",
    "verifiedRoster",
    "verifiedKills",
    "verifiedPoints",
    "matchCaptures",
  ];
  const missing = [];
  const data = {};
  for (const key of keys) {
    if (typeof config[key] !== "string" || !config[key].trim()) {
      missing.push(key);
      continue;
    }
    try {
      const value = JSON.parse(
        await fs.readFile(path.resolve(folder, config[key]), "utf8"),
      );
      if (!Array.isArray(value) || !value.length)
        throw new Error("Expected a non-empty JSON array");
      data[key] = value;
    } catch (error) {
      missing.push(config[key] + " (" + error.message + ")");
    }
  }
  if (missing.length)
    throw new Error("Incomplete shadow dataset: " + missing.join(", "));
  const registryPath = await fs.realpath(path.resolve(folder, config.registry));
  for (const key of ["verifiedRoster", "verifiedKills", "verifiedPoints"]) {
    if ((await fs.realpath(path.resolve(folder, config[key]))) === registryPath)
      throw new Error(
        "Keep the recognition registry separate from verified answers.",
      );
  }
  const rules = config.rules;
  if (
    !Array.isArray(rules?.placements) ||
    rules.placements.length !== 12 ||
    rules.placements.some((p) => !Number.isSafeInteger(p) || p < 0) ||
    !Number.isFinite(rules.multiplier) ||
    rules.multiplier < 0
  )
    throw new Error(
      "Supply 12 placement scores and a non-negative kill multiplier.",
    );
  for (const player of data.registry) {
    if (
      !player ||
      !["id", "teamId", "teamName", "ign"].every(
        (key) => typeof player[key] === "string" && player[key].trim(),
      ) ||
      (player.aliases !== undefined &&
        (!Array.isArray(player.aliases) ||
          player.aliases.some((alias) => typeof alias !== "string")))
    )
      throw new Error(
        "Registry entries need stable player and team identifiers, team names and in-game names.",
      );
  }
  const unique = new Set();
  const matches = data.matchCaptures.map((match) => {
    if (
      !Number.isSafeInteger(match?.match) ||
      match.match < 1 ||
      unique.has(match.match) ||
      !Array.isArray(match.captures) ||
      !match.captures.length ||
      new Set(match.captures).size !== match.captures.length ||
      match.captures.some(
        (index) =>
          !Number.isSafeInteger(index) || index < 1 || index > resultCount,
      )
    )
      throw new Error(
        "Each match needs a unique number and valid result capture indexes.",
      );
    unique.add(match.match);
    const kills = data.verifiedKills.find(
      (row) => row?.match === match.match,
    )?.teams;
    const points = data.verifiedPoints.find(
      (row) => row?.match === match.match,
    )?.teams;
    if (
      !Array.isArray(kills) ||
      !kills.length ||
      !Array.isArray(points) ||
      points.length !== kills.length
    )
      throw new Error(
        "Missing verified kills or points for match " + match.match,
      );
    const teams = new Set(),
      placements = new Set(),
      ranks = new Set();
    const official = kills.map((team) => {
      const score = points.find((row) => row?.id === team?.id);
      if (
        !team ||
        typeof team.id !== "string" ||
        !team.id ||
        teams.has(team.id) ||
        !Number.isSafeInteger(team.placement) ||
        team.placement < 1 ||
        team.placement > 12 ||
        placements.has(team.placement) ||
        !Number.isFinite(score?.points) ||
        !Number.isSafeInteger(score?.rank) ||
        score.rank < 1 ||
        score.rank > kills.length ||
        ranks.has(score.rank) ||
        !Array.isArray(team.players) ||
        !team.players.length ||
        new Set(team.players.map((player) => player?.id)).size !==
          team.players.length ||
        team.players.some(
          (player) =>
            !player ||
            typeof player.id !== "string" ||
            !player.id ||
            !Number.isSafeInteger(player.kills) ||
            player.kills < 0 ||
            !data.verifiedRoster.some(
              (entry) => entry?.id === player.id && entry.teamId === team.id,
            ),
        )
      )
        throw new Error(
          "Invalid verified team, player, or points in match " + match.match,
        );
      teams.add(team.id);
      placements.add(team.placement);
      ranks.add(score.rank);
      return { ...team, points: score.points, rank: score.rank };
    });
    return { number: match.match, captures: match.captures, official };
  });
  return { registry: data.registry, rules, matches };
}
