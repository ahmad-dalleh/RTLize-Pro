// Fetches Google Fonts stylesheets for the content script and popup, which
// avoids page CORS/CSP limits. Only Google Fonts CSS URLs are fetched, and only
// for messages from this extension.
const FONT_CSS_PREFIX = 'https://fonts.googleapis.com/css2?';

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action !== 'FETCH_FONT_CSS') return;

  if (sender.id !== chrome.runtime.id) return;
  if (typeof request.url !== 'string' || !request.url.startsWith(FONT_CSS_PREFIX)) {
    sendResponse({ success: false, error: 'Only Google Fonts stylesheets can be fetched.' });
    return;
  }

  fetch(request.url, { credentials: 'omit' })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.text();
    })
    .then((cssText) => {
      sendResponse({ success: true, cssText });
    })
    .catch((err) => {
      console.warn('Failed to fetch font CSS in background:', err);
      sendResponse({ success: false, error: err.toString() });
    });
  return true; // Keep the message channel open for the async response
});
