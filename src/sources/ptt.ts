import * as cheerio from 'cheerio';
import { fetchText } from '../http.ts';
import { isClosedText } from '../text.ts';
import type { RawCase } from '../types.ts';
import type { CollectContext, CollectResult } from './index.ts';

const BOARD = 'CodeJob';
const ORIGIN = 'https://www.ptt.cc';
const HEADERS = { Cookie: 'over18=1' };

export interface PttListing {
  /** 例如 M.1795687882.A.0D7 */
  id: string;
  url: string;
  title: string;
}

const ARTICLE_ID = /(M\.\d+\.A\.[0-9A-F]{3})\.html/;

/** PTT 文章 ID 的第二段就是發文時間（Unix 秒）。 */
export function pttIdToDate(id: string): string {
  const seconds = Number(id.split('.')[1]);
  return new Date(seconds * 1000).toISOString();
}

/** 只收「[發案]」開頭的文章，[自介]、[個人]、Re: 都不算。 */
export function isCaseTitle(title: string): boolean {
  return /^\s*\[發案\]/.test(title);
}

export function cleanTitle(title: string): string {
  return title.replace(/^\s*\[發案\]\s*/, '').trim();
}

function toListing(href: string, title: string): PttListing | undefined {
  const match = ARTICLE_ID.exec(href);
  if (!match) return undefined;
  const id = match[1]!;
  return { id, url: `${ORIGIN}/bbs/${BOARD}/${id}.html`, title: title.trim() };
}

export function parseFeed(xml: string): PttListing[] {
  const $ = cheerio.load(xml, { xml: true });
  return $('entry')
    .map((_, entry) => toListing($(entry).find('link').attr('href') ?? '', $(entry).find('title').text()))
    .get()
    .filter((item): item is PttListing => item !== undefined);
}

export function parseSearch(html: string): PttListing[] {
  const $ = cheerio.load(html);
  return $('.r-ent .title a')
    .map((_, a) => toListing($(a).attr('href') ?? '', $(a).text()))
    .get()
    .filter((item): item is PttListing => item !== undefined);
}

/** 取出文章內文：去掉作者／標題列、簽名檔、發信站資訊和推文。 */
export function parseArticle(html: string): string {
  const $ = cheerio.load(html);
  const main = $('#main-content').clone();
  main.find('.article-metaline, .article-metaline-right, .push, span.f2').remove();
  const text = main.text();
  const signature = text.lastIndexOf('\n--\n');
  return (signature >= 0 ? text.slice(0, signature) : text).trim();
}

export async function collectPtt(ctx: CollectContext): Promise<CollectResult> {
  const errors: string[] = [];
  const listings = new Map<string, PttListing>();

  const add = (items: PttListing[]) => {
    for (const item of items) if (!listings.has(item.id)) listings.set(item.id, item);
  };

  try {
    add(parseFeed(await fetchText(`${ORIGIN}/atom/${BOARD}.xml`, HEADERS)));
  } catch (error) {
    errors.push(`Atom feed：${String(error)}`);
  }
  for (const keyword of ctx.keywords) {
    try {
      const url = `${ORIGIN}/bbs/${BOARD}/search?q=${encodeURIComponent(keyword)}`;
      add(parseSearch(await fetchText(url, HEADERS)));
    } catch (error) {
      errors.push(`搜尋「${keyword}」：${String(error)}`);
    }
  }

  const cases: RawCase[] = [];
  for (const listing of listings.values()) {
    if (!isCaseTitle(listing.title)) continue;
    const postedAt = pttIdToDate(listing.id);
    if (postedAt < ctx.since) continue;

    const raw: RawCase = {
      source: 'ptt',
      sourceId: listing.id,
      url: listing.url,
      title: cleanTitle(listing.title),
      postedAt,
      platformTags: [],
      closed: isClosedText(listing.title),
    };
    if (!raw.closed && ctx.needsBody(`ptt:${listing.id}`)) {
      try {
        raw.body = parseArticle(await fetchText(listing.url, HEADERS));
      } catch (error) {
        errors.push(`文章 ${listing.id}：${String(error)}`);
        continue;
      }
    }
    cases.push(raw);
  }
  return { cases, errors };
}
