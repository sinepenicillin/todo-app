'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GoalDTO, PlanDTO } from '@/lib/serialize';
import type { TaskWithContext } from '@/lib/services/tasks';
import type { Progress } from '@/lib/progress';
import type { TaskStatus } from '@/lib/validation';
import { api, query } from '@/lib/api-client';

type TaskFilter = { date?: string; planId?: string; unlinked?: boolean };
type TaskList = { tasks: TaskWithContext[] };

export function useGoals(year?: number) {
  return useQuery({
    queryKey: ['goals', year ?? 'all'],
    queryFn: () => api<{ goals: GoalDTO[] }>(`/api/goals${query({ year: year === undefined ? undefined : String(year) })}`),
  });
}

export function usePlans(filter: { weekStart?: string; goalId?: string } = {}) {
  return useQuery({
    queryKey: ['plans', filter],
    queryFn: () => api<{ plans: PlanDTO[] }>(`/api/plans${query(filter)}`),
  });
}

export function useTasks(filter: TaskFilter) {
  return useQuery({
    queryKey: ['tasks', filter],
    queryFn: () => api<TaskList>(`/api/tasks${query(filter)}`),
  });
}

export function usePlanProgress(planId: string) {
  return useQuery({
    queryKey: ['progress', 'plan', planId],
    queryFn: () => api<{ progress: Progress }>(`/api/plans/${planId}/progress`),
  });
}

export function useGoalProgress(goalId: string) {
  return useQuery({
    queryKey: ['progress', 'goal', goalId],
    queryFn: () => api<{ progress: Progress }>(`/api/goals/${goalId}/progress`),
  });
}

/** Invalidate everything a task change can affect: task lists and every progress figure. */
export function useInvalidateAfterTaskChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['progress'] }),
    ]);
}

/**
 * Status change with optimistic update (M4).
 * - onMutate moves the card immediately in every cached task list.
 * - onError restores the snapshot, so the card returns to its original column (AC-7).
 * - onSettled refetches lists and progress, so weekly progress updates without a reload (AC-8).
 */
export function useSetTaskStatus() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAfterTaskChange();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      api<{ task: TaskWithContext }>(`/api/tasks/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] });
      const snapshots = queryClient.getQueriesData<TaskList>({ queryKey: ['tasks'] });
      queryClient.setQueriesData<TaskList>({ queryKey: ['tasks'] }, (old) =>
        old ? { tasks: old.tasks.map((t) => (t.id === id ? { ...t, status } : t)) } : old,
      );
      return { snapshots };
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.snapshots ?? []) {
        queryClient.setQueryData(key, data);
      }
    },
    onSettled: () => invalidate(),
  });
}
