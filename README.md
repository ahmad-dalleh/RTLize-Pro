# RTLize Pro

RTLize Pro is a Chrome extension (Manifest V3) that makes Arabic, Persian and Urdu text readable on sites that don't handle right-to-left scripts. It finds blocks of Arabic-script text on any page and switches just those blocks to right-to-left, leaving the rest of the page layout alone.

The repository also has a small React demo page where you can paste HTML and watch the same logic run on it.

## What it does

On every page, the content script:

1. Walks the page's text and finds text nodes that contain Arabic-script characters. Text inside `<script>`, `<style>`, `<noscript>`, `<template>` and `<svg>` is ignored.
2. For each one, finds the nearest block-level container (a `<p>`, `<li>`, `<div>`, `<td>` and so on). It never goes up to `<html>` or `<body>`, so the whole page is never flipped.
3. Flips that block only if its text is mostly Arabic script, meaning there are at least as many Arabic-script letters as Latin letters. An English paragraph that quotes one Arabic word stays left-to-right.
4. Skips blocks where the page author already set a `dir` attribute.
5. Sets `dir="rtl"`, `direction: rtl` and `text-align: right` on the block and marks it with `data-rtlfree="rtl"` so it isn't processed twice.

It runs once when the page has loaded, then watches the page with a `MutationObserver` and re-runs one second after content stops changing, so text loaded later by Ajax or single-page apps is picked up too.

### Which scripts are detected

Detection covers the Arabic script blocks used by Arabic, Persian and Urdu:

| Range | Unicode block |
| --- | --- |
| U+0600–06FF | Arabic (includes Persian and Urdu letters such as پ چ گ ٹ ڈ ے) |
| U+0750–077F | Arabic Supplement |
| U+0870–089F | Arabic Extended-B |
| U+08A0–08FF | Arabic Extended-A |
| U+FB50–FDFF | Arabic Presentation Forms-A (without the U+FDD0–FDEF non-characters) |
| U+FE70–FEFC | Arabic Presentation Forms-B (without the U+FEFF byte order mark) |

Hebrew is intentionally not detected.

## Install the extension

There is no Chrome Web Store listing yet, so load it unpacked:

1. Clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `extension/` folder.

`extension/content.js` is committed, so you don't need to build anything to install it. The extension runs on all sites automatically. It has no popup or settings, and there is no way to turn it off for a single site yet. Disable it from `chrome://extensions` if you need to.

When it flips something, it logs `RTLize Pro: N Arabic block(s) set to RTL` in the page's DevTools console.

## Project layout

| Path | What it is |
| --- | --- |
| `src/utils/rtlUtils.ts` | All detection and flipping logic. The single source of truth. |
| `extension/src/content.ts` | Content script entry: runs the fix on load and on page changes. |
| `extension/content.js` | Generated bundle of the two files above. Do not edit by hand. |
| `extension/manifest.json` | Chrome extension manifest. |
| `scripts/build-extension.mjs` | esbuild script that produces `extension/content.js`. |
| `src/App.tsx` | Demo page (React, Vite, Tailwind). |
| `tests/` | Vitest tests. |

## Development

You need Node.js (version 20 or newer is recommended).

```sh
npm install
```

| Command | What it does |
| --- | --- |
| `npm run build:extension` | Rebuilds `extension/content.js` from `src/utils/rtlUtils.ts` and `extension/src/content.ts`. |
| `npm test` | Runs the Vitest tests. |
| `npm run lint` | Type-checks the project with `tsc`. |
| `npm run dev` | Starts the demo page at http://localhost:3000. |
| `npm run build` | Rebuilds the extension, then builds the demo page into `dist/`. |

After you change `rtlUtils.ts` or `content.ts`, run `npm run build:extension` and commit the regenerated `extension/content.js`. `npm test` fails if the committed bundle is out of date, so the extension can't silently drift from the source.

The tests cover:

- `rtlUtils.test.ts`: block selection, the mostly-Arabic rule, skipping author-set `dir`, ignored tags, and never flipping `<body>`.
- `scriptRanges.test.ts`: Arabic, Persian and Urdu characters are detected, and Hebrew and other scripts are not.
- `extensionBundle.test.ts`: `extension/content.js` matches a fresh build.

## Demo page

`npm run dev` opens a playground for the detection logic. Edit the HTML in the **Source Document** box, then press **Re-scan work area** to run the same `runRTLFix` the extension uses on the preview below it. The log shows how many blocks were flipped and which tags they were. The reset button restores the sample content, and the **Snippet** button copies the built `extension/content.js` to your clipboard so you can paste it into any page's DevTools console to try it without installing the extension.

The demo page does not need an API key.
