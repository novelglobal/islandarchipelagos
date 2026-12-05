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
let DECK = { cover: { q: [] }, cards: [] }, at = 0;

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
function plate(n, seed) {
  const r = rnd(seed), k = ((n - 1) % 12 + 12) % 12, sa = -Math.PI / 2 + k * Math.PI / 6;
  let o = '<g fill="none" stroke="' + INK + '" stroke-linecap="round" filter="url(#worn)">';
  o += circ(CX, CY, R + 14, .5) + circ(CX, CY, R + 10, .9) + circ(CX, CY, R, .5);
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2, l = i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3.5; o += ln(CX + Math.cos(a) * (R + 10), CY + Math.sin(a) * (R + 10), CX + Math.cos(a) * (R + 10 - l), CY + Math.sin(a) * (R + 10 - l), .4); }
  for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i * Math.PI / 6; o += circ(CX + Math.cos(a) * (R + 22), CY + Math.sin(a) * (R + 22), i === k ? 0 : .9, i === k ? 0 : .5, .7, i === k ? null : INK); }
  o += sun(CX + Math.cos(sa) * (R + 24), CY + Math.sin(sa) * (R + 24), 5.5, 20);
  if (FIG[k + 1]) o += FIG[k + 1](r);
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
/* a back's layers: the story (in each of its versions, chosen by the small marks under it), then its intention and its W.I.S.H. */
const WK = [["W", "What we know"], ["I", "It would be great"], ["S", "So let’s create"], ["H", "Here’s how it works"]];
function layers(c, card) { if (!c) return [{ h: DECK.cover.q.map((q, i) => i ? '<p class="q">' + esc(q) + "</p>" : "<p>" + esc(q) + "</p>").join("") }];
  const v = c.v || [], k = Math.min(+(card && card.dataset.ver || 0), Math.max(0, v.length - 1));
  const L = [{ h: '<img class="mini" alt="" src="' + (pxCache.get(ROMAN.indexOf(c.n) + "|" + (+card.dataset.i + 11)) || "") + '"><p class="n">' + esc(c.n) + "</p><h2>" + esc(c.h) + "</h2>" + (v.length > 1 ? '<div class="vs">' + v.map((_, j) => '<button data-v="' + j + '" aria-pressed="' + (j === k) + '">' + ROMAN[j + 1] + "</button>").join("") + "</div>" : "") + '<div class="vt">' + paras(v[k]) + "</div>" }];
  const w = c.w || {}; if (c.i || Object.keys(w).length) L.push({ h: (c.i ? '<p class="i">' + esc(c.i) + "</p>" : "") + '<div class="wish">' + WK.filter(([K]) => w[K]).map(([K, t]) => '<b title="' + esc(t) + '">' + K + "</b><div>" + paras(w[K]) + "</div>").join("") + "</div>" });
  return L; }
const list = () => [null].concat(DECK.cards);
function draw() {
  const L = list(); table.innerHTML = L.map((c, i) => '<div class="card" data-i="' + i + '" role="group" aria-roledescription="card" aria-label="' + esc(c ? c.n + " " + c.t : "The Wild Axis") + '"><div class="in"><div class="face"><img class="px" alt="" draggable="false"><p class="num">' + (c ? esc(c.n) : "") + '</p><p class="ttl">' + esc(c ? c.t : "The Wild Axis") + '</p></div><div class="back"><div class="read"></div><button class="more" aria-label="More"></button></div></div></div>').join("");
  at = Math.min(at, L.length - 1); place();
}
function paint(card) { if (card.dataset.p) return; card.dataset.p = 1; const i = +card.dataset.i, c = list()[i], img = card.querySelector(".px"); pixels(c ? ROMAN.indexOf(c.n) || i : 0, i + 11, !c, u => { img.src = u; }); }
const flash = el => { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); };
function fill(card) { const i = +card.dataset.i, L = layers(list()[i], card), n = +(card.dataset.open || 1), rd = card.querySelector(".read");
  rd.innerHTML = L.slice(0, n).map(l => "<section>" + l.h + "</section>").join(""); card.querySelector(".more").innerHTML = L.length > 1 ? L.map((_, k) => "<i" + (k < n ? ' class="on"' : "") + "></i>").join("") : ""; }
/* where each card lies: the one in the light, its neighbours set back a little to each side, the rest gone */
function place() {
  table.querySelectorAll(".card").forEach(c => { const d = +c.dataset.i - at, a = Math.abs(d);
    c.style.transform = d === 0 ? "" : "translateX(" + (d * 78) + "%) translateZ(" + (-160 * Math.min(a, 2)) + "px) rotateY(" + (d < 0 ? 18 : -18) + "deg) rotateZ(" + (d * 1.5) + "deg)";
    c.style.opacity = a > 2 ? 0 : a ? .42 : 1; c.style.filter = a ? "brightness(.62) saturate(.8)" : ""; c.style.zIndex = 50 - a; c.style.pointerEvents = a > 1 ? "none" : ""; c.setAttribute("aria-hidden", a ? "true" : "false");
    if (a <= 2) paint(c); if (a) { c.classList.remove("turned"); c.dataset.open = 1; } });
  const cur = table.querySelector('.card[data-i="' + at + '"] .face'); if (cur && place.done) flash(cur); place.done = true;
  count.textContent = at ? list()[at].n : ""; const h = at ? "#" + list()[at].n : ""; if (location.hash !== h) history.replaceState(null, "", location.pathname + h);
}
const go = n => { const L = list(); if (n < 0 || n >= L.length || n === at) return; at = n; place(); };
function turn(card) { card.classList.toggle("turned"); setTimeout(() => flash(card.querySelector(card.classList.contains("turned") ? ".back" : ".face")), 320); if (card.classList.contains("turned")) { card.dataset.open = card.dataset.open || 1; fill(card); } if (navigator.vibrate) navigator.vibrate(6); }
/* touch: a drag across goes to the next; a tap (no drag) turns; the marks on a back open its next layer */
let sx = null, sy = 0, moved = false;
table.addEventListener("pointerdown", e => { sx = e.clientX; sy = e.clientY; moved = false; });
table.addEventListener("pointermove", e => { if (sx == null) return; const dx = e.clientX - sx; if (Math.abs(dx) > 8) moved = true;
  const c = e.target.closest(".card"); if (c && +c.dataset.i === at && e.pointerType === "mouse") { const b = c.getBoundingClientRect(); c.style.setProperty("--sx", ((e.clientX - b.left) / b.width * 100) + "%"); c.style.setProperty("--sy", ((e.clientY - b.top) / b.height * 100) + "%"); } });
table.addEventListener("pointerup", e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { go(at + (dx < 0 ? 1 : -1)); return; }
  if (moved || Math.abs(dy) > 8) return;
  const vb = e.target.closest("[data-v]"); if (vb) { const c = vb.closest(".card"); c.dataset.ver = vb.dataset.v; fill(c); flash(c.querySelector(".vt") || c); return; }
  const m = e.target.closest(".more"); if (m) { const c = m.closest(".card"), L = layers(list()[+c.dataset.i], c), n = +(c.dataset.open || 1); c.dataset.open = n >= L.length ? 1 : n + 1; fill(c); const rd = c.querySelector(".read"); if (n < L.length) setTimeout(() => { const s = rd.lastElementChild; if (s) rd.scrollTo({ top: s.offsetTop - 8, behavior: "smooth" }); }, 30); else rd.scrollTop = 0; return; }
  const c = e.target.closest(".card"); if (!c) return; const i = +c.dataset.i; if (i !== at) { go(i); return; } turn(c); });
table.addEventListener("pointercancel", () => { sx = null; });
document.addEventListener("keydown", e => { if (e.key === "ArrowRight") go(at + 1); else if (e.key === "ArrowLeft") go(at - 1); else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const c = table.querySelector('.card[data-i="' + at + '"]'); if (c) turn(c); } });
function use(j) { if (!j || !Array.isArray(j.cards)) return false; DECK = { cover: { q: (j.cover && j.cover.q) || [] }, cards: j.cards }; const h = decodeURIComponent(location.hash.slice(1)); const k = DECK.cards.findIndex(c => c.n === h); if (k >= 0) at = k + 1; draw(); return true; }
use(keep.get("da.wild.v1", null)) || draw();
fetch("/api/wild", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (j && j.cards && j.cards.length) { keep.set("da.wild.v1", j); use(j); } }).catch(() => {});
})();
