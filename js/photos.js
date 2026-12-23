/* Photos: shrink on the iPad, keep in IndexedDB, never upload. */
var Photos = (function () {
  var MAX = 150, SIZE = 1024, db = null;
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
  function open(cb) {
    if (db) { return cb(null, db); }
    var r;
    try { r = indexedDB.open('dashboard', 1); } catch (e) { return cb('storage'); }
    r.onupgradeneeded = function () { r.result.createObjectStore('photos', { autoIncrement: true }); };
    r.onerror = function () { cb('storage'); };
    r.onsuccess = function () { db = r.result; cb(null, db); };
  }
  function run(mode, work, cb) {
    open(function (err, d) {
      var t, out = { value: null };
      if (err) { return cb(err); }
      try { t = d.transaction('photos', mode); work(t.objectStore('photos'), out); } catch (e) { db = null; return cb('storage'); }
      t.oncomplete = function () { cb(null, out.value); };
      t.onabort = function () { cb('storage'); };
    });
  }
  function count(cb) { run('readonly', function (s, out) { s.count().onsuccess = function (e) { out.value = e.target.result; }; }, cb); }
  /* Next photo after the given id, going back to the first at the end; null when there are none. */
  function next(after, cb) {
    run('readonly', function (s, out) {
      function look(range, again) {
        (range ? s.openCursor(range) : s.openCursor()).onsuccess = function (e) {
          var c = e.target.result;
          if (c) { out.value = { id: c.key, data: c.value }; } else if (again) { look(null, false); }
        };
      }
      if (after) { look(IDBKeyRange.lowerBound(after, true), true); } else { look(null, false); }
    }, cb);
  }
  /* Keep a picture that is already the right size: cb(error, its number). */
  function put(data, cb) {
    count(function (err, n) {
      if (err) { return cb(err); }
      if (n >= MAX) { return cb('full'); }
      run('readwrite', function (s, out) { s.put(data).onsuccess = function (e) { out.value = e.target.result; }; }, cb);
    });
  }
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
          run('readwrite', function (s) { s.put(data); }, function (e2) { cb(e2); });
        };
        img.src = url;
      };
      reader.readAsArrayBuffer(file);
    });
  }
  return {
    MAX: MAX, info: info, fit: fit, orientation: function (buf) { return info(buf).orientation; }, count: count, next: next, add: add, put: put,
    remove: function (id, cb) { run('readwrite', function (s) { s['delete'](id); }, cb); }
  };
}());
if (typeof module !== 'undefined') { module.exports = Photos; }
