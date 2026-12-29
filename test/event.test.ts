// The event (2026-12-29): profiles, the dark theme's names and hues, /api/config's event around the show window
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEFAULT_EVENT, validateEvent } from '../src/room/event';
import { DARK_HUES, nameFor } from '../src/room/names';
import { Room } from '../src/room/room';

const require = createRequire(import.meta.url);
const { eventNow } = require('../api/config/index.js');

test('event: profiles validated, the assets ones read', () => {
  assert.deepEqual(validateEvent('x', null), { ...DEFAULT_EVENT, name: 'x' });
  assert.equal(validateEvent('../etc', { mode: 'visuals' }).name, '');
  assert.equal(validateEvent('a', { mode: 'loud', theme: 'neon' }).mode, 'full');
  const dir = join(import.meta.dirname, '..', '..', 'assets', 'events');
  const dp = validateEvent('darkpaca', JSON.parse(readFileSync(join(dir, 'darkpaca.json'), 'utf8')));
  assert.deepEqual([dp.mode, dp.theme], ['visuals', 'dark']);
  const fr = validateEvent('fraug', JSON.parse(readFileSync(join(dir, 'fraug.json'), 'utf8')));
  assert.deepEqual([fr.mode, fr.theme], ['full', 'default']);
});

test('event: the dark theme names machines and keeps its palette', () => {
  const ids = Array.from({ length: 40 }, (_, i) => `phone-${i}-abcdef`);
  for (const id of ids) {
    const n = nameFor(id, 'dark');
    assert.ok(DARK_HUES.includes(n.hue), `${n.en} ${n.hue}`);
    assert.notEqual(n.en, nameFor(id).en);
  }
  const room = new Room();
  room.theme = 'dark';
  const out = room.receive('phone-aaaaaaaa', { t: 'hello', id: 'phone-aaaaaaaa', lang: 'fr', hue: 275 } as never, 0);
  const w = out.find((o) => o.msg.t === 'welcome')!.msg as { name: { en: string }; hue: number };
  assert.ok(DARK_HUES.includes(w.hue), 'a violet asked for is refused in the dark theme');
  assert.equal(w.name.en, nameFor('phone-aaaaaaaa', 'dark').en);
});

test('event: /api/config gives it only around the window', () => {
  const env = { SHOW_MODE: 'visuals', SHOW_THEME: 'dark', SHOW_TITLE: 'Dark Paca', SHOW_OPEN_FROM: '2027-01-09T20:00:00+01:00', SHOW_OPEN_UNTIL: '2027-01-10T02:00:00+01:00' };
  const at = (s: string) => Date.parse(s);
  assert.equal(eventNow(env, at('2027-01-08T12:00:00+01:00')), undefined);
  assert.deepEqual(eventNow(env, at('2027-01-09T10:00:00+01:00')), { mode: 'visuals', theme: 'dark', title: 'Dark Paca' });
  assert.equal(eventNow(env, at('2027-01-10T03:00:00+01:00')), undefined);
  assert.equal(eventNow({ ...env, SHOW_FORCE: 'closed' }, at('2027-01-09T21:00:00+01:00')), undefined);
  assert.ok(eventNow({ ...env, SHOW_FORCE: 'open' }, at('2026-12-30T12:00:00+01:00')));
  assert.equal(eventNow({ SHOW_OPEN_FROM: env.SHOW_OPEN_FROM, SHOW_OPEN_UNTIL: env.SHOW_OPEN_UNTIL }, at('2027-01-09T21:00:00+01:00')), undefined);
});
