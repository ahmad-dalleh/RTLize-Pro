<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/e5dc801b-cb81-4a7c-adb6-d97cc345e69a

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Browser extension

`extension/` is a Chrome (MV3) extension. Load it unpacked from `chrome://extensions`.

The detection logic lives in `src/utils/rtlUtils.ts` and is shared by the demo app and the extension.
`extension/content.js` is generated from it, so after changing `rtlUtils.ts` or `extension/src/content.ts` run:

```
npm run build:extension
npm test
```

`npm test` fails if the committed `extension/content.js` is out of date.
