import { afterEach, describe, expect, it } from 'vitest';
import { isIsoDate, isMonday, isNonBlank } from '@/lib/validation';
import { mondayOf, addDays, toIsoDate, parseIsoDate } from '@/lib/dates';
import { getMongoUri } from '@/db/mongoose';
import { goalCreateSchema, planCreateSchema, taskCreateSchema, statusUpdateSchema } from '@/lib/schemas';

describe('date validation', () => {
  it('accepts a real YYYY-MM-DD date', () => {
    expect(isIsoDate('2026-12-14')).toBe(true);
  });

  it('rejects malformed or impossible dates', () => {
    expect(isIsoDate('2026-12-1')).toBe(false);
    expect(isIsoDate('2026/12/14')).toBe(false);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });

  it('accepts only Mondays for weekStart (AC-12 boundary)', () => {
    // 2026-12-14 is a Monday; 2026-12-13 is a Sunday; 2026-12-15 is a Tuesday.
    expect(isMonday('2026-12-14')).toBe(true);
    expect(isMonday('2026-12-13')).toBe(false);
    expect(isMonday('2026-12-15')).toBe(false);
    expect(isMonday('not-a-date')).toBe(false);
  });
});

describe('title checks', () => {
  it('treats whitespace-only titles as blank', () => {
    expect(isNonBlank('   ')).toBe(false);
    expect(isNonBlank('  a  ')).toBe(true);
  });
});

describe('zod input schemas', () => {
  it('rejects a blank task title (AC-1)', () => {
    const result = taskCreateSchema.safeParse({ title: '   ', date: '2026-12-14' });
    expect(result.success).toBe(false);
  });

  it('rejects a non-Monday weekStart (AC-12)', () => {
    const result = planCreateSchema.safeParse({ title: 'Plan', weekStart: '2026-12-13' });
    expect(result.success).toBe(false);
  });

  it('trims titles on valid input', () => {
    const result = goalCreateSchema.parse({ title: '  Run  ', year: 2026 });
    expect(result.title).toBe('Run');
  });

  it('rejects status values outside the three columns', () => {
    expect(statusUpdateSchema.safeParse({ status: 'archived' }).success).toBe(false);
    expect(statusUpdateSchema.safeParse({ status: 'done' }).success).toBe(true);
  });

  it('rejects a task create body with a client-supplied status (new tasks are always todo)', () => {
    const result = taskCreateSchema.safeParse({ title: 'x', date: '2026-12-14', status: 'done' });
    expect(result.success).toBe(false);
  });
});

describe('local date helpers', () => {
  it('maps any day of the week to the Monday that starts it', () => {
    expect(mondayOf('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(mondayOf('2026-12-20')).toBe('2026-12-14'); // Sunday belongs to the Monday before
    expect(mondayOf('2026-12-16')).toBe('2026-12-14'); // Wednesday
  });

  it('round-trips dates without timezone drift', () => {
    expect(toIsoDate(parseIsoDate('2026-01-01'))).toBe('2026-01-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('MONGODB_URI handling (US-001)', () => {
  const original = process.env.MONGODB_URI;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = original;
    }
  });

  it('throws a clear error when MONGODB_URI is missing', () => {
    delete process.env.MONGODB_URI;
    expect(() => getMongoUri()).toThrow(/MONGODB_URI is not set/);
  });

  it('throws when MONGODB_URI is blank', () => {
    process.env.MONGODB_URI = '   ';
    expect(() => getMongoUri()).toThrow(/MONGODB_URI is not set/);
  });
});
