import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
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

export function openReviewedPr({repo, base, headRepo = repo, head, sha, review, title, body}, api = github) {
  const oid = /^[0-9a-f]{40}$/;
  const repoName = /^[\w.-]+\/[\w.-]+$/;
  if (![repo, headRepo].every(name => typeof name === 'string' && repoName.test(name)) ||
      !base || !head || !oid.test(sha) || !title || !body) {
    throw new Error('Supply the target repo, base, head, full commit SHA, PR title and body.');
  }
  const treeLines = review.split(/\r?\n/).filter(line => line.startsWith('Reviewed-tree: '));
  const tree = treeLines[0]?.slice('Reviewed-tree: '.length).trimEnd();
  if (treeLines.length !== 1 || !oid.test(tree) || review.trimEnd().split(/\r?\n/).at(-1) !== 'VERDICT: PASS') {
    throw new Error('The final review must identify one Git tree and end with VERDICT: PASS.');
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
    const payload = {base, head: key(headRepo) === key(repo) ? head : headLabel, title, body};
    if (key(headRepo) !== key(repo)) payload.head_repo = headRepo.split('/')[1];
    try {
      api(pulls, payload);
    } catch (error) {
      pr = findPr();
      if (!pr) throw error;
    }
    pr ??= findPr();
  }
  if (pr?.state !== 'open' || pr.head.sha !== sha || !pr.html_url) {
    throw new Error('Could not verify an open PR at the reviewed head. Keep publication pending.');
  }
  return pr.html_url;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const keys = ['repo', 'base', 'head-repo', 'head', 'sha', 'review', 'title', 'body-file'];
    const {values} = parseArgs({options: Object.fromEntries(keys.map(key => [key, {type: 'string'}]))});
    const url = openReviewedPr({...values, headRepo: values['head-repo'],
      review: readFileSync(values.review, 'utf8'), body: readFileSync(values['body-file'], 'utf8')});
    console.log(url);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
