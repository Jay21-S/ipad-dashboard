var test = require('node:test'), assert = require('node:assert'), Stats = require('../js/stats.js');
var GB = 1073741824;
function reading(o) { var r = { cpu: 7, gpu: 2, temperature: 52, memory: { used: 10.6 * GB, total: 15.6 * GB }, disk: { used: 232 * GB, total: 355 * GB }, battery: { percent: 80, plugged: true, charging: false, minutes: null }, down: 1500000, up: 900, uptime: 13775 }, k; for (k in o || {}) { r[k] = o[k]; } return r; }
function tile(r, name) { return Stats.tiles(r).filter(function (t) { return t.name === name; })[0]; }
function setup() { var e = { time: 100000, ready: true, gets: [], changes: 0 }; e.s = Stats.create({ now: function () { return e.time; }, ready: function () { return e.ready; }, changed: function () { e.changes++; }, get: function (p, cb) { e.gets.push([p, cb]); } }); return e; }
test('tiles read well', function () {
  var r = reading(); assert.deepEqual(Stats.tiles(r).map(function (t) { return t.name; }), ['Processor', 'Memory', 'Graphics', 'Storage', 'Battery', 'Temperature', 'Network', 'On for']);
  assert.deepEqual(tile(r, 'Processor'), { name: 'Processor', value: '7%', detail: 'Quiet', percent: 7, high: false });
  assert.equal(tile(r, 'Memory').value, '68%'); assert.equal(tile(r, 'Memory').detail, '10.6 of 15.6 GB');
  assert.equal(tile(r, 'Storage').detail, '123 GB free'); assert.equal(tile(r, 'Battery').detail, 'Plugged in'); assert.equal(tile(r, 'Temperature').value, '52°');
  assert.equal(tile(r, 'Network').value, '1.5 MB/s'); assert.equal(tile(r, 'Network').detail, 'Sending 1 KB/s'); assert.equal(tile(r, 'On for').value, '3 h 49 min');
});
test('warnings are said in words too', function () {
  var r = reading({ cpu: 95, memory: { used: 15 * GB, total: 15.6 * GB }, battery: { percent: 15, plugged: false, charging: false, minutes: 25 } });
  assert.equal(tile(r, 'Processor').high, true); assert.equal(tile(r, 'Processor').detail, 'Very busy'); assert.equal(tile(r, 'Memory').high, true);
  assert.equal(tile(r, 'Battery').high, true); assert.equal(tile(r, 'Battery').detail, 'Low, about 25 min left');
  assert.equal(tile(reading({ battery: { percent: 15, plugged: true, charging: true, minutes: null } }), 'Battery').high, false);
});
test('missing readings leave their tile out', function () { assert.equal(Stats.tiles(reading({ gpu: null, temperature: null, battery: null })).length, 5); });
test('times', function () { assert.equal(Stats.time(59), '0 min'); assert.equal(Stats.time(3600), '1 h 0 min'); assert.equal(Stats.time(200000), '2 days 7 h'); assert.equal(Stats.time(90000), '1 day 1 h'); assert.equal(Stats.time(1000000), '11 days'); });
test('asks every three seconds, one at a time, and slows down when the laptop is away', function () {
  var e = setup(); assert.equal(e.s.view().status, 'waiting'); assert.equal(e.s.due(), true); e.s.poll(); assert.equal(e.s.due(), false); assert.equal(e.gets[0][0], 'stats');
  e.gets.shift()[1](200, reading()); assert.equal(e.s.view().status, 'on'); assert.equal(e.s.view().tiles.length, 8); e.time += 3000; assert.equal(e.s.due(), true);
  e.s.poll(); e.gets.shift()[1](0, null); assert.equal(e.s.view().status, 'on'); e.time += 3000; e.s.poll(); e.gets.shift()[1](0, null); assert.equal(e.s.view().status, 'away');
  e.time += 5000; assert.equal(e.s.due(), false); e.time += 20000; assert.equal(e.s.due(), true); e.ready = false; assert.equal(e.s.due(), false); assert.equal(e.s.view().status, 'not-set');
});
test('old readings are not shown as current', function () { var e = setup(); e.s.poll(); e.gets.shift()[1](200, reading()); e.time += 61000; assert.equal(e.s.view().status, 'waiting'); });
test('an unexpected answer counts as no answer', function () { var e = setup(); e.s.poll(); e.gets.shift()[1](404, { error: 'unknown' }); assert.equal(e.s.view().status, 'away'); });
