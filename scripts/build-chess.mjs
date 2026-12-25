// Rebuilds src/vendor/chess.js: the rules (chess.js, BSD-2-Clause) and the small engine from
// https://github.com/thesysdev/open-intelligent-ui (MIT). Developer only:
//   git clone https://github.com/thesysdev/open-intelligent-ui /tmp/oui && git -C /tmp/oui checkout 068982d3
//   npm run build:chess -- /tmp/oui
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

if (!process.argv[2]) throw new Error('Usage: npm run build:chess -- <open-intelligent-ui folder>');
const work = mkdtempSync(join(tmpdir(), 'giu-chess-'));
writeFileSync(join(work, 'package.json'), '{"private":true,"type":"module"}');
execFileSync('npm', ['install', '--silent', '--ignore-scripts', 'chess.js@1.4.0', 'esbuild@0.25.12'], { cwd: work, stdio: 'inherit' });
copyFileSync(join(resolve(process.argv[2]), 'src/lib/chess/position.ts'), join(work, 'position.ts'));

// esbuild's own binary: its install script was skipped, the optional package holds it.
const bin = join(work, 'node_modules', '@esbuild', `${process.platform}-${process.arch}`, 'bin', 'esbuild');
const code = execFileSync(bin, [join(work, 'position.ts'), '--bundle', '--minify', '--format=iife', '--global-name=giuChess', '--charset=utf8', '--legal-comments=none'], { encoding: 'utf8' });

writeFileSync(new URL('../src/vendor/chess.js', import.meta.url), `// Built by scripts/build-chess.mjs: don't edit. Sources and licences in LICENSES.md.
(function (root) {
  root.GeminiInlineTemplates.CHESS_JS = ${JSON.stringify(code)};
})(globalThis);
`);
