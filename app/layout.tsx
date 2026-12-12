import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';
import { Providers } from '@/components/Providers';
import { AuthGate, AuthStatus } from '@/components/AuthGate';

export const metadata: Metadata = {
  title: '할 일 관리',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <Providers>
          <header className="border-b border-hairline bg-canvas shadow-card">
            <nav aria-label="주요 메뉴" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
              <span className="text-base font-semibold text-rausch">할 일 관리</span>
              <Link href="/dashboard" className="text-sm text-muted transition-colors hover:text-rausch">대시보드</Link>
              <Link href="/day" className="text-sm text-muted transition-colors hover:text-rausch">일일</Link>
              <Link href="/week" className="text-sm text-muted transition-colors hover:text-rausch">주간</Link>
              <Link href="/year" className="text-sm text-muted transition-colors hover:text-rausch">1년</Link>
              <AuthStatus />
            </nav>
          </header>
          <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
            <AuthGate>{children}</AuthGate>
          </main>
        </Providers>
      </body>
    </html>
  );
}
