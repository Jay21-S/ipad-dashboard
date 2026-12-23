/* What the laptop is playing, and the buttons. get and send are cb(status, json); status 0 = no answer. */
var Music = (function () {
  function clock(s) {
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60);
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }
  function create(o) {
    var song = null, got = 0, known = false, misses = 0, asking = false, asked = -1e9, turn = 0, sending = false, art = { id: '', data: '' }, wanted = '', last = null, holding = false;
    var sound = null, heard = null, setting = false, next = '', soundTurn = 0;   /* shown volume, last one the laptop confirmed */
    function fetchArt() {
      var id = song && song.art || '';
      if (id === art.id || (id && id === wanted)) { return; }
      art = { id: '', data: '' }; wanted = id;
      if (!id) { return; }
      o.get('music/art/' + id, function (status, json) {
        if (wanted !== id) { return; }
        wanted = '';
        if (status === 200 && json && String(json.data).indexOf('data:image/jpeg;base64,') === 0) { art = { id: id, data: json.data }; o.changed(); }
      });
    }
    /* On pause, YouTube Music can report another track's time for a while: same song, but suddenly a
       different length. Keep counting from our own time until the right length is back. */
    function trust(json) {
      var odd = json.active && song && last && last.title === json.title && last.artist === json.artist && Math.abs(json.length - song.length) > 1;
      holding = !!odd && (holding || last.playing !== json.playing);
      last = { title: json.title, artist: json.artist, playing: json.playing };
      if (holding) { json.position = position(); json.length = song.length; }
    }
    function take(json) { trust(json); song = json.active ? json : null; got = o.now(); known = true; misses = 0; fetchArt(); o.changed(); }
    function hear(json, mine) {
      if (setting || mine !== soundTurn) { return; }
      sound = heard = typeof json.volume === 'number' ? { volume: json.volume, muted: !!json.muted } : null;
    }
    /* One change at a time; while a finger drags, only the newest value waits. */
    function setSound(path, volume, muted) {
      sound = { volume: volume, muted: muted }; soundTurn++; o.changed();
      if (setting) { next = path; return; }
      setting = true;
      o.send('music/' + path, function (code, json) {
        var more = next, ok = code === 200 && json && typeof json.volume === 'number'; setting = false; next = '';
        if (ok) { heard = { volume: json.volume, muted: !!json.muted }; }
        if (more) { setSound(more, sound.volume, sound.muted); return; }
        sound = heard; o.changed();
      });
    }
    function position() { return song ? Math.min(song.length, song.position + (song.playing ? Math.max(0, (o.now() - got) / 1000) : 0)) : 0; }
    function status() { return !o.ready() ? 'not-set' : misses > 1 || (misses && !known) ? 'away' : !known ? 'waiting' : song ? 'song' : 'nothing'; }
    return {
      due: function () { return o.ready() && !asking && !sending && Math.abs(o.now() - asked) >= (misses > 1 ? 20000 : 3000); },
      poll: function () {
        if (!o.ready() || asking || sending) { return; }
        var mine = turn, sounds = soundTurn; asking = true; asked = o.now();
        o.get('music', function (code, json) {
          asking = false; asked = o.now();
          if (code === 200 && json && !json.error) { hear(json, sounds); }
          if (mine !== turn) { return; }   /* a button was pressed since: this answer is old */
          if (code === 200 && json && !json.error) { take(json); } else { misses++; o.changed(); }
        });
      },
      volume: function (n) { if (sound) { n = Math.max(0, Math.min(100, Math.round(n))); setSound('volume/' + n, n, false); } },
      mute: function () { if (sound) { setSound(sound.muted ? 'unmute' : 'mute', sound.volume, !sound.muted); } },
      press: function (what) {
        if (!song || sending || !song[what]) { return; }
        var before = song, was = got, sounds = soundTurn, name = what === 'toggle' ? (song.playing ? 'pause' : 'play') : what, k, now = {};
        turn++; sending = true;
        if (what === 'toggle') { for (k in song) { now[k] = song[k]; } now.position = position(); now.playing = !song.playing; song = now; got = o.now(); }
        o.changed();
        o.send('music/' + name, function (code, json) {
          sending = false; asked = o.now() - 2000;   /* look again in a second: a new song's details arrive late */
          if (code === 200 && json && !json.error) { hear(json, sounds); take(json); } else { song = before; got = was; misses++; o.changed(); }
        });
      },
      view: function () {
        var s = song || {}, there = o.ready() && known && misses < 2 && sound;
        return { volume: there ? sound.volume : null, muted: !!(there && sound.muted), status: status(), title: s.title || 'Untitled', artist: s.artist || s.album || '', playing: !!s.playing, position: position(), length: s.length || 0,
          next: !!s.next, previous: !!s.previous, toggle: !!s.toggle, art: song && art.id && art.id === song.art ? art.data : '', sending: sending };
      }
    };
  }
  return { create: create, clock: clock };
}());
if (typeof module !== 'undefined') { module.exports = Music; }
