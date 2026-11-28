import { prisma } from "@/lib/prisma";
import { canEdit, projectAccess } from "@/lib/access";
import { badRequest, forbidden, getUser, json, notFound, readJson, unauthorized } from "@/lib/session";
import { normalizePath } from "@/lib/paths";
import { MAX_FILES_PER_PROJECT } from "@/lib/limits";

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return unauthorized();

  const body = await readJson<{ name: string; projectId: string }>(request);
  const name = typeof body.name === "string" ? normalizePath(body.name) : null;
  if (!name || typeof body.projectId !== "string") return badRequest();

  const access = await projectAccess(body.projectId, user);
  if (!access) return notFound();
  if (!canEdit(access)) return forbidden();

  if ((await prisma.file.count({ where: { projectId: body.projectId } })) >= MAX_FILES_PER_PROJECT) {
    return json({ error: "limit" }, 429);
  }
  const existing = await prisma.file.findUnique({
    where: { projectId_name: { projectId: body.projectId, name } }
  });
  if (existing) return json({ error: "exists" }, 409);

  const file = await prisma.file.create({ data: { name, projectId: body.projectId, content: "" } });
  return json(file, 201);
}
