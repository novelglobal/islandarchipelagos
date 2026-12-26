/* carts */
(function () {
  'use strict';
  /* the site's own print settings (tone included): a person's own picture in card art is toned by them before its screen of dots */
  var CQ = window.THERMAL ? window.THERMAL.settle(null, null) : null; if (window.THERMAL) window.THERMAL.houseQ().then(function (q) { CQ = q; });
  var T = window.THERMAL, $ = function (s) { return document.querySelector(s); };
  var SANS = 'Poppins, "Helvetica Neue", Arial, sans-serif', MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace', TTY = 'VT323, ui-monospace, monospace';
  var DAY = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  var R = Math.round, W = 512, M = 8;

  /* today, where the island is */
  var today = function () { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' }); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  var ymd = function (s) { return String(s).split('-').map(Number); };
  var dayNo = function (s) { var a = ymd(s); return R(Date.UTC(a[0], a[1] - 1, a[2]) / 864e5); };
  var seed = function (s, n) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % n; };
  var age = function (s) { var a = ymd(s), t = Date.UTC(a[0], a[1] - 1, a[2], 2) / 864e5, n0 = Date.UTC(2000, 0, 6, 18, 14) / 864e5; return (((t - n0) / 29.530588853) % 1 + 1) % 1; };
  var phase = function (a) { return a < 0.03 || a > 0.97 ? 'NEW MOON' : a < 0.22 ? 'WAXING CRESCENT' : a < 0.28 ? 'FIRST QUARTER' : a < 0.47 ? 'WAXING GIBBOUS' : a < 0.53 ? 'FULL MOON' : a < 0.72 ? 'WANING GIBBOUS' : a < 0.78 ? 'LAST QUARTER' : 'WANING CRESCENT'; };

  /* drawing kit */
  function kit(cv) {
    var g = cv.getContext('2d', { willReadFrequently: true }), k = { g: g };
    k.txt = function (s, x, y, font, al) { g.font = font; g.textAlign = al || 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000'; g.fillText(s, x, y); return g.measureText(s).width; };
    k.fit = function (s, x, y, wt, px, max, fam, al) { g.font = wt + ' ' + px + 'px ' + fam; while (px > 12 && g.measureText(s).width > max) { px--; g.font = wt + ' ' + px + 'px ' + fam; } return k.txt(s, x, y, g.font, al); };
    k.box = function (x, y, w, h) { g.fillStyle = '#000'; g.fillRect(x, y, w, h); };
    k.wrap = function (s, x, y, font, max, lh) { g.font = font; var words = String(s).split(/\s+/), line = '', n = 0;
      words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { k.txt(line, x, y + n * lh, font); n++; line = w; } else line = t;
        /* a word longer than the line (writing with no spaces, a long link) goes on under itself, never off the paper */
        while (line === w && w.length > 10 && g.measureText(w).width > max) { var c = Math.max(1, Math.floor(w.length * max / g.measureText(w).width)); while (c > 1 && g.measureText(w.slice(0, c)).width > max) c--; k.txt(w.slice(0, c), x, y + n * lh, font); n++; line = w = w.slice(c); } });
      if (line) { k.txt(line, x, y + n * lh, font); n++; } return n * lh; };
    k.chip = function (s, xr, y) { g.font = '600 19px ' + MONO; var w = g.measureText(s).width + 14; k.box(xr - w, y - 19, w, 26); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(s, xr - w + 7, y); return w; };
    k.dots = function (x, y, w, h) { g.fillStyle = '#000'; for (var py = y; py < y + h; py++) for (var px = x; px < x + w; px++) if ((px + py) % 2 === 0) g.fillRect(px, py, 1, 1); };
    k.moon = function (cx, cy, r, a) {
      g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r - 2, 0, 7); g.fill(); g.fillStyle = '#000';
      for (var dy = -r + 2; dy < r - 1; dy++) { var hw = Math.sqrt((r - 2) * (r - 2) - dy * dy); for (var dx = Math.ceil(-hw); dx < hw; dx++) if ((cx + dx + cy + dy) % 2 === 0) g.fillRect(cx + dx, cy + dy, 1, 1); }
      var c = Math.cos(2 * Math.PI * a); g.fillStyle = '#fff';
      for (dy = -r + 1; dy < r; dy++) { var w = Math.sqrt(r * r - dy * dy) - 2.5; if (w <= 0) continue; var x0 = a < 0.5 ? c * w : -w, x1 = a < 0.5 ? w : -c * w, s0 = -x1, s1 = -x0;   // southern sky
        if (s1 - s0 > 0.5) g.fillRect(R(cx + s0), cy + dy, R(s1 - s0), 1); }
    };
    /* head */
    k.head = function (name, right1, right2) {
      k.txt(name, M - 2, 66, '400 86px ' + TTY);
      k.fit(String(right1 || '').toUpperCase(), W - M, 34, '600', 22, 210, MONO, 'right');
      k.fit(String(right2 || '').toUpperCase(), W - M, 60, '500', 17, 210, MONO, 'right');
      k.box(M, 84, W - 2 * M, 5); k.box(M, 93, W - 2 * M, 1); return 93;
    };
    /* foot */
    k.foot = function (y, link, l1, l2) {
      y += 18; var fx = M;
      if (window.qrcode && link) { var q = window.qrcode(0, 'M'); q.addData(link); q.make(); var qn = q.getModuleCount(), s = 4; g.fillStyle = '#000';
        for (var r = 0; r < qn; r++) for (var c = 0; c < qn; c++) if (q.isDark(r, c)) g.fillRect(M + c * s, y + r * s, s, s); fx = M + qn * s + 18; }
      var l0 = [l1, k.code].filter(Boolean).join(' · '); if (l0) k.txt(l0, fx, y + 26, '600 20px ' + MONO);
      k.txt('novel.global', fx, y + 64, '700 30px ' + SANS);
      if (l2) k.fit(l2, fx, y + 96, '500', 15, W - M - fx, MONO);
      y += 132; k.box(M, y, W - 2 * M, 1); y += 4; k.box(M, y, W - 2 * M, 5); return y + 14;
    };
    return k;
  }
  /* one bit */
  /* the slip made solid, words and lines black or paper; the art placed on it (PICS: its boxes on the sheet) kept as the engine laid it,
     in the printer's greys, so a picture on a card prints as a photograph does everywhere else */
  var PICS = [];
  function oneBit(cv, h) {
    var g = cv.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, W, h), p = im.data, inPic = function (x, y) { for (var i = 0; i < PICS.length; i++) { var r = PICS[i]; if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]) return true; } return false; };
    for (var k = 0, n = 0; k < p.length; k += 4, n++) { var x = n % W, y = (n - x) / W, v = p[k] * 0.3 + p[k + 1] * 0.59 + p[k + 2] * 0.11;
      p[k] = p[k + 1] = p[k + 2] = PICS.length && inPic(x, y) ? Math.round(v) : v < 140 ? 0 : 255; p[k + 3] = 255; }
    cv.height = h; g.putImageData(im, 0, 0); cv.grey = PICS.length > 0; return cv;
  }

  /* ───────── weather ───────── */
  var sky = function (n) { return n === 0 ? 'CLEAR' : n <= 2 ? 'SOME CLOUD' : n === 3 ? 'CLOUD' : n <= 48 ? 'FOG' : n <= 57 ? 'DRIZZLE' : n <= 67 ? 'RAIN' : n <= 77 ? 'SNOW' : n <= 82 ? 'SHOWERS' : n <= 86 ? 'SNOW' : 'STORM'; };
  var pt = function (d) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][R((+d || 0) / 45) % 8]; };
  var hr = function (h) { h = R(h) % 24; return (h % 12 || 12) + (h < 12 ? 'AM' : 'PM'); };
  function flags(D, i) {
    var f = [], rp = D.precipitation_probability_max[i], rs = D.precipitation_sum[i], c = D.weather_code[i], hi = D.temperature_2m_max[i], lo = D.temperature_2m_min[i], uv = D.uv_index_max[i], gu = (D.wind_gusts_10m_max || [])[i] || 0, wn = D.wind_speed_10m_max[i];
    if (c >= 95) f.push('STORM'); else if (rs >= 10) f.push('HEAVY RAIN'); else if (rp >= 60) f.push('RAIN LIKELY');
    if (hi >= 35) f.push('VERY HOT'); else if (hi >= 30) f.push('HOT'); else if (lo <= 2) f.push('FROST');
    if (gu >= 60 || wn >= 40) f.push('WINDY');
    if (uv >= 8) f.push('UV ' + R(uv));
    return f.slice(0, 2);
  }
  function highs(v) {
    var out = []; for (var i = 1; i < v.length - 1; i++) if (v[i] > v[i - 1] && v[i] >= v[i + 1]) { var a = v[i - 1], b = v[i], c = v[i + 1], q = a - 2 * b + c, dx = q ? (a - c) / (2 * q) : 0; if (i + dx < 24) out.push(i + dx); }
    return out.slice(0, 2);
  }
  var week = {
    feed: function (s) { var w = s.where || [-37.77, 144.96], sea = s.sea; return '/wx?at=' + w[0] + ',' + w[1] + (sea ? '&sea=' + sea[0] + ',' + sea[1] : ''); },
    draw: function (k, d, s) {
      var g = k.g, D = d.daily, TD = d.tide || null, n = Math.min(7, D.time.length), BH = 168, tlo = TD ? Math.min.apply(null, TD) : 0, thi = TD ? Math.max.apply(null, TD) : 1;
      var tide = function (x, y, w, h, v) {
        var Y = function (q) { return y + h - 2 - (q - tlo) / ((thi - tlo) || 1) * (h - 6); }, X = function (i) { return x + i / (v.length - 1) * w; };
        g.fillStyle = '#000';
        for (var i = 0; i < v.length - 1; i++) for (var px = Math.floor(X(i)); px < X(i + 1); px++) { var t = (px - X(i)) / (X(i + 1) - X(i)), yy = R(Y(v[i] + (v[i + 1] - v[i]) * t)); for (var py = yy + 3; py < y + h; py++) if ((px + py) % 2 === 0) g.fillRect(px, py, 1, 1); }
        g.lineWidth = 2; g.strokeStyle = '#000'; g.beginPath(); v.forEach(function (q, i) { if (i) g.lineTo(X(i), Y(q)); else g.moveTo(X(i), Y(q)); }); g.stroke();
        for (i = 6; i < 24; i += 6) k.box(R(X(i)) - 1, y + h, 2, 5);
      };
      k.head('WEATHER', s.place, phase(age(D.time[0])));
      var y = 123; k.txt('THE WEEK AHEAD', M, y, '600 18px ' + MONO); k.txt('°C · KM/H · MM', W - M, y, '500 16px ' + MONO, 'right');
      y = 130;
      for (var i = 0; i < n; i++) {
        var y0 = y, a = ymd(D.time[i]), name = DAY[new Date(a[0], a[1] - 1, a[2]).getDay()];
        k.box(M, y0, W - 2 * M, 3);
        k.txt(i ? name : 'TODAY', M, y0 + 40, '700 32px ' + SANS);
        var xr = W - M; flags(D, i).forEach(function (f) { xr -= k.chip(f, xr, y0 + 34) + 6; });
        var hw = k.fit(R(D.temperature_2m_max[i]) + '°', M - 2, y0 + 146, '700', 78, 150, SANS), lx = M + hw + 6;
        k.txt('HIGH', M, y0 + 66, '600 15px ' + MONO); k.txt('LOW', lx, y0 + 66, '600 15px ' + MONO);
        k.fit(R(D.temperature_2m_min[i]) + '°', lx, y0 + 146, '600', 42, 226 - lx, SANS);
        var bx = 232, bw = 140;
        k.fit(sky(D.weather_code[i]), bx, y0 + 82, '700', 26, bw, SANS);
        k.fit('RAIN ' + D.precipitation_probability_max[i] + '%' + (D.precipitation_sum[i] >= 0.5 ? ' ' + Math.max(1, R(D.precipitation_sum[i])) + 'MM' : ''), bx, y0 + 110, '600', 20, bw, MONO);
        k.fit('WIND ' + pt(D.wind_direction_10m_dominant[i]) + ' ' + R(D.wind_speed_10m_max[i]), bx, y0 + 134, '500', 20, bw, MONO);
        k.fit('UV ' + R(D.uv_index_max[i] || 0), bx, y0 + 158, '500', 20, bw, MONO);
        var cx = 384; k.moon(W - M - 26, y0 + 76, 24, age(D.time[i]));
        if (TD && TD.length >= (i + 1) * 24) { var v = TD.slice(i * 24, i * 24 + 25), hs = highs(v);
          k.txt('TIDE', cx, y0 + 66, '600 15px ' + MONO); tide(cx, y0 + 104, W - M - cx, 34, v);
          if (hs.length) k.fit('HIGH ' + hs.map(hr).join(' '), cx, y0 + 160, '500', 16, W - M - cx, MONO); }
        y += BH;
      }
      k.box(M, y, W - 2 * M, 3);
      return k.foot(y, 'https://novel.global/x#' + s.id, '', 'DATA OPEN-METEO.COM');
    }
  };

  /* ───────── news ───────── */
  var news = {
    feed: function () { return '/news'; },
    opts: [['otd', 'ON THIS DAY', true]],
    draw: function (k, d, s, o) {
      var y = k.head('NEWS', 'WIKIPEDIA', phase(age(d.day || today()))) + 8;
      (d.news || []).slice(0, 5).concat((d.more || []).slice(0, 5)).forEach(function (t, i) {
        k.box(M, y, W - 2 * M, i ? 1 : 3); y += 10;
        k.txt(('0' + (i + 1)).slice(-2), M, y + 34, '700 34px ' + SANS);
        y += Math.max(44, k.wrap(t, M + 62, y + 26, '600 22px ' + SANS, W - 2 * M - 62, 29)) + 10;
      });
      if (o.otd && (d.otd || []).length) {
        k.box(M, y, W - 2 * M, 3); y += 4; k.box(M, y, W - 2 * M, 1); y += 8;
        d.otd.slice(0, 3).forEach(function (e) { k.box(M, y, W - 2 * M, 1); y += 10;
          k.txt(String(e.y), M, y + 22, '700 22px ' + MONO);
          y += Math.max(30, k.wrap(e.t, M + 80, y + 22, '500 19px ' + SANS, W - 2 * M - 80, 25)) + 10; });
      }
      k.box(M, y, W - 2 * M, 3);
      return k.foot(y, 'https://novel.global/x#' + s.id, '', 'WIKIPEDIA · CC BY-SA 4.0');
    }
  };

  /* ───────── book: one page a day ───────── */
  var book = {
    /* the shelf a card was given, else the island's own (its keeper's pick, kept on this phone by its home), else the site's */
    feed: function (s, o) { var ish = ''; try { ish = JSON.parse(localStorage.getItem('da.book.shelf') || '""') || ''; } catch (e) { ish = ''; } if (!/^\d{1,7}(?:\.\d{1,7}){0,39}$/.test(ish)) ish = '';
      return '/book?b=' + (o.b || 1) + '&p=' + (o.p || 1) + (s.shelf ? '&s=' + s.shelf : ish ? '&s=' + ish : '') + (o.len === 0 ? '&z=s' : o.len === 1 ? '&z=m' : ''); },
    opts: [['pick', 'BOOK', undefined, 'select'], ['go', 'PAGE', undefined, 'select'], ['prev', '‹ PAGE'], ['next', 'PAGE ›'], ['len', 'PAGE'], ['size', 'TEXT'], ['add', '+ ADD A BOOK']],
    /* TEXT: the size of the words (S, M, L); PAGE: how much one printed page holds (SHORT, MEDIUM, LONG); both kept on the phone */
    init: function (o) { var z = 1, n = 2; try { var zs = localStorage.getItem('da.book.sz'), ns = localStorage.getItem('da.book.len'); z = zs == null ? 1 : +zs; n = ns == null ? 2 : +ns; } catch (e) { z = 1; n = 2; }
      o.sz = z >= 0 && z < 3 ? z : 1; o.len = n >= 0 && n < 3 ? n : 2; },
    /* a page read before, or kept ahead, opens at once and with no internet; a book added on this phone before reads as it did */
    local: function (s, o) { var own = ownPage(s, o); if (own) return own; var d = pageKept(s, o); if (!d) return null;
      o.srv = { n: d.books, all: d.all }; return MINE.all(s.shelf || 'all').then(function (l) { return bookLists(d, s, o, l); }); },
    mix: function (d, s, o) { o.srv = { n: d.books, all: d.all };
      /* a book still being paged on the site: its title and its line now, its page in a moment */
      if (d.warming) { clearTimeout(book._w); book._w = setTimeout(function () { if (S.stack && S.stack.kind === 'book' && (S.o.b || 1) === d.b) load(); }, 4000); }
      else { d.len = o.len; pageKeep(s, d); pagesAhead(s, d, o.len); }
      return MINE.all(s.shelf || 'all').then(function (l) { return bookLists(d, s, o, l); }); },
    act: function (a, s, o) {
      var b = o.b || 1, p = o.p || 1;
      var nb = o.nb || 20;
      if (a === 'add') { addBook(s, o); return false; }
      if (a === 'len') { var was = BOOK_LEN[o.len == null ? 2 : o.len][1]; o.len = ((o.len == null ? 2 : o.len) + 1) % 3; o.p = Math.max(1, Math.floor((p - 1) * was / BOOK_LEN[o.len][1]) + 1); try { localStorage.setItem('da.book.len', String(o.len)); } catch (e) { /* none */ } return true; }
      if (a === 'pick') { var v = +o.sel || 1; if (v === o.addAt) { addBook(s, o); return false; } if (v === o.dropAt) { dropBook(s, o); return false; } o.b = Math.max(1, Math.min(nb, v)); o.p = 0; }
      else if (a === 'go') { o.p = Math.max(1, +o.sel || 1); }
      else if (a === 'size') { o.sz = ((o.sz || 0) + 1) % 3; if (o.srv && b > o.srv.n) o.p = 0; try { localStorage.setItem('da.book.sz', String(o.sz)); } catch (e) { /* none */ } }
      else if (a === 'bprev' || a === 'bnext') { o.b = ((b - 1 + (a === 'bnext' ? 1 : nb - 1)) % nb) + 1; o.p = 1; }
      else o.p = Math.max(1, p + (a === 'next' ? 1 : -1));
      return true;
    },
    draw: function (k, d, s, o) {
      o.nb = d.books; var z = BOOK_SZ[o.sz == null ? 1 : o.sz]; k.head('READ', d.own ? 'ADDED' : s.shelf ? s.name : '', 'PAGE ' + d.p + ' / ' + d.of);
      var y = 128; k.fit(String(d.title || '').toUpperCase(), M, y, '700', 28, W - 2 * M, SANS);
      k.txt([d.author, d.year].filter(Boolean).join(' · ').toUpperCase(), M, y + 26, '500 17px ' + MONO); y += 44; k.box(M, y, W - 2 * M, 3); y += 34;
      if (d.review) { y += k.wrap(d.review, M, y, 'italic 400 22px ' + SANS, W - 2 * M, 30) + 8; k.box(M, y, W - 2 * M, 1); y += 34; }
      if (d.warming) { y += 10; k.txt('· · ·', M, y + 20, '700 26px ' + MONO); y += 44; }
      String(d.text || '').split(/\n\n+/).forEach(function (par) { y += k.wrap(par, M, y, '400 ' + z[0] + 'px ' + SANS, W - 2 * M, z[1]) + 10; });
      y += 4; k.box(M, y, W - 2 * M, 3);
      return k.foot(y, 'https://novel.global/x#' + s.id, '', d.own ? 'ADDED BY A READER' : 'PROJECT GUTENBERG · PUBLIC DOMAIN');
    },
    /* room for every line: a page of verse or talk is many short lines */
    tall: function (d, o) { var z = BOOK_SZ[o.sz == null ? 1 : o.sz]; return Math.max(6400, String(d.text || '').split(/\n\n+/).reduce(function (a, p) { return a + Math.ceil(p.length * z[0] / 500 + 1) * z[1] + 10; }, 1200)); },
    /* no answer and nothing of the shelf's kept here: the reader's own books still open */
    away: function (s, o, e) { if (o.srv) throw e; return MINE.all(s.shelf || 'all').then(function (l) { if (!l.length) throw e; o.srv = { n: 0, all: [] }; o.b = l.length; o.p = 0; return ownPage(s, o); }); }
  };

  /* ───────── books a reader adds: read in the phone, kept on it (IndexedDB), paged and printed like the shelf's.
     EPUB through its container, package and spine, front matter passed by; Word, OpenDocument, FB2, HTML, text and Markdown too ───────── */
  var BOOK_SZ = [[18, 25, 'S', 6500], [21, 29, 'M', 4800], [25, 34, 'L', 3400]];
  /* a page's length: the words one printed page holds (LONG is the site's own page) */
  var BOOK_LEN = [['SHORT', 1500], ['MEDIUM', 3000], ['LONG', 4800]];
  var BOOK_ACCEPT = '.epub,.docx,.odt,.fb2,.txt,.md,.markdown,.html,.htm,.xhtml,application/epub+zip,text/plain,text/html';
  var MINE = {
    db: null,
    open: function () { if (!MINE.db) MINE.db = new Promise(function (ok, no) { try { var q = indexedDB.open('da-books', 1); q.onupgradeneeded = function () { q.result.createObjectStore('b', { keyPath: 'id' }); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; } catch (e) { no(e); } }); return MINE.db; },
    tx: function (mode, fn) { return MINE.open().then(function (db) { return new Promise(function (ok, no) { var t = db.transaction('b', mode), r = fn(t.objectStore('b')); t.oncomplete = function () { ok(r && r.result); }; t.onerror = function () { no(t.error); }; }); }); },
    /* read once a visit: a whole book is large, and a page turned should not wait for it */
    l: null,
    all: function (sh) { return (MINE.l ? Promise.resolve(MINE.l) : MINE.tx('readonly', function (st) { return st.getAll(); }).then(function (l) { return (MINE.l = l || []); })).then(function (l) { return l.filter(function (b) { return b.shelf === sh; }).sort(function (a, b) { return a.when - b.when; }); }, function () { return []; }); },
    put: function (b) { MINE.l = null; return MINE.tx('readwrite', function (st) { return st.put(b); }).catch(function () { /* none */ }); },
    drop: function (id) { MINE.l = null; return MINE.tx('readwrite', function (st) { return st.delete(id); }); }
  };
  /* a zip read in place: the central directory, each file inflated by the browser itself */
  function unzip(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), e = -1, F = {}, td = new TextDecoder();
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('zip');
    for (var k = 0, n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true); k < n && dv.getUint32(p, true) === 0x02014b50; k++) {
      var nl = dv.getUint16(p + 28, true); F[td.decode(u8.subarray(p + 46, p + 46 + nl))] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), lo: dv.getUint32(p + 42, true) };
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true); }
    return {
      has: function (re) { return Object.keys(F).filter(function (n) { return re.test(n); })[0]; },
      path: function (dir, href) { try { return decodeURIComponent(new URL(href.split('#')[0], 'http://z/' + encodeURI(dir)).pathname.slice(1)); } catch (x) { return dir + href; } },
      text: function (name) { var f = F[name]; if (!f) return Promise.resolve(''); var s0 = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), d = u8.subarray(s0, s0 + f.cs);
        if (f.m === 0) return Promise.resolve(lettersOf(d)); if (f.m !== 8 || !window.DecompressionStream) return Promise.reject(new Error('zip'));
        return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return lettersOf(new Uint8Array(b)); }); }
    };
  }
  /* a file's words as it was saved: UTF-8, UTF-16 by its mark, else the page its own first line names, else the old Windows one. A picture,
     a PDF or an old Word file holds no words here, and is said to be UNREAD */
  function lettersOf(u) { var dec = function (e, f) { return new TextDecoder(e, { fatal: !!f }).decode(u); }, top = '', i;
    if (u[0] === 0xFF && u[1] === 0xFE) return dec('utf-16le'); if (u[0] === 0xFE && u[1] === 0xFF) return dec('utf-16be');
    for (i = 0; i < Math.min(u.length, 1500); i++) top += String.fromCharCode(u[i]); if (/\0/.test(top) || /^(%PDF|\{\\rtf)/.test(top)) throw new Error('unread');
    try { return dec('utf-8', true); } catch (e) { var m = /(?:encoding|charset)\s*=\s*["']?\s*([\w-]+)/i.exec(top); try { return dec(m ? m[1] : 'windows-1252'); } catch (e2) { return dec('windows-1252'); } } }
  var xmlOf = function (t) { return new DOMParser().parseFromString(t || '<x/>', 'application/xml'); };
  var tagsOf = function (d, n) { return d.getElementsByTagNameNS('*', n); };
  /* a paragraph's words in order, a line break or a tab between two of them a space */
  var flat = function (n, only) { var o = ''; [].forEach.call(n.childNodes, function (c) { if (c.nodeType === 3 || c.nodeType === 4) { if (!only || only === n.localName) o += c.data; } else if (/^(br|cr|tab|s|line-break)$/.test(c.localName || '')) o += ' '; else if (c.nodeType === 1) o += flat(c, only); }); return o; };
  var tidy = function (t) { return t.replace(/\s+/g, ' ').trim(); };
  var one = function (d, n) { var x = tagsOf(d, n)[0]; return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; };
  var paraSplit = function (t) { return String(t).replace(/\r/g, '').split(/\n\s*\n/).map(function (p) { return p.replace(/\s+/g, ' ').replace(/--/g, '\u2014').trim(); }).filter(Boolean); };
  /* any page of html: one paragraph a block */
  function htmlParas(t) { var d = new DOMParser().parseFromString(t, 'text/html'), b = d.body; if (!b) return [];
    [].forEach.call(b.querySelectorAll('script,style,head'), function (x) { x.remove(); });
    [].forEach.call(b.querySelectorAll('br'), function (x) { x.replaceWith('\n'); });
    [].forEach.call(b.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,blockquote,pre,dd,dt,tr,section,article,hr,figcaption'), function (x) { x.append('\n\n'); });
    return paraSplit(b.textContent); }
  function readBook(f) {
    var ext = ((f.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '', base = String(f.name || 'BOOK').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    var out = function (t, a, P) { return { title: String(t || base).slice(0, 80), author: String(a || '').slice(0, 60), paras: P || [] }; };
    return f.arrayBuffer().then(function (buf) { var u8 = new Uint8Array(buf), z;
      if (u8[0] !== 0x50 || u8[1] !== 0x4B) { if (/^(epub|docx|odt)$/.test(ext)) throw new Error('zip'); return page(lettersOf(u8)); }
      /* what it is by what is in it, whatever its name says */
      z = unzip(buf); ext = z.has(/^word\/document\.xml$/) ? 'docx' : z.has(/^META-INF\/container\.xml$/) ? 'epub' : z.has(/^content\.xml$/) ? 'odt' : z.has(/\.fb2$/i) ? 'fb2' : ''; if (!ext) throw new Error('zip'); if (ext === 'fb2') return z.text(z.has(/\.fb2$/i)).then(page);
      if (ext === 'docx') return Promise.all([z.text('word/document.xml'), z.text('docProps/core.xml')]).then(function (r) { var d = xmlOf(r[0]), c = xmlOf(r[1]);
        return out(one(c, 'title'), one(c, 'creator'), [].map.call(tagsOf(d, 'p'), function (p) { return tidy(flat(p, 't')); }).filter(Boolean)); });
      if (ext === 'odt') return Promise.all([z.text('content.xml'), z.text('meta.xml')]).then(function (r) { var d = xmlOf(r[0]), m = xmlOf(r[1]);
        return out(one(m, 'title'), one(m, 'initial-creator') || one(m, 'creator'), [].filter.call(tagsOf(d, '*'), function (x) { return (x.localName === 'p' || x.localName === 'h') && /opendocument/.test(x.namespaceURI || ''); }).map(function (x) { return tidy(flat(x)); }).filter(Boolean)); });
      return z.text('META-INF/container.xml').then(function (c) { var rf = tagsOf(xmlOf(c), 'rootfile')[0], op = rf && rf.getAttribute('full-path'); if (!op) throw new Error('epub');
        return z.text(op).then(function (o) { var od = xmlOf(o), man = {}, dir = op.lastIndexOf('/') >= 0 ? op.slice(0, op.lastIndexOf('/') + 1) : '';
          [].forEach.call(tagsOf(od, 'item'), function (it) { man[it.getAttribute('id')] = it.getAttribute('href'); });
          var sp = [].map.call(tagsOf(od, 'itemref'), function (r) { return man[r.getAttribute('idref')]; }).filter(Boolean).map(function (h) { return z.path(dir, h); });
          var body = sp.filter(function (q) { return !/(^|[^a-z])((book|front|back)?cover|toc|nav|copyright|colophon|half[-_ ]?title|title(?=[-_ ]?page)|dedication|contents|imprint)([-_ ]?page)?([^a-z]|$)/i.test(q.split('/').pop()); });
          return Promise.all((body.length ? body : sp).map(z.text)).then(function (hs) { var P = []; hs.forEach(function (h) { P = P.concat(htmlParas(h)); }); return out(one(od, 'title'), one(od, 'creator'), P); }); }); }); });
    function page(t) {
      if (ext === 'fb2' || /<FictionBook[\s>]/.test(t.slice(0, 1500))) { var d = xmlOf(t), ti = tagsOf(d, 'title-info')[0] || d; return out(one(ti, 'book-title'), [one(ti, 'first-name'), one(ti, 'last-name')].filter(Boolean).join(' '), [].filter.call(tagsOf(d, '*'), function (x) { return /^(p|v|subtitle|text-author)$/.test(x.localName); }).map(function (p) { return tidy(p.textContent); }).filter(Boolean)); }
      if (/^(html?|xhtml)$/.test(ext) || /^\s*<(!doctype|html)/i.test(t)) { var h = new DOMParser().parseFromString(t, 'text/html'); return out(h.title, '', htmlParas(t)); }
      var a = t.indexOf('*** START'), b = t.indexOf('*** END'); if (a >= 0 && b > a) t = t.slice(t.indexOf('\n', a) + 1, b);
      if (ext === 'md' || ext === 'markdown') t = t.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '').replace(/[*_`]{1,3}([^*_`]+)[*_`]{1,3}/g, '$1').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
      return out('', '', paraSplit(t)); }
  }
  /* where the story starts: the first long paragraph, with a short heading or two before it */
  function startAt(P) { var s = P.findIndex(function (p) { return p.length >= 300; }); if (s < 0) return 0; for (var k = 0; s > 0 && k < 2 && P[s - 1].length < 70; k++) s--; return s; }
  function pagesOf(P, max) { var pg = [], cur = '', from = 0, push = function () { if (cur) pg.push({ t: cur, from: from }); cur = ''; };
    P.forEach(function (p, i) { var bits = p.length <= max ? [p] : p.split(/(?<=[.;:!?])\s+/).reduce(function (a, x) { var l = a.length - 1; if (l >= 0 && a[l].length + x.length < max * 0.8) a[l] += ' ' + x; else { while (x.length > max) { var c = x.lastIndexOf(' ', max); if (c < max / 2) c = max; a.push(x.slice(0, c)); x = x.slice(c).trim(); } if (x) a.push(x); } return a; }, []);
      bits.forEach(function (x) { if (cur && cur.length + x.length > max) push(); if (!cur) from = i; cur = cur ? cur + '\n\n' + x : x; }); });
    push(); return pg; }
  /* a book cut into pages once, not at each turn; where its reader is kept apart from it, in a line */
  var CUTS = {}, cutsOf = function (b, max) { if (CUTS.id !== b.id || CUTS.max !== max) CUTS = { id: b.id, max: max, pg: pagesOf(b.paras, max) }; return CUTS.pg; };
  var ATS = function () { try { return JSON.parse(localStorage.getItem('da.book.at') || '{}') || {}; } catch (e) { return {}; } };
  function bookLists(d, s, o, l) {
    var n = o.srv ? o.srv.n : 0; d.all = (o.srv ? o.srv.all : []).concat(l.map(function (b) { return 'ADDED · ' + b.title; })).concat(['+ ADD A BOOK']).concat(d.own ? ['× TAKE IT OFF'] : []);
    d.books = n + l.length; o.addAt = n + l.length + 1; o.dropAt = d.own ? o.addAt + 1 : 0; o.p = d.p;
    if (!d.plist) d.plist = Array.apply(null, Array(Math.min(d.of || 1, 2000))).map(function (x, i) { return 'PAGE ' + (i + 1); });
    var tb = document.querySelector('#opts [data-a="size"]'); if (tb) { tb.textContent = 'TEXT ' + BOOK_SZ[o.sz == null ? 1 : o.sz][2]; tb.title = 'Text size'; }
    var lb = document.querySelector('#opts [data-a="len"]'); if (lb) { lb.textContent = 'PAGE ' + BOOK_LEN[o.len == null ? 2 : o.len][0]; lb.title = 'How much one page holds'; }
    var ab = document.querySelector('#opts [data-a="add"]'); if (ab) ab.title = 'EPUB, Word, OpenDocument, FB2, HTML, text or Markdown, read on this phone and kept on it';
    return d; }
  /* pages kept on this phone: each page read, the two after it, and the first page of the first three books, so the shelf opens
     at once and reads with no internet (the forty last kept; an island keeps its own, the same pages, on its shelf) */
  var PKEY = 'da.book.pages', pkAll = function () { try { return JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { return {}; } };
  var pkId = function (s, b, p, n) { return (s.shelf || 'all') + ':' + b + ':' + p + (n === 0 ? ':s' : n === 1 ? ':m' : ''); };
  function pageKept(s, o) { var d = pkAll()[pkId(s, o.b || 1, o.p || 1, o.len)]; return d && d.text ? JSON.parse(JSON.stringify(d)) : null; }
  function pageKeep(s, d) { if (!d || d.own || d.warming || !d.text) return; var all = pkAll(), k = pkId(s, d.b, d.p, d.len); delete all[k];
    all[k] = { b: d.b, books: d.books, all: d.all, title: d.title, author: d.author, year: d.year, review: d.review, p: d.p, of: d.of, text: d.text, len: d.len };
    var ks = Object.keys(all); while (ks.length > 40) delete all[ks.shift()]; try { localStorage.setItem(PKEY, JSON.stringify(all)); } catch (e) { /* full: as it was */ } }
  function pagesAhead(s, d, n) { var want = [[d.b, d.p + 1], [1, 1], [2, 1], [3, 1], [d.b, d.p + 2]].filter(function (w) { return w[0] <= d.books && (w[0] !== d.b || w[1] <= d.of) && !pkAll()[pkId(s, w[0], w[1], n)]; });
    want.slice(0, 3).forEach(function (w, i) { setTimeout(function () { api(book.feed(s, { b: w[0], p: w[1], len: n })).then(function (x) { x.len = n; pageKeep(s, x); }, function () {}); }, 600 + i * 900); }); }
  function ownPage(s, o) { var sh = s.shelf || 'all'; if (!o.srv || (o.b || 1) <= o.srv.n) return null;
    return MINE.all(sh).then(function (l) { var bk = l[(o.b || 1) - o.srv.n - 1]; if (!bk) { o.b = 1; o.p = 1; return api(book.feed(s, o)).then(function (d) { return bookLists(d, s, o, l); }); }
      var pg = cutsOf(bk, Math.min(BOOK_SZ[o.sz == null ? 1 : o.sz][3], BOOK_LEN[o.len == null ? 2 : o.len][1])), n = pg.length || 1, ats = ATS(), at = ats[bk.id] != null ? ats[bk.id] : bk.at != null ? bk.at : bk.at0 || 0, p = o.p ? Math.max(1, Math.min(n, o.p)) : 1;
      if (!o.p) for (var i = 0; i < pg.length; i++) if (pg[i].from <= at) p = i + 1;
      var cur = pg[p - 1] || { t: '', from: 0 }; if (ats[bk.id] !== cur.from) { ats[bk.id] = cur.from; try { localStorage.setItem('da.book.at', JSON.stringify(ats)); } catch (e) { /* this visit */ } }
      return bookLists({ own: 1, b: o.b, title: bk.title, author: bk.author, year: '', p: p, of: n, text: cur.t, plist: pg.map(function (x, k) { return 'PAGE ' + (k + 1) + ' · ' + x.t.slice(0, 44); }) }, s, o, l); }); }
  var BFI = null;
  function addBook(s, o) { var st = document.querySelector('#st');
    if (!BFI) { BFI = document.createElement('input'); BFI.type = 'file'; BFI.accept = BOOK_ACCEPT; BFI.setAttribute('aria-hidden', 'true'); BFI.tabIndex = -1; BFI.style.cssText = 'position:fixed;left:-300px;top:0;width:1px;height:1px;opacity:0'; document.body.appendChild(BFI);
      BFI.addEventListener('change', function () { var f = BFI.files && BFI.files[0], c = BFI._cb; BFI.value = ''; if (f && c) c(f); }); }
    BFI._cb = function (f) { if (f.size > 40e6) { st.textContent = 'TOO BIG'; return; } st.textContent = '· · ·';
      readBook(f).then(function (b) { if (!b.paras.length) throw new Error('empty'); b.paras = b.paras.slice(0, 30000); b.id = 'b' + Date.now().toString(36); b.shelf = s.shelf || 'all'; b.at0 = startAt(b.paras); b.when = Date.now();
        return MINE.put(b).then(function () { return MINE.all(b.shelf); }).then(function (l) { if (!l.some(function (x) { return x.id === b.id; })) throw new Error('kept'); if (!o.srv) o.srv = { n: 0, all: [] }; o.b = (o.srv ? o.srv.n : 0) + l.map(function (x) { return x.id; }).indexOf(b.id) + 1; o.p = 0; load(); }); })
        .catch(function (e) { st.textContent = /kept/.test(e.message) ? 'FULL' : /empty/.test(e.message) ? 'EMPTY' : 'UNREAD'; st.title = 'EPUB, Word, OpenDocument, FB2, HTML, text or Markdown'; picks(); }); };
    BFI.click(); picks(); }
  function dropBook(s, o) { if (!confirm('Take this book off this phone?')) { picks(); return; } MINE.all(s.shelf || 'all').then(function (l) { var bk = l[(o.b || 1) - (o.srv ? o.srv.n : 0) - 1]; return bk ? MINE.drop(bk.id) : null; }).then(function () { o.b = 1; o.p = 1; load(); }, function () { picks(); }); }

  /* ───────── events: the island's own list, one a line: when | what | where ───────── */
  var events = {
    feed: function () { return '/settings'; },
    draw: function (k, d, s) {
      var y = k.head('EVENTS', s.place || '', phase(age(today()))) + 8, l = String(d.events || '').split('\n').map(function (x) { return x.split('|').map(function (q) { return q.trim(); }); }).filter(function (x) { return x[0] || x[1]; }).slice(0, 12);
      if (!l.length) { y += 60; k.txt('COMING SOON', M, y, '700 44px ' + SANS); y += 30; }
      l.forEach(function (e, i) { k.box(M, y, W - 2 * M, i ? 1 : 3); y += 12;
        if (e[0]) { k.txt(e[0].toUpperCase(), M, y + 20, '700 20px ' + MONO); y += 28; }
        y += k.wrap(e[1] || '', M, y + 26, '700 28px ' + SANS, W - 2 * M, 33) + 6;
        if (e[2]) { k.fit(e[2].toUpperCase(), M, y + 18, '500', 18, W - 2 * M, MONO); y += 28; } y += 8; });
      k.box(M, y, W - 2 * M, 3);
      return k.foot(y, 'https://novel.global/x#' + s.id, '', '');
    }
  };

  /* ───────── tarot: the major cards ───────── */
  var MAJOR = [['0', 'THE FOOL', 'BEGINNINGS · LEAP · TRUST'], ['I', 'THE MAGICIAN', 'WILL · SKILL · FOCUS'], ['II', 'THE HIGH PRIESTESS', 'INTUITION · QUIET · INNER VOICE'], ['III', 'THE EMPRESS', 'GROWTH · CARE · PLENTY'],
    ['IV', 'THE EMPEROR', 'STRUCTURE · ORDER · STEADINESS'], ['V', 'THE HIEROPHANT', 'TRADITION · TEACHING · BELONGING'], ['VI', 'THE LOVERS', 'CHOICE · UNION · VALUES'], ['VII', 'THE CHARIOT', 'DRIVE · DIRECTION · RESOLVE'],
    ['VIII', 'STRENGTH', 'COURAGE · PATIENCE · GENTLENESS'], ['IX', 'THE HERMIT', 'SOLITUDE · SEARCH · INNER LIGHT'], ['X', 'WHEEL OF FORTUNE', 'CYCLES · CHANGE · CHANCE'], ['XI', 'JUSTICE', 'FAIRNESS · TRUTH · BALANCE'],
    ['XII', 'THE HANGED MAN', 'PAUSE · SURRENDER · NEW VIEW'], ['XIII', 'DEATH', 'ENDINGS · RELEASE · RENEWAL'], ['XIV', 'TEMPERANCE', 'BALANCE · MIXING · MODERATION'], ['XV', 'THE DEVIL', 'HABITS · TIES · DESIRE'],
    ['XVI', 'THE TOWER', 'UPHEAVAL · SUDDEN TRUTH · CLEARING'], ['XVII', 'THE STAR', 'HOPE · HEALING · CALM'], ['XVIII', 'THE MOON', 'DREAMS · THE UNKNOWN · INSTINCT'], ['XIX', 'THE SUN', 'JOY · CLARITY · WARMTH'],
    ['XX', 'JUDGEMENT', 'CALLING · RECKONING · REBIRTH'], ['XXI', 'THE WORLD', 'COMPLETION · WHOLENESS · ARRIVAL']];
  var TSUIT = ['WANDS', 'CUPS', 'SWORDS', 'PENTACLES'], TRANK = ['ACE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'PAGE', 'KNIGHT', 'QUEEN', 'KING'];
  var TPAGE = [[0, 20], [20, 40], [40, 59], [59, 78]];
  function tsuit(g, st, cx, cy, r) { g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineWidth = Math.max(2, r * 0.12); g.beginPath();
    if (st === 0) { g.fillRect(cx - r * 0.1, cy - r, r * 0.2, r * 2); g.ellipse(cx + r * 0.32, cy - r * 0.35, r * 0.28, r * 0.12, -0.6, 0, 7); g.fill(); }
    if (st === 1) { g.moveTo(cx - r * 0.7, cy - r * 0.8); g.lineTo(cx + r * 0.7, cy - r * 0.8); g.quadraticCurveTo(cx + r * 0.7, cy + r * 0.15, cx, cy + r * 0.15); g.quadraticCurveTo(cx - r * 0.7, cy + r * 0.15, cx - r * 0.7, cy - r * 0.8); g.fill(); g.fillRect(cx - r * 0.08, cy + r * 0.1, r * 0.16, r * 0.6); g.fillRect(cx - r * 0.45, cy + r * 0.7, r * 0.9, r * 0.16); }
    if (st === 2) { g.fillRect(cx - r * 0.08, cy - r, r * 0.16, r * 1.5); g.fillRect(cx - r * 0.5, cy + r * 0.45, r, r * 0.14); g.fillRect(cx - r * 0.1, cy + r * 0.55, r * 0.2, r * 0.35); g.arc(cx, cy + r * 0.95, r * 0.14, 0, 7); g.fill(); }
    if (st === 3) { g.arc(cx, cy, r * 0.85, 0, 7); g.stroke(); g.beginPath(); for (var i = 0; i <= 5; i++) { var a = -Math.PI / 2 + i * 4 * Math.PI / 5; if (i) g.lineTo(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75); else g.moveTo(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75); } g.stroke(); }
  }
  function tarotCard(k, n, x, y, w, h) {
    var g = k.g, mj = n < 22, st = mj ? -1 : Math.floor((n - 22) / 14), rk = mj ? 0 : (n - 22) % 14;
    k.box(x, y, w, h); g.fillStyle = '#fff'; g.fillRect(x + 3, y + 3, w - 6, h - 6); k.box(x + 7, y + 7, w - 14, h - 14); g.fillStyle = '#fff'; g.fillRect(x + 8, y + 8, w - 16, h - 16);
    k.fit(mj ? MAJOR[n][0] : (rk < 10 ? String(rk + 1).replace(/^1$/, 'A') : (rk === 11 ? 'KN' : TRANK[rk].slice(0, 1))), x + w / 2, y + 30, '700', 18, w - 24, SANS, 'center');
    var pw = w - 28, ph = h * 0.6, own = panel(k, 't' + n, mj ? ['maze', 'crack', 'spots', 'lines', 'worms', 'eyes'][n % 6] : ['lines', 'spots', 'crack', 'eyes'][st], x + 14, y + 40, pw, ph, n + 5);
    if (!own) { disc(g, x + w / 2, y + 40 + ph / 2, Math.min(pw, ph) * 0.24); if (mj) k.fit(MAJOR[n][0] === '0' ? '0' : MAJOR[n][0], x + w / 2, y + 40 + ph / 2 + 9, '700', 26, Math.min(pw, ph) * 0.4, SANS, 'center'); else tsuit(g, st, x + w / 2, y + 40 + ph / 2, Math.min(pw, ph) * 0.14); }
    k.fit(mj ? MAJOR[n][1] : TRANK[rk] + ' OF ' + TSUIT[st], x + w / 2, y + h - 18, '600', 13, w - 30, SANS, 'center');
  }
  var tarot = {
    opts: [['again', 'AGAIN'], ['today', 'TODAY'], ['keep', 'KEEP'], ['kept', 'KEPT'], ['deck', 'DECK'], ['art', 'ART', false]],
    pages: 4,
    act: function (a, s, o) {
      /* up to five drawn cards kept on this phone; a sixth asks to clear them first */
      if (a === 'keep') { var l = tkept(), cur = o.i == null ? seed(today() + s.id, 22) : o.i; o.spread = false;
        if (l.indexOf(cur) >= 0) { S.after = 'KEPT ' + l.length + '/5'; return true; }
        if (l.length >= 5) { if (!confirm('Five are kept. Clear all five and start again?')) return false; l = []; }
        l.push(cur); tkeep(l); S.after = 'KEPT ' + l.length + '/5'; return true; }
      if (a === 'kept') { o.spread = !o.spread && tkept().length > 0; o.deck = false; S.after = o.spread ? tkept().length + '/5' : ''; return true; }
      o.spread = false; if (a === 'deck') { o.page = o.deck ? (o.page + 1) % 4 : 0; o.deck = true; return true; } o.deck = false; if (a === 'today') o.i = null; else { var i; do { i = Math.floor(Math.random() * 22); } while (i === o.i); o.i = i; } return true; },
    draw: function (k, d, s, o) {
      if (o.deck) { var pg = o.page || 0, r0 = TPAGE[pg], y0 = 8, cw = 156, ch = 252;
        for (var n = r0[0]; n < r0[1]; n++) { var j = n - r0[0]; tarotCard(k, n, 12 + (j % 3) * (cw + 10), y0 + Math.floor(j / 3) * (ch + 10), cw, ch); }
        return y0 + Math.ceil((r0[1] - r0[0]) / 3) * (ch + 10) + 6; }
      if (o.spread) { var yy = 8; tkept().forEach(function (n, j) { if (j) { for (var xx = M; xx < W - M; xx += 14) k.g.fillRect(xx, yy + 10, 7, 2); yy += 24; } yy = bigTarot(k, n, yy) - 8; }); return yy + 8; }
      return bigTarot(k, o.i == null ? seed(today() + s.id, 22) : o.i, 8);
    }
  };
  function tkept() { try { var l = JSON.parse(localStorage.getItem('da.tarot.kept') || '[]'); return Array.isArray(l) ? l.filter(function (n) { return n >= 0 && n < 22; }).slice(0, 5) : []; } catch (e) { return []; } }
  function tkeep(l) { try { localStorage.setItem('da.tarot.kept', JSON.stringify(l)); } catch (e) { /* this visit */ } }
  function bigTarot(k, i, y) { var c = MAJOR[i];
      /* the card itself, the paper's full width: its art large, its name and words under it */
      var x = 6, w = W - 12, h = 840;
      k.box(x, y, w, h); k.g.fillStyle = '#fff'; k.g.fillRect(x + 5, y + 5, w - 10, h - 10); k.box(x + 14, y + 14, w - 28, h - 28); k.g.fillStyle = '#fff'; k.g.fillRect(x + 16, y + 16, w - 32, h - 32);
      k.fit(c[0], W / 2, y + 62, '700', 34, w - 60, SANS, 'center');
      if (!panel(k, 't' + i, ['maze', 'crack', 'spots', 'lines', 'worms', 'eyes'][i % 6], x + 28, y + 84, w - 56, 540, i + 5)) { disc(k.g, W / 2, y + 354, 140); k.fit(c[0], W / 2, y + 404, '700', 140, 220, SANS, 'center'); }
      k.fit(c[1], W / 2, y + 690, '700', 40, w - 60, SANS, 'center');
      k.fit(c[2], W / 2, y + 740, '600', 19, w - 60, MONO, 'center');
      k.box(x + 60, y + 772, w - 120, 2);
      return y + h + 8;
  }

  /* ───────── card art: the hand-cut textures, or a person's own picture, dithered to dots ───────── */
  var rnd = function (sd) { var s = sd || 1; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  function noise2(seed) { var r = rnd(seed), G = []; for (var i = 0; i < 64 * 64; i++) G.push(r());
    var at = function (x, y) { return G[((y & 63) * 64) + (x & 63)]; }, sm = function (t) { return t * t * (3 - 2 * t); };
    return function (x, y) { var xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi), a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }; }
  function pattern(g, w, h, kind, fg, bg, seed) { var r = rnd(seed || 3); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.strokeStyle = fg;
    if (kind === 'maze' || kind === 'crack') { var S = 2, W = Math.ceil(w / S), H = Math.ceil(h / S);
      if (kind === 'maze') { var n1 = noise2(seed), n2 = noise2(seed + 9); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var v = n1(x / 9, y / 9) * 0.7 + n2(x / 4, y / 4) * 0.3, f = (v * 9) % 1; if (f < 0.13) g.fillRect(x * S, y * S, S, S); } return; }
      var P = []; for (var k = 0; k < Math.round(w * h / 420); k++) P.push([r() * w, r() * h]);
      for (var y2 = 0; y2 < H; y2++) for (var x2 = 0; x2 < W; x2++) { var px = x2 * S, py = y2 * S, d1 = 1e9, d2 = 1e9; for (var q = 0; q < P.length; q++) { var dx = P[q][0] - px, dy = P[q][1] - py, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        if (Math.sqrt(d2) - Math.sqrt(d1) > 2.6) g.fillRect(px, py, S, S); } return; }
    if (kind === 'spots') { for (var i = 0; i < w * h / 90; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 1.5 + r() * 4, 1.2 + r() * 3.4, r() * 3, 0, 7); g.fill(); } return; }
    if (kind === 'lines') { g.lineWidth = 1.6; for (var yy = 3; yy < h; yy += 5.2) { g.beginPath(); for (var xx = 0; xx <= w; xx += 4) { var yv = yy + Math.sin(xx * 0.03 + yy * 0.2) * 1.4; if (xx) g.lineTo(xx, yv); else g.moveTo(xx, yv); } g.stroke(); } return; }
    if (kind === 'worms') { g.lineCap = 'round'; for (var j = 0; j < w * h / 520; j++) { var x0 = r() * w, y0 = r() * h, a = r() * 6.3, L = 8 + r() * 16; g.lineWidth = 4.6; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a + 1) * L, y0 + Math.sin(a + 1) * L, x0 + Math.cos(a) * L * 1.6, y0 + Math.sin(a) * L * 1.6); g.stroke(); g.save(); g.strokeStyle = bg; g.lineWidth = 1.6; g.stroke(); g.restore(); } return; }
    if (kind === 'eyes') { for (var e = 0; e < w * h / 700; e++) { var ex = 6 + r() * (w - 12), ey = 5 + r() * (h - 10), s = 3 + r() * 2.2; g.beginPath(); g.moveTo(ex - s, ey); g.quadraticCurveTo(ex, ey - s * 0.9, ex + s, ey); g.quadraticCurveTo(ex, ey + s * 0.9, ex - s, ey); g.fill(); g.save(); g.fillStyle = bg; g.beginPath(); g.arc(ex + (r() - 0.5) * s * 0.6, ey, s * 0.32, 0, 7); g.fill(); g.restore(); } } }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], ART = {}, ARTK = '', HITS = [];
  function artLoad(id, done) { ARTK = 'da.art.' + id; ART = {}; var m = {}; try { m = JSON.parse(localStorage.getItem(ARTK) || '{}') || {}; } catch (e) { m = {}; }
    Object.keys(m).forEach(function (key) { var im = new Image(); im.onload = function () { ART[key] = im; if (done) done(); }; im.src = m[key]; }); }
  function artSave(key, url) { var m = {}; try { m = JSON.parse(localStorage.getItem(ARTK) || '{}') || {}; } catch (e) { m = {}; } if (url) m[key] = url; else delete m[key];
    try { localStorage.setItem(ARTK, JSON.stringify(m)); return true; } catch (e) { return false; } }
  function panel(k, key, kind, x, y, w, h, sd) {
    var g = k.g; x = R(x); y = R(y); w = R(w); h = R(h); if (k.hits) k.hits.push({ key: key, x: x, y: y + (k.dy || 0), w: w, h: h });
    var im = ART[key];
    if (im) { var c = document.createElement('canvas'); c.width = w; c.height = h; var q = c.getContext('2d', { willReadFrequently: true }), s = Math.max(w / im.width, h / im.height);
      q.fillStyle = '#fff'; q.fillRect(0, 0, w, h); q.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s);
      var id = q.getImageData(0, 0, w, h), Lp = window.THERMAL.luma(id.data, w * h); window.THERMAL.ready(Lp, w, h, CQ);
      for (var i = 0, j = 0; i < Lp.length; i++, j += 4) { id.data[j] = id.data[j + 1] = id.data[j + 2] = Lp[i]; id.data[j + 3] = 255; } q.putImageData(id, 0, 0);
      g.drawImage(c, x, y); PICS.push([x, y + (k.dy || 0), w, h]);
      return true; }
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); pattern(g, w, h, kind, '#000', '#fff', sd || 3); g.restore(); return false;
  }
  function disc(g, cx, cy, r) { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke(); }

  /* ───────── playing cards ───────── */
  var RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUIT = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
  function suit(g, kind, cx, cy, s) {
    g.save(); g.translate(cx, cy); g.scale(s, s); g.beginPath();
    if (kind === 1 || kind === 0) { var f = kind === 0 ? -1 : 1; g.scale(1, f); g.moveTo(0, 0.9); g.bezierCurveTo(-0.2, 0.6, -1, 0.15, -1, -0.35); g.bezierCurveTo(-1, -0.9, -0.25, -1.05, 0, -0.55); g.bezierCurveTo(0.25, -1.05, 1, -0.9, 1, -0.35); g.bezierCurveTo(1, 0.15, 0.2, 0.6, 0, 0.9); g.scale(1, f); }
    if (kind === 2) { g.moveTo(0, -1); g.lineTo(0.72, 0); g.lineTo(0, 1); g.lineTo(-0.72, 0); g.closePath(); }
    if (kind === 3) { g.arc(0, -0.5, 0.42, 0, 7); g.moveTo(-0.45 + 0.42, 0.12); g.arc(-0.45, 0.12, 0.42, 0, 7); g.moveTo(0.45 + 0.42, 0.12); g.arc(0.45, 0.12, 0.42, 0, 7); }
    if (kind === 0 || kind === 3) { g.moveTo(-0.12, 0.2); g.lineTo(-0.35, 1); g.lineTo(0.35, 1); g.lineTo(0.12, 0.2); }
    g.restore();
    if (kind === 1 || kind === 2) { g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); } else { g.fillStyle = '#000'; g.fill(); }
  }
  function playCard(k, c, x, y, w, h, full) {
    var g = k.g, r = RANK[c % 13], st = Math.floor(c / 13);
    k.box(x, y, w, h); g.fillStyle = '#fff'; g.fillRect(x + 3, y + 3, w - 6, h - 6);
    var px = R(w * 0.2); k.txt(r, x + 10, y + 10 + px, '700 ' + px + 'px ' + SANS); suit(g, st, x + 10 + px * 0.32, y + 30 + px * 1.25, px * 0.3);
    g.save(); g.translate(x + w, y + h); g.rotate(Math.PI); k.txt(r, 10, 10 + px, '700 ' + px + 'px ' + SANS); suit(g, st, 10 + px * 0.32, 30 + px * 1.25, px * 0.3); g.restore();
    var pw = w * (full ? 0.86 : 0.62), ph = h * (full ? 0.44 : 0.56), own = panel(k, 'c' + c, ['maze', 'spots', 'crack', 'worms'][st], x + (w - pw) / 2, y + (h - ph) / 2, pw, ph, c + 11);
    if (!own) { disc(g, x + w / 2, y + h / 2, w * 0.2); suit(g, st, x + w / 2, y + h / 2, w * 0.12); }
  }
  /* business: the card is the receipt. 80 mm across, cut 55 mm long: the printer leaves about 15 mm above the first line (head to cutter),
     so the picture is 30 mm of card and 10 mm of paper, then a cut straight after; PRINT sends three, each cut on its own */
  var BZ = { w: 512, h: 213, foot: 71 };
  function bizText() { try { return JSON.parse(localStorage.getItem('da.biz') || '[]') || []; } catch (e) { return []; } }
  /* a picture as solid ink at the size it prints: drawn smooth, then every dot a fifth covered or more is black, so thin lines hold */
  function inkImg(g, im, x, y, w, h) { w = R(w); h = R(h); if (w < 1 || h < 1) return; var c = document.createElement('canvas'); c.width = w; c.height = h; var q = c.getContext('2d', { willReadFrequently: true });
    q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(im, 0, 0, w, h); var d = q.getImageData(0, 0, w, h).data; g.fillStyle = '#000';
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { var i = (yy * w + xx) * 4, l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (d[i + 3] / 255 * (255 - l) / 255 > 0.2) g.fillRect(R(x) + xx, R(y) + yy, 1, 1); } }
  function bzArt(k, key, x, y, w, h, light) {
    if (k.hits) k.hits.push({ key: key, x: R(x), y: R(y), w: R(w), h: R(h) });
    if (!ART[key]) return false; var hs = k.hits; k.hits = null; panel(k, key, 'spots', x, y, w, h, 3); k.hits = hs;
    if (light) { var g = k.g; g.fillStyle = '#fff'; for (var yy = R(y); yy < R(y + h); yy++) for (var xx = R(x); xx < R(x + w); xx++) if (xx % 2 || yy % 2) g.fillRect(xx, yy, 1, 1); }
    return true;
  }
  function bzFit(g, s, wt, px, max, fam) { g.font = wt + ' ' + px + 'px ' + fam; while (px > 12 && g.measureText(s).width > max) { px--; g.font = wt + ' ' + px + 'px ' + fam; } return px; }
  /* the novel.global mark in two greys: the square half ink, the sun in light lines */
  function ngMark(k, x, y, s) { var g = k.g; k.dots(x, y, s, s); g.fillStyle = '#000'; var cx = x + s * 1.95, cy = y + s / 2, r = s * 0.53;
    for (var my = R(cy - r); my <= cy + r; my += 2) for (var mx = R(cx - r); mx <= cx + r; mx += 2) if (((mx >> 1) + (my >> 1)) % 2 === 0 && (mx - cx) * (mx - cx) + (my - cy) * (my - cy) <= r * r) g.fillRect(mx, my, 2, 1); }
  function bizCard(k, o) {
    var g = k.g, w = BZ.w, h = BZ.h, t = bizText(), nm = t[0] || 'your name', ro = t[1] || 'what you do', ct = t[2] || 'where to find you', L = o.bl || 0;
    if (L === 0) { var bh = 104; if (!bzArt(k, 'bg', 0, 0, w, bh)) k.box(0, 0, w, bh);
      var px = bzFit(g, nm, '700', 36, w - 140, SANS), nw = g.measureText(nm).width; k.box(8, bh - 24 - px, nw + 20, px + 14); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(nm, 18, bh - 20);
      bzArt(k, 'logo', w - 96, 12, 84, 80);
      k.dots(12, bh + 12, w - 24, 4); k.fit(ro.toUpperCase(), 12, bh + 50, '700', 18, w - 24, MONO); k.fit(ct, 12, h - 12, '600', 17, w - 24, MONO); }
    if (L === 1) { bzArt(k, 'bg', 0, 0, w, h, true);
      k.fit(nm, 196, 46, '700', 30, w - 208, SANS); k.fit(ro, 196, 78, '600', 20, w - 208, SANS); k.fit(ct, 196, h - 14, '600', 16, w - 208, MONO);
      if (!bzArt(k, 'logo', 12, h - 96, 160, 84)) ngMark(k, 12, h - 40, 26); }
    if (L === 2) { var ph = 124, pw = R((w - 40) / 3);
      if (!bzArt(k, 'bg', 12, 8, w - 24, ph)) for (var i = 0; i < 3; i++) k.dots(12 + i * (pw + 8), 8, pw, ph);
      else { g.fillStyle = '#fff'; g.fillRect(12 + pw, 8, 8, ph); g.fillRect(20 + 2 * pw, 8, 8, ph); }
      bzArt(k, 'logo', R(w / 2 - 40), R(8 + ph / 2 - 40), 80, 80);
      k.fit(nm, 12, ph + 50, '700', 20, pw, SANS); k.fit(ro, 20 + pw, ph + 50, '600', 16, pw, SANS); k.fit(ct, 28 + 2 * pw, ph + 50, '600', 14, pw, MONO);
      k.box(12, ph + 66, w - 24, 2); }
  }
  /* the novel.global card: the mark and the name; on the left what novel.global made; on the right its partners.
     Both lists from admin (settings 'bizcard'); a partner starting with / is a logo on the site, anything else is set in type */
  var NGB = { list: ['I W.I.S.H.™ framework', 'PoP™ Proof of Presence', 'Island Archipelagos OS', 'LAN parties', 'bluepaper strategy', 'solar thermal printer from e-waste'],
    partners: ['/logos/rmit.png', '/logos/inaturalist.png', '/logos/blue4est.png', 'Raspberry Pi'] }, NGL = {}, NGF = false;
  function ngLoad() { if (NGF) return; NGF = true;
    var pics = function () { NGB.partners.forEach(function (p) { if (p[0] !== '/' || NGL[p]) return; var im = new Image(); NGL[p] = 1; im.onload = function () { NGL[p] = im; if (S.ready) paint(); }; im.onerror = function () { NGL[p] = 0; }; im.src = p; }); };
    fetch('/api/settings').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { var b = JSON.parse(j.bizcard || '{}'); if (b.list && b.list.length) NGB.list = b.list.slice(0, 7); if (b.partners && b.partners.length) NGB.partners = b.partners.slice(0, 5); } catch (e) { /* the defaults */ } pics(); if (S.ready) paint(); }, pics); }
  function ngCard(k) {
    ngLoad(); var g = k.g, w = BZ.w, h = BZ.h, L = NGB.list, P = NGB.partners;
    ngMark(k, 10, 6, 24); k.txt('novel.global', 82, 28, '700 27px ' + SANS); k.box(10, 40, w - 20, 2);
    var dx = 312, top = 50, lh = Math.min(28, Math.floor((h - top) / Math.max(L.length, 1)));
    L.forEach(function (t, i) { k.fit(t, 10, R(top + lh * (i + 0.5) + 6), '600', 16, dx - 22, SANS); });
    k.box(dx, top + 6, 1, h - top - 8);
    var px = dx + 16, pw = w - 10 - px, n = Math.max(P.length, 1), sh = Math.floor((h - top) / n);
    P.forEach(function (p, i) { var y = top + i * sh, im = NGL[p], bh = Math.min(/blue4est/.test(p) ? 36 : 28, sh - 6);
      if (im && im.width) { var sc = Math.min(bh / im.height, pw / im.width); inkImg(g, im, px, y + (sh - im.height * sc) / 2, im.width * sc, im.height * sc); }
      else if (p[0] !== '/') k.fit(p, px, R(y + sh / 2 + 7), '700', 19, pw, SANS); });
  }
  /* playing cards: the whole deck, thirteen to a print, four prints. DECK turns the page; PRINT sends all four. BUSINESS: one card, three cut; hold it for the novel.global card */
  var cards = {
    opts: [['deck', 'DECK'], ['biz', 'BUSINESS'], ['art', 'ART', false]], only: true,
    pages: 4, init: function (o) { o.deck = true; o.page = 0; },
    act: function (a, s, o) { if (a === 'deck') { o.page = o.deck ? ((o.page || 0) + 1) % 4 : o.page || 0; o.deck = true; o.biz = o.ng = false; return true; }
      if (a === 'biz') { o.bl = o.biz && !o.ng ? (o.bl + 1 + Math.floor(Math.random() * 2)) % 3 : Math.floor(Math.random() * 3); o.biz = true; o.ng = o.deck = false; return true; } return false; },
    hold: { biz: function (o) { o.biz = o.ng = true; o.deck = false; } },
    draw: function (k, d, s, o) {
      if (o.biz) { if (o.ng) ngCard(k); else bizCard(k, o); return BZ.h + BZ.foot; }
      var pg = o.page || 0, y0 = 8, cw = 156, ch = 218;
      for (var c = 0; c < 13; c++) playCard(k, pg * 13 + c, 12 + (c % 3) * (cw + 10), y0 + Math.floor(c / 3) * (ch + 10), cw, ch);
      return y0 + 5 * (ch + 10) + 6; }
  };

  /* ───────── the pass: today's mark and a one-use code, left by the printer ───────── */
  var EMO = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  function markDots(k, e, cx, cy, s) {
    var c = document.createElement('canvas'); c.width = c.height = s; var g = c.getContext('2d', { willReadFrequently: true });
    g.font = R(s * 0.82) + 'px ' + EMO; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, s / 2, s * 0.54);
    var p = g.getImageData(0, 0, s, s).data, B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; k.g.fillStyle = '#000';
    for (var y = 0; y < s; y++) for (var x = 0; x < s; x++) { var i = (y * s + x) * 4, a = p[i + 3] / 255; if (a < 0.3) continue;
      var l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255; if (l * 15.5 < B[(y % 4) * 4 + (x % 4)] + 2) k.g.fillRect(cx - s / 2 + x, cy - s / 2 + y, 1, 1); }
  };
  /* the one Irukandji, as line */
  var IRUK = ['M12.6 31C12.2 18.2 21.2 9.4 32.3 9.6c10.8.2 19.4 8.8 19 21.1', 'M12.4 31.2c7.6 3 31.4 3.1 39-.5', 'M15.4 21.6c8.4 2.4 25 2.5 33.2-.4', 'M32.1 9.9c-6.2 5.8-6.9 15.6-5.6 22.6', 'M32.6 9.8c6.1 6.2 6.6 16 5.3 22.8',
    'M18.8 33.2c-1.9 5.4 1.9 9.4-.6 15.2 1.4 2.8.5 5-.4 7', 'M27 34.3c.9 5.6-1.1 9.6.4 15.6-.7 2.4-.2 4.4.6 6.4', 'M37 34.4c-.9 5.5 1.2 9.6-.3 15.4.8 2.5.2 4.6-.6 6.5', 'M45.4 33c1.8 5.5-1.8 9.5.7 15.3-1.4 2.8-.4 5 .4 7'];
  var pass = {
    opts: [['p1', 'ONE'], ['p5', 'FIVE']],
    act: function (a, s, o) { o.n = a === 'p5' ? 5 : 1; return true; },
    get: function () { return keeper(JSON.stringify({ action: 'look' })); },
    send: function (head, o) { return keeper(JSON.stringify({ action: 'passes', n: o.n || 1, escpos: head })); },
    draw: function (k, d, s, o) {
      /* a contact card: a double frame, the stamp, the island in a solid block, the day's word in a band; the printer adds the code under it */
      var g = k.g, m = d.mark || { w: '' }, x0 = M + 2, y0 = 6, w = W - 2 * M - 4, h = 236;
      k.box(x0, y0, w, h); g.fillStyle = '#fff'; g.fillRect(x0 + 6, y0 + 6, w - 12, h - 12);
      k.box(x0 + 11, y0 + 11, w - 22, h - 22); g.fillStyle = '#fff'; g.fillRect(x0 + 13, y0 + 13, w - 26, h - 26);
      var cx = x0 + 98, cy = y0 + h / 2, rx = 70, ry = 96;
      g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - ry); g.lineTo(cx + rx, cy); g.lineTo(cx, cy + ry); g.lineTo(cx - rx, cy); g.closePath(); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, cy - ry + 9); g.lineTo(cx + rx - 7, cy); g.lineTo(cx, cy + ry - 9); g.lineTo(cx - rx + 7, cy); g.closePath(); g.stroke();
      k.txt('8', cx, cy - ry + 40, '400 30px ' + TTY, 'center'); k.txt('8', cx - rx + 22, cy + 9, '400 30px ' + TTY, 'center'); k.txt('8', cx + rx - 22, cy + 9, '400 30px ' + TTY, 'center');
      g.save(); g.translate(cx, cy + 4); g.scale(1.45, 1.45); g.translate(-32, -33); g.lineWidth = 2.3; g.lineCap = 'round'; g.lineJoin = 'round';
      IRUK.forEach(function (q, i) { g.setLineDash(i > 4 ? [0.2, 3.6] : []); g.stroke(new Path2D(q)); }); g.restore(); g.setLineDash([]);
      var bx = cx + rx + 22, bw = x0 + w - 24 - bx, nm = String(d.name || 'ISLAND').toUpperCase();
      k.box(bx, y0 + 30, bw, 92); g.fillStyle = '#fff'; g.font = '400 92px ' + TTY; var px = 92; while (px > 30 && g.measureText(nm).width > bw - 20) { px -= 2; g.font = '400 ' + px + 'px ' + TTY; }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(nm, bx + bw / 2, y0 + 76 + px * 0.3);
      k.box(bx, y0 + 132, bw, 40); g.fillStyle = '#fff'; g.font = '400 40px ' + TTY; px = 40; var mw = String(m.w || '').toUpperCase().split('').join(' ');
      while (px > 18 && g.measureText(mw).width > bw - 16) { px -= 2; g.font = '400 ' + px + 'px ' + TTY; } g.fillText(mw, bx + bw / 2, y0 + 152 + px * 0.32); g.textAlign = 'left';
      return y0 + h + 14;
    }
  };
  function keeper(b) {
    var q = new URLSearchParams(location.search), pr = (q.get('p') || '').replace(/[^\w-]/g, ''), adm = '', key = '';
    try { adm = sessionStorage.getItem('da.admin') || ''; } catch (e) { /* none */ }
    try { key = JSON.parse(localStorage.getItem('da.hm.key') || '""') || ''; } catch (e) { /* none */ }
    var url = adm && pr ? '/api/admin/printers/' + pr : key ? '/api/island' : ''; if (!url) return Promise.reject(new Error('key'));
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (adm && pr ? adm : key) }, body: b })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.status = r.status; e.wait = j.wait; throw e; } return j; }); });
  }

  /* ───────── SPECIES LIST: a checklist to go out with. The month's birds (the same ten for everyone), the season, ten local at
     random, the curated (set on the approval page), or all that is spotted; ticked here, on the radio's guide or on any species
     card. PRINT puts it on paper with a box for each; SHARE takes what is spotted to the card's talk ───────── */
  var SPF = null;
  function fieldDb() { if (!SPF) SPF = Promise.all([fetch('base-db.json').then(function (r) { return r.json(); }), fetch('/api/settings').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })])
    .then(function (r) { var cur = String(r[1].species || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); try { if (cur.length) localStorage.setItem('da.species.cur', JSON.stringify(cur)); else localStorage.removeItem('da.species.cur'); } catch (e) { /* none */ } return { F: (r[0] && r[0].field) || [], cur: cur }; });
    return SPF; }
  var SPK = { local: 'LOCAL 10', season: 'SEASON', birds: 'BIRDS', curated: 'CURATED', added: 'ADDED', mine: 'SPOTTED', all: 'GUIDE', shared: 'SHARED' };
  function spList(d, o) { var SP = window.SPOT, F = d.F || []; if (!SP) return [];
    if (o.k === 'local') { if (!o.ids) { var h = SP.hunt(); o.ids = h && h.k === 'local' && h.ids ? h.ids : SP.list('local', F).map(function (f) { return f.id; }); } var by = {}; SP.pool(F).forEach(function (f) { by[f.id] = f; }); return SP.apply('local', o.ids.map(function (id) { return by[id]; }).filter(Boolean), F); }
    return SP.list(o.k, F, d.cur); }
  /* the paper is the list: each row's box ticks it, its name opens its entry, × takes it off; a search shows what can go on it */
  var SPQ = { q: '', found: [], fq: '', t: 0, open: '' }, SPH = [];
  var spCap = function (t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  function spCands() { var SP = window.SPOT, d = (S && S.data) || {}, q = SPQ.q.trim().toLowerCase(); if (!SP || !S || !S.o || q.length < 2) return null;
    var P = SP.pool(d.F || []), on = {}, have = {}; spList(d, S.o).forEach(function (f) { on[f.id] = 1; }); P.forEach(function (x) { have[String(x.n || '').toLowerCase()] = 1; have[String(x.cn || '').toLowerCase()] = 1; });
    return { l: P.filter(function (x) { return [x.cn, x.n, x.g, x.where].join(' ').toLowerCase().indexOf(q) >= 0; }).slice(0, 12).map(function (f) { return { f: f, on: !!on[f.id] }; }),
      web: q.length > 2 && SPQ.fq === SPQ.q.trim() ? SPQ.found.filter(function (t) { return !have[String(t.n).toLowerCase()]; }).slice(0, 6) : null, own: q.length > 2 && !have[q] ? SPQ.q.trim().slice(0, 60) : '' }; }
  /* an entry opened on the paper: the months it is about (filled) or sometimes (dotted), young (underlined), then what is known */
  function spEntry(k, f, y, all) { var g = k.g, x0 = M + 48, y0 = y;
    if (f.n && all) { k.fit(String(f.n), x0, y + 4, 'italic 400', 18, W - x0 - M, SANS); y += 24; }
    if (f.act) { var MO = 'JFMAMJJASOND'; for (var i = 0; i < 12; i++) { var bx = x0 + i * 36, a = f.act[i];
        if (a === 'A') k.box(bx, y - 4, 32, 26); else if (a === 'a') k.dots(bx, y - 4, 32, 26); else { g.lineWidth = 1; g.strokeStyle = '#000'; g.strokeRect(bx + 0.5, y - 3.5, 31, 25); }
        if (a === 'A') { g.fillStyle = '#fff'; g.font = '600 16px ' + MONO; g.textAlign = 'center'; g.fillText(MO[i], bx + 16, y + 15); g.textAlign = 'left'; } else if (a !== 'a') k.txt(MO[i], bx + 16, y + 15, '600 16px ' + MONO, 'center');
        if (f.brd && f.brd[i] === 'B') k.box(bx, y + 25, 32, 4); }
      y += 42; }
    [['WHERE', f.where], ['WATCH', f.event], ['AWARE', f.aware], ['HARM', f.harm], ['HELP', f.help], ['NOTE', f.note], ['CALL', f.call]].forEach(function (r) { if (!r[1]) return;
      k.txt(r[0], x0, y + 14, '600 13px ' + MONO); y += k.wrap(spCap(r[1]), x0 + 66, y + 15, '400 18px ' + SANS, W - x0 - 66 - M, 23) + 8; });
    return y - y0 + 6; }
  var species = {
    opts: [['local', 'LOCAL'], ['season', 'SEASON'], ['birds', 'BIRDS'], ['curated', 'CURATED'], ['added', 'ADDED'], ['mine', 'SPOTTED'], ['all', 'GUIDE'], ['shared', 'SHARED'], ['share', 'SHARE'], ['save', 'SAVE'], ['board', 'BOARD'], ['design', 'DESIGN']],
    init: function (o) { var h = window.SPOT && SPOT.hunt(); o.k = h && SPK[h.k] ? h.k : 'birds'; if (SPL) o.k = 'shared'; },
    local: function () { return fieldDb().then(function (d) { if (SPL && window.SPOT) { SPOT.take(SPL, d.F); SPL = ''; try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]l=[^&]*/, '').replace(/^&/, '?') + location.hash); } catch (e) { /* stays */ } } return d; }); },
    act: function (a, s, o) { if (a === 'share') { spShare(); return false; } if (a === 'save') { spSave(); return false; } if (a === 'board' || a === 'design') { spPlace(a); return false; }
      if (!SPK[a]) return false; if (a === 'local' && o.k === 'local') { o.ids = null; if (window.SPOT) SPOT.reset('local'); } o.k = a; SPQ.open = ''; return true; },
    draw: function (k, d, s, o) {
      var SP = window.SPOT, g = k.g, c = spCands(), all = o.k === 'all', rh = all ? 46 : 66, nw = W - 2 * M - 96; SPH = [];
      var y = k.head('SPECIES', c ? '+ ' + SPK[o.k] : o.k === 'birds' && SP ? 'BIRDS · ' + SP.mon() : SPK[o.k], phase(age(today()))) + 30;
      if (c) {
        var row = function (cn, sub, kind, ref, on) { var y0 = y - 16; g.lineWidth = 3; g.strokeStyle = '#000';
          if (on) k.box(M + 6, y - 2, 28, 28); else { g.setLineDash([6, 4]); g.strokeRect(M + 6, y - 2, 28, 28); g.setLineDash([]); k.txt('+', M + 20, y + 21, '600 26px ' + MONO, 'center'); }
          k.fit(String(cn), M + 48, y + 22, '700', 27, nw + 44, SANS); if (sub) k.fit(String(sub).toUpperCase(), M + 48, y + 46, '500', 15, nw + 44, MONO);
          y += 66; k.box(M + 48, y - 10, W - 2 * M - 48, 1); SPH.push({ kind: kind, ref: ref, y: y0, h: y - 10 - y0 }); };
        c.l.forEach(function (x) { row(x.f.cn, [x.f.n, x.f.event].filter(Boolean).join(' · '), 'pick', x.f.id, x.on); });
        if (c.web) c.web.forEach(function (t, i) { row(t.cn, t.n, 'web', i); }); else if (c.own) { k.txt('· · ·', M + 48, y + 18, '600 22px ' + MONO); y += 40; }
        if (c.own) row(c.own, '', 'own', 0);
        if (!SPH.length) { k.txt('—', M + 4, y + 10, '600 20px ' + MONO); y += 30; }
        return k.foot(y + 36, 'https://novel.global/x#species', '', 'FIELD GUIDE · NOVEL.GLOBAL');
      }
      var l = spList(d, o);
      if (!l.length) { k.txt(o.k === 'mine' ? 'NOTHING SPOTTED YET' : '—', M + 4, y + 10, '600 20px ' + MONO); y += 30; }
      l.forEach(function (f) { var y0 = y - (all ? 12 : 16), w;
        g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeRect(M + 6, y - 2, all ? 22 : 28, all ? 22 : 28);
        w = k.fit(String(f.cn), M + 48, y + (all ? 18 : 22), '700', all ? 22 : 27, nw, SANS);
        if (!all) k.fit([f.n, f.event].filter(Boolean).join(' · ').toUpperCase(), M + 48, y + 46, '500', 15, nw, MONO);
        y += rh; var op = SPQ.open === f.id; if (op) y += spEntry(k, f, y - (all ? 12 : 8), all);
        k.box(M + 48, y - 10, W - 2 * M - 48, 1); SPH.push({ kind: 'row', ref: f.id, y: y0, h: y - 10 - y0, w: w, cn: f.cn, tid: op && f.tid, top: rh }); });
      y += 10;
      return k.foot(y + 26, 'https://novel.global/x#species', '', 'FIELD GUIDE · NOVEL.GLOBAL');
    }
  };
  var SPL = (location.search.match(/[?&]l=([^&#]*)/) || [])[1] || '';
  var spBy = function (id) { var d = (S && S.data) || {}; return window.SPOT ? SPOT.pool(d.F || []).filter(function (f) { return f.id === id; })[0] : null; };
  /* the paper clean of a search, as a picture */
  function spClean() { if (SPQ.q) { SPQ.q = ''; var qi = $('#spq'); if (qi) qi.value = ''; paint(); } }
  function spBlob(cb) { spClean(); if (cv.toBlob) cv.toBlob(cb, 'image/png'); else cb(null); }
  function paperSave(name) { var st = $('#st'); if (!cv.toBlob) return; cv.toBlob(function (b) { if (!b) return; var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); if (st) st.textContent = 'SAVED'; }, 'image/png'); }
  function spSave() { spClean(); paperSave('species-' + S.o.k); }
  /* SHARE: the picture and its link where the phone can send them; else what is spotted, or the list, said in the card's talk; else the link copied */
  function spShare() { var SP = window.SPOT, st = $('#st'); if (!SP) return; var l = spList(S.data || {}, S.o), url = SP.link(l), got = SP.all(), sp = l.filter(function (f) { return got[f.id]; });
    spBlob(function (b) { var fl = null; try { fl = b && new File([b], 'species-' + S.o.k + '.png', { type: 'image/png' }); } catch (e) { fl = null; }
      if (fl && navigator.canShare && navigator.canShare({ files: [fl] })) { navigator.share({ files: [fl], title: 'SPECIES · ' + SPK[S.o.k], text: url }).catch(function () {}); return; }
      if (window.parent !== window) { var names = (sp.length ? sp : l).map(function (f) { return f.cn; }), head = (sp.length ? 'SPOTTED · ' : 'SPECIES · ' + SPK[S.o.k] + ' · ') + names.slice(0, 6).join(', ') + (names.length > 6 ? ' +' + (names.length - 6) : ''), say = url.length < 160 ? head.slice(0, 279 - url.length) + ' ' + url : head.slice(0, 280);
        if (!names.length) { if (st) st.textContent = 'TICK ONE'; return; }
        try { window.parent.postMessage({ ng: 'talk', sec: 'c.species.show', k: sp.length ? 'spot' : 'share', say: say }, location.origin); } catch (e) { /* alone */ } return; }
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { if (st) st.textContent = 'COPIED'; }, function () { prompt('', url); }); else prompt('', url); }); }
  /* BOARD pins the paper on the research board; DESIGN lays it on the design print's page, kept with what is there */
  function paperPlace(a, tag) { var st = $('#st'), u = cv.toDataURL('image/png');
    if (a === 'design') { try { window.parent.postMessage({ hm: 'remix', img: u, keep: 1 }, location.origin); } catch (e) { /* alone */ } return; }
    var q = []; try { q = JSON.parse(localStorage.getItem('da.rb.in') || '[]'); } catch (e) { q = []; } if (!Array.isArray(q)) q = [];
    q.push({ id: tag + ':' + Date.now().toString(36), img: u, tall: 1 }); try { localStorage.setItem('da.rb.in', JSON.stringify(q.slice(-12))); } catch (e) { if (st) st.textContent = 'FULL'; return; }
    if (window.parent !== window) { try { window.parent.postMessage({ hm: 'go', id: 'research' }, location.origin); } catch (e) { /* alone */ } } else location.href = 'research#b'; }
  function spPlace(a) { spClean(); paperPlace(a, 'sl:' + S.o.k); }
  /* the taps on the paper, laid over it where each row was drawn */
  function spMarks() { var pp = $('#paper'), ov = $('#spov'), SP = window.SPOT; if (!pp) return; var on = S.stack.kind === 'species' && SP;
    if (!ov) { if (!on) return; ov = document.createElement('div'); ov.id = 'spov'; pp.appendChild(ov); ov.addEventListener('click', spTap); }
    ov.hidden = !on; if (!on) return; var sx = cv.offsetWidth / cv.width, sy = cv.offsetHeight / cv.height, got = SP.all(), px = function (v, s) { return (v * s).toFixed(1) + 'px'; };
    ov.style.cssText = 'left:' + cv.offsetLeft + 'px;top:' + cv.offsetTop + 'px;width:' + cv.offsetWidth + 'px;height:' + cv.offsetHeight + 'px';
    ov.innerHTML = SPH.map(function (h, i) { var pos = 'top:' + px(h.y, sy) + ';height:' + px(h.h, sy);
      if (h.kind !== 'row') { var f = h.kind === 'pick' ? spBy(h.ref) : null, nm = f ? f.cn : h.kind === 'web' ? (SPQ.found[h.ref] || {}).cn : SPQ.q.trim(); return '<button type="button" class="sp-a" data-i="' + i + '" style="left:0;width:100%;' + pos + '" aria-label="Add ' + esc(nm) + '" title="Add"></button>'; }
      var has = !!got[h.ref], tall = px(Math.min(h.h, h.top), sy);
      return '<button type="button" class="sp-k' + (has ? ' on' : '') + '" data-i="' + i + '" style="left:0;width:' + px(M + 44, sx) + ';top:' + px(h.y, sy) + ';height:' + tall + '" aria-pressed="' + has + '" aria-label="Spotted: ' + esc(h.cn) + '"></button>' +
        '<button type="button" class="sp-o' + (has ? ' on' : '') + '" data-i="' + i + '" style="left:' + px(M + 44, sx) + ';width:' + px(W - 2 * M - 92, sx) + ';top:' + px(h.y, sy) + ';height:' + tall + ';--w:' + px(h.w || 0, sx) + '" aria-expanded="' + (SPQ.open === h.ref) + '" aria-label="' + esc(h.cn) + '"></button>' +
        '<button type="button" class="sp-x" data-i="' + i + '" style="right:0;width:' + px(48 + M, sx) + ';top:' + px(h.y, sy) + ';height:' + tall + '" aria-label="Take ' + esc(h.cn) + ' off" title="Take off">×</button>' +
        (h.tid ? '<a class="sp-l" href="https://www.inaturalist.org/taxa/' + (+h.tid) + '" target="_blank" rel="noopener" style="right:' + px(M, sx) + ';top:' + px(h.y + h.h - 34, sy) + '">iNaturalist ↗</a>' : ''); }).join(''); }
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function spTap(e) { var b = e.target.closest('button[data-i]'), SP = window.SPOT; if (!b || !SP) return; var h = SPH[+b.dataset.i]; if (!h) return; var k = S.o.k, qi = $('#spq');
    if (h.kind === 'row') { var f = spBy(h.ref) || { id: h.ref, cn: h.cn };
      if (b.classList.contains('sp-k')) { SP.set(f.id, f.cn); if (navigator.vibrate) navigator.vibrate(8); return; }
      if (b.classList.contains('sp-o')) { SPQ.open = SPQ.open === f.id ? '' : f.id; paint(); return; }
      if (b.classList.contains('sp-x')) { if (SPQ.open === f.id) SPQ.open = ''; if (k === 'local' && S.o.ids) S.o.ids = S.o.ids.filter(function (x) { return x !== f.id; }); SP.keep(k, f, false); return; } return; }
    var n = h.kind === 'pick' ? spBy(h.ref) : h.kind === 'web' ? SP.addMine(SPQ.found[h.ref] || {}) : SP.addMine({ cn: SPQ.q }); if (!n) return;
    SPQ.q = ''; if (qi) qi.value = ''; SPQ.open = n.id; if (k === 'local' && S.o.ids && S.o.ids.indexOf(n.id) < 0) S.o.ids = S.o.ids.concat(n.id); SP.keep(k, n, true); paint(); }
  function spKeys() { if (S.stack.kind !== 'species') return; var SP = window.SPOT, IN0 = window.parent !== window;
    [].forEach.call(document.querySelectorAll('#opts [data-a]'), function (b) { var a = b.dataset.a; if (SPK[a]) b.setAttribute('aria-pressed', String(a === S.o.k)); if (a === 'design') b.hidden = !IN0; if (a === 'shared') b.hidden = S.o.k !== 'shared' && !(SP && SP.edits('shared').add.length); });
    var pk = $('#pick'); if (!pk || !SP) return;
    if (!$('#spq')) { var qi = document.createElement('input'); qi.id = 'spq'; qi.type = 'search'; qi.autocomplete = 'off'; qi.placeholder = 'search or add'; qi.setAttribute('aria-label', 'Search the guide, or add a species to this list'); pk.appendChild(qi);
      qi.addEventListener('input', function () { SPQ.q = qi.value; clearTimeout(qi._p); qi._p = setTimeout(paint, 120); clearTimeout(SPQ.t); var q = SPQ.q.trim(); if (q.length > 2) SPQ.t = setTimeout(function () { SP.search(q).then(function (r) { SPQ.found = r; SPQ.fq = q; if (SPQ.q.trim() === q) paint(); }); }, 450); });
      qi.addEventListener('keydown', function (e) { if (e.key === 'Escape' && qi.value) { qi.value = ''; SPQ.q = ''; paint(); } }); }
    if (SPK[S.o.k] && !/^(mine|added|all|shared)$/.test(S.o.k)) { var ids = spList(S.data || {}, S.o).map(function (x) { return x.id; }), h0 = SP.hunt(); if (!h0 || h0.k !== S.o.k || String(h0.ids) !== String(ids)) SP.hunt({ k: S.o.k, ids: ids, at: Date.now() }); } }
  addEventListener('da-spot', function () { if (S && S.stack && S.stack.kind === 'species' && S.ready) { clearTimeout(spKeys._t); spKeys._t = setTimeout(paint, 16); } });
  addEventListener('resize', function () { if (S && S.stack && S.ready) { if (S.stack.kind === 'species') spMarks(); if (S.stack.kind === 'tape') tpKeys(); } });

  /* the paper as long as the list it carries */
  Object.defineProperty(species, 'tall', { get: function () { var c = S && S.stack ? spCands() : null, n = c ? c.l.length + (c.web ? c.web.length : 1) + 1 : S && S.data ? spList(S.data, S.o).length : 10; return 700 + n * (!c && S && S.o.k === 'all' ? 46 : 66) + (SPQ.open && !c ? 640 : 0); } });

  /* ───────── MIXTAPE: its tracks, each one's sound traced to where it was heard and who heard it; played here, tuned down,
     a sound's own echo where it has one, nothing under them. Its cover is the lines from the city out to each place ───────── */
  var TQ = (location.search.match(/[?&]t=([\w-]{1,40})/) || [])[1] || '', TPH = [], TPC = null, TPP = [], TP = { a: null, e: null, i: -1, f: 0, u: '', t: 0 };
  /* a tape kept on this phone: its tracks are the radio's loops recorded here, each with its place and the lives in it */
  function tapeOwn(id) { var ts = [], ls = []; try { ts = JSON.parse(localStorage.getItem('da.tapes.v1') || '[]') || []; ls = JSON.parse(localStorage.getItem('da.loops.v1') || '[]') || []; } catch (e) { return null; }
    var t = ts.filter(function (x) { return x && x.id === id; })[0]; if (!t) return null; var n = 0;
    return { id: t.id, name: t.name || 'MIXTAPE', own: 1, from: [-37.8136, 144.9631], tracks: (t.ids || []).map(function (lid) { var l = ls.filter(function (q) { return q && q.id === lid; })[0]; if (!l) return null; var w = l.where || {}, lv = [];
      [l].concat(l.parts || []).forEach(function (p) { ((((p || {}).layers || {}).life || {}).cells || []).forEach(function (c) { if (c && c.n && lv.indexOf(c.n) < 0) lv.push(c.n); }); });
      return { n: ++n, cn: String(w.place || 'RADIO').toUpperCase(), sci: lv.slice(0, 4).join(' · '), where: '', at: l.at ? new Date(l.at).toISOString().slice(0, 10) : '', lat: w.lat, lng: w.lng, st: 0, echo: 0, rec: l.rec ? lid : '', none: !l.rec, s: l.rec ? l.rec.s : 0 }; }).filter(Boolean) }; }
  /* the cover: rings ten kilometres apart, a line to each place a sound was heard, its number there */
  function tapeCover(k, d, y, h) { var g = k.g, L = d.tracks || [], c = d.from || [-37.8136, 144.9631], kx = Math.cos(c[0] * Math.PI / 180), x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    var P = L.map(function (t) { var dx = ((+t.lng || c[1]) - c[1]) * kx, dy = c[0] - (+t.lat || c[0]); x0 = Math.min(x0, dx); x1 = Math.max(x1, dx); y0 = Math.min(y0, dy); y1 = Math.max(y1, dy); return [dx, dy, t]; });
    var bw = W - 2 * M - 80, bh = h - 80, sc = Math.min(bw / Math.max(0.01, x1 - x0), bh / Math.max(0.01, y1 - y0)), ox = W / 2 - (x0 + x1) / 2 * sc, oy = y + h / 2 - (y0 + y1) / 2 * sc;
    k.box(M, y, W - 2 * M, h); g.save(); g.beginPath(); g.rect(M, y, W - 2 * M, h); g.clip(); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 2;
    g.setLineDash([2, 6]); for (var r = 10; r < 400; r += 10) { var rr = r / 111.32 * sc; if (rr > 2 * W) break; g.beginPath(); g.arc(ox, oy, rr, 0, 7); g.stroke(); } g.setLineDash([]); g.lineWidth = 3;
    P.forEach(function (p) { g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + p[0] * sc, oy + p[1] * sc); g.stroke(); });
    TPP = []; P.forEach(function (p) { var x = ox + p[0] * sc, yy = oy + p[1] * sc; TPP[p[2].n - 1] = [x, yy]; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, yy, 15, 0, 7); g.fill(); g.fillStyle = '#000'; g.font = '600 16px ' + MONO; g.textAlign = 'center'; g.fillText(String(p[2].n), x, yy + 6); });
    g.fillStyle = '#fff'; g.fillRect(ox - 6, oy - 6, 12, 12); g.textAlign = 'left'; g.restore(); }
  var tape = {
    opts: [['play', 'PLAY'], ['save', 'SAVE'], ['board', 'BOARD'], ['design', 'DESIGN']],
    local: function () { if (TQ) { var t = tapeOwn(TQ); return t ? Promise.resolve(t) : Promise.reject(new Error('gone')); } return fetch('tapes/night-field.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); },
    act: function (a) { if (a === 'play') { if (TP.on) tpStop(); else tpPlay(Math.max(0, TP.i)); } else if (a === 'save') paperSave('mixtape-' + String((S.data || {}).name || 'tape').toLowerCase().replace(/[^a-z0-9]+/g, '-')); else if (a === 'board' || a === 'design') paperPlace(a, 'tp'); return false; },
    draw: function (k, d) { var L = d.tracks || []; TPH = [];
      var y = k.head('MIXTAPE', d.name || '', phase(age(today()))) + 16;
      TPC = { y: y, h: 420 }; tapeCover(k, d, y, 420); y += 420 + 40;
      if (!L.length) { k.txt('—', M + 4, y, '600 20px ' + MONO); y += 30; }
      /* each track its own room: the name clear of the rule above it, every line clear of the corner key */
      L.forEach(function (t) { var y0 = y - 32, w0 = W - 2 * M - 48 - 60;
        k.txt(('0' + t.n).slice(-2), M, y, '600 22px ' + MONO); k.fit(String(t.cn), M + 48, y, '700', 27, w0, SANS);
        var tune = t.st ? (t.st > 0 ? '+' : '−') + Math.abs(t.st) + ' ST' : '', len = t.s ? Math.floor(t.s / 60) + ':' + ('0' + Math.round(t.s % 60)).slice(-2) : '';
        var la = [t.sci, t.where, t.at].filter(Boolean), lb = [t.by, t.lic, tune, t.echo ? 'ECHO' : '', t.none ? 'NOT RECORDED' : '', len, (t.rec || t.none) && t.lat ? (+t.lat).toFixed(3) + ', ' + (+t.lng).toFixed(3) : ''].filter(Boolean);
        /* a line too long to print at its size goes onto two, never smaller */
        var ls = [], put = function (l) { var s = l.join(' · ').toUpperCase(); k.g.font = '500 15px ' + MONO; if (l.length > 1 && k.g.measureText(s).width > w0) { var h = Math.max(1, Math.floor(l.length / 2)); ls.push(l.slice(0, h).join(' · ').toUpperCase(), l.slice(h).join(' · ').toUpperCase()); } else if (s) ls.push(s); };
        put(la); put(lb); var ly = y + 30; ls.forEach(function (s) { k.fit(s, M + 48, ly, '500', 15, w0, MONO); ly += 24; });
        if (t.obs) { k.fit('inaturalist.org/observations/' + (+t.obs), M + 48, ly, '600', 15, w0, MONO); ly += 24; } var hh = ly - 24 + 12 - y;
        var sep = y + hh; k.box(M + 48, sep, W - 2 * M - 48, 1); TPH.push({ i: t.n - 1, y: y0, h: sep - y0, cn: t.cn }); y = sep + 46; });
      return k.foot(y + 14, TQ ? '' : 'https://novel.global/x#tape', '', 'MIXTAPE · NOVEL.GLOBAL'); }
  };
  Object.defineProperty(tape, 'tall', { get: function () { var n = S && S.data && S.data.tracks ? S.data.tracks.length : 10; return 760 + 420 + n * 200; } });
  /* playing: one track after the other, tuned, faded in; a sound's own echo comes in after it, quieter */
  function tpBlob(id) { return new Promise(function (res) { try { var q = indexedDB.open('novelglobal-kept', 1); q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
    q.onsuccess = function () { try { var r = q.result.transaction('kv').objectStore('kv').get('rec:' + id); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); }; } catch (e) { res(null); } }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
  function tpAudio(u, rate) { var a = new Audio(); a.preload = 'auto'; a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.src = u; a.defaultPlaybackRate = rate; a.playbackRate = rate; a.volume = 0; return a; }
  function tpFade(a, to, ms, done) { var v0 = a.volume, t0 = Date.now(); clearInterval(a._f); a._f = setInterval(function () { var p = Math.min(1, (Date.now() - t0) / ms); try { a.volume = Math.max(0, Math.min(1, v0 + (to - v0) * p)); } catch (e) { /* fixed volume */ } if (p >= 1) { clearInterval(a._f); if (done) done(); } }, 60); }
  function tpHush() { [TP.a, TP.e].forEach(function (a) { if (!a) return; clearInterval(a._f); try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) { /* gone */ } }); clearTimeout(TP.t); if (TP.u && /^blob:/.test(TP.u)) URL.revokeObjectURL(TP.u); TP.a = TP.e = null; TP.u = ''; }
  var tpLib = function () { var A = window.NGAWAY; return A && A.lib ? A.lib : null; }, tpV = function () { return TQ ? 't:' + TQ : 'nf'; }, tpId = function (t) { return TQ ? t.rec : 'nf' + t.n; };
  /* a track of this paper in the site's library: its album and its place there (a loop never recorded has none) */
  function tpAt(i) { var Lb = tpLib(), t = ((S.data && S.data.tracks) || [])[i], ab = Lb && t ? Lb.album(tpV()) : null; if (!ab) return -1; for (var j = 0; j < ab.tracks.length; j++) if (ab.tracks[j].id === tpId(t)) return j; return -1; }
  function tpStop() { TP.f++; TP.on = false; tpHush(); var Lb = tpLib(); if (Lb && Lb.now().v === tpV() && Lb.now().on) window.NGAWAY.pause(); tpKeys(); }
  function tpPlay(i) { var Lb = tpLib(); if (Lb && Lb.now().held && Lb.now().v === tpV() && i === TP.i) { window.NGAWAY.resume(); tpKeys(); return; } if (Lb) { var L0 = (S.data && S.data.tracks) || [], k = i, j = -1; for (var n0 = 0; n0 < L0.length && j < 0; n0++, k = (k + 1) % L0.length) j = tpAt(k);
      if (j >= 0) { TP.f++; tpHush(); Lb.play(tpV(), j); tpKeys(); return; }
      if (!TQ && Lb.ready) { Lb.ready().then(function () { if (tpAt(i) >= 0) tpPlay(i); }); return; } }
    var L = (S.data && S.data.tracks) || [], t = L[i]; TP.f++; tpHush(); if (!t) { TP.i = -1; TP.on = false; tpKeys(); return; } TP.i = i; TP.on = true; var my = TP.f, rate = Math.pow(2, (+t.st || 0) / 12);
    (t.rec ? tpBlob(t.rec).then(function (b) { return b ? URL.createObjectURL(b) : ''; }) : Promise.resolve(t.src || '')).then(function (u) { if (my !== TP.f) { if (/^blob:/.test(u)) URL.revokeObjectURL(u); return; } if (!u) { tpPlay(i + 1); return; }
      var a = tpAudio(u, rate); TP.a = a; TP.u = u; var next = function () { if (my !== TP.f) return; var e = TP.e; if (e) tpFade(e, 0, 1200); setTimeout(function () { if (my === TP.f) tpPlay(i + 1); }, e ? 1200 : 300); };
      a.onended = next; a.onerror = next; a.play().then(function () { tpFade(a, 0.9, 1800); }, function (er) { if (my === TP.f && er && er.name === 'NotAllowedError') tpStop(); });
      if (t.echo) { var e = tpAudio(u, rate); TP.e = e; a.addEventListener('playing', function () { clearTimeout(TP.t); if (my === TP.f && e.paused) TP.t = setTimeout(function () { if (my === TP.f) e.play().then(function () { tpFade(e, 0.3, 2400); }, function () {}); }, t.echo); }, { once: true }); }
      tpKeys(); }); tpKeys(); }
  function tpKeys() { if (!S.stack || S.stack.kind !== 'tape') return; var IN0 = window.parent !== window, Lb = tpLib();
    if (Lb && !TP.a) { var nw = Lb.now(), L1 = (S.data && S.data.tracks) || []; TP.on = nw.v === tpV() && nw.live; if (TP.on || (nw.v === tpV() && nw.held)) for (var q = 0; q < L1.length; q++) if (tpId(L1[q]) === nw.id) TP.i = q; }
    [].forEach.call(document.querySelectorAll('#opts [data-a]'), function (b) { var a = b.dataset.a; if (a === 'play') b.setAttribute('aria-pressed', String(!!TP.on)); if (a === 'design') b.hidden = !IN0; });
    var pp = $('#paper'), ov = $('#tpov'); if (!pp) return; if (!ov) { ov = document.createElement('div'); ov.id = 'tpov'; pp.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target.closest('[data-go]')) { if (TP.on) tpStop(); else tpPlay(Math.max(0, TP.i)); return; } var b = e.target.closest('button[data-i]'); if (!b) return; var i = +b.dataset.i; if (TP.on && TP.i === i) tpStop(); else tpPlay(i); }); }
    var sx = cv.offsetWidth / cv.width, sy = cv.offsetHeight / cv.height, px = function (v, k) { return (v * k).toFixed(1) + 'px'; };
    ov.style.cssText = 'left:' + cv.offsetLeft + 'px;top:' + cv.offsetTop + 'px;width:' + cv.offsetWidth + 'px;height:' + cv.offsetHeight + 'px';
    var go = TPC ? '<button type="button" class="tp-go" data-go aria-pressed="' + !!TP.on + '" aria-label="' + (TP.on ? 'Stop the mixtape' : 'Play the mixtape') + '" style="left:' + px(W - M - 100, sx) + ';top:' + px(TPC.y + TPC.h - 100, sy) + ';width:' + px(80, sx) + ';height:' + px(80, sx) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="' + (TP.on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5l11 7-11 7z') + '"/></svg></button>' : '';
    /* the track playing: its place lit on the cover's radar */
    var at = TP.on && TPP[TP.i] ? '<i class="tp-at" aria-hidden="true" style="left:' + px(TPP[TP.i][0], sx) + ';top:' + px(TPP[TP.i][1], sy) + '"></i>' : '';
    ov.innerHTML = go + at + TPH.map(function (h) { var on = !!TP.on && TP.i === h.i;
      return '<button type="button" data-i="' + h.i + '"' + (on ? ' class="on"' : '') + ' style="left:0;width:' + px(W, sx) + ';top:' + px(h.y, sy) + ';height:' + px(h.h, sy) + '" aria-pressed="' + on + '" aria-label="Play ' + esc(h.cn) + '"></button>'; }).join(''); }
  addEventListener('pagehide', function () { TP.f++; tpHush(); });
  addEventListener('ng-away', function () { tpKeys(); });

  var KINDS = { week: week, news: news, events: events, book: book, tarot: tarot, cards: cards, pass: pass, species: species, tape: tape };
  /* the prints with no art of their own take one at their head */
  ['week', 'news', 'events', 'book'].forEach(function (n) { var K = KINDS[n]; K.opts = (K.opts || []).concat([['art', 'ART', false]]); K.head = true; });
  function draw(cv, kind, data, stack, o) {
    /* art at the head only when a picture is there: it pushes the paper down, and the sheet grows by as much, so nothing at the foot is lost.
       With ART on and no picture, nothing is drawn; the head is only a place to tap */
    var K = KINDS[kind], hw = W - 48, hh = Math.round(hw * 0.56), top = K.head && ART.head ? 20 + hh + 18 : 0;
    cv.width = W; cv.height = ((typeof K.tall === 'function' ? K.tall(data || {}, o || {}) : K.tall) || 4200) + top; var k = kit(cv); k.code = o && o.code; k.hits = HITS = []; PICS = []; k.g.fillStyle = '#fff'; k.g.fillRect(0, 0, W, cv.height);
    if (top) { panel(k, 'head', 'spots', 24, 20, hw, hh, 5); k.g.save(); k.g.translate(0, top); k.dy = top; } else if (K.head && o && o.art) k.hits.push({ key: 'head', x: 24, y: 0, w: hw, h: 90 });
    var hgt = K.draw(k, data || {}, stack, o || {}); if (top) k.g.restore();
    return oneBit(cv, Math.min(cv.height, hgt + top));
  }
  window.CARTS = { draw: draw, kinds: KINDS, today: today, seed: seed, major: MAJOR };

  /* page */
  if (!T) return;
  var CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  var code = function () { var s = 'DA-', r = new Uint8Array(4); crypto.getRandomValues(r); for (var i = 0; i < 4; i++) s += CROCK[r[i] % 32]; return s; };
  var api = function (p, o) { return fetch('/api' + p, Object.assign({ headers: { 'content-type': 'application/json' } }, o || {})).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.status = r.status; e.wait = j.wait; throw e; } return j; }); }); };
  var word = function (p) { return String(p.name || p.id).trim().split(/\s+/)[0].toUpperCase(); };
  var S = { stack: null, K: null, data: null, o: {}, to: null, prns: [], ready: false, code: '' }, cv = null, IN = /[?&]in=1/.test(location.search), QK = /[?&]quick=1/.test(location.search);
  var FONTS = ['400 40px VT323', '700 40px Poppins', '600 40px Poppins', '400 40px Poppins', '600 20px "IBM Plex Mono"', '500 20px "IBM Plex Mono"'];

  function keys() { var go = $('#go'); if (go) go.disabled = !S.ready || !S.to || !!(S.data && S.data.warming); [].forEach.call(document.querySelectorAll('#to button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.p === S.to)); });
    [].forEach.call(document.querySelectorAll('#opts button[data-t]'), function (b) { b.setAttribute('aria-pressed', String(!!S.o[b.dataset.t])); }); }
  function picks() { var d = S.data || {}; [].forEach.call(document.querySelectorAll('#pick select, #opts select'), function (s) { var pg = s.dataset.a === 'go', L = pg ? d.plist : d.all, v = String((pg ? d.p : d.b) || 1); if (!L || !L.length) return;
    var sig = L.length + '|' + L[0] + '|' + L[L.length - 1]; if (s._sig !== sig) { s.innerHTML = L.map(function (t, i) { return '<option value="' + (i + 1) + '">' + String(t).replace(/[<&"]/g, '') + '</option>'; }).join(''); s._sig = sig; } s.value = v; }); }
  function paint() { picks(); draw(cv, S.stack.kind, S.data, S.stack, Object.assign({}, S.o, { code: S.code })); $('#paper').classList.add('has'); S.ready = true; var st = $('#st'); st.textContent = S.after || (S.o.art ? 'TAP' : ''); st.title = S.o.art ? 'Tap a card to give it your art' : ''; S.after = ''; cv.style.cursor = S.o.art ? 'copy' : ''; keys(); artMarks(); bizKeys(); spKeys(); spMarks(); tpKeys(); }
  function bizKeys() { if (S.stack.kind !== 'cards') return; [].forEach.call(document.querySelectorAll('#opts [data-a="deck"], #opts [data-a="biz"]'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.a === 'biz' ? !!S.o.biz : !!S.o.deck)); });
    var f = $('#bizf'), pk = $('#pick'); if (!f && pk) { var v = bizText(); f = document.createElement('div'); f.id = 'bizf';
      f.innerHTML = ['name', 'what you do', 'where to find you'].map(function (p, i) { return '<input data-b="' + i + '" maxlength="40" autocomplete="off" placeholder="' + p + '" aria-label="' + p + '" value="' + String(v[i] || '').replace(/["<&]/g, '') + '">'; }).join('');
      f.addEventListener('input', function () { var l = [].map.call(f.querySelectorAll('input'), function (x) { return x.value.slice(0, 40); }); try { localStorage.setItem('da.biz', JSON.stringify(l)); } catch (e) { /* none */ } clearTimeout(f._t); f._t = setTimeout(paint, 160); }); pk.appendChild(f); }
    if (f) f.hidden = !(S.o.biz && !S.o.ng); }
  /* one file picker, kept in the page: a phone drops the choice of a picker that was never in it */
  var FI = null;
  function filePick(cb) { if (!FI) { FI = document.createElement('input'); FI.type = 'file'; FI.accept = 'image/*'; FI.setAttribute('aria-hidden', 'true'); FI.tabIndex = -1; FI.style.cssText = 'position:fixed;left:-300px;top:0;width:1px;height:1px;opacity:0';
      document.body.appendChild(FI); FI.addEventListener('change', function () { var f = FI.files && FI.files[0], c = FI._cb; FI.value = ''; if (f && c) c(f); }); } FI._cb = cb; FI.click(); }
  function artTap(e) { if (!S.o.art) return; var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
    var h = HITS.filter(function (q) { return x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h; })[0]; if (h) artHit(h); }
  function artHit(h) {
    if (ART[h.key]) { if (confirm('Take this art off?')) { delete ART[h.key]; artSave(h.key, null); paint(); } return; }
    filePick(function (f) { var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { var k = Math.min(1, 360 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = R(im.width * k); c.height = R(im.height * k); var q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); q.filter = 'grayscale(1) contrast(1.15)'; q.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        var url = c.toDataURL('image/jpeg', 0.72), a = new Image(); a.onload = function () { ART[h.key] = a; if (!artSave(h.key, url)) S.after = 'FULL'; paint(); }; a.src = url; };
      im.onerror = function () { URL.revokeObjectURL(u); S.after = '×'; paint(); }; im.src = u; }); }
  /* where art can go, drawn over the paper while ART is on: a tap there picks a picture, or takes one off */
  function artMarks() { var pp = $('#paper'), ov = $('#artov'); if (!pp) return; if (!ov) { ov = document.createElement('div'); ov.id = 'artov'; pp.appendChild(ov);
      ov.addEventListener('click', function (e) { var b = e.target.closest('[data-h]'); if (b && HITS[+b.dataset.h]) { e.stopPropagation(); artHit(HITS[+b.dataset.h]); } }); }
    ov.hidden = !S.o.art; if (!S.o.art) { ov.innerHTML = ''; return; } var sx = cv.offsetWidth / cv.width, sy = cv.offsetHeight / cv.height;
    ov.style.cssText = 'left:' + cv.offsetLeft + 'px;top:' + cv.offsetTop + 'px;width:' + cv.offsetWidth + 'px;height:' + cv.offsetHeight + 'px';
    ov.innerHTML = HITS.map(function (q, i) { var has = !!ART[q.key]; return '<button type="button" data-h="' + i + '"' + (has ? ' class="has"' : '') + ' style="left:' + (q.x * sx).toFixed(1) + 'px;top:' + (q.y * sy).toFixed(1) + 'px;width:' + (q.w * sx).toFixed(1) + 'px;height:' + (q.h * sy).toFixed(1) + 'px" aria-label="' + (has ? 'Take this art off' : 'Your art here') + '" title="' + (has ? 'Take this art off' : 'Your art here') + '"><i>' + (has ? '×' : '<svg class="ptr" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 12V5.2a1.6 1.6 0 0 1 3.2 0V11m0-2.2a1.6 1.6 0 0 1 3.2 0V11.4m0-1.2a1.6 1.6 0 0 1 3.2 0v4.6c0 3.6-2.6 6.2-6.2 6.2h-.9c-2.1 0-3.5-.9-4.6-2.4l-3-4.3a1.6 1.6 0 0 1 2.6-1.9L9 15"/></svg>') + '</i></button>'; }).join(''); }
  function load() {
    var st = $('#st'); S.ready = false; keys(); st.textContent = '· · ·';
    var loc = S.K.local ? S.K.local(S.stack, S.o) : null, got = loc || (S.K.get ? S.K.get(S.stack, S.o) : S.K.feed ? api(S.K.feed(S.stack, S.o)) : Promise.resolve({}));
    if (!loc && S.K.mix) got = got.then(function (d) { return S.K.mix(d, S.stack, S.o); });
    if (!loc && S.K.away) got = got.catch(function (e) { return S.K.away(S.stack, S.o, e); });
    if (!S.K.get && !S.code) api('/c?for=' + S.stack.id).then(function (j) { S.code = j.code || ''; if (S.ready) paint(); }, function () {});
    var fonts = document.fonts && document.fonts.load ? Promise.all(FONTS.map(function (f) { return document.fonts.load(f); })) : Promise.resolve();
    Promise.all([got, fonts.catch(function () {})]).then(function (r) { S.data = r[0]; if (S.K.get) own(r[0]); paint(); }, function (e) { if (S.K.get) { S.data = {}; paint(); S.ready = false; keys(); } st.textContent = S.K.get && /key|401/.test(e.message) ? 'KEEPERS' : 'OFFLINE'; st.title = S.K.get ? 'For island keepers' : ''; });
  }
  function own(d) { S.prns = [{ id: d.island, name: d.name }]; S.to = d.island; $('#to').innerHTML = ''; }
  function printers() { if (S.K.get) return;
    return api('/partners').then(function (j) {
      var l = j.partners || [], to = ((S.stack.blocks || []).filter(function (b) { return b.k === 'print'; })[0] || {}).to || ['novelglobal'];
      S.prns = l.filter(function (p) { return to.indexOf(p.id) >= 0 || (to.indexOf('island') >= 0 && p.id === S.stack.island); }).filter(function (p) { return p.paired || p.id === 'novelglobal'; });
      var want = null; try { want = localStorage.getItem('da.to'); } catch (e) { want = null; }
      S.to = S.prns.some(function (p) { return p.id === want; }) ? want : S.prns.length ? S.prns[0].id : null; $('#led').classList.toggle('on', S.prns.some(function (p) { return p.ready; }));
      $('#to').innerHTML = S.prns.length > 1 ? S.prns.map(function (p) { return '<button type="button" data-p="' + p.id + '"><i class="led' + (p.ready ? ' on' : '') + '"></i>' + word(p) + '</button>'; }).join('') : '';
      keys();
    }).catch(function () { S.prns = []; S.to = null; keys(); });
  }
  function print() {
    var go = $('#go'), st = $('#st'); if (!S.ready || !S.to) return; go.disabled = true;
    st.textContent = '· · ·';
    if (S.K.send) { S.o.head = true; paint(); var hd = T.raster(cv, rq()); S.o.head = false; paint();
      return S.K.send(hd, S.o).then(function (j) { st.textContent = 'SENT · ' + j.n + (j.n > 1 ? ' PASSES' : ' PASS'); }, function (e) { st.textContent = /full/.test(e.message) ? 'FULL' : 'UNSENT'; }).then(function () { go.disabled = false; keys(); }); }
    if (S.o.biz) { var bset = code().replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36), bh = atob(T.raster(cv, rq())), one = btoa(bh.slice(0, -7) + String.fromCharCode(0x1D, 0x56, 0x42, 0x00)), bn = 0, three = function () { if (bn >= 3) return Promise.resolve(); bn++; return send(one, bset).then(three); };
      return three().then(function () { st.textContent = 'SENT · 3'; }, function (e) { st.textContent = e.status === 429 || /too many/i.test(e.message) ? (e.wait ? 'WAIT ' + e.wait + 's' : 'WAIT') : 'UNSENT'; }).then(function () { go.disabled = false; keys(); }); }
    if (S.o.deck && S.K.pages) { var pg0 = S.o.page, n = 0, set = code().replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36), all = function () { if (n >= S.K.pages) return Promise.resolve(); S.o.page = n++; paint(); return send(T.raster(cv, rq()), set).then(all); };
      return all().then(function () { S.o.page = pg0; paint(); st.textContent = 'SENT · ' + S.K.pages; }, function (e) { S.o.page = pg0; paint(); st.textContent = e.status === 429 || /too many/i.test(e.message) ? (e.wait ? 'WAIT ' + e.wait + 's' : 'WAIT') : 'UNSENT'; }).then(function () { go.disabled = false; keys(); }); }
    send(T.raster(cv, rq())).then(function (c) { st.textContent = c; }, function (e) { st.textContent = e.status === 429 || /too many/i.test(e.message) ? (e.wait ? 'WAIT ' + e.wait + 's' : 'WAIT') : 'UNSENT'; }).then(function () { go.disabled = false; keys(); });
  }
  /* what the printer is told: the house setting's speed and head, and the greys where art is */
  function rq() { return Object.assign(T.opts(CQ), { grey: !!cv.grey }); }
  function send(escpos, set) {
    var w = S.stack.where || [0, 0], c = code(), body = { type: 'stack', stack: S.stack.id, lat: w[0], lng: w[1] }, ps = null;
    try { ps = JSON.parse(localStorage.getItem('da.pass') || 'null'); } catch (e) { ps = null; } if (ps && (ps.island !== S.to || ps.day !== today())) ps = null;
    return api('/stories', { method: 'POST', body: JSON.stringify({ kind: 'record', code: c, body: JSON.stringify(body), lat: w[0], lng: w[1], dest: S.to, escpos: escpos, from: S.stack.id, stage: 'stack', set: set, pass: ps ? ps.code : undefined }) })
      .then(function (j) { if (j && j.passed) try { localStorage.removeItem('da.pass'); } catch (e) { /* none */ } return (j && j.passed ? 'PRINTING · ' : 'SENT · ') + c; });
  }
  function opts() {
    var el = $('#opts'), pk = $('#pick'), l = S.K.opts || []; S.o = {}; l.forEach(function (x) { if (x[2] !== undefined) S.o[x[0]] = x[2]; }); if (S.K.init) S.K.init(S.o); if (QK && !S.K.only) S.o.deck = false;
    /* a select (the book picker) stands above the paper; keys beside it */
    if (pk) pk.innerHTML = l.filter(function (x) { return x[3] === 'select'; }).map(function (x) { return '<select data-a="' + x[0] + '" aria-label="' + x[1] + '"><option>' + x[1] + '</option></select>'; }).join('');
    el.innerHTML = l.map(function (x) { if (x[3] === 'select') return pk ? '' : '<select data-a="' + x[0] + '" aria-label="' + x[1] + '"><option>' + x[1] + '</option></select>'; return '<button type="button" data-a="' + x[0] + '"' + (x[2] !== undefined ? ' data-t="' + x[0] + '"' : '') + (x[0] === 'art' ? ' title="Your own art on the print"' : x[0] === 'biz' ? ' title="Business cards · hold for novel.global"' : '') + '>' + (x[0] === 'art' ? '<svg class=\"ptr\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 12V5.2a1.6 1.6 0 0 1 3.2 0V11m0-2.2a1.6 1.6 0 0 1 3.2 0V11.4m0-1.2a1.6 1.6 0 0 1 3.2 0v4.6c0 3.6-2.6 6.2-6.2 6.2h-.9c-2.1 0-3.5-.9-4.6-2.4l-3-4.3a1.6 1.6 0 0 1 2.6-1.9L9 15\"/></svg>' : '') + x[1] + '</button>'; }).join('');
    if (pk) pk.addEventListener('change', function (e) { var s = e.target.closest('select'); if (!s) return; S.o.sel = s.value; if (S.K.act && S.K.act(s.dataset.a, S.stack, S.o)) load(); });
    el.addEventListener('change', function (e) { var s = e.target.closest('select'); if (!s) return; S.o.sel = s.value; if (S.K.act && S.K.act(s.dataset.a, S.stack, S.o)) load(); });
    /* a held key does something of its own (BUSINESS held: the novel.global card) */
    var lp = null; el.addEventListener('pointerdown', function (e) { var b = e.target.closest('button'); if (!b || !S.K.hold || !S.K.hold[b.dataset.a]) return; clearTimeout(lp); S.held = false;
      lp = setTimeout(function () { S.held = true; S.K.hold[b.dataset.a](S.o); if (navigator.vibrate) navigator.vibrate(20); paint(); }, 550); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (v) { el.addEventListener(v, function () { clearTimeout(lp); }); });
    el.addEventListener('contextmenu', function (e) { var b = e.target.closest('button'); if (b && S.K.hold && S.K.hold[b.dataset.a]) e.preventDefault(); });
    el.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a; if (S.held) { S.held = false; return; }
      if (b.dataset.t) { S.o[a] = !S.o[a]; paint(); return; }
      if (S.K.act && S.K.act(a, S.stack, S.o)) { if (S.K.feed && a !== 'again' && a !== 'one' && a !== 'five') load(); else paint(); } });
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (!$('#cart')) return; if (QK) document.documentElement.classList.add('qk'); if (IN) { var dk = false; try { dk = JSON.parse(localStorage.getItem('da.hm.night') || 'false') === true; } catch (e) { dk = false; } document.documentElement.className = 'in' + (dk ? ' dk' : '') + (QK ? ' qk' : ''); }
    cv = $('#paper canvas');
    var id = (location.hash.slice(1) || new URLSearchParams(location.search).get('c') || 'weather').replace(/[^a-z0-9-]/g, '');
    fetch('stacks/' + id + '.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (s) {
      if (!KINDS[s.kind]) throw new Error('kind'); S.stack = s; S.K = KINDS[s.kind]; document.documentElement.setAttribute('data-kind', s.kind); $('#nm').textContent = s.name || id;
      artLoad(s.id, function () { if (S.ready) paint(); }); cv.addEventListener('click', artTap);
      opts(); load(); printers();
      $('#to').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { S.to = b.dataset.p; keys(); } });
      $('#go').addEventListener('click', print);
    }).catch(function () { $('#nm').textContent = '—'; $('#st').textContent = ''; });
  });
})();
