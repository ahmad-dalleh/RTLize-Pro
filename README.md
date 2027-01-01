# RTLize Pro

**[اقرأ هذا الملف بالعربية ← README.ar.md](README.ar.md)**

RTLize Pro is a Chrome extension (Manifest V3) that makes Arabic, Persian and Urdu text readable on sites that don't handle right-to-left scripts. It finds blocks of Arabic-script text and switches just those blocks to right-to-left, leaving the rest of the page layout alone. It can also swap the font used for Arabic-script text. Everything is turned on per site or per page from the extension's popup.

The popup is in Arabic by default, laid out right-to-left. The **English** button at the top switches it to English (and **العربية** switches back); the choice is remembered.

The repository also has a small React demo page where you can paste HTML and watch the same logic run on it.

## What it does

### The popup

Click the RTLize Pro icon in Chrome's toolbar. Each setting applies to the **Entire Site** or to **This Page Only**, depending on the scope you pick at the top.

- **Enable Auto-Fix** flips Arabic-script blocks automatically, as described below.
- **Select Element (RTL)** lets you click any element on the page to force it right-to-left. The choice is saved and re-applied on your next visit.
- **Select Element (LTR)** (available once auto-fix is on) lets you click an element to keep it left-to-right. Auto-fix never flips anything inside it.
- **Remove All Manual Edits** clears your RTL and LTR picks for the current scope.
- **Enable Font Change** swaps the font used for Arabic-script characters only, using one of 44 Arabic Google Fonts (or the system default). Each font is listed with its Arabic and Latin name, written in that font, so you can see how it looks before picking it, and lets you scale its size from 70% to 180%. Latin text keeps the page's own font.

Turning a setting on or off reloads the tab. On sites where nothing is turned on, the extension does nothing and doesn't watch the page.

When font change is on, the font stylesheet is downloaded from Google Fonts (`fonts.googleapis.com` and `fonts.gstatic.com`). Nothing else leaves your browser. Settings are stored in `chrome.storage.local`.

### Auto-fix

When auto-fix is on for a page, the content script:

1. Walks the page's text and finds text nodes that contain Arabic-script characters. Text inside `<script>`, `<style>`, `<noscript>`, `<template>` and `<svg>` is ignored.
2. For each one, finds the nearest block-level container (a `<p>`, `<li>`, `<div>`, `<td>` and so on). It never goes up to `<html>` or `<body>`, so the whole page is never flipped.
3. Flips that block only if its text is mostly Arabic script, meaning there are at least as many Arabic-script letters as Latin letters, or the text opens in Arabic and quotes long English terms (at least two Arabic words, and one for every two English words). An English paragraph that quotes one Arabic word stays left-to-right.
4. Skips blocks where the page author already set a `dir` attribute, and blocks inside an element you set to LTR.
5. Sets `dir="rtl"`, `direction: rtl` and `text-align: right` on the block and marks it with `data-rtlfree="rtl"` so it isn't processed twice.

It runs once when the page has loaded, then watches the page with a `MutationObserver` and re-runs half a second after content stops changing (and at least every two seconds on pages that never stop changing), so text loaded later by Ajax or single-page apps is picked up too.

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

`extension/content.js` is committed, so you don't need to build anything to install it. Nothing happens on a site until you turn something on in the popup.

When it flips something, it logs `RTLize Pro: N Arabic block(s) set to RTL` in the page's DevTools console.

## Project layout

| Path | What it is |
| --- | --- |
| `src/utils/rtlUtils.ts` | All detection and flipping logic. The single source of truth. |
| `extension/src/content.ts` | Content script source: per-site settings, auto-fix, the element picker and the Arabic font. |
| `extension/content.js` | Generated bundle of the two files above. Do not edit by hand. |
| `extension/popup.html`, `extension/popup.js` | The toolbar popup. |
| `extension/fonts.js` | The Arabic font list: Google Fonts name, Arabic name, and a short note in each language. |
| `extension/background.js` | Service worker that downloads Google Fonts stylesheets. It only fetches `https://fonts.googleapis.com/css2?` URLs. |
| `extension/manifest.json` | Chrome extension manifest. Its name and description come from `_locales`. |
| `extension/_locales/en`, `extension/_locales/ar` | English and Arabic text for the popup and the store name and description (`chrome.i18n`). |
| `extension/src/snippet.ts` | Source of the demo's copyable console snippet. |
| `src/generated/snippet.js` | Generated bundle of the snippet. Do not edit by hand. |
| `scripts/build-extension.mjs` | esbuild script that produces both generated bundles. |
| `scripts/package-extension.mjs` | Builds the store zips (Chrome/Edge/Opera, Firefox, and the source zip Firefox reviewers ask for) into `release/`. |
| `store/` | Store listing texts (English and Arabic), permission justifications and store images. |
| `PRIVACY.md` | Privacy policy (English and Arabic), linked from the store listing. |
| `src/App.tsx` | Demo page (React, Vite, Tailwind). |
| `tests/` | Vitest tests. |

## Development

You need Node.js (version 20 or newer is recommended).

```sh
npm install
```

| Command | What it does |
| --- | --- |
| `npm run build:extension` | Rebuilds `extension/content.js` and `src/generated/snippet.js` from their sources. |
| `npm test` | Runs the Vitest tests. |
| `npm run lint` | Type-checks the project with `tsc`. |
| `npm run dev` | Starts the demo page at http://localhost:3000. |
| `npm run build` | Rebuilds the extension, then builds the demo page into `dist/`. |
| `npm run package:extension` | Rebuilds the extension and writes the store zips to `release/` (see [Publishing](#publishing-to-other-browser-stores)). |

After you change `rtlUtils.ts`, `content.ts` or `snippet.ts`, run `npm run build:extension` and commit the regenerated files. `npm test` fails if a committed bundle is out of date, so the extension can't silently drift from the source.

The tests cover:

- `rtlUtils.test.ts`: block selection, the mostly-Arabic rule, skipping author-set `dir` and LTR areas, ignored tags, and never flipping `<body>`.
- `contentScript.test.ts`: the content script with a mocked `chrome` API: nothing happens when a site is off, auto-fix, manual RTL and LTR picks, the element picker, and the Arabic font.
- `scriptRanges.test.ts`: Arabic, Persian and Urdu characters are detected, and Hebrew and other scripts are not.
- `extensionBundle.test.ts`: both generated bundles match a fresh build.
- `extensionLocales.test.ts`: English and Arabic have the same messages, every message the popup and manifest use exists, store length limits, and the store zip.

## Translations

Popup text lives in `extension/_locales/<language>/messages.json`. To change a label, edit both `en` and `ar`. The popup loads these files itself (so it can switch language without changing Chrome's language), and Chrome uses them for the extension's name and description. In `popup.html`, an element with `data-i18n="key"` gets its text from that key (`data-i18n-title` and `data-i18n-alt` set the tooltip and image text). In `popup.js`, use `msg('key')`. The tests fail if a key is missing from either language.

## Publishing to the Chrome Web Store

1. Raise `version` in `extension/manifest.json` (every upload needs a higher version).
2. Run `npm run package:extension`.
3. Upload `release/rtlize-pro-<version>.zip` in the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
4. Fill in the listing from [`store/LISTING.md`](store/LISTING.md) and use the privacy policy link it gives.

## Publishing to other browser stores

`npm run package:extension` writes three files to `release/`:

| File | Upload to |
| --- | --- |
| `rtlize-pro-<version>.zip` | Chrome Web Store, [Microsoft Edge Add-ons](https://partner.microsoft.com/dashboard/microsoftedge/overview), [Opera add-ons](https://addons.opera.com/developer/). Brave and Vivaldi install straight from the Chrome Web Store. |
| `rtlize-pro-<version>-firefox.zip` | [Firefox Add-ons (AMO)](https://addons.mozilla.org/developers/). |
| `rtlize-pro-<version>-source.zip` | AMO's "source code" step: `content.js` is bundled by esbuild, so reviewers need the source. |

The Firefox zip has the same files with a different `manifest.json`: `background.scripts` instead of `background.service_worker` (Firefox has no extension service workers), and `browser_specific_settings.gecko` with the add-on ID and `data_collection_permissions: none`. It also leaves out `scripting` and `<all_urls>`, which the other browsers need to restart the extension in open tabs after an update. Never change the add-on ID (`GECKO_ID` in `scripts/package-extension.mjs`) after the first upload.

To rebuild the source zip for AMO reviewers: unzip it, then run `npm ci` and `npm run package:extension` (Node.js 20 or newer). `release/rtlize-pro-<version>-firefox.zip` is the result; its `content.js` matches the uploaded one.

## Demo page

`npm run dev` opens a playground for the detection logic. Edit the HTML in the **Source Document** box, then press **Re-scan work area** to run the same `runRTLFix` the extension uses on the preview below it. The log shows how many blocks were flipped and which tags they were. The reset button restores the sample content, and the **Snippet** button copies `src/generated/snippet.js` (the same auto-fix logic, without the extension parts) to your clipboard so you can paste it into any page's DevTools console to try it without installing the extension.

The demo page does not need an API key.
