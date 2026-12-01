import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const scope = fileURLToPath(new URL('../skills/intake-task/scripts/skill-scope.mjs', import.meta.url));
const repoSkills = fileURLToPath(new URL('../../../skills/', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [scope, ...args], {encoding: 'utf8'});
function selected(...args) {
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('each entry reads its own default; general workers receive no skill body at startup', () => {
  for (const [role, name] of [['intake', 'intake-task'], ['coordinator', 'run-paseo-workflow'], ['map-worker', 'create-product-feature-map']]) {
    const [skill] = selected(role, '--from', repoSkills);
    assert.equal(skill.name, name);
    assert.ok(skill.instructions.includes('name: ' + name));
    assert.deepEqual(selected(role), [name]);
  }
  for (const role of ['planner', 'builder', 'fixer', 'reviewer']) {
    assert.deepEqual(selected(role, '--from', '/missing-skill-root'), []);
  }
});

test('late UI evidence adds one skill to this reviewer and stays local to its context', () => {
  const need = ['reviewer', '--need', 'pr-review-with-screenshots'];
  const [skill] = selected(...need, '--need', 'pr-review-with-screenshots', '--from', repoSkills);
  assert.equal(skill.name, 'pr-review-with-screenshots');
  assert.ok(skill.instructions.includes('## Choose the captures'));
  assert.deepEqual(selected(...need, '--loaded', skill.name, '--from', '/missing-skill-root'), []);
  assert.deepEqual(selected('reviewer'), []);
  assert.deepEqual(selected(...need), [skill.name]);
});

test('external on-demand skills resolve in host root order; missing skills emit no partial packet', t => {
  const root = mkdtempSync(join(tmpdir(), 'coffee-skills-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  mkdirSync(join(root, 'grilling'));
  writeFileSync(join(root, 'grilling/SKILL.md'), 'Ask the unresolved question.');
  const args = ['intake', '--need', 'grilling', '--from', repoSkills];
  const missing = run(...args);
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /Missing grilling/);
  const result = selected(...args, '--from', root, '--loaded', 'intake-task');
  assert.deepEqual(result, [{name: 'grilling', path: join(root, 'grilling/SKILL.md'), instructions: 'Ask the unresolved question.'}]);
});

test('unknown roles, unlisted skills and needs assigned to the wrong role are rejected', () => {
  for (const args of [['toString'], ['planner', '--need', '../unlisted'], ['reviewer', '--need', 'grilling']]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
  }
});
