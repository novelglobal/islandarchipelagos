/* COURSES (/courses): the course cards. Each course a plate and its weeks; a card opens into a board: the plate (opens the slides), the
   week's question (a tap opens what is behind it), PRINT (the week's paper, made in a template), the weeks at the foot. The weeks are kept
   in admin (WORDS > COURSES), never here; this phone keeps the last it had, so the cards open offline */
(function () {
'use strict';
const T = window.THERMAL, LOOK = { sis: ["--s1","--s2","--s3"], fai: ["--f1","--f2","--f3"] };
let COURSES = {}, SAY = {}, Q = null, OPEN = false;
const DECK = id => "https://docs.google.com/presentation/d/" + id + "/edit";
const STAGES = [["a",3],["b",3],["c",4],["d",2]];
const say = t => SAY[t] || t;
const keep = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } } };
const use = l => { COURSES = {}; (Array.isArray(l) ? l : []).forEach(c => { if (c && c.id && Array.isArray(c.weeks) && c.weeks.length) COURSES[c.id] = Object.assign({}, c, { look: c.look === "fai" ? "fai" : "sis", c: LOOK[c.look === "fai" ? "fai" : "sis"] }); }); };
function load() {
  use(keep.get("da.courses.v1", [])); drawGrid(); route();
  fetch("/api/settings", { cache: "no-store" }).then(r => r.ok ? r.json() : {}).then(j => { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } let o = null; try { o = j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } OPEN = j.coursesOpen === "1"; PQ = o; Q = T ? T.settle(o, null) : null; if (!board.hidden) renderWeek(); }).catch(() => {});
  fetch("/api/courses", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (!j || !Array.isArray(j.courses)) return; keep.set("da.courses.v1", j.courses); const was = board.hidden ? null : [state.c, state.w]; use(j.courses); drawGrid(); if (was && COURSES[was[0]]) { state.w = Math.min(was[1], COURSES[was[0]].weeks.length); renderWeek(); } else route(); }).catch(() => {});
}
/* each week can hold its own small game later: window.NGCOURSE.games["sis-3"] = (el, week, course) => { … }. None yet */
const NG = window.NGCOURSE = window.NGCOURSE || { games: {} };
function game(c, wk) { const el = document.getElementById("game"); if (!el) return; el.innerHTML = ""; const g = NG.games && NG.games[c.id + "-" + wk]; if (typeof g === "function") try { g(el, c.weeks[wk - 1], c); } catch (e) { el.innerHTML = ""; } }
/*PLATE*/
const esc = s => String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
const $ = id => document.getElementById(id);
const grid = $("grid"), board = $("board"), home = $("home");
const state = { c: null, w: 1, step: -1 };
/* each week's print as a template: the week's slip lines, its [brackets] made into fields, asked one at a time with what came before shown
   above each, then your own words, your photos, and what to include. The paper beside it in colour, as the screen shows it; held, as it
   will print (photos in the printer's sixteen greys, words and lines solid). A check before it goes; after it goes, cleared and ready */
let PQ = null;
const MK = { f: [], rows: [], v: {}, img: {}, pics: [], on: { words: true, qr: true, meta: false }, tone: "normal", size: 1, step: 0, ask: false, hist: [], where: "", asPrint: false, dev: 0 };
/* the marks a student has carried away: each week printed leaves its mark to use again, on any later paper. Nothing says so; the row of
   them simply grows. The owner (signed in to admin on this phone) has them all */
const got = () => { const c = state.c, g = keep.get("da.crs.got", {}), mine = Array.isArray(g[c]) ? g[c] : []; let own = OPEN; try { own = own || !!sessionStorage.getItem("da.admin"); } catch (e) { /* no session store */ } own = own || /^[A-Za-z0-9_-]{16,64}$/.test(keep.get("da.hm.key", ""));
  const all = own ? COURSES[c].weeks.map((_, i) => i + 1) : mine.concat([state.w]); return [...new Set(all)].filter(n => n >= 1 && n <= COURSES[c].weeks.length).sort((a, b) => a - b); };
const markImg = new Map();
function markOf(wk) { const k = state.c + wk; if (markImg.has(k)) return markImg.get(k); const im = new Image(); im.onload = redraw; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(mark(COURSES[state.c], wk)); markImg.set(k, im); return im; }
const SIZES = [17, 21, 26], WISH = { W: "What we know", I: "It would be great if", S: "So let's create", H: "Here's how it works" };
const kindOf = tk => { const t = tk.toLowerCase();
  if (/^qr\b/.test(t)) return { k: "qr" };
  if (/^(photos?\b|screenshot|shots? \d|six shots|two photos|the one frame|frame\b|barcode|week \d|today)/.test(t)) return { k: "img" };
  if (/blank|by hand|drawn|handwriting/.test(t)) { const m = /(\d+) cm/.exec(t); return { k: "blank", h: m ? Math.min(4800, +m[1] * 80) : 200 }; }
  return { k: "txt", up: /upside down/.test(t), inv: /white on black/.test(t), big: /largest/.test(t), small: /smallest/.test(t), side: /sideways/.test(t), cross: /crossed out/.test(t), multi: /smallest|sideways|rest of|everything/.test(t) }; };
/* a field's name as the student sees it: the owner's words, without the notes for the printer (greys, type, turned) */
const clean = t => t.replace(/,?\s*(\d+ greys|largest type|smallest type|white on black|upside down|printed sideways|full width|keep mode|unsigned|\d+ characters at most|crossed out)\b/gi, "").replace(/\s*,\s*$/, "").trim();
const hhmm = d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
const TIME = /\b([01]\d|2[0-3]):([0-5]\d)\b/g;
function parse(lines, c, wk) {
  const L = []; let buf = null;
  lines.forEach(l => { l = String(l || ""); if (buf != null) { buf += " " + l.trim(); if (l.includes("]")) { L.push(buf); buf = null; } return; } if ((l.match(/\[/g) || []).length > (l.match(/\]/g) || []).length) { buf = l; return; } L.push(l); });
  if (buf != null) L.push(buf + "]");
  let t0 = null; const now = new Date();
  const shift = s => s.replace(TIME, (m, h, mi) => { const v = +h * 60 + +mi; if (t0 == null) t0 = v; return hhmm(new Date(now.getTime() + (v - t0) * 60000)); });
  const f = [], rows = [];
  L.forEach(line => { const parts = []; let last = 0, m; const re = /\[([^\]]*)\]/g, deco = line.replace(/\[[^\]]*\]/g, "");
    while ((m = re.exec(line))) { if (m.index > last) parts.push({ s: shift(line.slice(last, m.index)) });
      const before = line.slice(0, m.index).replace(/\[[^\]]*\]/g, "").replace(/[^A-Za-z0-9?' ]/g, " ").trim().split(/\s{2,}/).pop() || "", cl = clean(m[1].split("|")[0]);
      const bits = m[1].split("|"), tk0 = bits[0].trim(), hint = (bits[1] || "").trim(); const fd = Object.assign({ id: "f" + f.length, tk: tk0, hint, len: Math.min(m[0].length, tk0.length + 2), pre0: before }, kindOf(tk0));
      fd.lab = WISH[before] && /line/.test(cl) ? WISH[before] : [before.length <= 14 ? before : "", cl].filter(Boolean).join(" · ") || tk0;
      if (fd.k === "txt" && /^date$/i.test(fd.tk)) fd.pre = now.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
      if (fd.k === "txt" && /^time$/i.test(fd.tk)) fd.pre = hhmm(now);
      if (fd.k === "qr") { fd.pre = location.origin + "/courses#" + c.id + "-" + wk; fd.auto = /^qr(,\s*key\b.*)?$/i.test(fd.tk); }
      f.push(fd); parts.push({ f: fd }); last = m.index + m[0].length; }
    if (last < line.length) parts.push({ s: shift(line.slice(last)) });
    if (!parts.length) parts.push({ s: "" });
    rows.push({ parts, deco, time: TIME.test(deco) }); TIME.lastIndex = 0; });
  /* the guide: a chain of whys shows the answer before it; an opposite shows its assumption; what they heard shows what you said */
  f.forEach((fd, i) => { const p = f[i - 1];
    if (/^why$/i.test(fd.pre0) && fd.k === "txt" && /^your line$/i.test(fd.tk)) { fd.lab = say("WHY?"); fd.ctx = p && p.k === "txt" ? p.id : null; fd.ctxQ = !fd.ctx; }
    if ((/^(their answer|a real example)/i.test(fd.tk) || (/^why$/i.test(fd.pre0) && !/^your line$/i.test(fd.tk))) && p) fd.ctx = p.id;
    const op = /^opposite (\d)/i.exec(fd.tk); if (op) { const a = f.find(g => new RegExp("^assumption " + op[1], "i").test(g.tk)); if (a) fd.ctx = a.id; }
    if (/their memory/i.test(fd.tk)) { const r = rows.find(rw => rw.parts.some(pp => pp.f === fd)), mine = r && r.parts.find(pp => pp.f && pp.f !== fd); if (mine) fd.ctx = mine.f.id; } });
  return { f, rows };
}
/* a line made to fit the paper: long runs of space and of rule give way first, so the right-hand side stays on the right */
function fitLine(s, cols) {
  let g = 0; while (s.length > cols && g++ < 400) { const runs = [...s.matchAll(/( {3,}|([─═_▓█░▒\-]) ?(?:\2 ?){3,})/g)]; if (!runs.length) break; const r = runs.sort((a, b) => b[0].length - a[0].length)[0]; s = s.slice(0, r.index) + r[0].slice(0, -1) + s.slice(r.index + r[0].length); }
  return s;
}
const photoCache = new Map();
/* a photo at a width: in colour for the screen; for the printer, laid exactly as the site lays every photograph (its one hero setting) */
function pic(im, Wd, Qt, print) { const key = (im.src || "") + "|" + Wd + "|" + (print ? MK.tone : "c"); if (photoCache.has(key)) return photoCache.get(key);
  const c = print ? T.photo(im, Wd, Qt, 900) : T.fit(im, Wd, 900); if (print) c.grey = c.how === "grey"; photoCache.set(key, c); return c; }
const val = fd => { const v = MK.v[fd.id]; return v != null && String(v).trim() ? String(v) : ""; };
function compose(print) {
  const c = COURSES[state.c], Wd = 512, M = 16, H = 14000, Qt = T.settle(Object.assign({}, PQ || {}, { tone: MK.tone }), null), on = MK.on;
  const ph = document.createElement("canvas"), ink = document.createElement("canvas"); ph.width = ink.width = Wd; ph.height = ink.height = H;
  const px = ph.getContext("2d"), ix = ink.getContext("2d"); px.fillStyle = "#fff"; px.fillRect(0, 0, Wd, H); ix.textBaseline = "top"; ix.fillStyle = "#000";
  const fs = SIZES[MK.size], lh = Math.round(fs * 1.45), font = w => w + " " + fs + "px Plex, monospace"; ix.font = font(500); const cw = ix.measureText("M").width, cols = Math.floor((Wd - 2 * M) / cw);
  let y = 14, grey = false;
  const wrap = (s, cl) => { const out = []; let cur = "";
    s.split(/(?<= )/).forEach(wd => { while (wd.length > cl) { if (cur) { out.push(cur); cur = ""; } out.push(wd.slice(0, cl)); wd = wd.slice(cl); } if ((cur + wd).trimEnd().length > cl) { out.push(cur); cur = wd; } else cur += wd; }); out.push(cur); return out; };
  const text = (s, wt, cl) => { cl = cl || cols; ix.font = font(wt || 500); s = fitLine(s, cl); wrap(s, cl).forEach(l => { ix.fillText(l.trimEnd(), M, y); y += lh; }); };
  /* words held in a band or a size: the largest size at which every word fits the width, wrapped within it */
  const fitWords = (v, k0, k1, wd, face, most) => { let k = k0, ls; for (;;) { ix.font = face(k); const ws = v.trim().split(/\s+/), out = []; let cur = "";
      ws.forEach(w => { const t = cur ? cur + " " + w : w; if (cur && ix.measureText(t).width > wd) { out.push(cur); cur = w; } else cur = t; }); out.push(cur); ls = out;
      if (k <= k1 || (ws.every(w => ix.measureText(w).width <= wd) && out.length <= most)) break; k -= 2; } return { k, ls }; };
  const photo = (im, x0, gw) => { const p = pic(im, gw, Qt, print); px.drawImage(p, x0, y); if (p.grey) grey = true; return p.height; };
  if (on.words) { ix.font = "600 " + fs + "px Plex, monospace"; text(String(c.name), 600); y += 4; ix.fillRect(M, y, Wd - 2 * M, 3); y += 20; }
  MK.rows.forEach(row => {
    const fds = row.parts.filter(p => p.f).map(p => p.f), deco = row.deco.trim(), only = fds.length === 1 && !row.deco.replace(/[▪│█▓▒░\s]/g, "") ? fds[0] : null;
    if (row.time && !fds.length && !on.meta) return;
    const imgs = fds.filter(f => f.k === "img");
    if (imgs.length) { const shown = imgs.filter(f => MK.img[f.id]); if (!shown.length) return; const n = shown.length, gw = Math.floor((Wd - 2 * M - (n - 1) * 12) / n); let hm = 0;
      shown.forEach((fd, i) => { hm = Math.max(hm, photo(MK.img[fd.id], M + i * (gw + 12), gw)); }); y += hm + 14; return; }
    if (only && only.k === "qr") { if (!on.qr) return; const q = window.qrcode && window.qrcode(0, "M"); if (q) { try { q.addData(val(only) || only.pre); q.make(); const n = q.getModuleCount(), m = Math.max(3, Math.floor(200 / n)); for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) ix.fillRect(M + k * m, y + r * m, m, m); y += n * m + 14; } catch (e) { /* too long for a code */ } } return; }
    if (!on.words) return;
    if (fds.length && fds.every(f => f.k === "blank")) { const h = fds[0].h; if (/█/.test(deco)) { ix.fillRect(M, y, Wd - 2 * M, 10); y += 10; } ix.fillRect(M, y, 2, h); ix.fillRect(Wd - M - 2, y, 2, h); y += h; if (/█/.test(deco)) { ix.fillRect(M, y, Wd - 2 * M, 10); y += 10; } y += 12; return; }
    if (only && only.k === "txt" && (only.inv || only.big || only.small || only.side || only.up)) { const v = val(only) || only.tk;
      if (only.side) { (val(only) || "").split(/[\s,]+/).filter(Boolean).forEach(wd => { ix.save(); const k = 200; ix.font = "600 " + k + "px Pop, sans-serif"; const tw = ix.measureText(wd).width; ix.translate(M + (Wd - 2 * M + k * .8) / 2, y); ix.rotate(Math.PI / 2); ix.fillText(wd, 0, 0); ix.restore(); y += tw + 30; }); if (!val(only)) text("_".repeat(12)); return; }
      if (only.inv) { const { k, ls } = fitWords(v, Math.round(fs * 1.6), 14, Wd - 2 * M - 24, n => "600 " + n + "px Plex, monospace", 3), g = Math.round(k * 1.2); ix.fillRect(M, y, Wd - 2 * M, ls.length * g + 28 - (g - k)); ix.fillStyle = "#fff"; ls.forEach((l, i) => ix.fillText(l, M + 12, y + 14 + i * g)); ix.fillStyle = "#000"; y += ls.length * g + 40 - (g - k); return; }
      if (only.big) { const { k, ls } = fitWords(v, 90, 24, Wd - 2 * M, n => "600 " + n + "px Pop, sans-serif", 3); ls.forEach(l => { ix.fillText(l, M, y); y += k * 1.2; }); return; }
      if (only.small) { const k = 13; ix.font = "500 " + k + "px Plex, monospace"; const cc = Math.floor((Wd - 2 * M) / (k * .6)); (val(only) || "_".repeat(only.len)).split("\n").forEach(l => { for (let i = 0; i < l.length || i === 0; i += cc) { ix.fillText(l.slice(i, i + cc), M, y); y += 18; } }); y += 6; return; }
      if (only.up) { ix.save(); ix.font = font(500); const s = fitLine(row.parts.map(p => p.s != null ? p.s : (val(p.f) || "_".repeat(p.f.len))).join(""), cols); ix.translate(Wd - M, y + lh); ix.rotate(Math.PI); ix.fillText(s.trimStart().slice(0, cols), 0, 0); ix.restore(); y += lh; return; }
    }
    if (!fds.length && deco) {
      if (/^[─═_\s]+$/.test(deco)) { ix.fillRect(M, y + lh / 2 - 1, Wd - 2 * M, deco.includes("═") ? 4 : 2); y += lh; return; }
      if (/^[█\s]+$/.test(deco)) { ix.fillRect(M, y, Wd - 2 * M, lh - 6); y += lh; return; }
      if (/^✂/.test(deco)) { ix.setLineDash([8, 7]); ix.lineWidth = 2; ix.beginPath(); ix.moveTo(M, y + lh / 2); ix.lineTo(Wd - M, y + lh / 2); ix.stroke(); ix.setLineDash([]); y += lh; return; }
    }
    if (!deco && !fds.length) { y += lh; return; }
    let s = row.parts.map(p => p.s != null ? p.s : (p.f.k === "qr" ? "" : val(p.f) || "_".repeat(Math.max(6, Math.min(p.f.len, 24))))).join("");
    if (!on.meta) s = s.replace(TIME, "").replace(/\s+$/, "");
    if (/▓/.test(s) && !fds.length) { const n = (s.match(/▓+/) || [""])[0].length; px.fillStyle = "#888"; px.fillRect(M, y + 2, n * cw, lh - 4); px.fillStyle = "#fff"; grey = true; ix.font = font(500); ix.fillText(fitLine(s.replace(/▓+/, m => " ".repeat(m.length)), cols), M, y); y += lh; return; }
    const tm = on.meta && /^(.*\S)\s+(\d\d:\d\d)$/.exec(s); if (tm) { ix.font = font(500); ix.fillText(tm[2], Wd - M - tm[2].length * cw, y); text(tm[1], 500, cols - 6); return; }
    /* columns (│): each keeps to its own share of the width and wraps there; headers line up with the rows under them */
    const segs = s.split("│"); if (segs.length > 1 && segs.filter(x => x.trim()).length > 1) { const n = segs.length, gc = 3, cc = Math.floor((cols - gc * (n - 1)) / n), wt = /^[A-Z ?│]+$/.test(deco) ? 600 : 500; ix.font = font(wt);
      const cl = segs.map(x => wrap(x.trim().replace(/ {2,}/g, " "), cc)), hgt = Math.max(...cl.map(x => x.length));
      cl.forEach((ls, i) => { const x0 = M + i * (cc + gc) * cw; ls.forEach((l, j) => ix.fillText(l.trimEnd(), x0, y + j * lh)); if (i) ix.fillRect(x0 - gc * cw / 2 - 1, y, 2, hgt * lh - 4); }); y += hgt * lh; return; }
    const crossed = fds.find(f => f.k === "txt" && f.cross), y0 = y; text(s, /^[A-Z ?]+$/.test(deco) ? 600 : 500);
    if (crossed && val(crossed)) { const i = s.indexOf(val(crossed)); if (i >= 0) ix.fillRect(M + i * cw, y0 + lh / 2 - 2, val(crossed).length * cw, 3); }
  });
  if (on.words && String(MK.v.own || "").trim()) { y += 8; String(MK.v.own).split("\n").forEach(l => text(l)); }
  MK.pics.forEach(im => { y += 6; y += photo(im, M, Wd - 2 * M) + 8; });
  if (MK.dev) { const im = markOf(MK.dev); if (im.complete && im.naturalWidth) { y += 14; const dw = 132, dh = 99, dx = Wd - M - dw, ty = y + dh * .52;
      /* a tentacle, fine and unhurried, holds the mark out from the paper's edge */
      ix.save(); ix.lineWidth = 1.6; ix.lineCap = "round"; ix.beginPath(); ix.moveTo(M, y + 4); for (let t = 0; t <= 1.0001; t += .02) { const xx = M + t * (dx - M + 6), yy = y + 4 + (ty - y - 4) * t * t + Math.sin(t * Math.PI * 3) * 6 * (1 - t); ix.lineTo(xx, yy); } ix.stroke(); ix.restore();
      ix.drawImage(im, dx, y, dw, dh); y += dh + 8; } }
  if (on.meta) { y += 10; ix.fillRect(M, y, Wd - 2 * M, 1); y += 10; const d = new Date(); ix.font = "500 15px Plex, monospace"; ix.fillText([d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }), hhmm(d), MK.where].filter(Boolean).join("  ·  "), M, y); y += 24; }
  y += 40; const len = Math.ceil(y / 8) * 8, out = document.createElement("canvas"); out.width = Wd; out.height = len; const o = out.getContext("2d");
  if (!print) { o.drawImage(ph, 0, 0); o.drawImage(ink, 0, 0); return out; }
  const n = Wd * len, Lm = T.luma(px.getImageData(0, 0, Wd, len).data, n), id = ix.getImageData(0, 0, Wd, len).data, cut = +(Qt && Qt.lineCut) || 215;
  for (let l = 0, i = 0; l < n; l++, i += 4) if (id[i + 3] > 110) Lm[l] = (id[i] * .299 + id[i + 1] * .587 + id[i + 2] * .114) < cut ? 0 : 255;
  const im = o.createImageData(Wd, len); for (let l = 0, i = 0; l < n; l++, i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = Lm[l]; im.data[i + 3] = 255; } o.putImageData(im, 0, 0);
  out.grey = grey; out.Q = Qt; return out;
}
/* what is typed for a week stays on this phone until its paper is sent: closed, reloaded or another week looked at, it is there to finish
   (the words by their field's name, so a week rewritten in admin keeps what still fits; its photos while the page is open) */
const PICS = {}, wkKey = () => state.c + "-" + state.w, nth = fd => fd.tk + "#" + MK.f.filter(g => g.tk === fd.tk).indexOf(fd);
const drafts = () => { const d = keep.get("da.crs.make", {}); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; };
function draftKeep() { if (!MK.f.length || $("mk").hidden || MK.wk !== wkKey()) return; const d = drafts(), k = MK.wk, v = {}; MK.f.forEach(fd => { if (MK.v[fd.id] != null && MK.v[fd.id] !== (fd.pre || "")) v[nth(fd)] = MK.v[fd.id]; }); if (MK.v.own) v.own = MK.v.own;
  const pics = MK.pics.length || Object.keys(MK.img).length; if (pics) PICS[k] = { img: MK.img, pics: MK.pics }; else delete PICS[k];
  if (Object.keys(v).length || pics) d[k] = { v, on: MK.on, tone: MK.tone, size: MK.size, dev: MK.dev, step: MK.step }; else if (d[k]) delete d[k]; else return; keep.set("da.crs.make", d); }
function draftBack() { const was = drafts()[MK.wk], ph = PICS[MK.wk]; if (!was || !was.v) return; keepUndo(); MK.f.forEach(fd => { const t = was.v[nth(fd)]; if (typeof t === "string") MK.v[fd.id] = t; }); if (was.v.own) MK.v.own = String(was.v.own);
  Object.assign(MK, { on: Object.assign({}, MK.on, was.on), tone: was.tone || MK.tone, size: SIZES[was.size] ? was.size : MK.size, dev: was.dev == null ? MK.dev : was.dev, step: Math.max(0, Math.min(steps().length, +was.step || 0)) }, ph ? { img: Object.assign({}, ph.img), pics: ph.pics.slice() } : {}); }
function draftGone(k) { const d = drafts(); delete d[k]; delete PICS[k]; keep.set("da.crs.make", d); }
let drawQ = 0;
function redraw() { draftKeep(); cancelAnimationFrame(drawQ); drawQ = requestAnimationFrame(() => { const d = compose(MK.asPrint), v = $("mkc"); v.width = d.width; v.height = d.height; v.getContext("2d").drawImage(d, 0, 0); }); }
/* undo: each change keeps what was there before it */
const snap = () => JSON.stringify({ v: MK.v, on: MK.on, tone: MK.tone, size: MK.size, dev: MK.dev });
function keepUndo() { MK.hist.push({ s: snap(), img: Object.assign({}, MK.img), pics: MK.pics.slice() }); if (MK.hist.length > 60) MK.hist.shift(); $("mku").hidden = false; }
function undo() { const h = MK.hist.pop(); if (!h) return; const s = JSON.parse(h.s); Object.assign(MK, { v: s.v, on: s.on, tone: s.tone, size: s.size, dev: s.dev || 0, img: h.img, pics: h.pics }); $("mku").hidden = !MK.hist.length; redraw(); mkStep(); }
const blanks = () => MK.f.filter(f => (f.k === "txt" && !val(f)) || (f.k === "img" && !MK.img[f.id])).length;
const steps = () => MK.f.filter(f => f.k !== "blank" && !(f.k === "qr" && f.auto)).concat([{ id: "own", k: "own" }, { id: "pics", k: "pics" }]);
const loadImg = (fl, done) => { const im = new Image(); im.onload = () => done(im); im.onerror = () => done(null); im.src = URL.createObjectURL(fl); };
function mkStep() {
  const st = steps(), n = st.length, i = MK.step, box = $("mkf"), w = COURSES[state.c].weeks[state.w - 1];
  $("mkdots").innerHTML = st.map((_, k) => "<i" + (k === i ? ' class="on"' : k < i ? ' class="done"' : "") + "></i>").join("") + "<i" + (i >= n ? ' class="on"' : "") + "></i>";
  $("mkb").hidden = i === 0 && !MK.ask; $("mkn").hidden = i >= n; $("mkn").textContent = say("NEXT"); $("mku").textContent = say("UNDO"); $("mku").hidden = !MK.hist.length;
  const guide = i === 0 && w.d ? '<p class="guide">' + esc(w.d) + "</p>" : "";
  if (i < n) { const fd = st[i]; let h = guide;
    if (fd.ctx || fd.ctxQ) { const t = fd.ctxQ ? w.q : val(MK.f.find(g => g.id === fd.ctx)); if (t) h += '<p class="ctx">' + esc(t) + "</p>"; }
    if (fd.k === "own") { h += '<label class="lab' + (w.o ? " ask" : "") + '" for="mki">' + esc(w.o || say("YOUR WORDS")) + '</label><textarea id="mki" class="in" rows="3">' + esc(MK.v.own || "") + "</textarea>"; }
    else if (fd.k === "pics") { h += '<span class="lab' + (w.ph ? " ask" : "") + '">' + esc(w.ph || say("YOUR PHOTOS")) + '</span><div class="thumbs">' + MK.pics.map((im, k) => '<span class="th"><img src="' + esc(im.src) + '" alt=""><button data-del="' + k + '" aria-label="Remove">&times;</button></span>').join("") + '<label class="pick"><input id="mki" type="file" accept="image/*" multiple><span>' + esc(say("ADD PHOTO")) + "</span></label></div>"; }
    else { h += '<label class="lab' + (fd.ask ? " ask" : "") + '" for="mki">' + esc(fd.ask || fd.lab) + "</label>" + (fd.hint && fd.k === "txt" && !(fd.ask && fd.ask.toLowerCase().includes(fd.hint.toLowerCase().replace(/[?.!]+$/, ""))) ? '<p class="eg">' + esc(fd.hint) + "</p>" : "");
      if (fd.k === "img") h += '<div class="thumbs">' + (MK.img[fd.id] ? '<span class="th"><img src="' + esc(MK.img[fd.id].src) + '" alt=""><button data-del="slot" aria-label="Remove">&times;</button></span>' : "") + '<label class="pick"><input id="mki" type="file" accept="image/*"><span>' + esc(say(MK.img[fd.id] ? "ANOTHER PHOTO" : "PHOTO")) + "</span></label></div>";
      else if (fd.k === "qr") h += '<input id="mki" class="in" type="url" inputmode="url" value="' + esc(val(fd) || fd.pre) + '">';
      else if (fd.multi) h += '<textarea id="mki" class="in" rows="4">' + esc(MK.v[fd.id] || "") + "</textarea>";
      else h += '<textarea id="mki" class="in one" rows="1" autocomplete="off" enterkeyhint="next">' + esc(MK.v[fd.id] != null ? MK.v[fd.id] : fd.pre || "") + "</textarea>"; }
    box.innerHTML = h; const inp = $("mki");
    if (fd.k !== "img" && fd.k !== "pics" && fd.pre && MK.v[fd.id] == null) MK.v[fd.id] = fd.pre;
    box.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => { keepUndo(); if (b.dataset.del === "slot") delete MK.img[fd.id]; else MK.pics.splice(+b.dataset.del, 1); redraw(); mkStep(); }));
    if (fd.k === "img") inp.addEventListener("change", () => { const fl = inp.files && inp.files[0]; if (fl) loadImg(fl, im => { if (!im) return; keepUndo(); MK.img[fd.id] = im; redraw(); mkStep(); }); });
    else if (fd.k === "pics") inp.addEventListener("change", () => { const fl = [...(inp.files || [])]; let left = fl.length; if (!left) return; keepUndo(); fl.forEach(f => loadImg(f, im => { if (im) MK.pics.push(im); if (!--left) { redraw(); mkStep(); } })); });
    else { let kept = false; const grow = () => { if (inp.tagName !== "TEXTAREA") return; inp.style.height = "auto"; inp.style.height = inp.scrollHeight + "px"; };
      inp.addEventListener("input", () => { if (!kept) { keepUndo(); kept = true; } if (inp.classList.contains("one")) inp.value = inp.value.replace(/\n/g, " "); MK.v[fd.id] = inp.value; grow(); redraw(); });
      inp.addEventListener("keydown", e => { if (e.key === "Enter" && (inp.tagName === "INPUT" || inp.classList.contains("one"))) { e.preventDefault(); mkGo(1); } }); requestAnimationFrame(grow); setTimeout(() => inp.focus({ preventScroll: true }), 30); }
    return; }
  if (!MK.ask) {
    const seg = (k, opts, cur) => '<div class="seg" data-k="' + k + '">' + opts.map((o, j) => '<button data-v="' + j + '" aria-pressed="' + (j === cur) + '">' + esc(say(o)) + "</button>").join("") + "</div>";
    const tog = k => '<button data-t="' + k + '" aria-pressed="' + !!MK.on[k] + '">' + esc(say({ words: "WORDS", qr: "QR", meta: "TIME & PLACE" }[k])) + "</button>";
    const devs = got(), mk1 = n => '<button data-d="' + n + '" aria-pressed="' + (MK.dev === n) + '" aria-label="' + n + '">' + mark(COURSES[state.c], n).replace(/stroke="#000"/g, 'stroke="currentColor"').replace(/fill="#000"/g, 'fill="currentColor"') + '</button>';
    /* the paper is ready: PRINT first; keeping it or pinning it beside; everything that tunes it folded under ADJUST until asked for */
    box.innerHTML = (w.k ? '<p class="guide">' + esc(w.k) + "</p>" : "") + '<div class="go"><button class="solid" id="mkp">' + esc(say("PRINT")) + '</button><button class="ghost" id="mksave">' + esc(say("SAVE")) + '</button><button class="ghost" id="mkb2">' + esc(say("BOARD")) + '</button></div>' +
      '<button class="adj" id="mkadj" aria-expanded="' + !!MK.adj + '">' + esc(say("ADJUST")) + '</button><div class="adjs"' + (MK.adj ? "" : " hidden") + '><div class="togs">' + tog("words") + (MK.f.some(f => f.k === "qr") ? tog("qr") : "") + tog("meta") + "</div>" + seg("tone", ["LIGHT", "NORMAL", "DARK"], ["light", "normal", "dark"].indexOf(MK.tone)) + seg("size", ["S", "M", "L"], MK.size) + (devs.length > 1 ? '<div class="devs">' + devs.map(mk1).join("") + "</div>" : "") + "</div>";
    $("mkadj").addEventListener("click", () => { MK.adj = !MK.adj; mkStep(); });
    box.querySelectorAll("[data-d]").forEach(b => b.addEventListener("click", () => { keepUndo(); const n = +b.dataset.d; MK.dev = MK.dev === n ? 0 : n; redraw(); mkStep(); }));
    box.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", () => { keepUndo(); const k = b.dataset.t; MK.on[k] = !MK.on[k];
      if (k === "meta" && MK.on.meta && !MK.where && navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { MK.where = p.coords.latitude.toFixed(3) + ", " + p.coords.longitude.toFixed(3); redraw(); }, () => {}, { timeout: 8000, maximumAge: 600000 });
      redraw(); mkStep(); }));
    box.querySelectorAll(".seg").forEach(sg => sg.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (!b) return; keepUndo(); if (sg.dataset.k === "tone") MK.tone = ["light", "normal", "dark"][+b.dataset.v]; else MK.size = +b.dataset.v; redraw(); mkStep(); }));
    $("mkp").addEventListener("click", () => { MK.ask = true; mkStep(); });
    /* BOARD: the slip pinned on the research board, as made, beside whatever is there */
    $("mkb2").addEventListener("click", () => { const cv = compose(false), q0 = keep.get("da.rb.in", []), q = Array.isArray(q0) ? q0 : []; q.push({ id: "crs:" + state.c + ":" + state.w + ":" + Date.now().toString(36), img: cv.toDataURL("image/jpeg", .85), tall: 1 });
      try { localStorage.setItem("da.rb.in", JSON.stringify(q.slice(-12))); } catch (e) { $("mkb2").textContent = say("FULL"); return; } location.href = "/research#b"; });
    $("mksave").addEventListener("click", () => { compose(false).toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = state.c + "-" + state.w + ".png"; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); }); });
    return; }
  const nb = blanks();
  box.innerHTML = '<p class="warn">' + esc(say("SEND TO PRINTER?")) + (nb && MK.on.words ? "<br><span>" + nb + " " + esc(say("LEFT BLANK")) + "</span>" : "") + '</p><div class="go"><button class="ghost" id="mkno">' + esc(say("NOT YET")) + '</button><button class="solid" id="mkyes">' + esc(say("SEND")) + '</button></div><p class="say" id="mksay" aria-live="polite"></p>';
  $("mkno").addEventListener("click", () => { MK.ask = false; mkStep(); });
  $("mkyes").addEventListener("click", send);
}
function mkGo(d) { if (MK.ask) { MK.ask = false; mkStep(); return; } MK.step = Math.max(0, Math.min(steps().length, MK.step + d)); draftKeep(); mkStep(); }
function make() {
  const c = COURSES[state.c], w = c && c.weeks[state.w - 1]; if (!w || !T) return; const p = parse(w.s || [], c, state.w);
  /* each step asked as the owner wrote it for this week (WORDS > COURSES, one question a step, in order); the field's name stands in where none is written */
  const ask = Array.isArray(w.a) ? w.a : []; p.f.filter(f => f.k !== "blank" && !(f.k === "qr" && f.auto)).forEach((f, i) => { f.ask = String(ask[i] || "").trim(); });
  Object.assign(MK, { f: p.f, rows: p.rows, v: {}, img: {}, pics: [], on: { words: true, qr: true, meta: false }, step: 0, ask: false, adj: false, hist: [], asPrint: false, dev: state.w, wk: wkKey() }); draftBack(); markOf(state.w);
  $("mk").hidden = false; board.inert = true; mkStep();
  (document.fonts && document.fonts.load ? Promise.all(["500 19px Plex", "600 19px Plex", "600 40px Pop"].map(f => document.fonts.load(f).catch(() => {}))) : Promise.resolve()).then(redraw);
}
function unmake() { $("mk").hidden = true; board.inert = false; $("print").focus({ preventScroll: true }); }
/* the paper to the printer, as made, through the one print engine */
function send() {
  const c = COURSES[state.c], out = $("mksay"), wk = MK.wk; if (!c || !T) return; out.textContent = "· · ·"; $("mkyes").disabled = true;
  const done = (document.fonts && document.fonts.ready) || Promise.resolve();
  done.then(() => { const p = compose(true), opts = Object.assign(T.opts(p.Q), { grey: !!p.grey }), code = "DA-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 32]).join("");
    const body = { kind: "record", code, body: JSON.stringify({ type: "course", c: c.id, w: state.w }), lat: -37.8136, lng: 144.9631, dest: keep.get("da.to", "novelglobal") || "novelglobal", escpos: T.raster(p, opts), thumb: T.thumb(p), from: "courses", stage: "courses" };
    return window.NGSEND(body); })
  .then(r => { out.textContent = say(r.ok ? "SENT" : "NOT SENT"); if (r.ok) { const g = keep.get("da.crs.got", {}); g[c.id] = [...new Set((Array.isArray(g[c.id]) ? g[c.id] : []).concat([state.w]))]; keep.set("da.crs.got", g); draftGone(wk); MK.wk = ""; setTimeout(unmake, 1400); } else $("mkyes").disabled = false; }, () => { out.textContent = say("OFFLINE"); $("mkyes").disabled = false; });
}
/* the weeks as thin bars (the last stage takes any past twelve), four stages told apart by spacing alone */
const bars = (c, wk, live) => { let o = "", n = 0; STAGES.forEach(([, len], si) => { o += '<span class="stg">'; for (let i = 0; (i < len || si === STAGES.length - 1) && n < c.weeks.length; i++) { n++; o += live ? '<button class="bar" data-w="' + n + '" aria-label="' + n + ' ' + esc(c.weeks[n - 1].n) + '" aria-current="' + (n === wk) + '"><i></i></button>' : '<i' + (n === wk ? ' class="on"' : '') + '></i>'; } o += "</span>"; }); return o; };
const logo = () => { const src = keep.get("rmit-logo", ""); return /^data:image\//.test(src || "") ? '<img class="logo" src="' + esc(src) + '" alt="RMIT">' : ""; };
const card = c => { const w = c.weeks[0], t = tone(c, 1); return '<button class="course" data-open="' + c.id + '" style="--c3:' + t.c + ';--ink:' + t.ink + ';--ink2:' + t.ink2 + ';--rule:' + t.rule + ';background:' + t.bg + ';color:' + t.ink + '"><span class="name">' + esc(c.name) + "</span>" + logo() + '<span class="plate">' + plate(c, 1) + '</span><span class="wk"><span>' + esc(w.q) + '</span></span><span class="bars" aria-hidden="true">' + bars(c, 1) + "</span></button>"; };
const drawGrid = () => { grid.innerHTML = Object.values(COURSES).map(card).join(""); };
/* one thing a week: its question. A tap on it opens what is behind it, a line at a time: what to do, what holds it, what it leaves you.
   The small marks under it say how much more there is; PRINT (or holding the question) makes the week's paper */
const ROWS = ["d", "l", "k"];
/* the week's colours on the board and the paper's table: each week its own world, the plate running into the page */
function paint(c, wk) { const t = tone(c, wk); [board, $("mk")].forEach(el => { [["--bg", t.bg], ["--ink", t.ink], ["--ink2", t.ink2], ["--rule", t.rule], ["--c3", t.c], ["--wa", t.a], ["--card", t.bg]].forEach(([k, v]) => el.style.setProperty(k, v)); el.style.colorScheme = "only light"; }); }
function renderWeek() {
  const c = COURSES[state.c], w = c.weeks[state.w - 1];
  paint(c, state.w); $("wn").textContent = say("WEEK") + " " + state.w; board.classList.remove("v0", "v1", "v2"); board.classList.add("v" + (state.w - 1) % 3);
  $("blogo").innerHTML = logo(); const a = $("art"); if (w.deck) a.href = DECK(w.deck); else a.removeAttribute("href");
  a.innerHTML = plate(c, state.w) + (w.deck ? '<span class="to" aria-hidden="true">&#8599;</span>' : "");
  $("q").textContent = w.q; $("print").textContent = say("START YOUR PRINT"); $("print").hidden = !(w.s && w.s.length);
  $("tabs").innerHTML = bars(c, state.w, true);
  game(c, state.w); setStep(0);
}
/* the week's lines, all of them at once: what to do, what holds it, what it leaves */
function setStep(n) {
  const c = COURSES[state.c], w = c.weeks[state.w - 1], have = ROWS.filter(k => w[k]); state.step = 0;
  $("open").innerHTML = have.map(k => '<p class="' + k + '">' + esc(w[k]) + "</p>").join(""); $("more").innerHTML = "";
}
const hashTo = () => { const h = "#" + state.c + "-" + state.w; if (location.hash !== h) history.replaceState(null, "", h); };
function open(cid, wk) {
  $("mk").hidden = true; board.inert = false;
  state.c = cid; state.w = Math.min(COURSES[cid].weeks.length, Math.max(1, wk || 1)); renderWeek();
  board.hidden = false; home.inert = true; document.body.style.overflow = "hidden"; hashTo(); board.focus({ preventScroll: true });
}
function close() { $("mk").hidden = true; board.inert = false; board.hidden = true; home.inert = false; document.body.style.overflow = ""; history.replaceState(null, "", location.pathname + location.search); const t = grid.querySelector('[data-open="' + state.c + '"]'); if (t) t.focus(); }
function route() { const m = /^#([a-z0-9-]{1,20})-(\d{1,2})$/.exec(location.hash); if (m && COURSES[m[1]]) open(m[1], +m[2]); else if (!board.hidden) close(); }
const go = n => { const c = COURSES[state.c]; if (n < 1 || n > c.weeks.length) return; $("mk").hidden = true; board.inert = false; state.w = n; renderWeek(); hashTo(); };
grid.addEventListener("click", e => { const t = e.target.closest("[data-open]"); if (t) open(t.dataset.open, 1); });
/* a course opened from its card on the home goes back to the home, to that card; the courses side by side wait for more classes */
$("back").addEventListener("click", () => { let h = ""; try { h = sessionStorage.getItem("da.hm.back") || ""; } catch (e) { h = ""; } if (/^crs-/.test(h)) location.href = "/"; else close(); });
$("tabs").addEventListener("click", e => { const b = e.target.closest("[data-w]"); if (b) go(+b.dataset.w); });
const step = () => { const n = ROWS.filter(k => COURSES[state.c].weeks[state.w - 1][k]).length; setStep(state.step >= n - 1 ? 0 : state.step + 1); };
/* the question: a tap goes deeper a line; held, the week's paper opens to be made */
let held = null, long = false; const q = $("q");
q.addEventListener("pointerdown", () => { long = false; clearTimeout(held); held = setTimeout(() => { long = true; make(); if (navigator.vibrate) navigator.vibrate(12); }, 600); });
["pointerup", "pointerleave", "pointercancel"].forEach(e => q.addEventListener(e, () => clearTimeout(held)));
q.addEventListener("click", () => { long = false; });
q.addEventListener("contextmenu", e => e.preventDefault());
q.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " " || e.key === "p") { e.preventDefault(); make(); } });
let sx = null, sy = 0; const wkEl = document.querySelector(".week");
wkEl.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
wkEl.addEventListener("touchend", e => { if (sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(state.w + (dx < 0 ? 1 : -1)); }, { passive: true });
$("print").addEventListener("click", make); $("more").addEventListener("click", step);
$("mkx").addEventListener("click", unmake); $("mku").addEventListener("click", undo);
/* the paper held shows it as it will print; let go, in colour again */
{ const pv = $("mkc"); let t = null; pv.addEventListener("pointerdown", () => { t = setTimeout(() => { MK.asPrint = true; redraw(); }, 350); }); ["pointerup", "pointerleave", "pointercancel"].forEach(e => pv.addEventListener(e, () => { clearTimeout(t); if (MK.asPrint) { MK.asPrint = false; redraw(); } })); pv.addEventListener("contextmenu", e => e.preventDefault()); } $("mkb").addEventListener("click", () => mkGo(-1)); $("mkn").addEventListener("click", () => mkGo(1));
document.addEventListener("keydown", e => { if (board.hidden) return; if (!$("mk").hidden) { if (e.key === "Escape") unmake(); return; } if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(state.w + 1); else if (e.key === "ArrowLeft") go(state.w - 1); });
addEventListener("hashchange", route);
load();
})();
