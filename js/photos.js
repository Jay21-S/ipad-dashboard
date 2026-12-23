/* Photos: shrink on the iPad, keep in its own storage, never upload. */
var Photos = (function () {
  var MAX = 150, SIZE = 1024;
  function info(buf) {
    var out = { orientation: 1, w: 0, h: 0 };
    try {
      var v = new DataView(buf), p = 2, marker, t, le, d, n, i, o;
      if (v.getUint16(0) !== 0xffd8) { return out; }
      while (p < v.byteLength - 4) {
        marker = v.getUint16(p);
        if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
          t = p + 10; le = v.getUint16(t) === 0x4949; d = t + v.getUint32(t + 4, le); n = v.getUint16(d, le);
          for (i = 0; i < n; i++) {
            if (v.getUint16(d + 2 + i * 12, le) === 0x0112) { o = v.getUint16(d + 10 + i * 12, le); if (o >= 1 && o <= 8) { out.orientation = o; } }
          }
        } else if (marker >= 0xffc0 && marker <= 0xffc2) {
          out.h = v.getUint16(p + 5); out.w = v.getUint16(p + 7); return out;
        } else if ((marker & 0xff00) !== 0xff00) { return out; }
        p += 2 + v.getUint16(p + 2);
      }
    } catch (e) { /* cut-off or odd file: use what was read */ }
    return out;
  }
  function fit(w, h, maxW, maxH) { var s = Math.min(1, maxW / w, maxH / h); return { w: Math.round(w * s), h: Math.round(h * s) }; }
  function draw(img, meta) {
    var o = meta.orientation, iw = img.naturalWidth, ih = img.naturalHeight, c = document.createElement('canvas'), g = c.getContext('2d'), s;
    /* Newer browsers turn the picture themselves; iOS 9 does not. */
    if ('imageOrientation' in document.documentElement.style || (o >= 5 && meta.w !== meta.h && iw === meta.h && ih === meta.w)) { o = 1; }
    s = fit(iw, ih, SIZE, SIZE);
    c.width = o >= 5 ? s.h : s.w; c.height = o >= 5 ? s.w : s.h;
    if (o === 2) { g.transform(-1, 0, 0, 1, s.w, 0); }
    if (o === 3) { g.transform(-1, 0, 0, -1, s.w, s.h); }
    if (o === 4) { g.transform(1, 0, 0, -1, 0, s.h); }
    if (o === 5) { g.transform(0, 1, 1, 0, 0, 0); }
    if (o === 6) { g.transform(0, 1, -1, 0, s.h, 0); }
    if (o === 7) { g.transform(0, -1, -1, 0, s.h, s.w); }
    if (o === 8) { g.transform(0, -1, 1, 0, 0, s.w); }
    g.drawImage(img, 0, 0, s.w, s.h);
    var data = c.toDataURL('image/jpeg', 0.8); c.width = c.height = 1; return data;
  }
  /* Three places a photo can be kept. Each gives {count, next, put, remove}; Safari on iOS 9 has the first,
     but a Home Screen app there does not, so every one is tried with a real write before it is used. */
  function indexedStore(idb, ready) {
    var db = null, r = idb.open('dashboard', 1);
    function run(mode, work, cb) {
      var t, out = { value: null };
      try { t = db.transaction('photos', mode); work(t.objectStore('photos'), out); } catch (e) { return cb('storage'); }
      t.oncomplete = function () { cb(null, out.value); };
      t.onabort = function () { cb('storage'); };
    }
    r.onupgradeneeded = function () { r.result.createObjectStore('photos', { autoIncrement: true }); };
    r.onerror = function () { ready('storage'); };
    r.onsuccess = function () {
      db = r.result;
      ready(null, {
        count: function (cb) { run('readonly', function (s, out) { s.count().onsuccess = function (e) { out.value = e.target.result; }; }, cb); },
        next: function (after, cb) {
          run('readonly', function (s, out) {
            function look(range, again) {
              (range ? s.openCursor(range) : s.openCursor()).onsuccess = function (e) {
                var c = e.target.result;
                if (c) { out.value = { id: c.key, data: c.value }; } else if (again) { look(null, false); }
              };
            }
            if (after) { look(IDBKeyRange.lowerBound(after, true), true); } else { look(null, false); }
          }, cb);
        },
        put: function (data, cb) { run('readwrite', function (s, out) { s.put(data).onsuccess = function (e) { out.value = e.target.result; }; }, cb); },
        remove: function (id, cb) { run('readwrite', function (s) { s['delete'](id); }, cb); }
      });
    };
  }
  function sqlStore(openDatabase, ready) {
    var db;
    /* A big one may be refused outright; the small size never needs permission. */
    try { db = openDatabase('dashboard', '1', 'Dashboard photos', 49 * 1024 * 1024); } catch (e) { db = openDatabase('dashboard', '1', 'Dashboard photos', 4.5 * 1024 * 1024); }
    function run(sql, args, pick, cb) {
      var value = null;
      db.transaction(function (t) { t.executeSql(sql, args, function (x, r) { value = pick ? pick(r) : null; }); }, function () { cb('storage'); }, function () { cb(null, value); });
    }
    function row(r) { return r.rows.length ? { id: r.rows.item(0).id, data: r.rows.item(0).data } : null; }
    run('CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT)', [], null, function (err) {
      if (err) { return ready(err); }
      ready(null, {
        count: function (cb) { run('SELECT COUNT(*) AS n FROM photos', [], function (r) { return r.rows.item(0).n; }, cb); },
        next: function (after, cb) {
          run('SELECT id, data FROM photos WHERE id > ? ORDER BY id LIMIT 1', [after || 0], row, function (err2, p) {
            if (err2 || p || !after) { return cb(err2, p); }
            run('SELECT id, data FROM photos ORDER BY id LIMIT 1', [], row, cb);
          });
        },
        put: function (data, cb) { run('INSERT INTO photos (data) VALUES (?)', [data], function (r) { return r.insertId; }, function (e, id) { cb(e ? 'full' : null, id); }); },
        remove: function (id, cb) { run('DELETE FROM photos WHERE id = ?', [id], null, cb); }
      });
    });
  }
  function localStore(box, ready) {
    var ROOM = 2200000;   /* characters: leaves space for tasks and weather in the usual 5 MB */
    function index() { try { var x = JSON.parse(box.getItem('photo.index')); if (x && x.ids instanceof Array) { return x; } } catch (e) { /* start again */ } return { ids: [], last: 0, sizes: {} }; }
    function save(x) { box.setItem('photo.index', JSON.stringify(x)); }
    ready(null, {
      count: function (cb) { cb(null, index().ids.length); },
      next: function (after, cb) {
        var ids = index().ids, later = ids.filter(function (i) { return i > (after || 0); }), id = later.length ? later[0] : ids[0], data = id ? box.getItem('photo.' + id) : null;
        cb(null, data ? { id: id, data: data } : null);
      },
      put: function (data, cb) {
        var x = index(), id = x.last + 1, used = data.length;
        x.ids.forEach(function (i) { used += x.sizes[i] || 0; });
        if (used > ROOM) { return cb('full'); }
        try { box.setItem('photo.' + id, data); x.ids.push(id); x.last = id; x.sizes[id] = data.length; save(x); } catch (e) { box.removeItem('photo.' + id); return cb('full'); }
        cb(null, id);
      },
      remove: function (id, cb) {
        var x = index(); x.ids = x.ids.filter(function (i) { return i !== id; }); delete x.sizes[id];
        try { box.removeItem('photo.' + id); save(x); } catch (e) { return cb('storage'); }
        cb(null);
      }
    });
  }
  /* env: {indexedDB, openDatabase, localStorage, wait}. Picks the first store that can really keep something. */
  function create(env) {
    var chosen = null, kind = '', waiting = null;
    function options() {
      var list = [];
      if (env.indexedDB) { list.push(['indexeddb', function (cb) { indexedStore(env.indexedDB, cb); }]); }
      if (env.openDatabase) { list.push(['websql', function (cb) { sqlStore(env.openDatabase, cb); }]); }
      if (env.localStorage) { list.push(['local', function (cb) { localStore(env.localStorage, cb); }]); }
      return list;
    }
    function attempt(option, cb) {
      var ended = false, timer;
      function end(s) { if (!ended) { ended = true; clearTimeout(timer); cb(s); } }
      timer = setTimeout(function () { end(null); }, env.wait || 4000);
      try {
        option[1](function (err, s) {
          if (err) { return end(null); }
          s.count(function (e1, n) {
            if (e1) { return end(null); }
            if (n) { return end(s); }
            s.put('test', function (e2, id) { if (e2 || !id) { return end(null); } s.remove(id, function (e3) { end(e3 ? null : s); }); });
          });
        });
      } catch (e) { end(null); }
    }
    function store(cb) {
      if (chosen) { return cb(null, chosen); }
      if (waiting) { waiting.push(cb); return; }
      waiting = [cb];
      var list = options();
      function done(err) { var w = waiting; waiting = null; w.forEach(function (f) { f(err, chosen); }); }
      (function step() {
        var o = list.shift();
        if (!o) { return done('storage'); }
        attempt(o, function (s) { if (s) { chosen = s; kind = o[0]; done(null); } else { step(); } });
      }());
    }
    function call(name) {
      return function () {
        var args = [].slice.call(arguments), cb = args[args.length - 1];
        store(function (err, s) { if (err) { return cb(err); } s[name].apply(null, args); });
      };
    }
    var count = call('count'), save = call('put');
    return {
      kind: function () { return kind; }, count: count, next: call('next'), remove: call('remove'),
      put: function (data, cb) { count(function (err, n) { if (err || n >= MAX) { return cb(err || 'full'); } save(data, cb); }); }
    };
  }
  function here(name) { try { return typeof window !== 'undefined' && window[name] || null; } catch (e) { return null; } }
  var sql = here('openDatabase'), photos = create({ indexedDB: here('indexedDB'), openDatabase: sql && function (n, v, l, s) { return window.openDatabase(n, v, l, s); }, localStorage: here('localStorage') }),
    count = photos.count, put = photos.put;
  function add(file, cb) {
    count(function (err, n) {
      if (err) { return cb(err); }
      if (n >= MAX) { return cb('full'); }
      var reader = new FileReader();
      reader.onerror = function () { cb('unreadable'); };
      reader.onload = function () {
        var meta = info(reader.result), url = URL.createObjectURL(file), img = new Image();
        reader = null;
        img.onerror = function () { URL.revokeObjectURL(url); cb('unreadable'); };
        img.onload = function () {
          var data = '';
          try { data = draw(img, meta); } catch (e) { /* reported below */ }
          URL.revokeObjectURL(url); img.onload = img.onerror = null; img.src = '';
          if (data.length < 1000) { return cb('unreadable'); }
          put(data, function (e2) { cb(e2); });
        };
        img.src = url;
      };
      reader.readAsArrayBuffer(file);
    });
  }
  return {
    MAX: MAX, info: info, fit: fit, orientation: function (buf) { return info(buf).orientation; }, create: create, kind: photos.kind,
    count: count, next: photos.next, put: put, add: add, remove: photos.remove
  };
}());
if (typeof module !== 'undefined') { module.exports = Photos; }
