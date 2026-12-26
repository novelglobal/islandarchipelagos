/* NOTICINGS (/noticings): a place for what is noticed away from a printer. A photo or a note at the top; under it everything kept, newest first,
   by collection. Tap one to look at it whole, swipe to the next, and send it on: to the RESEARCH BOARD, into DESIGN PRINT, or into the PORTFOLIO.
   Kept on this phone in IndexedDB (novelglobal-notice), so it works with no signal. Its words are in admin (WORDS > NOTICINGS) */
(function () {
  'use strict';
  var D = document, $ = function (s) { return D.querySelector(s); };
  var get = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  var put = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var SAY = {}, say = function (t) { return SAY[t] || t; };
  var ALL = [], COL = get('da.notice.col', ''), AT = -1;
  /* the store */
  var db = null;
  function open() { return new Promise(function (res) { if (db) return res(db); try { var q = indexedDB.open('novelglobal-notice', 1); q.onupgradeneeded = function () { q.result.createObjectStore('n', { keyPath: 'id' }); };
    q.onsuccess = function () { db = q.result; res(db); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
  function load() { return open().then(function (d) { return new Promise(function (res) { if (!d) return res([]); var all = [], c = d.transaction('n').objectStore('n').openCursor();
    c.onsuccess = function () { var k = c.result; if (k) { all.push(k.value); k.continue(); } else res(all.sort(function (a, b) { return b.at - a.at; })); }; c.onerror = function () { res([]); }; }); }); }
  function keep(it) { ALL.unshift(it); draw(); return open().then(function (d) { return new Promise(function (res) { if (!d) return res(true); try { var tx = d.transaction('n', 'readwrite'); tx.oncomplete = function () { res(true); }; tx.onabort = tx.onerror = function () { res(false); }; tx.objectStore('n').put(it); } catch (e) { res(false); } }); }); }
  /* the phone has no room: said where it was added, for a moment */
  function full(b) { if (b.dataset.full) return; b.dataset.full = say('FULL'); setTimeout(function () { delete b.dataset.full; }, 4000); }
  function drop(id) { ALL = ALL.filter(function (x) { return x.id !== id; }); draw(); open().then(function (d) { if (d) try { d.transaction('n', 'readwrite').objectStore('n').delete(id); } catch (e) { /* fine */ } }); }
  var nid = function () { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };
  var day = function (t) { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  /* a photo made small enough to keep many: its long side to a width, as JPEG */
  function shrink(im, n, q) { var s = Math.min(1, n / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height)), c = D.createElement('canvas'); c.width = Math.round((im.naturalWidth || im.width) * s); c.height = Math.round((im.naturalHeight || im.height) * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q || 0.82); }
  var img = function (src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; }); };
  /* a note as a picture, for the places that take pictures: the words in the mono on white, the day under them */
  function noteImg(it) { var W = 800, c = D.createElement('canvas'), g = c.getContext('2d'), f = 34, lh = 48, cols = 34, lines = [];
    String(it.t || '').split('\n').forEach(function (p) { var cur = ''; p.split(' ').forEach(function (w) { if ((cur + ' ' + w).trim().length > cols) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); lines.push(cur); });
    c.width = W; c.height = 80 + lines.length * lh + 70; g.fillStyle = '#fff'; g.fillRect(0, 0, W, c.height); g.fillStyle = '#000'; g.textBaseline = 'top'; g.font = '500 ' + f + 'px Plex, monospace';
    lines.forEach(function (l, i) { g.fillText(l, 48, 48 + i * lh); }); g.font = '500 22px Plex, monospace'; g.fillText(day(it.at).toUpperCase() + (it.c ? '  ·  ' + it.c : ''), 48, 60 + lines.length * lh); return c.toDataURL('image/jpeg', 0.9); }
  var asImg = function (it, n) { return it.k === 'pic' ? img(it.src).then(function (im) { return im ? shrink(im, n, 0.82) : it.src; }) : Promise.resolve(noteImg(it)); };
  /* the list: the collections as small words, then everything in the one chosen, newest first */
  function seen() { return ALL.filter(function (x) { return !COL || x.c === COL; }); }
  function draw() {
    var cols = []; ALL.forEach(function (x) { if (x.c && cols.indexOf(x.c) < 0) cols.push(x.c); }); if (COL && cols.indexOf(COL) < 0) cols.unshift(COL);
    $('#cols').innerHTML = '<button data-c="" aria-pressed="' + !COL + '">' + esc(say('ALL')) + '</button>' + cols.map(function (c) { return '<button data-c="' + esc(c) + '" aria-pressed="' + (c === COL) + '">' + esc(c) + '</button>'; }).join('') + '<button data-c="+" aria-label="A new collection">+</button>';
    $('#list').innerHTML = seen().map(function (x, i) { return '<li><button class="it ' + x.k + '" data-i="' + i + '">' + (x.k === 'pic' ? '<img src="' + x.src + '" alt="" loading="lazy">' + (x.t ? '<p class="cap">' + esc(x.t) + '</p>' : '') : '<p>' + esc(x.t) + '</p>') + '<small>' + esc(day(x.at).toUpperCase()) + (x.c && !COL ? ' · ' + esc(x.c) : '') + '</small></button></li>'; }).join('');
  }
  /* one looked at whole: swipe or the arrow keys for the next; under it where it can go */
  var ED = false;
  function look(i) { var L = seen(); if (i < 0 || i >= L.length) return; AT = i; ED = false; var x = L[i], v = $('#view');
    v.querySelector('.st').innerHTML = x.k === 'pic' ? '<figure><img src="' + x.src + '" alt="">' + (x.t ? '<figcaption>' + esc(x.t) + '</figcaption>' : '') + '</figure>' : '<p>' + esc(x.t) + '</p>';
    v.querySelector('.dt').textContent = day(x.at).toUpperCase() + (x.c ? ' · ' + x.c : '') + '   ' + (i + 1) + '/' + L.length;
    [].forEach.call(v.querySelectorAll('[data-go]'), function (b) { b.textContent = say(b.dataset.w); b.disabled = false; }); v.hidden = false; }
  /* words being changed are kept whatever comes next: SAVE, closed, sent on, or the page put away (a note is never left with none) */
  function edited() { var ta = $('#view .st textarea'), x = seen()[AT]; if (!ED || !ta || !x) return; var v = ta.value.trim().slice(0, 2000); if (v === (x.t || '') || (x.k === 'txt' && !v)) return; x.t = v; draw();
    /* the page may go before the store has it: the new words wait beside it until it has */
    put('da.notice.edit', { id: x.id, t: v }); store(x); }
  function store(x) { open().then(function (d) { if (d) try { var t = d.transaction('n', 'readwrite'); t.objectStore('n').put(x); t.oncomplete = function () { var e = get('da.notice.edit', null); if (e && e.id === x.id && e.t === x.t) put('da.notice.edit', null); }; } catch (e) { /* this visit */ } }); }
  function shut() { edited(); ED = false; $('#view').hidden = true; AT = -1; }
  $('#list').addEventListener('click', function (e) { var b = e.target.closest('.it'); if (b) look(+b.dataset.i); });
  $('#view .x').addEventListener('click', shut);
  addEventListener('keydown', function (e) { if ($('#view').hidden || ED) return; if (e.key === 'Escape') shut(); if (e.key === 'ArrowRight') look(AT + 1); if (e.key === 'ArrowLeft') look(AT - 1); });
  (function () { var x0 = null, st = $('#view .st'); st.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
    st.addEventListener('pointerup', function (e) { if (x0 == null || ED) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) look(AT + (dx < 0 ? 1 : -1)); }); })();
  /* sent on: the research board takes a picture or a note; design print and the portfolio take a picture */
  $('#view .go').addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (!b) return; var x = seen()[AT]; if (!x) return; var to = b.dataset.go; if (to !== 'ed' && to !== 'del') edited();
    if (to === 'del') { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('DELETE') + '?'; return; } b.dataset.sure = ''; drop(x.id); var n = seen().length; if (!n) shut(); else look(Math.min(AT, n - 1)); return; }
    /* EDIT: the words in place (a note's, or a photo's own line under it); pressed again, kept */
    if (to === 'ed') { var st = $('#view .st');
      if (!ED) { ED = true; st.innerHTML = (x.k === 'pic' ? '<figure><img src="' + x.src + '" alt="" style="max-height:30vh"></figure>' : '') + '<textarea maxlength="2000" aria-label="Words"></textarea>'; var ta = st.querySelector('textarea'); ta.value = x.t || ''; ta.focus(); b.textContent = say('SAVE'); return; }
      edited(); look(AT); return; }
    b.disabled = true;
    if (to === 'rb') { var q = get('da.rb.in', []); if (!Array.isArray(q)) q = []; (x.k === 'pic' ? asImg(x, 900).then(function (u) { return { id: 'nt:' + x.id, img: u, tall: 1 }; }) : Promise.resolve({ id: 'nt:' + x.id, n: x.t, place: x.c || '' })).then(function (o) {
        q.push(o); if (!put('da.rb.in', q.slice(-12))) { b.textContent = say('FULL'); return; } location.href = '/research#b'; }); return; }
    if (to === 'dp') { asImg(x, 1200).then(function (u) { if (!put('da.dp.in', u)) { b.textContent = say('FULL'); return; } location.href = '/studio?from=aura&only=print#print'; }); return; }
    if (to === 'pf') { asImg(x, 1200).then(function (u) {
        try { var q2 = indexedDB.open('novelglobal', 2); q2.onupgradeneeded = function () { var d0 = q2.result; ['folio', 'piece'].forEach(function (n) { if (!d0.objectStoreNames.contains(n)) d0.createObjectStore(n, { keyPath: 'id' }); }); };
          q2.onsuccess = function () { try { q2.result.transaction('folio', 'readwrite').objectStore('folio').put({ id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), src: u, cap: x.k === 'txt' ? String(x.t).slice(0, 120) : '', code: '' }); } catch (e2) { /* the wall still has it */ } }; } catch (e) { /* the wall still has it */ }
        asImg(x, 600).then(function (sm) { var w = get('da.paper.wall', []); if (!Array.isArray(w)) w = []; w.unshift(sm); while (w.length && !put('da.paper.wall', w.slice(0, 24))) w.pop(); b.textContent = say('KEPT'); }); }); }
  });
  /* adding: a photo (or several) from the camera or the phone's pictures; a note typed */
  $('#pic input').addEventListener('change', function () { var fl = [].slice.call(this.files || []); this.value = '';
    fl.reduce(function (p, f) { return p.then(function () { var u = URL.createObjectURL(f); return img(u).then(function (im) { URL.revokeObjectURL(u); if (im) return keep({ id: nid(), at: Math.min(Date.now(), f.lastModified || Date.now()), k: 'pic', src: shrink(im, 1400, 0.82), c: COL }).then(function (ok) { if (!ok) full($('#pic')); }); }); }); }, Promise.resolve()); });
  $('#txt').addEventListener('click', function () { var f = $('#nf'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('textarea').focus(); });
  $('#nf').addEventListener('submit', function (e) { e.preventDefault(); var t = this.querySelector('textarea'), v = t.value.trim().slice(0, 2000); if (!v) return; var fm = this, it = { id: nid(), at: Date.now(), k: 'txt', t: v, c: COL }; if (fm.dataset.b) return; fm.dataset.b = 1;
    keep(it).then(function (ok) { delete fm.dataset.b; if (!ok) { ALL = ALL.filter(function (x) { return x !== it; }); draw(); full(fm.querySelector('button')); return; } if (t.value.trim().slice(0, 2000) === v) { t.value = ''; put('da.notice.draft', ''); fm.hidden = true; } }); });
  /* a note half written is kept as it is typed, and is there, open, the next time */
  (function () { var t = $('#nf textarea'), was = get('da.notice.draft', ''); t.addEventListener('input', function () { put('da.notice.draft', t.value); }); if (typeof was === 'string' && was.trim()) { t.value = was; $('#nf').hidden = false; } })();
  addEventListener('pagehide', edited); D.addEventListener('visibilitychange', function () { if (D.hidden) edited(); });
  $('#cols').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var c = b.dataset.c;
    if (c === '+') { var f = $('#cf'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); return; } COL = c; put('da.notice.col', COL); draw(); });
  $('#cf').addEventListener('submit', function (e) { e.preventDefault(); var i = this.querySelector('input'), v = i.value.trim().toUpperCase().slice(0, 28); if (!v) return; COL = v; put('da.notice.col', COL); i.value = ''; this.hidden = true; draw(); });
  load().then(function (l) { var e = get('da.notice.edit', null), x = e && l.filter(function (y) { return y.id === e.id; })[0]; ALL = ALL.filter(function (y) { return !l.some(function (z) { return z.id === y.id; }); }).concat(l); if (x && typeof e.t === 'string') { x.t = e.t; store(x); } draw(); });
  draw();
  fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } $('#nf button').textContent = say('SAVE'); draw(); }).catch(function () {});
})();
