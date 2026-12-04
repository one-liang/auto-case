import { describe, expect, it } from 'vitest';
import { excerpt, isClosedText, redactContacts } from '../src/text.ts';

describe('聯絡方式遮蔽', () => {
  it('遮掉 Email、手機、市話、LINE ID 和網址', () => {
    const text = '請寄 test@example.com 或撥 0912-345-678、(02)2345-6789，LINE ID: abc_123，參考 https://example.com/a';
    const out = redactContacts(text);
    expect(out).not.toMatch(/example\.com|0912|2345-6789|abc_123/);
    expect(out).toContain('［已隱藏］');
    expect(out).toContain('［連結］');
  });

  it('預算數字不會被當成電話', () => {
    expect(redactContacts('預算 $30,000，約 3-5 萬')).toBe('預算 $30,000，約 3-5 萬');
  });

  it('摘錄會截斷並合併空白', () => {
    expect(excerpt('第一行\n\n第二行   第三行', 6)).toBe('第一行 第二…');
  });
});

describe('已結案判斷', () => {
  it.each(['[已徵到]', '(已徵得)', '己徵得', '（已找到）', '(已結案)'])('「%s」算已結案', (text) => {
    expect(isClosedText(`[發案] 前端工程師 ${text}`)).toBe(true);
  });

  it('一般標題不算', () => {
    expect(isClosedText('[發案] 徵求前端切版')).toBe(false);
  });
});
