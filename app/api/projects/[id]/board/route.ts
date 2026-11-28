import { prisma } from "@/lib/prisma";
import { canEdit, projectAccess } from "@/lib/access";
import { sanitizeTasks } from "@/lib/board";
import { badRequest, forbidden, getUser, json, notFound, readJson, unauthorized } from "@/lib/session";

type Ctx = { params: { id: string } };

export async function GET(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();
  const project = await prisma.project.findUnique({ where: { id: params.id }, select: { board: true } });
  return json({ tasks: sanitizeTasks(project?.board) ?? [], access });
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();
  if (!canEdit(access)) return forbidden();

  const body = await readJson<{ tasks: unknown }>(request);
  const tasks = sanitizeTasks(body.tasks);
  if (!tasks) return badRequest("tasks");

  await prisma.project.update({ where: { id: params.id }, data: { board: tasks as unknown as object } });
  return json({ tasks });
}
