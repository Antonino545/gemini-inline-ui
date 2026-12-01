import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/shared/protocol.js');
require('../src/content/selectors.js');
delete require.cache[require.resolve('../src/content/detector.js')];
require('../src/content/detector.js');
const S = globalThis.GeminiInlineUISelectors;
const { createDetector, contentFingerprint } = globalThis.GeminiInlineUIDetector;

// A finished reply whose content is a plain paragraph (no flow). Counts how often the
// detector walks its children, i.e. how often extractStructuredFlow runs.
function makeReply() {
  const state = { childReads: 0, text: 'Just a short answer.' };
  const para = { nodeType: 1, tagName: 'P', children: [], childNodes: [], get textContent() { return state.text; } };
  const target = {
    nodeType: 1,
    tagName: 'DIV',
    parentNode: {},
    dataset: {},
    childElementCount: 1,
    get textContent() { return state.text; },
    get children() { state.childReads += 1; return [para]; },
    getElementsByTagName: () => [],
    querySelector: () => null
  };
  const container = {
    nodeType: 1,
    closest: () => container,
    getAttribute: () => null,
    hasAttribute: () => false,
    classList: { contains: () => false },
    querySelector: () => target,
    querySelectorAll: () => []
  };
  return { state, target, container };
}

function withDocument(doc, fn) {
  const prev = globalThis.document;
  globalThis.document = doc;
  try {
    fn();
  } finally {
    globalThis.document = prev;
  }
}

test('detector scan: replies without a flow are not re-extracted until their content changes', () => {
  const reply = makeReply();
  let stopQueries = 0;
  const doc = {
    querySelector: (sel) => {
      if (sel === S.STOP_BUTTON) stopQueries += 1;
      return null;
    },
    querySelectorAll: (sel) => (sel === S.MODEL_RESPONSE ? [reply.container] : [])
  };
  const flows = [];
  withDocument(doc, () => {
    const detector = createDetector({ onFlowReady: (info) => flows.push(info), onTableReady: () => {} });
    detector.scan();
    detector.scan();
    detector.scan();
    assert.equal(reply.state.childReads, 1, 'unchanged reply is extracted once');
    assert.equal(stopQueries, 3, 'Stop button is checked once per scan');

    reply.state.text = 'Just a short answer, now longer.';
    detector.scan();
    assert.equal(reply.state.childReads, 2, 'changed reply is extracted again');
  });
  assert.equal(flows.length, 0);
});

test('contentFingerprint changes with text, child count and images', () => {
  const el = { childElementCount: 2, textContent: 'abc', getElementsByTagName: () => [1] };
  const a = contentFingerprint(el);
  assert.notEqual(a, contentFingerprint({ ...el, textContent: 'abcd' }));
  assert.notEqual(a, contentFingerprint({ ...el, childElementCount: 3 }));
  assert.notEqual(a, contentFingerprint({ ...el, getElementsByTagName: () => [1, 2] }));
  assert.equal(a, contentFingerprint({ ...el }));
  assert.equal(contentFingerprint(null), '');
});

test('Mermaid charts are never drawn early, but count as complete once streaming ends', () => {
  const { isBlockCompleteForEarlyRender } = globalThis.GeminiInlineUIDetector;
  const xy = 'xychart-beta\n x-axis [a, b]\n bar [1, 2]';
  assert.equal(isBlockCompleteForEarlyRender('chart', xy), false);
  assert.equal(isBlockCompleteForEarlyRender('chart', '{"type":"bar","labels":["a"],"datasets":[{"data":[1]}]}'), true);
});

test('content.css loads nothing by relative URL (it would resolve against gemini.google.com)', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/content/content.css', import.meta.url), 'utf8');
  assert.ok(!/@font-face/.test(css), 'fonts are registered from content.js with FontFace');
  assert.ok(!/url\(\s*["']?(?!data:|https:)/.test(css), 'no relative url() in content.css');
  const js = readFileSync(new URL('../src/content/content.js', import.meta.url), 'utf8');
  assert.ok(js.includes("chrome.runtime.getURL(`src/fonts/OpenDyslexic-${name}.woff2`)"));
});

test('a wrong mid-stream guess is cleared when the reply finishes, so the code shows again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const state = { text: '| a | b |\n| --- | --- |', streaming: true };
  const label = { textContent: 'text' };
  const codeEl = { get textContent() { return state.text; }, className: '', closest: () => null };
  const blockRoot = {
    nodeType: 1,
    dataset: {},
    querySelector: (sel) => (sel === S.CODE_IN_BLOCK ? codeEl : sel === S.LANGUAGE_LABELS[0] ? label : null),
    closest: () => null
  };
  const stopBtn = { offsetParent: {} };
  const doc = {
    querySelector: (sel) => (sel === S.STOP_BUTTON && state.streaming ? stopBtn : null),
    querySelectorAll: (sel) => (sel === S.CODE_BLOCK ? [blockRoot] : []),
    contains: () => true
  };
  const calls = [];
  const prev = globalThis.document;
  globalThis.document = doc;
  try {
    const detector = createDetector({
      onStreamingState: (root, on, format) => calls.push([on, format]),
      onBlockReady: () => calls.push(['ready'])
    });
    detector.scan();
    assert.deepEqual(calls, [[true, 'table']], 'looks like a table while streaming');

    // Gemini finishes: only two lines, so it was never a table.
    state.streaming = false;
    detector.scan();
    t.mock.timers.tick(1000);
    assert.deepEqual(calls[calls.length - 1], [false, null], 'placeholder removed');
    assert.ok(!calls.some((c) => c[0] === 'ready'), 'nothing mounted');
  } finally {
    globalThis.document = prev;
    t.mock.timers.reset();
  }
});

test('detector.scan(dirtyContainers) scopes code, table, and flow scans to mutated containers', () => {
  const r1 = makeReply();
  const r2 = makeReply();
  let r1TextReads = 0;
  let r2TextReads = 0;
  Object.defineProperty(r1.target, 'textContent', {
    get() { r1TextReads += 1; return r1.state.text; }
  });
  Object.defineProperty(r2.target, 'textContent', {
    get() { r2TextReads += 1; return r2.state.text; }
  });

  let docCodeQueries = 0;
  let docResponseQueries = 0;
  const doc = {
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel === S.CODE_BLOCK || sel === S.PRE_CODE) docCodeQueries += 1;
      if (sel === S.MODEL_RESPONSE) docResponseQueries += 1;
      return [r1.container, r2.container];
    }
  };

  withDocument(doc, () => {
    const detector = createDetector({ onFlowReady: () => {}, onTableReady: () => {} });
    // Initial full scan touches both containers.
    detector.scan();
    const r1ReadsAfterFirst = r1TextReads;
    const r2ReadsAfterFirst = r2TextReads;
    assert.ok(r1ReadsAfterFirst >= 1);
    assert.ok(r2ReadsAfterFirst >= 1);
    assert.equal(docCodeQueries, 2);
    assert.equal(docResponseQueries, 1);

    // Scoped scan only touches r2, never queries document for MODEL_RESPONSE or CODE_BLOCK.
    r2.state.text = 'Updated second reply.';
    detector.scan(new Set([r2.container]));
    assert.equal(r1TextReads, r1ReadsAfterFirst, 'untouched historical container is not fingerprinted');
    assert.ok(r2TextReads > r2ReadsAfterFirst, 'dirty container is scanned');
    assert.equal(docCodeQueries, 2, 'document-wide code queries skipped');
    assert.equal(docResponseQueries, 1, 'document-wide response queries skipped');
  });
});

test('streamingFormatCached avoids re-running looksLikeStreamingInteractiveBlock on unchanged blocks', () => {
  const origFn = globalThis.GeminiInlineUIProtocol.looksLikeStreamingInteractiveBlock;
  let guessCalls = 0;
  globalThis.GeminiInlineUIProtocol.looksLikeStreamingInteractiveBlock = (...args) => {
    guessCalls += 1;
    return origFn(...args);
  };
  delete require.cache[require.resolve('../src/content/detector.js')];
  require('../src/content/detector.js');
  const { createDetector: createDet } = globalThis.GeminiInlineUIDetector;

  const state = { text: 'print("hello")' };
  const label = { textContent: 'python' };
  const codeEl = { get textContent() { return state.text; }, className: 'language-python', closest: () => null };
  const blockRoot = {
    nodeType: 1,
    dataset: {},
    querySelector: (sel) => (sel === S.CODE_IN_BLOCK ? codeEl : sel === S.LANGUAGE_LABELS[0] ? label : null),
    closest: () => null
  };
  const stopBtn = { offsetParent: {} };
  const doc = {
    querySelector: (sel) => (sel === S.STOP_BUTTON ? stopBtn : null),
    querySelectorAll: (sel) => (sel === S.CODE_BLOCK ? [blockRoot] : []),
    contains: () => true
  };

  try {
    withDocument(doc, () => {
      const detector = createDet({});
      detector.scan();
      detector.scan();
      detector.scan();
      assert.equal(guessCalls, 1, 'unchanged python block only checked once while streaming');

      state.text = 'print("hello world")';
      detector.scan();
      assert.equal(guessCalls, 2, 're-evaluated when text changes');
    });
  } finally {
    globalThis.GeminiInlineUIProtocol.looksLikeStreamingInteractiveBlock = origFn;
    delete require.cache[require.resolve('../src/content/detector.js')];
    require('../src/content/detector.js');
  }
});

test('detector scan: broken Markdown pipe tables across <p> elements trigger onTableReady', () => {
  function makeP(textParts) {
    const childNodes = textParts.map((part) => (
      part === '\n'
        ? { nodeType: 1, tagName: 'BR' }
        : { nodeType: 3, textContent: part }
    ));
    const p = {
      nodeType: 1,
      tagName: 'P',
      dataset: {},
      children: childNodes.filter((n) => n.nodeType === 1),
      childNodes,
      get textContent() { return textParts.filter((t) => t !== '\n').join(''); },
      closest: () => null
    };
    return p;
  }

  const mdChildren = [
    makeP(['Intro text before table.']),
    makeP([
      '| Materia | Giorni | Note |',
      '\n',
      '| --- | --- | --- |',
      '\n',
      '| Operational Research'
    ]),
    makeP(['(Esame 15/01) | 25 giorni | Avvio a dicembre |']),
    makeP(['| Smart Grids | 8 giorni | Recupero |']),
    makeP(['Outro text.'])
  ];

  const mdRoot = {
    nodeType: 1,
    tagName: 'DIV',
    parentNode: {},
    dataset: {},
    get children() { return mdChildren; },
    get childElementCount() { return mdChildren.length; },
    get textContent() { return mdChildren.map((c) => c.textContent).join('\n'); },
    getElementsByTagName: () => [],
    querySelector: () => null,
    closest: () => null,
    insertBefore(newNode, refNode) {
      const idx = mdChildren.indexOf(refNode);
      if (idx >= 0) mdChildren.splice(idx, 0, newNode);
      newNode.parentNode = mdRoot;
    }
  };
  mdChildren.forEach((c) => { c.parentNode = mdRoot; });

  const container = {
    nodeType: 1,
    closest: () => container,
    getAttribute: () => null,
    hasAttribute: () => false,
    classList: { contains: () => false },
    getElementsByTagName: () => [],
    querySelector: (sel) => (sel === '.markdown, .markdown-main-panel' ? mdRoot : null),
    querySelectorAll: () => []
  };

  const doc = {
    createElement: (tag) => {
      const children = [];
      return {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        className: '',
        dataset: {},
        children,
        appendChild(child) {
          const idx = mdChildren.indexOf(child);
          if (idx >= 0) mdChildren.splice(idx, 1);
          children.push(child);
          child.parentNode = this;
        }
      };
    },
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === S.MODEL_RESPONSE ? [container] : [])
  };

  const readyTables = [];
  withDocument(doc, () => {
    const detector = createDetector({
      getSettings: () => ({ autoRender: true, autoRenderMermaid: true, autoConvertAll: false }),
      onTableReady: (info) => readyTables.push(info)
    });
    detector.scan();
    detector.scan();
  });

  assert.equal(readyTables.length, 1);
  assert.equal(readyTables[0].tableEl.className, 'giu-table-group');
  assert.deepEqual(readyTables[0].spec.columns, ['Materia', 'Giorni', 'Note']);
  assert.deepEqual(readyTables[0].spec.rows, [
    ['Operational Research (Esame 15/01)', '25 giorni', 'Avvio a dicembre'],
    ['Smart Grids', '8 giorni', 'Recupero']
  ]);
});
