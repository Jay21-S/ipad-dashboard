var test = require('node:test'), assert = require('node:assert'), Photos = require('../js/photos.js'), sqlite = require('node:sqlite');
/* localStorage with a limit, counted as iOS does: two bytes a character. */
function local(limit) {
  var d = {}, l = { d: d, getItem: function (k) { return d.hasOwnProperty(k) ? d[k] : null; }, removeItem: function (k) { delete d[k]; },
    setItem: function (k, v) { var n = 0, x; for (x in d) { if (x !== k) { n += (x.length + d[x].length) * 2; } } if (n + (k.length + v.length) * 2 > (limit || 5242880)) { throw new Error('QuotaExceededError'); } d[k] = String(v); } };
  return l;
}
/* The old browser SQL database, on top of a real SQLite. */
function websql(max) {
  var db = new sqlite.DatabaseSync(':memory:'), used = 0;
  return function (name, v, label, size) {
    if (size > max) { throw new Error('SecurityError'); }
    return { transaction: function (work, bad, good) {
      var steps = [], failed = null;
      work({ executeSql: function (sql, args, cb) { steps.push([sql, args || [], cb]); } });
      setImmediate(function () {
        while (steps.length && !failed) {
          var s = steps.shift(), rows = [], out;
          try {
            if (/^INSERT/.test(s[0]) && (used += s[1][0].length * 2) > max) { throw new Error('quota'); }
            if (/^SELECT/.test(s[0])) { rows = db.prepare(s[0]).all.apply(db.prepare(s[0]), s[1]); out = {}; } else { var p = db.prepare(s[0]); out = p.run.apply(p, s[1]); }
            if (s[2]) { s[2](null, { insertId: Number(out.lastInsertRowid), rows: { length: rows.length, item: function (i) { return rows[i]; } } }); }
          } catch (e) { failed = e; }
        }
        if (failed) { bad(failed); } else if (good) { good(); }
      });
    } };
  };
}
var PIC = 'data:image/jpeg;base64,' + new Array(2000).join('x');
function p(f) { return new Promise(function (ok) { f(function (err, v) { ok([err, v]); }); }); }
async function use(s) {
  assert.deepEqual(await p(s.count), [null, 0]); assert.deepEqual(await p(s.next.bind(null, 0)), [null, null]);
  var a = (await p(s.put.bind(null, PIC + 'a')))[1], b = (await p(s.put.bind(null, PIC + 'b')))[1]; assert.ok(b > a && a > 0);
  assert.deepEqual((await p(s.next.bind(null, 0)))[1], { id: a, data: PIC + 'a' }); assert.equal((await p(s.next.bind(null, a)))[1].id, b); assert.equal((await p(s.next.bind(null, b)))[1].id, a);
  await p(s.remove.bind(null, b)); assert.deepEqual(await p(s.count), [null, 1]);
  assert.ok((await p(s.put.bind(null, PIC + 'c')))[1] > b, 'a number is never used twice');
}
test('without IndexedDB, photos go in the SQL database', async function () { var s = Photos.create({ openDatabase: websql(6e7), localStorage: local() }); await use(s); assert.equal(s.kind(), 'websql'); });
test('a small SQL database is used when a big one is refused', async function () { var s = Photos.create({ openDatabase: websql(5e6), localStorage: local() }); await use(s); assert.equal(s.kind(), 'websql'); });
test('with neither, photos go in local storage', async function () { var s = Photos.create({ localStorage: local() }); await use(s); assert.equal(s.kind(), 'local'); });
test('a database that never answers is given up on', async function () {
  var s = Photos.create({ indexedDB: { open: function () { return {}; } }, openDatabase: function () { return { transaction: function () {} }; }, localStorage: local(), wait: 20 }); await use(s); assert.equal(s.kind(), 'local');
});
test('a database that opens but cannot write is passed over', async function () { var s = Photos.create({ openDatabase: websql(0), localStorage: local() }); await use(s); assert.equal(s.kind(), 'local'); });
test('photos are still there after a restart', async function () { var l = local(), s = Photos.create({ localStorage: l }); await p(s.put.bind(null, PIC)); s = Photos.create({ localStorage: l }); assert.deepEqual(await p(s.count), [null, 1]); });
test('twelve wallpapers fit in local storage, and room is left for tasks and weather', async function () {
  var l = local(), s = Photos.create({ localStorage: l }), i, r, n = 0;
  for (i of [99, 181, 166, 80, 94, 364, 196, 162, 160, 91, 170, 132]) { assert.equal((await p(s.put.bind(null, 'data:image/jpeg;base64,' + 'x'.repeat(i * 1024))))[0], null); }
  do { r = await p(s.put.bind(null, 'x'.repeat(100000))); n++; } while (!r[0]);
  assert.equal(r[0], 'full'); l.setItem('todoist.state', 'x'.repeat(200000)); assert.deepEqual((await p(s.count))[1], 11 + n);
});
test('no storage at all is reported', async function () { assert.equal((await p(Photos.create({}).count))[0], 'storage'); });
