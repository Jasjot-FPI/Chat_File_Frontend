import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createUuid, formatBytes, formatDate, formatDay, formatTime, isSameDay } from '../../../utils/format';

const local = (day: number, hour = 12) => new Date(2026, 0, day, hour, 5).toISOString();

describe('dates', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 0, 15, 12) }); });
  afterEach(() => { vi.useRealTimers(); });

  test('formatDate and formatTime show the local date and time', () => {
    expect(formatDate(local(3))).toMatch(/2026/);
    expect(formatDate(local(3))).toMatch(/3/);
    expect(formatTime(local(3))).toMatch(/12.05/);
  });
  test('isSameDay compares calendar days, not 24 hour periods', () => {
    expect(isSameDay(local(3, 0), local(3, 23))).toBe(true);
    expect(isSameDay(local(3, 23), local(4, 0))).toBe(false);
  });
  test('formatDay names today and yesterday', () => {
    expect(formatDay(local(15, 0))).toBe('Today');
    expect(formatDay(local(14, 23))).toBe('Yesterday');
    expect(formatDay(local(13))).toBe(formatDate(local(13)));
  });
});

test.each([[0, '0 B'], [1023, '1023 B'], [1024, '1.0 KB'], [1536, '1.5 KB'], [1024 ** 2, '1.0 MB'], [5.25 * 1024 ** 2, '5.3 MB']])(
  'formatBytes(%d) is %s', (bytes, expected) => { expect(formatBytes(bytes)).toBe(expected); },
);

describe('createUuid', () => {
  test('returns a version 4 UUID', () => {
    expect(createUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  test('conflict: ids do not repeat', () => {
    expect(new Set(Array.from({ length: 1000 }, createUuid)).size).toBe(1000);
  });
});
