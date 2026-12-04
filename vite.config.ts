import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  // GitHub Pages 網址是 https://one-liang.github.io/auto-case/
  base: '/auto-case/',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
