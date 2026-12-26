
/* ════════════════════════════════════════════════════════════════════
   SHARED — the stories people send, shown to everyone once approved; DIRECT ACTION to a partner place's printer;
   RECEIVE by the code printed on a slip. The app stands without the server: what was last fetched is kept on this
   device, and what cannot be sent yet waits in an outbox until there is a signal.
   ════════════════════════════════════════════════════════════════════ */
const API = '/api';
/* the partner places, each with its entry in places.js: where DIRECT ACTION can send a slip to print */
const PARTNERS = (window.DA_PARTNERS || []).map(p => { const pl = PLACES.find(x => x.partner === p.id) || {}; return { ...p, n: pl.n || p.id, sub: pl.sub || '', addr: pl.addr || '', url: pl.url || '', what: pl.what || '', lat: +pl.lat, lng: +pl.lng, paper: String(p.paper || 58) }; }).filter(p => Number.isFinite(p.lat));
const MASTER = window.DA_MASTER ? { id: window.DA_MASTER.id, n: window.DA_MASTER.n, sub: '', paper: String(window.DA_MASTER.paper || 80), printer: true } : null;   /* novel.global's own printer */
const partnerOf = id => PARTNERS.find(p => p.id === id) || (MASTER && MASTER.id === id ? MASTER : null);
const SHARED = store.get('da.shared.v1', { t: 0, list: [] });   /* the stories shown to everyone, as last fetched */
const SENT = store.get('da.sent.v1', {});                       /* what this device sent: code → where, and how far it has got */
const OUTBOX = store.get('da.outbox.v1', []);                   /* what could not be sent yet */
const PSTATE = store.get('da.partners.v1', {});                 /* each partner's printer, as last heard */
const saveSent = () => store.set('da.sent.v1', SENT);
async function apiJSON(path, opt = {}) {
  const r = await fetch(API + path, { ...opt, headers: { 'content-type': 'application/json', ...(opt.headers || {}) } });
  if (r.status === 204) return null; const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || String(r.status)), { status: r.status, wait: j.wait }); return j;
}
const b64bytes = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

/* ───────── what everyone sees: approved stories, as signals like any other; approved records, on the map ───────── */
function sharedSignal(x) {
  try {
    const s = unpackSignal(x.body);
    return { ...s, key: 'sh:' + x.id, shared: true, sid: x.id, dest: x.dest || '', at: x.at || s.at, star: !!x.star, printed: +x.printed || 0, ...(x.here ? { here: true } : {}), ...(x.photo ? { photo: `${API}/photos/${x.id}`, img: { k: 'own', a: (s.img && s.img.a) || '' } } : {}) };
  } catch (e) { return null; }
}
function sharedRecord(x) {
  try {
    const d = JSON.parse(x.body); const hum = ['need', 'offer', 'event', 'injured', 'lost', 'dead'].includes(d.type); if (!PLACED.has(d.type)) return null;
    const tx = d.tx && d.tx.n ? { id: null, n: d.tx.n, cn: d.tx.cn || d.tx.n, ic: d.tx.ic || 'Animalia', th: !!d.tx.th, na: !d.tx.intro, intro: !!d.tx.intro } : undefined;
    const o = { id: 'r:' + x.id, comm: true, shared: true, hid: x.code, hum, kind: d.type, lat: +d.lat, lng: +d.lng, b: hum ? 0 : tx ? undefined : 5, at: x.at, t: new Date(x.at).toISOString(), age: Math.round((Date.now() - x.at) / 864e5), rare: 0.5, d: isoDay(new Date(x.at)), title: d.text || (tx ? tx.cn : ''), said: d.text || '', who: d.who || '', n: +d.n || 0, tx, ...(d.g ? { g: d.g } : {}), ...(x.photo ? { photo: `${API}/photos/${x.id}` } : {}) };
    if (d.type === 'event') Object.assign(o, { isEvent: true, start: Date.parse(d.start) || null });
    return Number.isFinite(o.lat) && Number.isFinite(o.lng) ? o : null;
  } catch (e) { return null; }
}
/* a story approved before CONFIG.SHARED_SINCE was made while the site was being built: it is not shown, here or anywhere */
const SHARED_SINCE = Date.parse(CONFIG.SHARED_SINCE || '') || 0;
const sharedNow = x => x.kind !== 'story' || (+x.at || 0) > SHARED_SINCE;
function applyShared() {
  S.shared = SHARED.list.filter(x => x.kind === 'story' && sharedNow(x)).map(sharedSignal).filter(x => x && !(x.pin && x.pin.cn === 'NOTE'));   /* a message sent before messages were private */
  const recs = [...SHARED.list.filter(x => x.kind === 'record').map(sharedRecord).filter(Boolean), ...SHARED.list.filter(x => x.kind === 'cells').flatMap(packRecords)];
  for (const o of S.community.filter(x => x.shared)) S.byId.delete(o.id);
  S.community = [...S.community.filter(x => !x.shared), ...recs]; for (const o of recs) S.byId.set(o.id, o);
  derive(); refresh();
}
async function loadShared() {
  try { const j = await apiJSON('/stories'); SHARED.t = Date.now(); SHARED.list = (j && j.stories) || []; store.set('da.shared.v1', SHARED); } catch (e) { /* no signal: the last answer stands */ }
  applyShared();
}

/* ───────── DIRECT ACTION: the slip sent to a partner place's printer, or to the board alone. Either way it waits for approval ───────── */
/* an own photograph made small enough to send: re-encoded here, which also drops where and how it was taken */
async function photoToSend(src) {
  try { const im = await loadImage(src); for (const [N, q] of [[800, 0.8], [640, 0.72], [480, 0.65]]) { const k = Math.min(1, N / Math.max(im.naturalWidth, im.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', q); if (u.length < 400e3) return u; } } catch (e) { /* no photograph, then */ }
  return null;
}
/* sent with this phone's three characters (made by the base on first use), so its maker can find and take it down */
async function post(payload) { const who = store.get('da.who', ''); if (/^(?:[A-HJ-NP-Z2-9]{3}|[A-HJ-NP-Z2-9]{6})$/.test(who)) payload.who = who; if (!payload.once) payload.once = [...crypto.getRandomValues(new Uint8Array(12))].map(n => (n + 256).toString(16).slice(1)).join(''); payload.from = payload.from || (/portfolio/.test(location.pathname) ? 'portfolio' : 'studio'); return apiJSON('/stories', { method: 'POST', body: JSON.stringify({ ...payload, ref: undefined }) }); }
/* bytes, when given, are the strip as drawn in the print shop: what the printer lays down */
async function directAction(s0, dest, bytes, kind = 'story') {
  /* a place someone marked themselves, perhaps a garden, goes out to about 100 m; a sighting from iNaturalist is already public */
  const s = s0.pin && !s0.pin.id ? { ...s0, pin: { ...s0.pin, lat: +(+s0.pin.lat).toFixed(3), lng: +(+s0.pin.lng).toFixed(3) } } : s0;
  const p = dest && dest !== 'mesh' ? partnerOf(dest) : null;
  /* a line for the mesh only when the mesh is where it was sent: a print on 80 mm (or a message) is paper alone, and never waits on the radio */
  const payload = { kind, code: s.code, body: packSignal(s), lat: +s.pin.lat, lng: +s.pin.lng, dest: p ? p.id : dest === 'mesh' ? 'mesh' : '', ...(dest === 'mesh' ? { mesh: meshText(s) } : {}) };
  if (p) { try { payload.escpos = b64bytes(bytes || await escpos(s, p.paper)); } catch (e) { /* the words go without the bytes */ } }
  const own = s.img && s.img.k === 'own' ? sigSrc(s, false) : ''; if (own && /^data:/.test(own)) { const ph = await photoToSend(own); if (ph) payload.photo = ph; }
  SENT[s.code] = { dest: payload.dest, status: 'sending', at: Date.now() }; saveSent(); tie(2);
  try { const j = await post(payload); SENT[s.code] = { ...SENT[s.code], id: j.id, status: j.status, job: j.job ? j.job.status : null }; if (payload.dest === 'mesh') store.set('da.aura.mesh', 1); }
  catch (e) {
    if (e.status) { delete SENT[s.code]; saveSent(); throw e; }
    OUTBOX.push(payload); payload.ref = s.key; store.set('da.outbox.v1', OUTBOX); SENT[s.code].status = 'outbox'; flushLater(60e3);   /* no signal: it goes when there is one */
  }
  saveSent(); return SENT[s.code];
}
/* a record placed on the map, shared: what it is and where, its photograph; never its contact */
async function shareRecord(o) {
  const e = o.ev || {}; const d = e.data || {}; const dp = o.kind === 'need' ? 3 : 4;
  const rec = { type: o.kind, lat: +(+o.lat).toFixed(dp), lng: +(+o.lng).toFixed(dp), text: d.text || '', ...(d.tx ? { tx: d.tx } : {}), ...(d.g ? { g: d.g } : {}), ...(d.n ? { n: d.n } : {}), ...(d.start ? { start: d.start } : {}), ...(o.who ? { who: o.who } : {}) };
  const code = codeFor(`${e.key}|record`); const payload = { kind: 'record', code, body: JSON.stringify(rec), lat: rec.lat, lng: rec.lng, dest: '' };
  if (o.photo) { const ph = await photoToSend(o.photo); if (ph) payload.photo = ph; }
  const key = 'rec:' + e.key; SENT[key] = { code, status: 'sending', at: Date.now() }; saveSent();
  try { const j = await post(payload); SENT[key] = { ...SENT[key], id: j.id, status: j.status }; }
  catch (err) { if (err.status) { delete SENT[key]; saveSent(); throw err; } OUTBOX.push(payload); payload.ref = e.key; store.set('da.outbox.v1', OUTBOX); SENT[key].status = 'outbox'; flushLater(60e3); }
  saveSent(); return SENT[key];
}
/* one at a time, never two rounds at once (each would print), each let go the moment it has gone. Asked to wait, a full queue or still no
   signal: it stays, and is tried again; only a plain no takes it out, and its line with it */
let flushing = false, flushT = 0;
const flushLater = ms => { clearTimeout(flushT); flushT = setTimeout(flushOutbox, ms); };
async function flushOutbox() {
  if (flushing || !OUTBOX.length || !navigator.onLine) return; flushing = true; const letGo = p => { OUTBOX.splice(OUTBOX.indexOf(p), 1); store.set('da.outbox.v1', OUTBOX); };
  try { while (OUTBOX.length) {
    const payload = OUTBOX[0], key = Object.keys(SENT).find(k => (k === payload.code || SENT[k].code === payload.code) && SENT[k].status === 'outbox');
    /* taken away while it waited: it does not go */
    if (payload.ref && ledger.local.some(x => x && x.type === 'redact' && x.ref === payload.ref)) { letGo(payload); if (key) delete SENT[key]; saveSent(); continue; }
    try { const j = await post(payload); letGo(payload); if (key) SENT[key] = { ...SENT[key], id: j.id, status: j.status, job: j.job ? j.job.status : null }; }
    catch (e) { if (!e.status || e.status === 429 || e.status >= 500) { flushLater(e.wait ? e.wait * 1000 + 500 : 60e3); break; } letGo(payload); if (key) delete SENT[key]; }
    saveSent(); } } finally { flushing = false; }
  saveSent(); refreshSent();
}
addEventListener('online', () => flushOutbox());
/* how far each slip sent from here has got: waiting, shown, refused; held, queued, printing, printed */
async function checkSent() {
  const open = Object.entries(SENT).filter(([, v]) => v.id && (v.status === 'waiting' || (v.job && !['printed', 'failed', 'expired'].includes(v.job))) && Date.now() - v.at < 8 * 864e5);
  let changed = false;
  for (const [k, v] of open.slice(0, 12)) {
    try { const r = await apiJSON('/receipts/' + v.id); const job = r.job ? r.job.status : null; if (r.status !== v.status || job !== v.job) { SENT[k] = { ...v, status: r.status, job, ahead: r.job ? r.job.ahead : 0 }; changed = true; if (r.status === 'shown') loadShared(); } } catch (e) { if (e.status === 404) { delete SENT[k]; changed = true; } }
  }
  if (changed) { saveSent(); refreshSent(); }
}
/* a slip on its way, sent today, is looked at every twenty seconds while the page is in view: its light turns green soon after
   it prints, not at the next refresh of the map */
setInterval(() => { if (!document.hidden && Object.values(SENT).some(v => v.id && (v.status === 'waiting' || (v.job && !['printed', 'failed', 'expired'].includes(v.job))) && Date.now() - v.at < 864e5)) checkSent(); }, 20000);
/* the site's own settings, as they are now */
/* every poster shown on the site, as designed, for the wall (one's own, kept here, are already on it) */
let SITE_POSTERS = [];
async function loadSitePosters() {
  try { const j = await apiJSON('/posters'); const mine = new Set(Object.values(SENT).map(v => v.id)); const next = (j.posters || []).filter(p => !mine.has(p.id)).map(p => ({ id: 'w' + p.id, site: true, code: p.code, at: p.at, said: p.said, quiet: p.quiet, img: '/api/posters/' + encodeURIComponent(p.id) }));
    if (JSON.stringify(next.map(p => [p.id, p.said, p.quiet])) !== JSON.stringify(SITE_POSTERS.map(p => [p.id, p.said, p.quiet]))) { SITE_POSTERS = next; if (S.view === 3) { showGallery(true); flowFill(); } } } catch (e) { /* the wall as it was */ }
}
async function loadSettings() {
  try { const j = await apiJSON('/settings'); if (j && typeof j.exampleEdit === 'boolean' && j.exampleEdit !== !!CFG.exampleEdit) { CFG.exampleEdit = j.exampleEdit; store.set('da.cfg.v1', CFG); if (cv && boardId === 'b00') exFrame(); }
    /* the example shown or hidden on the approval page: BOARD 00 and its poster on the wall come and go with it */
    if (j && typeof j.blogShow === 'boolean') CFG.blogShow = j.blogShow;
    if (j && typeof j.exampleShow === 'boolean' && j.exampleShow !== (CFG.exampleShow !== false)) { CFG.exampleShow = j.exampleShow; store.set('da.cfg.v1', CFG); derive(); if (boardId === 'b00' && !exShown()) { const b = BOARDS.find(x => !x.ex); if (b) await switchBoard(b.id); } if (S.view === 1 || S.view === 3) refreshPanel(); }
    if (j && typeof j.lifeLock === 'boolean' && j.lifeLock !== CFG.lifeLock) { CFG.lifeLock = j.lifeLock; store.set('da.cfg.v1', CFG); if (S.view === 0) refreshPanel(); if (S.mapReady) { life.redraw(); life.moved(); } }
    /* the portfolio's Sources, as rewritten on the approval page */
    if (j && typeof j.sources === 'string' && j.sources !== (CFG.sources || '')) { CFG.sources = j.sources; store.set('da.cfg.v1', CFG); if (S.view === 3) refreshPanel(); }
    /* the first board's words, as rewritten on the approval page */
    if (j && typeof j.template === 'string' && j.template !== (CFG.template || '')) { CFG.template = j.template; store.set('da.cfg.v1', CFG); } } catch (e) { /* as last heard */ }
}
/* the printers, as they are now */
async function loadPartners() {
  try { const j = await apiJSON('/partners'); for (const p of (j && j.partners) || []) PSTATE[p.id] = { name: p.name, ready: !!(p.ready || p.live), heard: !!p.ready, paired: p.paired, mesh: p.mesh, queued: p.queued, printed: p.printed, t: Date.now() }; store.set('da.partners.v1', PSTATE); if (S.mapReady) life.redraw(); } catch (e) { /* as last heard */ }
  return PSTATE;
}
/* a slip's status, in a label */
function sentWord(s) {
  const v = SENT[s.code]; const d = v && v.dest ? v.dest : s.dest || ''; const p = d && d !== 'mesh' ? partnerOf(d) : null; const at = p ? p.n.toUpperCase() : d === 'mesh' ? 'THE MESH' : 'THE BOARD';
  if (!v) return s.shared ? (p ? `SHOWN · SENT TO ${at}` : 'SHOWN ON THE BOARD') : '';
  if (v.status === 'sending') return `SENDING · ${at}`;
  if (v.status === 'outbox') return `NO SIGNAL · SENDS WHEN THERE IS · ${at}`;
  if (v.status === 'refused') return 'NOT SHOWN';
  if (v.job === 'printed') return `PRINTED · ${at}`;
  if (v.job === 'printing') return `PRINTING · ${at}`;
  if (v.job === 'queued') return `IN THE QUEUE${v.ahead ? ` · ${v.ahead} AHEAD` : ''} · ${at}`;
  if (v.job === 'failed' || v.job === 'expired') return `NOT PRINTED · ${at}`;
  return v.status === 'shown' ? `SHOWN · ${at}` : `WAITING FOR APPROVAL · ${at}`;
}
/* anything showing a slip's status is redrawn when it changes */
function refreshSent() { if (S.issued && face === 'signal') fillSentLine(S.issued); refreshPanel(); }

/* ───────── RECEIVE: a code printed on a slip brings its story up, from this device or the board ───────── */
const codeIn = t => { const m = String(t || '').toUpperCase().replace(/[\s_.]/g, '').match(/^DA-?([0-9A-Z]{4})$/); return m ? 'DA-' + m[1].replace(/O/g, '0').replace(/[IL]/g, '1') : ''; };
async function receiveCode(code) {
  const have = S.signals.find(x => x.code === code); if (have) { openSignal(have.key); return have; }
  try {
    const j = await apiJSON('/stories/' + code); if (!j || !j.story) throw Object.assign(new Error('none'), { status: 404 });
    SHARED.list = [j.story, ...SHARED.list.filter(x => x.id !== j.story.id)]; store.set('da.shared.v1', SHARED); applyShared();
    const s = S.signals.find(x => x.code === code); if (s) { snd.pluck(0.4, 0); openSignal(s.key); } return s || null;
  } catch (e) { toast(e.status === 404 ? `${code} · NOT FOUND` : 'NO SIGNAL'); nudge($('#rx-t')); return null; }
}
