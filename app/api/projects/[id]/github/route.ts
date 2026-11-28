import { prisma } from "@/lib/prisma";
import { projectAccess } from "@/lib/access";
import { GithubError, canWrite, fetchRepoFiles, parseRepo, pushFiles, userToken } from "@/lib/github";
import { isHiddenFile } from "@/lib/paths";
import { badRequest, forbidden, getUser, json, notFound, readJson, unauthorized } from "@/lib/session";
import { clean } from "@/lib/limits";
import { rateLimit } from "@/lib/rate-limit";

type Ctx = { params: { id: string } };
type Body = { action: string; repo: string; branch: string; message: string };

export const maxDuration = 60;

export async function POST(request: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const access = await projectAccess(params.id, user);
  if (!access) return notFound();
  if (access !== "owner") return forbidden();
  if (!rateLimit(`gh-sync:${user.id}`, 30, 60 * 60_000)) return json({ error: "rate_limit" }, 429);

  const body = await readJson<Body>(request);

  try {
    if (body.action === "link") {
      const parsed = typeof body.repo === "string" ? parseRepo(body.repo) : null;
      if (!parsed) return badRequest("repo");
      const project = await prisma.project.update({
        where: { id: params.id },
        data: { repo: `${parsed.owner}/${parsed.repo}`, branch: clean(body.branch, 100) || parsed.branch || "main" }
      });
      return json({ repo: project.repo, branch: project.branch });
    }

    if (body.action === "unlink") {
      await prisma.project.update({ where: { id: params.id }, data: { repo: null, branch: null } });
      return json({ ok: true });
    }

    const project = await prisma.project.findUnique({
      where: { id: params.id },
      select: { repo: true, branch: true, files: { select: { name: true, content: true } } }
    });
    const parsed = project?.repo ? parseRepo(project.repo) : null;
    if (!project || !parsed) return badRequest("not_linked");
    const account = await userToken(user.id);

    if (body.action === "push") {
      if (!account) return json({ error: "github_not_connected" }, 409);
      if (!canWrite(account.scope)) return json({ error: "github_scope" }, 403);
      const files = project.files.filter((f) => !isHiddenFile(f.name));
      if (files.length === 0 || files.length > 300) return badRequest("files");
      const result = await pushFiles(
        parsed.owner,
        parsed.repo,
        project.branch || "main",
        account.token,
        files,
        clean(body.message, 200) || "Update from mono"
      );
      return json(result);
    }

    if (body.action === "pull") {
      const remote = await fetchRepoFiles(parsed.owner, parsed.repo, project.branch || undefined, account?.token);
      if (remote.files.length === 0) return json({ error: "empty_repo" }, 422);

      await prisma.$transaction([
        prisma.file.deleteMany({ where: { projectId: params.id, NOT: { name: { endsWith: ".gitkeep" } } } }),
        prisma.file.createMany({ data: remote.files.map((f) => ({ ...f, projectId: params.id })) })
      ]);
      return json({ files: remote.files.length, skipped: remote.skipped });
    }
    return badRequest();
  } catch (error) {
    if (error instanceof GithubError) return json({ error: error.code }, error.status);
    throw error;
  }
}
