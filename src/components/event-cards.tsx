"use client";
import Link from "next/link";
import {
  CalendarDays,
  CalendarCheck,
  ChevronRight,
  Search,
} from "lucide-react";
import { useState } from "react";

export type EventCardData = {
  id: string;
  name: string;
  event_date: string;
  scheduled: number;
  completed: number;
  teams: number;
  status: string;
  currentRound?: string;
  logo?: string;
};
export function EventCards({
  items,
  kind,
}: {
  items: EventCardData[];
  kind: "scrims" | "tournaments";
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState("recent");
  const itemsToShow = items
    .filter(
      (item) =>
        item.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (!status || status === item.status),
    )
    .sort((a, b) =>
      order === "name"
        ? a.name.localeCompare(b.name)
        : order === "old"
          ? a.event_date.localeCompare(b.event_date)
          : b.event_date.localeCompare(a.event_date),
    );
  return (
    <section className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search events</span>
          <Search size={17} className="absolute top-3 left-3 text-slate-400" />
          <input
            className="w-full pl-9!"
            placeholder={`Search ${kind}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {[...new Set(items.map((item) => item.status))].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Sort events</span>
          <select value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="recent">Newest date</option>
            <option value="old">Oldest date</option>
            <option value="name">Team or event name</option>
          </select>
        </label>
      </div>
      {!itemsToShow.length ? (
        <p className="panel text-sm text-slate-300">
          {items.length
            ? "No events match these filters."
            : "Your events will appear here after you create one."}
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {itemsToShow.map((item) => (
            <Link
              key={item.id}
              href={`/workspace/${kind}/${item.id}`}
              className="panel group flex items-start gap-3 transition-colors hover:border-indigo-400/60"
            >
              <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-indigo-400/15 text-indigo-200">
                {item.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.logo}
                    alt=""
                    className="size-10 rounded-lg object-contain"
                  />
                ) : (
                  <CalendarDays size={18} />
                )}
              </div>
              <div className="min-w-0 grow space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words font-bold">{item.name}</h2>
                  <span className="badge">{item.status}</span>
                </div>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                  <time>{item.event_date}</time>
                  <span>
                    {item.teams} {kind === "scrims" ? "teams" : "slots"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarCheck size={13} />
                    {item.completed}/{item.scheduled} matches
                  </span>
                  {item.currentRound && <span>{item.currentRound}</span>}
                </p>
              </div>
              <ChevronRight
                size={19}
                className="mt-2 shrink-0 text-indigo-300"
                aria-label={
                  item.status === "Completed" ? "View event" : "Continue event"
                }
              />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
