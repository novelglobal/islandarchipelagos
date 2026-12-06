/* a course's plates and marks. The mark: each week's idea in a line or two, the small black device a print carries. The plate: each week's
   own scene in its own colours, the sun crossing them week by week. Shared by /courses and the card faces */
const SIS = [
  /* stand where they are */ L => 'M200 206V168' + '" ' + L + '/><circle cx="200" cy="162" r="4" fill="var(--ink)',
  /* asked five times, each shorter */ L => [0, 1, 2, 3, 4].map(i => 'M' + (130 + i * 14) + ' ' + (222 + i * 14) + 'H' + (270 - i * 14)).join('') + '" ' + L,
  /* someone else's words */ L => 'M130 206Q200 150 270 206" ' + L + ' stroke-dasharray="2 5"/><circle cx="130" cy="206" r="4" fill="var(--ink)"/><circle cx="270" cy="206" r="4" fill="var(--ink)',
  /* what holds it down */ L => 'M24 206H170Q200 222 230 206H376" ' + L + '/><rect x="178" y="176" width="44" height="34" fill="var(--ink)',
  /* given and taken */ L => 'M150 190a20 20 0 1 0 .1 0M250 190a20 20 0 1 0 .1 0M170 176Q200 150 230 176M230 204Q200 230 170 204" ' + L,
  /* a long blank to fill */ L => 'M184 20V290M216 20V290M184 20H216" ' + L,
  /* the way across */ L => 'M24 206H200" ' + L + '/><path d="M200 206H376" ' + L + ' stroke-dasharray="6 6',
  /* where it fails */ L => 'M24 206H190L206 196M214 214L224 206H376" ' + L,
  /* six, some struck */ L => [0, 1, 2, 3, 4, 5].map(i => 'M150 ' + (150 + i * 16) + 'H' + ([250, 210, 250, 180, 240, 200][i])).join('') + '" ' + L,
  /* cut short */ L => 'M24 206H200M200 196V216" ' + L,
  /* twice the same */ L => 'M160 150H230V230H160ZM176 166H246V246H176Z" ' + L,
  /* back where it began */ L => 'M24 206H376" ' + L + '/><circle cx="80" cy="96" r="13" fill="none" stroke="var(--ink)" stroke-width="1.2'
];
const FAI = [
  /* a walk */ L => 'M40 240C90 210 120 260 170 232S250 200 290 236S350 250 370 224" ' + L,
  /* items, one under another */ L => [0, 1, 2, 3, 4, 5, 6].map(i => 'M178 ' + (128 + i * 18) + 'H' + (222 - (i % 3) * 8)).join('') + 'M170 114V256M230 114V256" ' + L,
  /* half filled, half left */ L => 'M150 140H250V250H150Z" ' + L + '/><rect x="150" y="140" width="50" height="110" fill="var(--ink)" opacity=".75',
  /* deeper each time */ L => [0, 1, 2, 3, 4].map(i => '<rect x="140" y="' + (130 + i * 24) + '" width="120" height="16" fill="var(--ink)" opacity="' + (0.12 + i * 0.2).toFixed(2) + '"/>').join('').slice(1) + '<path d="M0 0" ' + L,
  /* turned over */ L => 'M160 140H240L200 196ZM160 252H240L200 196" ' + L,
  /* said and heard */ L => 'M170 160A40 40 0 0 1 170 240M196 146A60 60 0 0 1 196 254M222 132A80 80 0 0 1 222 268" ' + L,
  /* what it costs */ L => [150, 158, 162, 172, 180, 184, 196, 202, 214, 218, 230, 240, 246].map((x, i) => 'M' + x + ' 150V' + (i % 4 ? 240 : 250)).join('') + '" ' + L,
  /* one of three */ L => 'M200 270V200M200 200L140 130M200 200V120M200 200L260 130" ' + L,
  /* six, no words */ L => [0, 1, 2, 3, 4, 5].map(i => 'M' + (82 + i * 42) + ' 180h34v44h-34Z').join('') + '" ' + L,
  /* the one that holds it */ L => 'M150 150H250V240H150Z" ' + L + '/><path d="M134 134H266V256H134Z" ' + L + ' opacity=".35',
  /* said large */ L => '<rect x="40" y="182" width="320" height="34" fill="var(--ink)"/>'.slice(1) + '<path d="M0 0" ' + L,
  /* let in */ L => 'M130 160H270V178A12 12 0 0 0 270 202V220H130V202A12 12 0 0 0 130 178Z" ' + L + '/><path d="M214 160V220" ' + L + ' stroke-dasharray="3 4'
];
/* each week its own colour world and scene, drawn in a hand's line over washes: [ground, ink, wash, wash, light]. Blueprint blue only on the
   two W.I.S.H. weeks (SIS 5, Fashion AI 6); no danger colours */
const PAL = {
  sis: [['#0F3A3D', '#EDE3C8', '#2F8F8A', '#4F7F86', '#E6D29A'], ['#2A2340', '#EFE8F6', '#7B67AE', '#C39BBD', '#F2D7A8'], ['#221F1B', '#F1E6CF', '#B48A3E', '#6E7B5B', '#E8C77E'],
    ['#D7DCD1', '#1D2520', '#7C8E66', '#8C979C', '#1D2520'], ['#1F3E86', '#EEF3FB', '#3E64B8', '#8FB0E8', '#F2F6FC'], ['#F2EDE2', '#141414', '#BDB5A6', '#8E877B', '#141414'],
    ['#DDD3E7', '#261D3A', '#9C86C4', '#C7B7DF', '#261D3A'], ['#3A2924', '#F0E2CD', '#8E5F52', '#C49A80', '#D9B55B'], ['#CCD5BA', '#212E1E', '#7E9461', '#A9B98C', '#F4F1DE'],
    ['#F1E5D9', '#2A2238', '#B6A1D6', '#E7CDBB', '#E2BF5E'], ['#2A2D31', '#E6E8EA', '#59616B', '#8C98A6', '#B9C7D3'], ['#10283A', '#EAD9B0', '#2F8F8A', '#4B6E8E', '#EAD9B0']],
  fai: [['#E9E6DF', '#1B1B1B', '#C35A6E', '#9AA0A6', '#C35A6E'], ['#2A1E2B', '#F2E7EE', '#C35A6E', '#6E4A66', '#FBFBF8'], ['#DEE4E0', '#17211F', '#2F7F74', '#9DB5AC', '#2F7F74'],
    ['#2B231D', '#EDE1D0', '#6E5645', '#A3896B', '#F4EBDD'], ['#E5DFEE', '#231D33', '#6B5A9C', '#B8A9D9', '#6B5A9C'], ['#1D3F8F', '#F1F5FB', '#3E66BE', '#8EB0EC', '#F1F5FB'],
    ['#EEE6D8', '#2A2521', '#C5A77C', '#D9C6A5', '#2A2521'], ['#12302B', '#E4EEE8', '#2E6B4F', '#5E9A4C', '#A8D88F'], ['#121314', '#ECEBE6', '#2A2B2E', '#E2C25E', '#E2C25E'],
    ['#EDE7DB', '#1A1A1A', '#C35A6E', '#CFC6B6', '#C35A6E'], ['#151515', '#EBCB55', '#3A342A', '#EBCB55', '#EBCB55'], ['#34192A', '#F4E5D5', '#6B2F4F', '#E0B866', '#E0B866']]
};
const mix = (h, k, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.substr(i, 2), 16) * (1 - t) + parseInt(k.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
const palOf = (course, wk) => PAL[course.look === 'fai' ? 'fai' : 'sis'][(Math.max(1, wk) - 1) % 12];
/* the week's colours for the page around its plate: ground, ink, a softer ink, a rule, its light */
export function tone(course, wk) { const p = palOf(course, wk); return { bg: p[0], ink: p[1], ink2: mix(p[1], p[0], 0.3), rule: mix(p[1], p[0], 0.72), a: p[2], b: p[3], c: p[4] }; }
/* the hand: a seeded wobble, so the same week always draws the same line and no line is ruled */
const rnd = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const f1 = n => +n.toFixed(1);
function kit(p, seed, med, tag) {
  const r = rnd(seed), [bg, ink, a, b, c] = p; let defs = '', nid = 0;
  const jit = (pts, j) => pts.map(([x, y]) => [x + (r() - 0.5) * 2 * j, y + (r() - 0.5) * 2 * j]);
  const open = (pts, j = 0.8) => { const q = jit(pts, j); let d = 'M' + f1(q[0][0]) + ' ' + f1(q[0][1]); for (let i = 1; i < q.length - 1; i++) d += 'Q' + f1(q[i][0]) + ' ' + f1(q[i][1]) + ' ' + f1((q[i][0] + q[i + 1][0]) / 2) + ' ' + f1((q[i][1] + q[i + 1][1]) / 2); const l = q[q.length - 1]; return d + 'L' + f1(l[0]) + ' ' + f1(l[1]); };
  const loop = (pts, j = 0.8) => { const q = jit(pts, j), n = q.length, m = i => [(q[i % n][0] + q[(i + 1) % n][0]) / 2, (q[i % n][1] + q[(i + 1) % n][1]) / 2]; const s0 = m(n - 1); let d = 'M' + f1(s0[0]) + ' ' + f1(s0[1]);
    for (let i = 0; i < n; i++) { const e = m(i); d += 'Q' + f1(q[i][0]) + ' ' + f1(q[i][1]) + ' ' + f1(e[0]) + ' ' + f1(e[1]); } return d + 'Z'; };
  const seg = (x1, y1, x2, y2, n) => { n = n || Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 18)); return Array.from({ length: n + 1 }, (_, i) => [x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]); };
  const K = {
    r, bg, ink, a, b, c, open, loop, seg, mix,
    line: (x1, y1, x2, y2, j) => open(seg(x1, y1, x2, y2), j == null ? 0.7 : j),
    poly: (pts, j) => open(pts.reduce((o, q, i) => i ? o.concat(seg(pts[i - 1][0], pts[i - 1][1], q[0], q[1]).slice(1), [q]) : [q], []), j == null ? 0.6 : j),
    blob: (cx, cy, rx, ry, j = 0.12, n = 14, rot = 0) => loop(Array.from({ length: n }, (_, i) => { const t = rot + i / n * Math.PI * 2, k = 1 + (r() - 0.5) * j; return [cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]; }), 0),
    wave: (x0, x1, y, amp, len, step = 8) => { const ph = r() * 6.3, pts = []; for (let x = x0; x <= x1 + 0.1; x += step) pts.push([x, y + Math.sin(x / len * 6.283 + ph) * amp]); return open(pts, 0.5); },
    S: (d, o = {}) => '<path d="' + d + '" fill="none" stroke="' + (o.c || ink) + '" stroke-width="' + (o.w || 1.4) + '" stroke-linecap="round" stroke-linejoin="round"' + (o.op != null ? ' opacity="' + o.op + '"' : '') + (o.da ? ' stroke-dasharray="' + o.da + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + '/>',
    F: (d, col, op, cls) => '<path d="' + d + '" fill="' + (col || ink) + '"' + (op != null ? ' opacity="' + op + '"' : '') + (cls ? ' class="' + cls + '"' : '') + '/>',
    W: (cx, cy, rx, ry, col, op) => K.medium(cx, cy, rx, ry, col, op),
    dot: (x, y, rr, col, op) => '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + rr + '" fill="' + (col || ink) + '"' + (op != null ? ' opacity="' + op + '"' : '') + '/>',
    g: (inner, at) => '<g' + (at ? ' ' + at : '') + '>' + inner + '</g>'
  };
  K.ring = (cx, cy, rx, ry, o) => K.S(K.blob(cx, cy, rx, ry, 0.06, 16), o);
  K.figure = (x, y, h, col, lean = 0) => K.S('M' + x + ' ' + y + 'L' + f1(x + lean) + ' ' + f1(y - h), { c: col || ink, w: 1.6 }) + K.dot(x + lean * 1.15, y - h - 2.6, 2.5, col || ink);
  K.isle = (x, y, w, h, col) => { const top = []; for (let i = 0; i <= 10; i++) { const t = i / 10; top.push([x - w + 2 * w * t, y - h * Math.pow(Math.sin(Math.PI * t), 0.7) * (0.9 + r() * 0.2)]); }
    return K.F(open(top, 0.6) + 'L' + (x + w) + ' ' + (y + 2) + 'L' + (x - w) + ' ' + (y + 2) + 'Z', col || c) + K.S(open(top, 0.4), { w: 1.3 }) + K.S(K.line(x - w - 8, y + 3, x + w + 10, y + 3), { op: 0.55, w: 1 }); };
  K.write = (x, y, len, amp = 2) => { const pts = []; for (let i = 0; i <= len; i += 3) pts.push([x + i, y + Math.sin(i * 0.75 + r() * 1.5) * amp * (0.5 + r() * 0.6)]); return open(pts, 0.3); };
  K.grid = (step, op) => { let d = ''; for (let x = step; x < 400; x += step) d += 'M' + x + ' 0V300'; for (let y = step; y < 300; y += step) d += 'M0 ' + y + 'H400'; return '<path d="' + d + '" stroke="' + ink + '" stroke-width=".5" opacity="' + op + '"/>'; };
  /* a wash, in the week's own medium: torn paper, a halftone, hatching, stipple, contour lines, or a flat ink under an off-register screen */
  const ell = (cx, cy, rx, ry) => K.loop(Array.from({ length: 22 }, (_, i) => { const t = i / 22 * 6.283, k = 1 + (r() - 0.5) * 0.18; return [cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]; }), 0);
  const pat = inner => { const id = tag + '_' + nid++; defs += '<pattern id="' + id + '" ' + inner + '</pattern>'; return 'url(#' + id + ')'; };
  K.medium = (cx, cy, rx, ry, col, op) => {
    if (med === 'cut') { const pts = []; for (let i = 0; i < 34; i++) { const t = i / 34 * 6.283, k = 1 + (r() - 0.5) * 0.12 + (i % 2 ? 0.035 : -0.035); pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]); }
      return '<path d="M' + pts.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L') + 'Z" fill="' + col + '" opacity="' + Math.min(1, op * 2.1).toFixed(2) + '"/>'; }
    if (med === 'dots') { const g = 7 + Math.round(r() * 3); return '<path d="' + ell(cx, cy, rx, ry) + '" fill="' + pat('width="' + g + '" height="' + g + '" patternUnits="userSpaceOnUse" patternTransform="rotate(' + Math.round(15 + r() * 60) + ')"><circle cx="' + g / 2 + '" cy="' + g / 2 + '" r="' + (g * Math.min(0.42, 0.2 + op * 0.4)).toFixed(2) + '" fill="' + col + '"/>') + '"/>'; }
    if (med === 'hatch') { const g = 5 + Math.round(r() * 3); return '<path d="' + ell(cx, cy, rx, ry) + '" fill="' + pat('width="' + g + '" height="' + g + '" patternUnits="userSpaceOnUse" patternTransform="rotate(' + Math.round(30 + r() * 120) + ')"><path d="M0 ' + g / 2 + 'H' + g + '" stroke="' + col + '" stroke-width="' + (0.8 + op * 1.6).toFixed(2) + '"/>') + '"/>'; }
    if (med === 'stip') { let d = ''; const n = Math.round(rx * ry / 55 * (0.4 + op)); for (let i = 0; i < n; i++) { const t = r() * 6.283, u = Math.sqrt(r()) * (0.6 + r() * 0.45); d += K.dot(cx + Math.cos(t) * rx * u, cy + Math.sin(t) * ry * u, (0.6 + r() * 0.9).toFixed(2), col); } return '<g opacity="' + Math.min(1, op * 2).toFixed(2) + '">' + d + '</g>'; }
    if (med === 'line') { let d = ''; for (let i = 1; i <= 4; i++) d += K.S(ell(cx, cy, rx * i / 4, ry * i / 4), { c: col, w: 0.9, op: Math.min(1, op * 1.8).toFixed(2) }); return d; }
    return '<path d="' + ell(cx, cy, rx, ry) + '" fill="' + col + '" opacity="' + Math.min(1, op * 1.6).toFixed(2) + '"/>'; };
  K.defs = () => defs;
  return K;
}
/* each week its own medium, so no two weeks beside each other are made the same way */
const MED = { sis: ['dots', 'cut', 'stip', 'hatch', 'line', 'cut', 'dots', 'hatch', 'stip', 'riso', 'line', 'dots'], fai: ['hatch', 'riso', 'dots', 'cut', 'stip', 'line', 'cut', 'hatch', 'dots', 'stip', 'cut', 'riso'] };
/* the sun crossing the twelve weeks, as before: its place says which week it is */
const sunAt = wk => { const t = (Math.max(1, wk) - 1) % 12 / 11; return [96 + t * 208, 74 - Math.sin(Math.PI * t) * 30]; };
const SISP = [
  /* 1 Key: an ocean of uncertain lines, a few islands, someone standing on one for ten minutes */
  (K, sun) => { let o = K.W(210, 236, 240, 74, K.a, 0.5) + K.W(222, 196, 70, 24, K.c, 0.45) + K.dot(sun[0], sun[1], 11, K.c, 0.95);
    for (let i = 0; i < 11; i++) o += K.S(K.wave(-20, 420, 146 + i * 12 + i * i * 0.5, 1.2 + i * 0.3, 36 + i * 7), { op: f1(0.16 + i * 0.05), cls: i % 2 ? 'dr' : 'dr2' });
    o += K.isle(112, 172, 22, 8) + K.isle(218, 204, 56, 20) + K.isle(312, 240, 18, 7);
    return o + K.figure(226, 186, 15) + K.S('M206 168a20 20 0 0 1 40 0', { op: 0.5, w: 1, da: '1 4' }); },
  /* 2 Ladder: five ridges going down, each why deeper; one voice carrying across them */
  (K, sun) => { let o = K.W(200, 110, 230, 60, K.b, 0.4) + K.dot(sun[0], sun[1] + 34, 13, K.c, 0.9);
    for (let i = 0; i < 5; i++) { const y0 = 128 + i * 30, pts = []; for (let x = -20, pk = 0.8; x <= 420; x += 10) { const u = ((x + 20) / (96 - i * 12) + i * 0.37) % 1; if (u < 10 / (96 - i * 12)) pk = 0.45 + K.r() * 0.55; pts.push([x, y0 - (1 - Math.abs(u * 2 - 1)) * (48 - i * 6) * pk]); }
      const top = K.open(pts, 0.4); o += K.F(top + 'L420 320L-20 320Z', K.mix(K.a, K.bg, 0.78 - i * 0.16), 1) + K.S(top, { op: f1(0.45 + i * 0.12), w: 1.2 + i * 0.12 }); }
    o += K.dot(204, 262, 4, K.c) + K.ring(204, 262, 11, 11, { c: K.c, w: 1.2 });
    for (let i = 1; i <= 3; i++) o += K.S('M' + (106 + i * 9) + ' ' + (98 - i * 9) + 'a' + i * 13 + ' ' + i * 13 + ' 0 0 1 ' + i * 6 + ' ' + i * 18, { op: f1(0.75 - i * 0.18), cls: 'br' });
    return o; },
  /* 3 Tag: two sticks crossed until they catch; a thread out to the one who works close to it, the tag with three questions */
  (K) => { let o = K.W(196, 196, 80, 60, K.c, 0.42) + K.W(120, 250, 150, 30, K.b, 0.35);
    const stick = (x1, y1, x2, y2, w) => { const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; return K.F(K.loop([[x1 + nx * w, y1 + ny * w], [(x1 + x2) / 2 + nx * w * 0.8, (y1 + y2) / 2 + ny * w * 0.8], [x2 + nx * w * 0.5, y2 + ny * w * 0.5], [x2 - nx * w * 0.5, y2 - ny * w * 0.5], [(x1 + x2) / 2 - nx * w * 0.8, (y1 + y2) / 2 - ny * w * 0.8], [x1 - nx * w, y1 - ny * w]], 0.3)); };
    o += stick(116, 246, 268, 160, 3.4) + stick(128, 156, 282, 244, 3);
    for (let i = 0; i < 8; i++) { const t = -2.7 + i * 0.32, r1 = 16 + K.r() * 6, r2 = r1 + 8 + K.r() * 10; o += K.S('M' + f1(200 + Math.cos(t) * r1) + ' ' + f1(198 + Math.sin(t) * r1) + 'L' + f1(200 + Math.cos(t) * r2) + ' ' + f1(198 + Math.sin(t) * r2), { c: K.c, w: 1.3, cls: 'br' }); }
    o += K.S(K.open([[214, 190], [258, 150], [292, 118], [306, 96]], 1), { w: 1, op: 0.7 });
    const tag = K.F('M290 96L322 96L330 106L330 156L282 156L282 106Z', K.c, 0.92) + K.dot(306, 104, 3, K.bg) + [118, 130, 142].map(y => K.S(K.line(290, y, 290 + 22 + K.r() * 10, y, 0.4), { c: K.bg, w: 1.6 })).join('');
    o += K.g(tag, 'class="sw" style="transform-origin:306px 96px"');
    for (let i = 0; i < 5; i++) { const x = 70 + K.r() * 90, y = 70 + K.r() * 80; o += K.g(K.S('M' + f1(x) + ' ' + f1(y) + 'l0 7', { w: 0.9 }) + [-0.9, -0.45, 0, 0.45, 0.9].map(t => K.S('M' + f1(x) + ' ' + f1(y) + 'l' + f1(Math.sin(t) * 5) + ' ' + f1(-Math.cos(t) * 5), { w: 0.6 })).join(''), 'class="' + (i % 2 ? 'dr' : 'dr2') + '" opacity=".6"'); }
    return o; },
  /* 4 Weight: one stone holds the plank down on what is trying to grow; far off, someone walks away */
  (K, sun) => { let o = K.W(220, 104, 170, 56, K.b, 0.35) + K.W(196, 236, 150, 26, K.a, 0.5) + K.dot(sun[0], sun[1], 10, K.ink, 0.85);
    o += K.S(K.line(-10, 190, 410, 190, 0.4), { op: 0.35, w: 1 }) + K.S(K.line(-10, 230, 410, 230), { w: 1.2 });
    for (let i = 0; i < 9; i++) { const x = 122 + i * 19; o += K.S('M' + x + ' 228q5 -3 ' + (11 + K.r() * 4) + ' -1', { w: 1 }); }
    o += K.F('M106 222L294 219L294 226L106 229Z', K.ink, 0.9) + K.F(K.blob(176, 192, 48, 30, 0.14, 16, 0.3), K.ink, 1);
    o += K.S('M290 219q-2 -14 6 -24', { w: 1.3 }) + K.F('M296 195q8 -6 12 2q-8 4 -12 -2Z', K.a, 1);
    o += K.S(K.open([[262, 236], [286, 222], [304, 206], [318, 196]], 1), { w: 1.2, da: '1 6', op: 0.8 });
    return o + K.S('M322 190l2 -6l2 6M324 184v-7', { w: 1.2 }) + K.dot(324, 174.5, 2, K.ink); },
  /* 5 Swap (W.I.S.H.): an idea in four lines crosses to someone else and comes back with a doubt in it */
  (K) => { let o = K.grid(20, 0.12) + K.W(200, 168, 170, 70, K.a, 0.55);
    o += K.ring(118, 166, 22, 22, { w: 1.5 }) + K.ring(282, 166, 22, 22, { w: 1.5 }) + K.S('M118 166m-40 0a40 40 0 1 0 80 0a40 40 0 1 0 -80 0', { op: 0.3, w: 0.8, da: '3 5' }) + K.S('M282 166m-40 0a40 40 0 1 0 80 0a40 40 0 1 0 -80 0', { op: 0.3, w: 0.8, da: '3 5' });
    [0, 1, 2, 3].forEach(i => { o += K.S(K.open([[144, 146 + i * 7], [200, 112 + i * 9 - 8], [256, 146 + i * 7]], 0.6), { w: 1.2, op: f1(1 - i * 0.12) }); });
    o += K.S(K.open([[258, 186], [232, 206], [214, 214], [206, 206], [196, 222], [168, 208], [142, 186]], 0.7), { w: 1.3, da: '5 5', c: K.b });
    return o + K.S('M194 236q0 -9 8 -9q8 0 8 7q0 5 -8 8v4', { w: 1.6 }) + K.dot(202, 252, 1.8, K.ink); },
  /* 6 Refusal: a column written by hand down the margin; one line struck out hard */
  (K) => { let o = K.W(200, 156, 110, 130, K.a, 0.32) + K.F(K.poly([[124, 40], [128, 40], [129, 266], [125, 266]], 0.4), K.ink, 1);
    for (let i = 0; i < 14; i++) { const y = 52 + i * 15, len = i === 13 ? 64 : 92 + K.r() * 62; o += K.S(K.write(140, y, len, 2.1), { w: 1.15 }); if (i === 13) o += K.dot(140 + len + 5, y + 1, 1.8); }
    return o + K.F(K.poly([[134, 99], [262, 96], [263, 104], [134, 107]], 0.5), K.ink, 1); },
  /* 7 Coupon: the offer cut out and waiting; everyone who agrees, standing still in front of it */
  (K, sun) => { let o = K.W(206, 118, 120, 70, K.a, 0.45) + K.W(200, 246, 170, 26, K.b, 0.6) + K.dot(sun[0], sun[1] - 14, 9, K.ink, 0.8);
    o += K.S('M120 70H292V170H120Z', { w: 1.4, da: '7 5' }) + K.S(K.poly([[130, 80], [282, 80], [282, 160], [130, 160], [130, 80]], 0.5), { w: 1 });
    o += K.ring(176, 120, 26, 26, { w: 1.6 }) + K.S(K.line(218, 108, 266, 108), { w: 2.2 }) + K.S(K.line(218, 124, 254, 124), { w: 1.2 }) + K.S(K.line(218, 138, 260, 138), { w: 1.2 });
    o += K.F('M272 80L282 80L282 90Z', K.ink, 0.5) + K.S(K.line(-10, 248, 410, 248, 0.5), { w: 1, op: 0.5 });
    for (let i = 0; i < 9; i++) o += K.figure(112 + i * 22, 246, 16, K.ink, i === 6 ? 4 : 0);
    return o; },
  /* 8 Crack: the vessel that failed, kept: the break filled with its light */
  (K) => { let o = K.W(200, 254, 120, 18, '#000000', 0.35) + K.W(200, 200, 110, 70, K.a, 0.45);
    o += K.F('M118 150C118 214 160 252 200 252C240 252 282 214 282 150Z', K.a, 0.85) + K.S('M118 150C118 214 160 252 200 252C240 252 282 214 282 150', { w: 1.5 }) + K.ring(200, 150, 82, 14, { w: 1.5 });
    o += K.S(K.poly([[184, 152], [192, 174], [180, 188], [198, 206], [190, 222], [210, 250]], 0.4), { c: K.c, w: 3 }) + K.S(K.poly([[192, 206], [220, 214], [234, 236]], 0.4), { c: K.c, w: 1.6 });
    return o + [[200, 172], [236, 220], [176, 238]].map(([x, y]) => K.dot(x, y, 1.6, K.c, 0.9)).join('') + K.S('M152 176q10 -12 22 -16', { op: 0.6, w: 1 }); },
  /* 9 Rules: six stones, two struck and fallen; what stands is the cairn */
  (K, sun) => { let o = K.W(200, 230, 170, 30, K.a, 0.5) + K.W(220, 110, 140, 70, K.c, 0.5) + K.dot(sun[0], sun[1], 9, K.ink, 0.8) + K.S(K.line(-10, 258, 410, 258, 0.5), { w: 1.1 });
    const st = [[200, 244, 46, 13], [196, 220, 36, 11], [204, 200, 27, 9], [199, 183, 18, 8]];
    st.forEach(([x, y, w, h], i) => { o += K.F(K.blob(x, y, w, h, 0.1, 14, i), K.mix(K.ink, K.a, 0.15 + i * 0.16), 1) + K.dot(x - w * 0.3, y - h * 0.3, 1.6, K.c, 0.9) + K.dot(x + w * 0.35, y, 1.2, K.c, 0.8); });
    return o + K.S(K.blob(298, 250, 22, 8, 0.12, 14, 1), { w: 1.2, da: '3 4' }) + K.S(K.blob(110, 252, 16, 6, 0.12, 14, 2), { w: 1.2, da: '3 4' }) + K.S(K.line(282, 250, 314, 250), { w: 1.4 }); },
  /* 10 Cutoff: the plan hung out, cut at one action; the rest falls away. Day breaks on what is left */
  (K) => { let o = K.W(200, 110, 190, 70, K.a, 0.45) + K.W(200, 226, 160, 40, K.b, 0.8);
    o += K.F('M164 226a36 36 0 0 1 72 0Z', K.c, 0.95) + K.S(K.line(-10, 226, 410, 226, 0.4), { w: 1.3 });
    o += K.F('M180 -4H220V112H180Z', '#FBFBF8', 1) + K.S('M180 -4V112M220 -4V112', { w: 1 }) + [14, 26, 38, 54, 66, 80, 94].map(y => K.S(K.line(186, y, 188 + 10 + K.r() * 20, y, 0.3), { w: 1.2 })).join('');
    o += K.S('M150 118H250M150 123H250', { w: 1.6 }) + K.S('M150 120.5H250', { w: 1, da: '2 3', op: 0.6 });
    [[176, 150, -18], [214, 172, 24], [190, 198, -40]].forEach(([x, y, a], i) => { o += K.g(K.g(K.F('M-14 -9H14V9H-14Z', '#FBFBF8', 1) + K.S('M-14 -9H14V9H-14Z', { w: 0.9 }) + K.S('M-8 -2H6M-8 3H2', { w: 1 }), 'transform="translate(' + x + ' ' + y + ') rotate(' + a + ')"'), 'class="' + (i % 2 ? 'dr' : 'dr2') + '"'); });
    return o; },
  /* 11 Carbon: the claim and its carbon copy under it; struck through on both. Two marks joined: the partner */
  (K) => { let o = K.W(206, 150, 130, 100, K.a, 0.5);
    o += K.F('M136 82H284V242H136Z', K.a, 0.55) + K.F('M122 68H270V228H122Z', K.mix(K.bg, K.ink, 0.06), 1) + K.S(K.poly([[122, 68], [270, 68], [270, 228], [122, 228], [122, 68]], 0.4), { w: 1.2 });
    const lines = [[100, 1.15], [128, 0.55], [146, 0.55], [164, 0.55], [182, 0.55]].map(([y, op]) => [y, op, 70 + K.r() * 50]);
    lines.forEach(([y, op, len]) => { o += K.S(K.write(136, y, len, 1.8), { w: 1.1, op }); });
    o += K.S(K.write(150, 114, lines[0][2], 1.8), { w: 1, op: 0.35, c: K.b }) + K.F(K.poly([[132, 99], [250, 97], [251, 103], [132, 105]], 0.4), K.ink, 1) + K.S(K.line(146, 115, 264, 113), { w: 2.4, op: 0.4, c: K.b });
    return o + K.ring(298, 236, 9, 9, { w: 1.4 }) + K.ring(326, 236, 9, 9, { w: 1.4, c: K.c }) + K.S('M307 236H317', { w: 1.6 }); },
  /* 12 Return: the week one island at night, a year of tides ringed round it, the way back in */
  (K, sun) => { let o = K.W(214, 214, 200, 70, K.a, 0.38) + K.W(sun[0], sun[1], 40, 30, K.c, 0.25) + K.dot(sun[0], sun[1], 10, K.c, 0.95);
    for (let i = 0; i < 9; i++) o += K.dot(30 + K.r() * 340, 20 + K.r() * 90, 0.9, K.ink, f1(0.35 + K.r() * 0.5));
    for (let i = 0; i < 5; i++) o += K.ring(218, 206, 72 + i * 22, 24 + i * 9, { w: 1, op: f1(0.55 - i * 0.09), cls: i % 2 ? 'dr' : 'dr2' });
    o += K.isle(112, 172, 22, 8) + K.isle(218, 204, 56, 20) + K.isle(312, 240, 18, 7);
    const sp = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = 3.6 + t * 9.4, rx = 160 * (1 - t) + 10, ry = 58 * (1 - t) + 4; sp.push([218 + Math.cos(a) * rx, 200 + Math.sin(a) * ry]); }
    return o + K.S(K.open(sp, 0.4), { w: 1.1, da: '2 5', c: K.c }) + K.figure(226, 186, 15); }
];
const FAIP = [
  /* 1 Walk: twenty minutes through the grid, three things passed, one circled */
  (K, sun) => { let o = K.W(206, 150, 90, 70, K.a, 0.28) + K.dot(sun[0], sun[1], 9, K.ink, 0.75), b = '';
    for (let x = 14; x < 392; x += 56) for (let y = 14; y < 290; y += 44) b += K.S(K.poly([[x, y], [x + 44, y], [x + 44, y + 32], [x, y + 32], [x, y]], 0.5), { c: K.b, w: 0.9, op: 0.6 });
    const walk = K.open([[64, 296], [64, 234], [70, 236], [126, 236], [128, 190], [126, 148], [182, 148], [238, 150], [240, 104], [238, 58], [296, 60], [352, 58], [350, 4]], 1.2);
    b += K.S(walk, { w: 1.8 }) + K.ring(126, 206, 5, 5, { w: 1.4 }) + K.ring(268, 60, 5, 5, { w: 1.4 }) + K.dot(210, 148, 3, K.ink) + K.ring(210, 148, 12, 11, { c: K.a, w: 2 }) + K.ring(210, 149, 16, 14, { c: K.a, w: 1.2 });
    return o + K.g(b, 'transform="rotate(-9 200 150)"'); },
  /* 2 Receipt: what it cost, in full, curling to the floor; a label on a thread: who made it */
  (K) => { let o = K.W(200, 120, 120, 110, K.a, 0.35);
    const L = [], R = []; for (let y = -6; y <= 214; y += 22) { L.push([152 + Math.sin(y / 40) * 4, y]); R.push([248 + Math.sin(y / 40) * 4, y]); }
    const zig = []; for (let x = 152; x <= 248; x += 8) zig.push([x + Math.sin(214 / 40) * 4, 214 + ((x / 8) % 2 ? 5 : 0)]);
    o += K.F(K.open(L, 0.3) + zig.concat(R.slice().reverse()).map(q => 'L' + f1(q[0]) + ' ' + f1(q[1])).join('') + 'Z', K.c, 1);
    o += K.F('M166 10H234V18H166Z', K.bg, 0.9);
    for (let i = 0; i < 8; i++) { const y = 34 + i * 16 + (i > 5 ? 8 : 0); o += K.S(K.line(166, y, 166 + 26 + K.r() * 30, y, 0.3), { c: K.bg, w: i > 5 ? 2.4 : 1.2 }) + K.S(K.line(220, y, 234, y, 0.2), { c: K.bg, w: i > 5 ? 2.4 : 1.2 }); }
    o += K.S('M164 154H236', { c: K.bg, w: 1, da: '2 3' });
    o += K.S(K.open([[248, 120], [270, 132], [286, 148]], 0.6), { w: 1 }) + K.g(K.F('M276 148H306V196H276Z', K.ink, 0.95) + [158, 168, 178].map(y => K.S('M282 ' + y + 'H300', { c: K.bg, w: 1.2 })).join(''), 'class="sw" style="transform-origin:291px 148px"');
    return o; },
  /* 3 Gap: the chart, all its bars, and the one it never measured, with someone standing in it */
  (K, sun) => { let o = K.W(206, 180, 120, 70, K.b, 0.5) + K.W(204, 180, 30, 70, K.a, 0.35) + K.dot(sun[0], sun[1], 8, K.ink, 0.7);
    [200, 164, 128].forEach(y => { o += K.S(K.line(80, y, 322, y, 0.3), { w: 0.7, op: 0.4, da: '2 4' }); });
    o += K.S(K.line(78, 236, 324, 236, 0.4), { w: 1.4 });
    [70, 96, 58, 120, 0, 84, 104, 66].forEach((h, i) => { const x = 92 + i * 28; o += h ? K.F(K.poly([[x, 236], [x, 236 - h], [x + 18, 236 - h], [x + 18, 236]], 0.4) + 'Z', K.ink, 0.85) : K.S('M' + x + ' 236V126H' + (x + 18) + 'V236', { w: 1.2, da: '3 4', c: K.a }); });
    return o + K.figure(209, 234, 14, K.a); },
  /* 4 Depth: a thread pulled from the hem down through every layer to what holds it */
  (K) => { let o = K.F('M80 30H320V58H80Z', K.b, 0.4) + K.S(K.wave(80, 320, 58, 1.5, 60), { w: 1.5 }) + K.S('M84 64H316', { w: 1, da: '4 4', op: 0.6 });
    for (let i = 0; i < 5; i++) { const y = 84 + i * 40, top = K.wave(-20, 420, y, 2.5, 90 + i * 20); o += K.F(top + 'L420 ' + (y + 46) + 'L-20 ' + (y + 46) + 'Z', K.a, f1(0.14 + i * 0.12)) + K.S(top, { w: 0.8, op: 0.35 }); }
    const th = []; for (let i = 0; i <= 18; i++) th.push([204 + Math.sin(i * 1.3) * (10 + i), 62 + i * 10.4]);
    o += K.S(K.open(th, 0.8), { w: 1.4 }) + [84, 124, 164, 204].map(y => K.dot(204 + Math.sin((y - 62) / 10.4 * 1.3) * (10 + (y - 62) / 10.4), y, 2, K.ink)).join('');
    return o + K.F('M168 252H240V272H168Z', K.c, 1); },
  /* 5 Flip: the garment and its opposite, cut along the line between */
  (K) => { let o = K.W(200, 100, 110, 60, K.b, 0.5) + K.W(200, 200, 110, 60, K.a, 0.3);
    const tee = [[184, 58], [200, 68], [216, 58], [246, 68], [262, 96], [244, 104], [238, 94], [238, 144], [162, 144], [162, 94], [156, 104], [138, 96], [154, 68], [184, 58]];
    o += K.S(K.poly(tee, 0.5), { w: 1.5 }) + K.S(K.poly(tee.map(([x, y]) => [x, 300 - y]), 0.5), { w: 1.3, da: '4 4', c: K.a });
    o += K.S(K.line(30, 150, 370, 150, 0.3), { w: 1.2, da: '6 5' });
    for (let i = 0; i < 5; i++) o += K.dot(196 + K.r() * 8, 146 + i * 4 - 8, 1, K.ink, 0.7);
    return o; },
  /* 6 Echo (W.I.S.H.): four lines said; what reaches the other side, fainter, one line missing */
  (K) => { let o = K.grid(20, 0.12) + K.W(200, 150, 160, 80, K.a, 0.5);
    const who = x => K.ring(x, 132, 17, 17, { w: 1.5 }) + K.S('M' + (x - 30) + ' 196q30 -40 60 0', { w: 1.5 });
    o += who(104) + who(296);
    for (let i = 1; i <= 7; i++) o += K.S('M' + (124 + i * 18) + ' ' + (132 - i * 9) + 'a' + i * 20 + ' ' + i * 20 + ' 0 0 1 0 ' + i * 18, { w: 1.1, op: f1(1 - i * 0.12), cls: 'br' });
    [0, 1, 2, 3].forEach(i => { o += K.S(K.line(70, 222 + i * 9, 70 + [44, 36, 40, 30][i], 222 + i * 9, 0.3), { w: 1.6 }); o += K.S(K.line(262, 222 + i * 9, 262 + [44, 36, 40, 30][i], 222 + i * 9, 0.3), { w: 1.3, op: i === 2 ? 0.25 : 0.7, da: i === 2 ? '1 4' : '' }); });
    return o; },
  /* 7 Price tag: the closest thing, hung up, and its double beside it: who copied whom */
  (K) => { let o = K.W(214, 160, 110, 90, K.b, 0.6);
    const shape = 'M-30 10L-14 -8H14L30 10V122H-30Z';
    o += K.g(K.S(shape, { w: 1.2, da: '4 4' }), 'transform="translate(238 98) rotate(6)"');
    const bars = [0, 3, 5, 6, 9, 12, 13, 16, 18, 21, 23, 24, 27, 30, 32, 35, 38, 40].map((x, i) => '<rect x="' + (x - 20) + '" y="64" width="' + (i % 3 ? 1.4 : 2.6) + '" height="34" fill="' + K.ink + '"/>').join('');
    o += K.S(K.open([[200, -6], [206, 40], [200, 86]], 1), { w: 1 }) + K.g(K.g(K.F(shape, K.a, 1) + K.S(shape, { w: 1.2 }) + K.dot(0, 2, 4, K.bg) + K.S('M-18 26H18M-18 36H8M-18 46H12', { w: 1.3 }) + bars, 'class="sw" style="transform-origin:0 2px"'), 'transform="translate(200 90) rotate(-5)"');
    return o; },
  /* 8 Fork: one way in, three ways on; two cut, one taken */
  (K, sun) => { let o = K.W(200, 70, 60, 40, K.c, 0.45) + K.W(200, 220, 160, 60, K.a, 0.5);
    o += K.S(K.open([[200, 300], [202, 250], [200, 198]], 0.6), { w: 2.2 }) + K.S(K.open([[200, 198], [198, 140], [200, 66]], 0.6), { w: 2.2 }) + K.dot(200, 60, 5, K.c);
    o += K.S(K.open([[200, 198], [150, 150], [96, 74]], 0.6), { w: 1.4, da: '5 5', op: 0.6 }) + K.S(K.open([[200, 198], [250, 150], [304, 74]], 0.6), { w: 1.4, da: '5 5', op: 0.6 });
    o += K.S('M160 168l12 -12M166 172l12 -12', { w: 1.6 }) + K.S('M240 168l-12 -12M234 172l-12 -12', { w: 1.6 });
    for (let i = 0; i < 14; i++) { const x = 30 + K.r() * 340, y = 230 + K.r() * 60; if (Math.abs(x - 200) > 20) o += K.S('M' + f1(x) + ' ' + f1(y) + 'l' + f1(K.r() * 4 - 2) + ' -6', { w: 0.9, op: 0.5, c: K.c }); }
    return o; },
  /* 9 Strip: six silent frames on the strip: a thing, a person, a place, and three still to shoot */
  (K) => { let o = K.W(176, 152, 40, 40, K.b, 0.35), s = K.F('M-10 104H410V200H-10Z', K.a, 1);
    for (let x = 0; x < 400; x += 14) s += K.F('M' + x + ' 110h7v6h-7Z', K.bg, 1) + K.F('M' + x + ' 188h7v6h-7Z', K.bg, 1);
    for (let i = 0; i < 6; i++) { const x = 29 + i * 58; s += K.S(K.poly([[x, 124], [x + 52, 124], [x + 52, 180], [x, 180], [x, 124]], 0.3), { w: 1, op: i < 3 ? 0.9 : 0.4 }); }
    s += K.ring(113, 158, 9, 9, { w: 1.3 }) + K.S('M98 170H128', { w: 1 }) + K.figure(171, 172, 22) + K.S(K.wave(212, 254, 164, 1, 30), { w: 1.2 }) + K.S('M216 164q12 -16 22 -6q6 6 12 -2', { w: 1.2 });
    return o + K.g(s, 'transform="rotate(-6 200 150)"'); },
  /* 10 Frame: frame inside frame, down to the one scene that carries it */
  (K) => { let o = K.W(200, 150, 70, 50, K.a, 0.3);
    [[300, 210], [228, 160], [164, 114], [108, 76], [62, 44]].forEach(([w, h], i) => { o += K.S(K.poly([[200 - w / 2, 150 - h / 2], [200 + w / 2, 150 - h / 2], [200 + w / 2, 150 + h / 2], [200 - w / 2, 150 + h / 2], [200 - w / 2, 150 - h / 2]], 0.5), { w: 1 + i * 0.15, op: f1(0.25 + i * 0.17) }); });
    o += K.F('M181 139H219V161H181Z', K.ink, 1);
    const br = (x, y, sx, sy) => K.S('M' + x + ' ' + (y + sy * 12) + 'V' + y + 'H' + (x + sx * 12), { c: K.a, w: 2.2 });
    return o + br(144, 112, 1, 1) + br(256, 112, -1, 1) + br(144, 188, 1, -1) + br(256, 188, -1, -1); },
  /* 11 Banner: one sentence, said as large as it goes, out in the wind */
  (K) => { let o = K.W(214, 110, 140, 60, K.a, 0.6) + K.S(K.line(98, 36, 96, 296, 0.4), { w: 3 }) + K.dot(98, 34, 3.5, K.ink);
    const top = [], bot = []; for (let x = 98; x <= 334; x += 12) { const t = (x - 98) / 236; top.push([x, 52 + Math.sin(t * 5.5) * 8 * t]); bot.push([x, 172 + Math.sin(t * 5.5 + 0.4) * 9 * t]); }
    o += K.F(K.open(top, 0.4) + bot.slice().reverse().map(p => 'L' + f1(p[0]) + ' ' + f1(p[1])).join('') + 'Z', K.ink, 1);
    [80, 112, 142].forEach((y, i) => { const pts = []; for (let x = 112; x <= 306 - i * 40; x += 12) { const t = (x - 98) / 236; pts.push([x, y + Math.sin(t * 5.5 + 0.2) * 8.5 * t]); } o += K.S(K.open(pts, 0.3), { c: K.bg, w: 14 - i * 2 }); });
    for (let i = 0; i < 3; i++) o += K.S(K.wave(344, 384 - i * 6, 80 + i * 34, 2, 24), { w: 1, op: 0.5, cls: 'dr' });
    return o; },
  /* 12 Admit: the ticket, gold, its stub torn off and kept: let in */
  (K) => { let o = K.W(200, 120, 150, 100, K.a, 0.55) + K.W(200, 230, 140, 26, '#000000', 0.35);
    o += K.F('M104 96H262V136A14 14 0 0 0 262 164V204H104V164A14 14 0 0 0 104 136Z', K.b, 1) + K.S('M262 98V202', { c: K.bg, w: 1.4, da: '2 4' });
    o += K.F('M120 114H212V128H120Z', K.bg, 1) + K.S('M120 148H232M120 160H200M120 184H170', { c: K.bg, w: 1.4 });
    let q = ''; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if ((i < 2 && j < 2) || (i > 4 && j < 2) || (i < 2 && j > 4) || K.r() > 0.55) q += '<rect x="' + (j * 4) + '" y="' + (i * 4) + '" width="4" height="4" fill="' + K.bg + '"/>';
    o += K.g(K.F('M0 0H54V108H0V68A14 14 0 0 1 0 40Z', K.b, 1) + '<g transform="translate(13 16)">' + q + '</g>' + K.S('M10 82H44M10 92H34', { c: K.bg, w: 1.4 }), 'transform="translate(272 100) rotate(7)"');
    return o; }
];
export function plate(course, wk) {
  wk = Math.max(1, wk || 1); const lk = course.look === 'fai' ? 'fai' : 'sis', med = MED[lk][(wk - 1) % 12], p = palOf(course, wk), K = kit(p, wk * 7919 + (lk === 'fai' ? 104729 : 0), med, 'k' + lk + wk);
  let art = (lk === 'fai' ? FAIP : SISP)[(wk - 1) % 12](K, sunAt(wk));
  /* the riso weeks: the drawing printed twice, the second screen in the week's light a little off register under the first */
  if (med === 'riso') art = '<g transform="translate(4 3)" opacity=".45">' + art.replace(/(fill|stroke)="#[0-9A-Fa-f]{6}"/g, '$1="' + p[4] + '"') + '</g>' + art;
  const d = K.defs();
  return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + (d ? '<defs>' + d + '</defs>' : '') + '<rect x="-200" y="-200" width="800" height="700" fill="' + p[0] + '"/>' + art + '</svg>';
}
/* the week's mark alone, in black on nothing, for a print: the small device a week leaves the student to carry on their paper */
export function mark(course, wk) {
  const L = 'fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"', m = (course.look === 'sis' ? SIS : FAI)[(wk - 1) % 12];
  let d = m(L).replace(/var\(--ink\)/g, '#000').replace(/stroke-width="1.2"/g, 'stroke-width="5"'); if (d.slice(-1) !== '"') d += '"';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' + (d.charAt(0) === 'r' ? '<' + d + '/>' : '<path d="' + d + '/>') + '</svg>';
}
