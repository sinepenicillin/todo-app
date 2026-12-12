'use client';

import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

export type Me = { username: string; avatarUrl: string };

/** The logged-in user, or null when nobody is logged in (the API answers 401). */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async (): Promise<Me | null> => {
      const res = await fetch('/api/me', { cache: 'no-store' });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error(`/api/me failed (${res.status})`);
      return ((await res.json()) as { user: Me }).user;
    },
  });
}

/** Shows the page only to logged-in users; everyone else sees the GitHub login prompt. */
export function AuthGate({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.isLoading) {
    return <p className="text-muted">불러오는 중…</p>;
  }
  if (!me.data) {
    return <LoginPrompt />;
  }
  return <>{children}</>;
}

function LoginPrompt() {
  return (
    <section data-testid="login-prompt" className="mx-auto max-w-md space-y-4 rounded-xl border border-hairline bg-canvas shadow-card p-6 text-center">
      <h1 className="text-xl font-semibold">로그인이 필요합니다</h1>
      <p className="text-sm text-muted">할 일과 목표는 GitHub 계정으로 로그인한 본인만 볼 수 있습니다.</p>
      <a href="/auth/github" className="inline-block rounded-xl bg-rausch hover:bg-rausch-active px-4 py-2 text-white">
        GitHub로 로그인
      </a>
    </section>
  );
}

/** Header widget: avatar, username and logout when logged in; a login link otherwise. */
export function AuthStatus() {
  const me = useMe();
  const queryClient = useQueryClient();

  if (me.isLoading) return null;
  if (!me.data) {
    return (
      <a href="/auth/github" className="text-sm hover:underline">
        GitHub로 로그인
      </a>
    );
  }
  return (
    <div className="ml-auto flex items-center gap-3 text-sm" data-testid="auth-status">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={me.data.avatarUrl} alt={`${me.data.username} 프로필`} width={24} height={24} className="rounded-full" />
      <span data-testid="auth-username">{me.data.username}</span>
      <button
        type="button"
        className="rounded-xl border border-hairline px-2 py-0.5 hover:bg-surface-soft"
        onClick={async () => {
          await fetch('/auth/logout', { method: 'POST' });
          queryClient.setQueryData(['me'], null);
          queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
        }}
      >
        로그아웃
      </button>
    </div>
  );
}
