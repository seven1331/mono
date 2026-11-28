import { prisma } from "@/lib/prisma";
import { decrypt } from "@/lib/crypto";

const API = "https://api.github.com";
const MAX_FILES = 150;
const MAX_BYTES = 200_000;
const SKIP_DIR = /(^|\/)(node_modules|\.git|\.next|dist|build|out|coverage|vendor|\.venv|__pycache__)(\/|$)/;
const SKIP_FILE = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|\.DS_Store)$/;
const BINARY = /\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|tar|7z|rar|woff2?|ttf|otf|eot|mp[34]|mov|avi|wasm|exe|dll|so|dylib|bin|class|jar|psd)$/i;

export class GithubError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

const call = async (path: string, token?: string | null, init: RequestInit = {}) => {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "mono-app",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000)
    });
  } catch {
    throw new GithubError("github_network", 502);
  }
  if (response.status === 404) throw new GithubError("github_not_found", 404);
  if (response.status === 401) throw new GithubError("github_token", 401);
  if (response.status === 403 || response.status === 429) {
    throw new GithubError(response.headers.get("x-ratelimit-remaining") === "0" ? "github_rate" : "github_forbidden", 403);
  }
  if (!response.ok) throw new GithubError("github_error", 502);
  return response.json() as Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export function parseRepo(input: string): { owner: string; repo: string; branch?: string } | null {
  const text = input.trim().replace(/\.git$/, "");
  const url = text.match(/github\.com[/:]([\w.-]+)\/([\w.-]+)(?:\/tree\/(.+))?$/i);
  if (url) return { owner: url[1], repo: url[2], branch: url[3] };
  const short = text.match(/^([\w.-]+)\/([\w.-]+)$/);
  return short ? { owner: short[1], repo: short[2] } : null;
}

export async function userToken(userId: string) {
  const account = await prisma.githubAccount.findUnique({ where: { userId } });
  if (!account) return null;
  try {
    return { token: decrypt(account.accessToken), scope: account.scope, login: account.login };
  } catch {
    return null;
  }
}

export const canWrite = (scope: string) => /(^|[ ,])(repo|public_repo)([ ,]|$)/.test(scope);

export async function listRepos(token: string) {
  const data = await call("/user/repos?per_page=60&sort=updated&affiliation=owner,collaborator", token);
  return (data as any[]).map((r) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    fullName: r.full_name as string,
    description: (r.description as string | null) ?? "",
    private: Boolean(r.private),
    branch: r.default_branch as string,
    stars: r.stargazers_count as number
  }));
}

export async function fetchRepoFiles(owner: string, repo: string, branch: string | undefined, token?: string | null) {
  const info = await call(`/repos/${owner}/${repo}`, token);
  const ref: string = branch || info.default_branch;
  const tree = await call(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`, token);

  const entries = (tree.tree as { path: string; type: string; size?: number }[])
    .filter((e) => e.type === "blob" && (e.size ?? 0) <= MAX_BYTES && !SKIP_DIR.test(e.path) && !SKIP_FILE.test(e.path) && !BINARY.test(e.path) && e.path.length <= 200)
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));

  const picked = entries.slice(0, MAX_FILES);
  const files: { name: string; content: string }[] = [];
  let index = 0;

  const worker = async () => {
    while (index < picked.length) {
      const entry = picked[index++];
      const url = `https://raw.githubusercontent.com/${owner}/${repo}/${ref.split("/").map(encodeURIComponent).join("/")}/${entry.path.split("/").map(encodeURIComponent).join("/")}`;
      try {
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
          signal: AbortSignal.timeout(15_000)
        });
        if (!res.ok) continue;
        const content = await res.text();
        if (content.includes("\u0000")) continue;
        files.push({ name: entry.path, content });
      } catch {
        continue;
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));

  return {
    branch: ref,
    description: (info.description as string | null) ?? "",
    files,
    skipped: entries.length - picked.length + (picked.length - files.length),
    truncated: Boolean(tree.truncated)
  };
}

export async function pushFiles(
  owner: string,
  repo: string,
  branch: string,
  token: string,
  files: { name: string; content: string }[],
  message: string
) {
  const refPath = `/repos/${owner}/${repo}/git/ref/heads/${branch.split("/").map(encodeURIComponent).join("/")}`;
  const ref = await call(refPath, token);
  const headSha: string = ref.object.sha;
  const head = await call(`/repos/${owner}/${repo}/git/commits/${headSha}`, token);

  const tree = await call(`/repos/${owner}/${repo}/git/trees`, token, {
    method: "POST",
    body: JSON.stringify({
      base_tree: head.tree.sha,
      tree: files.map((f) => ({ path: f.name, mode: "100644", type: "blob", content: f.content }))
    })
  });
  if (tree.sha === head.tree.sha) return { changed: false as const };

  const commit = await call(`/repos/${owner}/${repo}/git/commits`, token, {
    method: "POST",
    body: JSON.stringify({ message, tree: tree.sha, parents: [headSha] })
  });
  await call(`/repos/${owner}/${repo}/git/refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, token, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha })
  });
  return { changed: true as const, url: `https://github.com/${owner}/${repo}/commit/${commit.sha}` };
}
