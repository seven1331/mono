import { prisma } from "@/lib/prisma";
import { badRequest, getUser, json, readJson, unauthorized } from "@/lib/session";
import { clean, MAX_DESCRIPTION, MAX_TITLE } from "@/lib/limits";

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();

  const projects = await prisma.project.findMany({
    where: user.isAdmin ? {} : { OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      ownerId: true,
      repo: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: { name: true } },
      members: { where: { userId: user.id }, select: { role: true } },
      _count: { select: { files: true, members: true } }
    }
  });

  return json(
    projects.map(({ members, ...p }) => ({
      ...p,
      access: p.ownerId === user.id || user.isAdmin ? "owner" : members[0]?.role === "EDITOR" ? "editor" : "viewer"
    }))
  );
}

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return unauthorized();

  const body = await readJson<{ title: string; description: string }>(request);
  const title = clean(body.title, MAX_TITLE);
  if (!title) return badRequest("title");

  const count = await prisma.project.count({ where: { ownerId: user.id } });
  if (count >= 100) return json({ error: "limit" }, 429);

  const project = await prisma.project.create({
    data: {
      title,
      description: clean(body.description, MAX_DESCRIPTION),
      ownerId: user.id,
      files: { create: [{ name: "index.ts", content: "console.log('Hello, mono');\n" }] }
    }
  });
  return json(project, 201);
}
