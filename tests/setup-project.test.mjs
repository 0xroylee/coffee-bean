import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {delimiter, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const setup = join(repo, 'scripts/setup-project.mjs');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'setup-coffee-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const project = join(root, 'product repo');
  const bin = join(root, 'bin');
  mkdirSync(project);
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, 'node'));
  assert.equal(spawnSync('git', ['init', '-q', project]).status, 0);
  const env = {...process.env, HOME: root, CODEX_HOME: join(root, 'codex'), CLAUDE_CONFIG_DIR: join(root, 'claude'),
    PATH: [bin, '/usr/bin', '/bin'].join(delimiter)};
  function stub(name, body) {
    const target = join(bin, name);
    writeFileSync(target, '#!/usr/bin/env node\n' + body);
    chmodSync(target, 0o755);
  }
  stub('codegraph', `
    require('node:fs').appendFileSync(${JSON.stringify(join(root, 'codegraph-calls'))}, process.argv.slice(2).join(' ') + '\\n');
    process.exit(1);
  `);
  stub('codex', `
    const fs = require('node:fs');
    if (process.argv[2] !== 'exec') process.exit(0);
    const map = fs.existsSync('FEATURES.md') ? 'FEATURES.md' : 'docs/feature-map.md';
    if (!process.env.MISSING_MAP && !fs.existsSync(map)) {
      fs.mkdirSync('docs', {recursive: true}); fs.writeFileSync(map, '# Product features\\n');
    }
    fs.writeFileSync(process.argv[process.argv.indexOf('--output-last-message')+1], JSON.stringify({map_path: map}));
  `);
  const run = (...args) => spawnSync(process.execPath, [setup, ...args, project], {env, encoding: 'utf8', cwd: root});
  return {env, project, run, calls: join(root, 'codegraph-calls')};
}

test('adopts conflicting copies only with a backup and reuses the existing map without CodeGraph', t => {
  const {env, project, run, calls} = fixture(t);
  const customized = join(env.CODEX_HOME, 'skills/init-agents');
  mkdirSync(customized, {recursive: true});
  writeFileSync(join(customized, 'SKILL.md'), 'my local changes');
  writeFileSync(join(project, 'FEATURES.md'), 'Existing canonical map');
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(join(customized, 'SKILL.md'), 'utf8'), 'my local changes');
  const first = run('--backup-existing');
  assert.equal(first.status, 0, first.stderr);
  const second = run('--backup-existing');
  assert.equal(second.status, 0, second.stderr);
  assert.equal(realpathSync(join(env.HOME, '.local/bin/bean')), realpathSync(join(repo, 'scripts/bean')));
  assert.equal(realpathSync(customized), realpathSync(join(repo, 'skills/init-agents')));
  const backups = readdirSync(env.CODEX_HOME).filter(name => name.startsWith('coffee-bean-backup.'));
  assert.equal(backups.length, 1);
  assert.equal(readFileSync(join(env.CODEX_HOME, backups[0], 'skills/init-agents/SKILL.md'), 'utf8'), 'my local changes');
  assert.equal(existsSync(calls), false, 'setup must not invoke codegraph');
  assert.equal(existsSync(join(project, '.codegraph')), false);
  assert.equal(readFileSync(join(project, 'FEATURES.md'), 'utf8'), 'Existing canonical map');
  assert.equal(existsSync(join(project, 'docs/feature-map.md')), false);
});

test('fails if the map step returns a missing file and a retry can finish setup', t => {
  const {env, project, run} = fixture(t);
  env.MISSING_MAP = '1';
  assert.notEqual(run().status, 0);
  delete env.MISSING_MAP;
  const retry = run();
  assert.equal(retry.status, 0, retry.stderr);
  assert.ok(existsSync(join(project, 'docs/feature-map.md')));
});
