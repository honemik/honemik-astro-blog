// Adds lazy loading and intrinsic sizes to Markdown images, so pages load less
// and text does not jump when an image arrives.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const publicDir = new URL('../public/', import.meta.url);

function collectImages(node, images = []) {
  if (node.type === 'element' && node.tagName === 'img') images.push(node);
  for (const child of node.children ?? []) collectImages(child, images);
  return images;
}

export default function rehypeLazyImages() {
  return async (tree) => {
    for (const { properties } of collectImages(tree)) {
      properties.loading ??= 'lazy';
      properties.decoding ??= 'async';

      const src = String(properties.src ?? '');
      if (!src.startsWith('/') || src.startsWith('//')) continue;
      const file = fileURLToPath(new URL(`.${src.split(/[?#]/)[0]}`, publicDir));
      if (!existsSync(file)) {
        console.warn(`[images] missing file: ${src}`);
        continue;
      }
      const { width, height } = await sharp(file).metadata();
      properties.width ??= width;
      properties.height ??= height;
    }
  };
}
