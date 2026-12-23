/* Todoist tasks: every open task, ticks, and a queue of ticks not yet sent.
   storage: {get(key), set(key, text)}; request(method, url, token, cb(status, json)), status 0 = no answer. */
var Todoist = (function () {
  var BASE = 'https://api.todoist.com/api/v1/', API = BASE + 'tasks', UNDO = 5000;
  function due(t) { return t.due && t.due.date ? t.due.date : ''; }
  function problem(status) { return status === 401 || status === 403 ? 'bad-token' : 'offline'; }
  /* Late and today first, then tasks with no date, then later ones. */
  function order(list, today) {
    function rank(t) { return !t.due ? 1 : t.due.slice(0, 10) <= today ? 0 : 2; }
    return list.map(function (t, i) { return { t: t, i: i, r: rank(t) }; }).sort(function (a, b) {
      return a.r - b.r || (a.t.due < b.t.due ? -1 : a.t.due > b.t.due ? 1 : 0) || b.t.priority - a.t.priority || a.i - b.i;
    }).map(function (x) { return x.t; });
  }
  function create(o) {
    var state = { tasks: [], queue: [] }, busy = false;
    try {
      var saved = JSON.parse(o.storage.get('todoist.state'));
      if (saved && saved.tasks instanceof Array && saved.queue instanceof Array) { state = saved; }
    } catch (e) { /* damaged: start empty and fetch again */ }
    function save() { o.storage.set('todoist.state', JSON.stringify(state)); }
    function token() { return o.storage.get('todoist.token') || ''; }
    function find(list, id) { var i; for (i = 0; i < list.length; i++) { if (list[i].id === id) { return i; } } return -1; }
    function ready(q) { return q.tried || Math.abs(o.now() - q.at) >= UNDO; }

    /* Every page of a list: cb(error, items). */
    function pull(url, tok, cb) {
      var got = [], pages = 0;
      function page(cursor) {
        o.request('GET', url + '?limit=200' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), tok, function (status, json) {
          if (tok !== token()) { return cb('offline'); }
          if (status !== 200 || !json || !(json.results instanceof Array)) { return cb(problem(status)); }
          got = got.concat(json.results); pages++;
          if (json.next_cursor && pages < 10) { return page(json.next_cursor); }
          cb(null, got);
        });
      }
      page(null);
    }
    function fetchAll(cb) {
      var tok = token();
      /* Todoist still lists tasks from archived projects but refuses to complete them, so keep active projects only. */
      pull(BASE + 'projects', tok, function (bad, projects) {
        if (bad) { return cb(bad); }
        var active = {};
        projects.forEach(function (p) { if (!p.is_archived && !p.is_deleted) { active[p.id] = true; } });
        pull(API, tok, function (err, got) {
          if (err) { return cb(err); }
          state.tasks = got.filter(function (t) { return !t.project_id || active[t.project_id]; }).map(function (t) {
            return { id: String(t.id), content: String(t.content), priority: t.priority || 1, due: due(t) };
          });
          /* Drop ticks that already happened: the task has gone, or a repeating task moved on. */
          state.queue = state.queue.filter(function (q) { var i = find(state.tasks, q.id); return i >= 0 && state.tasks[i].due === q.due; });
          save(); cb(null);
        });
      });
    }
    function send(cb, refused) {
      var i, q = null, tok = token();
      for (i = 0; i < state.queue.length && !q; i++) { if (ready(state.queue[i])) { q = state.queue[i]; } }
      if (!q) { return cb(refused ? 'refused' : null); }
      q.tried = true; save();
      o.request('POST', API + '/' + encodeURIComponent(q.id) + '/close', tok, function (status) {
        var done = status >= 200 && status < 300, k;
        if (tok !== token()) { return cb('offline'); }
        if (!done && status !== 400 && status !== 404 && status !== 410) { return cb(problem(status)); }
        k = find(state.queue, q.id); if (k >= 0) { state.queue.splice(k, 1); }
        if (done) { k = find(state.tasks, q.id); if (k >= 0) { state.tasks.splice(k, 1); } }
        save(); send(cb, refused || !done);
      });
    }
    function exclusive(work, cb) {
      if (!token()) { return cb('no-token'); }
      if (busy) { return cb('busy'); }
      busy = true;
      work(function (err) { busy = false; cb(err); });
    }
    return {
      hasToken: function () { return !!token(); },
      setToken: function (t) { o.storage.set('todoist.token', t); if (!t) { state = { tasks: [], queue: [] }; save(); } },
      refresh: function (cb) { exclusive(fetchAll, cb); },
      flush: function (cb) {
        if (!state.queue.some(ready)) { return cb(null); }
        exclusive(function (end) {
          /* Always look first: the task may be done already, on the phone or by a send whose reply was lost. */
          fetchAll(function (err) { if (err) { end(err); } else { send(end); } });
        }, cb);
      },
      tick: function (t) { if (find(state.queue, t.id) < 0) { state.queue.push({ id: t.id, due: t.due, at: o.now(), tried: false }); save(); } },
      undo: function (id) {
        var i = find(state.queue, id);
        if (i < 0 || state.queue[i].tried) { return false; }
        state.queue.splice(i, 1); save(); return true;
      },
      pending: function () { return state.queue.length; },
      visible: function () { return state.tasks.filter(function (t) { return find(state.queue, t.id) < 0; }); }
    };
  }
  return { create: create, order: order, UNDO: UNDO };
}());
if (typeof module !== 'undefined') { module.exports = Todoist; }
