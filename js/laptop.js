/* Pictures from the laptop helper. The iPad keeps its own copies, so they still show when the laptop is off. */
var Laptop = (function () {
  var PORT = 8767;
  function host(name) {
    var n = String(name).replace(/^\s+|\s+$/g, '').toLowerCase().replace(/\.local$/, '');
    return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(n) ? n + '.local' : '';
  }
  function picture(json) { return json && typeof json.data === 'string' && json.data.indexOf('data:image/jpeg;base64,') === 0 ? json.data : ''; }
  function create(o) {
    var waiting = null, map = {};   /* laptop picture id -> photo number here; 0 = removed on the iPad */
    try { map = JSON.parse(o.storage.get('laptop.photos')) || {}; } catch (e) { /* damaged: start again */ }
    function save() { o.storage.set('laptop.photos', JSON.stringify(map)); }
    function name() { return o.storage.get('laptop.name') || ''; }
    function code() { return o.storage.get('laptop.code') || ''; }
    /* Home Wi-Fi can lose the laptop for a moment: try three times before giving up. */
    function ask(path, cb, tried) {
      o.request('GET', 'https://' + name() + ':' + PORT + '/v1/' + path, code(), function (status, json) {
        if (status === 0 && (tried || 0) < 2) { o.later(function () { ask(path, cb, (tried || 0) + 1); }); return; }
        cb(status, json);
      });
    }
    /* A button press is sent once only: a lost answer must not skip two songs. */
    function send(path, cb) { o.request('POST', 'https://' + name() + ':' + PORT + '/v1/' + path, code(), cb); }
    function get(path, cb) { o.request('GET', 'https://' + name() + ':' + PORT + '/v1/' + path, code(), cb); }
    function reason(status) { return status === 401 || status === 403 ? 'bad-code' : status === 503 ? 'folder' : 'away'; }
    function copy(list, cb) {
      var added = 0, step = 0, total, todo = list.filter(function (id) { return !map.hasOwnProperty(id); }),
        gone = Object.keys(map).filter(function (id) { return list.indexOf(id) < 0; });
      total = todo.length;
      function drop() {
        var id = gone.shift();
        if (!id) { return fetchNext(); }
        if (!map[id]) { delete map[id]; save(); return drop(); }
        o.photos.remove(map[id], function (err) { if (!err) { delete map[id]; save(); } drop(); });
      }
      function fetchNext() {
        var id = todo.shift();
        if (!id) { return cb(null, added); }
        o.progress(++step, total);
        ask('photos/' + id, function (status, json) {
          var data = picture(json);
          if (status === 404) { return fetchNext(); }
          if (status !== 200 || !data) { return cb(reason(status), added); }
          o.photos.put(data, function (err, key) {
            if (err) { return cb(err, added); }
            map[id] = key; added++; save(); fetchNext();
          });
        });
      }
      drop();
    }
    return {
      name: name, get: get, send: send,
      connect: function (n, c) { o.storage.set('laptop.name', host(n)); o.storage.set('laptop.code', String(c).replace(/\s/g, '')); },
      ready: function () { return !!(name() && code()); },
      /* The person removed this photo here: don't copy it again. */
      forget: function (key) { Object.keys(map).forEach(function (id) { if (map[id] === key) { map[id] = 0; } }); save(); },
      sync: function (cb) {
        if (!name() || !code()) { return cb('not-set', 0); }
        if (waiting) { waiting.push(cb); return; }
        waiting = [cb];
        function end(err, n) { var w = waiting; waiting = null; w.forEach(function (f) { f(err, n || 0); }); }
        ask('photos', function (status, json) {
          if (status !== 200 || !json || !(json.photos instanceof Array)) { return end(reason(status)); }
          if (!json.photos.length) { return end('empty'); }
          o.photos.count(function (err, n) {
            if (err) { return end(err); }
            if (!n) { Object.keys(map).forEach(function (id) { if (map[id]) { delete map[id]; } }); }
            copy(json.photos, end);
          });
        });
      }
    };
  }
  return { create: create, host: host, picture: picture };
}());
if (typeof module !== 'undefined') { module.exports = Laptop; }
