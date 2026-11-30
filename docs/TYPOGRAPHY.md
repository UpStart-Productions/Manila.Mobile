# Typography

Every font size, weight and line height in the Manila app lives in **`src/theme/typography.scss`**. Nothing else sets them. `npm run lint:styles` fails the build if anything does.

## The seven styles

Sizes are at the default iPhone text setting. They are `rem` based, and Ionic sets the root font to iOS Dynamic Type, so all of them grow and shrink with the person's Text Size setting.

| Class | Token | Size | Weight | Use for |
| --- | --- | --- | --- | --- |
| `.t-title` | `--t-title` | 22 | 600 | Screen and record titles (header, hero `h1`) |
| `.t-heading` | `--t-heading` | 18 | 500 | Section heads, sheet titles, empty-state headings |
| `.t-body` | `--t-body` | 17 | 400 | Default text, rows, inputs |
| `.t-body-strong` | `--t-body-strong` | 17 | 500 | Row titles, names, amounts |
| `.t-secondary` | `--t-secondary` | 15 | 400 | Subtitles, notes, meta lines, chips |
| `.t-caption` | `--t-caption` | 13 | 400 | Timestamps, labels on stats, small hints |
| `.t-figure` | `--t-figure` | 28 | 600 | Big numbers (stats, hours, totals) |

Three weights only: `--weight-regular` (400), `--weight-medium` (500), `--weight-semibold` (600). No bold 700.

## How to use them

In a template, use the class:

```html
<span class="t-secondary t-muted">Due tomorrow</span>
```

In a component or theme style, use the shorthand token. Never a raw size:

```scss
.thing { font: var(--t-secondary); }
```

Inputs are body size by default. A bigger input sets `--t-input-size` to a size token (for example `.manila-title-input` uses `--t-heading-size`).

## Modifiers (`src/theme/utilities.scss`)

These load last, so they always win over a building block's own colour.

`.t-muted` `.t-faint` `.t-danger` `.t-success` `.t-accent` `.t-inverse` for colour, `.t-numeric` for lined-up digits, `.t-done` for completed items, `.t-ellipsis` and `.t-clamp-2` for truncation, `.t-pre` and `.t-wrap` for whitespace, `.t-center`.

`.t-rich` styles HTML from the rich-text editor (descriptions, comments, Mani's answers): paragraphs, lists, headings, links and code.
