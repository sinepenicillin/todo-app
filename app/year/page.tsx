'use client';

import { useState } from 'react';
import { useGoals } from '@/lib/queries';
import { GoalRow } from '@/components/GoalRow';
import { GoalCreateForm } from '@/components/GoalCreateForm';

/** 1년 화면: 목표와 연결된 주간 계획, 목표 진행률 (AC-15). */
export default function YearPage() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const goals = useGoals(year);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">1년 목표</h1>
        <label className="flex items-center gap-2 text-sm">
          연도
          <input
            type="number"
            aria-label="연도 선택"
            className="w-28 rounded-xl border border-hairline px-2 py-1"
            value={year}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (Number.isInteger(next) && next >= 1900 && next <= 2999) setYear(next);
            }}
          />
        </label>
      </div>

      <GoalCreateForm year={year} />

      {goals.isLoading && <p className="text-muted">불러오는 중…</p>}
      {goals.data && goals.data.goals.length === 0 && <p className="text-muted">{year}년 목표가 없습니다.</p>}
      <div className="space-y-3">
        {(goals.data?.goals ?? []).map((goal) => (
          <GoalRow key={goal.id} goal={goal} />
        ))}
      </div>
    </section>
  );
}
