export type GithubUser = { githubId: number; username: string; avatarUrl: string };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Reads OAuth settings from the environment. The client secret is never written in source. */
type Env = Record<string, string | undefined>;

export function githubConfig(env: Env = process.env): { clientId: string; clientSecret: string } {
  const clientId = env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = env.GITHUB_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set. See docs/GITHUB_OAUTH.md.');
  }
  return { clientId, clientSecret };
}

export function buildAuthorizeUrl(
  state: string,
  redirectUri: string,
  env: Env = process.env,
): string {
  const { clientId } = githubConfig(env);
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('scope', 'read:user');
  return url.toString();
}

/** Exchanges the OAuth code for an access token, then reads the GitHub profile. */
export async function exchangeCode(
  code: string,
  options: { redirectUri: string; fetchImpl?: FetchLike; env?: Env },
): Promise<GithubUser> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const { clientId, clientSecret } = githubConfig(options.env ?? process.env);

  const tokenRes = await fetchImpl('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: options.redirectUri,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`GitHub token request failed with status ${tokenRes.status}`);
  }
  const tokenBody = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tokenBody.access_token) {
    throw new Error(`GitHub did not return an access token${tokenBody.error ? `: ${tokenBody.error}` : ''}`);
  }

  const userRes = await fetchImpl('https://api.github.com/user', {
    headers: {
      authorization: `Bearer ${tokenBody.access_token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'todo-app',
    },
  });
  if (!userRes.ok) {
    throw new Error(`GitHub user request failed with status ${userRes.status}`);
  }
  const profile = (await userRes.json()) as { id: number; login: string; avatar_url: string };
  return { githubId: profile.id, username: profile.login, avatarUrl: profile.avatar_url };
}
