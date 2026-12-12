'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, query } from '@/lib/api-client';
import { addDays, todayIso } from '@/lib/dates';
import type { DashboardData, ProgressRow } from '@/lib/services/dashboard';
import { STATUS_LABEL, STATUS_ORDER } from '@/components/labels';

/** 대시보드: 기준 날짜의 1년 목표, 이번 주 계획, 오늘 할 일 현황을 한 화면에 보여준다. */
export default function DashboardPage() {
  const [date, setDate] = useState(() => todayIso());
  const dashboard = useQuery({
    queryKey: ['dashboard', date],
    queryFn: () => api<{ dashboard: DashboardData }>(`/api/dashboard${query({ date })}`),
  });
  const data = dashboard.data?.dashboard;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">대시보드</h1>
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setDate(addDays(date, -1))}>
          ◀ 전날
        </button>
        <input
          type="date"
          aria-label="기준 날짜"
          className="rounded-xl border border-hairline px-2 py-1"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setDate(addDays(date, 1))}>
          다음날 ▶
        </button>
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setDate(todayIso())}>
          오늘
        </button>
      </div>

      {dashboard.isLoading && <p className="text-muted">불러오는 중…</p>}
      {dashboard.isError && <p role="alert" className="text-error">대시보드를 불러오지 못했습니다.</p>}

      {data && (
        <>
          <DailySection data={data} />
          <WeeklySection data={data} />
          <YearlySection data={data} />
        </>
      )}
    </section>
  );
}

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2 w-full overflow-hidden rounded-xl bg-hairline"
    >
      <div className="h-full bg-rausch hover:bg-rausch-active" style={{ width: `${percent}%` }} />
    </div>
  );
}

function DailySection({ data }: { data: DashboardData }) {
  const { daily } = data;
  return (
    <section data-testid="dash-daily" aria-labelledby="dash-daily-title" className="rounded-xl border border-hairline bg-canvas shadow-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 id="dash-daily-title" className="font-semibold">
          오늘 · {daily.date}
        </h2>
      </div>
      <p className="mt-2 text-sm">
        완료율 <strong data-testid="dash-daily-percent">{daily.percent}%</strong>{' '}
        <span className="text-muted">(전체 {daily.total}개)</span>
      </p>
      <div className="mt-2">
        <ProgressBar percent={daily.percent} label={`${daily.date} 완료율`} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {STATUS_ORDER.map((status) => (
          <div key={status} className="rounded-xl border border-hairline p-3 text-center" data-testid={`dash-daily-${status}`}>
            <p className="text-sm text-muted">{STATUS_LABEL[status]}</p>
            <p className="text-2xl font-semibold">{daily.byStatus[status]}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function WeeklySection({ data }: { data: DashboardData }) {
  const { weekly } = data;
  return (
    <section data-testid="dash-weekly" aria-labelledby="dash-weekly-title" className="rounded-xl border border-hairline bg-canvas shadow-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 id="dash-weekly-title" className="font-semibold">
          이번 주 · {weekly.weekStart} ~ {weekly.weekEnd}
        </h2>
        <span className="text-sm">
          주간 진행률 <strong data-testid="dash-weekly-percent">{weekly.total.percent}%</strong>{' '}
          <span className="text-muted">
            ({weekly.total.done}/{weekly.total.total} 완료)
          </span>
        </span>
      </div>
      <div className="mt-2">
        <ProgressBar percent={weekly.total.percent} label="주간 진행률" />
      </div>
      <ProgressList rows={weekly.plans} empty="이번 주 계획이 없습니다." testId="dash-plan" />
    </section>
  );
}

function YearlySection({ data }: { data: DashboardData }) {
  const { yearly } = data;
  return (
    <section data-testid="dash-yearly" aria-labelledby="dash-yearly-title" className="rounded-xl border border-hairline bg-canvas shadow-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 id="dash-yearly-title" className="font-semibold">
          {data.year}년 목표
        </h2>
        <span className="text-sm">
          전체 진행률 <strong data-testid="dash-yearly-percent">{yearly.total.percent}%</strong>{' '}
          <span className="text-muted">
            ({yearly.total.done}/{yearly.total.total} 완료)
          </span>
        </span>
      </div>
      <div className="mt-2">
        <ProgressBar percent={yearly.total.percent} label={`${data.year}년 전체 진행률`} />
      </div>
      <ProgressList rows={yearly.goals} empty={`${data.year}년 목표가 없습니다.`} testId="dash-goal" />
    </section>
  );
}

function ProgressList({
  rows,
  empty,
  testId,
}: {
  rows: ProgressRow[];
  empty: string;
  testId: string;
}) {
  if (rows.length === 0) {
    return <p className="mt-4 text-sm text-muted">{empty}</p>;
  }
  return (
    <ul className="mt-4 space-y-3">
      {rows.map((row) => (
        <li key={row.id} data-testid={testId} data-title={row.title} className="text-sm">
          <div className="flex justify-between gap-2">
            <span className="font-medium">{row.title}</span>
            <span>
              <strong>{row.progress.percent}%</strong>{' '}
              <span className="text-muted">
                ({row.progress.done}/{row.progress.total})
              </span>
            </span>
          </div>
          {row.subtitle && <p className="text-xs text-muted">{row.subtitle}</p>}
          <div className="mt-1">
            <ProgressBar percent={row.progress.percent} label={`${row.title} 진행률`} />
          </div>
        </li>
      ))}
    </ul>
  );
}
