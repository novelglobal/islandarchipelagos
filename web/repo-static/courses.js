/* COURSES (/courses): the course cards. Each course a plate and its weeks; a card opens into a board: the plate (opens the slides), the
   week's question (a tap opens what is behind it), PRINT (the week's paper, made in a template), the weeks at the foot. The weeks are kept
   in admin (WORDS > COURSES), never here; this phone keeps the last it had, so the cards open offline */
(function () {
'use strict';
const T = window.THERMAL, LOOK = { sis: ["--s1","--s2","--s3"], fai: ["--f1","--f2","--f3"] };
let COURSES = {}, SAY = {}, Q = null;
const DECK = id => "https://docs.google.com/presentation/d/" + id + "/edit";
const STAGES = [["a",3],["b",3],["c",4],["d",2]];
const say = t => SAY[t] || t;
const keep = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } } };
const use = l => { COURSES = {}; (Array.isArray(l) ? l : []).forEach(c => { if (c && c.id && Array.isArray(c.weeks) && c.weeks.length) COURSES[c.id] = Object.assign({}, c, { look: c.look === "fai" ? "fai" : "sis", c: LOOK[c.look === "fai" ? "fai" : "sis"] }); }); };
function load() {
  use(keep.get("da.courses.v1", [])); drawGrid(); route();
  fetch("/api/settings", { cache: "no-store" }).then(r => r.ok ? r.json() : {}).then(j => { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } let o = null; try { o = j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } PQ = o; Q = T ? T.settle(o, null) : null; if (!board.hidden) renderWeek(); }).catch(() => {});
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
/* each week's print as a template: the week's slip lines, its [brackets] made into fields, one at a time, the paper beside it as it will
   print (photos in their greys, words and lines solid), then tone and size, then a check before it goes. After it goes: cleared, ready */
let PQ = null;
const MK = { f: [], rows: [], v: {}, img: {}, cache: {}, step: 0, tone: "normal", size: 1, ask: false };
const SIZES = [17, 21, 26];
const kindOf = tk => { const t = tk.toLowerCase();
  if (/^qr\b/.test(t)) return { k: "qr" };
  if (/photo|shot|screenshot|frame|barcode|^week \d|^today/.test(t)) { const g = /(\d+) greys/.exec(t); return { k: "img", g: g ? +g[1] : 16 }; }
  if (/blank|by hand|drawn|handwriting/.test(t)) { const m = /(\d+) cm/.exec(t); return { k: "blank", h: m ? Math.min(4800, +m[1] * 80) : 200 }; }
  return { k: "txt", up: /upside down/.test(t), inv: /white on black/.test(t), big: /largest/.test(t), small: /smallest/.test(t), side: /sideways/.test(t), cross: /crossed out/.test(t), multi: /smallest|sideways|rest of|everything/.test(t) }; };
/* a field's name as the student sees it: the owner's words, without the notes for the printer (greys, type, turned) */
const clean = t => t.replace(/,?\s*(\d+ greys|largest type|smallest type|white on black|upside down|printed sideways|full width|keep mode|unsigned|\d+ characters at most|crossed out)\b/gi, "").replace(/\s*,\s*$/, "").trim();
const hhmm = d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
function parse(lines, c, wk) {
  const L = []; let buf = null;
  lines.forEach(l => { l = String(l || ""); if (buf != null) { buf += " " + l.trim(); if (l.includes("]")) { L.push(buf); buf = null; } return; } if ((l.match(/\[/g) || []).length > (l.match(/\]/g) || []).length) { buf = l; return; } L.push(l); });
  if (buf != null) L.push(buf + "]");
  /* the times on the slip start now, as far apart as they were written */
  let t0 = null; const now = new Date();
  const shift = s => s.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, (m, h, mi) => { const v = +h * 60 + +mi; if (t0 == null) t0 = v; const d = new Date(now.getTime() + (v - t0) * 60000); return hhmm(d); });
  const f = [], rows = [];
  L.forEach((line, r) => { const parts = []; let last = 0; const re = /\[([^\]]*)\]/g, m0 = line.replace(/\[[^\]]*\]/g, ""); let m;
    while ((m = re.exec(line))) { if (m.index > last) parts.push({ s: shift(line.slice(last, m.index)) }); const before = line.slice(0, m.index).replace(/\[[^\]]*\]/g, "").replace(/[^A-Za-z0-9?' ]/g, " ").trim().split(/\s{2,}/).pop() || "";
      const fd = Object.assign({ id: "f" + f.length, tk: m[1].trim(), len: m[0].length, lab: [before.length <= 14 ? before : "", clean(m[1])].filter(Boolean).join(" · ") || m[1].trim() }, kindOf(m[1]));
      if (fd.k === "txt" && /^date$/i.test(fd.tk)) fd.pre = now.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
      if (fd.k === "txt" && /^time$/i.test(fd.tk)) fd.pre = hhmm(now);
      if (fd.k === "qr") fd.pre = location.origin + "/courses#" + c.id + "-" + wk;
      f.push(fd); parts.push({ f: fd }); last = m.index + m[0].length; }
    if (last < line.length) parts.push({ s: shift(line.slice(last)) });
    if (!parts.length) parts.push({ s: "" });
    rows.push({ parts, deco: m0 }); });
  return { f, rows };
}
/* a line made to fit the paper: long runs of space and of rule give way first, so the right-hand side stays on the right */
function fitLine(s, cols) {
  let g = 0; while (s.length > cols && g++ < 400) { const runs = [...s.matchAll(/( {3,}|([─═_▓█░▒\-]) ?(?:\2 ?){3,})/g)]; if (!runs.length) break; const r = runs.sort((a, b) => b[0].length - a[0].length)[0]; s = s.slice(0, r.index) + r[0].slice(0, -1) + s.slice(r.index + r[0].length); }
  return s;
}
function photoOf(fd, Wd, Qt) { const key = fd.id + Wd + MK.tone, im = MK.img[fd.id]; if (!im) return null; if (MK.cache[key]) return MK.cache[key];
  const c = T.fit(im, Wd, 900), w = c.width, h = c.height, x = c.getContext("2d"), L = T.luma(x.getImageData(0, 0, w, h).data, w * h);
  let how = T.tone(L, w, h, Qt);
  if (fd.g <= 2) { T.dots(L, w, h, "floyd"); how = "floyd"; } else { T.dots(L, w, h, how); if (fd.g < 16) { const n = fd.g - 1; for (let i = 0; i < L.length; i++) L[i] = Math.round(L[i] / 255 * n) * 255 / n; } }
  const d = x.createImageData(w, h); for (let p = 0; p < L.length; p++) { d.data[p * 4] = d.data[p * 4 + 1] = d.data[p * 4 + 2] = L[p]; d.data[p * 4 + 3] = 255; } x.putImageData(d, 0, 0);
  c.grey = fd.g > 2 && T.isGrey(how) || (fd.g > 2 && fd.g < 16); MK.cache[key] = c; return c; }
const val = fd => { const v = MK.v[fd.id]; return v != null && String(v).trim() ? String(v) : ""; };
function compose() {
  const c = COURSES[state.c], Wd = 512, M = 16, H = 12000, Qt = T.settle(Object.assign({}, PQ || {}, { tone: MK.tone }), null);
  const ph = document.createElement("canvas"), ink = document.createElement("canvas"); ph.width = ink.width = Wd; ph.height = ink.height = H;
  const px = ph.getContext("2d"), ix = ink.getContext("2d"); px.fillStyle = "#fff"; px.fillRect(0, 0, Wd, H); ix.textBaseline = "top"; ix.fillStyle = "#000";
  const fs = SIZES[MK.size], lh = Math.round(fs * 1.45), font = w => w + " " + fs + "px Plex, monospace"; ix.font = font(500); const cw = ix.measureText("M").width, cols = Math.floor((Wd - 2 * M) / cw);
  let y = 14, grey = false;
  ix.font = "600 " + fs + "px Plex, monospace"; String(c.name).match(new RegExp(".{1," + cols + "}(\\s|$)|.{1," + cols + "}", "g")).forEach(t => { ix.fillText(t.trim(), M, y); y += lh; }); y += 4; ix.fillRect(M, y, Wd - 2 * M, 3); y += 20;
  const text = (s, wt) => { ix.font = font(wt || 500); s = fitLine(s, cols);
    /* words wrap at their spaces; only a word longer than the paper is cut */
    const out = []; let cur = ""; s.split(/(?<= )/).forEach(wd => { while (wd.length > cols) { if (cur) { out.push(cur); cur = ""; } out.push(wd.slice(0, cols)); wd = wd.slice(cols); } if ((cur + wd).trimEnd().length > cols) { out.push(cur); cur = wd; } else cur += wd; }); out.push(cur);
    out.forEach(l => { ix.fillText(l.trimEnd(), M, y); y += lh; }); };
  MK.rows.forEach(row => {
    const fds = row.parts.filter(p => p.f).map(p => p.f), only = fds.length === 1 && !row.deco.replace(/[▪│█▓▒░\s]/g, "") ? fds[0] : null, deco = row.deco.trim();
    const imgs = fds.filter(f => f.k === "img");
    if (imgs.length) { const n = imgs.length, gw = Math.floor((Wd - 2 * M - (n - 1) * 12) / n); let hmax = 0;
      imgs.forEach((fd, i) => { const p = photoOf(fd, gw, Qt), x0 = M + i * (gw + 12); if (p) { px.drawImage(p, x0, y); if (p.grey) grey = true; hmax = Math.max(hmax, p.height); } else { ix.lineWidth = 2; ix.setLineDash([6, 6]); ix.strokeRect(x0 + 1, y + 1, gw - 2, Math.round(gw * .6)); ix.setLineDash([]); hmax = Math.max(hmax, Math.round(gw * .6) + 2); } });
      y += hmax + 14; const rest = row.parts.filter(p => p.s && p.s.trim() || p.f && p.f.k !== "img"); if (rest.length) text(rest.map(p => p.s != null ? p.s : (val(p.f) || "_".repeat(Math.max(6, p.f.len)))).join("").trim()); return; }
    if (only && only.k === "qr") { const q = window.qrcode && window.qrcode(0, "M"); if (q) { try { q.addData(val(only) || only.pre); q.make(); const n = q.getModuleCount(), m = Math.max(3, Math.floor(200 / n)); for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) ix.fillRect(M + k * m, y + r * m, m, m); y += n * m + 14; } catch (e) { /* too long for a code */ } } return; }
    if (fds.some(f => f.k === "blank") && fds.every(f => f.k === "blank")) { const h = fds[0].h; if (/[█]/.test(deco)) { ix.fillRect(M, y, Wd - 2 * M, 10); y += 10; } ix.fillRect(M, y, 2, h); ix.fillRect(Wd - M - 2, y, 2, h); y += h; if (/[█]/.test(deco)) { ix.fillRect(M, y, Wd - 2 * M, 10); y += 10; } y += 12; return; }
    if (only && only.k === "txt" && (only.inv || only.big || only.small || only.side || only.up || only.cross)) { const v = val(only) || only.tk;
      if (only.side) { const words = (val(only) || "").split(/[\s,]+/).filter(Boolean); words.forEach(wd => { ix.save(); let k = 200; ix.font = "600 " + k + "px Pop, sans-serif"; const tw = ix.measureText(wd).width; ix.translate(M + (Wd - 2 * M + k * .8) / 2, y); ix.rotate(Math.PI / 2); ix.fillText(wd, 0, 0); ix.restore(); y += tw + 30; }); if (!words.length) { text("_".repeat(Math.max(6, only.len))); } return; }
      if (only.inv) { const k = Math.round(fs * 1.6); ix.font = "600 " + k + "px Plex, monospace"; ix.fillRect(M, y, Wd - 2 * M, k + 28); ix.fillStyle = "#fff"; ix.fillText(v.slice(0, Math.floor((Wd - 2 * M - 24) / (k * .6))), M + 12, y + 14); ix.fillStyle = "#000"; y += k + 40; return; }
      if (only.big) { let k = 90; ix.font = "600 " + k + "px Pop, sans-serif"; while (k > 24 && ix.measureText(v).width > Wd - 2 * M) { k -= 2; ix.font = "600 " + k + "px Pop, sans-serif"; } ix.fillText(v, M, y); y += k * 1.2; return; }
      if (only.small) { const k = 13; ix.font = "500 " + k + "px Plex, monospace"; const cc = Math.floor((Wd - 2 * M) / (k * .6)); (val(only) || "_".repeat(only.len)).split("\n").forEach(l => { for (let i = 0; i < l.length || i === 0; i += cc) { ix.fillText(l.slice(i, i + cc), M, y); y += 18; } }); y += 6; return; }
      if (only.up) { ix.save(); ix.font = font(500); const s = fitLine(row.parts.map(p => p.s != null ? p.s : (val(p.f) || "_".repeat(p.f.len))).join(""), cols); ix.translate(Wd - M, y + lh); ix.rotate(Math.PI); ix.fillText(s.trimStart().slice(0, cols), 0, 0); ix.restore(); y += lh; return; }
    }
    if (!fds.length && deco) {
      if (/^[─═_\s]+$/.test(deco)) { ix.fillRect(M, y + lh / 2 - 1, Wd - 2 * M, deco.includes("═") ? 4 : 2); y += lh; return; }
      if (/^[█\s]+$/.test(deco)) { ix.fillRect(M, y, Wd - 2 * M, lh - 6); y += lh; return; }
      if (/^✂/.test(deco)) { ix.font = font(500); ix.fillText("✂", M, y); ix.setLineDash([8, 7]); ix.lineWidth = 2; ix.beginPath(); ix.moveTo(M + cw * 2, y + lh / 2); ix.lineTo(Wd - M, y + lh / 2); ix.stroke(); ix.setLineDash([]); y += lh; return; }
    }
    if (!deco && !fds.length) { y += lh; return; }
    let s = row.parts.map(p => p.s != null ? p.s : (val(p.f) || "_".repeat(Math.max(6, Math.min(p.f.len, 24))))).join("");
    if (/[▓]/.test(s) && !fds.length) { const g = s.replace(/[▓]+/, ""); const n = (s.match(/▓+/) || [""])[0].length; px.fillStyle = "#888"; px.fillRect(M, y + 2, n * cw, lh - 4); px.fillStyle = "#fff"; grey = true; ix.font = font(500); ix.fillText(fitLine(g, cols).replace(/^\s+/, m => " ".repeat(n + m.length)), M, y); y += lh; return; }
    const crossed = fds.find(f => f.k === "txt" && f.cross); const y0 = y; text(s, /^[A-Z ?]+$/.test(deco) ? 600 : 500);
    if (crossed && val(crossed)) { const i = s.indexOf(val(crossed)); if (i >= 0) ix.fillRect(M + i * cw, y0 + lh / 2 - 2, val(crossed).length * cw, 3); }
  });
  y += 40; const len = Math.ceil(y / 8) * 8, out = document.createElement("canvas"); out.width = Wd; out.height = len;
  const n = Wd * len, Lm = T.luma(px.getImageData(0, 0, Wd, len).data, n), id = ix.getImageData(0, 0, Wd, len).data, cut = +(Qt && Qt.lineCut) || 215;
  for (let l = 0, i = 0; l < n; l++, i += 4) if (id[i + 3] > 110) Lm[l] = (id[i] * .299 + id[i + 1] * .587 + id[i + 2] * .114) < cut ? 0 : 255;
  const o = out.getContext("2d"), im = o.createImageData(Wd, len); for (let l = 0, i = 0; l < n; l++, i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = Lm[l]; im.data[i + 3] = 255; } o.putImageData(im, 0, 0);
  out.grey = grey; out.Q = Qt; return out;
}
let drawn = null, drawQ = 0;
function redraw() { cancelAnimationFrame(drawQ); drawQ = requestAnimationFrame(() => { drawn = compose(); const v = $("mkc"); v.width = drawn.width; v.height = drawn.height; v.getContext("2d").drawImage(drawn, 0, 0); }); }
const blanks = () => MK.f.filter(f => (f.k === "txt" && !val(f)) || (f.k === "img" && !MK.img[f.id])).length;
const steps = () => MK.f.filter(f => f.k !== "blank" && !(f.k === "qr" && /^qr(,\s*key\b.*)?$/i.test(f.tk)));
function mkStep() {
  const st = steps(), n = st.length, i = MK.step, box = $("mkf");
  $("mkdots").innerHTML = st.map((_, k) => "<i" + (k === i ? ' class="on"' : k < i ? ' class="done"' : "") + "></i>").join("") + "<i" + (i >= n ? ' class="on"' : "") + "></i>";
  $("mkb").hidden = i === 0 && !MK.ask; $("mkn").hidden = i >= n; $("mkn").textContent = say("NEXT");
  if (i < n) { const fd = st[i]; let h = '<label class="lab" for="mki">' + esc(fd.lab) + "</label>";
    if (fd.k === "img") h += '<label class="pick"><input id="mki" type="file" accept="image/*"><span>' + esc(say(MK.img[fd.id] ? "ANOTHER PHOTO" : "PHOTO")) + "</span></label>";
    else if (fd.k === "qr") h += '<input id="mki" class="in" type="url" inputmode="url" value="' + esc(val(fd) || fd.pre) + '">';
    else if (fd.multi) h += '<textarea id="mki" class="in" rows="4">' + esc(MK.v[fd.id] || "") + "</textarea>";
    else h += '<input id="mki" class="in" type="text" autocomplete="off" value="' + esc(MK.v[fd.id] != null ? MK.v[fd.id] : fd.pre || "") + '">';
    box.innerHTML = h; const inp = $("mki");
    if (fd.k !== "img" && fd.pre && MK.v[fd.id] == null) MK.v[fd.id] = fd.pre;
    if (fd.k === "img") inp.addEventListener("change", () => { const fl = inp.files && inp.files[0]; if (!fl) return; const im = new Image(); im.onload = () => { MK.img[fd.id] = im; Object.keys(MK.cache).forEach(k => { if (k.indexOf(fd.id) === 0) delete MK.cache[k]; }); redraw(); mkStep(); }; im.src = URL.createObjectURL(fl); });
    else { inp.addEventListener("input", () => { MK.v[fd.id] = inp.value; redraw(); }); inp.addEventListener("keydown", e => { if (e.key === "Enter" && !fd.multi) { e.preventDefault(); mkGo(1); } }); setTimeout(() => inp.focus({ preventScroll: true }), 30); }
    return; }
  if (!MK.ask) {
    const seg = (k, opts, cur) => '<div class="seg" data-k="' + k + '">' + opts.map((o, j) => '<button data-v="' + j + '" aria-pressed="' + (j === cur) + '">' + esc(say(o)) + "</button>").join("") + "</div>";
    box.innerHTML = seg("tone", ["LIGHT", "NORMAL", "DARK"], ["light", "normal", "dark"].indexOf(MK.tone)) + seg("size", ["S", "M", "L"], MK.size) + '<div class="go"><button class="ghost" id="mksave">' + esc(say("SAVE")) + '</button><button class="solid" id="mkp">' + esc(say("PRINT")) + "</button></div>";
    box.querySelectorAll(".seg").forEach(sg => sg.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (!b) return; if (sg.dataset.k === "tone") MK.tone = ["light", "normal", "dark"][+b.dataset.v]; else MK.size = +b.dataset.v; redraw(); mkStep(); }));
    $("mkp").addEventListener("click", () => { MK.ask = true; mkStep(); });
    $("mksave").addEventListener("click", () => { if (!drawn) return; drawn.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = state.c + "-" + state.w + ".png"; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); }); });
    return; }
  const nb = blanks();
  box.innerHTML = '<p class="warn">' + esc(say("SEND TO PRINTER?")) + (nb ? "<br><span>" + nb + " " + esc(say("LEFT BLANK")) + "</span>" : "") + '</p><div class="go"><button class="ghost" id="mkno">' + esc(say("NOT YET")) + '</button><button class="solid" id="mkyes">' + esc(say("SEND")) + '</button></div><p class="say" id="mksay" aria-live="polite"></p>';
  $("mkno").addEventListener("click", () => { MK.ask = false; mkStep(); });
  $("mkyes").addEventListener("click", send);
}
function mkGo(d) { if (MK.ask) { MK.ask = false; mkStep(); return; } MK.step = Math.max(0, Math.min(steps().length, MK.step + d)); mkStep(); }
function make() {
  const c = COURSES[state.c], w = c && c.weeks[state.w - 1]; if (!w || !T) return; const p = parse(w.s || [], c, state.w);
  Object.assign(MK, { f: p.f, rows: p.rows, v: {}, img: {}, cache: {}, step: 0, ask: false });
  $("mk").hidden = false; board.inert = true; mkStep();
  (document.fonts && document.fonts.load ? Promise.all(["500 19px Plex", "600 19px Plex", "600 40px Pop"].map(f => document.fonts.load(f).catch(() => {}))) : Promise.resolve()).then(redraw);
}
function unmake() { $("mk").hidden = true; board.inert = false; $("print").focus({ preventScroll: true }); }
/* the paper to the printer, as made, through the one print engine */
function send() {
  const c = COURSES[state.c], out = $("mksay"); if (!c || !T || !drawn) return; out.textContent = "· · ·"; $("mkyes").disabled = true;
  const opts = Object.assign(T.opts(drawn.Q), { grey: !!drawn.grey }), code = "DA-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 32]).join("");
  const body = { kind: "record", code, body: JSON.stringify({ type: "course", c: c.id, w: state.w }), lat: -37.8136, lng: 144.9631, dest: keep.get("da.to", "novelglobal") || "novelglobal", escpos: T.raster(drawn, opts), thumb: T.thumb(drawn), from: "courses", stage: "courses" };
  fetch("/api/stories", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(r => { out.textContent = say(r.ok ? "SENT" : "NOT SENT"); if (r.ok) setTimeout(() => { unmake(); }, 1400); else $("mkyes").disabled = false; }, () => { out.textContent = say("OFFLINE"); $("mkyes").disabled = false; });
}
/* the twelve weeks as thin bars, four stages told apart by spacing alone */
const bars = (c, wk, live) => { let o = "", n = 0; STAGES.forEach(([, len]) => { o += '<span class="stg">'; for (let i = 0; i < len && n < c.weeks.length; i++) { n++; o += live ? '<button class="bar" data-w="' + n + '" aria-label="' + n + ' ' + esc(c.weeks[n - 1].n) + '" aria-current="' + (n === wk) + '"><i></i></button>' : '<i' + (n === wk ? ' class="on"' : '') + '></i>'; } o += "</span>"; }); return o; };
const logo = () => { const src = keep.get("rmit-logo", ""); return /^data:image\//.test(src || "") ? '<img class="logo" src="' + esc(src) + '" alt="RMIT">' : ""; };
const card = c => { const w = c.weeks[0]; return '<button class="course" data-open="' + c.id + '" style="--c3:var(' + c.c[2] + ')"><span class="name">' + esc(c.name) + "</span>" + logo() + '<span class="plate">' + plate(c, 1) + '</span><span class="wk"><span>' + esc(w.q) + '</span></span><span class="bars" aria-hidden="true">' + bars(c, 1) + "</span></button>"; };
const drawGrid = () => { grid.innerHTML = Object.values(COURSES).map(card).join(""); };
/* one thing a week: its question. A tap on it opens what is behind it, a line at a time: what to do, what holds it, what it leaves you.
   The small marks under it say how much more there is; PRINT (or holding the question) makes the week's paper */
const ROWS = ["d", "l", "k"];
function renderWeek() {
  const c = COURSES[state.c], w = c.weeks[state.w - 1];
  board.style.setProperty("--c3", "var(" + c.c[2] + ")");
  $("blogo").innerHTML = logo(); const a = $("art"); if (w.deck) a.href = DECK(w.deck); else a.removeAttribute("href");
  a.innerHTML = plate(c, state.w) + (w.deck ? '<span class="to" aria-hidden="true">&#8599;</span>' : "");
  $("q").textContent = w.q; $("print").textContent = say("PRINT"); $("print").hidden = !(w.s && w.s.length);
  $("tabs").innerHTML = bars(c, state.w, true);
  game(c, state.w); setStep(0);
}
function setStep(n) {
  const c = COURSES[state.c], w = c.weeks[state.w - 1], have = ROWS.filter(k => w[k]); state.step = n;
  $("open").innerHTML = have.slice(0, Math.max(0, n + 1)).map(k => "<p>" + esc(w[k]) + "</p>").join("");
  $("more").innerHTML = have.map((_, i) => "<i" + (i <= n ? ' class="on"' : "") + "></i>").join("");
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
$("back").addEventListener("click", close);
$("tabs").addEventListener("click", e => { const b = e.target.closest("[data-w]"); if (b) go(+b.dataset.w); });
const step = () => { const n = ROWS.filter(k => COURSES[state.c].weeks[state.w - 1][k]).length; setStep(state.step >= n - 1 ? 0 : state.step + 1); };
/* the question: a tap goes deeper a line; held, the week's paper opens to be made */
let held = null, long = false; const q = $("q");
q.addEventListener("pointerdown", () => { long = false; clearTimeout(held); held = setTimeout(() => { long = true; make(); if (navigator.vibrate) navigator.vibrate(12); }, 600); });
["pointerup", "pointerleave", "pointercancel"].forEach(e => q.addEventListener(e, () => clearTimeout(held)));
q.addEventListener("click", () => { if (long) { long = false; return; } step(); });
q.addEventListener("contextmenu", e => e.preventDefault());
q.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); step(); } else if (e.key === "p") { e.preventDefault(); make(); } });
let sx = null, sy = 0; const wkEl = document.querySelector(".week");
wkEl.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
wkEl.addEventListener("touchend", e => { if (sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(state.w + (dx < 0 ? 1 : -1)); }, { passive: true });
$("print").addEventListener("click", make); $("more").addEventListener("click", step);
$("mkx").addEventListener("click", unmake); $("mkb").addEventListener("click", () => mkGo(-1)); $("mkn").addEventListener("click", () => mkGo(1));
document.addEventListener("keydown", e => { if (board.hidden) return; if (!$("mk").hidden) { if (e.key === "Escape") unmake(); return; } if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(state.w + 1); else if (e.key === "ArrowLeft") go(state.w - 1); });
addEventListener("hashchange", route);
load();
})();
