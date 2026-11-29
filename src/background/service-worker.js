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

// ---------- New-version check ----------
// Once a day (and when Chrome starts) asks GitHub for the latest release. When it is newer
// than this copy, the toolbar icon shows a "NEW" badge and the popup offers the download.
// Users can turn this off in the popup ("checkUpdates").

importScripts('../shared/update-check.js');
const Update = self.GeminiInlineUpdate;
const UPDATE_ALARM = 'giu-update-check';

function showUpdateBadge(update) {
  chrome.action.setBadgeText({ text: update ? 'NEW' : '' });
  if (update) chrome.action.setBadgeBackgroundColor({ color: '#8b5cf6' });
  chrome.action.setTitle({
    title: update ? `Gemini Inline UI: version ${update.version} is available` : 'Gemini Inline UI'
  });
}

async function updateChecksEnabled() {
  const { checkUpdates } = await chrome.storage.local.get({ checkUpdates: true });
  return checkUpdates !== false;
}

async function checkForUpdate() {
  if (!(await updateChecksEnabled())) {
    showUpdateBadge(null);
    return;
  }
  const current = chrome.runtime.getManifest().version;
  try {
    const res = await fetch(Update.LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      credentials: 'omit'
    });
    if (!res.ok) return; // rate-limited or offline: keep the last result
    const release = Update.parseLatestRelease(await res.json());
    if (!release) return;
    const record = { checkedAt: Date.now(), latest: release.version, url: release.url };
    await chrome.storage.local.set({ [Update.STORAGE_KEY]: record });
    showUpdateBadge(Update.pendingUpdate(record, current));
  } catch (err) {
    console.warn('[Gemini Inline UI] update check failed:', err && err.message);
  }
}

async function refreshBadgeFromStorage() {
  const stored = (await chrome.storage.local.get(Update.STORAGE_KEY))[Update.STORAGE_KEY];
  const enabled = await updateChecksEnabled();
  showUpdateBadge(enabled ? Update.pendingUpdate(stored, chrome.runtime.getManifest().version) : null);
}

function startUpdateChecks() {
  chrome.alarms.create(UPDATE_ALARM, {
    delayInMinutes: Update.CHECK_EVERY_MINUTES,
    periodInMinutes: Update.CHECK_EVERY_MINUTES
  });
  checkForUpdate();
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UPDATE_ALARM) checkForUpdate();
});

chrome.runtime.onStartup.addListener(() => {
  refreshBadgeFromStorage();
  startUpdateChecks();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.checkUpdates) return;
  if (changes.checkUpdates.newValue === false) showUpdateBadge(null);
  else checkForUpdate();
});

chrome.runtime.onInstalled.addListener(() => {
  injectIntoOpenGeminiTabs();
  // After an update the stored "new version" may now be the installed one.
  refreshBadgeFromStorage();
  startUpdateChecks();
});
