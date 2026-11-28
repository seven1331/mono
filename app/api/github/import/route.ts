import { prisma } from "@/lib/prisma";
import { GithubError, fetchRepoFiles, parseRepo, userToken } from "@/lib/github";
import { badRequest, getUser, json, readJson, unauthorized } from "@/lib/session";
import { clean, MAX_DESCRIPTION } from "@/lib/limits";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  if (!rateLimit(`gh-import:${user.id}`, 10, 60 * 60_000) || !rateLimit(`gh-ip:${clientIp(request.headers)}`, 30, 60 * 60_000)) {
    return json({ error: "rate_limit" }, 429);
  }

  const body = await readJson<{ repo: string; branch: string }>(request);
  const parsed = typeof body.repo === "string" ? parseRepo(body.repo) : null;
  if (!parsed) return badRequest("repo");

  try {
    const account = await userToken(user.id);
    const result = await fetchRepoFiles(parsed.owner, parsed.repo, clean(body.branch, 100) || parsed.branch, account?.token);
    if (result.files.length === 0) return json({ error: "empty_repo" }, 422);

    const project = await prisma.project.create({
      data: {
        title: parsed.repo.slice(0, 80),
        description: clean(result.description, MAX_DESCRIPTION),
        ownerId: user.id,
        repo: `${parsed.owner}/${parsed.repo}`,
        branch: result.branch,
        files: { create: result.files }
      }
    });
    return json({ id: project.id, files: result.files.length, skipped: result.skipped }, 201);
  } catch (error) {
    if (error instanceof GithubError) return json({ error: error.code }, error.status);
    throw error;
  }
}
