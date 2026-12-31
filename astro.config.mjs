import { defineConfig } from 'astro/config';
import fontSubset from './integrations/font-subset.mjs';
import rehypeLazyImages from './integrations/rehype-lazy-images.mjs';

export default defineConfig({
  site: 'https://honemik-astro-blog.pages.dev',
  output: 'static',
  integrations: [fontSubset()],
  markdown: {
    rehypePlugins: [rehypeLazyImages]
  }
});
