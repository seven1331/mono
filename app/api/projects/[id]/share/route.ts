import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { projectAccess } from "@/lib/access";
import { badRequest, forbidden, getUser, json, notFound, readJson, unauthorized } from "@/lib/session";

type Ctx = { params: { id: string } };
type Body = { action: string; role: string; days: number; inviteId: string; userId: string };

const asRole = (value: unknown) => (value === "EDITOR" || value === "VIEWER" ? value : null);

const snapshot = (projectId: string) =>
  prisma.project.findUnique({
    where: { id: projectId },
    select: {
      owner: { select: { id: true, name: true, email: true, image: true } },
      members: {
        orderBy: { createdAt: "asc" },
        select: { role: true, user: { select: { id: true, name: true, email: true, image: true } } }
      },
      invites: {
        where: { expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        select: { id: true, token: true, role: true, expiresAt: true }
      }
    }
  });

export async function GET(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();
  const data = await snapshot(params.id);
  // ссылки-приглашения видит только владелец
  return json({ ...data, invites: access === "owner" ? data?.invites : [], access });
}

export async function POST(request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();

  const body = await readJson<Body>(request);

  // участник может выйти сам, остальное — только владельцу
  if (body.action === "remove" && body.userId === user.id && access !== "owner") {
    await prisma.member.deleteMany({ where: { projectId: params.id, userId: user.id } });
    return json({ ok: true });
  }
  if (access !== "owner") return forbidden();

  if (body.action === "invite") {
    const role = asRole(body.role);
    const days = Math.min(Math.max(Number(body.days) || 7, 1), 30);
    if (!role) return badRequest("role");
    const active = await prisma.invite.count({ where: { projectId: params.id, expiresAt: { gt: new Date() } } });
    if (active >= 20) return json({ error: "limit" }, 429);
    await prisma.invite.create({
      data: {
        token: randomBytes(18).toString("base64url"),
        projectId: params.id,
        role,
        createdById: user.id,
        expiresAt: new Date(Date.now() + days * 86_400_000)
      }
    });
  } else if (body.action === "revoke" && typeof body.inviteId === "string") {
    await prisma.invite.deleteMany({ where: { id: body.inviteId, projectId: params.id } });
  } else if (body.action === "role" && typeof body.userId === "string") {
    const role = asRole(body.role);
    if (!role) return badRequest("role");
    await prisma.member.updateMany({ where: { projectId: params.id, userId: body.userId }, data: { role } });
  } else if (body.action === "remove" && typeof body.userId === "string") {
    await prisma.member.deleteMany({ where: { projectId: params.id, userId: body.userId } });
  } else {
    return badRequest();
  }

  return json({ ...(await snapshot(params.id)), access });
}
