# Manila mobile app: notes for Claude

Follow the rules in `.cursor/rules/*.mdc`. They apply to Claude as well as Cursor.

## Styling rules that must never be broken

- **Style once, in the theme.** Use Ionic components first, then the shared classes in `src/theme/components.scss`, then the text classes in `src/theme/typography.scss`. Never copy a style into a second component. See `docs/STYLES.md`.
- **No raw font sizes, weights or colours.** Only `typography.scss` sets fonts and only `src/theme/` sets colours. See `docs/TYPOGRAPHY.md`.
- **Run `npm run lint:styles`** after style changes. It also runs before every build.

## Dates and time zones: one module, no exceptions

All date and time zone code lives in **`src/app/core/dates.ts`**, a copy of the web app's `libs/shared/src/lib/dates.ts` (change the web one first and keep them in step). `npm run check:dates` fails on new ad-hoc conversions.

- **Date-only values** (invoice issue/due, expense date, task `dueOn`, next step): a `YYYY-MM-DD` day stored as midnight UTC. Read and show by their stored day: `dateOnlyKey`, `formatDay`, `formatDateOnly`, `isDateOnlyBefore`. Save with `dateOnlyFromKey(key).toISOString()`.
- **Moments** (createdAt, paidAt, sentAt, visit start, booking start): show in the business's zone (`formatBusinessMoment`, `formatBusinessMomentDay`) or the property's (`formatInZone(at, visit.timezone, …)`, `visitDay`, `visitTime`).
- **Today** is the business's day: `businessTodayKey()` (or `localDate(new Date(), property.timezone)`). The zone comes from `GET /users/me` (`timeZone`) and is set at sign-in.
- Date pickers and week strips work on the phone's own days: `dateKey`, `parseDateKey`.

## @mentions on the phone: guarded code

Tapping a name in the @ list has broken and been "fixed" several times, and each rewrite lost part of the last fix. The rules are in the header above `wireMentionList` in `src/app/shared/rich-text/mention.service.ts` and in `.cursor/rules/mentions.mdc`.

- **Don't rewrite the touch handling** in `mention.service.ts`, and don't call quill-mention's `insertItem`. Every pick goes through `pickMention` / `swapInMention`.
- **`npm run test:mentions` must pass.** It runs before `npm run build`, OTA deploys and store ships. If it fails, fix the code, never the test, and never skip or delete `mention.service.spec.ts`.
- **Own commit, real phone.** Mention changes go in their own commit, and get a real tap test on a phone before shipping.
