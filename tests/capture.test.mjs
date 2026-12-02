import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mergeWithPrevious, parseCliArgs, planShots, screenUrl, storageStateFor, summarize, validateManifest,
} from '../skills/pr-review-with-screenshots/scripts/capture-lib.mjs';

const cli = fileURLToPath(new URL('../skills/pr-review-with-screenshots/scripts/capture.mjs', import.meta.url));
const viewports = [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }];
const valid = (extra = {}) => validateManifest({
  baseUrl: 'http://127.0.0.1:3000/app',
  storageState: { admin: 'state-admin.json' },
  viewports,
  screens: [
    { id: 'home', path: '/' },
    { id: 'settings', path: 'settings', role: 'admin', viewports: ['mobile'], waitFor: '#ready',
      actions: [{ click: 'text=Edit' }, { fill: '#name', value: 'A' }, { press: '#name', key: 'Enter' }, { wait: 200 }] },
  ],
  ...extra,
}, p => '/abs/' + p);

test('parses arguments and rejects incomplete invocations', () => {
  assert.deepEqual(parseCliArgs(['--manifest', 'm.json', '--project', '.', '--out', 'o', '--only', 'a, b', '--timeout', '90']),
    { manifest: 'm.json', project: '.', out: 'o', only: ['a', 'b'], timeout: 90 });
  assert.equal(parseCliArgs(['--manifest', 'm', '--project', 'p', '--out', 'o']).timeout, 300);
  assert.throws(() => parseCliArgs(['--manifest', 'm', '--project', 'p']), /Missing --out/);
  assert.throws(() => parseCliArgs(['--manifest', '--project', 'p']), /Missing value for --manifest/);
  assert.throws(() => parseCliArgs(['--watch', 'x']), /Unknown argument/);
  assert.throws(() => parseCliArgs(['--manifest', 'm', '--project', 'p', '--out', 'o', '--timeout', '0']), /positive/);
});

test('normalizes a valid manifest and resolves storage states and URLs', () => {
  const { manifest, errors } = valid();
  assert.deepEqual(errors, []);
  assert.equal(manifest.storageState.admin, '/abs/state-admin.json');
  const [home, settings] = manifest.screens;
  assert.equal(home.fullPage, true);
  assert.equal(storageStateFor(manifest, home), null);
  assert.equal(storageStateFor(manifest, settings), '/abs/state-admin.json');
  assert.deepEqual(settings.actions.map(a => a.type), ['click', 'fill', 'press', 'wait']);
  assert.equal(screenUrl(manifest.baseUrl, '/settings?tab=1'), 'http://127.0.0.1:3000/app/settings?tab=1');
  assert.equal(screenUrl('http://x/', 'https://other/y'), 'https://other/y');
  assert.equal(screenUrl('file:///tmp/site/', 'a.html'), 'file:///tmp/site/a.html');
  const shared = validateManifest({ baseUrl: 'http://x', storageState: 's.json', viewports, screens: [{ id: 'a', path: '' }] }, p => '/r/' + p);
  assert.equal(storageStateFor(shared.manifest, shared.manifest.screens[0]), '/r/s.json');
});

test('reports every manifest error with its location', () => {
  const { manifest, errors } = validateManifest({
    baseUrl: 'localhost:3000',
    viewports: [{ name: 'desk top', width: 1, height: 1 }, { name: 'm', width: 0, height: 5 }],
    screens: [
      { id: 'a__b', path: '/' },
      { id: 'ok', path: '/', role: 'admin' },
      { id: 'ok', path: '/' },
      { id: 'v', path: '/', viewports: ['tablet'] },
      { id: 'act', path: '/', actions: [{ click: '#a', fill: '#b' }, { fill: '#b' }, { wait: 99999 }] },
    ],
  });
  assert.equal(manifest, null);
  for (const expected of ['baseUrl:', 'viewports[0]: name', 'viewports[1]: width', 'screens[0]: id', 'screens[1]: role "admin"',
    'screens[2]: duplicate', 'screens[3]: unknown viewports tablet', 'screens[4].actions[0]', 'screens[4].actions[1]: fill needs string value',
    'screens[4].actions[2]: wait'])
    assert.ok(errors.some(e => e.startsWith(expected)), `missing ${expected} in ${errors.join(' | ')}`);
});

test('plans shots per screen and viewport and rejects unknown --only ids', () => {
  const { manifest } = valid();
  assert.deepEqual(planShots(manifest).map(s => s.file), ['home__desktop.png', 'home__mobile.png', 'settings__mobile.png']);
  assert.deepEqual(planShots(manifest, ['settings']).map(s => s.file), ['settings__mobile.png']);
  assert.throws(() => planShots(manifest, ['nope']), /unknown screens: nope/);
});

test('diffs against the previous pass, carries skipped shots and drops removed screens', () => {
  const { manifest } = valid();
  const previous = [
    { id: 'home', viewport: 'desktop', file: 'home__desktop.png', sha256: 'aaa', findings: [] },
    { id: 'home', viewport: 'mobile', file: 'home__mobile.png', sha256: 'bbb', findings: [{ kind: 'overflow-document', path: 'html', text: '', detail: 'x' }] },
    { id: 'settings', viewport: 'mobile', file: 'settings__mobile.png', sha256: 'ccc', findings: [] },
    { id: 'gone', viewport: 'mobile', file: 'gone__mobile.png', sha256: 'ddd', findings: [] },
  ];
  const captured = [
    { id: 'settings', viewport: 'mobile', file: 'settings__mobile.png', sha256: 'ccc2', findings: [] },
    { id: 'home', viewport: 'desktop', file: 'home__desktop.png', sha256: 'aaa', findings: [] },
  ];
  const merged = mergeWithPrevious(captured, previous, manifest);
  assert.deepEqual(merged.map(s => [s.file, s.change, s.changed, s.carried]), [
    ['home__desktop.png', 'same', false, false],
    ['home__mobile.png', 'same', false, true],
    ['settings__mobile.png', 'changed', true, false],
  ]);
  const fresh = mergeWithPrevious([{ id: 'home', viewport: 'desktop', file: 'f', sha256: null, error: 'boom' },
    { id: 'home', viewport: 'mobile', file: 'g', sha256: 'x' }], undefined, manifest);
  assert.deepEqual(fresh.map(s => [s.change, s.changed]), [['error', false], ['new', true]]);
});

test('summary lists only changed or flagged PNGs and groups findings by shot', () => {
  const { manifest } = valid();
  const shots = mergeWithPrevious([
    { id: 'home', viewport: 'desktop', file: 'home__desktop.png', sha256: 'same', status: 200, consoleErrors: [], findings: [] },
    { id: 'home', viewport: 'mobile', file: 'home__mobile.png', sha256: 'new', status: 500, consoleErrors: ['TypeError: x'],
      findings: Array.from({ length: 6 }, (_, i) => ({ kind: 'text-clipped', path: 'td.cell', text: '長い名前' + i, detail: 'ellipsis' })) },
    { id: 'settings', viewport: 'mobile', file: 'settings__mobile.png', sha256: null, error: 'Timeout 1000ms', consoleErrors: [], findings: [] },
  ], [
    { id: 'home', viewport: 'desktop', sha256: 'same' },
    { id: 'home', viewport: 'mobile', sha256: 'old' },
  ], manifest);
  const md = summarize(shots, { outDir: '/out', hasPrevious: true });
  assert.match(md, /Shots: 3 \(captured 3, carried 0\)\. Changed 1, new 0, same 1, errors 1\. Flagged 2\./);
  assert.match(md, /- home__mobile\.png — changed \(previous copy in previous\/\), 8 finding\(s\)/);
  assert.doesNotMatch(md, /- home__desktop\.png/);
  assert.doesNotMatch(md, /- settings__mobile\.png/);
  assert.match(md, /### home__mobile\n- http-status: 500\n- console-error: TypeError: x\n- text-clipped: td\.cell "長い名前0" ellipsis/);
  assert.match(md, /… 3 more in results\.json/);
  assert.match(md, /### settings__mobile\n- capture-error: Timeout 1000ms/);
  const quiet = summarize([{ ...shots[0], change: 'same', changed: false }], { hasPrevious: true });
  assert.match(quiet, /None: nothing changed and nothing was flagged\./);
});

test('exits 2 with a clear message for setup errors', t => {
  const temp = fs.mkdtempSync(path.join(tmpdir(), 'capture-setup-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const manifest = path.join(temp, 'm.json');
  fs.writeFileSync(manifest, JSON.stringify({ baseUrl: 'http://127.0.0.1:1', viewports, screens: [{ id: 'a', path: '/' }] }));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

  const noPlaywright = run('--manifest', manifest, '--project', temp, '--out', path.join(temp, 'out'));
  assert.equal(noPlaywright.status, 2);
  assert.match(noPlaywright.stderr, /Playwright is not installed in .*tried playwright, @playwright\/test, playwright-core/);
  assert.equal(noPlaywright.stdout, '');

  fs.writeFileSync(manifest, JSON.stringify({ baseUrl: 'nope', viewports: [], screens: [] }));
  const bad = run('--manifest', manifest, '--project', temp, '--out', path.join(temp, 'out'));
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /Invalid manifest:\n {2}baseUrl:/);

  const usage = run('--manifest', manifest);
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /Missing --project\nUsage: node capture\.mjs/);
});

// Real browser run. Set CAPTURE_PLAYWRIGHT_PROJECT to a directory whose package.json resolves Playwright.
const playwrightProject = process.env.CAPTURE_PLAYWRIGHT_PROJECT;
let playwrightFound = false;
if (playwrightProject) {
  const require = createRequire(path.join(playwrightProject, 'package.json'));
  for (const name of ['playwright', '@playwright/test']) try { require.resolve(name); playwrightFound = true; break; } catch {}
}

test('captures, measures layout and diffs a local page across passes', { skip: !playwrightFound && 'set CAPTURE_PLAYWRIGHT_PROJECT to a project with Playwright' }, async t => {
  const temp = fs.mkdtempSync(path.join(tmpdir(), 'capture-smoke-'));
  const pages = {
    '/': `<!doctype html><meta charset="utf-8"><body style="margin:0;font:16px/20px sans-serif">
      <h1 id="ready">Fixture</h1>
      <div class="wide" style="width:600px;background:#eee">wider than mobile</div>
      <div class="scroller" style="overflow-x:auto;width:200px"><table><tr><td style="white-space:nowrap">${'x'.repeat(200)}</td></tr></table></div>
      <span class="name" style="display:block;width:60px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">A very long store name</span>
      <p class="orphan" style="width:80px;margin:0">一二三四五六</p>
      <button id="go" onclick="document.body.insertAdjacentHTML('beforeend','<p id=done>clicked</p>')">Go</button>
      <script>console.error('fixture console error')</script></body>`,
    '/missing': null,
  };
  let version = 'v1';
  const server = http.createServer((req, res) => {
    const body = pages[req.url];
    if (body === undefined || body === null) { res.writeHead(404, { 'content-type': 'text/html' }); res.end('<p>missing</p>'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body.replace('Fixture', 'Fixture ' + version));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.close(); fs.rmSync(temp, { recursive: true, force: true }); });

  const out = path.join(temp, 'out');
  const manifest = path.join(temp, 'manifest.json');
  fs.writeFileSync(manifest, JSON.stringify({
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    viewports,
    screens: [
      { id: 'home', path: '/', waitFor: '#ready', actions: [{ click: '#go' }, { waitFor: '#done' }] },
      { id: 'missing', path: '/missing', viewports: ['desktop'], fullPage: false },
    ],
  }));
  const run = (...extra) => new Promise(resolve => {
    const child = spawn(process.execPath, [cli, '--manifest', manifest, '--project', playwrightProject, '--out', out, '--timeout', '120', ...extra]);
    let stdout = '', stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('close', status => resolve({ status, stdout, stderr }));
  });
  const results = () => JSON.parse(fs.readFileSync(path.join(out, 'results.json'), 'utf8')).shots;
  const shot = (list, file) => list.find(s => s.file === file);

  const first = await run();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /No previous pass/);
  const r1 = results();
  assert.deepEqual(r1.map(s => [s.file, s.change, s.error]), [
    ['home__desktop.png', 'new', null], ['home__mobile.png', 'new', null], ['missing__desktop.png', 'new', null]]);
  for (const s of r1) assert.ok(fs.existsSync(path.join(out, s.file)));
  const kinds = file => shot(r1, file).findings.map(f => f.kind + ' ' + f.path);
  assert.ok(kinds('home__mobile.png').includes('overflow-document html'));
  assert.ok(kinds('home__mobile.png').includes('overflow-element div.wide'), kinds('home__mobile.png').join());
  assert.ok(!kinds('home__mobile.png').some(k => k.includes('td')), 'cells inside a scroll container are not overflow');
  assert.ok(!kinds('home__desktop.png').some(k => k.startsWith('overflow')));
  assert.ok(kinds('home__desktop.png').includes('text-clipped span.name'));
  assert.ok(kinds('home__desktop.png').includes('cjk-orphan p.orphan'), kinds('home__desktop.png').join());
  assert.deepEqual(shot(r1, 'home__desktop.png').consoleErrors, ['fixture console error']);
  assert.equal(shot(r1, 'missing__desktop.png').status, 404);

  const second = await run();
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(results().map(s => s.change), ['same', 'same', 'same']);
  assert.ok(fs.existsSync(path.join(out, 'previous/results.json')));

  version = 'v2';
  const third = await run('--only', 'home');
  assert.equal(third.status, 0, third.stderr);
  const r3 = results();
  assert.deepEqual(r3.map(s => [s.file, s.change, s.carried]), [
    ['home__desktop.png', 'changed', false], ['home__mobile.png', 'changed', false], ['missing__desktop.png', 'same', true]]);
  assert.ok(fs.existsSync(path.join(out, 'previous/home__desktop.png')));
  assert.match(third.stdout, /- home__desktop\.png — changed \(previous copy in previous\/\)/);
  assert.match(third.stdout, /### missing__desktop \(carried from previous pass\)\n- http-status: 404/);
});
