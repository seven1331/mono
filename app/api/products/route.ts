import { prisma } from "@/lib/prisma";
import { badRequest, getUser, json, readJson, unauthorized } from "@/lib/session";
import { clean } from "@/lib/limits";
import { rateLimit } from "@/lib/rate-limit";

export async function GET() {
  const user = await getUser();
  const products = await prisma.product.findMany({
    where: user?.isAdmin
      ? {}
      : user
        ? { OR: [{ status: "APPROVED" }, { ownerId: user.id }] }
        : { status: "APPROVED" },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, price: true, description: true, status: true, ownerId: true, createdAt: true }
  });
  return json({ products, userId: user?.id ?? null, isAdmin: user?.isAdmin ?? false });
}

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  if (!rateLimit(`product:${user.id}`, 10, 60 * 60_000)) return json({ error: "rate_limit" }, 429);

  const body = await readJson<{ title: string; price: number; description: string }>(request);
  const title = clean(body.title, 100);
  const description = clean(body.description, 1000);
  const price = Math.trunc(Number(body.price));
  if (!title || !description || !Number.isFinite(price) || price < 0 || price > 10_000_000) return badRequest();

  const product = await prisma.product.create({
    data: { title, description, price, status: "PENDING", ownerId: user.id }
  });
  return json(product, 201);
}
