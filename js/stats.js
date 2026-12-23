/* How busy the laptop is. get is cb(status, json); status 0 = no answer. */
var Stats = (function () {
  var GB = 1073741824;
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function time(s) {
    var m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
    return d > 9 ? d + ' days' : d ? plural(d, 'day') + ' ' + h % 24 + ' h' : h ? h + ' h ' + m % 60 + ' min' : m + ' min';
  }
  function speed(b) { return b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB/s' : Math.round(b / 1000) + ' KB/s'; }
  function busy(n) { return n >= 90 ? 'Very busy' : n >= 50 ? 'Busy' : n >= 15 ? 'Working' : 'Quiet'; }
  function tiles(r) {
    var list = [], b = r.battery, p;
    function add(name, value, detail, percent, high) { list.push({ name: name, value: value, detail: detail, percent: percent, high: !!high }); }
    if (r.cpu !== null) { add('Processor', r.cpu + '%', busy(r.cpu), r.cpu, r.cpu >= 90); }
    p = Math.round(r.memory.used / r.memory.total * 100); add('Memory', p + '%', (r.memory.used / GB).toFixed(1) + ' of ' + (r.memory.total / GB).toFixed(1) + ' GB', p, p >= 90);
    if (r.gpu !== null) { add('Graphics', r.gpu + '%', busy(r.gpu), r.gpu, r.gpu >= 90); }
    p = Math.round(r.disk.used / r.disk.total * 100); add('Storage', p + '%', Math.round((r.disk.total - r.disk.used) / GB) + ' GB free', p, p >= 90);
    if (b) {
      p = !b.plugged && b.percent <= 20;
      add('Battery', b.percent + '%', b.charging ? 'Charging' : b.plugged ? 'Plugged in' : (p ? 'Low' : 'On battery') + (b.minutes ? ', about ' + time(b.minutes * 60) + ' left' : ''), b.percent, p);
    }
    if (r.temperature !== null) { add('Temperature', r.temperature + '°', r.temperature >= 90 ? 'Very hot' : r.temperature >= 75 ? 'Warm' : 'Normal', null, r.temperature >= 90); }
    add('Network', speed(r.down), 'Sending ' + speed(r.up), null); add('On for', time(r.uptime), 'Since it was last started', null);
    return list;
  }
  function create(o) {
    var last = null, got = 0, misses = 0, asking = false, asked = -1e9;
    return {
      due: function () { return o.ready() && !asking && Math.abs(o.now() - asked) >= (misses > 1 ? 20000 : 3000); },
      poll: function () {
        if (!o.ready() || asking) { return; }
        asking = true; asked = o.now();
        o.get('stats', function (code, json) {
          asking = false; asked = o.now();
          if (code === 200 && json && json.memory && json.disk) { last = tiles(json); got = o.now(); misses = 0; } else { misses++; }
          o.changed();
        });
      },
      view: function () {
        var fresh = last && Math.abs(o.now() - got) < 60000;
        return { status: !o.ready() ? 'not-set' : misses > 1 || (misses && !fresh) ? 'away' : fresh ? 'on' : 'waiting', tiles: last || [] };
      }
    };
  }
  return { create: create, tiles: tiles, time: time };
}());
if (typeof module !== 'undefined') { module.exports = Stats; }
