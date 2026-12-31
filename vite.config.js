import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Search engines and link previews need full addresses. The GitHub Pages workflow
// sets SITE_URL; on any other host, set it yourself when building.
const site = process.env.SITE_URL?.replace(/\/$/, '');

const siteAddress = {
  name: 'site-address',
  transformIndexHtml: () => (site ? [
    { tag: 'link', attrs: { rel: 'canonical', href: `${site}/` } },
    { tag: 'meta', attrs: { property: 'og:url', content: `${site}/` } },
    { tag: 'meta', attrs: { property: 'og:image', content: `${site}/preview.jpg` } },
  ] : []),
};

// Code, styles and both hand models are inlined, so dist/index.html runs by
// itself, even opened straight from disk.
export default defineConfig({
  plugins: [siteAddress, viteSingleFile()],
  build: { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
});
