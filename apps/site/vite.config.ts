import tailwindcss from '@tailwindcss/vite';
import {tanstackStart} from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import fs from 'fs';
import {nitro} from 'nitro/vite';
import path from 'path';
import {defineConfig} from 'vite';
import viteTsConfigPaths from 'vite-tsconfig-paths';

const siteHost = process.env.APP_URL || 'https://scace.io';

export default defineConfig({
  plugins: [
    viteTsConfigPaths({
      projects: ['./tsconfig.json'],
    }),
    tailwindcss(),
    tanstackStart({
      sitemap: {
        enabled: true,
        host: siteHost,
        outputPath: 'sitemap.xml',
      },
      pages: [
        {path: '/', sitemap: {priority: 1.0, changefreq: 'weekly'}},
        {path: '/solutions', sitemap: {priority: 0.9, changefreq: 'weekly'}},
        {path: '/integrations', sitemap: {priority: 0.85, changefreq: 'weekly'}},
        {path: '/pricing', sitemap: {priority: 0.9, changefreq: 'weekly'}},
        {path: '/blogs', sitemap: {priority: 0.85, changefreq: 'weekly'}},
        {
          path: '/blogs/eliminating-end-of-day-mpesa-etims-reconciliation-gaps',
          sitemap: {priority: 0.75, changefreq: 'monthly'},
        },
        {
          path: '/blogs/zero-variance-inter-branch-stock-transfers-nairobi-mombasa',
          sitemap: {priority: 0.75, changefreq: 'monthly'},
        },
        {
          path: '/blogs/automating-bakery-raw-material-deduction-with-multi-level-boms',
          sitemap: {priority: 0.75, changefreq: 'monthly'},
        },
        {
          path: '/blogs/mobile-first-shift-handoffs-and-biometric-clock-ins-on-android',
          sitemap: {priority: 0.75, changefreq: 'monthly'},
        },
        {path: '/demo', sitemap: {priority: 0.85, changefreq: 'monthly'}},
        {path: '/erp', sitemap: {priority: 0.7, changefreq: 'weekly'}},
        {path: '/pos', sitemap: {priority: 0.7, changefreq: 'weekly'}},
        {path: '/production', sitemap: {priority: 0.7, changefreq: 'weekly'}},
        {path: '/workforce', sitemap: {priority: 0.7, changefreq: 'weekly'}},
        {path: '/login', sitemap: {exclude: true}},
        {path: '/signup', sitemap: {exclude: true}},
        {path: '/studio', sitemap: {exclude: true}},
      ],
    }),
    nitro(),
    viteReact(),
    {
      name: 'copy-unbundled-src-assets',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) {
          return;
        }
        const srcAssets = path.resolve(__dirname, 'src/assets');
        if (!fs.existsSync(srcAssets)) {
          return;
        }
        for (const outRoot of ['dist', '.output/public']) {
          const outDir = path.resolve(__dirname, outRoot);
          if (fs.existsSync(outDir)) {
            fs.cpSync(srcAssets, path.resolve(outDir, 'src/assets'), {
              recursive: true,
              force: true,
            });
          }
        }
      },
    },
  ],
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
