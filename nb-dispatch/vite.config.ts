/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // 不开的话，单测里 helper/ 的样式是空的，书签就不是真的那份
  test: { css: true },
  // 前端不带任何 Gemini key，员工要用截图导入时在自己浏览器里填
  define: { 'process.env.API_KEY': '""', 'process.env.BUILD_TIME': JSON.stringify(new Date().toISOString()) },
});
