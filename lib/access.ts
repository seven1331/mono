import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";

export type Access = "owner" | "editor" | "viewer";

export const canEdit = (access: Access | null) => access === "owner" || access === "editor";

export async function projectAccess(projectId: string, user: SessionUser): Promise<Access | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true, members: { where: { userId: user.id }, select: { role: true } } }
  });
  if (!project) return null;
  if (project.ownerId === user.id || user.isAdmin) return "owner";
  const member = project.members[0];
  if (!member) return null;
  return member.role === "EDITOR" ? "editor" : "viewer";
}

export async function fileAccess(fileId: string, user: SessionUser) {
  const file = await prisma.file.findUnique({ where: { id: fileId }, select: { projectId: true } });
  if (!file) return null;
  const access = await projectAccess(file.projectId, user);
  return access ? { access, projectId: file.projectId } : null;
}
