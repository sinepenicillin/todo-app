import { describe, expect, it } from 'vitest';
import { computeWeeklyProgress } from '@/lib/progress';

describe('computeWeeklyProgress', () => {
  it('returns 0% when there are no linked tasks (0 tasks)', () => {
    expect(computeWeeklyProgress([])).toEqual({ total: 0, done: 0, percent: 0 });
  });

  it('returns 100% when every linked task is done', () => {
    const tasks = [
      { planId: 'p1', status: 'done' as const },
      { planId: 'p1', status: 'done' as const },
    ];
    expect(computeWeeklyProgress(tasks)).toEqual({ total: 2, done: 2, percent: 100 });
  });

  it('rounds 1 of 3 done to 33%', () => {
    const tasks = [
      { planId: 'p1', status: 'done' as const },
      { planId: 'p1', status: 'todo' as const },
      { planId: 'p1', status: 'doing' as const },
    ];
    expect(computeWeeklyProgress(tasks)).toEqual({ total: 3, done: 1, percent: 33 });
  });

  it('rounds 2 of 3 done to 67%', () => {
    const tasks = [
      { planId: 'p1', status: 'done' as const },
      { planId: 'p1', status: 'done' as const },
      { planId: 'p1', status: 'todo' as const },
    ];
    expect(computeWeeklyProgress(tasks)).toEqual({ total: 3, done: 2, percent: 67 });
  });

  it('excludes unlinked tasks from both numerator and denominator (AC-10)', () => {
    const tasks = [
      { planId: 'p1', status: 'done' as const },
      { planId: null, status: 'done' as const },
      { planId: null, status: 'todo' as const },
      { planId: undefined, status: 'todo' as const },
    ];
    expect(computeWeeklyProgress(tasks)).toEqual({ total: 1, done: 1, percent: 100 });
  });

  it('returns 0% when only unlinked tasks exist', () => {
    const tasks = [{ planId: null, status: 'done' as const }];
    expect(computeWeeklyProgress(tasks)).toEqual({ total: 0, done: 0, percent: 0 });
  });

  it('does not count doing tasks as done', () => {
    const tasks = [{ planId: 'p1', status: 'doing' as const }];
    expect(computeWeeklyProgress(tasks)).toEqual({ total: 1, done: 0, percent: 0 });
  });
});
