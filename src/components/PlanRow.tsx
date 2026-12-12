'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GoalDTO, PlanDTO } from '@/lib/serialize';
import { api } from '@/lib/api-client';
import { usePlanProgress, useSetTaskStatus, useTasks, useInvalidateAfterTaskChange } from '@/lib/queries';
import type { TaskStatus } from '@/lib/validation';
import { STATUS_LABEL, STATUS_ORDER } from './labels';

type Props = { plan: PlanDTO; goals: GoalDTO[] };

/** One weekly plan on the week screen: rename, link to a goal, progress, linked tasks, delete (M1/M2/M5). */
export function PlanRow({ plan, goals }: Props) {
  const queryClient = useQueryClient();
  const invalidateTasks = useInvalidateAfterTaskChange();
  const setStatus = useSetTaskStatus();
  const progress = usePlanProgress(plan.id);
  const linked = useTasks({ planId: plan.id });
  const [title, setTitle] = useState(plan.title);
  const [error, setError] = useState<string | null>(null);

  const patch = useMutation({
    mutationFn: (body: Partial<Pick<PlanDTO, 'title' | 'goalId'>>) =>
      api(`/api/plans/${plan.id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onError: (err) => setError(err.message),
    onSettled: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      queryClient.invalidateQueries({ queryKey: ['progress'] });
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/api/plans/${plan.id}`, { method: 'DELETE' }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      invalidateTasks();
    },
  });

  return (
    <article data-testid="plan-row" data-plan-title={plan.title} className="rounded-xl border border-hairline bg-canvas shadow-card p-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="block text-sm text-muted">계획 이름</span>
          <input className="w-full rounded-xl border border-hairline px-2 py-1" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <button
          type="button"
          className="rounded-xl border border-hairline px-3 py-1"
          onClick={() => {
            if (title.trim() === '') {
              setError('제목을 입력하세요.');
              return;
            }
            patch.mutate({ title });
          }}
        >
          이름 저장
        </button>
        <label>
          <span className="block text-sm text-muted">1년 목표</span>
          <select
            className="rounded-xl border border-hairline px-2 py-1"
            value={plan.goalId ?? ''}
            onChange={(e) => patch.mutate({ goalId: e.target.value === '' ? null : e.target.value })}
          >
            <option value="">미연결</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.year} · {g.title}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="rounded-xl px-3 py-1 text-error hover:bg-rausch-tint" onClick={() => remove.mutate()}>
          계획 삭제
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}

      <p className="mt-3 text-sm" aria-live="polite">
        진행률{' '}
        <strong data-testid="plan-percent">
          {progress.data ? `${progress.data.progress.percent}%` : '…'}
        </strong>
        {progress.data && (
          <span className="text-muted"> ({progress.data.progress.done}/{progress.data.progress.total} 완료)</span>
        )}
      </p>

      <ul className="mt-2 space-y-1 text-sm">
        {(linked.data?.tasks ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2" data-testid="plan-task">
            <span className="truncate">{t.title}</span>
            <span className="flex items-center gap-2 text-muted">
              {t.date}
              <label className="sr-only" htmlFor={`plan-task-status-${t.id}`}>
                상태 변경: {t.title}
              </label>
              <select
                id={`plan-task-status-${t.id}`}
                className="rounded-xl border border-hairline px-1 py-0.5"
                value={t.status}
                onChange={(e) => setStatus.mutate({ id: t.id, status: e.target.value as TaskStatus })}
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </span>
          </li>
        ))}
        {linked.data && linked.data.tasks.length === 0 && (
          <li className="text-muted-soft">연결된 할 일이 없습니다.</li>
        )}
      </ul>
    </article>
  );
}
