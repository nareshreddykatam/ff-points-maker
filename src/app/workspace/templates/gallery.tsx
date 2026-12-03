"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Images, Search } from "lucide-react";
import { LocalTemplateIntake } from "./local-template-intake";
import { LocalPosterSandbox } from "./local-poster-sandbox";
import { OrganiserTemplateIntake } from "./organiser-template-intake";

type Template = {
  id: string;
  name: string;
  slug: string;
  version: number;
  visibility: string;
  category: string;
  previewUrl?: string;
  status: "Setting up" | "Ready" | "Setup failed";
};
type Organisation = { id: string; name: string };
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
  templateManagementAvailable,
  organisations,
  notice,
}: {
  templates: Template[];
  events: Event[];
  approvedUi: boolean;
  fixtureMode: boolean;
  templateManagementAvailable: boolean;
  organisations: Organisation[];
  notice?: string;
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
  const shown = templates.filter(
    (t) =>
      t.name.toLowerCase().includes(query.toLowerCase()) &&
      (t.category === "all" || t.category === kind),
  );
  return (
    <div className="space-y-5">
      {notice === "template-uploaded" && (
        <p className="panel" role="status">
          Template uploaded privately. It is setting up and must be reviewed
          before it can be used.
        </p>
      )}
      {notice === "template-upload-failed" && (
        <p className="panel" role="alert">
          Template upload failed. Check your organisation access and image, then
          try again.
        </p>
      )}
      {approvedUi &&
        (fixtureMode ? (
          <LocalTemplateIntake />
        ) : templateManagementAvailable ? (
          <OrganiserTemplateIntake organisations={organisations} />
        ) : (
          <p className="panel text-sm text-amber-200" role="status">
            Private template uploads are unavailable until the owner-approved
            template database migration is applied. Existing templates remain
            available.
          </p>
        ))}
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
                {t.previewUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed private preview */}
                    <img
                      src={t.previewUrl}
                      alt={`${t.name} source template`}
                      className="h-full w-full object-contain"
                    />
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </div>
              <h2 className="text-lg font-bold">{t.name}</h2>
              <p className="text-xs text-slate-400">
                {t.category === "all"
                  ? "All categories"
                  : (categories.find(([value]) => value === t.category)?.[1] ??
                    t.category)}{" "}
                · {t.status}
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
                  Preview template
                </button>
                <span
                  className={`rounded border px-2 py-1 text-xs ${t.status === "Ready" ? "border-emerald-700 text-emerald-300" : "border-amber-700 text-amber-300"}`}
                >
                  {t.status}
                </span>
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
          {active.status !== "Ready" && (
            <p role="status" className="text-sm text-amber-300">
              This template is {active.status.toLowerCase()} and cannot generate
              a poster yet.
            </p>
          )}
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
                active.status !== "Ready" ||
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
