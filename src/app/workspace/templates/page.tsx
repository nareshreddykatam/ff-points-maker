import Link from "next/link";
import { requireSession } from "@/lib/auth/session";

export default async function Templates() {
  const { client } = await requireSession();
  const { data, error } = await client
    .from("poster_templates")
    .select("id,name,version,visibility")
    .order("name");
  return (
    <div className="space-y-5">
      <h1 className="text-4xl font-black tracking-tight">Poster templates</h1>
      {error ? (
        <p role="alert">Templates are unavailable.</p>
      ) : data.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((item) => (
            <article key={item.id} className="panel">
              <h2 className="text-xl font-bold">{item.name}</h2>
              <p className="mt-2 text-zinc-300">
                Version {item.version} · {item.visibility}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <p className="panel">No templates are available for your account.</p>
      )}
      <p className="text-zinc-300">
        Open a scrim or tournament to create a poster from its results.
      </p>
      <div className="flex gap-3">
        <Link className="action" href="/workspace/scrims">
          Daily Scrims
        </Link>
        <Link className="action" href="/workspace/tournaments">
          Tournaments
        </Link>
      </div>
    </div>
  );
}
