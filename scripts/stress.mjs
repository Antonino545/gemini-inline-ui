// npm run stress: puts hundreds of hard cases (tests/stress/) through the whole path in a headless
// Chrome and looks for what breaks. Writes dist/stress/report.html and report.json. Developer only.
//   npm run stress                      every case, dark at 720px and light at 360px (with reduced
//                                       motion), then the flows
//   npm run stress -- --full            five widths, both themes
//   npm run stress -- --mutate          also damages every sample one key at a time
//   npm run stress -- --only 'ui/.*map' cases whose id matches; --shots keeps a picture of each
// Nothing goes to the network: lookups are answered here. CHROME and STRESS_TABS may be set.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cases } from '../tests/stress/cases.mjs';
import { launch } from '../tests/stress/driver.mjs';
import { flows } from '../tests/stress/flows.mjs';
import { mutations } from '../tests/stress/mutate.mjs';

const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const only = has('--only') ? new RegExp(args[args.indexOf('--only') + 1], 'i') : null;
const out = join(fileURLToPath(new URL('..', import.meta.url)), 'dist', 'stress');
const VIEWS = has('--full') ? [[320, 'dark'], [360, 'light'], [540, 'dark'], [720, 'dark'], [720, 'light'], [1280, 'dark']] : [[720, 'dark'], [360, 'light']];
const tabs = Number(process.env.STRESS_TABS) || Math.max(2, Math.min(8, cpus().length - 2));

async function check(stage, c, width, theme) {
  const r = await stage.mount(c.lang, c.code, { width, theme, net: c.net, autoImages: c.autoImages, calm: theme === 'light' });
  const issues = [];
  const add = (kind, detail) => issues.push({ kind, detail });
  const want = c.expect;
  const good = want === 'any' || (want === 'handled' ? ['ok', 'error', 'ignored'].includes(r.state) : r.state === { ok: 'ok', error: 'error', ignore: 'ignored' }[want]);
  if (!good) add('state', `${r.state}${r.error ? `: ${r.error}` : ''}, expected ${want}`);
  if (r.state === 'error' && r.status && !r.status.code) add('state', 'an error, and the code stays hidden');
  if (r.state === 'ignored') return { ...r, issues };
  if (r.state === 'ok') {
    const seen = await stage.audit(theme);
    issues.push(...seen.issues);
    (c.shows || []).filter((t) => !seen.text.includes(t)).forEach((t) => add('missing-text', t));
    (c.lacks || []).filter((t) => seen.text.includes(t)).forEach((t) => add('extra-text', t));
    if (await stage.top('window.pwned === 1').catch(() => false) || await stage.inside('window.pwned === 1').catch(() => false)) add('script-ran', 'markup inside the data was executed');
  }
  if (!c.quiet && r.state !== 'error') r.log.filter((l) => !/ERR_|Content Security Policy|net::/.test(l)).slice(0, 3).forEach((l) => add('console', l));
  return { ...r, issues: issues.filter((x) => !(c.allow || []).includes(x.kind)) };
}

const file = (s) => s.replace(/[^\w-]+/g, '_').slice(0, 90);
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function main() {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const jobs = [];
  cases.forEach((c) => VIEWS.forEach(([width, theme]) => jobs.push({ c, width, theme })));
  if (has('--mutate')) mutations().forEach((c) => jobs.push({ c, width: 720, theme: 'dark' }));
  const list = jobs.filter((j) => !only || only.test(j.c.id));
  const browser = await launch();
  const results = [];
  let next = 0;
  const started = Date.now();
  try {
    await Promise.all(Array.from({ length: Math.min(tabs, list.length) }, async () => {
      let stage = await browser.stage();
      while (next < list.length) {
        const { c, width, theme } = list[next];
        next += 1;
        const id = `${c.id} @${width} ${theme}`;
        let r;
        try {
          r = await check(stage, c, width, theme);
          if (r.issues.length || has('--shots')) {
            r.shot = `${file(id)}.png`;
            writeFileSync(join(out, r.shot), await stage.shot());
          }
        } catch (err) {
          r = { state: 'crash', issues: [{ kind: 'crash', detail: err.message }] };
          stage = await browser.stage();
        }
        results.push({ id, group: c.group, state: r.state, error: r.error, issues: r.issues, shot: r.shot, code: c.code.slice(0, 600) });
      }
    }));
    const stage = await browser.stage();
    for (const f of flows.filter((x) => !only || only.test(`flow-test/${x.id}`))) {
      const issues = [];
      try {
        await stage.resize(720);
        await f.run(stage, (ok, detail) => { if (!ok) issues.push({ kind: 'flow', detail }); });
      } catch (err) {
        issues.push({ kind: 'flow', detail: err.message });
      }
      const shot = issues.length ? `${file(f.id)}.png` : undefined;
      if (shot) writeFileSync(join(out, shot), await stage.shot().catch(() => Buffer.alloc(0)));
      results.push({ id: `flow-test/${f.id}`, group: 'flow-test', state: 'ok', issues, shot, code: '' });
    }
  } finally {
    await browser.close();
  }
  const bad = results.filter((r) => r.issues.length);
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 1));
  const picture = (r) => (r.shot ? `<a href="${r.shot}"><img loading="lazy" src="${r.shot}" alt="" width="360"></a>` : '');
  writeFileSync(join(out, 'report.html'), `<!doctype html><meta charset="utf-8"><title>Stress report</title><style>body{font:15px system-ui;margin:24px;color-scheme:light dark}section{margin-bottom:28px}h2{font-size:16px;margin:0 0 4px}p{margin:2px 0;color:#c2410c;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}</style><h1>${results.length - bad.length} of ${results.length} fine</h1>${bad.map((r) => `<section><h2>${escape(r.id)}</h2>${r.issues.map((x) => `<p>${escape(x.kind)}: ${escape(x.detail)}</p>`).join('')}${picture(r)}<details><summary>Code</summary><pre>${escape(r.code)}</pre></details></section>`).join('')}`);
  const kinds = {};
  bad.forEach((r) => r.issues.forEach((x) => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; }));
  if (!has('--quiet')) bad.forEach((r) => console.log(`✗ ${r.id}: ${r.issues.slice(0, 3).map((x) => `${x.kind}: ${x.detail}`).join(' | ')}`));
  console.log(`${results.length - bad.length} of ${results.length} fine in ${Math.round((Date.now() - started) / 1000)}s. ${JSON.stringify(kinds)}`);
  console.log(`Wrote ${join(out, 'report.html')}`);
  process.exitCode = bad.length ? 1 : 0;
}

await main();
