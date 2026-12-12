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
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <Providers>
          <header className="border-b bg-white">
            <nav aria-label="주요 메뉴" className="mx-auto flex max-w-6xl items-center gap-6 p-4">
              <span className="font-semibold">할 일 관리</span>
              <Link href="/dashboard" className="hover:underline">대시보드</Link>
              <Link href="/day" className="hover:underline">일일</Link>
              <Link href="/week" className="hover:underline">주간</Link>
              <Link href="/year" className="hover:underline">1년</Link>
              <AuthStatus />
            </nav>
          </header>
          <main className="mx-auto max-w-6xl p-4">
            <AuthGate>{children}</AuthGate>
          </main>
        </Providers>
      </body>
    </html>
  );
}
