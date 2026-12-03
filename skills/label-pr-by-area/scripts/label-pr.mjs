import {execFileSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

function github(path, {body, pages} = {}) {
  const args = ['api', path];
  if (pages) args.push('--paginate', '--jq', '.[] | {name} | @json');
  if (body) args.push('--method', 'POST', '--input', '-');
  const output = execFileSync('gh', args, {
    encoding: 'utf8', input: body && JSON.stringify(body), timeout: 60_000,
  });
  if (pages) return output.split('\n').filter(Boolean).map(line => JSON.parse(line));
  return JSON.parse(output);
}

export function labelPr({repo, number, head, names, apply = false, createMissing = false}, api = github) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^[1-9]\d*$/.test(number) || !/^[a-f0-9]{40}$/.test(head) ||
      !names.length || names.some(name => !name.trim() || name !== name.trim() || name.length > 50)) {
    throw new Error('Supply OWNER/REPO, PR number, full head SHA and one or more valid label names.');
  }
  if (createMissing && !apply) throw new Error('--create-missing requires --apply.');
  const base = 'repos/' + repo;
  function readPull() {
    const pull = api(base + '/pulls/' + number);
    if (pull.base.repo.full_name.toLowerCase() !== repo.toLowerCase() || pull.head.sha !== head) {
      throw new Error('PR repository or head changed. Recheck the diff and label evidence.');
    }
    return pull;
  }
  const pull = readPull();
  const catalog = new Map(api(base + '/labels?per_page=100', {pages: true})
    .map(label => [label.name.toLowerCase(), label.name]));
  const proposed = new Map();
  for (const name of names) {
    const key = name.toLowerCase();
    if (!proposed.has(key)) proposed.set(key, catalog.get(key) ?? name);
  }
  const current = new Set(pull.labels.map(label => label.name.toLowerCase()));
  const needed = [...proposed.values()].filter(name => !current.has(name.toLowerCase()));
  const missing = needed.filter(name => !catalog.has(name.toLowerCase()));
  const existing = needed.filter(name => catalog.has(name.toLowerCase()));
  const result = {url: pull.html_url, head, alreadyPresent: [...proposed.values()].filter(name => current.has(name.toLowerCase()))};
  if (!apply) return {...result, wouldAdd: existing, missing};

  if (createMissing && missing.length) {
    readPull();
    for (const name of missing) api(base + '/labels', {body: {name, color: '1d76db'}});
  }
  const add = createMissing ? needed : existing;
  if (add.length) {
    readPull();
    api(base + '/issues/' + number + '/labels', {body: {labels: add}});
  }
  const verified = new Set(readPull().labels.map(label => label.name.toLowerCase()));
  const expected = [...result.alreadyPresent, ...add];
  if (expected.some(name => !verified.has(name.toLowerCase()))) {
    throw new Error('GitHub has not confirmed every requested addition. Read the current labels and retry.');
  }
  return {...result, added: add, verified: expected, missing: createMissing ? [] : missing};
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const {values, positionals: [repo, number, head, ...names]} = parseArgs({allowPositionals: true, options: {
      apply: {type: 'boolean'}, 'create-missing': {type: 'boolean'},
    }});
    const result = labelPr({repo, number, head, names, apply: values.apply, createMissing: values['create-missing']});
    console.log(JSON.stringify(result, null, 2));
    if (values.apply && result.missing.length) process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
