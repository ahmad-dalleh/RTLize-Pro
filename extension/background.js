chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "FETCH_FONT_CSS") {
    fetch(request.url)
      .then(response => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.text();
      })
      .then(cssText => {
        sendResponse({ success: true, cssText: cssText });
      })
      .catch(err => {
        console.warn("Failed to fetch font CSS in background:", err);
        sendResponse({ success: false, error: err.toString() });
      });
    return true; // Keep the message channel open for async response
  }
});
