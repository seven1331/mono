import { githubConfigured } from "@/lib/auth";
import { GithubError, canWrite, listRepos, userToken } from "@/lib/github";
import { getUser, json, unauthorized } from "@/lib/session";

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return unauthorized();

  const account = await userToken(user.id);
  const status = {
    configured: githubConfigured,
    connected: Boolean(account),
    login: account?.login ?? "",
    canWrite: account ? canWrite(account.scope) : false
  };

  if (new URL(request.url).searchParams.get("repos") && account) {
    try {
      return json({ ...status, repos: await listRepos(account.token) });
    } catch (error) {
      return json({ ...status, repos: [], error: error instanceof GithubError ? error.code : "github_error" });
    }
  }
  return json(status);
}
