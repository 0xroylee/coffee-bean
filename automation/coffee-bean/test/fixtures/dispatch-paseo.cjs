const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const path = require('node:path');
const dir = process.env.MOCK_DISPATCH_DIR;
const file = name => path.join(dir, name);
const args = process.argv.slice(2);
const value = flag => args[args.indexOf(flag) + 1];
const outcome = process.env.MOCK_OUTCOME;
if (args[0] === 'send') {
  const agentId = args[1];
  const text = fs.readFileSync(value('--prompt-file'), 'utf8');
  fs.appendFileSync(file('sends'), agentId + '\n');
  if (outcome === 'send-uncertain') process.exit(1);
  if (outcome === 'hold-send') {
    const deadline = Date.now() + 8000;
    while (!fs.existsSync(file('activity-read')) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
    if (!fs.existsSync(file('activity-read'))) process.exit(2);
  }
  const message = {type: 'user_message', messageId: randomUUID(), text};
  fs.appendFileSync(file(agentId + '.messages'), JSON.stringify(message) + '\n');
  if (outcome === 'lost-send' || outcome === 'lost-hidden') process.exit(1);
  console.log(JSON.stringify({agentId, status: 'sent'}));
} else if (args[0] === 'logs') {
  const agentId = args[1];
  fs.appendFileSync(file('activity-read'), agentId + '\n');
  if (outcome === 'unavailable') process.exit(1);
  const path = file(agentId + '.messages');
  let items = fs.existsSync(path) ? fs.readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  if (outcome === 'hidden' || outcome === 'lost-hidden') items = [];
  if (outcome === 'duplicate') items.push({...items[0], messageId: randomUUID()});
  if (outcome === 'altered') items[0].text += ' changed';
  if (outcome === 'assistant') items[0].type = 'assistant_message';
  if (outcome === 'no-id') delete items[0].messageId;
  console.log(JSON.stringify({agentId: outcome === 'wrong-run' ? 'other-agent' : agentId, items}));
} else if (args[0] === 'ls') {
  fs.writeFileSync(file('lookup'), '');
  const agents = fs.readdirSync(dir).filter(n => n.endsWith('.agent')).map(n => JSON.parse(fs.readFileSync(file(n))));
  console.log(JSON.stringify(agents));
} else if (args[0] === 'run') {
  require('node:assert/strict').equal(value('--mode'), 'auto');
  const agent = {id: randomUUID(), workspaceId: value('--workspace'), title: value('--title'),
    model: value('--model'), effort: value('--thinking')};
  fs.appendFileSync(file('launches'), agent.id + '\n');
  if (process.env.MOCK_OUTCOME === 'unknown') process.exit(1);
  if (process.env.MOCK_OUTCOME === 'overlap') {
    const deadline = Date.now() + 5000;
    while (!fs.existsSync(file('lookup')) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
    if (!fs.existsSync(file('lookup'))) process.exit(2);
  }
  const temp = file(agent.id + '.tmp');
  fs.writeFileSync(temp, JSON.stringify(agent));
  fs.renameSync(temp, file(agent.id + '.agent'));
  if (process.env.MOCK_OUTCOME === 'lost') process.exit(1);
  if (process.env.MOCK_OUTCOME === 'ambiguous') {
    const other = {...agent, id: randomUUID()};
    fs.writeFileSync(file(other.id + '.agent'), JSON.stringify(other));
    process.exit(1);
  }
  if (process.env.MOCK_OUTCOME === 'hold') {
    const deadline = Date.now() + 8000;
    while (!fs.existsSync(file('release')) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
    fs.writeFileSync(file('released'), '');
  }
  console.log('Using workspace ' + agent.workspaceId);
  console.log(JSON.stringify({agentId: agent.id}));
} else process.exit(3);
