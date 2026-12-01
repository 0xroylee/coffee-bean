import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';

const policy = JSON.parse(readFileSync(new URL('../references/skill-policy.json', import.meta.url), 'utf8'));
const catalog = new Map();
for (const [source, group] of Object.entries(policy.sources)) {
  if (group.repository && !/^[a-f0-9]{40}$/.test(group.revision)) {
    throw new Error(`Pin upstream ${source} to a full Git commit.`);
  }
  for (const [name, file] of Object.entries(group.files)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new Error(`Invalid skill name: ${name}`);
    if (!/^(?:[\w-]+\/)*[\w-]+\.md$/.test(file)) throw new Error(`Expected a repository-relative Markdown path: ${file}`);
    if (catalog.has(name)) throw new Error(`Duplicate skill source: ${name}`);
    const item = {name, source, file,
      defaults: Object.keys(policy.defaults).filter(role => policy.defaults[role].includes(name)),
      onDemand: policy.onDemand[name] ?? null};
    if (group.installed) item.installedPath = `${name}/SKILL.md`;
    if (group.repository) item.url = `https://github.com/${group.repository}/blob/${group.revision}/${file}`;
    catalog.set(name, item);
  }
}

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
  for (const name of selected) {
    if (!catalog.has(name)) throw new Error(`Missing source in allowlist: ${name}`);
  }
  return [...selected];
}

function checkoutRoots(entries) {
  const roots = new Map();
  for (const value of entries) {
    const separator = value.indexOf('=');
    const source = value.slice(0, separator);
    if (separator < 1 || !value.slice(separator + 1) || !Object.hasOwn(policy.sources, source) ||
        !policy.sources[source].revision || roots.has(source)) {
      throw new Error(`Expected one --checkout SOURCE=DIRECTORY for a listed upstream: ${value}`);
    }
    roots.set(source, resolve(value.slice(separator + 1)));
  }
  return roots;
}

async function readSkill(name, roots, checkouts, remote) {
  const item = catalog.get(name);
  const group = policy.sources[item.source];
  if (checkouts.has(item.source)) {
    const checkout = checkouts.get(item.source);
    // Read the pinned Git blob even when the checkout has edits or a different HEAD.
    const instructions = execFileSync('git', ['--no-replace-objects', '-C', checkout, 'cat-file', 'blob',
      `${group.revision}:${item.file}`], {encoding: 'utf8', env: {...process.env, GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: ''}});
    return {name, path: item.url, instructions, checkout};
  }
  for (const root of item.installedPath ? roots : []) {
    const path = resolve(root, item.installedPath);
    try {
      return {name, path, instructions: readFileSync(path, 'utf8')};
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    }
  }
  if (remote && item.url) {
    const raw = `https://raw.githubusercontent.com/${group.repository}/${group.revision}/${item.file}`;
    const response = await fetch(raw, {redirect: 'error', signal: AbortSignal.timeout(20_000)});
    if (!response.ok) throw new Error(`Cannot load ${name} from ${item.url} (HTTP ${response.status}).`);
    return {name, path: item.url, instructions: await response.text()};
  }
  const fallback = item.url ? ` Supply --checkout ${item.source}=DIRECTORY or --remote.` : '';
  throw new Error(`Missing ${item.installedPath ?? item.file}.${fallback}`);
}

try {
  const {values, positionals} = parseArgs({allowPositionals: true, options: {
    need: {type: 'string', multiple: true, default: []},
    loaded: {type: 'string', multiple: true, default: []},
    from: {type: 'string', multiple: true, default: []},
    checkout: {type: 'string', multiple: true, default: []},
    remote: {type: 'boolean', default: false},
    catalog: {type: 'boolean', default: false},
  }});
  if (values.catalog) {
    if (process.argv.slice(2).length !== 1) throw new Error('Use --catalog on its own.');
    console.log(JSON.stringify([...catalog.values()], null, 2));
  } else {
    if (positionals.length !== 1) throw new Error('Usage: skill-scope.mjs --catalog | ROLE [--need SKILL] [--loaded SKILL] [--from SKILL_ROOT] [--checkout SOURCE=DIRECTORY] [--remote]');
    const names = select(positionals[0], values.need, values.loaded);
    const checkouts = checkoutRoots(values.checkout);
    const result = [];
    for (const name of names) {
      result.push(values.from.length || checkouts.size || values.remote
        ? await readSkill(name, values.from, checkouts, values.remote) : name);
    }
    console.log(JSON.stringify(result));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
