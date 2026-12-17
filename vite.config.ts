import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const isStandaloneBuild = process.env.VITE_STANDALONE === '1';

export default defineConfig({
  define: {
    __HABITS_STANDALONE__: JSON.stringify(isStandaloneBuild),
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      ...(isStandaloneBuild
        ? [
            {
              find: '@/lib/sync',
              replacement: path.resolve(import.meta.dirname, 'src/lib/sync.standalone.ts'),
            },
          ]
        : []),
      {
        find: '@',
        replacement: path.resolve(import.meta.dirname, 'src'),
      },
    ],
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:1606',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/recharts/') ||
            id.includes('/victory-vendor/') ||
            id.includes('/d3-') ||
            id.includes('/@reduxjs/toolkit/') ||
            id.includes('/redux/') ||
            id.includes('/react-redux/') ||
            id.includes('/immer/') ||
            id.includes('/reselect/') ||
            id.includes('/decimal.js-light/') ||
            id.includes('/es-toolkit/')
          ) {
            return 'vendor-charts';
          }
          if (
            id.includes('/@radix-ui/') ||
            id.includes('/@floating-ui/') ||
            id.includes('/vaul/')
          ) {
            return 'vendor-ui';
          }
          if (id.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/dexie/')) {
            return 'vendor-db';
          }
          return undefined;
        },
      },
    },
  },
});
