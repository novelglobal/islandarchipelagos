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
  /* a word at the foot for a moment: every setting saved says so, and one that did not go through is marked unsaved again */
  let TOLD = 0, SAVING = null;
  function tell(t, bad) { let b = $('#told'); if (!b) { b = el('div', { id: 'told', role: 'status', 'aria-live': 'polite' }); document.body.append(b); } b.textContent = t; b.className = 'on' + (bad ? ' bad' : ''); clearTimeout(TOLD); TOLD = setTimeout(() => { b.className = ''; }, bad ? 5000 : 1600); }
  const unsaved = () => { tell('NOT SAVED · TRY AGAIN', true); if (SAVING && SAVING.isConnected) { SAVING.classList.add('dirty'); pend(); } };
  async function api(path, opt = {}) {
    const keep = path === 'settings' && opt.method === 'POST', r = await fetch('/api/admin/' + path, { cache: 'no-store', ...opt, headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', ...(opt.headers || {}) } }).catch(e => { if (keep) unsaved(); throw e; });
    /* locked only by the password itself: a busy moment (a 503 or 429 from Cloudflare) is an error to try again, never a lock */
    if (r.status === 401 || r.status === 429 || r.status === 503) { const j = await r.clone().json().catch(() => ({}));
      const why = r.status === 401 ? 'WRONG PASSWORD' : r.status === 429 && j.error === 'too many' ? 'TOO MANY TRIES · WAIT TEN MINUTES' : r.status === 503 && /ADMIN_KEY/.test(j.error || '') ? String(j.error).toUpperCase() : '';
      if (why) { lock(why); throw new Error('locked'); } }
    if (keep) { if (r.ok) tell('SAVED'); else unsaved(); }
    if (!r.ok) throw new Error(String(r.status)); return r;
  }
  const when = t => (t ? new Date(t).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  /* a story as it travels: base64url JSON, the same format as a slip's link */
  const unpack = b => { try { return JSON.parse(decodeURIComponent(escape(atob(b.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b.length + 3) % 4))))); } catch (e) { return null; } };

  function lock(note) { KEY = ''; sessionStorage.removeItem('da.admin'); bkLock(); $('#tabs').hidden = true; $('#bar').hidden = true; $('#subs').hidden = true; document.body.classList.remove('in'); main.replaceChildren(gate()); if (note) $('#gate-note').textContent = note; }
  function gate() {
    const f = el('form', { class: 'gate', id: 'gate', onsubmit: e => { e.preventDefault(); KEY = $('#key').value.trim(); if (!KEY) return; sessionStorage.setItem('da.admin', KEY); open(); } },
      el('b', { text: 'Approval' }), el('input', { id: 'key', type: 'password', autocomplete: 'current-password', 'aria-label': 'Password', placeholder: 'Password', required: true }),
      el('button', { type: 'submit', text: 'OPEN' }), el('p', { class: 'note', id: 'gate-note' }));
    return f;
  }
  async function open() { $('#tabs').hidden = false; $('#bar').hidden = false; $('#subs').hidden = false; document.body.classList.add('in'); findUI(); bkInit();
    /* a path from the manual (#go=SITE → HOME): its page, and the switch on it shown */
    if (/^#go=/.test(location.hash)) { let r = null; try { r = adminAt(decodeURIComponent(location.hash.slice(4))); } catch (e) { r = null; } history.replaceState(null, '', '#' + (r ? r.page : 'overview')); if (r) FIND_T = r.mark || ''; }
    const h = location.hash.slice(1); if (/pair=/.test(location.hash)) tab = 'printers'; else if (pageOf(h)) tab = h; else if (FN_OF[h]) tab = pagesOf(FN_OF[h])[0].id; tab = tab || 'overview'; const t = tab; tab = ''; await show(t, true); badges(); quick(); }
  /* two switches, at the top on a desk and on TODAY everywhere: every pop-up off at once (and back on, the same ones), and the label */
  async function quick() {
    const bar = $('#quick'); if (!bar) return; bar.hidden = false;
    const st = await (await api('settings')).json(); let doc = {}; try { doc = st.pops ? JSON.parse(st.pops) : {}; } catch (e) { doc = {}; } doc.pops = Array.isArray(doc.pops) ? doc.pops : [];
    let L = {}; try { L = st.label ? JSON.parse(st.label) : {}; } catch (e) { L = {}; }
    const live = doc.pops.filter(p => p && p.on).length + (st.popOn && !doc.pops.some(p => p.id === 'milkbar') ? 1 : 0);
    const flipPops = async () => { if (live) { if (!confirm('Turn every pop-up off now? Their links say closed until they are on again.')) return; doc.was = doc.pops.filter(p => p && p.on).map(p => p.id); doc.pops.forEach(p => { p.on = false; }); }
      else { const was = Array.isArray(doc.was) ? doc.was : []; if (!was.length) { alert('None were on. Turn one on in POP-UPS.'); return; } doc.pops.forEach(p => { if (was.includes(p.id)) p.on = true; }); delete doc.was; }
      await api('settings', { method: 'POST', body: JSON.stringify({ pops: JSON.stringify(doc), ...(live ? { popOn: false } : {}) }) }); quick(); if (tab === 'popups') show('popups'); };
    const flipLabel = async () => { L.on = !L.on; await api('settings', { method: 'POST', body: JSON.stringify({ label: JSON.stringify(L) }) }); quick(); if (tab === 'first') show('first'); };
    const pair = () => [sw(live, live ? `POP-UPS ON · ${live}` : 'POP-UPS OFF', flipPops, live ? 'Turn every pop-up off now' : 'Turn the pop-ups that were on back on'), sw(L.on, L.on ? 'LABEL ON' : 'LABEL OFF', flipLabel, L.on ? 'Stop showing the label to first visits' : 'Show the label to first visits')];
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
  /* where each page is in the manual (its sections numbered), beside its heading as §; FIND knows the numbers too. One place to renumber */
  const BOOK = { overview: ['21.3', '11.5'], use: ['21.3'], waiting: ['21.4'], shown: ['21.4', '11.4'], refused: ['21.4'], deleted: ['21.4'], places: ['16.2'], talk: ['11.4'], makers: ['6.2'],
    showing: ['21.5', '14.6'], opening: ['21.5', '19.6'], printers: ['21.6', '4.1'], builds: ['6.7', '7.1'], touch: ['4.1'], slip: ['6.9'], popups: ['21.7', '19.1'], finder: ['21.8'],
    quality: ['10.5'], tune: ['10.5'], styles: ['10.6'], timing: ['21.9', '11.6'], home: ['16.7'], first: ['21.10'], words: ['16.6'], boards: ['16.5'], map: ['16.9', '16.1'],
    pictures: ['16.7'], devices: ['16.8'], species: ['16.4', '17.3'], posts: ['16.10'], courses: ['13.5', '13.6'], wild: ['13.7'], bookclub: ['13.8'], lan: ['8.7'], data: ['21.12'], reset: ['21.12'], guide: ['21.12'], manual: ['21.12'] };
  const BOOK_SEC = { 'PAIR AN ISLAND': '3.5', 'OPEN JOINING': '19.6', 'GHOST ISLANDS': '5', 'MESH': '4.3', 'CLASS': '13.6', 'CODES': '6.1', 'THE JOINED SLIP': '6.9', 'BUILDS': '6.7',
    'MAKING': '14.6', 'TIME BETWEEN PRINTS': '11.6', 'TOUCH SCREENS': '4.1', 'COURSES': '13.5', 'LAN PARTIES': '8.7', 'WILD AXIS': '13.7', 'BOOK CLUB LISTS': '13.8' };
  /* drawn beside the heading (data-book), so a heading's own words stay as they are */
  const bookMark = id => { const h = main.querySelector(':scope > h2'), r = BOOK[id]; if (h && r) h.dataset.book = r.join(' · ');
    main.querySelectorAll('h3').forEach(x => { const n = BOOK_SEC[x.textContent.trim()]; if (n) x.dataset.book = n; }); };
  /* a page drawn: each of its parts rendered in turn, a part's sections kept by their heading; its own heading on top */
  let DRAWING = 0;
  async function show(t, nav) {
    if (!nav && FN_OF[t]) { const fn = FN_OF[t], ps = pagesOf(fn); t = ps.some(p => p.id === tab) ? tab : restOf(fn).id; }
    const gp = pageOf(t) || pageOf('overview'), pg = gp[1], same = pg.id === tab;
    if (!same && !leaveOk()) { if (location.hash !== '#' + tab && !/pair=/.test(location.hash)) history.replaceState(null, '', '#' + tab); return; }
    tab = pg.id; navDraw(); const me = ++DRAWING, y = same ? scrollY : 0;
    if (!same) main.replaceChildren(el('p', { class: 'empty', text: 'LOADING' }));
    main.setAttribute('aria-busy', 'true');
    try { const out = []; let whole = pg.parts.length === 1 && !Array.isArray(pg.parts[0]);
      for (const part of pg.parts) { const [fn, keep] = Array.isArray(part) ? part : [part, null];
        await fn(); if (me !== DRAWING) return; const kids = [...main.children];
        if (!keep) { out.push(...kids.filter(n => !(out.length && n.matches('h2, .lede')))); continue; }
        const all = claimed.get(fn), first = restOf(fn) === pg;
        out.push(...kids.filter(n => { const h = headOf(n); return h && (keep.includes(h) || (first && !all.has(h))); })); }
      if (me !== DRAWING) return;
      if (!whole) { out.forEach((n, i) => { if (i && n.matches && n.matches('h2')) n.remove(); }); const h2 = out.find(n => n.matches && n.matches('h2')); const name = pg.name.charAt(0) + pg.name.slice(1).toLowerCase();
        if (h2) h2.textContent = name; else out.unshift(...head(name)); }
      main.replaceChildren(...out); main.removeAttribute('aria-busy'); unNull(main); fold(pg.id); main.querySelectorAll('textarea').forEach(grow); pend(); learn(pg.id); bookMark(pg.id); pathLinks(document, main); if (same) scrollTo(0, y); else scrollTo(0, 0); findMark();
    } catch (e) { main.removeAttribute('aria-busy'); if (e.message !== 'locked') main.replaceChildren(el('p', { class: 'empty', text: 'NO ANSWER · TRY AGAIN' })); }
  }

  /* ───────── species: every kind of life the devices have met, learned from their pulls. In the field list, a kind has its months,
     needs and who to call; with a mark only, it is drawn by its group until it is added to src/field.js ───────── */
  async function species(only) {
    const [j, pack] = await Promise.all([api('species').then(r => r.json()), fetch('/base-db.json').then(r => r.json()).catch(() => ({ field: [] }))]);
    const F = new Set((pack.field || []).map(f => String(f.n || '').toLowerCase())), G = new Set([...F].map(n => n.split(' ')[0]));
    const where = n => { n = String(n || '').toLowerCase(); return F.has(n) || F.has(n.split(/\s+/).slice(0, 2).join(' ')) ? 'FIELD LIST' : G.has(n.split(/\s+/)[0]) ? 'BY ITS GENUS' : ''; };
    const all = j.species || [], wk = Date.now() - 7 * 864e5, mark = all.filter(s => !where(s.n)), fresh = all.filter(s => s.first > wk);
    const SQ = species.q || '', list0 = only === 'new' ? fresh : only === 'mark' ? mark : all, list = SQ ? list0.filter(s => (s.cn + ' ' + s.n + ' ' + (s.ic || '')).toLowerCase().includes(SQ.toLowerCase())) : list0, many = species.more ? 1e9 : 120;
    const pick = (k, text) => el('button', { type: 'button', class: (only || '') === k ? 'on' : '', text, onclick: () => species(k).catch(() => {}) });
    const row = s => el('tr', {}, el('td', {}, s.ph ? el('img', { src: '/api/img?u=' + encodeURIComponent(s.ph), alt: '', loading: 'lazy', style: 'width:40px;height:40px;object-fit:cover;display:block' }) : el('span', { class: 'soft', text: '·' })),
      el('td', { text: s.cn || '—' }), el('td', { class: 'soft', text: s.n }), el('td', { text: (s.ic || '').toUpperCase() }), el('td', { class: 'soft', text: s.g || '' }), el('td', { text: where(s.n) || 'MARK ONLY' }), el('td', { class: 'soft', text: when(s.first) }),
      el('td', {}, el('a', { href: 'https://www.inaturalist.org/taxa/' + s.id, target: '_blank', rel: 'noopener', class: 'note', text: 'INATURALIST ↗' }), el('button', { type: 'button', class: 'no', text: 'REMOVE', onclick: async () => { if (!confirm('Remove this from the kinds met? A device that meets it again does not tell it again.')) return; await api('species/' + s.id, { method: 'POST', body: '{}' }); species(only).catch(() => {}); } })));
    main.replaceChildren(...head('Species'),
      el('p', { class: 'note', text: `${all.length} KINDS MET · ${fresh.length} NEW THIS WEEK · ${mark.length} WITH A MARK ONLY` }),
      el('p', { class: 'hint', text: 'A kind in the field list has its months, its needs and who to call. A kind with a mark only is drawn by its group until it is added to src/field.js, and the sheet below has what to add. A device tells a kind here once, the first time any device meets it. Offline, each device keeps the sightings, photographs and map tiles it has seen (up to 3,000).' }),
      el('div', { class: 'tools' }, (() => { const q = el('input', { class: 'q', type: 'search', placeholder: 'FIND A KIND', 'aria-label': 'Find a kind', value: SQ }); let tm = 0; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { species.q = q.value; species.more = false; species(only).then(() => { const n = main.querySelector('.tools .q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); }); return q; })(), el('span', { class: 'cnt', text: `${list.length} SHOWN` })),
      el('div', { class: 'acts' }, pick('', 'ALL'), pick('new', 'NEW THIS WEEK'), pick('mark', 'MARK ONLY'),
        el('button', { type: 'button', text: 'MARK ONLY (.CSV)', onclick: () => save('novel-global-species-to-add.csv', csv(mark, ['id', 'n', 'cn', 'ic', 'g', 'ph']), 'text/csv') })),
      list.length ? el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['', 'NAME', 'SCIENTIFIC', 'GROUP', 'MARK', 'IN THE ENGINE', 'FIRST MET', ''].map(h => el('th', { text: h })))), el('tbody', {}, ...list.slice(0, many).map(row))) : el('p', { class: 'empty', text: 'NONE YET: THEY ARRIVE AS DEVICES PULL SIGHTINGS' }));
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
    const list = el('ol', { class: 'talk' }), q = el('input', { type: 'search', placeholder: 'FIND', value: pinQ, oninput: e => { pinQ = e.target.value; paint(); } });
    const paint = () => { const n = pinQ.trim().toLowerCase(), rs = recs.filter(r => !n || [r.l, r.no, r.by, r.note, st[r.id]].join(' ').toLowerCase().includes(n));
      list.replaceChildren(...(rs.length ? rs.slice(0, 300).map(r => el('li', { class: 'said' + (st[r.id] === 'HIDDEN' ? ' soft' : '') },
        el('div', { class: 'note', text: [r.l || '?', r.no ? 'NO. ' + r.no : '', r.hm ? r.hm + ' M' : r.ch ? Math.round(r.ch) + ' M' : '', r.by, when(seen(r)), (r.ob || []).length ? r.ob.length + ' SEEN' : '', (r.ph || []).length ? r.ph.length + ' PHOTOS' : '', st[r.id] || 'APPROVED'].filter(Boolean).join(' · ') }),
        (r.ph || []).length ? el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:8px 0' }, ...r.ph.slice(0, 8).map(p => el('img', { src: '/api/pinetum/p-' + p.id + '.jpg', alt: '', loading: 'lazy', style: 'width:72px;height:72px;object-fit:cover;border-radius:6px' }))) : null,
        r.note || (r.ob || []).length ? el('p', { text: [r.note, ...(r.ob || []).slice().sort((a, b) => b.at - a.at).map(o => o.c + (o.t ? ': ' + o.t : ''))].filter(Boolean).join(' · ') }) : null,
        el('div', { class: 'acts' }, ...['VERIFIED', 'NEEDS ID', 'HIDDEN'].map(s => el('button', { type: 'button', class: st[r.id] === s ? 'on' : null, text: s === 'HIDDEN' ? (st[r.id] === s ? 'SHOW' : 'HIDE') : s, onclick: () => mark(r.id, st[r.id] === s ? '' : s) }))))) : [el('p', { class: 'empty', text: 'NOTHING YET' })])); };
    paint();
    /* the lists: what is in now, each block met so far; a file to bring in, shown before it is kept */
    const met = it => it.no ? recs.some(r => r.no && String(r.no) === String(it.no)) : !!(it.l && recs.some(r => r.l === it.l));
    const audit = c => { const by = {}; for (const it of c.items) { const k = it.b || '—'; (by[k] = by[k] || [0, 0])[0]++; if (met(it)) by[k][1]++; } const kinds = new Set(c.items.map(i => i.l).filter(Boolean));
      return el('div', {}, el('p', { class: 'note', text: [c.from, c.items.length + ' TREES', c.blocks.length + ' BLOCKS', kinds.size + ' KINDS', c.items.filter(met).length + ' MET', when(c.at)].filter(Boolean).join(' · ') }),
        el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, el('th', { text: 'BLOCK' }), el('th', { text: 'TREES' }), el('th', { text: 'MET' }), el('th', { text: 'LEFT' }))),
          el('tbody', {}, ...Object.keys(by).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(k => el('tr', {}, el('td', { text: k }), el('td', { text: String(by[k][0]) }), el('td', { text: String(by[k][1]) }), el('td', { text: String(by[k][0] - by[k][1]) })))))); };
    const say = el('p', { class: 'note' }), prev = el('div', {});
    const file = el('input', { type: 'file', accept: '.csv,.tsv,.txt,.json,text/csv,application/json', onchange: async e => { const f = e.target.files && e.target.files[0]; if (!f) return; try { pinNew = pinParse(f.name, await f.text()); prev.replaceChildren(audit(pinNew), el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'KEEP THESE LISTS', onclick: async () => { await api('pinetum', { method: 'POST', body: JSON.stringify({ companion: pinNew }) }); pinNew = null; show('pinetum'); } }))); say.textContent = ''; } catch (x) { say.textContent = 'THAT FILE DID NOT READ'; } } });
    main.replaceChildren(...head('Pinetum'),
      el('section', { class: 'ed' }, el('h3', { text: 'TREES' }), el('small', { class: 'hint', text: 'Every tree met in the pinetum, from every phone, open to all. HIDE takes one away from everyone; VERIFIED and NEEDS ID show beside it.' }), el('div', { class: 'tools' }, q), list),
      el('section', { class: 'ed' }, el('h3', { text: 'LISTS' }), el('small', { class: 'hint', text: 'The pinetum’s own blocks, sections, species and numbered trees, from a spreadsheet (CSV) or JSON. Columns are read by name (number, species, common name, block or section, latitude, longitude, height, planted, notes); every other column is kept as it is. A new file replaces the last.' }),
        comp ? audit(comp) : el('p', { class: 'empty', text: 'NONE YET' }), el('div', { class: 'tools' }, file), prev, say),
      el('section', { class: 'ed' }, el('h3', { text: 'VERSIONS' }), el('small', { class: 'hint', text: 'A copy of the shared record is kept each month, never changed. SNAPSHOT keeps one now.' }),
        el('p', { class: 'note', text: [(j.ways || []).length + ' WAYS CHANGED', (j.snaps || []).length + ' COPIES', j.max ? ((j.size || 0) / 1048576).toFixed(1) + ' OF ' + Math.round(j.max / 1048576) + ' MB' : ''].filter(Boolean).join(' · ') }),
        el('div', { class: 'acts' }, ...(j.snaps || []).slice(-24).reverse().map(x => el('a', { href: '/api/pinetum/snap-' + x.k + '.json', target: '_blank', rel: 'noopener', text: x.k }))),
        /* a copy put back: only what is missing, or everything as it was; the record is kept as it stands first (its own copy, BEFORE), so either can be undone */
        (() => { const all = [...(j.snaps || []).map(x => ['', x.k]), ...(j.before || []).map(x => ['b', x.k])].sort((a, b) => (a[1] < b[1] ? 1 : -1)); if (!all.length) return null;
          const pick = el('select', { 'aria-label': 'COPY' }, ...all.map(([b, k]) => el('option', { value: b + '|' + k, text: (b ? 'BEFORE ' : '') + k }))), out = el('span', { class: 'note' });
          const go = async whole => { const [b, k] = pick.value.split('|'); if (!confirm(whole ? `THE WHOLE RECORD AS IT WAS ON ${k}?` : `PUT BACK WHAT IS MISSING SINCE ${k}?`)) return;
            try { const r = await (await api('pinetum', { method: 'POST', body: JSON.stringify({ back: k, before: !!b, whole }) })).json(); await show('pinetum'); const s = document.getElementById('pin-back'); if (s) s.textContent = `BACK · ${r.n}`; } catch (e) { out.textContent = 'NO ANSWER · TRY AGAIN'; } };
          out.id = 'pin-back'; return el('div', { class: 'tools' }, pick, el('button', { type: 'button', text: 'PUT BACK', onclick: () => go(false) }), el('button', { type: 'button', class: 'no', text: 'AS IT WAS', onclick: () => go(true) }), out); })(),
        el('div', { class: 'tools' }, el('button', { type: 'button', class: 'on', text: 'SNAPSHOT', onclick: async () => { await api('pinetum', { method: 'POST', body: JSON.stringify({ snap: 1 }) }); show('pinetum'); } }))));
  }
  async function talk() {
    const j = await (await api('talk')).json(), all = j.talk || [], secs = [...new Set(all.map(t => t.sec))].sort(), list = talkSec ? all.filter(t => t.sec === talkSec) : all;
    const pick = el('select', { onchange: e => { talkSec = e.target.value; show('talk'); } }, el('option', { value: '', text: 'EVERY TALK' }), ...secs.map(sc => { const o = el('option', { value: sc, text: (sc.startsWith('p.') ? 'POSTER ' + sc.slice(2) : sc).toUpperCase() }); o.selected = sc === talkSec; return o; }));
    const row = t => el('li', { class: 'said' + (t.hidden ? ' soft' : '') }, el('div', { class: 'note', text: [(t.sec.startsWith('p.') ? 'POSTER ' + t.sec.slice(2) : t.sec).toUpperCase(), t.who, kinName(t.kin).toUpperCase(), when(t.at), t.hidden ? 'HIDDEN' : ''].filter(Boolean).join(' · ') }), el('p', { text: (t.k === 'swap' ? '⇄ ' : t.k === 'share' ? '↗ ' : '') + (t.re ? '↳ ' : '') + t.text }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: t.hidden ? 'SHOW' : 'HIDE', onclick: async () => { await api('talk/' + t.id, { method: 'POST', body: JSON.stringify({ action: t.hidden ? 'show' : 'hide' }) }); show('talk'); } }),
        el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: async () => { if (!confirm('Delete this for good?')) return; await api('talk/' + t.id, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); show('talk'); } })));
    main.replaceChildren(...head('Talk'), el('div', { class: 'tools' }, pick), list.length ? el('ol', { class: 'talk' }, ...list.map(row)) : el('p', { class: 'empty', text: 'NOTHING YET' }));
  }

  /* ───────── use: how far people get, step by step, and what is opened and what is not (counts only, never who) ───────── */
  async function use() {
    const j = await (await api('traffic')).json(), rows = j.traffic || [], wk = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), sum = (k, from) => rows.filter(r => r.k === k && (!from || r.day >= from)).reduce((n, r) => n + r.n, 0);
    const PATH = [['open-aura', 'OPENED'], ['eye', 'EYE PRESSED'], ['booth-open', 'BOOTH OPENED'], ['booth-print', 'BOOTH PRINTED'], ['booth-save', 'BOOTH SAVED'], ['lv1', 'LEVEL 1 · PHOTO'], ['disc-0', 'MAP DISC'], ['step-0', 'INTENTION'], ['lv2', 'LEVEL 2 · INTENTION'], ['step-1', 'W.I.S.H.'], ['lv3', 'LEVEL 3 · MADE'], ['step-2', 'ART'], ['step-3', 'PRINT STEP'], ['print', 'PRINT PRESSED'], ['lv4', 'LEVEL 4 · POSTER'], ['plain-ddg', 'PLAIN · DUCKDUCKGO'], ['plain-still', 'PLAIN · NO MOTION'], ['showcase', 'SHOWCASE · 888']];
    const top = Math.max(1, ...PATH.map(([k]) => sum(k, wk)));
    const path = el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['STEP', '7 DAYS', '30 DAYS', 'OF THE STEP BEFORE', ''].map(h => el('th', { text: h })))), el('tbody', {}, ...PATH.map(([k, w], i) => { const n = sum(k, wk), p = i ? sum(PATH[i - 1][0], wk) : 0;
      return el('tr', {}, el('td', { text: w }), el('td', { class: 'mono', text: String(n) }), el('td', { text: String(sum(k)) }), el('td', { class: 'soft', text: i && p ? Math.round(100 * n / p) + '%' : '' }), el('td', {}, el('i', { class: 'bar', style: `display:block;height:6px;background:var(--teal);width:${Math.round(100 * n / top)}%` }))); })));
    const keys = [...new Set(rows.map(r => r.k))].filter(k => k[0] !== '~').sort((x, y) => sum(y, wk) - sum(x, wk));
    const all = el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['WHAT', 'TODAY', '7 DAYS', '30 DAYS'].map(h => el('th', { text: h })))), el('tbody', {}, ...keys.map(k => el('tr', {}, el('td', { text: (TRAFFIC[k] || k).toUpperCase() }), el('td', { text: String(sum(k, new Date().toISOString().slice(0, 10))) }), el('td', { text: String(sum(k, wk)) }), el('td', { text: String(sum(k)) })))));
    /* what the counts say, in a few plain lines: where people stop, what is growing, what is never touched */
    const pct = (n, d) => d ? Math.round(100 * n / d) : 0, prev = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10), sumR = (k, a2, b2) => rows.filter(r => r.k === k && r.day >= a2 && r.day < b2).reduce((n, r) => n + r.n, 0);
    const ins = []; let worst = null; PATH.forEach(([k, w], i) => { if (!i) return; const n = sum(k, wk), p2 = sum(PATH[i - 1][0], wk); if (p2 >= 5 && (!worst || n / p2 < worst[2])) worst = [w, PATH[i - 1][1], n / p2]; });
    if (worst) ins.push(`Most stop between ${worst[1].toLowerCase()} and ${worst[0].toLowerCase()}: ${Math.round(worst[2] * 100)}% go on.`);
    const op = sum('open-aura', wk), bp = sum('booth-print', wk) + sum('booth-save', wk); if (op) ins.push(`${pct(bp, op)}% of visits this week made a booth photo.`);
    const growth = keys.map(k => [k, sum(k, wk), sumR(k, prev, wk)]).filter(r => r[2] >= 3).sort((p, n) => n[1] / n[2] - p[1] / p[2])[0]; if (growth && growth[1] > growth[2]) ins.push(`Rising fastest: ${(TRAFFIC[growth[0]] || growth[0]).toLowerCase()} (${growth[2]} the week before, ${growth[1]} this week).`);
    const quiet = ['desk-open', 'dev-0', 'dev-1', 'dev-2', 'step-3', 'yours'].filter(k => !sum(k, wk)); if (quiet.length) ins.push('Not opened this week: ' + quiet.map(k => (TRAFFIC[k] || k).replace(/-/g, ' ')).join(', ') + '.');
    const days = [...new Set(rows.map(r => r.day))]; const busiest = days.map(d => [d, rows.filter(r => r.day === d && r.k === 'open-aura').reduce((n, r) => n + r.n, 0)]).sort((p, n) => n[1] - p[1])[0]; if (busiest && busiest[1]) ins.push(`Busiest day: ${new Date(busiest[0]).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' })}, ${busiest[1]} visits.`);
    main.replaceChildren(...head('Use'), ins.length ? el('ul', { class: 'insights' }, ...ins.map(t => el('li', { text: t }))) : null, el('h3', { text: 'THE JOURNEY' }), path, el('h3', { text: 'EVERYTHING COUNTED' }), all);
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
      el('p', { class: 'note', text: `LEVEL ${m.lv || 0} · ${m.posts || 0} SENT · FIRST ${when(m.first)} · LAST ${when(m.last)}${m.stage ? ' · ' + String(m.stage).toUpperCase() : ''}` }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: '← MAKERS', onclick: () => show('makers') }), el('button', { type: 'button', class: 'no', text: 'DELETE THIS MAKER', onclick: async () => { if (prompt('Type ' + who + ' to delete this maker: their stories go to the archive, their board posts and their record go.') !== who) return; await api('makers/' + who, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); show('makers'); } })),
      el('h3', { text: 'SENT · ' + st.length }), st.length ? el('div', { class: 'tw' }, el('table', { class: 'makers' }, el('tbody', {}, ...st))) : el('p', { class: 'empty', text: 'NOTHING' }),
      el('h3', { text: 'SAID · ' + tk.length }), tk.length ? el('div', { class: 'tw' }, el('table', { class: 'makers' }, el('tbody', {}, ...tk))) : el('p', { class: 'empty', text: 'NOTHING' }));
  }
  async function makers() {
    const j = await (await api('makers')).json(), list = j.makers || [];
    const rows = list.map(m => el('tr', { class: 'go', onclick: () => maker(m.who) }, el('td', { class: 'mono', text: m.who + (m.kin != null ? ' · ' + kinName(m.kin).toUpperCase() : '') }), el('td', { text: String(m.posts) }), el('td', { text: String(m.shown || 0) }), el('td', { text: m.gone ? String(m.gone) : '' }), el('td', { text: (m.stage || '').toUpperCase() }),
      el('td', { text: moonsAgo(m.last) + ' · ' + moonOf(m.last) }), el('td', { class: 'soft', text: when(m.last) }), el('td', { class: 'soft', text: moonsAgo(m.first) })));
    main.replaceChildren(...head('Makers'),
      list.length ? el('table', { class: 'makers' }, el('thead', {}, el('tr', {}, ...['CODE', 'SENT', 'ON THE SITE', 'TAKEN DOWN', 'STAGE', 'LAST SEEN', 'DATE', 'FIRST SEEN'].map(h => el('th', { text: h })))), el('tbody', {}, ...rows)) : el('p', { class: 'empty', text: 'NO ONE YET' }));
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
  async function act(id, action, card) {
    if (action === 'purge' && !confirm('Delete this for good? It cannot be brought back.')) return;
    await api('stories/' + id, { method: 'POST', body: JSON.stringify({ action }) });
    card.querySelector('.acts').replaceChildren(el('span', { class: 'done', text: { show: 'SHOWN · AND SENT TO PRINT', refuse: 'REFUSED', delete: 'OFF NOVEL.GLOBAL, IN THE ARCHIVE · IT CAN BE BROUGHT BACK', restore: 'BACK IN WAITING', purge: 'DELETED FROM NOVEL.GLOBAL FOR GOOD' }[action] || 'DONE' }));
    badges();
  }
  /* the print as it went to the printer: its small one-bit picture ("w,h,base64"), drawn crisp */
  function thumbCanvas(t) { const m = /^(\d+),(\d+),(.+)$/.exec(t || ''); if (!m) return null; const w = +m[1], h = +m[2], bin = atob(m[3]), rb = Math.ceil(w / 8), c = el('canvas', { class: 'thumb' }); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const on = bin.charCodeAt(yy * rb + (xx >> 3)) & (0x80 >> (xx & 7)), i = (yy * w + xx) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = on ? 20 : 250; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); return c; }
  function storyCard(x) {
    const card = el('article', { class: 'card' + (x.kind !== 'story' && x.kind !== 'message' ? ' rec' : '') });
    const dest = x.dest ? `TO ${x.dest.toUpperCase()}` : 'THE BOARD ONLY'; const meta = `${x.code} · ${x.kind.toUpperCase()} · ${when(x.created)} · ${dest}${x.job ? ` · PRINT ${x.job.toUpperCase()}` : ''}${x.who ? ` · BY ${x.who}` : ''}${(() => { let o = {}; try { o = JSON.parse(x.origin || '{}'); } catch (e) { /* none */ } return [o.from ? ' · FROM ' + o.from.toUpperCase() : '', o.city || o.country ? ' · ' + [o.city, o.region, o.country].filter(Boolean).join(', ').toUpperCase() : '', o.dev ? ' · ' + o.dev.toUpperCase() : '', o.stage ? ' · STAGE ' + o.stage.toUpperCase() : '', o.mesh ? ' · MESH: ' + o.mesh : '', x.jobat ? ' · PRINTER ' + x.jobat.toUpperCase() : '', x.kind === 'message' ? ' · DIRECT TO THE PRINTER' : ''].join(''); })()}${x.gone ? ` · TAKEN DOWN BY ITS MAKER ${when(x.gone)} (OFF THE SITE, KEPT HERE)` : ''}`;
    let body;
    if (x.kind === 'story' || x.kind === 'message') {
      const j = unpack(x.body) || {}; const p = j.p || []; const lines = (j.l || []).filter(Boolean);
      body = [el('h3', { text: x.kind === 'message' ? 'MESSAGE · PRIVATE: PRINTS, NEVER ON THE MAP' : `${p[3] || p[4] || 'A life'}` }), el('div', { class: 'meta', text: `${meta} · ${p[5] || ''} ${(+p[0]).toFixed(4)} ${(+p[1]).toFixed(4)}` }),
        typeof j.s === 'string' ? el('p', { text: j.s }) : null, lines.length ? el('ol', {}, lines.map(l => el('li', { text: l }))) : el('p', { class: 'note', text: 'NO LINES' }),
        (j.k || []).length ? el('p', { class: 'note', text: 'RELATIONS · ' + j.k.map(k => k[2]).join(' · ') }) : null, j.o ? el('p', { text: 'NOTE · ' + j.o }) : null, j.y ? el('p', { class: 'note', text: '— ' + j.y }) : null];
    } else if (x.kind === 'example') {
      /* BOARD 00 rewritten: what it holds; shown, it becomes the example everyone sees */
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ } const objs = Array.isArray(j.objects) ? j.objects : [];
      const words = objs.filter(o => typeof o.text === 'string' && o.text.trim()).map(o => o.text.trim().split('\n')[0]).slice(0, 12);
      body = [el('h3', { text: `EXAMPLE · BOARD 00 · ${objs.length} PIECES` }), el('div', { class: 'meta', text: meta }), el('p', { class: 'note', text: 'SHOW MAKES THIS THE EXAMPLE EVERY VISITOR SEES.' }),
        words.length ? el('ol', {}, words.map(w => el('li', { text: w }))) : null];
    } else if (x.kind === 'play') {
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ }
      /* its card: the picture its maker gave it, and its size: big only once novel.global gives it */
      const pic = (() => { const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(j.art || ''); if (!m) return null; const b = atob(m[2]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return el('img', { src: URL.createObjectURL(new Blob([u], { type: m[1] })), alt: 'Its card', style: 'display:block;max-width:180px;max-height:180px;margin:6px 0;border:1px solid currentColor' }); })();
      const szSay = el('span', { class: 'note', text: j.big === 'yes' ? 'BIG CARD' : j.big === 'ask' ? 'ASKS FOR A BIG CARD' : 'SMALL CARD' });
      const sz = (a) => async () => { await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: a }) }); j.big = a === 'big' ? 'yes' : ''; szSay.textContent = a === 'big' ? 'BIG CARD' : 'SMALL CARD'; };
      body = [el('h3', { text: `PLAY · ${j.n || ''}` }), el('div', { class: 'meta', text: meta }), pic,
        el('div', { class: 'acts', style: 'margin:6px 0' }, szSay, el('button', { type: 'button', text: 'BIG', title: 'A big card on novel.global', onclick: sz('big') }), el('button', { type: 'button', text: 'SMALL', title: 'A small card in the showcase', onclick: sz('small') })),
        (() => { /* the showcase, curated: STAR stands it first, a SHELF groups it, OFF keeps its link but out of the showcase */
          const say = el('span', { class: 'note' }), cur = () => { say.textContent = [j.star ? '★ STARRED' : '', j.off ? 'OFF THE SHOWCASE' : '', j.shelf ? 'SHELF · ' + j.shelf : ''].filter(Boolean).join(' · ') || 'IN THE SHOWCASE'; };
          const act = (a, extra) => async () => { const r = await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: a, ...(extra || {}) }) }); const k = await r.json(); if (r.ok) { j.star = k.star ? 1 : 0; j.off = k.off ? 1 : 0; j.shelf = k.shelf || ''; cur(); } };
          const shf = el('input', { maxlength: 16, placeholder: 'SHELF', 'aria-label': 'Its shelf', value: j.shelf || '', style: 'width:9em;text-transform:uppercase' }); cur();
          return el('div', { class: 'acts', style: 'margin:6px 0' }, say, el('button', { type: 'button', text: 'STAR', title: 'First in the showcase', onclick: () => act(j.star ? 'unstar' : 'star')() }),
            el('button', { type: 'button', text: 'OFF', title: 'Out of the showcase (its link still opens it); again to put it back', onclick: () => act(j.off ? 'on' : 'off')() }),
            shf, el('button', { type: 'button', text: 'SHELF', title: 'Group it under this shelf; empty takes it off any', onclick: () => act('shelf', { shelf: shf.value })() })); })(),
        el('pre', { class: 'note', style: 'max-height:260px;overflow:auto;white-space:pre-wrap', text: String(j.src || '').slice(0, 40000) })];
    } else if (x.kind === 'cells') {
      /* a pack of cells: its title, who sent it, and every cell, to check before it goes on the map */
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ } const cells = Array.isArray(j.cells) ? j.cells : [];
      body = [el('h3', { text: `CELLS · ${j.title || 'A pack'} · ${cells.length}` }), el('div', { class: 'meta', text: `${meta} · AROUND ${x.lat} ${x.lng}` }), j.by ? el('p', { class: 'note', text: '— ' + j.by }) : null,
        el('ol', {}, cells.slice(0, 60).map(c => el('li', { text: `${String(c.k || 'place').toUpperCase()} · ${c.n || ''} · ${(+c.lat).toFixed(4)} ${(+c.lng).toFixed(4)}${c.note ? ' · ' + c.note : ''}${c.url ? ' · ' + c.url : ''}` }))),
        cells.length > 60 ? el('p', { class: 'note', text: `+ ${cells.length - 60} more` }) : null];
    } else {
      let j = {}; try { j = JSON.parse(x.body); } catch (e) { /* shown as it is */ }
      body = [el('h3', { text: `${String(j.type || 'record').toUpperCase()} · ${j.text || (j.tx && j.tx.cn) || ''}` }), el('div', { class: 'meta', text: `${meta} · ${j.lat} ${j.lng}` }), j.who ? el('p', { class: 'note', text: '— ' + j.who }) : null];
    }
    const keys = [];
    const acts = el('div', { class: 'acts' },
      x.status === 'shown' && x.kind === 'story' ? el('button', { type: 'button', class: x.star ? 'on' : '', text: x.star ? '★ STARRED' : '☆ STAR', onclick: async () => { await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: x.star ? 'unstar' : 'star' }) }); show('shown'); } }) : null,
      x.gone ? el('button', { type: 'button', class: 'on', text: 'BACK ON THE SITE', onclick: async () => { await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: 'ungone' }) }); x.gone = null; const fm = card.querySelector('.meta.full'); if (fm) fm.textContent = fm.textContent.replace(/ · TAKEN DOWN BY ITS MAKER.*$/, ''); } }) : null,
      x.status === 'deleted' ? el('button', { type: 'button', class: 'on', text: 'BRING BACK', onclick: () => act(x.id, 'restore', card) }) : null,
      x.status !== 'shown' && x.status !== 'deleted' ? el('button', { type: 'button', class: 'on', text: x.kind === 'message' ? 'PRINT' : 'SHOW', onclick: () => act(x.id, 'show', card) }) : null,
      x.status !== 'refused' && x.status !== 'deleted' ? el('button', { type: 'button', text: 'REFUSE', onclick: () => act(x.id, 'refuse', card) }) : null,
      x.status === 'deleted' ? el('button', { type: 'button', class: 'no', text: 'DELETE FROM NOVEL.GLOBAL FOR GOOD', onclick: () => act(x.id, 'purge', card) }) : el('button', { type: 'button', class: 'no', text: 'TAKE OFF NOVEL.GLOBAL (ARCHIVE)', onclick: () => act(x.id, 'delete', card) }),
      x.status === 'shown' && x.code ? el('button', { type: 'button', text: `ITS TALK (${x.said || 0})`, onclick: () => { talkSec = 'p.' + x.code; show('talk'); } }) : null);
    keys.push(
      x.photo ? el('button', { type: 'button', text: 'PHOTO ↓', onclick: async () => { const r = await api('photos/' + x.id); const a = el('a', { href: URL.createObjectURL(await r.blob()), download: `novel-global-${x.code}.jpg` }); document.body.append(a); a.click(); a.remove(); } }) : null,
      /* the poster as designed, and its own talk: read it, close it (nothing more said there) or open it again */
      x.art ? el('button', { type: 'button', text: 'POSTER ↓', onclick: async () => { const r = await api('art/' + x.id); const a = el('a', { href: URL.createObjectURL(await r.blob()), download: `novel-global-${x.code}-poster.jpg` }); document.body.append(a); a.click(); a.remove(); } }) : null,
      x.status === 'shown' && x.code ? el('button', { type: 'button', class: x.quiet ? 'on' : '', text: x.quiet ? 'TALK CLOSED' : 'CLOSE ITS TALK', onclick: async () => { await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: x.quiet ? 'unquiet' : 'quiet' }) }); show(tab); } }) : null,
      x.full ? el('button', { type: 'button', text: 'ORIGINAL ↓', onclick: async () => { const r = await api('full/' + x.id); const bl = await r.blob(); const a = el('a', { href: URL.createObjectURL(bl), download: `novel-global-${x.code}-original.${extOf(bl.type)}` }); document.body.append(a); a.click(); a.remove(); } }) : null);
    const tc = x.photo ? null : thumbCanvas(x.thumb);
    const [title, full, ...rest] = body; if (full) full.className = 'meta full';
    const brief = el('div', { class: 'meta', text: [x.code, x.kind.toUpperCase(), when(x.created), x.who ? 'BY ' + x.who : '', x.gone ? 'TAKEN DOWN' : '', x.quiet ? 'TALK CLOSED' : ''].filter(Boolean).join(' · ') });
    /* its mesh line and where it came from, each on a line of its own */
    let o = {}; try { o = JSON.parse(x.origin || '{}'); } catch (e) { o = {}; }
    const more = el('div', { class: 'more' }, o.mesh ? el('p', { class: 'mesh', text: 'MESH · ' + o.mesh }) : null, x.jobat ? el('p', { class: 'note', text: 'PRINTER · ' + String(x.jobat).toUpperCase() }) : null);
    /* MORE: the pictures large, every detail, the files and the rest of the keys */
    const big = el('div', { class: 'big' }), drop = el('details', { class: 'drop' }, el('summary', { text: 'MORE' }), big, full || null, ...rest, more, el('div', { class: 'acts' }, ...keys.filter(Boolean)));
    drop.ontoggle = () => { if (!drop.open || big.childElementCount) return; for (const p of [x.photo && 'photos/' + x.id, x.art && 'art/' + x.id].filter(Boolean)) { const im = el('img', { alt: '' }); big.append(im); bigOf(p, true).then(u => { if (u) im.src = u; else im.remove(); }); }
      const t2 = thumbCanvas(x.thumb); if (t2) big.append(t2); };
    const pic = el('button', { type: 'button', class: 'pics', 'aria-label': 'More', onclick: () => { drop.open = !drop.open; } }, tc || el('div', { class: 'nopic' })); if (!tc) picInto(pic, x);
    card.append(pic, el('div', { class: 'body' }, title, brief, acts, drop));
    return card;
  }
  /* ───────── the gallery: a tile for each piece, and a piece opened on its own to answer it ───────── */
  const wordsOf = x => { if (x.kind === 'story' || x.kind === 'message') { const j = unpack(x.body) || {}; return typeof j.s === 'string' ? j.s : ((j.p || [])[3] || ''); } try { const j = JSON.parse(x.body) || {}; return j.text || (j.tx && j.tx.cn) || j.title || ''; } catch (e) { return ''; } };
  function galTile(x, onOpen) {
    const tc = x.photo ? null : thumbCanvas(x.thumb), tp = el('span', { class: 'tp' }, tc || el('i', { class: 'nopic', text: (wordsOf(x) || x.kind).slice(0, 60) })); if (!tc) picInto(tp, x);
    return el('button', { type: 'button', class: 'tile s-' + x.status, onclick: onOpen }, tp,
      el('span', { class: 'tm' }, el('b', { text: x.code || '—' }), el('small', { text: [x.kind.toUpperCase(), when(x.created)].join(' · ') })), x.grp ? el('em', { class: 'tg', text: x.grp.toUpperCase() }) : null);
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
    const shut = () => { box._off(); box.remove(); if (galMoved) { galMoved = false; show(st); } };
    /* its picture: the small one at once, the large one over it when it comes; the next piece's asked for meanwhile */
    const pic = el('div', { class: 'gp' });
    const put = (path, cls, small) => { const im = el('img', cls ? { alt: '', class: cls } : { alt: '' }); if (small) im.src = small; pic.append(im); bigOf(path, true).then(u => { if (u) im.src = u; else if (!small) im.remove(); }); };
    if (x.photo) put('photos/' + x.id, '', PIC.done.get(x.id)); else { const tc = thumbCanvas(x.thumb); pic.append(tc || el('p', { class: 'gw', text: wordsOf(x) || x.kind.toUpperCase() })); }
    if (x.art) put('art/' + x.id, 'art', picPath(x) === 'art/' + x.id ? PIC.done.get(x.id) : '');
    { const n = list[i + 1]; if (n) setTimeout(() => { if (n.photo) bigOf('photos/' + n.id); if (n.art) bigOf('art/' + n.id); }, 300); }
    const say = el('span', { class: 'said' }), words = el('p', { class: 'gw', text: wordsOf(x) });
    let o = {}; try { o = JSON.parse(x.origin || '{}'); } catch (e) { o = {}; }
    const meta = el('p', { class: 'note', text: [x.code, x.kind.toUpperCase(), when(x.created), x.who ? 'BY ' + x.who : '', x.dest ? 'TO ' + x.dest.toUpperCase() : 'NO PRINTER', o.city || o.country ? [o.city, o.country].filter(Boolean).join(', ').toUpperCase() : '', x.jobat ? 'PRINT ' + String(x.jobat).toUpperCase() : ''].filter(Boolean).join(' · ') });
    /* the one place to write: its words (EDIT) or a reply (REPLY), sent with the same key */
    const ta = el('textarea', { rows: 3, maxlength: 280, hidden: true }), send = el('button', { type: 'button', class: 'on', hidden: true }); let mode = '';
    const write = m => { mode = m; ta.hidden = send.hidden = false; ta.value = m === 'edit' ? wordsOf(x) : ''; ta.placeholder = m === 'edit' ? 'ITS WORDS' : 'A REPLY FROM NOVEL.GLOBAL, IN ITS TALK'; send.textContent = m === 'edit' ? 'SAVE ITS WORDS' : 'SEND THE REPLY'; ta.focus(); };
    send.onclick = async () => { const t = ta.value.trim(); if (mode === 'reply' && !t) return; send.disabled = true; try { await post({ action: mode, text: t }); if (mode === 'edit') { words.textContent = t; try { const j = JSON.parse(x.body); j.text = t; x.body = JSON.stringify(j); } catch (e) { /* packed */ } } ta.hidden = send.hidden = true; done(mode === 'edit' ? 'WORDS SAVED' : 'REPLIED IN ITS TALK', false); } catch (e) { done('NOT SAVED', false); } send.disabled = false; };
    const canEdit = x.kind !== 'story' && x.kind !== 'message';
    const A = [
      st !== 'shown' ? ['accept', x.kind === 'message' ? 'PRINT' : 'ACCEPT', 'A', async () => { await post({ action: st === 'deleted' ? 'restore' : 'show' }); if (st === 'deleted') await post({ action: 'show' }); done(x.kind === 'message' ? 'SENT TO PRINT' : 'ON NOVEL.GLOBAL', true); }] : null,
      canEdit ? ['edit', 'EDIT', 'E', () => write('edit')] : null,
      x.code && x.kind !== 'message' ? ['reply', 'REPLY', 'R', () => write('reply')] : null,
      st !== 'deleted' ? ['archive', 'ARCHIVE', 'X', async () => { await post({ action: 'delete' }); done('IN THE ARCHIVE', true); }] : null,
      st !== 'refused' && st !== 'deleted' ? ['decline', 'DECLINE', 'D', async () => { await post({ action: 'refuse' }); done('DECLINED', true); }] : null,
    ].filter(Boolean);
    const run = fn => { if (left) return; Promise.resolve().then(fn).catch(() => { say.textContent = 'NOT SAVED · AGAIN'; say.className = 'said on'; }); };
    const acts = el('div', { class: 'ga' }, ...A.map(([k, t, key, fn]) => el('button', { type: 'button', class: 'g-' + k, title: key, onclick: () => run(fn) }, el('b', { text: t }), el('kbd', { text: key }))));
    /* filed under a portfolio group: kept here only, until the portfolio shows its groups */
    const gs = el('select', { 'aria-label': 'Group' }, el('option', { value: '', text: 'NO GROUP' }), ...groups.map(g => el('option', { value: g, text: g.toUpperCase() })), el('option', { value: '+', text: '+ A NEW GROUP' }));
    gs.value = x.grp && groups.includes(x.grp) ? x.grp : ''; if (x.grp && !groups.includes(x.grp)) { gs.insertBefore(el('option', { value: x.grp, text: x.grp.toUpperCase() }), gs.lastChild); gs.value = x.grp; }
    gs.onchange = async () => { let g = gs.value; if (g === '+') { g = (prompt('THE NEW GROUP\'S NAME') || '').trim().slice(0, 40); if (!g) { gs.value = x.grp || ''; return; } groups.push(g); await api('settings', { method: 'POST', body: JSON.stringify({ groups: groups.join('\n') }) }); gs.insertBefore(el('option', { value: g, text: g.toUpperCase() }), gs.lastChild); gs.value = g; }
      await post({ action: 'group', grp: g }); x.grp = g || null; done(g ? 'IN ' + g.toUpperCase() : 'IN NO GROUP', false); };
    const keys = e => { if (e.target === ta) { if (e.key === 'Escape') { ta.hidden = send.hidden = true; } return; } if (e.key === 'Escape') shut(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (!e.ctrlKey && !e.metaKey && !e.altKey) { const a = A.find(r => r[2] === e.key.toUpperCase()); if (a) { e.preventDefault(); run(a[3]); } } };
    document.addEventListener('keydown', keys);
    const box = el('div', { id: 'gal', role: 'dialog', 'aria-label': 'A piece' },
      el('div', { class: 'gtop' }, el('button', { type: 'button', class: 'gx', 'aria-label': 'Close', text: '×', onclick: shut }), el('span', { class: 'note', text: (i + 1) + ' / ' + list.length }), say,
        el('span', { class: 'gnav' }, el('button', { type: 'button', text: '←', 'aria-label': 'Before', onclick: () => go(-1) }), el('button', { type: 'button', text: '→', 'aria-label': 'Next', onclick: () => go(1) }))),
      el('div', { class: 'gbody' }, pic, el('div', { class: 'gside' }, words, meta, el('label', { class: 'gg' }, 'GROUP', gs), acts, ta, send,
        el('div', { class: 'acts' }, x.full ? el('button', { type: 'button', text: 'ORIGINAL ↓', onclick: async () => { const r = await api('full/' + x.id); const bl = await r.blob(); const a = el('a', { href: URL.createObjectURL(bl), download: `novel-global-${x.code}-original.${extOf(bl.type)}` }); document.body.append(a); a.click(); a.remove(); } }) : null,
          x.status === 'shown' && x.code ? el('button', { type: 'button', text: `ITS TALK (${x.said || 0})`, onclick: () => { shut(); talkSec = 'p.' + x.code; show('talk'); } }) : null))));
    /* a swipe on a phone: left for the next, right for the one before */
    box._off = () => document.removeEventListener('keydown', keys);
    let sx = null; box.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true }); box.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 70 && !e.target.closest('textarea, select')) go(dx < 0 ? 1 : -1); });
    document.body.append(box);
  }
  /* WHO SEES WHAT PEOPLE MAKE: as built, the maker by their code and the members of an open island; EVERYONE puts what is approved
     here in front of every visitor. The same switch as madeShow; it covers stories, posters, photographs and the cards people make */
  async function madeSwitch() {
    const s0 = await (await api('settings')).json(), on = !!s0.madeShow, set = async v => { if (v === on) return; if (v && !confirm('Show everything approved here to every visitor of novel.global?')) return; await api('settings', { method: 'POST', body: JSON.stringify({ madeShow: v }) }); show(tab); };
    return el('section', { class: 'printer made' + (on ? ' on' : '') }, el('h3', { text: 'WHO SEES WHAT PEOPLE MAKE' }),
      el('div', { class: 'acts big' }, el('button', { type: 'button', class: on ? '' : 'on', text: 'THEIR CODE AND THEIR ISLAND', onclick: () => set(false) }), el('button', { type: 'button', class: on ? 'on' : '', text: 'EVERYONE', onclick: () => set(true) })),
      el('small', { class: 'hint open', text: on ? 'Every visitor now sees every story, poster, photograph and made card approved here: on the map, the wall and the nine.' : 'A maker now sees their own pieces by their code, on any device. Members of an open island see what was made there. Nobody else sees them, except cards you star, which show to everyone. Nothing is deleted.' }),
      el('small', { class: 'hint', text: 'You approve each piece under INBOX → WAITING. Whether an island prints before approval is set on each printer, under ISLANDS → PRINTERS.' }));
  }
  async function made() { main.replaceChildren(...head('Showing'), await madeSwitch()); }
  async function stories(st) {
    const r = await api('stories?status=' + st); const { stories: list } = await r.json();
    const clear = st === 'waiting' && list.length ? [el('button', { type: 'button', class: 'no', text: `CLEAR ALL ${list.length} WAITING`, onclick: async () => { if (!confirm(`Refuse and clear all ${list.length} waiting, with their held prints?`)) return; await api('stories/clear', { method: 'POST', body: '{}' }); stories(st); } })] : [];
    const T = { waiting: 'Waiting', shown: 'Shown', refused: 'Refused', deleted: 'Archive' }[st] || st;
    let extra = []; if (st === 'deleted') { const gone = (await (await api('places?status=deleted')).json()).places || []; if (gone.length) extra = [el('h3', { class: 'lbl', text: `ARCHIVED PLACES · ${gone.length}` }), ...gone.map(p => el('article', { class: 'card' }, el('div', {}, el('b', { text: p.n }), el('p', { class: 'note', text: [p.cat, p.what, `${p.lat}, ${p.lng}`].filter(Boolean).join(' · ') }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'BRING BACK', onclick: async () => { await api('places/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'restore' }) }); show('deleted'); } }), el('button', { type: 'button', class: 'no', text: 'DELETE FOR GOOD', onclick: async () => { if (!confirm('Delete this place for good?')) return; await api('places/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'purge' }) }); show('deleted'); } })))))]; }
    const q = el('input', { type: 'search', placeholder: 'SEARCH: WORDS, CODE, MAKER, PLACE, PRINTER', class: 'q' }), so = el('select', {}, ...[['new', 'NEWEST'], ['old', 'OLDEST'], ['kind', 'BY KIND'], ['who', 'BY MAKER'], ['pic', 'WITH A PICTURE FIRST']].map(([v, t]) => el('option', { value: v, text: t })));
    const box = el('div', { class: 'list' }), count = el('span', { class: 'cnt' }), bulk = el('button', { type: 'button', class: 'no' });
    const hay = x => [x.code, x.kind, x.who, x.dest, x.body, x.origin, x.jobat].join(' ').toLowerCase();
    let shown = list;
    bulk.onclick = async () => { const n = shown.length, act2 = st === 'deleted' ? 'purge' : 'delete'; if (!confirm((act2 === 'purge' ? 'Delete for good ' : 'Archive ') + n + ' shown by this search?')) return; bulk.disabled = true;
      for (const x of shown) await api('stories/' + x.id, { method: 'POST', body: JSON.stringify({ action: act2 }) }).catch(() => {}); bulk.disabled = false; show(st); badges(); };
    /* the gallery (as built): every piece a tile, its picture large; touched, it opens on its own with the five ways to answer it.
       LIST is the long view, as before */
    let groups = []; try { groups = String((await (await api('settings')).json()).groups || '').split('\n').map(s => s.trim()).filter(Boolean); } catch (e) { groups = []; }
    const gf = el('select', {}, el('option', { value: '', text: 'EVERY GROUP' }), el('option', { value: '-', text: 'NO GROUP' }), ...groups.map(g => el('option', { value: g, text: g.toUpperCase() })));
    const asGal = () => (localStorage.getItem('da.admin.view') || 'gallery') === 'gallery';
    const vws = ['gallery', 'list'].map(v => el('button', { type: 'button', 'data-v': v, text: v.toUpperCase(), onclick: () => { localStorage.setItem('da.admin.view', v); setVw(); draw(); } })), vw = el('span', { class: 'seg' }, ...vws);
    const setVw = () => { vws.forEach(b => { const on = (b.dataset.v === 'gallery') === asGal(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); box.classList.toggle('gal', asGal()); };
    const byG = x => !gf.value || (gf.value === '-' ? !x.grp : x.grp === gf.value);
    /* one drawing a change: found by the search and the group, in the order chosen, then the gallery's tiles or the list's cards (never both) */
    const draw = () => { const w = q.value.trim().toLowerCase(); shown = list.filter(x => (!w || hay(x).includes(w)) && byG(x));
      const by = { new: (p, n) => n.created - p.created, old: (p, n) => p.created - n.created, kind: (p, n) => String(p.kind).localeCompare(n.kind) || n.created - p.created, who: (p, n) => String(p.who || '~').localeCompare(n.who || '~') || n.created - p.created, pic: (p, n) => (!!(n.photo || n.thumb) - !!(p.photo || p.thumb)) || n.created - p.created }[so.value]; shown.sort(by);
      count.textContent = shown.length + ' OF ' + list.length; bulk.textContent = st === 'deleted' ? 'DELETE THESE ' + shown.length + ' FOR GOOD' : 'TAKE THESE ' + shown.length + ' OFF NOVEL.GLOBAL'; bulk.hidden = !shown.length || !w;
      const all = shown; box.replaceChildren(...(all.length ? (asGal() ? all.map((x, i) => galTile(x, () => galOpen(all, i, st, groups))) : all.map(storyCard)) : [el('p', { class: 'empty', text: st === 'waiting' ? 'NOTHING WAITING' : 'NONE' })])); };
    q.oninput = draw; so.onchange = draw; gf.onchange = draw; setVw(); draw();
    main.replaceChildren(...head(T), el('div', { class: 'tools' }, q, so, gf, vw, count, bulk, ...clear), box, ...extra);
  }

  /* ───────── printers: paired with a token shown once; printing with or without approval; a test print ───────── */
  const SETUP = new Set();
  async function setP(id, body) { const r = await api('printers/' + id, { method: 'POST', body: JSON.stringify(body) }); return r.json(); }
  function printerCard(p) {
    const seen = p.seen ? `HEARD ${when(p.seen)}` : 'NOT HEARD YET'; const card = el('section', { class: 'printer' });
    /* TURN OFF shows only while its receiver is listening and says it can: the Pi prints a slip, then shuts down safely */
    const fresh = t => t && Date.now() - t < 2 * 60e3; const canOff = p.paired && /\boff\b/.test(p.can || ''), listening = fresh(p.seen);
    const tok = el('div', { class: 'token', hidden: true });
    const pairKey = el('button', { type: 'button', text: p.paired ? 'NEW TOKEN' : 'PAIR A PRINTER', onclick: async () => { if (p.paired && !confirm('A new token stops the old one working. Go on?')) return; const j = await setP(p.id, { action: 'token' }); tok.hidden = false; tok.textContent = `This token shows once. Put it on the receiver, in /etc/da-pull.env:\n\nDA_SERVER=${location.origin}\nDA_PRINTER=${p.id}\nDA_TOKEN=${j.token}`; } });
    card.append(el('h3', { text: p.name || p.id }),
      el('div', { class: 'note lines', text: `${p.id.toUpperCase()} · ${p.paper} MM · ${p.ghost ? 'GHOST (NO PRINTER YET: ITS TWIN PRINTS)' : p.paired ? 'PAIRED' : 'NOT PAIRED'} · ${seen} · ${p.held} WAITING APPROVAL · ${p.queued} IN QUEUE · ${p.printed} PRINTED · ${p.failed} FAILED` }),
      /* how it is, at a glance: each part ✓ or ✗, and the last slip sent here with what became of it */
      (() => { let L = null; try { L = p.last ? JSON.parse(p.last) : null; } catch (e) { /* none */ } const ok = b => b ? '✓' : '✗';
        const pi = `${ok(fresh(p.seen))} PI ${p.seen ? 'HEARD ' + when(p.seen) : 'NEVER HEARD'}`;
        const scr = p.touch ? `${ok(fresh(p.touch_seen))} SCREEN ${p.touch_seen ? 'ASKED ' + when(p.touch_seen) : 'NEVER ASKED (its three lines, or its site?)'}` : 'NO SCREEN';
        const mesh = MESH_ON ? `  ·  ${p.mesh ? '✓ MESH ON' : 'MESH OFF'}` : '';
        const last = L ? `LAST SLIP ${L.code || ''} ${String(L.status).toUpperCase()} ${when(L.at)}${L.paper ? '' : ' (RADIO ONLY)'}${L.mesh ? ' · WITH A MESH LINE' : ''}${L.error ? ' · ' + L.error : ''}` : '✗ NO SLIP HAS BEEN SENT TO THIS PRINTER';
        const hint = !L ? 'Pieces go to the printer chosen on the site; make one on this site and print it here.' : L.status === 'held' ? (p.touch ? 'Waiting for a press on the touch screen.' : 'Waiting for approval below.') : L.status === 'queued' ? (fresh(p.seen) ? 'The Pi will take it in a moment.' : 'Waiting for the Pi to ask.') : L.status === 'failed' ? 'The Pi could not print it: see the error (printd answered 500 means the printer is off or unplugged).' : '';
        let R = null; try { R = p.refused ? JSON.parse(p.refused) : null; } catch (e) { /* none */ } const ref = R && (!L || R.at > L.at) ? `  ·  ✗ LAST SEND REFUSED ${when(R.at)}: ${R.why}` : '';
        return el('div', { class: 'note lines', text: `${pi}  ·  ${scr}${mesh}\n${last}${ref.replace('  ·  ', '\n')}${hint ? '\n' + hint : ''}` }); })(),
      /* the Wi-Fi each is on, as each last said: the same, or not; and how strong */
      (() => { const J = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }; const a = J(p.net), b = J(p.touch_net); if (!a && !b) return null;
        const bars = r => (r == null ? '' : r > -60 ? ' STRONG' : r > -70 ? ' GOOD' : r > -78 ? ' WEAK' : ' TOO WEAK'); const one = (who, x) => (x ? `${who} ON ${x.n} (${x.rssi} dBm${bars(x.rssi)})${x.ip ? ' AT ' + x.ip : ''}${x.g ? ' · ' + x.g + ' GHZ' : ''}${x.c === '2.4' ? ' (JOINS 2.4 GHZ ONLY)' : x.c === '5' ? ' (JOINS 2.4 AND 5 GHZ)' : ''}${x.v ? ' · ' + String(x.v).toUpperCase() : ' · OLDER VERSION'} ${when(x.at)}` : `${who} HAS NOT SAID`);
        const same = a && b ? (a.n === b.n ? '✓ THE SAME WI-FI' : '✗ NOT THE SAME WI-FI: SET THE SCREEN (HOLD BOOT 3 S) OR THE PI (CHANGE WI-FI) TO ONE BOTH REACH') : '';
        const where = a && a.w ? `ASKS FROM ${a.w}` : '', moved = a && a.moved ? `✗ MOVED ${when(a.moved.at)} FROM ${a.moved.from}` : '', used = `${p.day || 0} PRINTED IN THE LAST DAY`;
        const paper = a && a.p === 0 ? '✗ THE PRINTER IS NOT ANSWERING: CHECK IT IS ON, HAS PAPER AND ITS CABLE IS IN. SLIPS WAIT FOR IT' : a && a.p === 1 ? '✓ THE PRINTER ANSWERS' : '';
        return el('div', { class: 'note lines', text: [one('PI', a), p.touch ? one('SCREEN', b) : '', same, paper, moved, [where, used].filter(Boolean).join('  ·  ')].filter(Boolean).join('\n') }); })(),
        /* a class's roll: the codes stamped here this moon, and how often; seen here and by the island's keeper, never by the people */
        p.roll ? el('div', { class: 'note lines', text: 'ROLL  ·  ' + (p.roll.length ? p.roll.map(x => x.who + ' ×' + x.n).join('  ·  ') : '—') }) : null,
      /* its everyday keys, then its switches; what is set once (its token, name, number, connections, paper, Wi-Fi) folded under SET-UP */
      el('div', { class: 'acts' }, !p.paired ? pairKey : null,
        p.paired ? el('button', { type: 'button', text: 'TEST PRINT', onclick: async () => { await setP(p.id, { action: 'test' }); show('printers'); } }) : null,
        p.paired ? el('button', { type: 'button', text: 'PHOTO TEST', title: 'The test photograph, printed the way the site prints photographs now (PRINT, QUALITY)', onclick: async b => { const k = b.currentTarget || b.target; k.textContent = 'SENDING…';
          try { const st0 = await (await api('settings')).json(); let q0 = {}; try { q0 = st0.printq ? JSON.parse(st0.printq) : {}; } catch (e) { q0 = {}; }
            const Q = THERMAL.settle(q0), P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, W = THERMAL.grid(P2.dots).dots, im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = '/cards/found-dog.jpg'; });
            const ph = THERMAL.photo(im, W - 16, Q), c = document.createElement('canvas'); c.width = W; c.height = ph.height + 60; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height);
            x.fillStyle = '#000'; x.textBaseline = 'top'; x.font = THERMAL.font(null, 'mono', 14); x.fillText(`PHOTO TEST · ${Q.preset.toUpperCase()} · ${THERMAL.dotName(ph.how)} · ${(p.name || p.id).toUpperCase()}`, 8, ph.height + 20);
            THERMAL.solid(c, 128); x.drawImage(ph, Math.round((W - ph.width) / 2), 8);
            const r = await api('printers/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: THERMAL.raster(c, Object.assign(THERMAL.opts(Q), { grey: ph.how === 'grey' })) }) }); k.textContent = r.ok ? 'SENT' : 'NOT SENT'; } catch (e) { k.textContent = 'NOT SENT'; } } }) : null,
        p.paired ? el('button', { type: 'button', text: 'PASSES', onclick: () => { location.href = '/cart?p=' + encodeURIComponent(p.id) + '#pass'; } }) : null,
        p.paired && /\brestart\b/.test(p.can || '') ? el('button', { type: 'button', text: fresh(p.rst) ? 'RESTARTING' : 'RESTART', title: 'The Pi turns off and on again by itself, and prints READY', onclick: async () => { if (!confirm('Restart this printer\'s Pi? It is back in about a minute and prints READY.')) return; await setP(p.id, { action: 'restart' }); show('printers'); } }) : null,
        !canOff ? el('button', { type: 'button', disabled: true, text: p.paired ? 'TURN OFF ONCE HEARD' : 'TURN OFF ONCE PAIRED' }) : null,
        canOff && !listening ? el('button', { type: 'button', disabled: true, text: 'OFF OR OUT OF WI-FI' }) : null,
        canOff && listening ? el('button', { type: 'button', class: 'no', text: fresh(p.off) ? 'TURNING OFF' : 'TURN OFF', onclick: async () => { if (!confirm('Turn this printer off? It prints a slip, then shuts down. Unplug it once its green light stops.')) return; await setP(p.id, { action: 'off' }); show('printers'); } }) : null),
      el('div', { class: 'acts sws' },
        sw(!!p.auto, p.auto ? 'PRINTS WITHOUT APPROVAL' : 'PRINTS AFTER APPROVAL', async () => { await setP(p.id, { action: 'auto', on: !p.auto }); show('printers'); }),
        !MESH_ON ? null : sw(!!p.mesh, p.mesh ? 'MESH ON' : 'MESH OFF', async () => { await setP(p.id, { action: 'mesh', on: !p.mesh }); show('printers'); }),
        /* a small touch screen beside the printer: every slip waits on it; one press of the jellyfish prints, a long press squashes it */
        sw(!!p.touch, p.touch ? 'TOUCH SCREEN ON' : 'TOUCH SCREEN OFF', async () => {
          if (p.touch) { if (!confirm('Turn the touch screen off? Slips go back to approval here.')) return; await setP(p.id, { action: 'touch', on: false }); show('printers'); return; }
          const j = await setP(p.id, { action: 'touch', on: true }); tok.hidden = false;
          tok.textContent = `This touch token shows once. Put these three lines in the screen's sketch (novel-touch.ino), then upload it:\n\n#define NG_HOST    "${location.host}"\n#define NG_PRINTER "${p.id}"\n#define NG_TOKEN   "${j.token}"\n\nEvery slip for this printer now waits on the screen. One press of the jellyfish prints it; a long press squashes it.`; }),
        /* the printer's icon on the map: online when switched on here, or while its Pi is listening */
        sw(!!p.live, p.live ? 'ONLINE ON THE MAP' : 'NOT YET ONLINE ON THE MAP', async () => { await setP(p.id, { action: 'live', on: !p.live }); show('printers'); }),
        /* novel.global may always print on an island; TWO-WAY lets the island's own experiences print on novel.global's printer too */
        p.id !== 'novelglobal' ? sw(!!p.two, p.two ? 'TWO-WAY' : 'ONE-WAY', async () => { if (!p.two && !confirm('Let this island print on novel.global too?')) return; await setP(p.id, { action: 'two', on: !p.two }); show('printers'); }) : null),
      more(SETUP.has(p.id), 'SET-UP', el('div', { class: 'acts' }, p.paired ? pairKey : null,
        el('button', { type: 'button', text: 'RENAME', onclick: async () => { const n = prompt('Its name. The site shows the first word; links and tokens stay as they are.', p.name || p.id); if (n == null || !n.trim()) return; await setP(p.id, { action: 'name', name: n.trim() }); show('printers'); } }),
        p.id !== 'novelglobal' && p.number ? el('button', { type: 'button', text: `ISLAND ${p.number}`, onclick: async () => { const n = prompt('Its island number, 2 or more. Each number belongs to one island; the island takes it within a minute.', p.number); if (n == null || !/^\d+$/.test(n.trim())) return; try { await setP(p.id, { action: 'number', number: +n.trim() }); } catch (e) { alert('THAT NUMBER BELONGS TO ANOTHER ISLAND, OR IS BELOW 2.'); } show('printers'); } }) : null,
        p.id !== 'novelglobal' ? el('button', { type: 'button', class: p.links === '*' ? 'on' : '', text: 'CONNECTIONS: ' + (p.links === '*' ? 'ALL' : (p.links || 'NONE').toUpperCase()), onclick: async () => { const n = prompt('Its connections, by name with commas: wish, radio, art, words, cards, codes. Or all.', p.links === '*' ? 'all' : (p.links || '')); if (n == null) return; const l = /^\s*all\s*$/i.test(n) ? ['wish', 'radio', 'art', 'words', 'cards', 'codes'] : n.toLowerCase().split(/[\s,]+/); await setP(p.id, { action: 'links', links: l }); show('printers'); } }) : null,
        el('button', { type: 'button', text: `PAPER ${p.paper === '80' ? '58' : '80'} MM`, onclick: async () => { await setP(p.id, { action: 'paper', paper: p.paper === '80' ? '58' : '80' }); show('printers'); } }),
        !(p.paired && /\bwifi\b/.test(p.can || '')) ? el('button', { type: 'button', disabled: true, text: p.paired ? 'CHANGE WI-FI ONCE HEARD' : 'CHANGE WI-FI ONCE PAIRED' }) : null,
        p.paired && /\bwifi\b/.test(p.can || '') ? el('button', { type: 'button', text: fresh(p.wifi) ? 'OPENING ITS WI-FI SETUP' : 'CHANGE WI-FI', onclick: async () => { if (!confirm('Open this printer\'s Wi-Fi setup? It leaves its Wi-Fi, prints its setup slip with a code to scan, and waits ten minutes for a phone to choose another.')) return; await setP(p.id, { action: 'wifi' }); show('printers'); } }) : null,
        p.paired && /\bupdate\b/.test(p.can || '') ? el('button', { type: 'button', text: fresh(p.upd) ? 'UPDATING' : 'UPDATE', title: 'The Pi fetches the latest receiver and Wi-Fi setup, then carries on', onclick: async () => { if (!confirm('Update this printer\'s Pi now? It fetches the latest receiver, restarts it, and carries on.')) return; await setP(p.id, { action: 'update' }); show('printers'); } }) : null,
        p.paired ? el('button', { type: 'button', class: 'no', text: 'UNPAIR', onclick: async () => { if (!confirm(`UNPAIR ${(p.name || p.id).toUpperCase()}? ITS PI STOPS PRINTING UNTIL IT IS PAIRED AGAIN.`)) return; await setP(p.id, { action: 'unpair' }); show('printers'); } }) : null,
        /* only an island not in use: never heard from, or not for a month */
        !p.starts && !(p.seen && Date.now() - p.seen < 30 * 864e5) ? el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: async () => { if (!confirm(`DELETE ${(p.name || p.id).toUpperCase()}? WHAT WAS MADE THERE STAYS.`)) return; try { await setP(p.id, { action: 'drop' }); } catch (e) { alert('IN USE'); } show('printers'); } }) : null)),
      tok);
    /* its joins, as its keeper set them: shown only when there are any, and cleared here if need be */
    const J = p.joins || {}; if ((J.to && J.to.length) || J.mirror) { const say = el('span', { class: 'note' });
      card.append(el('div', { class: 'acts' }, el('span', { class: 'note', title: 'Set by the keeper on their twin. ECHO prints there too; ONLY prints only there; MIRROR shows that island’s pictures and picks', text: 'JOINS · ' + [J.to && J.to.length ? (J.only ? 'ONLY → ' : 'ECHO → ') + J.to.join(', ').toUpperCase() : '', J.mirror ? 'MIRROR ⟲ ' + J.mirror.toUpperCase() : ''].filter(Boolean).join(' · ') }),
        el('button', { type: 'button', text: 'CLEAR', title: 'Take this island’s joins away', onclick: async () => { if (!confirm('Clear this island’s joins?')) return; await api('printers/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'joins', joins: {} }) }); show('printers'); } }), say)); }
    /* its home as its keeper set it, and the film its label plays: a file in the films bucket, given here only */
    if (p.id !== 'novelglobal') { const H = p.home || {}, L = H.label || {}, fm = el('input', { type: 'text', value: (L.film && L.film.file) || '', placeholder: 'FILM FILE', maxlength: '80', autocomplete: 'off', 'aria-label': 'Its label film' }), say = el('span', { class: 'note' });
      card.append(el('div', { class: 'acts' }, el('span', { class: 'note', title: 'Set by the keeper in their KEEPER panel: the big cards in order (the first is the main), which nines stand, and the label a first visit meets there', text: 'HOME · ' + [H.main ? (H.main.length ? H.main.join(', ').toUpperCase() : 'NO BIG CARDS') : 'AS THE SITE', H.nines ? H.nines.length + ' NINES' : '', (H.off || []).length ? (H.off.length + ' LEFT OUT') : '', L.title || L.body ? 'LABEL ' + (L.on === false ? 'OFF' : 'ON') : 'NO LABEL'].filter(Boolean).join(' · ') }),
        fm, el('button', { type: 'button', 'data-save': '', text: 'FILM', title: 'Give its label this film (a file in the films bucket); empty takes it away', onclick: async () => { const r = await api('printers/' + p.id, { method: 'POST', body: JSON.stringify({ action: 'home', film: fm.value.trim() }) }); say.textContent = r.ok ? 'SAVED' : 'NOT A FILM FILE'; } }), say)); }
    const su = card.querySelector('details.more-in'); su.addEventListener('toggle', () => { SETUP[su.open ? 'add' : 'delete'](p.id); });
    if (p.id !== 'novelglobal') card.append(buildRow(p.id));
    return card;
  }
  /* ───────── tracks: LIVING, the lives, stays on the map for every visitor, unless unlocked here ───────── */
  async function stations() {
    const r = await api('settings'); const st = await r.json(); const card = el('section', { class: 'printer' });
    const flip = k => async () => { await api('settings', { method: 'POST', body: JSON.stringify({ [k]: !st[k] }) }); show('stations'); };
    card.append(el('h3', { text: 'LIVING' }), sw(st.lifeLock, st.lifeLock ? 'LOCKED ON' : 'UNLOCKED', flip('lifeLock')), el('small', { class: 'hint', text: st.lifeLock ? 'Living is always on the map, for every visitor. They can still mute it.' : 'Visitors can take Living off the map.' }));
    /* LOW RES: only the print-sized photograph kept, to save storage (off: the full-size one too, in R2, up to 8 GB) */
    const lr = el('section', { class: 'printer' }); lr.append(el('h3', { text: 'PHOTOGRAPHS' }), sw(st.lowRes, st.lowRes ? 'LOW RES ON' : 'LOW RES OFF', flip('lowRes')), el('small', { class: 'hint', text: st.lowRes ? 'Only the print-sized picture of each photograph is kept.' : 'Each photograph is also kept at full size, up to 8 GB in all. After that only the small one is kept.' }));
    /* THE MOON: tonight's beside SOUND in the dark, and each thing's own in the corner of every print and piece kept */
    const mo = el('section', { class: 'printer' }); mo.append(el('h3', { text: 'THE MOON' }), sw(st.moonShow, st.moonShow ? 'MOON ON' : 'MOON OFF', flip('moonShow')), el('small', { class: 'hint', text: 'On: tonight\'s moon shows beside SOUND in the dark, and every print and piece carries the moon it was made under in its corner.' }));
    /* THE BUOY: on the radio card, clean or built from found things */
    const bu = el('section', { class: 'printer' }); bu.append(el('h3', { text: 'THE BUOY' }), el('small', { class: 'hint', text: st.buoyScrap ? 'Built from found things: a jerrycan, a bent pole, a cracked panel and a jar.' : 'The clean orange float and lattice mast.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: st.buoyScrap ? '' : 'on', text: 'CLEAN', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ buoyScrap: false }) }); show('stations'); } }),
        el('button', { type: 'button', class: st.buoyScrap ? 'on' : '', text: 'FOUND', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ buoyScrap: true }) }); show('stations'); } })));
    /* BOARD 00, the example: as everyone sees it, or open to rewriting in the W.I.S.H. tab and sending here */
    const setK = o => async () => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('stations'); };
    const ex = el('section', { class: 'printer' }); ex.append(el('h3', { text: 'THE EXAMPLE · ITS POSTER AND BOARD 00' }),
      el('div', { class: 'acts sws' }, sw(st.exampleShow, st.exampleShow ? 'SHOWN TO VISITORS' : 'HIDDEN', setK({ exampleShow: !st.exampleShow })), sw(st.exampleEdit, st.exampleEdit ? 'EDITING ON' : 'LOCKED', setK({ exampleEdit: !st.exampleEdit }))),
      el('small', { class: 'hint', text: st.exampleEdit ? 'To change it, open W.I.S.H. → BOARD 00 in the studio and press SEND, then show it under INBOX → WAITING. The example poster is made from Board 00, so it changes too. While editing is on, everyone sees it.' : 'The example poster on the wall is made from Board 00. Turn editing on to change it.' }),
      el('div', { class: 'acts' },
        el('button', { type: 'button', class: 'no', text: 'DELETE THE SHARED EDIT (BACK TO THE BUILT-IN EXAMPLE)', onclick: async () => { if (!confirm('Delete the edited BOARD 00 from novel.global for everyone? The example built into the site comes back. Copies on phones are not touched.')) return; await api('reset', { method: 'POST', body: JSON.stringify({ example: true }) }); show('stations'); } })));
    /* the first board's template: its words, a note to a paragraph, its title on its first line; empty, the site's own */
    const own = ((window.DA_CONFIG || {}).TEMPLATE || []).map(([, t, d]) => `${t}\n${d}`).join('\n\n');
    const ta = el('textarea', { class: 'body', maxlength: 6000, spellcheck: 'true', 'aria-label': 'The first board, in words' }); ta.value = st.template || own;
    const tp = el('section', { class: 'printer ed' }); tp.append(el('h3', { text: 'BOARD 01 · THE TEMPLATE' }),
      el('small', { class: 'hint', text: `The first board every new visitor gets. Now: ${st.template ? 'your own words' : "the site's own words"}. Leave a blank line between notes. The first line of a note is its title, and the title holds its key: W, I, S, H, HOW, NOTE, SECT, LINK, IMG, ZOOM, LOCK or OUT.` }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ template: ta.value.trim() === own.trim() ? '' : ta.value }) }); show('stations'); } }),
        el('button', { type: 'button', text: "THE SITE'S OWN WORDS", onclick: async () => { if (!confirm("Go back to the site's own words for the template?")) return; await api('settings', { method: 'POST', body: JSON.stringify({ template: '' }) }); show('stations'); } })));
    main.replaceChildren(...head('Words and boards'), card, lr, mo, bu, ex, tp, wordsCard(st), citiesCard(st), cardsCard(st), photosCard(st), picsCard());
  }
  /* ───────── places (stage 5): the listed places beyond the ones written into the site. Suggestions from visitors wait here, to show
     or refuse; places shown can be changed or deleted; a new one can be added, shown at once ───────── */
  const PCATS = [['service', 'SERVICE'], ['circular', 'CIRCULAR · REPAIR, REUSE, REFILL'], ['brand', 'BRAND'], ['artists', 'ARTISTS'], ['third', 'THIRD SPACE'], ['network', 'NETWORK']];
  function placeForm(p, done) {
    const f = {}; const row = (k, label, attrs = {}) => { f[k] = el('input', { type: 'text', 'aria-label': label, placeholder: label, ...attrs }); f[k].value = p && p[k] != null ? String(p[k]) : ''; return f[k]; };
    const cat = el('select', { 'aria-label': 'Kind of place' }, ...PCATS.map(([v, t]) => el('option', { value: v, text: t }))); cat.value = (p && p.cat) || 'service';
    const form = el('form', { class: 'pform', onsubmit: async e => { e.preventDefault(); const o = { cat: cat.value }; for (const k of Object.keys(f)) o[k] = f[k].value.trim();
        if (!o.n || !Number.isFinite(+o.lat) || !Number.isFinite(+o.lng)) { alert('A name, and its latitude and longitude, are needed.'); return; } await done(o); } },
      row('n', 'NAME', { maxlength: 80, required: true }), cat, row('what', 'WHAT IT DOES, IN A LINE', { maxlength: 200 }), row('addr', 'ADDRESS', { maxlength: 120 }), row('sub', 'SUBURB', { maxlength: 60 }),
      row('url', 'ITS OWN SITE (https://…)', { maxlength: 300 }), row('lat', 'LATITUDE, e.g. -37.7718', { inputmode: 'decimal' }), row('lng', 'LONGITUDE, e.g. 144.9782', { inputmode: 'decimal' }), row('role', 'ROLE (one word, optional)', { maxlength: 20 }),
      el('div', { class: 'acts' }, el('button', { type: 'submit', class: 'on', text: p ? 'SAVE' : 'ADD AND SHOW' })));
    return form;
  }
  async function places() {
    const get = async st => (await (await api('places?status=' + st)).json()).places || [];
    const [wait, shown] = await Promise.all([get('waiting'), get('shown')]);
    const post = async (path, o) => { await api(path, { method: 'POST', body: JSON.stringify(o) }); show('places'); };
    const add = el('section', { class: 'printer ed' }); add.append(el('h3', { text: 'ADD A PLACE' }), el('small', { class: 'hint', text: 'It shows at once on the map, in search and on the radar. To get the latitude and longitude, right-click the spot in a map app and copy them.' }), placeForm(null, o => post('places', o)));
    const card = (p, waiting) => { const c = el('article', { class: 'card' }); const ed = el('div', { hidden: true });
      c.append(el('b', { text: p.n }), el('p', { text: [p.cat.toUpperCase(), p.what, [p.addr, p.sub].filter(Boolean).join(', '), `${p.lat}, ${p.lng}`].filter(Boolean).join(' · ') }),
        p.url ? el('p', { class: 'note', text: p.url }) : null, el('p', { class: 'note', text: (p.src === 'suggested' ? 'SUGGESTED ' : 'ADDED ') + when(p.created) }),
        el('div', { class: 'acts' }, ...(waiting ? [el('button', { type: 'button', class: 'on', text: 'SHOW', onclick: () => post('places/' + p.id, { action: 'show' }) }), el('button', { type: 'button', class: 'no', text: 'REFUSE', onclick: () => post('places/' + p.id, { action: 'refuse' }) })] : []),
          el('button', { type: 'button', text: 'CHANGE', onclick: () => { ed.hidden = !ed.hidden; } }),
          el('button', { type: 'button', class: 'no', text: 'ARCHIVE', onclick: () => post('places/' + p.id, { action: 'delete' }) })), ed);
      ed.append(placeForm(p, o => post('places/' + p.id, { action: 'edit', ...o }))); return c; };
    main.replaceChildren(...head('Places'), el('h3', { class: 'lbl', text: `SUGGESTED, WAITING · ${wait.length}` }), ...(wait.length ? wait.map(p => card(p, true)) : [el('p', { class: 'empty', text: 'NONE WAITING' })]),
      add, el('h3', { class: 'lbl', text: `SHOWN · ${shown.length}` }), ...shown.map(p => card(p, false)));
  }
  /* INTENTION and W.I.S.H. on the aura (/): every heading, line and hover, and the one quick word shown first. Each field holds the site's
     own words until changed; only the words changed are kept, and an emptied field goes back to the site's own */
  const WORD_LABELS = [['intention.tab', 'INTENTION · ITS QUICK WORD'], ['intention.ask', 'INTENTION · THE QUESTION ON ITS LINE'], ['intention.say', 'INTENTION · THE LINE THAT COMES AND GOES'],
    ['wish.tab', 'W.I.S.H. · ITS QUICK WORD'], ['wish.say', 'W.I.S.H. · THE LINE THAT COMES AND GOES'],
    ...['w', 'i', 's', 'h'].flatMap(l => [[`${l}.word`, `${l.toUpperCase()} · ITS QUICK WORD`], [`${l}.head`, `${l.toUpperCase()} · ITS HEADING (ON HOVER)`], [`${l}.how`, `${l.toUpperCase()} · WHAT GOES ON ITS LINE (ON HOVER)`]])];
  /* the home's cards: each card's words, place and look, in the order they stand on novel.global; a card not written here keeps its own */
  const CARD_EG = '# wish\ntitle: I W.I.S.H.\nafter: helps you tell stories of change\ntag: STRATEGIC INNOVATION\nkey: MORE LIFE\nwhere: -37.8136, 144.9631\nmotion: shadow\n\n# zine\ntitle: MILK BAR LANDSCAPE ZINE MAKER\nisland: milkbar\nopens: stack:tall\n\n# radio\nhide';
  /* a card's own pictures: the photographs CIRCULAR STRATEGY turns through (up to ten) and how fast; the picture behind DIRECT ACTION RADIO and how strongly it shows */
  function picsCard() {
    const sec = el('section', { class: 'printer ed' }), box = el('div');
    sec.append(el('h3', { text: 'CARD PICTURES' }), el('small', { class: 'hint', text: 'Bluepaper turns through up to ten photographs, shown in grey. Direct Action Radio has one picture behind its words. Tap an empty square to add one, or a picture to take it off.' }), box);
    const shrink = file => new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => (b ? ok(b) : no(new Error('shrink'))), 'image/jpeg', 0.84); }; im.onerror = no; im.src = u; });
    const pick = () => new Promise(ok => { const i = el('input', { type: 'file', accept: 'image/*' }); i.addEventListener('change', () => ok(i.files && i.files[0])); i.click(); });
    const slotOf = u => +(/\/(\d)\?/.exec(u) || [0, -1])[1];
    async function fill() {
      const cs = ((await (await fetch('/api/cards', { cache: 'no-store' })).json()).cards) || {}, w = cs.wish || { pics: [] }, r = cs.radio || { pics: [] };
      const slot = (card, n, u) => el('button', { type: 'button', class: 'pslot' + (u ? ' on' : ''), 'aria-label': u ? 'Take this picture away' : 'Add a picture', onclick: async () => {
        if (u) { if (!confirm('Take this picture off the card?')) return; await api(`cards/${card}/${n}`, { method: 'DELETE' }); return fill(); }
        const file = await pick(); if (!file) return; await api(`cards/${card}/${n}`, { method: 'PUT', body: await shrink(file) }); fill(); } }, u ? el('img', { alt: '', src: u }) : '+');
      const ws = Array.from({ length: 10 }, (_, n) => slot('wish', n, (w.pics || []).find(u => slotOf(u) === n)));
      const speed = el('select', { 'aria-label': 'How often the photographs turn', onchange: async () => { await api('cards/wish', { method: 'POST', body: JSON.stringify({ speed: +speed.value }) }); } }, [1, 2, 3, 5, 8, 12].map(n => el('option', { value: n, text: `EVERY ${n} S` })));
      speed.value = String(w.speed || 2);
      const shade = el('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((r.shade == null ? 0.35 : r.shade) * 100), 'aria-label': 'How strongly the radio picture shows', onchange: async () => { await api('cards/radio', { method: 'POST', body: JSON.stringify({ shade: shade.value / 100 }) }); } });
      box.replaceChildren(el('div', { class: 'note', text: 'BLUEPAPER' }), el('div', { class: 'pgrid' }, ws), el('div', { class: 'acts' }, speed),
        el('div', { class: 'note', text: 'DIRECT ACTION RADIO' }), el('div', { class: 'pgrid' }, slot('radio', 0, (r.pics || [])[0])), el('div', { class: 'acts' }, el('span', { text: 'SHOWS AT ' }), shade));
    }
    fill().catch(() => box.replaceChildren(el('div', { class: 'note', text: 'THE PICTURES COULD NOT BE READ' })));
    return sec;
  }
  function cardsCard(st) {
    const ta = el('textarea', { class: 'body', maxlength: 8000, spellcheck: 'false', 'aria-label': 'The cards on the home', placeholder: CARD_EG }); ta.value = st.cards || '';
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'CARDS · AS TEXT' }),
      el('small', { class: 'hint', text: 'The same cards as CARDS above, written out, for what that list cannot do. Start a card with # and its name (wish, radio, zine, kit, space, or a new one). Then one line each: title, line, after, tag, key, island, opens (aura, radio, kit, panel or stack:NAME), where (lat, lng, its beacon on the radar), motion (shadow or speed), art (rings, radar, strip, kit, isles), skin (wish, radio, zine, kit, space), size (full or half), sea (off takes the sea banner away), hide. A card not written here stays as it is, after these.' }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ cards: ta.value.trim() }) }); show('stations'); } }),
        el('button', { type: 'button', text: 'AS THEY STARTED', onclick: async () => { if (!confirm('Put every card back as it started?')) return; await api('settings', { method: 'POST', body: JSON.stringify({ cards: '' }) }); show('stations'); } })));
    return sec;
  }
  /* the pictures on the cards: a word on hover, and a link */
  function photosCard(st) {
    const ta = el('textarea', { class: 'body', maxlength: 3000, spellcheck: 'false', 'aria-label': 'The pictures, their words and links', placeholder: 'cathaya https://www.erinforsyth.com Erin Forsyth\nmoa reenactment\ncells https://en.wikipedia.org/wiki/Cargo_cult memory' }); ta.value = st.photos || '';
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'PHOTOS' }),
      el('small', { class: 'hint', text: 'One picture a line: its name (moa, cathaya, cells), then a link if it goes somewhere, then the words shown on hover.' }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ photos: ta.value.trim() }) }); show('stations'); } })));
    return sec;
  }
  /* cities and data packs: another place to make in, written plainly; the aura reads them, a chip each in its intel */
  const CITY_EG = '# Sydney\ncentre, -33.8688, 151.2093\nPaddington Reservoir Gardens, -33.8843, 151.2262\nThe Rocks, -33.8599, 151.2090';
  function citiesCard(st) {
    const ta = el('textarea', { class: 'body', maxlength: 40000, spellcheck: 'false', 'aria-label': 'Cities and their places', placeholder: CITY_EG }); ta.value = st.cities || '';
    const n = (st.cities || '').split(/\n/).filter(l => /^#/.test(l.trim())).length;
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'CITIES AND DATA PACKS' }),
      el('small', { class: 'hint', text: `${n ? `${n} ${n === 1 ? 'city' : 'cities'} now.` : 'No cities yet.'} A line starting with # names a city, "centre, lat, lng" puts it on the map, and every other line is one of its places: name, lat, lng. Each city becomes a chip in the intel on novel.global, and its places show on the map, in search and in songs made there.` }), ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ cities: ta.value.trim() }) }); show('stations'); } }),
        el('button', { type: 'button', text: 'NONE', onclick: async () => { if (!confirm('Take every city off?')) return; await api('settings', { method: 'POST', body: JSON.stringify({ cities: '' }) }); show('stations'); } })));
    return sec;
  }
  function wordsCard(st) {
    const own = (window.DA_CONFIG || {}).WORDS || {}; let saved = {}; try { saved = st.words ? JSON.parse(st.words) : {}; } catch (e) { saved = {}; }
    const fields = WORD_LABELS.map(([k, label]) => { const inp = el('input', { type: 'text', maxlength: 240, spellcheck: 'true', placeholder: own[k] || '' }); inp.value = saved[k] || own[k] || ''; inp.dataset.k = k; return el('label', { text: label }, inp); });
    const changed = Object.keys(saved).filter(k => saved[k] && saved[k] !== own[k]).length;
    const sec = el('section', { class: 'printer ed' }); sec.append(el('h3', { text: 'INTENTION AND W.I.S.H. · THE WORDS' }),
      el('small', { class: 'hint', text: `The headings, lines and hovers on the first two steps, and the one word shown first under each. ${changed ? `${changed} rewritten here.` : "All are the site's own words."} Visitors get a change the next time they open the site.` }), ...fields,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { const out = {}; fields.forEach(f => { const i = f.querySelector('input'), v = i.value.trim(); if (v && v !== own[i.dataset.k]) out[i.dataset.k] = v; });
        await api('settings', { method: 'POST', body: JSON.stringify({ words: Object.keys(out).length ? JSON.stringify(out) : '' }) }); show('stations'); } }),
        el('button', { type: 'button', text: "THE SITE'S OWN WORDS", onclick: async () => { if (!confirm("Go back to the site's own words for INTENTION and W.I.S.H.?")) return; await api('settings', { method: 'POST', body: JSON.stringify({ words: '' }) }); show('stations'); } })));
    return sec;
  }
  /* an island pairs by the code it prints: scanned, the code arrives here in the address (#pair=CODE); approved, the island takes its token by itself */
  function pairCard(list) {
    const want = (location.hash.match(/pair=([\w-]+)/) || [])[1] || ''; const sec = el('section', { class: 'printer' }), out = el('div', {});
    const code = el('input', { type: 'text', value: want, placeholder: 'CODE FROM THE SLIP', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Pairing code' });
    const look = async () => { out.replaceChildren(); const c = code.value.trim(); if (!c) return; let j;
      try { j = await (await api('pair/' + encodeURIComponent(c))).json(); } catch (e) { out.replaceChildren(el('p', { class: 'note', text: 'NO SUCH CODE, OR IT IS OLDER THAN A QUARTER OF AN HOUR. THE ISLAND PRINTS A NEW ONE BY ITSELF.' })); return; }
      if (j.printer) { out.replaceChildren(el('p', { class: 'note', text: `APPROVED FOR ${j.printer.toUpperCase()}. THE ISLAND PRINTS A SLIP ONCE IT HAS ITS TOKEN.` })); return; }
      const pick = el('select', { 'aria-label': 'Printer' }, el('option', { value: '', text: `A NEW PRINTER: ${(j.name || 'ISLAND').toUpperCase()}` }), ...list.map(p => el('option', { value: p.id, text: `${(p.name || p.id).toUpperCase()}${p.paired ? ' (ITS OLD PI STOPS)' : ''}` })));
      /* a new printer takes the name the island was given at its setup, changed here first if need be */
      const nm = el('input', { type: 'text', value: j.name || '', placeholder: 'ITS NAME', maxlength: '40', autocomplete: 'off', 'aria-label': 'Its name' }); pick.addEventListener('change', () => { nm.hidden = !!pick.value; });
      out.replaceChildren(el('p', { class: 'note', text: `${j.code.replace(/(.{4})/, '$1-')} · ${(j.name || 'AN ISLAND').toUpperCase()} · ASKED ${when(j.created)}` }), el('div', { class: 'acts' }, pick, nm,
        el('button', { type: 'button', class: 'on', text: 'APPROVE', onclick: async () => { await api('pair/' + j.code, { method: 'POST', body: JSON.stringify({ printer: pick.value, name: nm.value.trim() || j.name }) }); history.replaceState(null, '', location.pathname); show('printers'); } }))); };
    sec.append(el('h3', { text: 'PAIR AN ISLAND' }), el('div', { class: 'note', text: "Scan the code on the island's slip, or type its eight letters here." }), el('div', { class: 'acts' }, code, el('button', { type: 'button', text: 'LOOK UP', onclick: look })), out);
    if (want) look(); return sec;
  }
  /* OPEN JOINING: while on (the pilot), a new island joins by itself the moment it asks, and its keeper gets their key; off, each waits for PAIR AN ISLAND here */
  let MESH_ON = false;
  /* CLASS: novel.global's own class; locked, students see it; unlocked, it is the owner's to change (opened in this tab, with this key) */
  async function classCard() { const c = el('section', { class: 'printer' }); let j = null; try { const r = await fetch('/api/class?own=1', { headers: { authorization: 'Bearer ' + KEY }, cache: 'no-store' }); j = r.ok ? await r.json() : null; } catch (e) { j = null; }
    const d = (j && j.doc) || { locked: false, classes: [] }, n = d.classes.reduce((a, x) => a + x.students.length, 0);
    c.append(el('h3', { text: 'CLASS' }), el('small', { class: 'hint', text: (d.locked ? 'Locked, so students can see it. ' : 'Unlocked, so you can change it. Lock it for students to see it. ') + d.classes.length + (d.classes.length === 1 ? ' class, ' : ' classes, ') + n + (n === 1 ? ' student.' : ' students.') }),
      el('div', { class: 'acts' }, el('a', { href: '/class', class: 'btn', text: 'OPEN', style: 'display:inline-block;padding:8px 14px;border:1px solid currentColor;text-decoration:none;color:inherit' }),
        sw(d.locked, d.locked ? 'LOCKED' : 'UNLOCKED', async () => { d.locked = !d.locked; await fetch('/api/class', { method: 'POST', headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: JSON.stringify({ doc: d }) }); show('printers'); })));
    return c; }
  async function joinCard() { const st = await (await api('settings')).json(); MESH_ON = !!st.meshOn; const c = el('section', { class: 'printer' });
    const flip = k => async () => { await api('settings', { method: 'POST', body: JSON.stringify({ [k]: !st[k] }) }); show('printers'); }, hint = t => el('small', { class: 'hint', text: t });
    c.append(el('h3', { text: 'OPEN JOINING' }), sw(st.openJoin, st.openJoin ? 'OPEN JOINING ON' : 'OPEN JOINING OFF', flip('openJoin')), hint(st.openJoin ? 'A new island joins by itself, up to 160 of them. It prints only on its own printer until you make it two-way.' : 'Each new island waits until you approve its code under ISLANDS → PRINTERS.'),
      el('h3', { text: 'GHOST ISLANDS' }), sw(st.ghostOn, st.ghostOn ? 'GHOSTS ON' : 'GHOSTS OFF', flip('ghostOn')), hint('On: anyone can start an island with no printer on /twin, and its prints are drawn on screen (40 at most, 3 a day from one place). Adding a Pi by its pair code makes it a real island. Ghosts are not on the map. Off: no new ones, and those made stay.'),
      /* the mesh: off as built, every mesh button and choice hidden everywhere; on, each island's own MESH switch shows on its card */
      el('h3', { text: 'MESH' }), sw(st.meshOn, st.meshOn ? 'MESH ON' : 'MESH OFF', flip('meshOn')), hint('On: mesh is a printer on the paper and a way out on cards, and each island has its own mesh switch under ISLANDS → PRINTERS. Off: mesh is hidden everywhere, with everything for it kept.'),
      el('h3', { text: 'CONIFER PRINT' }), sw(st.coniferPrint, st.coniferPrint ? 'PRINT ON' : 'PRINT OFF', flip('coniferPrint')), hint('On: a walk on the conifer list can print to an island while online. Off: a walk only saves as an image.')); return c; }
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
    const [st, pr] = await Promise.all([(await api('settings')).json(), api('printers').then(r => r.json()).catch(() => ({ printers: [] }))]);
    let doc = {}; try { doc = st.pops ? JSON.parse(st.pops) : {}; } catch (e) { doc = {}; }
    doc.pops = Array.isArray(doc.pops) ? doc.pops : []; doc.tpl = Array.isArray(doc.tpl) ? doc.tpl : [];
    /* the first pop-up was Milk Bar, set in SETTINGS: it moves here with its key, so its posters keep working */
    if (st.popKey && !doc.pops.some(p => p.id === 'milkbar')) doc.pops.unshift(Object.assign(popClone(POP_BASE), { id: 'milkbar', name: 'Milk Bar', on: !!st.popOn, key: st.popKey }));
    const put = async () => { await api('settings', { method: 'POST', body: JSON.stringify({ pops: JSON.stringify(doc) }) }); show('popups'); };
    const printers = (pr.printers || []).map(p => [p.id, (p.name || p.id).toUpperCase()]);
    const tpls = [['', POP_BASE.name.toUpperCase() + ' (BUILT IN)'], ...doc.tpl.map((t, i) => [String(i), (t.name || 'TEMPLATE').toUpperCase()])];
    const tpick = el('select', {}, ...tpls.map(([v, t]) => el('option', { value: v, text: t })));
    const nm = el('input', { placeholder: 'Name, e.g. the place', maxlength: '40' });
    const make = el('section', { class: 'ed' }, el('h3', { text: 'NEW POP-UP' }), el('div', { class: 'two' }, el('label', {}, 'FROM', tpick), el('label', {}, 'NAME', nm)),
      el('small', { class: 'hint', text: 'Starts closed. Set it up below, tick OPEN, SAVE, then print its QR on the poster.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'MAKE', onclick: () => { const base = tpick.value === '' ? POP_BASE : doc.tpl[+tpick.value]; const n = nm.value.trim() || 'Pop-up';
        let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'pop'; while (doc.pops.some(p => p.id === id)) id += '-2';
        doc.pops.unshift(Object.assign(popClone(base), { id, name: n, on: false, key: popMint() })); put(); } })));
    const card = (p, i) => {
      const live = !!(p.on && p.key), q = el('div', { style: 'margin:6px 0' });
      const f = { auto: (() => { const c = el('input', { type: 'checkbox' }); c.checked = p.auto !== false; return c; })(), on: (() => { const c = el('input', { type: 'checkbox' }); c.checked = !!p.on; return c; })(), name: el('input', { maxlength: '40' }), to: el('select', {}, el('option', { value: '', text: 'ANY THAT IS LISTENING' }), ...printers.map(([v, t]) => el('option', { value: v, text: t }))),
        durl: el('input', { placeholder: 'https://…' }), dlab: el('input', { maxlength: '24' }), ttl: el('input', { maxlength: '24' }), promo: el('input', { maxlength: '140', placeholder: 'A special, an event, a hello' }), priv: (() => { const c = el('input', { type: 'checkbox' }); c.checked = p.private !== false; return c; })() };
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
      const HB = [...HOME_CARDS.filter(c => c[0] !== 'kit').map(c => [c[0], c[1], c[2] === 'nine' ? 'small' : c[2]]), ['pop-' + p.id, 'THEIR CARD', 'small']], ph = p.home || {};
      const hrows = (ph.order && ph.order.length ? ph.order : HB.map(c => c[0])).map(id => HB.find(c => c[0] === id)).filter(Boolean); HB.forEach(c => { if (!hrows.includes(c)) hrows.push(c); });
      const hst = hrows.map(c => ({ id: c[0], name: c[1], own: c[2], size: (ph.size && ph.size[c[0]]) || c[2], hide: !!(ph.hide && ph.hide.includes(c[0])) }));
      const hlist = el('div', { style: 'display:grid;gap:5px' });
      const hdraw = () => hlist.replaceChildren(...hst.map((r, i) => { const sz = el('select', { 'aria-label': 'Size' }, el('option', { value: 'full', text: 'BIG' }), el('option', { value: 'small', text: 'SMALL' })); sz.value = r.size; sz.onchange = () => { r.size = sz.value; };
        const on = el('input', { type: 'checkbox' }); on.checked = !r.hide; on.onchange = () => { r.hide = !on.checked; }; const mv = d => () => { const j = i + d; if (j < 0 || j >= hst.length) return; hst.splice(j, 0, hst.splice(i, 1)[0]); hdraw(); };
        return el('div', { class: 'r-ho' }, el('button', { type: 'button', text: '↑', onclick: mv(-1) }), el('button', { type: 'button', text: '↓', onclick: mv(1) }), el('b', { text: r.name }), sz, el('label', { class: 'check' }, on, 'SHOWN')); }));
      hdraw();
      const hper = el('select', { style: 'width:220px' }, ...[['', 'AS THE SITE: 3 ON A PHONE, 9 ON A DESK'], ['3', '3 TO A SCREEN'], ['6', '6 TO A SCREEN'], ['9', '9 TO A SCREEN']].map(([v, t]) => el('option', { value: v, text: t }))); hper.value = ph.per ? String(ph.per) : '';
      const hon = el('input', { type: 'checkbox' }); hon.checked = !!p.home; const hcard = el('input', { type: 'checkbox' }); hcard.checked = !!p.card; const hfree = el('input', { type: 'checkbox' }); hfree.checked = p.free === true;
      const readHome = () => { p.card = hcard.checked; p.free = hfree.checked; if (!hon.checked) { p.home = null; return; } const base = HB.map(c => c[0]).join(','), ord = hst.map(r => r.id), size = {}; hst.forEach(r => { if (r.size !== r.own) size[r.id] = r.size; });
        p.home = { order: ord.join(',') === base ? [] : ord, size, hide: hst.filter(r => r.hide).map(r => r.id), per: +hper.value || 0 }; };
      const read = () => { readHome(); p.on = f.on.checked; p.auto = f.auto.checked; p.private = f.priv.checked; p.promo = f.promo.value.trim(); p.allow = allow.map(l => l.querySelector('input')).filter(c => c.checked).map(c => c.value); if (!p.desk) p.desk = popMint() + popMint().slice(0, 6); p.name = f.name.value.trim() || p.name; p.to = f.to.value; p.donate = f.durl.value.trim() ? { url: f.durl.value.trim(), label: f.dlab.value.trim() || 'DONATE' } : null;
        const by = {}; an.forEach(r => { const ti = r.querySelector('textarea'), v = ti.value.trim(); if (v) by[ti.dataset.tip] = v; }); p.tips = Object.keys(by).length ? { title: f.ttl.value.trim(), by } : null;
        const A = an.map(l => l.querySelector('input')).filter(c => c.checked).map(c => c.value); p.animals = A.length ? A : POP_ANIMALS.map(a => a[0]); if (!p.key) p.key = popMint(); };
      if (live) popQr(popUrl(p), q);
      return el('section', { class: 'ed' }, el('h3', { text: (p.name || p.id).toUpperCase() }),
        el('p', { class: 'note' + (live ? ' good' : ''), text: live ? 'OPEN · THE LINK AND QR WORK NOW' : 'CLOSED · TICK OPEN, THEN SAVE' }),
        live ? el('p', { class: 'hint', text: popUrl(p) }) : '', live ? q : '',
        live ? el('div', { class: 'acts' }, el('button', { type: 'button', text: 'COPY LINK', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(popUrl(p)); } }),
          el('button', { type: 'button', text: 'DOWNLOAD QR', onclick: () => { const c = q.querySelector('canvas'); if (!c) return; const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = (p.id || 'pop') + '-qr.png'; a.click(); } }),
          el('button', { type: 'button', text: 'TRY IT', onclick: () => window.open(popUrl(p).replace('https://novel.global', location.origin), '_blank', 'noopener') })) : '',
        el('label', { class: 'check' }, f.on, 'OPEN'), el('label', { class: 'check' }, f.priv, 'PRIVATE: NOTHING KEPT, NO APPROVAL (THE PLACE CAN CHANGE THIS AT ITS DESK)'), el('label', { class: 'check' }, f.auto, 'KEPT PRINTS GO OUT WITHOUT APPROVAL'),
        p.desk ? el('p', { class: 'hint', text: 'THEIR DESK (GIVE THIS LINK ONLY TO THE PLACE): ' + deskUrl(p) }) : el('p', { class: 'hint', text: 'SAVE ONCE TO MAKE THEIR DESK LINK' }),
        p.desk ? el('div', { class: 'acts' }, el('button', { type: 'button', text: 'COPY DESK LINK', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(deskUrl(p)); } }), el('button', { type: 'button', text: 'OPEN DESK', onclick: () => window.open(deskUrl(p).replace('https://novel.global', location.origin), '_blank', 'noopener') }),
          el('button', { type: 'button', text: 'NEW DESK LINK', onclick: () => { if (confirm('A new desk link. The old one stops working.')) { read(); p.desk = popMint() + popMint().slice(0, 6); put(); } } })) : '',
        el('label', {}, 'PRINTERS THE PLACE MAY CHOOSE AT ITS DESK, AND TURN OFF OR MOVE TO ANOTHER WI-FI', el('div', { style: 'display:flex;gap:14px;flex-wrap:wrap' }, ...allow)),
        el('label', {}, 'THEIR WORDS (AFTER A PRINT, AND UNDER A PHOTO WITH NO ANIMAL)', f.promo),
        el('div', { class: 'two' }, el('label', {}, 'NAME', f.name), el('label', {}, 'PRINTER', f.to)),
        el('label', {}, 'LOGOS (TOP OF THE PAGE AND FOOT OF THE KEEPSAKE)', logos),
        el('div', { class: 'two' }, el('label', {}, 'DONATE LINK (EMPTY: NONE)', f.durl), el('label', {}, 'DONATE BUTTON', f.dlab)),
        more(false, 'THEIR NOVEL.GLOBAL',
        el('small', { class: 'hint', text: 'What people who came in by this link find on novel.global afterwards (for a month, on their phone). Their own choices on the HOME panel still win.' }),
        el('label', { class: 'check' }, hcard, 'THEIR CARD ON THE HOME (A SMALL CARD THAT OPENS THIS POP-UP)'),
        el('label', { class: 'check' }, hfree, 'FREE PRINTING: EVERY CARD THEY PRINT GOES STRAIGHT OUT, NO APPROVAL'),
        el('label', { class: 'check' }, hon, 'THEIR OWN ORDER, SIZES AND SCREEN'), hlist, el('label', {}, 'SMALL CARDS TO A SCREEN', hper)),
        more(false, 'THE CARD',
        el('label', {}, 'TIPS TITLE (PRINTED ABOVE THE TIP)', f.ttl),
        el('label', {}, 'ANIMALS, EACH WITH THE TIP THAT PRINTS UNDER IT (EMPTY: NO TIP)', el('div', { style: 'display:grid;gap:8px' }, ...an))),
        el('div', { class: 'acts' },
          el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { read(); put(); } }),
          el('button', { type: 'button', text: 'SAVE AS TEMPLATE', onclick: () => { read(); const t = popTpl(p); t.name = prompt('Template name', p.name || '') || p.name; doc.tpl.push(t); put(); } }),
          el('button', { type: 'button', text: 'NEW LINK', onclick: () => { if (confirm('A new link and QR. Posters with the old QR stop working.')) { read(); p.key = popMint(); put(); } } }),
          el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: () => { if (confirm('Delete ' + (p.name || p.id) + '? Its link stops working.')) { doc.pops.splice(i, 1); put(); } } })));
    };
    const tcards = doc.tpl.length ? el('section', { class: 'ed' }, el('h3', { text: 'TEMPLATES' }), ...doc.tpl.map((t, i) => el('div', { class: 'acts' }, el('span', { text: (t.name || 'TEMPLATE').toUpperCase(), style: 'min-width:160px' }),
      el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: () => { if (confirm('Delete the template ' + (t.name || '') + '? Pop-ups made from it stay.')) { doc.tpl.splice(i, 1); put(); } } })))) : '';
    main.replaceChildren(...head('Pop-ups'), make, ...doc.pops.map(card), tcards);
  }

  /* ───────── the home: which cards stand on novel.global, in what order, big or small. It writes the same cards text CARDS · AS TEXT
     shows, under it on the same page (a "# id" block for each card, with size and hide lines), so anything typed there is kept ───────── */
  const HOME_CARDS = [['intro', 'OPENER', 'small'], ['radio', 'DIRECT ACTION RADIO', 'small'], ['wish', 'BLUEPAPER', 'small'], ['research', 'RESEARCH BOARD', 'small'], ['zine', 'DESIGN PRINT', 'small'], ['kit', 'ISLAND', 'small'], ['space', 'ISLAND ARCHIPELAGOS', 'small'],
    ['weather', 'WEATHER', 'nine'], ['news', 'NEWS', 'nine'], ['events', 'LAN PARTIES', 'nine'], ['fiction', 'FICTION', 'nine'], ['nonfiction', 'NON-FICTION', 'nine'], ['survival', 'SURVIVAL', 'nine'],
    ['cards', 'PLAYING', 'nine'], ['tarot', 'TAROT', 'nine'], ['pl-pl-2uqn', 'SESAME', 'nine'], ['portfolio', 'PORTFOLIO', 'small', 1], ['slot-2', 'OPEN ISLAND', 'nine', 1], ['slot-3', 'MAKE', 'nine', 1]];
  const JOIN0 = { weather: 'week', news: 'week', events: 'week', fiction: 'read', nonfiction: 'read', survival: 'read', cards: 'deck', tarot: 'deck', 'pl-pl-2uqn': 'deck' };
  /* ───────── the label: what a first visit meets, set like the label beside a work in a gallery. Its lines, its links, its counts, and the
     islands people are sent to find. All of it is the label setting (public) and the isles setting (each island's place, shown only while it is open) ───────── */
  async function label() {
    const [st, pr] = await Promise.all([(await api('settings')).json(), api('printers').then(r => r.json()).catch(() => ({ printers: [] }))]);
    let L = {}; try { L = st.label ? JSON.parse(st.label) : {}; } catch (e) { L = {}; } let I = {}; try { I = st.isles ? JSON.parse(st.isles) : {}; } catch (e) { I = {}; }
    L.links = Array.isArray(L.links) ? L.links : []; L.counts = Array.isArray(L.counts) ? L.counts : [];
    const inp = (v, o) => { const e = el('input', o || {}); e.value = v == null ? '' : v; return e; }, ta = (v, rows) => { const e = el('textarea', { rows: String(rows || 3) }); e.value = v || ''; return e; };
    const on = el('input', { type: 'checkbox' }); on.checked = !!L.on;
    const f = { top: inp(L.top), sub: inp(L.sub), title: inp(L.title), meta: inp(L.meta), credit: inp(L.credit), num: inp(L.num), body: ta(L.body, 14), never: inp(L.never), hold: inp(L.hold), more: inp(L.more), less: inp(L.less), line: inp(L.line, { maxlength: '220' }) };
    const as = el('select', {}, el('option', { value: 'i', text: 'i OPENS THE WHOLE LABEL (AS BUILT). NOTHING SHOWS UNTIL AN i IS TAPPED' }), el('option', { value: 'over', text: 'i OPENS IT SMALL, OVER THE SITE' }), el('option', { value: 'card', text: 'i OPENS A SMALL CARD: ONE SENTENCE, THEN FULL SCREEN WITH THE FILM' })); as.value = L.as === 'card' || L.as === 'over' ? L.as : 'i';
    const fold = inp(L.fold || 0, { type: 'number', min: '0', max: '20', step: '1' }), cnt = el('select', {}, ...[['open', 'SHOWN'], ['more', 'UNDER MORE'], ['off', 'HIDDEN']].map(([v, t]) => el('option', { value: v, text: t }))); cnt.value = L.cnt || 'open';
    const sel = (opts, v) => { const e = el('select', {}, ...opts.map(([x, t]) => el('option', { value: x, text: t }))); e.value = v; return e; }, num = (v, min, max) => inp(v, { type: 'number', min: String(min), max: String(max), step: '1' });
    const at = sel([['top', 'TOP'], ['mid', 'MIDDLE'], ['low', 'BOTTOM']], 'mid'), fo = el('input', { type: 'checkbox' }), fv = inp(80, { type: 'range', min: '0', max: '100', step: '1' }), fvn = el('span', { class: 'hint' });
    const ff = inp(''), fs = sel([['below', 'UNDER THE LABEL'], ['above', 'OVER THE LABEL']], 'below'), fw = num(100, 30, 100), fm = num('', 1, 1000000), fe = num('', 1, 500), fsay = el('small', { class: 'hint' });
    fv.oninput = () => { fvn.textContent = fv.value; };
    const film = F => { F = F || {}; at.value = L.at === 'top' || L.at === 'low' ? L.at : 'mid'; fo.checked = !!F.on; ff.value = F.file || ''; fs.value = F.side === 'above' ? 'above' : 'below'; fw.value = F.w || 100; fv.value = F.vol == null || F.vol === '' ? 80 : F.vol; fvn.textContent = fv.value; fm.value = F.max || ''; fe.value = F.each || ''; }; film(L.film);
    api('film').then(r => r.json()).then(j => { fsay.textContent = 'PLAYED TODAY: ' + (j.today || 0) + ' · ' + (!j.bucket ? 'NO FILMS BUCKET YET' : j.found ? 'FILE FOUND' : 'FILE NOT FOUND'); }).catch(() => {});
    const TO = [['card', 'THE BACK OF THE FIRST CARD'], ['islands', 'FIND AN ISLAND (THE LIST OF PRINTERS)'], ['kit', 'BUILD YOUR OWN (THE KIT PAGE)'], ['note', 'ETHICS AND AI DISCLOSURE'], ['url', 'A LINK OF ITS OWN']];
    const lbox = el('div', { style: 'display:grid;gap:8px' }), cbox = el('div', { style: 'display:grid;gap:8px' });
    const drawL = () => lbox.replaceChildren(...L.links.map((k, i) => { const before = inp(k.b), words = inp(k.t), to = el('select', {}, ...TO.map(([v, t]) => el('option', { value: v, text: t }))), url = inp(k.u, { placeholder: 'https://' }); to.value = k.to || 'url'; url.hidden = to.value !== 'url';
        before.oninput = () => { k.b = before.value; }; words.oninput = () => { k.t = words.value; }; url.oninput = () => { k.u = url.value.trim(); }; to.onchange = () => { k.to = to.value; url.hidden = to.value !== 'url'; };
        return el('div', { class: 'r-ln' }, el('label', {}, 'WORDS BEFORE', before), el('label', {}, 'LINKED WORDS', words), el('label', {}, 'GOES TO', to), el('label', {}, 'LINK', url), el('button', { type: 'button', text: '×', title: 'Remove', onclick: () => { L.links.splice(i, 1); drawL(); } })); }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'ADD A LINK', onclick: () => { L.links.push({ b: '', t: '', to: 'url', u: '' }); drawL(); } })));
    const SRC = [['', 'TYPED HERE'], ['paired', 'LIVE: PRINTERS PAIRED'], ['printed', 'LIVE: PRINTS MADE']];
    const drawC = () => cbox.replaceChildren(...L.counts.map((k, i) => { const now = inp(k.now), goal = inp(k.goal), pre = inp(k.pre, { maxlength: '4' }), words = inp(k.t), src = el('select', {}, ...SRC.map(([v, t]) => el('option', { value: v, text: t }))), url = inp(k.u, { placeholder: 'https://' }); src.value = k.live || ''; now.disabled = !!src.value;
        now.oninput = () => { k.now = now.value.trim(); }; goal.oninput = () => { k.goal = goal.value.trim(); }; pre.oninput = () => { k.pre = pre.value; }; words.oninput = () => { k.t = words.value; }; url.oninput = () => { k.u = url.value.trim(); }; src.onchange = () => { k.live = src.value; now.disabled = !!src.value; };
        return el('div', { class: 'r-ct' }, el('label', {}, 'SIGN', pre), el('label', {}, 'NOW', now), el('label', {}, 'OF', goal), el('label', {}, 'WORDS', words), el('label', {}, 'COUNTED', src), el('label', {}, 'PROOF OR DETAIL (A LINK)', url), el('button', { type: 'button', text: '×', title: 'Remove', onclick: () => { L.counts.splice(i, 1); drawC(); } })); }),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'ADD A COUNT', onclick: () => { L.counts.push({ pre: '', now: '', goal: '', t: '', live: '', u: '' }); drawC(); } })));
    drawL(); drawC();
    const read = () => ({ on: on.checked, top: f.top.value.trim(), sub: f.sub.value.trim(), title: f.title.value.trim(), meta: f.meta.value.trim(), credit: f.credit.value.trim(), num: f.num.value.trim(), body: f.body.value.replace(/\r/g, '').trim(), never: f.never.value.trim(), hold: f.hold.value.trim(), more: f.more.value.trim(), less: f.less.value.trim(), fold: Math.max(0, Math.round(+fold.value) || 0), cnt: cnt.value, at: at.value, as: as.value, line: f.line.value.trim(), film: { on: fo.checked, file: ff.value.trim(), side: fs.value, w: Math.max(30, Math.min(100, +fw.value || 100)), vol: +fv.value, max: Math.max(0, Math.round(+fm.value) || 0), each: Math.max(0, Math.round(+fe.value) || 0) },
      links: L.links.filter(k => (k.t || '').trim()).map(k => ({ b: (k.b || '').trim(), t: k.t.trim(), to: k.to || 'url', u: /^https:\/\//.test(k.u || '') ? k.u : '' })), counts: L.counts.filter(k => (k.t || '').trim()).map(k => ({ pre: k.pre || '', now: k.now || '', goal: k.goal || '', t: k.t.trim(), live: k.live || '', u: /^https:\/\//.test(k.u || '') ? k.u : '' })) });
    const fill = o => { L = o || {}; L.links = Array.isArray(L.links) ? L.links : []; L.counts = Array.isArray(L.counts) ? L.counts : []; on.checked = !!L.on; Object.keys(f).forEach(k => { f[k].value = L[k] || ''; }); fold.value = L.fold || 0; cnt.value = L.cnt || 'open'; as.value = L.as === 'card' || L.as === 'over' ? L.as : 'i'; film(L.film); drawL(); drawC(); };
    const put = async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('label'); };
    const lab = el('section', { class: 'ed' }, el('h3', { text: 'THE LABEL' }), el('small', { class: 'hint', text: 'Shown over the site on each first visit, until the visitor says never again. It is a part of the page, not a new window, so a browser that blocks pop-ups still shows it. Everything on it is written here.' }),
      el('label', { class: 'check' }, on, 'SHOWN'),
      el('div', { class: 'two' }, el('label', {}, 'AS', as), el('label', {}, 'ONE SENTENCE ON THE CARD (EMPTY: THE FIRST OF THE WORDS)', f.line)),
      el('div', { class: 'two' }, el('label', {}, 'FIRST LINE (WHO)', f.top), el('label', {}, 'SECOND LINE (WHERE FROM)', f.sub)),
      el('div', { class: 'two' }, el('label', {}, 'TITLE', f.title), el('label', {}, 'UNDER THE TITLE (YEAR, WHAT IT IS MADE OF)', f.meta)),
      el('div', { class: 'two' }, el('label', {}, 'SMALL LINE (CREDIT)', f.credit), el('label', {}, 'NUMBER AT ITS RIGHT', f.num)),
      el('label', {}, 'WORDS (A BLANK LINE STARTS A NEW PARAGRAPH)', f.body),
      el('div', { class: 'two' }, el('label', {}, 'PARAGRAPHS SHOWN BEFORE MORE (0 SHOWS THEM ALL)', fold), el('label', {}, 'COUNTS', cnt)),
      el('div', { class: 'two' }, el('label', {}, 'THE KEY THAT OPENS THE REST', f.more), el('label', {}, 'THE KEY THAT CLOSES IT AGAIN', f.less)),
      el('label', {}, 'LINKS, ONE A LINE, UNDER THE WORDS', lbox), el('label', {}, 'COUNTS, AT THE FOOT', cbox),
      el('div', { class: 'two' }, el('label', {}, 'THE SWITCH (NEVER SHOW AGAIN)', f.never), el('label', {}, 'THE PROMPT (A LONG PRESS OR A DOUBLE TAP PUTS THE LABEL AWAY)', f.hold)),
      el('label', {}, 'WHERE IT SITS ON THE SCREEN', at),
      el('h3', { text: 'THE FILM' }), el('small', { class: 'hint', text: 'A film from the films bucket, played beside the label. It plays on this site only, a piece at a time, with no save key. When a limit is reached the player is left out until the next day.' }), fsay,
      el('label', { class: 'check' }, fo, 'SHOWN'),
      el('div', { class: 'two' }, el('label', {}, 'FILE (ITS NAME IN THE BUCKET)', ff), el('label', {}, 'WHERE', fs)),
      el('div', { class: 'two' }, el('label', {}, 'WIDTH (30 TO 100, OF THE LABEL)', fw), el('label', {}, 'VOLUME ', fvn, fv)),
      el('div', { class: 'two' }, el('label', {}, 'PLAYS A DAY, EVERYONE', fm), el('label', {}, 'PLAYS A DAY, ONE VISITOR', fe)),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => put({ label: JSON.stringify(read()) }) }),
        el('button', { type: 'button', text: 'CHOOSE FILE', title: 'Fill every box from a label file', onclick: () => { const fi = el('input', { type: 'file', accept: '.json,application/json' }); fi.onchange = async () => { try { fill(JSON.parse(await fi.files[0].text())); } catch (e) { alert('Not a label file.'); } }; fi.click(); } }),
        el('button', { type: 'button', text: 'SEE IT', onclick: () => window.open('/?label=1', '_blank', 'noopener') })));
    /* the islands: where each is, for the people sent to find one */
    const rows = (pr.printers || []).filter(p => p.paired).map(p => { const d = I[p.id] || (I[p.id] = {}), hide = el('input', { type: 'checkbox' }), open = el('input', { type: 'checkbox' }), addr = inp(d.addr), lat = inp(d.lat), lng = inp(d.lng), words = inp(d.words, { maxlength: '160' }), find = inp(d.find, { maxlength: '90', placeholder: 'Back counter, under the clock' }), spot = inp('', { placeholder: 'Paste a map link, or: -37.81, 144.96' }), pic = el('img', { alt: '', style: 'max-height:70px;max-width:120px;border:1px solid #ccd;border-radius:4px' + (d.pic ? '' : ';display:none') });
      hide.checked = !d.hide; open.checked = d.open === true; if (d.pic) pic.src = URL.createObjectURL(dataBlob(d.pic));
      hide.onchange = () => { d.hide = !hide.checked; }; open.onchange = () => { d.open = open.checked; }; addr.oninput = () => { d.addr = addr.value.trim(); }; lat.oninput = () => { d.lat = lat.value.trim(); }; lng.oninput = () => { d.lng = lng.value.trim(); }; words.oninput = () => { d.words = words.value.trim(); }; find.oninput = () => { d.find = find.value.trim(); };
      /* a map link pasted (Google, Apple, OpenStreetMap) or two numbers: the latitude and longitude fill themselves in */
      spot.oninput = () => { const v = decodeURIComponent(spot.value), m = /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(v) || /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(v) || /[?&](?:q|ll|mlat|query|daddr)=(-?\d{1,2}\.\d+)[,&](?:mlon=)?(-?\d{1,3}\.\d+)/.exec(v) || /#map=\d+\/(-?\d{1,2}\.\d+)\/(-?\d{1,3}\.\d+)/.exec(v) || /^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/.exec(v);
        if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) { lat.value = d.lat = (+m[1]).toFixed(6); lng.value = d.lng = (+m[2]).toFixed(6); spot.style.borderColor = '#2FBF55'; } else spot.style.borderColor = spot.value ? '#E25C40' : ''; };
      return el('div', { style: 'display:grid;gap:8px;padding:10px 0;border-top:1px solid #dde' }, el('b', { text: (p.name || p.id).toUpperCase() }),
        el('div', { class: 'acts' }, el('label', { class: 'check' }, hide, 'LISTED'), el('label', { class: 'check' }, open, 'OPEN EVEN WITH NO POP-UP ON IT')),
        el('label', {}, 'PLACE (PASTE A MAP LINK; THE NUMBERS FILL IN)', spot), el('div', { class: 'three' }, el('label', {}, 'ADDRESS', addr), el('label', {}, 'LATITUDE', lat), el('label', {}, 'LONGITUDE', lng)), el('label', {}, 'HOW TO FIND IT (ONE LINE, SHOWN ON ARRIVAL)', find), el('label', {}, 'A FEW WORDS (WHAT IT IS, WHAT IS THERE)', words),
        el('div', { class: 'acts' }, pic, el('button', { type: 'button', text: 'PICTURE', onclick: () => { const fi = el('input', { type: 'file', accept: 'image/*' }); fi.onchange = async () => { if (!fi.files[0]) return; d.pic = await islePic(fi.files[0]); pic.src = URL.createObjectURL(dataBlob(d.pic)); pic.style.display = ''; }; fi.click(); } }), el('button', { type: 'button', text: '×', title: 'Take the picture off', onclick: () => { delete d.pic; pic.style.display = 'none'; } }))); });
    const isl = el('section', { class: 'ed' }, el('h3', { text: 'THE ISLANDS' }), el('small', { class: 'hint', text: 'The page people are sent to: novel.global/islands. Each paired printer, whether it is on, and whether it is open. Where it is shows only while it is open (a pop-up is open on it, or it is ticked open here).' }),
      ...(rows.length ? rows : [el('p', { class: 'empty', text: 'NO PRINTER IS PAIRED YET' })]),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => put({ isles: JSON.stringify(I) }) }), el('button', { type: 'button', text: 'SEE IT', onclick: () => window.open('/islands', '_blank', 'noopener') })));
    main.replaceChildren(...head('Label'), lab, noteCard(st, async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show('label'); }), notesCard(st), isl);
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
      r.name = known ? known[1] : r.id.toUpperCase(); r.size = sz ? sz[1].toLowerCase() : known ? known[2] : 'full'; r.own = known ? known[2] : 'full'; r.off = !!(known && known[3]); r.hide = r.ls.some(l => /^\s*hide\s*$/i.test(l)) || (r.off && !r.ls.some(l => /^\s*show\s*$/i.test(l))); const jl = r.ls.map(l => /^\s*join\s*:\s*([a-z0-9-]*)\s*$/i.exec(l)).filter(Boolean)[0]; r.join0 = JOIN0[r.id] || ''; r.join = jl ? (/^none$/i.test(jl[1]) ? '' : jl[1].toLowerCase()) : r.join0; const ll = r.ls.map(l => /^\s*logos\s*:\s*(.*)$/i.exec(l)).filter(Boolean)[0]; r.logos = ll ? ll[1].trim() : ''; r.rest = r.ls.filter(l => !/^\s*(hide|show|size\s*:.*|join\s*:.*|logos\s*:.*)\s*$/i.test(l)); });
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
    const cardsEd = el('section', { class: 'ed' }, el('h3', { text: 'CARDS' }), hint('Which cards stand on the home, in what order and at what size. BIG fills the screen, SMALL stands three to a screen, and NINE stands in the library, nine to a screen. Untick SHOWN to take a card off.'), list,
      hint('LOGOS: partner logos, small, at the bottom right of a card. Use site paths such as /logos/rmit.png, /logos/inaturalist.png, /logos/epson.png, /logos/blue4est.png, or mark for novel.global, with commas between. Empty: none.'), hint('A SET name joins cards: every card with that name stands at one size, here and on each person’s HOME panel. Empty: on its own.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ cards: text() }) }),
        el('button', { type: 'button', text: 'AS THEY STARTED', onclick: () => { if (confirm('Put every card back as it started? Words typed for the cards go too.')) save({ cards: '' }); } })));
    const look = el('section', { class: 'ed' }, el('h3', { text: 'LOOK' }), hint('Five switches for how every card stands.'),
      chk('hm-all', !!st.cartridges, 'EVERY CARD SMALL'), hint('On: the big cards stand small too, three to a screen, each with its title and one thing of its own.'),
      chk('hm-one', st.oneIsland !== false, 'ISLAND ON ISLAND ARCHIPELAGOS'), hint('On: the ISLAND card is folded into ISLAND ARCHIPELAGOS, which carries the ONE CLICK INSTALL key, the printer and its line. Off: ISLAND stands as its own card.'),
      chk('hm-talk', !!st.smallTalk, 'TALK KEY ON SMALL CARDS'), chk('hm-find', !!st.smallFind, 'PRINTER KEY ON SMALL CARDS'), hint('Off: the small cards stand clean.'),
      chk('hm-jel', !!st.jellyStamp, 'SECOND JELLYFISH AS A STAMP'), hint('Off: drawn like the novel.global mark. On: the round dotted one from the print pass.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ cartridges: $('#hm-all').checked, oneIsland: $('#hm-one').checked, smallTalk: $('#hm-talk').checked, smallFind: $('#hm-find').checked, jellyStamp: $('#hm-jel').checked }) })));
    let op = {}; try { op = st.opener ? JSON.parse(st.opener) : {}; } catch (e) { op = {}; }
    const of = (k, ph, rows) => { const t = el('textarea', { rows: rows || 2, placeholder: ph, style: 'width:100%' }); t.value = op[k] || ''; t.dataset.k = k; return t; };
    const ofs = [of('head', 'A new kind of physical internet, built from repurposed waste.'), of('lede', 'Connecting independent publishing stations through a local network powered by open-source technology.', 3),
      of('body', 'Each printer becomes a local point of connection and distribution, enabling people to publish, exchange and share creative ideas in public, professional and community spaces.', 5), of('sign', 'Island Archipelagos', 1), of('bar', 'novel.global provides the operating system, software and blueprints to build your own.', 2)];
    const opener = el('section', { class: 'ed' }, el('h3', { text: 'OPENER' }), hint('The first card on the site: its headline, words and signature.'),
      el('label', {}, 'HEADLINE', ofs[0]), el('label', {}, 'LEDE', ofs[1]), el('label', {}, 'WORDS', ofs[2]), hint('A blank line starts a new paragraph.'), el('label', {}, 'SIGNED', ofs[3]), el('label', {}, 'BLACK BAR', ofs[4]),
      hint('Empty: the words shown in grey stay.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const o = {}; ofs.forEach(t => { if (t.value.trim()) o[t.dataset.k] = t.value.trim(); }); save({ opener: JSON.stringify(o) }); } })));
    /* the novel.global business card: what it made, and its partners; one a line */
    let bz = {}; try { bz = st.bizcard ? JSON.parse(st.bizcard) : {}; } catch (e) { bz = {}; }
    const bzl = el('textarea', { rows: 7, style: 'width:100%', placeholder: 'I W.I.S.H.™ framework\nPoP™ Proof of Presence\nIsland Archipelagos OS\nLAN parties\nbluepaper strategy\nsolar thermal printer from e-waste' }), bzp = el('textarea', { rows: 5, style: 'width:100%', placeholder: '/logos/rmit.png\n/logos/inaturalist.png\n/logos/blue4est.png\nRaspberry Pi' });
    bzl.value = (bz.list || []).join('\n'); bzp.value = (bz.partners || []).join('\n');
    const lines = t => t.value.split('\n').map(x => x.trim()).filter(Boolean);
    const bizEd = el('section', { class: 'ed' }, el('h3', { text: 'BUSINESS CARD' }), hint('What novel.global made, and its partners. Hold BUSINESS on the playing cards to see it.'), el('label', {}, 'MADE BY NOVEL.GLOBAL', bzl), hint('One a line, up to seven.'), el('label', {}, 'PARTNERS', bzp),
      hint('One a line, up to five: a logo on the site such as /logos/rmit.png, or a name set in type. Empty: the words shown in grey stay.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const o = {}; if (lines(bzl).length) o.list = lines(bzl).slice(0, 7); if (lines(bzp).length) o.partners = lines(bzp).slice(0, 5); save({ bizcard: JSON.stringify(o) }); } })));
    /* the SPECIES LIST card's curated list: one name a line, as the guide writes it, or its id */
    const spl = el('textarea', { rows: 8, style: 'width:100%', placeholder: 'Tawny Frogmouth\nSuperb Fairywren\nLaughing Kookaburra\nPowerful Owl' }); spl.value = st.species || '';
    const spEd = el('section', { class: 'ed' }, el('h3', { text: 'SPECIES LIST' }), hint('The species on the SPECIES LIST card.'), el('label', {}, 'CURATED', spl), hint('One a line, up to twenty. Empty: ten chosen by novel.global.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ species: lines(spl).slice(0, 20).join('\n') }) })));
    /* the showcase of what people make: how much of it shows, and in what groups */
    let sc = {}; try { sc = JSON.parse(st.showcase || '{}') || {}; } catch (e) { sc = {}; }
    const scCap = el('input', { type: 'number', min: 0, max: 5000, step: 9, value: sc.cap || '', placeholder: 'ALL', style: 'width:7em' }), scHero = el('input', { type: 'number', min: 0, max: 6, value: sc.heroes == null ? 3 : sc.heroes, style: 'width:5em' });
    const scSh = el('textarea', { rows: 4, style: 'width:100%', placeholder: 'GAMES\nTOOLS\nPRINTS' }); scSh.value = (sc.shelves || []).join('\n');
    const scEd = el('section', { class: 'ed' }, el('h3', { text: 'SHOWCASE' }), hint('How much of what people make shows, and in what groups.'), el('label', {}, 'AT MOST ', scCap), hint('How many made cards show, nine to a page. Empty: all of them.'),
      chk('sc-star', !!sc.star, 'STARRED ONLY'), hint('On: only the plays starred here show; a search, a shelf or an island still finds the rest.'),
      el('label', {}, 'HEROES ', scHero), hint('Big cards (BIG on a play) shown with the big cards, starred first.'),
      el('label', {}, 'SHELVES', scSh), hint('One a line, in the order they stand. A play joins one with SHELF on its approval.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ showcase: JSON.stringify({ cap: Math.max(0, Math.round(+scCap.value || 0)), star: $('#sc-star').checked, heroes: Math.max(0, Math.min(6, Math.round(+scHero.value))), shelves: lines(scSh).map(v => v.toUpperCase().slice(0, 16)).slice(0, 12) }) }) })));
    main.replaceChildren(...head('Home'), opener, bizEd, spEd, scEd, cardsEd, look);
  }

  async function printers() { const r = await api('printers'); const { printers: list } = await r.json(); try { const st0 = await (await api('settings')).json(); BUILD = st0.builds ? JSON.parse(st0.builds) : {}; } catch (e) { BUILD = {}; }
    main.replaceChildren(...head("Printers"), pairCard(list), await joinCard(), await classCard(), await codesCard(), await welcomeCard(), buildsCard(), ...list.map(printerCard)); }
  /* ───────── builds: what an island's keeper can change from their home. One choice an island (and one for islands with none of their
     own); CUSTOM opens the parts. A keeper only ever sees what is in theirs, and the site refuses the rest ───────── */
  const BPARTS = [['name', 'NAME'], ['pics', 'PICTURES'], ['links', 'CONNECTIONS'], ['cards', 'CARDS'], ['picks', 'PICKS'], ['passes', 'PASSES'], ['use', 'STAMPS'], ['gap', 'GAP'], ['gang', 'GANG'], ['joins', 'JOINS'], ['home', 'HOME']];
  const BPRE = { full: BPARTS.map(x => x[0]), simple: ['name', 'pics', 'gap', 'passes', 'home'] };
  let BUILD = {};
  const buildList = id => { const v = id ? ((BUILD.isles || {})[id] ?? BUILD.def ?? 'full') : (BUILD.def ?? 'full'); return Array.isArray(v) ? v : (BPRE[v] || BPRE.full); };
  function buildRow(id) {
    const cur = id ? (BUILD.isles || {})[id] : BUILD.def, kind = Array.isArray(cur) ? 'custom' : (cur || (id ? 'same' : 'full'));
    const sel = el('select', { 'aria-label': 'Build', 'data-auto': '' }, ...[...(id ? [['same', 'AS NEW ISLANDS']] : []), ['full', 'FULL: EVERYTHING'], ['simple', 'SIMPLE: NAME, PICTURES, GAP, PASSES'], ['custom', 'CUSTOM']].map(([v, t]) => el('option', { value: v, text: t }))); sel.value = kind;
    const say = el('span', { class: 'note' }), parts = el('div', { class: 'bparts', 'data-auto': '', hidden: kind !== 'custom' }, ...BPARTS.map(([k, t]) => { const c = el('input', { type: 'checkbox' }); c.dataset.k = k; c.checked = buildList(id).includes(k); return el('label', { class: 'check' }, c, t); }));
    const put = async () => { const v = sel.value === 'custom' ? [...parts.querySelectorAll('input')].filter(c => c.checked).map(c => c.dataset.k) : sel.value; BUILD.isles = BUILD.isles || {};
      if (id) { if (v === 'same') delete BUILD.isles[id]; else BUILD.isles[id] = v; } else BUILD.def = v; parts.hidden = sel.value !== 'custom';
      say.textContent = '…'; const r = await api('settings', { method: 'POST', body: JSON.stringify({ builds: JSON.stringify(BUILD) }) }).catch(() => null); say.textContent = r && r.ok ? 'SAVED' : 'NOT SAVED'; setTimeout(() => { say.textContent = ''; }, 1600); };
    sel.addEventListener('change', () => { if (sel.value === 'custom') { const base = buildList(id); parts.querySelectorAll('input').forEach(c => { c.checked = base.includes(c.dataset.k); }); } put(); });
    parts.addEventListener('change', put);
    return el('div', { class: 'build' }, el('label', { title: id ? 'What this island’s keeper can change from their home. They only ever see what is in it.' : 'For every island with no build of its own' }, 'BUILD', sel), say, parts); }
  function buildsCard() { return el('section', { class: 'printer' }, el('h3', { text: 'BUILDS' }),
    el('small', { class: 'hint', text: 'A build is what an island’s keeper can change from their own home: its name, pictures, connections, cards, picks, passes, stamps, the gap between prints and its gang. FULL is all of it; SIMPLE is name, pictures, gap and passes; CUSTOM ticks each part. A keeper only ever sees what is in their build, and the site refuses the rest. This one is for new islands and any left AS NEW ISLANDS; each island below has its own.' }), buildRow(null)); }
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
    const note = el('section', { class: 'ed' }, el('h3', { text: 'ETHICS AND AI DISCLOSURE' }), hint('The long page behind “Ethics and AI disclosure” on the back of the first card, and behind a label link set to it. # a heading, ## a smaller one, - a list line, > a quoted line, a blank line a new paragraph.'), nta, el('label', {}, 'ITS SLIP (PRINTED FROM A DESK, WITH THE CODE THAT OPENS THE PAGE)', nsl), el('label', { class: 'check' }, npub, 'LINK IT FROM THE BACK OF THE FIRST CARD (ANYONE CAN THEN READ IT)'),
      st.noteKey && st.note ? el('p', { class: 'hint', text: nurl() }) : hint('SAVE makes its link. Only people given the link can read it.'),
      el('div', { class: 'acts' },
        el('button', { type: 'button', text: 'CHOOSE FILE', onclick: () => { const fi = el('input', { type: 'file', accept: '.txt,.md,text/plain,text/markdown' }); fi.onchange = async () => { if (fi.files[0]) nta.value = (await fi.files[0].text()).slice(0, 80000); }; fi.click(); } }),
        el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ note: nta.value, noteSlip: nsl.value, notePub: npub.checked ? '1' : '', noteKey: st.noteKey || nmint() }) }),
        st.noteKey ? el('button', { type: 'button', text: 'COPY LINK', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(nurl()); } }) : '',
        st.noteKey ? el('button', { type: 'button', text: 'NEW LINK', onclick: () => { if (confirm('A new link. The old one stops working.')) save({ note: nta.value, noteSlip: nsl.value, notePub: npub.checked ? '1' : '', noteKey: nmint() }); } }) : '',
        st.note ? el('button', { type: 'button', class: 'no', text: 'DELETE', onclick: () => { if (confirm('Delete the private page? Its link stops working.')) save({ note: '', noteSlip: '', notePub: '', noteKey: '' }); } }) : ''));
    return note; }
  /* the note each card brings up once, as it is first reached: a blank line between paragraphs; a short first line is its heading */
  function notesCard(st) {
    let N = {}; try { N = JSON.parse(st.notes || '{}') || {}; } catch (e) { N = {}; }
    const on = el('input', { type: 'checkbox' }); on.checked = N.on !== false; const say = el('small', { class: 'hint' });
    const nas = el('select', {}, el('option', { value: 'i', text: 'i: OPENED FROM THE SMALL i ON ITS CARD (AS BUILT)' }), el('option', { value: 'pop', text: 'POP: COMES UP ONCE AS ITS CARD IS REACHED' })); nas.value = N.as === 'pop' ? 'pop' : 'i';
    const F = [['radio', 'DIRECT ACTION RADIO'], ['wish', 'BLUEPAPER'], ['research', 'RESEARCH BOARD'], ['zine', 'DESIGN PRINT'], ['kit', 'ISLAND (MAKE YOUR OWN)'], ['space', 'ISLAND ARCHIPELAGOS (EMPTY, SO OFF)'], ['utils', 'FIRST 3 × 3 (WEATHER TO CARDS)'], ['soon', 'SECOND 3 × 3 (COMING)'], ['dev', 'YOUR CARDS']]
      .map(([k, t]) => { const x = el('textarea', { rows: '8' }); x.value = N[k] || ''; const fm = el('input', { placeholder: 'FILE NAME IN THE FILMS BUCKET', maxlength: '80' }); fm.value = ((N.films || {})[k] || {}).file || ''; return [k, t, x, fm]; });
    const save = async () => { const o = { on: on.checked, as: nas.value, films: {} }; for (const [k, t, x, fm] of F) { o[k] = x.value.replace(/\r/g, '').trim(); const fl = fm.value.trim(); if (fl && !/^\w[\w.-]{0,79}\.(mp4|webm|mov)$/.test(fl)) { say.textContent = t + ': THE FILM IS A FILE NAME ENDING .mp4, .webm OR .mov'; return; } if (fl) o.films[k] = { file: fl, vol: 80 }; } await api('settings', { method: 'POST', body: JSON.stringify({ notes: JSON.stringify(o) }) }); say.textContent = 'SAVED'; };
    return el('section', { class: 'ed' }, el('h3', { text: 'CARD NOTES' }), el('small', { class: 'hint', text: 'Each comes up once, small, as its card is first reached; one tap puts it away. A turn from day to night brings them back. A blank line between paragraphs; a short first line is the heading; the first paragraph shows, the rest under More. Empty: no note. A film sits above the words and plays like the label film, under its limits.' }),
      el('label', { class: 'check' }, on, 'SHOWN'), el('label', {}, 'AS', nas), ...F.map(([, t, x, fm]) => el('div', { style: 'display:grid;gap:10px;margin:0 0 22px' }, el('label', {}, t, x), el('label', {}, 'FILM (EMPTY: NONE)', fm))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: save }), say)); }

  /* CODES: whether a ghost island's set-up makes a code real (OPEN, as built), or only a print does (PRESENCE: proof of presence);
     the codes made real so far, by a print or by a ghost, and wiping them; and the words shown with a code or a key and with the reward */
  async function codesCard() { const st = await (await api('settings')).json(); let n = { print: 0, ghost: 0 }; try { n = await (await api('codes')).json(); } catch (e) { /* none */ }
    let w = {}; try { w = JSON.parse(st.codeNotes || '{}') || {}; } catch (e) { w = {}; }
    const acc = el('select', {}, ...[['open', 'OPEN: A GHOST ISLAND’S CODE COUNTS'], ['pop', 'PRESENCE: ONLY A PRINT COUNTS']].map(([v, t]) => el('option', { value: v, text: t, ...((st.access || 'open') === v ? { selected: '' } : {}) })));
    const say = el('small', { class: 'hint' }), gone = el('small', { class: 'hint' });
    const wipe = async (what, sure) => { if (!confirm(sure)) return; const j = await (await api('makers', { method: 'POST', body: JSON.stringify({ wipe: what }) })).json(); gone.textContent = (j.wiped || 0) + ' WIPED'; setTimeout(() => show('printers'), 900); };
    const ky = el('input', { maxlength: '200', placeholder: 'Opens your island on any phone.' }); ky.value = w.key || '';
    const kp = el('input', { maxlength: '200', placeholder: 'Screenshot or download it.' }); kp.value = w.keep || '';
    const rw = el('textarea', { rows: '4', maxlength: '900', placeholder: 'Your island is on. Your code lets you save, talk and keep passes.' }); rw.value = w.reward || '';
    const pp = el('input', { maxlength: '200', placeholder: 'Print it at a printer to make it real.' }); pp.value = w.pop || '';
    return el('section', { class: 'ed' }, el('h3', { text: 'CODES' }),
      el('small', { class: 'hint', text: `${n.print || 0} made real by a print, ${n.ghost || 0} by a ghost island. Both open everything: saving, talking, passes and the home. A ghost’s code carries a GHOST badge until its maker prints.` }),
      el('label', { class: 'row' }, el('span', { text: 'ACCESS' }), acc),
      el('small', { class: 'hint', text: 'OPEN, as built: building a ghost island and pairing it also makes a code real, with no trip to a printer. PRESENCE: only a print at a real printer does. Codes already made real stay either way.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ access: acc.value }) }); say.textContent = 'SAVED'; } }), say),
      el('h3', { text: 'CODE WORDS' }), el('small', { class: 'hint', text: 'Shown with a code or an island’s key, and when a ghost island is switched on. Empty: the words shown in grey.' }),
      el('label', {}, 'WITH AN ISLAND’S KEY', ky), el('label', {}, 'KEEP IT (WITH A CODE AND A KEY)', kp), el('label', {}, 'THE REWARD, WHEN A GHOST IS SWITCHED ON', rw), el('label', {}, 'WITH PRESENCE ON', pp),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE WORDS', onclick: async () => { const o = {}; [['key', ky], ['keep', kp], ['reward', rw], ['pop', pp]].forEach(([k, e]) => { const v = e.value.trim(); if (v) o[k] = v; });
        await api('settings', { method: 'POST', body: JSON.stringify({ codeNotes: Object.keys(o).length ? JSON.stringify(o) : '' }) }); say.textContent = 'SAVED'; } })),
      more(false, 'WIPE CODES', el('div', { class: 'acts' },
        el('button', { type: 'button', class: 'no', text: 'WIPE GHOST CODES', onclick: () => wipe('ghost', 'Wipe every code a ghost island made real? Those codes go back to waiting for a print. Printed codes stay.') }),
        el('button', { type: 'button', class: 'no', text: 'WIPE ALL CODES', onclick: () => wipe('all', 'Wipe every code, printed and ghost? Everyone has to print at a printer again to save and talk. This cannot be undone.') }), gone))); }
  async function welcomeCard() {
    let w = {}; try { w = await (await fetch('/api/welcome', { cache: 'no-store' })).json(); } catch (e) { w = {}; }
    const on = el('input', { type: 'checkbox' }); on.checked = w.on !== false;
    const hd = el('input', { maxlength: '42' }); hd.value = w.head || ''; const url = el('input', { placeholder: 'https://' }); url.value = w.url || '';
    const tx = el('textarea', { rows: '14', style: 'font-family:var(--mono);max-width:44ch' }); tx.value = (w.lines || []).join('\n');
    const say = el('small', { class: 'hint' });
    const save = async () => { const u = url.value.trim(); if (u && !/^https:\/\//.test(u)) { say.textContent = 'THE LINK STARTS WITH https://'; return; }
      await api('settings', { method: 'POST', body: JSON.stringify({ welcome: JSON.stringify({ on: on.checked, head: hd.value.trim(), url: u, lines: tx.value.replace(/\r/g, '').split('\n').map(s => s.replace(/\s+$/, '')) }) }) }); say.textContent = 'SAVED'; };
    return el('section', { class: 'ed' }, el('h3', { text: 'THE JOINED SLIP' }), el('small', { class: 'hint', text: 'Printed by a printer once it joins a Wi-Fi: these words, then a code that opens the link. Plain letters only, 42 to a line. Each printer asks for them as it joins.' }),
      el('label', { class: 'check' }, on, 'PRINTED'), el('div', { class: 'two' }, el('label', {}, 'HEADING', hd), el('label', {}, 'LINK (A POP-UP OR ANY PAGE)', url)), el('label', {}, 'WORDS, ONE LINE EACH', tx),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: save }), say)); }

  /* ───────── the portfolio: posts written here, kept as drafts until published; a cover, a category, links ───────── */
  async function coverOf(id, img) { try { const r = await api(`posts/${id}/cover`); img.src = URL.createObjectURL(await r.blob()); } catch (e) { /* none */ } }
  async function posts() {
    const r = await api('posts'); const { posts: list } = await r.json();
    const rows = list.map(x => { const img = x.cover ? el('img', { alt: '' }) : el('span', { class: 'ph' }); if (x.cover) coverOf(x.id, img);
      return el('div', { class: 'post-row' }, img, el('div', {}, el('b', { text: x.title }), el('span', { class: 'note', text: `${{ published: 'PUBLISHED', deleted: 'ARCHIVED' }[x.status] || 'DRAFT'} · ${x.cat || 'WORK'} · ${x.day || ''} · /blog.html#${x.slug}` })),
        el('button', { type: 'button', text: 'EDIT', onclick: () => editor(x.id) })); });
    main.replaceChildren(...head('Blog'), el('div', { class: 'acts', style: 'margin:0 0 12px' }, el('button', { type: 'button', class: 'on', text: 'NEW POST', onclick: () => editor(null) }), el('a', { href: 'blog.html', target: '_blank', rel: 'noopener', class: 'note', text: 'THE PORTFOLIO ↗' })),
      ...(rows.length ? rows : [el('p', { class: 'empty', text: 'NO POSTS YET' })]));
  }
  /* a cover chosen on this device: made smaller and re-encoded here, which also drops its location and camera details */
  const shrink = file => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); let q = 0.82, u = c.toDataURL('image/jpeg', q); while (u.length > 400e3 && q > 0.4) { q -= 0.08; u = c.toDataURL('image/jpeg', q); } while (u.length > 400e3 && c.width > 320) { const t = document.createElement('canvas'); t.width = Math.round(c.width * 0.8); t.height = Math.round(c.height * 0.8); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0); u = c.toDataURL('image/jpeg', 0.7); } URL.revokeObjectURL(im.src); res(u); }; im.onerror = rej; im.src = URL.createObjectURL(file); });
  async function editor(id) {
    const x = id ? (await (await api('posts/' + id)).json()).post : { title: '', summary: '', body: '', cat: '', links: [], day: new Date().toISOString().slice(0, 10), status: 'draft' };
    let cover; const cv = el('img', { class: 'cv', alt: '' }); if (id && x.cover) coverOf(id, cv);
    const f = (n, tag = 'input', attrs = {}) => el(tag, { name: n, ...attrs });
    const title = f('title', 'input', { maxlength: 140, required: true }); title.value = x.title;
    const cat = f('cat', 'input', { maxlength: 40, placeholder: 'ONE OF THE TWELVE CURATIONS', list: 'cur-list' }); cat.value = x.cat || '';
    const curs = await curationsOf(); const dl = el('datalist', { id: 'cur-list' }, ...curs.filter(c => c.name).map(c => el('option', { value: c.name })));
    const day = f('day', 'input', { type: 'date' }); day.value = x.day || '';
    const sum = f('summary', 'textarea', { rows: 2, maxlength: 400 }); sum.value = x.summary || '';
    const body = f('body', 'textarea', { class: 'body', maxlength: 40000, placeholder: 'Paragraphs between blank lines. A line starting ## is a heading.' }); body.value = x.body || '';
    const links = f('links', 'textarea', { rows: 3, placeholder: 'https://… one a line' }); links.value = (x.links || []).join('\n');
    const pick = f('cover', 'input', { type: 'file', accept: 'image/*' }); pick.addEventListener('change', async () => { const fl = pick.files[0]; if (!fl) return; cover = await shrink(fl); cv.src = URL.createObjectURL(fl); });
    const note = el('span', { class: 'note' });
    const save = async status => {
      if (!title.value.trim()) { title.focus(); return; }
      note.textContent = 'SAVING…';
      let j; try { const r = await api('posts', { method: 'POST', body: JSON.stringify({ id: id || undefined, title: title.value, cat: cat.value, day: day.value, summary: sum.value, body: body.value, links: links.value.split('\n').map(s => s.trim()).filter(Boolean), status, ...(cover ? { cover } : {}) }) }); j = await r.json(); }
      catch (e) { if (e.message !== 'locked') note.textContent = `NOT SAVED · ${e.message === '413' ? 'TOO LARGE: A SMALLER COVER' : e.message === '400' ? 'THE COVER COULD NOT BE READ: TRY ANOTHER' : `THE SERVER SAID ${e.message}`}`; return null; }
      id = j.id; if (status !== 'published') { note.textContent = 'SAVED AS A DRAFT'; return j; }
      /* published: checked against what everyone is served, so the word on the page is the truth */
      const live = await fetch('/api/posts', { cache: 'no-store' }).then(r => r.json()).then(x => (x.posts || []).some(q => q.slug === j.slug)).catch(() => false);
      note.textContent = live ? `PUBLISHED · LIVE AT /blog.html#${j.slug}` : 'SAVED, BUT NOT YET LISTED FOR EVERYONE: PRESS PUBLISH AGAIN'; return j;
    };
    main.replaceChildren(el('form', { class: 'ed', onsubmit: e => e.preventDefault() },
      el('label', {}, 'TITLE', title), el('div', { class: 'two' }, el('label', {}, 'CURATION', cat, dl), el('label', {}, 'DATE', day)),
      el('label', {}, 'SUMMARY', sum), el('label', {}, 'BODY', body), el('label', {}, 'LINKS', links),
      el('label', {}, 'COVER', cv, pick),
      el('div', { class: 'acts' },
        el('button', { type: 'button', text: 'SAVE DRAFT', onclick: () => save('draft') }),
        el('button', { type: 'button', class: 'on', text: x.status === 'published' ? 'UPDATE' : 'PUBLISH', onclick: () => save('published') }),
        x.status === 'published' ? el('button', { type: 'button', text: 'UNPUBLISH', onclick: () => save('draft') }) : null,
        el('button', { type: 'button', text: 'PREVIEW', onclick: async () => { await save(x.status === 'published' ? 'published' : 'draft'); window.open(`blog.html?preview=${encodeURIComponent(id)}`, '_blank'); } }),
        id ? el('button', { type: 'button', class: 'no', text: 'ARCHIVE', onclick: async () => { if (!confirm('Archive this post? It comes off the blog and stays here as ARCHIVED.')) return; await api('posts/' + id, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); show('posts'); } }) : null,
        el('button', { type: 'button', text: 'BACK', onclick: () => show('posts') }), note)));
  }

  /* ───────── the overview: what waits, what is on, what happened today and this week ───────── */
  const TRAFFIC = { 'open-aura': 'novel.global opened', 'open-studio': 'studio opened', 'open-portfolio': 'portfolio opened', begin: 'pieces begun', print: 'prints pressed', wall: 'hung on the wall', song: 'songs kept', device: 'devices opened', 'stories:sent': 'stories sent', stories: 'stories read', 'places:sent': 'places suggested', places: 'places read', inat: 'iNaturalist asked', osm: 'OpenStreetMap asked', img: 'photographs passed', posts: 'portfolio read', receipts: 'prints followed' };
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
  const JOBS = [['courses', 'Change a course week', 'Its question, slip and slides'], ['home', 'Arrange the home', 'The opener, and which cards show'], ['words', 'Change a line', 'Any words on the site'], ['posts', 'Write a post', 'For the blog'],
    ['popups', 'Open a pop-up', 'Its link, QR and desk'], ['printers', 'Look after a printer', 'Pair it, test it, turn it off'], ['pinetum', 'Check the pinetum', 'Trees met, lists and copies'], ['data', 'Back everything up', 'Two zips, kept somewhere else']];
  function startCard(o) {
    const J = o.jobs || {}, held = (J.queued || 0) + (J.held || 0), W = [[o.stories.waiting, 'piece', 'waiting for you to approve', 'waiting', 1], [o.places.waiting, 'place', 'suggested', 'places', 1], [J.failed, 'print', 'failed this week', 'printers', 1], [held, 'print', 'in a queue', 'printers']].filter(w => w[0]);
    return el('section', { class: 'start' },
      el('div', { class: 'wants' }, ...(W.length ? W.map(([n, one, t, to, hot]) => el('button', { type: 'button', class: hot ? 'hot' : '', onclick: () => go(to) }, el('b', { text: String(n) }), el('span', { text: one + (n === 1 ? '' : 's') + ' ' + t }))) : [el('p', { text: 'Nothing is waiting for you.' })])),
      el('div', { class: 'jobs' }, ...JOBS.map(([id, t, d]) => el('button', { type: 'button', 'data-job': id, onclick: () => go(id) }, el('b', { text: t }), el('span', { text: d })))),
      el('div', { class: 'acts sws', id: 'quick2' })); }
  async function overview() {
    clearTimeout(ovT);
    const o = await (await api('overview')).json(); const tr = (await (await api('traffic')).json()).traffic || [];
    if (tab !== 'overview') return;
    const S = o.stories, Pl = o.places, Po = o.posts, J = o.jobs, fresh = t => t && Date.now() - t < 2 * 60e3;
    const read = (n, label, to, hot) => el('button', { type: 'button', class: 'rd' + (hot && n ? ' hot' : ''), onclick: () => to && show(to) }, el('b', { text: String(n || 0).padStart(3, '0') }), el('span', { text: label }));
    const days = [...new Set(tr.map(r => r.day))].sort().slice(-14), per = (d, re) => tr.filter(r => r.day === d && re.test(r.k)).reduce((a, r) => a + r.n, 0);
    const keys = Object.keys(TRAFFIC).filter(k => o.week[k] || o.today[k]), top = Math.max(1, ...keys.map(k => o.week[k] || 0));
    const hud = el('section', { class: 'hud' },
      el('header', {}, el('b', { text: 'NOVEL.GLOBAL // STATUS' }), el('span', { text: 'SYNC ' + new Date(o.at).toLocaleTimeString('en-AU') }),
        el('button', { type: 'button', text: 'SAVE SNAPSHOT', onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...o, traffic: tr }, null, 1)], { type: 'application/json' })), download: `novel-global-status-${new Date().toISOString().slice(0, 16).replace(':', '')}.json` }); document.body.append(a); a.click(); a.remove(); } })),
      /* today against Cloudflare's free allowances: calm past 60%, resting past 85% (talk and new places wait for tomorrow; printing goes on) */
      (() => { const U = o.use || { req: 0, w: 0, r2: 0, cap: { req: 1, w: 1, r2: 1 }, level: 0 }, bar = (n, cap, label, txt) => el('div', { class: 'act free' }, el('span', { text: label }), el('i', { class: 'bar', style: `width:${Math.min(100, Math.round(100 * n / cap))}%${n / cap >= 0.85 ? ';background:#E25C40' : n / cap >= 0.6 ? ';background:#F2C14E' : ''}` }), el('b', { text: txt }));
        return el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'FREE ALLOWANCE · TODAY · ' + ['ALL CLEAR', 'CALM: PRINTERS ASK LESS OFTEN', 'RESTING: TALK AND NEW PLACES WAIT FOR TOMORROW'][U.level || 0] }),
          bar(U.req, U.cap.req, 'REQUESTS', `${U.req.toLocaleString()} / ${U.cap.req.toLocaleString()}`), bar(U.w, U.cap.w, 'ROWS WRITTEN', `${U.w.toLocaleString()} / ${U.cap.w.toLocaleString()}`),
          bar(U.r2, U.cap.r2 * 0.8, 'PHOTOGRAPHS AND POSTERS (R2)', `${(U.r2 / 1e9).toFixed(2)} / ${(U.cap.r2 * 0.8 / 1e9).toFixed(0)} GB`)); })(),
      el('div', { class: 'row' },
        el('div', { class: 'cell g' }, gauge([[S.waiting, '#E25C40'], [S.shown, '#7FE3D3'], [S.refused, '#5F6B7A'], [S.deleted, '#2A3542']], 'SENT')),
        el('div', { class: 'cell g' }, gauge([[Pl.waiting, '#E25C40'], [Pl.shown, '#7FE3D3'], [Pl.deleted, '#2A3542']], 'PLACES')),
        el('div', { class: 'cell g' }, gauge([[J.printed, '#7FE3D3'], [(J.queued || 0) + (J.held || 0), '#F2C14E'], [J.failed, '#E25C40']], 'PRINTS 7D')),
        el('div', { class: 'cell rds' }, read(S.waiting, 'WAITING', 'waiting', 1), read(Pl.waiting, 'PLACES IN', 'places', 1), read((J.queued || 0) + (J.held || 0), 'IN A QUEUE', 'printers', 1), read(J.failed, 'FAILED 7D', 'printers', 1), read(Po.published, 'POSTS LIVE', 'posts'), read(S.deleted, 'ARCHIVED', 'deleted'))),
      el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'VISITS · 14 DAYS' }), trace(days.map(d => per(d, /^open-/))), el('div', { class: 'ticks' }, ...days.map(d => el('span', { text: d.slice(8) })))),
      el('div', { class: 'row wide' },
        el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'UNITS' }), ...o.printers.map(p => el('div', { class: 'unit' + (fresh(p.seen) ? ' live' : '') }, el('i', { class: 'led' }), el('b', { text: (p.name || p.id).toUpperCase() }),
          el('span', { text: [p.paired ? 'PAIRED' : 'UNPAIRED', p.seen ? (fresh(p.seen) ? 'LISTENING' : 'LAST ' + new Date(p.seen).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })) : 'NEVER HEARD', p.mesh && o.settings && o.settings.meshOn ? 'MESH' : '', p.touch ? 'SCREEN' : ''].filter(Boolean).join(' · ') })))),
        el('div', { class: 'cell' }, el('i', { class: 'cap', text: 'ACTIVITY · TODAY / 7 DAYS' }), ...(keys.length ? keys.map(k => el('div', { class: 'act' }, el('span', { text: TRAFFIC[k].toUpperCase() }), el('i', { class: 'bar', style: `width:${Math.round(100 * (o.week[k] || 0) / top)}%` }), el('b', { text: `${o.today[k] || 0} / ${o.week[k] || 0}` }))) : [el('span', { class: 'cap', text: 'NOTHING COUNTED YET' })]))));
    const how = el('details', { class: 'how', open: OV_OPEN }, el('summary', { text: 'HOW IT IS GOING' }), hud); how.addEventListener('toggle', () => { OV_OPEN = how.open; });
    main.replaceChildren(...head('Today'), startCard(o), how); quick2();
    const again = () => { ovT = setTimeout(() => { if (tab !== 'overview') return; if (document.hidden) return again(); overview().catch(() => {}); }, 30000); }; again();
  }


  /* ───────── settings: how the devices are earned, the aura's motion, the phreak, the twelve curations, and going back to base ───────── */
  async function curationsOf() { try { const st = await (await api('settings')).json(); const c = st.curations ? JSON.parse(st.curations) : []; return Array.from({ length: 12 }, (_, i) => c[i] || { name: '', about: '' }); } catch (e) { return Array.from({ length: 12 }, () => ({ name: '', about: '' })); } }
  async function site() {
    const st = await (await api('settings')).json(); let g = {}; try { g = st.gates ? JSON.parse(st.gates) : {}; } catch (e) { g = {}; }
    const save = async o => { await api('settings', { method: 'POST', body: JSON.stringify(o) }); show(tab); };
    /* each setting says, in plain words, what it changes, what to type, and what a visitor then sees */
    const hint = t => el('small', { class: 'hint', text: t });
    /* the devices, like a game: earned one a poster (as set), all open, or all closed */
    /* seven devices, each earned on its own: 0 is open from the start */
    const mode = el('select', {}, ...[['earn', 'EARNED: EACH AFTER ITS OWN NUMBER OF POSTERS'], ['open', 'OPEN: ALL FROM THE START'], ['closed', 'CLOSED: ONLY THOSE SET TO 0']].map(([v, t]) => el('option', { value: v, text: t }))); mode.value = g.mode || 'earn';
    const DEVS7 = [['music', 'MUSIC (THE SOUND KEY)', 0, 'The round sound key, top right of the first screen. Plays the music and the desk.'], ['intention', 'INTENTION AND W.I.S.H.', 0, 'Writing what was noticed and the four W.I.S.H. lines.'],
      ['print', 'ART AND PRINT', 0, 'Making the poster (stickers, photos, pixel art) and printing it.'], ['radio', 'RADIO (COMPLEX)', 1, 'The full radio in the studio: layers, moods, the map.'], ['wish', 'RESEARCH BOARD', 2, 'The studio board for gathering species, notes and places.'],
      ['design', 'DESIGN (COMPLEX ART)', 3, 'The studio print shop: full poster design.'], ['desk', 'FOUR-TRACK DESK', 4, 'The four-layer sound desk.']];
    const old = Array.isArray(g.at) ? { radio: g.at[0], wish: g.at[1], design: g.at[2] } : (g.at || {});
    const at = DEVS7.map(([k, , d]) => { const n = el('input', { type: 'number', min: 0, max: 50, step: 1 }); n.value = String(old[k] != null ? old[k] : d); n.dataset.k = k; return n; });
    const gates = el('section', { class: 'ed' }, el('h3', { text: 'DEVICES' }),
      hint('Each visitor opens the site step by step: the eye (photo booth) first; a photo opens the map disc and the sound; an intention opens W.I.S.H. and the radio; a song, art or a whole W.I.S.H. opens the pencil, art and print; a poster with art printed opens the wave and design; a second poster, the portfolio. A number here (whole posters, 0 to 50) also opens that part after that many posters, for everyone. Saved, it reaches visitors on their next load; what a visitor opened stays open.'),
      el('label', {}, 'MODE', mode), hint('EARNED: each part opens at its own number. OPEN: all seven show to everyone straight away (the numbers are ignored). CLOSED: only parts set to 0 show, the rest stay hidden for everyone.'),
      el('div', { class: 'three' }, ...DEVS7.map(([, t, , d], i) => el('label', {}, t, at[i], hint(d)))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ gates: JSON.stringify({ mode: mode.value, at: Object.fromEntries(at.map(n => [n.dataset.k, Math.max(0, Math.min(50, Math.round(+n.value || 0)))])) }) }) })));
    /* motion: calm, as built, or chaos; and the phreak, base64 drifting under the stars */
    const fx = el('select', {}, ...[['calm', 'CALM: SLOWER, FEWER PARTICLES'], ['base', 'AS BUILT'], ['chaos', 'CHAOS: FASTER, MORE, RESTLESS']].map(([v, t]) => el('option', { value: v, text: t }))); fx.value = st.fx || 'base';
    const motion = el('section', { class: 'ed' }, el('h3', { text: 'MOTION AND PHREAK' }), hint('How the aura moves for every visitor. Someone who asks their device for less motion always gets stillness.'),
      el('label', {}, 'MOTION', fx), hint('CALM: slower, with fewer stars and particles. AS BUILT: as designed. CHAOS: faster, more of them, restless. Applies to every visitor on their next load.'),
      el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox' }); c.checked = !!st.phreak; c.id = 'phreak'; return c; })(), 'BASE64 PHREAK'), hint('Ticked: faint lines of base64 (the text a poster becomes when it travels by mesh radio) drift under the stars. Unticked: none.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ fx: fx.value, phreak: $('#phreak').checked }) })));
    /* the twelve curations of the portfolio */
    const curs = await curationsOf(); const rows = curs.map((c, i) => { const n = el('input', { type: 'text', maxlength: 40, placeholder: `CURATION ${String(i + 1).padStart(2, '0')}` }), a = el('input', { type: 'text', maxlength: 200, placeholder: 'A LINE ABOUT IT (OPTIONAL)' }); n.value = c.name || ''; a.value = c.about || ''; return [n, a]; });
    const cur = el('section', { class: 'ed' }, el('h3', { text: 'BLOG · THE TWELVE CURATIONS' }), hint('NAME: up to 40 characters, the tab\'s title on the blog. ABOUT: up to 200 characters, one line under it (leave empty for none). A tab with no name is hidden. Renaming keeps the posts in it. Saved, the portfolio shows it straight away.'),
      ...rows.map(([n, a], i) => el('div', { class: 'two' }, el('label', {}, String(i + 1).padStart(2, '0'), n), el('label', {}, 'ABOUT', a))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ curations: JSON.stringify(rows.map(([n, a]) => ({ name: n.value.trim(), about: a.value.trim() }))) }) })));
    /* back to base: archived (so it can come back), never the printers, their tokens or the password */
    const R = ['stories', 'example', 'places', 'posts', 'words', 'settings', 'traffic', 'fresh'], RL = { stories: 'Every story, noticing and pack, to the archive', example: 'Board 00, back to the site\'s own', places: 'Every place added or suggested, to the archive', posts: 'Every published post, back to a draft', words: 'The words, the template and the cities, back to the site\'s own', settings: 'The settings, back to as built', traffic: 'The counts, from zero',
      fresh: 'A FRESH START, FOR GOOD. Deletes every maker and code, poster, talk, tape, print, pass, joined island, like and gang, with their pictures, and clears every phone on its next visit. These stay: printers, pop-ups, islands, cards, posts, places, species, radio songs, stickers, films, words, counts and 888. Download everything first, under KEEP → DATA' };
    const boxes = R.map(k => { const c = el('input', { type: 'checkbox' }); c.dataset.k = k; return el('label', { class: 'check' }, c, RL[k]); });
    const reset = el('section', { class: 'ed' }, el('h3', { text: 'BACK TO THE BASE VERSION' }), hint('Tick what goes back, press RESET WHAT IS TICKED, then type RESET to confirm. Stories and places can be brought back from INBOX → ARCHIVE. The printers, their tokens and the password are never touched, and what visitors made on their own phones stays with them.'), ...boxes,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'RESET WHAT IS TICKED', onclick: async () => { const o = {}; boxes.forEach(b => { const c = b.querySelector('input'); if (c.checked) o[c.dataset.k] = true; }); if (!Object.keys(o).length) return; if (prompt('Type RESET to go back to the base version for what is ticked.') !== 'RESET') return;
        let r = null, j = {}; try { r = await api('reset', { method: 'POST', body: JSON.stringify(o) }); j = await r.json().catch(() => ({})); } catch (e) { r = null; }
        if (!r || !r.ok) { alert('The reset did not go through' + (r ? ' (' + r.status + ')' : '') + '. Nothing was changed. Try again, or send this to whoever helps with the site.'); return; }
        alert('Done.' + (o.fresh ? ' A fresh start: every maker, code, print and pass is gone' + (j.files ? ', with ' + j.files + ' stored files' : '') + '. Phones clear themselves on their next visit.' : '')); show('overview'); badges(); } })),
      el('h3', { text: 'DRAFTS IN THIS BROWSER' }), hint('Clears what is half made in this browser: the open piece, the W.I.S.H. and intention being written, songs, loops, mixes, tapes, recordings and constellations. Finished posters, the wall, the boards, the code and the journey so far stay.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'CLEAR DRAFTS', onclick: async () => { if (!confirm('Clear the drafts in this browser? Finished posters stay.')) return;
        ['da.wish.v1', 'da.done.v1', 'da.figs.v1', 'da.aura.songs', 'da.base.song', 'da.base.songs', 'da.loops.v1', 'da.mixes.v1', 'da.tapes.v1'].forEach(k => localStorage.removeItem(k));
        const idb = (name, v, fn) => new Promise(r => { try { const q = indexedDB.open(name, v); q.onupgradeneeded = () => { try { q.transaction.abort(); } catch (e) { /* new */ } r(); }; q.onerror = q.onblocked = () => r(); q.onsuccess = () => { const d = q.result; try { fn(d, r); } catch (e) { d.close(); r(); } }; } catch (e) { r(); } });
        await idb('novelglobal', 2, (d, r) => { if (!d.objectStoreNames.contains('piece')) { d.close(); return r(); } const t = d.transaction('piece', 'readwrite'); t.objectStore('piece').clear(); t.oncomplete = t.onerror = () => { d.close(); r(); }; });
        await idb('novelglobal-kept', 1, (d, r) => { if (!d.objectStoreNames.contains('kv')) { d.close(); return r(); } const t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv'), c = s.openCursor(); c.onsuccess = () => { const k = c.result; if (k) { if (/^rec:/.test(k.key)) k.delete(); k.continue(); } }; t.oncomplete = t.onerror = () => { d.close(); r(); }; });
        alert('Drafts cleared. Finished posters stay.'); } })),
      el('h3', { text: 'THIS BROWSER' }), hint('Clears everything made in this browser on novel.global, finished posters too, so the site opens as new. Nothing on the server changes, and this page stays open.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'CLEAR THIS BROWSER', onclick: async () => { if (!confirm('Clear everything made in this browser on novel.global?')) return; Object.keys(localStorage).filter(k => /^da\./.test(k)).forEach(k => localStorage.removeItem(k)); await new Promise(r => { try { const q = indexedDB.deleteDatabase('novelglobal'); q.onsuccess = q.onerror = q.onblocked = r; } catch (e) { r(); } }); alert('Cleared. novel.global opens as new in this browser.'); } })));
    /* the start and the booth: the discs' words, the checklist, how a print starts, the booth's timing */
    let so = {}; try { so = st.start ? JSON.parse(st.start) : {}; } catch (e) { so = {}; }
    const chk = (id, on, t) => el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox', id }); c.checked = on; return c; })(), t);
    const pn = el('select', {}, ...[['paper', 'AS THE PAPER: BLUE PRINTS NIGHT, WHITE PRINTS DAY'], ['day', 'ALWAYS DAY: BLACK ON WHITE'], ['night', 'ALWAYS NIGHT: WHITE ON SOLID BLACK']].map(([v, t]) => el('option', { value: v, text: t }))); pn.value = so.printNight || 'paper';
    const tq = el('select', {}, ...[['booth', 'THE PHOTO BOOTH'], ['home', 'THE START']].map(([v, t]) => el('option', { value: v, text: t }))); tq.value = so.touchTo === 'home' ? 'home' : 'booth';
    const num = (v, mn, mx, stp) => { const n = el('input', { type: 'number', min: mn, max: mx, step: stp }); n.value = String(v); return n; };
    const bh = num(so.boothHome != null ? so.boothHome : 15, 1, 60, 0.5), bg = num(so.boothGap != null ? so.boothGap : 10, 0, 240, 1), bl = el('input', { type: 'text', maxlength: 160, placeholder: 'EMPTY: EL NIÑO\'S LINE OF THE DAY' }); bl.value = so.boothLine || '';
    const start = el('section', { class: 'ed' }, el('h3', { text: 'START AND BOOTH' }), hint('The first screen, how a print starts, and the photo booth.'),
      chk('so-words', so.discWords !== false, 'THE THREE DISCS SAY WHAT THEY DO, ONCE'), hint('Ticked: under the three round buttons on the first screen, their words (Share what you noticed, Make a song, Print a photo) show once, then fade. Unticked: the buttons alone, no words.'),
      chk('so-check', so.checklist === true, 'THE CHECKLIST BESIDE DAY AND NIGHT'), hint('Off as built. Ticked: a short list sits top left of what each visitor has done (Photo, Intention, Song, W.I.S.H., Poster, Design), opening for ten seconds on each new one; it never shows for a visitor who opened everything at once. Unticked: never shown.'),
      el('label', {}, 'THE TOUCH SCREEN\'S QR OPENS', tq), hint('Its QR is novel.global/t. THE PHOTO BOOTH: straight to taking a photo and printing it there, with the code on the slip. THE START: the site as it opens for anyone.'),
      el('label', {}, 'A PRINT STARTS', pn), hint('How a poster first prints on the 80 mm paper. AS THE PAPER: a blue poster prints dark (white on a dark shade), a white poster prints light. ALWAYS DAY: black on white. ALWAYS NIGHT: white on solid black (a style can ask for a fine shade instead). A visitor can still flip it with the moon key before they print.'),
      el('div', { class: 'three' }, el('label', {}, 'BOOTH: THE PASS SHOWS FOR (SECONDS)', bh, hint('After a booth print or save, a ring closes with "your code is on the paper" for this long, then the phone goes back to novel.global. 1 to 60, halves allowed. As built: 15.')),
        el('label', {}, 'BOOTH: MINUTES BETWEEN PRINTS FROM ONE PHONE', bg, hint('After printing, the same phone can print again after this many minutes. Until then the print button counts down; save still works. Whole minutes, 0 to 240; 0 means no wait. As built: 10. Counted on each phone, so another phone can print straight away.'))),
      el('label', {}, 'BOOTH: THE LINE UNDER THE PHOTO', bl), hint('Empty: El Niño\'s fact of the day, a new one each day. Your own words: printed under every booth photo instead. A single dash (-): no line. Either way a visitor can press ❝ for another of El Niño\'s lines or ⊘ to take it off.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ start: JSON.stringify({ boothLine: bl.value.trim(), touchTo: tq.value, discWords: $('#so-words').checked, checklist: $('#so-check').checked, printNight: pn.value, boothHome: Math.max(1, Math.min(60, +bh.value || 15)), boothGap: Math.max(0, Math.min(240, Math.round(+bg.value || 0))) }) }) })));
    /* print quality: one of five sets, and any of its tweaks turned apart (each OFF goes back to the set's own) */
    const PQS = THERMAL.SETS;
    let pqo = {}; try { pqo = st.printq ? JSON.parse(st.printq) : {}; } catch (e) { pqo = {}; }
    const pqp = el('select', {}, ...[['soft', 'SOFT: AS BEFORE, LIGHT AND GENTLE'], ['crisp', 'CRISP: DARKER MID-TONES, SHARPER (AS BUILT)'], ['bold', 'BOLD: FULL BLACKS, THICKER WORDS'], ['screen', 'SCREEN: AN EVEN DOT PATTERN'], ['graphic', 'GRAPHIC: BLACK OR WHITE, NO GREYS']].map(([v, t]) => el('option', { value: v, text: t }))); pqp.value = PQS[pqo.preset] ? pqo.preset : 'crisp';
    const PQT = [['clip', 'STRETCH (% LET GO AT EACH END)', 0, 10, 0.5, 'How far the darkest and lightest parts are pushed to pure black and white. Higher: punchier, less grey.'], ['gamma', 'MID-TONES (HIGHER: DARKER)', 0.3, 1.6, 0.02, 'The fix for prints that look light grey: higher makes faces and skies darker, lower lifts them.'], ['contrast', 'CONTRAST (0 TO 1)', 0, 1, 0.05, 'An S-curve: darks darker and lights lighter.'], ['local', 'LOCAL CONTRAST (0 TO 1)', 0, 1, 0.05, 'Detail lifted against what is near it (faces, fur, skies), so a photograph does not go flat on paper. 0.2 to 0.4 suits most.'], ['sharpen', 'SHARPEN (0 TO 2.5)', 0, 2.5, 0.1, 'Edges lifted so lines read clearly. Too high looks crunchy.'], ['lineCut', 'WORDS AND LINES CUT (120 TO 250)', 120, 250, 1, 'Anything darker than this in words, lines and icons prints black. Higher: bolder, faint lines kept.'], ['bolden', 'BOLDER (DOTS ADDED, 0 TO 2)', 0, 2, 1, 'Thickens words and lines by a dot or two. Helps small text.'], ['minText', 'SMALLEST WORDS ON A BOOTH SLIP (DOTS)', 10, 28, 1, 'Small words on a booth slip are never set under this. 18 reads easily.'], ['speed', 'PRINT SPEED (0: AS THE PRINTER IS SET, 1 SLOWEST TO 13)', 0, 13, 1, 'Slower prints darker and holds the greys better. 0 leaves the printer as it is set (the TM-T88V comes set to its fastest, 13). TUNE prints three speeds side by side.'], ['parts', 'HEAD PARTS (0: AS SET, 1, 2 OR 4)', 0, 4, 1, 'How many parts the head is heated in, one after another. 1 is darkest and quickest. 2 or 4 only if prints fade across the line on a weak power supply.']];
    const pqRows = PQT.map(([k, t, mn, mx, stp, h]) => { const on = el('input', { type: 'checkbox' }), n = el('input', { type: 'number', min: mn, max: mx, step: stp }); on.checked = pqo[k] != null; n.value = String(pqo[k] != null ? pqo[k] : PQS[pqp.value][k]); n.disabled = !on.checked; on.addEventListener('change', () => { n.disabled = !on.checked; if (!on.checked) n.value = String(PQS[pqp.value][k]); }); return { k, on, n, row: el('div', { class: 'two' }, el('label', { class: 'check' }, on, t), el('label', {}, '', n), hint(h)) }; });
    const pqd = el('select', {}, ...[['', 'GREY 16 · ORDER 2 (DEFAULT)'], ['auto', 'DOTS CHOSEN FOR EACH PHOTOGRAPH'], ...THERMAL.QUALITY.filter(q => q.id !== 'grey').map(q => [q.id, `${q.name}`]), ['floyd', 'FLOYD-STEINBERG: FULLER DARKS'], ['bayer', 'BAYER: EVEN SCREEN'], ['none', 'NONE: BLACK OR WHITE']].map(([v, t]) => el('option', { value: v, text: t }))); pqd.value = pqo.dither === 'grey' ? '' : ({ blue: 'fs', model: 'fs' })[pqo.dither] || pqo.dither || '';
    const pqg = el('select', {}, el('option', { value: 'b', text: 'ORDER 2 (DEFAULT)' }), el('option', { value: 'a', text: 'ORDER 1' })); pqg.value = pqo.order === 'a' ? 'a' : 'b';
    pqp.addEventListener('change', () => pqRows.forEach(r => { if (!r.on.checked) r.n.value = String(PQS[pqp.value][r.k]); }));
    /* the curve: three patches read off the calibration strip, printed on the printer itself (thermal.js draws it and lays out its dots) */
    const calOn = el('input', { type: 'checkbox' }); calOn.checked = !!pqo.cal; const K0 = THERMAL.cal(pqo.cal || THERMAL.CAL);
    const cals = [['b', 'SOLID BLACK UP TO PATCH'], ['m', 'HALF GREY AT PATCH'], ['w', 'PAPER FROM PATCH']].map(([k, t]) => { const n = el('input', { type: 'number', min: 0, max: 10, step: 0.5 }); n.value = String(K0[k]); return { k, n, row: el('label', {}, t, n) }; });
    const calOf = () => THERMAL.cal({ b: +cals[0].n.value, m: +cals[1].n.value, w: +cals[2].n.value });
    let prs = []; try { prs = (await (await api('printers')).json()).printers || []; } catch (e) { prs = []; }
    const pps = el('select', { 'aria-label': 'Printer for the strip' }, ...prs.map(p => el('option', { value: p.id, text: `${(p.name || p.id).toUpperCase()} · ${p.paper} MM${p.paired ? '' : ' · NOT PAIRED'}` })));
    const stripOf = () => { const p = prs.find(q => q.id === pps.value) || { paper: '80' }, P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, op = THERMAL.opts(THERMAL.settle(pqForm()));
      return { c: THERMAL.strip({ dots: P2.dots, cal: calOf(), dither: pqd.value || PQS[pqp.value].dither, speed: op.speed }), o: op }; };
    const stripBox = el('div', { class: 'big' }), stripSay = el('p', { class: 'note' });
    /* the photo test: the test photograph (or one of the owner's own), laid the five ways on one slip, seen here or printed */
    const pps2 = el('select', { 'aria-label': 'Printer for the photo test' }, ...prs.map(p => el('option', { value: p.id, text: `${(p.name || p.id).toUpperCase()} · ${p.paper} MM${p.paired ? '' : ' · NOT PAIRED'}` })));
    let testImg = null;
    const ownPick = el('button', { type: 'button', text: 'OWN PHOTO', title: 'Use one of your photographs instead of the dog', onclick: () => { const fi = el('input', { type: 'file', accept: 'image/*' }); fi.onchange = () => { if (!fi.files[0]) return; const im = new Image(); im.onload = () => { testImg = im; toneSay.textContent = 'YOUR PHOTO · PRESS SEE OR PRINT'; }; im.src = URL.createObjectURL(fi.files[0]); }; fi.click(); } });
    const testPic = () => testImg ? Promise.resolve(testImg) : new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = '/cards/found-dog.jpg'; });
    /* what SAVE stores, from the page as it is now */
    let toneNow = ['light', 'dark'].includes(pqo.tone) ? pqo.tone : 'normal';
    const pqForm = () => { const o = { preset: pqp.value }; if (toneNow !== 'normal') o.tone = toneNow; if (pqd.value) o.dither = pqd.value; if (pqg.value === 'a') o.order = 'a'; pqRows.forEach(r => { if (r.on.checked && r.n.value !== '') o[r.k] = +r.n.value; }); if (calOn.checked) o.cal = calOf(); return o; };
    let savedQ = JSON.stringify(pqo);
    /* TUNE: the settings as saved (read fresh, so the slip proves the save), clear steps either side of each, three speeds */
    /* the test log: every test printed from here numbered (TEST n at the top of the paper) and kept with its settings, what each letter was,
       and a small picture of it, so any slip in the hand can be matched to how it was made */
    const nextTest = async () => { try { return +(await (await api('tests')).json()).next || 0; } catch (e) { return 0; } };
    const sendTest = (pid, kind, n, t, c, bytes) => api('printers/' + pid, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: bytes, note: JSON.stringify({ n, kind, said: t.said || [], keys: t.keys || [], photo: kind === 'TEXT TEST' || kind === 'STRIP' ? '' : testImg ? 'OWN PHOTO' : 'THE DOG', pic: THERMAL.thumb(c, 160) }) }) }).catch(() => null);
    const logBox = el('div', {}), logDraw = async () => { let j = {}; try { j = await (await api('tests')).json(); } catch (e) { j = {}; } const L = j.tests || [];
      logBox.replaceChildren(...(L.length ? L.map(x => { let o = {}; try { o = JSON.parse(x.note || '{}') || {}; } catch (e) { o = {}; }
        return el('details', {}, el('summary', { text: `TEST ${o.n || '?'} · ${o.kind || 'SLIP'} · ${String(x.status || '').toUpperCase()} · ${moonOf(x.done || x.created)} · ${String(x.name || x.printer || '').toUpperCase()}` }),
          ...(o.said || []).concat(o.keys || []).map(t => el('p', { class: 'mono', text: String(t) })), o.photo ? el('p', { class: 'note', text: 'PHOTO: ' + o.photo }) : '', thumbCanvas(o.pic) || ''); }) : [el('p', { class: 'note', text: 'NO TESTS PRINTED YET' })])); };
    /* the tone test: the photograph (or one of the owner's own) as the site prints it now, light, normal and dark, each with its sixteen steps */
    const toneSay = el('p', { class: 'note' }), toneBox = el('div', { class: 'big' });
    const toneDo = async (go, only) => { const p = prs.find(q => q.id === pps2.value) || { paper: '80' }, P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, base = pqForm();
      toneSay.textContent = 'LAYING THE DOTS…'; await new Promise(r => setTimeout(r, 30));
      const n = go && pps2.value ? await nextTest() : 0; let t; try { t = THERMAL.toneTest(await testPic(), { dots: P2.dots, base, n, only }); } catch (e) { toneSay.textContent = 'THE PHOTO DID NOT LOAD'; return; }
      toneBox.replaceChildren(t.c); t.c.style.maxWidth = '100%'; if (!go) { toneSay.textContent = 'AS IT WILL PRINT, DOT FOR DOT'; return; } if (!pps2.value) { toneSay.textContent = 'NO PRINTER'; return; }
      toneSay.textContent = 'SENDING…'; const r = await sendTest(pps2.value, only ? 'TONE ' + only.toUpperCase() : 'TONE TEST', n, t, t.c, THERMAL.raster(t.c, Object.assign(THERMAL.opts(THERMAL.settle(base)), { grey: true }))); logDraw();
      toneSay.textContent = r && r.ok ? 'TEST ' + n + ' SENT. IT PRINTS THE NEXT TIME THE PI ASKS.' : 'NOT SENT. IS THE PRINTER PAIRED?'; };
    const toneBtns = ['light', 'normal', 'dark'].map(t => el('button', { type: 'button', class: t === toneNow ? 'on' : '', 'data-tone': t, text: t.toUpperCase(), onclick: async () => {
      toneNow = t; toneBtns.forEach(b => b.classList.toggle('on', b.dataset.tone === t)); let q0 = {}; try { const st0 = await (await api('settings')).json(); q0 = st0.printq ? JSON.parse(st0.printq) : {}; } catch (e) { q0 = {}; }
      if (t === 'normal') delete q0.tone; else q0.tone = t; await save({ printq: JSON.stringify(q0) }); savedQ = JSON.stringify(q0); toneDo(false); } }));
    /* the text test: the site's words four ways and the printer's own letters under them */
    const textSay = el('p', { class: 'note' }), textBox = el('div', { class: 'big' });
    const textDo = async go => { const p = prs.find(q => q.id === pps2.value) || { paper: '80' }, P2 = (window.DA_PRINTERS || {})[String(p.paper || 80)] || { dots: 512 }, op = THERMAL.opts(THERMAL.settle(pqForm())), n = go && pps2.value ? await nextTest() : 0, t = THERMAL.textTest({ dots: P2.dots, speed: op.speed, n });
      textBox.replaceChildren(t.c); t.c.style.maxWidth = '100%'; if (!go) { textSay.textContent = 'AS IT WILL PRINT, DOT FOR DOT. E TO H, THE PRINTER\'S OWN LETTERS, COME UNDER IT.'; return; } if (!pps2.value) { textSay.textContent = 'NO PRINTER'; return; }
      textSay.textContent = 'SENDING…'; const r = await sendTest(pps2.value, 'TEXT TEST', n, t, t.c, THERMAL.raster(t.c, Object.assign({}, op, { after: t.after }))); logDraw();
      textSay.textContent = r && r.ok ? 'TEST ' + n + ' ' + 'SENT. IT PRINTS THE NEXT TIME THE PI ASKS.' : 'NOT SENT. IS THE PRINTER PAIRED?'; };
    /* the darkness kept inside the printer (its switches' job, done from here): a lasting change, so asked first */
    const dk = el('select', { 'aria-label': 'Printer darkness' }, el('option', { value: 'dip', text: 'THE SWITCHES (AS BUILT)' }), ...[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map(v => el('option', { value: String(v), text: v ? (v > 0 ? '+' + v + ' DARKER' : v + ' LIGHTER') : '0 STANDARD' }))), dkSay = el('p', { class: 'note' });
    const dkDo = async () => { if (!pps2.value) { dkSay.textContent = 'NO PRINTER'; return; } const nm = (pps2.selectedOptions[0] || {}).textContent || pps2.value, said = dk.selectedOptions[0].textContent;
      if (!confirm(`Set the darkness kept inside ${nm} to ${said}? It stays in the printer, even when it is off, until set again. The printer restarts once it is set.`)) return;
      dkSay.textContent = 'SENDING…'; const r = await api('printers/' + pps2.value, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: THERMAL.darkness(dk.value === 'dip' ? 'dip' : +dk.value) }) }).catch(() => null);
      dkSay.textContent = r && r.ok ? 'SENT. THE PRINTER RESTARTS ONCE IT HAS IT; THEN PRINT THE PHOTO TEST AGAIN.' : 'NOT SENT. IS THE PRINTER PAIRED?'; };
    const printq = el('section', { class: 'ed' }, el('h3', { text: 'PRINT QUALITY' }),
      el('label', {}, 'SET', pqp), hint('Five ways a print is made. CRISP is as built. If prints come out light grey or muddy, try BOLD; for posters with lots of words, GRAPHIC. Each tweak below can be ticked to set it apart from the set; unticked, the set\'s own value is used.'),
      el('label', {}, 'DOTS FOR PHOTOGRAPHS', pqd), hint('GREY 16 · ORDER 2 is the default: every photograph in the printer\'s own sixteen greys, no dots (photo test 2, B). The dots stay here to compare. Words are never grey or dotted.'),
      el('label', {}, 'GREY ORDER', pqg), hint('Only for GREY 16. ORDER 2 steps evenly on the TM-T88V.'),
      more(pqRows.some(r => r.on.checked), 'TWEAKS, ONE BY ONE', ...pqRows.map(r => r.row)),
      el('h3', { text: 'THE CURVE, FROM THE CALIBRATION STRIP' }),
      hint('1. Choose the printer and press PRINT THE STRIP. 2. On the paper, look at the top row of eleven grey patches, 0 (black) to 10 (paper). 3. Type the lightest patch that still looks solid black, the one that looks half way between black and paper, and the darkest that looks like bare paper. 4. Tick USE THE CURVE and press SAVE. Print the strip again: its second row should now go evenly from black to paper. If the solid black block shows stripes or looks grey, the printer needs to run darker: try a slower PRINT SPEED first, then PRINTER DARKNESS under the photo test.'),
      el('div', { class: 'acts' }, pps, el('button', { type: 'button', text: 'SEE THE STRIP', onclick: () => { stripBox.replaceChildren(stripOf().c); } }),
        el('button', { type: 'button', text: 'PRINT THE STRIP', onclick: async () => { if (!pps.value) return; const s0 = stripOf(); stripBox.replaceChildren(s0.c); stripSay.textContent = 'SENDING…';
          const r = await api('printers/' + pps.value, { method: 'POST', body: JSON.stringify({ action: 'strip', escpos: THERMAL.raster(s0.c, s0.o) }) }).catch(() => null); stripSay.textContent = r && r.ok ? 'SENT. IT PRINTS THE NEXT TIME THE PI ASKS.' : 'NOT SENT. IS THE PRINTER PAIRED?'; } })),
      stripSay, stripBox,
      el('label', { class: 'check' }, calOn, 'USE THE CURVE'), el('div', { class: 'three' }, ...cals.map(c => c.row)),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const o = pqForm(); save({ printq: JSON.stringify(o) }); savedQ = JSON.stringify(o); } })),
      ), tuneSec = el('section', { class: 'ed' }, el('h3', { text: 'TONE' }),
      hint('Every print. Saved at once.'),
      el('div', { class: 'acts' }, ...toneBtns),
      hint('All three, as each prints now.'),
      el('div', { class: 'acts' }, pps2, ownPick, el('button', { type: 'button', text: 'SEE TONE TEST', onclick: () => toneDo(false) }), el('button', { type: 'button', class: 'on', text: 'PRINT TONE TEST', onclick: () => toneDo(true) })),
      el('div', { class: 'acts' }, ...['light', 'normal', 'dark'].map(t => el('button', { type: 'button', text: 'PRINT ' + t.toUpperCase(), onclick: () => toneDo(true, t) }))),
      toneSay, toneBox,
      el('h3', { text: 'TEXT TEST' }),
      hint('The site\'s words in its four paper fonts at six sizes (12 to 24 dots), set four ways: A and B two cuts, C and D the same a dot bolder. Under them lines one to three dots thick, then E to H in the printer\'s own letters. 1. Press PRINT TEXT TEST. 2. Choose the letter that reads best and set WORDS AND LINES CUT and BOLDER above to its numbers. 3. Find the smallest size that still reads easily and set SMALLEST WORDS ON A BOOTH SLIP to it. 4. SAVE.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'SEE TEXT TEST', onclick: () => textDo(false) }), el('button', { type: 'button', class: 'on', text: 'PRINT TEXT TEST', onclick: () => textDo(true) })),
      textSay, textBox,
      el('h3', { text: 'PRINTER DARKNESS' }),
      hint('The darkness kept inside the printer: the job of its two small switches, done from here. THE SWITCHES (as built): the switches decide. 0 is standard, up to +6 darker (and slower), down to -6 lighter. It stays in the printer, even when it is off, until set again, and the printer restarts once it has it. Try a slower PRINT SPEED first; set this when blacks still look grey. It goes to the printer chosen under TONE above.'),
      el('div', { class: 'acts' }, dk, el('button', { type: 'button', text: 'SET IN THE PRINTER', onclick: dkDo })),
      dkSay,
      el('h3', { text: 'TEST LOG' }),
      hint('Every test printed from here, newest first. Each slip says TEST and its number at the top: open that number here for every setting it was printed with, what each letter was, and a small picture of it.'),
      logBox); logDraw();
    /* styles: the house's, and artists' mod packs added here; each style shown to visitors or not. A pack is one JSON file (a style alone,
       or { name, by, styles }), its fonts and pictures inside it; thermal.js checks every field before it is kept */
    let sty = { packs: [] }; try { sty = st.styles ? JSON.parse(st.styles) : { packs: [] }; } catch (e) { sty = { packs: [] }; } sty.packs = (sty.packs || []).filter(p => THERMAL.pack(p));
    const styList = el('div', {}), styIn = el('textarea', { rows: 5, placeholder: 'PASTE A MOD PACK (JSON) HERE, OR CHOOSE ITS FILE BELOW' }), styFile = el('input', { type: 'file', accept: '.json,application/json' }), stySay = el('p', { class: 'note' });
    const styDraw = () => styList.replaceChildren(
      el('p', { class: 'note', text: 'THE HOUSE: ' + THERMAL.HOUSE.map(h => h.name).join(' · ') + ' (ALWAYS SHOWN; HOUSE IS WHERE EVERY PHONE STARTS)' }),
      ...sty.packs.map((p, i) => { const pk = THERMAL.pack(p), off = p.off || [];
        return el('div', { class: 'printer' }, el('h3', { text: `${pk.name}${pk.by ? ' · ' + pk.by.toUpperCase() : ''}` }),
          ...pk.styles.map(s2 => { const c = el('input', { type: 'checkbox' }); c.checked = off.indexOf(s2.id) < 0; c.addEventListener('change', () => { p.off = (p.off || []).filter(x => x !== s2.id).concat(c.checked ? [] : [s2.id]); });
            return el('label', { class: 'check' }, c, `${s2.name} · ${s2.fonts.body.split(':')[0].toUpperCase()} · ${(s2.photo.dither || 'AS THE SET').toUpperCase()} · FRAME ${s2.frame.toUpperCase()}${s2.colours ? ' · ' + s2.colours.paper + ' / ' + s2.colours.ink : ''}`); }),
          el('div', { class: 'acts' }, el('button', { type: 'button', class: 'no', text: 'REMOVE THIS PACK', onclick: () => { sty.packs.splice(i, 1); styDraw(); } }))); }));
    const styAdd = txt => { const pk = THERMAL.pack(txt); if (!pk) { stySay.textContent = 'NOT A STYLE OR A MOD PACK.'; return; } let raw; try { raw = JSON.parse(txt); } catch (e) { raw = {}; }
      sty.packs.push({ name: pk.name, by: pk.by, styles: Array.isArray(raw.styles) ? raw.styles : [raw], off: [] }); styIn.value = ''; stySay.textContent = `${pk.name}: ${pk.styles.length} STYLE${pk.styles.length > 1 ? 'S' : ''} ADDED. SAVE TO SHOW THEM.`; styDraw(); };
    styFile.addEventListener('change', async () => { const f = styFile.files[0]; if (f) styAdd(await f.text()); styFile.value = ''; });
    styDraw();
    const styles = el('section', { class: 'ed' }, el('h3', { text: 'STYLES · MOD PACKS' }),
      hint('A style sets a whole receipt in one touch: its fonts, the size of its words, the photograph\'s dots and contrast, its frame and top, and its colours on screen. Visitors choose one with the STYLE key at print, and can change it and keep it on their phone. Add an artist\'s mod pack below, tick the styles to show, then SAVE. Packs with fonts in them are large: every visitor loads them, so keep them under 100 KB in all.'),
      styList, styIn, el('div', { class: 'acts' }, el('button', { type: 'button', text: 'ADD', onclick: () => styAdd(styIn.value) }), styFile), stySay,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => { const t = JSON.stringify({ packs: sty.packs }); if (t.length > 100000) { stySay.textContent = 'TOO LARGE: REMOVE A PACK (THE LIMIT IS 100 KB IN ALL).'; return; } save({ styles: t }); } })));
    /* the notice on a first visit: shown or not, and its words (empty: the site's own) */
    let nt = {}; try { nt = st.notice ? JSON.parse(st.notice) : {}; } catch (e) { nt = {}; }
    const ntx = el('textarea', { rows: 8, maxlength: 1300, placeholder: 'EMPTY: THE SITE\'S OWN WORDS' }); ntx.value = nt.text || '';
    const nth = el('input', { type: 'text', maxlength: 120, placeholder: 'SOLAR THERMAL PRINT ARCHIPELAGO · ISLAND COMMUNITY PATCH Nº 01' }); nth.value = nt.head == null ? '' : nt.head === '' ? '-' : nt.head;
    const notice = el('section', { class: 'ed' }, el('h3', { text: 'NOTICE' }), hint('Words shown once, before anything else, on a first visit.'),
      chk('nt-on', !nt.off, 'SHOWN ON A FIRST VISIT'), hint('Ticked: the words below are shown once, to someone opening novel.global for the first time, until they touch the screen. A blank line starts a new paragraph; the last paragraph is set in capitals.'),
      el('label', {}, 'HEADING', nth), hint('One line above the words, in capitals. Empty: the site\'s own. A single dash (-): no heading.'),
      el('label', {}, 'WORDS', ntx),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ notice: JSON.stringify({ off: !$('#nt-on').checked, head: nth.value.trim() === '-' ? '' : nth.value.trim() || null, text: ntx.value.trim() }) }) })));
    /* the portfolio's Sources: the words above the list, and the list itself */
    let sr = {}; try { sr = st.sources ? JSON.parse(st.sources) : {}; } catch (e) { sr = {}; }
    const sra = el('textarea', { rows: 5, maxlength: 2000, placeholder: 'EMPTY: THE SITE\'S OWN WORDS' }); sra.value = sr.about || '';
    const srl = el('textarea', { rows: 10, maxlength: 5000, placeholder: 'EMPTY: THE SITE\'S OWN LIST' }); srl.value = sr.list || '';
    const sources = el('section', { class: 'ed' }, el('h3', { text: 'PORTFOLIO · SOURCES' }),
      el('label', {}, 'THE WORDS ABOVE THE LIST', sra), hint('Shown in small type at the top of Sources on the portfolio. Empty: the site\'s own words. A single dash (-): no words.'),
      el('label', {}, 'THE LIST, ONE SOURCE TO A LINE', srl), hint('Replaces the whole list of sources. Empty: the site\'s own list (iNaturalist, OpenStreetMap and the rest).'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ sources: JSON.stringify({ about: sra.value.trim(), list: srl.value.trim() }) }) })));
    /* the Country over El Niño's map, once on each phone */
    let co = {}; try { co = st.country ? JSON.parse(st.country) : {}; } catch (e) { co = {}; }
    const coh = el('input', { type: 'text', maxlength: 120, placeholder: 'EMPTY: THE COUNTRY FROM CONFIG.JS' }); coh.value = co.head == null ? '' : co.head === '' ? '-' : co.head;
    const cot = el('textarea', { rows: 3, maxlength: 450, placeholder: 'EMPTY: SOVEREIGNTY HAS NEVER BEEN CEDED.' }); cot.value = co.text || '';
    const country = el('section', { class: 'ed' }, el('h3', { text: 'COUNTRY' }), hint('The Country shown over El Niño\'s map, once on each phone.'),
      chk('co-on', !co.off, 'SHOWN THE FIRST TIME EL NIÑO\'S MAP OPENS'), hint('Ticked: the first time someone opens the El Niño key on a phone, with a code or without, a dark veil with these lines comes over the map for a few moments (or until touched), then never again on that phone.'),
      el('label', {}, 'HEADING', coh), hint('One line, in capitals. Empty: the Country from config.js. A single dash (-): no heading.'),
      el('label', {}, 'WORDS', cot), hint('Set in capitals. A blank line starts a new line of its own. Empty: Sovereignty has never been ceded.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ country: JSON.stringify({ off: !$('#co-on').checked, head: coh.value.trim() === '-' ? '' : coh.value.trim() || null, text: cot.value.trim() }) }) })));
    /* sent with no printer: waiting here, or on the site at once */
    const sends = el('section', { class: 'ed' }, el('h3', { text: 'SENT WITHOUT A PRINT' }),
      chk('sd-live', !!st.sendLive, 'STRAIGHT ON THE SITE'), hint('A piece sent to novel.global from a phone with no printer (the print key set to NOVEL.GLOBAL). Unticked, as built: it waits under INBOX → WAITING. Ticked: it is on the site for everyone at once. Either way it is not a print: the devices stay locked until a printer has printed something with that phone\'s code.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ sendLive: $('#sd-live').checked }) })));
    const blog = el('section', { class: 'ed' }, el('h3', { text: 'BLOG' }), chk('bl-on', !!st.blogShow, 'SHOWN'), hint('Off: novel.global/blog.html sends visitors home.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ blogShow: $('#bl-on').checked }) })));
    /* making: the sandbox, this browser's code, and the ways back makers linked */
    let myWho = ''; try { myWho = JSON.parse(localStorage.getItem('da.who') || '""') || ''; } catch (e) { myWho = ''; }
    const mkSay = el('p', { class: 'hint' });
    const lkList = el('ol', { class: 'list' });
    const lkLoad = async () => { try { const j = await (await api('links')).json(); lkList.replaceChildren(...(j.links || []).map(l => el('li', {}, el('span', { text: l.who + ' · ' + l.k.toUpperCase() + ' · ' + l.v + ' · ' + when(l.at) }), el('button', { type: 'button', text: 'REMOVE', onclick: async () => { await api('links/' + encodeURIComponent(l.who) + '/' + l.k, { method: 'DELETE' }); lkLoad(); } })))); if (!(j.links || []).length) lkList.replaceChildren(el('li', { text: 'NONE YET' })); } catch (e) { /* locked */ } };
    const printing = el('section', { class: 'ed' }, el('h3', { text: 'WHO CAN PRINT' }), chk('ao-on', st.allOpen !== false, 'ALL OPEN'), hint('Open to all. Codes are proved only by a print or a pass.'), chk('fp-on', st.freePrint !== false, 'FREE PRINTING'), hint('On: every print goes straight out to its printer, with no approval.'),
      chk('pp-on', !!st.passOn, 'PRINT PASS'), hint('On: a pass printed at an island sends one print from a phone straight out that day. Off: passes are not asked for or used.'),
      el('label', { class: 'row' }, el('span', { text: 'CODES' }), el('select', { id: 'cl-n' }, ...[3, 6].map(n => el('option', { value: String(n), text: String(n), ...(+st.codeLen === n ? { selected: '' } : {}) })))), hint('How many letters and numbers in a new pass or a new code. 3 as built.'), el('label', { class: 'row' }, el('span', { text: 'GHOSTS' }), el('select', { id: 'gp-k' }, ...[['approve', 'WAIT FOR APPROVAL'], ['straight', 'PRINT STRAIGHT OUT'], ['off', 'NOT TAKEN']].map(([v, t]) => el('option', { value: v, text: t, ...((st.ghostPrint || 'approve') === v ? { selected: '' } : {}) })))), hint('Prints sent from a ghost island to novel.global’s own printer.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ allOpen: $('#ao-on').checked, freePrint: $('#fp-on').checked, passOn: $('#pp-on').checked, codeLen: +$('#cl-n').value, ghostPrint: $('#gp-k').value }) })));
    const gapSec = el('section', { class: 'ed' }, el('h3', { text: 'TIME BETWEEN PRINTS' }), el('label', { class: 'row' }, el('span', { text: 'GAP' }), el('select', { id: 'pg-n' }, ...[[0, 'OFF'], [30, '30 S'], [60, '1 MIN'], [120, '2 MIN'], [300, '5 MIN'], [600, '10 MIN']].map(([n, t]) => el('option', { value: String(n), text: t, ...(+st.printGap === n ? { selected: '' } : {}) })))), hint('Time between one person’s prints at a printer. OFF as built. An island’s keeper may set their own in its build (ISLANDS → BUILDS). The photo booth has its own wait, counted on each phone (SITE → FIRST VISIT → START AND BOOTH).'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ printGap: +$('#pg-n').value }) })));
    const touchSec = el('section', { class: 'ed' }, el('h3', { text: 'TOUCH SCREENS' }), chk('tc-on', !!st.touchOn, 'TOUCH SCREENS'), hint('On: a printer with a touch screen holds each slip for a press on it. Off: it prints at once. Each printer can still turn its own screen off (ISLANDS → PRINTERS). What the screen’s QR opens is under SITE → FIRST VISIT → START AND BOOTH.'), el('label', { class: 'row' }, el('span', { text: 'TOUCH' }), el('select', { id: 'tp-k' }, ...[['', 'NO PASS'], ['show', 'SHOWS A PASS'], ['type', 'TAKES A PASS']].map(([v, t]) => el('option', { value: v, text: t, ...((st.touchPass || '') === v ? { selected: '' } : {}) })))), hint('A printer touch screen: shows a pass to use once today, or takes one typed in.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ touchOn: $('#tc-on').checked, touchPass: $('#tp-k').value }) })));
    const making = el('section', { class: 'ed' }, el('h3', { text: 'MAKING' }), chk('sb-on', st.sandbox !== false, 'SANDBOX'), hint('On: an app from the engine goes up at once when its maker has a code a printer printed: three a code a month, while fewer than forty have gone up in thirty days. Past that, each waits under INBOX → WAITING. Off: every one waits. The ceiling is five a code and a hundred and fifty a month. Only a printed code (proof someone stood at a printer) can send one, and each is 40 KB at most.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ sandbox: $('#sb-on').checked }) })),
      hint('This browser’s code: ' + (myWho || 'none yet (open novel.global here first)') + '. MAKER marks it as printed, so you can put things up from this browser.'),
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'MAKER', disabled: !myWho, onclick: async () => { try { await api('makers', { method: 'POST', body: JSON.stringify({ who: myWho }) }); mkSay.textContent = myWho + ' CAN PUT THINGS UP'; } catch (e) { mkSay.textContent = 'NOT DONE'; } } })), mkSay,
      hint('Linked: the ways back makers chose to leave with their code (mesh, email, mobile, Steam). Seen only here.'), lkList);
    lkLoad();
    /* NOTES: what was sent from inside a card (its FEEDBACK), newest first; seen only here */
    const ntList = el('ol', { class: 'list' });
    const ntLoad = async () => { try { const j = await (await api('notes')).json(); ntList.replaceChildren(...(j.notes || []).map(n => el('li', {}, el('span', { text: n.card.toUpperCase() + ' · ' + when(n.at) + ' · ' + n.t }), el('button', { type: 'button', text: 'REMOVE', onclick: async () => { await api('notes/' + encodeURIComponent(n.id), { method: 'DELETE' }); ntLoad(); } })))); if (!(j.notes || []).length) ntList.replaceChildren(el('li', { text: 'NONE YET' })); } catch (e) { /* locked */ } };
    const notesSec = el('section', { class: 'ed' }, el('h3', { text: 'NOTES' }), hint('Sent from inside a card with its FEEDBACK. Seen only here.'), ntList); ntLoad();
    const evx = el('textarea', { rows: 6, maxlength: 3000, placeholder: 'SAT 10AM | MARKET | ROYAL PARK' }); evx.value = st.events || '';
    const events = el('section', { class: 'ed' }, el('h3', { text: 'LAN PARTIES' }), hint('One a line: when | what | where. Shown on the LAN PARTIES card and its print.'), evx,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: () => save({ events: evx.value.trim() }) })));
    /* every line: the words of novel.global's own cards and of every island's page, each as built (lines.json) beside the line now. Empty: as built */
    let sy = {}; try { sy = st.say ? JSON.parse(st.say) || {} : {}; } catch (e) { sy = {}; }
    const lnTabs = el('div', { class: 'acts' }), lnBody = el('div', {}), lnSay = el('p', { class: 'note' }), lnIn = [];
    const lines = el('section', { class: 'ed' }, el('h3', { text: 'EVERY LINE' }), hint('Each line as built, in grey; type over it to change it. Empty: as built. The paper and the home show a change at once; an island takes it the next time it is online.'), lnTabs, lnBody,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { const o = {}; for (const [d, i] of lnIn) { const v = i.value.trim(); if (v && v !== d) o[d] = v; } await api('settings', { method: 'POST', body: JSON.stringify({ say: JSON.stringify(o) }) }); lnSay.textContent = 'SAVED · ' + Object.keys(o).length + ' CHANGED'; } })), lnSay);
    fetch('/lines.json', { cache: 'no-store' }).then(r => r.json()).then(L => { const tabs = Object.keys(L), pick = t => { [...lnTabs.children].forEach(b => b.classList.toggle('on', b.dataset.t === t)); [...lnBody.children].forEach(g => { g.hidden = g.dataset.t !== t; }); };
      tabs.forEach(t => { lnTabs.append(el('button', { type: 'button', text: t, 'data-t': t, onclick: () => pick(t) }));
        lnBody.append(el('div', { 'data-t': t }, ...L[t].map(d => { const i = el('input', { type: 'text', maxlength: 300, placeholder: d }); i.value = sy[d] || ''; lnIn.push([d, i]); return el('label', {}, el('span', { class: 'note', text: d }), i); }))); });
      pick(tabs[0]); }).catch(() => { lnSay.textContent = 'THE LINES DID NOT LOAD'; });
    /* the book club's lists (another island's card, /bookclub): "# NAME", then a book a line: title | author | a note */
    const bcx = el('textarea', { rows: 10, maxlength: 12000, placeholder: '# SUMMER GUIDE\nTitle | Author | a line about it' }); bcx.value = st.bookclub || ''; const bcSay = el('p', { class: 'note' });
    const bclub = el('section', { class: 'ed' }, el('h3', { text: 'BOOK CLUB LISTS' }), hint('The lists on the book club card (/bookclub). A line starting # names a list; each line after it is a book: title | author | a note (the note is optional). Each book is looked up for its first line and description when opened.'), bcx,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { await api('settings', { method: 'POST', body: JSON.stringify({ bookclub: bcx.value.replace(/\r/g, '').trim() }) }); bcSay.textContent = 'SAVED'; } })), bcSay);
    /* the course cards (/courses): their weeks as JSON, or the course cards' own page (its COURSES) read from a file; kept here, never in the code */
    const crx = el('textarea', { rows: 8, maxlength: 120000, placeholder: '[{ "id": "sis", "name": "…", "look": "sis", "weeks": [{ "n": "…", "q": "…", "d": "…", "p": "…", "l": "…", "k": "…", "s": ["…"], "deck": "…" }] }]' }); crx.value = st.courses || ''; const crSay = el('p', { class: 'note' });
    const crFrom = t => { t = String(t || '').trim(); if (/^[\[{]/.test(t)) return JSON.parse(t);
      const a = t.indexOf('const COURSES'), b = a < 0 ? -1 : t.indexOf('\n};', a); if (b < 0) throw new Error('no COURSES');
      const o = new Function('W', 'return ' + t.slice(t.indexOf('{', a), b + 2))((n, q, d, p, l, k, s, deck) => ({ n, q, d, p, l, k, s, deck }));
      return Object.values(o).map(c => ({ id: c.id, name: c.name, look: /--f/.test((c.c || [])[0] || '') ? 'fai' : 'sis', weeks: c.weeks })); };
    const crFile = el('input', { type: 'file', accept: '.json,.html,.htm,application/json,text/html', hidden: true, onchange: async () => { const f = crFile.files[0]; if (!f) return; try { crx.value = JSON.stringify(crFrom(await f.text()), null, 1); crSay.textContent = 'READ · SAVE TO KEEP'; crDraw(); } catch (e) { crSay.textContent = 'NOT READ'; } crFile.value = ''; } });
    /* one week at a time in plain fields, kept in step with the JSON above; a slip line's [field | example] shows its example whole */
    const crEd = el('div', { class: 'crw', style: 'display:grid;gap:8px;margin:10px 0 4px' }); let crAt = '0.0';
    const crDraw = () => { let L = null; try { L = crFrom(crx.value.trim() || '[]'); } catch (e) { L = null; }
      if (!Array.isArray(L) || !L.some(c => Array.isArray(c.weeks) && c.weeks.length)) { crEd.replaceChildren(); return; }
      const opts = []; L.forEach((c, i) => (Array.isArray(c.weeks) ? c.weeks : []).forEach((w, j) => opts.push([i + '.' + j, (c.id || c.name || i) + ' · ' + (j + 1) + ' · ' + ((w && w.n) || '')])));
      if (!opts.some(o => o[0] === crAt)) crAt = opts[0][0]; const [ci, wi] = crAt.split('.').map(Number), w = L[ci].weeks[wi] || {};
      const put = (k, v) => { w[k] = v; L[ci].weeks[wi] = w; crx.value = JSON.stringify(L, null, 1); crSay.textContent = 'CHANGED · SAVE TO KEEP'; };
      const at = v => () => { crAt = v; crDraw(); }, now = v => ({ 'aria-current': v ? 'true' : null });
      const pick = el('div', { class: 'wks' }, el('div', { class: 'acts' }, ...L.map((c, i) => (Array.isArray(c.weeks) && c.weeks.length ? el('button', { type: 'button', class: 'wk', ...now(i === ci), text: c.name || c.id || 'COURSE ' + (i + 1), onclick: at(i + '.' + Math.min(wi, c.weeks.length - 1)) }) : null))),
        el('div', { class: 'acts' }, ...L[ci].weeks.map((x, j) => el('button', { type: 'button', class: 'wk n', ...now(j === wi), title: (x && x.n) || '', 'aria-label': 'Week ' + (j + 1) + ((x && x.n) ? ', ' + x.n : ''), text: String(j + 1), onclick: at(ci + '.' + j) }))));
      const many = k => k === 's' || k === 'a', fld = (k, lab, rows, ph) => { const f = el(rows ? 'textarea' : 'input', rows ? { rows } : { type: 'text' }); if (k === 's') f.style.fontFamily = 'ui-monospace,monospace'; if (ph) f.placeholder = ph; f.value = many(k) ? (Array.isArray(w[k]) ? w[k].join('\n') : '') : (w[k] || ''); f.addEventListener('input', () => put(k, many(k) ? f.value.split('\n') : f.value)); return el('label', { style: 'display:grid;gap:2px' }, el('small', { text: lab }), f); };
      const asks = [...(Array.isArray(w.s) ? w.s : []).join('\n').matchAll(/\[([^\]]*)\]/g)].map(m => m[1].split('|')[0].trim()).filter(t => !/blank|by hand|drawn|handwriting/i.test(t) && !/^qr(,\s*key\b.*)?$/i.test(t));
      crEd.replaceChildren(pick, fld('n', 'NAME'), fld('q', 'QUESTION'), fld('d', 'WHAT TO DO', 2), fld('l', 'WHAT HOLDS IT', 2), fld('k', 'WHAT IT LEAVES', 2), fld('s', 'THE SLIP · ONE LINE A ROW · [FIELD | EXAMPLE]', 10), fld('a', 'ASKED · ONE QUESTION A LINE, IN THE ORDER OF THE FIELDS: ' + asks.join(' · '), Math.max(3, asks.length), asks.join('\n')), fld('o', 'ASKED FOR THEIR OWN WORDS'), fld('ph', 'ASKED FOR MORE PHOTOS'), fld('deck', 'SLIDES (ID)')); };
    crx.addEventListener('input', () => { clearTimeout(crDraw.t); crDraw.t = setTimeout(crDraw, 400); }); crDraw();
    const crsSec = el('section', { class: 'ed' }, el('h3', { text: 'COURSES' }), hint('Choose a course and a week, change its words, then SAVE. FILE reads a whole course file (.json), or the course cards page itself.'), crEd,
      more(!st.courses, 'EVERY WEEK, AS ONE FILE', crx), crFile,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'FILE', onclick: () => crFile.click() }), el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { let v = crx.value.trim(); try { if (v) v = JSON.stringify(crFrom(v)); } catch (e) { crSay.textContent = 'NOT JSON'; return; } await api('settings', { method: 'POST', body: JSON.stringify({ courses: v }) }); crSay.textContent = 'SAVED'; } }), el('button', { type: 'button', text: st.coursesOpen === '1' ? 'ALL MARKS OPEN' : 'MARKS BY WEEK', title: 'Each printed week leaves its mark for later prints; open, every mark is there from the start', onclick: async e => { const on = st.coursesOpen !== '1'; await api('settings', { method: 'POST', body: JSON.stringify({ coursesOpen: on ? '1' : '' }) }); st.coursesOpen = on ? '1' : ''; e.target.textContent = on ? 'ALL MARKS OPEN' : 'MARKS BY WEEK'; } }), el('a', { href: '/courses', target: '_blank', rel: 'noopener', class: 'btn', text: 'OPEN', style: 'display:inline-block;padding:8px 14px;border:1px solid currentColor;text-decoration:none;color:inherit' })), crSay);
    /* the Wild Axis cards (/wild): JSON { cover: { q: [lines] }, cards: [{ n, t, h, v: [versions], i, w: { W, I, S, H } }] }; kept here, never in the code */
    const wdx = el('textarea', { rows: 8, maxlength: 160000, placeholder: '{ "cover": { "q": ["…"] }, "cards": [{ "n": "I", "t": "…", "h": "…", "v": ["…"], "i": "…", "w": { "W": "…", "I": "…", "S": "…", "H": "…" } }] }' }); wdx.value = st.wild || ''; const wdSay = el('p', { class: 'note' });
    const wdFile = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const f = wdFile.files[0]; if (!f) return; try { wdx.value = JSON.stringify(JSON.parse(await f.text()), null, 1); wdSay.textContent = 'READ · SAVE TO KEEP'; } catch (e) { wdSay.textContent = 'NOT READ'; } wdFile.value = ''; } });
    const wildSec = el('section', { class: 'ed' }, el('h3', { text: 'WILD AXIS' }), hint('The Wild Axis cards (/wild). FILE reads a .json.'), wdx, wdFile,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'FILE', onclick: () => wdFile.click() }), el('button', { type: 'button', class: 'on', text: 'SAVE', onclick: async () => { let v = wdx.value.trim(); try { if (v) v = JSON.stringify(JSON.parse(v)); } catch (e) { wdSay.textContent = 'NOT JSON'; return; } await api('settings', { method: 'POST', body: JSON.stringify({ wild: v }) }); wdSay.textContent = 'SAVED'; } }), el('a', { href: '/wild', target: '_blank', rel: 'noopener', class: 'btn', text: 'OPEN', style: 'display:inline-block;padding:8px 14px;border:1px solid currentColor;text-decoration:none;color:inherit' })), wdSay);
    /* every section once; the pages (NAV) choose which they show, by heading */
    main.replaceChildren(...head('Settings'), ...[printq, tuneSec, sends, gates, start, notice, country, events, lines, bclub, crsSec, wildSec, motion, styles, printing, gapSec, touchSec, making, notesSec, blog, cur, sources, reset].flat());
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
      for (const s of pics) { i++; out.textContent = `PHOTOGRAPHS ${i} OF ${pics.length}…`;
        for (const [k, p] of [['photos', s.has_photo], ['full', s.full]]) if (p) { try { const r = await api(`${k}/${s.id}`); files.push({ name: `${k}/${s.code}-${s.id}.${extOf(r.headers.get('content-type'))}`, data: new Uint8Array(await r.arrayBuffer()) }); } catch (e) { /* gone */ } } }
      const a = el('a', { href: URL.createObjectURL(zip(files)), download: `novel-global-backup-${j.at.slice(0, 10)}.zip` }); document.body.append(a); a.click(); a.remove(); out.textContent = `SAVED · ${files.length} FILES`; };
    const back = async () => { const f = file.files[0]; if (!f) { out.textContent = 'CHOOSE THE BACKUP (.JSON) FIRST'; return; } if (!confirm('BRING THIS BACKUP BACK? WHAT IS MISSING IS PUT BACK AND THE SETTINGS ARE SET AS THEY WERE. NOTHING ELSE IS CHANGED.')) return;
      try { const r = await (await api('restore', { method: 'POST', body: await f.text() })).json(); out.textContent = `BACK · ${['stories', 'places', 'posts', 'makers', 'talk', 'stamps', 'classes', 'trees'].map(k => `${r[k] || 0} ${k.toUpperCase()}`).join(' · ')}`; badges(); } catch (e) { out.textContent = 'NOT A BACKUP FROM HERE'; } };
    return el('section', { class: 'ed' }, el('h3', { text: 'BACKUP AND REBUILD' }),
      el('small', { class: 'hint', text: 'Take both zips. The first holds everything kept here, with every photograph. The second holds the code for the site, the Pi and the touch screen. With both, all of it can be built again from nothing, and KEEP → GUIDE says how. Keep a copy somewhere else too.' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'EVERYTHING KEPT (.ZIP)', onclick: () => zipAll().catch(() => { out.textContent = 'NO ANSWER · TRY AGAIN'; }) }),
        el('a', { href: GH + '/archive/refs/heads/main.zip', class: 'note', text: 'THE CODE (.ZIP) ↓' }), ln('TOUCH SCREEN SKETCH ↗', GH + '/blob/main/web/src/touch/novel-touch/novel-touch.ino')),
      el('small', { class: 'hint', text: 'To build the Pi again or update it, run this on the Pi over SSH: curl -fsSL https://raw.githubusercontent.com/novelglobal/islandarchipelagos/main/web/receiver/setup/install.sh | sh' }),
      el('h3', { text: 'BRING A BACKUP BACK' }), el('small', { class: 'hint', text: 'Choose the .json from inside a backup zip. What is missing is put back and the settings return to how they were. Printers are paired again by hand, and photographs stay in the zip.' }), file,
      el('div', { class: 'acts' }, el('button', { type: 'button', text: 'BRING IT BACK', onclick: back }), out));
  }
  const all0 = async () => (await api('export')).json();
  async function data() {
    const all = async () => (await api('export')).json();
    const dl = el('section', { class: 'ed' }, el('h3', { text: 'DOWNLOAD' }), el('small', { class: 'hint', text: 'The data alone, with no photographs: everything in one file, or one part as a sheet for a spreadsheet. A single photograph downloads from its own story (PHOTO ↓).' }),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'EVERYTHING (.JSON)', onclick: async () => { const j = await all(); save(`novel-global-${j.at.slice(0, 10)}.json`, JSON.stringify(j, null, 1), 'application/json'); } }),
        el('button', { type: 'button', text: 'PLACES (.CSV)', onclick: async () => { const j = await all(); save('novel-global-places.csv', csv(j.places, [...PCOLS, 'status', 'src']), 'text/csv'); } }),
        el('button', { type: 'button', text: 'STORIES (.CSV)', onclick: async () => { const j = await all(); save('novel-global-stories.csv', csv(j.stories, ['code', 'kind', 'status', 'who', 'gone', 'lat', 'lng', 'dest', 'created', 'decided', 'has_photo']), 'text/csv'); } }),
        el('button', { type: 'button', text: 'COUNTS (.CSV)', onclick: async () => { const j = await all(); save('novel-global-counts.csv', csv(j.traffic, ['day', 'k', 'n']), 'text/csv'); } })));
    const ta = el('textarea', { class: 'body', spellcheck: 'false', placeholder: 'n,cat,role,what,addr,sub,url,lat,lng\nBrunswick Tool Library,circular,repair,A tool library with a repair café,127 Nicholson St,Brunswick East,https://www.brunswicktoollibrary.org/,-37.7718,144.9782' });
    const file = el('input', { type: 'file', accept: '.csv,.json,text/csv,application/json' }); file.addEventListener('change', async () => { const f = file.files[0]; if (f) ta.value = await f.text(); });
    const out = el('span', { class: 'note' });
    const imp = el('section', { class: 'ed' }, el('h3', { text: 'BRING IN PLACES' }),
      el('small', { class: 'hint', text: 'A sheet (CSV) whose first row names its columns, or a JSON list, up to 2000 places at a time. Each shows on the map at once. Every place needs n (its name), lat and lng. The rest are optional: cat (service, circular, brand, artists, third or network), role (one word), what (a line), addr, sub (suburb) and url (https:// only).' }), file, ta,
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'on', text: 'BRING THEM IN', onclick: async () => { const t = ta.value.trim(); if (!t) return; let list;
        try { if (/^[\[{]/.test(t)) { const j = JSON.parse(t); list = Array.isArray(j) ? j : j.places || []; } else { const [hd, ...rs] = parseCSV(t); const h = hd.map(x => x.trim().toLowerCase()); list = rs.map(r => Object.fromEntries(h.map((k, i) => [k, (r[i] || '').trim()]))); } } catch (e) { out.textContent = 'COULD NOT READ IT: ' + e.message; return; }
        const r = await (await api('places/import', { method: 'POST', body: JSON.stringify({ places: list }) })).json(); out.textContent = `${r.added} ADDED${r.bad ? `, ${r.bad} LEFT OUT (NO NAME, OR NO PLACE)` : ''}`; badges(); } }), out));
    main.replaceChildren(...head('Data'), rebuild(), dl, imp);
  }

  /* ───────── the guide: how each part works, the stack, and where things are ───────── */
  const G = [
    ['Finding things', ['TODAY opens first: what is waiting, then eight everyday jobs, each one tap away. Everything is in eight groups: TODAY, INBOX, ACCESS, ISLANDS, PRINT, SITE, PROJECTS and KEEP. They run down the side on a wide screen, where a group opens when you press it, and along the foot on a phone.', 'FIND, at the top, finds any setting by a word and takes you to it.', 'A long page starts as a list of its parts: press one to open it. A grey line is help: press it to read all of it. A part with changes not yet saved is marked in coral, with NOT SAVED · SAVE at the foot, and leaving asks first. A word at the foot says when a change is saved.']],
    ['Every day', ['TODAY says what is waiting. INBOX → WAITING holds what was sent: SHOW puts it on the map and the board, and sends it to its printer; REFUSE keeps it here, never shown; ARCHIVE puts it away (ARCHIVE can bring it back for a year).', 'PLACES SUGGESTED by visitors wait the same way under INBOX → PLACES.']],
    ['Joins and ghosts', ['JOINS are set by each island’s keeper on their twin (novel.global/twin, or TWIN in their KEEPER panel): ECHO sends every print there to up to three other islands too; ONLY THERE sends it to them alone, and the person keeps the story and its receipt; MIRROR shows another island’s card pictures and picks. An island takes prints only with W.I.S.H. on in its connections, and is mirrored only with ART (pictures) or CARDS (picks) on. A print is relayed once, never on again. Each printer card shows its joins with CLEAR.', 'HOME: each island’s keeper sets its home in their KEEPER panel: the big cards in the order tapped (the first is its main), each nine on or off and, with one open, which of its cards stand, and the label a first visit meets there (words, More past the first paragraph, up to three links). Anyone whose home island it is gets it. Its label film is given here on its printer card (FILM). HOME is in every build, SIMPLE too.', 'GHOST ISLANDS (ACCESS → OPENING → OPEN JOINING): an island with no printer. Its twin draws each print from the bytes a printer would get; a USB or serial printer beside the screen (Chrome) prints them for real. When the keeper gets a Pi, they type its pair code into BODY on the twin and the Pi becomes that island. Builds gain JOINS (in FULL, not in SIMPLE).']],
    ['Printers', ['BUILDS (ISLANDS → BUILDS): each island has one build, what its keeper can change from their own home. FULL is all of it, SIMPLE is name, pictures, gap, passes and home, CUSTOM ticks each part. A keeper only ever sees what is in their build, and the site refuses the rest. Each change saves by itself.', 'PAIR AN ISLAND: an island (the island kit on a Raspberry Pi) prints a code; scan it and APPROVE, and it takes its token by itself. PAIR A PRINTER shows a token once: it goes on the Raspberry Pi in /etc/da-pull.env. PRINTS AFTER APPROVAL holds each slip here (or on its touch screen, if one is paired) until shown; PRINTS WITHOUT APPROVAL prints at once.', 'MESH ON sends a line to the T-Beam only for slips sent to the mesh. Paper always prints before any mesh line.', 'ONE-WAY: novel.global prints on this island, never the other way. TWO-WAY: the island’s own experiences may print on novel.global’s printer too.', 'ISLAND N: each printer’s island number (novel.global 1, the others 2 and up in the order they pair); press it to set one by hand.', 'TEST PRINT, TURN OFF and the state of each part (Pi, screen, mesh, the last slip) are on each printer.']],
    ['Places', ['Add one under INBOX → PLACES, or many under KEEP → DATA → BRING IN PLACES from a sheet. A sheet has a first row of column names: n, cat, role, what, addr, sub, url, lat, lng. Right-click a spot in a map app to copy its latitude and longitude.', 'Places written into the site itself (places.js) are always there too.']],
    ['Words, boards and cities', ['SITE → WORDS rewrites the words on INTENTION and W.I.S.H.; SITE → BOARDS holds the first board every visitor gets; BOARD 00 is under ACCESS → SHOWING (open it to editing, change it in the studio, send it, then show it under WAITING). Cities are under SITE → MAP.', 'Cities: a line # Name begins a city, "centre, lat, lng" places it, and each other line is "name, lat, lng".']],
    ['Species and offline', ['SPECIES lists every kind of life the devices have met, the newest first, learned from their pulls of sightings: no device is asked for anything extra. MARK ONLY are the kinds not yet in the field list (src/field.js); download them as a sheet and add the ones that matter, with their months, needs and who to call. Offline, each device keeps what it has met: sightings, photographs and map tiles once seen, the field list and the app. Nothing is asked of the site while a page is hidden or left untouched for a quarter of an hour, and nothing runs on the site while no one is using it.']],
    ['Signing in', ['The password is the ADMIN_KEY secret set in Cloudflare (Workers & Pages → front → Settings → Variables and Secrets). It is kept only in this browser tab until it is closed or LOCK is pressed.']],
    ['Devices and motion', ['SITE → DEVICES: seven devices, each earned on its own after the number of posters set beside it (0: open from the start). The simple ones are the music, INTENTION with W.I.S.H., and art and print; the complex ones are the radio, the research board, design and the four-track desk. One never opens another. OPEN makes all open; CLOSED leaves only those set to 0.', 'MOTION: calm, as built or chaos; PHREAK lays faint lines of base64 under the stars. A visitor who asks their device for less motion always gets stillness.']],
    ['Blog', ['Name up to twelve curations under SITE → BLOG; each named one is a tab on novel.global/blog.html. Write posts on the same page and give each its curation. Drafts are seen only here (PREVIEW).']],
    ['Going back to base', ['KEEP → RESET: tick what goes back, then type RESET. Stories and places go to the ARCHIVE (they can come back); the printers, their tokens and the password are never touched.', 'CLEAR THIS BROWSER empties what was made in this browser (posters on its wall, songs, boards), for testing as a new visitor.']],
    ['Data and privacy', ['Counts are of things, never of people: no addresses, no visitors told apart. Everything sent is kept for a year (archived ones too), then goes. Photographs are seen only here unless shown.', 'KEEP → DATA downloads everything as one file, or places, stories and counts as sheets.']],
    ['The stack', ['novel.global is one Cloudflare Worker (src/worker/index.js) serving the site from dist/ with a D1 database (stories, jobs, printers, places, posts, settings, counts). It asks iNaturalist and OpenStreetMap for everyone, and the browser asks them itself when they turn the Worker away.', 'The receipts print on an Epson TM-T88V through a Raspberry Pi (receiver/pull.py asks for jobs every 3 seconds), with a Meshtastic T-Beam for the mesh and an optional touch screen.', 'The site: plain JavaScript, MapLibre for the studio map, Fabric for the boards and print shop, Web Audio for every sound (nothing recorded). The staging branch is the preview; main is live.']],
    ['Links', [['Cloudflare dashboard', 'https://dash.cloudflare.com/'], ['The code on GitHub', 'https://github.com/novelglobal/islandarchipelagos'], ['iNaturalist API', 'https://api.inaturalist.org/v1/docs/'], ['OpenStreetMap Overpass', 'https://wiki.openstreetmap.org/wiki/Overpass_API'], ['Meshtastic', 'https://meshtastic.org/docs/'], ['Epson ESC/POS', 'https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/index.html']]],
  ];
  function guide() {
    main.replaceChildren(...head('Guide'), ...G.map(([t, ps]) => el('section', { class: 'guide' }, el('h3', { text: t }),
      ...ps.map(p => Array.isArray(p) ? el('p', {}, el('a', { href: p[1], target: '_blank', rel: 'noopener', text: p[0] + ' ↗' })) : el('p', { text: p })))));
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
  const OLDP = { RULES: 'opening', LABEL: 'first', LOOK: 'devices', CARDS: 'pictures', STATUS: 'overview', 'PAIR A PRINTER': 'printers', 'PAIR AN ISLAND': 'printers', 'GHOST ISLANDS': 'opening', MESH: 'opening',
    'OPEN JOINING': 'opening', CODES: 'opening', 'JOINED SLIP': 'slip', 'THE JOINED SLIP': 'slip', CLASS: 'courses', JOIN: 'slip' };
  const OLDG = ['PRINTERS', 'RULES', 'STORIES'];
  function adminAt(path) { const t = String(path || '').split(/\s*(?:→|›|>)\s*/).map(x => x.trim().replace(/[.:,;!?]+$/, '').toUpperCase()).filter(Boolean); while (t.length && /^(ADMIN|APPROVAL)$/.test(t[0])) t.shift();
    if (!t.length) return null; const g = NAV.find(x => x[1] === t[0]); if (!g && !OLDG.includes(t[0])) return null;
    const pages = NAV.flatMap(x => x[3]), secs = p => p.parts.filter(Array.isArray).flatMap(x => x[1]), L = t[t.length - 1];
    const one = w => { const ps = pages.filter(p => secs(p).includes(w)); if (ps.length) { const p = (g && ps.find(x => g[3].includes(x))) || ps[0]; return { page: p.id, mark: w }; }
      const pn = (g && g[3].find(p => p.name === w)) || pages.find(p => p.name === w); if (pn) return { page: pn.id, mark: '' };
      if (OLDP[w] && pageOf(OLDP[w])) return { page: OLDP[w], mark: w }; return null; };
    if (t.length > 1) { const r = one(L); if (r) return r; const f = findIn(L); if (f.length) return { page: f[0].p.id, mark: L }; }
    for (let i = t.length - 2; i >= 1; i--) { const r = one(t[i]); if (r) return { page: r.page, mark: L }; }
    return g ? { page: g[3][0].id, mark: '' } : null; }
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
  const PATH_RE = /(?<![A-Za-z0-9])[A-Z][A-Z0-9&'.-]*(?![a-z])(?: [A-Z0-9&'.-]+(?![a-z]))*(?: → [A-Z0-9][A-Z0-9&'.-]*(?![a-z])(?: [A-Z0-9&'.-]+(?![a-z]))*)+/g;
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
      addEventListener('hashchange', () => { if (KEY && /^#go=/.test(location.hash)) { const p = decodeURIComponent(location.hash.slice(4)); history.replaceState(null, '', '#' + tab); bkAdmin(p); } }); }
    bkMeta(true).then(m => { if (m && m.on && BK.st.open && !phone()) bkGo(); }).catch(() => {}); }
  function bkLock() { fetch('/api/manual/out', { method: 'POST' }).catch(() => {}); bkHide(); if (BK.frame) { BK.frame.remove(); BK.frame = null; } BK.meta = null; BK.idx = null; BK.hist = []; BK.at = -1;
    const k = $('#bookk'); if (k) k.hidden = true; document.body.classList.remove('has-book'); }
  /* a zip read here, file by file: stored or deflated, as any zip tool makes them */
  function unzip(buf) { const d = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder(); let e = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (d.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('NOT A ZIP'); const n = d.getUint16(e + 10, true); let at = d.getUint32(e + 16, true); if (n === 0xFFFF || at === 0xFFFFFFFF) throw new Error('TOO BIG A ZIP (ZIP64)');
    const out = []; for (let k = 0; k < n; k++) { if (d.getUint32(at, true) !== 0x02014b50) throw new Error('A BROKEN ZIP');
      const f = { flag: d.getUint16(at + 8, true), meth: d.getUint16(at + 10, true), csz: d.getUint32(at + 20, true), usz: d.getUint32(at + 24, true), lo: d.getUint32(at + 42, true) }, nl = d.getUint16(at + 28, true);
      f.name = td.decode(u8.subarray(at + 46, at + 46 + nl)); at += 46 + nl + d.getUint16(at + 30, true) + d.getUint16(at + 32, true); out.push(f); }
    out.forEach(f => { f.data = async () => { const s = f.lo + 30 + d.getUint16(f.lo + 26, true) + d.getUint16(f.lo + 28, true), raw = u8.subarray(s, s + f.csz); if (f.meth === 0) return raw;
      if (f.meth !== 8) throw new Error('KIND ' + f.meth); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }; });
    return out; }
  const BK_KINDS = /\.(html?|css|m?js|json|txt|md|csv|vtt|xml|svg|webp|png|jpe?g|gif|avif|ico|woff2?|ttf|otf|pdf|mp4|webm|mp3|m4a|ogg|wav|epub|zip)$/i;
  /* sent into a version of its own, six at a time; made the one read only when every file is there, so the book read is never half one */
  async function bkUpload(file, bar, out) { let list; out.textContent = 'READING';
    try { list = unzip(await file.arrayBuffer()); } catch (e) { out.textContent = String(e.message || 'NOT A ZIP').toUpperCase(); return; }
    list = list.filter(x => !x.name.endsWith('/') && !/(^|\/)(__MACOSX|\.)/.test(x.name) && !(x.flag & 1));
    const tops = new Set(list.map(x => x.name.split('/')[0])), cut = tops.size === 1 && list.every(x => x.name.includes('/')) ? [...tops][0].length + 1 : 0; list.forEach(x => { x.p = x.name.slice(cut); });
    const left = list.filter(x => !BK_KINDS.test(x.p) || x.usz > 16 << 20); list = list.filter(x => !left.includes(x));
    if (!list.some(x => x.p === 'index.html')) { out.textContent = 'NO index.html IN IT'; return; } if (list.length > 5000) { out.textContent = 'MORE THAN 5000 FILES'; return; }
    let v; try { ({ v } = await (await api('manual', { method: 'POST', body: JSON.stringify({ action: 'start' }) })).json()); } catch (e) { out.textContent = 'NO ANSWER · TRY AGAIN'; return; }
    bar.hidden = false; bar.max = list.length; bar.value = 0; let i = 0, done = 0; const bad = [];
    const send = async x => { let b; try { b = await x.data(); } catch (e) { bad.push(x.p); return; }
      for (let t = 0; t < 3; t++) { try { const r = await fetch('/api/admin/manual/' + v + '/' + x.p.split('/').map(encodeURIComponent).join('/'), { method: 'PUT', cache: 'no-store', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/octet-stream' }, body: b });
          if (r.ok) return; if (r.status === 401) { bad.push(x.p); i = list.length; return; } if (r.status < 500 && r.status !== 429) break; } catch (e) { /* again */ } await new Promise(r => setTimeout(r, 900 * (t + 1))); }
      bad.push(x.p); };
    await Promise.all(Array.from({ length: 6 }, async () => { while (i < list.length) { const x = list[i++]; await send(x); done++; bar.value = done; out.textContent = `SENDING ${done} / ${list.length}`; } }));
    if (bad.length) { out.textContent = `${bad.length} NOT SENT · THE ONE BEFORE STAYS · TRY AGAIN`; return; }
    let m; try { m = await (await api('manual', { method: 'POST', body: JSON.stringify({ action: 'done', v }) })).json(); } catch (e) { out.textContent = 'NO ANSWER · TRY AGAIN'; return; }
    BK.meta = m; BK.tick = Date.now(); BK.idx = null; BK.hist = []; BK.at = -1; if (BK.frame) BK.frame.contentWindow.location.reload();
    const k = $('#bookk'); if (k) k.hidden = false; document.body.classList.add('has-book');
    out.textContent = `DONE · ${m.n} FILES` + (left.length ? ` · ${left.length} LEFT OUT (${left.slice(0, 3).map(x => x.p).join(', ')}${left.length > 3 ? '…' : ''})` : ''); }
  async function manual() { const m = await bkMeta(true);
    const st = el('p', { class: 'note', text: bkOn() ? [m.title, `${m.n} FILES`, `${(m.bytes / 1048576).toFixed(1)} MB`, when(m.at)].filter(Boolean).join(' · ').toUpperCase() : 'NONE YET' });
    const file = el('input', { type: 'file', accept: '.zip,application/zip' }), bar = el('progress', { class: 'bk-bar', max: 1, value: 0, hidden: true }), out = el('span', { class: 'note' });
    file.addEventListener('change', () => { const f = file.files[0]; if (f) bkUpload(f, bar, out).finally(() => { file.value = ''; st.textContent = bkOn() ? [BK.meta.title, `${BK.meta.n} FILES`, `${(BK.meta.bytes / 1048576).toFixed(1)} MB`, when(BK.meta.at)].filter(Boolean).join(' · ').toUpperCase() : st.textContent; }); });
    const now = el('section', { class: 'ed' }, el('h3', { text: 'THE MANUAL' }), st, el('div', { class: 'acts' }, bkOn() ? el('button', { type: 'button', class: 'on', text: 'OPEN', onclick: () => bkGo() }) : null,
      bkOn() ? el('button', { type: 'button', class: 'no', text: 'REMOVE', onclick: async () => { if (!confirm('Remove the manual? Send it again to have it back.')) return; await api('manual', { method: 'POST', body: JSON.stringify({ action: 'drop' }) }); bkLock(); bkMeta(true).catch(() => {}); show('manual'); } }) : null));
    const up = el('section', { class: 'ed' }, el('h3', { text: 'UPLOAD ZIP' }), el('small', { class: 'hint', text: 'A zip with index.html at its top, or in one folder. It is private, read only here once signed in. It takes the old manual\'s place once every file is sent.' }), file, bar, el('div', { class: 'acts' }, out));
    main.replaceChildren(...head('Manual'), now, up); }

  /* ───────── where everything is: eight groups, each a few pages of one word. On a phone the groups sit along the foot and the group's
     pages along the top; on a wide screen all of it down the side. A page is a whole render, or the sections of one by their heading
     (a section no page names still shows, on the first page of its render, so nothing is ever lost) ───────── */
  const P = (id, name, parts, n, more, rest) => ({ id, name, parts: Array.isArray(parts) ? parts : [parts], n, more: more || '', rest: !!rest });
  const NAV = [
    ['today', 'TODAY', 'What wants a look, and how it is going', [P('overview', 'STATUS', overview, null, 'overview free allowance visits snapshot units activity'), P('use', 'USE', use, null, 'journey counted insights')]],
    ['inbox', 'INBOX', 'What was sent, said and suggested', [P('waiting', 'WAITING', () => stories('waiting'), 'waiting', 'approve show refuse drafts posters'), P('shown', 'SHOWN', () => stories('shown')), P('refused', 'REFUSED', () => stories('refused')), P('deleted', 'ARCHIVE', () => stories('deleted'), null, 'bring back deleted'),
      P('places', 'PLACES', places, 'places', 'suggested add a place'), P('talk', 'TALK', [talk, [site, ['NOTES']]], null, 'notes feedback hide delete'), P('makers', 'MAKERS', makers, null, 'codes kin')]],
    ['access', 'ACCESS', 'Who sees what, and who can print and join', [P('showing', 'SHOWING', [made, [site, ['SENT WITHOUT A PRINT', 'MAKING']], [stations, ['THE EXAMPLE · ITS POSTER AND BOARD 00']]], null, 'who sees what people make everyone approval sent without a print straight sandbox maker links example board 00'),
      P('opening', 'OPENING', [[site, ['WHO CAN PRINT']], [printers, ['OPEN JOINING', 'CODES']]], null, 'all open free printing pass codes length ghosts joining mesh access wipe code words presence')]],
    ['islands', 'ISLANDS', 'Printers, pop-ups and the finder', [P('printers', 'PRINTERS', [[printers, ['PAIR AN ISLAND']]], null, 'pair an island slip token test print photo test passes turn off keeper gang', 1),
      P('builds', 'BUILDS', [[printers, ['BUILDS']]], null, 'build full simple custom keeper'), P('touch', 'TOUCH', [[site, ['TOUCH SCREENS']]], null, 'touch screen pass shows takes'),
      P('slip', 'JOIN PRINT', [[printers, ['THE JOINED SLIP']]], null, 'joined print slip wi-fi heading link'), P('popups', 'POP-UPS', popups, null, 'new pop-up qr desk link logo templates'),
      P('finder', 'FINDER', [[label, ['THE ISLANDS']]], null, 'islands place map link how to find it')]],
    ['print', 'PRINT', 'How prints look and when they go out', [P('quality', 'QUALITY', [[site, ['PRINT QUALITY']]], null, 'set dots grey photographs mid-tones contrast sharpen stretch words lines bolden speed darkness curve calibration strip text test photo test', 1),
      P('tune', 'TONE', [[site, ['TONE']]], null, 'tone light normal dark tone test photo test own photo text test darkness test log'), P('styles', 'STYLES', [[site, ['STYLES · MOD PACKS']]], null, 'mod packs house press quiet loud'),
      P('timing', 'TIMING', [[site, ['TIME BETWEEN PRINTS']]], null, 'gap time between prints wait')]],
    ['site', 'SITE', 'What the site shows and says', [P('home', 'HOME', [home, [stations, ['CARDS · AS TEXT']]], null, 'opener business card species list showcase cards order size look text'),
      P('first', 'FIRST VISIT', [[label, ['THE LABEL', 'THE FILM', 'ETHICS AND AI DISCLOSURE', 'CARD NOTES']], [site, ['START AND BOOTH', 'NOTICE', 'COUNTRY']]], null, 'label film ethics ai disclosure card notes start booth notice country discs checklist', 1),
      P('words', 'WORDS', [[site, ['EVERY LINE']], [stations, ['INTENTION AND W.I.S.H. · THE WORDS']]], null, 'every line intention wish'),
      P('boards', 'BOARDS', [[stations, ['BOARD 01 · THE TEMPLATE']]], null, 'board 01 template'),
      P('map', 'MAP', [[stations, ['LIVING', 'THE MOON', 'THE BUOY', 'CITIES AND DATA PACKS']]], null, 'living moon buoy cities data packs', 1),
      P('pictures', 'PICTURES', [[stations, ['PHOTOS', 'CARD PICTURES', 'PHOTOGRAPHS']]], null, 'card words photos card pictures low res photographs'),
      P('devices', 'DEVICES', [[site, ['DEVICES', 'MOTION AND PHREAK']]], null, 'devices earned open closed motion calm chaos phreak'), P('species', 'SPECIES', species, null, 'species kinds field list mark only'),
      P('posts', 'BLOG', [posts, [site, ['BLOG', 'BLOG · THE TWELVE CURATIONS', 'PORTFOLIO · SOURCES']]], null, 'blog portfolio new post curations sources')]],
    ['projects', 'PROJECTS', 'Courses, Wild Axis, the book club and LAN parties', [P('courses', 'COURSES', [[site, ['COURSES']], [printers, ['CLASS']]], null, 'courses weeks marks class students'),
      P('wild', 'WILD AXIS', [[site, ['WILD AXIS']]], null, 'wild axis cards'), P('bookclub', 'BOOK CLUB', [[site, ['BOOK CLUB LISTS']]], null, 'book club lists'), P('lan', 'LAN PARTIES', [[site, ['LAN PARTIES']]], null, 'lan parties events'), P('pinetum', 'PINETUM', pinetum, null, 'pinetum conifers trees verified needs id hide lists blocks sections species import audit')]],
    ['keep', 'KEEP', 'Backups, resets and the guide', [P('data', 'DATA', data, null, 'backup rebuild download zip bring in places'), P('reset', 'RESET', [[site, ['BACK TO THE BASE VERSION']]], null, 'reset fresh start base version clear drafts this browser'), P('guide', 'GUIDE', guide), P('manual', 'MANUAL', manual, null, 'manual book upload zip section read')]]
  ];
  const ICON = { today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
    access: '<rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', islands: '<rect x="3" y="8" width="8" height="8"/><circle cx="17" cy="12" r="4"/>', print: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    site: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>', projects: '<path d="M4 6h12v14H4z"/><path d="M8 3h12v14"/>', keep: '<path d="M3 7h18v4H3z"/><path d="M5 11v9h14v-9M10 15h4"/>' };
  /* a line on what each page is for, under its heading */
  const ABOUT = { overview: 'What is waiting for you, and the jobs you do most.', use: 'How far visitors get, step by step. Counts only, never who.',
    waiting: 'What people sent. Show it, or refuse it and it stays here unseen.', shown: 'On the map and the board. Star a piece to hold it up first.', refused: 'Kept here with their photographs, and never shown.', deleted: 'Archived or reset, and kept for a year. Bring a piece back to waiting, or delete it for good.', places: 'Places visitors suggest, and the ones you have added to the map.', talk: 'What people say on the site, and the feedback they send from a card.', makers: 'Everyone who has made something, by their code. Press one to see what they sent.',
    showing: 'Who can see what people make.', opening: 'Who can print, who can start an island, and what makes a code real.',
    printers: 'Pair an island, then test, rename or turn off each printer.', builds: 'What the keeper of an island can change from their own home.', touch: 'The small screen beside a printer.', slip: 'What a printer prints when it joins a Wi-Fi.', popups: 'A page for one place and one weekend, with its own link, QR and desk.', finder: 'Where each island is, for people sent to find one at novel.global/islands.',
    quality: 'How dark, sharp and grey every print is.', tune: 'Lighter or darker prints, and test slips to compare.', styles: 'The looks a visitor can choose for a receipt.', timing: 'How long one person waits between prints.',
    home: 'The cards on novel.global: what they say, their order and their size.', first: 'What someone meets the first time they come.', words: 'Any line on the site, in your own words.', boards: 'The board every new visitor starts with.', map: 'What shows on the map, and the cities on it.', pictures: 'The pictures on the cards, and how photographs are kept.', devices: 'What opens for a visitor and when, and how the site moves.', species: 'Every kind of life the devices have met, newest first.', posts: 'Posts, the twelve curations and the sources.',
    courses: 'The weekly cards for each course, and the class list.', wild: 'The Wild Axis cards at /wild.', bookclub: 'The lists on the book club card at /bookclub.', lan: 'What is on, for the LAN PARTIES card.', pinetum: 'Trees met in the pinetum, its own lists, and copies of its record.',
    data: 'Back everything up, bring a backup back, or download a part.', reset: 'Put parts of the site back to how they were built.', guide: 'How each part works, and how to rebuild it all.', manual: 'Your manual, kept private and opened beside any page.' };
  const ALIAS = { rules: 'opening', label: 'first', look: 'devices', cards: 'pictures' };
  const pageOf = id => { id = ALIAS[id] || id; for (const g of NAV) for (const p of g[3]) if (p.id === id) return [g, p]; return null; };
  /* the old names, from a render saving and showing itself again: the page it is on, else the first that holds it */
  const FN_OF = { site, stations, label, printers };
  const pagesOf = fn => NAV.flatMap(g => g[3]).filter(p => p.parts.some(x => (Array.isArray(x) ? x[0] : x) === fn));
  /* where a section no page names still shows, so nothing is ever lost: the page marked for it, else the first */
  const restOf = fn => { const ps = pagesOf(fn); return ps.find(p => p.rest) || ps[0]; };
  const claimed = new Map(); NAV.forEach(g => g[3].forEach(p => p.parts.forEach(x => { if (Array.isArray(x)) { const s = claimed.get(x[0]) || new Set(); x[1].forEach(h => s.add(h)); claimed.set(x[0], s); } })));
  const headOf = n => { if (!n || !n.matches || n.matches('h2, h3.set-g')) return ''; const h = n.matches('h3') ? n : n.querySelector('h3'); return h ? h.textContent.trim() : ''; };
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
  function pend() { const d = dirty(), b = $('#pend'); if (!b) return; b.hidden = !d; }
  const saveKey = s => s.querySelector('[data-save]') || [...s.querySelectorAll('button')].find(b => /^SAVE\b/.test(b.textContent.trim()) && !b.disabled) || s.querySelector('button.on:not([disabled])');
  const leaveOk = () => !dirty() || confirm('Some changes on this page are not saved. Leave without saving them?');
  main.addEventListener('input', e => { if (e.target.closest('[data-auto]') || e.target.closest('.tools') || e.target.type === 'file') return; const s = e.target.closest('section.ed, section.printer, form.ed'); if (s) { s.classList.add('dirty'); pend(); } if (e.target.tagName === 'TEXTAREA') grow(e.target); });
  main.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = b.closest('.dirty'); if (s && (b.classList.contains('on') || b === saveKey(s) || /^(SAVE|PUBLISH|MAKE|ADD|APPROVE|SEND|PRINT)\b/.test(b.textContent.trim()))) { SAVING = s; s.classList.remove('dirty'); pend(); } }, true);
  addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
  /* words to read: a hint is one line until tapped, so the page reads as its controls; tapping it again folds it */
  main.addEventListener('click', e => { const h = e.target.closest('.hint, section > p.note, section > .note'); if (!h || e.target.closest('a, button, input, select, textarea')) return; if (h.scrollHeight > h.clientHeight + 2 || h.classList.contains('open')) { e.preventDefault(); h.classList.toggle('open'); } });
  /* a part left out of a row (null) once printed the word: gone */
  const unNull = r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), dead = []; while (w.nextNode()) if (/^(?:null|undefined)+$/.test(w.currentNode.textContent)) dead.push(w.currentNode); dead.forEach(n => n.remove()); };
  /* a page of five parts or more starts as a list of them, each opened by its heading; those opened stay so while this tab is open */
  const OPENED = {};
  function fold(id) { const ss = [...main.querySelectorAll(':scope > section.ed, :scope > section.printer')]; if (ss.length < 5 || id === 'printers') return; const was = OPENED[id] || (OPENED[id] = new Set());
    ss.forEach(x => { const h = x.querySelector(':scope > h3'); if (!h) return; const t = h.textContent.trim(), n = h.nextElementSibling; x.classList.add('fold'); if (n && n.matches('.hint, .note')) n.classList.add('tease');
      const k = el('button', { type: 'button', class: 'fk', 'aria-label': 'Show or hide' }); h.append(k); const set = on => { x.classList.toggle('open', on); k.setAttribute('aria-expanded', on ? 'true' : 'false'); }; set(was.has(t));
      x._fold = on => { set(on); was[on ? 'add' : 'delete'](t); if (on) x.querySelectorAll('textarea').forEach(grow); };
      x.addEventListener('click', e => { if (x.classList.contains('open') ? !h.contains(e.target) || onSec(e, h) : e.target.closest('h3') === h && onSec(e, h)) return; e.stopPropagation(); x._fold(!x.classList.contains('open')); }); }); }
  /* the § beside a heading is the manual's */
  function onSec(e, h) { if (!h.dataset.book || !bkOn() || e.target.closest('.fk')) return false; const r = document.createRange(); r.selectNodeContents(h.firstChild); const rs = [...r.getClientRects()], l = rs[rs.length - 1]; return !!l && e.clientX > l.right + 2 && e.clientX <= l.right + 140 && e.clientY >= l.top; }
  main.addEventListener('toggle', e => { if (e.target.open) e.target.querySelectorAll('textarea').forEach(grow); }, true);
  /* a path in a line of help (ISLANDS → PRINTERS) is a link to that page, in the manual and here */
  function pathLinks(d, root, all) { const tw = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.data.includes('→') && n.parentElement && !n.parentElement.closest('a, script, style, textarea, pre, button, nav, select') && (all || n.parentElement.closest('.hint, .lede, .guide')) ? 1 : 3) }), ns = [];
    while (tw.nextNode()) ns.push(tw.currentNode);
    ns.forEach(n => { const t = n.data, f = d.createDocumentFragment(); let m, last = 0, any = false; PATH_RE.lastIndex = 0;
      while ((m = PATH_RE.exec(t))) { const s = m[0].replace(/[.\s]+$/, ''); if (!adminAt(s)) continue; any = true; f.append(t.slice(last, m.index));
        const a = d.createElement('a'); a.className = 'ng-go'; a.href = '/admin#go=' + encodeURIComponent(s); a.dataset.go = s; a.textContent = s; f.append(a); last = m.index + s.length; }
      if (any) { f.append(t.slice(last)); n.replaceWith(f); } }); }
  main.addEventListener('click', e => { const a = e.target.closest('a.ng-go'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); bkAdmin(a.dataset.go); });
  /* a text box as tall as its words, on a phone and a desk alike (one folded away waits until it is opened) */
  const grow = t => { if (!t.offsetParent) return; t.style.height = 'auto'; t.style.height = Math.min(window.innerHeight * 0.7, t.scrollHeight + 2) + 'px'; };
  /* ───────── FIND: every page, every heading and every label seen, by any word; a page learns its own words each time it is drawn ───────── */
  let IDX = {}; try { IDX = JSON.parse(localStorage.getItem('da.admin.idx') || '{}') || {}; } catch (e) { IDX = {}; }
  function learn(id) { const w = new Set(); main.querySelectorAll('h3, label, .check, button, th, summary').forEach(n => { const t = (n.firstChild && n.firstChild.nodeType === 3 ? n.firstChild.textContent : n.textContent || '').trim(); if (t && t.length < 60 && !/^\d+$/.test(t)) w.add(t.toUpperCase()); });
    IDX[id] = [...w].slice(0, 300); try { localStorage.setItem('da.admin.idx', JSON.stringify(IDX)); } catch (e) { /* this visit */ } }
  function findIn(q) { q = q.trim().toUpperCase(); if (q.length < 2) return [];
    /* the best word on each page: its name first, then its own headings and words, then what it was seen to hold; whole words before parts */
    const rank = t => (t === q ? 0 : t.startsWith(q) ? 1 : new RegExp('(^|[^A-Z])' + q.replace(/[^A-Z0-9]/g, '.')).test(t) ? 2 : 3);
    const out = []; NAV.forEach(g => g[3].forEach(p => { const own = [p.name, ...p.parts.filter(Array.isArray).flatMap(x => x[1]), ...(p.more ? p.more.toUpperCase().split(' ') : []), ...(BOOK[p.id] || []).map(n => '§' + n), ...p.parts.filter(Array.isArray).flatMap(x => x[1]).filter(h => BOOK_SEC[h]).map(h => '§' + BOOK_SEC[h])], seen = IDX[p.id] || [];
      let best = null; own.concat(seen).forEach((t, i) => { const T = t.toUpperCase(); if (!T.includes(q)) return; const sc = rank(T) + (i < own.length ? 0 : 1.5) - (t === p.name ? 2 : 0); if (!best || sc < best.sc) best = { t, sc }; });
      if (best) out.push({ p, g, hit: best.t === p.name ? '' : best.t, score: best.sc }); }));
    return out.sort((a, b) => a.score - b.score).slice(0, 8); }
  let FIND_T = '';
  function findUI() { const f = $('#find'), list = $('#found'); if (!f || f.dataset.on) return; f.dataset.on = '1';
    const draw = () => { const r = findIn(f.value), mh = bkFind(f.value); list.hidden = !r.length && !mh.length && !f.value.trim();
      list.replaceChildren(...r.map(x => el('button', { type: 'button', 'data-to': x.p.id, 'data-hit': x.hit }, el('b', { text: x.p.name }), el('span', { text: x.g[1] + (x.hit ? ' · ' + x.hit : '') }), bkOn() && BOOK[x.p.id] ? el('i', { class: 'sec', 'data-sec': BOOK[x.p.id][0], title: 'In the manual', text: '§' + BOOK[x.p.id][0] }) : null)),
        ...mh.map(x => el('button', { type: 'button', class: 'bk', 'data-sec': x.id }, el('b', { text: (x.n ? '§' + x.n + '  ' : '') + x.t }), el('span', { text: 'MANUAL' }))),
        ...(r.length || mh.length ? [] : [el('p', { class: 'note', text: f.value.trim().length > 1 ? 'NOTHING BY THAT WORD' : '' })])); };
    f.addEventListener('input', draw); f.addEventListener('focus', () => { draw(); if (bkOn() && !BK.idx) bkIndex().then(() => { if (document.activeElement === f) draw(); }); });
    f.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = list.querySelector('button'); if (b) b.click(); } if (e.key === 'Escape') { f.value = ''; list.hidden = true; f.blur(); } });
    list.addEventListener('click', e => { const s = e.target.closest('[data-sec]'); if (s) { f.value = ''; list.hidden = true; f.blur(); document.body.classList.remove('finding'); bkGo(s.dataset.sec); return; } const b = e.target.closest('[data-to]'); if (!b) return; FIND_T = b.dataset.hit || f.value.trim(); f.value = ''; list.hidden = true; f.blur(); document.body.classList.remove('finding'); go(b.dataset.to); });
    document.addEventListener('click', e => { if (!e.target.closest('#found, #find, #findk')) { list.hidden = true; document.body.classList.remove('finding'); } });
    $('#findk').addEventListener('click', () => { document.body.classList.toggle('finding'); if (document.body.classList.contains('finding')) setTimeout(() => f.focus(), 30); }); }
  /* after FIND: the place on the page with that word, brought into view for a moment */
  function findMark() { const q = FIND_T.toUpperCase(); FIND_T = ''; if (!q) return; const bk = /^§(.+)$/.exec(q), n = bk ? [...main.querySelectorAll('h3[data-book]')].find(x => x.dataset.book === bk[1]) : [...main.querySelectorAll('h3, label, .check, button, th, summary, .hint')].find(x => x.textContent.toUpperCase().includes(q)); if (!n) return;
    for (let d = n.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; const fo = n.closest('.fold'); if (fo) fo._fold(true);
    n.scrollIntoView({ block: 'center' }); const s = n.closest('section, form, .card') || n; s.classList.add('found'); setTimeout(() => s.classList.remove('found'), 2200); }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'), g = e.target.closest('[data-grp]'); if (b) go(b.dataset.tab); else if (g) toGroup(g.dataset.grp); });
  $('#subs').addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (b) go(b.dataset.sub); });
  const toGroup = id => { const g = NAV.find(x => x[0] === id), cur = pageOf(tab); go(cur && cur[0] === g ? g[3][0].id : (g[3].find(p => p.id === LAST[g[0]]) || g[3][0]).id); };
  $('#bar').addEventListener('click', e => { const b = e.target.closest('[data-grp]'); if (b) toGroup(b.dataset.grp); });
  /* each group opens on the page last seen in it */
  const LAST = {}; addEventListener('hashchange', () => { const c = pageOf(tab); if (c) LAST[c[0][0]] = tab; });
  $('#pend').addEventListener('click', () => { const s = dirty(); if (!s) return; const k = saveKey(s); s.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (k) k.click(); });
  $('#out').addEventListener('click', () => lock('LOCKED'));
  /* a second island's code scanned while this page is open */
  addEventListener('hashchange', () => { if (!KEY) return; if (/pair=/.test(location.hash)) { show('printers'); return; } const h = location.hash.slice(1); if (pageOf(h) && h !== tab) show(h, true); });
  $('#gate').addEventListener('submit', e => { e.preventDefault(); KEY = $('#key').value.trim(); if (!KEY) return; sessionStorage.setItem('da.admin', KEY); open(); });
  if (KEY) open();
})();
