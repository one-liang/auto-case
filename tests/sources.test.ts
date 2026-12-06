import { describe, expect, it } from 'vitest';
import sourceConfig from '../config/sources.json' with { type: 'json' };
import { enabledSources } from '../src/sources/index.ts';

describe('enabledSources', () => {
  it('設成 false 的來源不抓', () => {
    expect(enabledSources({ ptt: false, tasker: true })).toEqual(['tasker']);
  });

  it('沒寫到的來源預設啟用', () => {
    expect(enabledSources({})).toEqual(['ptt', 'tasker']);
  });

  it('目前的設定：PTT 停用（GitHub Actions 的 IP 被擋）', () => {
    expect(enabledSources(sourceConfig)).toEqual(['tasker']);
  });
});
