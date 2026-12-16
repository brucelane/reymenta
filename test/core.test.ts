import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { computeBars, fretBass } from '../src/core/songGrid';
import { MODES } from '../src/core/scales';

const CORE_FILES: string[] = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'core', 'files.json'), 'utf8'));
const WEB_FILES: Record<string, string> = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'core', 'web-files.json'), 'utf8'));
const webapp = join(import.meta.dirname, '..', '..', 'WebApp', 'src', 'lib');

test('src/core is the same as the WebApp (run `pnpm sync-core` after a WebApp change)', { skip: !existsSync(webapp) && 'no ../WebApp here' }, () => {
  for (const f of CORE_FILES) {
    assert.equal(readFileSync(join(import.meta.dirname, '..', 'src', 'core', f), 'utf8'), readFileSync(join(webapp, f), 'utf8'), `${f} differs`);
  }
  for (const [f, dest] of Object.entries(WEB_FILES)) {
    assert.equal(readFileSync(join(import.meta.dirname, '..', dest), 'utf8'), readFileSync(join(webapp, f), 'utf8'), `${dest} differs from the WebApp's ${f}`);
  }
});

test('the core modules load in this repo', () => {
  assert.equal(typeof computeBars, 'function');
  assert.equal(typeof fretBass, 'function');
  assert.ok(Object.keys(MODES).length > 5);
});
