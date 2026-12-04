import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Classification, DataFile, RawCase, StoredCase } from './types.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** 資料保留天數 */
export const RETENTION_DAYS = 60;
/** 每次執行往回找多少天內的案件（第一次執行就等於回補 30 天） */
export const LOOKBACK_DAYS = 30;

export const DATA_FILE = 'cases.json';

export function daysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * DAY_MS).toISOString();
}

export function emptyData(): DataFile {
  return { version: 1, updatedAt: '', sources: {}, cases: [] };
}

export async function loadData(dir: string): Promise<DataFile> {
  try {
    return JSON.parse(await readFile(join(dir, DATA_FILE), 'utf8')) as DataFile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyData();
    throw error;
  }
}

export async function saveData(dir: string, data: DataFile): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, DATA_FILE), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export const caseId = (raw: Pick<RawCase, 'source' | 'sourceId'>) => `${raw.source}:${raw.sourceId}`;

/** AI 判斷過、或粗篩就排除的案件不用再判斷；只有關鍵字分級的會在下次 AI 可用時重判。 */
export function isFinal(stored: StoredCase): boolean {
  return stored.classification.method !== 'keyword';
}

export function toStored(raw: RawCase, classification: Classification, firstSeenAt: string): StoredCase {
  return {
    id: caseId(raw),
    source: raw.source,
    sourceId: raw.sourceId,
    url: raw.url,
    title: raw.title,
    postedAt: raw.postedAt,
    firstSeenAt,
    budget: raw.budget,
    location: raw.location,
    closed: raw.closed,
    classification,
  };
}

/** 用這次的結果覆蓋舊資料，刪掉超過保留天數的案件，依發布時間新到舊排序。 */
export function mergeCases(existing: StoredCase[], updates: StoredCase[], now: Date): StoredCase[] {
  const byId = new Map(existing.map((item) => [item.id, item]));
  for (const update of updates) {
    const previous = byId.get(update.id);
    byId.set(update.id, previous ? { ...update, firstSeenAt: previous.firstSeenAt } : update);
  }
  const cutoff = daysAgo(now, RETENTION_DAYS);
  return [...byId.values()]
    .filter((item) => item.postedAt >= cutoff)
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}
