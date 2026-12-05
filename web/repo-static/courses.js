/* COURSES (/courses): the course cards. Each course a plate and its weeks; a card opens into a board: the plate, the week (its question, four
   lines, the slip), TOUR and PRINT, the slides, the weeks at the foot by their marks. The weeks are kept in admin (WORDS > COURSES), never
   here; this phone keeps the last it had, so the cards open offline. PRINT sends the week's slip to the printer through the one print engine */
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
  fetch("/api/settings", { cache: "no-store" }).then(r => r.ok ? r.json() : {}).then(j => { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } let o = null; try { o = j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } Q = T ? T.settle(o, null) : null; if (!board.hidden) renderWeek(); }).catch(() => {});
  fetch("/api/courses", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (!j || !Array.isArray(j.courses)) return; keep.set("da.courses.v1", j.courses); const was = board.hidden ? null : [state.c, state.w]; use(j.courses); drawGrid(); if (was && COURSES[was[0]]) { state.w = Math.min(was[1], COURSES[was[0]].weeks.length); renderWeek(); } else route(); }).catch(() => {});
}
/* each week can hold its own small game later: window.NGCOURSE.games["sis-3"] = (el, week, course) => { … }. None yet */
const NG = window.NGCOURSE = window.NGCOURSE || { games: {} };
function game(c, wk) { const el = document.getElementById("game"); if (!el) return; el.innerHTML = ""; const g = NG.games && NG.games[c.id + "-" + wk]; if (typeof g === "function") try { g(el, c.weeks[wk - 1], c); } catch (e) { el.innerHTML = ""; } }
/* the slip to the printer: its lines in mono at the printer's width, solid black, sent as a print as the class card sends its slips */
function send() {
  const c = COURSES[state.c], w = c && c.weeks[state.w - 1], out = document.getElementById("say"); if (!w || !T) return; out.textContent = "· · ·";
  const go = () => {
  const Wd = 512, M = 16, cv = document.createElement("canvas"); cv.width = Wd; cv.height = 12000; const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, Wd, cv.height); x.fillStyle = "#000"; x.textBaseline = "top";
  let y = 12; const fs = 19, lh = 28, font = "500 " + fs + "px Plex, monospace"; x.font = font; const cols = Math.floor((Wd - 2 * M) / x.measureText("M").width);
  x.font = "600 19px Plex, monospace"; x.fillText(c.name.slice(0, cols), M, y); y += 30; x.fillRect(M, y, Wd - 2 * M, 3); y += 18; x.font = font;
  w.s.forEach(l => { l = String(l || ""); if (!l.trim()) { y += lh; return; } for (let i = 0; i < l.length; i += cols) { x.fillText(l.slice(i, i + cols), M, y); y += lh; } }); y += 36;
  const o = document.createElement("canvas"); o.width = Wd; o.height = Math.ceil(y / 8) * 8; o.getContext("2d").drawImage(cv, 0, 0);
  const opts = Object.assign(T.opts(Q || T.settle(null, null)), { grey: false }), code = "DA-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 32]).join("");
  const body = { kind: "record", code, body: JSON.stringify({ type: "course", c: c.id, w: state.w }), lat: -37.8136, lng: 144.9631, dest: keep.get("da.to", "novelglobal") || "novelglobal", escpos: btoa(atob(T.raster(T.solid(o, 150), opts))), thumb: T.thumb(o), from: "courses", stage: "courses" };
  fetch("/api/stories", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(r => { out.textContent = say(r.ok ? "SENT" : "NOT SENT"); }, () => { out.textContent = say("OFFLINE"); }); };
  (document.fonts && document.fonts.load ? document.fonts.load("500 19px Plex").catch(() => {}) : Promise.resolve()).then(go);
}
/*PLATE*/
const esc = s => String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
const $ = id => document.getElementById(id);
const grid = $("grid"), board = $("board"), home = $("home");
const state = { c: null, w: 1, step: -1 };
/* the twelve weeks as thin bars, four stages told apart by spacing alone */
const bars = (c, wk, live) => { let o = "", n = 0; STAGES.forEach(([, len]) => { o += '<span class="stg">'; for (let i = 0; i < len && n < c.weeks.length; i++) { n++; o += live ? '<button class="bar" data-w="' + n + '" aria-label="' + n + ' ' + esc(c.weeks[n - 1].n) + '" aria-current="' + (n === wk) + '"><i></i></button>' : '<i' + (n === wk ? ' class="on"' : '') + '></i>'; } o += "</span>"; }); return o; };
const logo = () => { const src = keep.get("rmit-logo", ""); return /^data:image\//.test(src || "") ? '<img class="logo" src="' + esc(src) + '" alt="RMIT">' : ""; };
const card = c => { const w = c.weeks[0]; return '<button class="course" data-open="' + c.id + '" style="--c3:var(' + c.c[2] + ')"><span class="name">' + esc(c.name) + "</span>" + logo() + '<span class="plate">' + plate(c, 1) + '</span><span class="wk"><span>' + esc(w.q) + '</span></span><span class="bars" aria-hidden="true">' + bars(c, 1) + "</span></button>"; };
const drawGrid = () => { grid.innerHTML = Object.values(COURSES).map(card).join(""); };
/* one thing a week: its question. Asked again (a tap on it, or TOUR), what is behind it comes a line at a time: what to do, what prints
   (and the slip with it), what holds it, what it leaves you. No headings; the order is the meaning */
const ROWS = ["d", "p", "l", "k"];
function renderWeek() {
  const c = COURSES[state.c], w = c.weeks[state.w - 1];
  board.style.setProperty("--c3", "var(" + c.c[2] + ")");
  $("blogo").innerHTML = logo(); $("say").textContent = ""; const a = $("art"); if (w.deck) a.href = DECK(w.deck); else a.removeAttribute("href");
  $("art").innerHTML = plate(c, state.w);
  $("q").textContent = w.q;
  const s = $("slip"); s.className = "slip"; s.hidden = true; s.innerHTML = w.s.map(l => "<div>" + (esc(l) || "&nbsp;") + "</div>").join("");
  $("tabs").innerHTML = bars(c, state.w, true);
  game(c, state.w); setStep(-1);
}
let printTimer = null;
function printSlip() { const s = $("slip"), lines = [...s.children]; clearInterval(printTimer); s.hidden = false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { s.className = "slip"; return; }
  s.className = "slip printing"; let i = 0; printTimer = setInterval(() => { if (i >= lines.length) { clearInterval(printTimer); return; } lines[i++].classList.add("on"); }, 110); }
function setStep(n) {
  const c = COURSES[state.c], w = c.weeks[state.w - 1]; state.step = n;
  $("open").innerHTML = ROWS.slice(0, Math.max(0, n + 1)).map(k => w[k] ? "<p>" + esc(w[k]) + "</p>" : "").join("");
  if (n === 1) printSlip(); if (n < 0) { $("slip").hidden = true; clearInterval(printTimer); }
}
const hashTo = () => { const h = "#" + state.c + "-" + state.w; if (location.hash !== h) history.replaceState(null, "", h); };
function open(cid, wk) {
  state.c = cid; state.w = Math.min(COURSES[cid].weeks.length, Math.max(1, wk || 1)); renderWeek();
  board.hidden = false; home.inert = true; document.body.style.overflow = "hidden"; hashTo(); $("back").focus({ preventScroll: true });
}
function close() { board.hidden = true; home.inert = false; document.body.style.overflow = ""; clearInterval(printTimer); history.replaceState(null, "", location.pathname + location.search); const t = grid.querySelector('[data-open="' + state.c + '"]'); if (t) t.focus(); }
function route() { const m = /^#([a-z0-9-]{1,20})-(\d{1,2})$/.exec(location.hash); if (m && COURSES[m[1]]) open(m[1], +m[2]); else if (!board.hidden) close(); }
const go = n => { const c = COURSES[state.c]; if (n < 1 || n > c.weeks.length) return; state.w = n; renderWeek(); hashTo(); };
grid.addEventListener("click", e => { const t = e.target.closest("[data-open]"); if (t) open(t.dataset.open, 1); });
$("back").addEventListener("click", close);
$("tabs").addEventListener("click", e => { const b = e.target.closest("[data-w]"); if (b) go(+b.dataset.w); });
const step = () => setStep(state.step >= 3 ? -1 : state.step + 1);
/* the question: a tap goes deeper a line; held, the week's slip prints */
let held = null, long = false; const q = $("q");
q.addEventListener("pointerdown", () => { long = false; clearTimeout(held); held = setTimeout(() => { long = true; printSlip(); send(); if (navigator.vibrate) navigator.vibrate(12); }, 600); });
["pointerup", "pointerleave", "pointercancel"].forEach(e => q.addEventListener(e, () => clearTimeout(held)));
q.addEventListener("click", () => { if (long) { long = false; return; } step(); });
q.addEventListener("contextmenu", e => e.preventDefault());
q.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); step(); } else if (e.key === "p") { printSlip(); send(); } });
document.addEventListener("keydown", e => { if (board.hidden) return; if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(state.w + 1); else if (e.key === "ArrowLeft") go(state.w - 1); });
addEventListener("hashchange", route);
load();
})();
