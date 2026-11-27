import Link from "next/link";
import {
  Building2,
  ChevronRight,
  History,
  Images,
  Settings2,
  UsersRound,
} from "lucide-react";
const pages = [
  {
    href: "rosters",
    name: "Player directory",
    detail: "Manage reusable teams, players and substitutes.",
    Icon: UsersRound,
  },
  {
    href: "templates",
    name: "Poster templates",
    detail: "Browse designs for standings and results.",
    Icon: Images,
  },
  {
    href: "organisations",
    name: "Organisations",
    detail: "Manage your workspaces and staff permissions.",
    Icon: Building2,
  },
  {
    href: "history",
    name: "Event history",
    detail: "Find past events and saved results.",
    Icon: History,
  },
  {
    href: "settings",
    name: "Settings",
    detail: "Manage your profile and preferences.",
    Icon: Settings2,
  },
];
export default function More() {
  return (
    <div className="space-y-5">
      <h1 className="page-title">More</h1>
      <ul className="panel divide-y divide-zinc-800">
        {pages.map(({ href, name, detail, Icon }) => (
          <li key={href}>
            <Link
              className="flex min-h-16 items-center gap-3 py-3 hover:text-lime-300"
              href={`/workspace/${href}`}
            >
              <Icon
                className="shrink-0 text-lime-300"
                size={20}
                aria-hidden="true"
              />
              <div className="min-w-0 grow">
                <strong>{name}</strong>
                <p className="text-sm text-slate-400">{detail}</p>
              </div>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
