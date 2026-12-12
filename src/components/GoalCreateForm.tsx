'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export function GoalCreateForm({ year }: { year: number }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => api('/api/goals', { method: 'POST', body: JSON.stringify({ title, year }) }),
    onSuccess: () => {
      setTitle('');
      setError(null);
    },
    onError: (err) => setError(err.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['goals'] }),
  });

  return (
    <form
      aria-label="1년 목표 추가"
      className="flex flex-wrap items-end gap-2 rounded-xl border border-hairline bg-canvas shadow-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim() === '') {
          setError('목표 이름을 입력하세요.');
          return;
        }
        setError(null);
        create.mutate();
      }}
    >
      <label className="flex-1">
        <span className="block text-sm text-muted">목표 이름 ({year})</span>
        <input className="w-full rounded-xl border border-hairline px-2 py-1" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <button type="submit" className="rounded-xl bg-rausch hover:bg-rausch-active px-3 py-1.5 text-white" disabled={create.isPending}>
        목표 추가
      </button>
      {error && <p role="alert" className="w-full text-sm text-error">{error}</p>}
    </form>
  );
}
