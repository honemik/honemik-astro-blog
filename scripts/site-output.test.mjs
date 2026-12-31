import { access, readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

const dist = new URL('../dist/', import.meta.url);

async function readOutput(path) {
  return readFile(new URL(path, dist), 'utf8');
}

test('page-level archive indexes use h1 headings', async () => {
  const pages = [
    ['posts/index.html', 'Posts'],
    ['archive/index.html', 'Archive'],
    ['tags/index.html', 'Tags'],
    ['categories/index.html', 'Categories']
  ];

  for (const [path, title] of pages) {
    const html = await readOutput(path);
    assert.match(html, new RegExp(`<h1>${title}</h1>`));
  }
});

test('homepage heading and image switch control have separate semantics', async () => {
  const html = await readOutput('index.html');
  assert.match(html, /<h1[^>]*hero-word[^>]*>[\s\S]*?honemik[\s\S]*?<\/h1>/);
  assert.match(html, /<\/h1>\s*<button class="hero-word-button"[^>]*aria-label="Switch cover image"/);
});

test('post display flags control breadcrumbs and the table of contents', async () => {
  const tocDisabled = await readOutput('posts/2021-11-06/index.html');
  const breadcrumbsDisabled = await readOutput('posts/2023-12-26/index.html');

  assert.doesNotMatch(tocDisabled, /class="article-toc"/);
  assert.doesNotMatch(breadcrumbsDisabled, /Back to all posts/);
});

test('the first Markdown image is rendered once in the article body', async () => {
  const html = await readOutput('posts/2023-12-26/index.html');
  const matches = html.match(/\/img\/post\/2023-12-25-01\.webp/g) ?? [];

  assert.equal(matches.length, 1);
  assert.doesNotMatch(html, /class="article-cover"/);
});

test('Pagefind replaces the full-body JavaScript search payload', async () => {
  const search = await readOutput('search/index.html');

  await access(new URL('pagefind/pagefind.js', dist));
  assert.match(search, /import\('\/pagefind\/pagefind\.js'\)/);
  await assert.rejects(access(new URL('search-data.js', dist)));
});

test('web fonts are small WOFF2 subsets and every file exists', async () => {
  const fontCss = await readOutput('assets/fonts/generated/fonts.css');
  const files = [...fontCss.matchAll(/url\(\/(assets\/fonts\/generated\/[^)]+)\)/g)].map((match) => match[1]);

  assert.ok(files.length > 0);
  for (const file of files) {
    assert.match(file, /\.woff2$/);
    const { size } = await stat(new URL(file, dist));
    assert.ok(size < 150_000, `${file} should stay small, got ${size} bytes`);
  }
  for (const weight of [400, 500, 700]) assert.match(fontCss, new RegExp(`font-weight:${weight};`));
  assert.match(fontCss, /font-family:'ChenYuluoyan'/);
});

test('homepage "latest page" link points to the newest post', async () => {
  const home = await readOutput('index.html');
  const posts = await readOutput('posts/index.html');
  const newest = posts.match(/class="archive-feature-row" href="([^"]+)"/)?.[1];

  assert.ok(newest);
  assert.ok(home.includes(`<a class="hand-subtitle" href="${newest}">最近的一頁</a>`));
});

test('article images load lazily and reserve their space', async () => {
  const html = await readOutput('posts/2023-12-26/index.html');
  const images = html.match(/<img src="\/img\/post\/[^>]+>/g) ?? [];

  assert.equal(images.length, 7);
  for (const image of images) {
    assert.match(image, /loading="lazy"/);
    assert.match(image, /width="\d+"/);
    assert.match(image, /height="\d+"/);
  }
});

test('search engines get one address, a sitemap and robots rules', async () => {
  const origin = 'https://honemik-astro-blog.pages.dev';
  const sitemap = await readOutput('sitemap.xml');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

  assert.equal(new Set(locations).size, locations.length);
  assert.ok(locations.every((url) => url.startsWith(`${origin}/`)));
  assert.ok(!locations.some((url) => url.startsWith(`${origin}/post/`)));
  for (const url of locations) {
    const path = decodeURIComponent(new URL(url).pathname).slice(1);
    await access(new URL(path === '' || path.endsWith('/') ? `${path}index.html` : path, dist));
  }

  assert.match(await readOutput('robots.txt'), new RegExp(`Sitemap: ${origin}/sitemap\\.xml`));
  for (const page of ['index.html', 'post/2023-06-15/index.html', 'rss.xml']) {
    const text = await readOutput(page);
    assert.ok(text.includes(origin));
    assert.ok(!text.includes('honemik.github.io'));
  }
});

test('share image and 404 page are published', async () => {
  const home = await readOutput('index.html');
  const notFound = await readOutput('404.html');

  assert.match(home, /property="og:image" content="https:\/\/honemik-astro-blog\.pages\.dev\/og-image\.png"/);
  await access(new URL('og-image.png', dist));
  assert.match(notFound, /name="robots" content="noindex"/);
});

test('the tarot page is linked from the resources, not the top menu', async () => {
  const home = await readOutput('index.html');
  const about = await readOutput('about/index.html');

  assert.doesNotMatch(home, /<a href="\/TAROT\/" class="nav-link"/);
  assert.match(about, /href="\/TAROT\/"/);
  await access(new URL('TAROT/index.html', dist));
});

test('the VGHTPE page offers the bookmark file and the Drive folder', async () => {
  const home = await readOutput('index.html');
  const page = await readOutput('VGHTPE/index.html');
  const [, href, name] = page.match(/href="(\/VGHTPE\/[^"]+\.html)" download="([^"]+)"/);

  assert.match(home, /<a href="\/VGHTPE\/" class="nav-link"/);
  assert.equal(decodeURIComponent(href), `/VGHTPE/${name}`);
  assert.deepEqual(
    await readFile(new URL(href.slice(1), dist)),
    await readFile(new URL(`../public/VGHTPE/${encodeURIComponent(name)}`, import.meta.url))
  );
  assert.match(page, /href="https:\/\/drive\.google\.com\/drive\/folders\/1IbfO-SzDpjvRt8WZ8EYLyAOiudPMuw9e\?usp=sharing" target="_blank" rel="noopener"/);
});
