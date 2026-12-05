/* THE WILD AXIS (/wild): the deck as a carousel. Each card a plate engraved as an old instrument might be (rings, graduations, a sun that
   moves a twelfth of the way round from card to card) with one quiet figure of its own; its words on the back, a layer at a time. The words
   are kept in admin (WORDS > WILD AXIS), never here; this phone keeps the last it had, so the deck opens offline.
   A tap turns a card; a swipe (or the arrow keys) brings the next; the small marks on a back open the next layer of it */
(function () {
'use strict';
const $ = id => document.getElementById(id), table = $("table"), count = $("count");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
const keep = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } } };
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];
const rnd = seed => { let s = (seed * 9301 + 49297) % 233280 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const INK = "#000", f = n => Math.round(n * 10) / 10;
let DECK = { cover: { q: [] }, cards: [] }, at = 0, WANT = decodeURIComponent(location.hash.slice(1));

/* the plate: an instrument's rings and graduations, the sun at its hour, and the card's own figure inside. Engraved: hairlines, no fills
   but the sun's hatching and the smallest points */
const CX = 175, CY = 268, R = 118;
const P = (x, y) => f(x) + " " + f(y);
const ln = (x1, y1, x2, y2, w, o) => '<path d="M' + P(x1, y1) + "L" + P(x2, y2) + '" stroke-width="' + (w || .7) + '"' + (o ? ' opacity="' + o + '"' : "") + "/>";
const circ = (x, y, r, w, o, fill) => '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" stroke-width="' + (w || .7) + '"' + (fill ? ' fill="' + fill + '" stroke="none"' : "") + (o ? ' opacity="' + o + '"' : "") + "/>";
function sun(x, y, r, n) { let o = circ(x, y, r, .8); for (let i = 0; i < (n || 32); i++) { const a = i / (n || 32) * Math.PI * 2, l = i % 2 ? r * 1.5 : r * 2.1; o += ln(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, x + Math.cos(a) * l, y + Math.sin(a) * l, .45); } for (let k = 1; k < 5; k++) o += ln(x - r * .8, y - r + k * r * .4, x + r * .8, y - r + k * r * .4, .35, .8); return o; }
const FIG = {
  /* I: below a horizon, one great body; above it, a rising of very many small points */
  1: r => { let o = ln(CX - R, CY + 18, CX + R, CY + 18, .6); o += '<path d="M' + P(CX - 64, CY + 54) + "Q" + P(CX, CY + 32) + " " + P(CX + 66, CY + 52) + "Q" + P(CX + 4, CY + 74) + " " + P(CX - 64, CY + 54) + 'Z" stroke-width=".8"/>'; for (let i = 0; i < 7; i++) o += ln(CX - 40 + i * 13, CY + 46, CX - 38 + i * 13, CY + 62, .4); for (let i = 0; i < 90; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (R - 26); const y = CY + 10 - Math.abs(Math.sin(a)) * d; o += circ(CX + Math.cos(a) * d * .9, y, .5 + r() * .9, 0, null, INK); } return o; },
  /* II: points far apart, one path walking between them all */
  2: r => { const pts = []; for (let i = 0; i < 8; i++) { const a = -Math.PI * .9 + i * Math.PI * .25 + (r() - .5) * .4, d = 30 + r() * (R - 52); pts.push([CX + Math.cos(a) * d, CY + Math.sin(a) * d]); } let o = '<path d="M' + pts.map(p => P(p[0], p[1])).join("L") + '" stroke-width=".6" stroke-dasharray="1.5 3"/>'; pts.forEach(p => { o += circ(p[0], p[1], 2.2, .6); o += circ(p[0], p[1], .8, 0, null, INK); }); return o; },
  /* III: a waterline, and above it only the curve of what watches */
  3: () => ln(CX - R + 10, CY + 8, CX + R - 10, CY + 8, .7) + '<path d="M' + P(CX - 44, CY + 8) + "Q" + P(CX, CY - 22) + " " + P(CX + 44, CY + 8) + '" stroke-width=".8"/>' + circ(CX, CY - 1, 5, .7) + circ(CX, CY - 1, 1.4, 0, null, INK) + [1, 2, 3].map(k => ln(CX - 60 + k * 8, CY + 8 + k * 7, CX + 60 - k * 8, CY + 8 + k * 7, .35, .7)).join(""),
  /* IV: one small squared bell, four threads falling a long way */
  4: r => { let o = '<path d="M' + P(CX - 7, CY - 52) + "Q" + P(CX - 8, CY - 62) + " " + P(CX, CY - 62) + "Q" + P(CX + 8, CY - 62) + " " + P(CX + 7, CY - 52) + "L" + P(CX + 7, CY - 44) + "L" + P(CX - 7, CY - 44) + 'Z" stroke-width=".8"/>'; [-6, -2, 2, 6].forEach((dx, i) => { let d = "M" + P(CX + dx, CY - 44); for (let k = 1; k <= 14; k++) d += "L" + P(CX + dx + Math.sin(k * .7 + i) * (1 + k * .25), CY - 44 + k * 10); o += '<path d="' + d + '" stroke-width=".4"/>'; }); return o; },
  /* V: one ring that does not close, an end at each side of the gap */
  5: () => { const a0 = -Math.PI / 2 + .35, a1 = Math.PI * 1.5 - .35, r1 = 62, r2 = 52; const arc = rr => "M" + P(CX + Math.cos(a0) * rr, CY + Math.sin(a0) * rr) + "A" + rr + " " + rr + " 0 1 1 " + P(CX + Math.cos(a1) * rr, CY + Math.sin(a1) * rr); return '<path d="' + arc(r1) + '" stroke-width=".8"/><path d="' + arc(r2) + '" stroke-width=".5"/>' + [a0, a1].map(a => circ(CX + Math.cos(a) * 57, CY + Math.sin(a) * 57, 3.2, .7)).join(""); },
  /* VI: a circle holding another against its own edge, the lines of one passing into the other */
  6: () => { let o = circ(CX, CY, 64, .8) + circ(CX + 26, CY + 10, 34, .7); for (let k = -5; k <= 5; k++) o += ln(CX + 26 - 30, CY + 10 + k * 5.5, CX + 26 + 30, CY + 10 + k * 5.5, .3, .8); return o; },
  /* VII: a great sun and a small one, a line of points passing from the first to the second */
  7: () => { let o = sun(CX - 30, CY - 18, 22, 24) + circ(CX + 52, CY + 40, 9, .7); for (let i = 1; i < 8; i++) o += circ(CX - 30 + i * 10.2, CY - 18 + i * 7.3, 1.1 - i * .07, 0, null, INK); return o; },
  /* VIII: two rings, each through the other */
  8: () => circ(CX - 20, CY, 44, .8) + circ(CX + 20, CY, 44, .8) + '<path d="M' + P(CX, CY - 38) + "Q" + P(CX + 10, CY) + " " + P(CX, CY + 38) + "Q" + P(CX - 10, CY) + " " + P(CX, CY - 38) + 'Z" stroke-width=".4"/>',
  /* IX: an empty centre; what stood round it, scattered outward */
  9: r => { let o = circ(CX, CY, 16, .6, .7); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 - Math.PI / 2, d = 30 + r() * 62; o += ln(CX + Math.cos(a) * 18, CY + Math.sin(a) * 18, CX + Math.cos(a) * (d - 6), CY + Math.sin(a) * (d - 6), .3, .6) + '<path d="M' + P(CX + Math.cos(a) * d, CY + Math.sin(a) * d - 3) + "l3 4-3 4-3-4z" + '" stroke-width=".6"/>'; } return o; },
  /* X: the ground surveyed: a graticule laid over the whole */
  10: () => { let o = circ(CX, CY, 80, .8) + ln(CX, CY - 80, CX, CY + 80, .45); for (let k = 1; k <= 3; k++) o += '<ellipse cx="' + CX + '" cy="' + CY + '" rx="' + f(k * 80 / 3.6) + '" ry="80" stroke-width=".45"/>'; for (let k = -3; k <= 3; k++) { const yy = k * 80 / 3.6, hw = Math.sqrt(80 * 80 - yy * yy); o += ln(CX - hw, CY + yy, CX + hw, CY + yy, .45); } return o; },
  /* XI: a small island at the centre, the four ways out of it */
  11: r => { let d = ""; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, rr = 12 + Math.sin(a * 3 + 1) * 3 + (r() - .5) * 2; d += (k ? "L" : "M") + P(CX + Math.cos(a) * rr * 1.3, CY + Math.sin(a) * rr); } let o = '<path d="' + d + 'Z" stroke-width=".8"/>'; [0, 1, 2, 3].forEach(i => { const a = i * Math.PI / 2 - Math.PI / 2; o += ln(CX + Math.cos(a) * 24, CY + Math.sin(a) * 24, CX + Math.cos(a) * 92, CY + Math.sin(a) * 92, .6); const b = a + Math.PI / 4; o += ln(CX + Math.cos(b) * 26, CY + Math.sin(b) * 26, CX + Math.cos(b) * 50, CY + Math.sin(b) * 50, .4, .7); }); return o; },
  /* XII: everything winding inward, and one line that goes the other way */
  12: () => { let d = ""; for (let k = 0; k <= 220; k++) { const a = k * .1, rr = 88 - k * .38; d += (k ? "L" : "M") + P(CX + Math.cos(a) * rr, CY + Math.sin(a) * rr); } return '<path d="' + d + '" stroke-width=".45"/>' + ln(CX, CY, CX + 104, CY - 70, 1) + circ(CX + 104, CY - 70, 2.4, 0, null, INK); }
};
function plate(n, seed, bare) {
  const r = rnd(seed), k = ((n - 1) % 12 + 12) % 12, sa = -Math.PI / 2 + k * Math.PI / 6;
  let o = '<g fill="none" stroke="' + INK + '" stroke-linecap="round" filter="url(#worn)">';
  o += circ(CX, CY, R + 14, .5) + circ(CX, CY, R + 10, .9) + circ(CX, CY, R, .5);
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2, l = i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3.5; o += ln(CX + Math.cos(a) * (R + 10), CY + Math.sin(a) * (R + 10), CX + Math.cos(a) * (R + 10 - l), CY + Math.sin(a) * (R + 10 - l), .4); }
  for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i * Math.PI / 6; o += circ(CX + Math.cos(a) * (R + 22), CY + Math.sin(a) * (R + 22), i === k ? 0 : .9, i === k ? 0 : .5, .7, i === k ? null : INK); }
  o += sun(CX + Math.cos(sa) * (R + 24), CY + Math.sin(sa) * (R + 24), 5.5, 20);
  if (!bare && FIG[k + 1]) o += FIG[k + 1](r);
  return o + "</g>";
}
/* the plate through the panel: drawn large, then brought down to the panel's own dots (a 4x4 ordered screen, black or paper,
   nothing between), shown pixel for pixel. Each card's plate is made once and kept */
const pxCache = new Map();
function pixels(n, seed, cover, done) {
  const key = (cover ? "c" : n) + "|" + seed; if (pxCache.has(key)) { done(pxCache.get(key)); return; }
  const body = cover ? coverPlate() : plate(n, seed), svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 600" width="350" height="600"><rect width="350" height="600" fill="#fff"/>' + body.replace(/ filter="url\(#worn\)"/, "").replace(/stroke-width="([\d.]+)"/g, (m, w) => 'stroke-width="' + Math.max(1.1, +w * 1.9).toFixed(2) + '"') + "</svg>";
  const im = new Image(); im.onload = () => { const S = .5, w = Math.round(350 * S), h = Math.round(600 * S), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const i = (y * w + xx) * 4, l = d.data[i] * .3 + d.data[i + 1] * .59 + d.data[i + 2] * .11, on = l < (B[(y % 4) * 4 + xx % 4] + .5) * 16; d.data[i] = d.data[i + 1] = d.data[i + 2] = on ? 11 : 233; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); const url = c.toDataURL(); pxCache.set(key, url); done(url); };
  im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
const coverPlate = () => '<g fill="none" stroke="' + INK + '" stroke-linecap="round">' + circ(CX, CY, R + 14, .5) + circ(CX, CY, R + 10, .9) + circ(CX, CY, R, .5) + circ(CX, CY, 52, .5) + circ(CX, CY, 3, 0, null, INK) +
  Array.from({ length: 12 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 6; return ln(CX + Math.cos(a) * 56, CY + Math.sin(a) * 56, CX + Math.cos(a) * (R - 4), CY + Math.sin(a) * (R - 4), .4) + sun(CX + Math.cos(a) * (R + 24), CY + Math.sin(a) * (R + 24), 3.2, 12); }).join("") + "</g>";
const paras = t => String(t || "").split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => "<p>" + esc(s) + "</p>").join("");
/* a back: the card's line, then its connections, each a real place to go (opened beside this, never instead of it), in the order
   the story runs. One thing to press: the Irukandji at its foot, which wakes and gives the card's W.I.S.H. in four plain lines */
const IRUK = '<svg viewBox="0 0 40 64" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round"><path class="bell" d="M12 18Q11 6 20 6Q29 6 28 18L28 24L12 24Z" stroke-width="1.6"/>' +
  [14, 18, 22, 26].map((x, k) => '<path class="t t' + k + '" d="M' + x + ' 24C' + (x - 2) + ' 36 ' + (x + 2) + ' 44 ' + (x - 1) + ' 60" stroke-width=".8"/>').join("") + "</g></svg>";
function backOf(c) { if (c && c.bare) return '<img class="px plate" alt="" draggable="false">'; if (!c) return '<div class="read"><p class="n">&nbsp;</p>' + DECK.cover.q.map((q, i) => i ? '<p class="q">' + esc(q) + "</p>" : "<p>" + esc(q) + "</p>").join("") + "</div>";
  const w = c.w || {}, has = ["W", "I", "S", "H"].some(k => w[k]);
  return '<div class="read"><p class="n">' + esc(c.n) + "</p><h2>" + esc(c.h) + '</h2><ol class="web">' + (c.l || []).map(x => '<li><a href="' + esc(x.u) + '" target="_blank" rel="noopener">' + esc(x.t) + (x.d ? "<small>" + esc(x.d) + "</small>" : "") + "</a></li>").join("") + "</ol></div>" +
    (has ? '<div class="wish" hidden>' + ["W", "I", "S", "H"].filter(k => w[k]).map(k => "<b>" + k + "</b><p>" + esc(w[k]) + "</p>").join("") + '<div class="acts"><button data-a="mine">' + esc(say("MAKE YOURS")) + '</button><button class="solid" data-a="print">' + esc(say("PRINT")) + '</button></div></div><button class="iruk" aria-label="W.I.S.H." aria-expanded="false">' + IRUK + "</button>" : ""); }
/* no deck saved yet (admin, WORDS > WILD AXIS): the twelve paintings still stand as cards, numbered only, their backs the engraved plate */
const BARE = ROMAN.slice(1, 13).map(n => ({ n, t: "", bare: 1 }));
const list = () => [null].concat(DECK.cards.length ? DECK.cards : BARE);
/* the figure of eight every painting is built on (two rings, stacked, one over the other): drawn in light over the art, almost not there.
   It comes only when a card has settled face up and is left alone; it breathes, and one soft point of light walks its line, slowly */
/* the line the light walks: two loops on the two rings that meet at the waist, each easing in a little to touch it, so the light passes
   from one into the other already moving the same way (it never turns a corner); a spline through points every few degrees */
const RING = (() => { const P = [], R = 42, d = Math.PI / 180, lobe = (cy, from, step, top) => { for (let k = 0; k < 120; k++) { const a = (from + k * step) * d, w = Math.pow((1 + Math.cos(a - top * d)) / 2, 5), r = R - 7.7 * w; P.push([50 + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  lobe(51.4, 90, 3, 90); lobe(120, 270, -3, 270);
  const n = P.length, q = k => P[(k + n) % n], r = v => v.toFixed(2); let o = "M" + r(P[0][0]) + " " + r(P[0][1]);
  for (let k = 0; k < n; k++) { const p0 = q(k - 1), p1 = q(k), p2 = q(k + 1), p3 = q(k + 2);
    o += "C" + r(p1[0] + (p2[0] - p0[0]) / 6) + " " + r(p1[1] + (p2[1] - p0[1]) / 6) + " " + r(p2[0] - (p3[0] - p1[0]) / 6) + " " + r(p2[1] - (p3[1] - p1[1]) / 6) + " " + r(p2[0]) + " " + r(p2[1]); }
  return o + "Z"; })();
const EIGHT = '<svg class="eight" viewBox="0 0 100 171.4" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="e-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter>' +
  '<radialGradient id="e-pt"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
  '<g class="o" fill="none" stroke="#fff" stroke-width=".7" filter="url(#e-soft)"><path d="' + RING + '"/></g>' +
  [0, .5, 1, 1.5].map((b, k) => '<circle class="pt" r="' + [8, 6, 4.5, 3][k] + '" fill="url(#e-pt)" opacity="' + [.34, .18, .1, .05][k] + '"><animateMotion dur="31.3s" repeatCount="indefinite" calcMode="paced" begin="-' + (1.5 - b) + 's" path="' + RING + '"/></circle>').join("") + '</svg>';
let liveT = 0;
function live() { clearTimeout(liveT); table.querySelectorAll(".card.live").forEach(c => { c.classList.remove("live"); const e = c.querySelector(".eight"); if (e && e.pauseAnimations) e.pauseAnimations(); });
  liveT = setTimeout(() => { const c = table.querySelector('.card[data-i="' + at + '"]'); if (!c || c.classList.contains("turned") || !c.querySelector(".face.art")) return; c.classList.add("live"); const e = c.querySelector(".eight"); if (e && e.unpauseAnimations) e.unpauseAnimations(); }, 1600); }
function draw() {
  const L = list(); table.innerHTML = L.map((c, i) => '<div class="card" data-i="' + i + '" role="group" aria-roledescription="card" aria-label="' + esc(c ? c.n + " " + c.t : "The Wild Axis") + '"><div class="in"><div class="face"><canvas class="px" aria-hidden="true"></canvas>' + EIGHT + '<p class="num">' + (c ? esc(c.n) : "") + '</p><p class="ttl">' + esc(c ? c.t : "The Wild Axis") + '</p></div><div class="back"></div></div></div>').join("");
  at = Math.min(at, L.length - 1); place();
}
function paint(card) { if (card.dataset.p) return; card.dataset.p = 1; const i = +card.dataset.i, c = list()[i], cv = card.querySelector(".px");
  /* the painting, drawn (never an image to keep), filling the card; the engraved plate stands in while it comes, or if it cannot */
  const put = im => { const b = card.querySelector(".face").getBoundingClientRect(), k = Math.min(3, window.devicePixelRatio || 1), w = Math.round((b.width || 350) * k), h = Math.round((b.height || 600) * k); cv.width = w; cv.height = h;
    const g = cv.getContext("2d"), s = Math.max(w / im.width, h / im.height); g.imageSmoothingQuality = "high"; g.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s);
    if (!cv.style.imageRendering) [[0, .26, 0], [.62, 1, 1]].forEach(([a, b, dn]) => { const gr = g.createLinearGradient(0, h * a, 0, h * b); gr.addColorStop(dn ? 0 : 1, "rgba(0,0,0,0)"); gr.addColorStop(dn ? 1 : 0, "rgba(0,0,0,.5)"); g.fillStyle = gr; g.fillRect(0, h * a, w, h * (b - a)); }); };
  loadImg(ART(c)).then(im => { if (im) { put(im); card.querySelector(".face").classList.add("art"); if (+card.dataset.i === at) live(); } else pixels(c ? ROMAN.indexOf(c.n) || i : 0, i + 11, !c, u => loadImg(u).then(p => { if (p) { cv.style.imageRendering = "pixelated"; put(p); } })); }); }
/* the panel's refresh: brief, faint, and never quite the same twice (a real screen does not repaint on a beat); now and then it does not show at all */
const flash = (el, sure) => { if (!el || (!sure && Math.random() < .35)) return; el.style.setProperty("--fd", (120 + Math.random() * 140 | 0) + "ms"); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); };
function fill(card) { const b = card.querySelector(".back"); if (!b.dataset.f) { const i = +card.dataset.i, c = list()[i]; b.innerHTML = backOf(c); b.dataset.f = 1; const pl = b.querySelector(".plate"); if (pl) pixels(figOf(c, i), seedOf(i), false, u => { pl.src = u; }); } }
/* where each card lies: the one in the light, its neighbours set back a little to each side, the rest gone */
function place() {
  table.querySelectorAll(".card").forEach(c => { const d = +c.dataset.i - at, a = Math.abs(d);
    c.style.transform = d === 0 ? "" : "translateX(" + (d * 78) + "%) translateZ(" + (-160 * Math.min(a, 2)) + "px) rotateY(" + (d < 0 ? 18 : -18) + "deg) rotateZ(" + (d * 1.5) + "deg)";
    c.style.opacity = a > 2 ? 0 : a ? .42 : 1; c.style.filter = a ? "brightness(.62) saturate(.8)" : ""; c.style.zIndex = 50 - a; c.style.pointerEvents = a > 1 ? "none" : ""; c.setAttribute("aria-hidden", a ? "true" : "false");
    if (a <= 2) paint(c); if (a) { c.classList.remove("turned"); const wv = c.querySelector(".wish"); if (wv) { wv.hidden = true; const ik = c.querySelector(".iruk"); ik.classList.remove("woke"); ik.setAttribute("aria-expanded", "false"); } } });
  const cur = table.querySelector('.card[data-i="' + at + '"] .face'); if (cur && place.done) flash(cur); place.done = true;
  live(); count.textContent = at ? list()[at].n : ""; const h = at ? "#" + list()[at].n : ""; if (!WANT && location.hash !== h) history.replaceState(null, "", location.pathname + h);
}
const go = n => { const L = list(); if (n < 0 || n >= L.length || n === at) return; at = n; place(); };
function turn(card) { fill(card); card.classList.toggle("turned"); live(); setTimeout(() => flash(card.querySelector(card.classList.contains("turned") ? ".back" : ".face")), 320); if (navigator.vibrate) navigator.vibrate(6); }
/* touch: a drag across goes to the next; a tap (no drag) turns; the marks on a back open its next layer */
let sx = null, sy = 0, moved = false;
table.addEventListener("pointerdown", e => { live(); sx = e.clientX; sy = e.clientY; moved = false; });
table.addEventListener("pointermove", e => { if (sx == null) return; const dx = e.clientX - sx; if (Math.abs(dx) > 8) moved = true;
  const c = e.target.closest(".card"); if (c && +c.dataset.i === at && e.pointerType === "mouse") { const b = c.getBoundingClientRect(); c.style.setProperty("--sx", ((e.clientX - b.left) / b.width * 100) + "%"); c.style.setProperty("--sy", ((e.clientY - b.top) / b.height * 100) + "%"); } });
table.addEventListener("pointerup", e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { go(at + (dx < 0 ? 1 : -1)); return; }
  if (moved || Math.abs(dy) > 8) return;
  if (e.target.closest("a")) return;
  const ac = e.target.closest("[data-a]"); if (ac) { const ci = +ac.closest(".card").dataset.i; if (ac.dataset.a === "mine") mine(ci); else sheet(ci); return; }
  const ik = e.target.closest(".iruk"); if (ik) { const bk = ik.closest(".back"), wv = bk.querySelector(".wish"), on = wv.hidden; wv.hidden = !on; ik.setAttribute("aria-expanded", on); ik.classList.toggle("woke", on); if (on) flash(wv); if (navigator.vibrate) navigator.vibrate(on ? [4, 40, 4] : 4); return; }
  const c = e.target.closest(".card"); if (!c) return; const i = +c.dataset.i; if (i !== at) { go(i); return; } turn(c); });
["contextmenu", "dragstart"].forEach(ev => document.addEventListener(ev, e => { if (e.target.closest(".card, .sheet")) e.preventDefault(); }));
table.addEventListener("pointercancel", () => { sx = null; });
document.addEventListener("keydown", e => { if (e.key === "ArrowRight") go(at + 1); else if (e.key === "ArrowLeft") go(at - 1); else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const c = table.querySelector('.card[data-i="' + at + '"]'); if (c) turn(c); } });
/* the words on the few marks here are the site's own (admin, WORDS > EVERY LINE) */
let SAY = {}; const say = t => SAY[t] || t;
fetch("/api/settings", { cache: "no-store" }).then(r => r.ok ? r.json() : {}).then(j => { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } }).catch(() => {});
const T = window.THERMAL, seedOf = i => i + 11, figOf = (c, i) => ROMAN.indexOf(c.n) || i;
/* MAKE YOURS: a fresh board, the card's intention on its head and its plate beside it, the four lines of a W.I.S.H. waiting to be written */
function mine(i) { const c = list()[i]; if (!c) return; keep.set("da.rb.wish", { f: c.f || c.h || c.t, n: c.t, img: ART(c) }); location.href = "/research?wish=1"; }
/* the print: one long slip, no words but the card's W.I.S.H. and nothing numbered. An eclipse engraved over a field of dots, a black horizon
   that turns everything it crosses; the four lines over their own giant letters, one inked, one gridded; the card's connections as codes a
   phone can follow, strung in the story's order by the Irukandji's thread, which runs the length of the paper; a strip of bars; the bell */
const svgImg = (body, vb, w, h) => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null);
  im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + w + '" height="' + h + '">' + body + "</svg>"); });
const thick = (svg, k) => svg.replace(/ filter="url\(#worn\)"/g, "").replace(/stroke-width="([\d.]+)"/g, (m, n) => 'stroke-width="' + Math.max(1.1, +n * k).toFixed(2) + '"').replace(/opacity="[\d.]+"/g, "");
function wrap(x, s, w) { const out = []; let cur = ""; String(s).split(/\s+/).forEach(wd => { const t = cur ? cur + " " + wd : wd; if (x.measureText(t).width > w && cur) { out.push(cur); cur = wd; } else cur = t; }); if (cur) out.push(cur); return out; }
const ART = c => "/wild/" + (c ? String(c.n).toLowerCase() : "cover") + ".webp";
const loadImg = u => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = u; });
async function slip(i, Q) {
  const c = list()[i], W = 512, H = 6000, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d"), r = rnd(seedOf(i) * 7);
  x.fillStyle = "#000"; x.strokeStyle = "#000";
  if (document.fonts && document.fonts.load) await Promise.all(["italic 400 200px Pf", "400 22px Pop", "500 20px Plex"].map(f => document.fonts.load(f).catch(() => {})));
  /* the hero: the card's painting in the printer's greys, an instrument's rings cut through it and a horizon that turns what it crosses */
  const art = await loadImg(ART(c)), ph = art && T ? T.photo(art, W, Q, 1100) : null, hh = ph ? ph.height : 0;
  const ov = document.createElement("canvas"); ov.width = W; ov.height = Math.max(1, hh); const ox = ov.getContext("2d");
  if (hh) { const rg = await svgImg(thick(plate(figOf(c, i), seedOf(i), true), 3.2), (CX - 170) + " " + (CY - 170) + " 340 340", W, W); if (rg) ox.drawImage(rg, 0, hh * .4 - W / 2, W, W);
    ox.fillStyle = "#000"; const hy = Math.round(hh * (.6 + r() * .08)); ox.fillRect(0, hy, W, 54); ox.fillRect(0, hy + 66, W, 5); }
  /* out of the picture: a field of dots thinning to paper, then the rule */
  for (let yy = hh + 4; yy < hh + 84; yy += 8) for (let xx = 4 + ((yy - hh) / 8 % 2) * 4; xx < W; xx += 8) { const rr = 3.6 * (1 - (yy - hh) / 84); if (rr > .7) { x.beginPath(); x.arc(xx, yy, rr, 0, 7); x.fill(); } }
  const hs = hh + 92; x.fillRect(0, hs, W, 10); let y = hs + 34; const nodes = [[W / 2, hs + 10]];
  /* the W.I.S.H. */
  const w = c.w || {}; ["W", "I", "S", "H"].filter(q => w[q]).forEach((q, n) => { const dark = n % 2 === 0, M = 28, tw = W - 2 * M - 150; x.font = "400 23px Pop"; const lines = wrap(x, w[q], tw), bh = Math.max(190, lines.length * 33 + 56);
    if (dark) { x.fillRect(0, y, W, bh); } else { for (let gy = y + 6; gy < y + bh; gy += 12) for (let gx = 6; gx < W; gx += 12) x.fillRect(gx, gy, 1.4, 1.4); }
    x.save(); x.font = "italic 400 250px Pf"; x.lineWidth = 2.5; x.strokeStyle = dark ? "#fff" : "#000"; x.textBaseline = "alphabetic"; const gw = x.measureText(q).width; x.strokeText(q, W - gw * .78, y + bh - 14); x.restore();
    x.fillStyle = dark ? "#fff" : "#000"; x.font = "400 23px Pop"; x.textBaseline = "top"; if (!dark) { x.fillStyle = "#fff"; lines.forEach((l, m) => x.fillRect(M - 6, y + 28 + m * 33 - 3, x.measureText(l).width + 12, 31)); x.fillStyle = "#000"; }
    lines.forEach((l, m) => x.fillText(l, M, y + 28 + m * 33)); x.fillStyle = "#000"; nodes.push([14, y + bh / 2]); y += bh + 18; });
  /* the connections, as codes, strung in order */
  const L = (c.l || []).slice(0, 9), qs = 148, gap = (W - 3 * qs) / 4, cells = L.map((_, m) => [gap + (m % 3) * (qs + gap), y + 20 + Math.floor(m / 3) * (qs + 78)]);
  if (L.length) { x.save(); x.lineWidth = 3; x.lineJoin = "round"; x.beginPath(); cells.forEach(([cx, cy], m) => { const px = cx + qs / 2, py = cy + qs / 2; if (m) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); x.restore();
    L.forEach((ln0, m) => { const [cx, cy] = cells[m], q = window.qrcode && window.qrcode(0, "M"); x.fillStyle = "#fff"; x.fillRect(cx - 8, cy - 8, qs + 16, qs + 16 + 62); x.fillStyle = "#000"; x.fillRect(cx - 8, cy - 8, 10, 10);
      x.fillStyle = "#000"; x.textBaseline = "top"; x.textAlign = "center"; [[ln0.t, "600 13px Plex"], [ln0.d, "500 12px Plex"]].reduce((yy, [tx, f]) => { if (!tx) return yy; x.font = f; wrap(x, tx, qs + 14).slice(0, 2).forEach(l => { x.fillText(l, cx + qs / 2, yy); yy += 15; }); return yy + 2; }, cy + qs + 12); x.textAlign = "left";
      if (q) { try { q.addData(ln0.u); q.make(); const nn = q.getModuleCount(), u = Math.floor(qs / nn), o = (qs - u * nn) / 2; for (let a = 0; a < nn; a++) for (let b = 0; b < nn; b++) if (q.isDark(a, b)) x.fillRect(cx + o + b * u, cy + o + a * u, u, u); } catch (e) { /* a link too long for a code */ } } });
    nodes.push([14, y + 20]); y = cells[cells.length - 1][1] + qs + 84; }
  /* bars: the card's own, as a receipt's */
  let bx = 0; while (bx < W) { const bw = 1 + Math.floor(r() * 6); if (r() > .42) x.fillRect(bx, y, bw, 56); bx += bw + 1 + Math.floor(r() * 3); } y += 74;
  /* the bell, white on a black square, its threads falling off the end of the paper */
  const bs = 150; x.fillRect((W - bs) / 2, y, bs, bs); const bell = await svgImg(IRUK.replace(/currentColor/g, "#fff").replace('stroke-width="1.6"', 'stroke-width="2.6"').replace(/stroke-width="\.8"/g, 'stroke-width="1.6"').replace('<svg viewBox="0 0 40 64" aria-hidden="true">', "").replace("</svg>", ""), "0 0 40 64", 80, 128); if (bell) x.drawImage(bell, W / 2 - 40, y + 14, 80, 128); nodes.push([W / 2, y]); y += bs + 30;
  /* the thread: down the left, from the eclipse to the bell */
  x.save(); x.globalCompositeOperation = "difference"; x.strokeStyle = "#fff"; x.lineWidth = 3; x.lineCap = "round"; x.beginPath(); x.moveTo(W / 2, hs + 10); for (let t = hs + 12; t < y - bs - 30; t += 4) x.lineTo(6 + Math.sin(t / 47) * 3 + (t < hs + 30 ? (W / 2 - 6) * (1 - (t - hs - 10) / 20) : 0), t); x.lineTo(W / 2 - bs / 2, y - bs - 30 + 4); x.stroke(); x.restore();
  const len = Math.ceil(y / 8) * 8, out = document.createElement("canvas"); out.width = W; out.height = len; const o = out.getContext("2d"); o.fillStyle = "#fff"; o.fillRect(0, 0, W, len); if (ph) o.drawImage(ph, 0, 0);
  const d = o.getImageData(0, 0, W, len), ink = x.getImageData(0, 0, W, len).data, cut = ov.getContext("2d").getImageData(0, 0, W, ov.height).data, n0 = W * ov.height;
  for (let l = 0, p = 0; l < W * len; l++, p += 4) { let v = d.data[p] * .299 + d.data[p + 1] * .587 + d.data[p + 2] * .114;
    if (ink[p + 3] > 110) v = ink[p] * .299 + ink[p + 1] * .587 + ink[p + 2] * .114 < 150 ? 0 : 255; else if (l < n0 && cut[p + 3] > 110) v = 255 - v;
    d.data[p] = d.data[p + 1] = d.data[p + 2] = v; d.data[p + 3] = 255; }
  o.putImageData(d, 0, 0); out.grey = !!(ph && ph.how === "grey"); out.Q = Q;
  return out; }
let SH = null;
function sheet(i) { const s = $("sheet"); SH = null; $("shsay").textContent = "· · ·"; $("shp").textContent = say("PRINT"); $("shp").disabled = true; s.hidden = false;
  (T ? T.houseQ() : Promise.resolve(null)).then(Q => slip(i, Q)).then(cv => { SH = cv; const v = $("shc"); v.width = cv.width; v.height = cv.height; v.getContext("2d").drawImage(cv, 0, 0); $("shsay").textContent = ""; $("shp").disabled = !T; }); }
$("shx").addEventListener("click", () => { $("sheet").hidden = true; });
$("shp").addEventListener("click", () => { if (!SH || !T) return; const out = $("shsay"), b0 = $("shp"); if (b0.dataset.ask !== "1") { b0.dataset.ask = "1"; b0.textContent = say("SEND"); out.textContent = say("SEND TO PRINTER?"); return; }
  b0.dataset.ask = ""; b0.disabled = true; out.textContent = "· · ·";
  Promise.resolve().then(() => { const code = "DA-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 32]).join("");
    const body = { kind: "record", code, body: JSON.stringify({ type: "wild", n: list()[at] && list()[at].n }), lat: -37.8136, lng: 144.9631, dest: keep.get("da.to", "novelglobal") || "novelglobal", escpos: T.raster(SH, Object.assign(T.opts(SH.Q || {}), { grey: !!SH.grey })), thumb: T.thumb(SH), from: "wild", stage: "wild" };
    return fetch("/api/stories", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); })
  .then(r => { out.textContent = say(r.ok ? "SENT" : "NOT SENT"); if (r.ok) setTimeout(() => { $("sheet").hidden = true; b0.textContent = say("PRINT"); b0.disabled = false; }, 1400); else { b0.disabled = false; b0.textContent = say("PRINT"); } }, () => { out.textContent = say("OFFLINE"); b0.disabled = false; b0.textContent = say("PRINT"); }); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) $("sheet").hidden = true; });
function use(j) { if (!j || !Array.isArray(j.cards)) return false; DECK = { cover: { q: (j.cover && j.cover.q) || [] }, cards: j.cards }; const k = DECK.cards.findIndex(c => c.n === WANT); if (k >= 0) { at = k + 1; WANT = ""; } draw(); return true; }
use(keep.get("da.wild.v1", null)) || (() => { const k = BARE.findIndex(c => c.n === WANT); if (k >= 0) at = k + 1; draw(); })();
fetch("/api/wild", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (j && j.cards && j.cards.length) { keep.set("da.wild.v1", j); use(j); } }).catch(() => {});
})();
