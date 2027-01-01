/* THE TREES, DRAWN: one crown at a time, for the pinetum's map and its lists. TREES.crown(g, q) paints it, TREES.key is the colour of each kind */
(function () { 'use strict'; var ART = {};
/* Tree crowns seen from straight above, lit from the north-west.
   Every crown is painted the way the tree is built: a dim underlayer, then foliage laid from the low outer
   boughs up to the tip, each layer shading the one below, and one wash of daylight over the whole.
   Angles here are canvas angles (clockwise, y down). Tones run from 0 (deep shade) to 7 (full sun). */
var TAU = Math.PI * 2, SUN = -2.3, cos = Math.cos, sin = Math.sin, max = Math.max, min = Math.min, round = Math.round, pow = Math.pow;

/* One middle green for each kind. Shade and light are mixed from it by one rule, so all trees share one light. */
var MID = {
  pine: [90, 122, 56], soft: [90, 122, 98], fir: [50, 100, 88], spruce: [116, 132, 106], cedar: [136, 158, 134],
  juniper: [158, 174, 154], cypress: [124, 140, 62], redwood: [98, 114, 58], larch: [146, 170, 98], doug: [76, 110, 84],
  hemlock: [46, 80, 50], arau: [84, 98, 50], south: [110, 112, 62], yew: [38, 62, 38], other: [124, 158, 76]
};
/* Far out a crown is a few pixels and its form is gone, so there its tone says more: still leaf colours, further apart. These stand for the kinds in lists too. */
var FAR = {
  pine: [96, 132, 44], soft: [84, 136, 104], fir: [30, 92, 92], spruce: [112, 136, 142], cedar: [176, 196, 182],
  juniper: [158, 178, 190], cypress: [186, 184, 70], redwood: [130, 92, 54], larch: [172, 200, 104], doug: [62, 124, 82],
  hemlock: [40, 88, 52], arau: [92, 84, 36], south: [116, 118, 60], yew: [26, 56, 44], other: [126, 176, 72]
};
/* The cypress group is large, so its green moves a little from genus to genus. */
var CYP = { Cupressus: [124, 140, 64], Hesperocyparis: [120, 140, 74], Chamaecyparis: [114, 142, 74], Thuja: [122, 148, 64], Calocedrus: [128, 146, 64], Thujopsis: [100, 136, 62], Platycladus: [138, 152, 66] };
/* Soft pines: bluer and deeply lobed. */
var SOFT = /strobus|strobiformis|lambertiana|monticola|wallichiana|ayacahuite|armandii|parviflora|peuce|flexilis|albicaulis|koraiensis|cembra|aristata|longaeva|balfouriana|culminicola|nelsonii|morrisonicola|bhutanica/;
var RUST = [132, 76, 46], BARK = [108, 86, 64], NIGHT = [10, 28, 30], DAY = [244, 242, 196];

var g, q, X, Y, R, rnd, T, F, S, CUM, LW;
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function css(c, a) { return 'rgba(' + round(c[0]) + ',' + round(c[1]) + ',' + round(c[2]) + ',' + (a === undefined ? 1 : a) + ')'; }
function j(v) { return (rnd() - 0.5) * 2 * v; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
/* a count that grows with the size on screen, from a at the smallest to b */
function cnt(a, b, k) { return round(clamp(a + (R - 6) * k, a, b)); }
/* the measured edge in pixels, smoothed between its points */
function rad(a) {
  var n = q.rr.length, t = ((-a / TAU) % 1 + 1) % 1 * n, i = Math.floor(t), u = t - i;
  u = u * u * (3 - 2 * u);
  return (q.rr[i % n] * (1 - u) + q.rr[(i + 1) % n] * u) * q.f;
}
/* an angle for u (whole turns), so that a long arm of the outline carries more boughs, not wider ones */
function even(u) {
  u = ((u % 1) + 1) % 1 * CUM[36]; var i = 0;
  while (i < 35 && CUM[i + 1] < u) i++;
  return (i + (u - CUM[i]) / (CUM[i + 1] - CUM[i])) / 36 * TAU;
}
/* how much an angle faces the sun, and the tone that gives at a height t (0 tip, 1 edge) */
function face(a) { return cos(a - SUN); }
function lit(a, t) { return 3.1 + 1.25 * face(a) * t + (1 - t) * 0.7; }

/* ---- paint pots: shapes wait here by tone until lay() paints the layer ---- */
function pot(A, t) { t = t < 0 ? 0 : t > 7 ? 7 : round(t); return A[t] || (A[t] = new Path2D()); }
function lay(shade) {
  var i, o = max(0.6, R * 0.03);
  if (R < 14) shade *= 0.55;
  if (shade) {
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = css([6, 22, 24], shade); g.translate(o * 0.75, o);
    for (i = 0; i < 8; i++) if (F[i]) g.fill(F[i]);
    g.translate(-o * 0.75, -o); g.globalCompositeOperation = 'source-over';
  }
  for (i = 0; i < 8; i++) if (F[i]) { g.fillStyle = css(T[i]); g.fill(F[i]); }
  g.lineWidth = LW;
  for (i = 0; i < 8; i++) if (S[i]) { g.strokeStyle = css(T[i], 0.75); g.stroke(S[i]); }
  F = []; S = [];
}
/* the dim underlayer: k is its size, torn how uneven its edge is; fade lets it thin out towards the edge */
function body(k, c, al, torn, fade) {
  if (R < 24) k *= 1.1;
  if (R < 14) c = mix(c, T[3], 0.4);
  var i, n = round(clamp(R * 0.8, 18, 90)), a, r, z = rnd() * 6, gr;
  g.beginPath();
  for (i = 0; i < n; i++) { a = i / n * TAU; r = rad(a) * k * (1 - torn * (0.5 + 0.5 * sin(a * 5 + z) * sin(a * 3 + z * 2)) - rnd() * 0.07); g.lineTo(X + cos(a) * r, Y + sin(a) * r); }
  g.closePath(); g.fillStyle = css(c, al);
  if (fade) { gr = g.createRadialGradient(X, Y, 0, X, Y, R * k); gr.addColorStop(fade, css(c, al)); gr.addColorStop(1, css(c, 0)); g.fillStyle = gr; }
  g.fill();
}
/* bare limbs from the stem out, seen through gaps */
function limbs(n, k, w, c) {
  var i, a, r, off = rnd();
  g.strokeStyle = css(c, 0.85); g.lineWidth = max(0.6, R * w); g.beginPath();
  for (i = 0; i < n; i++) { a = even(off + (i + j(0.3)) / n); r = rad(a) * k * (0.8 + rnd() * 0.2); g.moveTo(X, Y); g.quadraticCurveTo(X + cos(a + j(0.3)) * r * 0.5, Y + sin(a + j(0.3)) * r * 0.5, X + cos(a) * r, Y + sin(a) * r); }
  g.stroke();
}

/* ---- the units of foliage ---- */
/* One bough: a bent rib with toothed sides, one side to the sun. Close up, its side shoots are small boughs themselves.
   o.sw sweep of the shoots, o.dp how little the notches cut in, o.pk widest place, o.g teeth spacing, o.c contrast of the sides */
function bough(x, y, a, L, W, cv, o, t, sub) {
  var big = !sub && o.big && L > 16, m = round(clamp(L / (big ? clamp(L / 8, 6, 15) : o.g || 5), 2, big ? 10 : sub ? 4 : o.max || 12)), e, i, s, w, h, d, bx, by, nx, ny, p, b, l, v, f,
    tx = x + cos(a + cv / 2) * L, ty = y + sin(a + cv / 2) * L, mx = x + cos(a + cv / 4) * L, my = y + sin(a + cv / 4) * L;
  mx = (x + mx) - (x + tx) / 2; my = (y + my) - (y + ty) / 2;
  for (e = -1; e < 2; e += 2) {
    v = t + e * -sin(a + cv / 2 - SUN) * (o.c || 0.8) * (R < 14 ? 0.4 : 1);
    p = big && o.lace ? new Path2D() : pot(F, big ? v - 1.3 : v); p.moveTo(x, y);
    for (i = 0; i < m; i++) {
      s = (i + 0.5) / (m + 0.25); d = a + cv * s; h = a + cv * s / 2;
      w = W * (s < o.pk ? 0.45 + 0.55 * s / o.pk : pow((1 - s) / (1 - o.pk), sub ? 1.25 : 0.85)) * (0.8 + rnd() * 0.4); f = min(w * o.sw, L * (1 - s) * 0.8);
      bx = x + cos(h) * L * s; by = y + sin(h) * L * s; nx = -sin(d) * e; ny = cos(d) * e; b = cos(d); l = sin(d);
      if (big) {
        p.lineTo(bx + (nx + b * o.sw) * w * 0.62, by + (ny + l * o.sw) * w * 0.62);
        bough(bx, by, d + e * Math.atan2(1, o.sw) + j(0.14), w * Math.sqrt(1 + o.sw * o.sw), w * (o.fat || 0.24), -e * 0.3, o, v + j(0.6) + s * 0.5, 1);
      } else {
        p.lineTo(bx + nx * w * o.dp - b * w * 0.2, by + ny * w * o.dp - l * w * 0.2);
        p.lineTo(bx + nx * w + b * f, by + ny * w + l * f);
        if (L > (sub ? 24 : 15)) { p = pot(S, v + (v > t ? 1.3 : -1.2)); p.moveTo(bx, by); p.lineTo(bx + (nx * w + b * f) * 0.8, by + (ny * w + l * f) * 0.8); p = pot(F, v); }
      }
    }
    p.lineTo(tx, ty); p.quadraticCurveTo(mx, my, x, y); p.closePath();
  }
  if (big) {
    bough(x + cos(a + cv * 0.36) * L * 0.72, y + sin(a + cv * 0.36) * L * 0.72, a + cv * 0.9, L * 0.3, W * 0.2, 0, o, t + 0.7, 1);
    p = pot(S, t - 1.8); p.moveTo(x, y); p.quadraticCurveTo(mx, my, tx, ty);
  }
}
/* One tuft of needles, longest along a; notch is how deep the cuts go between needles */
function tuft(p, x, y, a, l, n, notch) {
  var i, b, r, v = rnd() * 6;
  for (i = 0; i < n * 2; i++) {
    b = v + i / n * Math.PI; r = l * (0.66 + 0.34 * cos(b - a)) * (i % 2 ? notch : 0.8 + rnd() * 0.35);
    p[i ? 'lineTo' : 'moveTo'](x + cos(b) * r, y + sin(b) * r);
  }
  p.closePath();
}
/* One scrap of broken foliage: a small uneven patch with a soft edge, a little longer along a */
function scrap(p, x, y, a, l) {
  var i, n = l > 14 ? 11 : l > 5 ? 7 : 5, b, r, u, v, px, py, c = cos(a), d = sin(a), z = rnd() * 6, fx, fy;
  for (i = 0; i <= n; i++) {
    if (i < n) { b = (i + rnd() * 0.7) / n * TAU; r = l * (0.35 + rnd() * 0.65 + 0.12 * cos(2 * b + z)); u = cos(b) * r * 1.2; v = sin(b) * r * 0.85; b = x + u * c - v * d; r = y + u * d + v * c; } else { b = fx; r = fy; }
    if (!i) { p.moveTo(b, r); fx = b; fy = r; } else p.quadraticCurveTo(px, py, (px + b) / 2, (py + r) / 2);
    px = b; py = r;
  }
  p.closePath();
}

/* ---- ways to build a crown ---- */
/* Whorls of boughs, lowest first. o.t tiers, o.n boughs, o.L their length, o.w width, o.rag uneven length, o.ja uneven spacing, o.cv bend */
function tiers(o) {
  var n9 = clamp(Math.sqrt(q.rm / 5), 0.85, 1.4), N = o.n * n9 * (R < 12 ? 0.5 : R < 24 ? 0.65 : R < 60 ? 0.85 : R > 200 ? 0.86 : 1), K = R < 12 ? 2 : R < 24 ? 3 : min(o.t, 3 + round(R / 30)), i, k, n, a, e, r0, r1, fr, off = rnd(), cv;
  o.big = R * o.L > 38;
  for (i = 0; i < K; i++) {
    fr = 1 - i / K * 0.92; n = max(4, round(N * (0.4 + 0.6 * fr))); off += 0.38 / n + 0.2;
    for (e = 0; e < 2; e++) {
      for (k = e; k < n; k += 2) {
        a = even(off + (k + j(o.ja)) / n); r1 = rad(a) * fr * ((o.out || 1.06) - rnd() * o.rag * (R < 24 ? 0.5 : 1)); r0 = clamp(r1 - rad(a) * o.L * (0.85 + rnd() * 0.3), 0, rad(a) * (o.L > 0.4 ? 0.52 : 0.8));
        cv = o.cv * (o.cv > 0.4 ? (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5) : j(1));
        bough(X + cos(a) * r0, Y + sin(a) * r0, a - cv * 0.35 + (o.lean || 0), r1 - r0, TAU * R * fr / n * o.w * (R < 24 ? 0.85 : 0.55) * (0.8 + rnd() * 0.4), cv, o, lit(a, fr) + j(0.5) + i / K * 0.5 + (o.fold ? o.fold(a, fr) : 0));
      }
      if (R > 20 || e) lay(o.sh * (e ? 0.7 : 1));
    }
    if (o.each) o.each(fr);
  }
  if (o.tip) { tuft(pot(F, 5.5), X, Y, SUN, max(1.5, R * o.tip), 7, 0.4); lay(0.4); }
}
/* Places for clumps, spread evenly over the ground, outermost first: fn(x, y, angle, height, tone, size) */
function scatter(n, size, out, step, shade, fn) {
  var i, a, t, r, s, off = rnd();
  for (i = n - 1; i >= 0; i--) {
    t = pow((i + 0.2) / n, 0.5); a = even(off + i * 0.618034); s = size * R * (0.75 + rnd() * 0.5);
    r = max(0, min(rad(a) * t * (1 + j(0.07)), rad(a) * out - s * 0.85));
    fn(X + cos(a) * r, Y + sin(a) * r, a, t, lit(a, t) + j(0.5), s); if (i % step === 0) lay(shade);
  }
}
/* Soft domes of small units, each dome lit on its own sunny side: unit(x, y, direction, tone, size, place in the dome) */
function domes(n, m, size, c, shade, unit) {
  scatter(n, size, 1.02, max(1, round(n / 16)), shade, function (x, y, a, t, v, s) {
    for (var i = 0, b, d; i < m; i++) { b = i * 2.4 + rnd(); d = Math.sqrt(1 - (i + 0.3) / m); unit(x + cos(b) * d * s, y + sin(b) * d * s, b + j(0.8), v + c * face(b) * d + (1 - d) * 0.6 - d * d * 0.6 + j(0.38), s, d); }
  });
}
/* stray scraps along the edge, so that it breaks up like leaves against the grass */
function strays(n, l) {
  for (var i = 0, a, r; i < n; i++) { a = even(rnd()); r = rad(a) * (0.88 + rnd() * 0.11); scrap(pot(F, lit(a, 1) - 0.9 + j(0.6)), X + cos(a) * r, Y + sin(a) * r, a, l * R * (0.6 + rnd() * 0.8)); }
  lay(0);
}
/* broadleaf and unnamed crowns: domes of broken foliage */
function leafy(n, m, size, l, c, shade) {
  strays(cnt(12, 90, 0.5), l + 0.5 / R);
  domes(n, m, size, c, shade, function (x, y, b, v, s, d) {
    var z = (R * l + min(R * 0.07, 2)) * (1.25 - d * 0.5) * (0.7 + rnd() * 0.6), p, i;
    scrap(pot(F, v), x, y, b, z);
    if (z > 9) { p = pot(S, v + (rnd() < 0.5 ? 1 : -1)); for (i = 0; i < 4; i++) { var u = x + j(z * 0.6), w = y + j(z * 0.6), k = b + j(1); p.moveTo(u, w); p.lineTo(u + cos(k) * z * 0.25, w + sin(k) * z * 0.25); } }
  });
}

/* ---- the kinds ---- */
var DRAW = {
  /* uneven clusters of needle tufts at the branch ends, with open gaps that show the wood */
  pine: function (soft) {
    var n = cnt(7, soft ? 24 : 20, 0.18), arms = soft && R > 26 ? 5 + round(rnd() * 2) : 0, z0 = soft ? 0.13 : 0.15, nd = R > 90 ? 17 : R > 30 ? 12 : 7, ph = rnd();
    body(soft ? 0.62 : 0.78, T[1], 0.88, 0.25); if (R > 14) limbs(arms * 2 || 13, soft ? 0.68 : 0.82, 0.018, BARK);
    function needles(x, y, a, v, z) {
      var p, i, b, r;
      tuft(pot(F, v - 0.9), x, y, a, z, nd, 0.72); tuft(pot(F, v + 0.3), x - z * 0.13, y - z * 0.15, a, z * 0.72, nd - 2, 0.66);
      if (R > 24) for (i = 0; i < nd * 1.5; i++) { p = pot(S, i % 3 ? v + 1.6 : v - 2); b = (i % 3 ? SUN : SUN + 3.1) + j(1.7); r = z * (0.65 + rnd() * 0.45); p.moveTo(x + cos(b) * r * 0.15, y + sin(b) * r * 0.15); p.lineTo(x + cos(b) * r, y + sin(b) * r); }
    }
    scatter(n, 0.2, 1.05, max(1, round(n / 10)), 0.45, function (x, y, a, t, v, s) {
      var i, m = R < 14 ? 4 : 5 + round(rnd() * 4), b, d, z = R * (z0 + 0.5 / R) * (0.65 + rnd() * 0.7), k;
      if (arms && t > 0.3) { k = round((a / TAU + ph) * arms); b = (k / arms - ph) * TAU; a = b + (a - b) * 0.72; d = (rad(a) * 1.04 - z) * (0.3 + 0.7 * (t - 0.3) / 0.7); x = X + cos(a) * d; y = Y + sin(a) * d; s *= 0.75; }
      for (i = m - 1; i >= 0; i--) { b = i * 2.4 + a + j(0.5); d = Math.sqrt(i / m) * s * 0.95; needles(x + cos(b) * d, y + sin(b) * d, i ? b : a, v + face(b) * 0.7 * d / s + j(0.5), z * (0.75 + rnd() * 0.5)); }
    });
  },
  soft: function () { DRAW.pine(1); },
  /* dense, even, sharp-tipped tiers */
  fir: function () { body(0.76, T[0], 1, 0.12); tiers({ t: 6, n: 21, out: 1.1, L: 0.5, w: 0.84, ja: 0.6, rag: 0.2, cv: 0.1, sw: 0.5, dp: 0.5, pk: 0.45, fat: 0.17, sh: 0.5, c: 0.95, tip: 0.06 }); },
  /* ragged, separate boughs of uneven length */
  spruce: function () { body(0.7, T[1], 0.95, 0.25); tiers({ t: 5, n: 16, out: 1.18, L: 0.56, w: 0.88, ja: 1, rag: 0.38, cv: 0.35, sw: 0.95, dp: 0.25, pk: 0.45, sh: 0.55, c: 1, tip: 0.05 }); },
  /* pointed, distinct boughs, softer than fir */
  doug: function () { body(0.74, T[1], 1, 0.22); tiers({ t: 6, n: 14, L: 0.5, w: 0.95, ja: 0.7, rag: 0.22, cv: 0.3, sw: 0.9, dp: 0.45, pk: 0.5, sh: 0.5, c: 0.9, tip: 0.05 }); },
  /* dense, fine, dark, with drooping tips */
  hemlock: function () { body(0.8, T[0], 1, 0.2); tiers({ t: 7, n: 22, L: 0.4, w: 0.95, ja: 0.9, rag: 0.18, cv: 1.1, sw: 0.9, dp: 0.35, pk: 0.4, g: 4, sh: 0.55, c: 1.3, tip: 0.04 }); },
  /* lacy and half open: thin feathers over pale twigs, with the ground showing */
  larch: function () {
    body(0.9, T[2], 0.2, 0.1, 0.05); if (R > 14) limbs(19, 0.9, 0.009, mix(BARK, T[3], 0.35));
    tiers({ t: 6, n: 26, out: 1.14, L: 0.44, w: 0.9, ja: 1, rag: 0.24, cv: 0.6, sw: 0.8, dp: 0.08, pk: 0.4, g: 4, fat: 0.24, lace: 1, sh: 0.2, c: 0.9 });
  },
  /* feathery hanging sprays, warm green, with rust where the old leaves and bark show inside */
  redwood: function () {
    var rust = q.mode && q.mode !== 'kind' ? T[1] : RUST;
    body(0.7, mix(rust, T[0], 0.68), 1, 0.25);
    tiers({ t: 6, n: 21, out: 1.17, L: 0.46, w: 0.74, ja: 1.1, rag: 0.3, cv: 0.7, sw: 1, dp: 0.2, pk: 0.35, fat: 0.27, lace: R > 170, sh: 0.45, c: 0.9, each: function (fr) {
      if (R < 12 || fr < 0.3) return; g.beginPath(); g.strokeStyle = css(rust, 0.6); g.lineWidth = LW * 1.6; g.globalCompositeOperation = 'source-atop';
      for (var i = 0, a, r, l; i < 14; i++) { a = rnd() * TAU; r = rad(a) * fr * (0.3 + rnd() * 0.35); l = R * (0.05 + rnd() * 0.06); g.moveTo(X + cos(a) * r, Y + sin(a) * r); g.lineTo(X + cos(a + 0.1) * (r + l), Y + sin(a + 0.1) * (r + l)); }
      g.stroke(); g.globalCompositeOperation = 'source-over';
    } });
  },
  /* wide level shelves set with small rosettes, each one flat tone, with deep shade between them */
  cedar: function () {
    body(0.86, T[R < 60 ? 2 : 1], 1, 0.16);
    scatter(cnt(8, 19, 0.14), 0.25, 1.03, 1, 0.62, function (x, y, a, t, v, s) {
      var i, m = cnt(6, 44, 0.4), b, d, u, w, c, e, r, h, z = s * (0.16 + 1.15 / Math.sqrt(m)), p, k = rnd() * 6;
      a += j(0.5); c = cos(a); e = sin(a); v = 4 + (v - 3.5) * 0.8;
      for (i = m; i > 0; i--) {
        b = i * 2.4 + k; d = Math.sqrt(i / m) * s * (1 + 0.22 * sin(2 * b + k) + 0.14 * sin(3 * b)); u = cos(b) * d * 0.8; w = sin(b) * d * 1.35; r = x + u * c - w * e; h = y + u * e + w * c;
        tuft(pot(F, v + 0.9 * ((r - x) * cos(SUN) + (h - y) * sin(SUN)) / s + j(0.3)), r, h, a, z * (0.75 + rnd() * 0.5), R > 60 ? 11 : 7, 0.78);
        if (R > 20) for (b = 0; b < (z > 7 ? 7 : 3); b++) { p = pot(S, v + (b % 3 ? 1.1 : -1.2)); u = r + j(z * 0.8); w = h + j(z * 0.8); d = rnd() * 6; p.moveTo(u, w); p.lineTo(u + cos(d) * z * 0.35, w + sin(d) * z * 0.35); }
      }
    });
  },
  /* close upright flames of fine sprays, gathered in folds, with a soft even edge */
  cypress: function () {
    var nf = 5 + round(rnd() * 3), tw = j(1.2), ph = rnd() * 6;
    body(0.93, T[2], 1, 0.06);
    tiers({ t: 6, n: R > 60 ? 29 : 38, lean: tw * 0.35, L: 0.28, w: R > 60 ? 1.25 : 1, ja: 1, rag: 0.08, cv: 0.75, sw: 1.9, dp: 0.72, pk: 0.45, fat: 0.3, sh: R < 24 ? 0.05 : 0.28, c: 0.7, fold: function (a, t) { return 0.8 * sin(nf * a + tw * nf * t + ph + 1.5 * sin(t * 6 + a * 2)); } });
  },
  /* stiff ropes that fork, in whorls: long ones below, a shorter ring above, the stem in shade between */
  arau: function () {
    var o = { sw: 0.6, dp: 0.72, pk: 0.9, c: 1, max: 34 }, i, k, e, n, a, L, w, off = rnd(), fr, x, y, v, b, K = R < 14 ? 2 : 3;
    function rope(x, y, a, L, w, cv, v) { o.g = max(2.2, w * 0.75); bough(x, y, a, L, w, cv, o, v); }
    for (i = 0; i < K; i++) {
      n = (R < 14 ? 8 : 12) - i * 2; fr = [1.14, 0.72, 0.36][i];
      for (k = 0; k < n; k++) {
        a = (off + i * 0.13 + (k + j(0.22)) / n) * TAU; L = rad(a) * fr * (0.78 + rnd() * 0.22); w = (R * 0.045 + (R < 14 ? 1 : 0.5)) * (1 - i * 0.1); v = lit(a, fr) + j(0.4) + i * 0.3;
        if (R > 14 && i < 2) for (e = -1; e < 2; e += 2) { b = 0.42 + rnd() * 0.2; rope(X + cos(a) * L * b, Y + sin(a) * L * b, a + e * (0.5 + rnd() * 0.15), L * (0.3 + rnd() * 0.16), w * 0.8, -e * 0.3, v - 0.5); }
        rope(X, Y, a, L, w, j(0.16), v);
      }
      lay(0.55);
      if (i < K - 1) { b = g.createRadialGradient(X, Y, 0, X, Y, R * 0.5); b.addColorStop(0, 'rgba(6,22,24,0.6)'); b.addColorStop(1, 'rgba(6,22,24,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = b; g.fillRect(X - R, Y - R, R * 2, R * 2); g.globalCompositeOperation = 'source-over'; }
    }
  },
  /* podocarps: soft feathery plumes, olive to bronze */
  south: function () { body(0.74, T[1], 0.95, 0.24); tiers({ t: 7, n: 19, L: 0.34, w: 0.85, ja: 1, rag: 0.24, cv: 0.6, sw: 1, dp: 0.42, pk: 0.5, sh: 0.36, c: 0.7 }); },
  /* small tight silvery tufts heaped in mounds */
  juniper: function () {
    body(0.9, T[R < 60 ? 2 : 1], 1, 0.12);
    domes(cnt(10, 48, 0.35), cnt(9, 34, 0.3), 0.15, 1.5, 0.45, function (x, y, b, v, s, d) {
      var z = (R * 0.05 + min(R * 0.09, 1.8)) * (0.7 + rnd() * 0.6), p, i, h;
      scrap(pot(F, v), x, y, b, z);
      if (z > 3) for (i = 0; i < 7; i++) { p = pot(S, v + (i % 3 ? 1.6 : -1.6)); h = b + j(1.2); p.moveTo(x, y); p.lineTo(x + cos(h) * z * 1.35, y + sin(h) * z * 1.35); }
    });
  },
  /* a dense dark mound of many short shoots */
  yew: function () { body(0.92, T[0], 1, 0.1); tiers({ t: 7, n: 31, L: 0.28, w: 1.2, ja: 0.9, rag: 0.12, cv: 0.35, sw: 0.7, dp: 0.5, pk: 0.5, sh: 0.45, c: 0.8 }); },
  /* broadleaf: full rounded bunches with clear shade between */
  other: function () { body(0.88, T[R < 30 ? 2 : 1], 1, 0.14); leafy(cnt(7, 24, 0.16), cnt(14, 110, 0.5), 0.24, 0.031, 1.8, 0.55); },
  /* no name yet: quiet soft masses */
  none: function () { body(0.9, T[1], 1, 0.14); leafy(cnt(8, 26, 0.2), cnt(14, 80, 0.5), 0.25, 0.045, 1.4, 0.34); }
};

ART.crown = function (gg, qq) {
  var i, a, r, k, m, d, l, v, gr;
  g = gg; q = qq; X = q.x; Y = q.y; R = max(3, q.R); rnd = q.rnd; F = []; S = []; LW = max(0.55, R / 210);
  for (i = 0, CUM = [0]; i < 36; i++) CUM.push(CUM[i] + pow(rad((i + 0.5) / 36 * TAU), 1.3));
  /* which drawing */
  k = q.kind;
  if (k === 'larch' && q.genus === 'Pseudotsuga') k = 'doug';
  if (k === 'larch' && q.genus === 'Tsuga') k = 'hemlock';
  if (k === 'south' && /^(Araucaria|Agathis|Wollemia)$/.test(q.genus)) k = 'arau';
  if (k === 'pine' && SOFT.test(q.latin)) k = 'soft';
  if (q.genus === 'Ginkgo') k = 'other';
  if (!DRAW[k]) k = 'none';
  /* its colour, which moves gently from tree to tree */
  m = k === 'cypress' && CYP[q.genus] || MID[k]; v = 1 + j(0.07); a = j(6);
  if (k === 'none') { m = mix(mix([74, 108, 72], [112, 124, 72], rnd()), q.photo || [80, 116, 84], 0.5); v = 1 + j(0.1); }
  d = clamp((46 - R) / 32, 0.12, 0.85); if (FAR[k]) m = mix(m, FAR[k], d);
  m = [m[0] * v + a, m[1] * v, m[2] * v - a];
  if (q.mode && q.mode !== 'kind' && q.hue) { i = parseInt(q.hue.slice(1), 16); m = mix(m, [i >> 16, i >> 8 & 255, i & 255], 0.78); }
  d = mix(m, NIGHT, 0.72); l = mix(m, DAY, k === 'none' ? 0.42 : 0.52);
  for (i = 0, T = []; i < 8; i++) T.push(i < 4 ? mix(d, m, i / 3.5) : mix(m, l, (i - 3.5) / 3.5));
  g.save(); g.lineJoin = 'bevel'; g.lineCap = 'butt';
  DRAW[k]();
  /* daylight: warm from the north-west, cool at the far foot */
  r = R * 0.85; gr = g.createLinearGradient(X - r, Y - r, X + r, Y + r);
  gr.addColorStop(0, 'rgba(255,246,196,0.18)'); gr.addColorStop(0.48, 'rgba(255,246,196,0)'); gr.addColorStop(0.52, 'rgba(8,24,38,0)'); gr.addColorStop(1, 'rgba(8,24,38,0.36)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(X - R * 2.6, Y - R * 2.6, R * 5.2, R * 5.2);
  g.restore();
};
/* the colour that stands for each kind in lists and on the photograph */
ART.key = {}; ['pine', 'fir', 'spruce', 'cedar', 'juniper', 'cypress', 'redwood', 'larch', 'south', 'yew', 'other'].forEach(function (k) { ART.key[k] = '#' + FAR[k].map(function (v) { return (256 + v).toString(16).slice(1); }).join(''); });
window.TREES = ART; })();
