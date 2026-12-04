import { describe, expect, it } from 'vitest';
import { isFinal, mergeCases } from '../src/store.ts';
import type { Classification, StoredCase } from '../src/types.ts';

const classification = (method: Classification['method'], tier: Classification['tier'] = 2): Classification => ({
  tier,
  method,
  designFormat: 'unspecified',
  summary: '',
  budget: '',
  timeline: '',
  tags: [],
  reason: '',
});

const stored = (id: string, postedAt: string, overrides: Partial<StoredCase> = {}): StoredCase => ({
  id,
  source: 'ptt',
  sourceId: id,
  url: `https://example.test/${id}`,
  title: id,
  postedAt,
  firstSeenAt: postedAt,
  closed: false,
  classification: classification('ai'),
  ...overrides,
});

const now = new Date('2026-12-04T12:00:00.000Z');

describe('資料合併', () => {
  it('重新判斷的案件保留第一次出現的時間', () => {
    const old = stored('a', '2026-12-01T00:00:00.000Z', {
      firstSeenAt: '2026-12-01T12:00:00.000Z',
      classification: classification('keyword'),
    });
    const update = stored('a', '2026-12-01T00:00:00.000Z', { firstSeenAt: now.toISOString() });
    const [merged] = mergeCases([old], [update], now);
    expect(merged!.firstSeenAt).toBe('2026-12-01T12:00:00.000Z');
    expect(merged!.classification.method).toBe('ai');
  });

  it('刪掉超過 60 天的案件，並依發布時間新到舊排序', () => {
    const result = mergeCases(
      [stored('old', '2026-09-30T00:00:00.000Z'), stored('mid', '2026-11-01T00:00:00.000Z')],
      [stored('new', '2026-12-03T00:00:00.000Z')],
      now,
    );
    expect(result.map((item) => item.id)).toEqual(['new', 'mid']);
  });

  it('只有關鍵字分級的案件之後要重判', () => {
    expect(isFinal(stored('a', '2026-12-01', { classification: classification('keyword') }))).toBe(false);
    expect(isFinal(stored('a', '2026-12-01', { classification: classification('prefilter', 0) }))).toBe(true);
    expect(isFinal(stored('a', '2026-12-01'))).toBe(true);
  });
});
