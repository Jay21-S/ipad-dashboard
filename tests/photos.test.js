var test = require('node:test'), assert = require('node:assert'), Photos = require('../js/photos.js');
function jpeg(o, little) {
  var u = function (n) { return little ? [n & 255, n >> 8] : [n >> 8, n & 255]; };
  var tiff = (little ? [0x49, 0x49] : [0x4d, 0x4d]).concat(u(42), little ? [8, 0, 0, 0] : [0, 0, 0, 8], u(1), u(0x0112), u(3), little ? [1, 0, 0, 0] : [0, 0, 0, 1], u(o), [0, 0, 0, 0, 0, 0]);
  var app = [0x45, 0x78, 0x69, 0x66, 0, 0].concat(tiff), n = app.length + 2;
  var exif = o ? [0xff, 0xe1, n >> 8, n & 255].concat(app) : [];
  return new Uint8Array([0xff, 0xd8].concat(exif, [0xff, 0xc0, 0, 8, 8, 0, 30, 0, 40, 0])).buffer;
}
test('fit shrinks but never enlarges', function () {
  assert.deepEqual(Photos.fit(4032, 3024, 1024, 1024), { w: 1024, h: 768 });
  assert.deepEqual(Photos.fit(3024, 4032, 1024, 1024), { w: 768, h: 1024 });
  assert.deepEqual(Photos.fit(300, 200, 1024, 1024), { w: 300, h: 200 });
});
test('orientation is read in both byte orders', function () {
  assert.equal(Photos.orientation(jpeg(6)), 6);
  assert.equal(Photos.orientation(jpeg(8, true)), 8);
});
test('missing or damaged data means upright', function () {
  assert.equal(Photos.orientation(jpeg(0)), 1);
  assert.equal(Photos.orientation(new ArrayBuffer(0)), 1);
  assert.equal(Photos.orientation(jpeg(6).slice(0, 20)), 1);
  assert.equal(Photos.orientation(jpeg(99)), 1);
});
test('raw size comes from the picture header', function () {
  assert.deepEqual(Photos.info(jpeg(6)), { orientation: 6, w: 40, h: 30 });
});
