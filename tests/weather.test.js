var test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
var Weather = require('../js/weather.js');
function sample() { return JSON.parse(fs.readFileSync(path.join(__dirname, 'weather-sample.json'), 'utf8')); }
test('times without a zone are local, including in summer', function () {
  var t = Weather.localTime('2026-07-01T14:00');
  assert.deepEqual([t.getFullYear(), t.getMonth(), t.getDate(), t.getHours()], [2026, 6, 1, 14]);
  assert.equal(Weather.localTime('2026-07-01').getHours(), 0);
});
test('a real response is parsed', function () {
  var s = sample(), w = Weather.parse(s);
  assert.equal(w.now.temp, Math.round(s.current.temperature_2m));
  assert.equal(w.days.length, 7);
  assert.equal(w.hours.length, 168);
  assert.equal(w.hours[5].rain, s.hourly.precipitation_probability[5]);
  assert.equal(w.hours[1].day, false); assert.equal(w.hours[12].day, true);
  assert.ok(w.days[0].rise > 200 && w.days[0].rise < w.days[0].set && w.days[0].set < 1320);
  assert.equal(w.days[0].max, Math.round(s.daily.temperature_2m_max[0]));
});
test('an incomplete response throws', function () {
  assert.throws(function () { Weather.parse({}); });
  assert.throws(function () { Weather.parse(null); });
  var s = sample(); s.hourly.temperature_2m.pop();
  assert.throws(function () { Weather.parse(s); });
  s = sample(); s.current.temperature_2m = null;
  assert.throws(function () { Weather.parse(s); });
});
test('codes are described, unknown ones too', function () {
  assert.equal(Weather.describe(61).icon, 'rain');
  assert.equal(Weather.describe(0).text, 'Clear');
  assert.equal(Weather.describe(1234).icon, 'cloud');
  assert.equal(Weather.icon(0, false), 'moon'); assert.equal(Weather.icon(2, false), 'partlynight'); assert.equal(Weather.icon(51, true), 'drizzle');
});
