#!/usr/bin/env node
/**
 * Same source as Manila.Platform (libs/lucide-icons/scripts/sync-lucide-icons.mjs): lucide-static sprite
 * so mobile can render every icon name the admin picker allows (e.g. towel-rack).
 *
 * Writes: src/assets/lucide/lucide-sprite.svg, lucide-icons-index.json, lucide-version.json
 *
 * Usage: npm run sync:lucide-icons
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

function resolveLucideStatic(subpath) {
  try {
    return require.resolve(`lucide-static/${subpath}`);
  } catch {
    console.error(
      'Error: lucide-static is not installed.\n' +
        'Run `npm install` from Manila.Mobile, then:\n' +
        '  npm run sync:lucide-icons',
    );
    process.exit(1);
  }
}

const lucidePkg = require('lucide-static/package.json');
const spriteSourcePath = resolveLucideStatic('sprite.svg');
const tagsSourcePath = resolveLucideStatic('tags.json');

const spriteSvg = readFileSync(spriteSourcePath, 'utf8');
const tags = JSON.parse(readFileSync(tagsSourcePath, 'utf8'));

const iconNames = [...spriteSvg.matchAll(/<symbol[^>]*\bid="([a-z0-9-]+)"/g)]
  .map((m) => m[1])
  .sort();

if (iconNames.length === 0) {
  throw new Error('No <symbol id="..."> entries found in lucide-static sprite.svg — aborting.');
}

const index = iconNames.map((name) => ({ name, tags: tags[name] ?? [] }));

const outDir = resolve(repoRoot, 'src/assets/lucide');
mkdirSync(outDir, { recursive: true });

writeFileSync(resolve(outDir, 'lucide-sprite.svg'), spriteSvg);
writeFileSync(resolve(outDir, 'lucide-icons-index.json'), JSON.stringify(index));
writeFileSync(
  resolve(outDir, 'lucide-version.json'),
  JSON.stringify(
    {
      version: lucidePkg.version,
      iconCount: iconNames.length,
      generatedAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);

console.log(
  `Synced ${iconNames.length} Lucide icons (lucide-static@${lucidePkg.version}) to src/assets/lucide/`,
);