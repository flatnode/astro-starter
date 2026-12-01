// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';
import flatnodeMedia from './src/integrations/flatnode-media.ts';

const { SITE_URL } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

// https://astro.build/config
export default defineConfig({
  // Canonical links, the sitemap and hreflang alternates are built from this.
  site: SITE_URL || 'http://localhost:4321',
  output: 'static',
  trailingSlash: 'never',
  integrations: [flatnodeMedia(), sitemap()],
});
