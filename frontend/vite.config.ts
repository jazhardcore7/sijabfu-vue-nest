import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // One origin for the browser: /api goes to NestJS
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
  test: { environment: 'jsdom' },
});
