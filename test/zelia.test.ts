// The public library's Zelia169 setlist (2026-12-27) as the app reads it: every song kept, each tab and patch valid.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateIndex, type PublicTrack } from '../web/src/workshop/catalogue';
import { validatePatch } from '../web/src/workshop/patch';
import { validateTab } from '../web/src/workshop/tabEdit';

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets');
const lib = join(assets, 'public', 'library');
const skip = existsSync(join(lib, 'index.json')) ? false : 'no public library here (node live/build-public-library.mjs)';

test('Zelia169 in the public library: the whole setlist, valid tabs and patches, no shader', { skip }, () => {
  const c = validateIndex(JSON.parse(readFileSync(join(lib, 'index.json'), 'utf8')), 'x/');
  assert.ok(c);
  const wanted = (JSON.parse(readFileSync(join(assets, 'zelia169.json'), 'utf8')).tracks as { folder: string }[]).map((t) => t.folder);
  const list = c.setlists.find((s) => s.name === 'zelia169');
  assert.deepEqual(list?.tracks.map((t) => t.folder), wanted);
  assert.ok(c.artists.some((a) => a.id === 'zelia169'));
  for (const folder of wanted) {
    const t: PublicTrack | undefined = c.tracks.find((x) => x.folder === folder);
    assert.ok(t, folder);
    assert.equal(t.shaderPath, undefined, folder);
    if (t.tabPath) assert.equal(typeof validateTab(JSON.parse(readFileSync(join(lib, t.tabPath), 'utf8'))), 'object', `${folder}: tab`);
    if (t.patchPath) assert.equal(typeof validatePatch(readFileSync(join(lib, t.patchPath), 'utf8')), 'string', `${folder}: patch`);
  }
});
