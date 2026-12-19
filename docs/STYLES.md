# Styles

The rule: **style once, in the theme, and reuse it.** Screens compose shared classes. A component's own styles hold only layout that exists nowhere else, written with tokens.

## Where things live

| File | Owns |
| --- | --- |
| `src/theme/variables.scss` | Colours (`--manila-*`, Ionic `--ion-color-*`), spacing `--space-*`, radii `--radius-*` (panels: `--radius-panel` → `--radius-sm`), shadows `--shadow-*`, sizes `--size-*`. Bell unread dot: `--manila-badge-bg` / `--manila-badge-fg` (coral). |
| `src/theme/typography.scss` | Every font size and weight. See [TYPOGRAPHY.md](TYPOGRAPHY.md) |
| `src/theme/components.scss` | Shared building blocks (below) |
| `src/theme/utilities.scss` | Text modifiers (`.t-muted`, `.t-numeric`, …), loaded last so they win |
| `src/app/shared/` | Shared Angular pieces: headers, task row, skeleton list, rich text, comment composer |

## Ionic first

Use Ionic components as they come: `ion-button`, `ion-list`/`ion-item` (with `detail` for the arrow), `ion-segment`, `ion-select`, `ion-toggle`, `ion-datetime`, `ion-searchbar`, `ion-skeleton-text`. Only restyle Ionic when Manila looks different on purpose, and do it once in the theme, never per screen. **Lists:** plain `<ion-list>`; put `lines="full"` on each `<ion-item>`, not on the list (same path as `app-task-row`). Wrap only when a row needs its own component (tasks).

## Building blocks (`components.scss`)

- **Layout:** `.manila-list-content` (room for the tab bar), `.manila-page-pad`, `.manila-hero`, `.manila-section-head`, `.manila-list-section-label` (+ `--danger`), `.manila-list-footnote`, `.manila-week-strip` + `.manila-week-nav` (`app-week-strip`: Time and Visits Coming up) (+ `.manila-section-action` on `ion-button`, `<a>`, or `<button>`: body size, regular weight, primary), `.manila-note`, `.manila-segment`, `.manila-collapsible` + `__head` (a card that opens and closes: property guide, form sections), `ion-content.manila-surface` (cream `--manila-page` behind white fields). List rows: 1px dividers (`item-lines-full` / `ion-list lines="full"`) use `--manila-border` in the theme; auto min-height; `--manila-list-item-pad-y` on `ion-label` (`min-width: 0` so text does not run into `slot="end"`). Title/sub: `.manila-row__title` / `__sub` (ellipsis). Default row alignment centers start/end slots; `app-task-row` uses flex-start for the check + meta.
- **Cards:** `.manila-card` with `--pad`, `--flush`, `--soft`, `--dark`
- **Rows:** `.manila-row` with `__text`, `__title`, `__sub`, `__value`, `--total`, and `--stacked` (`__head`, `__head-lead`, `__body`: date/amount, then full-width description). **Swipe delete:** `ion-item-sliding` + trash `ion-icon` only (`slot="icon-only"`, `aria-label="Delete"`). In a `.manila-card`, use plain `ion-list` (no `inset`). Full-width Money-style lists: `ion-list.manila-rows-list`. Notifications sheet may use `inset` on the list. On remove, `fadeOutSlidingRow()` then update data — `manila-sliding-row--exit` (see `.cursor/rules/swipe-remove.mdc`). Invoice line remove (not delete): `.manila-item-option--dismiss` (`close` icon).
- **Leads:** `.manila-tile` (`--muted`, `--lg`; photos/icons that need a square), `.manila-row-lead-icon` (plain Lucide — categories, guide topics), `.manila-avatar` (`--sm`, `--lg`, `--empty`, `--alert`), `.manila-item-icon`, `.manila-mani-icon`
- **Chips and counts:** `.manila-chip-row` (`--compact` for tight rows under list titles), `.manila-chip` (`--outline`, `--selected`, `--muted`, `--success`, `--warn`, `--alert`, `--sm` for compact tag pills; `--status` or `--invoice` for list status pills — same padding and type, color modifiers only), `.manila-invoice-row-meta`, `.count-badge` (gray tallies; `--info` / `--urgent` for messages), `.manila-dot` (`--live`), `.manila-badge` (coral unread on the bell)
- **Buttons:** prefer `ion-button`. Custom shapes: `.manila-btn` (`--primary`, `--danger`, `--soft`, `--text`, `--pill`, `--block`), `.manila-icon-btn` (`--outline`, `--primary`, `--danger`), `.manila-fab` (coral **+**; sibling of `ion-content`; `--manila-fab-bottom`. Tab roots add `.manila-fab--in-tabs`—offset via `--manila-fab-tab-lower`), `.manila-header-pill`, `.manila-search-trigger`. `<a>` with these classes (or `.manila-row`, `.manila-chip`, `.manila-stat`) never underlined—same look as `<button>`.
- **Numbers:** `.manila-stats` + `.manila-stat` (`__value`, `--soft`, `--dark`, `.is-selected`), `.manila-facts` (+ `__value`, `--inline`, `--stacked` for one pair per line, like a submitted checklist's answers), `.manila-bar` (+ `__fill`, `--thin`), `.manila-legend`
- **Forms:** Login still uses `.manila-label` + `.manila-input-box` (`.manila-input-box--readonly` + `[readonly]` for a value people check but can't change, like the invite email). Card editors (expense, person, account, time): `.manila-card.manila-form` + `.manila-field`. Typed values use shared inputs (`app-phone-input`, `app-email-input`, `app-currency-input`) + `core/form-formats.ts` (same rules as Manila Platform forms/money-input). Pickers: `app-picker-field` and `app-date-field` (`.picker-field` grid: fixed `--manila-picker-label-width`, value left-aligned in the second column). `.manila-title-input`, `.manila-error`, `.manila-required-dot`
- **States:** `.manila-state` + `.manila-state-icon`, `<app-skeleton-list>`, `.manila-skel-title` / `.manila-skel-line`
- **Calendar:** `app-manila-calendar-grid` (round cells; plain dates or rental diagonals via `manila-cal-stay`); open via `CalendarService` / `DatePickerService` or `OverlaysService.openCalendar()` (rental month).
- **Sheets:** open every bottom sheet with `bottomSheet()` (`shared/sheets/bottom-sheet.ts`), which adds `ion-modal.manila-bottom-sheet`: rounded top, fast close, list scrolling protected. Search, Mani and notifications are full-screen modals (no `presentingElement`). The Add task sheet is the always-mounted `.manila-inline-sheet` (`shared/quick-add`); focus happens in the same tap as the sheet. Keyboard-up full-screen editors use `keyboardSyncedEnter` (search, task description). Also `.manila-sheet`, `.manila-sheet-actions`
- **Modal/sheet dismiss:** close on the header **end** is always the Lucide **x** in `ion-button` (`aria-label="Close"`), not “Cancel” or “Done”. **Forms:** never header Save — primary save is `ion-button` `expand="block"` at the bottom (see `.cursor/rules/form-screens.mdc`).
- **Tasks and text:** `.manila-meta`, `.manila-check`, `.mention`, `.t-rich` (read-only editor HTML). Use `<app-rich-content [content]="…" />` for notes and descriptions from the web (`shared/rich-text/rich-content.component.ts`).

## Rules (enforced by `npm run lint:styles`)

The check runs before every `npm run build`, `cap:*` script, OTA deploy and store ship. It fails on:

1. A raw `font-size`, `font-weight` or `font` outside `typography.scss`. Use a `.t-*` class or `var(--t-*)`.
2. A hex colour outside `src/theme/`. Use `var(--manila-*)` or `var(--ion-color-*)`. Need a new colour? Add a token to `variables.scss`.
3. `!important` outside `src/theme/`.
4. A `style="…"` attribute in a template. Bindings for data (`[style.width.%]="pct"`, a project's colour) are fine.

If something truly can't follow a rule, put `lint-styles-ignore: <reason>` in a comment on that line or the line above.

## Before you write a style

1. Is there an Ionic component for it? Use it.
2. Is there a building block? Use it, or add a modifier to it.
3. Will a second screen need it? Add it to `components.scss` and this list.
4. Only then write a component style, using tokens only, with a comment saying why it is unique.

## Keyboard

One app-wide rule, in `src/app/core/keyboard-layout.ts`: the Keyboard plugin's resize is off (`resize: none`, it lands half a second late), and the whole `ion-app` shrinks above the keyboard the moment it starts to rise, on the keyboard's own curve. Every footer, comment box and bottom sheet therefore moves with the keyboard on its own. Screens never handle the keyboard. For bottom padding use `var(--ion-safe-area-bottom)`, never `env(safe-area-inset-bottom)`, so the home-indicator gap disappears while the keyboard is up.
