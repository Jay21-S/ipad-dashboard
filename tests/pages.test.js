var test = require('node:test'), assert = require('node:assert'), Pages = require('../js/pages.js');
test('swipes turn one page and stop at the ends', function () {
  assert.equal(Pages.after(0, -200, 300, 3), 1);
  assert.equal(Pages.after(1, 200, 300, 3), 0);
  assert.equal(Pages.after(0, 200, 300, 3), 0);
  assert.equal(Pages.after(2, -200, 300, 3), 2);
});
test('small or very slow movements do nothing', function () {
  assert.equal(Pages.after(1, -59, 300, 3), 1);
  assert.equal(Pages.after(1, -200, 1500, 3), 1);
});
test('idle screen', function () {
  var m = 60000;
  assert.equal(Pages.mode(4 * m, 5 * m, false, true), 'awake');
  assert.equal(Pages.mode(5 * m, 5 * m, false, true), 'photos');
  assert.equal(Pages.mode(5 * m, 5 * m, false, false), 'awake');
  assert.equal(Pages.mode(5 * m, 5 * m, true, true), 'night');
  assert.equal(Pages.mode(4 * m, 5 * m, true, true), 'awake');
});
test('photos can be chosen for the night too, with the dim clock when there are none', function () {
  var m = 60000;
  assert.equal(Pages.mode(5 * m, 5 * m, true, true, true), 'photos');
  assert.equal(Pages.mode(5 * m, 5 * m, true, false, true), 'night');
  assert.equal(Pages.mode(5 * m, 5 * m, true, true, false), 'night');
});
