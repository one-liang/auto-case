const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** 兩次請求之間至少間隔的毫秒數，避免對來源網站造成負擔。 */
const POLITE_DELAY_MS = 1200;
const TIMEOUT_MS = 20_000;
const RETRIES = 2;

let lastRequestAt = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class HttpError extends Error {
  readonly status: number;
  constructor(url: string, status: number) {
    super(`HTTP ${status}：${url}`);
    this.status = status;
  }
}

export async function fetchText(url: string, headers: Record<string, string> = {}): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    const wait = lastRequestAt + POLITE_DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'zh-TW,zh;q=0.9', ...headers },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new HttpError(url, res.status);
      return await res.text();
    } catch (error) {
      lastError = error;
      // 4xx（除了 429）重試也沒用
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) break;
      if (attempt < RETRIES) await sleep(2000 * (attempt + 1));
    }
  }
  throw lastError;
}
