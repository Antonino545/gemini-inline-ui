// Drives a headless Chrome over its DevTools protocol, with no dependency: Node's own WebSocket.
// A Stage is one tab with the harness page (tests/stress.html) in it; `mount` puts a block through the real
// path (classifier, ui-mount.js, host.html, sandbox.html, the widget's frame) and `audit` inspects it.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditWidget } from './audit.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function findChrome() {
  return process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => existsSync(p));
}

function serve() {
  // The sandbox page gets the policy it has in the extension.
  const policy = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')).content_security_policy.sandbox;
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try {
      const body = readFileSync(join(ROOT, path));
      // A null-origin frame has no 'self': name the server instead.
      const headers = { 'content-type': TYPES[extname(path)] || 'application/octet-stream', 'cache-control': 'max-age=600' };
      if (path.endsWith('sandbox.html')) headers['content-security-policy'] = policy.replace(/'self'/g, `http://localhost:${server.address().port}`);
      res.writeHead(200, headers).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

// 1x1 PNG, for lookups that succeed.
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export async function launch() {
  const chrome = findChrome();
  if (!chrome) throw new Error('Chrome was not found: set CHROME.');
  const server = await serve();
  const profile = mkdtempSync(join(tmpdir(), 'giu-stress-'));
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--disable-gpu',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    // All frames in one process, so that one session sees every one of them.
    '--disable-site-isolation-trials', '--disable-features=IsolateSandboxedIframes,IsolateOrigins,site-per-process,Translate', 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((done, fail) => {
    let text = '';
    child.stderr.on('data', (d) => {
      text += d;
      const m = /DevTools listening on (ws:\S+)/.exec(text);
      if (m) done(m[1]);
    });
    child.on('exit', () => fail(new Error(`Chrome stopped: ${text.slice(-400)}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let last = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (w) (m.error ? w.fail(new Error(`${w.method}: ${m.error.message}`)) : w.done(m.result));
    } else if (listeners.has(m.sessionId)) listeners.get(m.sessionId)(m.method, m.params);
  };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    last += 1;
    waiting.set(last, { done, fail, method });
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
  });
  return {
    port: server.address().port,
    async stage() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const stage = new Stage((method, params) => send(method, params, sessionId), server.address().port);
      listeners.set(sessionId, (method, params) => stage.hear(method, params));
      await stage.open();
      return stage;
    },
    async close() {
      try { await Promise.race([send('Browser.close'), wait(3000)]); } catch { /* already gone */ }
      child.kill();
      server.close();
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  };
}

export class Stage {
  constructor(send, port) {
    this.send = send;
    this.port = port;
    this.contexts = new Map();
    this.log = [];
    this.net = 'fail';
    this.size = [720, 900];
  }

  hear(method, p) {
    if (method === 'Runtime.executionContextCreated') this.contexts.set(p.context.id, p.context);
    else if (method === 'Runtime.executionContextDestroyed') this.contexts.delete(p.executionContextId);
    else if (method === 'Runtime.executionContextsCleared') this.contexts.clear();
    else if (method === 'Runtime.exceptionThrown') this.log.push(`exception: ${(p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text).split('\n').slice(0, 2).join(' ')}`);
    else if (method === 'Runtime.consoleAPICalled' && p.type === 'error') this.log.push(`console: ${p.args.map((a) => a.value || a.description || '').join(' ').slice(0, 300)}`);
    else if (method === 'Log.entryAdded' && p.entry.level === 'error' && !/Failed to load resource|ERR_/.test(p.entry.text)) this.log.push(`log: ${p.entry.text.slice(0, 300)}`);
    else if (method === 'Fetch.requestPaused') this.answer(p).catch(() => {});
  }

  // Nothing leaves this computer: every outside address gets the answer the case asks for.
  async answer({ requestId, request }) {
    const mode = this.net;
    if (mode === 'slow') await wait(4000);
    if (mode !== 'ok') return this.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionFailed' });
    const reply = (type, body) => this.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: type }, { name: 'access-control-allow-origin', value: '*' }], body });
    const url = new URL(request.url);
    if (/wikipedia\.org$/.test(url.hostname)) {
      const title = url.searchParams.get('gsrsearch');
      return reply('application/json', Buffer.from(JSON.stringify({ query: { pages: [{ index: 1, title, fullurl: 'https://en.wikipedia.org/wiki/X', thumbnail: { source: 'https://upload.wikimedia.org/x.png' } }] } })).toString('base64'));
    }
    if (/\.(?:png|jpe?g)$/.test(url.pathname)) return reply('image/png', PIXEL);
    return this.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionFailed' });
  }

  async open() {
    await Promise.all([this.send('Page.enable'), this.send('Runtime.enable'), this.send('Log.enable'), this.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] })]);
    await this.resize(...this.size);
    await this.send('Page.navigate', { url: `http://localhost:${this.port}/tests/stress.html` });
    for (let i = 0; i < 100; i += 1) {
      await wait(50);
      if (await this.top('typeof stress === "object"').catch(() => false)) return;
    }
    throw new Error('The harness page did not load.');
  }

  async resize(width, height = 900) {
    this.size = [width, height];
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  }

  async run(expression, contextId) {
    const r = await this.send('Runtime.evaluate', { expression, contextId, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  }

  top(expression) { return this.run(expression); }

  // The frames where widgets live, oldest first.
  async frames() {
    const out = [];
    for (const c of [...this.contexts.values()]) {
      const mine = await this.run('location.href === "about:srcdoc" && Boolean(window.giuState)', c.id).catch(() => false);
      if (mine) out.push(c.id);
    }
    return out;
  }

  // Runs code in the (last) widget's own frame.
  async inside(expression) {
    const list = await this.frames();
    if (!list.length) throw new Error('no widget frame');
    return this.run(expression, list[list.length - 1]);
  }

  async settled(limit = 9000) {
    const start = Date.now();
    let status = [];
    while (Date.now() - start < limit) {
      status = await this.top('stress.status()');
      if (status.length && status.every((s) => s.state !== 'loading')) break;
      await wait(40);
    }
    return status;
  }

  async mount(lang, code, options = {}) {
    this.log = [];
    this.net = options.net || 'fail';
    const width = options.width || 720;
    if (width !== this.size[0]) await this.resize(width);
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: options.calm ? 'reduce' : 'no-preference' }] });
    const { format } = await this.top(`stress.mount(${JSON.stringify(lang)}, ${JSON.stringify(code)}, ${JSON.stringify({ theme: options.theme || 'dark', autoImages: options.autoImages })})`);
    if (!format) return { format: null, state: 'ignored', error: '', issues: [], log: this.log };
    await this.settled(options.limit);
    await wait(options.settle === undefined ? 320 : options.settle);
    // Again: some formats fail only after loading (Mermaid parses late).
    const [status] = await this.top('stress.status()');
    return { format, state: status ? status.state : 'gone', error: status ? status.error : '', status, issues: [], log: this.log };
  }

  async audit(theme = 'dark') {
    const [status] = await this.top('stress.status()');
    const seen = await this.inside(`(${auditWidget.toString()})(${JSON.stringify(theme)})`);
    if (status.wide > 1) seen.issues.push({ kind: 'widget-wide', detail: `${status.wide}px past the page` });
    if (status.toolbarOver > 1) seen.issues.push({ kind: 'toolbar-wide', detail: `${status.toolbarOver}px past the page` });
    return seen;
  }

  // Real input, through the browser: finds an element inside the widget by selector or by its text.
  async locate(target) {
    const at = await this.inside(`(() => {
      const t = ${JSON.stringify(target)};
      const all = [...document.querySelectorAll(t.css || 'button, [role=button], label, summary, a')];
      const el = t.text === undefined ? all[t.at || 0] : all.filter((e) => e.textContent.trim() === t.text || e.getAttribute('aria-label') === t.text)[t.at || 0];
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    })()`);
    if (!at) throw new Error(`not found: ${JSON.stringify(target)}`);
    const base = await this.top(`(() => { const f = document.querySelector('.giu-viewport').stressRoot.querySelector('iframe'); f.scrollIntoView({ block: 'nearest' }); const r = f.getBoundingClientRect(); const y = r.top + ${at[1]}; if (y > innerHeight - 10 || y < 10) scrollBy(0, y - innerHeight / 2); const q = f.getBoundingClientRect(); return [q.left, q.top]; })()`);
    return [base[0] + at[0], base[1] + at[1]];
  }

  async click(target, times = 1) {
    const [x, y] = await this.locate(typeof target === 'string' ? { text: target } : target);
    for (let i = 0; i < times; i += 1) {
      for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
    await wait(60);
  }

  async type(text) {
    for (const ch of text) {
      await this.send('Input.dispatchKeyEvent', { type: 'char', text: ch });
      await wait(15);
    }
  }

  async key(key, code, keyCode) {
    for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', { type, key, code: code || key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
    await wait(30);
  }

  async shot() {
    const [width, height] = this.size;
    const tall = Math.round(await this.top('Math.min(2600, Math.max(200, document.querySelector("#chat").getBoundingClientRect().height + 20))'));
    // A taller window, not `captureBeyondViewport`: that leaves every canvas empty.
    await this.resize(width, tall);
    await wait(150);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    await this.resize(width, height);
    return Buffer.from(data, 'base64');
  }
}
