/* CLASS (/class): a teacher's card. Three tabs, STUDENTS, CONTENT, DATES, and a lock.
   Unlocked it is for editing: an island's owner edits their island's classes (kept by the site, no one else can change them); anyone
   else plays with their own, kept on this phone. Locked it is what students see: their names (never their species), each week's name,
   content and slip, the dates. A student opens their name with their species, ticks this week (with the week's code where the owner
   set one), sees the weeks they came, prints this week's slip, and can link their print code or ghost island to the class */
(function () {
  'use strict';
  var T = window.THERMAL, D = document, $ = function (s, r) { return (r || D).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); };
  var keep = { get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } } };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var UP = function (t) { return String(t || '').trim().toUpperCase().replace(/\s+/g, ' '); };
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
  var S = { tab: keep.get('da.class.tab', 'students'), ci: 0, wk: 0, open: null, me: keep.get('da.class.me', {}), own: false, key: '', isle: '', doc: null, marks: [], links: [], mode: '', undo: null };

  /* ───────── where the class is: an island's, kept by the site (owner or students), or this phone's own ───────── */
  function ownerKey() { var a = ''; try { a = sessionStorage.getItem('da.admin') || ''; } catch (e) { a = ''; } if (a) return a; var k = keep.get('da.hm.key', ''); return /^[A-Za-z0-9_-]{16,64}$/.test(k) ? k : ''; }
  function isleOf() { var i = q.get('isle'); if (/^[a-z0-9-]{1,40}$/.test(i || '')) return i; var e = keep.get('da.hm.isle', null); return keep.get('da.hm.env', 'ng') === 'isle' && e && /^[a-z0-9-]{1,40}$/.test(e.id || '') ? e.id : 'novelglobal'; }
  function newClass(n) { return { id: 'c' + Date.now().toString(36).slice(-6), name: n ? 'CLASS ' + n : 'CLASS', start: TERMS[0][1], weeks: TERMS[0][2], breaks: TERMS[0][3].slice(), wk: {}, students: [], content: {}, dates: [] }; }
  function blank() { return { locked: false, classes: [newClass(0)] }; }
  function load() {
    var k = ownerKey(), done = function () { S.doc.classes.forEach(function (c) { c.wk = c.wk || {}; c.content = c.content || {}; c.dates = c.dates || []; }); show(); };
    fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } var o = null; try { o = j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } S.Q = T ? T.settle(o, null) : null; }).catch(function () {});
    var asOwner = k ? fetch('/api/class?own=1', { headers: { authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
    asOwner.then(function (o) { if (o && o.own) { S.own = true; S.key = k; S.isle = o.isle; S.base = JSON.stringify(o.doc || null); S.doc = o.doc && o.doc.classes && o.doc.classes.length ? o.doc : Object.assign(blank(), { locked: !!(o.doc && o.doc.locked) }); S.marks = o.marks || []; S.links = o.links || []; S.mode = 'owner'; var p = keep.get(WAIT, null), back = p && p.isle === S.isle && p.base === S.base && p.doc && Array.isArray(p.doc.classes) && p.doc.classes.length; if (back) S.doc = p.doc; done(); if (back) save(); return; }
      S.isle = isleOf(); return fetch('/api/class?isle=' + S.isle, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
        if (j && j.locked && j.classes && j.classes.length) { S.doc = j; S.mode = 'class'; keep.set('da.class.pub.' + S.isle, j); return done(); }
        var kept = keep.get('da.class.pub.' + S.isle, null); if (!j && kept) { S.doc = kept; S.mode = 'class'; return done(); }
        S.doc = keep.get(LOCAL, null) || blank(); S.mode = 'phone'; done(); }); }); }
  var C = function () { return S.doc.classes[S.ci] || S.doc.classes[0]; };
  var edit = function () { return !S.doc.locked && S.mode !== 'class'; };
  var owner = function () { return S.mode === 'owner' || S.mode === 'phone'; };
  /* a keeper's edit waits on this phone until the site has it: kept as it is made, sent again when there is a signal or the page is next
     opened (unless the class was changed elsewhere since: later wins) */
  var saveT = 0, WAIT = 'da.class.wait';
  function save() { if (S.mode === 'phone') { keep.set(LOCAL, S.doc); return; } if (S.mode !== 'owner') return; clearTimeout(saveT); say('· · ·'); var sent = JSON.stringify(S.doc); keep.set(WAIT, { isle: S.isle, base: S.base, doc: S.doc });
    saveT = setTimeout(function () { fetch('/api/class', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + S.key }, body: JSON.stringify({ doc: S.doc }) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); }).then(function (o) { S.marks = o.marks || S.marks; S.links = o.links || S.links; if (o.doc) S.base = JSON.stringify(o.doc); if (sent === JSON.stringify(S.doc)) try { localStorage.removeItem(WAIT); } catch (e) { /* none */ } else keep.set(WAIT, { isle: S.isle, base: S.base, doc: S.doc }); say(w('SAVED')); }, function () { say(w('NOT SAVED')); }); }, 500); }
  addEventListener('online', function () { var p = keep.get(WAIT, null); if (S.mode === 'owner' && p && p.isle === S.isle) save(); });
  function say(t, undo) { $('#say').innerHTML = esc(t || '') + (undo ? ' <button type="button" class="alt" data-undo>' + esc(w('UNDO')) + '</button>' : ''); }
  $('#say').addEventListener('click', function (e) { if (!e.target.closest('[data-undo]') || !S.undo) return; S.doc.classes.splice(S.undo.i, 0, S.undo.c); S.ci = S.undo.i; S.undo = null; save(); show(); });

  /* ───────── the calendar: teaching weeks from the start, Monday to Sunday, break weeks not counted ───────── */
  var dayT = function (s) { return Date.parse(s + 'T00:00:00Z'); }, monday = function (t) { var d = new Date(t).getUTCDay(); return t - ((d + 6) % 7) * DAY; };
  var today = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date()); };
  function cal(c) { if (!c.start || isNaN(dayT(c.start))) return { weeks: [], end: 0 }; var br = (c.breaks || []).filter(Boolean).map(function (b) { return monday(dayT(b)); }), out = [], m = monday(dayT(c.start));
    while (out.length < c.weeks && out.length < 40) { if (br.indexOf(m) < 0) out.push(m); m += 7 * DAY; } return { weeks: out, end: out.length ? out[out.length - 1] + 4 * DAY : 0 }; }
  /* its owner goes through every week before it comes: the week they are looking at stands as this week (ticks stay on their phone) */
  function nowWeek(c) { if (owner() && S.wk) return S.wk; return dateWeek(c); }
  function dateWeek(c) { var k = cal(c), t = dayT(today()); for (var i = 0; i < k.weeks.length; i++) if (t >= k.weeks[i] && t < k.weeks[i] + 7 * DAY) return i + 1; return 0; }
  var fmt = function (t, y) { var d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + (y ? ' ' + d.getUTCFullYear() : ''); };
  function span(c) { var k = cal(c); return k.weeks.length ? fmt(k.weeks[0]) + ' – ' + fmt(k.end, true) : ''; }
  var wkOf = function (c, n) { return (c.wk && c.wk[n]) || {}; };
  var wkName = function (c, n) { return w('WEEK') + ' ' + n + (wkOf(c, n).n ? ' · ' + wkOf(c, n).n : ''); };

  /* ───────── the head: the class, its weeks; more than one class, a key each; the tabs and (for its owner) the lock ───────── */
  var LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>', OPEN = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
  function heads(c) { var b = $('#cls [data-c="' + S.ci + '"]'); D.title = $('#nm').textContent = c.name; $('#when').textContent = span(c) || ' '; if (b) b.textContent = c.name; }
  function show() { var c = C(); if (!c) return; D.title = c.name; $('#nm').textContent = c.name; $('#when').textContent = span(c) || ' ';
    /* locked, only the classes that have students, and no keys at all for just one */
    var cs = S.doc.classes, vis = cs.map(function (x, i) { return [x, i]; }).filter(function (p) { return edit() || p[0].students.length; }); $('#cls').hidden = vis.length < 2 && !edit();
    $('#cls').innerHTML = vis.map(function (p) { return '<button type="button" data-c="' + p[1] + '" aria-pressed="' + (p[1] === S.ci) + '">' + esc(p[0].name) + '</button>'; }).join('') + (edit() && cs.length < 4 ? '<button type="button" data-cadd aria-label="Another class">+</button>' : '');
    $$('#tabs [data-t]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === S.tab)); });
    var lk = $('#lk'); lk.hidden = !owner(); $('#tabs').classList.toggle('three', !owner()); lk.innerHTML = S.doc.locked ? LOCK : OPEN; lk.setAttribute('aria-label', S.doc.locked ? w('LOCKED') : w('UNLOCKED')); lk.title = lk.getAttribute('aria-label');
    if (!S.wk) S.wk = nowWeek(c) || 1;
    $('#pane').innerHTML = S.tab === 'content' ? content(c) : S.tab === 'dates' ? dates(c) : students(c); wire(c); }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'lk') { if (!owner()) return; S.doc.locked = !S.doc.locked; S.open = null; save(); return show(); }
    S.tab = b.dataset.t; S.open = null; keep.set('da.class.tab', S.tab); say(''); show(); });
  $('#cls').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-cadd')) { S.doc.classes.push(newClass(S.doc.classes.length + 1)); S.ci = S.doc.classes.length - 1; save(); return show(); }
    S.ci = +b.dataset.c; S.wk = 0; S.open = null; show(); });

  /* ───────── STUDENTS ───────── */
  function marksOf(c, sid) { if (S.mode === 'owner') return S.marks.filter(function (m) { return m.cls === c.id && m.sid === sid; }).map(function (m) { return m.week; }); return (S.me[c.id + ':' + sid] || {}).here || []; }
  function dots(c, on) { var o = ''; for (var i = 1; i <= c.weeks; i++) o += '<b' + (on.indexOf(i) >= 0 ? ' class="on"' : '') + ' title="' + esc(wkName(c, i)) + '"></b>'; return '<span class="dots" aria-label="' + on.length + ' / ' + c.weeks + '">' + o + '</span><span class="sp">' + on.length + ' / ' + c.weeks + '</span>'; }
  function students(c) {
    if (edit()) return '<div class="ed"><div class="acts"><input class="fi" data-f="name" value="' + esc(c.name) + '" aria-label="' + esc(w('CLASS')) + '" maxlength="80" style="flex:1"><button type="button" class="alt" data-do="cdel" aria-label="Take this class away">×</button></div></div>' +
      c.students.map(function (s, i) { var ln = S.links.filter(function (l) { return l.cls === c.id && l.sid === s.id; })[0] || (S.mode === 'phone' && S.me[c.id + ':' + s.id] && S.me[c.id + ':' + s.id].link ? { link: S.me[c.id + ':' + s.id].link } : null);
        return '<div class="row"><div class="n"><div class="two"><input class="fi" data-s="' + i + '" data-k="name" value="' + esc(s.name) + '" aria-label="Name"><input class="fi up" data-s="' + i + '" data-k="sp" value="' + esc(s.sp || '') + '" aria-label="Species" placeholder="' + esc(w('SPECIES')) + '"></div>' + dots(c, marksOf(c, s.id)) + (ln ? '<span class="sp">· ' + esc(ln.link) + '</span>' : '') + '</div><button type="button" class="x" data-sx="' + i + '" aria-label="Take away">×</button></div>'; }).join('') +
      '<div class="box"><textarea id="names" rows="4" placeholder="' + esc(w('NAMES, ONE A LINE')) + '">' + esc(keep.get('da.class.names', '')) + '</textarea><div class="acts"><button type="button" class="go" data-do="names">' + esc(w('ADD')) + '</button><button type="button" class="alt" data-do="file">' + esc(w('FILE')) + '</button><button type="button" class="alt" data-do="give">' + esc(w('GIVE SPECIES')) + '</button></div></div>';
    if (!c.students.length) return '<p class="none">' + esc(w('NO STUDENTS YET')) + '</p>';
    var wk = nowWeek(c);
    return c.students.map(function (s) { var me = S.me[c.id + ':' + s.id], on = S.open === s.id, mk = marksOf(c, s.id);
      return '<button type="button" class="who" data-who="' + s.id + '" aria-expanded="' + on + '">' + esc(s.name) + '<i>' + (S.mode === 'owner' ? mk.length + ' / ' + c.weeks : me && me.ok && mk.indexOf(wk) >= 0 ? '✓' : '') + '</i></button>' + (on ? who(c, s, me) : ''); }).join(''); }
  function who(c, s, me) { var wk = nowWeek(c);
    if (!me || !me.ok) return '<div class="box"><input id="sp" class="up" autocomplete="off" autocapitalize="characters" placeholder="' + esc(w('YOUR SPECIES')) + '" aria-label="Species"><button type="button" class="go" data-do="in">' + esc(w('OPEN')) + '</button></div>';
    var here = me.here || [], k = cal(c), rows = k.weeks.map(function (m, i) { var n = i + 1, did = here.indexOf(n) >= 0;
      return '<div class="wl' + (n === wk ? ' now' : '') + '"><span>' + esc(wkName(c, n)) + '</span><span>' + (did ? '✓' : n < wk ? '·' : '') + '</span></div>'; }).join('');
    var tick = !wk ? '<p class="none">' + esc(w('NO CLASS THIS WEEK')) + '</p>' : here.indexOf(wk) >= 0 ? '<button type="button" class="go" data-do="slip">' + esc(w('PRINT')) + ' · ' + esc(wkName(c, wk)) + '</button>'
      : (wkOf(c, wk).lock || wkOf(c, wk).code ? '<input id="wc" class="up" autocomplete="off" autocapitalize="characters" placeholder="' + esc(w('THIS WEEK\'S CODE')) + '" aria-label="Code">' : '') + '<button type="button" class="go" data-do="here">' + esc(w('HERE')) + ' · ' + esc(wkName(c, wk)) + '</button>';
    return '<div class="box">' + tick + '<div class="wls">' + rows + '</div>' +
      '<div class="acts"><input id="ln" class="up" style="flex:1" value="' + esc(me.link || '') + '" autocomplete="off" placeholder="' + esc(w('PRINT CODE OR GHOST ISLAND')) + '" aria-label="Link"><button type="button" class="alt" data-do="link">' + esc(me.link ? w('LINKED') : w('LINK')) + '</button></div></div>'; }
  function checkIn(c, sid, o) { var me = S.me[c.id + ':' + sid] || {}, body = Object.assign({ isle: S.isle, c: c.id, s: sid, sp: me.sp || ($('#sp') || {}).value || '' }, o || {});
    if (S.mode !== 'class') { var st = c.students.filter(function (x) { return x.id === sid; })[0], wk = nowWeek(c), code = wkOf(c, wk).code;
      if (!st || !st.sp || UP(body.sp) !== UP(st.sp)) return say(w('NOT THAT SPECIES'));
      if (body.here && code && UP(body.code) !== UP(code)) return say(w('NOT THIS WEEK\'S CODE'));
      if (body.link && !/^([A-HJ-NP-Z2-9]{3}|[A-HJ-NP-Z2-9]{6}|[a-z0-9-]{1,40})$/i.test(body.link)) return say(w('NOT A CODE OR ISLAND'));
      me.ok = 1; me.sp = body.sp; me.here = me.here || []; if (body.here && wk && me.here.indexOf(wk) < 0) me.here.push(wk); if (body.link != null) me.link = body.link; S.me[c.id + ':' + sid] = me; keep.set('da.class.me', S.me); show(); return say(body.link ? w('LINKED') + ' · ' + body.link : body.here ? w('HERE') : ''); }
    fetch('/api/class/in', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { if (r.status === 403) return r.json().then(function (j) { throw j && j.error === 'code' ? w('NOT THIS WEEK\'S CODE') : w('NOT THAT SPECIES'); }); if (r.status === 400) throw w('NOT A CODE OR ISLAND'); if (!r.ok) throw w('TRY AGAIN'); return r.json(); })
      .then(function (j) { S.me[c.id + ':' + sid] = { ok: 1, sp: body.sp, here: j.here, link: j.link }; keep.set('da.class.me', S.me); show(); say(body.link ? w('LINKED') + ' · ' + j.link : body.here ? w('HERE') : ''); }, function (m) { say(typeof m === 'string' ? m : w('OFFLINE')); }); }
  function namesIn(c, text) { var n = 0; String(text || '').split(/\r?\n/).forEach(function (l) { var p = l.split(/[,\t;]/).map(function (x) { return x.replace(/^"|"$/g, '').trim(); }); if (!p[0] || /^(name|names|student)$/i.test(p[0]) || c.students.length >= 60) return;
      c.students.push({ id: 's' + Date.now().toString(36).slice(-5) + c.students.length, name: p[0].slice(0, 60), sp: UP(p[1]).slice(0, 40) }); n++; }); return n; }
  function give(c) { var used = c.students.map(function (s) { return s.sp; }).filter(Boolean), free = SPECIES.filter(function (x) { return used.indexOf(x) < 0; });
    c.students.forEach(function (s) { if (!s.sp && free.length) s.sp = free.splice(Math.floor(Math.random() * free.length), 1)[0]; }); }

  /* ───────── CONTENT: a week at a time; its name and code, its slip (reading, copy, challenge), and what its owner put there ───────── */
  var KINDS = [['text', 'WORDS'], ['list', 'CHECKLIST'], ['link', 'LINK'], ['file', 'SLIDES OR PDF'], ['book', 'BOOK']];
  var SLIP = [['read', 'READING'], ['copy', 'COPY'], ['chal', 'CHALLENGE']];
  var isPdf = function (u) { return /^idb:|^\/api\/class\/file\/|\.pdf(\?|#|$)/i.test(u || ''); };
  function frameSrc(u) { var m = /docs\.google\.com\/presentation\/d\/e\/([\w-]+)/.exec(u); if (m) return 'https://docs.google.com/presentation/d/e/' + m[1] + '/embed?start=false&loop=false';
    m = /docs\.google\.com\/presentation\/d\/([\w-]+)/.exec(u); if (m) return 'https://docs.google.com/presentation/d/' + m[1] + '/embed?start=false&loop=false';
    m = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u); if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
    m = /docs\.google\.com\/(document|spreadsheets)\/d\/([\w-]+)/.exec(u); if (m) return 'https://docs.google.com/' + m[1] + '/d/' + m[2] + '/preview'; return u; }
  function viewer(u, ix) { return isPdf(u) ? '<div class="pdfv" data-pdf="' + esc(u) + '"><p class="none">· · ·</p></div>' : '<div class="view"><iframe src="' + esc(frameSrc(u)) + '" title="Slides" allowfullscreen loading="lazy"></iframe></div>'; }
  function content(c) { var k = cal(c), now = nowWeek(c), wk = S.wk, W = wkOf(c, wk), list = (c.content[wk] || []).filter(function (i) { return edit() || !i.hide; }), ticks = keep.get('da.class.tick', {});
    var strip = '<div class="wk" role="group">' + k.weeks.map(function (m, i) { return '<button type="button" data-wk="' + (i + 1) + '" class="' + (i + 1 === now ? 'now' : '') + '" aria-pressed="' + (i + 1 === wk) + '" title="' + esc(wkName(c, i + 1)) + ' · ' + fmt(m) + '">' + (i + 1) + '</button>'; }).join('') + '</div>';
    var head = edit() ? '<div class="ed"><div class="two"><input class="fi" data-wf="n" value="' + esc(W.n || '') + '" placeholder="' + esc(w('WEEK')) + ' ' + wk + '" aria-label="Name of this week"><input class="fi up" data-wf="code" value="' + esc(W.code || '') + '" placeholder="' + esc(w('CODE')) + '" aria-label="This week\'s code"></div>' +
        SLIP.map(function (f) { return '<textarea class="fi" data-wf="' + f[0] + '" rows="2" placeholder="' + esc(w(f[1])) + '">' + esc(W[f[0]] || '') + '</textarea>'; }).join('') + '</div>'
      : '<h2 class="wh">' + esc(wkName(c, wk)) + '</h2>' + SLIP.filter(function (f) { return W[f[0]]; }).map(function (f) { return '<div class="it"><h3>' + esc(w(f[1])) + '</h3><p>' + esc(W[f[0]]) + '</p></div>'; }).join('');
    var body = list.map(function (it) { var ix = (c.content[wk] || []).indexOf(it), open = it.k === 'book' ? (it.u || 'https://openlibrary.org/search?q=' + encodeURIComponent(it.t + ' ' + (it.a || ''))) : it.u,
        tools = '<div class="acts">' + (it.k === 'text' || it.k === 'list' || it.k === 'book' ? '<button type="button" class="alt" data-pr="' + ix + '">' + esc(w('PRINT')) + '</button><button type="button" class="alt" data-bd="' + ix + '">' + esc(w('BOARD')) + '</button>' : '') +
          (open ? '<a class="alt" href="' + esc(open) + '" target="_blank" rel="noopener" data-open="' + esc(it.u || '') + '">' + esc(it.k === 'book' ? w('READ') : w('OPEN')) + '</a>' : '') + (it.k === 'file' && isPdf(it.u) ? '<a class="alt" href="' + esc(it.u) + '" download data-open="' + esc(it.u) + '">' + esc(w('SAVE')) + '</a>' : '') + '</div>';
      if (edit()) return '<div class="ed"><div class="acts"><b style="flex:1;font-size:10.5px;letter-spacing:.14em">' + esc(w(KINDS.filter(function (x) { return x[0] === it.k; })[0][1])) + '</b><button type="button" class="alt" data-hide="' + ix + '">' + esc(it.hide ? w('HIDDEN') : w('SHOWN')) + '</button><button type="button" class="alt" data-ix="' + ix + '" aria-label="Take away">×</button></div>' +
        (it.k === 'text' ? '<textarea class="fi" data-i="' + ix + '" data-k="t" rows="5">' + esc(it.t) + '</textarea>' : '<input class="fi" data-i="' + ix + '" data-k="t" value="' + esc(it.t) + '" placeholder="' + esc(w('TITLE')) + '">') +
        (it.k === 'list' ? '<textarea class="fi" data-i="' + ix + '" data-k="l" rows="4" placeholder="' + esc(w('ONE A LINE')) + '">' + esc((it.l || []).join('\n')) + '</textarea>' : '') +
        (it.k === 'book' ? '<input class="fi" data-i="' + ix + '" data-k="a" value="' + esc(it.a || '') + '" placeholder="' + esc(w('AUTHOR')) + '">' : '') +
        (it.k === 'link' || it.k === 'file' || it.k === 'book' ? '<div class="acts"><input class="fi" style="flex:1" data-i="' + ix + '" data-k="u" value="' + esc(/^idb:/.test(it.u || '') ? '' : it.u || '') + '" placeholder="https://">' + (it.k !== 'link' ? '<button type="button" class="alt" data-up="' + ix + '">' + esc(w('PDF')) + '</button>' : '') + '</div>' : '') +
        (it.k === 'file' && it.u ? viewer(it.u, ix) : '') + '</div>';
      var o = '<div class="it">' + (it.t && it.k !== 'text' ? '<h3>' + esc(it.t) + '</h3>' : '');
      if (it.k === 'text') o += '<p>' + esc(it.t) + '</p>';
      if (it.k === 'list') o += '<ul>' + (it.l || []).map(function (x, j) { var id = c.id + ':' + wk + ':' + ix + ':' + j; return '<li><label><input type="checkbox" data-tick="' + esc(id) + '"' + (ticks[id] ? ' checked' : '') + '>' + esc(x) + '</label></li>'; }).join('') + '</ul>';
      if (it.k === 'file' && it.u) o += viewer(it.u, ix);
      if (it.k === 'book' && it.a) o += '<p>' + esc(it.a) + '</p>';
      return o + tools + '</div>'; }).join('');
    var add = edit() ? '<div class="add">' + KINDS.map(function (x) { return '<button type="button" class="alt" data-add="' + x[0] + '">+ ' + esc(w(x[1])) + '</button>'; }).join('') + '</div>' : '';
    return strip + head + (body || (edit() || SLIP.some(function (f) { return W[f[0]]; }) ? '' : '<p class="none">' + esc(w('NOTHING THIS WEEK')) + '</p>')) + add; }

  /* ───────── PDFs: drawn page by page here (any phone), opened whole in a new tab, or saved. One on this phone stays in its own store ───────── */
  var IDB = null; function idb() { return IDB || (IDB = new Promise(function (ok, no) { var r = indexedDB.open('da-class', 1); r.onupgradeneeded = function () { r.result.createObjectStore('f'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; })); }
  function idbPut(id, blob) { return idb().then(function (db) { return new Promise(function (ok, no) { var t = db.transaction('f', 'readwrite'); t.objectStore('f').put(blob, id); t.oncomplete = function () { ok(); }; t.onerror = function () { no(t.error); }; }); }); }
  function idbGet(id) { return idb().then(function (db) { return new Promise(function (ok, no) { var r = db.transaction('f').objectStore('f').get(id); r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }); }
  var blobOf = function (u) { return /^idb:/.test(u) ? idbGet(u.slice(4)) : fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }); };
  var PDF = null; function pdfLib() { return PDF || (PDF = import('/vendor/pdfjs/pdf.min.js').then(function (m) { m.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js'; return m; })); }
  function pdfs() { $$('.pdfv[data-pdf]').forEach(function (box) { var u = box.dataset.pdf; box.removeAttribute('data-pdf');
    Promise.all([pdfLib(), blobOf(u).then(function (b) { return b.arrayBuffer(); })]).then(function (r) { return r[0].getDocument({ data: r[1] }).promise; }).then(function (doc) { box.innerHTML = ''; var Wd = box.clientWidth || 360, dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5), n = 1;
      var next = function () { if (n > doc.numPages || n > 80 || !box.isConnected) return; doc.getPage(n++).then(function (pg) { var v0 = pg.getViewport({ scale: 1 }), sc = Wd / v0.width, v = pg.getViewport({ scale: sc * dpr }), cv = D.createElement('canvas'); cv.width = Math.floor(v.width); cv.height = Math.floor(v.height); cv.style.width = '100%'; box.appendChild(cv);
        return pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise; }).then(next, next); }; next(); }, function () { box.innerHTML = '<p class="none">' + esc(w('OPEN IT IN A NEW TAB')) + '</p>'; }); });
    /* a PDF kept on this phone opens and saves from its own store */
    $$('a[data-open^="idb:"]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); var dl = a.hasAttribute('download'); idbGet(a.dataset.open.slice(4)).then(function (b) { if (!b) return; var u = URL.createObjectURL(b); if (dl) { var t = D.createElement('a'); t.href = u; t.download = 'class.pdf'; t.click(); } else window.open(u, '_blank', 'noopener'); }); }); }); }

  /* ───────── DATES: what is due, when, its weight, its rubric; and, unlocked, the course's weeks ───────── */
  function dates(c) {
    if (edit()) return '<div class="ed"><div class="acts">' + TERMS.map(function (t, i) { return '<button type="button" class="alt" data-term="' + i + '">' + esc(t[0]) + '</button>'; }).join('') + '</div>' +
      '<div class="two"><input class="fi" type="date" data-f="start" value="' + esc(c.start) + '" aria-label="' + esc(w('START')) + '"><input class="fi" type="number" min="1" max="20" data-f="weeks" value="' + c.weeks + '" aria-label="' + esc(w('WEEKS')) + '"></div>' +
      '<input class="fi" data-f="breaks" value="' + esc((c.breaks || []).join(', ')) + '" placeholder="' + esc(w('BREAK WEEKS')) + ' 2027-03-29" aria-label="' + esc(w('BREAK WEEKS')) + '"></div>' +
      c.dates.map(function (d, i) { return '<div class="ed"><input class="fi" data-d="' + i + '" data-k="t" value="' + esc(d.t) + '" placeholder="' + esc(w('TITLE')) + '"><div class="two"><input class="fi" type="date" data-d="' + i + '" data-k="due" value="' + esc(d.due || '') + '"><input class="fi" data-d="' + i + '" data-k="w" value="' + esc(d.w || '') + '" placeholder="%"></div>' +
        '<textarea class="fi" data-d="' + i + '" data-k="r" rows="4" placeholder="' + esc(w('RUBRIC')) + '">' + esc(d.r || '') + '</textarea><input class="fi" data-d="' + i + '" data-k="u" value="' + esc(d.u || '') + '" placeholder="https://"><div class="acts"><button type="button" class="alt" data-dx="' + i + '" aria-label="Take away">×</button></div></div>'; }).join('') +
      '<div class="add"><button type="button" class="alt" data-dadd>+ ' + esc(w('DATE')) + '</button></div>';
    if (!c.dates.length) return '<p class="none">' + esc(w('NO DATES YET')) + '</p>';
    return c.dates.slice().sort(function (a, b) { return String(a.due || '9').localeCompare(String(b.due || '9')); }).map(function (d) { var i = c.dates.indexOf(d), on = S.open === 'd' + i;
      return '<button type="button" class="dt" data-dt="' + i + '" aria-expanded="' + on + '"><b>' + esc(d.t) + '</b><span>' + (d.due ? fmt(dayT(d.due), true) : '') + '</span><i>' + esc(d.w ? d.w + '%' : '') + '</i></button>' +
        (on ? '<div class="it">' + (d.r ? '<p>' + esc(d.r) + '</p>' : '') + '<div class="acts"><button type="button" class="alt" data-dpr="' + i + '">' + esc(w('PRINT')) + '</button>' + (d.u ? '<a class="alt" href="' + esc(d.u) + '" target="_blank" rel="noopener">' + esc(w('OPEN')) + '</a>' : '') + '</div></div>' : ''); }).join(''); }

  /* ───────── one place for every tap and every edit ───────── */
  function wire(c) { var pane = $('#pane'); pdfs();
    pane.onchange = function (e) { var t = e.target;
      if (t.dataset.tick) { var tk = keep.get('da.class.tick', {}); tk[t.dataset.tick] = t.checked ? 1 : 0; keep.set('da.class.tick', tk); return; }
      if (!edit()) return;
      if (t.dataset.f === 'name') c.name = t.value.trim().slice(0, 80) || 'CLASS';
      else if (t.dataset.f === 'start') c.start = t.value;
      else if (t.dataset.f === 'weeks') c.weeks = Math.max(1, Math.min(20, +t.value || 12));
      else if (t.dataset.f === 'breaks') c.breaks = t.value.split(/[,\s]+/).filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }).slice(0, 6);
      else if (t.dataset.wf) { var W = c.wk[S.wk] = c.wk[S.wk] || {}; W[t.dataset.wf] = t.dataset.wf === 'code' ? UP(t.value) : t.value.trim(); }
      else if (t.dataset.s != null) { var s = c.students[+t.dataset.s]; if (s) s[t.dataset.k] = t.dataset.k === 'sp' ? UP(t.value).slice(0, 40) : t.value.trim().slice(0, 60); }
      else if (t.dataset.i != null) { var it = (c.content[S.wk] || [])[+t.dataset.i]; if (it) it[t.dataset.k] = t.dataset.k === 'l' ? t.value.split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 20) : t.value.trim(); if (t.dataset.k === 'u' && it && it.k === 'file') setTimeout(function () { if (!/^(INPUT|TEXTAREA)$/.test((D.activeElement || {}).tagName)) show(); }, 350); }
      else if (t.dataset.d != null) { var d = c.dates[+t.dataset.d]; if (d) d[t.dataset.k] = t.value; }
      else return;
      /* only the head is drawn again: the page under a finger stays, so a key tapped straight after typing does its work */
      if (t.dataset.f) t.value = t.dataset.f === 'breaks' ? c.breaks.join(', ') : c[t.dataset.f]; save(); if (t.dataset.f) heads(c); };
    /* names as they are typed, kept until they are added */
    pane.oninput = function (e) { if (e.target.id === 'names') keep.set('da.class.names', e.target.value); };
    pane.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var dd = b.dataset, wl = c.content[S.wk] = c.content[S.wk] || [];
      if (dd.who) { S.open = S.open === dd.who ? null : dd.who; say(''); return show(); }
      if (dd.do === 'in') return checkIn(c, S.open, {});
      if (dd.do === 'here') return checkIn(c, S.open, { here: true, code: ($('#wc') || {}).value || '' });
      if (dd.do === 'link') return checkIn(c, S.open, { link: UP(($('#ln') || {}).value).replace(/ /g, '') });
      if (dd.do === 'slip') return printSlip(c, S.open);
      if (dd.wk) { S.wk = +dd.wk; return show(); }
      if (dd.dt) { S.open = S.open === 'd' + dd.dt ? null : 'd' + dd.dt; return show(); }
      if (dd.pr) return printItem(c, wl[+dd.pr]);
      if (dd.bd) return toBoard(c, wl[+dd.bd]);
      if (dd.dpr) { var dt = c.dates[+dd.dpr]; return printText([dt.t, dt.due ? fmt(dayT(dt.due), true) : '', dt.w ? dt.w + '%' : ''].filter(Boolean).join(' · '), [[null, dt.r || '']]); }
      if (!edit()) return;
      if (dd.do === 'cdel') { if (!confirm(w('TAKE THIS CLASS AWAY?'))) return; S.undo = { c: S.doc.classes.splice(S.ci, 1)[0], i: S.ci }; if (!S.doc.classes.length) S.doc.classes.push(newClass(0)); S.ci = Math.max(0, S.ci - 1); save(); show(); return say(w('TAKEN AWAY'), true); }
      if (dd.do === 'names') { var n = namesIn(c, $('#names').value); keep.set('da.class.names', ''); save(); show(); return say(n + ' ' + w('ADDED')); }
      if (dd.do === 'file') { var f = D.createElement('input'); f.type = 'file'; f.accept = '.csv,.txt,text/csv,text/plain'; f.onchange = function () { var r = new FileReader(); r.onload = function () { var k = namesIn(c, r.result); save(); show(); say(k + ' ' + w('ADDED')); }; if (f.files[0]) r.readAsText(f.files[0]); f.remove(); }; f.hidden = true; D.body.appendChild(f); return f.click(); }
      if (dd.do === 'give') { give(c); save(); return show(); }
      if (dd.sx != null) { c.students.splice(+dd.sx, 1); save(); return show(); }
      if (dd.add) { wl.push(dd.add === 'list' ? { k: 'list', t: '', l: [] } : { k: dd.add, t: '' }); save(); return show(); }
      if (dd.ix != null) { wl.splice(+dd.ix, 1); save(); return show(); }
      if (dd.hide != null) { var h = wl[+dd.hide]; h.hide = !h.hide; save(); return show(); }
      if (dd.up != null) return upload(c, wl[+dd.up]);
      if (dd.dadd != null) { c.dates.push({ t: '', due: '', w: '', r: '', u: '' }); save(); return show(); }
      if (dd.dx != null) { c.dates.splice(+dd.dx, 1); save(); return show(); }
      if (dd.term != null) { var tm = TERMS[+dd.term]; c.start = tm[1]; c.weeks = tm[2]; c.breaks = tm[3].slice(); save(); return show(); } }; }
  /* a PDF: the owner's goes up to the site; on this phone it is kept in this phone's own store */
  function upload(c, it) { var f = D.createElement('input'); f.type = 'file'; f.accept = 'application/pdf,.pdf';
    f.onchange = function () { var file = f.files[0]; if (!file) return; say('· · ·'); it.t = it.t || file.name.replace(/\.pdf$/i, '');
      if (S.mode === 'phone') { var id = 'p' + Date.now().toString(36); return idbPut(id, file).then(function () { it.u = 'idb:' + id; save(); show(); say(w('SAVED')); }, function () { say(w('NOT SAVED')); }); }
      fetch('/api/class/file', { method: 'POST', headers: { authorization: 'Bearer ' + S.key, 'content-type': 'application/pdf' }, body: file }).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function (j) { it.u = j.u; save(); show(); }, function (s) { say(w('NOT SAVED') + (s === 400 ? ' · PDF' : '')); }); }; f.hidden = true; D.body.appendChild(f); f.addEventListener('change', function () { f.remove(); }); f.click(); }

  /* ───────── PRINT, as a slip on the island's printer; BOARD, a note on this phone's research board ───────── */
  function itemText(it) { return it.k === 'list' ? (it.l || []).map(function (x) { return '[ ] ' + x; }).join('\n') : it.k === 'book' ? (it.a || '') : it.t; }
  function printItem(c, it) { if (it) printText(it.k === 'text' ? wkName(c, S.wk) : it.t || c.name, [[null, itemText(it)]]); }
  function toBoard(c, it) { if (!it) return; var qd = keep.get('da.rb.in', []); if (!Array.isArray(qd)) qd = []; qd.push({ id: 'cl' + Date.now().toString(36), n: [it.t || c.name, itemText(it)].filter(Boolean).join('\n').slice(0, 600) }); keep.set('da.rb.in', qd.slice(-12)); say(w('ON THE BOARD')); }
  /* a student's slip for this week: their name, the week, HERE, and the week's reading, copy and challenge */
  function printSlip(c, sid) { var st = c.students.filter(function (x) { return x.id === sid; })[0], wk = nowWeek(c), W = wkOf(c, wk); if (!st || !wk) return;
    printText(st.name, [[null, wkName(c, wk) + ' · ' + fmt(dayT(today()), true) + ' · ' + w('HERE') + ' ✓']].concat(SLIP.filter(function (f) { return W[f[0]]; }).map(function (f) { return [w(f[1]), W[f[0]]]; }))); }
  function printText(head, parts) { if (!T) return; say('· · ·');
    var Wd = 512, M = 22, c = D.createElement('canvas'); c.width = Wd; c.height = 16000; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, Wd, c.height); x.fillStyle = '#000'; x.textBaseline = 'top';
    var y = 10, wrap = function (t, font, lh) { x.font = font; String(t || '').split(/\n/).forEach(function (para) { var line = ''; para.split(/\s+/).forEach(function (wd) { var tt = line ? line + ' ' + wd : wd; if (x.measureText(tt).width > Wd - 2 * M && line) { x.fillText(line, M, y); y += lh; line = wd; } else line = tt; }); x.fillText(line, M, y); y += lh; }); };
    wrap(C().name, '600 17px Plex, monospace', 24); x.fillRect(M, y + 4, Wd - 2 * M, 3); y += 20; wrap(head, '600 30px Pop, sans-serif', 38); y += 8;
    parts.forEach(function (p) { if (p[0]) { y += 10; wrap(p[0], '600 17px Plex, monospace', 24); } wrap(p[1], '500 21px Plex, monospace', 30); y += 6; }); y += 30;
    var o = D.createElement('canvas'); o.width = Wd; o.height = Math.ceil(y / 8) * 8; o.getContext('2d').drawImage(c, 0, 0);
    var opts = Object.assign(T.opts(S.Q || T.settle(null, null)), { grey: false }), code = 'DA-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), function (n) { return '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[n % 32]; }).join('');
    var body = { kind: 'record', code: code, body: JSON.stringify({ type: 'class', n: 1 }), lat: -37.8136, lng: 144.9631, dest: keep.get('da.to', 'novelglobal') || 'novelglobal', escpos: btoa(atob(T.raster(T.solid(o, 150), opts))), thumb: T.thumb(o), from: 'class', stage: 'class' };
    window.NGSEND(body).then(function (r) { say(r.ok ? w('SENT') : w('NOT SENT')); }, function () { say(w('OFFLINE')); }); }

  /* the page put away half way through a line: the line is kept */
  var half = function () { var t = D.activeElement, p = $('#pane'); if (t && t.classList.contains('fi') && p.contains(t) && p.onchange) p.onchange({ target: t }); };
  addEventListener('pagehide', half); D.addEventListener('visibilitychange', function () { if (D.hidden) half(); });

  load();
})();
