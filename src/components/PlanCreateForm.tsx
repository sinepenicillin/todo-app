'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GoalDTO } from '@/lib/serialize';
import { api } from '@/lib/api-client';

export function PlanCreateForm({ weekStart, goals }: { weekStart: string; goals: GoalDTO[] }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [goalId, setGoalId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api('/api/plans', {
        method: 'POST',
        body: JSON.stringify({ title, weekStart, goalId: goalId === '' ? null : goalId }),
      }),
    onSuccess: () => {
      setTitle('');
      setError(null);
    },
    onError: (err) => setError(err.message),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
  });

  return (
    <form
      aria-label="주간 계획 추가"
      className="flex flex-wrap items-end gap-2 rounded border bg-white p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim() === '') {
          setError('계획 이름을 입력하세요.');
          return;
        }
        setError(null);
        create.mutate();
      }}
    >
      <label className="flex-1">
        <span className="block text-sm text-slate-600">계획 이름</span>
        <input className="w-full rounded border px-2 py-1" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        <span className="block text-sm text-slate-600">1년 목표</span>
        <select className="rounded border px-2 py-1" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">미연결</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.year} · {g.title}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="rounded bg-blue-600 px-3 py-1.5 text-white" disabled={create.isPending}>
        계획 추가
      </button>
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </form>
  );
}
