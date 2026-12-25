// Things done to a widget rather than looked at: typing, rapid clicks, state shared by several
// components, parts that come and go, streaming, the toolbar. Each flow uses real mouse and key
// events and says what must be true: check(condition, what is wrong otherwise).
import { createRequire } from 'node:module';
import { wait } from './driver.mjs';

const require = createRequire(import.meta.url);
require('../test-payloads.js');

export const flows = [];
const flow = (id, run) => flows.push({ id, run });
const ui = (s, spec, options) => s.mount('ui', JSON.stringify(spec), options);
const text = (s) => s.inside('document.body.innerText');
const focused = (s) => s.inside('document.activeElement ? document.activeElement.tagName + ":" + (document.activeElement.type || "") : ""');

flow('typing survives a part that appears above it', async (s, check) => {
  await ui(s, { state: { name: '' }, ui: [{ type: 'note', text: 'Long enough', if: 'name.length > 2' }, { type: 'input', label: 'Name', bind: 'name' }, { type: 'text', text: 'Hello {name}!' }] });
  await s.click({ css: 'input' });
  await s.type('Antonia');
  const seen = await text(s);
  check(/Hello Antonia!/.test(seen), `typed "Antonia", the widget has: ${seen}`);
  check(/^INPUT/.test(await focused(s)), 'the field lost the focus');
});

flow('typing survives an error that appears in a form', async (s, check) => {
  await ui(s, { state: { mail: '' }, ui: [{ type: 'form', items: [{ type: 'note', if: 'mail.length > 3', text: 'Checking' }, { type: 'input', kind: 'email', label: 'Mail', bind: 'mail', required: true }], submit: 'Send', do: 'mail = "sent"' }, { type: 'text', text: 'Mail is {mail}' }] });
  await s.click('Send');
  check(/Required/.test(await text(s)), 'no error for an empty required field');
  await s.click({ css: 'input' });
  await s.type('a@b.it');
  check(/Mail is a@b\.it/.test(await text(s)), `typed a@b.it, the widget has: ${await text(s)}`);
  await s.click('Send');
  check(/Mail is sent/.test(await text(s)), 'the form was not sent once valid');
});

flow('a number can be cleared and typed again', async (s, check) => {
  await ui(s, { state: { people: 4 }, ui: [{ type: 'input', label: 'People', bind: 'people' }, { type: 'text', text: 'Total {people * 10}' }] });
  await s.click({ css: 'input' });
  await s.key('End', 'End', 35);
  await s.key('Backspace', 'Backspace', 8);
  check(/INPUT:number/.test(await focused(s)), `after clearing, the focus is on ${await focused(s)}`);
  await s.type('12');
  check(/Total 120/.test(await text(s)), `typed 12, the widget has: ${await text(s)}`);
});

flow('decimals and minus can be typed', async (s, check) => {
  await ui(s, { state: { v: 1 }, ui: [{ type: 'input', kind: 'number', label: 'V', bind: 'v' }, { type: 'text', text: 'Now {v * 2}' }] });
  await s.click({ css: 'input' });
  await s.key('End', 'End', 35);
  await s.key('Backspace', 'Backspace', 8);
  await s.type('-1.05');
  check(/Now [-−]2\.1/.test(await text(s)), `typed -1.05, the widget has: ${await text(s)}`);
});

flow('a running timer survives a part that appears above it', async (s, check) => {
  await ui(s, { state: { on: false }, ui: [{ type: 'button', label: 'Show', do: 'on = !on' }, { type: 'text', text: 'Extra', if: 'on' }, { type: 'timer', minutes: 5, label: 'Boil' }] });
  await s.click('Start');
  await wait(1300);
  await s.click('Show');
  await wait(300);
  const seen = await text(s);
  check(/Extra/.test(seen), 'the part did not appear');
  check(/Pause/.test(seen) && !/05:00/.test(seen), `the timer was reset: ${seen}`);
});

flow('a chart is not drawn again when a part appears above it', async (s, check) => {
  await ui(s, { state: { on: false }, ui: [{ type: 'button', label: 'Show', do: 'on = !on' }, { type: 'text', text: 'Extra', if: 'on' }, { type: 'chart', labels: ['a', 'b'], values: [1, 2] }] });
  await s.inside('document.querySelector("canvas").dataset.same = "1"');
  await s.click('Show');
  check(await s.inside('Boolean(document.querySelector("canvas[data-same]"))'), 'the canvas was replaced');
});

flow('60 rapid clicks count as 60', async (s, check) => {
  await ui(s, { state: { n: 0 }, ui: [{ type: 'button', label: 'Add', do: 'n = n + 1' }, { type: 'kpi', label: 'Count', value: '{n}' }, { type: 'chart', labels: ['n'], values: ['{n}'] }] });
  await s.click('Add', 60);
  await wait(200);
  check(/\b60\b/.test(await text(s)), `after 60 clicks: ${await text(s)}`);
});

flow('components that share a value agree', async (s, check) => {
  await ui(s, { state: { n: 2 }, ui: [{ type: 'slider', label: 'S', bind: 'n', min: 0, max: 10 }, { type: 'stepper', label: 'T', bind: 'n', min: 0, max: 10 }, { type: 'input', kind: 'number', label: 'I', bind: 'n' }, { type: 'segmented', label: 'G', bind: 'n', options: [2, 3, 4] }, { type: 'kpi', label: 'K', value: '{n * 100}' }, { type: 'meter', label: 'M', value: 'n', max: 10 }] });
  await s.click({ text: 'Increase T' });
  const got = await s.inside('[document.querySelector("input[type=range]").value, document.querySelector("input[type=number]").value, document.querySelector(".ui-seg .active").textContent, document.querySelector(".giu-kpi-value").textContent].join()');
  check(got === '3,3,3,300', `slider, input, choice, number: ${got}`);
});

flow('removing a row keeps the others as they were', async (s, check) => {
  await ui(s, { state: { list: [{ n: 'a', d: false }, { n: 'b', d: true }, { n: 'c', d: false }], add: '' }, ui: [{ each: 'list', as: 't', type: 'row', items: [{ type: 'toggle', label: '{t.n}', bind: 't.d' }, { type: 'button', label: 'Remove {t.n}', do: 'list = removeAt(list, i)' }] }, { type: 'input', label: 'New', bind: 'add' }, { type: 'button', label: 'Append', do: "list = append(list, {n: add, d: false}); add = ''" }] });
  await s.click('Remove a');
  let got = await s.inside('[...document.querySelectorAll("input[type=checkbox]")].map((x) => x.parentNode.textContent.trim() + x.checked).join()');
  check(got === 'btrue,cfalse', `after removing a: ${got}`);
  await s.click({ css: 'input[type=text]' });
  await s.type('dd');
  await s.click('Append');
  got = await s.inside('[...document.querySelectorAll("input[type=checkbox]")].map((x) => x.parentNode.textContent.trim() + x.checked).join()');
  check(got === 'btrue,cfalse,ddfalse', `after appending: ${got}`);
});

flow('a list that grows while typing in its rows', async (s, check) => {
  await ui(s, { state: { rows: [{ v: '' }] }, ui: [{ each: 'rows', as: 'r', type: 'input', label: 'Row {i + 1}', bind: 'r.v', do: "rows = rows[rows.length - 1].v != '' ? append(rows, {v: ''}) : rows" }, { type: 'text', text: 'Values {rows.map(x => x.v)}' }] });
  await s.click({ css: 'input' });
  await s.type('hello');
  check(/hello/.test(await s.inside('document.querySelector("input").value')), `the first row holds "${await s.inside('document.querySelector("input").value')}"`);
});

flow('tabs keep what each one holds', async (s, check) => {
  await ui(s, { ui: [{ type: 'tabs', tabs: [{ label: 'One', items: [{ type: 'input', label: 'A' }, { type: 'flip', front: 'Front', back: 'Back' }] }, { label: 'Two', items: [{ type: 'slider', label: 'S', min: 0, max: 5 }, { type: 'chart', labels: ['a'], values: [1] }] }] }] });
  await s.click({ css: 'input' });
  await s.type('kept');
  await s.click('Front');
  for (let i = 0; i < 6; i += 1) await s.click(i % 2 ? 'One' : 'Two');
  const got = await s.inside('document.querySelector("input").value + document.querySelector(".ui-flip").textContent');
  check(got === 'keptBack', `after switching tabs: ${got}`);
});

flow('reset puts everything back', async (s, check) => {
  await ui(s, { state: { a: 1, list: [1, 2] }, ui: [{ type: 'button', label: 'Change', do: 'a = 9; list = append(list, 3)' }, { type: 'button', label: 'Reset', do: 'reset()' }, { type: 'text', text: 'a{a} n{list.length}' }] });
  await s.click('Change', 3);
  check(/a9 n5/.test(await text(s)), `after changing: ${await text(s)}`);
  await s.click('Reset');
  check(/a1 n2/.test(await text(s)), `after the reset: ${await text(s)}`);
});

flow('a broken button does not break the others', async (s, check) => {
  await ui(s, { state: { n: 0 }, ui: [{ type: 'button', label: 'Bad', do: 'nope.x.y = (' }, { type: 'button', label: 'Worse', do: 'fetch("x")' }, { type: 'button', label: 'None' }, { type: 'button', label: 'Good', do: 'n = n + 1' }, { type: 'text', text: 'n is {n}' }] });
  for (const b of ['Bad', 'Worse', 'None', 'Good', 'Good']) await s.click(b);
  check(/n is 2/.test(await text(s)), await text(s));
});

flow('a popover at the edge stays on screen', async (s, check) => {
  await ui(s, { ui: [{ type: 'row', justify: 'end', items: [{ type: 'popover', label: 'Info', text: 'A long explanation that opens at the right edge of the widget and must be readable.' }] }] }, { width: 360 });
  await s.click('Info');
  const seen = await s.audit();
  check(!seen.issues.length, JSON.stringify(seen.issues));
  const box = await s.inside('(() => { const r = document.querySelector(".ui-pop-panel").getBoundingClientRect(); return [r.left, r.right, r.bottom, innerWidth, innerHeight].map(Math.round); })()');
  check(box[0] >= 0 && box[1] <= box[3] && box[2] <= box[4], `the panel is at ${box}`);
});

flow('an inner page sends values back', async (s, check) => {
  await ui(s, { state: { got: 0, n: 1 }, ui: [{ type: 'html', bind: 'got', data: { n: '{n}' }, code: '<button onclick="1" id="b">Send</button><script>document.getElementById("b").addEventListener("click",()=>send(window.data.n*10)); send(5)</script>' }, { type: 'text', text: 'Got {got}' }] });
  await wait(300);
  check(/Got 5/.test(await text(s)), await text(s));
});

flow('several choices in a list', async (s, check) => {
  await ui(s, { state: { c: [] }, ui: [{ type: 'segmented', label: 'Pick', bind: 'c', options: ['x', 'y', 'z'] }, { type: 'text', text: 'chosen {c.length}: {c}' }] });
  for (const b of ['x', 'y', 'z', 'y']) await s.click(b);
  check(/chosen 2: x, ?z/.test(await text(s)), await text(s));
});

flow('a network is moved to its ends and beyond', async (s, check) => {
  await ui(s, { ui: [{ type: 'network', nodes: ['A', 'B'], edges: [['A', 'B', 1]], steps: [{ title: 'First' }, { title: 'Second' }, { title: 'Third' }] }] });
  await s.click({ text: 'Next step' }, 8);
  check(/Third/.test(await text(s)) && /3\/3/.test(await text(s)), await text(s));
});

flow('the frame follows its content up and down', async (s, check) => {
  await ui(s, { state: { on: false }, ui: [{ type: 'button', label: 'Toggle', do: 'on = !on' }, { each: 'range(1, 30)', as: 'x', if: 'on', type: 'text', text: 'Line {x}' }] });
  const at = async () => { await wait(350); return (await s.top('stress.status()'))[0].height; };
  const small = await at();
  await s.click('Toggle');
  const tall = await at();
  await s.click('Toggle');
  const again = await at();
  check(tall > small + 300, `open: ${tall}, closed: ${small}`);
  check(again === small, `closed again: ${again}, before: ${small}`);
});

flow('narrower, wider and another theme while on screen', async (s, check) => {
  for (const name of ['16. Travel', '19. HTML', '22. Composable', '34. Arch', '39. Options', '5. Compact']) {
    const p = globalThis.GEMINI_TEST_PAYLOADS.find((x) => x.name.startsWith(name));
    if (!p) { check(false, `no sample ${name}`); continue; }
    await s.mount(p.lang, p.code, { width: 720 });
    for (const w of [320, 1200, 400]) {
      await s.resize(w);
      await wait(500);
      const seen = await s.audit();
      check(!seen.issues.length, `${name} at ${w}: ${JSON.stringify(seen.issues).slice(0, 300)}`);
    }
    await s.top('GeminiInlineUIMount.setAppearance({ theme: "light" })');
    await wait(900);
    const seen = await s.audit('light');
    const issues = seen.issues.filter((x) => !/map-pin/.test(x.detail));
    check(!issues.length, `${name} in light: ${JSON.stringify(issues).slice(0, 300)}`);
    await s.top('GeminiInlineUIMount.setAppearance({ theme: "dark" })');
  }
});

// ---------- streaming ----------

const stream = (s, blocks, options) => s.top(`stress.stream(${JSON.stringify(blocks)}, ${JSON.stringify(Object.assign({ theme: 'dark' }, options))})`);
flow('every sample arrives in pieces', async (s, check) => {
  for (const p of globalThis.GEMINI_TEST_PAYLOADS) {
    // An svg block only gets a button.
    if (/Broken JS|Tailwind/.test(p.name) || p.lang === 'svg') continue;
    s.log = [];
    await stream(s, [[p.lang, p.code]]);
    await wait(1200);
    const all = await s.settled(9000);
    check(all.length === 1 && all[0].state === 'ok', `${p.name}: ${JSON.stringify(all)}`);
    const cards = await s.top('document.querySelectorAll(".giu-streaming-card, .giu-stream-card").length');
    check(!cards, `${p.name}: a loading card is left`);
    const bad = s.log.filter((l) => /^exception/.test(l));
    check(!bad.length, `${p.name}: ${bad[0]}`);
  }
});

flow('a broken block between two good ones', async (s, check) => {
  const good = (t) => ['ui', JSON.stringify({ ui: [{ type: 'text', text: t }] })];
  await stream(s, [good('First'), ['chart', '{"type":"bar","labels":["A"],"datasets":"nonsense"}'], ['ui', '{"title":"x","ui":[{"type":"text","text":"cut'], good('Last')]);
  await wait(1500);
  const all = await s.settled(12000);
  const states = all.map((x) => x.state).join();
  check(all.length >= 3 && all[0].state === 'ok' && all[all.length - 1].state === 'ok', `states: ${states}`);
  check(!states.includes('loading'), `still loading: ${states}`);
});

flow('what the user does while Gemini writes is kept', async (s, check) => {
  const spec = { state: { n: 1 }, ui: [{ type: 'stepper', label: 'N', bind: 'n' }, { type: 'text', text: 'n is {n}' }, ...Array.from({ length: 12 }, (_, i) => ({ type: 'card', title: `Card ${i}`, text: 'Some words to make it longer' }))] };
  const done = stream(s, [['ui', JSON.stringify(spec)]], { pieces: 40, delay: 90 });
  await wait(1800);
  await s.click({ text: 'Increase N' }, 3);
  await done;
  await wait(900);
  const seen = await text(s);
  check(/n is 4/.test(seen), `three clicks during the stream: ${seen.slice(0, 80)}`);
  check(/Card 11/.test(seen), 'the end of the reply is missing');
});

// ---------- toolbar ----------

const press = async (s, label) => {
  const ok = await s.top(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.checkVisibility() && (x.getAttribute('aria-label') === ${JSON.stringify(label)} || x.textContent.trim() === ${JSON.stringify(label)})); if (b) b.click(); return Boolean(b); })()`);
  if (!ok) throw new Error(`no toolbar button "${label}"`);
  await wait(250);
};
// Its items are on the page only while the menu is open.
const pick = async (s, menu, item) => { await press(s, menu); await press(s, item); };
flow('toolbar: collapse, code, fullscreen, edit, reload', async (s, check) => {
  await ui(s, { title: 'Bar', state: { n: 1 }, ui: [{ type: 'stepper', label: 'N', bind: 'n' }, { type: 'text', text: 'n is {n}' }] });
  await s.click({ text: 'Increase N' });
  for (let i = 0; i < 6; i += 1) await (i % 2 ? press(s, 'Expand widget') : pick(s, 'More actions', 'Collapse'));
  check(/n is 2/.test(await text(s)), 'collapsing lost the state');
  await press(s, 'Fullscreen');
  await wait(400);
  check(/n is 2/.test(await text(s)), 'fullscreen lost the state');
  await s.key('Escape', 'Escape', 27);
  await wait(300);
  await pick(s, 'More actions', 'Show code');
  await press(s, 'More actions');
  await s.top('document.querySelector(".giu-menu:not(.giu-hidden) .giu-menu-item").click()');
  await wait(200);
  await pick(s, 'More actions', 'Edit code');
  await s.top('(() => { const t = document.querySelector(".giu-editor-input"); t.value = JSON.stringify({ title: "New", ui: [{ type: "text", text: "Edited" }] }); })()');
  await press(s, 'Apply');
  await wait(900);
  check(/Edited/.test(await text(s)), `after the edit: ${await text(s)}`);
  await pick(s, 'More actions', 'Edit code');
  await s.top('(() => { document.querySelector(".giu-editor-input").value = "{ broken"; })()');
  await press(s, 'Apply');
  await wait(900);
  const [broken] = await s.top('stress.status()');
  check(broken.state === 'error', `broken code gives ${broken.state}`);
});

flow('every format exports a picture', async (s, check) => {
  await s.top('window.saved = []; window.stressClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.saved.push(this.download); else window.stressClick.call(this); }');
  for (const p of globalThis.GEMINI_TEST_PAYLOADS.filter((x, i, all) => all.findIndex((y) => y.lang === x.lang) === i && !/Tailwind/.test(x.name))) {
    await s.mount(p.lang, p.code);
    await s.top('window.saved.length = 0');
    await pick(s, 'More actions', 'Save as PNG');
    for (let i = 0; i < 60 && !(await s.top('window.saved.length')); i += 1) await wait(150);
    check((await s.top('window.saved.join()')).endsWith('.png'), `${p.lang}: no picture (${await s.top('document.querySelector(".giu-status-text").textContent')})`);
  }
});

// ---------- speed ----------

flow('a large tool answers quickly', async (s, check) => {
  await ui(s, { state: { n: 1 }, ui: [{ type: 'slider', label: 'N', bind: 'n', min: 1, max: 100 }, { type: 'grid', columns: 4, items: [{ each: 'range(1, 250)', as: 'x', type: 'card', title: 'Row {x}', items: [{ type: 'text', text: '{x * n}' }, { type: 'meter', label: 'm', value: '{(x * n) % 100}' }] }] }] });
  const ms = await s.inside(`(async () => { const e = document.querySelector('input[type=range]'); const t = performance.now(); for (let i = 2; i < 22; i += 1) { e.value = i; e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r)); } return (performance.now() - t) / 20; })()`);
  check(ms < 60, `${ms.toFixed(0)} ms for each change with 250 cards`);
});

flow('the height settles soon after loading', async (s, check) => {
  for (const p of globalThis.GEMINI_TEST_PAYLOADS) {
    if (/Tailwind|Broken/.test(p.name)) continue;
    await s.top('window.heights = []; window.addEventListener("message", window.hearHeight = (e) => { if (e.data && e.data.type === "RESIZE") window.heights.push(e.data.height); })');
    await s.mount(p.lang, p.code, { settle: 1200 });
    const h = await s.top('window.removeEventListener("message", window.hearHeight), window.heights');
    check(h.length <= 4, `${p.name}: ${h.length} heights (${h.join(', ')})`);
  }
});
