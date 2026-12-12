'use client';

import { useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { useMutation } from '@tanstack/react-query';
import type { TaskWithContext } from '@/lib/services/tasks';
import type { PlanDTO } from '@/lib/serialize';
import type { TaskStatus } from '@/lib/validation';
import { api } from '@/lib/api-client';
import { useInvalidateAfterTaskChange, useSetTaskStatus } from '@/lib/queries';
import { STATUS_LABEL, STATUS_ORDER } from './labels';

type Props = {
  task: TaskWithContext;
  plans: PlanDTO[];
};

export function TaskCard({ task, plans }: Props) {
  const [editing, setEditing] = useState(false);
  const setStatus = useSetTaskStatus();
  const invalidate = useInvalidateAfterTaskChange();
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/tasks/${task.id}`, { method: 'DELETE' }),
    onSettled: () => invalidate(),
  });

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    data: { status: task.status },
  });

  const context = task.plan
    ? `${task.plan.title}${task.goal ? ` · ${task.goal.title}` : ''}`
    : '미연결';

  return (
    <li
      ref={setNodeRef}
      data-testid="task-card"
      data-task-title={task.title}
      data-status={task.status}
      className={`rounded-xl border border-hairline bg-canvas shadow-card p-3 shadow-card ${isDragging ? 'opacity-50' : ''}`}
    >
      {/* The whole title area is the drag handle. Controls below stay outside it, so they never start a drag. */}
      <div
        aria-label={`드래그로 이동: ${task.title}`}
        className="flex cursor-grab items-start gap-2"
        {...attributes}
        {...listeners}
      >
        <span aria-hidden="true" className="select-none text-muted-soft">
          ⠿
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{task.title}</p>
          <p className="truncate text-xs text-muted">{context}</p>
          <p className="text-xs text-muted-soft">{task.date}</p>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2 text-sm">
        <label className="sr-only" htmlFor={`status-${task.id}`}>
          상태 변경: {task.title}
        </label>
        <select
          id={`status-${task.id}`}
          className="rounded-xl border border-hairline px-1 py-0.5"
          value={task.status}
          disabled={setStatus.isPending}
          onChange={(e) => setStatus.mutate({ id: task.id, status: e.target.value as TaskStatus })}
        >
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button type="button" className="rounded-xl px-2 py-0.5 text-rausch hover:bg-rausch-tint" onClick={() => setEditing((v) => !v)}>
          {editing ? '닫기' : '편집'}
        </button>
        <button
          type="button"
          className="rounded-xl px-2 py-0.5 text-error hover:bg-rausch-tint"
          onClick={() => remove.mutate()}
          disabled={remove.isPending}
        >
          삭제
        </button>
      </div>

      {editing && <TaskEditor task={task} plans={plans} onDone={() => setEditing(false)} />}
    </li>
  );
}

function TaskEditor({ task, plans, onDone }: { task: TaskWithContext; plans: PlanDTO[]; onDone: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [date, setDate] = useState(task.date);
  const [planId, setPlanId] = useState(task.planId ?? '');
  const [error, setError] = useState<string | null>(null);
  const invalidate = useInvalidateAfterTaskChange();

  const save = useMutation({
    mutationFn: () =>
      api<{ task: TaskWithContext }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, date, planId: planId === '' ? null : planId }),
      }),
    onSuccess: () => {
      onDone();
    },
    onError: (err) => setError(err.message),
    onSettled: () => invalidate(),
  });

  return (
    <form
      className="mt-3 space-y-2 border-t pt-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim() === '') {
          setError('제목을 입력하세요.');
          return;
        }
        setError(null);
        save.mutate();
      }}
    >
      <label className="block">
        <span className="text-muted">제목</span>
        <input className="mt-1 w-full rounded-xl border border-hairline px-2 py-1" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block">
        <span className="text-muted">날짜</span>
        <input type="date" className="mt-1 w-full rounded-xl border border-hairline px-2 py-1" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="block">
        <span className="text-muted">주간 계획</span>
        <select className="mt-1 w-full rounded-xl border border-hairline px-2 py-1" value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">미연결</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} ({p.weekStart})
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert" className="text-error">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="rounded-xl bg-rausch hover:bg-rausch-active px-3 py-1 text-white" disabled={save.isPending}>
          저장
        </button>
        <button type="button" className="rounded-xl border border-hairline px-3 py-1" onClick={onDone}>
          취소
        </button>
      </div>
    </form>
  );
}
