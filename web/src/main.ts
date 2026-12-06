import './style.css';
import {
  SOURCE_LABELS,
  type DataFile,
  type DesignFormat,
  type SourceId,
  type StoredCase,
  type Tier,
} from '../../src/types.ts';

type Mark = 'interested' | 'applied' | 'skipped';
type StatusFilter = 'active' | Mark;
interface Filters {
  tiers: Tier[];
  sources: SourceId[];
  status: StatusFilter;
  range: 14 | 60;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MARKS_KEY = 'auto-case:marks';
const FILTERS_KEY = 'auto-case:filters';
const SOURCE_IDS = Object.keys(SOURCE_LABELS) as SourceId[];
const DEFAULT_FILTERS: Filters = { tiers: [3, 2, 1], sources: SOURCE_IDS, status: 'active', range: 14 };

const TIER_CHIPS: { tier: Tier; label: string }[] = [
  { tier: 3, label: '★★★' },
  { tier: 2, label: '★★' },
  { tier: 1, label: '★' },
  { tier: 0, label: '已排除' },
];
const DESIGN_LABELS: Partial<Record<DesignFormat, string>> = {
  figma: 'Figma 設計稿',
  xd: 'XD 設計稿',
  psd: 'PSD 設計稿',
  sketch: 'Sketch 設計稿',
  image: '圖片設計稿',
  'need-design': '需自行設計',
};
const MARK_LABELS: Record<Mark, string> = { interested: '有興趣', applied: '已應徵', skipped: '略過' };

const dateFormat = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function readStorage<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? { ...fallback, ...JSON.parse(value) } : fallback;
  } catch {
    return fallback;
  }
}

let filters = readStorage<Filters>(FILTERS_KEY, DEFAULT_FILTERS);
let marks = readStorage<Record<string, Mark>>(MARKS_KEY, {});
let data: DataFile | undefined;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  for (const child of children) if (child) el.append(child);
  return el;
}

function saveFilters(next: Partial<Filters>) {
  filters = { ...filters, ...next };
  localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
  render();
}

function toggleMark(id: string, mark: Mark) {
  const next = { ...marks };
  if (next[id] === mark) delete next[id];
  else next[id] = mark;
  marks = next;
  localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  render();
}

function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** 已徵到的案子只有在你標過「有興趣／已應徵」時才顯示 */
function isVisible(item: StoredCase): boolean {
  const mark = marks[item.id];
  return !item.closed || mark === 'interested' || mark === 'applied';
}

function matchesStatus(item: StoredCase): boolean {
  const mark = marks[item.id];
  return filters.status === 'active' ? mark !== 'skipped' : mark === filters.status;
}

function renderHeader(current: DataFile) {
  $('updated').textContent = current.updatedAt
    ? `最後更新：${dateTimeFormat.format(new Date(current.updatedAt))}`
    : '還沒有資料，第一次排程執行後就會出現';

  // 只列這次有跑的來源；停用的來源不會有狀態
  $('sources').replaceChildren(
    ...SOURCE_IDS.flatMap((id) => {
      const status = current.sources[id];
      if (!status) return [];
      const text = status.ok
        ? `${SOURCE_LABELS[id]} · 找到 ${status.found} 則`
        : `${SOURCE_LABELS[id]} · 抓取失敗${
            status.lastSuccessAt ? `（最後成功 ${dateTimeFormat.format(new Date(status.lastSuccessAt))}）` : ''
          }`;
      const li = h('li', { className: `source ${status.ok ? 'is-ok' : 'is-error'}`, textContent: text });
      if (status.error) li.title = status.error;
      return [li];
    }),
  );
}

/** 篩選列的來源：這次有跑的，加上停用前留下案件的 */
function filterSources(current: DataFile): SourceId[] {
  return SOURCE_IDS.filter((id) => current.sources[id] || current.cases.some((item) => item.source === id));
}

function renderFilters(
  sourceIds: SourceId[],
  tierCounts: Map<Tier, number>,
  sourceCounts: Map<SourceId, number>,
) {
  $('tier-filter').replaceChildren(
    ...TIER_CHIPS.map(({ tier, label }) => {
      const button = h(
        'button',
        { type: 'button', className: `chip chip-tier-${tier}` },
        label,
        h('span', { className: 'chip-count', textContent: String(tierCounts.get(tier) ?? 0) }),
      );
      button.setAttribute('aria-pressed', String(filters.tiers.includes(tier)));
      button.addEventListener('click', () => saveFilters({ tiers: toggleIn(filters.tiers, tier) }));
      return button;
    }),
  );

  $('source-filter').replaceChildren(
    ...sourceIds.map((id) => {
      const button = h(
        'button',
        { type: 'button', className: 'chip' },
        SOURCE_LABELS[id],
        h('span', { className: 'chip-count', textContent: String(sourceCounts.get(id) ?? 0) }),
      );
      button.setAttribute('aria-pressed', String(filters.sources.includes(id)));
      button.addEventListener('click', () => saveFilters({ sources: toggleIn(filters.sources, id) }));
      return button;
    }),
  );

  $<HTMLSelectElement>('status-filter').value = filters.status;
  for (const button of $('range-filter').querySelectorAll<HTMLButtonElement>('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.range) === filters.range));
  }
}

function renderCase(item: StoredCase, isNew: boolean): HTMLLIElement {
  const { classification: result } = item;
  const mark = marks[item.id];
  const budget = result.budget || item.budget;
  const designLabel = DESIGN_LABELS[result.designFormat];
  const tags = [...new Set([...(designLabel ? [designLabel] : []), ...result.tags])].filter(
    (tag) => !(designLabel === 'Figma 設計稿' && tag.toLowerCase() === 'figma'),
  );
  const meta = [
    SOURCE_LABELS[item.source],
    `${dateFormat.format(new Date(item.postedAt))} 發布`,
    budget,
    item.location,
  ].filter(Boolean);

  const tier = h('div', { className: 'case-tier', textContent: result.tier > 0 ? '★'.repeat(result.tier) : '—' });
  tier.setAttribute('aria-label', result.tier > 0 ? `${result.tier} 星` : '已排除');

  const link = h('a', { textContent: item.title, target: '_blank', rel: 'noopener noreferrer' });
  if (/^https:\/\//.test(item.url)) link.href = item.url;

  const actions = h(
    'div',
    { className: 'case-actions' },
    ...(Object.keys(MARK_LABELS) as Mark[]).map((value) => {
      const button = h('button', { type: 'button', className: `mark mark-${value}`, textContent: MARK_LABELS[value] });
      button.setAttribute('aria-pressed', String(mark === value));
      button.addEventListener('click', () => toggleMark(item.id, value));
      return button;
    }),
  );

  const badges = [
    isNew && h('span', { className: 'badge badge-new', textContent: 'NEW' }),
    item.closed && h('span', { className: 'badge badge-closed', textContent: '已徵到' }),
    result.method === 'keyword' && h('span', { className: 'badge badge-keyword', textContent: '未經 AI 判斷' }),
  ].filter(Boolean) as HTMLElement[];

  return h(
    'li',
    {
      className: [
        'case',
        `tier-${result.tier}`,
        mark === 'skipped' && 'is-skipped',
        item.closed && 'is-closed',
      ]
        .filter(Boolean)
        .join(' '),
    },
    tier,
    h(
      'div',
      { className: 'case-body' },
      badges.length > 0 && h('div', { className: 'case-badges' }, ...badges),
      h('h2', { className: 'case-title' }, link),
      h('p', { className: 'case-meta', textContent: meta.join(' · ') }),
      result.summary && h('p', { className: 'case-summary', textContent: result.summary }),
      result.tier === 0 && result.reason && h('p', { className: 'case-reason', textContent: `排除原因：${result.reason}` }),
      tags.length > 0 &&
        h('ul', { className: 'case-tags' }, ...tags.map((tag) => h('li', { className: 'tag', textContent: tag }))),
      actions,
    ),
  );
}

function render() {
  if (!data) return;
  const current = data;
  const cutoff = (current.updatedAt ? Date.parse(current.updatedAt) : Date.now()) - filters.range * DAY_MS;
  const inScope = current.cases.filter(
    (item) => Date.parse(item.postedAt) >= cutoff && isVisible(item) && matchesStatus(item),
  );

  const sourceCounts = new Map<SourceId, number>();
  for (const item of inScope) {
    if (filters.tiers.includes(item.classification.tier)) {
      sourceCounts.set(item.source, (sourceCounts.get(item.source) ?? 0) + 1);
    }
  }
  const bySource = inScope.filter((item) => filters.sources.includes(item.source));
  const tierCounts = new Map<Tier, number>();
  for (const item of bySource) {
    tierCounts.set(item.classification.tier, (tierCounts.get(item.classification.tier) ?? 0) + 1);
  }

  const list = bySource
    .filter((item) => filters.tiers.includes(item.classification.tier))
    .sort((a, b) => b.classification.tier - a.classification.tier || b.postedAt.localeCompare(a.postedAt));

  renderHeader(current);
  renderFilters(filterSources(current), tierCounts, sourceCounts);

  const newCount = list.filter((item) => item.firstSeenAt === current.updatedAt).length;
  $('count').textContent = list.length > 0 ? `共 ${list.length} 則${newCount > 0 ? `，其中 ${newCount} 則是今天新出現的` : ''}` : '';
  $('cases').replaceChildren(...list.map((item) => renderCase(item, item.firstSeenAt === current.updatedAt)));
  $('empty').hidden = list.length > 0;
}

$<HTMLSelectElement>('status-filter').addEventListener('change', (event) => {
  saveFilters({ status: (event.target as HTMLSelectElement).value as StatusFilter });
});
for (const button of $('range-filter').querySelectorAll<HTMLButtonElement>('button')) {
  button.addEventListener('click', () => saveFilters({ range: Number(button.dataset.range) as Filters['range'] }));
}

try {
  const res = await fetch(`${import.meta.env.BASE_URL}cases.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  data = (await res.json()) as DataFile;
  render();
} catch (error) {
  $('updated').textContent = `資料載入失敗：${String(error)}`;
}
