import { execFileSync } from 'node:child_process';
import { mkdirSync, openSync, closeSync, readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

function github(endpoint, payload) {
  const args = ['api', endpoint];
  if (payload) args.push('--method', 'POST', '--input', '-');
  return JSON.parse(execFileSync('gh', args, {
    encoding: 'utf8', input: payload && JSON.stringify(payload), timeout: 60_000,
    stdio: ['pipe', 'pipe', 'pipe'],
  }));
}

function isOid(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
}

export function checkAcceptance({tree, review, required, receipts}) {
  const gap = reason => ({verdict: 'INSUFFICIENT_EVIDENCE', reason});
  const lines = typeof review === 'string' ? review.trimEnd().split(/\r?\n/) : [];
  const treeLines = lines.filter(line => line.startsWith('Reviewed-tree: '));
  if (!isOid(tree) || treeLines.length !== 1 ||
      treeLines[0].trimEnd() !== 'Reviewed-tree: ' + tree) {
    return gap('The final review must identify the current candidate tree.');
  }
  const last = lines.at(-1);
  if (last === 'VERDICT: NEEDS_CHANGES') {
    return {verdict: 'NEEDS_CHANGES', reason: 'The final review has confirmed blockers.'};
  }

  const ids = required?.required_checks;
  if (!isOid(required?.baseline_commit) || !Array.isArray(ids) ||
      !ids.every(id => typeof id === 'string' && id.trim() && id === id.trim())) {
    return gap('Supply the baseline and required check IDs from the confirmed brief.');
  }
  if (!Array.isArray(receipts)) return gap('Supply the project check receipts for the candidate.');

  const failed = [];
  const missing = [];
  for (const id of new Set(ids)) {
    const current = receipts.filter(r => r?.required_check === id &&
      r.baseline_commit === required.baseline_commit && r.candidate_tree === tree);
    if (current.some(r => r.status === 'FAIL')) failed.push(id);
    else if (!current.length || !current.every(r => r.status === 'PASS')) missing.push(id);
  }
  if (failed.length) return {verdict: 'NEEDS_CHANGES', reason: 'Required checks failed.', checks: failed};
  if (missing.length) return {...gap('Rerun required checks for this candidate.'), checks: missing};
  if (last !== 'VERDICT: PASS') return gap('The final review must end with VERDICT: PASS.');
  return {verdict: 'PASS'};
}

export function openReviewedPr({repo, base, headRepo = repo, head, sha, tree, review, required, receipts, title, body}, api = github, {stateDir = join(homedir(), '.local', 'state', 'coffee-bean', 'pr-publication')} = {}) {
  const repoName = /^[\w.-]+\/[\w.-]+$/;
  if (![repo, headRepo].every(name => typeof name === 'string' && repoName.test(name)) ||
      !base || !head || !isOid(sha) || !title || !body) {
    throw new Error('Supply the target repo, base, head, full commit SHA, PR title and body.');
  }
  const acceptance = checkAcceptance({tree, review, required, receipts});
  if (acceptance.verdict !== 'PASS') {
    throw Object.assign(new Error(JSON.stringify(acceptance)), {code: acceptance.verdict});
  }
  const key = name => name?.toLowerCase();
  if (key(repo) === key(headRepo) && base === head) throw new Error('Use the unit’s own head branch.');
  const branch = api(`repos/${headRepo}/branches/${encodeURIComponent(head)}`);
  if (branch.commit.sha !== sha || branch.commit.commit.tree.sha !== tree) {
    throw new Error('The published head differs from the reviewed candidate. Reconcile before opening a PR.');
  }

  const pulls = `repos/${repo}/pulls`;
  const headLabel = `${headRepo.split('/')[0]}:${head}`;
  const query = new URLSearchParams({state: 'all', base, head: headLabel, sort: 'created', direction: 'desc'});
  // Each confirmed run owns a fresh branch. Include closed PRs when reconciling lost receipts.
  function findPr() {
    return api(`${pulls}?${query}`).find(pr => pr.head.ref === head && pr.base.ref === base &&
      key(pr.head.repo?.full_name) === key(headRepo) && key(pr.base.repo?.full_name) === key(repo));
  }
  let pr = findPr();
  if (!pr) {
    // A claim is permanent: a crash or lost response can leave creation unconfirmed.
    // Key it by branch pair, not commit, so a moved head cannot bypass it.
    const identity = JSON.stringify([key(repo), base, key(headRepo), head]);
    const claim = join(stateDir, createHash('sha256').update(identity).digest('hex') + '.claim');
    mkdirSync(stateDir, {recursive: true, mode: 0o700});
    const reconcile = () => {
      try { return findPr(); } catch (error) {
        throw new Error(`PR publication is pending: lookup failed (${error.message}). Check GitHub for ${headLabel} into ${base}, then retry. Claim: ${claim}`);
      }
    };
    try {
      closeSync(openSync(claim, 'wx', 0o600));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      pr = reconcile();
      if (!pr) throw new Error(`PR publication is pending: a prior attempt may have created it. Check GitHub for ${headLabel} into ${base}; retry when visible. Claim: ${claim}`);
    }
    if (!pr) {
      const payload = {base, head: key(headRepo) === key(repo) ? head : headLabel, title, body};
      if (key(headRepo) !== key(repo)) payload.head_repo = headRepo.split('/')[1];
      try {
        api(pulls, payload);
      } catch (error) {
        pr = reconcile();
        if (!pr) throw new Error(`PR publication is pending after an uncertain create: ${error.message}. Check GitHub for ${headLabel} into ${base}; retry when visible. Claim: ${claim}`);
      }
      pr ??= reconcile();
      if (!pr) throw new Error(`PR publication is pending: created PR is not yet visible. Check GitHub for ${headLabel} into ${base}; retry when visible. Claim: ${claim}`);
    }
  }
  if (pr?.state !== 'open' || pr.head.sha !== sha || !pr.html_url) {
    throw new Error('Could not verify an open PR at the reviewed head. Keep publication pending.');
  }
  return pr.html_url;
}

function readGateFile(file, format) {
  if (!file) return;
  try {
    const contents = readFileSync(file, 'utf8');
    return format === 'json' ? JSON.parse(contents) : contents;
  } catch {
    return undefined;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const keys = ['repo', 'base', 'head-repo', 'head', 'sha', 'tree', 'review', 'required-checks', 'receipts', 'title', 'body-file'];
    const options = Object.fromEntries(keys.map(key => [key, {type: 'string'}]));
    options['check-only'] = {type: 'boolean'};
    const {values} = parseArgs({options});
    const inputs = {
      tree: values.tree, review: readGateFile(values.review),
      required: readGateFile(values['required-checks'], 'json'),
      receipts: readGateFile(values.receipts, 'json'),
    };
    if (values['check-only']) {
      const result = checkAcceptance(inputs);
      console.log(JSON.stringify(result));
      process.exitCode = {PASS: 0, NEEDS_CHANGES: 1, INSUFFICIENT_EVIDENCE: 2}[result.verdict];
    } else {
      const url = openReviewedPr({...values, ...inputs, headRepo: values['head-repo'],
        body: readFileSync(values['body-file'], 'utf8')});
      console.log(url);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = error.code === 'INSUFFICIENT_EVIDENCE' ? 2 : 1;
  }
}
