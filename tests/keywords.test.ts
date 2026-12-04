import { describe, expect, it } from 'vitest';
import config from '../config/keywords.json' with { type: 'json' };
import { keywordClassify, passesPrefilter } from '../src/classify/keywords.ts';
import type { KeywordConfig, RawCase } from '../src/types.ts';

const keywords = config as KeywordConfig;

const raw = (title: string, body = '', platformTags: string[] = []): RawCase => ({
  source: 'ptt',
  sourceId: 'M.1.A.000',
  url: 'https://www.ptt.cc/',
  title,
  postedAt: '2026-12-01T00:00:00.000Z',
  platformTags,
  body,
  closed: false,
});

describe('關鍵字粗篩', () => {
  it('出現前端相關字才通過', () => {
    expect(passesPrefilter(raw('形象官網', '需要 RWD 切版'), keywords)).toBe(true);
    expect(passesPrefilter(raw('Power BI 外包案', '報表製作'), keywords)).toBe(false);
  });

  it('平台分類也算進去', () => {
    expect(passesPrefilter(raw('一頁式需求', '', ['網頁切版製作']), keywords)).toBe(true);
  });

  it('命中排除字就不通過', () => {
    const withExclude: KeywordConfig = { ...keywords, exclude: ['家教'] };
    expect(passesPrefilter(raw('前端家教', 'Vue 教學'), withExclude)).toBe(false);
  });
});

describe('關鍵字分級（AI 不可用時）', () => {
  it('Figma 加切版是三星', () => {
    const result = keywordClassify(raw('官網切版', '已有 Figma 設計稿'), keywords);
    expect(result).toMatchObject({ tier: 3, method: 'keyword', designFormat: 'figma' });
    expect(result.tags).toContain('Figma');
  });

  it('只有切版相關字是兩星', () => {
    expect(keywordClassify(raw('Landing Page', 'RWD 實作'), keywords).tier).toBe(2);
  });

  it('只寫網站製作是一星', () => {
    expect(keywordClassify(raw('公司網站製作', '想做一個網站'), keywords).tier).toBe(1);
  });

  it('WordPress 或要自己設計的案子最多一星', () => {
    expect(keywordClassify(raw('WordPress 切版', 'Figma 設計稿'), keywords).tier).toBe(1);
    expect(keywordClassify(raw('官網設計+切版', 'RWD'), keywords).tier).toBe(1);
  });

  it('摘要遮掉聯絡方式', () => {
    const result = keywordClassify(raw('切版', 'RWD 切版，聯絡 test@example.com'), keywords);
    expect(result.summary).not.toContain('example.com');
  });
});
