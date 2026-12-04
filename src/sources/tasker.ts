import * as cheerio from 'cheerio';
import { fetchText } from '../http.ts';
import { isClosedText } from '../text.ts';
import type { RawCase } from '../types.ts';
import type { CollectContext, CollectResult } from './index.ts';

const ORIGIN = 'https://www.tasker.com.tw';
const CASE_PATH = /^\/cases\/(TK[A-Z0-9]+)$/;
const DATE = /^(\d{4})\/(\d{2})\/(\d{2})$/;
const LOCATION = /^(?:可遠端|.{2,3}[市縣])$/;

/** Tasker 卡片上的日期是台灣時間的日期，轉成當天 00:00（+08:00）。 */
export function parseTaskerDate(text: string): string | undefined {
  const match = DATE.exec(text.trim());
  if (!match) return undefined;
  const [, y, m, d] = match;
  return new Date(`${y}-${m}-${d}T00:00:00+08:00`).toISOString();
}

/** 解析 /cases?keyword=… 的列表頁。列表卡片已經有完整說明，不用再進案件頁。 */
export function parseTaskerList(html: string): RawCase[] {
  const $ = cheerio.load(html);
  const cases: RawCase[] = [];
  $('a[href^="/cases/TK"]').each((_, a) => {
    const href = $(a).attr('href') ?? '';
    const match = CASE_PATH.exec(href);
    const card = $(a).closest('li');
    if (!match || card.length === 0) return;

    const texts = card
      .find('p')
      .map((_, p) => $(p).text().trim())
      .get()
      .filter(Boolean);
    const postedAt = texts.map(parseTaskerDate).find((date) => date !== undefined);
    if (!postedAt) return;

    const budget = texts.find((t) => t.length < 20 && (/^\$[\d,]+/.test(t) || t.includes('預算')));
    const location = texts.find((t) => LOCATION.test(t));
    const body = texts.reduce((longest, t) => (t.length > longest.length ? t : longest), '');
    const platformTags = card
      .find('li')
      .map((_, li) => $(li).text().trim())
      .get()
      .filter(Boolean);
    const title = $(a).text().trim();

    cases.push({
      source: 'tasker',
      sourceId: match[1]!,
      url: `${ORIGIN}${href}`,
      title,
      postedAt,
      budget,
      location,
      platformTags,
      body,
      closed: isClosedText(title),
    });
  });
  return cases;
}

export async function collectTasker(ctx: CollectContext): Promise<CollectResult> {
  const errors: string[] = [];
  const found = new Map<string, RawCase>();
  for (const keyword of ctx.keywords) {
    try {
      const html = await fetchText(`${ORIGIN}/cases?keyword=${encodeURIComponent(keyword)}`);
      for (const item of parseTaskerList(html)) {
        if (item.postedAt >= ctx.since && !found.has(item.sourceId)) found.set(item.sourceId, item);
      }
    } catch (error) {
      errors.push(`搜尋「${keyword}」：${String(error)}`);
    }
  }
  return { cases: [...found.values()], errors };
}
