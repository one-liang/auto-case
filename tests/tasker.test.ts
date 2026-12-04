import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseTaskerDate, parseTaskerList } from '../src/sources/tasker.ts';

const html = readFileSync(new URL('./fixtures/tasker-list.html', import.meta.url), 'utf8');

describe('Tasker 出任務解析', () => {
  it('從列表卡片取出標題、日期、預算、地點、說明和分類', () => {
    const [first, second] = parseTaskerList(html);
    expect(first).toMatchObject({
      source: 'tasker',
      sourceId: 'TK26082214PZQS76',
      url: 'https://www.tasker.com.tw/cases/TK26082214PZQS76',
      title: '風格品牌網站前端切版',
      postedAt: '2026-11-24T16:00:00.000Z',
      budget: '$20,000',
      location: '可遠端',
      closed: false,
    });
    expect(first!.body).toContain('Figma 設計稿');
    expect(first!.platformTags).toEqual(['接受 AI 協作', '長期合作', '網頁切版製作', 'RWD響應式網站設計']);

    expect(second).toMatchObject({ sourceId: 'TK26081102SETY33', budget: '預算詳談', location: '台北市' });
  });

  it('不在案件卡片裡的連結不算', () => {
    expect(parseTaskerList(html).map((item) => item.sourceId)).not.toContain('TK00000000NOTCARD');
  });

  it('日期以台灣時間當天 00:00 計算', () => {
    expect(parseTaskerDate('2026/10/12')).toBe('2026-10-11T16:00:00.000Z');
    expect(parseTaskerDate('64人提案中')).toBeUndefined();
  });
});
