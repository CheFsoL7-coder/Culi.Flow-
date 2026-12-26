import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build:preview` makes one self-contained page for trying the app without installing it.
const preview = process.env.VITE_PREVIEW === '1';

export default defineConfig({
  base: './',
  build: { outDir: preview ? 'dist-preview' : 'dist' },
  test: { include: ['tests/**/*.test.ts'] },
  plugins: [
    react(),
    ...(preview ? [viteSingleFile()] : [VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Culi.Flow', short_name: 'Culi.Flow',
        description: 'Log the shift once. Build every report from it.',
        theme_color: '#13191b', background_color: '#13191b', display: 'standalone', scope: './', start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png}'] },
    })]),
  ],
});
