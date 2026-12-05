#!/usr/bin/env node
// Builds the app icons from the masks logo in src/shared/assets.
//   node scripts/icons.mjs
// ImageMagick trims the transparent margin and pads the masks to a square, then writes
// app/icon.png (512, transparent), app/apple-icon.png (180 on brand night, since iOS has no
// transparency) and app/favicon.ico (16, 32 and 48). sharp, which Next.js already installs,
// re-encodes the PNGs as palette PNGs with full alpha to keep them small.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('..', import.meta.url));
const source = join(web, 'src/shared/brand/you-are-brand-logo.webp');
const out = (name) => join(web, 'app', name);
const NIGHT = '#0F1B21';

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next'))('sharp');

function magick(...args) {
  execFileSync('magick', args, { stdio: 'inherit' });
}

const work = mkdtempSync(join(tmpdir(), 'you-are-icons-'));
try {
  const square = join(work, 'square.png');
  const [width, height] = execFileSync('magick', [source, '-trim', '-format', '%w %h', 'info:'], { encoding: 'utf8' })
    .split(' ')
    .map(Number);
  const side = Math.max(width, height);
  magick(source, '-trim', '+repage', '-background', 'none', '-gravity', 'center', '-extent', `${side}x${side}`, square);

  magick(square, '-resize', '512x512', '-strip', out('icon.png'));
  // The masks fill 80% of the tile, so they clear the rounded corners iOS cuts.
  magick(square, '-resize', '144x144', '-background', NIGHT, '-gravity', 'center', '-extent', '180x180', '-alpha', 'remove', '-alpha', 'off', '-strip', out('apple-icon.png'));
  magick(square, '-define', 'icon:auto-resize=48,32,16', out('favicon.ico'));

  for (const name of ['icon.png', 'apple-icon.png']) {
    const before = readFileSync(out(name));
    const after = await sharp(before).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer();
    writeFileSync(out(name), after);
    console.log(`${name}: ${before.length} -> ${after.length} bytes`);
  }
  console.log(`favicon.ico: ${readFileSync(out('favicon.ico')).length} bytes`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
