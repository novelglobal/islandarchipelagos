/* THE GROUND PHOTOGRAPHED: LINZ's open aerial surveys (CC BY 4.0), six of them from 1984 on (1992's has a hole over the farm), read straight from its public store a square at
   a time: each file's index first (32 KB), then only the 512 px squares in view. Every square seen is kept for no signal.
   Used by /farm and /pinetum. Nothing is sent but the square asked for */
(function (root) {
  'use strict';
  const HOST = 'https://nz-imagery.s3-ap-southeast-2.amazonaws.com/manawatu-whanganui/';
  /* year, survey, sheet scale. The sheets are LINZ's: 24 by 36 km a map, cut in tens (5000) or fives (10000) */
  const YEARS = [[2026, 'manawatu-whanganui_2025-2026_0.2m', 5000], [2022, 'manawatu-whanganui_2021-2022_0.3m', 5000], [2016, 'manawatu-whanganui_2015-2016_0.3m', 5000], [2011, 'manawatu-whanganui_2010-2011_0.4m', 5000], [1999, 'manawatu-whanganui_hawkes-bay_sn12541_1999_0.75m', 10000], [1984, 'manawatu-whanganui_sn8316_1984_0.4m', 5000]];
  const OX = 1828000, OY = 5622000, ROWS = ['BK', 'BL', 'BM'], SZ = { 5000: [2400, 3600], 10000: [4800, 7200] };

  /* latitude and longitude to New Zealand Transverse Mercator (GRS80, 173 E, 0.9996), to the millimetre */
  function nztm(la, lo) { const a = 6378137, f = 1 / 298.257222101, e2 = 2 * f - f * f, k0 = 0.9996, p = la * Math.PI / 180, dl = (lo - 173) * Math.PI / 180, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p), e4 = e2 * e2, e6 = e4 * e2;
    const A0 = 1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256, A2 = 3 / 8 * (e2 + e4 / 4 + 15 * e6 / 128), A4 = 15 / 256 * (e4 + 3 * e6 / 4), A6 = 35 * e6 / 3072, m = a * (A0 * p - A2 * Math.sin(2 * p) + A4 * Math.sin(4 * p) - A6 * Math.sin(6 * p));
    const rho = a * (1 - e2) / Math.pow(1 - e2 * s * s, 1.5), nu = a / Math.sqrt(1 - e2 * s * s), q = nu / rho, w = dl * c, w2 = w * w, t2 = t * t;
    const E = 1600000 + k0 * nu * w * (1 + w2 / 6 * (q - t2) + w2 * w2 / 120 * (4 * q * q * q * (1 - 6 * t2) + q * q * (1 + 8 * t2) - q * 2 * t2 + t2 * t2));
    const N = 10000000 + k0 * (m + nu * t * w2 / 2 * (1 + w2 / 12 * (4 * q * q + q - t2) + w2 * w2 / 360 * (8 * q * q * q * q * (11 - 24 * t2) - 28 * q * q * q * (1 - 6 * t2) + q * q * (1 - 32 * t2) - q * 2 * t2 + t2 * t2)));
    return [E, N]; }
  /* the sheet a place is on */
  function sheet(e, n, sc) { const i = Math.floor((e - OX) / 24000), j = Math.floor((OY - n) / 36000), [w, h] = SZ[sc], x = Math.floor((e - OX - i * 24000) / w), y = Math.floor((OY - n - j * 36000) / h), d = v => String(v + 1).padStart(2, '0'); return ROWS[j] ? ROWS[j] + (35 + i) + '_' + sc + '_' + d(y) + d(x) : null; }

  /* a cloud-ready TIFF's own index: each level's size, and where each of its squares lies in the file */
  function index(buf) { const v = new DataView(buf), le = v.getUint16(0) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le), big = u16(2) === 43, u64 = p => le ? u32(p) + u32(p + 4) * 4294967296 : u32(p) * 4294967296 + u32(p + 4), SZT = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8 };
    if (!big && u16(2) !== 42) throw new Error('tiff'); const L = []; let at = big ? u64(8) : u32(4), org = null, px = 0;
    while (at && at + 8 < v.byteLength) { const n = big ? u64(at) : u16(at), o = { need: 0 }; let p = at + (big ? 8 : 2); if (p + n * (big ? 20 : 12) + 8 > v.byteLength) { o.need = p + n * (big ? 20 : 12) + 8; L.push(o); break; }
      for (let i = 0; i < n; i++, p += big ? 20 : 12) { const tag = u16(p), ty = u16(p + 2), c = big ? u64(p + 4) : u32(p + 4), len = (SZT[ty] || 1) * c, inl = big ? 8 : 4, q = len <= inl ? p + (big ? 12 : 8) : big ? u64(p + 12) : u32(p + 8), one = k => ty === 3 ? u16(q + k * 2) : ty === 4 ? u32(q + k * 4) : ty === 16 ? u64(q + k * 8) : ty === 12 ? v.getFloat64(q + k * 8, le) : 0;
        if (![256, 257, 322, 324, 325, 259, 33550, 33922].includes(tag)) continue; if (q + len > v.byteLength) { o.need = Math.max(o.need, q + len); continue; }
        if (tag === 256) o.w = one(0); else if (tag === 257) o.h = one(0); else if (tag === 322) o.t = one(0); else if (tag === 259) o.c = one(0); else if (tag === 324) o.at = Array.from({ length: c }, (_, k) => one(k)); else if (tag === 325) o.n = Array.from({ length: c }, (_, k) => one(k)); else if (tag === 33550) px = one(0); else org = [one(3), one(4)]; }
      L.push(o); at = big ? u64(p) : u32(p); }
    const W = L[0].w; return { org, L: L.map(o => ({ ...o, m: px * W / (o.w || W), cols: Math.ceil((o.w || 0) / (o.t || 1)), rows: Math.ceil((o.h || 0) / (o.t || 1)) })), need: Math.max(...L.map(o => o.need)) }; }

  const CN = 'conifers-air-v1', KEEP = 900, HD = {}, SQ = new Map(); let bad = 0, kept = 0;
  const cache = () => typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(CN).catch(() => null);
  /* a run of bytes, kept under its own name */
  function bytes(url, a, b, key, type) { key = '/farm-air/' + key; return cache().then(c => (c ? c.match(key) : Promise.resolve(null)).then(h => h ? h.blob() : fetch(url, { headers: { Range: 'bytes=' + a + '-' + (b - 1) }, referrerPolicy: 'no-referrer', credentials: 'omit' }).then(r => { if (r.status !== 206) throw new Error(r.status); return r.blob(); }).then(q => { q = new Blob([q], { type }); if (c) { c.put(key, new Response(q)).catch(() => {}); if (++kept % 60 === 0) c.keys().then(k => { k.slice(0, Math.max(0, k.length - KEEP)).forEach(x => c.delete(x)); }); } return q; }))); }
  function head(set, name) { const k = set + '/' + name, h = HD[k]; if (h) return h; const o = HD[k] = { ok: 0 }, url = HOST + set + '/rgb/2193/' + name + '.tiff', go = n => bytes(url, 0, n, k + '-' + n, 'application/octet-stream').then(b => b.arrayBuffer()).then(b => { const i = index(b); if (i.need > n && n < 1e6) return go(i.need + 4096); Object.assign(o, i, { url, ok: 1 }); });
    go(32768).then(() => { bad = 0; ping(); }, () => { bad++; setTimeout(() => { delete HD[k]; ping(); }, 6000 * Math.min(10, bad)); }); return o; }
  let ping = () => {}, YG = 0;
  function square(h, k, l, i) { const id = k + '-' + l + '-' + i; let s = SQ.get(id); if (s) { SQ.delete(id); SQ.set(id, s); return s; } const L = h.L[l]; s = { im: null }; SQ.set(id, s); bytes(h.url, L.at[i], L.at[i] + L.n[i], id, 'image/webp').then(b => { const u = URL.createObjectURL(b), im = new Image(); im.onload = () => { s.im = im; s.t = Date.now(); URL.revokeObjectURL(u); ping(); }; im.onerror = () => { URL.revokeObjectURL(u); }; im.src = u; }, () => { setTimeout(() => { SQ.delete(id); ping(); }, 5000); });
    if (SQ.size > 260) SQ.delete(SQ.keys().next().value); return s; }

  /* drawn under a map: ll(x, y) gives the latitude and longitude at a place on the screen. Says how many squares are still to come */
  function draw(g, W, H, dpr, year, ll) { const Y = YEARS.find(q => q[0] === year) || YEARS[0], set = Y[1], sc = Y[2], [w, h] = SZ[sc], at = (x, y) => nztm(...ll(x, y)), o = at(0, 0), a = at(W, 0), b = at(0, H), c = at(W, H);
    /* over one screen the two grids differ only by a turn and a scale */
    const ex = (a[0] - o[0]) / W, ey = (b[0] - o[0]) / H, nx = (a[1] - o[1]) / W, ny = (b[1] - o[1]) / H, dt = ex * ny - ey * nx, sx = (e, n) => [(ny * (e - o[0]) - ey * (n - o[1])) / dt, (-nx * (e - o[0]) + ex * (n - o[1])) / dt], m = Math.hypot(ex, nx) / dpr;
    const e0 = Math.min(o[0], a[0], b[0], c[0]), e1 = Math.max(o[0], a[0], b[0], c[0]), n0 = Math.min(o[1], a[1], b[1], c[1]), n1 = Math.max(o[1], a[1], b[1], c[1]); let wait = 0, got = 0; const T = [];
    for (let se = Math.floor((e0 - OX) / w); se <= Math.floor((e1 - OX) / w); se++) for (let sn = Math.floor((OY - n1) / h); sn <= Math.floor((OY - n0) / h); sn++) { const nm = sheet(OX + (se + 0.5) * w, OY - (sn + 0.5) * h, sc); if (!nm) continue; const f = head(set, nm); if (!f.ok) { wait++; continue; }
      let l = f.L.length - 1; while (l > 0 && f.L[l].m > m * 1.35) l--; const coarse = Math.min(f.L.length - 1, l + 3);
      for (const [q, want] of coarse > l ? [[coarse, 0], [l, 1]] : [[l, 1]]) { const L = f.L[q], z = L.t * L.m, x0 = Math.max(0, Math.floor((e0 - f.org[0]) / z)), x1 = Math.min(L.cols - 1, Math.floor((e1 - f.org[0]) / z)), y0 = Math.max(0, Math.floor((f.org[1] - n1) / z)), y1 = Math.min(L.rows - 1, Math.floor((f.org[1] - n0) / z));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * L.cols + x; if (!L.n[i]) continue; const s = square(f, set + '/' + nm, q, i); if (!s.im) { if (want) wait++; continue; } got++; T.push([want, s.im, f.org[0] + x * z, f.org[1] - y * z, L.m, s.t]); } } }
    T.sort((p, q) => p[0] - q[0]); g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    let young = 0; const t1 = Date.now(); for (const [, im, e, n, k, t] of T) { /* one just come in comes up out of the ground */ const q = Math.min(1, (t1 - t + 40) / 360); if (q < 1) young = 1; g.globalAlpha = q; const p = sx(e, n), i = sx(e + k, n), j = sx(e, n - k); g.setTransform(dpr * (i[0] - p[0]), dpr * (i[1] - p[1]), dpr * (j[0] - p[0]), dpr * (j[1] - p[1]), dpr * p[0], dpr * p[1]); /* a hair over, so no line shows between two squares */ g.drawImage(im, -0.25, -0.25, im.width + 0.5, im.height + 0.5); }
    g.restore(); if (young) { clearTimeout(YG); YG = setTimeout(ping, 60); } return { wait, got }; }
  /* the ground's own grain: past what the laser and the camera saw (about 25 cm), short blades of light and dark laid on the same
     metres of ground each time, so close to the ground stays ground and is never a smear. k(x metres, y metres) → screen */
  let GR = null; function grain(g, W, H, dpr, s, ox, oy) { const a = Math.max(0, Math.min(1, (s * dpr - 5) / 9)); if (a <= 0 || typeof document === 'undefined') return;
    if (!GR) { GR = document.createElement('canvas'); GR.width = GR.height = 512; const c = GR.getContext('2d'); let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647; c.lineCap = 'round';
      for (let i = 0; i < 5200; i++) { const x = R() * 512, y = R() * 512, l = 3 + R() * 9, t = -1.57 + (R() - 0.5) * 1.9, d = R() < 0.52; c.strokeStyle = d ? 'rgba(28,38,24,' + (0.10 + R() * 0.16) + ')' : 'rgba(255,252,232,' + (0.10 + R() * 0.17) + ')'; c.lineWidth = 0.8 + R() * 1.3; for (const u of x > 496 ? [0, -512] : x < 16 ? [0, 512] : [0]) for (const w of y < 16 ? [0, 512] : y > 496 ? [0, -512] : [0]) { c.beginPath(); c.moveTo(x + u, y + w); c.lineTo(x + u + Math.cos(t) * l, y + w + Math.sin(t) * l); c.stroke(); } } }
    const k = s / 26, p = g.createPattern(GR, 'repeat'); p.setTransform(new DOMMatrix([k, 0, 0, k, ox, oy])); g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = a * 0.85; g.fillStyle = p; g.fillRect(0, 0, W, H); g.restore(); }
  /* between two years: the earlier one whole, the later one coming through it. A year with nothing yet to show never covers one that has */
  const ASC = YEARS.map(y => y[0]).sort((a, b) => a - b); let OC = null;
  function mix(g, W, H, dpr, v, ll) { let i = ASC.length - 1; while (i > 0 && ASC[i] > v) i--; const a = ASC[i], b = ASC[i + 1], q = draw(g, W, H, dpr, a, ll); if (!b || v <= a) return q; const t = Math.min(1, (v - a) / (b - a)), w = Math.round(W * dpr), h = Math.round(H * dpr); if (!OC) OC = document.createElement('canvas'); if (OC.width !== w || OC.height !== h) { OC.width = w; OC.height = h; } const c = OC.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); const z = draw(c, W, H, dpr, b, ll);
    if (z.got) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = q.got ? t : 1; g.drawImage(OC, 0, 0); g.restore(); } return { wait: q.wait + z.wait, got: q.got + z.got }; }
  /* the years on one line, each where it falls in time: slid along by a finger, one photograph giving way to the next, and at rest on a year
     there is. The year itself, tapped, plays them all once. o: year, name, move(value), rest(year) */
  function line(el, o) { const A = ASC[0], Z = ASC[ASC.length - 1], pc = y => (y - A) / (Z - A) * 100; let v = o.year, run = 0; const near = x => ASC.reduce((p, y) => Math.abs(y - x) < Math.abs(p - x) ? y : p, ASC[0]);
    el.innerHTML = '<button type="button" class="yn"></button><div class="yt"><i class="yk"></i>' + ASC.map(y => '<i style="left:' + pc(y).toFixed(1) + '%"></i>').join('') + '<input type="range" min="' + A + '" max="' + Z + '" step="0.05"></div>'; const n = el.querySelector('.yn'), k = el.querySelector('.yk'), r = el.querySelector('input'); r.setAttribute('aria-label', o.name || '');
    const show = () => { const y = near(v); n.textContent = y; k.style.left = pc(v) + '%'; r.value = v; r.setAttribute('aria-valuetext', y); }, still = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), stop = () => { if (run) cancelAnimationFrame(run); run = 0; };
    /* said on the line itself while the years are playing */ const mark = on => el.classList.toggle('run', on);
    const glide = (to, ms, end) => { stop(); const a = v, t0 = performance.now(); if (still()) ms = 1; const f = t => { const q = Math.max(0, Math.min(1, (t - t0) / ms)), e = ms > 1000 ? q : 1 - Math.pow(1 - q, 3); v = a + (to - a) * e; show(); if (q < 1) { o.move(v); run = requestAnimationFrame(f); } else { run = 0; v = to; show(); end(); } }; run = requestAnimationFrame(f); }, rest = () => { const y = near(v); glide(y, Math.abs(y - v) < 0.1 ? 1 : 220, () => o.rest(y)); };
    r.addEventListener('pointerdown', () => { stop(); mark(false); }); r.addEventListener('input', () => { stop(); mark(false); v = +r.value; show(); o.move(v); }); r.addEventListener('change', () => { v = +r.value; rest(); });
    r.addEventListener('keydown', e => { const d = /Right|Up/.test(e.key) ? 1 : /Left|Down/.test(e.key) ? -1 : 0; if (!d) return; e.preventDefault(); const i = ASC.indexOf(near(v)) + d; if (ASC[i]) glide(ASC[i], 400, () => o.rest(ASC[i])); });
    /* each year held a moment, then on to the next */
    const play = i => { if (!ASC[i]) return; glide(ASC[i], i ? o.glide || 900 : 300, () => { o.move(v); run = 1; const t = setTimeout(() => { if (run === 1 && w === t) { if (ASC[i + 1]) play(i + 1); else { run = 0; mark(false); o.rest(ASC[i]); } } }, o.hold || 550); w = t; }); }; let w = 0;
    n.addEventListener('click', () => { if (run) { stop(); w = 0; mark(false); rest(); return; } mark(true); play(0); }); show(); return { stop() { mark(false); if (!run) return; stop(); w = 0; const y = near(v); v = y; show(); o.rest(y); }, set(y) { stop(); mark(false); v = y; show(); } }; }
  const AIR = { mix, line, grain, YEARS: YEARS.map(y => y[0]), nztm, sheet, index, draw, on(f) { ping = f; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = AIR; else root.AIR = AIR;
})(typeof self !== 'undefined' ? self : this);
