# Manila mobile app: notes for Claude

Follow the rules in `.cursor/rules/*.mdc`. They apply to Claude as well as Cursor.

## Styling rules that must never be broken

- **Style once, in the theme.** Use Ionic components first, then the shared classes in `src/theme/components.scss`, then the text classes in `src/theme/typography.scss`. Never copy a style into a second component. See `docs/STYLES.md`.
- **No raw font sizes, weights or colours.** Only `typography.scss` sets fonts and only `src/theme/` sets colours. See `docs/TYPOGRAPHY.md`.
- **Run `npm run lint:styles`** after style changes. It also runs before every build.
