import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// commit ที่ build: Workers Builds ส่งมาใน WORKERS_CI_COMMIT_SHA ถ้าไม่มีอ่านจาก git
function commit(): string {
  const fromCi = process.env.WORKERS_CI_COMMIT_SHA;
  if (fromCi) return fromCi.slice(0, 7);
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().slice(0, 7);
  } catch {
    return 'dev';
  }
}
const APP_COMMIT = commit();
const APP_VERSION = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

export default defineConfig({
  define: {
    __APP_COMMIT__: JSON.stringify(APP_COMMIT),
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    {
      // /version.json ใช้ตรวจว่าเว็บที่ deploy เป็นรุ่นไหน
      name: 'version-file',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION, commit: APP_COMMIT }) });
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'ระบบสรุปเวลาเรียนหลักสูตรครูสมาธิ',
        short_name: 'Samathi Kru',
        description: 'อ่านไฟล์บันทึกเวลาเรียนของแต่ละสาขา สรุปสิทธิสอบและใบขยัน ทำงานในเบราว์เซอร์ทั้งหมด',
        lang: 'th',
        theme_color: '#185c47',
        background_color: '#f6f5f1',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
