import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';

// The policy is bundled with intake-task; the skill contents live on the worker's host.
const policy = JSON.parse(readFileSync(new URL('../references/skill-policy.json', import.meta.url), 'utf8'));

function select(role, needs, loaded) {
  if (!Object.hasOwn(policy.defaults, role)) {
    throw new Error(`Unknown role: ${role}. Choose one of ${Object.keys(policy.defaults).join(', ')}.`);
  }
  const selected = new Set(policy.defaults[role]);
  for (const name of needs) {
    if (!Object.hasOwn(policy.onDemand, name) || !policy.onDemand[name].roles.includes(role)) {
      throw new Error(`No on-demand rule for ${name} on ${role}.`);
    }
    selected.add(name);
  }
  for (const name of loaded) selected.delete(name);
  return [...selected];
}

function readSkill(name, roots) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new Error(`Invalid skill name: ${name}`);
  for (const root of roots) {
    const path = resolve(root, name, 'SKILL.md');
    try {
      return {name, path, instructions: readFileSync(path, 'utf8')};
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    }
  }
  throw new Error(`Missing ${name}/SKILL.md in the supplied skill roots.`);
}

try {
  const {values, positionals} = parseArgs({allowPositionals: true, options: {
    need: {type: 'string', multiple: true, default: []},
    loaded: {type: 'string', multiple: true, default: []},
    from: {type: 'string', multiple: true, default: []},
  }});
  if (positionals.length !== 1) throw new Error('Usage: skill-scope.mjs ROLE [--need SKILL] [--loaded SKILL] [--from SKILL_ROOT]');
  const names = select(positionals[0], values.need, values.loaded);
  const result = values.from.length ? names.map(name => readSkill(name, values.from)) : names;
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
