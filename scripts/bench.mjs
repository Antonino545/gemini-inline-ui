// npm run bench [-- folder] [-- --only P21,P22]: checks replies and takes screenshots of their widgets,
// in dark and light at two widths. Writes dist/bench/report.html. Developer only.
//   with GEMINI_API_KEY set   asks Gemini every prompt of tests/live/prompts.json, with SKILL.md as
//                             its instructions, and keeps the replies in dist/bench/replies/
//   with a folder             uses its replies instead: <prompt id>.md files
//   with --samples            uses tests/test-payloads.js: no network needed for the replies
// Widgets load their libraries from the CDN here. GEMINI_MODEL and CHROME may be set.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildersFor, loadEngine, replayReport } from './replay-core.mjs';

const require = createRequire(import.meta.url);
const run = promisify(execFile);
const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const samples = args.includes('--samples');
const onlyAt = args.indexOf('--only');
const only = onlyAt === -1 ? null : String(args[onlyAt + 1]).split(',');
const folder = args.find((a, i) => !a.startsWith('--') && (onlyAt === -1 || i !== onlyAt + 1));
const outDir = join(rootDir, 'dist', 'bench');
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
const SIZES = [['wide', 720], ['narrow', 380]];

export function blocksOf(text) {
  return [...String(text).matchAll(/^[ \t]*(`{3,})([^\n`]*)\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm)].map((m) => ({ label: m[2].trim(), text: m[3], widget: null }));
}

async function askGemini(prompt) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: readFileSync(join(rootDir, 'gemini-skill/SKILL.md'), 'utf8') }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    }),
    signal: AbortSignal.timeout(180000)
  });
  if (!res.ok) throw new Error(`Gemini API: HTTP ${res.status}`);
  const data = await res.json();
  return ((data.candidates || [])[0]?.content?.parts || []).map((p) => p.text || '').join('');
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function main() {
  const pack = JSON.parse(readFileSync(join(rootDir, 'tests/live/prompts.json'), 'utf8'));
  const engine = loadEngine();
  require('../src/sandbox/theme.js');
  const theme = globalThis.GeminiInlineTheme;
  const builders = buildersFor(engine);

  let replies;
  if (samples) {
    require('../tests/test-payloads.js');
    replies = globalThis.GEMINI_TEST_PAYLOADS.map((p, i) => ({ id: `S${i + 1}`, prompt: p.name, text: `\`\`\`${p.lang}\n${p.code}\n\`\`\`` }));
  } else if (folder) {
    replies = readdirSync(resolve(folder)).filter((f) => f.endsWith('.md')).map((f) => {
      const id = f.slice(0, -3);
      return { id, prompt: (pack.find((p) => p.id === id) || {}).prompt || id, text: readFileSync(join(resolve(folder), f), 'utf8') };
    });
  } else if (process.env.GEMINI_API_KEY) {
    replies = pack.map((p) => ({ id: p.id, prompt: p.prompt }));
  } else {
    console.error('Set GEMINI_API_KEY, or give a folder of replies, or use --samples.');
    process.exit(2);
  }
  if (only) replies = replies.filter((r) => only.includes(r.id));

  mkdirSync(join(outDir, 'replies'), { recursive: true });
  const cards = [];
  let failed = 0;
  for (const reply of replies) {
    try {
      if (reply.text === undefined) {
        reply.text = await askGemini(reply.prompt);
        writeFileSync(join(outDir, 'replies', `${reply.id}.md`), reply.text);
      }
    } catch (err) {
      failed += 1;
      cards.push(`<section><h2>✗ ${escape(reply.id)}</h2><p>${escape(err.message)}</p></section>`);
      continue;
    }
    const report = { id: reply.id, capturedAt: '', prompt: reply.prompt, text: reply.text, blocks: blocksOf(reply.text), tables: [], otherWidgets: [], stuckCards: 0 };
    const result = replayReport(report, pack.find((p) => p.id === reply.id), engine);
    // There is no live page here, so nothing could be rendered on it.
    const issues = result.issues.filter((x) => x.kind !== 'not-rendered-live');
    const bad = issues.some((x) => x.level === 'fail');
    if (bad) failed += 1;
    const shots = [];
    for (const [n, block] of result.blocks.entries()) {
      if (!block.format || !block.replay.ok || !chrome) continue;
      const page = builders[block.format](block.text).html;
      await Promise.all(['dark', 'light'].map(async (mode) => {
        const name = `${reply.id}-${n + 1}-${mode}`;
        writeFileSync(join(outDir, `${name}.html`), block.format === 'html' ? page : theme.applyTheme(engine.T.addA11y ? engine.T.addA11y(page, insert) : page, { theme: mode }));
        await Promise.all(SIZES.map(async ([label, width]) => {
          // Chrome's window can't be as narrow as a phone, so the page goes in a frame.
          const wrap = join(outDir, `${name}-${label}.wrap.html`);
          writeFileSync(wrap, `<!doctype html><body style="margin:0;background:${mode === 'light' ? '#fff' : '#131314'}"><iframe src="${name}.html" style="border:0;width:${width}px;height:900px"></iframe>`);
          const profile = mkdtempSync(join(tmpdir(), 'giu-bench-'));
          const shot = `${name}-${label}.png`;
          await run(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--virtual-time-budget=6000', `--window-size=${Math.max(width, 500)},900`, `--screenshot=${join(outDir, shot)}`, pathToFileURL(wrap).href], { timeout: 60000 })
            .then(() => shots.push([shot, width]), (err) => issues.push({ kind: 'no-screenshot', detail: err.message.split('\n')[0] }));
          rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
          rmSync(wrap, { force: true });
        }));
      }));
    }
    shots.sort((a, b) => a[0].localeCompare(b[0]));
    console.log(`${bad ? '✗' : '✓'} ${reply.id} ${result.detected.join(', ') || 'no widget'}${issues.length ? ` — ${issues.map((x) => x.detail).join('; ')}` : ''}`);
    cards.push(`<section><h2>${bad ? '✗' : '✓'} ${escape(reply.id)} · ${escape(result.detected.join(', ') || 'no widget')}</h2><p>${escape(reply.prompt)}</p>${issues.map((x) => `<p class="issue">${escape(x.kind)}: ${escape(x.detail)}</p>`).join('')}<div>${shots.map(([s, w]) => `<a href="${s}"><img loading="lazy" src="${s}" width="${w / 2}" alt=""></a>`).join('')}</div></section>`);
  }
  writeFileSync(join(outDir, 'report.html'), `<!doctype html><meta charset="utf-8"><title>Benchmark</title><style>body{font:15px system-ui;margin:24px;color-scheme:light dark}section{margin-bottom:32px}h2{font-size:16px}.issue{color:#c2410c}div{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}</style><h1>${replies.length - failed} of ${replies.length} fine</h1>${cards.join('')}`);
  if (!chrome) console.log('Chrome was not found, so there are no screenshots: set CHROME.');
  console.log(`Wrote ${join(outDir, 'report.html')}`);
  process.exitCode = failed ? 1 : 0;
}

function insert(html, code) {
  return html.includes('</head>') ? html.replace('</head>', () => `${code}\n</head>`) : code + html;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
