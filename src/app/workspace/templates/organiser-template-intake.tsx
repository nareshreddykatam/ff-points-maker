import { uploadOrganiserTemplate } from "./actions";

type Organisation = { id: string; name: string };

export function OrganiserTemplateIntake({
  organisations,
}: {
  organisations: Organisation[];
}) {
  return (
    <form
      className="panel grid gap-3 sm:grid-cols-2"
      action={uploadOrganiserTemplate}
      encType="multipart/form-data"
      aria-label="Upload poster template"
    >
      <div className="sm:col-span-2">
        <h2 className="text-xl font-bold">Upload a poster template</h2>
        <p className="mt-1 text-sm text-slate-400">
          Uploads are private to your organisation. A Super Admin maps and
          reviews them before use.
        </p>
      </div>
      <label>
        Organisation
        <select name="organisation" required defaultValue="">
          <option value="" disabled>
            Choose an organisation
          </option>
          {organisations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Template name
        <input name="name" maxLength={80} required />
      </label>
      <label>
        Category
        <select name="category" defaultValue="overall">
          <option value="overall">Overall standings</option>
          <option value="match">Match standings</option>
          <option value="slots">Slot list</option>
          <option value="players">Player leaderboard</option>
          <option value="qualification">Qualification results</option>
          <option value="certificate">Certificate</option>
        </select>
      </label>
      <label>
        Template image
        <input
          type="file"
          name="template_image"
          accept="image/png,image/jpeg,image/webp"
          required
        />
      </label>
      <button
        className="action justify-self-start sm:col-span-2"
        disabled={!organisations.length}
      >
        Upload privately
      </button>
      {!organisations.length && (
        <p className="text-sm text-amber-300 sm:col-span-2">
          Create an organisation before uploading a shared template.
        </p>
      )}
    </form>
  );
}
