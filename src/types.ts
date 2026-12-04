export type SourceId = 'ptt' | 'tasker';

export const SOURCE_LABELS: Record<SourceId, string> = {
  ptt: 'PTT CodeJob',
  tasker: 'Tasker 出任務',
};

/** 來源解析器產出的原始案件。body 只拿來判斷分級，不會寫進公開資料。 */
export interface RawCase {
  source: SourceId;
  sourceId: string;
  url: string;
  title: string;
  /** ISO 8601 */
  postedAt: string;
  budget?: string;
  location?: string;
  /** 平台本身的分類標籤（例如 Tasker 的「網頁切版製作」） */
  platformTags: string[];
  body?: string;
  /** 標題或狀態顯示已徵到、已結案 */
  closed: boolean;
}

export type DesignFormat =
  | 'figma'
  | 'xd'
  | 'psd'
  | 'sketch'
  | 'image'
  | 'need-design'
  | 'unspecified';

export type Tier = 0 | 1 | 2 | 3;

export interface Classification {
  tier: Tier;
  /** ai：Claude 判斷；keyword：AI 不可用時的關鍵字分級；prefilter：沒通過關鍵字粗篩 */
  method: 'ai' | 'keyword' | 'prefilter';
  designFormat: DesignFormat;
  summary: string;
  budget: string;
  timeline: string;
  tags: string[];
  reason: string;
}

export interface StoredCase {
  id: string;
  source: SourceId;
  sourceId: string;
  url: string;
  title: string;
  postedAt: string;
  firstSeenAt: string;
  budget?: string;
  location?: string;
  closed: boolean;
  classification: Classification;
}

export interface SourceStatus {
  ok: boolean;
  lastRunAt: string;
  lastSuccessAt?: string;
  /** 這次抓到的候選案件數 */
  found: number;
  error?: string;
}

export interface DataFile {
  version: 1;
  /** 最近一次執行的時間；firstSeenAt 等於這個值的案件就是本次新出現的 */
  updatedAt: string;
  sources: Partial<Record<SourceId, SourceStatus>>;
  cases: StoredCase[];
}

export interface KeywordConfig {
  search: string[];
  exclude: string[];
  fallback: {
    figma: string[];
    slicing: string[];
    general: string[];
    capAtOneStar: string[];
  };
}
