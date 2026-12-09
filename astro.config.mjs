import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://epictravel.cz',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
