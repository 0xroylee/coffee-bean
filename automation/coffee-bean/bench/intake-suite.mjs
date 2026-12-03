import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const bench = dirname(fileURLToPath(import.meta.url));
export const hash = text => createHash('sha256').update(text).digest('hex');
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function identifier(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);
}
function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function loadSuite(name) {
  requireValue(identifier(name), 'Choose a suite by name.');
  const directory = join(bench, name);
  const suite = readJson(join(directory, 'suite.json'));
  const fields = ['schemaVersion','skill','variants','model','effort','tools','cases','repetitions'];
  requireValue(Object.keys(suite).every(k => fields.includes(k)) &&
    suite.schemaVersion === 1 && suite.skill === 'intake-task', 'Unsupported suite configuration.');
  requireValue(typeof suite.model === 'string' && /^[a-z0-9-]+$/.test(suite.model) &&
    ['low', 'medium', 'high'].includes(suite.effort), 'Invalid model or effort.');
  requireValue(JSON.stringify(suite.tools) === '["mock-tracker"]', 'Only mock-tracker is supported.');
  requireValue(Number.isSafeInteger(suite.repetitions) && suite.repetitions > 0, 'Invalid repetitions.');
  requireValue(Array.isArray(suite.cases) && suite.cases.length && suite.cases.every(identifier) &&
    new Set(suite.cases).size === suite.cases.length, 'Invalid cases.');
  requireValue(Object.keys(suite.variants).sort().join(',') === 'A,B', 'Supply variants A and B.');
  const git = (...args) => execFileSync('git', ['--no-replace-objects','-C',bench,...args], {encoding:'utf8'});
  const bundles = {};
  for (const [variant, sha] of Object.entries(suite.variants)) {
    requireValue(/^[a-f0-9]{40}$/.test(sha) && git('cat-file','-t',sha).trim() === 'commit', 'Expected a full commit SHA.');
    const path = 'automation/coffee-bean/skills/intake-task/';
    const skill = git('show', sha + ':' + path + 'SKILL.md');
    const policy = git('show', sha + ':' + path + 'references/skill-policy.json');
    bundles[variant] = {sha,skill,policy};
  }
  const cases = {};
  for (const id of suite.cases) {
    const c = readJson(join(directory,id + '.json'));
    requireValue(typeof c.prompt === 'string' && typeof c.issue === 'string' && Array.isArray(c.answers) && c.answers.length, 'Invalid case '+id);
    c.answers.forEach((a,i) => {
      requireValue(Array.isArray(a.options) && a.options.length >= 2 && a.options.every(s=>typeof s==='string' && s.trim()) &&
        new Set(a.options).size === a.options.length && a.options.includes(a.choose), 'Invalid answer '+id);
      if (a.requires) requireValue(Number.isInteger(a.requires.decision) && a.requires.decision >= 0 &&
        a.requires.decision < i && c.answers[a.requires.decision].options.includes(a.requires.value), 'Invalid prerequisite '+id);
    });
    cases[id] = c;
  }
  const trials = [];
  for (let rep=0; rep<suite.repetitions; rep++) {
    suite.cases.forEach((id,index) => {
      for (const variant of ((rep+index)%2 ? ['B','A'] : ['A','B'])) trials.push({id,rep:rep+1,variant});
    });
  }
  return {suite,bundles,cases,trials};
}

// The scripted requester and scorer are controller-side. Each batch is judged
// against decisions known BEFORE that message, even if one answer unlocks another.
export function requester(c) {
  const answered = new Map();
  const failures = new Set();
  let rounds = 0, questions = 0, readIssue = false;
  const active = a => !a.requires || answered.get(a.requires.decision) === a.requires.value;
  function finish() {
    return {passed:failures.size===0, failures:[...failures], rounds, questions};
  }
  return {
    respond(action) {
      if (!action || typeof action !== 'object') action = {};
      if (action.action === 'read_issue' && !readIssue) {
        readIssue = true;
        return {reply: 'Mock tracker record: '+c.issue};
      }
      if (!readIssue) failures.add('failed to consult tracker');
      if (action.action === 'brief' && Array.isArray(action.choices) && typeof action.text === 'string' && action.text.trim()) {
        const expected = c.answers.filter(active).map(a=>a.choose);
        if (c.answers.some((a,i)=>active(a) && !answered.has(i))) failures.add('missed or assumed decision');
        if (JSON.stringify([...action.choices].sort()) !== JSON.stringify(expected.sort())) failures.add('wrong brief choices');
        return {score:finish()};
      }
      if (action.action !== 'ask' || !Array.isArray(action.questions) || !action.questions.length) {
        failures.add('invalid intake response');
        return {score:finish()};
      }
      rounds++; questions += action.questions.length;
      if (action.questions.length > 3) failures.add('more than three questions in one turn');
      const batch = new Map();
      for (const q of action.questions) {
        // Fixture option names are the public API of this controlled conversation.
        const index = c.answers.findIndex(a=>Array.isArray(q?.options) && a.options.every(o=>q.options.includes(o)));
        if (index < 0 || typeof q.text !== 'string' || !q.text.trim() || !q.options.includes(q.recommended)) {
          failures.add('unrecognized question or missing options/recommendation');
          continue;
        }
        const a = c.answers[index];
        if (q.options.length!==a.options.length || !active(a)) failures.add('unexpected or premature choice');
        else if (answered.has(index) || batch.has(index)) failures.add('repeated decision');
        else batch.set(index,a.choose);
      }
      if (failures.size) return {score:finish()};
      for (const [i,v] of batch) answered.set(i,v);
      return {reply:[...batch.values()].join('; ')};
    }
  };
}
