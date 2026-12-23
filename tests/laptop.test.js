var test = require('node:test'), assert = require('node:assert'), Laptop = require('../js/laptop.js');
function setup() {
  var e = { data: {}, kept: {}, key: 0, steps: [], calls: [], list: ['a', 'b'], status: 200, full: false };
  e.l = Laptop.create({
    later: function (f) { f(); },
    progress: function (n, all) { e.steps.push(n + '/' + all); },
    storage: { get: function (k) { return e.data[k] || null; }, set: function (k, v) { e.data[k] = v; } },
    photos: {
      count: function (cb) { cb(null, Object.keys(e.kept).length); },
      put: function (d, cb) { if (e.full) { return cb('full'); } e.kept[++e.key] = d; cb(null, e.key); },
      remove: function (k, cb) { delete e.kept[k]; cb(null); }
    },
    request: function (m, u, tok, cb) {
      e.calls.push(m + ' ' + u + ' ' + tok); if (e.hold) { e.hold.push(function () { answer(); }); return; }
      answer();
      function answer() {
      if (e.drop) { e.drop--; return cb(0, null); }
      if (e.status !== 200) { return cb(e.status, null); }
      cb(200, /photos$/.test(u) ? { photos: e.list } : { data: 'data:image/jpeg;base64,' + u.split('/').pop() });
      }
    }
  });
  e.l.connect('My-Laptop', ' code1234 '); return e;
}
function run(e) { var got; e.l.sync(function (err, n) { got = [err, n]; }); return got; }
function pics(e) { return Object.keys(e.kept).map(function (k) { return e.kept[k].slice(-1); }); }

test('names are tidied, and anything that is not a computer name is refused', function () {
  assert.equal(Laptop.host(' My-Laptop.local '), 'my-laptop.local'); assert.equal(Laptop.host('PC1'), 'pc1.local');
  ['', 'evil.com', 'a/b', 'a:80', 'x@y', '-a', 'a b'].forEach(function (n) { assert.equal(Laptop.host(n), '', n); });
});
test('copies new pictures once', function () {
  var e = setup(); assert.deepEqual(run(e), [null, 2]); assert.deepEqual(pics(e), ['a', 'b']);
  assert.equal(e.calls[0], 'GET https://my-laptop.local:8767/v1/photos code1234'); e.calls = [];
  assert.deepEqual(run(e), [null, 0]); assert.equal(e.calls.length, 1);
});
test('a picture taken out of the folder goes, but an empty folder removes nothing', function () {
  var e = setup(); run(e); e.list = ['b', 'c']; run(e); assert.deepEqual(pics(e), ['b', 'c']);
  e.list = []; assert.equal(run(e)[0], 'empty'); assert.deepEqual(pics(e), ['b', 'c']);
});
test('a picture removed on the iPad stays removed', function () {
  var e = setup(); run(e); delete e.kept[1]; e.l.forget(1); run(e); assert.deepEqual(pics(e), ['b']);
});
test('pictures come back if the iPad lost its photo store', function () { var e = setup(); run(e); e.kept = {}; run(e); assert.deepEqual(pics(e), ['a', 'b']); });
test('problems keep what is there and say why', function () {
  var e = setup(); run(e); e.status = 0; assert.equal(run(e)[0], 'away'); e.status = 401; assert.equal(run(e)[0], 'bad-code'); e.status = 503; assert.equal(run(e)[0], 'folder');
  assert.deepEqual(pics(e), ['a', 'b']); e = setup(); e.full = true; assert.equal(run(e)[0], 'full');
});
test('asking again while copying joins the same copy, with progress', function () {
  var e = setup(), got = [], held = []; e.hold = held; e.l.sync(function (err, n) { got.push(['first', err, n]); }); e.l.sync(function (err, n) { got.push(['second', err, n]); });
  assert.equal(e.calls.length, 1); assert.deepEqual(got, []);
  e.hold = null; held.shift()(); assert.deepEqual(got, [['first', null, 2], ['second', null, 2]]); assert.deepEqual(e.steps, ['1/2', '2/2']);
});
test('a dropped connection is tried again, a refusal is not', function () {
  var e = setup(); e.drop = 2; assert.deepEqual(run(e), [null, 2]); assert.equal(e.calls.length, 5);
  e = setup(); e.drop = 3; assert.equal(run(e)[0], 'away'); assert.equal(e.calls.length, 3);
  e = setup(); e.status = 401; run(e); assert.equal(e.calls.length, 1);
});
test('nothing is asked before connecting', function () {
  var e = setup(); e.l.connect('', ''); e.calls = []; assert.equal(run(e)[0], 'not-set'); assert.deepEqual(e.calls, []);
});
test('only a real picture reply is stored', function () { assert.equal(Laptop.picture({ data: 'javascript:1' }), ''); assert.equal(Laptop.picture(null), ''); });
