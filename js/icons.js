/* Coloured weather icons, drawn for this dashboard. */
var Icons = (function () {
  var CLOUD = '<path fill="#dce8f7" d="M22 66h48a17 17 0 0 0 2-34 25 25 0 0 0-47-5 20 20 0 0 0-3 39z"/>', DARK = CLOUD.replace('#dce8f7', '#a9bad0');
  function drops(xs, len) { return '<path fill="none" stroke="#5db4f0" stroke-width="6" stroke-linecap="round" d="' + xs.map(function (x) { return 'M' + x + ' 76l-' + len / 3 + ' ' + len; }).join('') + '"/>'; }
  function moon(x, y, s) { return '<path fill="#f4dc9a" transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M62 58A32 32 0 0 1 32 12a34 34 0 1 0 42 42 32 32 0 0 1-12 4z"/>'; }
  var SHAPES = {
    clear: '<circle cx="48" cy="48" r="22" fill="#ffb511"/><path fill="none" stroke="#ffb511" stroke-width="7" stroke-linecap="round" d="M48 8v8M48 80v8M8 48h8M80 48h8M20 20l5 5M71 71l5 5M20 76l5-5M71 25l5-5"/>',
    moon: moon(5, 4, 1), partly: '<circle cx="30" cy="28" r="20" fill="#ffb511"/>' + CLOUD, partlynight: moon(0, 0, 0.62) + CLOUD, cloud: '<g transform="translate(18 -8) scale(.8)">' + DARK + '</g>' + CLOUD,
    fog: CLOUD + '<path fill="none" stroke="#a9bad0" stroke-width="6" stroke-linecap="round" d="M14 76h62M24 88h56"/>',
    drizzle: CLOUD + drops([36, 60], 9), rain: DARK + drops([30, 48, 66], 15),
    snow: CLOUD + '<g fill="#fff"><circle cx="28" cy="78" r="5"/><circle cx="48" cy="86" r="5"/><circle cx="68" cy="78" r="5"/></g>',
    storm: DARK + '<path fill="#ffd23f" d="M50 54L34 78h12l-6 18 24-28H50l8-14z"/>'
  };
  return {
    names: Object.keys(SHAPES),
    node: function (name, size) {
      var box = document.createElement('div');
      box.innerHTML = '<svg viewBox="0 0 96 96" width="' + size + '" height="' + size + '">' + SHAPES[name] + '</svg>';
      return box.firstChild;
    }
  };
}());
if (typeof module !== 'undefined') { module.exports = Icons; }
