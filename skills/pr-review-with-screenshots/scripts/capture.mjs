#!/usr/bin/env node
// Capture every screen × viewport in a manifest, diff against the previous pass
// in --out and measure layout in the page. Blocks until done.
// Exit 0 = the pass ran (findings may exist); 2 = setup error. Progress goes to
// stderr; summary.md is printed to stdout.
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  layoutProbe, mergeWithPrevious, parseCliArgs, planShots, screenUrl, storageStateFor, summarize, usage, validateManifest,
} from './capture-lib.mjs';

const log = msg => process.stderr.write(msg + '\n');
class SetupError extends Error {}

function loadPlaywright(projectDir) {
  const require = createRequire(path.join(path.resolve(projectDir), 'package.json'));
  for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
    try {
      const mod = require(name);
      if (mod?.chromium) return { chromium: mod.chromium, name };
    } catch (e) {
      if (e?.code !== 'MODULE_NOT_FOUND') throw new SetupError(`Loading ${name} from ${projectDir} failed: ${e.message}`);
    }
  }
  throw new SetupError(`Playwright is not installed in ${projectDir} (tried playwright, @playwright/test, playwright-core). ` +
    'Pass --project pointing at a project that has it, or add it there as a dev dependency.');
}

function readManifest(file) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new SetupError(`Cannot read manifest ${file}: ${e.message}`); }
  const dir = path.dirname(path.resolve(file));
  const { manifest, errors } = validateManifest(raw, p => path.resolve(dir, p));
  if (errors.length) throw new SetupError('Invalid manifest:\n  ' + errors.join('\n  '));
  const states = typeof manifest.storageState === 'string' ? [manifest.storageState] : Object.values(manifest.storageState ?? {});
  for (const s of states) if (!fs.existsSync(s)) throw new SetupError('storageState file not found: ' + s);
  return manifest;
}

// Moves the last pass aside so this pass can be diffed against it.
function rotatePrevious(outDir, shots) {
  const resultsFile = path.join(outDir, 'results.json');
  const prevDir = path.join(outDir, 'previous');
  if (!fs.existsSync(resultsFile)) return null;
  let previous;
  try { previous = JSON.parse(fs.readFileSync(resultsFile, 'utf8')); }
  catch (e) { throw new SetupError(`Cannot read previous ${resultsFile}: ${e.message}`); }
  fs.rmSync(prevDir, { recursive: true, force: true });
  fs.mkdirSync(prevDir);
  for (const name of ['results.json', 'summary.md'])
    if (fs.existsSync(path.join(outDir, name))) fs.renameSync(path.join(outDir, name), path.join(prevDir, name));
  for (const s of shots)
    if (fs.existsSync(path.join(outDir, s.file))) fs.renameSync(path.join(outDir, s.file), path.join(prevDir, s.file));
  return previous;
}

async function runActions(page, actions, timeout) {
  for (const a of actions) {
    if (a.type === 'wait') { await page.waitForTimeout(a.target); continue; }
    if (a.type === 'waitFor' && a.target === 'networkidle') { await page.waitForLoadState('networkidle', { timeout }); continue; }
    const loc = page.locator(a.target).first();
    if (a.type === 'click') await loc.click({ timeout });
    else if (a.type === 'fill') await loc.fill(a.value, { timeout });
    else if (a.type === 'select') await loc.selectOption(a.value, { timeout });
    else if (a.type === 'press') await loc.press(a.key, { timeout });
    else if (a.type === 'waitFor') await loc.waitFor({ state: 'visible', timeout });
  }
}

async function captureShot(browser, manifest, shot, outDir, deadline) {
  const remaining = () => Math.max(1000, Math.min(60000, deadline - Date.now()));
  const record = {
    id: shot.id, viewport: shot.viewport, width: shot.size.width, height: shot.size.height,
    deviceScaleFactor: manifest.contextOptions.deviceScaleFactor ?? 1,
    url: screenUrl(manifest.baseUrl, shot.screen.path), file: shot.file, sha256: null,
    status: null, consoleErrors: [], findings: [], error: null,
  };
  const state = storageStateFor(manifest, shot.screen);
  const context = await browser.newContext({
    ...manifest.contextOptions,
    viewport: { width: shot.size.width, height: shot.size.height },
    ...(state ? { storageState: state } : {}),
  });
  const work = (async () => {
    const page = await context.newPage();
    const pushError = msg => { if (record.consoleErrors.length < 20) record.consoleErrors.push(String(msg).slice(0, 300)); };
    page.on('console', m => { if (m.type() === 'error') pushError(m.text()); });
    page.on('pageerror', e => pushError('pageerror: ' + (e?.message ?? e)));
    const idle = shot.screen.waitFor === 'networkidle';
    const response = await page.goto(record.url, { waitUntil: idle ? 'networkidle' : 'load', timeout: remaining() });
    record.status = response ? response.status() : null;
    if (shot.screen.waitFor && !idle) await page.locator(shot.screen.waitFor).first().waitFor({ state: 'visible', timeout: remaining() });
    await runActions(page, shot.screen.actions, remaining());
    await page.evaluate(() => document.fonts?.ready);
    record.findings = await page.evaluate(layoutProbe, 20);
    const png = await page.screenshot({
      path: path.join(outDir, shot.file), fullPage: shot.screen.fullPage, animations: 'disabled', caret: 'hide', timeout: remaining(),
    });
    record.sha256 = createHash('sha256').update(png).digest('hex');
  })();
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('run timeout reached')), Math.max(0, deadline - Date.now()) + 5000); });
  try { await Promise.race([work, limit]); }
  catch (e) { record.error = String(e?.message ?? e).split('\n')[0].slice(0, 300); }
  finally { clearTimeout(timer); await context.close().catch(() => {}); work.catch(() => {}); }
  return record;
}

async function main() {
  let opts, manifest, shots, playwright, previous, browser;
  try {
    opts = parseCliArgs(process.argv.slice(2));
    manifest = readManifest(opts.manifest);
    shots = planShots(manifest, opts.only);
    playwright = loadPlaywright(opts.project);
    fs.mkdirSync(opts.out, { recursive: true });
    try { browser = await playwright.chromium.launch(); }
    catch (e) {
      throw new SetupError(`Chromium failed to launch via ${playwright.name}: ${e.message.split('\n')[0]}. ` +
        'Install the browser from the project (for example `npx playwright install chromium`).');
    }
    previous = rotatePrevious(opts.out, shots);
  } catch (e) {
    await browser?.close().catch(() => {});
    log((e instanceof SetupError || !opts ? '' : 'Setup failed: ') + e.message);
    if (!opts) log('Usage: ' + usage);
    process.exit(2);
  }

  const deadline = Date.now() + opts.timeout * 1000;
  const captured = [];
  log(`capture: ${shots.length} shot(s) via ${playwright.name}, timeout ${opts.timeout}s`);
  for (const [i, shot] of shots.entries()) {
    let record;
    if (Date.now() >= deadline) record = { id: shot.id, viewport: shot.viewport, file: shot.file, sha256: null, error: 'skipped: run timeout reached', findings: [], consoleErrors: [] };
    else record = await captureShot(browser, manifest, shot, opts.out, deadline);
    captured.push(record);
    const notes = [record.error, record.findings?.length ? record.findings.length + ' finding(s)' : null].filter(Boolean).join('; ');
    log(`[${i + 1}/${shots.length}] ${shot.file}${notes ? ' — ' + notes : ''}`);
  }
  await browser.close().catch(() => {});

  const results = {
    generatedAt: new Date().toISOString(),
    manifest: path.resolve(opts.manifest),
    only: opts.only,
    shots: mergeWithPrevious(captured, previous?.shots, manifest),
  };
  fs.writeFileSync(path.join(opts.out, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  const summary = summarize(results.shots, { outDir: path.resolve(opts.out), hasPrevious: Boolean(previous) });
  fs.writeFileSync(path.join(opts.out, 'summary.md'), summary);
  process.stdout.write(summary);
}

main().catch(e => { log('Unexpected failure: ' + (e?.stack ?? e)); process.exit(2); });
