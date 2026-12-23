var test = require('node:test'), assert = require('node:assert'), Todoist = require('../js/todoist.js');
function setup(old) {
  var e = old || { data: {}, time: 1000000, calls: [], replies: [] };
  e.calls = []; e.replies = [];
  e.box = { get: function (k) { return e.data[k] || null; }, set: function (k, v) { e.data[k] = v; } };
  e.t = Todoist.create({ storage: e.box, now: function () { return e.time; }, request: function (m, u, tok, cb) {
    /* Projects are answered apart from the task calls the tests count. */
    if (/\/projects\?/.test(u)) { e.projectCalls = (e.projectCalls || []).concat(m + ' ' + u); var p = e.projects && e.projects.length ? e.projects.shift() : page([{ id: 'home' }]); return cb(p[0], p[1]); }
    e.calls.push(m + ' ' + u); var r = e.replies.shift(); if (!r) { throw new Error('unexpected call ' + m + ' ' + u); } if (r !== 'hang') { cb(r[0], r[1]); } } });
  if (!old) { e.t.setToken('tok'); }
  return e;
}
function task(id, date) { return { id: id, content: 'Task ' + id, priority: 1, due: { date: date || '2026-12-23' } }; }
function page(list, next) { return [200, { results: list, next_cursor: next || null }]; }
function ids(e) { return e.t.visible().map(function (x) { return x.id; }); }
function loaded() { var e = setup(); e.replies = [page([task('1'), task('2')])]; e.t.refresh(function (x) { assert.equal(x, null); }); e.calls = []; return e; }

test('late and today come first, then undated, then later tasks', function () {
  var list = [{ id: 'later', due: '2026-12-30', priority: 4 }, { id: 'none', due: '', priority: 1 }, { id: 'none-urgent', due: '', priority: 4 }, { id: 'today', due: '2026-12-23T18:30:00', priority: 1 }, { id: 'late', due: '2026-12-20', priority: 1 }, { id: 'none2', due: '', priority: 1 }];
  assert.deepEqual(Todoist.order(list, '2026-12-23').map(function (t) { return t.id; }), ['late', 'today', 'none-urgent', 'none', 'none2', 'later']);
});
test('a task with no date is shown and can be ticked', function () {
  var e = setup(), t = { id: '7', content: 'No date', priority: 1, due: null }; e.replies = [page([t])]; e.t.refresh(function () {});
  assert.deepEqual(ids(e), ['7']);
  e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [page([t]), [204, null]]; e.t.flush(function (x) { assert.equal(x, null); });
  assert.match(e.calls[2], /^POST .*\/7\/close$/); assert.equal(e.t.pending(), 0);
});
function inProject(id, project) { var t = task(id); t.project_id = project; return t; }
test('tasks left in archived or deleted projects are hidden', function () {
  var e = setup(); e.projects = [page([{ id: 'home' }], 'p 2'), page([{ id: 'work' }, { id: 'shut', is_archived: true }])];
  e.replies = [page([inProject('1', 'home'), inProject('2', 'gone'), inProject('3', 'work'), inProject('4', 'shut')])];
  e.t.refresh(function (x) { assert.equal(x, null); });
  assert.deepEqual(ids(e), ['1', '3']);
  assert.match(e.projectCalls[0], /^GET https:\/\/api\.todoist\.com\/api\/v1\/projects\?limit=200$/); assert.match(e.projectCalls[1], /cursor=p%202/);
});
test('a failed project list keeps the old tasks', function () {
  var e = loaded(); e.projects = [[0, null]]; e.replies = [page([task('9')])];
  e.t.refresh(function (x) { assert.equal(x, 'offline'); }); assert.deepEqual(ids(e), ['1', '2']);
});
test('a tick Todoist refuses comes back with a reason, and the rest still send', function () {
  var e = loaded(), l = e.t.visible(); e.t.tick(l[0]); e.t.tick(l[1]); e.time += 5000;
  e.replies = [page([task('1'), task('2')]), [404, null], [204, null]];
  e.t.flush(function (x) { assert.equal(x, 'refused'); });
  assert.deepEqual(ids(e), ['1']); assert.equal(e.t.pending(), 0);
});
test('list asks for every open task and follows pages', function () {
  var e = setup(), err = 'unset'; e.replies = [page([task('1')], 'a b'), page([task('2')])];
  e.t.refresh(function (x) { err = x; });
  assert.equal(err, null); assert.deepEqual(ids(e), ['1', '2']);
  assert.match(e.calls[0], /^GET https:\/\/api\.todoist\.com\/api\/v1\/tasks\?limit=200$/);
  assert.match(e.calls[1], /cursor=a%20b/);
});
test('a failed second page keeps the old list', function () {
  var e = loaded(); e.replies = [page([task('9')], 'x'), [0, null]];
  e.t.refresh(function (x) { assert.equal(x, 'offline'); });
  assert.deepEqual(ids(e), ['1', '2']);
});
test('a tick hides at once, and undo sends nothing', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]);
  assert.deepEqual(ids(e), ['2']);
  e.time += 4000; e.t.flush(function () {}); assert.deepEqual(e.calls, []);
  assert.equal(e.t.undo('1'), true); assert.deepEqual(ids(e), ['1', '2']);
  e.time += 9000; e.t.flush(function () {}); assert.deepEqual(e.calls, []);
});
test('a tick is sent after five seconds', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [page([task('1'), task('2')]), [204, null]];
  e.t.flush(function (x) { assert.equal(x, null); });
  assert.match(e.calls[0], /^GET /); assert.deepEqual(e.calls.slice(1), ['POST https://api.todoist.com/api/v1/tasks/1/close']);
  assert.deepEqual(ids(e), ['2']); assert.equal(e.t.pending(), 0);
});
test('a task already done on the phone is not completed again', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [page([task('1', '2026-12-24'), task('2')])];
  e.t.flush(function (x) { assert.equal(x, null); });
  assert.equal(e.calls.length, 1); assert.match(e.calls[0], /^GET /); assert.equal(e.t.pending(), 0);
});
test('offline ticks survive a restart, then send after checking', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [page([task('1'), task('2')]), [0, null]];
  e.t.flush(function (x) { assert.equal(x, 'offline'); });
  e = setup(e); assert.deepEqual(ids(e), ['2']); assert.equal(e.t.undo('1'), false);
  e.replies = [page([task('1'), task('2')]), [204, null]];
  e.t.flush(function (x) { assert.equal(x, null); });
  assert.match(e.calls[0], /^GET /); assert.match(e.calls[1], /^POST .*\/1\/close$/); assert.equal(e.t.pending(), 0);
});
test('a lost reply never completes a repeating task twice', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [page([task('1'), task('2')]), [0, null]]; e.t.flush(function () {});
  e.calls = []; e.replies = [page([task('1', '2026-12-24'), task('2')])];
  e.t.flush(function (x) { assert.equal(x, null); });
  assert.equal(e.calls.length, 1); assert.equal(e.t.pending(), 0); assert.deepEqual(ids(e).sort(), ['1', '2']);
});
test('a closed app mid-send counts as a possible send', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [page([task('1'), task('2')]), 'hang']; e.t.flush(function () {});
  e = setup(e); e.replies = [page([task('2')])]; e.t.flush(function () {});
  assert.equal(e.calls.length, 1); assert.equal(e.t.pending(), 0);
});
test('a bad token keeps the list and the ticks', function () {
  var e = loaded(); e.t.tick(e.t.visible()[0]); e.time += 5000; e.replies = [[401, null]];
  e.t.flush(function (x) { assert.equal(x, 'bad-token'); });
  assert.deepEqual(ids(e), ['2']); assert.equal(e.t.pending(), 1);
});
test('only one conversation with the server at a time', function () {
  var e = loaded(); e.replies = ['hang']; e.t.refresh(function () {});
  e.t.refresh(function (x) { assert.equal(x, 'busy'); }); assert.equal(e.calls.length, 1);
});
test('no token means no calls, and removing it clears tasks', function () {
  var e = loaded(); e.t.setToken('');
  e.t.refresh(function (x) { assert.equal(x, 'no-token'); }); assert.deepEqual(ids(e), []); assert.deepEqual(e.calls, []);
});
test('damaged saved data does not break the start', function () {
  var e = loaded(); e.data['todoist.state'] = '{oops'; e = setup(e); assert.deepEqual(ids(e), []);
});
