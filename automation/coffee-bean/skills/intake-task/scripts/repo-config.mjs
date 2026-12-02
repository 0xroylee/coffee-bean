import {execFileSync} from 'node:child_process';
import {closeSync, constants, fstatSync, linkSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, relative, resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const schema = JSON.parse(readFileSync(new URL('../references/repo-config.schema.json', import.meta.url), 'utf8'));
const configPath = '.coffee-bean/config.json';

// Validate this bundled contract only. The role properties and enums come from the schema.
function validate(value, rule, where) {
  if (rule.$ref === '#/$defs/role') return validate(value, schema.$defs.role, where);
  if (Object.hasOwn(rule, 'const') && value !== rule.const) throw new Error(`${where} must be ${rule.const}.`);
  if (rule.enum && !rule.enum.includes(value)) throw new Error(`Invalid ${where}; expected ${rule.enum.join(', ')}.`);
  if (rule.type === 'string' && (typeof value !== 'string' || !new RegExp(rule.pattern, 'u').test(value))) {
    throw new Error(`Invalid identifier at ${where}.`);
  }
  if (rule.type === 'array') {
    if (!Array.isArray(value) || new Set(value).size !== value.length) throw new Error(`${where} must be a list of unique IDs.`);
    value.forEach((item, i) => validate(item, rule.items, `${where}[${i}]`));
  }
  if (rule.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${where} must be an object.`);
    if (Object.keys(value).length < (rule.minProperties ?? 0)) throw new Error(`${where} is empty.`);
    for (const key of rule.required ?? []) {
      if (!Object.hasOwn(value, key)) throw new Error(`Missing ${where}.${key}.`);
    }
    for (const [key, item] of Object.entries(value)) {
      if (!Object.hasOwn(rule.properties, key)) throw new Error(`Unknown field ${where}.${key}.`);
      validate(item, rule.properties[key], `${where}.${key}`);
    }
  }
}

function git(repo, ...args) {
  const env = {...process.env, GIT_NO_REPLACE_OBJECTS: '1'};
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']) delete env[key];
  return execFileSync('git', ['-C', repo, ...args], {env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trimEnd();
}

function configAt(repo, base) {
  if (!/^[0-9a-f]{40}$/.test(base) || git(repo, 'cat-file', '-t', base) !== 'commit') {
    throw new Error('Supply the full baseline commit SHA.');
  }
  // Reading Git blobs binds settings to the confirmed revision and never follows worktree symlinks.
  const parent = git(repo, 'ls-tree', base, '--', '.coffee-bean');
  if (parent && !parent.startsWith('040000 tree ')) throw new Error('.coffee-bean must be a directory at the baseline.');
  const entry = git(repo, 'ls-tree', base, '--', configPath);
  if (!entry) return {config: {schemaVersion: 1}, blob: null};
  const match = /^100(?:644|755) blob ([0-9a-f]{40})\t\.coffee-bean\/config\.json$/.exec(entry);
  if (!match) throw new Error(`${configPath} must be a regular file at the baseline.`);
  const config = JSON.parse(git(repo, 'cat-file', 'blob', match[1]));
  validate(config, schema, configPath);
  return {config, blob: match[1]};
}

export function resolveConfig(repo, base, task) {
  const {config, blob} = configAt(repo, base);
  validate(task, {type: 'object', required: ['requiredChecks'], properties: {
    requiredChecks: schema.properties.requiredChecks, models: schema.properties.models,
  }}, 'task');
  const models = {...config.models};
  for (const [role, settings] of Object.entries(task.models ?? {})) models[role] = {...models[role], ...settings};
  return {
    schemaVersion: 1, baseline_commit: base, config_blob: blob,
    required_checks: [...new Set([...(config.requiredChecks ?? []), ...task.requiredChecks])],
    models,
  };
}

function pinConfig(file, bytes, repo) {
  const parent = realpathSync(dirname(resolve(file)));
  const dest = join(parent, basename(file));
  const rel = relative(repo, dest);
  if (rel !== '..' && !rel.startsWith('..' + sep)) throw new Error('Save the run snapshot outside the product checkout.');
  const temp = mkdtempSync(join(parent, '.coffee-bean-'));
  try {
    const ready = join(temp, 'snapshot');
    writeFileSync(ready, bytes, {mode: 0o600});
    try {
      linkSync(ready, dest);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const existing = openSync(dest, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        if (!fstatSync(existing).isFile() || readFileSync(existing, 'utf8') !== bytes) {
          throw new Error('A different run configuration is already pinned here.');
        }
      } finally {
        closeSync(existing);
      }
    }
  } finally {
    rmSync(temp, {recursive: true, force: true});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const {values} = parseArgs({options: {repo: {type: 'string'}, base: {type: 'string'}, task: {type: 'string'}, out: {type: 'string'}}});
    if (!values.repo || !values.base || !values.task) throw new Error('Usage: repo-config.mjs --repo DIR --base SHA --task FILE [--out FILE]');
    const repo = realpathSync(git(values.repo, 'rev-parse', '--show-toplevel'));
    const settings = resolveConfig(repo, values.base, JSON.parse(readFileSync(values.task, 'utf8')));
    const bytes = JSON.stringify(settings, null, 2) + '\n';
    if (values.out) pinConfig(values.out, bytes, repo);
    process.stdout.write(bytes);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
