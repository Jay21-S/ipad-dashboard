var test = require('node:test'), assert = require('node:assert'), Music = require('../js/music.js');
function song(o) { var s = { active: true, playing: true, title: 'Song', artist: 'Band', position: 10, length: 100, next: true, previous: true, toggle: true, art: 'aa' }, k; for (k in o || {}) { s[k] = o[k]; } return s; }
function setup() {
  var e = { time: 100000, gets: [], sends: [], changes: 0, ready: true };
  e.m = Music.create({ now: function () { return e.time; }, ready: function () { return e.ready; }, changed: function () { e.changes++; },
    get: function (path, cb) { e.gets.push([path, cb]); }, send: function (path, cb) { e.sends.push([path, cb]); } });
  e.answer = function (status, json) { e.gets.shift()[1](status, json); }; return e;
}
function playing(o) { var e = setup(); e.m.poll(); e.answer(200, song(o)); if (e.gets.length) { e.answer(200, { data: 'data:image/jpeg;base64,PIC' }); } return e; }
test('shows the song, fetches artwork once, and moves the time on', function () {
  var e = playing(), v = e.m.view(); assert.equal(v.status, 'song'); assert.equal(v.title, 'Song'); assert.equal(v.art, 'data:image/jpeg;base64,PIC');
  e.time += 5000; assert.equal(e.m.view().position, 15); e.time += 500000; assert.equal(e.m.view().position, 100);
  e.m.poll(); assert.equal(e.gets[0][0], 'music'); e.answer(200, song({ position: 30 })); assert.equal(e.gets.length, 0); assert.equal(e.m.view().position, 30);
});
test('new song never shows the old artwork', function () {
  var e = playing(); e.m.poll(); e.answer(200, song({ title: 'Two', art: 'bb' })); assert.equal(e.m.view().art, ''); assert.equal(e.gets[0][0], 'music/art/bb');
  var late = e.gets.shift(); e.m.poll(); e.answer(200, song({ title: 'Three', art: '' })); late[1](200, { data: 'data:image/jpeg;base64,OLD' }); assert.equal(e.m.view().art, '');
});
test('pause shows at once and sends pause, not a toggle', function () {
  var e = playing(); e.time += 2000; e.m.press('toggle'); assert.equal(e.m.view().playing, false); assert.equal(e.sends[0][0], 'music/pause');
  e.time += 3000; assert.equal(e.m.view().position, 12); e.sends.shift()[1](200, song({ playing: false, position: 12 }));
  e.m.press('toggle'); assert.equal(e.sends[0][0], 'music/play'); assert.equal(e.m.view().playing, true);
});
test('an answer asked for before a press cannot undo it', function () {
  var e = playing(); e.m.poll(); e.m.press('toggle'); e.answer(200, song({ playing: true })); assert.equal(e.m.view().playing, false);
});
test('a failed press goes back and is not sent twice', function () { var e = playing(); e.m.press('toggle'); e.sends.shift()[1](0, null); assert.equal(e.m.view().playing, true); assert.equal(e.sends.length, 0); });
test('presses wait their turn: no double skip', function () { var e = playing(); e.m.press('next'); e.m.press('next'); assert.equal(e.sends.length, 1); });
test('buttons the player does not offer do nothing', function () { var e = playing({ next: false }); e.m.press('next'); assert.equal(e.sends.length, 0); });
test('nothing playing, laptop away and not set up are different', function () {
  var e = setup(); assert.equal(e.m.view().status, 'waiting'); e.m.poll(); e.answer(200, { active: false }); assert.equal(e.m.view().status, 'nothing');
  e.m.poll(); e.answer(0, null); assert.equal(e.m.view().status, 'nothing'); e.m.poll(); e.answer(0, null); assert.equal(e.m.view().status, 'away');
  e.ready = false; assert.equal(e.m.view().status, 'not-set'); e.m.poll(); assert.equal(e.gets.length, 0);
});
test('asks often while music shows and rarely when the laptop is away; one question at a time', function () {
  var e = playing(); assert.equal(e.m.due(), false); e.time += 3000; assert.equal(e.m.due(), true); e.m.poll(); assert.equal(e.m.due(), false);
  e.answer(0, null); e.time += 3000; e.m.poll(); e.answer(0, null); e.time += 5000; assert.equal(e.m.due(), false); e.time += 20000; assert.equal(e.m.due(), true);
});
test('a wrong time given on pause is ignored until the right one returns', function () {
  var e = playing({ position: 18, length: 185 }); e.m.press('toggle'); e.sends.shift()[1](200, song({ playing: false, position: 216, length: 258 }));
  assert.deepEqual([e.m.view().position, e.m.view().length], [18, 185]);
  e.m.press('toggle'); e.sends.shift()[1](200, song({ position: 217, length: 258 })); e.time += 4000; e.m.poll(); e.answer(200, song({ position: 221, length: 258 }));
  assert.deepEqual([e.m.view().position, e.m.view().length, e.m.view().playing], [22, 185, true]);
  e.m.poll(); e.answer(200, song({ position: 61, length: 185 })); assert.equal(e.m.view().position, 61);
  e.m.poll(); e.answer(200, song({ title: 'Two', position: 1, length: 258, art: '' })); assert.deepEqual([e.m.view().position, e.m.view().length], [1, 258]);
});
test('a length that arrives late for a new song is accepted', function () {
  var e = playing({ title: 'New', position: 184, length: 185 }); e.m.poll(); e.answer(200, song({ title: 'New', position: 2, length: 240 })); assert.deepEqual([e.m.view().position, e.m.view().length], [2, 240]);
});
test('volume shows at once, sends only the latest while busy, and ignores older answers', function () {
  var e = playing({ volume: 20, muted: false }); assert.equal(e.m.view().volume, 20);
  e.m.poll(); e.m.volume(30); e.m.volume(40); e.m.volume(50); assert.equal(e.m.view().volume, 50); assert.deepEqual(e.sends.map(function (s) { return s[0]; }), ['music/volume/30']);
  e.answer(200, song({ volume: 20 })); assert.equal(e.m.view().volume, 50);
  e.sends.shift()[1](200, { volume: 30, muted: false }); assert.equal(e.m.view().volume, 50); assert.equal(e.sends[0][0], 'music/volume/50');
  e.sends.shift()[1](200, { volume: 50, muted: false }); assert.equal(e.sends.length, 0); e.m.poll(); e.answer(200, song({ volume: 60 })); assert.equal(e.m.view().volume, 60);
});
test('volume stays in range, and a failed change goes back', function () {
  var e = playing({ volume: 20, muted: false }); e.m.volume(140); assert.equal(e.sends[0][0], 'music/volume/100'); e.sends.shift()[1](0, null); assert.equal(e.m.view().volume, 20);
  e.m.volume(-5); assert.equal(e.sends[0][0], 'music/volume/0');
});
test('mute turns on and off, and moving the volume unmutes', function () {
  var e = playing({ volume: 20, muted: false }); e.m.mute(); assert.equal(e.m.view().muted, true); assert.equal(e.sends[0][0], 'music/mute'); e.sends.shift()[1](200, { volume: 20, muted: true });
  e.m.mute(); assert.equal(e.sends[0][0], 'music/unmute'); e.sends.shift()[1](200, { volume: 20, muted: false }); e.m.mute(); e.sends.shift()[1](200, { volume: 20, muted: true });
  e.m.volume(25); assert.equal(e.m.view().muted, false);
});
test('volume works with nothing playing and is hidden when unknown', function () {
  var e = setup(); assert.equal(e.m.view().volume, null); e.m.poll(); e.answer(200, { active: false, volume: 33, muted: false }); assert.equal(e.m.view().volume, 33);
  e.m.poll(); e.answer(0, null); e.m.poll(); e.answer(0, null); assert.equal(e.m.view().volume, null);
  e = playing(); assert.equal(e.m.view().volume, null);
});
test('times read well', function () { assert.equal(Music.clock(61), '1:01'); assert.equal(Music.clock(3725), '1:02:05'); assert.equal(Music.clock(0), '0:00'); });
