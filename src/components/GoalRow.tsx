'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GoalDTO } from '@/lib/serialize';
import { api } from '@/lib/api-client';
import { useGoalProgress, usePlans } from '@/lib/queries';

/** One yearly goal: rename, progress (P1), linked weekly plans, delete (M1/M5). */
export function GoalRow({ goal }: { goal: GoalDTO }) {
  const queryClient = useQueryClient();
  const progress = useGoalProgress(goal.id);
  const plans = usePlans({ goalId: goal.id });
  const [title, setTitle] = useState(goal.title);
  const [error, setError] = useState<string | null>(null);

  const rename = useMutation({
    mutationFn: () => api(`/api/goals/${goal.id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
    onError: (err) => setError(err.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['goals'] }),
  });

  const remove = useMutation({
    mutationFn: () => api(`/api/goals/${goal.id}`, { method: 'DELETE' }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
  });

  return (
    <article data-testid="goal-row" data-goal-title={goal.title} className="rounded-lg border bg-white p-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="block text-sm text-slate-600">목표 이름 ({goal.year})</span>
          <input className="w-full rounded border px-2 py-1" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <button
          type="button"
          className="rounded border px-3 py-1"
          onClick={() => {
            if (title.trim() === '') {
              setError('목표 이름을 입력하세요.');
              return;
            }
            setError(null);
            rename.mutate();
          }}
        >
          이름 저장
        </button>
        <button type="button" className="rounded px-3 py-1 text-red-700 hover:bg-red-50" onClick={() => remove.mutate()}>
          목표 삭제
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      <p className="mt-3 text-sm" aria-live="polite">
        목표 진행률{' '}
        <strong data-testid="goal-percent">{progress.data ? `${progress.data.progress.percent}%` : '…'}</strong>
        {progress.data && (
          <span className="text-slate-500"> ({progress.data.progress.done}/{progress.data.progress.total} 완료)</span>
        )}
      </p>

      <ul className="mt-2 space-y-1 text-sm">
        {(plans.data?.plans ?? []).map((p) => (
          <li key={p.id} data-testid="goal-plan" data-plan-title={p.title}>
            {p.weekStart} 주 · {p.title}
          </li>
        ))}
        {plans.data && plans.data.plans.length === 0 && (
          <li className="text-slate-400">연결된 주간 계획이 없습니다. 주간 화면에서 연결하세요.</li>
        )}
      </ul>
    </article>
  );
}
