import type { RawCase, SourceId } from '../types.ts';
import { collectPtt } from './ptt.ts';
import { collectTasker } from './tasker.ts';

export interface CollectContext {
  keywords: string[];
  /** ISO 時間；比這更早的案件不收 */
  since: string;
  /** 已經判斷過的案件不用再抓全文 */
  needsBody: (id: string) => boolean;
}

export interface CollectResult {
  cases: RawCase[];
  /** 部分請求失敗的說明；有錯誤時這個來源會被標成失敗 */
  errors: string[];
}

export const SOURCES: Record<SourceId, (ctx: CollectContext) => Promise<CollectResult>> = {
  ptt: collectPtt,
  tasker: collectTasker,
};
