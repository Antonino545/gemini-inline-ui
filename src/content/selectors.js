// Every selector that depends on Gemini's markup lives here, so a Gemini UI change is a
// one-file fix. When detection breaks, inspect gemini.google.com and update these first.
(function (root) {
  'use strict';

  // Labels Gemini uses on its "stop generating" button, per UI language (matched case-insensitively
  // as a substring of aria-label). Add a language here if blocks wait for the 10s fallback.
  const STOP_LABELS = ['Stop', 'Interrompi', 'Detener', 'Arrêter', 'Stopp', 'Interromper', 'Остановить', '停止', '중지'];
  const SEND_LABELS = ['Send', 'Invia', 'Enviar', 'Envoyer', 'Senden', 'Отправить', '送信', '发送', '보내기'];

  function ariaButtons(labels) {
    return labels.map((l) => `button[aria-label*="${l}" i]`).join(', ');
  }

  root.GeminiInlineUISelectors = Object.freeze({
    STOP_BUTTON: `${ariaButtons(STOP_LABELS)}, .stop-icon, button mat-icon[fonticon="stop"]`,
    SEND_BUTTON: `${ariaButtons(SEND_LABELS)}, button.send-button`,
    MODEL_RESPONSE: 'model-response, .model-response-text, [data-message-author-role="model"], message-content',
    // Gemini's custom code block element and the code inside it.
    CODE_BLOCK: 'code-block',
    CODE_IN_BLOCK: 'pre code, code',
    // Gemini's own Mermaid card. It draws the diagram and keeps a hidden copy of the source.
    NATIVE_MERMAID: 'mermaid-code-block',
    // Code here isn't part of a reply: the user's own message, the message box, our widgets.
    NOT_REPLY: 'user-query, rich-textarea, .giu-widget, .giu-loading-card, .giu-modal-overlay',
    // Generic fallback for code blocks rendered without <code-block>.
    PRE_CODE: 'pre > code',
    // Tried in order to read a block's language label.
    LANGUAGE_LABELS: Object.freeze([
      '.code-block-decoration span',
      '.code-block-decoration',
      '[data-test-id="code-block-language"]',
      '.header span'
    ]),
    // Where the manual "Render UI" button goes.
    CODE_HEADER: '.code-block-decoration, .header',
    // Gemini's message box, most specific first. Skip matches inside COMPOSER_EXCLUDE: our
    // widgets hold a textarea each, and so does a message being edited.
    COMPOSER_INPUTS: Object.freeze([
      'rich-textarea [contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea'
    ]),
    // An @mention in the composer ("@inline-ui" becomes a chip whose text has no "@").
    COMPOSER_MENTION: '[data-chip-raw-text]',
    COMPOSER_EXCLUDE: '.giu-widget, .giu-modal-overlay, user-query, model-response',
    COMPOSER_ANCHOR: 'rich-textarea',
    // The whole composer. Its Send button exists only while there is text to send.
    COMPOSER_AREA: 'input-area-v2',
    // The Gemini tool picked in the "+" menu (Canvas, Deep Research...). Its icon name is the same
    // in every language.
    SELECTED_TOOL: 'input-area-v2 .selected-item-gem-button',
    TOOL_ICON: 'mat-icon[fonticon]',
    // One per file attached to the message being written.
    ATTACHMENT_CHIP: 'uploader-file-preview'
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
