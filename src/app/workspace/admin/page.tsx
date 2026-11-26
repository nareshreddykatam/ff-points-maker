import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { activateVersion, saveTemplate, setTemplateGrant } from "./actions";
import { RevokeGrant } from "./revoke-grant";

type Template = {
  id: string;
  name: string;
  visibility: string;
  published: boolean;
  version: number;
  design: Record<string, string>;
  grants: { id: string; email: string }[];
  versions: number[];
};
type Account = { id: string; email: string; display_name: string | null };
type Workspace = { id: string; name: string; owner_id: string };
type Activity = {
  id: number;
  action: string;
  actor_id: string;
  occurred_at: string;
};

function TemplateFields({ template }: { template?: Template }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <label>
        Name
        <input
          name="name"
          defaultValue={template?.name}
          maxLength={80}
          required
        />
      </label>
      <label>
        Visibility
        <select
          name="visibility"
          defaultValue={template?.visibility ?? "restricted"}
        >
          <option>restricted</option>
          <option>public</option>
        </select>
      </label>
      <label>
        Visual style
        <select
          name="style"
          defaultValue={template?.design.style ?? "competitive"}
        >
          <option>competitive</option>
          <option>minimal</option>
          <option>cinematic</option>
        </select>
      </label>
      <label>
        Typeface
        <select name="font" defaultValue={template?.design.font ?? "system-ui"}>
          <option>system-ui</option>
          <option>Georgia</option>
        </select>
      </label>
      {(["accent", "background", "text"] as const).map((key) => (
        <label className="capitalize" key={key}>
          {key} colour
          <input
            className="h-10"
            type="color"
            name={key}
            defaultValue={
              template?.design[key] ??
              { accent: "#bef264", background: "#121714", text: "#f4f8f0" }[key]
            }
          />
        </label>
      ))}
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          name="published"
          defaultChecked={template?.published}
        />
        Published
      </label>
      {template &&
        ["background", "sponsor"].map((key) => (
          <div key={key} className="space-y-2">
            <input
              type="hidden"
              name={key + "_path"}
              value={template.design[key + "_path"] ?? ""}
            />
            <label className="capitalize">
              {key} image
              <input
                type="file"
                name={key + "_image"}
                accept="image/png,image/jpeg,image/webp"
              />
            </label>
            {template.design[key + "_path"] && (
              <label className="flex items-center gap-2">
                <input type="checkbox" name={"remove_" + key} />
                Remove image
              </label>
            )}
          </div>
        ))}
    </div>
  );
}

export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; notice?: string }>;
}) {
  const { client, demoRole } = await requireSession();
  const { page, notice } = await searchParams;
  const candidate = Number(page ?? 1);
  const current =
    Number.isInteger(candidate) && candidate > 0 && candidate <= 1000000
      ? candidate
      : 1;
  const { data, error } = await client.rpc("platform_overview", {
    page_no: current,
  });
  if (error?.code === "42501") {
    if (demoRole)
      return (
        <section className="panel max-w-xl">
          <h1 className="text-2xl font-black">Platform access restricted</h1>
          <p className="mt-3 text-zinc-300">
            Switch to the Super Admin demo role to open this page.
          </p>
        </section>
      );
    notFound();
  }
  if (error || !data) throw Error("Platform overview unavailable.");
  const { users, organisations, activity, templates } = data as {
    users: Account[];
    organisations: Workspace[];
    activity: Activity[];
    templates: Template[];
  };
  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black tracking-tight">
        Platform administration
      </h1>
      {notice && (
        <p role="status" className="panel">
          {notice === "saved"
            ? "Platform change saved."
            : "The operation failed. Check the account, template and inputs."}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel">
          <h2 className="mb-3 text-xl font-bold">Registered users</h2>
          {!users.length ? (
            <p>No users on this page.</p>
          ) : (
            <ul className="space-y-2">
              {users.map((user) => (
                <li key={user.id} className="break-all">
                  {user.display_name ? user.display_name + " · " : ""}
                  {user.email}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <h2 className="mb-3 text-xl font-bold">Organisations</h2>
          {!organisations.length ? (
            <p>No organisations on this page.</p>
          ) : (
            <ul className="space-y-2">
              {organisations.map((item) => (
                <li key={item.id}>{item.name}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <form className="panel grid gap-4" action={saveTemplate.bind(null, null)}>
        <h2 className="text-xl font-bold">Create poster template</h2>
        <TemplateFields />
        <button className="action justify-self-start">Create template</button>
      </form>
      <section className="panel space-y-4">
        <h2 className="text-xl font-bold">Manage templates</h2>
        {templates.map((template) => (
          <details className="border-t border-zinc-800 pt-4" key={template.id}>
            <summary className="cursor-pointer font-bold">
              {template.name} · {template.published ? "Published" : "Draft"} · v
              {template.version}
            </summary>
            <div className="mt-4 space-y-4">
              <form
                className="grid gap-4"
                action={saveTemplate.bind(null, template.id)}
              >
                <TemplateFields template={template} />
                <button className="action justify-self-start">
                  Save template
                </button>
              </form>
              {template.versions.length > 1 && (
                <form
                  className="flex flex-wrap items-end gap-3"
                  action={activateVersion.bind(null, template.id)}
                >
                  <label>
                    Active version
                    <select name="version" defaultValue={template.version}>
                      {template.versions.map((version) => (
                        <option key={version} value={version}>
                          Version {version}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="action">Activate version</button>
                </form>
              )}
              {template.visibility === "restricted" && (
                <div className="space-y-2">
                  <form
                    className="flex flex-wrap items-end gap-3"
                    action={setTemplateGrant.bind(null, template.id, true)}
                  >
                    <label>
                      Verified account email
                      <input
                        name="email"
                        type="email"
                        maxLength={254}
                        required
                      />
                    </label>
                    <button className="action">Grant access</button>
                  </form>
                  {template.grants.map((grant) => (
                    <form
                      className="flex flex-wrap items-center gap-3"
                      key={grant.id}
                      action={setTemplateGrant.bind(null, template.id, false)}
                    >
                      <span className="break-all">{grant.email}</span>
                      <input type="hidden" name="email" value={grant.email} />
                      <RevokeGrant />
                    </form>
                  ))}
                </div>
              )}
            </div>
          </details>
        ))}
      </section>
      <section className="panel">
        <h2 className="mb-3 text-xl font-bold">Platform activity</h2>
        {!activity.length ? (
          <p>No platform changes on this page.</p>
        ) : (
          <ol className="space-y-2">
            {activity.map((item) => (
              <li key={item.id}>
                {item.action.replaceAll("_", " ")} · {item.actor_id} ·{" "}
                <time>{item.occurred_at}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
      <nav aria-label="Platform directory pages" className="flex gap-4">
        {current > 1 && (
          <Link className="underline" href={`?page=${current - 1}`}>
            Previous
          </Link>
        )}
        <span>Page {current}</span>
        {[users, organisations, templates, activity].some(
          (items) => items.length === 50,
        ) && (
          <Link className="underline" href={`?page=${current + 1}`}>
            Next
          </Link>
        )}
      </nav>
    </div>
  );
}
