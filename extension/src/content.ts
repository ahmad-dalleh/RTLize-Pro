/**
 * RTLize Pro content script entry. Bundled into extension/content.js by
 * `npm run build:extension`; edit this file and src/utils/rtlUtils.ts, not the bundle.
 */
import { runRTLFix } from '../../src/utils/rtlUtils';

const runFix = () => {
  const flipped = runRTLFix(document);
  if (flipped.length > 0) {
    console.log(`RTLize Pro: ${flipped.length} Arabic block(s) set to RTL`, flipped);
  }
};

// Run on load
runFix();

// Watch for dynamic content (Ajax/SPA)
let timeout: ReturnType<typeof setTimeout> | undefined;
const observer = new MutationObserver(() => {
  clearTimeout(timeout);
  timeout = setTimeout(runFix, 1000);
});

observer.observe(document.body, { childList: true, subtree: true, characterData: true });
