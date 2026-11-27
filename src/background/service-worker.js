// Re-injects the content scripts into Gemini tabs that are already open when the extension
// is installed, reloaded or updated.
//
// Chrome only injects manifest content scripts into pages loaded *after* install. Tabs that
// were already open keep the previous copy, which is cut off from the extension ("Extension
// context invalidated") and stops itself, so those tabs silently lose the chips, Auto-UI
// and widgets until the user refreshes. content.js cleans up the old copy's UI on start.

async function injectIntoOpenGeminiTabs() {
  const manifest = chrome.runtime.getManifest();
  const entry = (manifest.content_scripts || [])[0];
  if (!entry) return;
  const tabs = await chrome.tabs.query({ url: entry.matches });
  await Promise.all(
    tabs.map(async (tab) => {
      if (tab.id === undefined || tab.discarded) return;
      try {
        if (entry.css && entry.css.length) {
          await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: entry.css });
        }
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: entry.js });
      } catch (err) {
        // Tab closed, still loading an error page, or not yet granted: it will get the
        // scripts normally on its next load.
        console.warn('[Gemini Inline UI] could not re-inject into tab', tab.id, err && err.message);
      }
    })
  );
}

chrome.runtime.onInstalled.addListener(() => {
  injectIntoOpenGeminiTabs();
});
