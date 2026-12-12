import type { TaskStatus } from '@/lib/validation';

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: '할 일 (todo)',
  doing: '진행 중 (doing)',
  done: '완료 (done)',
};

export const STATUS_ORDER: TaskStatus[] = ['todo', 'doing', 'done'];
