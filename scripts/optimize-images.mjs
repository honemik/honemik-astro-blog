// Compresses the site's JPG/PNG images to WebP and updates every reference in src/.
//
//   npm run images -- --dry-run   preview only
//   npm run images                convert, update references, delete the originals
//
// Post images are only touched when something in src/ refers to them.
import { readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicDir = join(root, 'public');
const dryRun = process.argv.includes('--dry-run');
const QUALITY = 78;
const TARGETS = [
  // Articles are 544px wide, so 1100px stays sharp on high-density screens.
  { dir: 'img', maxWidth: 1100 },
  // The homepage picks covers by reading this folder, so files need no direct reference.
  { dir: 'assets/img/Background', maxWidth: 1600, always: true }
];

async function listFiles(dir) {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
}

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const toUrl = (file) => `/${relative(publicDir, file).split(sep).join('/')}`;

const sources = new Map();
for (const file of await listFiles(join(root, 'src'))) {
  if (['.md', '.mdx', '.astro', '.ts', '.css'].includes(extname(file))) {
    sources.set(file, await readFile(file, 'utf8'));
  }
}
const changedSources = new Set();
const originals = [];
let before = 0;
let after = 0;

for (const { dir, maxWidth, always } of TARGETS) {
  for (const file of await listFiles(join(publicDir, dir))) {
    if (!/\.(?:jpe?g|png)$/i.test(file)) continue;
    const url = toUrl(file);
    const users = [...sources].filter(([, text]) => text.includes(url)).map(([path]) => path);
    if (!always && users.length === 0) {
      console.log(`skip  ${url} (not used in src/)`);
      continue;
    }

    const target = file.replace(/\.[^.]+$/, '.webp');
    if (existsSync(target)) {
      console.warn(`skip  ${url} (${toUrl(target)} already exists)`);
      continue;
    }

    const originalSize = (await stat(file)).size;
    const output = await sharp(file)
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toBuffer();
    if (output.length >= originalSize) {
      console.log(`keep  ${url} (WebP would not be smaller)`);
      continue;
    }

    before += originalSize;
    after += output.length;
    console.log(`webp  ${url}  ${kb(originalSize)} -> ${kb(output.length)}`);
    if (dryRun) continue;

    await writeFile(target, output);
    originals.push(file);
    for (const path of users) {
      sources.set(path, sources.get(path).replaceAll(url, toUrl(target)));
      changedSources.add(path);
    }
  }
}

// Originals go last: if anything above fails, no post is left without its image.
for (const path of changedSources) await writeFile(path, sources.get(path));
for (const file of originals) await rm(file);

console.log(`${dryRun ? 'Would save' : 'Saved'} ${kb(before - after)} (${kb(before)} -> ${kb(after)})`);
