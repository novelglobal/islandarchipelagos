/* CLASS (/class): a teacher's card. Three tabs, STUDENTS, CONTENT, DATES, and a lock.
   Unlocked it is for editing: an island's owner edits their island's classes (kept by the site), anyone else plays with their own,
   kept on this phone. Locked it is what students see: their names (never their species), each week's content, the dates. A student
   opens their name with their species, ticks this week only, and can link their print code or ghost island to the class */
(function () {
  'use strict';
  var T = window.THERMAL, D = document, $ = function (s, r) { return (r || D).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); };
  var keep = { get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } } };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var SAY = {}, w = function (t) { return SAY[t] || t; };
  var DAY = 864e5, MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  /* species a teacher can give: one each, never shown to students */
  var SPECIES = ['NOISY MINER', 'MAGPIE', 'KOOKABURRA', 'WOMBAT', 'ECHIDNA', 'PLATYPUS', 'KOALA', 'GALAH', 'CURRAWONG', 'WATTLEBIRD', 'BLUE WREN', 'FANTAIL',
    'SKINK', 'TREE FROG', 'YABBY', 'HUNTSMAN', 'BOGONG MOTH', 'DRAGONFLY', 'BANKSIA', 'WATTLE', 'RIVER RED GUM', 'SALTBUSH', 'BOTTLEBRUSH', 'TAWNY FROGMOUTH',
    'WILLIE WAGTAIL', 'PARDALOTE', 'BEE-EATER', 'SPINEBILL', 'BLUE-TONGUE', 'LONG-NECKED TURTLE', 'SUGAR GLIDER', 'FLYING FOX', 'BANDICOOT', 'LORIKEET',
    'POSSUM', 'KANGAROO PAW', 'MAIDENHAIR', 'EEL', 'GECKO', 'EMU'];
  /* the two semesters as a start, each to be checked against the university's own calendar (DATES, unlocked) */
  var TERMS = [['S1 2027', '2027-03-01', 12, ['2027-03-29']], ['S2 2027', '2027-07-12', 12, ['2027-08-30']]];
  var LOCAL = 'da.class.v1', q = new URLSearchParams(location.search);
  var S = { tab: keep.get('da.class.tab', 'students'), ci: 0, wk: 0, open: null, me: keep.get('da.class.me', {}), own: false, key: '', isle: '', doc: null, cal: [], marks: [], links: [], pub: null, mode: '' };

  /* ───────── where the class is: an island's, kept by the site (owner or students), or this phone's own ───────── */
  function ownerKey() { var a = ''; try { a = sessionStorage.getItem('da.admin') || ''; } catch (e) { a = ''; } if (a) return a; var k = keep.get('da.hm.key', ''); return /^[A-Za-z0-9_-]{16,64}$/.test(k) ? k : ''; }
  function isleOf() { var i = q.get('isle'); if (/^[a-z0-9-]{1,40}$/.test(i || '')) return i; var e = keep.get('da.hm.isle', null); return keep.get('da.hm.env', 'ng') === 'isle' && e && /^[a-z0-9-]{1,40}$/.test(e.id || '') ? e.id : 'novelglobal'; }
  function blank() { return { locked: false, classes: [{ id: 'c0', name: 'CLASS', start: TERMS[0][1], weeks: TERMS[0][2], breaks: TERMS[0][3].slice(), students: [], content: {}, dates: [] }] }; }
  function load() {
    var k = ownerKey(), done = function () { show(); };
    fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } var o = null; try { o = j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } S.Q = T ? T.settle(o, null) : null; }).catch(function () {});
    var asOwner = k ? fetch('/api/class?own=1', { headers: { authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
    asOwner.then(function (o) { if (o && o.own) { S.own = true; S.key = k; S.isle = o.isle; S.doc = o.doc && o.doc.classes && o.doc.classes.length ? o.doc : Object.assign(blank(), { locked: !!(o.doc && o.doc.locked) }); S.cal = o.cal || []; S.marks = o.marks || []; S.links = o.links || []; S.mode = 'owner'; return done(); }
      S.isle = isleOf(); return fetch('/api/class?isle=' + S.isle, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
        if (j && j.locked && j.classes && j.classes.length) { S.pub = j; S.doc = j; S.mode = 'class'; keep.set('da.class.pub.' + S.isle, j); return done(); }
        var kept = keep.get('da.class.pub.' + S.isle, null); if (!j && kept) { S.pub = kept; S.doc = kept; S.mode = 'class'; return done(); }
        S.doc = keep.get(LOCAL, null) || blank(); S.mode = 'phone'; done(); }); }); }
  var C = function () { return S.doc.classes[S.ci] || S.doc.classes[0]; };
  var edit = function () { return !S.doc.locked && S.mode !== 'class'; };
  var saveT = 0;
  function save() { if (S.mode === 'phone') { keep.set(LOCAL, S.doc); return; } if (S.mode !== 'owner') return; clearTimeout(saveT); say('· · ·');
    saveT = setTimeout(function () { fetch('/api/class', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + S.key }, body: JSON.stringify({ doc: S.doc }) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); }).then(function (o) { S.cal = o.cal || S.cal; S.marks = o.marks || S.marks; say(w('SAVED')); }, function () { say(w('NOT SAVED')); }); }, 500); }
  function say(t) { $('#say').textContent = t || ''; }

  /* ───────── the calendar: teaching weeks from the start, Monday to Sunday, break weeks not counted ───────── */
  var dayT = function (s) { return Date.parse(s + 'T00:00:00Z'); }, monday = function (t) { var d = new Date(t).getUTCDay(); return t - ((d + 6) % 7) * DAY; };
  var today = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date()); };
  function cal(c) { if (!c.start || isNaN(dayT(c.start))) return { weeks: [], end: '' }; var br = (c.breaks || []).filter(Boolean).map(function (b) { return monday(dayT(b)); }), out = [], m = monday(dayT(c.start));
    while (out.length < c.weeks && out.length < 40) { if (br.indexOf(m) < 0) out.push(m); m += 7 * DAY; } return { weeks: out, end: out.length ? out[out.length - 1] + 4 * DAY : 0 }; }
  function nowWeek(c) { var k = cal(c), t = dayT(today()); for (var i = 0; i < k.weeks.length; i++) if (t >= k.weeks[i] && t < k.weeks[i] + 7 * DAY) return i + 1; return 0; }
  var fmt = function (t, y) { var d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + (y ? ' ' + d.getUTCFullYear() : ''); };
  function span(c) { var k = cal(c); return k.weeks.length ? fmt(k.weeks[0]) + ' – ' + fmt(k.end, true) : ''; }

  /* ───────── the head: the class, its weeks; more than one class, a key each; the tabs and the lock ───────── */
  var LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>', OPEN = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
  function show() { var c = C(); if (!c) return; D.title = c.name; $('#nm').textContent = c.name; $('#when').textContent = span(c) || ' ';
    var cs = S.doc.classes; $('#cls').hidden = cs.length < 2 && !edit();
    $('#cls').innerHTML = cs.map(function (x, i) { return '<button type="button" data-c="' + i + '" aria-pressed="' + (i === S.ci) + '">' + esc(x.name) + '</button>'; }).join('') + (edit() && cs.length < 4 ? '<button type="button" data-cadd>+</button>' : '');
    $$('#tabs [data-t]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === S.tab)); });
    var lk = $('#lk'), can = S.mode === 'owner' || S.mode === 'phone'; lk.innerHTML = S.doc.locked ? LOCK : OPEN; lk.disabled = !can; lk.setAttribute('aria-label', S.doc.locked ? w('LOCKED') : w('UNLOCKED')); lk.title = lk.getAttribute('aria-label');
    if (!S.wk) S.wk = nowWeek(c) || 1;
    $('#pane').innerHTML = S.tab === 'content' ? content(c) : S.tab === 'dates' ? dates(c) : students(c); say(''); wire(c); }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'lk') { if (b.disabled) return; S.doc.locked = !S.doc.locked; S.open = null; save(); return show(); }
    S.tab = b.dataset.t; S.open = null; keep.set('da.class.tab', S.tab); show(); });
  $('#cls').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-cadd')) { var n = S.doc.classes.length; S.doc.classes.push({ id: 'c' + Date.now().toString(36).slice(-6), name: 'CLASS ' + (n + 1), start: TERMS[0][1], weeks: 12, breaks: TERMS[0][3].slice(), students: [], content: {}, dates: [] }); S.ci = n; save(); return show(); }
    S.ci = +b.dataset.c; S.wk = 0; S.open = null; show(); });

  /* ───────── STUDENTS ───────── */
  function marksOf(c, sid) { return S.marks.filter(function (m) { return m.cls === c.id && m.sid === sid; }).map(function (m) { return m.week; }); }
  function dots(n, on) { var o = ''; for (var i = 1; i <= n; i++) o += '<b' + (on.indexOf(i) >= 0 ? ' class="on"' : '') + '></b>'; return '<span class="dots" aria-label="' + on.length + ' / ' + n + '">' + o + '</span>'; }
  function students(c) {
    if (edit()) return '<div class="ed"><input data-f="name" value="' + esc(c.name) + '" aria-label="' + esc(w('CLASS')) + '" maxlength="80"></div>' +
      c.students.map(function (s, i) { var on = S.mode === 'owner' ? marksOf(c, s.id) : (S.me[c.id + ':' + s.id] || {}).here || [], ln = S.links.filter(function (l) { return l.cls === c.id && l.sid === s.id; })[0];
        return '<div class="row"><div class="n"><input data-s="' + i + '" data-k="name" value="' + esc(s.name) + '" aria-label="Name" style="border:0;padding:0;background:none;width:100%"><div class="sp"><input data-s="' + i + '" data-k="sp" value="' + esc(s.sp || '') + '" aria-label="Species" placeholder="SPECIES" style="border:0;padding:0;background:none;width:100%;text-transform:uppercase"></div>' + dots(c.weeks, on) + (ln ? '<div class="sp">' + esc(ln.link) + '</div>' : '') + '</div><button type="button" class="x" data-sx="' + i + '" aria-label="Take away">×</button></div>'; }).join('') +
      '<div class="box"><textarea id="names" rows="4" placeholder="' + esc(w('NAMES, ONE A LINE')) + '"></textarea><div class="acts"><button type="button" class="go" data-do="names">' + esc(w('ADD')) + '</button><button type="button" class="alt" data-do="file">' + esc(w('FILE')) + '</button><button type="button" class="alt" data-do="give">' + esc(w('GIVE SPECIES')) + '</button></div></div>';
    if (!c.students.length) return '<p class="none">' + esc(w('NO STUDENTS YET')) + '</p>';
    return c.students.map(function (s) { var me = S.me[c.id + ':' + s.id], on = S.open === s.id;
      return '<button type="button" class="who" data-who="' + s.id + '" aria-expanded="' + on + '">' + esc(s.name) + '<i>' + (me && me.here && me.here.indexOf(nowWeek(c)) >= 0 ? '✓' : '') + '</i></button>' + (on ? who(c, s, me) : ''); }).join(''); }
  function who(c, s, me) { var wk = nowWeek(c);
    if (!me || !me.ok) return '<div class="box"><input id="sp" autocomplete="off" autocapitalize="characters" placeholder="' + esc(w('YOUR SPECIES')) + '" aria-label="Species"><button type="button" class="go" data-do="in">' + esc(w('OPEN')) + '</button></div>';
    return '<div class="box">' + dots(c.weeks, me.here || []) + (wk ? ((me.here || []).indexOf(wk) >= 0 ? '<p class="ok">' + esc(w('HERE')) + ' · ' + esc(w('WEEK')) + ' ' + wk + ' ✓</p>' : '<button type="button" class="go" data-do="here">' + esc(w('HERE')) + ' · ' + esc(w('WEEK')) + ' ' + wk + '</button>') : '<p class="none">' + esc(w('NO CLASS THIS WEEK')) + '</p>') +
      '<input id="ln" value="' + esc(me.link || '') + '" autocomplete="off" placeholder="' + esc(w('PRINT CODE OR GHOST ISLAND')) + '" aria-label="Link"><button type="button" class="alt" data-do="link">' + esc(w('LINK')) + '</button></div>'; }
  function checkIn(c, sid, o) { var me = S.me[c.id + ':' + sid] || {}, body = Object.assign({ isle: S.isle, c: c.id, s: sid, sp: me.sp || ($('#sp') || {}).value || '' }, o || {});
    if (S.mode === 'phone') { var st = c.students.filter(function (x) { return x.id === sid; })[0]; if (!st || !st.sp || String(body.sp).trim().toUpperCase() !== st.sp) return say(w('NOT THAT SPECIES'));
      me.ok = 1; me.sp = body.sp; me.here = me.here || []; var wk = nowWeek(c); if (body.here && wk && me.here.indexOf(wk) < 0) me.here.push(wk); if (body.link != null) me.link = body.link; S.me[c.id + ':' + sid] = me; keep.set('da.class.me', S.me); return show(); }
    fetch('/api/class/in', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { if (r.status === 403) throw w('NOT THAT SPECIES'); if (r.status === 400) throw w('NOT A CODE OR ISLAND'); if (!r.ok) throw w('TRY AGAIN'); return r.json(); })
      .then(function (j) { S.me[c.id + ':' + sid] = { ok: 1, sp: body.sp, here: j.here, link: j.link }; keep.set('da.class.me', S.me); show(); }, function (m) { say(typeof m === 'string' ? m : w('OFFLINE')); }); }
  function namesIn(c, text) { String(text || '').split(/\r?\n/).forEach(function (l) { var p = l.split(/[,\t;]/).map(function (x) { return x.trim(); }); if (!p[0] || /^name$/i.test(p[0]) || c.students.length >= 60) return;
      c.students.push({ id: 's' + Date.now().toString(36).slice(-5) + c.students.length, name: p[0].slice(0, 60), sp: (p[1] || '').toUpperCase().slice(0, 40) }); }); }
  function give(c) { var used = c.students.map(function (s) { return s.sp; }).filter(Boolean), free = SPECIES.filter(function (x) { return used.indexOf(x) < 0; });
    c.students.forEach(function (s) { if (!s.sp && free.length) s.sp = free.splice(Math.floor(Math.random() * free.length), 1)[0]; }); }

  /* ───────── CONTENT: a week at a time; what its owner put there (hidden ones left out when locked) ───────── */
  var KINDS = [['text', 'WORDS'], ['list', 'CHECKLIST'], ['link', 'LINK'], ['file', 'SLIDES OR PDF'], ['book', 'BOOK']];
  function viewer(u) { var m = /docs\.google\.com\/presentation\/d\/([\w-]+)/.exec(u), src = m ? 'https://docs.google.com/presentation/d/' + m[1] + '/embed?start=false&loop=false' : u;
    return '<div class="view"><iframe src="' + esc(src) + '" title="Slides" allowfullscreen loading="lazy"></iframe></div>'; }
  function content(c) { var k = cal(c), now = nowWeek(c), wk = S.wk, list = (c.content[wk] || []).filter(function (i) { return edit() || !i.hide; }), ticks = keep.get('da.class.tick', {});
    var strip = '<div class="wk" role="group">' + k.weeks.map(function (m, i) { return '<button type="button" data-wk="' + (i + 1) + '" class="' + (i + 1 === now ? 'now' : '') + '" aria-pressed="' + (i + 1 === wk) + '" title="' + fmt(m) + '">' + (i + 1) + '</button>'; }).join('') + '</div>';
    var body = list.map(function (it, i) { var ix = (c.content[wk] || []).indexOf(it), tools = '<div class="acts">' + (it.k === 'text' || it.k === 'list' || it.k === 'book' ? '<button type="button" class="alt" data-pr="' + ix + '">' + esc(w('PRINT')) + '</button><button type="button" class="alt" data-bd="' + ix + '">' + esc(w('BOARD')) + '</button>' : '') + (it.u ? '<a class="alt" style="display:inline-grid;place-items:center;text-decoration:none" href="' + esc(it.u) + '" target="_blank" rel="noopener">' + esc(w('OPEN')) + '</a>' : '') + '</div>';
      if (edit()) return '<div class="ed"><div class="acts"><b style="flex:1;font-size:10.5px;letter-spacing:.14em">' + esc(w(KINDS.filter(function (x) { return x[0] === it.k; })[0][1])) + '</b><button type="button" class="alt" data-hide="' + ix + '">' + esc(it.hide ? w('HIDDEN') : w('SHOWN')) + '</button><button type="button" class="x alt" data-ix="' + ix + '">×</button></div>' +
        (it.k === 'text' ? '<textarea data-i="' + ix + '" data-k="t" rows="5">' + esc(it.t) + '</textarea>' : '<input data-i="' + ix + '" data-k="t" value="' + esc(it.t) + '" placeholder="' + esc(w('TITLE')) + '">') +
        (it.k === 'list' ? '<textarea data-i="' + ix + '" data-k="l" rows="4" placeholder="' + esc(w('ONE A LINE')) + '">' + esc((it.l || []).join('\n')) + '</textarea>' : '') +
        (it.k === 'link' || it.k === 'file' ? '<input data-i="' + ix + '" data-k="u" value="' + esc(it.u || '') + '" placeholder="https://">' + (it.k === 'file' ? '<button type="button" class="alt" data-up="' + ix + '">' + esc(w('PDF')) + '</button>' : '') : '') +
        (it.k === 'book' ? '<input data-i="' + ix + '" data-k="a" value="' + esc(it.a || '') + '" placeholder="' + esc(w('AUTHOR')) + '">' : '') + '</div>';
      var o = '<div class="it' + (it.hide ? ' hid' : '') + '">' + (it.t && it.k !== 'text' ? '<h3>' + esc(it.t) + '</h3>' : '');
      if (it.k === 'text') o += '<p>' + esc(it.t) + '</p>';
      if (it.k === 'list') o += '<ul>' + (it.l || []).map(function (x, j) { var id = c.id + ':' + wk + ':' + ix + ':' + j; return '<li><label><input type="checkbox" data-tick="' + esc(id) + '"' + (ticks[id] ? ' checked' : '') + '>' + esc(x) + '</label></li>'; }).join('') + '</ul>';
      if (it.k === 'file' && it.u) o += viewer(it.u);
      if (it.k === 'book') o += '<p>' + esc(it.a || '') + '</p><a href="https://openlibrary.org/search?q=' + encodeURIComponent(it.t + ' ' + (it.a || '')) + '" target="_blank" rel="noopener">' + esc(w('READ')) + '</a>';
      return o + tools + '</div>'; }).join('');
    var add = edit() ? '<div class="add">' + KINDS.map(function (x) { return '<button type="button" class="alt" data-add="' + x[0] + '">+ ' + esc(w(x[1])) + '</button>'; }).join('') + '</div>' : '';
    return strip + (body || (edit() ? '' : '<p class="none">' + esc(w('NOTHING THIS WEEK')) + '</p>')) + add; }

  /* ───────── DATES: what is due, when, its weight, its rubric; and, unlocked, the course's weeks ───────── */
  function dates(c) {
    if (edit()) return '<div class="ed"><div class="acts">' + TERMS.map(function (t, i) { return '<button type="button" class="alt" data-term="' + i + '">' + esc(t[0]) + '</button>'; }).join('') + '</div>' +
      '<div class="two"><input type="date" data-f="start" value="' + esc(c.start) + '" aria-label="' + esc(w('START')) + '"><input type="number" min="1" max="20" data-f="weeks" value="' + c.weeks + '" aria-label="' + esc(w('WEEKS')) + '"></div>' +
      '<input data-f="breaks" value="' + esc((c.breaks || []).join(', ')) + '" placeholder="' + esc(w('BREAK WEEKS')) + ' 2027-03-29" aria-label="' + esc(w('BREAK WEEKS')) + '"></div>' +
      c.dates.map(function (d, i) { return '<div class="ed"><input data-d="' + i + '" data-k="t" value="' + esc(d.t) + '" placeholder="' + esc(w('TITLE')) + '"><div class="two"><input type="date" data-d="' + i + '" data-k="due" value="' + esc(d.due || '') + '"><input data-d="' + i + '" data-k="w" value="' + esc(d.w || '') + '" placeholder="%"></div>' +
        '<textarea data-d="' + i + '" data-k="r" rows="4" placeholder="' + esc(w('RUBRIC')) + '">' + esc(d.r || '') + '</textarea><input data-d="' + i + '" data-k="u" value="' + esc(d.u || '') + '" placeholder="https://"><div class="acts"><button type="button" class="x alt" data-dx="' + i + '">×</button></div></div>'; }).join('') +
      '<div class="add"><button type="button" class="alt" data-dadd>+ ' + esc(w('DATE')) + '</button></div>';
    if (!c.dates.length) return '<p class="none">' + esc(w('NO DATES YET')) + '</p>';
    return c.dates.slice().sort(function (a, b) { return String(a.due || '9').localeCompare(String(b.due || '9')); }).map(function (d) { var i = c.dates.indexOf(d), on = S.open === 'd' + i;
      return '<button type="button" class="dt" data-dt="' + i + '" aria-expanded="' + on + '"><b>' + esc(d.t) + '</b><span>' + (d.due ? fmt(dayT(d.due), true) : '') + '</span><i>' + esc(d.w ? d.w + '%' : '') + '</i></button>' +
        (on ? '<div class="it">' + (d.r ? '<p>' + esc(d.r) + '</p>' : '') + '<div class="acts"><button type="button" class="alt" data-dpr="' + i + '">' + esc(w('PRINT')) + '</button>' + (d.u ? '<a class="alt" style="display:inline-grid;place-items:center;text-decoration:none" href="' + esc(d.u) + '" target="_blank" rel="noopener">' + esc(w('OPEN')) + '</a>' : '') + '</div></div>' : ''); }).join(''); }

  /* ───────── one place for every tap and every edit ───────── */
  function wire(c) { var pane = $('#pane');
    pane.onchange = function (e) { var t = e.target;
      if (t.dataset.tick) { var tk = keep.get('da.class.tick', {}); tk[t.dataset.tick] = t.checked ? 1 : 0; keep.set('da.class.tick', tk); return; }
      if (!edit()) return;
      if (t.dataset.f === 'name') c.name = t.value.trim().slice(0, 80) || 'CLASS';
      else if (t.dataset.f === 'start') c.start = t.value;
      else if (t.dataset.f === 'weeks') c.weeks = Math.max(1, Math.min(20, +t.value || 12));
      else if (t.dataset.f === 'breaks') c.breaks = t.value.split(/[,\s]+/).filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }).slice(0, 6);
      else if (t.dataset.s != null) { var s = c.students[+t.dataset.s]; if (s) s[t.dataset.k] = t.dataset.k === 'sp' ? t.value.trim().toUpperCase().slice(0, 40) : t.value.trim().slice(0, 60); }
      else if (t.dataset.i != null) { var it = (c.content[S.wk] || [])[+t.dataset.i]; if (it) it[t.dataset.k] = t.dataset.k === 'l' ? t.value.split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 20) : t.value; }
      else if (t.dataset.d != null) { var d = c.dates[+t.dataset.d]; if (d) d[t.dataset.k] = t.value; }
      else return;
      save(); if (/^(name|start|weeks|breaks)$/.test(t.dataset.f || '')) show(); };
    pane.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var dd = b.dataset, wl = c.content[S.wk] = c.content[S.wk] || [];
      if (dd.who) { S.open = S.open === dd.who ? null : dd.who; return show(); }
      if (dd.do === 'in') return checkIn(c, S.open, {});
      if (dd.do === 'here') return checkIn(c, S.open, { here: true });
      if (dd.do === 'link') return checkIn(c, S.open, { link: ($('#ln') || {}).value || '' });
      if (dd.wk) { S.wk = +dd.wk; return show(); }
      if (dd.dt) { S.open = S.open === 'd' + dd.dt ? null : 'd' + dd.dt; return show(); }
      if (dd.pr) return printItem(c, wl[+dd.pr]);
      if (dd.bd) return toBoard(c, wl[+dd.bd]);
      if (dd.dpr) { var dt = c.dates[+dd.dpr]; return printText([dt.t, dt.due ? fmt(dayT(dt.due), true) : '', dt.w ? dt.w + '%' : ''].filter(Boolean).join(' · '), dt.r || ''); }
      if (!edit()) return;
      if (dd.do === 'names') { namesIn(c, $('#names').value); save(); return show(); }
      if (dd.do === 'file') { var f = D.createElement('input'); f.type = 'file'; f.accept = '.csv,.txt,text/csv,text/plain'; f.onchange = function () { var r = new FileReader(); r.onload = function () { namesIn(c, r.result); save(); show(); }; if (f.files[0]) r.readAsText(f.files[0]); }; return f.click(); }
      if (dd.do === 'give') { give(c); save(); return show(); }
      if (dd.sx != null) { c.students.splice(+dd.sx, 1); save(); return show(); }
      if (dd.add) { wl.push(dd.add === 'list' ? { k: 'list', t: '', l: [] } : { k: dd.add, t: '' }); save(); return show(); }
      if (dd.ix != null) { wl.splice(+dd.ix, 1); save(); return show(); }
      if (dd.hide != null) { var h = wl[+dd.hide]; h.hide = !h.hide; save(); return show(); }
      if (dd.up != null) return upload(c, wl[+dd.up]);
      if (dd.dadd != null) { c.dates.push({ t: '', due: '', w: '', r: '', u: '' }); save(); return show(); }
      if (dd.dx != null) { c.dates.splice(+dd.dx, 1); save(); return show(); }
      if (dd.term != null) { var tm = TERMS[+dd.term]; c.start = tm[1]; c.weeks = tm[2]; c.breaks = tm[3].slice(); save(); return show(); } }; }
  /* a PDF: the owner's goes up to the site; on this phone it is kept as it is, for this phone only */
  function upload(c, it) { var f = D.createElement('input'); f.type = 'file'; f.accept = 'application/pdf,.pdf';
    f.onchange = function () { var file = f.files[0]; if (!file) return; if (S.mode === 'phone') { it.u = URL.createObjectURL(file); it.t = it.t || file.name.replace(/\.pdf$/i, ''); return show(); } say('· · ·');
      fetch('/api/class/file', { method: 'POST', headers: { authorization: 'Bearer ' + S.key, 'content-type': 'application/pdf' }, body: file }).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function (j) { it.u = j.u; it.t = it.t || file.name.replace(/\.pdf$/i, ''); save(); show(); }, function () { say(w('NOT SAVED')); }); }; f.click(); }

  /* ───────── PRINT, as a slip on the island's printer; BOARD, a note on this phone's research board ───────── */
  function itemText(it) { return it.k === 'list' ? (it.l || []).map(function (x) { return '[ ] ' + x; }).join('\n') : it.k === 'book' ? (it.a || '') : it.t; }
  function printItem(c, it) { if (it) printText(it.k === 'text' ? c.name + ' · ' + w('WEEK') + ' ' + S.wk : it.t || c.name, itemText(it)); }
  function toBoard(c, it) { if (!it) return; var qd = keep.get('da.rb.in', []); if (!Array.isArray(qd)) qd = []; qd.push({ id: 'cl' + Date.now().toString(36), n: [it.t || c.name, itemText(it)].filter(Boolean).join('\n').slice(0, 600) }); keep.set('da.rb.in', qd.slice(-12)); say(w('ON THE BOARD')); }
  function printText(head, text) { if (!T) return; say('· · ·');
    var W = 512, M = 22, c = D.createElement('canvas'); c.width = W; c.height = 12000; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.textBaseline = 'top';
    var y = 10, wrap = function (t, font, lh) { x.font = font; String(t || '').split(/\n/).forEach(function (para) { var line = ''; para.split(/\s+/).forEach(function (wd) { var tt = line ? line + ' ' + wd : wd; if (x.measureText(tt).width > W - 2 * M && line) { x.fillText(line, M, y); y += lh; line = wd; } else line = tt; }); x.fillText(line, M, y); y += lh; }); };
    wrap(C().name, '600 17px Plex, monospace', 24); x.fillRect(M, y + 4, W - 2 * M, 3); y += 20; wrap(head, '600 30px Pop, sans-serif', 38); y += 8; wrap(text, '500 21px Plex, monospace', 30); y += 30;
    var o = D.createElement('canvas'); o.width = W; o.height = Math.ceil(y / 8) * 8; o.getContext('2d').drawImage(c, 0, 0);
    var opts = Object.assign(T.opts(S.Q || T.settle(null, null)), { grey: false }), code = 'DA-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), function (n) { return '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[n % 32]; }).join('');
    var body = { kind: 'record', code: code, body: JSON.stringify({ type: 'class', n: 1 }), lat: -37.8136, lng: 144.9631, dest: keep.get('da.to', 'novelglobal') || 'novelglobal', escpos: btoa(atob(T.raster(T.solid(o, 150), opts))), thumb: T.thumb(o), from: 'class', stage: 'class' };
    fetch('/api/stories', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { say(r.ok ? w('SENT') : w('NOT SENT')); }, function () { say(w('OFFLINE')); }); }

  load();
})();
