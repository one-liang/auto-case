const HIDDEN = '［已隱藏］';

const PATTERNS: RegExp[] = [
  // Email
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  // 手機：0912-345-678、+886 912 345 678
  /(?:\+?886[-\s]?|0)9\d{2}[-\s]?\d{3}[-\s]?\d{3}/g,
  // 市話：02-2345-6789、(02)23456789
  /\(?0\d{1,2}\)?[-\s]?\d{3,4}[-\s]?\d{4}/g,
  // LINE ID
  /line\s*(?:id)?\s*[:：]\s*@?[\w.-]+/gi,
];

/** 拿掉 Email、電話、LINE ID 和網址，避免把發案人聯絡方式放上公開頁面。 */
export function redactContacts(text: string): string {
  let out = text.replace(/https?:\/\/\S+/g, '［連結］');
  for (const pattern of PATTERNS) out = out.replace(pattern, HIDDEN);
  return out;
}

export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** 公開頁面用的短摘錄：去掉聯絡方式後取前 maxLength 個字。 */
export function excerpt(text: string, maxLength = 80): string {
  const clean = collapseWhitespace(redactContacts(text));
  return clean.length > maxLength ? `${clean.slice(0, maxLength)}…` : clean;
}

/** 標題或內文顯示案子已經找到人、結案。 */
export function isClosedText(text: string): boolean {
  return /[已己](?:徵到|徵得|找到|結案|截止|額滿)|徵到了|已滿/.test(text);
}

export function includesAny(haystack: string, needles: string[]): string[] {
  const lower = haystack.toLowerCase();
  return needles.filter((needle) => lower.includes(needle.toLowerCase()));
}
