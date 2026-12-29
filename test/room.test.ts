import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gridSize, layout } from '../src/room/layout';
import { AVATAR_COUNT, avatarFile, avatarFor } from '../src/room/avatars';
import { nameFor } from '../src/room/names';
import { ANIMS, parsePhoneMessage } from '../src/room/protocol';
import { AUD, EMOJI_FADE_MS, EMOJI_SLOTS, Room, TIMEOUT_MS, laneValue, lookValue } from '../src/room/room';

test('grid sizes follow 1 / row of 3 / 3x3 / 4x4', () => {
  assert.deepEqual(gridSize(1), { cols: 1, rows: 1 });
  assert.deepEqual(gridSize(3), { cols: 3, rows: 1 });
  assert.deepEqual(gridSize(4), { cols: 3, rows: 2 });
  assert.deepEqual(gridSize(9), { cols: 3, rows: 3 });
  assert.deepEqual(gridSize(10), { cols: 4, rows: 3 });
  assert.deepEqual(gridSize(16), { cols: 4, rows: 4 });
});

test('one circle is centered, the last row is centered', () => {
  assert.deepEqual(layout(1), [{ x: 0.5, y: 0.5 }]);
  const four = layout(4); // 3 on top, 1 centered below
  assert.equal(four[3].x, 0.5);
  assert.ok(four[3].y > four[0].y);
});

test('names are stable and exist in both languages', () => {
  const a = nameFor('abcdefgh-1234');
  assert.deepEqual(nameFor('abcdefgh-1234'), a);
  assert.ok(a.fr.length > 3 && a.en.length > 3);
});

test('phone messages are validated and clamped', () => {
  assert.equal(parsePhoneMessage('not json'), undefined);
  assert.equal(parsePhoneMessage(JSON.stringify({ t: 'hello', id: 'x' })), undefined); // id too short
  assert.equal(parsePhoneMessage(JSON.stringify({ t: 'command', command: 'mio_1' })), undefined);
  assert.deepEqual(parsePhoneMessage(JSON.stringify({ t: 'in', tx: 5, sh: -1, to: 1 })), { t: 'in', tx: 1, sh: 0, to: 1 });
  assert.equal(parsePhoneMessage(JSON.stringify({ t: 'emo', e: 99 })), undefined);
});

test('room: join, aggregates, emoji rate, timeout', () => {
  const room = new Room();
  const out = room.receive('phone-aaaaaaaa', { t: 'hello', id: 'phone-aaaaaaaa', lang: 'fr' }, 0);
  assert.equal(out[0].msg.t, 'welcome');
  room.receive('phone-bbbbbbbb', { t: 'hello', id: 'phone-bbbbbbbb', lang: 'en' }, 0);
  room.receive('phone-aaaaaaaa', { t: 'in', tx: 1, to: 1, px: 0.2, py: 0.4 }, 100);
  room.receive('phone-bbbbbbbb', { t: 'in', tx: 0, sh: 0.5 }, 100);
  let v = room.aggregates(200);
  assert.equal(v[AUD.count], 2 / 64);
  assert.equal(v[AUD.tiltX], 0.75); // average tilt 0.5 -> 0.75
  assert.equal(v[AUD.shake], 0.25);
  assert.equal(v[AUD.touch], 0.5);
  assert.equal(v[AUD.fingerX], 0.2);
  // emoji: the second one within 1.5 s is ignored
  room.receive('phone-aaaaaaaa', { t: 'emo', e: 0 }, 1000);
  room.receive('phone-aaaaaaaa', { t: 'emo', e: 0 }, 1500);
  v = room.aggregates(1600);
  assert.equal(v[AUD.fire], 1 / 12);
  // b keeps talking, a goes silent and leaves
  room.receive('phone-bbbbbbbb', { t: 'hb' }, TIMEOUT_MS + 1000);
  const updates = room.prune(TIMEOUT_MS + 2000); // a was last seen at 1500
  assert.equal(room.count, 1);
  assert.equal(updates[0].msg.t, 'place');
  // the dropped phone keeps talking: asked to rejoin, at most every 3 s
  const now = TIMEOUT_MS + 3000;
  assert.deepEqual(room.receive('phone-aaaaaaaa', { t: 'hb' }, now), [{ id: 'phone-aaaaaaaa', msg: { t: 'rejoin' } }]);
  assert.deepEqual(room.receive('phone-aaaaaaaa', { t: 'in', tx: 0.1 }, now + 100), []);
  assert.equal(room.receive('phone-aaaaaaaa', { t: 'hello', id: 'phone-aaaaaaaa', lang: 'fr' }, now + 200)[0].msg.t, 'welcome');
});

test('each of the first phones gets its own look in iAud16..31 (finger while touching, else tilt)', () => {
  const room = new Room();
  room.receive('a', { t: 'hello', lang: 'fr' } as never, 0);
  room.receive('b', { t: 'hello', lang: 'en' } as never, 0);
  room.receive('a', { t: 'in', tx: 1, ty: -1 }, 10);
  room.receive('b', { t: 'in', to: 1, px: 0.2, py: 0.9 }, 10);
  const v = room.aggregates(20);
  // x carries the phone's own animation since 2026-12-13 (none here): decoded as the shaders do
  const dec = (x: number) => { const r = Math.round(x * 10000) / 10000; return [Math.floor(r * ANIMS), Math.max(0, Math.round(((r * ANIMS) % 1 - 0.001) / 0.998 * 100) / 100) + 0]; };
  assert.deepEqual([dec(v[AUD.look]), v[AUD.look + 1]], [[0, 1], 0]);
  assert.deepEqual([dec(v[AUD.look + 2]), v[AUD.look + 3]], [[0, 0.2], 0.9]);
  assert.deepEqual(dec(v[AUD.look + 4]), [0, 0.5], 'nobody in slot 3: straight ahead');
  assert.equal(v[AUD.look + 5], 0.5);
  // its own animation (ja): every kind at both ends of x survives the 4-decimal rounding on the way to Cinder
  for (let k = 0; k < ANIMS; k++) for (const x of [0, 0.37, 1]) assert.deepEqual(dec(lookValue(k, x)), [k, x]);
  assert.equal(room.setAnim('b', 2), true);
  assert.deepEqual(dec(room.aggregates(30)[AUD.look + 2]), [2, 0.2]);
  assert.equal(room.setAnim('b', 9), false);
  assert.equal(room.setAnim('nobody', 1), false);
  assert.deepEqual(parsePhoneMessage('{"t":"ja","k":3}'), { t: 'ja', k: 3 });
  assert.deepEqual(parsePhoneMessage('{"t":"ja","k":7}'), { t: 'ja', k: 7 });
  assert.equal(parsePhoneMessage('{"t":"ja","k":8}'), undefined);
});

test('room: each tap rises as the sender\'s avatar, one lane per avatar in iAud9..15, fading', () => {
  const room = new Room();
  const out = room.receive('phone-aaaaaaaa', { t: 'hello', id: 'phone-aaaaaaaa', lang: 'fr' }, 0);
  room.receive('phone-bbbbbbbb', { t: 'hello', id: 'phone-bbbbbbbb', lang: 'fr' }, 0);
  const avA = (out.find((o) => o.msg.t === 'welcome')!.msg as { avatar: number }).avatar;
  room.receive('phone-aaaaaaaa', { t: 'emo', e: 0 }, 2000); // a phone's first tap comes 1.5 s after joining at the earliest
  room.receive('phone-aaaaaaaa', { t: 'emo', e: 0 }, 4000); // a's second, 2 s later: allowed
  room.receive('phone-bbbbbbbb', { t: 'emo', e: 0 }, 4000);
  const v = room.aggregates(4000);
  const decode = (x: number) => ({ avatar: Math.floor(x * 256 + 1e-6), count: ((x * 256) % 1) * EMOJI_SLOTS });
  const a = decode(v[AUD.each]);
  assert.equal(a.avatar, avA, 'lane 0 = the first tapper\'s avatar');
  assert.ok(a.count > 1.4 && a.count < 2, 'two taps, the first one faded a little');
  assert.ok(decode(v[AUD.each + 1]).count > 0.99, 'lane 1 = b, one tap');
  assert.equal(v[AUD.each + 2], 0, 'free lane');
  assert.ok(Math.abs(v[AUD.each] - laneValue(avA, a.count)) < 1e-9);
  // they fade and the lanes free up
  const later = room.aggregates(4000 + 20 * EMOJI_FADE_MS);
  assert.equal(later[AUD.each], 0);
});

test('avatars: stable per phone, distinct in a room, shared only when they run out', () => {
  assert.equal(avatarFor('phone-a', new Set(), 10), avatarFor('phone-a', new Set(), 10));
  assert.equal(avatarFile(7), 'av007.webp');
  // ten phones on ten avatars: all different
  const taken = new Set<number>();
  for (let i = 0; i < 10; i++) taken.add(avatarFor(`p${i}`, taken, 10));
  assert.equal(taken.size, 10);
  assert.ok(avatarFor('p10', taken, 10) >= 0); // the eleventh shares one
  assert.equal(avatarFor('x', new Set(), 0), -1);
  // the room sends it in the welcome, and a rejoin keeps it
  const room = new Room();
  const a = room.receive('alice', { t: 'hello', id: 'alice', lang: 'fr' }, 0)[0].msg;
  const b = room.receive('bob', { t: 'hello', id: 'bob', lang: 'en' }, 0)[0].msg;
  assert.ok(a.t === 'welcome' && b.t === 'welcome');
  if (a.t !== 'welcome' || b.t !== 'welcome') return;
  assert.notEqual(a.avatar, b.avatar);
  assert.ok((a.avatar ?? -1) >= 0 && (a.avatar ?? 0) < AVATAR_COUNT);
  const again = room.receive('alice', { t: 'hello', id: 'alice', lang: 'fr' }, 1000)[0].msg;
  assert.ok(again.t === 'welcome' && again.avatar === a.avatar);
});
