/* The living landscape: sky, sun or moon, weather and hills, drawn as flat SVG shapes. */
var Scene = (function () {
  var LOOKS = {
    night: { sky: ['#0b1026', '#121a38', '#1a2448', '#24305a'], hills: ['#2a3a63', '#1b2847', '#0c1530'], orb: '#f4e9cf', panel: '#10162f', card: '#1d274b', accent: '#f6c177' },
    dawn: { sky: ['#34406f', '#4a4a7e', '#69507c', '#8a5a78'], hills: ['#5f5488', '#434070', '#20254a'], orb: '#ffd9a0', panel: '#1f244a', card: '#323763', accent: '#ffc08f' },
    day: { sky: ['#164a78', '#1c5786', '#246492', '#2b6f9d'], hills: ['#3f8a70', '#2b6655', '#123a35'], orb: '#ffc94d', panel: '#112f47', card: '#1b4666', accent: '#ffd27a' },
    dusk: { sky: ['#2b2450', '#3d2a62', '#5c3270', '#96446f'], hills: ['#6b3568', '#43295e', '#1d1838'], orb: '#f6c177', panel: '#1f1a3d', card: '#372a5c', accent: '#f6a88c' },
    grey: { sky: ['#34465a', '#3c4f64', '#45596f', '#4d637a'], hills: ['#4d6b6e', '#365251', '#1a3034'], orb: '#ffc94d', panel: '#1c2b39', card: '#2e4356', accent: '#ffd27a' }
  };
  var STARS = [[6, 50], [17, 95], [31, 30], [44, 75], [58, 32], [72, 90], [88, 45], [94, 105]], LOW = [[12, 5], [27, 48], [41, 12], [66, 35], [79, 0], [91, 55], [52, 65]];
  function hidden(kind) { return kind !== 'clear' && kind !== 'partly'; }
  function look(part, kind) { return part === 'day' && hidden(kind) ? 'grey' : part; }
  function colours(part, kind) {
    var c = LOOKS[look(part, kind)];
    return kind === 'snow' ? { sky: c.sky, hills: part === 'day' ? ['#b9c9d6', '#8fa6b8', c.hills[2]] : ['#8791b5', '#626d94', c.hills[2]], orb: c.orb, panel: c.panel, card: c.card, accent: c.accent } : c;
  }
  /* All times in minutes since midnight. */
  function part(now, rise, set) {
    if (now < rise - 40 || now >= set + 40) { return 'night'; }
    return now < rise + 60 ? 'dawn' : now >= set - 60 ? 'dusk' : 'day';
  }
  function orb(w, h, p, progress) {
    var r = p === 'day' ? 40 : p === 'night' ? 30 : 58, high = Math.sin(Math.PI * progress), low = h - (h > 700 ? 185 : 170), top = h > 700 ? 420 : 340;
    return { x: 80 + (w - 160) * progress, y: Math.max(top, low - (low - top) * high), r: h > 700 ? r : Math.min(r, 42) };
  }
  function hill(w, h, y, swell, from, fill) {
    return '<path fill="' + fill + '" d="M' + from + ' ' + y + 'q' + w * 0.2 + ' ' + -swell * 2 + ' ' + w * 0.42 + ' 0t' + w * 0.42 + ' 0t' + w * 0.42 + ' 0V' + h + 'H' + from + 'z"/>';
  }
  function cloud(x, y, s, o) {
    return '<path fill="#fff" fill-opacity="' + o + '" transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M22 66h48a17 17 0 0 0 2-34 25 25 0 0 0-47-5 20 20 0 0 0-3 39z"/>';
  }
  function draw(w, h, p, kind, progress) {
    var c = colours(p, kind), o = orb(w, h, p, progress), s = '', i, x, y, tall = h > 700, base = h - (tall ? 215 : 180), up = tall ? 1 : 0.65;
    s += '<rect width="' + w + '" height="' + h + '" fill="' + c.sky[0] + '"/>';
    [[1, 440], [2, 310], [3, 190]].forEach(function (b) { s += '<circle cx="' + o.x + '" cy="' + o.y + '" r="' + b[1] + '" fill="' + c.sky[b[0]] + '"/>'; });
    if (p === 'night' && !hidden(kind)) {
      STARS.concat(LOW.map(function (t) { return [t[0], (tall ? 365 : 290) + t[1] * up]; })).forEach(function (t, n) { s += '<circle cx="' + t[0] * w / 100 + '" cy="' + t[1] + '" r="' + (n % 3 ? 1.6 : 2.4) + '" fill="#fff4e6"/>'; });
    }
    if (!hidden(kind)) {
      s += '<circle class="orb" cx="' + o.x + '" cy="' + o.y + '" r="' + o.r + '" fill="' + c.orb + '"/>';
      if (p === 'night') { s += '<circle cx="' + (o.x + 13) + '" cy="' + (o.y - 8) + '" r="25" fill="' + c.sky[3] + '"/>'; }
    }
    if (kind === 'partly') { s += cloud(w * 0.14, base - 105 * up, 1.3 * up, 0.28) + cloud(w * 0.7, base - 135 * up, up, 0.22); }
    else if (kind !== 'clear' && kind !== 'fog') { s += cloud(w * 0.08, base - 130 * up, 1.7 * up, 0.24) + cloud(w * 0.4, base - 150 * up, 2 * up, 0.2) + cloud(w * 0.74, base - 125 * up, 1.6 * up, 0.26); }
    s += hill(w, h, base + 20, 45, -w * 0.05, c.hills[0]) + hill(w, h, base + 60, -38, -w * 0.12, c.hills[1]);
    if (kind === 'rain' || kind === 'drizzle' || kind === 'storm') {
      s += '<path fill="none" stroke="#a9d4f5" stroke-opacity=".6" stroke-linecap="round" stroke-width="' + (kind === 'drizzle' ? 2 : 3.5) + '" d="';
      for (i = 0; i < (kind === 'drizzle' ? 26 : 44); i++) { x = Math.round((i * 97) % w); y = Math.round(base - 25 + (i * 53) % 110); s += 'M' + x + ' ' + y + 'l-6 ' + (kind === 'drizzle' ? 11 : 20); }
      s += '"/>';
    }
    if (kind === 'storm') { s += '<path fill="#ffd23f" d="M' + w * 0.52 + ' ' + (base - 30) + 'l-28 52h20l-12 44 42-60h-22l14-36z"/>'; }
    if (kind === 'snow') { for (i = 0; i < 36; i++) { s += '<circle cx="' + (i * 97) % w + '" cy="' + (base - 60 + (i * 53) % 150) + '" r="' + (i % 3 ? 2.5 : 4) + '" fill="#fff"/>'; } }
    if (kind === 'fog') { for (i = 0; i < 4; i++) { s += '<rect x="' + (i % 2 ? w * 0.12 : -20) + '" y="' + (base - 70 + i * 40) + '" width="' + w * 0.9 + '" height="20" rx="10" fill="#fff" fill-opacity=".2"/>'; } }
    s += hill(w, h, h - 118, 22, -w * 0.18, c.hills[2]);
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + s + '</svg>';
  }
  return { TEXT: '#fff4e6', SOFT: '#d9d3ea', LATE: '#ffb3a3', LOOKS: LOOKS, look: look, part: part, colours: colours, orb: orb, draw: draw };
}());
if (typeof module !== 'undefined') { module.exports = Scene; }
