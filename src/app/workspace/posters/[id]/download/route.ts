import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";

const max = 14 * 1024 * 1024;
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { client } = await requireSession();
  if (
    !uuidPattern.test(id) ||
    !request.headers.get("origin") ||
    new URL(request.headers.get("origin")!).host !== request.headers.get("host")
  )
    return new Response("Forbidden", { status: 403 });
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length < 1 || length > max)
    return new Response("Poster file is too large.", { status: 413 });
  const form = await request.formData().catch(() => null);
  const template = form?.get("template");
  const image = form?.get("image");
  if (
    typeof template !== "string" ||
    !uuidPattern.test(template) ||
    typeof image !== "string" ||
    !image.startsWith("data:image/png;base64,")
  )
    return new Response("Invalid poster", { status: 400 });
  const permission = await client.rpc("poster_payload", {
    target: id,
    template,
    poster_type: "overall",
  });
  if (permission.error) return new Response("Forbidden", { status: 403 });
  const bytes = Buffer.from(image.slice(22), "base64");
  if (
    bytes.length < 24 ||
    bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  )
    return new Response("Invalid PNG", { status: 400 });
  const size = `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
  if (!["1920x1080", "1080x1920", "1080x1080"].includes(size))
    return new Response("Unsupported poster size", { status: 400 });
  const filename = String(form?.get("filename") ?? "ff-points.png")
    .replace(/[^a-z0-9._-]/gi, "-")
    .slice(0, 120);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
