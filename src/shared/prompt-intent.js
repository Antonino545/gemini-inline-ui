// Decides whether Auto-UI should add the @inline-ui mention to a message. Pure, no DOM.
// The message is split into words, so rules can look at word order and distance ("don't use any
// charts", "write a short email") and accents, punctuation and languages without spaces work.
// When nothing matches the answer is yes: the Skill itself still lets Gemini answer in plain text.
(function (root) {
  'use strict';

  const BREAK = '|'; // punctuation: a phrase never continues across it
  const EDGE_WORDS = 40; // a request sits at the start or end of a message, not inside pasted text

  // Gemini's own tools, by the icon name of the button shown in the composer (the same in every
  // language). Search only finds facts; the others decide the form of the answer themselves.
  const TOOL_NAMES = Object.freeze({
    search: 'Search Google',
    image_create: 'Create image',
    movie: 'Create video',
    music: 'Create music',
    canvas: 'Canvas',
    deep_research: 'Deep Research',
    guided_learning: 'Guided Learning'
  });
  const COMPATIBLE_TOOLS = new Set(['search']);

  const set = (words) => new Set(words.split(/\s+/));
  const phrases = (list) => list.split(',').map((p) => p.trim().split(/\s+/));

  const VISUAL = set(
    'widget widgets ui interface chart charts graph graphs diagram diagrams plot plots table tables timeline gantt ' +
    'dashboard flowchart simulator simulation interactive visual visually visualize visualise mindmap ' +
    'grafico grafici diagramma diagrammi tabella tabelle interfaccia simulatore simulazione interattivo interattiva ' +
    'visivo visiva visualizza mappa'
  );
  const EXPLAIN = set('explain explains step steps compare how why spiega spiegami spiegare passo passi confronta come perche');
  const NEGATIVES = set('no without senza nessun nessuna niente');
  const NOT = set('not non dont');
  const USE = set('use make draw show add include create insert give want need usare fare disegnare mostrare aggiungere creare inserire mettere voglio');

  const POLITE = set(
    'please can could would you i me mi hey hi hello gemini now ok okay just help need want to like ' +
    'puoi potresti per favore ciao ora adesso aiutami a vorrei devi'
  );
  const SMALL_TALK = set(
    'hi hello hey ciao salve buongiorno buonasera good morning evening night day how are you doing today come stai va oggi ' +
    'thanks thank grazie mille tante so much very a lot for the your help per l aiuto tuo ok okay perfect perfetto great ottimo ' +
    'yes si no bye it is s all i everything tutto bene fine and e tu that'
  );

  const TRANSFORM = set('translate traduci traducimi tradurre rewrite riscrivi riscrivimi rephrase paraphrase proofread correggi correggimi');
  const WRITE = set('write draft compose scrivi scrivimi scrivere implement implementa code');
  const PROSE = set(
    'email emails mail letter message essay poem story song caption tweet post cv ' +
    'lettera messaggio tema poesia storia racconto canzone didascalia'
  );
  const CODE = set('function script class regex query sql method snippet funzione classe metodo');
  const APP = set('html app webpage page pagina');

  const MAKE = set('generate create draw make paint compose genera generami crea creami disegna disegnami fai fammi');
  const MEDIA = set('image images picture photo illustration logo video song music immagine immagini foto illustrazione canzone musica');
  // "an image classifier" or "a video script" is not a request for an image or a video.
  const MEDIA_NOT = set('classifier classification gallery processing recognition editor player script file files format compression upload dataset model');

  const QUIZ_WORDS = set('quiz testami interrogami esercitami esercitazione flashcard flashcards');
  const QUIZ_PHRASES = phrases(
    'test me, quiz me, exam me, question me, mock exam, practice exam, sample exam, flash cards, domande a risposta, ' +
    'mettimi alla prova, una verifica, verifica su, verifica sul, verifica sui, verifica sulla, verifica sulle, verifica sugli'
  );
  const PLAIN_PHRASES = phrases('plain text, text only, only text, just text, solo testo, soltanto testo, testo semplice, ascii art');
  const SHORT_PHRASES = phrases('yes or no, si o no, one word, una parola');
  const COUNT = set('a one two three 1 2 3 un una due tre');
  const SENTENCE = set('sentence sentences line lines word words frase frasi riga righe parola parole');

  // "Plan my exam" is a study plan, not a request for a quiz.
  const STUDY_PLAN_RE = /\b(?:(?:study|revision|exam|learning) (?:plan|schedule|roadmap)|plan\b.{0,40}\b(?:study|exams?|revision)|pian(?:o|ifica\w*)\b.{0,40}\b(?:studi\w*|esam[ei])|programma di studio|go deeper into)\b/i;
  const NO_SPACES_RE = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/;

  let segmenter;
  function segment(text) {
    if (segmenter === undefined) {
      segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
    }
    if (!segmenter) return text.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu) || [];
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }

  /** Lower-case words without accents, with BREAK where there was punctuation. */
  function tokenize(text) {
    const clean = String(text || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
      .replace(/n['’]t\b/g, ' not')
      .replace(/['’_-]/g, ' ');
    const out = [];
    segment(clean).forEach((part) => {
      if (/[\p{L}\p{N}]/u.test(part)) out.push(part);
      else if ((/\n/.test(part) || part.trim()) && out.length && out[out.length - 1] !== BREAK) out.push(BREAK);
    });
    if (out[out.length - 1] === BREAK) out.pop();
    return out;
  }

  /** Index of a word from `words` within `distance` tokens after `from`, or -1. */
  function next(tokens, from, words, distance) {
    for (let i = from + 1; i <= from + distance && i < tokens.length && tokens[i] !== BREAK; i++) {
      if (words.has(tokens[i])) return i;
    }
    return -1;
  }

  const follows = (tokens, first, second, distance) =>
    tokens.some((t, i) => first.has(t) && next(tokens, i, second, distance) !== -1);
  const hasPhrase = (tokens, list) =>
    list.some((p) => tokens.some((_, i) => p.every((word, k) => tokens[i + k] === word)));

  /** The visual words the user asks for and the ones they rule out ("no charts"). */
  function visualWords(tokens) {
    const refused = new Set();
    tokens.forEach((t, i) => {
      let from = -1;
      if (NEGATIVES.has(t)) from = i;
      else if (NOT.has(t)) from = next(tokens, i, USE, 2);
      if (from === -1) return;
      // "no charts or tables": every visual word close by is ruled out.
      for (let at = next(tokens, from, VISUAL, 3); at !== -1; at = next(tokens, at, VISUAL, 2)) refused.add(at);
    });
    return { refused: refused.size > 0, wanted: tokens.some((t, i) => VISUAL.has(t) && !refused.has(i)) };
  }

  function wantsMedia(tokens) {
    return tokens.some((t, i) => {
      if (!MAKE.has(t)) return false;
      const at = next(tokens, i, MEDIA, 3);
      return at !== -1 && !MEDIA_NOT.has(tokens[at + 1]);
    });
  }

  /**
   * @param {string} text the message about to be sent
   * @param {string[]} [tools] icon names of the Gemini tools selected in the composer
   * @returns {{ apply: boolean, reason: string }}
   */
  function decide(text, tools) {
    const no = (reason) => ({ apply: false, reason });
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (blockingTool(tools)) return no('tool');
    if (
      /@inline-ui\b/i.test(trimmed) ||
      /do not (?:generate an image|open canvas)/i.test(trimmed) ||
      /<!--\s*gemini-ui\s*-->/i.test(trimmed) ||
      trimmed.includes('```')
    ) return no('explicit');

    const all = tokenize(trimmed);
    const tokens = all.length > EDGE_WORDS * 2 ? all.slice(0, EDGE_WORDS).concat(BREAK, all.slice(-EDGE_WORDS)) : all;
    const words = tokens.filter((t) => t !== BREAK);
    const visual = visualWords(tokens);

    if ((visual.refused && !visual.wanted) || hasPhrase(tokens, PLAIN_PHRASES)) return no('plain-text');
    if (!STUDY_PLAN_RE.test(trimmed) && (words.some((t) => QUIZ_WORDS.has(t)) || hasPhrase(tokens, QUIZ_PHRASES))) return no('quiz');
    if (wantsMedia(tokens)) return no('media');
    if (visual.wanted && words.length > 1) return { apply: true, reason: 'visual' };

    if (words.length < 3 || (trimmed.length < 15 && !NO_SPACES_RE.test(trimmed))) return no('short');
    if (words.every((t) => SMALL_TALK.has(t))) return no('small-talk');
    if (follows(tokens, COUNT, SENTENCE, 1) || hasPhrase(tokens, SHORT_PHRASES)) return no('short-answer');

    let start = 0;
    while (start < tokens.length && (tokens[start] === BREAK || POLITE.has(tokens[start]))) start++;
    if (TRANSFORM.has(tokens[start])) return no('text-task');
    if (WRITE.has(tokens[start])) {
      if (next(tokens, start, PROSE, 4) !== -1) return no('text-task');
      if (next(tokens, start, CODE, 4) !== -1 && !words.some((t) => EXPLAIN.has(t) || APP.has(t))) return no('code');
    }
    return { apply: true, reason: 'default' };
  }

  /** The selected Gemini tool that Auto-UI must not interfere with, or null. */
  function blockingTool(tools) {
    return (tools || []).find((t) => !COMPATIBLE_TOOLS.has(t)) || null;
  }

  const toolName = (tool) => TOOL_NAMES[tool] || 'the selected tool';

  const api = { tokenize, decide, blockingTool, toolName };
  root.GeminiInlinePromptIntent = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
