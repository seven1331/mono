import { prisma } from "@/lib/prisma";
import { projectAccess } from "@/lib/access";
import { badRequest, forbidden, getUser, json, notFound, readJson, unauthorized } from "@/lib/session";
import { clean, MAX_DESCRIPTION, MAX_TITLE } from "@/lib/limits";

type Ctx = { params: { id: string } };

export async function GET(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      title: true,
      description: true,
      repo: true,
      branch: true,
      files: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, content: true } }
    }
  });
  return json({ ...project, access });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();
  if (access !== "owner") return forbidden();

  const body = await readJson<{ title: string; description: string }>(request);
  const data: { title?: string; description?: string } = {};
  if (body.title !== undefined) {
    data.title = clean(body.title, MAX_TITLE);
    if (!data.title) return badRequest("title");
  }
  if (body.description !== undefined) data.description = clean(body.description, MAX_DESCRIPTION);

  const project = await prisma.project.update({ where: { id: params.id }, data });
  return json(project);
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();
  if (access !== "owner") return forbidden();

  await prisma.project.delete({ where: { id: params.id } });
  return json({ ok: true });
}
