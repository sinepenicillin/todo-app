'use client';

import { useState } from 'react';
import { addDays, todayIso } from '@/lib/dates';
import { usePlans, useTasks } from '@/lib/queries';
import { TaskBoard } from '@/components/TaskBoard';
import { TaskCreateForm } from '@/components/TaskCreateForm';

/** 일일 화면: 선택한 날짜의 할 일을 todo / doing / done 보드로 보여준다 (AC-13). */
export default function DayPage() {
  const [date, setDate] = useState(() => todayIso());
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const tasks = useTasks({ date });
  const plans = usePlans();

  const visible = (tasks.data?.tasks ?? []).filter((t) => !unlinkedOnly || t.planId === null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">일일 할 일</h1>
        <button type="button" className="rounded-xl border border-hairline px-2 py-1" onClick={() => setDate(addDays(date, -1))}>
          ◀ 전날
        </button>
        <input
          type="date"
          aria-label="날짜 선택"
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
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={unlinkedOnly} onChange={(e) => setUnlinkedOnly(e.target.checked)} />
          미연결 할 일만 보기
        </label>
      </div>

      <TaskCreateForm date={date} plans={plans.data?.plans ?? []} />

      {tasks.isLoading && <p className="text-muted">불러오는 중…</p>}
      {tasks.isError && <p role="alert" className="text-error">할 일을 불러오지 못했습니다.</p>}
      {tasks.data && <TaskBoard tasks={visible} plans={plans.data?.plans ?? []} />}
    </section>
  );
}
