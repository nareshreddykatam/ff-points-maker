"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Images, Search } from "lucide-react";
import { LocalTemplateIntake } from "./local-template-intake";
import { LocalPosterSandbox } from "./local-poster-sandbox";

type Template = {
  id: string;
  name: string;
  slug: string;
  version: number;
  visibility: string;
};
type Event = {
  id: string;
  name: string;
  kind: string;
  event_groups: { id: string; name: string; match_count: number }[];
};
const categories = [
  ["overall", "Overall standings"],
  ["match", "Match results"],
  ["players", "Player leaderboard"],
  ["qualification", "Qualification results"],
  ["slots", "Group slot lists"],
];

export function Gallery({
  templates,
  events,
  approvedUi,
  fixtureMode,
}: {
  templates: Template[];
  events: Event[];
  approvedUi: boolean;
  fixtureMode: boolean;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("overall");
  const [active, setActive] = useState<Template | null>(null);
  const [choice, setChoice] = useState("");
  const [group, setGroup] = useState("");
  const [match, setMatch] = useState(1);
  const groups =
    events.find((event) => event.id === choice)?.event_groups ?? [];
  const selected = groups.find((item) => item.id === group);
  const requiresGroup = kind === "match" || kind === "qualification";
  const router = useRouter();
  const shown = templates.filter((t) =>
    t.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      {approvedUi && <LocalTemplateIntake />}
      {approvedUi && fixtureMode && <LocalPosterSandbox />}
      <div>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          Poster templates
        </h1>
        <p className="mt-2 text-slate-400">
          Choose a design and apply it to an event you can export.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="relative grow">
          <span className="sr-only">Search templates</span>
          <Search size={18} className="absolute top-3 left-3 text-slate-400" />
          <input
            placeholder="Search templates"
            className="w-full pl-10!"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Poster category</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            {categories.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!shown.length && (
        <p className="panel text-sm text-slate-400">
          No accessible templates match your search.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((t) => {
          const style =
            t.slug === "minimal"
              ? "border-slate-300 bg-slate-200 text-slate-950"
              : t.slug === "cinematic"
                ? "border-purple-500/40 bg-[#2b1636] text-purple-50"
                : "border-indigo-500/40 bg-[#0d1730] text-indigo-50";
          return (
            <article className="panel space-y-3" key={t.id}>
              <div
                className={`aspect-[16/9] overflow-hidden rounded-lg border p-4 ${style}`}
                role="img"
                aria-label={`${t.name} design preview`}
              >
                <div className="mb-3 h-1 w-12 rounded-full bg-current opacity-70" />
                <Images size={19} />
                <p className="my-1 text-xl font-black">
                  {categories.find(([value]) => value === kind)?.[1]}
                </p>
                <div className="mt-3 grid gap-1.5">
                  {[0.8, 0.7, 0.75].map((size, i) => (
                    <div
                      key={i}
                      className="h-2 rounded bg-current opacity-20"
                      style={{ width: size * 100 + "%" }}
                    />
                  ))}
                </div>
              </div>
              <h2 className="text-lg font-bold">{t.name}</h2>
              <p className="text-xs text-slate-400">
                Landscape · Portrait · Square
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setActive(t);
                    setChoice("");
                  }}
                >
                  Preview and use template
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {active && (
        <section
          aria-label="Template selection"
          className="panel sticky bottom-16 z-20 space-y-3 shadow-xl lg:static"
        >
          <h2 className="text-lg font-bold">{active.name}</h2>
          {events.length ? (
            <label>
              Event
              <select
                value={choice}
                onChange={(event) => {
                  setChoice(event.target.value);
                  setGroup("");
                  setMatch(1);
                }}
              >
                <option value="">Choose an event</option>
                {events
                  .filter(
                    (event) =>
                      !["slots", "qualification"].includes(kind) ||
                      event.kind === "tournament",
                  )
                  .map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <p className="text-sm text-slate-400">
              Create an event to use this template.
            </p>
          )}
          {requiresGroup && choice && (
            <label>
              Group
              <select
                value={group}
                onChange={(event) => {
                  setGroup(event.target.value);
                  setMatch(1);
                }}
              >
                <option value="">Choose a group</option>
                {groups.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {index + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === "match" && selected && (
            <label>
              Match number
              <input
                type="number"
                min={1}
                max={selected.match_count}
                value={match || ""}
                onChange={(event) => setMatch(Number(event.target.value))}
              />
            </label>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              className="secondary"
              onClick={() => setActive(null)}
            >
              Close
            </button>
            <button
              disabled={
                !choice ||
                (requiresGroup && !selected) ||
                (kind === "match" &&
                  (!Number.isInteger(match) ||
                    match < 1 ||
                    match > (selected?.match_count ?? 0)))
              }
              type="button"
              className="action disabled:opacity-50"
              onClick={() =>
                router.push(
                  `/workspace/posters/${choice}?template=${active.id}&kind=${kind}${requiresGroup ? `&group=${group}` : ""}${kind === "match" ? `&match=${match}` : ""}`,
                )
              }
            >
              Use template
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
