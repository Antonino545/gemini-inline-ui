// Turns what content.js reports about the open Gemini tab into one line for the popup, and into
// text the user can paste in a bug report. Counts and settings only: nothing from the chat.
(function (root) {
  'use strict';

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // `report` is null when the tab is Gemini but nothing answered.
  function summarizeHealth(isGeminiTab, report) {
    if (!isGeminiTab) {
      return { level: 'idle', title: 'Open Gemini to use it', detail: 'Widgets appear in chats on gemini.google.com.' };
    }
    if (!report) {
      return { level: 'warn', title: 'Not running in this tab', detail: 'Reload the Gemini tab to start the extension.' };
    }
    const widgets = report.widgets || { ok: 0, loading: 0, error: 0 };
    if (!report.responses && (report.codeBlocks || report.plainCode)) {
      return {
        level: 'error',
        title: 'Gemini’s page has changed',
        detail: 'There is code here, but the extension can’t find Gemini’s replies. Check for an update, or report it with the diagnostics.'
      };
    }
    if (report.responses && !report.composer) {
      return {
        level: 'warn',
        title: 'Message box not found',
        detail: 'Widgets still work, but Auto-UI and the buttons above the message box may be missing.'
      };
    }
    if (widgets.error) {
      return {
        level: 'warn',
        title: `${plural(widgets.error, 'widget')} could not be drawn`,
        detail: 'Use “Fix with Gemini” on the widget, or copy the diagnostics to report it.'
      };
    }
    const drawn = widgets.ok + widgets.loading;
    return {
      level: 'ok',
      title: 'Working in this tab',
      detail: drawn ? `${plural(drawn, 'widget')} in this chat.` : 'No widgets in this chat yet.'
    };
  }

  function formatDiagnostics(info) {
    const { version, browser, isGeminiTab, report, summary } = info;
    const lines = [`Gemini Inline UI ${version}`, `Browser: ${browser}`, `Status: ${summary.title}`];
    if (!isGeminiTab) lines.push('Tab: not Gemini');
    else if (!report) lines.push('Tab: Gemini, no answer from the page');
    else {
      const w = report.widgets || {};
      lines.push(
        `Page language: ${report.language || 'unknown'}`,
        `Found: replies ${report.responses}, code blocks ${report.codeBlocks}, plain code ${report.plainCode}, message box ${report.composer ? 'yes' : 'no'}, send button ${report.sendButton ? 'yes' : 'no'}`,
        `Widgets: ${w.ok || 0} ok, ${w.loading || 0} loading, ${w.error || 0} failed${w.failedFormats && w.failedFormats.length ? ` (${w.failedFormats.join(', ')})` : ''}`,
        `Settings: ${Object.entries(report.settings || {}).map(([k, v]) => `${k}=${v}`).join(', ')}`
      );
    }
    return lines.join('\n');
  }

  const api = { summarizeHealth, formatDiagnostics };
  root.GeminiInlineHealth = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
