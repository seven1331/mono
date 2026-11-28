import { prisma } from "@/lib/prisma";
import { getUser, json, notFound, unauthorized } from "@/lib/session";

type Ctx = { params: { token: string } };

const find = (token: string) =>
  prisma.invite.findFirst({
    where: { token, expiresAt: { gt: new Date() } },
    select: {
      id: true,
      role: true,
      projectId: true,
      project: { select: { title: true, ownerId: true, owner: { select: { name: true } } } }
    }
  });

export async function GET(_request: Request, { params }: Ctx) {
  const invite = await find(params.token);
  if (!invite) return notFound();
  return json({ project: invite.project.title, owner: invite.project.owner.name, role: invite.role });
}

export async function POST(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const invite = await find(params.token);
  if (!invite) return notFound();

  if (invite.project.ownerId !== user.id) {
    // уже участник — роль не понижаем и не повышаем
    await prisma.member.upsert({
      where: { projectId_userId: { projectId: invite.projectId, userId: user.id } },
      update: {},
      create: { projectId: invite.projectId, userId: user.id, role: invite.role }
    });
  }
  return json({ projectId: invite.projectId });
}
