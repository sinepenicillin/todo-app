'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { PlanDTO } from '@/lib/serialize';
import { api } from '@/lib/api-client';
import { useInvalidateAfterTaskChange } from '@/lib/queries';

export function TaskCreateForm({ date, plans }: { date: string; plans: PlanDTO[] }) {
  const [title, setTitle] = useState('');
  const [planId, setPlanId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const invalidate = useInvalidateAfterTaskChange();

  const create = useMutation({
    mutationFn: () =>
      api('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ title, date, planId: planId === '' ? null : planId }),
      }),
    onSuccess: () => {
      setTitle('');
      setError(null);
    },
    onError: (err) => setError(err.message),
    onSettled: () => invalidate(),
  });

  return (
    <form
      aria-label="할 일 추가"
      className="flex flex-wrap items-end gap-2 rounded-xl border border-hairline bg-canvas shadow-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim() === '') {
          setError('제목을 입력하세요.');
          return;
        }
        setError(null);
        create.mutate();
      }}
    >
      <label className="flex-1">
        <span className="block text-sm text-muted">제목</span>
        <input
          className="w-full rounded-xl border border-hairline px-2 py-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 보고서 초안 쓰기"
        />
      </label>
      <label>
        <span className="block text-sm text-muted">주간 계획</span>
        <select className="rounded-xl border border-hairline px-2 py-1" value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">미연결</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} ({p.weekStart})
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="rounded-xl bg-rausch hover:bg-rausch-active px-3 py-1.5 text-white" disabled={create.isPending}>
        추가
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-error">
          {error}
        </p>
      )}
    </form>
  );
}
