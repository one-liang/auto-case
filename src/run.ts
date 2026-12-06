import { appendFile, readFile } from 'node:fs/promises';
import { ClaudeUnavailableError, createClaudeClassifier } from './classify/claude.ts';
import { keywordClassify, passesPrefilter, prefilterRejected } from './classify/keywords.ts';
import { SOURCES, enabledSources, type SourceConfig } from './sources/index.ts';
import { LOOKBACK_DAYS, caseId, daysAgo, isFinal, loadData, mergeCases, saveData, toStored } from './store.ts';
import {
  SOURCE_LABELS,
  type Classification,
  type DataFile,
  type KeywordConfig,
  type RawCase,
  type SourceId,
  type StoredCase,
} from './types.ts';

const DATA_DIR = process.env.DATA_DIR ?? '.data';
/** 每次最多送幾則給 Claude，避免費用失控 */
const AI_LIMIT = 100;

async function readConfig<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(new URL(`../config/${name}`, import.meta.url), 'utf8')) as T;
}

async function main() {
  const now = new Date();
  const nowIso = now.toISOString();
  const config = await readConfig<KeywordConfig>('keywords.json');
  const enabled = enabledSources(await readConfig<SourceConfig>('sources.json'));
  const data = await loadData(DATA_DIR);
  const existing = new Map(data.cases.map((item) => [item.id, item]));

  // 1. 抓各來源（停用的來源不抓，也不留狀態，頁面就不會一直顯示它失敗）
  const raws: RawCase[] = [];
  const sources: DataFile['sources'] = {};
  const disabled = (Object.keys(SOURCES) as SourceId[]).filter((id) => !enabled.includes(id));
  if (disabled.length > 0) console.log(`略過已停用的來源：${disabled.map((id) => SOURCE_LABELS[id]).join('、')}`);
  for (const id of enabled) {
    const previous = data.sources[id];
    console.log(`▶ 抓取 ${SOURCE_LABELS[id]}…`);
    try {
      const { cases, errors } = await SOURCES[id]({
        keywords: config.search,
        since: daysAgo(now, LOOKBACK_DAYS),
        needsBody: (caseKey) => {
          const stored = existing.get(caseKey);
          return !stored || !isFinal(stored);
        },
      });
      raws.push(...cases);
      const ok = errors.length === 0;
      sources[id] = {
        ok,
        lastRunAt: nowIso,
        lastSuccessAt: ok ? nowIso : previous?.lastSuccessAt,
        found: cases.length,
        error: ok ? undefined : errors.join('；'),
      };
      console.log(`  找到 ${cases.length} 則${ok ? '' : `，部分失敗：${errors.join('；')}`}`);
    } catch (error) {
      sources[id] = { ok: false, lastRunAt: nowIso, lastSuccessAt: previous?.lastSuccessAt, found: 0, error: String(error) };
      console.error(`  失敗：${String(error)}`);
    }
  }

  // 2. 分級
  const classify = createClaudeClassifier();
  if (!classify) console.warn('⚠ 沒有設定 ANTHROPIC_API_KEY，改用關鍵字分級');
  let aiAvailable = classify !== undefined;
  let aiProblem = false;
  let aiCalls = 0;
  const updates: StoredCase[] = [];

  for (const raw of raws) {
    const previous = existing.get(caseId(raw));
    if (raw.closed) {
      // 已徵到的新案子不收；之前收過的標成已結案
      if (previous && !previous.closed) updates.push({ ...previous, closed: true });
      continue;
    }
    if (previous && isFinal(previous)) continue;

    let classification: Classification;
    if (!passesPrefilter(raw, config)) {
      classification = prefilterRejected();
    } else if (classify && aiAvailable && aiCalls < AI_LIMIT) {
      aiCalls++;
      try {
        classification = await classify(raw);
      } catch (error) {
        console.error(`  Claude 判斷「${raw.title}」失敗：${String(error)}`);
        if (error instanceof ClaudeUnavailableError) {
          aiAvailable = false;
          aiProblem = true;
        }
        classification = keywordClassify(raw, config);
      }
    } else {
      classification = keywordClassify(raw, config);
    }
    updates.push(toStored(raw, classification, previous?.firstSeenAt ?? nowIso));
  }

  // 3. 合併、存檔
  const cases = mergeCases(data.cases, updates, now);
  await saveData(DATA_DIR, { version: 1, updatedAt: nowIso, sources, cases });

  const fresh = cases.filter((item) => item.firstSeenAt === nowIso);
  console.log(
    `✔ 完成：新增 ${fresh.length} 則（其中 ${fresh.filter((item) => item.classification.tier > 0).length} 則相關），` +
      `Claude 判斷 ${aiCalls} 則，資料共 ${cases.length} 則，存到 ${DATA_DIR}`,
  );
  for (const item of fresh.filter((c) => c.classification.tier > 0)) {
    console.log(`  ${'★'.repeat(item.classification.tier)} ${item.title}  ${item.url}`);
  }

  const failed = aiProblem || Object.values(sources).some((status) => status && !status.ok);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `failed=${failed}\n`);
  if (failed) console.warn('⚠ 有來源抓取失敗或 Claude 無法使用，詳見上方訊息');
}

await main();
