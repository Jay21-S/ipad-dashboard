/* Connects the logic to the page: drawing, timers, touch and settings. */
(function () {
  var MINUTE = 60000, RETROARCH_READY = false;
  function el(id) { return document.getElementById(id); }
  function now() { return new Date().getTime(); }
  function show(node, on) { if (on) { node.removeAttribute('hidden'); } else { node.setAttribute('hidden', ''); } }
  function text(node, value) { if (node.textContent !== value) { node.textContent = value; } }
  function make(tag, cls, value) { var n = document.createElement(tag); if (cls) { n.className = cls; } if (value) { n.textContent = value; } return n; }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* full: carry on without saving */ } }
  };
  function load(key, fallback) { try { return JSON.parse(store.get(key)) || fallback; } catch (e) { return fallback; } }

  function request(method, url, token, cb) {
    var x = new XMLHttpRequest(), ended = false;
    function end(status) {
      if (ended) { return; }
      ended = true;
      var json = null;
      try { json = JSON.parse(x.responseText); } catch (e) { /* empty or not JSON */ }
      cb(status, json);
    }
    x.open(method, url, true);
    x.timeout = 20000;
    if (token) { x.setRequestHeader('Authorization', 'Bearer ' + token); }
    x.onload = function () { end(x.status); };
    x.onerror = x.ontimeout = x.onabort = function () { end(0); };
    x.send();
  }

  /* ---- Settings ---- */
  var settings = load('settings', {});
  if (!settings.delay) { settings.delay = 5; }
  if (typeof settings.nightStart !== 'number') { settings.nightStart = 23; }
  if (typeof settings.nightEnd !== 'number') { settings.nightEnd = 7; }
  if (settings.night !== 'clock') { settings.night = 'photos'; }
  if (!settings.bg) { settings.bg = 'auto'; }
  function saveSettings() { store.set('settings', JSON.stringify(settings)); }

  /* ---- Weather ---- */
  var weather = load('weather', null), weatherTried = 0, weatherFailed = false, weatherBusy = false;
  function getWeather() {
    if (weatherBusy || Math.abs(now() - weatherTried) < (weatherFailed ? 5 : 30) * MINUTE) { return; }
    weatherBusy = true; weatherTried = now();
    request('GET', Weather.URL, null, function (status, json) {
      weatherBusy = false;
      try {
        if (status !== 200) { throw new Error('no weather'); }
        weather = { at: now(), data: Weather.parse(json) }; weatherFailed = false;
        store.set('weather', JSON.stringify(weather));
      } catch (e) { weatherFailed = true; }
      drawWeather(); drawScene();
    });
  }
  function drawWeather() {
    var box = el('weather-now'), hours = el('hours'), days = el('days'), today = Time.isoDate(new Date()), note = '', at, w, look, name, line, d;
    box.textContent = hours.textContent = days.textContent = '';
    if (!weather) { box.appendChild(make('span', 'note', weatherFailed ? 'Weather is unavailable. Trying again soon.' : 'Getting the weather')); return; }
    w = weather.data; at = new Date(weather.at);
    if (weatherFailed || now() - weather.at > 45 * MINUTE) {
      note = 'Updated ' + (Time.isoDate(at) === today ? '' : Time.shortDay(at) + ' ') + Time.clock(at);
    }
    look = Weather.describe(w.now.code); name = Weather.icon(w.now.code, w.now.day);
    box.appendChild(Icons.node(name, 84));
    box.appendChild(make('span', 'temp', w.now.temp + '°'));
    line = make('div', '', 'Ealing · ' + look.text);
    d = w.days.filter(function (x) { return x.date === today; })[0];
    if (d) { line.appendChild(make('small', '', 'High ' + d.max + '° · Low ' + d.min + '° · Rain ' + d.rain + '%')); }
    if (note) { line.appendChild(make('small', '', note)); }
    box.appendChild(line);
    w.hours.filter(function (h) { return Weather.localTime(h.time).getTime() > now() - 60 * MINUTE; }).slice(0, 24).forEach(function (h) {
      var c = make('div', '', h.time.slice(11, 16)); c.appendChild(make('br')); c.appendChild(Icons.node(Weather.icon(h.code, h.day), 44));
      c.appendChild(make('div', '', h.temp + '°')); c.appendChild(make('small', '', h.rain + '%')); hours.appendChild(c);
    });
    w.days.filter(function (x) { return x.date >= today; }).forEach(function (x) {
      var c = make('div', '', x.date === today ? 'Today' : Time.shortDay(Weather.localTime(x.date))); c.appendChild(make('br')); c.appendChild(Icons.node(Weather.describe(x.code).icon, 64));
      c.appendChild(make('div', '', x.max + '° / ' + x.min + '°')); c.appendChild(make('small', '', x.rain + '%')); days.appendChild(c);
    });
    text(el('weather-note'), note);
  }

  /* ---- Tasks ---- */
  var todoist = Todoist.create({ request: request, storage: store, now: now }), taskError = null, taskLoaded = !!store.get('todoist.loaded'), undoable = [], undoTimer;
  /* Rows on show for each task, and ticked rows still playing their animation. */
  var rows = {}, leaving = {}, TICK_SHOWN = 2500, TICK_FOLD = 300;
  function dueLabel(t) {
    var today = Time.isoDate(new Date()), when, day;
    if (!t.due) { return null; }
    when = /Z$/.test(t.due) ? new Date(t.due) : Weather.localTime(t.due); day = Time.isoDate(when);
    if (day < today) { return { text: 'Overdue from ' + Time.shortDay(when) + ' ' + when.getDate(), late: true }; }
    if (day > today) { return { text: Time.shortDay(when) + ' ' + Time.longDate(when).split(' ').slice(1).join(' '), late: false }; }
    return t.due.length > 10 ? { text: Time.clock(when), late: when.getTime() < now() } : null;
  }
  function drawTasks() {
    /* Rebuilding the list would cut a tick's animation short; the last one to finish draws it. */
    if (Object.keys(leaving).length) { return; }
    rows = {};
    var list = Todoist.order(todoist.visible(), Time.isoDate(new Date())), waiting = todoist.pending(), note = '';
    function fill(box, limit) {
      box.textContent = '';
      list.slice(0, limit).forEach(function (t) {
        var b = make('button', 'task'), r = make('div'), s = make('span'), l = dueLabel(t);
        s.appendChild(make('div', 'words', t.content));
        r.appendChild(make('i')); if (l) { s.appendChild(make('small', l.late ? 'late' : '', l.text)); } r.appendChild(s); b.appendChild(r);
        b.onclick = function () { tickTask(t); }; box.appendChild(b);
        (rows[t.id] = rows[t.id] || []).push(b);
      });
      if (list.length > limit) {
        var m = make('button', 'more', (list.length - limit) + ' more'); m.onclick = function () { goTo('page-tasks'); }; box.appendChild(m);
      }
    }
    if (!todoist.hasToken()) { note = 'Add your Todoist token in settings.'; }
    else if (taskError === 'bad-token') { note = 'Todoist didn’t accept the token. Check it in settings.'; }
    else if (taskError === 'refused') { note = 'Todoist wouldn’t complete that task, so it’s back on the list.'; }
    else if (taskError) { note = 'Can’t reach Todoist.' + (waiting ? ' ' + waiting + (waiting === 1 ? ' tick' : ' ticks') + ' waiting to send.' : ''); }
    else if (!taskLoaded) { note = 'Getting your tasks'; }
    else if (!list.length) { note = 'All done.'; }
    text(el('tasks-note'), note); text(el('tasks-note-full'), note); text(el('token-note'), !todoist.hasToken() ? 'No token saved.' : taskError === 'bad-token' ? note : 'Token saved on this iPad.');
    /* After the note, which takes some of the room: show as many as fit. */
    var short = el('tasks-short'), n = Math.min(7, list.length);
    fill(el('tasks-full'), 500); fill(short, n);
    while (n > 1 && short.scrollHeight > short.clientHeight) { n--; fill(short, n); }
  }
  function sync() {
    function finish(err) {
      if (err === 'busy') { setTimeout(sync, 2000); return; }
      taskError = err === 'no-token' ? null : err;
      if (!err) { taskLoaded = true; store.set('todoist.loaded', '1'); }
      drawTasks();
    }
    todoist.flush(function (err) { if (err) { finish(err); } else { todoist.refresh(finish); } });
  }
  function drawUndo() { var t = undoable[undoable.length - 1]; if (t) { text(el('undo-text'), 'Done: ' + t.content); } show(el('undo'), !!t); }
  function undoTask(t) {
    todoist.undo(t.id); undoable = undoable.filter(function (u) { return u.id !== t.id; });
    clearTimeout(leaving[t.id]); delete leaving[t.id];
    (rows[t.id] || []).forEach(function (b) { b.className = 'task'; b.style.height = ''; });
    drawUndo(); drawTasks();
  }
  /* Tick shows, stays a moment, then the row folds away. */
  function playTick(t) {
    var mine = rows[t.id] || [];
    mine.forEach(function (b) { b.className = 'task ticked'; });
    leaving[t.id] = setTimeout(function () {
      mine.forEach(function (b) { b.style.height = b.offsetHeight + 'px'; b.offsetHeight; b.className = 'task ticked going'; b.style.height = '0px'; });
      leaving[t.id] = setTimeout(function () { delete leaving[t.id]; drawTasks(); }, TICK_FOLD);
    }, TICK_SHOWN);
  }
  function tickTask(t) {
    /* A second tap on a ticked task takes the tick back. */
    if (leaving[t.id]) { undoTask(t); return; }
    todoist.tick(t); playTick(t); undoable.push(t); drawUndo();
    clearTimeout(undoTimer); undoTimer = setTimeout(function () { undoable = []; drawUndo(); }, Todoist.UNDO);
    setTimeout(sync, Todoist.UNDO + 200);
  }
  el('undo-button').onclick = function () { var t = undoable[undoable.length - 1]; if (t) { undoTask(t); } };

  /* ---- Music ---- */
  var MUSIC_SAYS = { waiting: 'Asking the laptop what’s playing', nothing: 'Nothing is playing on the laptop.', away: 'Can’t reach the laptop. Is it on, and on the same Wi-Fi?', 'not-set': 'Enter the laptop’s name and pairing code in settings to control its music here.' };
  var music = Music.create({ now: now, ready: function () { return laptop.ready(); }, get: function (p, cb) { laptop.get(p, cb); }, send: function (p, cb) { laptop.send(p, cb); }, changed: function () { drawMusic(); } });
  function picture(node, src) { if (node.getAttribute('src') !== src) { if (src) { node.src = src; } else { node.removeAttribute('src'); } } show(node, !!src); }
  function drawMusic() {
    var v = music.view(), on = v.status === 'song', play = 'play' + (v.playing ? ' playing' : '');
    show(el('music'), on);
    if (on === el('strip').hasAttribute('hidden')) { show(el('strip'), on); el('page-main').className = 'page main' + (on ? ' with-music' : ''); drawTasks(); }   /* the list has more or less room */
    if (dragging === null) { drawVolume(v.volume, v.muted); }
    text(el('music-note'), on ? '' : MUSIC_SAYS[v.status]);
    if (!on) { return; }
    text(el('music-title'), v.title); text(el('strip-title'), v.title); text(el('music-artist'), v.artist); text(el('strip-artist'), v.artist);
    picture(el('music-art'), v.art); picture(el('strip-art'), v.art);
    el('music-play').className = play; el('strip-play').className = play;
    el('music-play').disabled = el('strip-play').disabled = !v.toggle; el('music-next').disabled = !v.next; el('music-previous').disabled = !v.previous;
    show(el('music-time'), v.length > 0);
    if (v.length > 0) { el('music-bar').style.width = v.position / v.length * 100 + '%'; text(el('music-at'), Music.clock(v.position)); text(el('music-length'), Music.clock(v.length)); }
  }
  /* Volume: drag or tap anywhere along the bar. */
  var dragging = null;
  function drawVolume(n, muted) {
    show(el('volume'), n !== null);
    if (n === null) { return; }
    el('volume').className = muted ? 'muted' : ''; el('volume-bar').style.width = el('volume-knob').style.left = n + '%'; text(el('volume-number'), muted ? 'Muted' : n + '%');
  }
  function drag(x) {
    var r = el('volume-slide').getBoundingClientRect(), n = Math.max(0, Math.min(100, Math.round((x - r.left) / r.width * 100)));
    lastTouch = now();
    if (n !== dragging) { dragging = n; drawVolume(n, false); music.volume(n); }
  }
  function dropVolume() { if (dragging !== null) { dragging = null; drawMusic(); } }
  el('volume-slide').addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); touch = null; drag(e.touches[0].clientX); }, false);
  el('volume-slide').addEventListener('touchmove', function (e) { e.preventDefault(); drag(e.touches[0].clientX); }, false);
  el('volume-slide').addEventListener('touchend', dropVolume, false);
  el('volume-slide').addEventListener('touchcancel', dropVolume, false);
  el('volume-slide').addEventListener('mousedown', function (e) { drag(e.clientX); }, false);
  document.addEventListener('mousemove', function (e) { if (dragging !== null) { drag(e.clientX); } }, false);
  document.addEventListener('mouseup', dropVolume, false);
  el('volume-mute').onclick = function () { music.mute(); };
  el('strip').onclick = function (e) { if (!el('strip-play').contains(e.target)) { goTo('page-music'); } };
  el('music-play').onclick = el('strip-play').onclick = function () { music.press('toggle'); };
  el('music-next').onclick = function () { music.press('next'); };
  el('music-previous').onclick = function () { music.press('previous'); };

  /* ---- Laptop ---- */
  var STATS_SAYS = { waiting: 'Asking the laptop how it’s doing', away: 'Can’t reach the laptop. Is it on, and on the same Wi-Fi?', 'not-set': 'Enter the laptop’s name and pairing code in settings to see how it’s doing here.' };
  var stats = Stats.create({ now: now, ready: function () { return laptop.ready(); }, get: function (p, cb) { laptop.get(p, cb); }, changed: function () { drawStats(); } });
  function drawStats() {
    var v = stats.view(), on = v.status === 'on', box = el('tiles');
    show(box, on); text(el('stats-note'), on ? '' : STATS_SAYS[v.status]);
    if (!on) { return; }
    while (box.children.length > v.tiles.length) { box.removeChild(box.lastChild); }
    v.tiles.forEach(function (t, i) {
      var d = box.children[i], bar;
      if (!d) { d = make('div'); d.appendChild(make('h2')); d.appendChild(make('b')); d.appendChild(make('small')); bar = make('div', 'bar'); bar.appendChild(make('i')); d.appendChild(bar); box.appendChild(d); }
      d.className = t.high ? 'high' : ''; text(d.children[0], t.name); text(d.children[1], t.value); d.children[1].className = t.value.length > 5 ? 'long' : ''; text(d.children[2], t.detail);
      show(d.children[3], t.percent !== null); d.children[3].firstChild.style.width = (t.percent || 0) + '%';
    });
  }

  /* ---- Pages and touch ---- */
  var page = 0, pages, touch = null, lastTouch = now();
  show(el('page-apps'), RETROARCH_READY);
  el('retroarch').onclick = function () { location.href = 'retroarch://'; };
  pages = [].slice.call(document.querySelectorAll('.page:not([hidden])'));
  pages.forEach(function (p, i) { p.style.top = i * 100 + '%'; el('dots').appendChild(make('i')); });
  function go(n) {
    page = n;
    var move = 'translate3d(0,' + -100 * n + '%,0)', s = el('pages').style;
    s.webkitTransform = move; s.transform = move;
    pages.forEach(function (p, i) { el('dots').children[i].className = i === n ? 'on' : ''; });
  }
  function goTo(id) { go(pages.indexOf(el(id))); }
  function scroller(node, dy) {
    while (node && node !== document) {
      if (node.className && /\bscroll\b/.test(node.className)) { return dy < 0 ? node.scrollTop + node.clientHeight < node.scrollHeight - 1 : node.scrollTop > 0; }
      node = node.parentNode;
    }
    return false;
  }
  function settingsOpen() { return !el('settings').hasAttribute('hidden'); }
  document.addEventListener('touchstart', function (e) {
    lastTouch = now();
    var t = e.touches[0]; touch = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: now(), kind: null, awake: mode === 'awake' } : null;
  }, false);
  document.addEventListener('touchmove', function (e) {
    if (!touch) { e.preventDefault(); return; }
    var dy = e.touches[0].clientY - touch.y;
    if (!touch.kind && Math.abs(dy) > 3) { touch.kind = scroller(e.target, dy) ? 'scroll' : 'swipe'; }
    if (touch.kind !== 'scroll') { e.preventDefault(); }
  }, false);
  document.addEventListener('touchend', function (e) {
    lastTouch = now();
    if (touch && touch.kind === 'swipe' && !settingsOpen() && touch.awake) {
      var t = e.changedTouches[0], dy = t.clientY - touch.y;
      if (Math.abs(dy) > Math.abs(t.clientX - touch.x)) { go(Pages.after(page, dy, now() - touch.at, pages.length)); }
    }
    touch = null;
  }, false);
  document.addEventListener('mousedown', function () { lastTouch = now(); }, false);
  document.addEventListener('keydown', function (e) {
    lastTouch = now();
    if (!settingsOpen() && (e.keyCode === 38 || e.keyCode === 40)) { go(Pages.after(page, e.keyCode === 40 ? -100 : 100, 0, pages.length)); }
  }, false);

  /* ---- Screensaver and night ---- */
  var mode = 'awake', hasPhotos = false, photoId = 0, photoAt = 0, photoBusy = false;
  function moveClock() { var s = el('idle-clock').style; s.left = 5 + Math.random() * 45 + '%'; s.top = 6 + Math.random() * 68 + '%'; }
  function nextPhoto() {
    var img = el('idle-photo');
    if (photoBusy) { return; }
    photoBusy = true; photoAt = now(); img.className = img.className.replace(' show', '');
    setTimeout(function () {
      Photos.next(photoId, function (err, p) {
        photoBusy = false;
        if (err || mode !== 'photos') { return; }
        if (!p) { hasPhotos = false; return; }
        moveClock();
        /* Only one photo: Safari 9 may not report loading the same picture again. */
        if (p.id === photoId && img.getAttribute('src')) { img.className += ' show'; return; }
        photoId = p.id;
        img.onload = function () {
          var tall = img.naturalHeight > img.naturalWidth;
          img.className = (tall !== window.innerHeight > window.innerWidth ? 'whole' : 'full') + ' show';
        };
        img.src = p.data;
      });
    }, 600);
  }
  function setMode(m) {
    if (m === mode) { return; }
    mode = m; show(el('idle'), m !== 'awake'); el('idle').className = m;
    if (m === 'awake') { el('idle-photo').removeAttribute('src'); el('idle-photo').className = ''; getWeather(); sync(); }
    else { show(el('settings'), false); if (document.activeElement) { document.activeElement.blur(); } moveClock(); if (m === 'photos') { nextPhoto(); } }
  }
  function wake(e) { e.preventDefault(); lastTouch = now(); setMode('awake'); }
  el('idle').addEventListener('touchend', wake, false);
  el('idle').addEventListener('click', wake, false);

  /* ---- Background ---- */
  var sceneKey = '';
  function drawScene() {
    var d = new Date(), m = d.getHours() * 60 + d.getMinutes(), today = Time.isoDate(d), box = el('scene'), w = box.clientWidth, h = box.clientHeight;
    var day = weather && weather.data.days.filter(function (x) { return x.date === today; })[0], rise = day && day.rise || 420, set = day && day.set || 1140;
    var part = Scene.part(m, rise, set), kind = weather ? Weather.describe(weather.data.now.code).icon : 'partly';
    var progress = part === 'night' ? ((m - set + 1440) % 1440) / (1440 - set + rise) : Math.max(0, Math.min(1, (m - rise) / (set - rise)));
    var key = [part, kind, Math.round(progress * 60), w, h].join();
    if (!w || key === sceneKey) { return; }
    sceneKey = key; box.innerHTML = Scene.draw(w, h, part, kind, progress);
    document.documentElement.className = Scene.look(part, kind);
  }
  function drawBackground() {
    var b = el('background');
    drawScene();
    if (settings.bg !== 'photo') { b.style.backgroundImage = ''; b.className = ''; return; }
    if (b.className === 'photo') { return; }
    Photos.next((settings.bgId || 1) - 1, function (err, p) {
      if (err || !p || settings.bg !== 'photo') { return; }
      b.className = 'photo'; b.style.backgroundImage = 'url(' + p.data + ')';
    });
  }
  window.addEventListener('resize', function () { drawScene(); drawTasks(); }, false);

  /* ---- Settings panel ---- */
  var viewId = 0;
  function photoNote(extra) {
    Photos.count(function (err, n) {
      hasPhotos = !err && n > 0; store.set('photos.kind', Photos.kind() || 'none');
      text(el('photo-note'), (extra ? extra + ' ' : '') + (err ? 'Photo storage isn’t available.' : n + ' of ' + Photos.MAX + ' photos, kept only on this iPad.'));
    });
  }
  function viewPhoto(after, then) {
    Photos.next(after, function (err, p) {
      var v = el('photo-view'); viewId = p ? p.id : 0; show(v, !!p); if (p) { v.src = p.data; } else { v.removeAttribute('src'); }
      if (then) { then(); }
    });
  }
  var laptop = Laptop.create({ request: request, storage: store, photos: Photos, later: function (f) { setTimeout(f, 2000); }, progress: function (n, all) { if (laptopAsked) { text(el('laptop-note'), 'Copying photo ' + n + ' of ' + all); } } }), laptopAt = 0, laptopAsked = false;
  var LAPTOP_SAYS = { away: 'Can’t reach the laptop. Is it on, and on the same Wi-Fi?', 'bad-code': 'The laptop didn’t accept that pairing code.', folder: 'The laptop can’t open its picture folder.',
    empty: 'The laptop’s picture folder is empty.', full: 'The photo limit is reached.', storage: 'The iPad couldn’t save the photos.', 'not-set': 'Enter the laptop’s name and pairing code.' };
  function getLaptopPhotos(asked) {
    laptopAt = now();
    if (asked) { laptopAsked = true; text(el('laptop-note'), 'Asking the laptop for photos'); }
    laptop.sync(function (err, n) {
      if (asked) { laptopAsked = false; }
      if (err === 'away') { laptopAt = now() - 55 * MINUTE; }   /* try again in five minutes */
      if (asked || n) { text(el('laptop-note'), (n ? n + (n === 1 ? ' photo' : ' photos') + ' copied. ' : '') + (err ? LAPTOP_SAYS[err] : n ? '' : 'Your photos are up to date.')); }
      if (n || !err) { photoNote(); if (asked) { viewPhoto(viewId ? viewId - 1 : 0); } }
    });
  }
  el('laptop-get').onclick = function () {
    var n = el('laptop-name').value, c = el('laptop-code').value;
    if (n || c) { laptop.connect(n || laptop.name(), c || store.get('laptop.code') || ''); }
    el('laptop-code').value = ''; el('laptop-name').blur(); el('laptop-code').blur(); el('laptop-name').value = laptop.name(); getLaptopPhotos(true);
  };
  el('laptop-name').value = laptop.name();
  function useView() { settings.bgId = viewId; saveSettings(); el('background').className = ''; drawBackground(); }
  el('gear').onclick = function () { show(el('settings'), true); photoNote(); viewPhoto((settings.bgId || 1) - 1); drawTasks(); };
  el('settings-done').onclick = function () { el('token').value = ''; el('token').blur(); show(el('settings'), false); el('photo-view').removeAttribute('src'); };
  el('token-save').onclick = function () {
    var v = el('token').value.replace(/\s/g, ''); el('token').value = ''; el('token').blur();
    if (v) { todoist.setToken(v); taskError = null; drawTasks(); sync(); }
  };
  el('token-remove').onclick = function () { todoist.setToken(''); taskLoaded = false; store.set('todoist.loaded', ''); taskError = null; drawTasks(); };
  el('photo-next').onclick = function () { viewPhoto(viewId, function () { if (settings.bg === 'photo') { useView(); } }); };
  el('photo-remove').onclick = function () { if (viewId) { var id = viewId; Photos.remove(id, function () { laptop.forget(id); photoNote(); viewPhoto(id); if (settings.bgId === id) { el('background').className = ''; drawBackground(); } }); } };
  el('photo-add').onchange = function () {
    var files = [].slice.call(this.files), total = files.length, bad = 0, done = 0;
    (function step(err) {
      lastTouch = now();
      if (err === 'full' || err === 'storage') { photoNote(err === 'full' ? 'The limit is reached.' : 'The iPad couldn’t save more photos.'); viewPhoto(0); return; }
      if (err) { bad++; }
      if (!files.length) { el('photo-add').value = ''; photoNote(bad ? bad + ' couldn’t be read.' : 'Added.'); viewPhoto(viewId ? viewId - 1 : 0); return; }
      text(el('photo-note'), 'Adding ' + (++done) + ' of ' + total); Photos.add(files.shift(), step);
    }(null));
  };
  function choice(id, key, isNumber) {
    var s = el(id); s.value = String(settings[key]);
    s.onchange = function () { settings[key] = isNumber ? +s.value : s.value; saveSettings(); if (key === 'bg') { if (viewId) { useView(); } else { drawBackground(); } } };
  }
  (function () {
    var h, o; for (h = 0; h < 24; h++) { o = make('option', '', (h < 10 ? '0' : '') + h + ':00'); o.value = h; el('night-start').appendChild(o); el('night-end').appendChild(o.cloneNode(true)); }
  }());
  choice('bg', 'bg'); choice('delay', 'delay', true); choice('night', 'night'); choice('night-start', 'nightStart', true); choice('night-end', 'nightEnd', true);

  /* ---- Heartbeat ---- */
  /* The keyboard slides the whole page up, and iOS 9 can leave it there. */
  function typing() { var a = document.activeElement; return !!a && /^(INPUT|SELECT)$/.test(a.tagName); }
  function settle() { if (!typing() && (window.pageYOffset || document.body.scrollTop || document.documentElement.scrollTop)) { window.scrollTo(0, 0); document.body.scrollTop = 0; } }
  document.addEventListener('blur', function () { setTimeout(settle, 60); setTimeout(settle, 400); }, true);
  var minute = '', opened = now(), synced = 0, updated = now(), newVersion = false, cache = window.applicationCache;
  if (cache) { cache.addEventListener('updateready', function () { newVersion = true; }, false); }
  function beat() {
    var d = new Date(), t = d.getTime(), idle = Math.abs(t - lastTouch), clock = Time.clock(d);
    if (settingsOpen() && idle < 10 * MINUTE) { idle = 0; }
    setMode(Pages.mode(idle, settings.delay * MINUTE, Time.isNight(d, settings.nightStart, settings.nightEnd), hasPhotos, settings.night === 'photos'));
    if (clock !== minute) {
      minute = clock; text(el('clock'), clock); text(el('idle-clock'), clock); text(el('date'), Time.longDate(d));
      drawBackground(); drawWeather(); drawTasks(); if (mode === 'night') { moveClock(); }
    }
    if (idle > 3 * MINUTE && page !== 0) { go(0); }
    if (mode === 'photos' && Math.abs(t - photoAt) >= 30000) { nextPhoto(); }
    getWeather();
    if (mode === 'awake' && pages[page] === el('page-laptop')) { if (stats.due()) { stats.poll(); } drawStats(); }
    if (mode === 'awake') { if (music.due()) { music.poll(); } drawMusic(); }
    if (laptop.ready() && Math.abs(t - laptopAt) >= 60 * MINUTE) { getLaptopPhotos(false); }
    if (Math.abs(t - synced) >= MINUTE && (mode === 'awake' || todoist.pending())) { synced = t; sync(); }
    if (cache && Math.abs(t - updated) >= 60 * MINUTE) { updated = t; try { cache.update(); } catch (e) { /* not cached yet */ } }
    settle();
    /* A new version loads at once just after opening; later it waits until nobody is using the iPad. */
    if (newVersion && !settingsOpen() && !typing() && (idle > 3 * MINUTE || (idle >= 3000 && Math.abs(t - opened) < 2 * MINUTE))) { newVersion = false; location.reload(); }
  }
  go(0); photoNote(); beat(); setInterval(beat, 1000);
}());
