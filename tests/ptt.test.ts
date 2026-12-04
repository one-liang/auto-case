import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanTitle, isCaseTitle, parseArticle, parseFeed, parseSearch, pttIdToDate } from '../src/sources/ptt.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('PTT CodeJob 解析', () => {
  it('從 Atom feed 取出每篇文章的 ID、網址和標題', () => {
    const items = parseFeed(fixture('ptt-feed.xml'));
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({
      id: 'M.1796000000.A.1AB',
      url: 'https://www.ptt.cc/bbs/CodeJob/M.1796000000.A.1AB.html',
      title: '[發案] 形象官網 Figma 切版',
    });
  });

  it('搜尋結果略過已刪除的文章', () => {
    const items = parseSearch(fixture('ptt-search.html'));
    expect(items.map((item) => item.id)).toEqual(['M.1796000000.A.1AB', 'M.1766992473.A.B4D']);
  });

  it('文章內文去掉標頭、簽名檔、發信站和推文', () => {
    const body = parseArticle(fixture('ptt-article.html'));
    expect(body).toContain('已有 Figma 設計稿共 5 頁');
    expect(body).toContain('時程：兩週內');
    expect(body).not.toContain('作者');
    expect(body).not.toContain('發信站');
    expect(body).not.toContain('已寄信');
  });

  it('用文章 ID 推算發文時間', () => {
    expect(pttIdToDate('M.1796000000.A.1AB')).toBe('2026-11-30T00:53:20.000Z');
  });

  it('只把 [發案] 當成案件', () => {
    expect(isCaseTitle('[發案] 形象官網 Figma 切版')).toBe(true);
    expect(isCaseTitle('[發案]室內設計內部管理')).toBe(true);
    expect(isCaseTitle('[自介] 前端切版接案')).toBe(false);
    expect(isCaseTitle('Re: [發案] 前端工程師')).toBe(false);
    expect(cleanTitle('[發案] 形象官網 Figma 切版')).toBe('形象官網 Figma 切版');
  });
});
