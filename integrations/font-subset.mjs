// Builds small web fonts from the full fonts in `fonts-src/`.
// Only characters that appear in `src/` are kept, and body text is split into
// unicode-range slices so a page downloads just the slices it needs.
// Runs on every `astro dev` and `astro build`; output is git-ignored.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const VERSION = 1;
const SLICE_SIZE = 220;
const PUBLIC_PATH = '/assets/fonts/generated';

const BODY_FACES = [400, 500, 700].map((weight) => ({
  family: 'Zen Maru Gothic',
  weight,
  source: `zen-maru-gothic-${weight}.woff2`,
  name: `zen-maru-${weight}`
}));
const HAND_FACE = { family: 'ChenYuluoyan', weight: 400, source: 'ChenYuluoyan-2.0-Thin.woff2', name: 'hand' };

const ASCII = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).join('');
const PUNCTUATION = '，。、；：？！「」『』（）《》〈〉—…·・～　“”‘’©→×';

async function listFiles(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
}

const isPrintable = (char) => char.codePointAt(0) > 0x7e && !/[\p{C}\p{Z}\uFE0F]/u.test(char);
const byCodePoint = (a, b) => a.codePointAt(0) - b.codePointAt(0);

async function collectCharacters(srcDir) {
  const ui = new Set(ASCII + PUNCTUATION);
  const hand = new Set(ASCII);
  const postCounts = new Map();

  for (const file of await listFiles(srcDir)) {
    const extension = extname(file);
    if (!['.astro', '.ts', '.md', '.mdx'].includes(extension)) continue;
    const chars = new Set([...(await readFile(file, 'utf8'))].filter(isPrintable));

    if (extension.startsWith('.md')) {
      for (const char of chars) postCounts.set(char, (postCounts.get(char) ?? 0) + 1);
    } else {
      for (const char of chars) ui.add(char);
      if (extension === '.astro') for (const char of chars) hand.add(char);
    }
  }

  // Characters shared by many posts come first, so common text stays in few slices.
  const ranked = [...postCounts]
    .filter(([char]) => !ui.has(char))
    .sort((a, b) => b[1] - a[1] || byCodePoint(a[0], b[0]))
    .map(([char]) => char);
  const slices = [[...ui].sort(byCodePoint)];
  for (let index = 0; index < ranked.length; index += SLICE_SIZE) {
    slices.push(ranked.slice(index, index + SLICE_SIZE).sort(byCodePoint));
  }

  return { slices, hand: [...hand].sort(byCodePoint) };
}

const unicodeRange = (chars) => chars.map((char) => `U+${char.codePointAt(0).toString(16).toUpperCase()}`).join(',');

function fontFace(face, file, chars) {
  return `@font-face{font-family:'${face.family}';font-style:normal;font-weight:${face.weight};font-display:swap;src:url(${PUBLIC_PATH}/${file}) format('woff2');unicode-range:${unicodeRange(chars)}}`;
}

export async function buildFonts(root) {
  const sourceDir = fileURLToPath(new URL('fonts-src/', root));
  const outputDir = fileURLToPath(new URL(`public${PUBLIC_PATH}/`, root));
  const { slices, hand } = await collectCharacters(fileURLToPath(new URL('src/', root)));
  const key = createHash('sha256').update(JSON.stringify([VERSION, slices, hand])).digest('hex');
  const keyFile = join(outputDir, 'cache-key.txt');

  if ((await readFile(keyFile, 'utf8').catch(() => '')) === key) return { cached: true, slices: slices.length };

  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });

  const rules = [];
  const jobs = [
    ...BODY_FACES.map((face) => ({ face, groups: slices })),
    { face: HAND_FACE, groups: [hand] }
  ];
  for (const { face, groups } of jobs) {
    const source = await readFile(join(sourceDir, face.source));
    for (const [index, chars] of groups.entries()) {
      const font = await subsetFont(source, chars.join(''), { targetFormat: 'woff2' });
      const hash = createHash('sha256').update(font).digest('hex').slice(0, 8);
      const file = `${face.name}-${index}.${hash}.woff2`;
      await writeFile(join(outputDir, file), font);
      rules.push(fontFace(face, file, chars));
    }
  }

  await writeFile(join(outputDir, 'fonts.css'), `${rules.join('\n')}\n`);
  await writeFile(keyFile, key);
  return { cached: false, slices: slices.length };
}

export default function fontSubset() {
  return {
    name: 'font-subset',
    hooks: {
      'astro:config:setup': async ({ config, logger }) => {
        const { cached, slices } = await buildFonts(config.root);
        logger.info(cached ? 'fonts are up to date' : `generated ${slices} slices per weight`);
      }
    }
  };
}
