import { describe, expect, it } from 'vitest';
import { buildAuthorizeUrl, exchangeCode, githubConfig } from '@/lib/auth/github';

const env = { GITHUB_CLIENT_ID: 'test-client-id', GITHUB_CLIENT_SECRET: 'test-secret-value' };
const REDIRECT = 'http://localhost:3000/auth/github/callback';

function stubFetch(responses: Record<string, Response>): typeof fetch {
  return (async (input: string) => {
    const hit = responses[input];
    return hit ? hit.clone() : new Response('not found', { status: 404 });
  }) as typeof fetch;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('GitHub OAuth client (AUTH-003)', () => {
  it('builds the authorize URL with client_id, state and redirect_uri', () => {
    const url = new URL(buildAuthorizeUrl('state-123', REDIRECT, env));
    expect(`${url.origin}${url.pathname}`).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('test-client-id');
    expect(url.searchParams.get('state')).toBe('state-123');
    expect(url.searchParams.get('redirect_uri')).toBe(REDIRECT);
  });

  it('exchanges the code and returns githubId, username and avatarUrl', async () => {
    const fetchImpl = stubFetch({
      'https://github.com/login/oauth/access_token': json({ access_token: 'gho_x' }),
      'https://api.github.com/user': json({ id: 42, login: 'octo', avatar_url: 'https://a/octo.png' }),
    });
    const user = await exchangeCode('code-1', { redirectUri: REDIRECT, fetchImpl, env });
    expect(user).toEqual({ githubId: 42, username: 'octo', avatarUrl: 'https://a/octo.png' });
  });

  it('throws when GitHub rejects the code (no access token)', async () => {
    const fetchImpl = stubFetch({
      'https://github.com/login/oauth/access_token': json({ error: 'bad_verification_code' }),
    });
    await expect(exchangeCode('bad', { redirectUri: REDIRECT, fetchImpl, env })).rejects.toThrow(/access token/);
  });

  it('throws when the profile request fails', async () => {
    const fetchImpl = stubFetch({
      'https://github.com/login/oauth/access_token': json({ access_token: 'gho_x' }),
      'https://api.github.com/user': json({ message: 'Bad credentials' }, 401),
    });
    await expect(exchangeCode('code', { redirectUri: REDIRECT, fetchImpl, env })).rejects.toThrow(/status 401/);
  });

  it('throws a clear error when OAuth settings are missing', () => {
    expect(() => githubConfig({})).toThrow(/GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET/);
    expect(() => githubConfig({ GITHUB_CLIENT_ID: 'x' })).toThrow(/GITHUB_CLIENT_SECRET/);
  });
});
