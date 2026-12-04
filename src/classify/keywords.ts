import { excerpt, includesAny } from '../text.ts';
import type { Classification, DesignFormat, KeywordConfig, RawCase, Tier } from '../types.ts';

export function caseText(raw: RawCase): string {
  return [raw.title, raw.platformTags.join(' '), raw.body ?? ''].join('\n');
}

/** 粗篩：至少出現一個前端相關字，而且沒有排除字，才值得交給 Claude 判斷。 */
export function passesPrefilter(raw: RawCase, config: KeywordConfig): boolean {
  const text = caseText(raw);
  if (includesAny(text, config.exclude).length > 0) return false;
  const { figma, slicing, general } = config.fallback;
  return includesAny(text, [...config.search, ...figma, ...slicing, ...general]).length > 0;
}

export function prefilterRejected(): Classification {
  return {
    tier: 0,
    method: 'prefilter',
    designFormat: 'unspecified',
    summary: '',
    budget: '',
    timeline: '',
    tags: [],
    reason: '沒有出現前端相關關鍵字',
  };
}

const DESIGN_KEYWORDS: [DesignFormat, string[]][] = [
  ['figma', ['figma']],
  ['xd', ['adobe xd', ' xd ', 'xd檔', 'xd 檔']],
  ['psd', ['psd', 'photoshop']],
  ['sketch', ['sketch']],
];

/** 沒有 Claude 可用時的分級。比 AI 粗糙，所以卡片上會標「未經 AI 判斷」。 */
export function keywordClassify(raw: RawCase, config: KeywordConfig): Classification {
  const text = caseText(raw);
  const { figma, slicing, general, capAtOneStar } = config.fallback;
  const hasFigma = includesAny(text, figma).length > 0;
  const slicingHits = includesAny(text, slicing);
  const generalHits = includesAny(text, general);
  const capHits = includesAny(text, capAtOneStar);

  let tier: Tier = 0;
  if (hasFigma && slicingHits.length > 0) tier = 3;
  else if (slicingHits.length > 0) tier = 2;
  else if (hasFigma || generalHits.length > 0) tier = 1;
  if (capHits.length > 0 && tier > 1) tier = 1;

  const lower = ` ${text.toLowerCase()} `;
  const designFormat =
    DESIGN_KEYWORDS.find(([, words]) => words.some((word) => lower.includes(word)))?.[0] ?? 'unspecified';

  const tags = [...new Set([...(hasFigma ? ['Figma'] : []), ...slicingHits, ...capHits])].slice(0, 5);

  return {
    tier,
    method: 'keyword',
    designFormat,
    summary: excerpt(raw.body ?? raw.title),
    budget: raw.budget ?? '',
    timeline: '',
    tags,
    reason: tier === 0 ? '關鍵字分級：沒有切版相關字' : '關鍵字分級',
  };
}
