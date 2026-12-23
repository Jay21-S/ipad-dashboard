var test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
function read(f) { return fs.readFileSync(path.join(root, f), 'utf8'); }
test('every file the page uses is saved for offline use, and exists', function () {
  var used = [], m, re = /(?:src|href)="([^"]+)"/g, html = read('index.html');
  while ((m = re.exec(html))) { used.push(m[1]); }
  var parts = read('dashboard.appcache').split('NETWORK:'), saved = parts[0].split('CACHE:')[1].trim().split(/\r?\n/);
  assert.ok(used.length >= 8);
  read('css/style.css').replace(/url\(\.\.\/([^)]+)\)/g, function (all, f) { used.push(f); });
  used.concat('index.html').forEach(function (f) { assert.ok(saved.indexOf(f) >= 0, f + ' missing'); });
  saved.forEach(function (f) { assert.ok(fs.existsSync(path.join(root, f)), f); });
  assert.equal(parts[1].trim(), '*');
});
test('the version changes with the files, so the iPad picks up updates', function () {
  assert.ok(read('dashboard.appcache').indexOf('# version ' + require('./stamp.js').hash()) >= 0, 'run: node tests/stamp.js');
});
test('theme colours are fixed rules that match the scene, as Safari 9 only half-updates CSS variables', function () {
  assert.equal(read('css/themes.css').replace(/\r\n/g, '\n'), require('./stamp.js').themes());
  assert.doesNotMatch(read('css/style.css'), /var\(/); assert.doesNotMatch(read('js/app.js'), /setProperty/);
});
test('scripts avoid syntax iOS 9 cannot read', function () {
  fs.readdirSync(path.join(root, 'js')).forEach(function (f) { assert.doesNotMatch(read('js/' + f), /\b(let|const)\s|=>|`|\bfetch\(/, f); });
});
