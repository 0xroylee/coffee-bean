import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const text = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
assert.equal(text, '# Coffee Bean E2E\n\nCoffee Bean checks the reviewed tree.\n');
