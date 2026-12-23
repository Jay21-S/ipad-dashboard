/* Puts a fingerprint of the saved files in the offline list. Run after any change: node tests/stamp.js */
var fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '..'), list = path.join(root, 'dashboard.appcache');
function text() { return fs.readFileSync(list, 'utf8').replace(/\r\n/g, '\n'); }
function hash() {
  var h = crypto.createHash('sha256');
  text().split('CACHE:')[1].split('NETWORK:')[0].trim().split('\n').forEach(function (f) {
    var b = fs.readFileSync(path.join(root, f)); h.update(f).update(/\.(png|woff)$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n'));
  });
  return h.digest('hex').slice(0, 12);
}
/* Colour rules for each look, written from the colours in scene.js. */
function themes() {
  var L = require('../js/scene.js').LOOKS;
  return '/* Written by tests/stamp.js from js/scene.js */\n' + Object.keys(L).map(function (n) {
    var t = 'html.' + n;
    return t + ', ' + t + ' body, ' + t + ' .right, ' + t + ' #settings { background-color: ' + L[n].panel + '; }\n' +
      t + ' button, ' + t + ' select, ' + t + ' input, ' + t + ' .file, ' + t + ' .cells > div, ' + t + ' #tiles > div { background-color: ' + L[n].card + '; }\n' +
      t + ' .task, ' + t + ' .more, ' + t + ' #gear { background-color: transparent; }\n' +
      t + ' h1, ' + t + ' .more { color: ' + L[n].accent + '; }\n' + t + ' .play, ' + t + ' .bar i { background-color: ' + L[n].accent + '; }\n' + t + ' .bar, ' + t + ' .cover { background-color: ' + L[n].card + '; }\n' + t + ' .task i { border-color: ' + L[n].accent + '; }\n' + t + ' .task.ticked i { background-color: ' + L[n].accent + '; }\n';
  }).join('');
}
if (require.main === module) { fs.writeFileSync(path.join(root, 'css', 'themes.css'), themes()); fs.writeFileSync(list, text().replace(/# version .*/, '# version ' + hash())); }
module.exports = { hash: hash, themes: themes };
