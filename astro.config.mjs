import { defineConfig } from 'astro/config';
import rehypeImgAlign from './scripts/rehype-img-align.mjs';

export default defineConfig({
  site: 'https://epictravel.cz',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  markdown: { rehypePlugins: [rehypeImgAlign] },
});
