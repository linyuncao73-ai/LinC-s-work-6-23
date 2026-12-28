/// <reference types="vitest/config" />
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { BOOKMARK_FILES, bookmarkSource } from './helper/compose';

/** 书签在打包时拼好、去掉空格和注释。只去空格，不改名字，出了错还看得懂 */
const bookmark = (): Plugin => ({
  name: 'nb-bookmark',
  resolveId: id => (id === 'virtual:nb-bookmark' ? '\0nb-bookmark' : null),
  async load(id) {
    if (id !== '\0nb-bookmark') return null;
    BOOKMARK_FILES.forEach(f => this.addWatchFile(f));
    const tight = async (trial: boolean) => JSON.stringify((await transformWithEsbuild(bookmarkSource(trial), 'bookmark.js', { minifyWhitespace: true, charset: 'utf8', target: 'esnext', legalComments: 'none', sourcemap: false })).code.trim());
    return `export const normal = ${await tight(false)}, trial = ${await tight(true)};`;
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), bookmark()],
  // 不开的话，单测里 helper/ 的样式是空的，书签就不是真的那份
  test: { css: true },
  // 前端不带任何 Gemini key，员工要用截图导入时在自己浏览器里填
  define: { 'process.env.API_KEY': '""', 'process.env.BUILD_TIME': JSON.stringify(new Date().toISOString()) },
});
