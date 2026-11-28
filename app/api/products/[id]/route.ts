import { prisma } from "@/lib/prisma";
import { forbidden, getUser, json, notFound, unauthorized } from "@/lib/session";

type Ctx = { params: { id: string } };

/** Модерация: одобрить товар (только администратор) */
export async function PATCH(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  if (!user.isAdmin) return forbidden();
  const result = await prisma.product.updateMany({ where: { id: params.id }, data: { status: "APPROVED" } });
  return result.count ? json({ ok: true }) : notFound();
}

/** Удалить может админ или автор заявки */
export async function DELETE(_request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const product = await prisma.product.findUnique({ where: { id: params.id }, select: { ownerId: true } });
  if (!product) return notFound();
  if (!user.isAdmin && product.ownerId !== user.id) return forbidden();
  await prisma.product.delete({ where: { id: params.id } });
  return json({ ok: true });
}
