#!/usr/bin/env node
// Style check for Manila.Mobile. Fails the build when a screen hard-codes what the theme owns.
//
//   Font sizes and weights   only in src/theme/typography.scss (everyone else uses .t-* classes or var(--t-*)).
//   Colours (hex)            only in src/theme/ (everyone else uses var(--manila-*) or var(--ion-color-*)).
//   !important               only in src/theme/.
//   style="..." attributes   never; use a shared class. [style.width.%]="x" bindings for data are fine.
//
// A line can opt out with a comment containing "lint-styles-ignore: <reason>" on it or the line above.
// See docs/STYLES.md.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, 'src');
const THEME = join(src, 'theme') + sep;
const TYPOGRAPHY = join(src, 'theme', 'typography.scss');

const problems = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(scss|ts|html)$/.test(name) && !name.endsWith('.spec.ts')) check(p);
  }
}

/** Line ranges of the CSS inside a component's `styles: [ `...` ]`. */
function styleRanges(text) {
  const ranges = [];
  const re = /styles:\s*\[\s*`([\s\S]*?)`/g;
  let m;
  while ((m = re.exec(text))) {
    const start = text.slice(0, m.index).split('\n').length;
    ranges.push([start, start + m[0].split('\n').length - 1]);
  }
  return ranges;
}

function check(file) {
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  const inTheme = file.startsWith(THEME);
  const isTypography = file === TYPOGRAPHY;
  const isScss = file.endsWith('.scss');
  const isTs = file.endsWith('.ts');
  const ranges = isTs ? styleRanges(text) : [];
  const isCss = (n) => isScss || ranges.some(([a, b]) => n >= a && n <= b);

  lines.forEach((line, i) => {
    const n = i + 1;
    if (line.includes('lint-styles-ignore') || (lines[i - 1] ?? '').includes('lint-styles-ignore')) return;
    const report = (msg) => problems.push(`${relative(root, file)}:${n}  ${msg}\n    ${line.trim()}`);
    const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');

    if (isCss(n) || isTs) {
      if (!isTypography) {
        const size = code.match(/font-size\s*:\s*([^;]+)/);
        if (size && !/^\s*var\(--t-/.test(size[1])) report('raw font-size: use a .t-* class or var(--t-*-size)');
        const weight = code.match(/font-weight\s*:\s*([^;]+)/);
        if (weight && !/^\s*(var\(--weight-|inherit|normal)/.test(weight[1])) report('raw font-weight: use var(--weight-*) or a .t-* class');
        const font = code.match(/(?:^|[\s;{])font\s*:\s*([^;]+)/);
        if (font && !/^\s*(var\(--t-|inherit)/.test(font[1])) report('raw font shorthand: use font: var(--t-*)');
      }
    }
    if (isCss(n) && !inTheme) {
      if (/#[0-9a-fA-F]{3,8}\b/.test(code)) report('hard-coded colour: use var(--manila-*) or var(--ion-color-*)');
      if (/!important/.test(code)) report('!important outside the theme: fix the selector or add a shared class');
    }
    if (!file.endsWith('.scss') && /(?:^|\s)style="/.test(code)) report('inline style attribute: use a shared class (see docs/STYLES.md)');
  });
}

walk(src);

if (problems.length) {
  console.error(`\nlint:styles found ${problems.length} problem(s):\n`);
  console.error(problems.join('\n\n'));
  console.error('\nSee docs/STYLES.md.\n');
  process.exit(1);
}
console.log('lint:styles: no hard-coded fonts, colours or inline styles.');
