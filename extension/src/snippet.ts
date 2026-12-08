/**
 * Console snippet for trying the detection logic on any page without installing
 * the extension (the demo's "Snippet" button copies it). Bundled into
 * src/generated/snippet.js by `npm run build:extension`; it uses no chrome.* APIs.
 */
import { runRTLFix } from '../../src/utils/rtlUtils';

const flipped = runRTLFix(document);
console.log(`RTLize Pro: ${flipped.length} Arabic block(s) set to RTL`, flipped);
