var test = require('node:test'), assert = require('node:assert'), Scene = require('../js/scene.js');
function light(hex) {
  var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) { var x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
test('parts of the day follow the real sunrise and sunset', function () {
  var rise = 8 * 60 + 5, set = 15 * 60 + 54;
  assert.equal(Scene.part(3 * 60, rise, set), 'night');
  assert.equal(Scene.part(8 * 60, rise, set), 'dawn');
  assert.equal(Scene.part(12 * 60, rise, set), 'day');
  assert.equal(Scene.part(15 * 60 + 30, rise, set), 'dusk');
  assert.equal(Scene.part(17 * 60, rise, set), 'night');
  assert.equal(Scene.part(17 * 60, 4 * 60 + 43, 21 * 60 + 20), 'day');
});
test('text is readable on every sky, hill and panel', function () {
  ['night', 'dawn', 'day', 'dusk'].forEach(function (part) {
    ['clear', 'partly', 'cloud', 'fog', 'drizzle', 'rain', 'snow', 'storm'].forEach(function (kind) {
      var c = Scene.colours(part, kind), n = part + ' ' + kind;
      c.sky.forEach(function (s) { assert.ok(contrast(Scene.TEXT, s) >= 4.5, n + ' sky ' + s + ' ' + contrast(Scene.TEXT, s)); });
      assert.ok(contrast(Scene.TEXT, c.hills[2]) >= 7, n + ' front hill');
      assert.ok(contrast(Scene.SOFT, c.hills[2]) >= 4.5, n + ' soft text on hill');
      [c.panel, c.card].forEach(function (p) { assert.ok(contrast(Scene.TEXT, p) >= 7, n + ' panel ' + p); assert.ok(contrast(Scene.SOFT, p) >= 4.5, n + ' soft ' + p); });
      assert.ok(contrast(c.accent, c.panel) >= 4.5, n + ' accent'); assert.ok(contrast(Scene.LATE, c.panel) >= 4.5, n + ' overdue');
    });
  });
});
test('the sun or moon stays clear of the clock and hides behind cloud', function () {
  [[684, 768], [768, 573]].forEach(function (s) {
    ['night', 'dawn', 'day', 'dusk'].forEach(function (part) {
      [0, 0.25, 0.5, 0.75, 1].forEach(function (p) { var o = Scene.orb(s[0], s[1], part, p); assert.ok(o.y - o.r > (s[1] === 768 ? 350 : 285), part + ' ' + p); assert.ok(o.x - o.r >= 0 && o.x + o.r <= s[0]); });
    });
  });
  assert.ok(Scene.orb(768, 573, 'night', 0.5).y + 30 < 573 - 180 + 22, 'moon is above the middle hill when upright');
  Scene.draw(768, 573, 'night', 'clear', 0.5).replace(/cy="([\d.]+)" r="(1\.6|2\.4)"/g, function (all, y) { assert.ok(+y < 110 || +y > 285, 'star behind the date at ' + y); });
  assert.match(Scene.draw(684, 768, 'day', 'clear', 0.5), /class="orb"/);
  assert.doesNotMatch(Scene.draw(684, 768, 'day', 'rain', 0.5), /class="orb"/);
  assert.doesNotMatch(Scene.draw(684, 768, 'day', 'storm', 0.5), /NaN|undefined|style=/);
});
