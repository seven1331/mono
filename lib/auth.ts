import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GithubProvider from "next-auth/providers/github";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { encrypt } from "@/lib/crypto";
import { clientIp, rateLimit } from "@/lib/rate-limit";

// Хеш-заглушка: сравниваем даже когда пользователя нет, чтобы не выдавать его существование по времени ответа
const DUMMY_HASH = bcrypt.hashSync("mono-dummy-password", 12);

const githubEnabled = Boolean(process.env.GITHUB_ID && process.env.GITHUB_SECRET);

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials, req) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password ?? "";
        if (!email || !password || password.length > 72) return null;

        const ip = clientIp(req?.headers as Record<string, unknown> | undefined);
        if (!rateLimit(`login:${ip}`, 30, 15 * 60_000) || !rateLimit(`login:${email}`, 8, 15 * 60_000)) {
          throw new Error("RATE_LIMIT");
        }

        const user = await prisma.user.findUnique({ where: { email } });
        const valid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
        if (!user || !user.password || !valid) return null;

        return { id: user.id, name: user.name, email: user.email, image: user.image };
      }
    }),
    ...(githubEnabled
      ? [
          GithubProvider({
            clientId: process.env.GITHUB_ID as string,
            clientSecret: process.env.GITHUB_SECRET as string,
            authorization: { params: { scope: "read:user user:email" } }
          })
        ]
      : [])
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "github") return true;

      const email = user.email?.toLowerCase();
      const gh = profile as { id?: number; login?: string; name?: string | null; avatar_url?: string } | undefined;
      if (!email || !gh?.id || !account.access_token) return false;

      const dbUser = await prisma.user.upsert({
        where: { email },
        update: { image: gh.avatar_url ?? undefined },
        create: { email, name: gh.name || gh.login || email.split("@")[0], image: gh.avatar_url, password: null }
      });

      const data = {
        githubId: String(gh.id),
        login: gh.login ?? "",
        accessToken: encrypt(account.access_token),
        scope: account.scope ?? ""
      };
      await prisma.githubAccount.upsert({
        where: { userId: dbUser.id },
        update: data,
        create: { userId: dbUser.id, ...data }
      });
      return true;
    },
    async jwt({ token, user, account }) {
      if (user) {
        if (account?.provider === "github" && user.email) {
          const dbUser = await prisma.user.findUnique({ where: { email: user.email.toLowerCase() } });
          token.id = dbUser?.id;
          token.role = dbUser?.role === "ADMIN" ? "admin" : "user";
        } else {
          const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
          token.id = user.id;
          token.role = dbUser?.role === "ADMIN" ? "admin" : "user";
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as string) ?? "user";
      }
      return session;
    }
  }
};

export const githubConfigured = githubEnabled;
