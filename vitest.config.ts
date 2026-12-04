import { defineConfig } from 'vitest/config';

// 獨立於 vite.config.ts（它的 root 是 web/），讓測試從專案根目錄找檔案
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
