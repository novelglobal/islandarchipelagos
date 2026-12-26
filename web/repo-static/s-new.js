/* novel.global, thermal-first: what the receipt printer can lay down, and the styles a receipt is set in. Shared by the base, the aura
   and the approval page (build.mjs puts it in front of base.js and admin.js), plain script for old phones.
   The TM-T88V lays 512 dots across 72 mm of 80 mm paper (180 dpi); a 203 dpi printer lays 576. Every word is drawn on that grid and
   made solid ink (a hot dot or none, never grey, never dithered). Only photographs are dotted, after a curve measured on the printer
   itself (the calibration strip), with the dots chosen for each picture, or given the printer's own sixteen greys. */
(function () {
  'use strict';
  var T = {};
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  /* the printer's own grid: its dots across, its dots to the inch */
  T.grid = function (dots) { dots = +dots || 512; return { dots: dots - dots % 8, dpi: dots >= 576 ? 203 : 180 }; };

  /* ───────── the measured curve ─────────
     The strip prints eleven patches, 0 (black) to 10 (paper), each as the dither lays it with nothing else done (Floyd-Steinberg, which
     keeps every level; Atkinson would make 1 black and 9 paper by itself). Three are read by eye:
     b the lightest that still looks solid black, m the one that looks half way between black and paper, w the darkest that looks like
     bare paper. The curve sends a tone wanted on paper to the level that prints it: black to b, half grey to m, paper to w */
  T.CAL = { b: 1, m: 6, w: 10 };
  T.cal = function (c) { c = c || {}; var b = Math.max(0, Math.min(8, +c.b)), m = +c.m, w = Math.max(2, Math.min(10, +c.w)); if (!isFinite(b)) b = T.CAL.b; if (!isFinite(w)) w = T.CAL.w; if (w <= b + 1) w = Math.min(10, b + 2);
    if (!isFinite(m) || m <= b || m >= w) m = (b + w) / 2; return { b: b, m: m, w: w }; };
  /* a table of 256: the lightness wanted (0 black) to the lightness given to the dots */
  T.curve = function (c) {
    var k = T.cal(c), lut = new Uint8Array(256), i, t, v;
    for (i = 0; i < 256; i++) { t = i / 255; v = t < 0.5 ? k.b + (k.m - k.b) * (t / 0.5) : k.m + (k.w - k.m) * ((t - 0.5) / 0.5); lut[i] = Math.round(Math.max(0, Math.min(1, v / 10)) * 255); }
    return lut;
  };

  /* ───────── the dots ───────── */
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  T.BAYER = BAYER;
  /* L: lightness, a Float32Array, made 0 or 255 in place. atkinson (clean, bright), floyd (fuller, holds the darks), bayer (an even
     screen), none (black or white at half) */
  T.dots = function (L, W, H, how) {
    var n = W * H, g = L, i, x, y, e, o;
    if (T.DOTS_MORE && T.DOTS_MORE[how]) return T.DOTS_MORE[how](L, W, H);
    if (how === 'none') { for (i = 0; i < n; i++) g[i] = g[i] < 128 ? 0 : 255; return g; }
    if (how === 'bayer') { for (y = 0; y < H; y++) for (x = 0; x < W; x++) { i = y * W + x; g[i] = g[i] < (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) * 16 ? 0 : 255; } return g; }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { i = y * W + x; o = g[i] < 128 ? 0 : 255; e = g[i] - o; g[i] = o;
      if (how === 'floyd') { if (x + 1 < W) g[i + 1] += e * 7 / 16; if (y + 1 < H) { if (x > 0) g[i + W - 1] += e * 3 / 16; g[i + W] += e * 5 / 16; if (x + 1 < W) g[i + W + 1] += e / 16; } }
      else { e /= 8; if (x + 1 < W) g[i + 1] += e; if (x + 2 < W) g[i + 2] += e; if (y + 1 < H) { if (x > 0) g[i + W - 1] += e; g[i + W] += e; if (x + 1 < W) g[i + W + 1] += e; } if (y + 2 < H) g[i + 2 * W] += e; } }
    return g;
  };
  /* the dots for this picture: a graphic (few mid-tones) black or white; a busy one Atkinson, so its edges stay clean; a dark one or a
     soft one Floyd-Steinberg, so the shadows and the gradients hold */
  T.pick = function (L, W, H) {
    var n = W * H, step = Math.max(1, Math.floor(n / 40000)), mid = 0, sum = 0, edge = 0, k = 0, i, v;
    for (i = 0; i < n - 1; i += step) { v = L[i]; sum += v; if (v > 56 && v < 200) mid++; if ((i + 1) % W) edge += Math.abs(L[i + 1] - v); k++; }
    if (!k) return 'atkinson'; var mean = sum / k, ms = mid / k, ed = edge / k;
    if (ms < 0.16) return 'none';
    if (ed > 18) return 'atkinson';
    if (mean < 105) return 'floyd';
    if (mean > 175) return 'atkinson';
    return 'floyd';
  };

  /* ───────── the ways to lay a photograph, for quality (not looks) ─────────
     grey      the printer's own sixteen greys (multi-tone graphics, GS ( L): no dots at all, each dot of the head given one of sixteen
               heats. The tones are rounded to the sixteen and the small error spread on (both ways along the rows), so no bands
     fs        dots by error diffusion, Floyd-Steinberg, run both ways along the rows (serpentine): every grey kept, no drift to one side
     jjn       dots by error spread wide (Jarvis-Judice-Ninke, 12 neighbours), serpentine: the smoothest gradients in dots
     atkinson  dots, three quarters of the error kept: clean and bright
     am        clustered dots on a 45° screen, grown round from each cell's middle: the steadiest when the head runs hot */
  /* error diffusion both ways along the rows; lv: round to steps of lv (17: the sixteen greys) instead of to black or paper */
  function ser(L, W, H, taps, div, lv) {
    for (var y = 0; y < H; y++) { var rev = y & 1, x0 = rev ? W - 1 : 0, dx = rev ? -1 : 1;
      for (var k = 0, x = x0; k < W; k++, x += dx) { var i = y * W + x, v = L[i], o = lv ? Math.max(0, Math.min(255, Math.round(v / lv) * lv)) : v < 128 ? 0 : 255, e = v - o; L[i] = o; if (!e) continue;
        for (var t = 0; t < taps.length; t += 3) { var xx = x + taps[t] * dx, yy = y + taps[t + 1]; if (xx >= 0 && xx < W && yy < H) L[yy * W + xx] += e * taps[t + 2] / div; } } }
    return L; }
  var FS = [1, 0, 7, -1, 1, 3, 0, 1, 5, 1, 1, 1], JJN = [1, 0, 7, 2, 0, 5, -2, 1, 3, -1, 1, 5, 0, 1, 7, 1, 1, 5, 2, 1, 3, -2, 2, 1, -1, 2, 3, 0, 2, 5, 1, 2, 3, 2, 2, 1];
  /* a fixed 64 × 64 of small noise (made the same every time) to break the screen's steps */
  var NOISE = (function () { var n = new Float32Array(4096), s = 7; for (var i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; n[i] = s / 2147483647 * 255 - 127.5; } return n; })();
  /* the screen: a cell of p dots on the diagonal, a round dot grown from its middle. The round spot does not grow evenly with the grey, so
     each grey is first sent to the level that covers as much of the cell as it should (measured once over a patch of whole cells) */
  var AMQ = {};
  function amTh(x, y, p) { var k = Math.PI / (p * Math.SQRT2), s = (Math.cos((x + y) * k * 2) + Math.cos((x - y) * k * 2)) / 2; return 255 * (s + 1) / 2 + NOISE[(y & 63) * 64 + (x & 63)] * 0.06; }
  function amLut(p) { if (AMQ[p]) return AMQ[p]; var S = 96, th = new Float32Array(S * S), x, y, g, cov = new Float32Array(256), lut = new Uint8Array(256);
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) th[y * S + x] = amTh(x, y, p);
    for (g = 0; g < 256; g++) { var b = 0; for (x = 0; x < th.length; x++) if (g < th[x]) b++; cov[g] = b / th.length; }
    for (var v = 0; v < 256; v++) { var want = 1 - v / 255, best = 0, bd = 9; for (g = 0; g < 256; g++) { var dd = Math.abs(cov[g] - want); if (dd < bd) { bd = dd; best = g; } } lut[v] = best; }
    return (AMQ[p] = lut); }
  function am(L, W, H, p) { p = p || 6; var lut = amLut(p);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var i = y * W + x, v = L[i]; L[i] = v >= 255 ? 255 : v <= 0 ? 0 : lut[v | 0] < amTh(x, y, p) ? 0 : 255; } return L; }
  T.DOTS_MORE = { fs: function (L, W, H) { return ser(L, W, H, FS, 16); }, jjn: function (L, W, H) { return ser(L, W, H, JJN, 48); }, am: function (L, W, H) { return am(L, W, H, 4); },
    grey: function (L, W, H) { return ser(L, W, H, FS, 16, 17); }, greyw: function (L, W, H) { return ser(L, W, H, JJN, 48, 17); },
    grey0: function (L, W, H) { for (var i = 0; i < L.length; i++) L[i] = Math.max(0, Math.min(255, Math.round(L[i] / 17) * 17)); return L; } };
  var isGrey = function (id) { return /^grey/.test(String(id || '')); };
  T.isGrey = isGrey;

  /* each way with the tones that suit it: how far the mid-tones are lifted against the dot gain (under 1 lighter), and how much the edges
     are lifted. The greys spread least, so they lift nothing. A and B are the same greys with their four layers sent in the two orders
     the printer might want (the GREY CHECK on the photo test shows which is right) */
  T.QUALITY = [
    { key: 'A', id: 'grey', order: 'a', name: 'GREY 16 · ORDER 1', how: 'The printer\'s own greys, no dots', gamma: 1, sharpen: 0.6, local: 0.3 },
    { key: 'B', id: 'grey', order: 'b', name: 'GREY 16 · ORDER 2', how: 'The same greys, layers the other way', gamma: 1, sharpen: 0.6, local: 0.3 },
    { key: 'C', id: 'fs', name: 'FLOYD-STEINBERG, BOTH WAYS', how: 'Dots, error to 4 neighbours', gamma: 0.78, sharpen: 0.6, local: 0.2 },
    { key: 'D', id: 'jjn', name: 'JARVIS-JUDICE-NINKE', how: 'Dots, error spread to 12', gamma: 0.8, sharpen: 0.9, local: 0.2 },
    { key: 'E', id: 'atkinson', name: 'ATKINSON', how: 'Dots, clean and bright', gamma: 0.8, sharpen: 0.8, local: 0.15 },
    { key: 'F', id: 'am', name: 'CLUSTERED DOTS, 45°', how: 'Round dots, steadiest when hot', gamma: 0.9, sharpen: 0.4, local: 0.15 }
  ];
  /* the default for every photograph: GREY 16 sent ORDER 2 (photo test 2, B), mid-tones lifted as photo test 3's D (0.85) and its
     detail a sixth more (local 0.35, edges 0.7), as chosen on the TM-T88V */
  T.BASE = { dither: 'grey', order: 'b', gamma: 0.85, sharpen: 0.7, local: 0.35, clip: 0.5, contrast: 0 };
  /* the dial on the print device: light, detail and contrast, each -0.5 to 0.5 (half as much again, either way) on top of the settled
     settings. light lifts the mid-tones (0.5: half the curve), detail scales local contrast and edges, contrast bends the S either way */
  T.DIAL = ['light', 'detail', 'contrast'];
  T.dial = function (Q, d) { if (!d) return Q; var v = function (k) { var x = +d[k]; return isFinite(x) ? Math.max(-0.5, Math.min(0.5, x)) : 0; }, l = v('light'), e = v('detail'), c = v('contrast');
    if (l) Q.gamma = r2(Math.max(0.3, Math.min(1.6, (+Q.gamma || 0.85) * (1 - l))));
    if (e) { Q.local = r2(Math.max(0, Math.min(1, (+Q.local || 0) * (1 + e)))); Q.sharpen = r2(Math.max(0, Math.min(2.5, (+Q.sharpen || 0) * (1 + e)))); }
    if (c) Q.contrast = r2(Math.max(-1, Math.min(1, (+Q.contrast || 0) + c))); return Q; };
  /* the grey test: the default against one change at a time, each full size */
  T.GREYS = [
    { key: 'A', id: 'grey', name: 'AS SAVED', how: 'Grey 16, order 2' },
    { key: 'B', id: 'greyw', name: 'SPREAD WIDE', how: 'Rounding error spread to 12' },
    { key: 'C', id: 'grey0', name: 'NO SPREAD', how: 'Rounded to the sixteen' },
    { key: 'D', id: 'grey', name: 'LIGHTER', how: 'Mid-tones lifted', d: { gamma: -0.15 } },
    { key: 'E', id: 'grey', name: 'DARKER', how: 'Mid-tones deeper', d: { gamma: 0.15 } },
    { key: 'F', id: 'grey', name: 'MORE DETAIL', how: 'Local contrast and edges up', d: { local: 0.2, sharpen: 0.4 } }
  ];
  /* the ways the old photo test had that are gone, sent to the nearest kept */
  var OLD = { blue: 'fs', model: 'fs' };
  T.dotName = function (id) { return isGrey(id) ? 'GREY 16' : String(id || 'auto').toUpperCase(); };
  /* a photograph (an image or a canvas) laid one way at W dots across: scaled down in halves (no shimmer), stretched to its own black and
     white, its edges lifted, its mid-tones set for the way, through the measured curve when there is one (dots only), then the dots */
  T.lay = function (src, W, q, cal, maxH, crop) { return T.photo(src, W, { clip: 0.5, gamma: q.gamma, contrast: 0, local: q.local || 0, sharpen: q.sharpen, dither: q.id, cal: cal || null }, maxH, crop); };

  /* ───────── the sets the approval page chooses from, and how a print's settings are settled ─────────
     clip: how much of the darkest and lightest is let go when the tones are stretched (%); gamma: the mid-tones (higher darker, under 1 lifted); contrast: an
     S-curve on top (0 to 1); local: detail lifted against what is near it (0 to 1); sharpen: the edges lifted (0 to 2.5); dither: the dots (or grey: none); lineCut: words and lines below this
     lightness print black; bolden: dots added round words and lines (0 to 2); minText: the smallest words, in dots at 512 wide; speed:
     the printer's speed (1 slowest and darkest to 13; 0 as the printer is set); parts: the head heated in 1, 2 or 4 parts (0 as set) */
  T.SETS = {
    soft: { clip: 1, gamma: 0.8, contrast: 0, local: 0, sharpen: 0.7, dither: 'atkinson', lineCut: 200, bolden: 0, minText: 14, speed: 0, parts: 0 },
    crisp: { clip: 2, gamma: 0.72, contrast: 0.25, local: 0, sharpen: 1.1, dither: 'auto', lineCut: 215, bolden: 0, minText: 18, speed: 0, parts: 0 },
    bold: { clip: 3, gamma: 0.62, contrast: 0.4, local: 0, sharpen: 1.3, dither: 'floyd', lineCut: 225, bolden: 1, minText: 20, speed: 0, parts: 0 },
    screen: { clip: 2, gamma: 0.7, contrast: 0.3, local: 0, sharpen: 0.9, dither: 'bayer', lineCut: 215, bolden: 0, minText: 18, speed: 0, parts: 0 },
    graphic: { clip: 4, gamma: 0.75, contrast: 0.7, local: 0, sharpen: 1.6, dither: 'none', lineCut: 230, bolden: 1, minText: 20, speed: 0, parts: 0 }
  };
  /* o: what the approval page saved (printq); photo: the style's own photograph settings. The set first, then the style's photograph,
     then a way the owner chose with its own mid-tones and edges (as the photo test laid it), then every tweak the approval page set apart:
     the owner's word is always last, so it always shows. With the curve and no mid-tones set, the curve stands for them.
     order: how the sixteen greys' four layers are sent (a or b, from the GREY CHECK) */
  T.settle = function (o, photo) { o = o || {}; photo = photo || {}; var b = T.SETS[o.preset] || T.SETS.crisp, out = {}, k, qw = null, has = function (k2) { return o[k2] != null && o[k2] !== ''; };
    for (k in b) out[k] = b[k]; for (k in photo) if (photo[k] != null) out[k] = photo[k];
    if (has('dither')) { out.dither = OLD[o.dither] || o.dither; qw = T.QUALITY.filter(function (q) { return q.id === out.dither; })[0]; if (qw) { out.gamma = qw.gamma; out.sharpen = qw.sharpen; out.clip = 0.5; out.contrast = 0; out.local = qw.local || 0; } }
    else if (photo.dither == null || isGrey(photo.dither)) for (k in T.BASE) if (k !== 'order' && photo[k] == null) out[k] = T.BASE[k];
    out.cal = o.cal ? T.cal(o.cal) : null; if (out.cal && !qw && !isGrey(out.dither) && photo.gamma == null) out.gamma = 1;
    for (k in b) if (k !== 'dither' && has(k) && isFinite(+o[k])) out[k] = +o[k];
    out.order = o.order === 'a' ? 'a' : 'b';
    out.preset = T.SETS[o.preset] ? o.preset : 'crisp';
    /* the tone, last of all, so it reaches every print: light lifts the middle tones, dark deepens them, normal is as saved */
    out.tone = Object.prototype.hasOwnProperty.call(T.TONES, o.tone) ? o.tone : 'normal'; if (T.TONES[out.tone]) T.dial(out, T.TONES[out.tone]); return out; };
  /* the three tones the approval page chooses between, as moves of the dial (light, detail, contrast) */
  T.TONES = { light: { light: 0.22 }, normal: null, dark: { light: -0.22, contrast: 0.08 } };
  /* the site's own settings, as the approval page saved them, for any page that prints (asked once) */
  T.houseQ = function () { if (!T._hq) T._hq = fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (j) { var o = null; try { o = j && j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } return T.settle(o, null); }, function () { return T.settle(null, null); }); return T._hq; };
  /* a photograph's lightness made ready and laid as dots (or greys) with settled settings Q; gives back the way it was laid */
  T.ready = function (L, W, H, Q) { Q = Q || T.settle(null, null); var how = T.tone(L, W, H, Q); T.dots(L, W, H, how); return how; };
  /* what the printer is told before a picture, from settled settings */
  T.opts = function (Q) { Q = Q || {}; return { speed: +Q.speed || 0, parts: +Q.parts || 0, order: Q.order === 'a' ? 'a' : 'b' }; };
  /* a photograph's tones made ready for the dots, in place (L: lightness 0 to 255): stretched to its own black and white, mid-tones,
     contrast, edges, then through the measured curve (the curve is measured in dots, so the greys skip it). Gives back the way to lay it
     (auto: chosen for this picture) */
  /* a soft blur of radius r (two running sums, across then down) */
  function soft(L, W, H, r) { var A = new Float32Array(W * H), B = new Float32Array(W * H), x, y, s, k, m = 2 * r + 1;
    for (y = 0; y < H; y++) { var o = y * W; s = 0; for (k = -r; k <= r; k++) s += L[o + Math.max(0, Math.min(W - 1, k))]; for (x = 0; x < W; x++) { A[o + x] = s / m; s += L[o + Math.min(W - 1, x + r + 1)] - L[o + Math.max(0, x - r)]; } }
    for (x = 0; x < W; x++) { s = 0; for (k = -r; k <= r; k++) s += A[Math.max(0, Math.min(H - 1, k)) * W + x]; for (y = 0; y < H; y++) { B[y * W + x] = s / m; s += A[Math.min(H - 1, y + r + 1) * W + x] - A[Math.max(0, y - r) * W + x]; } }
    return B; }
  T.tone = function (L, W, H, Q) {
    var n = W * H, hist = new Uint32Array(256), l, i, cut = n * Math.max(0, Math.min(10, +Q.clip || 0)) / 100;
    for (l = 0; l < n; l++) hist[Math.max(0, Math.min(255, L[l] | 0))]++;
    var lo = 0, hi = 255, acc = 0; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > cut) { lo = i; break; } } acc = 0; for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > cut) { hi = i; break; } } if (hi - lo < 40) { lo = 0; hi = 255; }
    var span = hi - lo, gm = Math.max(0.3, Math.min(1.6, +Q.gamma || 0.8)), ct = Math.max(-1, Math.min(1, +Q.contrast || 0)), sh = Math.max(0, Math.min(2.5, +Q.sharpen || 0));
    for (l = 0; l < n; l++) { var t = Math.pow(Math.max(0, Math.min(1, (L[l] - lo) / span)), gm); if (ct) t = t + ct * (t - 0.5) * (1 - Math.abs(2 * t - 1)) * 2; L[l] = 255 * Math.max(0, Math.min(1, t)); }
    var lc = Math.max(0, Math.min(1, +Q.local || 0)); if (lc) { var Bl = soft(L, W, H, Math.max(3, Math.round(Math.min(W, H) / 24))); for (l = 0; l < n; l++) L[l] = L[l] + lc * (L[l] - Bl[l]); }
    if (sh) { var B = new Float32Array(n), y, x, dy, dx; for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var s = 0, m = 0; for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) { var y2 = y + dy, x2 = x + dx; if (y2 >= 0 && y2 < H && x2 >= 0 && x2 < W) { s += L[y2 * W + x2]; m++; } } B[y * W + x] = s / m; }
      for (l = 0; l < n; l++) L[l] = L[l] + sh * (L[l] - B[l]); }
    for (l = 0; l < n; l++) L[l] = L[l] < 10 ? 0 : L[l] > 245 ? 255 : L[l];
    /* the greys are for photographs: drawn art (few mid-tones) stays black or white, crisp */
    var how = !Q.dither || Q.dither === 'auto' ? T.pick(L, W, H) : isGrey(Q.dither) && T.pick(L, W, H) === 'none' ? 'none' : Q.dither, lut = Q.cal && !isGrey(how) ? T.curve(Q.cal) : null;
    if (lut) for (l = 0; l < n; l++) L[l] = L[l] ? lut[L[l] | 0] : 0;
    return how; };
  /* lightness of an image's pixels (sRGB weights) */
  T.luma = function (d, n) { var L = new Float32Array(n); for (var l = 0, i = 0; l < n; l++, i += 4) L[l] = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722; return L; };
  /* an image (or a part of it: crop [x, y, w, h] as fractions) scaled to W dots across, no taller than maxH, in halves (no shimmer) */
  T.fit = function (src, W, maxH, crop) {
    var iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height, cr = crop || [0, 0, 1, 1], sx = iw * cr[0], sy = ih * cr[1], sw = iw * cr[2], sh = ih * cr[3];
    var k = Math.min(W / sw, (maxH || 1e9) / sh), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k)), cur = src;
    while (sw / 2 > w * 1.05) { var t = document.createElement('canvas'); t.width = Math.round(sw / 2); t.height = Math.round(sh / 2); var tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(cur, sx, sy, sw, sh, 0, 0, t.width, t.height); cur = t; sx = 0; sy = 0; sw = t.width; sh = t.height; }
    var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(cur, sx, sy, sw, sh, 0, 0, w, h); return c; };
  /* lightness back onto a canvas */
  function paint(c, L) { var x = c.getContext('2d'), im = x.createImageData(c.width, c.height); for (var p = 0; p < L.length; p++) { im.data[p * 4] = im.data[p * 4 + 1] = im.data[p * 4 + 2] = L[p]; im.data[p * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c; }
  /* a photograph laid with settled settings Q, exactly as the site lays it: fitted, toned, dotted (or greyed). c.how: the way it was given */
  T.photo = function (src, W, Q, maxH, crop) { var c = T.fit(src, W, maxH, crop), w = c.width, h = c.height, x = c.getContext('2d'), L = T.luma(x.getImageData(0, 0, w, h).data, w * h);
    var how = T.tone(L, w, h, Q); T.dots(L, w, h, how); paint(c, L); c.how = isGrey(how) ? 'grey' : how; return c; };
  /* sixteen steps black to paper, laid with Q (no stretch, no edges: the tones alone) */
  T.wedge = function (w, h, Q, n) { n = n || 16; var q = {}, k; for (k in Q) q[k] = Q[k]; q.clip = 0; q.sharpen = 0; var L = new Float32Array(w * h), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) L[y * w + x] = Math.min(255, Math.floor(x * n / w) * 255 / (n - 1)); var how = T.tone(L, w, h, q); if (q.dither === 'auto' || !q.dither) how = 'floyd'; T.dots(L, w, h, how);
    var c = document.createElement('canvas'); c.width = w; c.height = h; paint(c, L); c.how = isGrey(how) ? 'grey' : how; return c; };
  /* the tone test: one photograph as the site prints it now (the saved settings), light, normal and dark, each with the sixteen steps
     under it and the saved tone marked. o: { dots, base (the saved printq), n (the test's number), only (one tone, larger) } */
  T.toneTest = function (img, o) {
    o = o || {}; var W = T.grid(o.dots).dots, u = W / 512, sz = function (n) { return Math.max(1, Math.round(n * u)); }, pad = sz(10), base = o.base || {};
    var saved = Object.prototype.hasOwnProperty.call(T.TONES, base.tone) ? base.tone : 'normal', tones = o.only ? [o.only] : ['light', 'normal', 'dark'], parts = [], said = [], H = pad;
    var label = function (t, px) { var c = document.createElement('canvas'); c.width = W; c.height = Math.ceil(px * 1.4); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height);
      x.fillStyle = '#000'; x.textBaseline = 'top'; x.font = T.font(null, 'sans', px); x.fillText(t, pad, Math.round(px * 0.2)); return T.solid(c, 128); };
    var put = function (c, gap) { parts.push({ c: c, y: H }); H += c.height + gap; };
    put(label((o.n ? 'TEST ' + o.n + '  ·  ' : '') + 'TONE  ·  ' + W + ' DOTS', sz(16)), sz(6));
    tones.forEach(function (t) { var q = {}, k; for (k in base) q[k] = base[k]; q.tone = t; var Q = T.settle(q, null);
      put(label(t.toUpperCase() + (t === saved ? '  ·  SAVED' : ''), sz(24)), sz(4));
      put(T.photo(img, W - pad * 2, Q, Math.round(W * (o.only ? 1.25 : 0.62))), sz(6));
      put(T.wedge(W - pad * 2, sz(24), Q, 16), sz(18));
      said.push(t.toUpperCase() + ': ' + T.dotName(Q.dither) + ' · MID ' + Q.gamma + ' · CONTRAST ' + Q.contrast + ' · LOCAL ' + Q.local + ' · EDGES ' + Q.sharpen); });
    var c = document.createElement('canvas'); c.width = W; c.height = H + pad; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height);
    parts.forEach(function (p) { x.drawImage(p.c, Math.round((W - p.c.width) / 2), p.y); });
    return { c: c, said: said, keys: [] }; };
  /* the sixteen greys exactly, black (15) to paper (0), nothing done to them: the GREY CHECK */
  T.steps16 = function (w, h) { var L = new Float32Array(w * h), x, y; for (y = 0; y < h; y++) for (x = 0; x < w; x++) L[y * w + x] = Math.floor(x * 16 / w) * 17;
    var c = document.createElement('canvas'); c.width = w; c.height = h; paint(c, L); c.how = 'grey'; return c; };
  /* words and lines made pure: black below the cut, then a dot or two bolder (as the site does to every receipt's words) */
  T.ink = function (c, cut, bolden) { var x = c.getContext('2d'), W = c.width, H = c.height, im = x.getImageData(0, 0, W, H), d = im.data, n = W * H, k = new Uint8Array(n), l, i;
    cut = Math.max(120, Math.min(250, +cut || 200)); var bo = Math.max(0, Math.min(2, Math.round(+bolden || 0)));
    for (l = 0, i = 0; l < n; l++, i += 4) k[l] = (d[i + 3] < 128 ? 255 : d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) < cut ? 1 : 0;
    for (var r = 0; r < bo; r++) { var k2 = new Uint8Array(k); for (l = 0; l < n; l++) if (!k[l]) { var px = l % W; if ((px > 0 && k[l - 1]) || (px < W - 1 && k[l + 1]) || (l >= W && k[l - W]) || (l < n - W && k[l + W])) k2[l] = 1; } k = k2; }
    for (l = 0, i = 0; l < n; l++, i += 4) { d[i] = d[i + 1] = d[i + 2] = k[l] ? 0 : 255; d[i + 3] = 255; } x.putImageData(im, 0, 0); return c; };

  /* a slip being drawn: words and lines first, made solid ink at the end, and only then the greys laid on (so the words never print grey) */
  function slip(W, H) { var c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d'), later = [], u = W / 512;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.textBaseline = 'top';
    var s = { c: c, x: x, u: u, sz: function (n) { return Math.max(1, Math.round(n * u)); },
      pic: function (p, x0, y0) { if (p.how === 'grey') later.push([p, x0, y0]); else x.drawImage(p, x0, y0); },
      put: function (t, fam, px, x0, y0, mw) { var f = px; do { x.font = T.font(null, fam, s.sz(f)); f -= 1; } while (f > 8 && x.measureText(t).width > mw); x.fillText(t, x0, y0); },
      rule: function (y0) { for (var dx = s.sz(10); dx < W - s.sz(10); dx += s.sz(8)) x.fillRect(dx, y0, s.sz(3), 1); },
      done: function (h) { T.solid(c, 128); later.forEach(function (l) { x.drawImage(l[0], l[1], l[2]); }); if (!h || h >= H) return c; var o = document.createElement('canvas'); o.width = W; o.height = h; o.getContext('2d').drawImage(c, 0, 0); return o; } };
    return s; }
  /* n steps d apart that hold v, moved whole to stay between a and b */
  function around(v, d, n, a, b) { var lo = -Math.floor((n - 1) / 2); while (lo < 0 && v + lo * d < a - 1e-9) lo++; while (lo > -(n - 1) && v + (lo + n - 1) * d > b + 1e-9) lo--;
    var r = []; for (var i = 0; i < n; i++) r.push(r2(Math.max(a, Math.min(b, v + (lo + i) * d)))); return r; }
  var own = function (v) { return +v ? String(v) : 'OWN'; };
  /* every setting in two lines, for the top of a slip */
  function said(Q, how) { return ['SET ' + String(Q.preset || 'crisp').toUpperCase() + ' · DOTS ' + T.dotName(Q.dither) + (Q.dither === 'auto' || !Q.dither ? ' (' + T.dotName(how) + ')' : '') + (isGrey(how) || isGrey(Q.dither) ? ' · ORDER ' + (Q.order === 'a' ? 1 : 2) : '') + ' · CURVE ' + (Q.cal ? Q.cal.b + '/' + Q.cal.m + '/' + Q.cal.w : 'OFF'),
    'MID ' + r2(+Q.gamma || 0) + ' · CONTRAST ' + r2(+Q.contrast || 0) + ' · LOCAL ' + r2(+Q.local || 0) + ' · EDGES ' + r2(+Q.sharpen || 0) + ' · STRETCH ' + r2(+Q.clip || 0) + ' · SPEED ' + own(Q.speed) + ' · PARTS ' + own(Q.parts)]; }

  /* ───────── TUNE: the saved settings, and clear steps either side, on one slip ─────────
     Every sample big, two to a row, each with a letter and its number under it: the photograph as the site prints it now (every setting
     written above it), four mid-tones, two contrasts, two edges, then three bands at three speeds (the printer is told each speed as it
     reaches the band). o: { dots, q (settled), crop }. Gives back { c, steps } for T.raster */
  T.tune = function (img, o) { o = o || {}; var W = T.grid(o.dots).dots, Q = o.q || T.settle({}), crop = o.crop || [0.18, 0.12, 0.64, 0.6], u = W / 512, sz = function (n) { return Math.max(1, Math.round(n * u)); }, pad = sz(10);
    var withQ = function (k, v) { var q = {}, j; for (j in Q) q[j] = Q[j]; q[k] = v; return q; };
    var pw = Math.floor((W - pad * 3) / 2), ph = Math.round(pw * 0.9), lab = sz(30), first = T.photo(img, W - pad * 2, Q, sz(380));
    /* the greys show small changes, so their steps are finer */
    var fine = isGrey(Q.dither), st = fine ? [0.1, 0.15, 0.15, 0.3] : [0.25, 0.5, 0.3, 1.2];
    var groups = [['MID-TONES', 'gamma', 'MID', around(+Q.gamma || 0.8, st[0], 4, 0.3, 1.6)], ['CONTRAST', 'contrast', 'CONTRAST', around(+Q.contrast || 0, st[1], 2, 0, 1)], ['LOCAL CONTRAST', 'local', 'LOCAL', around(+Q.local || 0, st[2], 2, 0, 1)], ['EDGES', 'sharpen', 'EDGES', around(+Q.sharpen || 0, st[3], 2, 0, 2.5)]];
    var speeds = [13, 6, 1], bandH = sz(150), wl = W - pad * 3 - pw;
    var H = pad + sz(76) + first.height + sz(8) + sz(24) + sz(30) + groups.reduce(function (a, g) { return a + sz(34) + Math.ceil(g[3].length / 2) * (ph + lab); }, 0) + sz(34) + speeds.length * (bandH + sz(14)) + sz(40) + pad;
    var S = slip(W, H), y = pad, n = 0, L = function () { return String.fromCharCode(65 + n++); }, said2 = said(Q, first.how), keys = [], key = function (t) { keys.push(t); return t; };
    S.put('TUNE' + (o.n ? ' · TEST ' + o.n : ''), 'sans', 24, pad, y, W - pad * 2); S.put(said2[0], 'mono', 13, pad, y + sz(32), W - pad * 2); S.put(said2[1], 'mono', 13, pad, y + sz(52), W - pad * 2);
    y += sz(76); S.pic(first, Math.round((W - first.width) / 2), y); y += first.height + sz(8);
    S.pic(T.wedge(W - pad * 2, sz(24), Q), pad, y); y += sz(24); S.put('AS SAVED · BLACK → PAPER', 'mono', 12, pad, y + sz(8), W - pad * 2); y += sz(30);
    groups.forEach(function (g) { S.rule(y + sz(4)); S.put(g[0], 'sans', 18, pad, y + sz(12), W - pad * 2); y += sz(34);
      g[3].forEach(function (v, i) { var x0 = pad + (i % 2) * (pw + pad), p = T.photo(img, pw, withQ(g[1], v), ph, crop); S.pic(p, x0 + Math.round((pw - p.width) / 2), y);
        S.put(key(L() + '  ' + g[2] + ' ' + v + (v === r2(+Q[g[1]] || 0) ? '  SAVED' : '')), 'mono', 15, x0, y + ph + sz(6), pw);
        if (i % 2 || i === g[3].length - 1) y += ph + lab; }); });
    S.rule(y + sz(4)); S.put('SPEED', 'sans', 18, pad, y + sz(12), W - pad * 2); y += sz(34);
    var steps = [];
    speeds.forEach(function (sp) { steps.push({ y: y, speed: sp }); S.pic(T.photo(img, pw, Q, bandH, crop), pad, y); var wx = pad * 2 + pw; S.pic(T.wedge(wl, sz(70), Q), wx, y);
      S.put(key(L() + '  SPEED ' + sp + (sp === +Q.speed ? '  SAVED' : '')), 'mono', 15, wx, y + sz(84), wl); y += bandH + sz(14); });
    steps.push({ y: y, speed: +Q.speed || 0 });
    S.put('1 SLOWEST AND DARKEST · 13 FASTEST', 'mono', 12, pad, y + sz(10), W - pad * 2);
    return { c: S.done(), steps: steps, said: said2, keys: keys }; };

  /* the photo test, round the default alone (GREY 16, ORDER 2): first the sixteen greys numbered, black to paper (where they stop
     stepping evenly is the grey curve to come), then the photograph as saved and one change at a time, big, each with its numbers.
     o.q: the saved settings (settled). Gives back { c, steps } for T.raster: every grey part sent ORDER 2 */
  T.photoTest = function (img, o) { o = o || {}; var g0 = T.grid(o.dots), W = g0.dots, u = W / 512, sz = function (n) { return Math.max(1, Math.round(n * u)); }, pad = sz(10);
    var Q0 = o.q || T.settle({}), base = {}, k; for (k in T.BASE) base[k] = T.BASE[k]; if (isGrey(Q0.dither)) ['gamma', 'sharpen', 'local', 'clip', 'contrast'].forEach(function (k2) { if (Q0[k2] != null) base[k2] = Q0[k2]; });
    /* each photograph 360 dots tall: all seven grey parts still go as one print (under 900 KB sent) */
    var pw = W - pad * 2, ph = sz(360), wh = sz(40), sh = sz(22), nums = function (q) { return 'MID ' + r2(q.gamma) + ' · LOCAL ' + r2(q.local) + ' · EDGES ' + r2(q.sharpen); };
    var parts = T.GREYS.map(function (g) { var q = {}, j; for (j in base) q[j] = base[j]; q.dither = g.id; for (j in g.d || {}) q[j] = r2(Math.max(0, (+q[j] || 0) + g.d[j])); q.cal = null;
      return { g: g, q: q, p: T.photo(img, pw, q, ph), w: T.wedge(pw, sh, { gamma: 1, contrast: 0, dither: g.id }) }; });
    var H = pad + sz(60) + sz(30) + wh + sz(28) + sz(30) + parts.reduce(function (a2, s) { return a2 + sz(10) + s.p.height + sh + sz(62); }, 0) + pad;
    var S = slip(W, H), y = pad, steps = [], keys = [], head = W + ' DOTS · ' + g0.dpi + ' DPI · GREY 16 · ORDER 2 · SPEED ' + own(o.speed) + ' · PARTS ' + own(o.parts);
    S.put('PHOTO TEST' + (o.n ? ' · TEST ' + o.n : ''), 'sans', 24, pad, y, W - pad * 2); S.put(head, 'mono', 13, pad, y + sz(32), W - pad * 2);
    y += sz(60); S.rule(y); S.put('GREY STEPS · WHERE DO THEY STOP CHANGING?', 'sans', 18, pad, y + sz(8), W - pad * 2); y += sz(30);
    steps.push({ y: y, order: 'b' }); S.pic(T.steps16(pw, wh), pad, y); for (var i = 0; i < 16; i++) S.put(String(15 - i), 'mono', 12, pad + Math.round((i + 0.3) * pw / 16), y + wh + sz(5), pw / 16);
    y += wh + sz(28) + sz(30);
    parts.forEach(function (s) { S.rule(y); y += sz(10); steps.push({ y: y, order: 'b' }); S.pic(s.p, pad + Math.round((pw - s.p.width) / 2), y); y += s.p.height; S.pic(s.w, pad, y); y += sh;
      S.put(s.g.key + '  ' + s.g.name, 'sans', 20, pad, y + sz(8), pw); keys.push(s.g.key + '  ' + s.g.name + ' · ' + nums(s.q));
      S.put(s.g.how.toUpperCase() + ' · ' + nums(s.q), 'mono', 13, pad, y + sz(36), pw); y += sz(62); });
    return { c: S.done(), steps: steps, said: [head], keys: ['GREY STEPS 15 BLACK → 0 PAPER'].concat(keys) }; };

  /* the text test: the site's words in each paper font at six sizes, set four ways (two cuts, bolder or not, each with a letter), lines one
     to three dots, then the printer's own letters sent as text (it draws those itself), to choose WORDS AND LINES CUT, BOLDER and the
     smallest words. Gives back { c, after }: after goes to T.raster */
  T.textTest = function (o) { o = o || {}; var W = T.grid(o.dots).dots, u = W / 512, sz = function (n) { return Math.max(1, Math.round(n * u)); }, pad = sz(10), sizes = [12, 14, 16, 18, 20, 24];
    var ways = [[200, 0], [230, 0], [200, 1], [230, 1]], lineH = sz(34), blockH = sz(30) + T.PAPER_FONTS.length * lineH + sz(10);
    var H = pad + sz(60) + ways.length * blockH + sz(30) + sz(60) + sz(30) + pad, S = slip(W, H), y = pad;
    S.put('TEXT TEST' + (o.n ? ' · TEST ' + o.n : ''), 'sans', 24, pad, y, W - pad * 2); S.put('SIZES IN DOTS · ' + W + ' WIDE · SPEED ' + own(o.speed), 'mono', 13, pad, y + sz(32), W - pad * 2); y += sz(60);
    ways.forEach(function (w, k) { S.rule(y); S.put(String.fromCharCode(65 + k) + '  CUT ' + w[0] + ' · BOLDER ' + w[1], 'mono', 15, pad, y + sz(8), W - pad * 2); y += sz(30);
      var b = document.createElement('canvas'); b.width = W; b.height = T.PAPER_FONTS.length * lineH; var bx = b.getContext('2d'); bx.fillStyle = '#fff'; bx.fillRect(0, 0, W, b.height); bx.fillStyle = '#000'; bx.textBaseline = 'top';
      T.PAPER_FONTS.forEach(function (f, i) { var xx = pad; sizes.forEach(function (n) { bx.font = T.font(null, f, sz(n)); var t = 'Kelp ' + n; if (xx + bx.measureText(t).width < W - pad) bx.fillText(t, xx, i * lineH + sz(26 - n)); xx += bx.measureText(t).width + sz(10); }); });
      S.x.drawImage(T.ink(b, w[0], w[1]), 0, y); y += b.height + sz(10); });
    S.rule(y); S.put('LINES 1 · 2 · 3 DOTS', 'mono', 13, pad, y + sz(8), W - pad * 2); y += sz(30);
    [1, 2, 3].forEach(function (n) { S.x.fillRect(pad, y, W - pad * 2, n); y += sz(14); }); y += sz(18);
    S.put('BELOW: THE PRINTER\'S OWN LETTERS', 'mono', 13, pad, y, W - pad * 2); y += sz(30);
    var after = [], txt = function (s) { for (var i = 0; i < s.length; i++) after.push(s.charCodeAt(i) & 127); after.push(10); };
    after.push(0x1B, 0x61, 0x00, 0x1B, 0x4D, 0x00); txt('E  FONT A  The island prints 12345');
    after.push(0x1B, 0x4D, 0x01); txt('F  FONT B  The island prints 12345 small');
    after.push(0x1B, 0x4D, 0x00, 0x1B, 0x45, 0x01); txt('G  FONT A BOLD  The island prints');
    after.push(0x1B, 0x45, 0x00, 0x1D, 0x21, 0x11); txt('H  DOUBLE');
    after.push(0x1D, 0x21, 0x00);
    return { c: S.done(y + pad), after: after, said: ['SIZES 12 14 16 18 20 24 · FONTS ' + T.PAPER_FONTS.join(' ').toUpperCase()], keys: ways.map(function (w, k) { return String.fromCharCode(65 + k) + '  CUT ' + w[0] + ' · BOLDER ' + w[1]; }).concat(['E  FONT A', 'F  FONT B', 'G  FONT A BOLD', 'H  FONT A DOUBLE']) }; };
  /* a small picture of a slip for the test log, one bit, "w,h,base64" (as the site keeps a print's picture) */
  T.thumb = function (cv, w) { /* 160 dots wide; a long print narrower, so its picture stays near 6 kB */ w = w || 160; while (w > 64 && Math.ceil(w / 8) * Math.round(cv.height * w / cv.width) > 6000) w -= 8; var h = Math.max(1, Math.round(cv.height * w / cv.width)), c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0, w, h);
    var L = T.luma(x.getImageData(0, 0, w, h).data, w * h), rb = Math.ceil(w / 8), out = new Uint8Array(rb * h); T.dots(L, w, h, 'fs'); for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (L[yy * w + xx] < 128) out[yy * rb + (xx >> 3)] |= 0x80 >> (xx & 7);
    var bin = ''; for (var k = 0; k < out.length; k += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(k, k + 0x8000)); return w + ',' + h + ',' + btoa(bin); };

  /* ───────── to the printer ─────────
     o: { speed (1 slowest and darkest to 13; 0 as the printer is set), parts (the head heated in 1, 2 or 4 parts; 0 as set), order ('b',
     the default, or 'a': how the sixteen greys' four layers are sent), after (bytes sent after the picture, before the cut) }. A number (the old heat,
     which the TM-T88V never took) is let go; grey: true lets rows with greys go as greys (only a slip made for them: elsewhere a
     soft edge is not a grey, and every row goes one-bit). steps: [{ y, speed, parts, order }] a change from row y down.
     Rows of black and paper alone go as one-bit raster (GS v 0, 255 rows a time); rows with a grey in them as multi-tone graphics (GS ( L:
     four one-bit layers, together the sixteen greys, up to 400 rows a time, then printed) */
  T.raster = function (cv, o, steps) { o = o && typeof o === 'object' ? o : {};
    var W = cv.width, H = cv.height, bw = W >> 3, d = cv.getContext('2d').getImageData(0, 0, W, H).data, out = [0x1B, 0x40], y, x, p, v, xb, bit;
    var spd = function (s) { s = Math.round(+s || 0); return s >= 1 && s <= 13 ? s : 0; }, prt = function (s) { s = +s; return s === 1 || s === 2 || s === 4 ? s : 0; }, now = { speed: 0, parts: 0 };
    var tell = function (s) { var sp = spd(s.speed), pa = prt(s.parts); if (sp !== now.speed) { out.push(0x1D, 0x28, 0x4B, 0x02, 0x00, 0x32, sp); now.speed = sp; } if (pa !== now.parts) { out.push(0x1D, 0x28, 0x4B, 0x02, 0x00, 0x61, pa); now.parts = pa; } };
    var st = (steps || []).filter(function (s) { return s && s.y >= 0 && s.y < H; }).sort(function (a, b) { return a.y - b.y; }), cut = {};
    st.forEach(function (s) { cut[Math.round(s.y)] = 1; });
    var at = function (y0) { var r = { speed: o.speed, parts: o.parts, order: o.order }; st.forEach(function (s) { if (s.y <= y0) for (var k in r) if (s[k] != null) r[k] = s[k]; }); return r; };
    /* which rows hold a grey; a short run of black-and-paper rows between greys goes with them */
    var g = new Uint8Array(H); if (o.grey) for (y = 0; y < H; y++) for (x = 0, p = y * W * 4; x < W; x++, p += 4) { v = d[p]; if (v > 8 && v < 247) { g[y] = 1; break; } }
    for (y = 0; y < H;) { if (g[y]) { y++; continue; } var e = y; while (e < H && !g[e]) e++; if (y > 0 && e < H && e - y < 24) for (var q = y; q < e; q++) g[q] = 1; y = e; }
    /* a grey band is printed only once all of it is in (400 rows: the most the printer holds), so the paper stops between bands and a faint line
       can show there: a band ends on a row of bare paper (the gap between pictures) where it can */
    var white = function (yy) { for (var xx = 0, pp = yy * W * 4; xx < W; xx++, pp += 4) if (d[pp] < 247) return false; return true; }, glim = 400;
    var REP = false; for (var a = 0; a < H;) { var grey = g[a], lim = grey ? glim : 255, b = a + 1; while (b < H && g[b] === grey && !cut[b] && b - a < lim) b++;
      /* inside a picture with no bare row to end on: end on its lightest row in the last hundred and fifty, and the next band starts
         by printing that row again, over the join, so the stop shows as little as it can */
      var inPic = false; if (grey && b < H && g[b] === grey && !cut[b]) { var wy, fw = 0; for (wy = b - 1; wy > a + 60; wy--) if (white(wy)) { b = wy + 1; fw = 1; break; }
        if (!fw) { var best = b - 1, bl = -1; for (wy = b - 1; wy > Math.max(a + 60, b - 150); wy--) { var sm = 0; for (var xx2 = 0, pp2 = wy * W * 4; xx2 < W; xx2++, pp2 += 4) sm += d[pp2]; if (sm > bl) { bl = sm; best = wy; } } b = best + 1; inPic = true; } }
      var a1 = grey && REP ? a - 1 : a; REP = inPic;
      var s = at(a), h = b - a1; tell(s);
      if (!grey) { out.push(0x1D, 0x76, 0x30, 0x00, bw & 0xFF, bw >> 8, h & 0xFF, h >> 8);
        for (y = a; y < b; y++) for (xb = 0; xb < bw; xb++) { v = 0; for (bit = 0; bit < 8; bit++) if (d[(y * W + xb * 8 + bit) * 4] < 128) v |= 0x80 >> bit; out.push(v); } }
      else { var n = bw * h + 10, lv = new Uint8Array(bw * 8 * h);
        for (y = a1; y < b; y++) for (x = 0; x < bw * 8; x++) lv[(y - a1) * bw * 8 + x] = 15 - Math.max(0, Math.min(15, Math.round(d[(y * W + x) * 4] / 17)));
        for (var c = 0; c < 4; c++) { var sh = s.order === 'a' ? c : 3 - c; /* layer c (colour 49 + c) carries this bit of the darkness, 0 to 15 */
          out.push(0x1D, 0x28, 0x4C, n & 0xFF, n >> 8, 0x30, 0x70, 0x34, 0x01, 0x01, 0x31 + c, (bw * 8) & 0xFF, (bw * 8) >> 8, h & 0xFF, h >> 8);
          for (p = 0; p < lv.length; p += 8) { v = 0; for (bit = 0; bit < 8; bit++) if ((lv[p + bit] >> sh) & 1) v |= 0x80 >> bit; out.push(v); } }
        out.push(0x1D, 0x28, 0x4C, 0x02, 0x00, 0x30, 0x32); }
      a = b; }
    if (o.after) for (var k2 = 0; k2 < o.after.length; k2++) out.push(o.after[k2] & 0xFF);
    out.push(0x1B, 0x64, 0x04, 0x1D, 0x56, 0x42, 0x00);
    var str = ''; for (var i = 0; i < out.length; i += 0x8000) str += String.fromCharCode.apply(null, out.slice(i, i + 0x8000)); return btoa(str);
  };
  /* the printer's own darkness, kept in it (GS ( E: into its settings, the darkness for one-bit and for greys, out again; it restarts).
     v: -6 lightest to 6 darkest, 0 standard; 'dip': back to its switches. A job on its own */
  T.darkness = function (v) { var w = function (n) { n = n & 0xFFFF; return [n & 0xFF, n >> 8]; }, mono = v === 'dip' ? 100 : Math.max(-6, Math.min(6, Math.round(+v || 0))), tone = v === 'dip' ? 0 : mono;
    var out = [0x1D, 0x28, 0x45, 0x03, 0x00, 0x01, 0x49, 0x4E, 0x1D, 0x28, 0x45, 0x07, 0x00, 0x05, 0x05].concat(w(mono), [0x75], w(tone), [0x1D, 0x28, 0x45, 0x04, 0x00, 0x02, 0x4F, 0x55, 0x54]);
    return btoa(String.fromCharCode.apply(null, out)); };
  /* a canvas made solid ink: every dot below the cut black, the rest paper */
  T.solid = function (c, cut) {
    var g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, k = cut || 128;
    for (var i = 0; i < d.length; i += 4) { var v = (d[i + 3] < 128 ? 255 : d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) < k ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  };

  /* ───────── the fonts that print clean at one bit: heavy enough that no stroke is thinner than a dot ─────────
     [weight, family]. hand is the poster's own on screen; on paper it is set in sans */
  T.FONTS = {
    sans: ['700', '"Helvetica Neue", Helvetica, Arial, sans-serif'],
    narrow: ['600', '"Archivo Narrow", "Arial Narrow", "Helvetica Neue", Arial, sans-serif'],
    serif: ['900', 'Fraunces, "Cooper Black", Georgia, serif'],
    mono: ['700', 'ui-monospace, Menlo, Consolas, "Courier New", monospace'],
    hand: ['400', '"Architects Daughter", "Comic Sans MS", "Bradley Hand", cursive']
  };
  T.PAPER_FONTS = ['sans', 'narrow', 'serif', 'mono'];
  /* a font key as a CSS font: "sans", "narrow:500", or "asset:<name>" (a font the style carries); px already on the grid */
  T.font = function (st, key, px, paper) {
    var k = String(key || 'sans'), wt = null, m = k.match(/^(\w+):(\d{3})$/); if (m) { k = m[1]; wt = m[2]; }
    var a = /^asset:([\w-]{1,24})$/.exec(String(key || ''));
    if (a && st && st.assets && st.assets[a[1]] && /^data:font\//.test(st.assets[a[1]])) return '400 ' + px + 'px "' + famOf(st, a[1]) + '", ' + T.FONTS.sans[1];
    if (!T.FONTS[k] || (paper && k === 'hand')) k = 'sans'; var f = T.FONTS[k]; return (wt || f[0]) + ' ' + px + 'px ' + f[1];
  };
  var famOf = function (st, name) { return 'ngs-' + String(st.id || 's').replace(/[^\w-]/g, '') + '-' + name; };
  var LOADED = {};
  /* the fonts a style carries, made ready once (a promise; never fails) */
  T.fontsOf = function (st) {
    if (!st || !st.assets || !window.FontFace || !document.fonts) return Promise.resolve();
    return Promise.all(Object.keys(st.assets).filter(function (n) { return /^data:font\//.test(st.assets[n]); }).map(function (n) {
      var fam = famOf(st, n); if (LOADED[fam]) return LOADED[fam];
      try { var ff = new FontFace(fam, 'url(' + st.assets[n] + ')'); return (LOADED[fam] = ff.load().then(function (f) { document.fonts.add(f); }).catch(function () {})); } catch (e) { return Promise.resolve(); }
    })).then(function () {});
  };

  /* ───────── styles: one JSON (and its assets) sets the whole receipt ─────────
     fonts { head, body, small } on paper; screen { head, body, small } on screen (else the same); size: the words on paper against the
     poster as drawn (1.3: a third bigger); lead: line spacing; margin; photo { dither (auto | atkinson | floyd | bayer | none),
     contrast, sharpen, gamma }; frame (hand | rule | box | none) round the picture; rule (dots | solid | none) under the words;
     top (mark | band | none): the mark and the name, or the same reversed out of a solid black band; night (solid | shade): a dark
     print solid black, or a fine shade; colours { paper, ink } on screen (the paper key swaps them); mark: an asset (a small image)
     printed at the foot; assets { name: data URL } fonts (woff2) and images (png) */
  T.HOUSE = [
    { id: 'house', name: 'HOUSE', by: 'novel.global', fonts: { head: 'sans', body: 'sans', small: 'sans' }, screen: { head: 'hand', body: 'narrow', small: 'sans:500' },
      size: 1.3, lead: 1, margin: 1, photo: {}, frame: 'hand', rule: 'dots', top: 'mark', night: 'solid' },
    { id: 'press', name: 'PRESS', by: 'novel.global', fonts: { head: 'mono', body: 'mono', small: 'mono' }, size: 1.25, lead: 1.05, margin: 0.8,
      photo: { dither: 'floyd', contrast: 0.5, sharpen: 1.3, gamma: 0.7 }, frame: 'box', rule: 'solid', top: 'band', night: 'solid', colours: { paper: '#0E0F11', ink: '#E8E6DF' } },
    { id: 'quiet', name: 'QUIET', by: 'novel.global', fonts: { head: 'narrow', body: 'narrow', small: 'narrow:500' }, size: 1.2, lead: 1.15, margin: 1.25,
      photo: { dither: 'atkinson', contrast: 0.15, sharpen: 0.8 }, frame: 'none', rule: 'none', top: 'mark', night: 'solid', colours: { paper: '#F7F5EE', ink: '#1B1B1B' } },
    { id: 'loud', name: 'LOUD', by: 'novel.global', fonts: { head: 'serif', body: 'sans', small: 'sans' }, size: 1.5, lead: 0.95, margin: 0.7,
      photo: { dither: 'auto', contrast: 0.65, sharpen: 1.5, gamma: 0.66 }, frame: 'rule', rule: 'solid', top: 'band', night: 'solid' }
  ];
  var ONE = { frame: ['hand', 'rule', 'box', 'none'], rule: ['dots', 'solid', 'none'], top: ['mark', 'band', 'none'], night: ['solid', 'shade'], dither: ['auto', 'grey', 'atkinson', 'floyd', 'bayer', 'fs', 'jjn', 'am', 'none'] };
  var num = function (v, lo, hi, d) { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  var word = function (v, n) { return String(v == null ? '' : v).replace(/[^\w .·'&+-]/g, '').trim().slice(0, n); };
  var col = function (v) { return /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : null; };
  var fkey = function (v, assets) { var s = String(v || ''); if (/^asset:[\w-]{1,24}$/.test(s) && assets && assets[s.slice(6)]) return s; return /^(sans|narrow|serif|mono|hand)(:[1-9]00)?$/.test(s) ? s : null; };
  /* a style as it may be used: every field checked and kept within its bounds, anything else let go. An artist's pack is never trusted */
  T.clean = function (s) {
    if (!s || typeof s !== 'object') return null; var o = { id: word(s.id, 32).replace(/[^\w-]/g, '') || 's' + Math.abs(hash(JSON.stringify(s))).toString(36), name: word(s.name, 24).toUpperCase() || 'STYLE', by: word(s.by, 40) };
    var A = {}, tot = 0; if (s.assets && typeof s.assets === 'object') Object.keys(s.assets).slice(0, 6).forEach(function (n) { var v = String(s.assets[n] || ''), nm = String(n).replace(/[^\w-]/g, '').slice(0, 24);
      if (nm && /^data:(font\/(woff2|woff|ttf|otf)|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/.test(v) && tot + v.length <= 90000) { A[nm] = v; tot += v.length; } });
    if (Object.keys(A).length) o.assets = A;
    var F = function (f) { var r = {}; if (!f || typeof f !== 'object') return null; ['head', 'body', 'small'].forEach(function (k) { var v = fkey(f[k], A); if (v) r[k] = v; }); return Object.keys(r).length ? r : null; };
    o.fonts = F(s.fonts) || { head: 'sans', body: 'sans', small: 'sans' }; ['head', 'body', 'small'].forEach(function (k) { if (!o.fonts[k]) o.fonts[k] = o.fonts.body || o.fonts.head || 'sans'; }); var sc = F(s.screen); if (sc) o.screen = sc;
    o.size = num(s.size, 0.8, 2, 1.3); o.lead = num(s.lead, 0.8, 1.6, 1); o.margin = num(s.margin, 0.5, 1.8, 1);
    var p = s.photo && typeof s.photo === 'object' ? s.photo : {}; o.photo = {}; if (ONE.dither.indexOf(p.dither) >= 0) o.photo.dither = p.dither;
    if (p.contrast != null) o.photo.contrast = num(p.contrast, 0, 1, 0.25); if (p.sharpen != null) o.photo.sharpen = num(p.sharpen, 0, 2.5, 1); if (p.gamma != null) o.photo.gamma = num(p.gamma, 0.3, 1.6, 0.8);
    ['frame', 'rule', 'top', 'night'].forEach(function (k) { o[k] = ONE[k].indexOf(s[k]) >= 0 ? s[k] : ONE[k][0]; });
    if (s.colours && col(s.colours.paper) && col(s.colours.ink)) o.colours = { paper: col(s.colours.paper), ink: col(s.colours.ink) };
    if (s.mark && A[String(s.mark)] && /^data:image\//.test(A[String(s.mark)])) o.mark = String(s.mark);
    return o;
  };
  /* a mod pack: { name, by, styles: [...] }, or one style alone */
  T.pack = function (j) {
    if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) { return null; } }
    if (!j || typeof j !== 'object') return null; var list = Array.isArray(j.styles) ? j.styles : j.fonts || j.photo ? [j] : [];
    var styles = list.slice(0, 12).map(T.clean).filter(Boolean); if (!styles.length) return null;
    return { name: word(j.name, 40).toUpperCase() || styles[0].name, by: word(j.by, 40), styles: styles };
  };
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  T.hash = hash;
  T.HOUSE = T.HOUSE.map(T.clean);
  /* the darker of a style's two colours is its dark paper */
  T.lum = function (hex) { var n = parseInt(String(hex).slice(1), 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114; };
  T.rgb = function (hex) { var n = parseInt(String(hex).slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); };

  /* ───────── the calibration strip ─────────
     W dots wide. Eleven patches as the printer lays them (nothing done but the dots), numbered 0 to 10; the same through the curve as
     it is now (an even ramp once tuned); a solid black block (stripes or grey in it: more heat); words at four sizes in each paper font;
     lines one, two and three dots thick */
  T.strip = function (o) {
    o = o || {}; var g0 = T.grid(o.dots), W = g0.dots, how = o.dither === 'bayer' ? 'bayer' : 'floyd', lut = T.curve(o.cal), u = W / 512, pad = Math.round(16 * u);
    var pw = Math.floor((W - pad * 2) / 11), ph = Math.round(64 * u), H = Math.round(980 * u), c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.textBaseline = 'top';
    var sz = function (n) { return Math.round(n * u); }, y = pad;
    x.font = T.font(null, 'sans', sz(26)); x.fillText('CALIBRATION' + (o.n ? ' · TEST ' + o.n : ''), pad, y); x.font = T.font(null, 'sans', sz(16)); var r = g0.dots + ' DOTS · ' + g0.dpi + ' DPI · SPEED ' + (+o.speed || 'OWN'); x.fillText(r, W - pad - x.measureText(r).width, y + sz(8)); y += sz(44);
    var row = function (label, map) {
      x.font = T.font(null, 'sans', sz(16)); x.fillText(label, pad, y); y += sz(24);
      var L = new Float32Array(pw * ph); for (var i = 0; i <= 10; i++) { var v = map(Math.round(i * 25.5)); for (var q = 0; q < L.length; q++) L[q] = v; T.dots(L, pw, ph, how);
        var im = x.createImageData(pw, ph); for (q = 0; q < L.length; q++) { im.data[q * 4] = im.data[q * 4 + 1] = im.data[q * 4 + 2] = L[q]; im.data[q * 4 + 3] = 255; } x.putImageData(im, pad + i * pw, y);
        x.fillStyle = '#000'; x.font = T.font(null, 'mono', sz(18)); var t = String(i); x.fillText(t, pad + i * pw + (pw - x.measureText(t).width) / 2, y + ph + sz(4)); }
      y += ph + sz(34);
    };
    row('AS IT PRINTS  ·  ' + how.toUpperCase(), function (v) { return v; });
    var k = T.cal(o.cal); row('THROUGH THE CURVE  ·  ' + k.b + ' / ' + k.m + ' / ' + k.w, function (v) { return lut[v]; });
    x.font = T.font(null, 'sans', sz(16)); x.fillText('SOLID BLACK', pad, y); y += sz(24); x.fillRect(pad, y, W - pad * 2, sz(90)); y += sz(90) + sz(22);
    T.PAPER_FONTS.forEach(function (f) { var xx = pad; [14, 18, 24, 32].forEach(function (n) { x.font = T.font(null, f, sz(n)); var t = f + ' ' + n; x.fillText(t, xx, y + sz(32 - n)); xx += x.measureText(t).width + sz(14); }); y += sz(44); });
    y += sz(6); [1, 2, 3].forEach(function (n) { x.fillRect(pad, y, W - pad * 2, n); y += sz(14); });
    x.font = T.font(null, 'sans', sz(14)); ['b: the lightest patch still solid black', 'm: the patch half way to paper', 'w: the darkest patch that looks like paper'].forEach(function (t) { y += sz(4); x.fillText(t, pad, y); y += sz(20); });
    var out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + pad); out.getContext('2d').drawImage(c, 0, 0);
    return T.solid(out, 128);
  };

  window.THERMAL = T;
})();
/* Direct Action · the approval page. Everything sent waits here until it is shown or refused; the printers are paired here.
   The password is the ADMIN_KEY secret set in Cloudflare. It is kept in this tab only (sessionStorage) and sent with each
   request; nothing here is cached. Everything shown is set as text, never as markup. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  /* an original upload's file ending, by its kind */
  const extOf = t => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif', 'image/avif': 'avif' })[String(t || '').split(';')[0]] || 'jpg';
  const main = $('#main'); let KEY = sessionStorage.getItem('da.admin') || ''; let tab = 'overview';
  /* each cell of a table carries its column's heading, so on a phone (headings hidden, cells in a row) a number still says what it is */
  new MutationObserver(() => { for (const t of main.querySelectorAll('table.makers:not([data-h])')) { t.dataset.h = '1'; const hs = [...t.querySelectorAll('thead th')].map(th => th.textContent); if (hs.length) for (const tr of t.querySelectorAll('tbody tr')) [...tr.children].forEach((td, i) => { if (hs[i]) td.dataset.h = hs[i]; }); } }).observe(main, { childList: true, subtree: true });
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null) e.append(c); return e; };
  /* a word at the foot for a moment: every setting saved says so, with UNDO beside it, and one that did not go through is marked unsaved again */
  let TOLD = 0, SAVING = null, FROM = null;
  function tell(t, bad, undo) { let b = $('#told'); if (!b) { b = el('div', { id: 'told', role: 'status', 'aria-live': 'polite' }); document.body.append(b); }
    b.replaceChildren(el('span', { text: t }), ...(undo ? [el('button', { type: 'button', text: 'UNDO', onclick: () => { b.className = ''; Promise.resolve(undo()).catch(() => tell('Not undone. Try again.', true)); } })] : []));
    b.className = 'on' + (bad ? ' bad' : '') + (undo ? ' undo' : ''); clearTimeout(TOLD); TOLD = setTimeout(() => { b.className = ''; }, undo ? 10000 : bad ? 5000 : 2200); }
  const unsaved = t => { tell(t || 'Not saved. Try again.', true); if (SAVING && SAVING.isConnected) { SAVING.classList.add('dirty'); pend(); } };
  async function call(path, opt = {}) {
    const ask = () => fetch('/api/admin/' + path, { cache: 'no-store', ...opt, headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', ...(opt.headers || {}) } });
    /* something only read is asked for once more when the line drops for a moment; a save never is */
    const r = opt.method && opt.method !== 'GET' ? await ask() : await ask().catch(() => new Promise(res => setTimeout(res, 600)).then(ask));
    /* locked only by the password itself: a busy moment (a 503 or 429 from Cloudflare) is an error to try again, never a lock */
    if (r.status === 401 || r.status === 429 || r.status === 503) { const j = await r.clone().json().catch(() => ({}));
      const why = r.status === 401 ? 'WRONG PASSWORD' : r.status === 429 && j.error === 'too many' ? 'TOO MANY TRIES · WAIT TEN MINUTES' : r.status === 503 && /ADMIN_KEY/.test(j.error || '') ? String(j.error).toUpperCase() : '';
      if (why) { lock(why); throw new Error('locked'); } }
    if (!r.ok) throw new Error(String(r.status)); return r;
  }
  /* ST: the settings as last read. SHARE: while a page is drawn, its parts share one read of the settings and of the printers */
  let ST = {}, SHARE = null;
  const alike = (a, b) => String(a == null ? '' : a) === String(b == null ? '' : b);
  async function api(path, opt = {}) {
    if (!opt.method && (path === 'settings' || path === 'printers')) { const one = async () => { const r = await call(path, opt); if (path === 'settings') ST = await r.clone().json(); return r; };
      if (!SHARE) return one(); if (!SHARE.has(path)) SHARE.set(path, one()); return (await SHARE.get(path)).clone(); }
    if (!(path === 'settings' && opt.method === 'POST')) return call(path, opt);
    /* a save: what is there now is read first. If it is no longer what this part was drawn from, it asks; what it was is kept for UNDO.
       own: the caller has just read it and changed only its own part */
    const want = JSON.parse(opt.body), keys = Object.keys(want), part = FROM, base = (part && part._st) || ST; let was = null;
    try { was = await (await call('settings')).json(); } catch (e) { if (e.message === 'locked') throw e; }
    if (was && !opt.own && keys.some(k => k in base && !alike(was[k], base[k]) && !alike(was[k], want[k])) && !confirm('This has changed since you opened this page, here or on another device. Save yours over it?')) { unsaved('Not saved.'); throw new Error('kept'); }
    let r; try { r = await call('settings', { method: 'POST', body: opt.body }); } catch (e) { if (e.message !== 'locked') unsaved(); throw e; }
    const now = await r.clone().json().catch(() => ({})); if (part) part._st = { ...base, ...Object.fromEntries(keys.map(k => [k, now[k]])) }; ST = now;
    const moved = was && opt.undo !== false ? keys.filter(k => k in now && !alike(was[k], now[k])) : [];
    tell('Saved', false, moved.length ? async () => { const cur = await (await call('settings')).json(); if (moved.some(k => !alike(cur[k], now[k]))) { tell('It has changed since, so it was not undone.', true); return; }
      ST = await (await call('settings', { method: 'POST', body: JSON.stringify(Object.fromEntries(moved.map(k => [k, was[k] == null ? '' : was[k]]))) })).json(); tell('Put back.'); quick().catch(() => {}); show(tab); } : null);
    return r;
  }
  /* the settings read fresh, for a save that changes one part of a longer text */
  const readNow = async k => { const st = await (await call('settings')).json(); try { return st[k] ? JSON.parse(st[k]) : {}; } catch (e) { return {}; } };
  const when = t => (t ? new Date(t).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  /* a story as it travels: base64url JSON, the same format as a slip's link */
  const unpack = b => { try { return JSON.parse(decodeURIComponent(escape(atob(b.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b.length + 3) % 4))))); } catch (e) { return null; } };

  function lock(note) { KEY = ''; sessionStorage.removeItem('da.admin'); bkLock(); $('#tabs').hidden = true; $('#bar').hidden = true; $('#subs').hidden = true; document.body.classList.remove('in'); main.replaceChildren(gate()); if (note) $('#gate-note').textContent = note; }
  function gate() {
    const f = el('form', { class: 'gate', id: 'gate', onsubmit: e => { e.preventDefault(); KEY = $('#key').value.trim(); if (!KEY) return; sessionStorage.setItem('da.admin', KEY); open(); } },
      el('b', { text: 'Admin' }), el('input', { id: 'key', type: 'password', autocomplete: 'current-password', 'aria-label': 'Password', placeholder: 'Password', required: true }),
      el('button', { type: 'submit', text: 'OPEN' }), el('p', { class: 'note', id: 'gate-note' }));
    return f;
  }
  async function open() { $('#tabs').hidden = false; $('#bar').hidden = false; $('#subs').hidden = false; document.body.classList.add('in'); findUI(); bkInit();
    /* a path from the manual (#go=SITE → HOME): its page, and the switch on it shown */
    if (/^#go=/.test(location.hash)) { let r = null; try { r = adminAt(decodeURIComponent(location.hash.slice(4))); } catch (e) { r = null; } history.replaceState(null, '', '#' + (r ? r.page : 'overview')); if (r) FIND_T = r.mark || ''; }
    const h = location.hash.slice(1); const t = /pair=/.test(location.hash) ? 'printers' : pageOf(h) ? h : FN_OF[h] ? restOf(FN_OF[h]).id : 'overview'; tab = ''; await show(t, true); badges(); quick().catch(() => {}); }
  /* two switches, at the top on a desk and on TODAY everywhere: every pop-up closed at once (and opened again, the same ones), and the label */
  async function quick() {
    const bar = $('#quick'); if (!bar) return; bar.hidden = false; const st = await (await api('settings')).json(); const read = s => { let d = {}; try { d = s.pops ? JSON.parse(s.pops) : {}; } catch (e) { d = {}; } d.pops = Array.isArray(d.pops) ? d.pops : []; return d; };
    let L = {}; try { L = st.label ? JSON.parse(st.label) : {}; } catch (e) { L = {}; }
    const doc0 = read(st), live = doc0.pops.filter(p => p && p.on).length + (st.popOn && !doc0.pops.some(p => p.id === 'milkbar') ? 1 : 0);
    const flipPops = async () => { const doc = read(await (await call('settings')).json()); if (live) { if (!confirm('Close every pop-up now? Their links say closed until they are open again.')) return; doc.was = doc.pops.filter(p => p && p.on).map(p => p.id); doc.pops.forEach(p => { p.on = false; }); }
      else { const was = Array.isArray(doc.was) ? doc.was : []; if (!was.length) { go('popups'); return; } doc.pops.forEach(p => { if (was.includes(p.id)) p.on = true; }); delete doc.was; }
      await api('settings', { own: true, method: 'POST', body: JSON.stringify({ pops: JSON.stringify(doc), ...(live ? { popOn: false } : {}) }) }); quick(); if (tab === 'popups' || tab === 'overview') show(tab); };
    const flipLabel = async () => { const l = await readNow('label'); l.on = !L.on; await api('settings', { own: true, method: 'POST', body: JSON.stringify({ label: JSON.stringify(l) }) }); quick(); if (tab === 'first') show('first'); };
    const pair = () => [sw(live, live ? `POP-UPS: ${live} OPEN` : 'POP-UPS: ALL CLOSED', flipPops, live ? 'Close every pop-up now' : 'Open the pop-ups that were open'), sw(L.on, L.on ? 'WELCOME LABEL ON' : 'WELCOME LABEL OFF', flipLabel, L.on ? 'Take the small i for the label off the first card' : 'Show the small i that opens the label')];
    QUICK = pair; bar.replaceChildren(...pair()); quick2(); }
  let QUICK = null; const quick2 = () => { const b = $('#quick2'); if (b && QUICK) b.replaceChildren(...QUICK()); };
  /* how many wait, beside their names in the rail */
  let NS = {};
  function paintBadges() { const g = { inbox: (NS.waiting || 0) + (NS.places || 0) }; document.querySelectorAll('.n[data-n]').forEach(n => { const k = n.dataset.n, v = k.startsWith('g-') ? g[k.slice(2)] : NS[k]; n.textContent = v || ''; }); }
  async function badges() { try { const o = await (await api('overview')).json(); NS = { waiting: o.stories.waiting || 0, places: o.places.waiting || 0 }; paintBadges(); } catch (e) { /* later */ } }
  /* a page's own heading, and a line on what it is for (ABOUT); a page inside a page (one maker) has its heading alone */
  const head = (t, bare) => [el('h2', { text: t }), !bare && ABOUT[tab] ? el('p', { class: 'lede', text: ABOUT[tab] }) : null].filter(Boolean);
  /* a switch says what is on or off, and shows it */
  const sw = (on, text, onclick, title) => el('button', { type: 'button', class: 'sw' + (on ? ' lit' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false', text, title, onclick });
  /* the parts of a long section needed less often, folded until asked for */
  const more = (open, title, ...kids) => el('details', { class: 'more-in', open: !!open }, el('summary', {}, el('h3', { text: title })), ...kids);
  /* one of a few, as cards: what it is and what it does; the one touched is saved at once */
  let PICKS = 0;
  const pick1 = (label, opts, now, set, across) => { const n = 'pick' + (++PICKS); return el('div', { class: 'pick' + (across ? ' across' : ''), role: 'radiogroup', 'aria-label': label, 'data-auto': '' }, ...opts.map(([v, t, d]) => { const i = el('input', { type: 'radio', name: n, value: v }); i.checked = v === now; i.addEventListener('change', () => Promise.resolve(set(v)).catch(() => show(tab)));
    return el('label', { class: 'opt' }, i, el('b', { text: t }), el('span', { text: d })); })); };
  /* a menu saved at once */
  const pickList = (label, opts, now, set) => { const e = el('select', { 'aria-label': label, 'data-auto': '' }, ...opts.map(([v, t]) => el('option', { value: String(v), text: t }))); e.value = String(now); e.addEventListener('change', () => Promise.resolve(set(e.value)).catch(() => show(tab))); return e; };
  /* a list asked for only when its part is on the page being drawn, never for a part left out of it */
  const late = (n, f) => { n.dataset.late = '1'; n._load = f; return n; }, loadLate = n => [n, ...n.querySelectorAll('[data-late]')].forEach(x => { const f = x._load; x._load = null; if (f) f(); });
  const day = t => new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' }), nameOf = p => p.name || p.id;
  /* where each page is in the manual (its sections numbered), beside its heading as §; FIND knows the numbers too. One place to renumber */
  const BOOK = { overview: ['21.3', '11.5'], opening: ['21.5', '19.6'], use: ['21.3'], waiting: ['21.4', '11.4'], places: ['16.2'], talk: ['11.4'], makers: ['6.2'], printers: ['21.6', '4.1'], popups: ['21.7', '19.1'], tune: ['21.9', '10.5'],
    courses: ['13.5', '13.6'], wild: ['13.7', '13.8'], pinetum: ['21.11'], home: ['16.7'], first: ['21.10', '16.8'], words: ['16.6', '16.5'], map: ['16.9', '16.1'], species: ['16.4', '17.3'], posts: ['16.10'], data: ['21.12'], reset: ['21.12'], guide: ['21.12'] };
  const BOOK_SEC = { 'PAIR AN ISLAND': '3.5', 'OPEN JOINING': '19.6', 'GHOST ISLANDS': '5', 'GHOSTS HERE': '5', 'MESH': '4.3', 'CLASS': '13.6', 'CODES': '6.1', 'THE JOINED SLIP': '6.9', 'BUILDS': '6.7', 'WHO CAN PRINT': '11.4', 'MAKING': '14.6', 'TIME BETWEEN PRINTS': '11.6', 'TOUCH SCREENS': '4.1', 'WHERE IT IS': '21.8',
    'PRINT QUALITY': '10.5', 'STYLES · MOD PACKS': '10.6', 'LAN PARTIES': '8.7', 'WILD AXIS': '13.7', 'BOOK CLUB LISTS': '13.8', 'DEVICES': '16.8', 'BOARD 01 · THE TEMPLATE': '16.5', 'CITIES AND DATA PACKS': '16.1', 'BRING IN PLACES': '16.2' };
  /* drawn beside the heading (data-book), so a heading's own words stay as they are */
  const bookMark = id => { const h = main.querySelector(':scope > h2'), r = BOOK[id]; if (h && r) h.dataset.book = r.join(' · ');
    main.querySelectorAll('h3').forEach(x => { const n = BOOK_SEC[headOf(x)]; if (n) x.dataset.book = n; }); };
  /* a page drawn: what it needs is rendered once each, at the same time, and its parts are taken from that in the order NAV gives: open, folded
     to a row that says how it is set, or together at the foot under RARELY CHANGED. What was typed and not saved, and what was opened, stay */
  let DRAWING = 0, ADDR = '', VIEW = 'waiting'; const SEEN = new Map();
  const secKey = n => { const up = k => { const e = n.closest(`[data-${k}]`); return e ? e.dataset[k] : ''; }; return [up('isle'), up('pop'), n.dataset.part || headOf(n)].join('|'); };
  const splitUp = n => { if (!n.dataset || n.dataset.split == null) return [n]; const out = []; [...n.children].forEach(c => { if (c.tagName === 'H3' || !out.length) out.push(el('section', { class: n.className })); out[out.length - 1].append(c); }); return out; };
  async function show(t, nav) {
    if (!nav) { if (t === tab) t = ADDR || t; else if (FN_OF[t]) t = pagesOf(FN_OF[t]).some(p => p.id === tab) ? ADDR || tab : restOf(FN_OF[t]).id; }
    const to = aim(t), gp = pageOf(to.page) || pageOf('overview'), pg = gp[1], same = pg.id === tab && (!to.view || to.view === VIEW);
    if (!same && !leaveOk()) { if (location.hash !== '#' + ADDR && !/pair=/.test(location.hash)) history.replaceState(null, '', '#' + ADDR); return; }
    tab = pg.id; ADDR = pageOf(t) ? t : tab; if (to.view) VIEW = to.view; if (nav && to.mark && !FIND_T) FIND_T = to.mark; navDraw(); const me = ++DRAWING, y = same ? scrollY : 0;
    if (!same) main.replaceChildren(el('p', { class: 'empty', text: 'Loading…' }));
    main.setAttribute('aria-busy', 'true'); SHARE = new Map();
    try { const got = new Map(); await Promise.all([...new Set(pg.parts.map(p => p.fn))].map(async fn => { got.set(fn, (await fn()).filter(n => n && n.nodeType === 1 && !n.matches('h2, .lede')).flatMap(splitUp)); }));
      if (me !== DRAWING) return; SHARE = null;
      const pair = /pair=/.test(location.hash), out = [], rare = [], used = new Set();
      const put = (n, how) => { used.add(n); (how === 'r' ? rare : out).push([n, how]); };
      pg.parts.forEach(({ fn, key, how }) => got.get(fn).forEach(n => { if (used.has(n)) return; const h = n.dataset.isle != null ? '@isle' : n.dataset.pop != null ? '@pop' : headOf(n), named = claimed.get(fn);
        if (key === '*' ? !(named && named.has(h)) : key === h) put(n, how); }));
      /* a part no page names is never lost: it shows, folded, on the page that holds the rest */
      got.forEach((ns, fn) => { if (restOf(fn) === pg) ns.forEach(n => { if (!used.has(n) && headOf(n) && !(claimed.get(fn) || new Set()).has(headOf(n)) && n.dataset.isle == null && n.dataset.pop == null) put(n, 'f'); }); });
      if (pair) { const i = out.findIndex(([n]) => headOf(n) === 'PAIR AN ISLAND'); if (i > 0) out.unshift(out.splice(i, 1)[0]); if (i >= 0) out[0][1] = 'o'; }
      const top = head(pg.title), box = document.createDocumentFragment(); box.append(...top, ...out.map(x => x[0]));
      if (rare.length) box.append(el('details', { class: 'rare', 'data-part': 'RARE' }, el('summary', {}, el('span', { text: 'RARELY CHANGED' }), el('span', { class: 'val', text: String(rare.length) })), ...rare.map(x => x[0])));
      [...out, ...rare].forEach(([n, how]) => { n._st = ST; nameUp(n); if (how !== 'o' || n.dataset.fold != null) foldUp(n); });
      /* typed and not saved, on this same page: that part stays as it stands */
      if (same) { const kept = [...main.querySelectorAll('section.dirty, form.dirty')].map(n => [secKey(n), n]); kept.forEach(([k, n]) => { const at = [...box.querySelectorAll('section, form')].find(x => secKey(x) === k); if (at) at.replaceWith(n); }); }
      box.querySelectorAll('details').forEach(d => { const k = pg.id + '|' + secKey(d.closest('section') || d) + '|' + (d.querySelector('summary') || d).textContent; d._k = k; if (SEEN.has(k)) d.open = SEEN.get(k); });
      [...out, ...rare].forEach(([n]) => loadLate(n)); main.replaceChildren(box); main.removeAttribute('aria-busy'); unNull(main); main.querySelectorAll('textarea').forEach(grow); pend(); learn(pg.id); bookMark(pg.id); pathLinks(document, main); if (pg.id === 'overview') quick2(); scrollTo(0, y); findMark();
    } catch (e) { if (me !== DRAWING) return; SHARE = null; main.removeAttribute('aria-busy'); if (e.message !== 'locked') { console.error(e); if (same) tell('No answer. Try again.', true); else main.replaceChildren(el('p', { class: 'empty', text: 'No answer. Try again.' })); } }
  }

  /* ───────── species: every kind of life the devices have met, learned from their pulls. In the field list, a kind has its months,
     needs and who to call; with a mark only, it is drawn by its group until it is added to src/field.js ───────── */
  let SPK = ''; const spAgain = k => { SPK = k || ''; return show('species'); };
  async function species(only = SPK) {
    const [j, pack] = await Promise.all([api('species').then(r => r.json()), fetch('/base-db.json').then(r => r.json()).catch(() => ({ field: [] }))]);
    const F = new Set((pack.field || []).map(f => String(f.n || '').toLowerCase())), G = new Set([...F].map(n => n.split(' ')[0]));
    const where = n => { n = String(n || '').toLowerCase(); return F.has(n) || F.has(n.split(/\s+/).slice(0, 2).join(' ')) ? 'Has details' : G.has(n.split(/\s+/)[0]) ? 'Details from its genus' : ''; };
    const all = j.species || [], wk = Date.now() - 7 * 864e5, mark = all.filter(s => !where(s.n)), fresh = all.filter(s => s.first > wk);
    const SQ = species.q || '', list0 = only === 'new' ? fresh : only === 'mark' ? mark : all, list = SQ ? list0.filter(s => (s.cn + ' ' + s.n + ' ' + (s.ic || '')).toLowerCase().includes(SQ.toLowerCase())) : list0, many = species.more ? 1e9 : 120;
    const pick = (k, text) => el('button', { type: 'button', class: (only || '') === k ? 'on' : '', text, onclick: () => spAgain(k) });
    const row = s => el('tr', {}, el('td', {}, s.ph ? el('img', { src: '/api/img?u=' + encodeURIComponent(s.ph), alt: '', loading: 'lazy', style: 'width:40px;height:40px;object-fit:cover;display:block' }) : el('span', { class: 'soft', text: '·' })),
      el('td', { text: s.cn || '—' }), el('td', { class: 'soft', text: s.n }), el('td', { text: (s.ic || '').toUpperCase() }), el('td', { class: 'soft', text: s.g || '' }), el('td', { text: where(s.n) || 'No details yet' }), el('td', { class: 'soft', text: when(s.first) }),
      el('td', {}, el('a', { href: 'https://www.inaturalist.org/taxa/' + s.id, target: '_blank', rel: 'noopener', class: 'note', text: 'INATURALIST ↗' }), el('button', { type: 'button', class: 'no', text: 'REMOVE', onclick: async () => { if (!confirm('Remove this from the kinds met? A device that meets it again does not tell it again.')) return; await api('species/' + s.id, { method: 'POST', body: '{}' }); spAgain(only); } })));
    return [...head('Species'),
      el('p', { class: 'note', text: `${all.length} kinds met, ${fresh.length} new this week, ${mark.length} with no details yet.` }),
      el('p', { class: 'hint', text: 'Kinds with no details yet need adding by hand. Download them as a sheet below.' }),
      el('div', { class: 'tools' }, (() => { const q = el('input', { class: 'q', type: 'search', placeholder: 'Find a kind', 'aria-label': 'Find a kind', value: SQ }); let tm = 0; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { species.q = q.value; species.more = false; spAgain(only).then(() => { const n = main.querySelector('.tools .q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); }); return q; })(), el('span', { class: 'cnt', text: `${list.length} shown` })),
      el('div', { class: 'acts' }, pick('', 'ALL'), pick('new', 'NEW THIS WEEK'), pick('mark', 'NO DETAILS YET'),
        el('button', { type: 'button', text: 'DOWNLOAD THOSE WITH NO DETAILS ↓', onclick: () => save('novel-global-species-to-add.csv', csv(mark, ['id', 'n', 'cn', 'ic', 'g', 'ph']), 'text/csv') })),
      list.length ? el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['', 'NAME', 'SCIENTIFIC', 'GROUP', 'KIND', 'DETAILS', 'FIRST MET', ''].map(h => el('th', { text: h })))), el('tbody', {}, ...list.slice(0, many).map(row))) : el('p', { class: 'empty', text: 'None yet. They arrive as people use the map.' })];
  }

  /* ───────── talk: the board, every post with its maker's code and kin; hidden ones stay here ───────── */
  const KIN = ['Irukandji', 'Blue-ringed octopus', 'Weedy seadragon', 'Port Jackson shark', 'Little penguin', 'Australian fur seal', 'Southern right whale', 'Burrunan dolphin',
 'Bluebottle', 'Biscuit star', 'Giant cuttlefish', 'Blue groper', 'Old wife', 'Sea hare', 'Spider crab', 'Pied oystercatcher', 'Crested tern', 'Hooded plover',
 'Short-tailed shearwater', 'Australasian gannet', 'Silver gull', 'Black swan', 'Australian pelican', 'Superb fairy-wren', 'Rainbow lorikeet', 'Laughing kookaburra',
 'Tawny frogmouth', 'Powerful owl', 'Australian magpie', 'Galah', 'Sulphur-crested cockatoo', 'Grey-headed flying-fox', 'Brushtail possum', 'Ringtail possum', 'Platypus',
 'Echidna', 'Eastern grey kangaroo', 'Swamp wallaby', 'Common wombat', 'Koala', 'Sugar glider', 'Growling grass frog', 'Brown tree frog', 'Blue-tongue lizard',
 'Eastern water dragon', 'Tiger snake', 'Golden sun moth', 'Bogong moth', 'Blue-banded bee', 'Common brown butterfly', 'Garden orb-weaver', 'Huntsman', 'Yabby',
 'Murray cod', 'River blackfish', 'Short-finned eel', 'River red gum', 'Golden wattle', 'Coast banksia', 'Common heath', 'Bull kelp', 'Eelgrass', 'Coast saltbush', 'Mangrove'];
  const kinName = k => (k == null ? '' : KIN[k % KIN.length]);
  /* each step's talk and each poster's; one at a time when chosen (a poster's ITS TALK opens it here) */
  let talkSec = '';
  /* PINETUM: every tree met there, from every phone, approved by default; one can be marked VERIFIED, NEEDS ID or hidden from everyone.
     The pinetum's own lists (blocks or sections, species, numbered trees) are brought in from a spreadsheet (CSV) or JSON, replacing the last;
     beside each block, how many of its trees have been met */
  let pinQ = '', pinNew = null;
  const PINH = { no: /^(no\.?|number|num|#|id|tree ?id|tag|accession( ?no\.?)?|acc\.? ?no\.?)$/i, l: /^(species|botanical( name)?|scientific( name)?|name|taxon|latin( name)?)$/i, cn: /^common( name)?$/i, b: /^(block|section|area|matrix|bed|zone|plot|group|row)$/i,
    lat: /^(lat|latitude)$/i, lon: /^(lon|lng|long|longitude)$/i, h: /^(height|height ?\(?m\)?|h)$/i, pl: /^(planted|year|date|planting( date| year)?)$/i, t: /^(note|notes|comment|comments|remarks)$/i };
  const csvRows = t => { const d = (t.split('\n')[0].match(/\t/g) || []).length ? '\t' : (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',', out = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"' && t[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; } else if (c === '"') q = true; else if (c === d) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim())) out.push(row); row = []; } else f += c; }
    row.push(f); if (row.some(x => x.trim())) out.push(row); return out; };
  const pinItem = o => { const it = { x: {} }; for (const [k, v0] of Object.entries(o)) { const v = typeof v0 === 'string' ? v0.trim() : v0; if (v === '' || v == null) continue; const f = Object.keys(PINH).find(n => PINH[n].test(String(k).trim()));
      if (f && it[f] == null) it[f] = f === 'lat' || f === 'lon' || f === 'h' ? (isNaN(+v) ? v : +v) : String(v).slice(0, 200); else it.x[String(k).slice(0, 40)] = String(v).slice(0, 200); }
    if (!Object.keys(it.x).length) delete it.x; return it.no || it.l || it.b ? it : null; };
  const pinParse = (name, t) => { let items = [], blocks = null;
    if (/\.json$/i.test(name) || /^\s*[[{]/.test(t)) { const j = JSON.parse(t); const arr = Array.isArray(j) ? j : Array.isArray(j.items) ? j.items : Array.isArray(j.trees) ? j.trees : []; items = arr.map(pinItem).filter(Boolean); if (Array.isArray(j.blocks)) blocks = j.blocks.map(b => ({ id: String(b.id || b.name || ''), name: String(b.name || b.id || ''), ...(Array.isArray(b.poly) ? { poly: b.poly } : {}) })).filter(b => b.id); }
    else { const rs = csvRows(t), h = rs.shift() || []; items = rs.map(r => pinItem(Object.fromEntries(h.map((k, i) => [k, r[i] || ''])))).filter(Boolean); }
    if (!blocks) blocks = [...new Set(items.map(i => i.b).filter(Boolean))].map(b => ({ id: b, name: b }));
    return { at: Date.now(), from: String(name).slice(0, 80), blocks, items }; };
  async function pinetum() {
    const j = await (await api('pinetum')).json(), st = j.st || {}, comp = j.companion && Array.isArray(j.companion.items) ? j.companion : null, recs = (j.records || []).slice().sort((a, b) => (+b.ed || 0) - (+a.ed || 0));
    const seen = r => Math.max(+r.at || 0, ...(r.ob || []).map(o => +o.at || 0), ...(r.ph || []).map(p => +p.at || 0));
    const mark = async (id, s) => { await api('pinetum', { method: 'POST', body: JSON.stringify({ id, s }) }); show('pinetum'); };
    const list = el('ol', { class: 'talk' }), q = el('input', { type: 'search', placeholder: 'Find a tree', value: pinQ, oninput: e => { pinQ = e.target.value; paint(); } });
    const paint = () => { const n = pinQ.trim().toLowerCase(), rs = recs.filter(r => !n || [r.l, r.no, r.by, r.note, st[r.id]].join(' ').toLowerCase().includes(n));
      list.replaceChildren(...(rs.length ? rs.slice(0, 300).map(r => el('li', { class: 'said' + (st[r.id] === 'HIDDEN' ? ' soft' : '') },
        el('div', { class: 'note', text: [r.l || '?', r.no ? 'No. ' + r.no : '', r.hm ? r.hm + ' m' : r.ch ? Math.round(r.ch) + ' m' : '', r.by, when(seen(r)), (r.ob || []).length ? 'seen ' + S1(r.ob.length, 'time') : '', (r.ph || []).length ? S1(r.ph.length, 'photo') : '', ({ VERIFIED: 'name checked', 'NEEDS ID': 'name not sure', HIDDEN: 'hidden' })[st[r.id]] || ''].filter(Boolean).join(' · ') }),
        (r.ph || []).length ? el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:8px 0' }, ...r.ph.slice(0, 8).map(p => el('img', { src: '/api/pinetum/p-' + p.id + '.jpg', alt: '', loading: 'lazy', style: 'width:72px;height:72px;object-fit:cover;border-radius:6px' }))) : null,
        r.note || (r.ob || []).length ? el('p', { text: [r.note, ...(r.ob || []).slice().sort((a, b) => b.at - a.at).map(o => o.c + (o.t ? ': ' + o.t : ''))].filter(Boolean).join(' · ') }) : null,
        el('div', { class: 'acts' }, ...['VERIFIED', 'NEEDS ID', 'HIDDEN'].map(s => el('button', { type: 'button', class: st[r.id] === s ? 'on' : null, text: s === 'HIDDEN' ? (st[r.id] === s ? 'SHOW' : 'HIDE') : s === 'VERIFIED' ? 'NAME CHECKED' : 'NAME NOT SURE', onclick: () => mark(r.id, st[r.id] === s ? '' : s) }))))) : [el('p', { class: 'empty', text: 'No trees yet.' })])); };
    paint();
    /* the lists: what is in now, each block met so far; a file to bring in, shown before it is kept */
    const met = it => it.no ? recs.some(r => r.no && String(r.no) === String(it.no)) : !!(it.l && recs.some(r => r.l === it.l));
    const audit = c => { const by = {}; for (const it of c.items) { const k = it.b || '—'; (by[k] = by[k] || [0, 0])[0]++; if (met(it)) by[k][1]++; } const kinds = new Set(c.items.map(i => i.l).filter(Boolean));
      return el('div', {}, el('p', { class: 'note', text: [c.from, c.items.length + ' trees', S1(c.blocks.length, 'block'), S1(kinds.size, 'kind'), c.items.filter(met).length + ' found', when(c.at)].filter(Boolean).join(' · ') }),
        el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, el('th', { text: 'BLOCK' }), el('th', { text: 'TREES' }), el('th', { text: 'FOUND' }), el('th', { text: 'STILL TO FIND' }))),
          el('tbody', {}, ...Object.keys(by).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(k => el('tr', {}, el('td', { text: k }), el('td', { text: String(by[k][0]) }), el('td', { text: String(by[k][1]) }), el('td', { text: String(by[k][0] - by[k][1]) })))))); };
    const say = el('p', { class: 'note' }), prev = el('div', {});
    const file = el('input', { type: 'file', accept: '.csv,.tsv,.txt,.json,text/csv,application/json', onchange: async e => { const f = e.target.files && e.target.files[0]; if (!f) return; try { pinNew = pinParse(f.name, await f.text()); prev.replaceChildren(audit(pinNew), el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'KEEP THESE LISTS', onclick: async () => { await api('pinetum', { method: 'POST', body: JSON.stringify({ companion: pinNew }) }); pinNew = null; show('pinetum'); } }))); say.textContent = ''; } catch (x) { say.textContent = 'That file could not be read.'; } } });
    return [...head('Pinetum'),
      el('section', { class: 'ed' }, el('h3', { text: 'TREES' }), el('small', { class: 'hint', text: 'Every tree people have met there. HIDE takes one away from everyone.' }), el('div', { class: 'tools' }, q), list),
      el('section', { class: 'ed' }, el('h3', { text: 'LISTS' }), el('small', { class: 'hint', text: 'Load the pinetum’s own tree list, as a CSV or JSON file. A new file replaces the last one.' }),
        comp ? audit(comp) : el('p', { class: 'empty', text: 'None yet.' }), el('div', { class: 'tools' }, file), prev, say),
      el('section', { class: 'ed' }, el('h3', { text: 'VERSIONS' }), el('small', { class: 'hint', text: 'A copy is kept each month, and one before each change. SAVE A COPY NOW adds one.' }),
        el('p', { class: 'note', text: [S1((j.ways || []).length, 'path') + ' changed', (j.snaps || []).length === 1 ? '1 copy' : (j.snaps || []).length + ' copies', j.max ? ((j.size || 0) / 1048576).toFixed(1) + ' of ' + Math.round(j.max / 1048576) + ' MB used' : ''].filter(Boolean).join(' · ') }),
        el('div', { class: 'acts' }, ...(j.snaps || []).slice(-24).reverse().map(x => el('a', { href: '/api/pinetum/snap-' + x.k + '.json', target: '_blank', rel: 'noopener', text: x.k }))),
        /* a copy put back: only what is missing, or everything as it was; the record is kept as it stands first (its own copy, BEFORE), so either can be undone */
        (() => { const all = [...(j.snaps || []).map(x => ['', x.k]), ...(j.before || []).map(x => ['b', x.k])].sort((a, b) => (a[1] < b[1] ? 1 : -1)); if (!all.length) return null;
          const pick = el('select', { 'aria-label': 'COPY' }, ...all.map(([b, k]) => el('option', { value: b + '|' + k, text: (b ? 'BEFORE ' : '') + k }))), out = el('span', { class: 'note' });
          const go = async whole => { const [b, k] = pick.value.split('|'); if (!confirm(whole ? `Replace the whole record with the copy from ${k}? A copy of today’s is kept first.` : `Put back only the trees missing since ${k}?`)) return;
            try { const r = await (await api('pinetum', { method: 'POST', body: JSON.stringify({ back: k, before: !!b, whole }) })).json(); await show('pinetum'); const s = document.getElementById('pin-back'); if (s) s.textContent = `Put back: ${r.n}`; } catch (e) { out.textContent = 'No answer. Try again.'; } };
          out.id = 'pin-back'; return el('div', { class: 'tools' }, pick, el('button', { type: 'button', text: 'RESTORE MISSING TREES ONLY', onclick: () => go(false) }), el('button', { type: 'button', class: 'no', text: 'REPLACE EVERYTHING WITH THIS COPY', onclick: () => go(true) }), out); })(),
        el('div', { class: 'tools' }, el('button', { type: 'button', class: 'on', text: 'SAVE A COPY NOW', onclick: async () => { await api('pinetum', { method: 'POST', body: JSON.stringify({ snap: 1 }) }); show('pinetum'); } })))];
  }
  async function talk() {
    const j = await (await api('talk')).json(), all = j.talk || [], secs = [...new Set(all.map(t => t.sec))].sort(), list = talkSec ? all.filter(t => t.sec === talkSec) : all;
    const pick = el('select', { onchange: e => { talkSec = e.target.value; show('talk'); } }, el('option', { value: '', text: 'ALL MESSAGES' }), ...secs.map(sc => { const o = el('option', { value: sc, text: sc.startsWith('p.') ? 'ON PIECE ' + sc.slice(2) : 'IN ' + sc.toUpperCase() }); o.selected = sc === talkSec; return o; }));
    const row = t => el('li', { class: 'said' + (t.hidden ? ' soft' : '') }, el('div', { class: 'note', text: [t.sec.startsWith('p.') ? 'On piece ' + t.sec.slice(2) : 'In ' + t.sec, t.who, kinName(t.kin), t.k === 'swap' ? 'a swap' : t.k === 'share' ? 'shared' : t.re ? 'a reply' : '', when(t.at), t.hidden ? 'hidden' : ''].filter(Boolean).join(' · ') }), el('p', { text: t.text }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: t.hidden ? 'SHOW' : 'HIDE', onclick: async () => { await api('talk/' + t.id, { method: 'POST', body: JSON.stringify({ action: t.hidden ? 'show' : 'hide' }) }); show('talk'); } }),
        el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: async () => { if (!confirm('Delete this for good?')) return; await api('talk/' + t.id, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); show('talk'); } })));
    return [...head('Talk'), el('div', { class: 'tools' }, pick), list.length ? el('ol', { class: 'talk' }, ...list.map(row)) : el('p', { class: 'empty', text: 'Nothing yet.' })];
  }

  /* ───────── use: how far people get, step by step, and what is opened and what is not (counts only, never who) ───────── */
  async function use() {
    const j = await (await api('traffic')).json(), rows = j.traffic || [], wk = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), sum = (k, from) => rows.filter(r => r.k === k && (!from || r.day >= from)).reduce((n, r) => n + r.n, 0);
    const PATH = [['open-aura', 'Opened the site'], ['eye', 'Pressed the eye'], ['booth-open', 'Opened the photo booth'], ['booth-print', 'Printed a photo'], ['booth-save', 'Saved a photo'], ['lv1', 'Made a first photo'], ['disc-0', 'Opened the map'], ['step-0', 'Opened Intention'], ['lv2', 'Wrote an intention'], ['step-1', 'Opened W.I.S.H.'], ['lv3', 'Made a piece'], ['step-2', 'Opened Art'], ['step-3', 'Reached the print step'], ['print', 'Pressed print'], ['lv4', 'Made a poster'], ['plain-ddg', 'Simple version, DuckDuckGo'], ['plain-still', 'Simple version, less motion'], ['showcase', 'Used the 888 code']];
    const PLAIN = { ...Object.fromEntries(PATH), 'desk-open': 'the sound desk', 'dev-0': 'the radio', 'dev-1': 'the research board', 'dev-2': 'the design shop', yours: 'their own pieces' };
    const top = Math.max(1, ...PATH.map(([k]) => sum(k, wk)));
    const path = el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['STEP', '7 DAYS', '60 DAYS', 'WENT ON', ''].map(h => el('th', { text: h })))), el('tbody', {}, ...PATH.map(([k, w], i) => { const n = sum(k, wk), p = i ? sum(PATH[i - 1][0], wk) : 0;
      return el('tr', {}, el('td', { text: w }), el('td', { class: 'mono', text: String(n) }), el('td', { text: String(sum(k)) }), el('td', { class: 'soft', text: i && p ? Math.round(100 * n / p) + '%' : '' }), el('td', {}, el('i', { class: 'bar', style: `display:block;height:6px;background:var(--teal);width:${Math.round(100 * n / top)}%` }))); })));
    const keys = [...new Set(rows.map(r => r.k))].filter(k => k[0] !== '~').sort((x, y) => sum(y, wk) - sum(x, wk));
    const all = el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['WHAT', 'TODAY', '7 DAYS', '60 DAYS'].map(h => el('th', { text: h })))), el('tbody', {}, ...keys.map(k => el('tr', {}, el('td', { text: ((x => x.charAt(0).toUpperCase() + x.slice(1))(TRAFFIC[k] || PLAIN[k] || k.replace(/-/g, ' '))) }), el('td', { text: String(sum(k, new Date().toISOString().slice(0, 10))) }), el('td', { text: String(sum(k, wk)) }), el('td', { text: String(sum(k)) })))));
    /* what the counts say, in a few plain lines: where people stop, what is growing, what is never touched */
    const pct = (n, d) => d ? Math.round(100 * n / d) : 0, prev = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10), sumR = (k, a2, b2) => rows.filter(r => r.k === k && r.day >= a2 && r.day < b2).reduce((n, r) => n + r.n, 0);
    const ins = []; let worst = null; PATH.forEach(([k, w], i) => { if (!i) return; const n = sum(k, wk), p2 = sum(PATH[i - 1][0], wk); if (p2 >= 5 && (!worst || n / p2 < worst[2])) worst = [w, PATH[i - 1][1], n / p2]; });
    if (worst) ins.push(`The biggest drop is after “${worst[1]}”: ${Math.round(worst[2] * 100)}% go on to “${worst[0]}”.`);
    const op = sum('open-aura', wk), bp = sum('booth-print', wk) + sum('booth-save', wk); if (op) ins.push(`${pct(bp, op)}% of visits this week made a booth photo.`);
    const growth = keys.map(k => [k, sum(k, wk), sumR(k, prev, wk)]).filter(r => r[2] >= 3).sort((p, n) => n[1] / n[2] - p[1] / p[2])[0]; if (growth && growth[1] > growth[2]) ins.push(`Rising fastest: ${(TRAFFIC[growth[0]] || PLAIN[growth[0]] || growth[0].replace(/-/g, ' ')).toLowerCase()} (${growth[2]} the week before, ${growth[1]} this week).`);
    const quiet = ['desk-open', 'dev-0', 'dev-1', 'dev-2', 'step-3', 'yours'].filter(k => !sum(k, wk)); if (quiet.length) ins.push('Not opened this week: ' + quiet.map(k => (PLAIN[k] || TRAFFIC[k] || k).replace(/^(Opened|Reached) /, '')).join(', ') + '.');
    const days = [...new Set(rows.map(r => r.day))]; const busiest = days.map(d => [d, rows.filter(r => r.day === d && r.k === 'open-aura').reduce((n, r) => n + r.n, 0)]).sort((p, n) => n[1] - p[1])[0]; if (busiest && busiest[1]) ins.push(`Busiest day: ${new Date(busiest[0]).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' })}, ${busiest[1]} visits.`);
    return [...head('Use'), ins.length ? el('ul', { class: 'insights' }, ...ins.map(t => el('li', { text: t }))) : null, el('h3', { text: 'HOW FAR PEOPLE GET' }), path, el('h3', { text: 'EVERYTHING COUNTED' }), all];
  }

  /* ───────── makers: each by their three characters, newest first; when seen by the moon, the date after ───────── */
  const LUNA = 29.530588853 * 864e5, NEW0 = Date.UTC(2000, 0, 6, 18, 14), MOONS = ['NEW', 'WAXING CRESCENT', 'FIRST QUARTER', 'WAXING GIBBOUS', 'FULL', 'WANING GIBBOUS', 'LAST QUARTER', 'WANING CRESCENT'];
  const moonOf = t => { const x = (t - NEW0) / LUNA, f = x - Math.floor(x); return MOONS[Math.floor(f * 8 + 0.5) % 8] + ' MOON'; };
  const moonsAgo = t => { const k = Math.floor((Date.now() - NEW0) / LUNA) - Math.floor((t - NEW0) / LUNA); return k <= 0 ? 'THIS MOON' : k === 1 ? 'LAST MOON' : k + ' MOONS AGO'; };
  /* one maker: what they sent (with its picture), what they said, their level; deleted, all of it goes (their stories to the archive) */
  async function maker(who) {
    const j = await (await api('makers/' + who)).json(), m = j.maker || {};
    const st = (j.stories || []).map(x => el('tr', {}, el('td', {}, thumbCanvas(x.thumb) || ''), el('td', { class: 'mono', text: x.code }), el('td', { text: x.kind.toUpperCase() + ' · ' + x.status.toUpperCase() + (x.gone ? ' · TAKEN DOWN' : '') }), el('td', { text: (() => { try { const b = JSON.parse(x.body); return b.text || ''; } catch (e) { return ''; } })() }), el('td', { class: 'soft', text: when(x.created) })));
    const tk = (j.talk || []).map(t => el('tr', {}, el('td', { text: t.sec.toUpperCase() }), el('td', { text: (t.re ? '↳ ' : '') + t.text }), el('td', { class: 'soft', text: when(t.at) + (t.hidden ? ' · HIDDEN' : '') })));
    main.replaceChildren(...head(who + (m.kin != null ? ' · ' + kinName(m.kin) : ''), true),
      el('p', { class: 'note', text: `${S1(m.posts || 0, 'piece')} sent. First seen ${when(m.first)}, last seen ${when(m.last)}.${m.stage ? ' Last made with ' + m.stage + '.' : ''}` }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: '‹ ALL PEOPLE', onclick: () => show('makers') }), el('button', { type: 'button', class: 'no', text: 'DELETE THIS PERSON', onclick: async () => { if (prompt('Type ' + who + ' to delete this person. Their pieces go to the archive. Their messages and record are deleted.') !== who) return; await api('makers/' + who, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); show('makers'); } })),
      el('h3', { text: 'SENT · ' + st.length }), st.length ? el('div', { class: 'tw' }, el('table', { class: 'makers' }, el('tbody', {}, ...st))) : el('p', { class: 'empty', text: 'Nothing yet.' }),
      el('h3', { text: 'MESSAGES · ' + tk.length }), tk.length ? el('div', { class: 'tw' }, el('table', { class: 'makers' }, el('tbody', {}, ...tk))) : el('p', { class: 'empty', text: 'Nothing yet.' }));
  }
  async function makers() {
    const j = await (await api('makers')).json(), list = j.makers || [];
    const rows = list.map(m => el('tr', { class: 'go', onclick: () => maker(m.who) }, el('td', { class: 'mono', text: m.who + (m.kin != null ? ' · ' + kinName(m.kin) : '') }), el('td', { text: String(m.posts) }), el('td', { text: String(m.shown || 0) }), el('td', { text: m.gone ? String(m.gone) : '' }), el('td', { text: (m.stage || '').toUpperCase() }),
      el('td', { text: when(m.last) }), el('td', { class: 'soft', text: (x => x.charAt(0) + x.slice(1).toLowerCase())(moonOf(m.last)) }), el('td', { class: 'soft', text: when(m.first) })));
    return [...head('Makers'),
      list.length ? el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['CODE AND ANIMAL', 'SENT', 'APPROVED', 'TOOK DOWN', 'MADE WITH', 'LAST SEEN', 'MOON', 'FIRST SEEN'].map(h => el('th', { text: h })))), el('tbody', {}, ...rows)) : el('p', { class: 'empty', text: 'Nobody has made anything yet.' })];
  }

  /* ───────── stories: what each one says, its photograph, where it was sent ───────── */
  /* ───────── pictures: asked only as a piece nears the screen, three at a time; a tile shows a small one, kept for the visit. The
     small one is made here once from the photograph or poster and kept on novel.global beside it, so the next look is quick.
     The one piece open gets its large picture, no larger than a screen needs; the last few are kept ───────── */
  const PIC = { small: new Map(), done: new Map(), big: [], busy: 0, q: [] }, SMALL = 420, BIG = 1800;
  const picNext = () => { while (PIC.busy < 3 && PIC.q.length) { const [fn, ok] = PIC.q.shift(); PIC.busy++; fn().then(ok, () => ok('')).finally(() => { PIC.busy--; picNext(); }); } };
  const picQ = (fn, first) => new Promise(ok => { PIC.q[first ? 'unshift' : 'push']([fn, ok]); picNext(); });
  const blobOf = async (path, again) => { try { return await (await api(path)).blob(); } catch (e) { if (again || e.message === 'locked' || e.message === '404') throw e; await new Promise(t => setTimeout(t, 1500)); return blobOf(path, 1); } };
  async function picShrink(b, w) { try { const bm = await createImageBitmap(b), k = Math.min(1, w / Math.max(bm.width, bm.height)); if (k === 1 && b.size < w * w / 3) { if (bm.close) bm.close(); return b; }
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k)); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); if (bm.close) bm.close();
    return (await new Promise(res => c.toBlob(res, 'image/jpeg', 0.82))) || b; } catch (e) { return b; } }
  /* which picture stands for a piece: its photograph, else the picture of its print (drawn here, nothing asked), else its poster */
  const hasThumb = x => /^\d+,\d+,./.test(x.thumb || '');
  const picPath = x => x.photo ? 'photos/' + x.id : !hasThumb(x) && x.art ? 'art/' + x.id : '';
  function smallOf(x) { const path = picPath(x); if (!path) return Promise.resolve(''); if (PIC.small.has(x.id)) return PIC.small.get(x.id);
    const p = picQ(async () => { try { const r = await api('small/' + x.id, { cache: 'default' }); if (r.status === 200) return URL.createObjectURL(await r.blob()); } catch (e) { if (e.message === 'locked') throw e; }
      const s = await picShrink(await blobOf(path), SMALL); api('small/' + x.id, { method: 'PUT', body: s, headers: { 'content-type': 'image/jpeg' } }).catch(() => {}); return URL.createObjectURL(s); });
    PIC.small.set(x.id, p); p.then(u => { if (u) PIC.done.set(x.id, u); else PIC.small.delete(x.id); }); return p; }
  function bigOf(path, first) { const hit = PIC.big.find(b => b.path === path); if (hit) return hit.p;
    const p = picQ(async () => URL.createObjectURL(await picShrink(await blobOf(path), BIG)), first); PIC.big.push({ path, p }); p.then(u => { if (!u) PIC.big = PIC.big.filter(b => b.p !== p); });
    while (PIC.big.length > 8) PIC.big.shift().p.then(u => { if (u) URL.revokeObjectURL(u); }); return p; }
  /* a tile's picture: put in at once if already here, else asked as the tile nears the screen; until then its words or print stand */
  const near = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; near.unobserve(e.target); const f = e.target._pic; e.target._pic = null; if (f) f(); }), { rootMargin: '600px 0px' }) : null;
  function picInto(host, x) { if (!picPath(x)) return host; const put = u => { if (u) host.replaceChildren(el('img', { alt: '', src: u })); };
    if (PIC.done.has(x.id)) put(PIC.done.get(x.id)); else { const go = () => smallOf(x).then(put); if (near) { host._pic = go; near.observe(host); } else go(); } return host; }
  /* the print as it went to the printer: its small one-bit picture ("w,h,base64"), drawn crisp */
  function thumbCanvas(t) { const m = /^(\d+),(\d+),(.+)$/.exec(t || ''); if (!m) return null; const w = +m[1], h = +m[2], bin = atob(m[3]), rb = Math.ceil(w / 8), c = el('canvas', { class: 'thumb' }); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const on = bin.charCodeAt(yy * rb + (xx >> 3)) & (0x80 >> (xx & 7)), i = (yy * w + xx) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = on ? 20 : 250; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); return c; }
  const KINDS = { cells: 'Map places', record: 'Poster or note', play: 'Made card', example: 'Example board', story: 'Story', message: 'Private message' }, kindOf = x => KINDS[x.kind] || x.kind;
  /* the printers and the settings as the page of pieces was drawn, so an answer can say what it did */
  let PCTX = { st: {}, prs: [] }; const isleName = id => { const p = PCTX.prs.find(q => q.id === id); return p ? nameOf(p) : id; };
  const pieceDo = (x, action, o) => api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action, ...(o || {}) }) });
  /* the answer to a piece, the same from a tile and from the list: approve, refuse, archive, or back to waiting. It says what it did, with UNDO */
  async function answer(x, action, st, back) { const held = x.job === 'held', p = PCTX.prs.find(q => q.id === x.dest);
    if (action === 'purge') { if (!confirm('Delete this for good? It cannot be brought back.')) return false; await pieceDo(x, 'purge'); tell('Deleted for good.'); badges(); return true; }
    if (action === 'approve') { if (st === 'deleted') await pieceDo(x, 'restore'); await pieceDo(x, 'show'); } else await pieceDo(x, { refuse: 'refuse', archive: 'delete', waiting: 'restore' }[action]); badges();
    const said = action === 'approve' ? 'Approved. ' + (held && p ? (lately(p.seen) ? `It is printing at ${nameOf(p)}.` : `It prints if ${nameOf(p)} is back within a day of when it was sent.`) : x.kind === 'message' ? 'It goes to its printer.' : PCTX.st.madeShow ? 'Everyone can see it.' : 'Its maker can see it.') : action === 'refuse' ? 'Refused. It is not shown.' : action === 'archive' ? 'In the archive, for a year.' : 'Back in To approve.';
    tell(said, false, async () => { if (action === 'approve' && held) { await pieceDo(x, 'refuse'); await pieceDo(x, 'restore'); } else await pieceDo(x, { waiting: 'restore', shown: 'show', refused: 'refuse', deleted: 'delete' }[st]);
      badges(); tell(action === 'approve' && held ? 'Put back. If it had not printed yet, it will not.' : held ? 'Put back. Its print was already dropped.' : 'Put back.'); if (back) back(); else show(tab); });
    return true; }
  /* the answers a piece can have now: [name, its key, the act] */
  const answers = (x, st) => [st !== 'shown' ? ['approve', x.kind === 'message' ? 'PRINT' : 'APPROVE', 'A'] : null, st !== 'refused' && st !== 'deleted' ? ['refuse', 'REFUSE', 'D'] : null, st !== 'deleted' ? ['archive', 'ARCHIVE', 'X'] : null, st === 'deleted' || st === 'refused' ? ['waiting', 'BACK TO WAITING', 'B'] : null, st === 'deleted' ? ['purge', 'DELETE FOR GOOD', ''] : null].filter(Boolean);
  const grab = async (path, name) => { const b = await (await api(path)).blob(), a = el('a', { href: URL.createObjectURL(b), download: typeof name === 'function' ? name(b) : name }); document.body.append(a); a.click(); a.remove(); };
  /* the rest of what can be done with a piece, under MORE in both views */
  const pieceKeys = (x, redo) => { const key = (t, f, on, title) => el('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': on == null ? null : on ? 'true' : 'false', text: t, title, onclick: f }), flip = (a, set) => async () => { await pieceDo(x, a); set(); redo(); };
    return [x.gone ? key('PUT IT BACK ON THE SITE', flip('ungone', () => { x.gone = null; }), null, 'Its maker took it down') : null,
      x.status === 'shown' && x.kind === 'story' ? key(x.star ? 'SHOWN FIRST' : 'SHOW FIRST', flip(x.star ? 'unstar' : 'star', () => { x.star = x.star ? 0 : 1; }), !!x.star, 'Hold it up before the others, for everyone') : null,
      x.status === 'shown' && x.code ? key(`COMMENTS (${x.said || 0})`, () => { const g = $('#gal'); if (g) { g._off(); g.remove(); } talkSec = 'p.' + x.code; go('talk'); }) : null,
      x.status === 'shown' && x.code ? key(x.quiet ? 'COMMENTS CLOSED' : 'CLOSE COMMENTS', flip(x.quiet ? 'unquiet' : 'quiet', () => { x.quiet = x.quiet ? null : 1; }), !!x.quiet, 'Nothing more can be said on it while they are closed') : null,
      x.photo ? key('PHOTO ↓', () => grab('photos/' + x.id, `novel-global-${x.code}.jpg`)) : null, x.art ? key('POSTER ↓', () => grab('art/' + x.id, `novel-global-${x.code}-poster.jpg`)) : null, x.full ? key('FULL-SIZE PHOTO ↓', () => grab('full/' + x.id, b => `novel-global-${x.code}-original.${extOf(b.type)}`)) : null].filter(Boolean); };
  /* a piece in words: its title, everything known of it, then what it holds */
  function pieceBody(x) {
    let o0 = {}; try { o0 = JSON.parse(x.origin || '{}') || {}; } catch (e) { o0 = {}; }
    const meta = [x.code, kindOf(x), 'sent ' + when(x.created), x.who ? 'by ' + x.who : '', x.dest ? 'to ' + isleName(x.dest) : 'not sent to a printer', x.jobat || x.job ? 'print ' + ({ held: 'waiting for approval', queued: 'about to go out', expired: 'dropped, because it waited too long' }[x.jobat || x.job] || x.jobat || x.job) : '', o0.city || o0.country ? 'from ' + [o0.city, o0.region, o0.country].filter(Boolean).join(', ') : '', o0.dev ? 'on a ' + o0.dev : '', o0.stage ? 'made with ' + o0.stage : '', x.gone ? 'taken down by its maker ' + when(x.gone) : ''].filter(Boolean).join(' · ');
    let body;
    if (x.kind === 'story' || x.kind === 'message') {
      const j = unpack(x.body) || {}; const p = j.p || []; const lines = (j.l || []).filter(Boolean);
      body = [el('h3', { text: x.kind === 'message' ? 'A private message. It prints, and never shows on the map' : `${p[3] || p[4] || 'A life'}` }), el('div', { class: 'meta', text: `${meta} · ${p[5] || ''} ${(+p[0]).toFixed(4)} ${(+p[1]).toFixed(4)}` }),
        typeof j.s === 'string' ? el('p', { text: j.s }) : null, lines.length ? el('ol', {}, lines.map(l => el('li', { text: l }))) : el('p', { class: 'note', text: 'No W.I.S.H. written.' }),
        (j.k || []).length ? el('p', { class: 'note', text: 'Connected to: ' + j.k.map(k => k[2]).join(' · ') }) : null, j.o ? el('p', { text: j.o }) : null, j.y ? el('p', { class: 'note', text: '— ' + j.y }) : null];
    } else if (x.kind === 'example') {
      /* BOARD 00 rewritten: what it holds; shown, it becomes the example everyone sees */
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ } const objs = Array.isArray(j.objects) ? j.objects : [];
      const words = objs.filter(o => typeof o.text === 'string' && o.text.trim()).map(o => o.text.trim().split('\n')[0]).slice(0, 12);
      body = [el('h3', { text: `The example board, ${objs.length} pieces` }), el('div', { class: 'meta', text: meta }), el('p', { class: 'note', text: 'Approve it and every visitor sees it as the example.' }),
        words.length ? el('ol', {}, words.map(w => el('li', { text: w }))) : null];
    } else if (x.kind === 'play') {
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ }
      /* its card: the picture its maker gave it, and its size: big only once novel.global gives it */
      const pic = (() => { const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(j.art || ''); if (!m) return null; const b = atob(m[2]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return el('img', { src: URL.createObjectURL(new Blob([u], { type: m[1] })), alt: 'Its card', style: 'display:block;max-width:180px;max-height:180px;margin:6px 0;border:1px solid currentColor' }); })();
      const szSay = el('span', { class: 'note', text: j.big === 'yes' ? 'A big card.' : j.big === 'ask' ? 'Its maker asks for a big card.' : 'A small card.' });
      const sz = (a) => async () => { await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: a }) }); j.big = a === 'big' ? 'yes' : ''; szSay.textContent = a === 'big' ? 'A big card.' : 'A small card.'; };
      body = [el('h3', { text: j.n || 'A made card' }), el('div', { class: 'meta', text: meta }), pic,
        el('div', { class: 'acts', style: 'margin:6px 0' }, szSay, el('button', { type: 'button', text: 'BIG CARD', title: 'A big card on novel.global', onclick: sz('big') }), el('button', { type: 'button', text: 'SMALL CARD', title: 'A small card in the showcase', onclick: sz('small') })),
        (() => { /* the showcase, curated: STAR stands it first, a SHELF groups it, OFF keeps its link but out of the showcase */
          const say = el('span', { class: 'note' }), cur = () => { say.textContent = [j.star ? 'Shown first' : '', j.off ? 'hidden from the showcase' : '', j.shelf ? 'in the group ' + j.shelf : ''].filter(Boolean).join(', ') || 'In the showcase'; };
          const act = (a, extra) => async () => { const r = await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: a, ...(extra || {}) }) }); const k = await r.json(); if (r.ok) { j.star = k.star ? 1 : 0; j.off = k.off ? 1 : 0; j.shelf = k.shelf || ''; cur(); } };
          const shf = el('input', { maxlength: 16, placeholder: 'GROUP', 'aria-label': 'Its group in the showcase', value: j.shelf || '', style: 'width:9em;text-transform:uppercase' }); cur();
          return el('div', { class: 'acts', style: 'margin:6px 0' }, say, el('button', { type: 'button', text: 'SHOW FIRST', title: 'First in the showcase; again to stop', onclick: () => act(j.star ? 'unstar' : 'star')() }),
            el('button', { type: 'button', text: 'HIDE FROM SHOWCASE', title: 'Out of the showcase (its link still opens it); again to put it back', onclick: () => act(j.off ? 'on' : 'off')() }),
            shf, el('button', { type: 'button', text: 'SAVE GROUP', title: 'Stand it with this group; empty takes it out of any', onclick: () => act('shelf', { shelf: shf.value })() })); })(),
        el('pre', { class: 'note', style: 'max-height:260px;overflow:auto;white-space:pre-wrap', text: String(j.src || '').slice(0, 40000) })];
    } else if (x.kind === 'cells') {
      /* a pack of cells: its title, who sent it, and every cell, to check before it goes on the map */
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ } const cells = Array.isArray(j.cells) ? j.cells : [];
      body = [el('h3', { text: `${j.title || 'A pack of places'}, ${cells.length} on the map` }), el('div', { class: 'meta', text: `${meta} · around ${x.lat} ${x.lng}` }), j.by ? el('p', { class: 'note', text: '— ' + j.by }) : null,
        el('ol', {}, cells.slice(0, 60).map(c => el('li', { text: `${String(c.k || 'place').toUpperCase()} · ${c.n || ''} · ${(+c.lat).toFixed(4)} ${(+c.lng).toFixed(4)}${c.note ? ' · ' + c.note : ''}${c.url ? ' · ' + c.url : ''}` }))),
        cells.length > 60 ? el('p', { class: 'note', text: `+ ${cells.length - 60} more` }) : null];
    } else {
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ }
      body = [el('h3', { text: j.text || (j.tx && j.tx.cn) || kindOf(x) }), el('div', { class: 'meta', text: meta + (j.lat ? ` · ${j.lat} ${j.lng}` : '') }), j.who ? el('p', { class: 'note', text: '— ' + j.who }) : null];
    }
    return body; }
  /* MORE: the pictures large, every detail, its album, and the rest of its keys */
  function pieceDrop(x, redo, extra) { const [, full, ...rest] = pieceBody(x); if (full) full.className = 'meta full'; let o = {}; try { o = JSON.parse(x.origin || '{}') || {}; } catch (e) { o = {}; }
    const big = el('div', { class: 'big' }), keys = pieceKeys(x, redo), drop = el('details', { class: 'drop' }, el('summary', { text: 'MORE' }), keys.length ? el('div', { class: 'acts' }, ...keys) : null, extra || null, big, full || null, ...rest, o.mesh ? el('p', { class: 'mesh', text: 'By radio: ' + o.mesh }) : null);
    drop.ontoggle = () => { if (!drop.open || big.childElementCount) return; for (const p of [x.photo && 'photos/' + x.id, x.art && 'art/' + x.id].filter(Boolean)) { const im = el('img', { alt: '' }); big.append(im); bigOf(p, true).then(u => { if (u) im.src = u; else im.remove(); }); } const t2 = thumbCanvas(x.thumb); if (t2) big.append(t2); };
    return drop; }
  function storyCard(x, st) { const card = el('article', { class: 'card' + (x.kind !== 'story' && x.kind !== 'message' ? ' rec' : '') }), tc = x.photo ? null : thumbCanvas(x.thumb);
    const brief = el('div', { class: 'meta', text: [x.code, kindOf(x), when(x.created), x.who ? 'by ' + x.who : '', x.gone ? 'taken down by its maker' : '', x.quiet ? 'comments closed' : ''].filter(Boolean).join(' · ') });
    const redo = () => { const n = storyCard(x, st); n.querySelector('.drop').open = true; card.replaceWith(n); }, drop = pieceDrop(x, redo);
    const acts = el('div', { class: 'acts' }, ...answers(x, st).map(([a, t]) => el('button', { type: 'button', class: a === 'approve' ? 'on' : a === 'purge' ? 'no' : '', text: t, onclick: async e => { const b = e.currentTarget; b.disabled = true; try { if (await answer(x, a, st)) acts.replaceChildren(el('span', { class: 'done', text: { approve: 'Approved', refuse: 'Refused', archive: 'In the archive', waiting: 'Back in To approve', purge: 'Deleted' }[a] })); } catch (er) { tell('Not saved. Try again.', true); } b.disabled = false; } })));
    const pic = el('button', { type: 'button', class: 'pics', 'aria-label': 'More', onclick: () => { drop.open = !drop.open; } }, tc || el('div', { class: 'nopic' })); if (!tc) picInto(pic, x);
    card.append(pic, el('div', { class: 'body' }, pieceBody(x)[0], brief, acts, drop)); return card; }
  /* ───────── the gallery: a tile for each piece, and a piece opened on its own to answer it ───────── */
  const wordsOf = x => { if (x.kind === 'story' || x.kind === 'message') { const j = unpack(x.body) || {}; return typeof j.s === 'string' ? j.s : ((j.p || [])[3] || ''); } try { const j = JSON.parse(x.body) || {}; return j.text || (j.tx && j.tx.cn) || j.title || ''; } catch (e) { return ''; } };
  function galTile(x, onOpen) {
    const tc = x.photo ? null : thumbCanvas(x.thumb), tp = el('span', { class: 'tp' }, tc || el('i', { class: 'nopic', text: (wordsOf(x) || x.kind).slice(0, 60) })); if (!tc) picInto(tp, x);
    return el('button', { type: 'button', class: 'tile s-' + x.status, onclick: onOpen }, tp,
      el('span', { class: 'tm' }, el('b', { text: x.code || '—' }), el('small', { text: [kindOf(x), when(x.created)].join(' · ') })), x.grp ? el('em', { class: 'tg', text: x.grp.toUpperCase() }) : null);
  }
  /* a piece answered while pieces were open: the page under them is drawn again, once, when they close */
  let galMoved = false;
  function galOpen(list, i, st, groups) {
    /* the one before let go of its keys first, so a key answers only the piece on the screen */
    const old = $('#gal'); if (old) { if (old._off) old._off(); old.remove(); } const x = list[i]; if (!x) return;
    let left = false;   // answered and on its way out: no second answer, no step, until the next one is open
    const go = d => { if (left) return; const n = i + d; if (n >= 0 && n < list.length) galOpen(list, n, st, groups); else shut(); };
    const done = (text, gone) => { badges(); say.textContent = text; say.className = 'said on'; if (gone) { left = true; galMoved = true; list.splice(i, 1); setTimeout(() => { if (!box.isConnected) return; if (list[i]) galOpen(list, i, st, groups); else shut(); }, 650); } };
    const post = async (b) => { await api('stories/' + x.id, { method: 'POST', body: JSON.stringify(b) }); };
    const shut = () => { box._off(); box.remove(); if (galMoved) { galMoved = false; show(tab); } };
    /* its picture: the small one at once, the large one over it when it comes; the next piece's asked for meanwhile */
    const pic = el('div', { class: 'gp' });
    const put = (path, cls, small) => { const im = el('img', cls ? { alt: '', class: cls } : { alt: '' }); if (small) im.src = small; pic.append(im); bigOf(path, true).then(u => { if (u) im.src = u; else if (!small) im.remove(); }); };
    if (x.photo) put('photos/' + x.id, '', PIC.done.get(x.id)); else { const tc = thumbCanvas(x.thumb); pic.append(tc || el('p', { class: 'gw', text: wordsOf(x) || kindOf(x) })); }
    if (x.art) put('art/' + x.id, 'art', picPath(x) === 'art/' + x.id ? PIC.done.get(x.id) : '');
    { const n = list[i + 1]; if (n) setTimeout(() => { if (n.photo) bigOf('photos/' + n.id); if (n.art) bigOf('art/' + n.id); }, 300); }
    const say = el('span', { class: 'said' }), words = el('p', { class: 'gw', text: wordsOf(x) });
    let o = {}; try { o = JSON.parse(x.origin || '{}'); } catch (e) { o = {}; }
    const meta = el('p', { class: 'note', text: [x.code, kindOf(x), when(x.created), x.who ? 'by ' + x.who : '', x.dest ? 'to ' + isleName(x.dest) : 'not sent to a printer', o.city || o.country ? [o.city, o.country].filter(Boolean).join(', ') : '', x.job === 'held' ? 'its print waits for your approval' : '', x.gone ? 'taken down by its maker' : ''].filter(Boolean).join(' · ') });
    /* the one place to write: its words (EDIT) or a reply (REPLY), sent with the same key */
    const ta = el('textarea', { rows: 3, maxlength: 280, hidden: true }), send = el('button', { type: 'button', class: 'on', hidden: true }); let mode = '';
    const write = m => { mode = m; ta.hidden = send.hidden = false; ta.value = m === 'edit' ? wordsOf(x) : ''; ta.placeholder = m === 'edit' ? 'Its words' : 'A reply from novel.global, in its comments'; send.textContent = m === 'edit' ? 'SAVE ITS WORDS' : 'SEND THE REPLY'; ta.focus(); };
    send.onclick = async () => { const t = ta.value.trim(); if (mode === 'reply' && !t) return; send.disabled = true; try { await post({ action: mode, text: t }); if (mode === 'edit') { words.textContent = t; try { const j = JSON.parse(x.body); j.text = t; x.body = JSON.stringify(j); } catch (e) { /* packed */ } } ta.hidden = send.hidden = true; done(mode === 'edit' ? 'Its words are saved' : 'Replied in its comments', false); } catch (e) { done('Not saved. Try again.', false); } send.disabled = false; };
    const canEdit = x.kind !== 'story' && x.kind !== 'message';
    const A = [...answers(x, st).map(([a, t, k]) => [a, t, k, async () => { if (await answer(x, a, st, () => { const g = $('#gal'); if (g) { list.splice(i, 0, x); galMoved = true; galOpen(list, i, st, groups); } else show(tab); })) done('', true); }]),
      canEdit ? ['edit', 'EDIT ITS WORDS', 'E', () => write('edit')] : null, x.code && x.kind !== 'message' ? ['reply', 'REPLY', 'R', () => write('reply')] : null].filter(Boolean);
    const run = fn => { if (left) return; Promise.resolve().then(fn).catch(() => { say.textContent = 'Not saved. Try again.'; say.className = 'said on'; }); };
    const acts = el('div', { class: 'ga' }, ...A.map(([k, t, key, fn]) => el('button', { type: 'button', class: 'g-' + k, title: key, onclick: () => run(fn) }, el('b', { text: t }), key ? el('kbd', { text: key }) : null)));
    /* its album: a filing name, seen only here */
    const gs = el('select', { 'aria-label': 'Album' }, el('option', { value: '', text: 'NO ALBUM' }), ...groups.map(g => el('option', { value: g, text: g.toUpperCase() })), el('option', { value: '+', text: '+ A NEW ALBUM' }));
    gs.value = x.grp && groups.includes(x.grp) ? x.grp : ''; if (x.grp && !groups.includes(x.grp)) { gs.insertBefore(el('option', { value: x.grp, text: x.grp.toUpperCase() }), gs.lastChild); gs.value = x.grp; }
    gs.onchange = async () => { let g = gs.value; if (g === '+') { g = (prompt('The new album’s name') || '').trim().slice(0, 40); if (!g) { gs.value = x.grp || ''; return; } groups.push(g); await api('settings', { undo: false, method: 'POST', body: JSON.stringify({ groups: groups.join('\n') }) }); gs.insertBefore(el('option', { value: g, text: g.toUpperCase() }), gs.lastChild); gs.value = g; }
      await post({ action: 'group', grp: g }); x.grp = g || null; done(g ? 'In the album ' + g : 'In no album', false); };
    const keys = e => { if (e.target === ta) { if (e.key === 'Escape') { ta.hidden = send.hidden = true; } return; } if (e.key === 'Escape') shut(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (!e.ctrlKey && !e.metaKey && !e.altKey) { const a = A.find(r => r[2] && r[2] === e.key.toUpperCase()); if (a) { e.preventDefault(); run(a[3]); } } };
    document.addEventListener('keydown', keys);
    const box = el('div', { id: 'gal', role: 'dialog', 'aria-label': 'A piece' },
      el('div', { class: 'gtop' }, el('button', { type: 'button', class: 'gx', 'aria-label': 'Close', text: '×', onclick: shut }), el('span', { class: 'note', text: (i + 1) + ' / ' + list.length }), say,
        el('span', { class: 'gnav' }, el('button', { type: 'button', text: '←', 'aria-label': 'Before', onclick: () => go(-1) }), el('button', { type: 'button', text: '→', 'aria-label': 'Next', onclick: () => go(1) }))),
      el('div', { class: 'gbody' }, pic, el('div', { class: 'gside' }, words, meta, acts, ta, send, pieceDrop(x, () => { galMoved = true; galOpen(list, i, st, groups); const d = $('#gal .drop'); if (d) d.open = true; }, el('label', { class: 'gg' }, 'ALBUM', gs)))));
    /* a swipe on a phone: left for the next, right for the one before */
    box._off = () => document.removeEventListener('keydown', keys);
    let sx = null; box.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true }); box.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 70 && !e.target.closest('textarea, select')) go(dx < 0 ? 1 : -1); });
    document.body.append(box);
  }
  /* WHO SEES WHAT PEOPLE MAKE: as built, the maker by their code and the members of an open island; EVERYONE puts what is approved
     here in front of every visitor. The same switch as madeShow; it covers stories, posters, photographs and the cards people make */
  async function madeSwitch() {
    const s0 = await (await api('settings')).json(), on = !!s0.madeShow;
    return el('section', { class: 'ed' }, el('h3', { text: 'WHO SEES WHAT PEOPLE MAKE' }),
      pick1('Who sees what people make', [['own', 'The maker and their island', 'Each person sees their own pieces by their code. Members of an open island see what was made there. A card you star shows to everyone.'], ['all', 'Everyone', 'Every visitor sees every piece you approve.']], on ? 'all' : 'own',
        async v => { if (v === 'all' && !confirm('Show every approved piece to every visitor of novel.global?')) return show(tab); await api('settings', { method: 'POST', body: JSON.stringify({ madeShow: v === 'all' }) }); show(tab); }, true)); }
  async function made() { return [await madeSwitch()]; }
  /* the pieces, in four lots: each a link, so back and forward and every old address work */
  const LOTS = [['waiting', 'TO APPROVE'], ['shown', 'APPROVED'], ['refused', 'REFUSED'], ['deleted', 'ARCHIVE']];
  async function stories(st) {
    const [{ stories: list }, st0, prs] = await Promise.all([api('stories?status=' + st).then(r => r.json()), api('settings').then(r => r.json()).catch(() => ({})), api('printers').then(r => r.json()).then(j => j.printers || []).catch(() => [])]); PCTX = { st: st0, prs };
    const lots = el('nav', { class: 'filters', 'aria-label': 'Which pieces' }, ...LOTS.map(([id, t]) => el('a', { href: '#' + id, 'aria-current': id === st ? 'page' : null, text: t }, id === 'waiting' ? el('i', { class: 'n', 'data-n': 'waiting' }) : null)));
    const clear = st === 'waiting' && list.length > 1 ? el('div', { class: 'acts risk' }, el('button', { type: 'button', class: 'no', text: `REFUSE ALL ${list.length}`, onclick: async () => { if (!confirm(`Refuse all ${list.length}, and drop their waiting prints?`)) return; await api('stories/clear', { method: 'POST', body: '{}' }); badges(); show(tab); } })) : null;
    let extra = []; if (st === 'deleted' || st === 'refused') { const gone = (await (await api('places?status=' + st)).json()).places || []; if (gone.length) extra = [el('h3', { class: 'lbl', text: `${st === 'refused' ? 'REFUSED' : 'ARCHIVED'} PLACES · ${gone.length}` }), ...gone.map(p => el('article', { class: 'card' }, el('div', {}, el('b', { text: p.n }), el('p', { class: 'note', text: [p.what, `${p.lat}, ${p.lng}`].filter(Boolean).join(' · ') }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'BACK TO WAITING', onclick: async () => { await api('places/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'restore' }) }); badges(); show(tab); } }), st === 'deleted' ? el('button', { type: 'button', class: 'no', text: 'DELETE FOR GOOD', onclick: async () => { if (!confirm('Delete this place for good?')) return; await api('places/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'purge' }) }); show(tab); } }) : null))))]; }
    const q = el('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search these pieces', class: 'q' }), so = el('select', {}, ...[['new', 'NEWEST'], ['old', 'OLDEST'], ['kind', 'BY KIND'], ['who', 'BY PERSON'], ['pic', 'WITH A PICTURE FIRST']].map(([v, t]) => el('option', { value: v, text: t })));
    const box = el('div', { class: 'list' }), count = el('span', { class: 'cnt' }), bulk = el('button', { type: 'button', class: 'no' });
    const hay = x => [x.code, x.kind, x.who, x.dest, x.body, x.origin, x.jobat].join(' ').toLowerCase();
    let shown = list;
    bulk.onclick = async () => { const n = shown.length, act2 = st === 'deleted' ? 'purge' : 'delete'; if (!confirm(act2 === 'purge' ? `Delete these ${n} for good? They cannot be brought back.` : `Archive these ${n}? They can be brought back for a year.`)) return; bulk.disabled = true;
      for (const x of shown) await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: act2 }) }).catch(() => {}); bulk.disabled = false; show(tab); badges(); };
    /* the gallery (as built): every piece a tile, its picture large; touched, it opens on its own with the five ways to answer it.
       LIST is the long view, as before */
    const groups = String(st0.groups || '').split('\n').map(s => s.trim()).filter(Boolean);
    const gf = el('select', { 'aria-label': 'Album' }, el('option', { value: '', text: 'EVERY ALBUM' }), el('option', { value: '-', text: 'NO ALBUM' }), ...groups.map(g => el('option', { value: g, text: g.toUpperCase() })));
    const asGal = () => (localStorage.getItem('da.admin.view') || 'gallery') === 'gallery';
    const vws = ['gallery', 'list'].map(v => el('button', { type: 'button', 'data-v': v, text: v.toUpperCase(), onclick: () => { localStorage.setItem('da.admin.view', v); setVw(); draw(); } })), vw = el('span', { class: 'seg' }, ...vws);
    const setVw = () => { vws.forEach(b => { const on = (b.dataset.v === 'gallery') === asGal(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); box.classList.toggle('gal', asGal()); };
    const byG = x => !gf.value || (gf.value === '-' ? !x.grp : x.grp === gf.value);
    /* one drawing a change: found by the search and the group, in the order chosen, then the gallery's tiles or the list's cards (never both) */
    const draw = () => { const w = q.value.trim().toLowerCase(); shown = list.filter(x => (!w || hay(x).includes(w)) && byG(x));
      const by = { new: (p, n) => n.created - p.created, old: (p, n) => p.created - n.created, kind: (p, n) => String(p.kind).localeCompare(n.kind) || n.created - p.created, who: (p, n) => String(p.who || '~').localeCompare(n.who || '~') || n.created - p.created, pic: (p, n) => (!!(n.photo || n.thumb) - !!(p.photo || p.thumb)) || n.created - p.created }[so.value]; shown.sort(by);
      count.textContent = shown.length + ' OF ' + list.length; bulk.textContent = st === 'deleted' ? 'DELETE THESE ' + shown.length + ' FOR GOOD' : 'ARCHIVE THESE ' + shown.length; bulk.hidden = !shown.length || !w;
      const all = shown; box.replaceChildren(...(all.length ? (asGal() ? all.map((x, i) => galTile(x, () => galOpen(all, i, st, groups))) : all.map(x => storyCard(x, st))) : [el('p', { class: 'empty', text: w ? 'Nothing matches that.' : { waiting: 'Nothing is waiting for you.', shown: 'Nothing approved yet.', refused: 'Nothing refused.', deleted: 'The archive is empty.' }[st] })])); };
    q.oninput = draw; so.onchange = draw; gf.onchange = draw; setVw(); draw();
    setTimeout(paintBadges, 0); return [lots, el('div', { class: 'tools' }, q, so, groups.length ? gf : null, vw, count, bulk), box, ...extra, clear];
  }

  /* ───────── printers: how each is, said first; then a test, and what it may do, where it is, its keeper and its set-up, each folded ───────── */
  async function setP(id, body) { const r = await api('printers/' + id, { method: 'POST', body: JSON.stringify(body) }); return r.json(); }
  const lately = (t, m = 5) => !!t && Date.now() - t < m * 60e3, netOf = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  /* one line on a printer: [ok | warn | bad | none, the words]. A printer at rest asks only every minute or two, so it is silent after five */
  function isleState(p) { const n = netOf(p.net), L = netOf(p.last), R = netOf(p.refused), quiet = !lately(p.seen);
    if (p.ghost) return ['none', 'A ghost island. Its prints show on a screen.']; if (!p.paired) return ['none', 'Not connected.']; if (!p.seen) return ['none', 'Never connected.'];
    if (quiet && p.off && p.off > p.seen - 5 * 60e3) return ['none', `Turned off ${day(p.seen)}.`]; if (Date.now() - p.seen > 30 * 864e5) return ['none', `Not used since ${day(p.seen)}.`];
    if (quiet) return ['bad', `Not answering since ${Date.now() - p.seen < 864e5 ? new Date(p.seen).toLocaleTimeString('en-AU', { timeStyle: 'short' }) : day(p.seen)}.`];
    if (n && n.p === 0) return ['bad', 'The printer is not answering.']; if (L && L.status === 'failed') return ['bad', 'Its last print failed.'];
    if (R && (!L || R.at > L.at) && lately(R.at, 1440)) return ['warn', `Its last print was turned away: ${String(R.why || '').toLowerCase()}.`];
    return ['ok', 'Working.' + (p.day ? ` ${p.day} printed in the last day.` : '')]; }
  /* what to do about it, said only when there is something to do */
  const isleHelp = p => { const n = netOf(p.net), s = isleState(p), w = p.queued || 0, waits = w ? ' ' + S1(w, 'print') + (w === 1 ? ' waits.' : ' wait.') : '';
    if (s[0] !== 'bad') return !p.paired && !p.ghost ? 'Switch it on and scan its code, or press GET ITS KEY.' : p.held ? S1(p.held, 'print') + (p.held === 1 ? ' waits' : ' wait') + ' for your approval in INBOX → PIECES.' : '';
    return /^Not answering/.test(s[1]) ? 'Check its power and its Wi-Fi.' + waits : n && n.p === 0 ? 'Check it is on, has paper, and its cable is in.' + waits : 'Press TEST PRINT to try again.' + waits; };
  /* what happens to a print sent here now, as the site decides it */
  const goesOut = (p, st) => (p.ghost ? 'screen' : st.freePrint !== false || p.auto ? 'straight' : p.touch && (!st.touchOn || !p.touch_seen || Date.now() - p.touch_seen > 150e3) ? 'straight' : p.touch ? 'press' : st.passOn ? 'pass' : 'wait');
  /* a map link (Google, Apple, OpenStreetMap) or two numbers, as a latitude and longitude */
  function spotOf(t) { let v = String(t || ''); try { v = decodeURIComponent(v); } catch (e) { /* as it is */ }
    const m = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(v) || /[?&](?:q|ll|mlat|query|daddr|coordinate)=(-?\d{1,2}\.\d+)[,&](?:mlon=)?(-?\d{1,3}\.\d+)/.exec(v) || /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(v) || /#map=\d+\/(-?\d{1,2}\.\d+)\/(-?\d{1,3}\.\d+)/.exec(v) || /^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/.exec(v);
    return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? [(+m[1]).toFixed(6), (+m[2]).toFixed(6)] : null; }
  const spotBox = (put, now) => { const i = el('input', { type: 'text', placeholder: 'Paste a map link, or -37.81, 144.96', autocomplete: 'off', 'aria-label': 'Map link or numbers' }), say = el('small', { class: 'hint', text: now || '' });
    i.addEventListener('input', () => { const s = spotOf(i.value); if (s) { put(s[0], s[1]); say.textContent = `Found: ${s[0]}, ${s[1]}`; } else say.textContent = !i.value.trim() ? now || '' : /goo\.gl|maps\.app|maps\.apple/i.test(i.value) ? 'That short link hides its numbers. Open it, then copy the long address from the browser.' : 'No place in that yet.'; }); return [i, say]; };
  /* where an island is, for people sent to find it at novel.global/islands: only this island is changed */
  function isleWhere(p, d0) { const d = { ...(d0 || {}) }, inp = (v, o) => { const e = el('input', { type: 'text', ...(o || {}) }); e.value = v == null ? '' : v; return e; }, chk = on => { const c = el('input', { type: 'checkbox' }); c.checked = on; return c; };
    const list = chk(!d.hide), open = chk(d.open === true), addr = inp(d.addr, { placeholder: '1 Lygon St, Brunswick East' }), find = inp(d.find, { maxlength: 90, placeholder: 'Back counter, under the clock' }), words = inp(d.words, { maxlength: 160 }), pic = el('img', { alt: '', style: 'max-height:70px;max-width:120px;border:1px solid #ccd;border-radius:6px' + (d.pic ? '' : ';display:none') });
    if (d.pic) pic.src = URL.createObjectURL(dataBlob(d.pic)); const [spot, said] = spotBox((a, b) => { d.lat = a; d.lng = b; }, d.lat && d.lng ? `Now: ${d.lat}, ${d.lng}` : 'Not on the map yet.');
    return el('section', { class: 'ed in', 'data-part': 'WHERE' }, el('small', { class: 'hint', text: 'Shown at novel.global/islands. The address shows only while the island is open, and only if it is on the public map (WHAT IT MAY DO).' }),
      el('label', { class: 'check' }, list, 'In the list of islands'), el('label', { class: 'check' }, open, 'Open to visitors, even with no pop-up on it'),
      el('label', {}, 'Place on the map', spot, said), el('label', {}, 'Address', addr), el('label', {}, 'How to find it, in one line', find), el('label', {}, 'What it is, and what is there', words),
      el('div', { class: 'acts' }, pic, el('button', { type: 'button', text: 'PICTURE', onclick: e => { const fi = el('input', { type: 'file', accept: 'image/*' }), sec = e.target.closest('section'); fi.onchange = async () => { if (!fi.files[0]) return; d.pic = await islePic(fi.files[0]); pic.src = URL.createObjectURL(dataBlob(d.pic)); pic.style.display = ''; sec.classList.add('dirty'); pend(); }; fi.click(); } }), d.pic ? el('button', { type: 'button', text: 'TAKE THE PICTURE OFF', onclick: e => { delete d.pic; pic.style.display = 'none'; e.target.closest('section').classList.add('dirty'); pend(); } }) : null),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', 'data-save': '', text: 'SAVE', onclick: async () => { const I = await readNow('isles'), n = { ...d, hide: !list.checked, open: open.checked, addr: addr.value.trim(), find: find.value.trim(), words: words.value.trim() }; if (!n.hide) delete n.hide; if (!d.pic) delete n.pic; I[p.id] = n; await api('settings', { own: true, method: 'POST', body: JSON.stringify({ isles: JSON.stringify(I) }) }); show(tab); } }),
        el('button', { type: 'button', text: 'SEE IT', onclick: () => window.open('/islands', '_blank', 'noopener') }))); }
  /* a test print, answered where it was pressed: sent, then looked at again until it has printed, failed, or a minute has gone */
  async function testPrint(p, say) { const n = nameOf(p), t0 = Date.now(); say.textContent = 'Sending…'; try { await setP(p.id, { action: 'test' }); } catch (e) { say.textContent = 'Not sent. Try again.'; return; }
    if (!lately(p.seen)) { say.textContent = `Kept for ${n}. It prints if ${n} is back within a day.`; return; } say.textContent = 'Sent. Waiting for the printer…';
    for (const s of [10, 20, 30]) { await new Promise(r => setTimeout(r, s * 1000)); if (!say.isConnected) return; let L = null; try { const q = ((await (await call('printers')).json()).printers || []).find(x => x.id === p.id); L = q && netOf(q.last); } catch (e) { continue; }
      if (!L || L.code !== 'DA-TEST' || L.at < t0 - 60e3) continue; if (L.status === 'printed') { say.textContent = `Printed at ${new Date().toLocaleTimeString('en-AU', { timeStyle: 'short' })}.`; return; } if (L.status === 'failed') { say.textContent = 'It did not print. Check it is on, has paper, and its cable is in.'; return; } }
    say.textContent = 'Not printed yet.'; }
  /* the test photograph, printed the way the site prints photographs now */
  async function photoTest(p, k) { k.textContent = 'Sending…';
    try { const Q = THERMAL.settle(await readNow('printq')), P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, W = THERMAL.grid(P2.dots).dots, im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = '/cards/found-dog.jpg'; });
      const ph = THERMAL.photo(im, W - 16, Q), c = document.createElement('canvas'); c.width = W; c.height = ph.height + 60; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height);
      x.fillStyle = '#000'; x.textBaseline = 'top'; x.font = THERMAL.font(null, 'mono', 14); x.fillText(`PHOTO TEST · ${Q.preset.toUpperCase()} · ${THERMAL.dotName(ph.how)} · ${nameOf(p).toUpperCase()}`, 8, ph.height + 20);
      THERMAL.solid(c, 128); x.drawImage(ph, Math.round((W - ph.width) / 2), 8);
      const r = await api('printers/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: THERMAL.raster(c, Object.assign(THERMAL.opts(Q), { grey: ph.how === 'grey' })) }) }); k.textContent = r.ok ? 'Sent' : 'Not sent'; } catch (e) { k.textContent = 'Not sent'; } }
  /* everything each part last said: its small computer, its screen, their Wi-Fi, its last print */
  function isleMore(p) { const a = netOf(p.net), b = netOf(p.touch_net), L = netOf(p.last), R = netOf(p.refused), out = [], bars = r => (r == null ? '' : r > -60 ? 'strong' : r > -70 ? 'good' : r > -78 ? 'weak' : 'too weak');
    const one = (who, x) => (x ? `${who}: on ${x.n}, signal ${bars(x.rssi)} (${x.rssi} dBm)${x.ip ? `, address ${x.ip}` : ''}${x.g ? `, ${x.g} GHz` : ''}${x.c === '2.4' ? ', only uses 2.4 GHz Wi-Fi' : ''}${x.v ? `, version ${x.v}` : ', an older version'}. Said ${when(x.at)}.` : `${who}: has not said which Wi-Fi it is on.`);
    out.push(`Raspberry Pi: ${p.seen ? 'last heard ' + when(p.seen) : 'never connected'}.`); if (a) out.push(one('Its Wi-Fi', a)); if (a && a.p === 1) out.push('The printer answers.');
    if (p.touch) { out.push(`Touch screen: ${p.touch_seen ? 'last asked ' + when(p.touch_seen) : 'never connected, so check its three set-up lines'}.`); if (a || b) out.push(one('Its screen’s Wi-Fi', b)); if (a && b) out.push(a.n === b.n ? 'Both are on the same Wi-Fi.' : 'They are not on the same Wi-Fi. Set the screen (hold BOOT for three seconds) or the Pi (SET-UP, CHANGE WI-FI) to one both can reach.'); }
    if (a && a.w) out.push(`Near ${a.w}.`); if (a && a.moved) out.push(`Moved ${when(a.moved.at)} from ${a.moved.from}.`);
    out.push(L ? `Last print: ${L.code === 'DA-TEST' ? 'a test' : L.code === 'DA-STRIP' ? 'a print test' : L.code || 'no code'}, ${({ held: 'waiting for approval', queued: 'about to print', printing: 'printing', printed: 'printed', failed: 'failed', expired: 'dropped, because it waited too long' })[L.status] || L.status}, ${when(L.at)}${L.paper ? '' : ', by radio only'}${L.error ? `. It said: ${L.error}` : ''}.` : 'Nothing has been sent to this printer.');
    if (R) out.push(`Last print turned away ${when(R.at)}: ${R.why}.`); out.push(`This week: ${p.printed || 0} printed, ${p.failed || 0} failed, ${p.queued || 0} about to print, ${p.held || 0} waiting for approval.`);
    return el('ul', { class: 'facts' }, ...out.map(t => el('li', { text: t }))); }
  function printerCard(p, st, I) {
    const card = el('section', { class: 'printer', 'data-isle': p.id }), can = w => p.paired && new RegExp('\\b' + w + '\\b').test(p.can || ''), again = () => show('printers'), home = p.id === 'novelglobal', near = t => lately(t, 2), [mark, words] = isleState(p), help = isleHelp(p);
    const say = el('span', { class: 'note', role: 'status' }), tok = el('div', { class: 'token', hidden: true }), key = (text, on, o) => el('button', { type: 'button', text, onclick: on, ...(o || {}) }), sure = (q, act) => async () => { if (!confirm(q)) return; await act(); again(); };
    const pairKey = key(p.paired ? 'NEW KEY' : 'GET ITS KEY', async () => { if (p.paired && !confirm('A new key stops the old one working, and this printer stops until the new one is on it. Go on?')) return; const j = await setP(p.id, { action: 'token' }); tok.hidden = false; tok.textContent = `Shown once. Put these three lines on its Raspberry Pi, in /etc/da-pull.env:\n\nDA_SERVER=${location.origin}\nDA_PRINTER=${p.id}\nDA_TOKEN=${j.token}`; }, p.paired ? { class: 'no' } : { class: 'on' });
    /* its switches; one the site's own choice overrides says so */
    const free = st.freePrint !== false, sws = (on, yes, no, act, over) => { const b = sw(on, on ? yes : no, act); if (over) b.classList.add('over'); return b; }, flip = (action, now) => async () => { await setP(p.id, { action, on: !now }); again(); };
    const may = more(false, 'WHAT IT MAY DO', el('div', { class: 'acts sws' },
        sws(!!p.auto, 'PRINTS WITHOUT APPROVAL', 'WAITS FOR APPROVAL', flip('auto', p.auto), free),
        sws(!!p.touch, 'TOUCH SCREEN ON', 'TOUCH SCREEN OFF', async () => {
          if (p.touch) { if (!confirm('Turn its touch screen off? Its prints go back to waiting for approval here.')) return; await setP(p.id, { action: 'touch', on: false }); again(); return; }
          const j = await setP(p.id, { action: 'touch', on: true }); tok.hidden = false; tok.textContent = `Shown once. Copy these three lines into the touch screen’s sketch (novel-touch.ino), then upload it:\n\n#define NG_HOST    "${location.host}"\n#define NG_PRINTER "${p.id}"\n#define NG_TOKEN   "${j.token}"\n\nOne press of the jellyfish prints. A long press refuses.`; }, free || !st.touchOn),
        sws(!!p.live, 'ON THE PUBLIC MAP', 'NOT ON THE PUBLIC MAP', flip('live', p.live)),
        home ? null : sws(!!p.two, 'MAY PRINT ON NOVEL.GLOBAL’S PRINTER', 'MAY NOT PRINT ON NOVEL.GLOBAL’S PRINTER', async () => { if (!p.two && !confirm('Let this island print on novel.global’s printer too?')) return; await setP(p.id, { action: 'two', on: !p.two }); again(); }),
        !MESH_ON ? null : sws(!!p.mesh, 'RADIO ON', 'RADIO OFF', flip('mesh', p.mesh))),
      free ? el('small', { class: 'hint', text: 'Approval and the touch screen hold nothing back now, because anyone can print straight away. Change that under ACCESS → WHO CAN PRINT.' }) : p.touch && !st.touchOn ? el('small', { class: 'hint', text: 'Touch screens are off for every printer (ISLANDS → PRINTERS → TOUCH SCREENS), so this one prints without waiting for a press.' }) : null);
    /* what its keeper has set, and what may be changed or added here */
    const J = p.joins || {}, H = p.home || {}, L = H.label || {}, keeper = home ? null : more(false, 'ITS KEEPER', buildRow(p.id),
      (J.to && J.to.length) || J.mirror ? el('div', { class: 'acts' }, el('span', { class: 'note', text: [J.to && J.to.length ? (J.only ? 'Prints only at ' : 'Also prints at ') + J.to.join(', ') + '.' : '', J.mirror ? 'Shows pictures from ' + J.mirror + '.' : ''].filter(Boolean).join(' ') }), key('CLEAR THESE LINKS', sure('Clear the links this island has to others?', () => setP(p.id, { action: 'joins', joins: {} })))) : null,
      el('small', { class: 'hint', text: 'Its own front page, set by its keeper: ' + [H.main ? (H.main.length ? H.main.join(', ') + ' as big cards' : 'no big cards') : 'the same as the site', (H.off || []).length ? S1(H.off.length, 'card') + ' hidden' : '', L.title || L.body ? 'a welcome label, ' + (L.on === false ? 'off' : 'on') : 'no welcome label'].filter(Boolean).join(', ') + '.' }),
      (() => { const f = el('input', { type: 'text', value: (L.film && L.film.file) || '', placeholder: 'film.mp4', maxlength: '80', autocomplete: 'off' }), ok = el('span', { class: 'note' }); return el('section', { class: 'ed in', 'data-part': 'FILM' }, el('label', {}, 'A film for its label (a file in the films store; empty takes it off)', f), el('div', { class: 'acts' }, key('SAVE', async () => { try { await setP(p.id, { action: 'home', film: f.value.trim() }); ok.textContent = 'Saved.'; } catch (e) { ok.textContent = 'That is not a film file.'; } }, { 'data-save': '' }), ok)); })(),
      p.roll ? el('small', { class: 'hint', text: 'Class attendance this month: ' + (p.roll.length ? p.roll.map(x => x.who + ' ×' + x.n).join(', ') : 'nobody yet') + '.' }) : null);
    const setup = more(false, 'SET-UP', el('div', { class: 'acts' },
        key('RENAME', async () => { const n = prompt('Its name. The site shows the first word. Links and keys stay as they are.', nameOf(p)); if (n == null || !n.trim()) return; await setP(p.id, { action: 'name', name: n.trim() }); again(); }),
        !home && p.number ? key(`ISLAND NUMBER: ${p.number}`, async () => { const n = prompt('Its island number, 2 or more. Each number belongs to one island.', p.number); if (n == null || !/^\d+$/.test(n.trim())) return; try { await setP(p.id, { action: 'number', number: +n.trim() }); } catch (e) { alert('That number belongs to another island, or is below 2.'); } again(); }) : null,
        !home ? key('WHAT IT TAKES: ' + (p.links === '*' ? 'EVERYTHING' : (p.links || 'NOTHING').toUpperCase().replace(/,/g, ', ')), async () => { const n = prompt('What this island takes, with commas between: wish, radio, art, words, cards, codes. Or all.', p.links === '*' ? 'all' : (p.links || '')); if (n == null) return; const l = /^\s*all\s*$/i.test(n) ? ['wish', 'radio', 'art', 'words', 'cards', 'codes'] : n.toLowerCase().split(/[\s,]+/); await setP(p.id, { action: 'links', links: l }); again(); }) : null,
        el('label', { class: 'ink' }, 'Paper', pickList('Paper', [['80', '80 mm'], ['58', '58 mm']], p.paper === '58' ? '58' : '80', async v => { await setP(p.id, { action: 'paper', paper: v }); again(); })),
        can('wifi') ? key(near(p.wifi) ? 'OPENING ITS WI-FI SET-UP' : 'CHANGE WI-FI', sure('Change its Wi-Fi? It leaves the one it is on and prints a code. You then have ten minutes to choose another with a phone.', () => setP(p.id, { action: 'wifi' }))) : null,
        can('update') ? key(near(p.upd) ? 'UPDATING' : 'UPDATE ITS SOFTWARE', sure('Update this printer’s software now? It restarts, then carries on.', () => setP(p.id, { action: 'update' }))) : null),
      p.paired && !can('wifi') ? el('small', { class: 'hint', text: 'Its Wi-Fi can be changed here once it is online.' }) : null,
      p.paired || (!p.starts && !(p.seen && Date.now() - p.seen < 30 * 864e5)) ? el('div', { class: 'acts risk' }, p.paired ? pairKey : null, p.paired ? key('DISCONNECT', sure(`Disconnect ${nameOf(p)}? It stops printing until it is connected again.`, () => setP(p.id, { action: 'unpair' })), { class: 'no' }) : null,
        !p.starts && !(p.seen && Date.now() - p.seen < 30 * 864e5) ? key('DELETE THIS ISLAND', sure(`Delete ${nameOf(p)}? What was made there stays.`, async () => { try { await setP(p.id, { action: 'drop' }); } catch (e) { alert('It is in use, so it was not deleted.'); } }), { class: 'no' }) : null) : null);
    card.append(el('h3', { class: 'name', text: nameOf(p) }), el('p', { class: 'state ' + mark, text: words }), help ? el('small', { class: 'hint', text: help }) : '',
      el('div', { class: 'acts' }, !p.paired && !p.ghost ? pairKey : null, p.paired ? key('TEST PRINT', () => testPrint(p, say)) : null, p.paired ? key('TODAY’S PASSES', () => { location.href = '/cart?p=' + encodeURIComponent(p.id) + '#pass'; }) : null,
        can('off') && near(p.seen) ? key(near(p.off) ? 'TURNING OFF' : 'TURN OFF', sure('Turn this printer off? It prints a line, then shuts down. Unplug it once its green light stops.', () => setP(p.id, { action: 'off' }))) : null, say), tok, may);
    if (p.paired) card.append(more(false, 'WHERE IT IS', isleWhere(p, I[p.id]))); if (keeper) card.append(keeper);
    card.append(more(false, 'MORE ABOUT IT', p.paired ? el('div', { class: 'acts' }, key('PHOTO TEST', e => photoTest(p, e.currentTarget)), can('restart') ? key(near(p.rst) ? 'RESTARTING' : 'RESTART', sure('Restart this printer’s Raspberry Pi? It is back in about a minute and prints READY.', () => setP(p.id, { action: 'restart' }))) : null) : null, isleMore(p)), setup);
    card.querySelectorAll('.acts').forEach(a => { if (!a.children.length) a.remove(); }); return card;
  }
  /* the ghost islands, together in one folded row: opened, a row each, the one seen last first; pressed, its card */
  function ghostRow(list, st, I) { const open = p => (p.seen ? 'Last open ' + day(p.seen) : 'Never opened'), g = [...list].sort((a, b) => (b.seen || 0) - (a.seen || 0)), box = el('section', { class: 'printer ghosts', 'data-isle': '*ghosts', 'data-fold': '' });
    box.append(el('h3', { 'data-key': 'GHOSTS HERE', text: 'GHOST ISLANDS' }), el('span', { class: 'val', text: String(g.length) }), el('small', { class: 'hint', text: 'Islands with no printer. Their prints show on a screen.' }),
      ...g.map(p => { const c = printerCard(p, st, I); c.querySelector('h3').after(el('span', { class: 'val', text: open(p) })); foldUp(c); return c; })); return box; }
  /* ───────── tracks: LIVING, the lives, stays on the map for every visitor, unless unlocked here ───────── */
  async function stations() {
    const r = await api('settings'); const st = await r.json(); const card = el('section', { class: 'printer' });
    const flip = k => async () => { await api('settings', { method: 'POST', body: JSON.stringify({ [k]: !st[k] }) }); show('stations'); };
    card.append(el('h3', { text: 'LIVING' }), sw(st.lifeLock, st.lifeLock ? 'ALWAYS SHOWN' : 'VISITORS CAN HIDE IT', flip('lifeLock')), el('small', { class: 'hint', text: st.lifeLock ? 'Wildlife always shows on the map. Visitors can still mute it.' : 'Visitors can take wildlife off the map.' }));
    /* LOW RES: only the print-sized photograph kept, to save storage (off: the full-size one too, in R2, up to 8 GB) */
    const lr = el('section', { class: 'printer' }); lr.append(el('h3', { text: 'PHOTOGRAPHS' }), sw(st.lowRes, st.lowRes ? 'SMALL COPIES ONLY' : 'FULL SIZE KEPT TOO', flip('lowRes')), el('small', { class: 'hint', text: st.lowRes ? 'Only the size a print needs is kept of each photo.' : 'Each photo is also kept at full size, up to 8 GB in all.' }));
    /* THE MOON: tonight's beside SOUND in the dark, and each thing's own in the corner of every print and piece kept */
    const mo = el('section', { class: 'printer' }); mo.append(el('h3', { text: 'THE MOON' }), sw(st.moonShow, st.moonShow ? 'MOON SHOWN' : 'MOON HIDDEN', flip('moonShow')), el('small', { class: 'hint', text: 'On: tonight’s moon shows beside the sound button, and each print carries the moon it was made under.' }));
    /* THE BUOY: on the radio card, clean or built from found things */
    const bu = el('section', { class: 'printer' }); bu.append(el('h3', { text: 'THE BUOY' }), el('small', { class: 'hint', text: st.buoyScrap ? 'Built from found things: a jerrycan, a bent pole, a cracked panel and a jar.' : 'The clean orange float and lattice mast.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: st.buoyScrap ? '' : 'on', text: 'PLAIN', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ buoyScrap: false }) }); show('stations'); } }),
        el('button', { type: 'button', class: st.buoyScrap ? 'on' : '', text: 'FOUND OBJECTS', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ buoyScrap: true }) }); show('stations'); } })));
    /* BOARD 00, the example: as everyone sees it, or open to rewriting in the W.I.S.H. tab and sending here */
    const setK = o => async () => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('stations'); };
    const ex = el('section', { class: 'printer' }); ex.append(el('h3', { text: 'THE EXAMPLE · ITS POSTER AND BOARD 00' }),
      el('div', { class: 'acts sws' }, sw(st.exampleShow, st.exampleShow ? 'SHOWN TO VISITORS' : 'HIDDEN FROM VISITORS', setK({ exampleShow: !st.exampleShow })), sw(st.exampleEdit, st.exampleEdit ? 'EDITING ON' : 'EDITING OFF', setK({ exampleEdit: !st.exampleEdit }))),
      el('small', { class: 'hint', text: st.exampleEdit ? 'Open Board 00 in the studio, change it and press SEND. Then approve it under INBOX → PIECES.' : 'The finished board and poster every visitor can look at. Turn editing on to change it.' }),
      el('div', { class: 'acts' },
        el('button', { type: 'button', class: 'no', text: 'GO BACK TO THE ORIGINAL EXAMPLE', onclick: async () => { if (!confirm('Delete the edited BOARD 00 from novel.global for everyone? The example built into the site comes back. Copies on phones are not touched.')) return; await api('reset', { method: 'POST', body: JSON.stringify({ example: true }) }); show('stations'); } })));
    /* the first board's template: its words, a note to a paragraph, its title on its first line; empty, the site's own */
    const own = ((window.DA_CONFIG || {}).TEMPLATE || []).map(([, t, d]) => `${t}\n${d}`).join('\n\n');
    const ta = el('textarea', { class: 'body', maxlength: 6000, spellcheck: 'true', 'aria-label': 'The first board, in words' }); ta.value = st.template || own;
    const tp = el('section', { class: 'printer ed' }); tp.append(el('h3', { text: 'BOARD 01 · THE TEMPLATE' }),
      el('small', { class: 'hint', text: `Now: ${st.template ? 'your own words' : 'the original'}. Leave a blank line between notes. Start each title with its letter: W, I, S or H.` }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ template: ta.value.trim() === own.trim() ? '' : ta.value }) }); show('stations'); } }),
        el('button', { type: 'button', text: 'BACK TO THE ORIGINAL', onclick: async () => { if (!confirm("Go back to the site's own words for the template?")) return; await api('settings', { method: 'POST', body: JSON.stringify({ template: '' }) }); show('stations'); } })));
    return [...head('Words and boards'), card, lr, mo, bu, ex, tp, wordsCard(st), citiesCard(st), cardsCard(st), photosCard(st), picsCard()];
  }
  /* ───────── places (stage 5): the listed places beyond the ones written into the site. Suggestions from visitors wait here, to show
     or refuse; places shown can be changed or deleted; a new one can be added, shown at once ───────── */
  const PCATS = [['service', 'Service'], ['circular', 'Repair, reuse, refill'], ['brand', 'Shop or maker'], ['artists', 'Artists'], ['third', 'Community space'], ['network', 'Islands and radio']];
  function placeForm(p, done) {
    const f = {}; const row = (k, label, attrs = {}) => { f[k] = el('input', { type: 'text', 'aria-label': label, placeholder: label, ...attrs }); f[k].value = p && p[k] != null ? String(p[k]) : ''; return f[k]; };
    const cat = el('select', { 'aria-label': 'Kind of place' }, ...PCATS.map(([v, t]) => el('option', { value: v, text: t }))); cat.value = (p && p.cat) || 'service';
    const lat = row('lat', 'Latitude, like -37.7718', { inputmode: 'text' }), lng = row('lng', 'Longitude, like 144.9782', { inputmode: 'text' }), [spot, said] = spotBox((a, b) => { lat.value = a; lng.value = b; }, 'In a map app, press Share or copy the address of the page, then paste it here.');
    const form = el('form', { class: 'pform', onsubmit: async e => { e.preventDefault(); const o = { cat: cat.value }; for (const k of Object.keys(f)) o[k] = f[k].value.trim();
        if (!o.n || !o.lat || !o.lng || !Number.isFinite(+o.lat) || !Number.isFinite(+o.lng)) { alert('A place needs a name and somewhere on the map. Paste a map link, or type its two numbers.'); return; } await done(o); } },
      row('n', 'Name', { maxlength: 80, required: true }), spot, said, cat, row('what', 'What it does, in a line', { maxlength: 200 }), row('addr', 'Address', { maxlength: 120 }), row('sub', 'Suburb', { maxlength: 60 }), row('url', 'Its website (https://…)', { maxlength: 300 }),
      more(!!p, 'THE NUMBERS, AND A WORD FOR IT', lat, lng, row('role', 'Kind, in one word (repair, library)', { maxlength: 20 })),
      el('div', { class: 'acts' }, el('button', { type: 'submit', class: 'on', 'data-save': '', text: p ? 'SAVE' : 'ADD TO THE MAP' })));
    return form;
  }
  async function places() {
    const get = async st => (await (await api('places?status=' + st)).json()).places || [];
    const [wait, shown] = await Promise.all([get('waiting'), get('shown')]);
    const post = async (path, o) => { await api(path, { method: 'POST', body: JSON.stringify(o) }); show('places'); }, one = (p, action) => api('places/' + p.id, { method: 'POST', body: JSON.stringify({ action }) });
    const turn = async (p, action, said, undo) => { await one(p, action); badges(); show('places'); tell(said, false, async () => { await one(p, undo); badges(); tell('Put back.'); show(tab); }); };
    const add = el('section', { class: 'printer ed' }); add.append(el('h3', { text: 'ADD A PLACE' }), el('small', { class: 'hint', text: 'It shows on the map at once.' }), placeForm(null, o => post('places', o)));
    const card = (p, waiting) => { const c = el('article', { class: 'card' }); const ed = el('div', { hidden: true });
      c.append(el('b', { text: p.n }), el('p', { text: [(PCATS.find(c => c[0] === p.cat) || [0, p.cat])[1], p.what, [p.addr, p.sub].filter(Boolean).join(', '), `${p.lat}, ${p.lng}`].filter(Boolean).join(' · ') }),
        p.url ? el('p', { class: 'note', text: p.url }) : null, el('p', { class: 'note', text: (p.src === 'suggested' ? 'Suggested ' : 'Added ') + when(p.created) }),
        el('div', { class: 'acts' }, ...(waiting ? [el('button', { type: 'button', class: 'on', text: 'APPROVE', onclick: () => turn(p, 'show', 'On the map.', 'restore') }), el('button', { type: 'button', text: 'REFUSE', onclick: () => turn(p, 'refuse', 'Refused. It stays under INBOX → PIECES → REFUSED.', 'restore') })] : []),
          el('button', { type: 'button', text: 'CHANGE', onclick: () => { ed.hidden = !ed.hidden; } }),
          el('button', { type: 'button', text: 'ARCHIVE', onclick: () => turn(p, 'delete', 'In the archive.', waiting ? 'restore' : 'show') })), ed);
      ed.append(placeForm(p, o => post('places/' + p.id, { action: 'edit', ...o }))); return c; };
    return [...head('Places'), el('h3', { class: 'lbl', text: `SUGGESTED BY VISITORS · ${wait.length}` }), ...(wait.length ? wait.map(p => card(p, true)) : [el('p', { class: 'empty', text: 'Nothing is waiting.' })]),
      add, el('h3', { class: 'lbl', text: `ON THE MAP · ${shown.length}` }), ...shown.map(p => card(p, false))];
  }
  /* INTENTION and W.I.S.H. on the aura (/): every heading, line and hover, and the one quick word shown first. Each field holds the site's
     own words until changed; only the words changed are kept, and an emptied field goes back to the site's own */
  const WORD_LABELS = [['intention.tab', 'Intention: its short label'], ['intention.ask', 'Intention: the question'], ['intention.say', 'Intention: the fading line'],
    ['wish.tab', 'W.I.S.H.: its short label'], ['wish.say', 'W.I.S.H.: the fading line'],
    ...['w', 'i', 's', 'h'].flatMap(l => [[`${l}.word`, `${l.toUpperCase()}: its short label`], [`${l}.head`, `${l.toUpperCase()}: its heading, when pointed at`], [`${l}.how`, `${l.toUpperCase()}: what goes on its line, when pointed at`]])];
  /* the home's cards: each card's words, place and look, in the order they stand on novel.global; a card not written here keeps its own */
  const CARD_EG = '# wish\ntitle: I W.I.S.H.\nafter: helps you tell stories of change\ntag: STRATEGIC INNOVATION\nkey: MORE LIFE\nwhere: -37.8136, 144.9631\nmotion: shadow\n\n# zine\ntitle: MILK BAR LANDSCAPE ZINE MAKER\nisland: milkbar\nopens: stack:tall\n\n# radio\nhide';
  /* a card's own pictures: the photographs CIRCULAR STRATEGY turns through (up to ten) and how fast; the picture behind DIRECT ACTION RADIO and how strongly it shows */
  function picsCard() {
    const sec = el('section', { class: 'printer ed' }), box = el('div');
    sec.append(el('h3', { text: 'CARD PICTURES' }), el('small', { class: 'hint', text: 'Tap an empty square to add a picture. Tap a picture to remove it. Bluepaper turns through up to ten.' }), box);
    const shrink = file => new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => (b ? ok(b) : no(new Error('shrink'))), 'image/jpeg', 0.84); }; im.onerror = no; im.src = u; });
    const pick = () => new Promise(ok => { const i = el('input', { type: 'file', accept: 'image/*' }); i.addEventListener('change', () => ok(i.files && i.files[0])); i.click(); });
    const slotOf = u => +(/\/(\d)\?/.exec(u) || [0, -1])[1];
    async function fill() {
      const cs = ((await (await fetch('/api/cards', { cache: 'no-store' })).json()).cards) || {}, w = cs.wish || { pics: [] }, r = cs.radio || { pics: [] };
      const slot = (card, n, u) => el('button', { type: 'button', class: 'pslot' + (u ? ' on' : ''), 'aria-label': u ? 'Take this picture away' : 'Add a picture', onclick: async () => {
        if (u) { if (!confirm('Take this picture off the card?')) return; await api(`cards/${card}/${n}`, { method: 'DELETE' }); return fill(); }
        const file = await pick(); if (!file) return; await api(`cards/${card}/${n}`, { method: 'PUT', body: await shrink(file) }); fill(); } }, u ? el('img', { alt: '', src: u }) : '+');
      const ws = Array.from({ length: 10 }, (_, n) => slot('wish', n, (w.pics || []).find(u => slotOf(u) === n)));
      const speed = el('select', { 'aria-label': 'How often the photographs turn', onchange: async () => { await api('cards/wish', { method: 'POST', body: JSON.stringify({ speed: +speed.value }) }); } }, [1, 2, 3, 5, 8, 12].map(n => el('option', { value: n, text: `Every ${n} seconds` })));
      speed.value = String(w.speed || 2);
      const shade = el('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((r.shade == null ? 0.35 : r.shade) * 100), 'aria-label': 'How strongly the radio picture shows', onchange: async () => { await api('cards/radio', { method: 'POST', body: JSON.stringify({ shade: shade.value / 100 }) }); } });
      box.replaceChildren(el('div', { class: 'note', text: 'Bluepaper' }), el('div', { class: 'pgrid' }, ws), el('div', { class: 'acts' }, speed),
        el('div', { class: 'note', text: 'Direct Action Radio' }), el('div', { class: 'pgrid' }, slot('radio', 0, (r.pics || [])[0])), el('div', { class: 'acts' }, el('span', { text: 'How strongly it shows' }), shade));
    }
    fill().catch(() => box.replaceChildren(el('div', { class: 'note', text: 'The pictures could not be read.' })));
    return sec;
  }
  function cardsCard(st) {
    const ta = el('textarea', { class: 'body', maxlength: 8000, spellcheck: 'false', 'aria-label': 'The cards on the home', placeholder: CARD_EG }); ta.value = st.cards || '';
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'CARDS · AS TEXT' }),
      el('small', { class: 'hint', text: 'For what the list above cannot do. Start each card with # and its name, then one thing a line, as in the grey example.' }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ cards: ta.value.trim() }) }); show('stations'); } }),
        el('button', { type: 'button', text: 'BACK TO THE ORIGINAL', onclick: async () => { if (!confirm('Put every card back as it started?')) return; await api('settings', { method: 'POST', body: JSON.stringify({ cards: '' }) }); show('stations'); } })));
    return sec;
  }
  /* the pictures on the cards: a word on hover, and a link */
  function photosCard(st) {
    const ta = el('textarea', { class: 'body', maxlength: 3000, spellcheck: 'false', 'aria-label': 'The pictures, their words and links', placeholder: 'cathaya https://www.erinforsyth.com Erin Forsyth\nmoa reenactment\ncells https://en.wikipedia.org/wiki/Cargo_cult memory' }); ta.value = st.photos || '';
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'PHOTOS' }),
      el('small', { class: 'hint', text: 'One picture a line: its name, then a link if it goes somewhere, then the words shown on it.' }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ photos: ta.value.trim() }) }); show('stations'); } })));
    return sec;
  }
  /* cities and data packs: another place to make in, written plainly; the aura reads them, a chip each in its intel */
  const CITY_EG = '# Sydney\ncentre, -33.8688, 151.2093\nPaddington Reservoir Gardens, -33.8843, 151.2262\nThe Rocks, -33.8599, 151.2090';
  function citiesCard(st) {
    const ta = el('textarea', { class: 'body', maxlength: 40000, spellcheck: 'false', 'aria-label': 'Cities and their places', placeholder: CITY_EG }); ta.value = st.cities || '';
    const n = (st.cities || '').split(/\n/).filter(l => /^#/.test(l.trim())).length;
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'CITIES AND DATA PACKS' }),
      el('small', { class: 'hint', text: `${n ? `${n} ${n === 1 ? 'city' : 'cities'} now.` : 'No cities yet.'} Start a city with # and its name. Then one place a line: name, latitude, longitude.` }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ cities: ta.value.trim() }) }); show('stations'); } }),
        el('button', { type: 'button', class: 'no', text: 'REMOVE ALL CITIES', onclick: async () => { if (!confirm('Take every city off?')) return; await api('settings', { method: 'POST', body: JSON.stringify({ cities: '' }) }); show('stations'); } })));
    return sec;
  }
  function wordsCard(st) {
    const own = (window.DA_CONFIG || {}).WORDS || {}; let saved = {}; try { saved = st.words ? JSON.parse(st.words) : {}; } catch (e) { saved = {}; }
    const fields = WORD_LABELS.map(([k, label]) => { const inp = el('input', { type: 'text', maxlength: 240, spellcheck: 'true', placeholder: own[k] || '' }); inp.value = saved[k] || own[k] || ''; inp.dataset.k = k; return el('label', { text: label }, inp); });
    const changed = Object.keys(saved).filter(k => saved[k] && saved[k] !== own[k]).length;
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'INTENTION AND W.I.S.H. · THE WORDS' }),
      el('small', { class: 'hint', text: `The words on the first two steps. ${changed ? `${changed} changed.` : 'All are the original.'} Visitors get a change the next time they open the site.` }), ...fields,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { const out = {}; fields.forEach(f => { const i = f.querySelector('input'), v = i.value.trim(); if (v && v !== own[i.dataset.k]) out[i.dataset.k] = v; });
        await api('settings', { method: 'POST', body: JSON.stringify({ words: Object.keys(out).length ? JSON.stringify(out) : '' }) }); show('stations'); } }),
        el('button', { type: 'button', text: 'BACK TO THE ORIGINAL', onclick: async () => { if (!confirm("Go back to the site's own words for INTENTION and W.I.S.H.?")) return; await api('settings', { method: 'POST', body: JSON.stringify({ words: '' }) }); show('stations'); } })));
    return sec;
  }
  /* an island pairs by the code it prints: scanned, the code arrives here in the address (#pair=CODE); approved, the island takes its token by itself */
  function pairCard(list) {
    const want = (location.hash.match(/pair=([\w-]+)/) || [])[1] || ''; const sec = el('section', { class: 'printer' }), out = el('div', {});
    const code = el('input', { type: 'text', value: want, placeholder: 'Code from its print', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Pairing code' });
    const look = async () => { out.replaceChildren(); const c = code.value.trim(); if (!c) return; let j;
      try { j = await (await api('pair/' + encodeURIComponent(c))).json(); } catch (e) { out.replaceChildren(el('p', { class: 'note', text: 'No such code, or it is more than fifteen minutes old. The island prints a new one by itself.' })); return; }
      if (j.printer) { out.replaceChildren(el('p', { class: 'note', text: `Approved for ${j.printer}. The island prints a line once it is connected.` })); return; }
      const pick = el('select', { 'aria-label': 'Printer' }, el('option', { value: '', text: `A NEW PRINTER: ${(j.name || 'ISLAND').toUpperCase()}` }), ...list.map(p => el('option', { value: p.id, text: `${(p.name || p.id).toUpperCase()}${p.paired ? ' (IT STOPS UNTIL THIS ONE TAKES OVER)' : ''}` })));
      /* a new printer takes the name the island was given at its setup, changed here first if need be */
      const nm = el('input', { type: 'text', value: j.name || '', placeholder: 'Its name', maxlength: '40', autocomplete: 'off', 'aria-label': 'Its name' }); pick.addEventListener('change', () => { nm.hidden = !!pick.value; });
      out.replaceChildren(el('p', { class: 'note', text: `${j.code.replace(/(.{4})/, '$1-')} · ${(j.name || 'AN ISLAND').toUpperCase()} · ASKED ${when(j.created)}` }), el('div', { class: 'acts' }, pick, nm,
        el('button', { type: 'button', class: 'on', text: 'APPROVE', onclick: async () => { await api('pair/' + j.code, { method: 'POST', body: JSON.stringify({ printer: pick.value, name: nm.value.trim() || j.name }) }); history.replaceState(null, '', location.pathname); show('printers'); } }))); };
    sec.append(el('h3', { text: 'PAIR AN ISLAND' }), el('div', { class: 'note', text: 'A new island prints a code. Scan it with your phone, or type its eight letters here.' }), el('div', { class: 'acts' }, code, el('button', { type: 'button', text: 'LOOK UP', onclick: look })), out);
    if (want) look(); return sec;
  }
  /* OPEN JOINING: while on (the pilot), a new island joins by itself the moment it asks, and its keeper gets their key; off, each waits for PAIR AN ISLAND here */
  let MESH_ON = false;
  /* CLASS: novel.global's own class; locked, students see it; unlocked, it is the owner's to change (opened in this tab, with this key) */
  async function classCard() { const c = el('section', { class: 'printer' }); let j = null; try { const r = await fetch('/api/class?own=1', { headers: { authorization: 'Bearer ' + KEY }, cache: 'no-store' }); j = r.ok ? await r.json() : null; } catch (e) { j = null; }
    const d = (j && j.doc) || { locked: false, classes: [] }, n = d.classes.reduce((a, x) => a + x.students.length, 0);
    c.append(el('h3', { text: 'CLASS' }), el('small', { class: 'hint', text: (d.locked ? 'Students can see the class now. ' : 'Hidden from students while you change it. ') + d.classes.length + (d.classes.length === 1 ? ' class, ' : ' classes, ') + n + (n === 1 ? ' student.' : ' students.') }),
      el('div', { class: 'acts' }, el('a', { href: '/class', class: 'btn', text: 'SEE IT ↗' }),
        sw(d.locked, d.locked ? 'STUDENTS CAN SEE IT' : 'HIDDEN WHILE YOU EDIT', async () => { d.locked = !d.locked; await fetch('/api/class', { method: 'POST', headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: JSON.stringify({ doc: d }) }); show(tab); })));
    return c; }
  async function joinCard() { const st = await (await api('settings')).json(); MESH_ON = !!st.meshOn;
    const set = o => async () => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show(tab); }, hint = t => el('small', { class: 'hint', text: t });
    return el('section', { class: 'ed', 'data-split': '' },
      el('h3', { text: 'OPEN JOINING' }), hint('What happens when someone sets up a printer of their own.'), pick1('New islands joining', [['on', 'They join by themselves', 'Up to 160 of them. Each prints only on its own printer until you say more.'], ['off', 'They wait for you', 'Approve each code under ISLANDS → PRINTERS → PAIR AN ISLAND.']], st.openJoin ? 'on' : 'off', v => set({ openJoin: v === 'on' })(), true),
      el('h3', { text: 'GHOST ISLANDS' }), hint('A ghost island has no printer yet. Its prints show on a screen, at novel.global/twin. 40 at most.'), sw(st.ghostOn, st.ghostOn ? 'ANYONE CAN START ONE' : 'NO NEW ONES', set({ ghostOn: !st.ghostOn })),
      el('label', {}, 'When a ghost island prints on novel.global’s own printer', pickList('Prints from ghost islands', [['approve', 'It waits for you'], ['straight', 'It prints straight away'], ['off', 'It is not allowed']], st.ghostPrint || 'approve', v => set({ ghostPrint: v })())),
      el('h3', { text: 'MESH' }), hint('Mesh is small radios that carry a print as text with no internet. On: each printer has its own radio switch under ISLANDS → PRINTERS.'), sw(st.meshOn, st.meshOn ? 'RADIO ON' : 'RADIO OFF', set({ meshOn: !st.meshOn })),
      el('h3', { text: 'CONIFER PRINT' }), hint('On: a pinetum walk can print at an island while online. Off: it saves as a picture.'), sw(st.coniferPrint, st.coniferPrint ? 'PRINTING ON' : 'PRINTING OFF', set({ coniferPrint: !st.coniferPrint }))); }
  /* ───────── pop-ups: a card for one place and one weekend. Build one (from a template), open it, print its QR for the poster,
     close it after; keep any as a template for the next. All of it is the pops setting: {pops:[…], tpl:[…]} ───────── */
  const POP_ANIMALS = [['frill', 'FRILLED LIZARD'], ['roo', 'KANGAROO'], ['dingo', 'DINGO'], ['emu', 'EMU'], ['quokka', 'QUOKKA'], ['wombat', 'WOMBAT'], ['echidna', 'ECHIDNA']];
  const POP_BASE = { kind: 'faces', name: 'Animal faces', to: 'novelglobal', auto: true, logos: [{ src: 'pop/milkbar.png', href: '' }, { src: 'pop/foe.png', href: 'https://www.melbournefoe.org.au/climatedonate#10' }], donate: { url: 'https://www.melbournefoe.org.au/climatedonate#10', label: 'DONATE $10' },
    tips: { title: 'El Niño', by: {
      frill: 'In heatwaves, lizards shelter under logs and leaf litter. Leave some fallen wood and mulch in the garden: it is their cool room.',
      roo: 'In dry spells, roos graze roadsides where runoff keeps the grass green. Drive slower at dawn and dusk, when they move.',
      dingo: 'Hot paths burn paws. If the ground is too hot for the back of your hand for seven seconds, walk your dog early or late.',
      emu: 'Emus walk hundreds of kilometres to follow rain. Fences without barbed wire on top, and with gaps beneath, let them through.',
      quokka: 'Quokkas wait out the heat in dense scrub. Layers of plants, from groundcover to canopy, keep a yard far cooler than lawn.',
      wombat: 'In bushfires, other animals have sheltered in wombat burrows. Leave burrows and hollow logs be: they are shared refuges.',
      echidna: 'Echidnas cannot sweat or pant, so they hide from heat. A shallow dish of water on the ground, with a stone to climb out, helps them and bees.' } },
    animals: POP_ANIMALS.map(a => a[0]) };
  const popMint = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint32Array(12); crypto.getRandomValues(r); return [...r].map(n => A[n % A.length]).join(''); };
  const deskUrl = p => 'https://novel.global/desk?d=' + encodeURIComponent(p.desk || '');
  const popUrl = p => 'https://novel.global/popup?k=' + encodeURIComponent(p.key || '');
  const popClone = o => JSON.parse(JSON.stringify(o));
  const popTpl = p => { const t = popClone(p); delete t.id; delete t.on; delete t.key; return t; };
  function popQr(url, box) { const draw = () => { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), m = 4, px = 12, c = document.createElement('canvas'); c.width = c.height = (n + m * 2) * px; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + m) * px, (y + m) * px, px, px); c.style.cssText = 'width:180px;height:180px;image-rendering:pixelated;display:block;'; box.replaceChildren(c); };
    if (window.qrcode) draw(); else { const sc = document.createElement('script'); sc.src = '/vendor/qrcode.js'; sc.onload = draw; document.head.appendChild(sc); } }
  function popLogo(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, 360 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/png')); }; im.onerror = rej; im.src = u; }); }
  async function popups() {
    const [st, pr] = await Promise.all([api('settings').then(r => r.json()), api('printers').then(r => r.json()).catch(() => ({ printers: [] }))]);
    const docOf = v => { const d = jof(v); d.pops = Array.isArray(d.pops) ? d.pops : []; d.tpl = Array.isArray(d.tpl) ? d.tpl : [];
      /* the first pop-up was Milk Bar, set in SETTINGS: it moves here with its key, so its posters keep working */
      if (st.popKey && !d.pops.some(p => p.id === 'milkbar')) d.pops.unshift(Object.assign(popClone(POP_BASE), { id: 'milkbar', name: 'Milk Bar', on: !!st.popOn, key: st.popKey })); return d; };
    const doc = docOf(st.pops);
    /* a save reads the pop-ups again and changes only its own (a host may have changed another from their page meanwhile) */
    const put = async (change, undo) => { const d = docOf((await (await call('settings')).json()).pops); if (change(d) === false) return; await api('settings', { own: true, undo, method: 'POST', body: JSON.stringify({ pops: JSON.stringify(d) }) }); quick().catch(() => {}); show('popups'); };
    const drawn = Object.fromEntries((jof(st.pops).pops || []).map(p => [p.id, JSON.stringify(p)]));
    const mine = p => d => { const i = d.pops.findIndex(q => q.id === p.id); if (i >= 0 && drawn[p.id] && JSON.stringify(d.pops[i]) !== drawn[p.id] && !confirm('This pop-up has changed since you opened this page, perhaps by its host. Save yours over it?')) return false; if (i < 0) d.pops.unshift(p); else d.pops[i] = p; };
    /* whether people can find it: the first thing in the way, and where to put it right */
    const isles = jof(st.isles), findable = p => { const all = pr.printers || [], t = all.find(x => x.id === (p.to || '')) || (!p.to && all.find(x => x.id === p.id)) || all.find(x => x.id === 'novelglobal'), n = t ? nameOf(t) : 'its printer', i = (t && isles[t.id]) || {};
      if (!p.on || !p.key) return ['none', 'Closed. Its link says so.']; if (!t || !t.paired) return ['warn', `Its link works, but ${n} is not connected.`, 'printers']; if (!t.live) return ['warn', `Its link works, but ${n} is not on the public map, so nobody can look it up.`, 'printers'];
      if (i.hide) return ['warn', `Its link works, but ${n} is not in the list of islands.`, 'printers']; const first = doc.pops.find(q => q.on && (q.to === t.id || (!q.to && q.id === t.id))); if (first && first.id !== p.id) return ['warn', `Its link works, but ${first.name || first.id} shows at ${n} first.`];
      if (!i.addr) return ['warn', `People can find it at ${n}, but ${n} has no address yet.`, 'printers']; return isleState(t)[0] === 'bad' ? ['warn', `People can find it, but ${n} is not working.`, 'printers'] : ['ok', `Open. People can find it at ${n}.`]; };
    const printers = (pr.printers || []).map(p => [p.id, (p.name || p.id).toUpperCase()]);
    const tpls = [['', POP_BASE.name.toUpperCase() + ' (BUILT IN)'], ...doc.tpl.map((t, i) => [String(i), (t.name || 'TEMPLATE').toUpperCase()])];
    const tpick = el('select', {}, ...tpls.map(([v, t]) => el('option', { value: v, text: t })));
    const nm = el('input', { placeholder: 'Name, e.g. the place', maxlength: '40' });
    const make = el('section', { class: 'ed' }, el('h3', { text: 'NEW POP-UP' }), el('div', { class: 'two' }, el('label', {}, 'Start from', tpick), el('label', {}, 'Name', nm)),
      el('small', { class: 'hint', text: 'It starts closed. Set it up, tick OPEN and save. Its QR for the poster appears then.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', 'data-save': '', text: 'MAKE', onclick: () => { const base = tpick.value === '' ? POP_BASE : doc.tpl[+tpick.value]; const n = nm.value.trim() || 'Pop-up';
        let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'pop'; while (doc.pops.some(p => p.id === id)) id += '-2';
        put(d => { d.pops.unshift(Object.assign(popClone(base), { id, name: n, on: false, key: popMint() })); }); } })));
    const card = (p, i) => {
      const live = !!(p.on && p.key), q = el('div', { style: 'margin:6px 0' });
      const f = { on: (() => { const c = el('input', { type: 'checkbox' }); c.checked = !!p.on; return c; })(), keep: el('select', {}, el('option', { value: 'none', text: 'Nothing. Prints go straight out' }), el('option', { value: 'free', text: 'What people make, and prints go straight out' }), el('option', { value: 'ask', text: 'What people make, and each print waits for me' })), name: el('input', { maxlength: '40' }), to: el('select', {}, el('option', { value: '', text: 'ANY PRINTER THAT IS ONLINE' }), ...printers.map(([v, t]) => el('option', { value: v, text: t }))),
        durl: el('input', { placeholder: 'https://…' }), dlab: el('input', { maxlength: '24' }), ttl: el('input', { maxlength: '24' }), promo: el('input', { maxlength: '140', placeholder: 'A special, an event, a hello' }) };
      f.keep.value = p.private !== false ? 'none' : p.auto !== false ? 'free' : 'ask'; const held = el('small', { class: 'hint', text: 'Prints do not wait now, because anyone can print straight away (ACCESS → WHO CAN PRINT).' }), heldSay = () => { held.hidden = !(f.keep.value === 'ask' && st.freePrint !== false); }; f.keep.addEventListener('change', heldSay); heldSay();
      f.promo.value = p.promo || '';
      const allow = printers.map(([v, t]) => { const c = el('input', { type: 'checkbox', value: v }); c.checked = Array.isArray(p.allow) ? p.allow.includes(v) : v === (p.to || ''); return el('label', { class: 'check' }, c, t); });
      f.name.value = p.name || ''; f.to.value = p.to || ''; f.durl.value = (p.donate && p.donate.url) || ''; f.dlab.value = (p.donate && p.donate.label) || ''; if (p.tips === undefined || (p.tips && !p.tips.by)) p.tips = popClone(POP_BASE.tips); f.ttl.value = (p.tips && p.tips.title) || POP_BASE.tips.title;
      const an = POP_ANIMALS.map(([v, t]) => { const c = el('input', { type: 'checkbox', value: v }); c.checked = !p.animals || p.animals.includes(v); const ti = el('textarea', { rows: '2', maxlength: '200', 'data-tip': v }); ti.value = (p.tips && p.tips.by && p.tips.by[v]) || ''; return el('div', { class: 'r-an' }, el('label', { class: 'check' }, c, t), ti); });
      const logos = el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' });
      p.logos = (p.logos || []).map(l => typeof l === 'string' ? { src: l, href: l === 'pop/foe.png' ? POP_BASE.logos[1].href : '' } : l);
      const drawLogos = () => logos.replaceChildren(...p.logos.map((lg, j) => el('span', { style: 'display:inline-flex;align-items:center;gap:6px' }, el('img', { src: /^data:/.test(lg.src) ? lg.src : '/' + lg.src, alt: '', style: 'height:44px;width:auto;border:1px solid #ccd;border-radius:4px' }),
          (() => { const i = el('input', { placeholder: 'Link when tapped (https://…)', style: 'width:220px' }); i.value = lg.href || ''; i.addEventListener('input', () => { lg.href = i.value.trim(); }); return i; })(),
          el('button', { type: 'button', text: '×', title: 'Remove', onclick: () => { p.logos.splice(j, 1); drawLogos(); } }))),
        el('button', { type: 'button', text: 'ADD LOGO', onclick: () => { const fi = el('input', { type: 'file', accept: 'image/*' }); fi.onchange = async () => { if (!fi.files[0]) return; p.logos.push({ src: await popLogo(fi.files[0]), href: '' }); drawLogos(); }; fi.click(); } }));
      drawLogos();
      /* their novel.global: the order, sizes and what shows for people who come in by this pop-up's link, and its own small card there */
      const HB = [...HOME_CARDS.filter(c => c[0] !== 'kit').map(c => [c[0], c[1], c[2] === 'nine' ? 'small' : c[2]]), ['pop-' + p.id, 'Their card', 'small']], ph = p.home || {};
      const hrows = (ph.order && ph.order.length ? ph.order : HB.map(c => c[0])).map(id => HB.find(c => c[0] === id)).filter(Boolean); HB.forEach(c => { if (!hrows.includes(c)) hrows.push(c); });
      const hst = hrows.map(c => ({ id: c[0], name: c[1], own: c[2], size: (ph.size && ph.size[c[0]]) || c[2], hide: !!(ph.hide && ph.hide.includes(c[0])) }));
      const hlist = el('div', { style: 'display:grid;gap:5px' });
      const hdraw = () => hlist.replaceChildren(...hst.map((r, i) => { const sz = el('select', { 'aria-label': 'Size' }, el('option', { value: 'full', text: 'BIG' }), el('option', { value: 'small', text: 'SMALL' })); sz.value = r.size; sz.onchange = () => { r.size = sz.value; };
        const on = el('input', { type: 'checkbox' }); on.checked = !r.hide; on.onchange = () => { r.hide = !on.checked; }; const mv = d => () => { const j = i + d; if (j < 0 || j >= hst.length) return; hst.splice(j, 0, hst.splice(i, 1)[0]); hdraw(); };
        return el('div', { class: 'r-ho' }, el('button', { type: 'button', text: '↑', onclick: mv(-1) }), el('button', { type: 'button', text: '↓', onclick: mv(1) }), el('b', { text: r.name }), sz, el('label', { class: 'check' }, on, 'SHOWN')); }));
      hdraw();
      const hper = el('select', { style: 'width:220px' }, ...[['', 'The same as the site: 3 on a phone, 9 on a desk'], ['3', '3'], ['6', '6'], ['9', '9']].map(([v, t]) => el('option', { value: v, text: t }))); hper.value = ph.per ? String(ph.per) : '';
      const hon = el('input', { type: 'checkbox' }); hon.checked = !!p.home; const hcard = el('input', { type: 'checkbox' }); hcard.checked = !!p.card; const hfree = el('input', { type: 'checkbox' }); hfree.checked = p.free === true;
      const readHome = () => { p.card = hcard.checked; p.free = hfree.checked; if (!hon.checked) { p.home = null; return; } const base = HB.map(c => c[0]).join(','), ord = hst.map(r => r.id), size = {}; hst.forEach(r => { if (r.size !== r.own) size[r.id] = r.size; });
        p.home = { order: ord.join(',') === base ? [] : ord, size, hide: hst.filter(r => r.hide).map(r => r.id), per: +hper.value || 0 }; };
      const read = () => { readHome(); p.on = f.on.checked; p.private = f.keep.value === 'none'; if (!p.private) p.auto = f.keep.value === 'free'; p.promo = f.promo.value.trim(); p.allow = allow.map(l => l.querySelector('input')).filter(c => c.checked).map(c => c.value); if (!p.desk) p.desk = popMint() + popMint().slice(0, 6); p.name = f.name.value.trim() || p.name; p.to = f.to.value; p.donate = f.durl.value.trim() ? { url: f.durl.value.trim(), label: f.dlab.value.trim() || 'DONATE' } : null;
        const by = {}; an.forEach(r => { const ti = r.querySelector('textarea'), v = ti.value.trim(); if (v) by[ti.dataset.tip] = v; }); p.tips = Object.keys(by).length ? { title: f.ttl.value.trim(), by } : null;
        const A = an.map(l => l.querySelector('input')).filter(c => c.checked).map(c => c.value); p.animals = A.length ? A : POP_ANIMALS.map(a => a[0]); if (!p.key) p.key = popMint(); };
      if (live) popQr(popUrl(p), q);
      const [mark, said, to] = findable(p), copy = (t, u) => el('button', { type: 'button', text: t, onclick: async e => { try { await navigator.clipboard.writeText(u); e.target.textContent = 'Copied'; } catch (x) { prompt('Copy this link', u); } } });
      return el('section', { class: 'ed', 'data-pop': p.id }, el('h3', { class: 'name', text: p.name || p.id }), el('p', { class: 'state ' + mark, text: said }), to ? el('div', { class: 'acts' }, el('button', { type: 'button', text: 'PUT IT RIGHT IN PRINTERS', onclick: () => go(to) })) : '',
        live ? q : '', live ? el('div', { class: 'acts' }, el('button', { type: 'button', text: 'DOWNLOAD QR', onclick: () => { const c = q.querySelector('canvas'); if (!c) return; const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = (p.id || 'pop') + '-qr.png'; a.click(); } }), copy('COPY LINK', popUrl(p)),
          el('button', { type: 'button', text: 'TRY IT', onclick: () => window.open(popUrl(p).replace('https://novel.global', location.origin), '_blank', 'noopener') })) : '',
        el('label', { class: 'check' }, f.on, 'Open'),
        el('div', { class: 'two' }, el('label', {}, 'Name', f.name), el('label', {}, 'Printer', f.to)), el('label', {}, 'What is kept', f.keep), held,
        el('label', {}, 'Their words, after a print', f.promo),
        more(false, 'LOGOS AND DONATION', el('label', {}, 'Logos, at the top of the page and the foot of the print', logos), el('div', { class: 'two' }, el('label', {}, 'Donation link (empty for none)', f.durl), el('label', {}, 'Words on its button', f.dlab))),
        more(false, 'THE HOST’S PAGE', el('small', { class: 'hint', text: 'A private page for whoever runs the place. They can open and close the pop-up, choose a printer and change their words.' }),
          p.desk ? el('div', { class: 'acts' }, copy('COPY THE HOST’S LINK', deskUrl(p)), el('button', { type: 'button', text: 'OPEN IT', onclick: () => window.open(deskUrl(p).replace('https://novel.global', location.origin), '_blank', 'noopener') })) : el('p', { class: 'note', text: 'Save once to make it.' }),
          el('label', {}, 'Printers the host may choose, turn off or move to another Wi-Fi', el('div', { style: 'display:flex;gap:14px;flex-wrap:wrap' }, ...allow))),
        more(false, 'ANIMALS AND TIPS', el('label', {}, 'Title above the tip', f.ttl), el('label', {}, 'Each animal, and the tip printed under it (empty for no tip)', el('div', { style: 'display:grid;gap:8px' }, ...an))),
        more(false, 'WHAT ITS VISITORS SEE LATER', el('small', { class: 'hint', text: 'What people from this pop-up find on novel.global for the next month. Their own choices come first.' }),
          el('label', { class: 'check' }, hcard, 'A small card for this place on the front page'), el('label', { class: 'check' }, hfree, 'Their prints go straight out, with no approval'), el('label', { class: 'check' }, hon, 'Their own order and sizes, below'), hlist, el('label', {}, 'Small cards on each screen', hper)),
        el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', 'data-save': '', text: 'SAVE', onclick: () => { read(); put(mine(p)); } }), el('button', { type: 'button', text: 'KEEP AS A TEMPLATE', onclick: () => { read(); const t = popTpl(p); t.name = prompt('Name this template', p.name || '') || p.name; put(d => { if (mine(p)(d) === false) return false; d.tpl.push(t); }); } })),
        el('div', { class: 'acts risk' }, el('button', { type: 'button', class: 'no', text: 'NEW LINK AND QR', onclick: () => { if (confirm('Make a new link and QR? Posters with the old one stop working.')) { read(); p.key = popMint(); put(mine(p), false); } } }),
          p.desk ? el('button', { type: 'button', class: 'no', text: 'NEW HOST’S LINK', onclick: () => { if (confirm('Make a new link for the host? The old one stops working.')) { read(); p.desk = popMint() + popMint().slice(0, 6); put(mine(p), false); } } }) : null,
          el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: () => { if (confirm('Delete ' + (p.name || p.id) + '? Its link stops working.')) put(d => { d.pops = d.pops.filter(q => q.id !== p.id); }, false); } })));
    };
    const tcards = doc.tpl.length ? el('section', { class: 'ed' }, el('h3', { text: 'TEMPLATES' }), ...doc.tpl.map((t, i) => el('div', { class: 'acts' }, el('span', { text: t.name || 'Template', style: 'min-width:160px' }),
      el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: () => { if (confirm('Delete the template ' + (t.name || '') + '? Pop-ups made from it stay.')) put(d => { d.tpl = d.tpl.filter(x => JSON.stringify(x) !== JSON.stringify(t)); }, false); } })))) : '';
    return [...head('Pop-ups'), make, ...doc.pops.map(card), tcards];
  }

  /* ───────── the home: which cards stand on novel.global, in what order, big or small. It writes the same cards text CARDS · AS TEXT
     shows, under it on the same page (a "# id" block for each card, with size and hide lines), so anything typed there is kept ───────── */
  const HOME_CARDS = [['intro', 'First card', 'small'], ['radio', 'Direct Action Radio', 'small'], ['wish', 'Bluepaper', 'small'], ['research', 'Research board', 'small'], ['zine', 'Design print', 'small'], ['kit', 'Island', 'small'], ['space', 'Island Archipelagos', 'small'],
    ['weather', 'Weather', 'nine'], ['news', 'News', 'nine'], ['events', 'LAN parties', 'nine'], ['fiction', 'Fiction', 'nine'], ['nonfiction', 'Non-fiction', 'nine'], ['survival', 'Survival', 'nine'],
    ['cards', 'Playing cards', 'nine'], ['tarot', 'Tarot', 'nine'], ['pl-pl-2uqn', 'Sesame', 'nine'], ['portfolio', 'Portfolio', 'small', 1], ['slot-2', 'Open island', 'nine', 1], ['slot-3', 'Make', 'nine', 1]];
  const JOIN0 = { weather: 'week', news: 'week', events: 'week', fiction: 'read', nonfiction: 'read', survival: 'read', cards: 'deck', tarot: 'deck', 'pl-pl-2uqn': 'deck' };
  /* ───────── the label: what a first visit meets, set like the label beside a work in a gallery. Its lines, its links, its counts, and the
     islands people are sent to find. All of it is the label setting (public) and the isles setting (each island's place, shown only while it is open) ───────── */
  async function label() {
    const st = await (await api('settings')).json(); let L = jof(st.label);
    L.links = Array.isArray(L.links) ? L.links : []; L.counts = Array.isArray(L.counts) ? L.counts : [];
    const inp = (v, o) => { const e = el('input', o || {}); e.value = v == null ? '' : v; return e; }, ta = (v, rows) => { const e = el('textarea', { rows: String(rows || 3) }); e.value = v || ''; return e; };
    const on = el('input', { type: 'checkbox' }); on.checked = !!L.on;
    const f = { top: inp(L.top), sub: inp(L.sub), title: inp(L.title), meta: inp(L.meta), credit: inp(L.credit), num: inp(L.num), body: ta(L.body, 14), never: inp(L.never), hold: inp(L.hold), more: inp(L.more), less: inp(L.less), line: inp(L.line, { maxlength: '220' }) };
    const as = el('select', {}, el('option', { value: 'i', text: 'The small i opens the whole label' }), el('option', { value: 'over', text: 'The small i opens it small, over the site' }), el('option', { value: 'card', text: 'The small i opens one sentence, then the whole label (as built)' })); as.value = L.as === 'card' || L.as === 'over' ? L.as : 'i';
    const fold = inp(L.fold || 0, { type: 'number', min: '0', max: '20', step: '1' }), cnt = el('select', {}, ...[['open', 'SHOWN'], ['more', 'Under Read more'], ['off', 'HIDDEN']].map(([v, t]) => el('option', { value: v, text: t }))); cnt.value = L.cnt || 'open';
    const sel = (opts, v) => { const e = el('select', {}, ...opts.map(([x, t]) => el('option', { value: x, text: t }))); e.value = v; return e; }, num = (v, min, max) => inp(v, { type: 'number', min: String(min), max: String(max), step: '1' });
    const at = sel([['top', 'TOP'], ['mid', 'MIDDLE'], ['low', 'BOTTOM']], 'mid'), fo = el('input', { type: 'checkbox' }), fv = inp(80, { type: 'range', min: '0', max: '100', step: '1' }), fvn = el('span', { class: 'hint' });
    const ff = inp(''), fs = sel([['below', 'Under the label'], ['above', 'Above the label']], 'below'), fw = num(100, 30, 100), fm = num('', 1, 1000000), fe = num('', 1, 500), fsay = el('small', { class: 'hint' });
    fv.oninput = () => { fvn.textContent = fv.value; };
    const film = F => { F = F || {}; at.value = L.at === 'top' || L.at === 'low' ? L.at : 'mid'; fo.checked = !!F.on; ff.value = F.file || ''; fs.value = F.side === 'above' ? 'above' : 'below'; fw.value = F.w || 100; fv.value = F.vol == null || F.vol === '' ? 80 : F.vol; fvn.textContent = fv.value; fm.value = F.max || ''; fe.value = F.each || ''; }; film(L.film);
    api('film').then(r => r.json()).then(j => { fsay.textContent = 'Played today: ' + (j.today || 0) + ' · ' + (!j.bucket ? 'no films store yet' : j.found ? 'its file is there' : 'its file is not there'); }).catch(() => {});
    const TO = [['card', 'The back of the first card'], ['islands', 'The list of islands'], ['kit', 'The page on building one'], ['note', 'ETHICS AND AI DISCLOSURE'], ['url', 'An address of its own']];
    const lbox = el('div', { style: 'display:grid;gap:8px' }), cbox = el('div', { style: 'display:grid;gap:8px' });
    const drawL = () => lbox.replaceChildren(...L.links.map((k, i) => { const before = inp(k.b), words = inp(k.t), to = el('select', {}, ...TO.map(([v, t]) => el('option', { value: v, text: t }))), url = inp(k.u, { placeholder: 'https://' }); to.value = k.to || 'url'; url.hidden = to.value !== 'url';
        before.oninput = () => { k.b = before.value; }; words.oninput = () => { k.t = words.value; }; url.oninput = () => { k.u = url.value.trim(); }; to.onchange = () => { k.to = to.value; url.hidden = to.value !== 'url'; };
        return el('div', { class: 'r-ln' }, el('label', {}, 'Words before', before), el('label', {}, 'Linked words', words), el('label', {}, 'Goes to', to), el('label', {}, 'Address', url), el('button', { type: 'button', text: '×', title: 'Remove', onclick: () => { L.links.splice(i, 1); drawL(); } })); }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'ADD A LINK', onclick: () => { L.links.push({ b: '', t: '', to: 'url', u: '' }); drawL(); } })));
    const SRC = [['', 'Typed here'], ['paired', 'Counted live: printers connected'], ['printed', 'Counted live: prints in the last 7 days']];
    const drawC = () => cbox.replaceChildren(...L.counts.map((k, i) => { const now = inp(k.now), goal = inp(k.goal), pre = inp(k.pre, { maxlength: '4' }), words = inp(k.t), src = el('select', {}, ...SRC.map(([v, t]) => el('option', { value: v, text: t }))), url = inp(k.u, { placeholder: 'https://' }); src.value = k.live || ''; now.disabled = !!src.value;
        now.oninput = () => { k.now = now.value.trim(); }; goal.oninput = () => { k.goal = goal.value.trim(); }; pre.oninput = () => { k.pre = pre.value; }; words.oninput = () => { k.t = words.value; }; url.oninput = () => { k.u = url.value.trim(); }; src.onchange = () => { k.live = src.value; now.disabled = !!src.value; };
        return el('div', { class: 'r-ct' }, el('label', {}, 'Symbol', pre), el('label', {}, 'So far', now), el('label', {}, 'Goal', goal), el('label', {}, 'Words', words), el('label', {}, 'Where it comes from', src), el('label', {}, 'A link to the detail', url), el('button', { type: 'button', text: '×', title: 'Remove', onclick: () => { L.counts.splice(i, 1); drawC(); } })); }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'ADD A NUMBER', onclick: () => { L.counts.push({ pre: '', now: '', goal: '', t: '', live: '', u: '' }); drawC(); } })));
    drawL(); drawC();
    const read = () => ({ on: on.checked, top: f.top.value.trim(), sub: f.sub.value.trim(), title: f.title.value.trim(), meta: f.meta.value.trim(), credit: f.credit.value.trim(), num: f.num.value.trim(), body: f.body.value.replace(/\r/g, '').trim(), never: f.never.value.trim(), hold: f.hold.value.trim(), more: f.more.value.trim(), less: f.less.value.trim(), fold: Math.max(0, Math.round(+fold.value) || 0), cnt: cnt.value, at: at.value, as: as.value, line: f.line.value.trim(), film: { on: fo.checked, file: ff.value.trim(), side: fs.value, w: Math.max(30, Math.min(100, +fw.value || 100)), vol: +fv.value, max: Math.max(0, Math.round(+fm.value) || 0), each: Math.max(0, Math.round(+fe.value) || 0) },
      links: L.links.filter(k => (k.t || '').trim()).map(k => ({ b: (k.b || '').trim(), t: k.t.trim(), to: k.to || 'url', u: /^https:\/\//.test(k.u || '') ? k.u : '' })), counts: L.counts.filter(k => (k.t || '').trim()).map(k => ({ pre: k.pre || '', now: k.now || '', goal: k.goal || '', t: k.t.trim(), live: k.live || '', u: /^https:\/\//.test(k.u || '') ? k.u : '' })) });
    const fill = o => { L = o || {}; L.links = Array.isArray(L.links) ? L.links : []; L.counts = Array.isArray(L.counts) ? L.counts : []; on.checked = !!L.on; Object.keys(f).forEach(k => { f[k].value = L[k] || ''; }); fold.value = L.fold || 0; cnt.value = L.cnt || 'open'; as.value = L.as === 'card' || L.as === 'over' ? L.as : 'i'; film(L.film); drawL(); drawC(); };
    const put = async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('label'); };
    const lab = el('section', { class: 'ed' }, el('h3', { text: 'THE LABEL' }), el('small', { class: 'hint', text: 'Opens when a visitor taps the small i on the first card. Write everything it says here.' }),
      el('label', { class: 'check' }, on, 'Show the small i that opens it'),
      el('div', { class: 'two' }, el('label', {}, 'How it opens', as), el('label', {}, 'One sentence on the card (empty: the first sentence below)', f.line)),
      el('div', { class: 'two' }, el('label', {}, 'First line (who)', f.top), el('label', {}, 'Second line (where from)', f.sub)),
      el('div', { class: 'two' }, el('label', {}, 'Title', f.title), el('label', {}, 'Under the title (year, what it is made of)', f.meta)),
      el('div', { class: 'two' }, el('label', {}, 'Small line (credit)', f.credit), el('label', {}, 'Number at its right', f.num)),
      el('label', {}, 'Words (a blank line starts a new paragraph)', f.body),
      el('div', { class: 'two' }, el('label', {}, 'Paragraphs before Read more (0 shows them all)', fold), el('label', {}, 'Progress numbers', cnt)),
      el('div', { class: 'two' }, el('label', {}, 'Words on its Read more button', f.more), el('label', {}, 'Words on the button that closes it', f.less)),
      el('label', {}, 'Links, under the words', lbox), el('label', {}, 'Progress numbers, at the foot', cbox),
      el('div', { class: 'two' }, el('label', {}, 'Words for Never show again', f.never), el('label', {}, 'Words for how to close it (a long press or a double tap)', f.hold)),
      el('label', {}, 'Where it sits on the screen', at),
      more(!!(L.film && L.film.on), 'THE FILM', el('small', { class: 'hint', text: 'Plays beside the label. When a day’s limit is reached, the film is hidden until tomorrow.' }), fsay,
      el('label', { class: 'check' }, fo, 'Show the film'),
      el('div', { class: 'two' }, el('label', {}, 'File name in the films store', ff), el('label', {}, 'Where', fs)),
      el('div', { class: 'two' }, el('label', {}, 'Width, 30 to 100 per cent of the label', fw), el('label', {}, 'Volume ', fvn, fv)),
      el('div', { class: 'two' }, el('label', {}, 'Plays a day, everyone', fm), el('label', {}, 'Plays a day, one visitor', fe))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => put({ label: JSON.stringify(read()) }) }),
        el('button', { type: 'button', text: 'LOAD FROM A FILE', title: 'Fill every box from a label file', onclick: () => { const fi = el('input', { type: 'file', accept: '.json,application/json' }); fi.onchange = async () => { try { fill(JSON.parse(await fi.files[0].text())); } catch (e) { alert('That is not a label file.'); } }; fi.click(); } }),
        el('button', { type: 'button', text: 'SEE IT', onclick: () => window.open('/?label=1', '_blank', 'noopener') })));
    return [...head('Label'), lab, noteCard(st, async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('label'); }), notesCard(st)];
  }
  /* a picture of a place made small enough to keep (a jpeg, 900 across at most); and a data URL as a blob, since this page shows no data: pictures */
  function islePic(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { let k = Math.min(1, 900 / Math.max(im.width, im.height)), q = 0.8, d = ''; const c = document.createElement('canvas'); for (;;) { c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); d = c.toDataURL('image/jpeg', q); if (d.length < 110e3 || k < 0.2) break; k *= 0.82; } URL.revokeObjectURL(u); res(d); }; im.onerror = rej; im.src = u; }); }
  function dataBlob(d) { const m = /^data:([^;]+);base64,(.*)$/.exec(d) || [], b = atob(m[2] || ''), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: m[1] || 'image/jpeg' }); }
  async function home() {
    const st = await (await api('settings')).json();
    const save = async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('home'); };
    const hint = t => el('small', { class: 'hint', text: t });
    const chk = (id, on, t) => el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox', id }); c.checked = on; return c; })(), t);
    /* the cards text, as blocks */
    const blocks = String(st.cards || '').split(/\n(?=\s*#)/).map(b => { const ls = b.split('\n'), m = /^\s*#\s*([a-z0-9-]{1,24})\s*$/i.exec(ls[0] || ''); return m ? { id: m[1].toLowerCase(), ls: ls.slice(1).filter(l => l.trim()) } : null; }).filter(Boolean);
    const rows = []; blocks.forEach(b => { if (!rows.some(r => r.id === b.id)) rows.push(b); });
    HOME_CARDS.forEach(([id]) => { if (!rows.some(r => r.id === id)) rows.push({ id, ls: [] }); });
    rows.forEach(r => { const known = HOME_CARDS.find(c => c[0] === r.id), sz = r.ls.map(l => /^\s*size\s*:\s*(full|small|nine)\s*$/i.exec(l)).filter(Boolean)[0];
      r.name = known ? known[1] : r.id; r.size = sz ? sz[1].toLowerCase() : known ? known[2] : 'full'; r.own = known ? known[2] : 'full'; r.off = !!(known && known[3]); r.hide = r.ls.some(l => /^\s*hide\s*$/i.test(l)) || (r.off && !r.ls.some(l => /^\s*show\s*$/i.test(l))); const jl = r.ls.map(l => /^\s*join\s*:\s*([a-z0-9-]*)\s*$/i.exec(l)).filter(Boolean)[0]; r.join0 = JOIN0[r.id] || ''; r.join = jl ? (/^none$/i.test(jl[1]) ? '' : jl[1].toLowerCase()) : r.join0; const ll = r.ls.map(l => /^\s*logos\s*:\s*(.*)$/i.exec(l)).filter(Boolean)[0]; r.logos = ll ? ll[1].trim() : ''; r.rest = r.ls.filter(l => !/^\s*(hide|show|size\s*:.*|join\s*:.*|logos\s*:.*)\s*$/i.test(l)); });
    const list = el('div', { style: 'display:grid;gap:6px' });
    const draw = () => list.replaceChildren(...rows.map((r, i) => { const sz = el('select', { 'aria-label': 'Size' }, el('option', { value: 'full', text: 'BIG' }), el('option', { value: 'small', text: 'SMALL' }), el('option', { value: 'nine', text: 'NINE' })); sz.value = r.size; sz.onchange = () => { r.size = sz.value; if (r.join) rows.forEach(x => { if (x.join === r.join) x.size = r.size; }); draw(); };
      const jn = el('input', { type: 'text', value: r.join, placeholder: 'set', 'aria-label': 'Set', title: 'Set: cards with the same set name stand at one size', style: 'text-transform:lowercase' }); jn.onchange = () => { r.join = jn.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20); const m = r.join && rows.find(x => x !== r && x.join === r.join); if (m) r.size = m.size; draw(); };
      const lg = el('input', { type: 'text', value: r.logos, placeholder: 'logos', 'aria-label': 'Logos', title: 'Partner logos, bottom right of the card: site paths such as /logos/rmit.png, or mark for novel.global; commas between. Empty: none', style: 'width:100%' }); lg.onchange = () => { r.logos = lg.value.trim(); };
      const on = el('input', { type: 'checkbox' }); on.checked = !r.hide; on.onchange = () => { r.hide = !on.checked; on.closest('.r-cd').classList.toggle('off', r.hide); };
      const mv = d => () => { const j = i + d; if (j < 0 || j >= rows.length) return; rows.splice(j, 0, rows.splice(i, 1)[0]); draw(); };
      return el('div', { class: 'r-cd' + (r.hide ? ' off' : '') },
        el('button', { type: 'button', text: '↑', title: 'Earlier', 'aria-label': 'Earlier', onclick: mv(-1) }), el('button', { type: 'button', text: '↓', title: 'Later', 'aria-label': 'Later', onclick: mv(1) }),
        el('b', { text: r.name }), lg, jn, sz, el('label', { class: 'check' }, on, 'SHOWN')); }));
    draw();
    const text = () => rows.map(r => { const ls = r.rest.slice(); if (r.size !== r.own) ls.push('size: ' + r.size); if (r.join !== r.join0) ls.push('join: ' + (r.join || 'none')); if (r.logos) ls.push('logos: ' + r.logos); if (r.hide && !r.off) ls.push('hide'); if (!r.hide && r.off) ls.push('show'); return '# ' + r.id + (ls.length ? '\n' + ls.join('\n') : ''); }).join('\n');
    list.classList.add('slim'); const setsay = hint('Logos: site paths such as /logos/rmit.png, with commas between. A set name keeps cards at one size, so changing one changes the rest.'); setsay.hidden = true;
    const cardsEd = el('section', { class: 'ed' }, el('h3', { text: 'CARDS' }), hint('Use the arrows to reorder. BIG fills the screen, SMALL shows three, NINE sits in the grid of nine.'), list,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'LOGOS AND SETS', 'aria-expanded': 'false', onclick: e => { const slim = list.classList.toggle('slim'); e.target.setAttribute('aria-expanded', String(!slim)); setsay.hidden = slim; } })), setsay,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ cards: text() }) }),
        el('button', { type: 'button', text: 'BACK TO THE ORIGINAL', onclick: () => { if (confirm('Put every card back as it started? Words typed for the cards go too.')) save({ cards: '' }); } })));
    const look = el('section', { class: 'ed' }, el('h3', { text: 'LOOK' }), hint('How every card looks.'),
      chk('hm-all', !!st.cartridges, 'Make every card small'), hint('On: the big cards show three to a screen too.'),
      chk('hm-one', st.oneIsland !== false, 'Join the two island cards into one'), hint('On: Island sits inside Island Archipelagos. Off: they are two cards.'),
      chk('hm-talk', !!st.smallTalk, 'Message button on small cards'), chk('hm-find', !!st.smallFind, 'Printer button on small cards'), hint('Off: small cards show no buttons.'),
      chk('hm-jel', !!st.jellyStamp, 'Draw the second jellyfish as a stamp'), hint('On: the round dotted one from the print pass.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ cartridges: $('#hm-all').checked, oneIsland: $('#hm-one').checked, smallTalk: $('#hm-talk').checked, smallFind: $('#hm-find').checked, jellyStamp: $('#hm-jel').checked }) })));
    let op = {}; try { op = st.opener ? JSON.parse(st.opener) : {}; } catch (e) { op = {}; }
    const of = (k, ph, rows) => { const t = el('textarea', { rows: rows || 2, placeholder: ph, style: 'width:100%' }); t.value = op[k] || ''; t.dataset.k = k; return t; };
    const ofs = [of('head', 'A new kind of physical internet, built from repurposed waste.'), of('lede', 'Connecting independent publishing stations through a local network powered by open-source technology.', 3),
      of('body', 'Each printer becomes a local point of connection and distribution, enabling people to publish, exchange and share creative ideas in public, professional and community spaces.', 5), of('sign', 'Island Archipelagos', 1), of('bar', 'novel.global provides the operating system, software and blueprints to build your own.', 2)];
    const opener = el('section', { class: 'ed' }, el('h3', { text: 'OPENER' }), hint('The first card on the site.'),
      el('label', {}, 'Headline', ofs[0]), el('label', {}, 'Introduction', ofs[1]), el('label', {}, 'Words', ofs[2]), hint('A blank line starts a new paragraph.'), el('label', {}, 'Signature', ofs[3]), el('label', {}, 'Closing line', ofs[4]),
      hint('Empty: the words shown in grey stay.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const o = {}; ofs.forEach(t => { if (t.value.trim()) o[t.dataset.k] = t.value.trim(); }); save({ opener: JSON.stringify(o) }); } })));
    /* the novel.global business card: what it made, and its partners; one a line */
    let bz = {}; try { bz = st.bizcard ? JSON.parse(st.bizcard) : {}; } catch (e) { bz = {}; }
    const bzl = el('textarea', { rows: 7, style: 'width:100%', placeholder: 'I W.I.S.H.™ framework\nPoP™ Proof of Presence\nIsland Archipelagos OS\nLAN parties\nbluepaper strategy\nsolar thermal printer from e-waste' }), bzp = el('textarea', { rows: 5, style: 'width:100%', placeholder: '/logos/rmit.png\n/logos/inaturalist.png\n/logos/blue4est.png\nRaspberry Pi' });
    bzl.value = (bz.list || []).join('\n'); bzp.value = (bz.partners || []).join('\n');
    const lines = t => t.value.split('\n').map(x => x.trim()).filter(Boolean);
    const bizEd = el('section', { class: 'ed' }, el('h3', { text: 'BUSINESS CARD' }), hint('Shown when someone holds BUSINESS on the playing cards.'), el('label', {}, 'Made by novel.global', bzl), hint('One a line, up to seven.'), el('label', {}, 'Partners', bzp),
      hint('One a line, up to five. Type a name, or a logo’s path such as /logos/rmit.png.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const o = {}; if (lines(bzl).length) o.list = lines(bzl).slice(0, 7); if (lines(bzp).length) o.partners = lines(bzp).slice(0, 5); save({ bizcard: JSON.stringify(o) }); } })));
    /* the SPECIES LIST card's curated list: one name a line, as the guide writes it, or its id */
    const spl = el('textarea', { rows: 8, style: 'width:100%', placeholder: 'Tawny Frogmouth\nSuperb Fairywren\nLaughing Kookaburra\nPowerful Owl' }); spl.value = st.species || '';
    const spEd = el('section', { class: 'ed' }, el('h3', { text: 'SPECIES LIST' }), hint('The species on the SPECIES LIST card.'), el('label', {}, 'The list', spl), hint('One a line, up to twenty. Empty: ten chosen by novel.global.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ species: lines(spl).slice(0, 20).join('\n') }) })));
    /* the showcase of what people make: how much of it shows, and in what groups */
    let sc = {}; try { sc = JSON.parse(st.showcase || '{}') || {}; } catch (e) { sc = {}; }
    const scCap = el('input', { type: 'number', min: 0, max: 5000, step: 9, value: sc.cap || '', placeholder: 'ALL', style: 'width:7em' }), scHero = el('input', { type: 'number', min: 0, max: 6, value: sc.heroes == null ? 3 : sc.heroes, style: 'width:5em' });
    const scSh = el('textarea', { rows: 4, style: 'width:100%', placeholder: 'GAMES\nTOOLS\nPRINTS' }); scSh.value = (sc.shelves || []).join('\n');
    const scEd = el('section', { class: 'ed' }, el('h3', { text: 'SHOWCASE' }), hint('How much of what people make shows, and in what groups.'), el('label', {}, 'How many to show ', scCap), hint('How many made cards show, nine to a page. Empty: all of them.'),
      chk('sc-star', !!sc.star, 'Only the starred ones'), hint('On: only cards you starred show. Search still finds the rest.'),
      el('label', {}, 'Big cards ', scHero), hint('How many big ones stand first.'),
      el('label', {}, 'Groups', scSh), hint('One a line, in order. Put a card in one from INBOX → PIECES.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ showcase: JSON.stringify({ cap: Math.max(0, Math.round(+scCap.value || 0)), star: $('#sc-star').checked, heroes: Math.max(0, Math.min(6, Math.round(+scHero.value))), shelves: lines(scSh).map(v => v.toUpperCase().slice(0, 16)).slice(0, 12) }) }) })));
    return [...head('Home'), opener, bizEd, spEd, scEd, cardsEd, look];
  }

  async function printers() { const r = await api('printers'); const { printers: list } = await r.json(); const st0 = await (await api('settings')).json(), I = jof(st0.isles); BUILD = jof(st0.builds); MESH_ON = !!st0.meshOn;
    /* what is not working first, then by number */
    const worst = { bad: 0, warn: 1, ok: 2, none: 3 }; list.sort((a, b) => worst[isleState(a)[0]] - worst[isleState(b)[0]] || (a.number || 99) - (b.number || 99));
    return [...head("Printers"), pairCard(list), await joinCard(), await classCard(), await codesCard(), await welcomeCard(), buildsCard(), ...list.filter(p => !p.ghost).map(p => printerCard(p, st0, I)), ...(list.some(p => p.ghost) ? [ghostRow(list.filter(p => p.ghost), st0, I)] : [])]; }
  /* ───────── builds: what an island's keeper can change from their home. One choice an island (and one for islands with none of their
     own); CUSTOM opens the parts. A keeper only ever sees what is in theirs, and the site refuses the rest ───────── */
  const BPARTS = [['name', 'Name'], ['pics', 'Pictures'], ['links', 'What it takes'], ['cards', 'Cards'], ['picks', 'Favourites'], ['passes', 'Day passes'], ['use', 'Visit stamps'], ['gap', 'Wait between prints'], ['gang', 'Helpers'], ['joins', 'Links to other islands'], ['home', 'Front page']];
  const BPRE = { full: BPARTS.map(x => x[0]), simple: ['name', 'pics', 'gap', 'passes', 'home'] };
  let BUILD = {};
  const buildList = id => { const v = id ? ((BUILD.isles || {})[id] ?? BUILD.def ?? 'full') : (BUILD.def ?? 'full'); return Array.isArray(v) ? v : (BPRE[v] || BPRE.full); };
  function buildRow(id) {
    const cur = id ? (BUILD.isles || {})[id] : BUILD.def, kind = Array.isArray(cur) ? 'custom' : (cur || (id ? 'same' : 'full'));
    const sel = el('select', { 'aria-label': 'What its keeper can change', 'data-auto': '' }, ...[...(id ? [['same', 'The same as new islands']] : []), ['full', 'Everything'], ['simple', 'Simple: name, pictures, wait, passes and front page'], ['custom', 'Choose each part']].map(([v, t]) => el('option', { value: v, text: t }))); sel.value = kind;
    const say = el('span', { class: 'note' }), parts = el('div', { class: 'bparts', 'data-auto': '', hidden: kind !== 'custom' }, ...BPARTS.map(([k, t]) => { const c = el('input', { type: 'checkbox' }); c.dataset.k = k; c.checked = buildList(id).includes(k); return el('label', { class: 'check' }, c, t); }));
    const put = async () => { const v = sel.value === 'custom' ? [...parts.querySelectorAll('input')].filter(c => c.checked).map(c => c.dataset.k) : sel.value; BUILD.isles = BUILD.isles || {};
      if (id) { if (v === 'same') delete BUILD.isles[id]; else BUILD.isles[id] = v; } else BUILD.def = v; parts.hidden = sel.value !== 'custom';
      say.textContent = '…'; const r = await api('settings', { method: 'POST', body: JSON.stringify({ builds: JSON.stringify(BUILD) }) }).catch(() => null); say.textContent = r && r.ok ? '' : 'Not saved.'; setTimeout(() => { say.textContent = ''; }, 1600); };
    sel.addEventListener('change', () => { if (sel.value === 'custom') { const base = buildList(id); parts.querySelectorAll('input').forEach(c => { c.checked = base.includes(c.dataset.k); }); } put(); });
    parts.addEventListener('change', put);
    return el('div', { class: 'build' }, el('label', { title: id ? 'What this island’s keeper can change from their home. They only ever see what is in it.' : 'For every island with no choice of its own' }, 'The keeper can change', sel), say, parts); }
  function buildsCard() { return el('section', { class: 'printer' }, el('h3', { text: 'BUILDS' }),
    el('small', { class: 'hint', text: 'This first choice is for new islands. Each island can have its own, under ITS KEEPER on its card.' }), buildRow(null)); }
  /* the slip every printer prints once it joins a Wi-Fi: its words, one line each, and the link its code opens. Each printer asks for them
     as it joins, so a change here reaches every printer the next time one joins; with none to be had it prints the last it had */
  /* ETHICS AND AI DISCLOSURE: the private page. Words read only by their own link (the back of the first card links it while novel.global
     says so). Chosen from a file or typed; never in a backup, never listed. Kept with the label, whose links can open it */
  function noteCard(st, save) {
    const hint = t => el('small', { class: 'hint', text: t });
    const nta = el('textarea', { rows: '8', maxlength: '80000', placeholder: 'Plain words. # a heading, ## a smaller one, - a list line, > a quoted line.' }); nta.value = st.note || '';
    const nsl = el('textarea', { rows: '5', maxlength: '700', placeholder: 'A few lines for the slip that carries its code. A blank line starts a new paragraph.' }); nsl.value = st.noteSlip || '';
    const npub = el('input', { type: 'checkbox' }); npub.checked = st.notePub === '1';
    const nurl = () => location.origin + '/note#' + (st.noteKey || ''), nmint = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint32Array(24); crypto.getRandomValues(r); return [...r].map(n => A[n % A.length]).join(''); };
    const note = el('section', { class: 'ed' }, el('h3', { text: 'ETHICS AND AI DISCLOSURE' }), hint('Only people with its link can read this, unless you tick the box below. # makes a heading, - a list.'), nta, el('label', {}, 'Words for its print, beside the code that opens the page', nsl), el('label', { class: 'check' }, npub, 'Link it from the back of the first card, so anyone can read it'),
      st.noteKey && st.note ? el('p', { class: 'hint', text: nurl() }) : hint('Save once to make its link.'),
      el('div', { class: 'acts' },
        el('button', { type: 'button', text: 'LOAD FROM A FILE', onclick: () => { const fi = el('input', { type: 'file', accept: '.txt,.md,text/plain,text/markdown' }); fi.onchange = async () => { if (fi.files[0]) nta.value = (await fi.files[0].text()).slice(0, 80000); }; fi.click(); } }),
        el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ note: nta.value, noteSlip: nsl.value, notePub: npub.checked ? '1' : '', noteKey: st.noteKey || nmint() }) }),
        st.noteKey ? el('button', { type: 'button', text: 'COPY LINK', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(nurl()); } }) : '',
        st.noteKey ? el('button', { type: 'button', text: 'NEW LINK', onclick: () => { if (confirm('A new link. The old one stops working.')) save({ note: nta.value, noteSlip: nsl.value, notePub: npub.checked ? '1' : '', noteKey: nmint() }); } }) : '',
        st.note ? el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: () => { if (confirm('Delete the private page? Its link stops working.')) save({ note: '', noteSlip: '', notePub: '', noteKey: '' }); } }) : ''));
    return note; }
  /* the note each card brings up once, as it is first reached: a blank line between paragraphs; a short first line is its heading */
  function notesCard(st) {
    let N = {}; try { N = JSON.parse(st.notes || '{}') || {}; } catch (e) { N = {}; }
    const on = el('input', { type: 'checkbox' }); on.checked = N.on !== false; const say = el('small', { class: 'hint' });
    const nas = el('select', {}, el('option', { value: 'i', text: 'From the small i on each card (as built)' }), el('option', { value: 'pop', text: 'By themselves, once, as each card is reached' })); nas.value = N.as === 'pop' ? 'pop' : 'i';
    const F = [['radio', 'Direct Action Radio'], ['wish', 'Bluepaper'], ['research', 'Research board'], ['zine', 'Design print'], ['kit', 'Island (make your own)'], ['space', 'Island Archipelagos'], ['utils', 'Everyday cards (weather to cards)'], ['soon', 'Coming cards'], ['dev', 'Your cards']]
      .map(([k, t]) => { const x = el('textarea', { rows: '8' }); x.value = N[k] || ''; const fm = el('input', { placeholder: 'film.mp4', maxlength: '80' }); fm.value = ((N.films || {})[k] || {}).file || ''; return [k, t, x, fm]; });
    const save = async () => { const o = { on: on.checked, as: nas.value, films: {} }; for (const [k, t, x, fm] of F) { o[k] = x.value.replace(/\r/g, '').trim(); const fl = fm.value.trim(); if (fl && !/^\w[\w.-]{0,79}\.(mp4|webm|mov)$/.test(fl)) { say.textContent = t + ': the film has to be a file name ending .mp4, .webm or .mov'; return; } if (fl) o.films[k] = { file: fl, vol: 80 }; } await api('settings', { method: 'POST', body: JSON.stringify({ notes: JSON.stringify(o) }) }); say.textContent = 'Saved.'; };
    return el('section', { class: 'ed' }, el('h3', { text: 'CARD NOTES' }), el('small', { class: 'hint', text: 'A note for each card. Leave one empty for no note. A short first line is its heading.' }),
      el('label', { class: 'check' }, on, 'SHOWN'), el('label', {}, 'How it opens', nas), ...F.map(([, t, x, fm]) => el('div', { style: 'display:grid;gap:10px;margin:0 0 22px' }, el('label', {}, t, x), el('label', {}, 'Film (empty for none)', fm))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: save }), say)); }

  /* CODES: whether a ghost island's set-up makes a code real (OPEN, as built), or only a print does (PRESENCE: proof of presence);
     the codes made real so far, by a print or by a ghost, and wiping them; and the words shown with a code or a key and with the reward */
  async function codesCard() { const st = await (await api('settings')).json(); let n = { print: 0, ghost: 0 }; try { n = await (await api('codes')).json(); } catch (e) { /* none */ }
    let w = {}; try { w = JSON.parse(st.codeNotes || '{}') || {}; } catch (e) { w = {}; }
    const gone = el('small', { class: 'hint' });
    const wipe = async (what, sure) => { if (!confirm(sure)) return; const j = await (await api('makers', { method: 'POST', body: JSON.stringify({ wipe: what }) })).json(); gone.textContent = (j.wiped || 0) + ' WIPED'; setTimeout(() => show('printers'), 900); };
    const ky = el('input', { maxlength: '200', placeholder: 'Opens your island on any phone.' }); ky.value = w.key || '';
    const kp = el('input', { maxlength: '200', placeholder: 'Screenshot or download it.' }); kp.value = w.keep || '';
    const rw = el('textarea', { rows: '4', maxlength: '900', placeholder: 'Your island is on. Your code lets you save, talk and keep passes.' }); rw.value = w.reward || '';
    const pp = el('input', { maxlength: '200', placeholder: 'Print it at a printer to make it real.' }); pp.value = w.pop || '';
    return el('section', { class: 'ed', 'data-split': '' }, el('h3', { text: 'CODES' }),
      el('small', { class: 'hint', text: `A code is three or six characters that stand for a person, with no name or account. A real one can save, talk and use passes. ${n.print || 0} made real by a print, ${n.ghost || 0} by a ghost island.` }),
      pick1('What makes a code real', [['open', 'A print or a ghost island', 'Nobody has to visit a printer.'], ['pop', 'Only a print', 'Someone has to stand at a printer. Codes already real stay real.']], st.access || 'open', async v => { await api('settings', { method: 'POST', body: JSON.stringify({ access: v }) }); show(tab); }, true),
      el('label', {}, 'Characters in a new code or pass', pickList('Characters in a new code or pass', [[3, 'Three'], [6, 'Six']], st.codeLen || 3, async v => { await api('settings', { method: 'POST', body: JSON.stringify({ codeLen: +v }) }); show(tab); })),
      more(false, 'WIPE CODES', el('small', { class: 'hint', text: 'A wiped code has to be made real again. This cannot be undone.' }), el('div', { class: 'acts' },
        el('button', { type: 'button', class: 'no', text: 'WIPE GHOST CODES', onclick: () => wipe('ghost', 'Wipe every code a ghost island made real? Those codes go back to waiting for a print. Printed codes stay.') }),
        el('button', { type: 'button', class: 'no', text: 'WIPE ALL CODES', onclick: () => wipe('all', 'Wipe every code, printed and ghost? Everyone has to print at a printer again to save and talk. This cannot be undone.') }), gone)),
      el('h3', { text: 'CODE WORDS' }), el('small', { class: 'hint', text: 'Shown beside a code or an island’s key. Empty: the words in grey.' }),
      el('label', {}, 'With an island’s key', ky), el('label', {}, 'How to save it', kp), el('label', {}, 'When a ghost island is ready', rw), el('label', {}, 'When only a print makes a code real', pp),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', 'data-save': '', text: 'SAVE', onclick: async () => { const o = {}; [['key', ky], ['keep', kp], ['reward', rw], ['pop', pp]].forEach(([k, e]) => { const v = e.value.trim(); if (v) o[k] = v; });
        await api('settings', { method: 'POST', body: JSON.stringify({ codeNotes: Object.keys(o).length ? JSON.stringify(o) : '' }) }); } }))); }
  async function welcomeCard() {
    let w = {}; try { w = await (await fetch('/api/welcome', { cache: 'no-store' })).json(); } catch (e) { w = {}; }
    const on = el('input', { type: 'checkbox' }); on.checked = w.on !== false;
    const hd = el('input', { maxlength: '42' }); hd.value = w.head || ''; const url = el('input', { placeholder: 'https://' }); url.value = w.url || '';
    const tx = el('textarea', { rows: '14', style: 'font-family:var(--mono);max-width:44ch' }); tx.value = (w.lines || []).join('\n');
    const say = el('small', { class: 'hint' });
    const save = async () => { const u = url.value.trim(); if (u && !/^https:\/\//.test(u)) { say.textContent = 'The link has to start with https://'; return; }
      await api('settings', { method: 'POST', body: JSON.stringify({ welcome: JSON.stringify({ on: on.checked, head: hd.value.trim(), url: u, lines: tx.value.replace(/\r/g, '').split('\n').map(s => s.replace(/\s+$/, '')) }) }) }); say.textContent = 'Saved.'; };
    return el('section', { class: 'ed' }, el('h3', { text: 'THE JOINED SLIP' }), el('small', { class: 'hint', text: 'Prints when a printer joins a Wi-Fi. Plain letters, 42 to a line. A change shows the next time one joins.' }),
      el('label', { class: 'check' }, on, 'Print it'), el('div', { class: 'two' }, el('label', {}, 'Heading', hd), el('label', {}, 'Link (a pop-up or any page)', url)), el('label', {}, 'Words, one line each', tx),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: save }), say)); }

  /* ───────── the portfolio: posts written here, kept as drafts until published; a cover, a category, links ───────── */
  async function coverOf(id, img) { try { const r = await api(`posts/${id}/cover`); img.src = URL.createObjectURL(await r.blob()); } catch (e) { /* none */ } }
  async function posts() {
    const r = await api('posts'); const { posts: list } = await r.json();
    const rows = list.map(x => { const img = x.cover ? el('img', { alt: '' }) : el('span', { class: 'ph' }); if (x.cover) coverOf(x.id, img);
      return el('div', { class: 'post-row' }, img, el('div', {}, el('b', { text: x.title }), el('span', { class: 'note', text: `${{ published: 'Published', deleted: 'Archived' }[x.status] || 'Draft'}${x.cat ? ' · ' + x.cat : ''}${x.day ? ' · ' + x.day : ''}` })),
        el('button', { type: 'button', text: 'EDIT', onclick: () => editor(x.id) })); });
    return [...head('Blog'), el('div', { class: 'acts', style: 'margin:0 0 12px' }, el('button', { type: 'button', class: 'on', text: 'NEW POST', onclick: () => editor(null) }), el('a', { href: 'blog.html', target: '_blank', rel: 'noopener', class: 'note', text: 'OPEN THE BLOG ↗' })),
      ...(rows.length ? rows : [el('p', { class: 'empty', text: 'No posts yet.' })])];
  }
  /* a cover chosen on this device: made smaller and re-encoded here, which also drops its location and camera details */
  const shrink = file => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); let q = 0.82, u = c.toDataURL('image/jpeg', q); while (u.length > 400e3 && q > 0.4) { q -= 0.08; u = c.toDataURL('image/jpeg', q); } while (u.length > 400e3 && c.width > 320) { const t = document.createElement('canvas'); t.width = Math.round(c.width * 0.8); t.height = Math.round(c.height * 0.8); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0); u = c.toDataURL('image/jpeg', 0.7); } URL.revokeObjectURL(im.src); res(u); }; im.onerror = rej; im.src = URL.createObjectURL(file); });
  async function editor(id) {
    const x = id ? (await (await api('posts/' + id)).json()).post : { title: '', summary: '', body: '', cat: '', links: [], day: new Date().toISOString().slice(0, 10), status: 'draft' };
    let cover; const cv = el('img', { class: 'cv', alt: '' }); if (id && x.cover) coverOf(id, cv);
    const f = (n, tag = 'input', attrs = {}) => el(tag, { name: n, ...attrs });
    const title = f('title', 'input', { maxlength: 140, required: true }); title.value = x.title;
    const cat = f('cat', 'input', { maxlength: 40, placeholder: 'One of your topics', list: 'cur-list' }); cat.value = x.cat || '';
    const curs = await curationsOf(); const dl = el('datalist', { id: 'cur-list' }, ...curs.filter(c => c.name).map(c => el('option', { value: c.name })));
    const day = f('day', 'input', { type: 'date' }); day.value = x.day || '';
    const sum = f('summary', 'textarea', { rows: 2, maxlength: 400 }); sum.value = x.summary || '';
    const body = f('body', 'textarea', { class: 'body', maxlength: 40000, placeholder: 'Paragraphs between blank lines. A line starting ## is a heading.' }); body.value = x.body || '';
    const links = f('links', 'textarea', { rows: 3, placeholder: 'https://… one a line' }); links.value = (x.links || []).join('\n');
    const pick = f('cover', 'input', { type: 'file', accept: 'image/*' }); pick.addEventListener('change', async () => { const fl = pick.files[0]; if (!fl) return; cover = await shrink(fl); cv.src = URL.createObjectURL(fl); });
    const note = el('span', { class: 'note' });
    const save = async status => {
      if (!title.value.trim()) { title.focus(); return; }
      note.textContent = 'Saving…';
      let j; try { const r = await api('posts', { method: 'POST', body: JSON.stringify({ id: id || undefined, title: title.value, cat: cat.value, day: day.value, summary: sum.value, body: body.value, links: links.value.split('\n').map(s => s.trim()).filter(Boolean), status, ...(cover ? { cover } : {}) }) }); j = await r.json(); }
      catch (e) { if (e.message !== 'locked') note.textContent = `Not saved: ${e.message === '413' ? 'the cover is too large, try a smaller one' : e.message === '400' ? 'the cover could not be read, try another' : `the site said ${e.message}`}`; return null; }
      id = j.id; if (status !== 'published') { note.textContent = 'Saved as a draft.'; return j; }
      /* published: checked against what everyone is served, so the word on the page is the truth */
      const live = await fetch('/api/posts', { cache: 'no-store' }).then(r => r.json()).then(x => (x.posts || []).some(q => q.slug === j.slug)).catch(() => false);
      note.textContent = live ? `Published. Live at /blog.html#${j.slug}` : 'Saved, but not yet listed for everyone. Press PUBLISH again.'; return j;
    };
    main.replaceChildren(el('h2', { text: x.status === 'published' ? 'A published post' : id ? 'A draft' : 'New post' }), el('form', { class: 'ed', onsubmit: e => e.preventDefault() },
      el('label', {}, 'Title', title), el('div', { class: 'two' }, el('label', {}, 'Topic', cat, dl), el('label', {}, 'Date', day)),
      el('label', {}, 'Summary', sum), el('label', {}, 'Words', body), el('label', {}, 'Links', links),
      el('label', {}, 'Cover', cv, pick),
      el('div', { class: 'acts' },
        x.status === 'published' ? null : el('button', { type: 'button', 'data-save': '', text: 'SAVE DRAFT', onclick: () => save('draft') }),
        el('button', { type: 'button', class: 'on', 'data-save': x.status === 'published' ? '' : null, text: x.status === 'published' ? 'UPDATE' : 'PUBLISH', onclick: async () => { const j = await save('published'); if (j && x.status !== 'published') { const t = note.textContent; await editor(id); const n = main.querySelector('form.ed .note'); if (n) n.textContent = t; } } }),
        x.status === 'published' ? el('button', { type: 'button', text: 'TAKE IT OFF THE BLOG', onclick: async () => { if (!confirm('Take this post off the blog? It stays here as a draft.')) return; if (await save('draft')) await editor(id); } }) : null,
        el('button', { type: 'button', text: 'PREVIEW', onclick: async () => { await save(x.status === 'published' ? 'published' : 'draft'); window.open(`blog.html?preview=${encodeURIComponent(id)}`, '_blank'); } }),
        id ? el('button', { type: 'button', text: 'ARCHIVE', onclick: async () => { if (!confirm('Archive this post? It comes off the blog and stays here.')) return; await api('posts/' + id, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); show('posts'); } }) : null,
        el('button', { type: 'button', text: '‹ ALL POSTS', onclick: () => { if (leaveOk()) show('posts'); } }), note)));
  }

  /* ───────── the overview: what waits, what is on, what happened today and this week ───────── */
  const TRAFFIC = { 'open-aura': 'novel.global opened', 'open-studio': 'studio opened', 'open-portfolio': 'blog opened', begin: 'pieces started', print: 'prints pressed', wall: 'hung on the wall', song: 'songs kept', device: 'devices opened', 'stories:sent': 'pieces sent', stories: 'pieces read', 'places:sent': 'places suggested', places: 'places read', inat: 'wildlife look-ups', osm: 'map look-ups', img: 'photos passed on', posts: 'blog read', receipts: 'print codes opened' };
  /* the overview, as a dashboard: dark glass, thin lines, readouts in brackets, gauges, a two-week trace; it refreshes itself every
     half minute while open, and a snapshot of it can be saved */
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = (tag, a) => { const e = document.createElementNS(svgNS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  function gauge(parts, label) {   // a ring, each part an arc in its own shade; the total in its middle
    const tot = parts.reduce((a, p) => a + (p[0] || 0), 0), g = svg('svg', { viewBox: '0 0 120 120', class: 'gauge' }); let at = -90;
    g.append(svg('circle', { cx: 60, cy: 60, r: 46, fill: 'none', stroke: 'rgba(127,227,211,.12)', 'stroke-width': 8 }));
    parts.forEach(([n, col]) => { if (!n || !tot) return; const a0 = at * Math.PI / 180, a1 = (at + 360 * n / tot - 1.5) * Math.PI / 180, big = n / tot > 0.5 ? 1 : 0;
      g.append(svg('path', { d: `M${60 + 46 * Math.cos(a0)} ${60 + 46 * Math.sin(a0)} A46 46 0 ${big} 1 ${60 + 46 * Math.cos(a1)} ${60 + 46 * Math.sin(a1)}`, fill: 'none', stroke: col, 'stroke-width': 8 })); at += 360 * n / tot; });
    const t = svg('text', { x: 60, y: 58, 'text-anchor': 'middle', class: 'gn' }); t.textContent = String(tot); const l = svg('text', { x: 60, y: 76, 'text-anchor': 'middle', class: 'gl' }); l.textContent = label; g.append(t, l); return g;
  }
  function trace(vals, w = 520, h = 90) {   // the days as a line, newest at the right, each day a tick
    const g = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'trace', preserveAspectRatio: 'none' }), top = Math.max(1, ...vals), n = vals.length;
    for (let i = 0; i <= 4; i++) g.append(svg('line', { x1: 0, x2: w, y1: (h - 8) * i / 4 + 4, y2: (h - 8) * i / 4 + 4, stroke: 'rgba(127,227,211,.08)' }));
    const pts = vals.map((v, i) => [n < 2 ? w / 2 : i * (w - 8) / (n - 1) + 4, h - 4 - (h - 8) * v / top]);
    if (pts.length) { g.append(svg('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: '#7FE3D3', 'stroke-width': 1.5 })); pts.forEach(p => g.append(svg('circle', { cx: p[0], cy: p[1], r: 2, fill: '#7FE3D3' }))); }
    return g;
  }
  let ovT = null, OV_OPEN = !matchMedia('(max-width: 899px)').matches;
  /* the everyday jobs, each one tap from the first page */
  const JOBS = [['courses', 'Change a course week', 'Its question, print and slides'], ['popups', 'Open a pop-up', 'Its link, QR and host'], ['printers', 'Look after a printer', 'Test it, fix it, turn it off'], ['home', 'Arrange the front page', 'Which cards show, and where'],
    ['words', 'Change any words', 'Every line on the site'], ['posts', 'Write a post', 'For the blog'], ['pinetum', 'Check the pinetum', 'Trees met, lists and copies'], ['data', 'Back everything up', 'Two files, kept somewhere else']];
  const S1 = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  /* what is true now, in plain sentences, each a link to where it is changed. A sentence is left out when it could not be read */
  function nowLines(st, prs, o) { const L = [], say = (t, to, bad) => L.push(el('a', { href: '#' + to, class: bad ? 'bad' : '', text: t }));
    const on = prs.filter(p => p.paired && !p.ghost), state = on.map(p => [p, isleState(p)]), bad = state.filter(x => x[1][0] === 'bad'), well = state.filter(x => x[1][0] === 'ok').length;
    if (!on.length) say('No printer is connected.', 'printers', true);
    else { if (st.freePrint !== false) say('Prints go straight out.', 'opening'); else { say(st.passOn ? 'Prints need a day pass, or your approval.' : 'Prints wait for you to approve them.', 'opening'); const free = on.filter(p => goesOut(p, st) === 'straight'); if (free.length && free.length < 3) say(free.map(nameOf).join(' and ') + (free.length > 1 ? ' print' : ' prints') + ' straight away.', 'printers'); }
      if (bad.length > 2) say(bad.length + ' printers are not working.', 'printers', true); else bad.forEach(([p, x]) => say(nameOf(p) + ': ' + x[1].charAt(0).toLowerCase() + x[1].slice(1), 'printers', true));
      if (well) say(well === 1 ? '1 printer is working.' : well + ' printers are working.', 'printers'); }
    say(st.madeShow ? 'Everyone sees every piece you approve.' : 'Most pieces are seen only by their maker and their island.', 'showing');
    const doc = jof(st.pops), live = (Array.isArray(doc.pops) ? doc.pops : []).filter(p => p && p.on); if (live.length === 1) say('The ' + (live[0].name || live[0].id) + ' pop-up is open.', 'popups'); else if (live.length) say(live.length + ' pop-ups are open.', 'popups');
    if (o.use && o.use.level > 0) say(o.use.level > 1 ? 'Messages and new places wait for tomorrow, to stay inside the site’s free daily limit.' : 'Printers ask less often today, to stay inside the site’s free daily limit.', 'overview');
    return el('p', { class: 'now' }, ...L.flatMap((a, i) => (i ? [' ', a] : [a]))); }
  function startCard(o, st, prs) {
    const J = o.jobs || {}, W = [[o.stories.waiting, 'piece', 'to approve', 'waiting', 'hot'], [o.places.waiting, 'place', 'suggested', 'places', 'hot'], [J.held, 'print', 'waiting for approval', 'waiting', 'hot'], [J.failed, 'print', 'failed this week', 'printers', 'bad'], [J.queued, 'print', 'about to go out', 'printers', '']].filter(w => w[0]);
    return el('section', { class: 'start' }, st && prs ? nowLines(st, prs, o) : el('p', { class: 'now', text: 'Some of this could not be read. Reload to try again.' }),
      el('div', { class: 'wants' }, ...(W.length ? W.map(([n, one, t, to, c]) => el('button', { type: 'button', class: c, onclick: () => go(to) }, el('b', { text: String(n) }), el('span', { text: one + (n === 1 ? '' : 's') + ' ' + t }))) : [el('p', { text: 'Nothing is waiting for you.' })])),
      el('div', { class: 'jobs' }, ...JOBS.map(([id, t, d]) => el('button', { type: 'button', 'data-job': id, onclick: () => go(id) }, el('b', { text: t }), el('span', { text: d })))),
      el('div', { class: 'acts sws' }, el('span', { class: 'acts', id: 'quick2' }), el('button', { type: 'button', text: 'HOW DO I… ›', onclick: () => go('guide') }))); }
  async function overview() {
    clearTimeout(ovT);
    const [o, tr, st, prs] = await Promise.all([api('overview').then(r => r.json()), api('traffic').then(r => r.json()).then(j => j.traffic || []), api('settings').then(r => r.json()).catch(() => null), api('printers').then(r => r.json()).then(j => j.printers || []).catch(() => null)]);
    const S = o.stories, Pl = o.places, Po = o.posts, J = o.jobs, fresh = t => t && Date.now() - t < 5 * 60e3;
    const read = (n, label, to, hot) => el('button', { type: 'button', class: 'rd' + (hot && n ? ' hot' : ''), onclick: () => to && go(to) }, el('b', { text: String(n || 0).padStart(3, '0') }), el('span', { text: label }));
    const days = [...new Set(tr.map(r => r.day))].sort().slice(-14), per = (d, re) => tr.filter(r => r.day === d && re.test(r.k)).reduce((a, r) => a + r.n, 0);
    const keys = Object.keys(TRAFFIC).filter(k => o.week[k] || o.today[k]), top = Math.max(1, ...keys.map(k => o.week[k] || 0));
    const hud = el('section', { class: 'hud' },
      el('header', {}, el('b', { text: 'NOVEL.GLOBAL' }), el('span', { text: 'UPDATED ' + new Date(o.at).toLocaleTimeString('en-AU') }),
        el('button', { type: 'button', text: 'DOWNLOAD THESE NUMBERS', onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...o, traffic: tr }, null, 1)], { type: 'application/json' })), download: `novel-global-status-${new Date().toISOString().slice(0, 16).replace(':', '')}.json` }); document.body.append(a); a.click(); a.remove(); } })),
      /* today against Cloudflare's free allowances: calm past 60%, resting past 85% (talk and new places wait for tomorrow; printing goes on) */
      (() => { const U = o.use || { req: 0, w: 0, r2: 0, cap: { req: 1, w: 1, r2: 1 }, level: 0 }, bar = (n, cap, label, txt) => el('div', { class: 'act free' }, el('span', { text: label }), el('i', { class: 'bar', style: `width:${Math.min(100, Math.round(100 * n / cap))}%${n / cap >= 0.85 ? ';background:#E25C40' : n / cap >= 0.6 ? ';background:#F2C14E' : ''}` }), el('b', { text: txt }));
        return el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'FREE DAILY LIMIT · ' + ['PLENTY LEFT', 'PRINTERS ASK LESS OFTEN', 'MESSAGES AND NEW PLACES WAIT FOR TOMORROW'][U.level || 0] }),
          bar(U.req, U.cap.req, 'REQUESTS', `${U.req.toLocaleString()} / ${U.cap.req.toLocaleString()}`), bar(U.w, U.cap.w, 'DATABASE CHANGES', `${U.w.toLocaleString()} / ${U.cap.w.toLocaleString()}`),
          bar(U.r2, U.cap.r2 * 0.8, 'PHOTO STORAGE', `${(U.r2 / 1e9).toFixed(2)} / ${(U.cap.r2 * 0.8 / 1e9).toFixed(0)} GB`)); })(),
      el('div', { class: 'row' },
        el('div', { class: 'cell g' }, gauge([[S.waiting, '#E25C40'], [S.shown, '#7FE3D3'], [S.refused, '#5F6B7A'], [S.deleted, '#2A3542']], 'SENT')),
        el('div', { class: 'cell g' }, gauge([[Pl.waiting, '#E25C40'], [Pl.shown, '#7FE3D3'], [Pl.deleted, '#2A3542']], 'PLACES')),
        el('div', { class: 'cell g' }, gauge([[J.printed, '#7FE3D3'], [(J.queued || 0) + (J.held || 0), '#F2C14E'], [J.failed, '#E25C40']], 'THIS WEEK')),
        el('div', { class: 'cell rds' }, read(S.waiting, 'TO APPROVE', 'waiting', 1), read(Pl.waiting, 'PLACES SUGGESTED', 'places', 1), read((J.queued || 0) + (J.held || 0), 'PRINTS WAITING', 'printers', 1), read(J.failed, 'FAILED THIS WEEK', 'printers', 1), read(Po.published, 'POSTS PUBLISHED', 'posts'), read(S.deleted, 'ARCHIVED', 'deleted'))),
      el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'VISITS · 14 DAYS' }), trace(days.map(d => per(d, /^open-/))), el('div', { class: 'ticks' }, ...days.map(d => el('span', { text: d.slice(8) })))),
      el('div', { class: 'row wide' },
        el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'PRINTERS' }), ...o.printers.map(p => el('div', { class: 'unit' + (fresh(p.seen) ? ' live' : '') }, el('i', { class: 'led' }), el('b', { text: (p.name || p.id).toUpperCase() }),
          el('span', { text: [p.paired ? '' : 'NOT CONNECTED', p.seen ? (fresh(p.seen) ? 'ONLINE' : 'LAST ' + new Date(p.seen).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })) : 'NEVER CONNECTED', p.mesh && st && st.meshOn ? 'RADIO' : '', p.touch ? 'SCREEN' : ''].filter(Boolean).join(' · ') })))),
        el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'ACTIVITY · TODAY / 7 DAYS' }), ...(keys.length ? keys.map(k => el('div', { class: 'act' }, el('span', { text: TRAFFIC[k].toUpperCase() }), el('i', { class: 'bar', style: `width:${Math.round(100 * (o.week[k] || 0) / top)}%` }), el('b', { text: `${o.today[k] || 0} / ${o.week[k] || 0}` }))) : [el('span', { class: 'cap', text: 'Nothing counted yet.' })]))));
    const how = el('details', { class: 'how', open: OV_OPEN }, el('summary', { text: 'HOW IT IS GOING' }), hud); how.addEventListener('toggle', () => { OV_OPEN = how.open; });
    /* read again each minute while it is open and looked at */
    ovT = setTimeout(function again() { if (tab !== 'overview') return; if (document.hidden) { ovT = setTimeout(again, 60000); return; } show('overview'); }, 60000);
    return [startCard(o, st, prs), how];
  }


  /* ───────── settings: how the devices are earned, the aura's motion, the phreak, the twelve curations, and going back to base ───────── */
  async function curationsOf() { try { const st = await (await api('settings')).json(); const c = st.curations ? JSON.parse(st.curations) : []; return Array.from({ length: 12 }, (_, i) => c[i] || { name: '', about: '' }); } catch (e) { return Array.from({ length: 12 }, () => ({ name: '', about: '' })); } }
  async function site() {
    const st = await (await api('settings')).json(); let g = {}; try { g = st.gates ? JSON.parse(st.gates) : {}; } catch (e) { g = {}; }
    const save = async (o, own) => { await api('settings', { own, method: 'POST', body: JSON.stringify(o) }); show(tab); };
    /* each setting says, in plain words, what it changes, what to type, and what a visitor then sees */
    const hint = t => el('small', { class: 'hint', text: t });
    /* the devices, like a game: earned one a poster (as set), all open, or all closed */
    /* seven devices, each earned on its own: 0 is open from the start */
    const mode = el('select', {}, ...[['earn', 'One by one, after a number of posters'], ['open', 'All open from the start'], ['closed', 'Closed, except those set to 0']].map(([v, t]) => el('option', { value: v, text: t }))); mode.value = g.mode || 'earn';
    const DEVS7 = [['music', 'Music (the sound button)', 0, 'The round sound key, top right of the first screen. Plays the music and the desk.'], ['intention', 'Intention and W.I.S.H.', 0, 'Writing what was noticed and the four W.I.S.H. lines.'],
      ['print', 'Art and print', 0, 'Making the poster (stickers, photos, pixel art) and printing it.'], ['radio', 'Radio', 1, 'The full radio in the studio: layers, moods, the map.'], ['wish', 'Research board', 2, 'The studio board for gathering species, notes and places.'],
      ['design', 'Design', 3, 'The studio print shop: full poster design.'], ['desk', 'Four-track desk', 4, 'The four-layer sound desk.']];
    const old = Array.isArray(g.at) ? { radio: g.at[0], wish: g.at[1], design: g.at[2] } : (g.at || {});
    const at = DEVS7.map(([k, , d]) => { const n = el('input', { type: 'number', min: 0, max: 50, step: 1 }); n.value = String(old[k] != null ? old[k] : d); n.dataset.k = k; return n; });
    const gates = el('section', { class: 'ed' }, el('h3', { text: 'DEVICES' }),
      hint('The site opens in steps as people use it. A number also opens that part after so many posters. 0 opens it from the start.'),
      el('label', {}, 'How they open', mode), hint('The numbers count only in the first choice.'),
      el('div', { class: 'three' }, ...DEVS7.map(([, t, , d], i) => el('label', {}, t, at[i], hint(d)))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ gates: JSON.stringify({ mode: mode.value, at: Object.fromEntries(at.map(n => [n.dataset.k, Math.max(0, Math.min(50, Math.round(+n.value || 0)))])) }) }) })));
    /* motion: calm, as built, or chaos; and the phreak, base64 drifting under the stars */
    const fx = el('select', {}, ...[['calm', 'Calm: slower, with fewer stars'], ['base', 'As built'], ['chaos', 'Chaos: faster, more of them, restless']].map(([v, t]) => el('option', { value: v, text: t }))); fx.value = st.fx || 'base';
    const motion = el('section', { class: 'ed' }, el('h3', { text: 'MOTION AND PHREAK' }), hint('How much moves on the site. Anyone whose device asks for less motion always gets stillness.'),
      el('label', {}, 'How the site moves', fx), 
      el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox' }); c.checked = !!st.phreak; c.id = 'phreak'; return c; })(), 'Faint lines of code behind the stars (PHREAK)'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ fx: fx.value, phreak: $('#phreak').checked }) })));
    /* the twelve curations of the portfolio */
    const curs = await curationsOf(); const rows = curs.map((c, i) => { const n = el('input', { type: 'text', maxlength: 40, placeholder: `Topic ${i + 1}` }), a = el('input', { type: 'text', maxlength: 200, placeholder: 'A line about it (optional)' }); n.value = c.name || ''; a.value = c.about || ''; return [n, a]; });
    const cur = el('section', { class: 'ed' }, el('h3', { text: 'BLOG · THE TWELVE CURATIONS' }), hint('Each name is a tab on the blog. Clear a name to hide its tab. Its posts stay.'),
      ...rows.map(([n, a], i) => el('div', { class: 'two' }, el('label', {}, 'Topic ' + (i + 1), n), el('label', {}, 'About it', a))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ curations: JSON.stringify(rows.map(([n, a]) => ({ name: n.value.trim(), about: a.value.trim() }))) }) })));
    /* back to base: archived (so it can come back), never the printers, their tokens or the password */
    const R = ['stories', 'example', 'places', 'posts', 'words', 'settings', 'traffic', 'fresh'], RL = { stories: 'Every piece people sent, to the archive', example: 'The example board, back to the original', places: 'Every place added or suggested, to the archive', posts: 'Every published post, back to a draft', words: 'The W.I.S.H. words, the first board and the cities. EVERY LINE stays as you have it', settings: 'Nine settings: wildlife on the map, editing the example, code behind the stars, pieces sent with no printer, what opens when, movement, the first screen and booth, the notice, and the acknowledgement of Country', traffic: 'The visitor counts, from zero',
      fresh: 'DELETE EVERYONE, AND EVERYTHING THEY MADE, FOR GOOD. Every code, piece, message, tape, print and pass, and every island that joined. Printers, pop-ups, cards, posts, places, words and settings stay. Back up first, under KEEP → BACKUP' };
    const boxes = R.map(k => { const c = el('input', { type: 'checkbox' }); c.dataset.k = k; return el('label', { class: 'check' + (k === 'fresh' ? ' end' : '') }, c, RL[k]); });
    const reset = el('section', { class: 'ed', 'data-split': '' }, el('h3', { text: 'BACK TO THE BASE VERSION' }), hint('Tick what to put back, press the button, then type RESET. Printers and the password are never touched.'), ...boxes,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'RESET WHAT IS TICKED', onclick: async () => { const o = {}; boxes.forEach(b => { const c = b.querySelector('input'); if (c.checked) o[c.dataset.k] = true; }); if (!Object.keys(o).length) return; if (prompt('Type RESET to put what is ticked back to the original.') !== 'RESET') return;
        let r = null, j = {}; try { r = await api('reset', { method: 'POST', body: JSON.stringify(o) }); j = await r.json().catch(() => ({})); } catch (e) { r = null; }
        if (!r || !r.ok) { alert('The reset did not go through' + (r ? ' (' + r.status + ')' : '') + '. Nothing was changed. Try again, or send this to whoever helps with the site.'); return; }
        alert('Done.' + (o.fresh ? ' A fresh start: every maker, code, print and pass is gone' + (j.files ? ', with ' + j.files + ' stored files' : '') + '. Phones clear themselves on their next visit.' : '')); show('overview'); badges(); } })),
      el('h3', { text: 'DRAFTS IN THIS BROWSER' }), hint('Clears unfinished work in this browser. Finished posters, boards and your code stay.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'CLEAR DRAFTS', onclick: async () => { if (!confirm('Clear the drafts in this browser? Finished posters stay.')) return;
        ['da.wish.v1', 'da.done.v1', 'da.figs.v1', 'da.aura.songs', 'da.base.song', 'da.base.songs', 'da.loops.v1', 'da.mixes.v1', 'da.tapes.v1'].forEach(k => localStorage.removeItem(k));
        const idb = (name, v, fn) => new Promise(r => { try { const q = indexedDB.open(name, v); q.onupgradeneeded = () => { try { q.transaction.abort(); } catch (e) { /* new */ } r(); }; q.onerror = q.onblocked = () => r(); q.onsuccess = () => { const d = q.result; try { fn(d, r); } catch (e) { d.close(); r(); } }; } catch (e) { r(); } });
        await idb('novelglobal', 2, (d, r) => { if (!d.objectStoreNames.contains('piece')) { d.close(); return r(); } const t = d.transaction('piece', 'readwrite'); t.objectStore('piece').clear(); t.oncomplete = t.onerror = () => { d.close(); r(); }; });
        await idb('novelglobal-kept', 1, (d, r) => { if (!d.objectStoreNames.contains('kv')) { d.close(); return r(); } const t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv'), c = s.openCursor(); c.onsuccess = () => { const k = c.result; if (k) { if (/^rec:/.test(k.key)) k.delete(); k.continue(); } }; t.oncomplete = t.onerror = () => { d.close(); r(); }; });
        alert('Drafts cleared. Finished posters stay.'); } })),
      el('h3', { text: 'THIS BROWSER' }), hint('Clears everything made in this browser, finished posters too. Use it to see the site as a newcomer.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'CLEAR THIS BROWSER', onclick: async () => { if (!confirm('Clear everything made in this browser on novel.global?')) return; Object.keys(localStorage).filter(k => /^da\./.test(k)).forEach(k => localStorage.removeItem(k)); await new Promise(r => { try { const q = indexedDB.deleteDatabase('novelglobal'); q.onsuccess = q.onerror = q.onblocked = r; } catch (e) { r(); } }); alert('Cleared. novel.global opens as new in this browser.'); } })));
    /* the start and the booth: the discs' words, the checklist, how a print starts, the booth's timing */
    let so = {}; try { so = st.start ? JSON.parse(st.start) : {}; } catch (e) { so = {}; }
    const chk = (id, on, t) => el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox', id }); c.checked = on; return c; })(), t);
    const pn = el('select', {}, ...[['paper', 'As the paper: blue prints dark, white prints light'], ['day', 'Always light: black on white'], ['night', 'Always dark: white on black']].map(([v, t]) => el('option', { value: v, text: t }))); pn.value = so.printNight || 'paper';
    const tq = el('select', {}, ...[['booth', 'The photo booth'], ['home', 'The front page']].map(([v, t]) => el('option', { value: v, text: t }))); tq.value = so.touchTo === 'home' ? 'home' : 'booth';
    const num = (v, mn, mx, stp) => { const n = el('input', { type: 'number', min: mn, max: mx, step: stp }); n.value = String(v); return n; };
    const bh = num(so.boothHome != null ? so.boothHome : 15, 1, 60, 0.5), bg = num(so.boothGap != null ? so.boothGap : 10, 0, 240, 1), bl = el('input', { type: 'text', maxlength: 160, placeholder: 'Empty: a new El Niño fact each day' }); bl.value = so.boothLine || '';
    const start = el('section', { class: 'ed' }, el('h3', { text: 'START AND BOOTH' }), hint('What the first screen shows, how a poster first prints, and the photo booth.'),
      chk('so-words', so.discWords !== false, 'Label the three round buttons, once'),
      chk('so-check', so.checklist === true, 'Show a checklist of what to try'),
      el('label', {}, 'The touch screen’s QR opens', tq),
      el('label', {}, 'A poster first prints', pn), hint('Visitors can switch it with the moon button before they print.'),
      el('div', { class: 'three' }, el('label', {}, 'Booth: seconds before it closes', bh, hint('How long “your code is on the paper” stays. 15 as built.')),
        el('label', {}, 'Booth: minutes between prints from one phone', bg, hint('0 means no wait. 10 as built. Saving still works.'))),
      el('label', {}, 'Booth: the line under the photo', bl), hint('Your words print under every photo. A dash (-) prints no line.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ start: JSON.stringify({ boothLine: bl.value.trim(), touchTo: tq.value, discWords: $('#so-words').checked, checklist: $('#so-check').checked, printNight: pn.value, boothHome: Math.max(1, Math.min(60, +bh.value || 15)), boothGap: Math.max(0, Math.min(240, Math.round(+bg.value || 0))) }) }) })));
    /* print quality: one of five sets, and any of its tweaks turned apart (each OFF goes back to the set's own) */
    const PQS = THERMAL.SETS;
    let pqo = {}; try { pqo = st.printq ? JSON.parse(st.printq) : {}; } catch (e) { pqo = {}; }
    const pqp = el('select', {}, ...[['soft', 'Soft: light and gentle (as built)'], ['crisp', 'Crisp: sharper, darker mid-tones'], ['bold', 'Bold: full blacks, thicker words'], ['screen', 'Screen: an even dot pattern'], ['graphic', 'Graphic: black or white, no greys']].map(([v, t]) => el('option', { value: v, text: t }))); pqp.value = PQS[pqo.preset] ? pqo.preset : 'crisp';
    const PQT = [['clip', 'Push to pure black and white (%)', 0, 10, 0.5, 'Higher is punchier, with less grey.'], ['gamma', 'Mid-tones (higher is darker)', 0.3, 1.6, 0.02, 'Higher makes faces and skies darker.'], ['contrast', 'Contrast (0 to 1)', 0, 1, 0.05, 'Darks get darker and lights lighter.'], ['local', 'Fine detail (0 to 1)', 0, 1, 0.05, 'Lifts detail in faces, fur and skies. 0.2 to 0.4 suits most.'], ['sharpen', 'Sharpen (0 to 2.5)', 0, 2.5, 0.1, 'Makes edges clearer. Too high looks harsh.'], ['lineCut', 'How easily faint words print (120 to 250)', 120, 250, 1, 'Higher keeps fainter words and lines.'], ['bolden', 'Thicker words (0 to 2 dots)', 0, 2, 1, 'Helps small words.'], ['minText', 'Smallest words on a photo-booth print (dots)', 10, 28, 1, '18 reads easily.'], ['speed', 'Print speed (0 leaves it, 1 slowest, 13 fastest)', 0, 13, 1, 'Slower prints darker.'], ['parts', 'Print-head sections (0 leaves it, or 1, 2, 4)', 0, 4, 1, 'Leave at 0. Use 2 or 4 only if prints fade across the line.']];
    const pqRows = PQT.map(([k, t, mn, mx, stp, h]) => { const on = el('input', { type: 'checkbox' }), n = el('input', { type: 'number', min: mn, max: mx, step: stp }); on.checked = pqo[k] != null; n.value = String(pqo[k] != null ? pqo[k] : PQS[pqp.value][k]); n.disabled = !on.checked; on.addEventListener('change', () => { n.disabled = !on.checked; if (!on.checked) n.value = String(PQS[pqp.value][k]); }); return { k, on, n, row: el('div', { class: 'two' }, el('label', { class: 'check' }, on, t), el('label', {}, '', n), hint(h)) }; });
    const pqd = el('select', {}, ...[['', 'GREY 16 · ORDER 2 (DEFAULT)'], ['auto', 'DOTS CHOSEN FOR EACH PHOTOGRAPH'], ...THERMAL.QUALITY.filter(q => q.id !== 'grey').map(q => [q.id, `${q.name}`]), ['floyd', 'FLOYD-STEINBERG: FULLER DARKS'], ['bayer', 'BAYER: EVEN SCREEN'], ['none', 'NONE: BLACK OR WHITE']].map(([v, t]) => el('option', { value: v, text: t }))); pqd.value = pqo.dither === 'grey' ? '' : ({ blue: 'fs', model: 'fs' })[pqo.dither] || pqo.dither || '';
    const pqg = el('select', {}, el('option', { value: 'b', text: 'ORDER 2 (DEFAULT)' }), el('option', { value: 'a', text: 'ORDER 1' })); pqg.value = pqo.order === 'a' ? 'a' : 'b';
    pqp.addEventListener('change', () => pqRows.forEach(r => { if (!r.on.checked) r.n.value = String(PQS[pqp.value][r.k]); }));
    /* the curve: three patches read off the calibration strip, printed on the printer itself (thermal.js draws it and lays out its dots) */
    const calOn = el('input', { type: 'checkbox' }); calOn.checked = !!pqo.cal; const K0 = THERMAL.cal(pqo.cal || THERMAL.CAL);
    const cals = [['b', 'Last solid black patch'], ['m', 'Halfway patch'], ['w', 'First bare paper patch']].map(([k, t]) => { const n = el('input', { type: 'number', min: 0, max: 10, step: 0.5 }); n.value = String(K0[k]); return { k, n, row: el('label', {}, t, n) }; });
    const calOf = () => THERMAL.cal({ b: +cals[0].n.value, m: +cals[1].n.value, w: +cals[2].n.value });
    let prs = []; try { prs = (await (await api('printers')).json()).printers || []; } catch (e) { prs = []; }
    const pps = el('select', { 'aria-label': 'Printer for the strip' }, ...prs.map(p => el('option', { value: p.id, text: `${(p.name || p.id).toUpperCase()} · ${p.paper} MM${p.paired ? '' : ' · not connected'}` })));
    const stripOf = () => { const p = prs.find(q => q.id === pps.value) || { paper: '80' }, P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, op = THERMAL.opts(THERMAL.settle(pqForm()));
      return { c: THERMAL.strip({ dots: P2.dots, cal: calOf(), dither: pqd.value || PQS[pqp.value].dither, speed: op.speed }), o: op }; };
    const stripBox = el('div', { class: 'big' }), stripSay = el('p', { class: 'note' });
    /* the photo test: the test photograph (or one of the owner's own), laid the five ways on one slip, seen here or printed */
    const pps2 = el('select', { 'aria-label': 'Printer for the photo test' }, ...prs.map(p => el('option', { value: p.id, text: `${(p.name || p.id).toUpperCase()} · ${p.paper} MM${p.paired ? '' : ' · not connected'}` })));
    /* the same choice of printer beside each test, kept in step */
    const twin = () => { const c = pps2.cloneNode(true); c.value = pps2.value; c.dataset.auto = ''; c.addEventListener('change', () => { pps2.value = c.value; }); pps2.addEventListener('change', () => { c.value = pps2.value; }); return c; }; pps2.dataset.auto = '';
    let testImg = null;
    const ownPick = el('button', { type: 'button', text: 'USE MY OWN PHOTO', title: 'Use one of your photographs instead of the dog', onclick: () => { const fi = el('input', { type: 'file', accept: 'image/*' }); fi.onchange = () => { if (!fi.files[0]) return; const im = new Image(); im.onload = () => { testImg = im; toneSay.textContent = 'Your photo is ready. Press SEE or PRINT.'; }; im.src = URL.createObjectURL(fi.files[0]); }; fi.click(); } });
    const testPic = () => testImg ? Promise.resolve(testImg) : new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = '/cards/found-dog.jpg'; });
    /* what SAVE stores, from the page as it is now */
    let toneNow = ['light', 'dark'].includes(pqo.tone) ? pqo.tone : 'normal';
    const pqForm = () => { const o = { preset: pqp.value }; if (toneNow !== 'normal') o.tone = toneNow; if (pqd.value) o.dither = pqd.value; if (pqg.value === 'a') o.order = 'a'; pqRows.forEach(r => { if (r.on.checked && r.n.value !== '') o[r.k] = +r.n.value; }); if (calOn.checked) o.cal = calOf(); return o; };
    let savedQ = JSON.stringify(pqo);
    /* TUNE: the settings as saved (read fresh, so the slip proves the save), clear steps either side of each, three speeds */
    /* the test log: every test printed from here numbered (TEST n at the top of the paper) and kept with its settings, what each letter was,
       and a small picture of it, so any slip in the hand can be matched to how it was made */
    const nextTest = async () => { try { return +(await (await api('tests')).json()).next || 0; } catch (e) { return 0; } };
    const sendTest = (pid, kind, n, t, c, bytes) => api('printers/' + pid, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: bytes, note: JSON.stringify({ n, kind, said: t.said || [], keys: t.keys || [], photo: kind === 'TEXT TEST' || kind === 'STRIP' ? '' : testImg ? 'USE MY OWN PHOTO' : 'THE DOG', pic: THERMAL.thumb(c, 160) }) }) }).catch(() => null);
    const logBox = el('div', {}), logDraw = async () => { let j = {}; try { j = await (await api('tests')).json(); } catch (e) { j = {}; } const L = j.tests || [];
      logBox.replaceChildren(...(L.length ? L.map(x => { let o = {}; try { o = JSON.parse(x.note || '{}') || {}; } catch (e) { o = {}; }
        return el('details', {}, el('summary', { text: `Test ${o.n || '?'} · ${String(o.kind || 'print').toLowerCase()} · ${x.status || ''} · ${when(x.done || x.created)} · ${x.name || x.printer || ''}` }),
          ...(o.said || []).concat(o.keys || []).map(t => el('p', { class: 'mono', text: String(t) })), o.photo ? el('p', { class: 'note', text: 'PHOTO: ' + o.photo }) : '', thumbCanvas(o.pic) || ''); }) : [el('p', { class: 'note', text: 'No tests printed in the last week.' })])); };
    /* the tone test: the photograph (or one of the owner's own) as the site prints it now, light, normal and dark, each with its sixteen steps */
    const toneSay = el('p', { class: 'note' }), toneBox = el('div', { class: 'big' });
    const toneDo = async (go, only) => { const p = prs.find(q => q.id === pps2.value) || { paper: '80' }, P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, base = pqForm();
      toneSay.textContent = 'Drawing it…'; await new Promise(r => setTimeout(r, 30));
      const n = go && pps2.value ? await nextTest() : 0; let t; try { t = THERMAL.toneTest(await testPic(), { dots: P2.dots, base, n, only }); } catch (e) { toneSay.textContent = 'The photo did not load.'; return; }
      toneBox.replaceChildren(t.c); t.c.style.maxWidth = '100%'; if (!go) { toneSay.textContent = 'As it will print, dot for dot.'; return; } if (!pps2.value) { toneSay.textContent = 'No printer chosen.'; return; }
      toneSay.textContent = 'Sending…'; const r = await sendTest(pps2.value, only ? 'TONE ' + only.toUpperCase() : 'TONE TEST', n, t, t.c, THERMAL.raster(t.c, Object.assign(THERMAL.opts(THERMAL.settle(base)), { grey: true }))); logDraw();
      toneSay.textContent = r && r.ok ? 'Test ' + n + ' is sent. It prints the next time the printer asks.' : 'Not sent. Is the printer connected?'; };
    const toneBtns = ['light', 'normal', 'dark'].map(t => el('button', { type: 'button', class: t === toneNow ? 'on' : '', 'data-tone': t, text: t.toUpperCase(), onclick: async () => {
      toneNow = t; toneBtns.forEach(b => b.classList.toggle('on', b.dataset.tone === t)); let q0 = {}; try { const st0 = await (await api('settings')).json(); q0 = st0.printq ? JSON.parse(st0.printq) : {}; } catch (e) { q0 = {}; }
      if (t === 'normal') delete q0.tone; else q0.tone = t; await save({ printq: JSON.stringify(q0) }, true); savedQ = JSON.stringify(q0); toneDo(false); } }));
    /* the text test: the site's words four ways and the printer's own letters under them */
    const textSay = el('p', { class: 'note' }), textBox = el('div', { class: 'big' });
    const textDo = async go => { const p = prs.find(q => q.id === pps2.value) || { paper: '80' }, P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, op = THERMAL.opts(THERMAL.settle(pqForm())), n = go && pps2.value ? await nextTest() : 0, t = THERMAL.textTest({ dots: P2.dots, speed: op.speed, n });
      textBox.replaceChildren(t.c); t.c.style.maxWidth = '100%'; if (!go) { textSay.textContent = 'As it will print, dot for dot. E to H, the printer’s own letters, come under it.'; return; } if (!pps2.value) { textSay.textContent = 'No printer chosen.'; return; }
      textSay.textContent = 'Sending…'; const r = await sendTest(pps2.value, 'TEXT TEST', n, t, t.c, THERMAL.raster(t.c, Object.assign({}, op, { after: t.after }))); logDraw();
      textSay.textContent = r && r.ok ? 'Test ' + n + ' is sent. It prints the next time the printer asks.' : 'Not sent. Is the printer connected?'; };
    /* the darkness kept inside the printer (its switches' job, done from here): a lasting change, so asked first */
    const dk = el('select', { 'aria-label': 'Printer darkness', 'data-auto': '' }, el('option', { value: 'dip', text: 'Leave it to the printer’s own switches (as built)' }), ...[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map(v => el('option', { value: String(v), text: v ? (v > 0 ? '+' + v + ' DARKER' : v + ' LIGHTER') : '0 STANDARD' }))), dkSay = el('p', { class: 'note' });
    const dkDo = async () => { if (!pps2.value) { dkSay.textContent = 'No printer chosen.'; return; } const nm = (pps2.selectedOptions[0] || {}).textContent || pps2.value, said = dk.selectedOptions[0].textContent;
      if (!confirm(`Set ${nm} to ${said}? It stays until you change it again. The printer restarts.`)) return;
      dkSay.textContent = 'Sending…'; const r = await api('printers/' + pps2.value, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: THERMAL.darkness(dk.value === 'dip' ? 'dip' : +dk.value) }) }).catch(() => null);
      dkSay.textContent = r && r.ok ? 'Sent. The printer restarts once it has it. Then print a test again.' : 'Not sent. Is the printer connected?'; };
    const printq = el('section', { class: 'ed' }, el('h3', { text: 'PRINT QUALITY' }),
      el('label', {}, 'Starting point', pqp), hint('Changes how words and lines print. To darken photos, use DARKER OR LIGHTER above.'),
      el('label', {}, 'How photos print', pqd), hint('Leave this on GREY 16. The others are here to compare. Words never print grey.'),
      el('label', {}, 'Order of the greys', pqg), hint('Change this only if greys print out of order.'),
      more(pqRows.some(r => r.on.checked), 'FINE ADJUSTMENTS', ...pqRows.map(r => r.row)),
      more(!!pqo.cal, 'MATCH THE GREYS TO THIS PRINTER', hint('Print the strip and look at its top row, from 0 (black) to 10 (bare paper). Type the last solid black patch, the halfway grey and the first bare paper, tick the box and save. Then print it again to check.'),
      el('div', { class: 'acts' }, pps, el('button', { type: 'button', text: 'SEE THE STRIP', onclick: () => { stripBox.replaceChildren(stripOf().c); } }),
        el('button', { type: 'button', text: 'PRINT THE STRIP', onclick: async () => { if (!pps.value) return; const s0 = stripOf(); stripBox.replaceChildren(s0.c); stripSay.textContent = 'Sending…';
          const r = await api('printers/' + pps.value, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: THERMAL.raster(s0.c, s0.o) }) }).catch(() => null); stripSay.textContent = r && r.ok ? 'Sent. It prints the next time the printer asks.' : 'Not sent. Is the printer connected?'; } })),
      stripSay, stripBox,
      el('label', { class: 'check' }, calOn, 'Use these three numbers'), el('div', { class: 'three' }, ...cals.map(c => c.row))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { const o = pqForm(), t = (await readNow('printq')).tone; if (t) o.tone = t; else delete o.tone; savedQ = JSON.stringify(o); save({ printq: savedQ }, true); } }))),
    tuneSec = el('section', { class: 'ed', 'data-split': '' }, el('h3', { text: 'TONE' }),
      hint('Changes every print straight away.'),
      el('div', { class: 'acts' }, ...toneBtns),
      hint('To compare on paper, choose a printer and print all three.'),
      el('div', { class: 'acts' }, pps2, ownPick, el('button', { type: 'button', text: 'SEE TONE TEST', onclick: () => toneDo(false) }), el('button', { type: 'button', text: 'PRINT TONE TEST', onclick: () => toneDo(true) })),
      el('div', { class: 'acts' }, ...['light', 'normal', 'dark'].map(t => el('button', { type: 'button', text: 'PRINT ' + t.toUpperCase(), onclick: () => toneDo(true, t) }))),
      toneSay, toneBox,
      el('h3', { text: 'TEXT TEST' }),
      hint('Print it and choose the letter that reads best. Copy its numbers into FINE ADJUSTMENTS under PRINT QUALITY below, and save there.'),
      el('div', { class: 'acts' }, twin(), el('button', { type: 'button', text: 'SEE TEXT TEST', onclick: () => textDo(false) }), el('button', { type: 'button', text: 'PRINT TEXT TEST', onclick: () => textDo(true) })),
      textSay, textBox,
      el('h3', { text: 'PRINTER DARKNESS' }),
      hint('Changes the printer itself, and stays when it is off. Try a slower print speed first (PRINT QUALITY, FINE ADJUSTMENTS).'),
      el('div', { class: 'acts' }, twin(), dk, el('button', { type: 'button', text: 'SET IN THE PRINTER', onclick: dkDo })),
      dkSay,
      el('h3', { text: 'TEST LOG' }),
      hint('Tests from the last week, newest first. Each has its number at the top of the paper.'),
      logBox); late(logBox, logDraw);
    /* styles: the house's, and artists' mod packs added here; each style shown to visitors or not. A pack is one JSON file (a style alone,
       or { name, by, styles }), its fonts and pictures inside it; thermal.js checks every field before it is kept */
    let sty = { packs: [] }; try { sty = st.styles ? JSON.parse(st.styles) : { packs: [] }; } catch (e) { sty = { packs: [] }; } sty.packs = (sty.packs || []).filter(p => THERMAL.pack(p));
    const styList = el('div', {}), styIn = el('textarea', { rows: 5, placeholder: 'Paste a style pack here, or choose its file below' }), styFile = el('input', { type: 'file', accept: '.json,application/json' }), stySay = el('p', { class: 'note' });
    const styDraw = () => styList.replaceChildren(
      el('p', { class: 'note', text: 'Built in, and always offered: ' + THERMAL.HOUSE.map(h => h.name).join(' · ') + '.' }),
      ...sty.packs.map((p, i) => { const pk = THERMAL.pack(p), off = p.off || [];
        return el('div', { class: 'printer' }, el('h3', { text: `${pk.name}${pk.by ? ' · ' + pk.by.toUpperCase() : ''}` }),
          ...pk.styles.map(s2 => { const c = el('input', { type: 'checkbox' }); c.checked = off.indexOf(s2.id) < 0; c.addEventListener('change', () => { p.off = (p.off || []).filter(x => x !== s2.id).concat(c.checked ? [] : [s2.id]); });
            return el('label', { class: 'check' }, c, `${s2.name} · ${s2.fonts.body.split(':')[0].toUpperCase()} · ${(s2.photo.dither || 'AS THE SET').toUpperCase()} · FRAME ${s2.frame.toUpperCase()}${s2.colours ? ' · ' + s2.colours.paper + ' / ' + s2.colours.ink : ''}`); }),
          el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'REMOVE THIS PACK', onclick: () => { sty.packs.splice(i, 1); styDraw(); } }))); }));
    const styAdd = txt => { const pk = THERMAL.pack(txt); if (!pk) { stySay.textContent = 'That is not a style pack.'; return; } let raw; try { raw = JSON.parse(txt); } catch (e) { raw = {}; }
      sty.packs.push({ name: pk.name, by: pk.by, styles: Array.isArray(raw.styles) ? raw.styles : [raw], off: [] }); styIn.value = ''; stySay.textContent = `${pk.name}: ${S1(pk.styles.length, 'style')} added. Save to offer ${pk.styles.length > 1 ? 'them' : 'it'}.`; styDraw(); };
    styFile.addEventListener('change', async () => { const f = styFile.files[0]; if (f) styAdd(await f.text()); styFile.value = ''; });
    styDraw();
    const styles = el('section', { class: 'ed' }, el('h3', { text: 'STYLES · MOD PACKS' }),
      hint('A style is a whole look for a receipt. Add a pack, tick the styles to offer, then save. Keep all packs under 100 KB.'),
      styList, styIn, el('div', { class: 'acts' }, el('button', { type: 'button', text: 'ADD', onclick: () => styAdd(styIn.value) }), styFile), stySay,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const t = JSON.stringify({ packs: sty.packs }); if (t.length > 100000) { stySay.textContent = 'Too large. Remove a pack, because the limit is 100 KB for all of them.'; return; } save({ styles: t }); } })));
    /* the notice on a first visit: shown or not, and its words (empty: the site's own) */
    let nt = {}; try { nt = st.notice ? JSON.parse(st.notice) : {}; } catch (e) { nt = {}; }
    const ntx = el('textarea', { rows: 8, maxlength: 1300, placeholder: 'Empty: the site’s own words' }); ntx.value = nt.text || '';
    const nth = el('input', { type: 'text', maxlength: 120, placeholder: 'SOLAR THERMAL PRINT ARCHIPELAGO · ISLAND COMMUNITY PATCH Nº 01' }); nth.value = nt.head == null ? '' : nt.head === '' ? '-' : nt.head;
    const notice = el('section', { class: 'ed' }, el('h3', { text: 'NOTICE' }), hint('Shows once to each new visitor, until they touch the screen. People who have been before never see it.'),
      chk('nt-on', !nt.off, 'Show it on a first visit'),
      el('label', {}, 'Heading', nth), hint('A dash (-) shows no heading.'),
      el('label', {}, 'Words', ntx), hint('A blank line starts a new paragraph. The last paragraph is set in capitals.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ notice: JSON.stringify({ off: !$('#nt-on').checked, head: nth.value.trim() === '-' ? '' : nth.value.trim() || null, text: ntx.value.trim() }) }) })));
    /* the portfolio's Sources: the words above the list, and the list itself */
    let sr = {}; try { sr = st.sources ? JSON.parse(st.sources) : {}; } catch (e) { sr = {}; }
    const sra = el('textarea', { rows: 5, maxlength: 2000, placeholder: 'Empty: the site’s own words' }); sra.value = sr.about || '';
    const srl = el('textarea', { rows: 10, maxlength: 5000, placeholder: 'Empty: the site’s own list' }); srl.value = sr.list || '';
    const sources = el('section', { class: 'ed' }, el('h3', { text: 'PORTFOLIO · SOURCES' }),
      el('label', {}, 'Words above the list', sra), hint('A dash (-) shows no words.'),
      el('label', {}, 'The list, one source a line', srl), hint('This replaces the whole list.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ sources: JSON.stringify({ about: sra.value.trim(), list: srl.value.trim() }) }) })));
    /* the Country over El Niño's map, once on each phone */
    let co = {}; try { co = st.country ? JSON.parse(st.country) : {}; } catch (e) { co = {}; }
    const coh = el('input', { type: 'text', maxlength: 120, placeholder: 'Empty: the site’s own acknowledgement' }); coh.value = co.head == null ? '' : co.head === '' ? '-' : co.head;
    const cot = el('textarea', { rows: 3, maxlength: 450, placeholder: 'Empty: Sovereignty has never been ceded.' }); cot.value = co.text || '';
    const country = el('section', { class: 'ed' }, el('h3', { text: 'COUNTRY' }), hint('Shows once on each phone, the first time someone opens El Niño’s map.'),
      chk('co-on', !co.off, 'Show it the first time El Niño’s map opens'),
      el('label', {}, 'Heading', coh), hint('A dash (-) shows no heading.'),
      el('label', {}, 'Words', cot), hint('A blank line starts a new line.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ country: JSON.stringify({ off: !$('#co-on').checked, head: coh.value.trim() === '-' ? '' : coh.value.trim() || null, text: cot.value.trim() }) }) })));
    /* sent with no printer: waiting here, or on the site at once */
    const setNow = async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show(tab); };
    const sends = el('section', { class: 'ed' }, el('h3', { text: 'SENT WITHOUT A PRINT' }),
      hint('A piece sent from a phone with no printer chosen.'),
      pick1('Pieces sent with no printer', [['wait', 'They wait for you', 'Approve each one under INBOX → PIECES.'], ['live', 'They go up at once', 'No approval. Who sees them follows the choice above.']], st.sendLive ? 'live' : 'wait', v => setNow({ sendLive: v === 'live' }), true));
    const blog = el('section', { class: 'ed' }, el('h3', { text: 'BLOG' }), chk('bl-on', !!st.blogShow, 'Show the blog'), hint('Off: anyone who opens the blog goes to the front page.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ blogShow: $('#bl-on').checked }) })));
    /* making: the sandbox, this browser's code, and the ways back makers linked */
    let myWho = ''; try { myWho = JSON.parse(localStorage.getItem('da.who') || '""') || ''; } catch (e) { myWho = ''; }
    const mkSay = el('p', { class: 'hint' });
    const lkList = el('ol', { class: 'list' });
    const lkLoad = async () => { try { const j = await (await api('links')).json(); lkList.replaceChildren(...(j.links || []).map(l => el('li', {}, el('span', { text: l.who + ' · ' + l.k.toUpperCase() + ' · ' + l.v + ' · ' + when(l.at) }), el('button', { type: 'button', text: 'REMOVE', onclick: async () => { await api('links/' + encodeURIComponent(l.who) + '/' + l.k, { method: 'DELETE' }); lkLoad(); } })))); if (!(j.links || []).length) lkList.replaceChildren(el('li', { text: 'None yet.' })); } catch (e) { /* locked */ } };
    /* who can print: two switches (freePrint, passOn) said as the one choice they are. While freePrint is on, passOn and a printer's own approval do nothing */
    const pairs = prs.filter(p => p.paired && !p.ghost), odd = st.freePrint !== false ? [] : pairs.map(p => [p, goesOut(p, st)]).filter(([, g]) => g === 'straight' || g === 'press');
    const printing = el('section', { class: 'ed' }, el('h3', { text: 'WHO CAN PRINT' }),
      pick1('Who can print', [['free', 'Straight away', 'Prints go out with no approval.'], ['wait', 'After I approve', 'Each print waits in INBOX → PIECES. One left for a week is dropped, and the piece stays.'], ['pass', 'With a day pass', 'A pass from the island lets one print through that day. Without one, the print waits for you.']],
        st.freePrint !== false ? 'free' : st.passOn ? 'pass' : 'wait', v => setNow(v === 'free' ? { freePrint: true } : { freePrint: false, passOn: v === 'pass' }), true),
      odd.length ? hint('Set apart: ' + odd.map(([p, g]) => nameOf(p) + (g === 'press' ? ' prints when someone presses its screen' : ' prints straight away')).join(', ') + '. Change this on each printer under ISLANDS → PRINTERS.') : null);
    const openSec = el('section', { class: 'ed' }, el('h3', { text: 'ALL OPEN' }), hint('Whether someone has to print once before saving, talking and the rest of the site open to them.'),
      pick1('Using the site without printing', [['open', 'Everything is open', 'No print is needed.'], ['earn', 'A print opens it', 'A code has to be made real first, by a print or a pass.']], st.allOpen !== false ? 'open' : 'earn', v => setNow({ allOpen: v === 'open' }), true));
    const gapSec = el('section', { class: 'ed' }, el('h3', { text: 'TIME BETWEEN PRINTS' }), hint('How long one person waits between prints at a printer. A keeper can set their own. The photo booth has its own wait, under SITE → FIRST VISIT.'),
      pickList('Time between prints', GAPS, st.printGap || 0, v => setNow({ printGap: +v })));
    const touchSec = el('section', { class: 'ed' }, el('h3', { text: 'TOUCH SCREENS' }), hint(st.freePrint !== false ? 'The small screen beside a printer. It holds nothing back now, because anyone can print straight away (ACCESS → WHO CAN PRINT).' : 'The small screen beside a printer. On: each print waits until someone presses the screen.'),
      sw(!!st.touchOn, st.touchOn ? 'TOUCH SCREENS ON' : 'TOUCH SCREENS OFF', () => setNow({ touchOn: !st.touchOn })),
      el('label', {}, 'Day passes on the screen', pickList('Day passes on the screen', [['', 'Not used'], ['show', 'The screen shows one'], ['type', 'People type one in']], st.touchPass || '', v => setNow({ touchPass: v }))));
    const making = el('section', { class: 'ed' }, el('h3', { text: 'MAKING' }), hint('Cards people build with the card maker. Only a code that has printed can send one, three a month each.'),
      pick1('New cards people build', [['live', 'They go up at once', 'Up to forty a month for everyone. Past that they wait.'], ['wait', 'They wait for you', 'Approve each one under INBOX → PIECES.']], st.sandbox !== false ? 'live' : 'wait', v => setNow({ sandbox: v === 'live' }), true),
      hint('This browser’s code: ' + (myWho || 'none yet, open novel.global here first') + '. The key below lets you put cards up from this browser without printing.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'LET THIS BROWSER PUT UP CARDS', disabled: !myWho, onclick: async () => { try { await api('makers', { method: 'POST', body: JSON.stringify({ who: myWho }) }); mkSay.textContent = myWho + ' can put cards up.'; } catch (e) { mkSay.textContent = 'Not done. Try again.'; } } })), mkSay);
    const linked = el('section', { class: 'ed' }, el('h3', { text: 'LINKED' }), hint('Mesh, email, mobile or Steam, left by people with their code. Seen only here.'), lkList);
    late(lkList, lkLoad);
    /* NOTES: what was sent from inside a card (its FEEDBACK), newest first; seen only here */
    const ntList = el('ol', { class: 'list' });
    const ntLoad = async () => { try { const j = await (await api('notes')).json(); ntList.replaceChildren(...(j.notes || []).map(n => el('li', {}, el('span', { text: n.card.toUpperCase() + ' · ' + when(n.at) + ' · ' + n.t }), el('button', { type: 'button', text: 'REMOVE', onclick: async () => { await api('notes/' + encodeURIComponent(n.id), { method: 'DELETE' }); ntLoad(); } })))); if (!(j.notes || []).length) ntList.replaceChildren(el('li', { text: 'None yet.' })); } catch (e) { /* locked */ } };
    const notesSec = el('section', { class: 'ed' }, el('h3', { text: 'NOTES' }), hint('Sent with the FEEDBACK button inside a card. Seen only here.'), ntList); late(ntList, ntLoad);
    const evx = el('textarea', { rows: 6, maxlength: 3000, placeholder: 'SAT 10AM | MARKET | ROYAL PARK' }); evx.value = st.events || '';
    const events = el('section', { class: 'ed' }, el('h3', { text: 'LAN PARTIES' }), hint('One a line: when | what | where. They show on the LAN PARTIES card and its print.'), evx,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ events: evx.value.trim() }) })));
    /* every line: the words of novel.global's own cards and of every island's page, each as built (lines.json) beside the line now. Empty: as built */
    let sy = {}; try { sy = st.say ? JSON.parse(st.say) || {} : {}; } catch (e) { sy = {}; }
    const lnTabs = el('div', { class: 'acts' }), lnBody = el('div', {}), lnSay = el('p', { class: 'note' }), lnIn = [];
    const lines = el('section', { class: 'ed' }, el('h3', { text: 'EVERY LINE' }), hint('Choose a tab and type over a grey line to change it. Clear it to go back.'), lnTabs, lnBody,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { const o = {}; for (const [d, i] of lnIn) { const v = i.value.trim(); if (v && v !== d) o[d] = v; } await api('settings', { method: 'POST', body: JSON.stringify({ say: JSON.stringify(o) }) }); lnSay.textContent = 'Saved. ' + Object.keys(o).length + ' changed.'; } })), lnSay);
    late(lnBody, () => fetch('/lines.json', { cache: 'no-store' }).then(r => r.json()).then(L => { const tabs = Object.keys(L), pick = t => { [...lnTabs.children].forEach(b => b.classList.toggle('on', b.dataset.t === t)); [...lnBody.children].forEach(g => { g.hidden = g.dataset.t !== t; }); };
      tabs.forEach(t => { lnTabs.append(el('button', { type: 'button', text: t, 'data-t': t, onclick: () => pick(t) }));
        lnBody.append(el('div', { 'data-t': t }, ...L[t].map(d => { const i = el('input', { type: 'text', maxlength: 300, placeholder: d }); i.value = sy[d] || ''; lnIn.push([d, i]); i.addEventListener('input', () => { for (const [e, k] of lnIn) if (e === d && k !== i) k.value = i.value; }); return el('label', {}, el('span', { class: 'note was' + (d.length <= 32 ? ' s1' : d.length <= 80 ? ' s2' : ''), text: d }), i); }))); });
      pick(tabs[0]); }).catch(() => { lnSay.textContent = 'The lines did not load. Reload to try again.'; }));
    /* the book club's lists (another island's card, /bookclub): "# NAME", then a book a line: title | author | a note */
    const bcx = el('textarea', { rows: 10, maxlength: 12000, placeholder: '# SUMMER GUIDE\nTitle | Author | a line about it' }); bcx.value = st.bookclub || ''; const bcSay = el('p', { class: 'note' });
    const bclub = el('section', { class: 'ed' }, el('h3', { text: 'BOOK CLUB LISTS' }), hint('Start a list with # and its name. Then one book a line: title | author | note.'), bcx,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ bookclub: bcx.value.replace(/\r/g, '').trim() }) }); bcSay.textContent = 'Saved.'; } })), bcSay);
    /* the course cards (/courses): their weeks as JSON, or the course cards' own page (its COURSES) read from a file; kept here, never in the code */
    const crx = el('textarea', { rows: 8, maxlength: 120000, placeholder: '[{ "id": "sis", "name": "…", "look": "sis", "weeks": [{ "n": "…", "q": "…", "d": "…", "p": "…", "l": "…", "k": "…", "s": ["…"], "deck": "…" }] }]' }); crx.value = st.courses || ''; const crSay = el('p', { class: 'note' });
    const crFrom = t => { t = String(t || '').trim(); if (/^[\[{]/.test(t)) return JSON.parse(t);
      const a = t.indexOf('const COURSES'), b = a < 0 ? -1 : t.indexOf('\n};', a); if (b < 0) throw new Error('no COURSES');
      const o = new Function('W', 'return ' + t.slice(t.indexOf('{', a), b + 2))((n, q, d, p, l, k, s, deck) => ({ n, q, d, p, l, k, s, deck }));
      return Object.values(o).map(c => ({ id: c.id, name: c.name, look: /--f/.test((c.c || [])[0] || '') ? 'fai' : 'sis', weeks: c.weeks })); };
    const crFile = el('input', { type: 'file', accept: '.json,.html,.htm,application/json,text/html', hidden: true, onchange: async () => { const f = crFile.files[0]; if (!f) return; try { crx.value = JSON.stringify(crFrom(await f.text()), null, 1); crSay.textContent = 'Read. Press SAVE to keep it.'; crDraw(); } catch (e) { crSay.textContent = 'That file could not be read.'; } crFile.value = ''; } });
    /* one week at a time in plain fields, kept in step with the JSON above; a slip line's [field | example] shows its example whole */
    const crEd = el('div', { class: 'crw', style: 'display:grid;gap:8px;margin:10px 0 4px' }); let crAt = localStorage.getItem('da.admin.week') || '0.0';
    const crDraw = () => { let L = null; try { L = crFrom(crx.value.trim() || '[]'); } catch (e) { L = null; }
      if (!Array.isArray(L) || !L.some(c => Array.isArray(c.weeks) && c.weeks.length)) { crEd.replaceChildren(); return; }
      const opts = []; L.forEach((c, i) => (Array.isArray(c.weeks) ? c.weeks : []).forEach((w, j) => opts.push([i + '.' + j, (c.id || c.name || i) + ' · ' + (j + 1) + ' · ' + ((w && w.n) || '')])));
      if (!opts.some(o => o[0] === crAt)) crAt = opts[0][0]; const [ci, wi] = crAt.split('.').map(Number), w = L[ci].weeks[wi] || {};
      const put = (k, v) => { w[k] = v; L[ci].weeks[wi] = w; crx.value = JSON.stringify(L, null, 1); crSay.textContent = 'Changed. Press SAVE to keep it.'; };
      const at = v => () => { crAt = v; try { localStorage.setItem('da.admin.week', v); } catch (e) { /* this visit */ } crDraw(); }, now = v => ({ 'aria-current': v ? 'true' : null });
      const pick = el('div', { class: 'wks' }, el('div', { class: 'acts' }, ...L.map((c, i) => (Array.isArray(c.weeks) && c.weeks.length ? el('button', { type: 'button', class: 'wk', ...now(i === ci), text: c.name || c.id || 'COURSE ' + (i + 1), onclick: at(i + '.' + Math.min(wi, c.weeks.length - 1)) }) : null))),
        el('div', { class: 'acts' }, ...L[ci].weeks.map((x, j) => el('button', { type: 'button', class: 'wk n', ...now(j === wi), title: (x && x.n) || '', 'aria-label': 'Week ' + (j + 1) + ((x && x.n) ? ', ' + x.n : ''), text: String(j + 1), onclick: at(ci + '.' + j) }))));
      const many = k => k === 's' || k === 'a', fld = (k, lab, rows, ph) => { const f = el(rows ? 'textarea' : 'input', rows ? { rows } : { type: 'text' }); if (k === 's') f.style.fontFamily = 'ui-monospace,monospace'; if (ph) f.placeholder = ph; f.value = many(k) ? (Array.isArray(w[k]) ? w[k].join('\n') : '') : (w[k] || ''); f.addEventListener('input', () => put(k, many(k) ? f.value.split('\n') : f.value)); return el('label', { style: 'display:grid;gap:2px' }, el('small', { text: lab }), f); };
      const asks = [...(Array.isArray(w.s) ? w.s : []).join('\n').matchAll(/\[([^\]]*)\]/g)].map(m => m[1].split('|')[0].trim()).filter(t => !/blank|by hand|drawn|handwriting/i.test(t) && !/^qr(,\s*key\b.*)?$/i.test(t));
      crEd.replaceChildren(pick, fld('n', 'Name'), fld('q', 'Question'), fld('d', 'What to do', 2), fld('l', 'Second line', 2), fld('k', 'Third line', 2), fld('s', 'The print, one line a row. A blank to fill is [blank | example]', 10), fld('a', 'A question for each blank, one a line, in order: ' + asks.join(' · '), Math.max(3, asks.length), asks.join('\n')), fld('o', 'A question for their own words (optional)'), fld('ph', 'A question for a photo (optional)'), fld('deck', 'Slides link ID')); };
    crx.addEventListener('input', () => { clearTimeout(crDraw.t); crDraw.t = setTimeout(crDraw, 400); }); crDraw();
    const crsSec = el('section', { class: 'ed' }, el('h3', { text: 'COURSES' }), hint('Choose a course and a week, change its words, then save.'), crEd,
      more(!st.courses, 'EVERY WEEK, AS ONE FILE', crx), crFile,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'LOAD A FILE', onclick: () => { if (crx.value.trim() && !confirm('A course file replaces every week of every course. Download a backup first (KEEP → BACKUP). Choose a file now?')) return; crFile.click(); } }), el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { let v = crx.value.trim(); try { if (v) v = JSON.stringify(crFrom(v)); } catch (e) { crSay.textContent = 'This text has a mistake in it. Nothing was saved.'; return; } await api('settings', { method: 'POST', body: JSON.stringify({ courses: v }) }); crSay.textContent = 'Saved.'; } }), el('button', { type: 'button', text: st.coursesOpen === '1' ? 'STAMPS: ALL OPEN' : 'STAMPS: EARNED EACH WEEK', title: 'Each week a student prints leaves a stamp on later prints. All open: every stamp is there from the start', onclick: async e => { const on = st.coursesOpen !== '1'; await api('settings', { method: 'POST', body: JSON.stringify({ coursesOpen: on ? '1' : '' }) }); st.coursesOpen = on ? '1' : ''; e.target.textContent = on ? 'STAMPS: ALL OPEN' : 'STAMPS: EARNED EACH WEEK'; } }), el('a', { href: '/courses', target: '_blank', rel: 'noopener', class: 'btn', text: 'SEE IT ↗' })), crSay);
    /* the Wild Axis cards (/wild): JSON { cover: { q: [lines] }, cards: [{ n, t, h, v: [versions], i, w: { W, I, S, H } }] }; kept here, never in the code */
    const wdx = el('textarea', { rows: 8, maxlength: 160000, placeholder: '{ "cover": { "q": ["…"] }, "cards": [{ "n": "I", "t": "…", "h": "…", "v": ["…"], "i": "…", "w": { "W": "…", "I": "…", "S": "…", "H": "…" } }] }' }); wdx.value = st.wild || ''; const wdSay = el('p', { class: 'note' });
    const wdFile = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const f = wdFile.files[0]; if (!f) return; try { wdx.value = JSON.stringify(JSON.parse(await f.text()), null, 1); wdSay.textContent = 'Read. Press SAVE to keep it.'; } catch (e) { wdSay.textContent = 'That file could not be read.'; } wdFile.value = ''; } });
    const wildSec = el('section', { class: 'ed' }, el('h3', { text: 'WILD AXIS' }), hint('The cards at novel.global/wild, as one file.'), wdx, wdFile,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'LOAD A FILE', onclick: () => wdFile.click() }), el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { let v = wdx.value.trim(); try { if (v) v = JSON.stringify(JSON.parse(v)); } catch (e) { wdSay.textContent = 'This text has a mistake in it. Nothing was saved.'; return; } await api('settings', { method: 'POST', body: JSON.stringify({ wild: v }) }); wdSay.textContent = 'Saved.'; } }), el('a', { href: '/wild', target: '_blank', rel: 'noopener', class: 'btn', text: 'SEE IT ↗' })), wdSay);
    /* every section once; the pages (NAV) choose which they show, by heading */
    return [...head('Settings'), ...[printq, tuneSec, sends, gates, start, notice, country, events, lines, bclub, crsSec, wildSec, motion, styles, printing, openSec, gapSec, touchSec, making, linked, notesSec, blog, cur, sources, reset].flat()];
  }

  /* ───────── data: everything as one file, the places and stories as sheets, places brought in by the hundred ───────── */
  const save = (name, text, type) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };
  const csv = (rows, cols) => [cols.join(','), ...rows.map(r => cols.map(c => { const v = r[c] == null ? '' : String(r[c]); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','))].join('\n');
  const PCOLS = ['n', 'cat', 'role', 'what', 'addr', 'sub', 'url', 'lat', 'lng'];
  const parseCSV = t => { const rows = []; let row = [], v = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"' && t[i + 1] === '"') { v += '"'; i++; } else if (ch === '"') q = false; else v += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(v); v = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(v); rows.push(row); row = []; v = ''; } else v += ch; } if (v || row.length) { row.push(v); rows.push(row); } return rows.filter(r => r.some(x => x.trim())); };
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const f of files) { const nm = enc.encode(f.name), c = crc32(f.data), n = f.data.length, h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46));
      [[0, 0x04034b50, 4], [4, 20], [6, 0x0800], [12, 0x21], [14, c, 4], [18, n, 4], [22, n, 4], [26, nm.length]].forEach(([o, v, w]) => (w ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
      [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 0x0800], [14, 0x21], [16, c, 4], [20, n, 4], [24, n, 4], [28, nm.length], [42, off, 4]].forEach(([o, v, w]) => (w ? d.setUint32(o, v, true) : d.setUint16(o, v, true)));
      parts.push(h, nm, f.data); cen.push(d, nm); off += 30 + nm.length + n; }
    const size = cen.reduce((n, p) => n + p.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, e], { type: 'application/zip' });
  }
  /* the links to rebuild from: the code of everything (the site, the Pi's bridge, the touch screen's sketch) and how */
  const GH = 'https://github.com/novelglobal/islandarchipelagos';
  function rebuild() {
    const out = el('span', { class: 'note' }), file = el('input', { type: 'file', accept: '.json,application/json' }), ln = (text, href) => el('a', { href, target: '_blank', rel: 'noopener', class: 'note', text });
    const zipAll = async () => { const j = await all0(); const files = [{ name: 'novel-global.json', data: new TextEncoder().encode(JSON.stringify(j, null, 1)) }];
      const pics = j.stories.filter(s => s.has_photo || s.full); let i = 0;
      for (const s of pics) { i++; out.textContent = `Photo ${i} of ${pics.length}…`;
        for (const [k, p] of [['photos', s.has_photo], ['full', s.full]]) if (p) { try { const r = await api(`${k}/${s.id}`); files.push({ name: `${k}/${s.code}-${s.id}.${extOf(r.headers.get('content-type'))}`, data: new Uint8Array(await r.arrayBuffer()) }); } catch (e) { /* gone */ } } }
      const a = el('a', { href: URL.createObjectURL(zip(files)), download: `novel-global-backup-${j.at.slice(0, 10)}.zip` }); document.body.append(a); a.click(); a.remove(); out.textContent = `Downloaded, ${files.length} files.`; };
    const back = async () => { const f = file.files[0]; if (!f) { out.textContent = 'Choose the .json file from a backup first.'; return; } if (!confirm('Restore this backup? What is missing is put back, and today’s settings are replaced by the ones in the backup.')) return;
      try { const r = await (await api('restore', { method: 'POST', body: await f.text() })).json(); out.textContent = `Restored: ${[['stories', 'pieces'], ['places', 'places'], ['posts', 'posts'], ['makers', 'people'], ['talk', 'messages'], ['stamps', 'stamps'], ['classes', 'classes'], ['trees', 'trees']].map(([k, w]) => `${r[k] || 0} ${w}`).join(', ')}.`; badges(); } catch (e) { out.textContent = 'That is not a backup from here.'; } };
    return el('section', { class: 'ed', 'data-split': '' }, el('h3', { text: 'BACKUP AND REBUILD' }),
      el('small', { class: 'hint', text: 'Take both files, and keep a copy somewhere else. The first has the data and people’s photos. It leaves out posters, blog covers, card pictures, tapes, films, pinetum photos, the ETHICS page and your manual.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: '1. DOWNLOAD MY BACKUP', onclick: () => zipAll().catch(() => { out.textContent = 'No answer. Try again.'; }) }),
        el('a', { href: GH + '/archive/refs/heads/main.zip', class: 'note', text: '2. DOWNLOAD THE CODE' }), ln('TOUCH SCREEN CODE ↗', GH + '/blob/main/web/src/touch/novel-touch/novel-touch.ino')),
      el('small', { class: 'hint', text: 'To set up a Raspberry Pi again, run this on it.' }), el('code', { class: 'cmd', text: 'curl -fsSL https://raw.githubusercontent.com/novelglobal/islandarchipelagos/main/web/receiver/setup/install.sh | sh' }),
      el('h3', { text: 'BRING A BACKUP BACK' }), el('small', { class: 'hint', text: 'Choose the .json file inside your backup. What is missing comes back, and today’s settings are replaced. Printers are connected again by hand.' }), file,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'RESTORE IT', onclick: back }), out));
  }
  const all0 = async () => (await api('export')).json();
  async function data() {
    const all = async () => (await api('export')).json();
    const dl = el('section', { class: 'ed' }, el('h3', { text: 'DOWNLOAD' }), el('small', { class: 'hint', text: 'The data alone, with no photos, as one file or as sheets.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'EVERYTHING (.JSON)', onclick: async () => { const j = await all(); save(`novel-global-${j.at.slice(0, 10)}.json`, JSON.stringify(j, null, 1), 'application/json'); } }),
        el('button', { type: 'button', text: 'PLACES (.CSV)', onclick: async () => { const j = await all(); save('novel-global-places.csv', csv(j.places, [...PCOLS, 'status', 'src']), 'text/csv'); } }),
        el('button', { type: 'button', text: 'PIECES (.CSV)', onclick: async () => { const j = await all(); save('novel-global-stories.csv', csv(j.stories, ['code', 'kind', 'status', 'who', 'gone', 'lat', 'lng', 'dest', 'created', 'decided', 'has_photo']), 'text/csv'); } }),
        el('button', { type: 'button', text: 'COUNTS (.CSV)', onclick: async () => { const j = await all(); save('novel-global-counts.csv', csv(j.traffic, ['day', 'k', 'n']), 'text/csv'); } })));
    const ta = el('textarea', { class: 'body', spellcheck: 'false', placeholder: 'n,cat,role,what,addr,sub,url,lat,lng\nBrunswick Tool Library,circular,repair,A tool library with a repair café,127 Nicholson St,Brunswick East,https://www.brunswicktoollibrary.org/,-37.7718,144.9782' });
    const file = el('input', { type: 'file', accept: '.csv,.json,text/csv,application/json' }); file.addEventListener('change', async () => { const f = file.files[0]; if (f) ta.value = await f.text(); });
    const out = el('span', { class: 'note' });
    const imp = el('section', { class: 'ed' }, el('h3', { text: 'BRING IN PLACES' }),
      el('small', { class: 'hint', text: 'A sheet (CSV) or a JSON list, up to 2,000 places. Each needs a name (n), lat and lng. The first row names the columns, as in the grey example.' }), file, ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'ADD THEM', onclick: async () => { const t = ta.value.trim(); if (!t) return; let list;
        try { if (/^[\[{]/.test(t)) { const j = JSON.parse(t); list = Array.isArray(j) ? j : j.places || []; } else { const [hd, ...rs] = parseCSV(t); const h = hd.map(x => x.trim().toLowerCase()); list = rs.map(r => Object.fromEntries(h.map((k, i) => [k, (r[i] || '').trim()]))); } } catch (e) { out.textContent = 'That could not be read: ' + e.message; return; }
        const r = await (await api('places/import', { method: 'POST', body: JSON.stringify({ places: list }) })).json(); out.textContent = `${r.added} added${r.bad ? `, ${r.bad} left out because they had no name or no place` : ''}.`; badges(); } }), out));
    return [...head('Data'), rebuild(), dl, imp];
  }

  /* ───────── how do I: each everyday job as a few steps, its paths links to where they are done. [the question, other words for it, the steps] ───────── */
  const G = [
    ['See what needs me today', 'start waiting worry status', ['Open TODAY. The sentences at the top say what is true now. A red one needs you.', 'Press any sentence or number to go straight to it.']],
    ['Approve or refuse what people send', 'accept reject photo poster queue', ['Open INBOX → PIECES and press a piece.', 'Press APPROVE, REFUSE or ARCHIVE. The next one opens by itself, and UNDO stays for ten seconds.', 'To find an earlier piece, press APPROVED, REFUSED or ARCHIVE at the top. Anything archived can come back for a year.']],
    ['Choose who sees what people make', 'public private everyone visible show', ['Open TODAY → ACCESS and find WHO SEES WHAT PEOPLE MAKE.', 'Choose everyone, or only the maker and their island. It is saved at once.']],
    ['Check prints before they come out', 'stop printing approval hold free', ['Open TODAY → ACCESS and choose “After I approve” under WHO CAN PRINT.', 'Approve each piece in INBOX → PIECES, and it prints. Do it within a week. After that, or once twenty newer prints wait for the same printer, a waiting print is dropped.', 'To let one printer print without you, open it in ISLANDS → PRINTERS, then WHAT IT MAY DO.']],
    ['Add a printer', 'new island pair connect code raspberry pi', ['Switch the new island on. It prints a code.', 'Scan the code with your phone, or type its eight letters under ISLANDS → PRINTERS → PAIR AN ISLAND.', 'Give it a name and press APPROVE. If new islands join by themselves, you can skip this.', 'Press TEST PRINT on its card, then open WHAT IT MAY DO and put it on the public map.', 'Open WHERE IT IS and paste a map link, so people can find it.']],
    ['Fix a printer that is not printing', 'broken offline wifi paper not working kines', ['Open ISLANDS → PRINTERS. Anything not working is at the top, with what to check.', 'If it is not answering, check its power. Unplug it and plug it in again.', 'If the printer is not answering, check that it is on, has paper, and its cable is in.', 'If its Wi-Fi has changed, open SET-UP on its card and press CHANGE WI-FI while it is still online.', 'Press TEST PRINT. The answer comes beside the button.']],
    ['Make prints darker or lighter', 'faint pale grey dark quality', ['Open ISLANDS → PRINT LOOK and press LIGHT, NORMAL or DARK. It changes every print straight away.', 'To compare all three on paper, choose a printer and press PRINT TONE TEST.', 'If small words are faint, open PRINT QUALITY on the same page, choose Bold and save.']],
    ['Change a course week', 'class question slip slides teach students', ['Open TEACH → COURSES and choose the course and the week.', 'Change the question, the lines or the print, and press SAVE.', 'Press SEE IT and look at the week on a phone.']],
    ['Change the front page', 'home cards order hide move bigger logo', ['Open SITE → FRONT PAGE.', 'Move a card with its arrows, choose its size, or untick SHOWN to hide it. Then press SAVE.', 'For the words on the first card, open FIRST CARD on the same page.']],
    ['Change any words on the site', 'text edit line sentence copy', ['Open SITE → WORDS and choose a tab.', 'Type over the line and press SAVE. Clear it to go back to the original.', 'For the welcome label, the notice and the photo booth, open SITE → FIRST VISIT.']],
    ['Tell new visitors something', 'notice announcement welcome message label', ['Open SITE → FIRST VISIT → NOTICE.', 'Write it, tick “Show it on a first visit” and press SAVE. Only people who have never been before see it.', 'For words anyone can open, use THE LABEL on the same page.']],
    ['Run a pop-up', 'event market weekend qr code poster host', ['Open ISLANDS → POP-UPS, type a name and press MAKE.', 'Choose its printer, add its words, tick OPEN and press SAVE.', 'Read the line under its name. It says whether people can find it, and what to put right.', 'Press DOWNLOAD QR for the poster. Open THE HOST’S PAGE and copy the link for whoever runs the place.', 'When it is over, untick OPEN and save. TODAY can close every pop-up at once.']],
    ['Write a blog post', 'article publish news', ['Open SITE → BLOG and press NEW POST.', 'Add a title, a topic, the words and a cover, and press PREVIEW to look.', 'Press PUBLISH. The blog itself has to be shown, under BLOG on the same page.']],
    ['Put a place on the map', 'location address pin suggest import', ['Open INBOX → PLACES and fill in ADD A PLACE. Paste a link from a map app and the numbers fill themselves in.', 'For many at once, open ADD MANY PLACES at the foot of the same page.', 'For places visitors suggest, press APPROVE or REFUSE at the top.']],
    ['Look after the pinetum', 'conifers trees records', ['Open TEACH → PINETUM. It lists every tree people have met there.', 'Mark a name as checked or not sure, or hide a tree from everyone.', 'Press SAVE A COPY NOW before a big change.']],
    ['Answer or remove what people say', 'comments talk messages feedback delete reply', ['Open INBOX → MESSAGES. Press HIDE to take one out of view, or DELETE to remove it for good.', 'To answer, open the piece in INBOX → PIECES and press REPLY.', 'To close the comments on one piece, press MORE on it, then CLOSE COMMENTS.']],
    ['Back everything up, or bring it back', 'download export restore copy safe', ['Open KEEP → BACKUP and download both files.', 'Keep them somewhere other than this computer. Films, posters and the manual are not in them.', 'To bring a backup back, open RESTORE A BACKUP on the same page.']],
    ['Undo something', 'mistake revert put back changed wrong', ['Press UNDO beside “Saved”. It stays for ten seconds.', 'For a part of the site you want back as it was built, look for BACK TO THE ORIGINAL on it, or open KEEP → RESET.']]
  ];
  const GLINKS = [['Cloudflare', 'https://dash.cloudflare.com/'], ['The code on GitHub', 'https://github.com/novelglobal/islandarchipelagos'], ['iNaturalist', 'https://api.inaturalist.org/v1/docs/'], ['OpenStreetMap', 'https://wiki.openstreetmap.org/wiki/Overpass_API'], ['Meshtastic', 'https://meshtastic.org/docs/'], ['Epson', 'https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/index.html']];
  function guide() {
    return [el('section', { class: 'guide' }, el('h3', { text: 'STEPS FOR EACH JOB' }), ...G.map(([t, , ps]) => el('details', { class: 'how1' }, el('summary', { text: t }), el('ol', {}, ...ps.map(p => el('li', { text: p })))))),
      el('section', { class: 'guide' }, el('h3', { text: 'FOR WHOEVER LOOKS AFTER THE CODE' }), el('p', { text: 'The password is the secret called ADMIN_KEY in Cloudflare, under Workers & Pages, front, Settings, Variables and Secrets.' }),
        el('p', {}, ...GLINKS.flatMap(([t, u], i) => [i ? ' · ' : '', el('a', { href: u, target: '_blank', rel: 'noopener', text: t + ' ↗' })])))];
  }


  /* ───────── the manual: the owner's book beside the approval page, sent from KEEP → MANUAL and kept private (read only signed in here).
     § beside a page or a section opens it there; FIND finds in it too; a path in it (SITE → HOME) opens that page here.
     It stays open from page to page, and each side keeps its place: this one by its address, the book by its own ‹ › ───────── */
  const BK = { meta: null, tick: 0, idx: null, frame: null, hist: [], at: -1, st: {}, sec: '' };
  try { BK.st = JSON.parse(localStorage.getItem('da.admin.book') || '{}') || {}; } catch (e) { BK.st = {}; }
  const bkSave = () => { try { localStorage.setItem('da.admin.book', JSON.stringify(BK.st)); } catch (e) { /* this visit */ } };
  const phone = () => matchMedia('(max-width: 760px)').matches;
  const bkOn = () => !!(BK.meta && BK.meta.on);
  /* what is kept, and the cookie that lets this browser read it (half a day; asked again well before) */
  async function bkMeta(fresh) { if (!fresh && BK.meta && Date.now() - BK.tick < 3 * 3600e3) return BK.meta;
    try { BK.meta = await (await api('manual')).json(); BK.tick = Date.now(); } catch (e) { if (e.message === 'locked') throw e; BK.meta = null; }
    const k = $('#bookk'); if (k) k.hidden = !bkOn(); document.body.classList.toggle('has-book', bkOn()); return BK.meta; }
  /* its sections by number (21.3) and by words, read once from the book itself */
  async function bkIndex() { if (BK.idx || !bkOn()) return BK.idx;
    try { const r = await fetch('/admin/manual/index.html', { credentials: 'same-origin', cache: 'no-cache' }); if (!r.ok) return null; const d = new DOMParser().parseFromString(await r.text(), 'text/html'), num = {}, list = [];
      d.querySelectorAll('article[id][data-num]').forEach(a => { num[a.dataset.num] = a.id; const h = a.querySelector('h1'); list.push({ n: a.dataset.num, id: a.id, t: (h ? h.textContent : a.id).trim(), x: '' }); });
      d.querySelectorAll('h2[id], h3[id]').forEach(h => { const sn = h.querySelector('.sn'), n = sn ? sn.textContent.trim() : ''; if (n && !num[n]) num[n] = h.id;
        let x = '', s = h.nextElementSibling; while (s && !/^H[12]$/.test(s.tagName) && x.length < 4000) { x += ' ' + s.textContent; s = s.nextElementSibling; }
        list.push({ n, id: h.id, t: h.textContent.replace(n, '').trim(), x: x.replace(/\s+/g, ' ').toUpperCase() }); });
      BK.idx = { num, list }; } catch (e) { BK.idx = null; } return BK.idx; }
  /* FIND in the book: a § number, else its headings first, then its words */
  const bkFind = q => { q = q.trim().toUpperCase(); if (!BK.idx || q.length < 2) return []; const nm = /^§?(\d+(?:\.\d+)*)$/.exec(q);
    if (nm) return BK.idx.list.filter(x => x.n === nm[1]).slice(0, 1); if (q.length < 3) return []; const ws = q.split(/\s+/);
    return BK.idx.list.map(x => { const T = x.t.toUpperCase(); return { ...x, sc: T === q ? 0 : T.startsWith(q) ? 1 : T.includes(q) ? 2 : ws.every(w => T.includes(w)) ? 3 : x.x.includes(q) ? 4 : ws.every(w => x.x.includes(w)) ? 5 : -1 }; })
      .filter(x => x.sc >= 0).sort((a, b) => a.sc - b.sc).slice(0, 4); };
  function bkShow() { const b = $('#book'), h = document.querySelector('header'); if (h) document.body.style.setProperty('--bt', h.offsetHeight + 'px'); if (BK.st.w && !phone()) document.body.style.setProperty('--bw', BK.st.w + 'px');
    b.hidden = false; document.body.classList.add('booking'); $('#bookk').classList.add('on'); BK.st.open = true; bkSave(); }
  function bkHide() { const b = $('#book'); if (b) b.hidden = true; document.body.classList.remove('booking'); const k = $('#bookk'); if (k) k.classList.remove('on'); BK.st.open = false; bkSave(); }
  /* the book opened at a section (21.3), a place in it (#c21-today), or where it was left */
  async function bkGo(sec) { try { await bkMeta(); } catch (e) { return; } if (!bkOn()) { go('manual'); return; }
    let h = sec || ''; if (/^\d+(\.\d+)*$/.test(h)) { const ix = await bkIndex(); h = (ix && ix.num[h]) || ''; } if (!h && !BK.frame) h = BK.st.hash || '';
    bkShow(); const url = '/admin/manual/' + (h ? '#' + encodeURIComponent(h) : '');
    if (!BK.frame) { BK.frame = el('iframe', { title: 'Manual', src: url }); BK.frame.addEventListener('load', bkWire); $('#book').append(BK.frame); }
    else if (h) { try { BK.frame.contentWindow.location.replace(url); } catch (e) { BK.frame.src = url; } } }
  /* a path in the book (SITE → HOME, PRINTERS → CLASS, an old name too) to its page here, and the section or switch on it */
  const OLDP = { STATUS: ['overview'], USE: ['use'], WAITING: ['waiting'], SHOWN: ['shown'], REFUSED: ['refused'], ARCHIVE: ['deleted'], APPROVED: ['shown'], 'TO APPROVE': ['waiting'], TALK: ['talk'], MAKERS: ['makers'], SHOWING: ['showing'], OPENING: ['opening'], RULES: ['opening'], TIMING: ['timing'], TOUCH: ['touch'], FINDER: ['printers', 'WHERE IT IS'], 'THE ISLANDS': ['printers', 'WHERE IT IS'],
    'JOIN PRINT': ['slip'], 'JOINED SLIP': ['slip'], JOIN: ['slip'], QUALITY: ['quality'], STYLES: ['styles'], HOME: ['home'], BOARDS: ['boards'], PICTURES: ['pictures'], LOOK: ['home', 'LOOK'], LABEL: ['label'], 'BOOK CLUB': ['bookclub'], DATA: ['data'], GUIDE: ['guide'], MANUAL: ['manual'], 'PAIR A PRINTER': ['printers', 'PAIR AN ISLAND'],
    /* switches and menus the manual once named by their old words */
    'FREE PRINTING': ['opening', 'WHO CAN PRINT'], 'PRINT PASS': ['opening', 'WHO CAN PRINT'], GHOSTS: ['opening', 'GHOST ISLANDS'], ACCESS: ['opening'], SANDBOX: ['opening', 'MAKING'], MAKER: ['opening', 'MAKING'], 'THE FILM': ['first', 'THE LABEL'], TWEAKS: ['tune', 'PRINT QUALITY'], 'THE CURVE': ['tune', 'PRINT QUALITY'], 'PHOTO TEST': ['printers', 'MORE ABOUT IT'], 'BASE64 PHREAK': ['home', 'MOTION AND PHREAK'], 'PRINTS AFTER APPROVAL': ['printers', 'WHAT IT MAY DO'], 'PRINTS WITHOUT APPROVAL': ['printers', 'WHAT IT MAY DO'], 'ONLINE ON THE MAP': ['printers', 'WHAT IT MAY DO'], 'TWO-WAY': ['printers', 'WHAT IT MAY DO'], 'ONE-WAY': ['printers', 'WHAT IT MAY DO'], PASSES: ['printers', 'TODAY’S PASSES'], 'LOW RES': ['home', 'PHOTOGRAPHS'] };
  const OLDG = { ACCESS: 'today', PRINT: 'islands', PROJECTS: 'teach', PRINTERS: 'islands', RULES: 'today', STORIES: 'inbox' };
  function adminAt(path) { const t = String(path || '').split(/\s*(?:→|›|>)\s*/).map(x => x.trim().replace(/[.:,;!?]+$/, '').toUpperCase()).filter(Boolean); while (t.length && /^(ADMIN|APPROVAL)$/.test(t[0])) t.shift();
    if (!t.length || /^(PRINT→SEND|STORIES→CODE)\b/.test(t.join('→'))) return null;   /* keys on an island's own page, not here */
    const g = NAV.find(x => x[1] === t[0]) || NAV.find(x => x[0] === OLDG[t[0]]); if (!g) return null;
    const pages = NAV.flatMap(x => x[3]), L = t[t.length - 1], at = (p, m) => (pageOf(p) ? { page: p, mark: m || '' } : null);
    const one = w => { const k = KEY_OF[w] || w, own = p => p.name === w || (p.parts.some(x => x.key === k)), name = g[3].find(p => p.name === w); if (name) return at(name.id);
      const p = g[3].find(own) || (OLDP[w] ? null : pages.find(own)); if (p) return at(p.id, p.name === w ? '' : k); if (OLDP[w]) return at(...OLDP[w]); const q = pages.find(own); return q ? at(q.id, q.name === w ? '' : k) : null; };
    if (t.length > 1) { const r = one(L); if (r) return r; const f = findIn(L).filter(x => !x.how); if (f.length) return { page: f[0].p.id, mark: L }; }
    for (let i = t.length - 2; i >= 1; i--) { const r = one(t[i]); if (r) return { page: r.page, mark: L }; }
    return t.length === 1 && OLDG[t[0]] && !NAV.some(x => x[1] === t[0]) ? (OLDP[t[0]] ? at(...OLDP[t[0]]) : null) || { page: g[3][0].id, mark: '' } : { page: g[3][0].id, mark: '' }; }
  function bkAdmin(path) { const r = adminAt(path); if (!r) return false; if (phone()) bkHide(); FIND_T = r.mark || ''; go(r.page); return true; }
  /* (a place in the book is always given whole: location.replace called from this page reads a bare #x against this page's address) */
  /* where the book is: its § and heading on the panel's bar, its place kept, and its own back and forward */
  function bkAt() { let w, d; try { w = BK.frame.contentWindow; d = w.document; } catch (e) { return; } const h = decodeURIComponent((w.location.hash || '').slice(1)) || 'home';
    if (BK.hist[BK.at] !== h) { BK.hist = BK.hist.slice(0, BK.at + 1); BK.hist.push(h); if (BK.hist.length > 200) BK.hist.shift(); BK.at = BK.hist.length - 1; }
    if (h !== 'find') { BK.st.hash = h; bkSave(); }
    const x = d.getElementById(h), hd = x && (x.matches('h1, h2, h3') ? x : x.querySelector('h1')), sn = hd && hd.querySelector('.sn'), art = x && x.closest('article[data-num]');
    const num = sn ? sn.textContent.trim() : art ? art.dataset.num : ''; BK.sec = num;
    $('#bk-at').textContent = (num ? '§' + num + '  ' : '') + (hd ? hd.textContent.replace(sn ? sn.textContent : '', '').trim() : (d.title || ''));
    $('#bk-back').disabled = BK.at <= 0; $('#bk-fwd').disabled = BK.at >= BK.hist.length - 1; $('#bk-tab').href = '/admin/manual/#' + encodeURIComponent(h); }
  const bkStep = n => { const i = BK.at + n; if (i < 0 || i >= BK.hist.length || !BK.frame) return; BK.at = i; try { BK.frame.contentWindow.location.replace('/admin/manual/#' + encodeURIComponent(BK.hist[i])); } catch (e) { /* not read yet */ } };
  /* the book drawn: its paths made links to here (pathLinks), its links to other sites opened in a new tab, its own links kept off this page's history */
  const PATH_RE = /(?<![A-Za-z0-9])[A-Z][A-Z0-9&'’.-]*(?![a-z])(?: [A-Z0-9&'’.-]+(?![a-z]))*(?: → [A-Z0-9][A-Z0-9&'’.-]*(?![a-z])(?: [A-Z0-9&'’.-]+(?![a-z]))*)+/g;
  function bkWire() { let w, d; try { w = BK.frame.contentWindow; d = w.document; } catch (e) { return; } if (!d || !d.body) return;
    if (d.title === 'APPROVAL') { if (!BK.again) { BK.again = true; bkMeta(true).then(() => w.location.reload()).catch(() => {}); } return; } BK.again = false;
    const st = d.createElement('style'); st.textContent = 'a.ng-go{color:inherit;text-decoration:underline dotted 2px;text-underline-offset:3px;cursor:pointer}a.ng-go:hover{background:rgba(23,69,127,.12)}'; d.head.append(st);
    d.querySelectorAll('a[href]').forEach(a => { try { if (new URL(a.href, w.location.href).origin !== location.origin) { a.target = '_blank'; a.rel = 'noopener'; } } catch (e) { /* not a link */ } });
    pathLinks(d, d.body, true);
    d.addEventListener('click', e => { if (e.defaultPrevented || e.button) return; const a = e.target.closest('a[href]'); if (!a) return;
      if (a.classList.contains('ng-go')) { e.preventDefault(); bkAdmin(a.dataset.go); return; }
      const h = a.getAttribute('href') || ''; if (h.startsWith('#') && !a.target && !e.metaKey && !e.ctrlKey) { e.preventDefault(); w.location.replace(new URL(h, w.location.href).href); } });
    w.addEventListener('hashchange', bkAt); bkAt(); }
  /* a book that says where it is, or asks for a page here, by message (a later one may) */
  addEventListener('message', e => { if (e.origin !== location.origin || !BK.frame || e.source !== BK.frame.contentWindow) return; const d = e.data || {};
    if (d.type === 'manual-admin' && d.path) bkAdmin(String(d.path)); if (d.type === 'manual-at') bkAt(); });
  /* the panel and its key, made once; the key shows only once there is a book */
  function bkInit() { if (!$('#book')) {
      const bar = el('div', { class: 'bk-top' }, el('button', { type: 'button', id: 'bk-back', 'aria-label': 'Back in the manual', text: '‹', onclick: () => bkStep(-1) }), el('button', { type: 'button', id: 'bk-fwd', 'aria-label': 'Forward in the manual', text: '›', onclick: () => bkStep(1) }),
        el('span', { id: 'bk-at' }), el('button', { type: 'button', class: 'bk-admin', text: 'ADMIN', onclick: bkHide }), el('a', { id: 'bk-tab', href: '/admin/manual/', target: '_blank', rel: 'noopener', 'aria-label': 'The manual in a new tab', text: '↗' }),
        el('button', { type: 'button', 'aria-label': 'Close the manual', text: '×', onclick: bkHide }));
      const grip = el('div', { class: 'bk-grip', 'aria-hidden': 'true' });
      grip.addEventListener('pointerdown', e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add('bk-drag');
        const mv = ev => { const w = Math.round(Math.max(320, Math.min(innerWidth - 380, innerWidth - ev.clientX))); BK.st.w = w; document.body.style.setProperty('--bw', w + 'px'); };
        const up = () => { grip.removeEventListener('pointermove', mv); document.body.classList.remove('bk-drag'); bkSave(); }; grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up, { once: true }); });
      document.body.append(el('aside', { id: 'book', hidden: true, 'aria-label': 'Manual' }, grip, bar));
      const k = el('button', { type: 'button', id: 'bookk', hidden: true, title: 'The manual', 'aria-label': 'The manual' }, el('b', { text: '§' }), el('span', { text: 'MANUAL' }));
      k.addEventListener('click', () => { if (BK.st.open && !$('#book').hidden) bkHide(); else bkGo(); }); const fw = document.querySelector('.findw'); if (fw) fw.after(k); else $('#out').before(k);
      /* § beside a heading: tapped, the book opens there (a second tap, at the next number it names) */
      main.addEventListener('click', e => { const h = e.target.closest('h2[data-book], h3[data-book]'); if (!h || !bkOn()) return; if (!onSec(e, h)) return; const ns = h.dataset.book.split(' · '), i = ns.indexOf(BK.sec); bkGo(ns[i >= 0 ? (i + 1) % ns.length : 0]); });
      addEventListener('hashchange', () => { if (KEY && /^#go=/.test(location.hash)) { const p = decodeURIComponent(location.hash.slice(4)); history.replaceState(null, '', '#' + ADDR); bkAdmin(p); } }); }
    bkMeta(true).then(m => { if (m && m.on && BK.st.open && !phone()) bkGo(); }).catch(() => {}); }
  function bkLock() { fetch('/api/manual/out', { method: 'POST' }).catch(() => {}); bkHide(); if (BK.frame) { BK.frame.remove(); BK.frame = null; } BK.meta = null; BK.idx = null; BK.hist = []; BK.at = -1;
    const k = $('#bookk'); if (k) k.hidden = true; document.body.classList.remove('has-book'); }
  /* a zip read here, file by file: stored or deflated, as any zip tool makes them */
  function unzip(buf) { const d = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder(); let e = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (d.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('That is not a zip file.'); const n = d.getUint16(e + 10, true); let at = d.getUint32(e + 16, true); if (n === 0xFFFF || at === 0xFFFFFFFF) throw new Error('That zip file is too big.');
    const out = []; for (let k = 0; k < n; k++) { if (d.getUint32(at, true) !== 0x02014b50) throw new Error('That zip file is broken.');
      const f = { flag: d.getUint16(at + 8, true), meth: d.getUint16(at + 10, true), csz: d.getUint32(at + 20, true), usz: d.getUint32(at + 24, true), lo: d.getUint32(at + 42, true) }, nl = d.getUint16(at + 28, true);
      f.name = td.decode(u8.subarray(at + 46, at + 46 + nl)); at += 46 + nl + d.getUint16(at + 30, true) + d.getUint16(at + 32, true); out.push(f); }
    out.forEach(f => { f.data = async () => { const s = f.lo + 30 + d.getUint16(f.lo + 26, true) + d.getUint16(f.lo + 28, true), raw = u8.subarray(s, s + f.csz); if (f.meth === 0) return raw;
      if (f.meth !== 8) throw new Error('KIND ' + f.meth); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }; });
    return out; }
  const BK_KINDS = /\.(html?|css|m?js|json|txt|md|csv|vtt|xml|svg|webp|png|jpe?g|gif|avif|ico|woff2?|ttf|otf|pdf|mp4|webm|mp3|m4a|ogg|wav|epub|zip)$/i;
  /* sent into a version of its own, six at a time; made the one read only when every file is there, so the book read is never half one */
  async function bkUpload(file, bar, out) { let list; out.textContent = 'Reading…';
    try { list = unzip(await file.arrayBuffer()); } catch (e) { out.textContent = String(e.message || 'That is not a zip file.'); return; }
    list = list.filter(x => !x.name.endsWith('/') && !/(^|\/)(__MACOSX|\.)/.test(x.name) && !(x.flag & 1));
    const tops = new Set(list.map(x => x.name.split('/')[0])), cut = tops.size === 1 && list.every(x => x.name.includes('/')) ? [...tops][0].length + 1 : 0; list.forEach(x => { x.p = x.name.slice(cut); });
    const left = list.filter(x => !BK_KINDS.test(x.p) || x.usz > 16 << 20); list = list.filter(x => !left.includes(x));
    if (!list.some(x => x.p === 'index.html')) { out.textContent = 'There is no index.html in it.'; return; } if (list.length > 5000) { out.textContent = 'It has more than 5000 files.'; return; }
    let v; try { ({ v } = await (await api('manual', { method: 'POST', body: JSON.stringify({ action: 'start' }) })).json()); } catch (e) { out.textContent = 'No answer. Try again.'; return; }
    bar.hidden = false; bar.max = list.length; bar.value = 0; let i = 0, done = 0; const bad = [];
    const send = async x => { let b; try { b = await x.data(); } catch (e) { bad.push(x.p); return; }
      for (let t = 0; t < 3; t++) { try { const r = await fetch('/api/admin/manual/' + v + '/' + x.p.split('/').map(encodeURIComponent).join('/'), { method: 'PUT', cache: 'no-store', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/octet-stream' }, body: b });
          if (r.ok) return; if (r.status === 401) { bad.push(x.p); i = list.length; return; } if (r.status < 500 && r.status !== 429) break; } catch (e) { /* again */ } await new Promise(r => setTimeout(r, 900 * (t + 1))); }
      bad.push(x.p); };
    await Promise.all(Array.from({ length: 6 }, async () => { while (i < list.length) { const x = list[i++]; await send(x); done++; bar.value = done; out.textContent = `Sending ${done} of ${list.length}`; } }));
    if (bad.length) { out.textContent = `${bad.length} not sent. The old manual stays. Try again.`; return; }
    let m; try { m = await (await api('manual', { method: 'POST', body: JSON.stringify({ action: 'done', v }) })).json(); } catch (e) { out.textContent = 'No answer. Try again.'; return; }
    BK.meta = m; BK.tick = Date.now(); BK.idx = null; BK.hist = []; BK.at = -1; if (BK.frame) BK.frame.contentWindow.location.reload();
    const k = $('#bookk'); if (k) k.hidden = false; document.body.classList.add('has-book');
    out.textContent = `Done. ${m.n} files.` + (left.length ? ` ${left.length} left out (${left.slice(0, 3).map(x => x.p).join(', ')}${left.length > 3 ? '…' : ''})` : ''); }
  async function manual() { const m = await bkMeta(true);
    const st = el('p', { class: 'note', text: bkOn() ? [m.title, `${m.n} files`, `${(m.bytes / 1048576).toFixed(1)} MB`, 'sent ' + when(m.at)].filter(Boolean).join(' · ') : 'None yet. Add one under REPLACE THE MANUAL below.' });
    const file = el('input', { type: 'file', accept: '.zip,application/zip' }), bar = el('progress', { class: 'bk-bar', max: 1, value: 0, hidden: true }), out = el('span', { class: 'note' });
    file.addEventListener('change', () => { const f = file.files[0]; if (f) bkUpload(f, bar, out).finally(() => { file.value = ''; st.textContent = bkOn() ? [BK.meta.title, `${BK.meta.n} files`, `${(BK.meta.bytes / 1048576).toFixed(1)} MB`, 'sent ' + when(BK.meta.at)].filter(Boolean).join(' · ') : st.textContent; }); });
    const now = el('section', { class: 'ed' }, el('h3', { text: 'THE MANUAL' }), st, el('div', { class: 'acts' }, bkOn() ? el('button', { type: 'button', class: 'on', text: 'OPEN THE MANUAL', onclick: () => bkGo() }) : null,
      bkOn() ? el('button', { type: 'button', class: 'no', text: 'REMOVE', onclick: async () => { if (!confirm('Remove the manual? Send it again to have it back.')) return; await api('manual', { method: 'POST', body: JSON.stringify({ action: 'drop' }) }); bkLock(); bkMeta(true).catch(() => {}); show('manual'); } }) : null));
    const up = el('section', { class: 'ed' }, el('h3', { text: 'UPLOAD ZIP' }), el('small', { class: 'hint', text: 'Choose the manual’s zip file. The old one stays until every file of the new one has arrived.' }), file, bar, el('div', { class: 'acts' }, out));
    return [...head('Manual'), now, up]; }

  /* ───────── where everything is: six groups. On a phone the groups sit along the foot and the group's pages along the top; on a wide screen
     all of it down the side. A page is a list of parts: each a render (site, printers, home…) and the heading of one of its sections, or '*' for
     all it draws that no other page names. O: open. F: folded to a row, with how it is set now beside its name. R: at the foot, rarely changed ───────── */
  const parts = (how, fn, ...keys) => keys.map(key => ({ fn, key, how })), O = (...a) => parts('o', ...a), F = (...a) => parts('f', ...a), R = (...a) => parts('r', ...a);
  const P = (id, name, ps, n, more) => ({ id, name, title: name.charAt(0) + name.slice(1).toLowerCase().replace(/ i$/, ' I'), parts: ps.flat(), n, more: more || '' });
  const pieces = () => stories(VIEW);
  const NAV = [
    ['today', 'TODAY', 'What is true now, and who can do what', [P('overview', 'TODAY', [O(overview, '*')], null, 'start status dashboard failed queue waiting jobs snapshot free limit visits'),
      P('opening', 'ACCESS', [O(site, 'WHO CAN PRINT'), O(made, '*'), F(site, 'SENT WITHOUT A PRINT', 'ALL OPEN'), F(printers, 'OPEN JOINING', 'GHOST ISLANDS'), F(site, 'TIME BETWEEN PRINTS'), R(printers, 'CODES', 'CODE WORDS'), R(site, 'MAKING'), R(stations, 'THE EXAMPLE · ITS POSTER AND BOARD 00'), R(printers, 'MESH', 'CONIFER PRINT')], null, 'who can print approve approval allow permission stop printing public private everyone see free day pass open close join new islands ghost gap wait presence wipe sandbox maker radio mesh'),
      P('use', 'VISITORS', [O(use, '*')], null, 'use counts statistics stats traffic journey numbers analytics')]],
    ['inbox', 'INBOX', 'What was sent, said and suggested', [P('waiting', 'PIECES', [O(pieces, '*')], 'waiting', 'approve approved accept decline refuse refused reject archive archived bring back photos posters stories cards to approve album star edit reply'),
      P('places', 'PLACES', [O(places, '*'), R(data, 'BRING IN PLACES')], 'places', 'suggested add address pin map location import many sheet csv'), P('talk', 'MESSAGES', [O(talk, '*'), F(site, 'NOTES')], null, 'talk comments chat feedback notes hide delete reply'),
      P('makers', 'PEOPLE', [O(makers, '*'), F(site, 'LINKED')], null, 'makers users codes animals contact links email')]],
    ['islands', 'ISLANDS', 'Printers, pop-ups and how prints look', [P('printers', 'PRINTERS', [O(printers, '@isle'), F(printers, 'PAIR AN ISLAND'), F(printers, 'BUILDS'), R(site, 'TOUCH SCREENS'), R(printers, 'THE JOINED SLIP')], null, 'broken offline not working paper wifi wi-fi connect pair add new test turn off restart address map where finder keeper build touch screen token number name passes'),
      P('popups', 'POP-UPS', [O(popups, 'NEW POP-UP', '@pop'), R(popups, 'TEMPLATES')], null, 'event market weekend qr code poster link desk host donate animals logo private'),
      P('tune', 'PRINT LOOK', [O(site, 'TONE'), F(site, 'TEXT TEST', 'PRINT QUALITY', 'STYLES · MOD PACKS'), R(site, 'PRINTER DARKNESS', 'TEST LOG')], null, 'dark darker light lighter pale faint grey quality words size font curve strip calibration speed style receipt mod pack')]],
    ['teach', 'TEACH', 'Courses, cards and lists', [P('courses', 'COURSES', [O(site, 'COURSES'), F(printers, 'CLASS')], null, 'week weeks question slides slip marks students class rmit fashion sustainable'),
      P('wild', 'CARDS AND LISTS', [O(site, 'LAN PARTIES'), F(site, 'WILD AXIS', 'BOOK CLUB LISTS')], null, 'events gatherings books reading wild axis lan'), P('pinetum', 'PINETUM', [O(pinetum, '*')], null, 'conifers trees verified id hide lists blocks species copies snapshot restore')]],
    ['site', 'SITE', 'What the site shows and says', [P('home', 'FRONT PAGE', [O(home, 'CARDS'), F(home, 'OPENER', 'SHOWCASE', 'SPECIES LIST', 'BUSINESS CARD'), F(stations, 'CARD PICTURES', 'PHOTOS'), R(home, 'LOOK'), R(stations, 'CARDS · AS TEXT', 'PHOTOGRAPHS'), R(site, 'MOTION AND PHREAK')], null, 'home homepage cards news radio bluepaper order size hide show logo first card opener partners pictures photos motion'),
      P('first', 'FIRST VISIT', [F(label, 'THE LABEL'), F(site, 'NOTICE'), F(label, 'CARD NOTES'), F(site, 'START AND BOOTH', 'COUNTRY', 'DEVICES'), R(label, 'ETHICS AND AI DISCLOSURE')], null, 'welcome popup message announcement booth photo film label notice country acknowledgement unlock earned ethics disclosure checklist'),
      P('words', 'WORDS', [O(site, 'EVERY LINE'), F(stations, 'INTENTION AND W.I.S.H. · THE WORDS'), R(stations, 'BOARD 01 · THE TEMPLATE')], null, 'text copy sentence rename translate wish intention first board'),
      P('map', 'MAP', [O(stations, 'LIVING', 'THE MOON'), F(stations, 'CITIES AND DATA PACKS'), R(stations, 'THE BUOY')], null, 'wildlife moon city cities buoy'), P('species', 'SPECIES', [O(species, '*')], null, 'animals birds plants wildlife kinds field list'),
      P('posts', 'BLOG', [O(posts, '*'), F(site, 'BLOG', 'BLOG · THE TWELVE CURATIONS'), R(site, 'PORTFOLIO · SOURCES')], null, 'post article write publish draft portfolio topics sources')]],
    ['keep', 'KEEP', 'Backups, resets, help and your manual', [P('data', 'BACKUP', [O(data, 'BACKUP AND REBUILD'), F(data, 'BRING A BACKUP BACK', 'DOWNLOAD')], null, 'data export download save copy zip restore rebuild sheet csv'),
      P('reset', 'RESET', [O(site, 'BACK TO THE BASE VERSION'), F(site, 'DRAFTS IN THIS BROWSER', 'THIS BROWSER')], null, 'wipe start again fresh clear delete everything original'), P('guide', 'HOW DO I', [O(guide, '*'), O(manual, 'THE MANUAL'), F(manual, 'UPLOAD ZIP')], null, 'help guide manual book instructions steps password upload')]]
  ];
  const ICON = { today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
    islands: '<rect x="3" y="8" width="8" height="8"/><circle cx="17" cy="12" r="4"/>', teach: '<path d="M4 6h12v14H4z"/><path d="M8 3h12v14"/>',
    site: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>', keep: '<path d="M3 7h18v4H3z"/><path d="M5 11v9h14v-9M10 15h4"/>' };
  /* a line on what each page is for, under its heading */
  const ABOUT = { overview: 'What is true now, what waits for you, and everyday jobs.', opening: 'Who can print, who sees what people make, and who can join.', use: 'How far visitors get, step by step. Counts only, never who.',
    waiting: 'What people sent. Approve, refuse or archive each one.', places: 'Places visitors suggest, and the ones you have added to the map.', talk: 'What people say on the site, and the feedback they send from a card.', makers: 'Everyone who has made something, by their code. Press one to see what they sent.',
    printers: 'Whether each printer is working, and everything it may do.', popups: 'A page for one place and one weekend, with its own link and QR.', tune: 'Lighter or darker prints, and tests to compare on paper.',
    courses: 'The weekly cards for each course, and the class list.', wild: 'LAN parties, the Wild Axis cards and the book club.', pinetum: 'Trees met in the pinetum, its own lists, and copies of its record.',
    home: 'The cards on novel.global: their order, size, words and pictures.', first: 'What someone meets the first time they come.', words: 'Any line on the site, in your own words.', map: 'What shows on the map. Add one place under INBOX → PLACES.', species: 'Every kind of life the devices have met, newest first.', posts: 'Your posts, their topics and the sources.',
    data: 'Keep a copy of everything, or bring one back.', reset: 'Put parts of the site back to how they were built.', guide: 'Steps for each job, and your manual.' };
  /* a section's heading as it reads. Its own name (the key above, and in every old link and path) never changes */
  const NAME = { 'SENT WITHOUT A PRINT': 'PIECES SENT WITH NO PRINTER', 'ALL OPEN': 'USING THE SITE WITHOUT PRINTING', 'OPEN JOINING': 'NEW ISLANDS JOINING', MAKING: 'NEW CARDS PEOPLE BUILD', 'THE EXAMPLE · ITS POSTER AND BOARD 00': 'THE EXAMPLE BOARD', CODES: 'WHAT MAKES A CODE REAL', 'CODE WORDS': 'WORDS SHOWN WITH A CODE', MESH: 'RADIO PRINTING', 'CONIFER PRINT': 'PRINTING FROM THE PINETUM',
    NOTES: 'FEEDBACK FROM CARDS', LINKED: 'CONTACT DETAILS PEOPLE LEFT', BUILDS: 'WHAT KEEPERS CAN CHANGE', 'THE JOINED SLIP': 'WI-FI PRINT', TONE: 'DARKER OR LIGHTER', 'STYLES · MOD PACKS': 'RECEIPT STYLES', 'BRING IN PLACES': 'ADD MANY PLACES',
    OPENER: 'FIRST CARD', PHOTOS: 'PICTURE CREDITS AND LINKS', 'CARDS · AS TEXT': 'CARDS AS TEXT', PHOTOGRAPHS: 'PHOTO STORAGE', 'MOTION AND PHREAK': 'MOVEMENT', 'START AND BOOTH': 'FIRST SCREEN AND PHOTO BOOTH', COUNTRY: 'ACKNOWLEDGEMENT OF COUNTRY', DEVICES: 'WHAT OPENS WHEN',
    'INTENTION AND W.I.S.H. · THE WORDS': 'INTENTION AND W.I.S.H. WORDS', 'BOARD 01 · THE TEMPLATE': 'THE FIRST BOARD EVERYONE GETS', LIVING: 'WILDLIFE ON THE MAP', 'CITIES AND DATA PACKS': 'CITIES', 'THE BUOY': 'RADIO BUOY DRAWING', 'BLOG · THE TWELVE CURATIONS': 'BLOG TOPICS', 'PORTFOLIO · SOURCES': 'SOURCES LIST',
    'BACKUP AND REBUILD': 'BACK UP', 'BRING A BACKUP BACK': 'RESTORE A BACKUP', 'BACK TO THE BASE VERSION': 'PUT PARTS BACK TO THE ORIGINAL', 'UPLOAD ZIP': 'REPLACE THE MANUAL' };
  const KEY_OF = Object.fromEntries(Object.entries(NAME).map(([k, v]) => [v, k]));
  const nameUp = r => r.querySelectorAll('h3:not(.name)').forEach(h => { const k = h.dataset.key || h.textContent.trim(); h.dataset.key = k; if (NAME[k] && h.textContent.trim() === k) h.textContent = NAME[k]; });
  /* how a folded part is set now, read from the settings, beside its name */
  const jof = v => { try { return JSON.parse(v || '{}') || {}; } catch (e) { return {}; } }, onOff = v => (v ? 'On' : 'Off'), seenBy = v => (v ? 'Shown' : 'Hidden');
  const GAPS = [[0, 'No wait'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes'], [600, '10 minutes']];
  const VAL = { 'SENT WITHOUT A PRINT': s => (s.sendLive ? 'Shown at once' : 'Wait for you'), 'ALL OPEN': s => (s.allOpen !== false ? 'Open to everyone' : 'Needs a print first'), 'OPEN JOINING': s => (s.openJoin ? 'By themselves' : 'Wait for you'), 'GHOST ISLANDS': s => onOff(s.ghostOn), 'TIME BETWEEN PRINTS': s => (GAPS.find(g => g[0] === +(s.printGap || 0)) || GAPS[0])[1],
    CODES: s => (s.access === 'pop' ? 'Only a print' : 'A print or a ghost island'), MAKING: s => (s.sandbox !== false ? 'Go up at once' : 'Wait for you'), 'THE EXAMPLE · ITS POSTER AND BOARD 00': s => seenBy(s.exampleShow), MESH: s => onOff(s.meshOn), 'CONIFER PRINT': s => onOff(s.coniferPrint), 'TOUCH SCREENS': s => onOff(s.touchOn),
    BUILDS: s => { const d = jof(s.builds).def || 'full'; return Array.isArray(d) ? 'Your own choice' : d === 'simple' ? 'The simple set' : 'Everything'; }, 'PRINT QUALITY': s => ({ soft: 'Soft', crisp: 'Crisp', bold: 'Bold', screen: 'Screen', graphic: 'Graphic' })[jof(s.printq).preset] || 'Crisp', 'THE LABEL': s => onOff(jof(s.label).on), NOTICE: s => (jof(s.notice).off ? 'Hidden' : 'New visitors only'), 'CARD NOTES': s => seenBy(jof(s.notes).on !== false), COUNTRY: s => seenBy(!jof(s.country).off),
    DEVICES: s => ({ open: 'All open', closed: 'Closed' })[jof(s.gates).mode] || 'One by one', 'ETHICS AND AI DISCLOSURE': s => (!s.note ? 'Not written' : s.notePub === '1' ? 'Anyone can read it' : 'Only by its link'), PHOTOGRAPHS: s => (s.lowRes ? 'Small copies only' : 'Full size kept'), 'MOTION AND PHREAK': s => ({ calm: 'Calm', chaos: 'Chaos' })[s.fx] || 'As built', 'THE BUOY': s => (s.buoyScrap ? 'Found objects' : 'Plain'), BLOG: s => seenBy(s.blogShow), OPENER: null };
  /* the old addresses, each to its page, the part on it, and which pieces: every saved link and every path in the manual still opens */
  const ALIAS = { shown: ['waiting', '', 'shown'], refused: ['waiting', '', 'refused'], deleted: ['waiting', '', 'deleted'], rules: ['opening'], showing: ['opening', 'WHO SEES WHAT PEOPLE MAKE'], timing: ['opening', 'TIME BETWEEN PRINTS'], builds: ['printers', 'BUILDS'], touch: ['printers', 'TOUCH SCREENS'], slip: ['printers', 'THE JOINED SLIP'], finder: ['printers', 'WHERE IT IS'],
    quality: ['tune', 'PRINT QUALITY'], styles: ['tune', 'STYLES · MOD PACKS'], label: ['first', 'THE LABEL'], devices: ['first', 'DEVICES'], look: ['first', 'DEVICES'], boards: ['words', 'BOARD 01 · THE TEMPLATE'], pictures: ['home', 'CARD PICTURES'], cards: ['home', 'CARD PICTURES'], bookclub: ['wild', 'BOOK CLUB LISTS'], lan: ['wild', 'LAN PARTIES'], manual: ['guide', 'THE MANUAL'] };
  const aim = id => { const a = ALIAS[id]; return a ? { page: a[0], mark: a[1] || '', view: a[2] || '' } : { page: id, mark: '', view: id === 'waiting' ? 'waiting' : '' }; };
  const pageOf = id => { id = ALIAS[id] ? ALIAS[id][0] : id; for (const g of NAV) for (const p of g[3]) if (p.id === id) return [g, p]; return null; };
  /* the old names, from a render saving and showing itself again: the page it is on, else the first that holds it */
  const FN_OF = { site, stations, label, printers };
  const pagesOf = fn => NAV.flatMap(g => g[3]).filter(p => p.parts.some(x => x.fn === fn));
  /* where a section no page names still shows, so nothing is ever lost */
  const REST = new Map([[site, 'opening'], [printers, 'printers'], [label, 'first'], [stations, 'map'], [home, 'home'], [popups, 'popups'], [data, 'data']]);
  const restOf = fn => { const id = REST.get(fn); return (id && pageOf(id)[1]) || pagesOf(fn)[0]; };
  const claimed = new Map(); NAV.forEach(g => g[3].forEach(p => p.parts.forEach(x => { if (x.key !== '*') { const s = claimed.get(x.fn) || new Set(); s.add(x.key); claimed.set(x.fn, s); } })));
  function headOf(n) { if (!n || !n.matches || n.matches('h2, h3.set-g')) return ''; const h = n.matches('h3') ? n : n.querySelector('h3'); return h ? h.dataset.key || h.textContent.trim() : ''; }
  function navDraw() {
    const [g0] = pageOf(tab) || NAV[0], badge = k => k ? el('i', { class: 'n', 'data-n': k }) : null;
    $('#tabs').replaceChildren(...NAV.flatMap(g => [el('button', { type: 'button', class: 'grp' + (g === g0 ? ' at' : ''), 'data-grp': g[0], title: g[2], 'aria-expanded': g === g0 ? 'true' : 'false', text: g[1] }, g !== g0 && g[3].some(p => p.n) ? badge('g-' + g[0]) : null),
      el('div', { class: 'pages', hidden: g !== g0 }, ...g[3].map(p => el('button', { type: 'button', 'data-tab': p.id, class: p.id === tab ? 'on' : '', title: ABOUT[p.id] || '', text: p.name }, badge(p.n))))]));
    $('#bar').replaceChildren(...NAV.map(g => { const b = el('button', { type: 'button', 'data-grp': g[0], class: g === g0 ? 'on' : '', title: g[2], 'aria-label': g[1] }); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[g[0]] + '</svg>'; b.append(el('span', { text: g[1] })); const bn = badge(g[3].some(p => p.n) ? 'g-' + g[0] : null); if (bn) b.append(bn); return b; }));
    $('#subs').replaceChildren(...g0[3].map(p => el('button', { type: 'button', 'data-sub': p.id, class: p.id === tab ? 'on' : '', text: p.name }, badge(p.n))));
    const on = $('#subs .on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' }); paintBadges(); }
  /* the page asked for: the hash changes (so back and forward work, and a link can name a page), and the change draws it */
  const go = t => { if (location.hash === '#' + t) show(t, true); else location.hash = t; };
  /* ───────── unsaved: a section typed in shows it, a key at the foot saves it, and leaving asks first. A switch that saves by itself
     (data-auto) is never unsaved ───────── */
  const dirty = () => main.querySelector('section.dirty, form.dirty');
  /* which part a press came from, so its save is checked against what that part was drawn from */
  ['click', 'change'].forEach(k => document.addEventListener(k, e => { let n = main.contains(e.target) ? e.target : null; while (n && !n._st) n = n.parentElement; FROM = n; }, true));
  function pend() { const d = dirty(), b = $('#pend'); if (!b) return; b.hidden = !d || !saveKey(d); }
  const saveKey = s => s.querySelector('[data-save]:not([disabled])') || [...s.querySelectorAll('button')].find(b => /^SAVE$/.test(b.textContent.trim()) && !b.disabled);
  const leaveOk = () => !dirty() || confirm('Some changes on this page are not saved. Leave without saving them?');
  main.addEventListener('input', e => { if (e.target.closest('[data-auto]') || e.target.closest('.tools') || e.target.type === 'file') return; const s = e.target.closest('section.ed, section.printer, form.ed'); if (s) { s.classList.add('dirty'); pend(); } if (e.target.tagName === 'TEXTAREA') grow(e.target); });
  main.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = b.closest('.dirty'); if (s && (b === saveKey(s) || b.dataset.save != null || /^(SAVE|PUBLISH|UPDATE)\b/.test(b.textContent.trim()))) { SAVING = s; s.classList.remove('dirty'); pend(); } }, true);
  addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
  /* words to read: a hint is one line until tapped, so the page reads as its controls; tapping it again folds it */
  main.addEventListener('click', e => { const h = e.target.closest('.hint, section > p.note, section > .note'); if (!h || e.target.closest('a, button, input, select, textarea')) return; if (h.scrollHeight > h.clientHeight + 2 || h.classList.contains('open')) { e.preventDefault(); h.classList.toggle('open'); } });
  /* a part left out of a row (null) once printed the word: gone */
  const unNull = r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), dead = []; while (w.nextNode()) if (/^(?:null|undefined)+$/.test(w.currentNode.textContent)) dead.push(w.currentNode); dead.forEach(n => n.remove()); };
  /* a folded part: one row, its name and how it is set now; pressed, it opens, and stays open while this tab is */
  const OPENED = new Set();
  function foldUp(x) { const h = x.querySelector(':scope > h3'); if (!h) return; const key = headOf(x), at = key + '|' + (x.dataset.isle || x.dataset.pop || ''), n = h.nextElementSibling; x.classList.add('fold'); if (n && n.matches('.hint, .note')) n.classList.add('tease');
    const v = VAL[key] ? VAL[key](ST) : ''; if (v) h.after(el('span', { class: 'val', text: v }));
    const k = el('button', { type: 'button', class: 'fk', 'aria-label': 'Show or hide ' + h.textContent.trim().toLowerCase() }); h.append(k); const set = on => { x.classList.toggle('open', on); k.setAttribute('aria-expanded', on ? 'true' : 'false'); }; set(OPENED.has(at));
    x._fold = on => { set(on); OPENED[on ? 'add' : 'delete'](at); if (on) x.querySelectorAll('textarea').forEach(grow); };
    x.addEventListener('click', e => { if (x.classList.contains('open') ? !h.contains(e.target) || onSec(e, h) : e.target.closest('h3') === h && onSec(e, h)) return; e.stopPropagation(); x._fold(!x.classList.contains('open')); }); }
  /* the § beside a heading is the manual's */
  function onSec(e, h) { if (!h.dataset.book || !bkOn() || e.target.closest('.fk')) return false; const r = document.createRange(); r.selectNodeContents(h.firstChild); const rs = [...r.getClientRects()], l = rs[rs.length - 1]; return !!l && e.clientX > l.right + 2 && e.clientX <= l.right + 140 && e.clientY >= l.top; }
  main.addEventListener('toggle', e => { if (e.target._k) SEEN.set(e.target._k, e.target.open); if (e.target.open) e.target.querySelectorAll('textarea').forEach(grow); }, true);
  /* a path in a line of help (ISLANDS → PRINTERS) is a link to that page, in the manual and here */
  function pathLinks(d, root, all) { const tw = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.data.includes('→') && n.parentElement && !n.parentElement.closest('a, script, style, textarea, pre, button, nav, select') && (all || n.parentElement.closest('.hint, .lede, .guide, .opt span')) ? 1 : 3) }), ns = [];
    while (tw.nextNode()) ns.push(tw.currentNode);
    ns.forEach(n => { const t = n.data, f = d.createDocumentFragment(); let m, last = 0, any = false; PATH_RE.lastIndex = 0;
      while ((m = PATH_RE.exec(t))) { const s = m[0].replace(/[.\s]+$/, ''); if (!adminAt(s)) continue; any = true; f.append(t.slice(last, m.index));
        const a = d.createElement('a'); a.className = 'ng-go'; a.href = '/admin#go=' + encodeURIComponent(s); a.dataset.go = s; a.textContent = s; f.append(a); last = m.index + s.length; }
      if (any) { f.append(t.slice(last)); n.replaceWith(f); } }); }
  main.addEventListener('click', e => { const a = e.target.closest('a.ng-go'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); bkAdmin(a.dataset.go); });
  /* a text box as tall as its words, on a phone and a desk alike (one folded away waits until it is opened) */
  const grow = t => { if (!t.offsetParent) return; t.style.height = 'auto'; t.style.height = Math.min(window.innerHeight * 0.7, t.scrollHeight + 2) + 'px'; };
  /* ───────── FIND: every page, every heading and every label seen, by any word; a page learns its own words each time it is drawn ───────── */
  let IDX = {}; try { localStorage.removeItem('da.admin.idx'); IDX = JSON.parse(localStorage.getItem('da.admin.idx2') || '{}') || {}; } catch (e) { IDX = {}; }
  function learn(id) { const w = new Set(); if (id === 'overview' || id === 'guide') { delete IDX[id]; return; } main.querySelectorAll('h3, label, .check, button, th, summary, .r-cd > b').forEach(n => { const t = (n.firstChild && n.firstChild.nodeType === 3 ? n.firstChild.textContent : [...n.childNodes].map(c => c.textContent).join(' ')).trim(); if (t && t.length < 60 && !/^\d+$/.test(t)) w.add(t); });
    IDX[id] = [...w].slice(0, 300); try { localStorage.setItem('da.admin.idx2', JSON.stringify(IDX)); } catch (e) { /* this visit */ } }
  const wordsIn = t => String(t).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^A-Z0-9.]+/).filter(Boolean), SKIP = new Set('HOW DO I THE A AN TO MY IS IT OF ON IN FOR CAN WHERE WHAT AND CHANGE'.split(' '));
  function findIn(q) { const all = wordsIn(q); if (q.trim().length < 2) return []; const ws = all.filter(w => !SKIP.has(w) && (all.length < 2 || !/^\d+$/.test(w))), need = ws.length ? ws : all; if (!need.length) return [];
    const has = (t, w) => wordsIn(t).some(x => x.startsWith(w)), every = ts => need.every(w => ts.some(t => has(t, w))), full = q.trim().toUpperCase(), out = [];
    /* on each page: its name, then its headings (as they read, and their old names), then other words for it, then every label it was seen to hold */
    NAV.forEach(g => g[3].forEach(p => { const heads = p.parts.filter(x => /^[^*@]/.test(x.key)).flatMap(x => [x.key, NAME[x.key]]).filter(Boolean), old = Object.keys(OLDP).filter(k => (aim(OLDP[k][0]).page) === p.id), secs = (BOOK[p.id] || []).map(n => '§' + n), seen = IDX[p.id] || [], more1 = p.more ? p.more.split(' ') : [];
      const say = k => KEY_OF[k] || k; let r = null; if (every([p.name])) r = [p.name === full ? 0 : 1, '']; else { const h = heads.find(t => every([t])) || (/^§/.test(full) && secs.find(t => t === full)); if (h) r = [2, say(h)]; else { const o = old.find(t => every([t])); if (o) r = [2.5, OLDP[o][1] || aim(OLDP[o][0]).mark]; else { const l = seen.find(t => every([t])); if (l) r = [3.5, l]; if (!l || r[0] > 3) { if (every([p.name, ...heads, ...more1])) r = [3, l || heads.find(t => need.some(w => has(t, w))) || '']; else if (!l && every([p.name, ...heads, ...more1, ...seen])) r = [4, seen.find(t => need.some(w => has(t, w))) || '']; } } } }
      if (r) out.push({ p, g, hit: r[1], score: r[0] }); }));
    const how = G.map(([t, w]) => ({ how: t, w })).filter(x => every([x.how, x.w])).slice(0, 2).map(x => ({ ...x, score: /^\s*how\b/i.test(q) ? -1 : 2.2 }));
    return [...out.sort((a, b) => a.score - b.score).slice(0, 7), ...how].sort((a, b) => a.score - b.score); }
  let FIND_T = '';
  function findUI() { const f = $('#find'), list = $('#found'); if (!f || f.dataset.on) return; f.dataset.on = '1';
    const draw = () => { const r = findIn(f.value), mh = bkFind(f.value); list.hidden = !r.length && !mh.length && !f.value.trim();
      list.replaceChildren(...r.map(x => x.how ? el('button', { type: 'button', 'data-to': 'guide', 'data-hit': x.how }, el('b', { text: x.how }), el('span', { text: 'Steps, under HOW DO I' })) : el('button', { type: 'button', 'data-to': x.p.id, 'data-hit': x.hit }, el('b', { text: x.p.name }), el('span', { text: x.g[1] + (x.hit ? ' · ' + (NAME[x.hit] || x.hit) : '') }), bkOn() && BOOK[x.p.id] ? el('i', { class: 'sec', 'data-sec': BOOK[x.p.id][0], title: 'In the manual', text: '§' + BOOK[x.p.id][0] }) : null)),
        ...mh.map(x => el('button', { type: 'button', class: 'bk', 'data-sec': x.id }, el('b', { text: (x.n ? '§' + x.n + '  ' : '') + x.t }), el('span', { text: 'MANUAL' }))),
        ...(r.length || mh.length ? [] : [el('p', { class: 'note', text: f.value.trim().length > 1 ? 'Nothing by those words. Try another, or look under KEEP → HOW DO I.' : '' })])); };
    f.addEventListener('input', draw); f.addEventListener('focus', () => { draw(); if (bkOn() && !BK.idx) bkIndex().then(() => { if (document.activeElement === f) draw(); }); });
    f.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = list.querySelector('button'); if (b) b.click(); } if (e.key === 'Escape') { f.value = ''; list.hidden = true; f.blur(); } });
    list.addEventListener('click', e => { const s = e.target.closest('[data-sec]'); if (s) { f.value = ''; list.hidden = true; f.blur(); document.body.classList.remove('finding'); bkGo(s.dataset.sec); return; } const b = e.target.closest('[data-to]'); if (!b) return; FIND_T = b.dataset.hit; f.value = ''; list.hidden = true; f.blur(); document.body.classList.remove('finding'); go(b.dataset.to); });
    document.addEventListener('click', e => { if (!e.target.closest('#found, #find, #findk')) { list.hidden = true; document.body.classList.remove('finding'); } });
    $('#findk').addEventListener('click', () => { document.body.classList.toggle('finding'); if (document.body.classList.contains('finding')) setTimeout(() => f.focus(), 30); }); }
  /* after FIND: the place on the page with that word, brought into view for a moment */
  function findMark() { const q = FIND_T.toUpperCase(); FIND_T = ''; if (!q) return; const bk = /^§(.+)$/.exec(q), n = bk ? [...main.querySelectorAll('h3[data-book]')].find(x => x.dataset.book === bk[1]) : ([...main.querySelectorAll('h3')].find(x => headOf(x).toUpperCase() === q || (x.dataset.key || '') === q) || [...main.querySelectorAll('h3, label, .check, button, th, summary, .hint')].find(x => x.textContent.toUpperCase().includes(q))); if (!n) return;
    for (let d = n.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; for (let fo = n.closest('.fold'); fo; fo = fo.parentElement.closest('.fold')) fo._fold(true);
    n.scrollIntoView({ block: 'center' }); const s = n.closest('section, form, .card') || n; if (n.closest('summary')) n.closest('details').open = true; s.classList.add('found'); setTimeout(() => s.classList.remove('found'), 2200); }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'), g = e.target.closest('[data-grp]'); if (b) go(b.dataset.tab); else if (g) toGroup(g.dataset.grp); });
  $('#subs').addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (b) go(b.dataset.sub); });
  const toGroup = id => { const g = NAV.find(x => x[0] === id), cur = pageOf(tab); go(cur && cur[0] === g ? g[3][0].id : (g[3].find(p => p.id === LAST[g[0]]) || g[3][0]).id); };
  $('#bar').addEventListener('click', e => { const b = e.target.closest('[data-grp]'); if (b) toGroup(b.dataset.grp); });
  /* each group opens on the page last seen in it */
  const LAST = {}; addEventListener('hashchange', () => { const c = pageOf(tab); if (c) LAST[c[0][0]] = tab; });
  $('#pend').addEventListener('click', () => { const s = dirty(); if (!s) return; const k = saveKey(s); s.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (k) k.click(); });
  $('#out').addEventListener('click', () => lock('SIGNED OUT'));
  /* a second island's code scanned while this page is open */
  addEventListener('hashchange', () => { if (!KEY) return; if (/pair=/.test(location.hash)) { show('printers', true); return; } const h = location.hash.slice(1); if (pageOf(h) && h !== ADDR) show(h, true); });
  $('#gate').addEventListener('submit', e => { e.preventDefault(); KEY = $('#key').value.trim(); if (!KEY) return; sessionStorage.setItem('da.admin', KEY); open(); });
  window.__adm = { adminAt, findIn, NAV, show, isleState, goesOut }; if (KEY) open();
})();
