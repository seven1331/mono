import { prisma } from "@/lib/prisma";
import { canEdit, fileAccess } from "@/lib/access";
import { badRequest, forbidden, getUser, json, notFound, readJson, unauthorized } from "@/lib/session";
import { normalizePath } from "@/lib/paths";
import { MAX_FILE_BYTES } from "@/lib/limits";

type Ctx = { params: { id: string } };

export async function GET(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  if (!(await fileAccess(params.id, user))) return notFound();
  const file = await prisma.file.findUnique({ where: { id: params.id } });
  return json(file);
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const found = await fileAccess(params.id, user);
  if (!found) return notFound();
  if (!canEdit(found.access)) return forbidden();

  const body = await readJson<{ content: string; name: string }>(request);
  const data: { content?: string; name?: string } = {};

  if (typeof body.content === "string") {
    if (body.content.length > MAX_FILE_BYTES) return json({ error: "too_large" }, 413);
    data.content = body.content;
  }

  if (typeof body.name === "string") {
    const path = normalizePath(body.name);
    if (!path) return badRequest("name");
    const clash = await prisma.file.findUnique({
      where: { projectId_name: { projectId: found.projectId, name: path } }
    });
    if (clash && clash.id !== params.id) return json({ error: "exists" }, 409);
    data.name = path;
  }

  if (Object.keys(data).length === 0) return badRequest();
  const file = await prisma.file.update({ where: { id: params.id }, data });
  return json(file);
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const found = await fileAccess(params.id, user);
  if (!found) return notFound();
  if (!canEdit(found.access)) return forbidden();
  await prisma.file.delete({ where: { id: params.id } });
  return json({ ok: true });
}
