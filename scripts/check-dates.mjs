#!/usr/bin/env node
// Date guard for Manila.Mobile: fails when date or time zone code is written outside src/app/core/dates.ts.
// Same rules as the web app's guard (Manila.Platform libs/shared/src/lib/dates.guard.spec.ts). Fix a failure by
// using (or adding) a helper in core/dates.ts, not by adding an exception.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, 'src', 'app');
const HOME = ['core', 'dates.ts'].join('/');

/** Ad-hoc conversions that caused the day-off bugs: each belongs in core/dates.ts. */
const FORBIDDEN = [
  { re: /toISOString\(\)\.slice\(0, ?10\)/g, use: 'dateOnlyKey (a date-only value) or businessTodayKey / localDate (a moment, today)' },
  { re: /toISOString\(\)\.split\('T'\)/g, use: 'dateOnlyKey or localDate' },
  { re: /T(00|12):00:00/g, use: 'dateOnlyFromKey, formatDay or parseDateKey' },
  { re: /timeZone: 'UTC'/g, use: 'formatDay (date-only values)' },
  { re: /new Intl\.DateTimeFormat\(/g, use: 'formatInZone, localDate or zoneAbbreviation' },
  { re: /getTimezoneOffset\(/g, use: 'localDateTimeInput, dateKey or zonedToUtc' },
  { re: /new Date\('\d{4}-\d{2}-\d{2}'\)/g, use: 'dateOnlyFromKey' },
];

/** Known, deliberate exceptions. Keep this list short and say why. */
const ALLOWED = {};

const problems = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) check(p);
  }
}
function check(file) {
  const rel = relative(src, file).split(sep).join('/');
  if (rel === HOME) return;
  const lines = readFileSync(file, 'utf8').split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    for (const { re, use } of FORBIDDEN) {
      for (const m of line.match(re) ?? []) hits.push(`${i + 1}: ${m} → use ${use}`);
    }
  });
  if (hits.length > (ALLOWED[rel]?.count ?? 0)) problems.push(`src/app/${rel}\n    ${hits.join('\n    ')}`);
}

walk(src);
if (problems.length) {
  console.error(`check:dates: date code outside src/app/${HOME}:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('check:dates: all date and time zone code goes through core/dates.ts.');
