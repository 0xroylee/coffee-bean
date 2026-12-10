import {spawnSync} from 'node:child_process';
import {appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const checkout = fileURLToPath(new URL('../', import.meta.url));

function run(command, args, cwd, capture = false) {
  const result = spawnSync(command, args, {cwd, encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit']});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.signal ?? result.status}).`);
  return result.stdout?.trim();
}

function excludeIndex(project) {
  if (run('git', ['ls-files', '--', '.codegraph'], project, true)) return;
  if (!run('git', ['ls-files', '--others', '--exclude-standard', '--directory', '--', '.codegraph'], project, true)) return;
  const exclude = resolve(project, run('git', ['rev-parse', '--git-path', 'info/exclude'], project, true));
  try {
    if (!(existsSync(exclude) && readFileSync(exclude, 'utf8').split(/\r?\n/).includes('/.codegraph/'))) {
      mkdirSync(dirname(exclude), {recursive: true});
      appendFileSync(exclude, '\n/.codegraph/\n');
    }
  } catch (error) {
    if (!['EACCES', 'EPERM', 'EROFS'].includes(error.code)) throw error;
    console.warn(`Index remains visible to Git. Add /.codegraph/ to ${exclude}.`);
  }
}

function updateMap(project) {
  const scratch = mkdtempSync(join(tmpdir(), 'coffee-bean-map-'));
  try {
    const schema = join(scratch, 'schema.json');
    const receipt = join(scratch, 'receipt.json');
    writeFileSync(schema, JSON.stringify({type: 'object', properties: {map_path: {type: 'string'}},
      required: ['map_path'], additionalProperties: false}));
    const prompt = [
      'Use $create-product-feature-map. Read its SKILL.md from ' + join(checkout, 'skills/create-product-feature-map/SKILL.md') + '.',
      'Inspect this target project and its initialized CodeGraph index. Create a source-backed product feature map if missing,',
      'using docs/feature-map.md by default. If the project already has a canonical map, sync it in place and preserve its IDs and unrelated edits.',
      'Verify its relative links and report its project-relative Markdown path in map_path. Only edit the map pages. Do not commit or push.',
    ].join('\n');
    run('codex', ['exec', '--ephemeral', '--sandbox', 'workspace-write', '--skip-git-repo-check',
      '--cd', project, '--output-schema', schema, '--output-last-message', receipt, prompt], project);
    const {map_path: mapPath} = JSON.parse(readFileSync(receipt, 'utf8'));
    if (typeof mapPath !== 'string' || isAbsolute(mapPath) || !/\.md$/i.test(mapPath)) {
      throw new Error('Codex did not return a project-relative Markdown map.');
    }
    const file = realpathSync(resolve(project, mapPath));
    const rel = relative(project, file);
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) || !statSync(file).isFile() || !readFileSync(file, 'utf8').trim()) {
      throw new Error('The reported feature map is outside the project or empty.');
    }
    console.log(`Feature map: ${file}`);
  } finally {
    rmSync(scratch, {recursive: true, force: true});
  }
}

function setup() {
  const {values, positionals} = parseArgs({allowPositionals: true, options: {
    'backup-existing': {type: 'boolean'}, help: {type: 'boolean', short: 'h'},
  }});
  if (values.help || positionals.length > 1) {
    console.log('Usage: node scripts/setup-project.mjs [--backup-existing] [PROJECT_DIRECTORY]');
    if (!values.help) process.exitCode = 2;
    return;
  }
  const target = realpathSync(positionals[0] ?? '.');
  const root = spawnSync('git', ['rev-parse', '--show-toplevel'], {cwd: target, encoding: 'utf8'});
  if (root.error) throw root.error;
  const project = root.status === 0 ? realpathSync(root.stdout.trimEnd()) : target;
  console.log(`Setting up project: ${project}`);
  run('codex', ['--version'], project);
  const probe = spawnSync('codegraph', ['--version'], {cwd: project, stdio: 'ignore'});
  if (probe.error?.code === 'ENOENT') run('npm', ['install', '--global', '@colbymchenry/codegraph'], project);
  run('codegraph', ['--version'], project);
  const options = values['backup-existing'] ? ['--backup-existing'] : [];
  run(join(checkout, 'scripts/install-skills.sh'), ['all', ...options], project);
  run('codegraph', ['install', '--target=codex,claude', '--location=local', '--yes', '--no-permissions'], project);
  const status = () => JSON.parse(run('codegraph', ['status', '--json', project], project, true));
  run('codegraph', status().initialized ? ['sync', project] : ['init', '--yes', project], project);
  const result = status();
  if (!result.initialized || (!result.lastIndexed && result.fileCount !== 0) ||
      (result.index?.state && result.index.state !== 'complete') || result.worktreeMismatch) {
    throw new Error('CodeGraph did not report a completed index.');
  }
  if (root.status === 0) excludeIndex(project);
  console.log(`CodeGraph: ${result.indexPath} (${result.fileCount} indexed files)`);
  updateMap(project);
}

try { setup(); } catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
