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

  // Word lists cover English, Italian, Spanish, French, German and Portuguese (the languages in
  // selectors.js). They hold words as `tokenize` returns them: lower case, no accents.
  const VISUAL = set(
    'widget widgets ui interface chart charts graph graphs diagram diagrams plot plots table tables timeline gantt ' +
    'dashboard flowchart simulator simulation interactive visual visuals visually visualize visualise visualization mindmap ' +
    'grafico grafici diagramma diagrammi tabella tabelle interfaccia simulatore simulazione interattivo interattiva ' +
    'visivo visiva visuale visuali visualmente visualizza mappa schema schemi ' +
    'graficos grafica graficas diagrama diagramas tabla tablas esquema esquemas simulador interactivo interactiva visualiza ' +
    'graphique graphiques diagramme diagrammes tableau tableaux schemas simulateur interactif ' +
    'diagramm grafik grafiken tabellen schaubild zeitstrahl interaktiv interaktive visualisiere ' +
    'tabela tabelas interativo interativa'
  );
  // "graph paper" and "table tennis" are not requests for a graph or a table.
  const VISUAL_NOT = set('paper tennis salt manners reservation booking');
  const VISUAL_VERBS = set('plot graph chart visualize visualise visualizza visualiza visualisiere');
  const EXPLAIN = set(
    'explain explains step steps compare how why describe spiega spiegami spiegare passo passi confronta come perche descrivi ' +
    'explica explicame compara explique expliquez erklare erklar vergleiche describe decris beschreibe descreva'
  );
  const QUESTION = set(
    'how why what which when where who come perche cosa quale quali quanto quando dove chi como que cual cuales cuanto ' +
    'comment pourquoi quel quelle quels quelles quoi combien wie warum was welche welcher welches wann wo wer qual quais'
  );
  const AND = set('and then but e ed poi ma y luego et puis und dann depois');
  const WITH = set('with include includes including plus con incluyendo avec mit com');
  const IN = set('in into within using con en dans auf mit em');
  const NEGATIVES = set('no without senza nessun nessuna niente sin ningun ninguna sans aucun aucune pas ohne kein keine keinen sem nenhum nenhuma');
  const AVOID = set('avoid skip evita evitare evitando evite evitez vermeide');
  const NOT = set('not non dont no nao nicht never mai nunca jamais nie');
  const USE = set(
    'use make draw show add include create insert give want need usare fare disegnare mostrare aggiungere creare inserire mettere voglio ' +
    'uses usar quiero hagas utilise utiliser verwende benutze quero faca'
  );

  const POLITE = set(
    'please can could would you i me mi hey hi hello gemini now ok okay just help need want to like kindly ' +
    'puoi potresti per favore ciao ora adesso aiutami a vorrei devi ' +
    'por favor puedes podrias hola s il te vous plait peux pouvez tu bonjour bitte kannst konntest du hallo pode poderia voce ola'
  );
  const SMALL_TALK = set(
    'hi hello hey ciao salve buongiorno buonasera good morning evening night day how are you doing today come stai va oggi ' +
    'thanks thank grazie mille tante so much very a lot for the your help helps helped per l aiuto tuo ok okay perfect perfetto great ottimo ' +
    'yes si no bye it is s all i everything tutto bene fine and e tu that sei stato stata utile molto ' +
    'hola buenos buenas dias tardes noches muchas gracias eso es todo perfecto ' +
    'bonjour bonsoir merci beaucoup bonne soiree journee c est tout parfait ' +
    'hallo guten morgen tag abend vielen dank danke schon das ist perfekt alles ' +
    'ola bom boa dia tarde noite muito obrigado obrigada isso perfeito tudo'
  );

  const TRANSFORM = set(
    'translate traduci traducimi tradurre rewrite riscrivi riscrivimi rephrase paraphrase proofread correggi correggimi ' +
    'traduce traduceme traducir reescribe traduis traduisez traduire reecris reformule reformulez ubersetze ubersetz ubersetzen ' +
    'traduza traduzir reescreva'
  );
  // These need a piece of text as their object: "fix the grammar", not "fix my budget".
  const REWORK = set(
    'fix correct improve shorten polish simplify edit check migliora accorcia semplifica controlla ' +
    'corrige corrigez mejora acorta ameliore raccourcis korrigiere verbessere kurze corrija melhore encurte'
  );
  const TEXT = set(
    'grammar spelling punctuation wording tone typo typos paragraph sentence sentences text texts ' +
    'testo frase paragrafo grammatica ortografia punteggiatura texto parrafo gramatica texte phrase paragraphe grammaire orthographe ' +
    'satz absatz grammatik rechtschreibung'
  );
  const WRITE = set(
    'write draft compose reply respond scrivi scrivimi scrivere rispondi implement implementa code ' +
    'escribe escribeme redacta responde ecris ecrivez redige reponds schreibe schreib verfasse antworte escreva responda'
  );
  const PROSE = set(
    'email emails mail letter message essay poem story song caption tweet post cv haiku speech lyrics ' +
    'lettera messaggio tema poesia storia racconto canzone didascalia discorso ' +
    'correo carta mensaje poema cuento cancion discurso courriel lettre poeme chanson discours ' +
    'nachricht gedicht geschichte lied mensagem conto'
  );
  const TELL = set('tell raccontami dimmi cuentame raconte erzahl erzahle conte');
  const JOKE = set('joke jokes barzelletta barzellette chiste blague witz piada');
  const CODE = set('function script class regex query sql method snippet funzione classe metodo funcion fonction funktion funcao');
  // "Create a class schedule" is not code, so only these count after "create" or "make".
  const MADE_CODE = set('function script regex query sql snippet funzione funcion fonction funktion funcao');
  const APP = set('html app webpage page pagina');
  const REPAIR = set('fix debug solve refactor risolvi correggi arregla corrige corriger behebe korrigiere corrija');
  const FAULT = set('bug bugs error code function script exception codice errore codigo erreur fehler erro');

  // English puts the head noun last ("an image classifier"), so after an English verb the media
  // word must end the phrase or be followed by one of these.
  const MAKE_EN = set('generate create draw make paint compose design');
  const MAKE_OTHER = set(
    'genera generami crea creami disegna disegnami fai fammi haz hazme dibuja dibujame disena fais cree creez dessine genere generez ' +
    'erstelle erstell generiere zeichne mach faca crie gere desenhe'
  );
  const GIVE = set('give want need ask dammi voglio vorrei quiero dame veux donne pose gib mochte quero');
  const EDIT = set('edit retouch enhance modifica ritocca edita retouche modifie bearbeite edite');
  const INDEFINITE = set('a an some un una uno une ein eine einen um uma');
  const MEDIA = set(
    'image images picture photo illustration logo video song music immagine immagini foto illustrazione canzone musica ' +
    'imagen imagenes cancion photos chanson musique bild bilder imagem imagens'
  );
  const PHOTOREAL = set('photorealistic fotorealistico fotorealistica fotorrealista photorealiste fotorealistisches');
  const MEDIA_NEXT = set('of about with for showing that in on from to where at and or please like based as using');
  // "an image classifier" or "a video script" is not a request for an image or a video.
  const MEDIA_NOT = set('classifier classification gallery processing recognition editor player script file files format compression upload dataset model');

  const QUIZ_WORDS = set('quiz esercitazione flashcard flashcards karteikarten cuestionario');
  const QUIZ_PHRASES = phrases(
    'test me, quiz me, exam me, question me, mock exam, practice exam, sample exam, flash cards, domande a risposta, ' +
    'testami, interrogami, esercitami, mettimi alla prova, una verifica, verifica su, verifica sul, verifica sui, verifica sulla, ' +
    'verifica sulle, verifica sugli, multiple choice, scelta multipla, opcion multiple, choix multiple, multipla escolha, ' +
    'hazme un examen, preguntame, interroge moi, teste moi, frag mich ab, teste mich, me teste'
  );
  const QUESTIONS = set('questions domande preguntas fragen perguntas');
  const QUESTIONS_NEXT = set('on about di su sul sulla sui sulle de sobre sur uber zu');
  const PLAIN_PHRASES = phrases(
    'plain text, text only, only text, just text, solo testo, soltanto testo, testo semplice, ascii art, ' +
    'solo texto, texto plano, texte seulement, texte brut, nur text, reiner text, apenas texto, somente texto'
  );
  const SHORT_PHRASES = phrases(
    'yes or no, si o no, oui ou non, ja oder nein, sim ou nao, answer briefly, rispondi brevemente, responde brevemente, ' +
    'reponds brievement, antworte kurz, responda brevemente'
  );
  const COUNT = set('one two three single 1 2 3 un una uno due tre dos tres une deux trois ein einem zwei drei um uma dois duas a');
  const SENTENCE = set(
    'sentence sentences word words frase frasi parola parole frases palabra palabras phrase phrases mot mots satz satzen wort worten palavra palavras'
  );
  const LINE = set('line lines riga righe linea lineas ligne lignes zeile zeilen linha linhas');
  const OF = set('of di de du von');

  // Things Gemini does or looks up, where a widget has nothing to show.
  const COMMAND_PHRASES = phrases(
    'remind me, wake me, set a timer, set an alarm, set a reminder, ricordami, svegliami, imposta un timer, imposta una sveglia, metti una sveglia, ' +
    'recuerdame, pon un temporizador, pon una alarma, rappelle moi, reveille moi, mets un minuteur, erinnere mich, weck mich, stelle einen timer, me lembre, lembre me'
  );
  const PLAY = set('play riproduci metti pon reproduce joue spiel spiele toca toque');
  const PLAYABLE = set('music song songs playlist album spotify musica canzone canzoni cancion musique chanson musik lied');
  const FACT_PHRASES = phrases(
    'how do you say, how do i say, come si dice, como se dice, comment dit on, wie sagt man, como se diz, what time is it, che ore sono, ' +
    'synonym for, synonyms for, another word for, sinonimo di, sinonimo de, synonyme de, synonym fur'
  );
  const MEANING_RE = /^(?:what does (\S+) mean|(?:che )?cosa significa (\S+)|(?:o )?que significa (\S+)|que veut dire (\S+)|was bedeutet (\S+))$/;
  const FACT_WORDS = 9;

  // "Plan my exam" is a study plan, not a request for a quiz.
  const STUDY_PLAN_RE = /\b(?:(?:study|revision|exam|learning) (?:plan|schedule|roadmap)|plan\b.{0,40}\b(?:study|exams?|revision)|pian(?:o|ifica\w*)\b.{0,40}\b(?:studi\w*|esam[ei])|programma di studio|plan de estudios?|plan d['’][eé]tudes?|lernplan|plano de estudos?|go deeper into)\b/i;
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

  const hasPhrase = (tokens, list) => phraseAt(tokens, list) !== -1;
  function phraseAt(tokens, list, only) {
    return tokens.findIndex((_, i) => (only === undefined || i === only) &&
      list.some((p) => p.every((word, k) => tokens[i + k] === word)));
  }

  /** True when one of the `distance` words before `at`, in the same phrase, is in `words`. */
  function before(tokens, at, words, distance) {
    for (let i = at - 1; i >= 0 && i >= at - distance && tokens[i] !== BREAK; i--) {
      if (words.has(tokens[i])) return true;
    }
    return false;
  }

  /** "How do I make a video": the word at `at` is part of a question, not something to do. */
  function isAsked(tokens, at) {
    for (let i = at - 1; i >= 0 && tokens[i] !== BREAK && !AND.has(tokens[i]); i--) {
      if (QUESTION.has(tokens[i]) && tokens[i + 1] !== 'about') return true;
    }
    return false;
  }

  /**
   * The visual words the user asks for and the ones they rule out ("no charts").
   * With `strict` a word only counts when it is an addition ("with a chart", "and plot it"):
   * in "write an email about our dashboard" it is the subject.
   */
  function visualWords(tokens, strict) {
    const refused = new Set();
    tokens.forEach((t, i) => {
      let from = -1;
      let reach = 3;
      if (t === 'no') reach = 2; // "no entiendo este grafico" refuses nothing
      if (NEGATIVES.has(t)) {
        // The sine in "sin x", not the Spanish "without".
        const isSine = t === 'sin' && (tokens[i + 1] || '').length < 2;
        const whyNot = t === 'pas' && tokens[i - 1] === 'pourquoi';
        if (!isSine && !whyNot) from = i;
      } else if (AVOID.has(t) && !isAsked(tokens, i)) from = i;
      if (from === -1 || next(tokens, from, VISUAL, reach) === -1) {
        if (!NOT.has(t)) return;
        from = next(tokens, i, USE, 2);
        reach = 3;
      }
      if (from === -1) return;
      // "no charts or tables": every visual word close by is ruled out.
      for (let at = next(tokens, from, VISUAL, reach); at !== -1; at = next(tokens, at, VISUAL, 2)) refused.add(at);
    });
    const wanted = tokens.some((t, i) => {
      if (!VISUAL.has(t) || refused.has(i) || VISUAL_NOT.has(tokens[i + 1])) return false;
      if (!strict) return true;
      return before(tokens, i, WITH, 3) || (VISUAL_VERBS.has(t) && AND.has(tokens[i - 1])) ||
        tokens.some((m, k) => k > 0 && k < i && (MAKE_EN.has(m) || MAKE_OTHER.has(m)) && AND.has(tokens[k - 1]) && i - k <= 3);
    });
    return { refused: refused.size > 0, wanted };
  }

  /** The words of a request without what it quotes: `Translate "the table is broken"`. */
  const withoutQuotes = (text) => text.replace(/"[^"\n]*"|“[^”\n]*”|«[^»\n]*»/g, ' | ');

  function wantsMedia(tokens, start) {
    const isMedia = (at, english) => {
      const after = tokens[at + 1];
      if (after === undefined || after === BREAK) return true;
      if (MEDIA_NOT.has(after)) return false;
      if (after === 'of' && QUESTION.has(tokens[at + 2])) return false; // "a picture of how it works"
      return !english || MEDIA_NEXT.has(after) || /^\d/.test(after);
    };
    if (tokens[start] === 'paint' && (tokens[start + 1] === 'me' || INDEFINITE.has(tokens[start + 1]))) return true;
    return tokens.some((t, i) => {
      const english = MAKE_EN.has(t);
      const give = GIVE.has(t);
      const edit = i === start && EDIT.has(t);
      if (!(english || give || edit || MAKE_OTHER.has(t)) || isAsked(tokens, i)) return false;
      if ((english || MAKE_OTHER.has(t)) && next(tokens, i, PHOTOREAL, 3) !== -1) return true;
      const at = next(tokens, i, MEDIA, 3);
      if (at === -1) return false;
      const between = tokens.slice(i + 1, at);
      if (between.some((w) => WITH.has(w) || VISUAL.has(w))) return false; // "a table with photos"
      if (give && !between.some((w) => INDEFINITE.has(w))) return false;
      return isMedia(at, english || t === 'edit' || t === 'give' || t === 'want' || t === 'need');
    });
  }

  function wantsQuiz(tokens) {
    if (hasPhrase(tokens, QUIZ_PHRASES)) return true;
    return tokens.some((t, i) => {
      if (QUIZ_WORDS.has(t)) return !isAsked(tokens, i);
      if (!QUESTIONS.has(t) || isAsked(tokens, i)) return false;
      const after = tokens[i + 1];
      // "ten questions on chemistry", not "questions to ask at an interview".
      return [MAKE_EN, MAKE_OTHER, GIVE].some((verbs) => before(tokens, i, verbs, 5)) &&
        (after === undefined || after === BREAK || QUESTIONS_NEXT.has(after));
    });
  }

  /** "Answer in two sentences", but not "where two lines meet" or "one line of thought". */
  function wantsShortAnswer(tokens) {
    if (hasPhrase(tokens, SHORT_PHRASES)) return true;
    return tokens.some((t, i) => {
      const noun = tokens[i + 1];
      const line = LINE.has(noun);
      if (!COUNT.has(t) || !(line || SENTENCE.has(noun))) return false;
      const after = tokens[i + 2];
      const ends = after === undefined || after === BREAK;
      if (OF.has(after)) return false;
      if (IN.has(tokens[i - 1])) {
        // "In two words the problem is churn" opens a statement, not a request.
        const opens = i < 2 || tokens[i - 2] === BREAK;
        return !opens || ends || EXPLAIN.has(after) || QUESTION.has(after);
      }
      if (t === 'a') return false;
      return (ends && !line) || before(tokens, i, WRITE, 4) || before(tokens, i, GIVE, 3);
    });
  }

  function isPlainText(tokens) {
    return tokens.some((_, i) => phraseAt(tokens, PLAIN_PHRASES, i) === i && !before(tokens, i, NOT, 4));
  }

  /** What the first words ask for, when it is something a widget can't improve. */
  function openingTask(tokens, words, start) {
    const verb = tokens[start];
    const near = (list, distance) => next(tokens, start, list, distance) !== -1;
    const explains = words.some((t) => EXPLAIN.has(t));
    if (verb === 'refactor' || verb === 'debug' || (REPAIR.has(verb) && near(FAULT, 3))) return explains ? null : 'code';
    if (TRANSFORM.has(verb) || (REWORK.has(verb) && near(TEXT, 4))) return 'text-task';
    if (WRITE.has(verb) && near(PROSE, 4)) return 'text-task';
    if (TELL.has(verb) && near(JOKE, 3)) return 'text-task';
    const madeCode = (MAKE_EN.has(verb) || MAKE_OTHER.has(verb)) && near(MADE_CODE, 3);
    if (((WRITE.has(verb) && near(CODE, 4)) || madeCode) && !explains && !words.some((t) => APP.has(t))) return 'code';
    return null;
  }

  function isCommand(tokens, start) {
    const list = COMMAND_PHRASES.find((p) => p.every((word, k) => tokens[start + k] === word));
    // "Remind me how photosynthesis works" is a question.
    if (list) return !QUESTION.has(tokens[start + list.length]);
    return PLAY.has(tokens[start]) && next(tokens, start, PLAYABLE, 5) !== -1;
  }

  const isQuickFact = (tokens, words) => words.length <= FACT_WORDS &&
    (hasPhrase(tokens, FACT_PHRASES) || MEANING_RE.test(words.join(' ')));

  const edges = (tokens) => (tokens.length > EDGE_WORDS * 2
    ? tokens.slice(0, EDGE_WORDS).concat(BREAK, tokens.slice(-EDGE_WORDS))
    : tokens);

  /** Index of the first word after greetings and "could you please". */
  function openingWord(tokens) {
    let start = 0;
    while (start < tokens.length && (tokens[start] === BREAK || POLITE.has(tokens[start]))) start++;
    return start;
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
      /<!--\s*gemini-ui\s*-->/i.test(trimmed)
    ) return no('explicit');
    if (trimmed.includes('```')) return no('code-block');

    const tokens = edges(tokenize(trimmed));
    const words = tokens.filter((t) => t !== BREAK);
    const start = openingWord(tokens);
    const task = openingTask(tokens, words, start);

    // The text to translate or correct comes after a colon or a new line: it asks for nothing.
    const request = withoutQuotes(task === 'text-task' ? trimmed.split(/[:\n]/)[0] : trimmed);
    const strict = Boolean(task) && !TRANSFORM.has(tokens[start]);
    const visual = visualWords(edges(tokenize(request)), strict);

    if ((visual.refused && !visual.wanted) || isPlainText(tokens)) return no('plain-text');
    if (!STUDY_PLAN_RE.test(trimmed) && wantsQuiz(tokens)) return no('quiz');
    if (task && !visual.wanted) return no(task);
    if (wantsMedia(tokens, start)) return no('media');
    if (visual.wanted && words.length > 1) return { apply: true, reason: 'visual' };

    // "Explain gravity" is short but complete.
    const topic = words.length === 2 && EXPLAIN.has(words[0]) && words[1].length > 3;
    if (!topic && (words.length < 3 || (trimmed.length < 15 && !NO_SPACES_RE.test(trimmed)))) return no('short');
    if (words.every((t) => SMALL_TALK.has(t))) return no('small-talk');
    if (wantsShortAnswer(tokens)) return no('short-answer');
    if (isCommand(tokens, start)) return no('command');
    if (isQuickFact(tokens, words)) return no('quick-fact');
    return { apply: true, reason: 'default' };
  }

  /** The selected Gemini tool that Auto-UI must not interfere with, or null. */
  function blockingTool(tools) {
    return (tools || []).find((t) => !COMPATIBLE_TOOLS.has(t)) || null;
  }

  const toolName = (tool) => TOOL_NAMES[tool] || 'the selected tool';

  // Shown to the user as the chip's tooltip.
  const REASONS = Object.freeze({
    visual: 'Will add widgets: you asked for a visual',
    default: 'Will add widgets where they help',
    explicit: 'Widgets already requested in your message',
    'code-block': 'No widgets: your message contains a code block',
    'plain-text': 'No widgets: you asked for no visuals',
    quiz: 'No widgets: Gemini has its own quizzes',
    media: 'No widgets: image, video or music request',
    'text-task': 'No widgets: writing or editing text',
    code: 'No widgets: code request',
    short: 'No widgets yet: short message',
    'small-talk': 'No widgets: just chatting',
    'short-answer': 'No widgets: you asked for a short answer',
    command: 'No widgets: a task for Gemini to do',
    'quick-fact': 'No widgets: quick question'
  });

  /**
   * What Auto-UI will do with a message, for the user: whether widgets are coming and a sentence
   * saying why. Null while the message is empty.
   */
  function preview(text, tools) {
    if (typeof text !== 'string' || !text.trim()) return null;
    const { apply, reason } = decide(text, tools);
    return {
      widgets: apply || reason === 'explicit',
      detail: reason === 'tool' ? `No widgets: ${toolName(blockingTool(tools))} is selected` : REASONS[reason]
    };
  }

  const api = { tokenize, decide, preview, blockingTool, toolName };
  root.GeminiInlinePromptIntent = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
