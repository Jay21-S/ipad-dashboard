var test = require('node:test'), assert = require('node:assert'), Time = require('../js/time.js');
test('clock and date', function () {
  var d = new Date(2026, 11, 23, 9, 5);
  assert.equal(Time.clock(d), '09:05');
  assert.equal(Time.longDate(d), 'Wednesday 23 December');
});
test('night crosses midnight', function () {
  assert.equal(Time.isNight(new Date(2026, 11, 23, 22, 59), 23, 7), false);
  assert.equal(Time.isNight(new Date(2026, 11, 23, 23, 0), 23, 7), true);
  assert.equal(Time.isNight(new Date(2026, 11, 24, 6, 59), 23, 7), true);
  assert.equal(Time.isNight(new Date(2026, 11, 24, 7, 0), 23, 7), false);
});
test('night within one day, and switched off when equal', function () {
  assert.equal(Time.isNight(new Date(2026, 11, 24, 2, 0), 1, 6), true);
  assert.equal(Time.isNight(new Date(2026, 11, 24, 23, 0), 1, 6), false);
  assert.equal(Time.isNight(new Date(2026, 11, 24, 7, 0), 7, 7), false);
});
