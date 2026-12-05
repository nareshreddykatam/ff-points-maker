import { posterCategories } from "@/lib/posters/categories";
import { adminLogout } from "../login/actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import {
  activateVersion,
  saveTemplate,
  setTemplateGrant,
  unpublishGlobalGfx,
} from "../actions";
import { RevokeGrant } from "../revoke-grant";
import { isApprovedUiEnabled } from "@/lib/ui/feature-flags";
import { TemplateMappingEditor } from "../template-mapping-editor";

type Template = {
  id: string;
  name: string;
  visibility: string;
  published: boolean;
  version: number;
  design: Record<string, string | undefined> & {
    mapping?: unknown;
    mapping_reviewed?: boolean;
    global_gfx?: { game: string; capacity: number };
  };
  grants: { id: string; email: string }[];
  versions: number[];
  owner_organisation_id?: string | null;
  review_status?: "setting_up" | "pending_review" | "approved" | "rejected";
};
type Account = { id: string; email: string; display_name: string | null };
type Workspace = { id: string; name: string; owner_id: string };
type Activity = {
  id: number;
  action: string;
  actor_id: string;
  occurred_at: string;
};

function TemplateFields({
  template,
  templateUrl,
}: {
  template?: Template;
  templateUrl?: string;
}) {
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
        Poster category
        <select
          name="category"
          defaultValue={template?.design.category ?? "overall"}
        >
          {Object.entries(posterCategories).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!template?.owner_organisation_id && (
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
      )}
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
      {!template?.owner_organisation_id && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="published"
            defaultChecked={template?.published}
          />
          Published
        </label>
      )}
      {!template && (
        <label className="sm:col-span-2">
          Original GFX artwork
          <input
            name="template_image"
            type="file"
            accept="image/png,image/jpeg"
          />
        </label>
      )}
      {!template?.owner_organisation_id && (
        <>
          <label>
            Supported game
            <select
              name="game"
              defaultValue={template?.design.global_gfx?.game ?? "any"}
            >
              <option value="any">Any supported game</option>
              <option value="free-fire">Free Fire</option>
              <option value="free-fire-max">Free Fire MAX</option>
              <option value="bgmi">BGMI</option>
            </select>
          </label>
          <label>
            Team capacity
            <input
              type="number"
              name="capacity"
              min={1}
              max={100}
              defaultValue={template?.design.global_gfx?.capacity ?? 12}
            />
          </label>
        </>
      )}
      {template &&
        ["template", "background", "sponsor"].map((key) => (
          <div key={key} className="space-y-2">
            <input
              type="hidden"
              name={key + "_path"}
              value={template.design[key + "_path"] ?? ""}
            />
            <label className="capitalize">
              {key === "template"
                ? "Private source template image"
                : `${key} image`}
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
            {key === "template" && (
              <TemplateMappingEditor
                imageUrl={templateUrl}
                initialMapping={template.design.mapping}
              />
            )}
          </div>
        ))}
    </div>
  );
}

export async function PlatformAdmin({
  searchParams,
  gfx = false,
}: {
  searchParams: Promise<{ page?: string; notice?: string; status?: string }>;
  gfx?: boolean;
}) {
  const { client } = await requireSession("/admin/login");
  const { page, notice, status } = await searchParams;
  const candidate = Number(page ?? 1);
  const current =
    Number.isInteger(candidate) && candidate > 0 && candidate <= 1000000
      ? candidate
      : 1;
  const { data, error } = await client.rpc("platform_overview", {
    page_no: current,
  });
  if (error?.code === "42501") notFound();
  if (error || !data) throw Error("Platform overview unavailable.");
  const { users, organisations, activity, templates } = data as {
    users: Account[];
    organisations: Workspace[];
    activity: Activity[];
    templates: Template[];
  };
  const templateMeta = await client
    .from("poster_templates")
    .select("id,owner_organisation_id,review_status");
  const meta = new Map(
    (templateMeta.data ?? []).map((item) => [item.id, item]),
  );
  const allTemplates = templates.map((template) => ({
    ...template,
    ...meta.get(template.id),
  }));
  const displayTemplates = allTemplates.filter((template) => {
    if (template.design.global_gfx) {
      if (status === "published") return template.published;
      if (status === "disabled")
        return !template.published && template.design.mapping_reviewed;
      if (status === "pending")
        return (
          !template.published &&
          !!template.design.mapping &&
          !template.design.mapping_reviewed
        );
      if (status === "draft")
        return !template.published && !template.design.mapping;
      return true;
    }
    if (status === "pending")
      return template.review_status === "pending_review";
    if (status === "published") return template.published;
    if (status === "draft")
      return (
        !template.published &&
        (template.review_status === "setting_up" || template.version === 1)
      );
    if (status === "disabled")
      return (
        !template.published &&
        template.review_status === "approved" &&
        template.version > 1
      );
    return true;
  });
  const templateUrls = gfx
    ? await Promise.all(
        allTemplates.map(async (template) => {
          const path = template.design.template_path;
          if (typeof path !== "string") return undefined;
          return (
            await client.storage
              .from("restricted-template-assets")
              .createSignedUrl(path, 600)
          ).data?.signedUrl;
        }),
      )
    : [];
  if (gfx)
    return (
      <div className="space-y-5">
        <h1 className="page-title">GFX Templates</h1>
        {notice && (
          <p role="status">
            {notice === "saved" ? "Template saved." : "Template update failed."}
          </p>
        )}
        <nav aria-label="Filter GFX templates" className="flex flex-wrap gap-2">
          {[
            ["", "All Templates"],
            ["draft", "Draft Templates"],
            ["pending", "Pending Verification"],
            ["published", "Published Templates"],
            ["disabled", "Disabled Templates"],
          ].map(([value, label]) => (
            <Link
              className="secondary"
              key={value}
              href={
                value
                  ? `/admin/gfx-templates?status=${value}`
                  : "/admin/gfx-templates"
              }
              aria-current={(status ?? "") === value ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form
          className="panel grid gap-4"
          action={saveTemplate.bind(null, null)}
        >
          <h2 className="text-xl font-bold">Upload GFX</h2>
          <TemplateFields />
          <button className="action justify-self-start">Upload GFX</button>
        </form>
        <section id="templates" className="panel space-y-4">
          <h2 className="text-xl font-bold">GFX Templates</h2>
          {displayTemplates.map((template) => (
            <details
              className="border-t border-zinc-800 pt-4"
              key={template.id}
            >
              <summary className="cursor-pointer font-bold">
                {template.name} ·{" "}
                {template.published
                  ? "Published"
                  : template.design.global_gfx
                    ? template.design.mapping_reviewed
                      ? "Verified · Unpublished"
                      : template.design.mapping
                        ? "Pending verification"
                        : "Draft"
                    : (template.review_status ?? "Draft")}{" "}
                · v{template.version}
              </summary>
              <div className="mt-4 space-y-4">
                <form
                  className="grid gap-4"
                  encType="multipart/form-data"
                  action={saveTemplate.bind(null, template.id)}
                >
                  <TemplateFields
                    template={template}
                    templateUrl={templateUrls[allTemplates.indexOf(template)]}
                  />
                  {template.owner_organisation_id && (
                    <label>
                      Review decision
                      <select
                        name="review_decision"
                        defaultValue={
                          template.review_status === "approved"
                            ? "approved"
                            : template.review_status === "rejected"
                              ? "rejected"
                              : "pending_review"
                        }
                      >
                        <option value="pending_review">
                          Keep in setup / review
                        </option>
                        <option value="approved">Approve after review</option>
                        <option value="rejected">Reject</option>
                      </select>
                    </label>
                  )}
                  <button className="action justify-self-start">
                    {template.owner_organisation_id
                      ? "Save review"
                      : "Save template"}
                  </button>
                </form>
                {template.published && template.design.global_gfx && (
                  <form action={unpublishGlobalGfx.bind(null, template.id)}>
                    <button className="secondary">Unpublish</button>
                  </form>
                )}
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
      </div>
    );
  return (
    <div id="overview" className="space-y-6">
      <h1 className="text-4xl font-black tracking-tight">
        Platform administration
      </h1>
      <form action={adminLogout}>
        <button className="secondary min-h-11">Sign out</button>
      </form>
      {isApprovedUiEnabled() && (
        <section
          id="template-review"
          className="panel space-y-4"
          aria-label="Poster template review"
        >
          <div>
            <h2 className="text-xl font-bold">Poster template review</h2>
            <p className="mt-1 text-sm text-slate-400">
              Organiser uploads remain private and require a reviewed mapping
              before approval.
            </p>
          </div>
          <p
            role="status"
            className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-warn-bg)] p-3 text-sm"
          >
            {
              allTemplates.filter(
                (item) =>
                  item.owner_organisation_id &&
                  item.review_status === "pending_review",
              ).length
            }{" "}
            organiser template(s) waiting for review.
          </p>
          <p className="text-sm text-slate-400">
            Open an organiser template below to review its private source image,
            adjust the mapping overlay, render a sample, and save a review
            decision.
          </p>
        </section>
      )}
      {notice && (
        <p role="status" className="panel">
          {notice === "saved"
            ? "Platform change saved."
            : "The operation failed. Check the account, template and inputs."}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section id="users" className="panel">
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
        <section id="organisations" className="panel">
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
      <Link href="/admin/gfx-templates" className="action">
        Manage GFX templates
      </Link>
      <section id="audit" className="panel">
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
