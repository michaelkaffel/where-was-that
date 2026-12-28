# Using the logo

Where Was That has two marks, drawn from the same peaks. **The pin is the logo.** The badge is for larger spots.

| | Color | On dark | One color |
| --- | --- | --- | --- |
| **Pin** | <img src="pin.svg" alt="Pin in color" height="96"> | [`pin-on-dark.svg`](pin-on-dark.svg) | <img src="pin-one-color.svg" alt="Pin in one color" height="96"> |
| **Badge** | <img src="badge.svg" alt="Badge in color" height="96"> | [`badge-on-dark.svg`](badge-on-dark.svg) | <img src="badge-one-color.svg" alt="Badge in one color" height="96"> |

## Which to use

- **Pin with the name:** headers, sign-in pages and social cards. In the app, use the `Logo` component (`apps/web/src/brand/Logo.tsx`), which takes its color and size from the text around it.
- **Pin alone:** where the name is already nearby, and icons.
- **Badge:** 96 px or larger, such as the end of the landing page or an email header. Don't put it beside the pin.

**Colors:** use the color version on white and light backgrounds, and "on dark" on pine, dark mode and dark photos. Use one color only where color can't be printed or shown. On a busy photo, put the logo on a solid panel.

| | Light backgrounds | Dark backgrounds |
| --- | --- | --- |
| Peaks, ring and name | Pine `#16323E` | White `#FFFFFF` |
| Sky and sun | Sunset `#EB8942` | Light sunset `#F39A55` |

## Size and space

- **Smallest pin:** 24 px tall. Below that, use the favicon, which has fewer, larger peaks.
- **Smallest badge:** 48 px.
- **Clear space:** leave at least a quarter of the mark's height empty on every side.

## The name

"Where Was That" is set in Atkinson Hyperlegible Next, weight 800, with letters 2% tighter, to the right of the pin. The pin is 1.6 times as tall as the text size.

## Please don't

Stretch or tilt it, change its colors, add shadows or outlines, or fill the clear line between the peaks and the sky.

## Icons

In `apps/web/public`: `favicon.svg` and `favicon.ico` for browser tabs, and in `icons/`, `apple-touch-icon.png` for iPhones, and `icon-192.png`, `icon-512.png` and `icon-maskable-512.png` for the installed app.

## Changing it

Don't edit these files by hand. Change `apps/web/src/brand/shapes.ts`, run `pnpm --filter @wwt/web brand`, and commit what it writes.
