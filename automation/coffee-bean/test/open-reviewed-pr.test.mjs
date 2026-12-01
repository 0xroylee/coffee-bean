import assert from 'node:assert/strict';
import test from 'node:test';
import {openReviewedPr} from '../skills/intake-task/scripts/open-reviewed-pr.mjs';

const sha = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const url = 'https://github.com/demo/product/pull/17';
const task = {
  repo: 'demo/product', base: 'trunk', head: 'delivery/17', sha,
  review: `Reviewed-tree: ${tree}\nVERDICT: PASS\n`, title: 'Fix #17', body: 'Checked the CLI.',
};

function fixture({input = task, commit = sha, remoteTree = tree, loseReceipt, prState = 'open', prSha = sha} = {}) {
  const headRepo = input.headRepo ?? input.repo;
  const pull = {state: prState, html_url: url, base: {ref: input.base, repo: {full_name: input.repo}},
    head: {ref: input.head, sha: prSha, repo: {full_name: headRepo}}};
  const records = [];
  const creates = [];
  function api(endpoint, payload) {
    if (endpoint === `repos/${headRepo}/branches/delivery%2F17`) {
      return {commit: {sha: commit, commit: {tree: {sha: remoteTree}}}};
    }
    if (endpoint.startsWith(`repos/${input.repo}/pulls?`)) {
      const query = new URLSearchParams(endpoint.split('?')[1]);
      assert.equal(query.get('state'), 'all');
      assert.equal(query.get('base'), input.base);
      assert.equal(query.get('head'), headRepo.split('/')[0] + ':' + input.head);
      return records;
    }
    assert.equal(endpoint, `repos/${input.repo}/pulls`);
    creates.push(payload);
    records.push(pull);
    if (loseReceipt) throw new Error('Connection lost after create');
    return pull;
  }
  return {api, records, creates, pull};
}

test('publishes the passed tree once and resumes at the same URL after a lost response', () => {
  const {api, creates} = fixture({loseReceipt: true});
  assert.equal(openReviewedPr(task, api), url);
  assert.equal(openReviewedPr(task, api), url);
  assert.deepEqual(creates, [{base: task.base, head: task.head, title: task.title, body: task.body}]);
});

test('reads a reviewer’s Markdown hard line break after the tree ID', () => {
  const review = ['Independent review finished.', 'Reviewed-tree: ' + tree + '  ', 'VERDICT: PASS'].join('\r\n');
  assert.equal(openReviewedPr({...task, review}, fixture().api), url);
});

test('withholds publication on either non-pass verdict, a missing tree or changed content', () => {
  for (const verdict of ['NEEDS_CHANGES', 'INSUFFICIENT_EVIDENCE']) {
    assert.throws(() => openReviewedPr({...task, review: task.review.replace('PASS', verdict)},
      () => assert.fail('unexpected API call')), /final review/);
  }
  assert.throws(() => openReviewedPr({...task, review: 'VERDICT: PASS'}, () => assert.fail()), /final review/);
  for (const options of [{commit: 'c'.repeat(40)}, {remoteTree: 'd'.repeat(40)}]) {
    const {api, creates} = fixture(options);
    assert.throws(() => openReviewedPr(task, api), /published head/);
    assert.equal(creates.length, 0);
  }
});

test('reconciles forks by both repositories and branches', () => {
  const input = {...task, headRepo: 'dev/product-fork'};
  const {api, creates, records, pull} = fixture({input});
  records.push({...pull, head: {...pull.head, repo: {full_name: 'dev/another-fork'}}});
  assert.equal(openReviewedPr(input, api), url);
  assert.equal(creates[0].head, 'dev:delivery/17');
  assert.equal(creates[0].head_repo, 'product-fork');
});

test('a closed PR or moved PR head never becomes a success or a duplicate', () => {
  for (const options of [{prState: 'closed'}, {prSha: 'e'.repeat(40)}]) {
    const {api, creates, records, pull} = fixture(options);
    records.push(pull);
    assert.throws(() => openReviewedPr(task, api), /publication pending/);
    assert.equal(creates.length, 0);
  }
});

test('a failed PR lookup cannot fall through to create', () => {
  const {api, creates} = fixture();
  assert.throws(() => openReviewedPr(task, (path, payload) => {
    if (path.includes('?')) throw new Error('lookup failed');
    return api(path, payload);
  }), /lookup failed/);
  assert.equal(creates.length, 0);
});
