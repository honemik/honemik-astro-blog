import { site } from '../data/site';
import { getAllPosts, getCategories, getTags, termSlug } from '../utils/posts';

// The old `/post/…` copies are left out: their canonical URL is `/posts/…`.
export async function GET() {
  const posts = await getAllPosts();
  const pages: Array<{ path: string; lastmod?: Date }> = [
    ...['/', '/posts/', '/archive/', '/tags/', '/categories/', '/about/', '/search/', '/VGHTPE/'].map((path) => ({ path })),
    ...site.resources.filter((item) => item.href.startsWith('/')).map((item) => ({ path: item.href })),
    ...getTags(posts).map(([tag]) => ({ path: `/tags/${termSlug(tag)}/` })),
    ...getCategories(posts).map(([category]) => ({ path: `/categories/${termSlug(category)}/` })),
    ...posts.map((post) => ({ path: `/posts/${post.slug}/`, lastmod: post.data.date }))
  ];

  const urls = pages.map(({ path, lastmod }) => {
    const date = lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : '';
    return `  <url><loc>${new URL(path, site.url)}</loc>${date}</url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
