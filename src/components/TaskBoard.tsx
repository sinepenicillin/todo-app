'use client';

import { useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import type { TaskWithContext } from '@/lib/services/tasks';
import type { PlanDTO } from '@/lib/serialize';
import type { TaskStatus } from '@/lib/validation';
import { useSetTaskStatus } from '@/lib/queries';
import { TaskCard } from './TaskCard';
import { STATUS_LABEL, STATUS_ORDER } from './labels';

type Props = {
  tasks: TaskWithContext[];
  plans: PlanDTO[];
};

/** Three status columns. Dragging a card between columns changes its status (M4). */
export function TaskBoard({ tasks, plans }: Props) {
  const setStatus = useSetTaskStatus();
  const [error, setError] = useState<string | null>(null);
  // A 5px movement threshold separates a click (opens nothing, changes nothing) from a drag.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  function handleDragEnd(event: DragEndEvent) {
    const target = event.over?.id as TaskStatus | undefined;
    if (!target) return;
    const task = tasks.find((t) => t.id === String(event.active.id));
    if (!task || task.status === target) return;
    setError(null);
    setStatus.mutate(
      { id: task.id, status: target },
      {
        onError: (err) =>
          setError(`상태 저장에 실패해 원래 위치로 되돌렸습니다. (${err.message})`),
      },
    );
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-3 rounded-xl border border-hairline border-error bg-rausch-tint p-2 text-sm text-error">
          {error}
        </p>
      )}
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="grid gap-4 md:grid-cols-3">
          {STATUS_ORDER.map((status) => (
            <Column key={status} status={status} tasks={tasks.filter((t) => t.status === status)} plans={plans} />
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function Column({ status, tasks, plans }: { status: TaskStatus; tasks: TaskWithContext[]; plans: PlanDTO[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      data-testid={`column-${status}`}
      aria-label={STATUS_LABEL[status]}
      className={`min-h-40 rounded-xl p-2 ${isOver ? 'bg-rausch-tint' : 'bg-surface-soft'}`}
    >
      <h2 className="mb-2 px-1 text-sm font-semibold">
        {STATUS_LABEL[status]} · {tasks.length}
      </h2>
      <ul className="space-y-2">
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} plans={plans} />
        ))}
      </ul>
    </section>
  );
}
