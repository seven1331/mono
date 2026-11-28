import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { badRequest, json, readJson } from "@/lib/session";
import { clean, emailOk } from "@/lib/limits";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!rateLimit(`register:${clientIp(request.headers)}`, 6, 60 * 60_000)) {
    return json({ error: "rate_limit" }, 429);
  }

  const body = await readJson<{ name: string; email: string; password: string }>(request);
  const name = clean(body.name, 50);
  const email = clean(body.email, 320).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2) return badRequest("name");
  if (!emailOk(email)) return badRequest("email");
  if (password.length < 8 || password.length > 72) return badRequest("password");

  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) return json({ error: "email_taken" }, 409);

  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  await prisma.user.create({
    data: {
      email,
      name,
      password: await bcrypt.hash(password, 12),
      role: adminEmail && adminEmail === email ? "ADMIN" : "USER"
    }
  });
  return json({ ok: true }, 201);
}
