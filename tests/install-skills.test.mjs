import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'coffee-bean install '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const upstream = join(dir, 'upstream');
  const clone = join(dir, 'coffee-bean');
  const home = join(dir, 'home');
  const bin = join(home, '.local/bin');
  const tools = join(dir, 'tools');
  mkdirSync(tools);
  symlinkSync(process.execPath, join(tools, 'node'));
  const env = { ...process.env, HOME: home, PATH: [bin, tools, '/usr/bin', '/bin'].join(':'), CODEX_HOME: join(dir, 'codex'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), PI_CODING_AGENT_DIR: join(dir, 'pi') };
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, stdio: 'pipe' });
  git(dir, 'init', '--quiet', '-b', 'main', upstream);
  function write(relative, contents) {
    const path = join(upstream, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  function commit(message) {
    git(upstream, 'add', '.');
    git(upstream, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '--quiet', '-m', message);
  }
  for (const file of ['install', 'scripts/install-skills.sh', 'scripts/bean', 'scripts/skill-mono']) {
    const dest = join(upstream, file);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(project, file), dest);
    chmodSync(dest, 0o755);
  }
  write('skills/one/SKILL.md', 'first');
  write('agents/codex/worker.toml', 'test worker');
  write('agents/claude/worker.md', 'test worker');
  commit('Initial skills');
  git(dir, 'clone', '--quiet', upstream, clone);
  const run = (...args) => spawnSync(join(clone, 'install'), args, { cwd: dir, env, encoding: 'utf8' });
  return { upstream, clone, env, bin, dir, git, write, commit, run };
}

test('installed command updates its own checkout from another repository', t => {
  const f = fixture(t);
  const caller = join(f.dir, 'another project');
  f.git(f.dir, 'clone', '--quiet', f.upstream, caller);
  const callerHead = f.git(caller, 'rev-parse', 'HEAD');
  assert.equal(f.run('codex').status, 0);
  assert.equal(f.run('codex').status, 0);
  f.write('skills/two/SKILL.md', 'new');
  f.commit('Add a skill');
  const env = { ...f.env, GIT_DIR: join(caller, '.git'), GIT_WORK_TREE: caller };
  const update = spawnSync('bean', ['update', 'codex'], { cwd: caller, env, encoding: 'utf8' });
  assert.equal(update.status, 0, update.error?.message || update.stderr);
  assert.deepEqual(f.git(caller, 'rev-parse', 'HEAD'), callerHead);
  assert.ok(existsSync(join(f.env.CODEX_HOME, 'skills/two/SKILL.md')));
  assert.equal(existsSync(f.env.CLAUDE_CONFIG_DIR), false);
  assert.equal(f.git(caller, 'status', '--porcelain').toString(), '');
  assert.deepEqual(f.git(f.clone, 'rev-parse', 'HEAD'), f.git(f.upstream, 'rev-parse', 'HEAD'));
});

test('Pi install and update link skills only into the selected Pi profile', t => {
  const f = fixture(t);
  const installed = f.run('pi');
  assert.equal(installed.status, 0, installed.stderr);
  assert.ok(existsSync(join(f.env.PI_CODING_AGENT_DIR, 'skills/one/SKILL.md')));
  assert.equal(existsSync(f.env.CODEX_HOME), false);
  assert.equal(existsSync(f.env.CLAUDE_CONFIG_DIR), false);
  f.write('skills/two/SKILL.md', 'updated');
  f.commit('Update Pi skills');
  const updated = spawnSync('bean', ['update', 'pi'], { cwd: f.dir, env: f.env, encoding: 'utf8' });
  assert.equal(updated.status, 0, updated.stderr);
  assert.ok(existsSync(join(f.env.PI_CODING_AGENT_DIR, 'skills/two/SKILL.md')));
});

test('installer explains PATH setup and preserves a foreign command', t => {
  const f = fixture(t);
  const outsidePath = { ...f.env, PATH: '/usr/bin:/bin' };
  const install = () => spawnSync(join(f.clone, 'install'), [], { env: outsidePath, encoding: 'utf8' });
  assert.match(install().stdout, /export PATH="\$HOME\/\.local\/bin:\$PATH"/);
  const command = join(f.bin, 'bean');
  rmSync(command);
  writeFileSync(command, 'my command', { mode: 0o755 });
  const conflict = f.run('all', '--backup-existing');
  assert.notEqual(conflict.status, 0);
  assert.match(conflict.stderr, /bean/);
  assert.equal(readFileSync(command, 'utf8'), 'my command');
});

test('installed board uses the caller directory for relative paths', t => {
  const f = fixture(t);
  const pkg = join(f.clone, 'automation/coffee-bean');
  mkdirSync(join(pkg, 'lark'), { recursive: true });
  mkdirSync(join(pkg, 'workers'), { recursive: true });
  for (const bundle of ['lark/board.mjs', 'workers/job.mjs']) {
    copyFileSync(join(project, 'automation/coffee-bean', bundle), join(pkg, bundle));
  }
  const intake = 'skills/intake-task';
  mkdirSync(join(pkg, intake, 'scripts'), { recursive: true });
  mkdirSync(join(pkg, intake, 'references'));
  for (const file of ['scripts/repo-config.mjs', 'references/repo-config.schema.json', 'references/skill-policy.json']) {
    copyFileSync(join(project, 'automation/coffee-bean', intake, file), join(pkg, intake, file));
  }
  writeFileSync(join(pkg, '.node-runtime'), f.git(f.clone, 'rev-parse', 'HEAD').toString() + 'lark/board.mjs\nworkers/job.mjs\n');
  mkdirSync(join(pkg, 'scripts'));
  writeFileSync(join(pkg, 'scripts/build-runtime.sh'), 'exit 97\n');
  const installed = f.run();
  assert.equal(installed.status, 0, installed.stderr);
  const caller = join(f.dir, 'product checkout');
  mkdirSync(caller);
  const env = { PATH: f.env.PATH, HOME: f.env.HOME };
  const run = (cmd, args) => spawnSync(cmd, args, { cwd: caller, env, encoding: 'utf8' });
  writeFileSync(join(caller, 'custom board.yaml'), [
    'schemaVersion: 1', 'roles: {operator: Operator}', 'stages:',
    '  done: {label: Delivered, roles: [operator], summary: Caller blueprint}', ''
  ].join('\n'));
  for (const flags of [[], ['--blueprint', 'custom board.yaml']]) {
    const args = [...flags, '--snapshot'];
    const direct = run(process.execPath, [join(pkg, 'lark/board.mjs'), ...args]);
    const actual = run('bean', ['board', ...args]);
    assert.equal(direct.status, 0, direct.stderr);
    assert.equal(actual.status, 0, actual.stderr);
    assert.equal(actual.stdout, direct.stdout);
    assert.match(actual.stdout, flags.length ? /Caller blueprint/ : /Blueprint only/);
  }
  f.git(caller, 'init', '-q');
  const initialized = run('bean', ['blueprint', 'init', '--preset', 'pi']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const preview = run('bean', ['blueprint', 'show', '--json']);
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(JSON.parse(preview.stdout).roles.find(role => role.role === 'build').harness, 'pi');
  const custom = join(caller, '.coffee-bean', 'blueprint.yaml');
  const onboard = run('bean', ['onboard', '--preset', 'mixed']);
  assert.equal(onboard.status, 0, onboard.stderr);
  const seeded = readFileSync(custom, 'utf8');
  assert.match(seeded, /First blocker/);
  const mixed = run('bean', ['blueprint', 'show', '--json']);
  assert.equal(mixed.status, 0, mixed.stderr);
  const routes = JSON.parse(mixed.stdout).roles;
  assert.deepEqual(routes.filter(({role}) => ['coordinator', 'build', 'review'].includes(role)).map(({harness}) => harness), ['claude', 'codex', 'codex']);
  const saved = join(caller, '.coffee-bean', 'config.json');
  const settings = JSON.parse(readFileSync(saved, 'utf8'));
  settings.requiredChecks = ['links'];
  settings.models = {build: {effort: 'low'}};
  writeFileSync(saved, JSON.stringify(settings));
  writeFileSync(custom, readFileSync(join(caller, 'custom board.yaml'), 'utf8'));
  const repeat = run('bean', ['onboard', '--preset', 'mixed']);
  assert.equal(repeat.status, 0, repeat.stderr);
  assert.deepEqual(JSON.parse(readFileSync(saved, 'utf8')), settings);
  const fromProject = run('bean', ['board', '--view', 'blueprint', '--snapshot']);
  assert.equal(fromProject.status, 0, fromProject.stderr);
  assert.match(fromProject.stdout, /Delivered/);
  assert.doesNotMatch(readFileSync(custom, 'utf8'), /First blocker/);
  const job = run('bean', ['job', '--help']);
  assert.equal(job.status, 0, job.stderr);
  assert.match(job.stdout, /bean job start/);
  const missing = run('bean', ['board', '--scope', 'missing group', '--thread', 'om_missing']);
  assert.notEqual(missing.status, 0);
  assert.equal(existsSync(join(caller, 'missing group')), false);
});

test('source installs build bundles before linking and rebuild on update', t => {
  const f = fixture(t);
  const script = 'automation/coffee-bean/scripts/build-runtime.sh';
  const builder = version => [
    '#!/bin/sh',
    'set -eu',
    'cd "$(dirname "$0")/.."',
    'mkdir -p workers',
    `printf "build ${version}\\n" > workers/job.mjs`,
    'git rev-parse HEAD > .node-runtime',
    'printf "workers/job.mjs\\n" >> .node-runtime',
    `printf "build ${version}\\n"`,
    '',
  ].join('\n');
  f.write(script, builder(1));
  f.commit('Add runtime builder');
  const install = f.run('--update');
  assert.equal(install.status, 0, install.stderr);
  assert.match(install.stdout, /build 1/);
  const repeat = f.run();
  assert.equal(repeat.status, 0, repeat.stderr);
  assert.doesNotMatch(repeat.stdout, /build 1/);
  f.write(script, builder(2));
  f.commit('Update runtime builder');
  const update = spawnSync('bean', ['update'], { cwd: f.dir, env: f.env, encoding: 'utf8' });
  assert.equal(update.status, 0, update.stderr);
  assert.match(update.stdout, /build 2/);
  assert.equal(readFileSync(join(f.clone, 'automation/coffee-bean/workers/job.mjs'), 'utf8'), 'build 2\n');
});

test('short commands install both hosts and link new entries after a fast-forward', t => {
  const f = fixture(t);
  const installed = f.run();
  assert.equal(installed.status, 0, installed.stderr);
  for (const host of [f.env.CODEX_HOME, f.env.CLAUDE_CONFIG_DIR]) {
    assert.equal(realpathSync(join(host, 'skills/one')), realpathSync(join(f.clone, 'skills/one')));
  }
  assert.ok(existsSync(join(f.env.CODEX_HOME, 'agents/worker.toml')));
  assert.ok(existsSync(join(f.env.CLAUDE_CONFIG_DIR, 'agents/worker.md')));
  f.write('skills/one/SKILL.md', 'updated');
  f.write('skills/two/SKILL.md', 'new');
  f.write('agents/claude/new-worker.md', 'new worker');
  f.commit('Update skills and worker profiles');
  const updated = f.run('--update');
  assert.equal(updated.status, 0, updated.stderr);
  for (const host of [f.env.CODEX_HOME, f.env.CLAUDE_CONFIG_DIR]) {
    assert.equal(readFileSync(join(host, 'skills/one/SKILL.md'), 'utf8'), 'updated');
    assert.ok(existsSync(join(host, 'skills/two/SKILL.md')));
  }
  assert.ok(existsSync(join(f.env.CLAUDE_CONFIG_DIR, 'agents/new-worker.md')));
});

test('single-host update keeps host selection and stops before linking if Git cannot update', t => {
  const f = fixture(t);
  assert.equal(f.run('codex').status, 0);
  f.write('skills/two/SKILL.md', 'new');
  f.commit('Add a skill');
  const update = f.run('--update', 'codex');
  assert.equal(update.status, 0, update.stderr);
  assert.ok(existsSync(join(f.env.CODEX_HOME, 'skills/two/SKILL.md')));
  assert.equal(existsSync(f.env.CLAUDE_CONFIG_DIR), false);

  writeFileSync(join(f.clone, 'skills/one/SKILL.md'), 'my local edit');
  f.write('skills/one/SKILL.md', 'incoming edit');
  f.commit('Edit the same file upstream');
  const blocked = f.run('--update', 'claude');
  assert.notEqual(blocked.status, 0);
  assert.equal(readFileSync(join(f.clone, 'skills/one/SKILL.md'), 'utf8'), 'my local edit');
  assert.equal(existsSync(f.env.CLAUDE_CONFIG_DIR), false);
});

test('removes the retired skill link owned by this checkout and preserves a foreign link', t => {
  const f = fixture(t);
  const name = 'pr-review-with-screenshots';
  const codexLink = join(f.env.CODEX_HOME, 'skills', name);
  const claudeLink = join(f.env.CLAUDE_CONFIG_DIR, 'skills', name);
  assert.equal(f.run().status, 0);
  symlinkSync(join(realpathSync(f.clone), 'skills', name), codexLink);
  symlinkSync(join(f.upstream, 'skills', name), claudeLink);
  assert.equal(f.run().status, 0);
  assert.equal(lstatSync(codexLink, { throwIfNoEntry: false }), undefined);
  assert.ok(lstatSync(claudeLink).isSymbolicLink());
});

test('a pre-rename skill-mono link keeps working and update installs bean', t => {
  const f = fixture(t);
  mkdirSync(f.bin, { recursive: true });
  symlinkSync(join(f.clone, 'scripts/skill-mono'), join(f.bin, 'skill-mono'));
  const update = spawnSync('skill-mono', ['update', 'codex'], { cwd: f.dir, env: f.env, encoding: 'utf8' });
  assert.equal(update.status, 0, update.stderr);
  assert.match(update.stderr, /now called bean/);
  assert.equal(realpathSync(join(f.bin, 'bean')), realpathSync(join(f.clone, 'scripts/bean')));
  assert.equal(spawnSync('bean', ['where'], { env: f.env, encoding: 'utf8' }).stdout.trim(), realpathSync(f.clone));
});
