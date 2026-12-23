import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // 前端不带任何 Gemini key，员工要用截图导入时在自己浏览器里填
  define: { 'process.env.API_KEY': '""', 'process.env.BUILD_TIME': JSON.stringify(new Date().toISOString()) },
});
