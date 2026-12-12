'use client';

import { useState } from 'react';
import { addDays, mondayOf, todayIso } from '@/lib/dates';
import { useGoals, usePlans } from '@/lib/queries';
import { PlanRow } from '@/components/PlanRow';
import { PlanCreateForm } from '@/components/PlanCreateForm';

/** 주간 화면: 월요일 기준 주의 계획, 연결된 할 일, 진행률 (AC-14). */
export default function WeekPage() {
  const [weekStart, setWeekStart] = useState(() => mondayOf(todayIso()));
  const plans = usePlans({ weekStart });
  const goals = useGoals();

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">주간 계획</h1>
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          ◀ 이전 주
        </button>
        <span data-testid="week-range" className="text-sm">
          {weekStart} ~ {addDays(weekStart, 6)}
        </span>
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          다음 주 ▶
        </button>
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setWeekStart(mondayOf(todayIso()))}>
          이번 주
        </button>
      </div>

      <PlanCreateForm weekStart={weekStart} goals={goals.data?.goals ?? []} />

      {plans.isLoading && <p className="text-muted">불러오는 중…</p>}
      {plans.data && plans.data.plans.length === 0 && <p className="text-muted">이 주의 계획이 없습니다.</p>}
      <div className="space-y-3">
        {(plans.data?.plans ?? []).map((plan) => (
          <PlanRow key={plan.id} plan={plan} goals={goals.data?.goals ?? []} />
        ))}
      </div>
    </section>
  );
}
