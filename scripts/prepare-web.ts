// 把抓取結果複製到頁面的 public 資料夾，讓 Vite 開發伺服器和 build 都讀得到。
import { mkdir, writeFile } from 'node:fs/promises';
import { DATA_FILE, emptyData, loadData } from '../src/store.ts';

const dataDir = process.env.DATA_DIR ?? '.data';
const target = new URL('../web/public/', import.meta.url);

const data = await loadData(dataDir);
await mkdir(target, { recursive: true });
await writeFile(new URL(DATA_FILE, target), JSON.stringify(data.updatedAt ? data : emptyData()), 'utf8');
console.log(`已準備頁面資料：${data.cases.length} 則案件（來源 ${dataDir}）`);
