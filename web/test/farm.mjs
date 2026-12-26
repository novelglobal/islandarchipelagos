/* The farm's own reckoning (repo-static/farm-core.js) on its real map: counts, holds, what comes first, the round, the shapes, two phones as one.
   Every time is given, none is read from the clock.   node test/farm.mjs */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../repo-static/farm-core.js'), MAP = JSON.parse(fs.readFileSync(new URL('../repo-static/farm-map.json', import.meta.url), 'utf8'));
let bad = 0; const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? '  ok  ' : 'FAIL  ') + n + (ok ? '' : ' ' + JSON.stringify(more))); };
const D = C.DAY, N = new Date(2030, 5, 12, 9).getTime(); let i = 0;
const e = (d, v) => { const id = 'e' + ++i; return [id, { id, t: N - d * D, ed: 1, c: '', ...v }]; }, mob = (id, kind, cls, x) => [id, { id, k: 'mob', kind, cls, ed: 1, ...x }];
const S = { v: 1, set: {}, o: Object.fromEntries([mob('m1', 'sheep', 'EWES', { shift: 4 }), mob('m2', 'beef', 'COWS'), mob('m3', 'sheep', 'LAMBS')]), e: Object.fromEntries([
  e(20, { k: 'start', mob: 'm1', n: 400, pad: 'B10' }), e(12, { k: 'move', mob: 'm1', to: 'B6' }), e(9, { k: 'dead', mob: 'm1', n: 3 }), e(9, { k: 'dead', mob: 'm1', n: 2 }), e(20, { k: 'start', mob: 'm2', n: 60, pad: 'E12' }), e(1, { k: 'treat', mob: 'm2', n: '', meat: 10 }), e(5, { k: 'born', mob: 'm3', n: 7, pad: 'B6' }) ]) };
let F = C.fold(S, N); const M = F.M;
check('counts follow from the records: both phones\' dead are taken off, a move leaves the old paddock resting', M.m1.n === 395 && M.m1.pad === 'B6' && F.P.B10.rest === 12 && M.m3.n === 7 && M.m3.pad === 'B6' && M.m1.days === 13, { m1: M.m1.n, r: F.P.B10.rest, d: M.m1.days });
check('a treated mob is held from the works for the days given', M.m2.meat === N - D + 10 * D, M.m2.meat);
const W = e(1, { k: 'water', pad: 'E12', c: 'LEAK', job: 1 }), G = e(3, { k: 'fence', pad: 'C10', c: 'DOWN', job: 1 }), T = e(8, { k: 'weed', pad: 'C1', c: 'THISTLE', job: 1 }); [W, G, T].forEach(([k, v]) => { S.e[k] = v; }); F = C.fold(S, N);
let J = C.jobs(S, F, null); const at = { E12: [0, 0], C10: [1000, 0], C1: [500, 40], B6: [2000, 0] }; J = J.map(j => ({ ...j, at: at[j.pad] })); const O = C.order(J, [-100, 0]);
check('broken water where stock stand comes first; the same fence with nobody behind it waits its turn; a mob past its days asks to move', J.find(j => j.id === W[0]).u === 0 && J.find(j => j.id === G[0]).u === 1 && J.some(j => j.auto && j.k === 'move' && j.mob === 'm1'), J.map(j => [j.k, j.u]));
check('the round: what cannot wait, then the shortest way, with the small job on the way taken in', O.run.map(j => j.pad).join() === 'E12,C1,C10,B6' && O.run[1].way === 1 && !O.later.length, O.run.map(j => [j.pad, j.way]));
const dec = p => { let x = p[0], y = p[1]; const o = [[x / 10, y / 10]]; for (let k = 2; k < p.length; k += 2) { x += p[k]; y += p[k + 1]; o.push([x / 10, y / 10]); } return o; }, P = Object.fromEntries(MAP.pads.map(p => [p.c, dec(p.p)])), ha = q => Math.abs(C.area(q)) / 1e4;
check('the map: every paddock has its own code and is a real shape, every gate stands by a fence, every piece of the drawing is there', Object.entries(MAP.has).every(([z, R]) => R.every((r, y) => [...r].every((c, x) => c !== '1' || fs.existsSync(new URL(`../repo-static/farm-t/${z}-${x + MAP.tiles[z][0]}-${y + MAP.tiles[z][1]}.webp`, import.meta.url))))) && MAP.pads.length === 113 && new Set(MAP.pads.map(p => p.c)).size === 113 && MAP.pads.every(p => ha(P[p.c]) > 0.05) && MAP.gate.every(g => Object.values(P).some(q => C.edgeD(q, g[0] / 10, g[1] / 10) < 8)));
const m = C.middle(P.B10), two = C.split(P.B10, [[m[0], m[1] - 900], [m[0], m[1] + 900]]), back = two && C.join(two[0], two[1]);
check('a paddock split in two and joined again is the same size; two that do not touch cannot be joined', two && Math.abs(ha(two[0]) + ha(two[1]) - ha(P.B10)) < 0.01 && back && Math.abs(ha(back) - ha(P.B10)) < 0.01 && C.join(P.A1, P.F1) === null, two && two.map(ha));
const a = { v: 1, set: {}, o: { x: { id: 'x', ed: 5, nm: 'A' } }, e: { r: { id: 'r', ed: 2, k: 'note', ph: [{ id: 'p1' }] } } }, b = { v: 1, set: { nm: 'F', ed: 3 }, o: { x: { id: 'x', ed: 9, nm: 'B' }, y: { id: 'y', ed: 1 } }, e: { r: { id: 'r', ed: 4, k: 'note', ph: [{ id: 'p2' }] } } }, ab = C.merge(a, b), ba = C.merge(b, a);
check('two phones made one, whichever way round: the later edit, the photographs of both', ab.o.x.nm === 'B' && !!ab.o.y && ab.set.nm === 'F' && ab.e.r.ph.length === 2 && ba.o.x.nm === 'B' && ba.e.r.ph.length === 2, ab);
/* three on one farm */
{ const R = (id, v) => ({ [id]: { id, k: 'job', t: 1, ...v } }), one = { v: 1, set: {}, o: {}, e: R('j', { ed: 5, done: 50, dby: 'aa', doneT: 5 }) }, two2 = { v: 1, set: {}, o: {}, e: R('j', { ed: 9, note: 'the far end' }) }, x = C.merge(one, two2).e.j, y = C.merge(two2, one).e.j, z = C.merge(C.merge(one, two2), { v: 1, set: {}, o: {}, e: R('j', { ed: 12, done: 0, doneT: 12 }) }).e.j;
  check('a finished job stays finished when another phone writes on it after; opened again on purpose, it opens', x.done === 50 && x.note === 'the far end' && y.done === 50 && y.note === 'the far end' && !z.done, [x, y, z]);
  const T2 = JSON.parse(JSON.stringify(S)), mv = J.find(j => j.auto && j.k === 'move').id; T2.e.kx = { id: 'kx', ed: 1, k: 'skip', of: mv, who: 'aa', t: N }; const ja = C.jobs(T2, C.fold(T2, N), null, 'aa'), jb = C.jobs(T2, C.fold(T2, N), null, 'bb');
  check('NOT TODAY is only for the one who said it', !ja.some(j => j.id === mv) && jb.some(j => j.id === mv), [ja.length, jb.length]);
  T2.e['t' + G[0]] = { id: 't' + G[0], ed: 1, k: 'take', of: G[0], who: 'bb', t: N }; T2.e[G[0]] = { ...T2.e[G[0]], who: 'aa' }; const h1 = C.holder(T2, G[0]); T2.e['t' + G[0]].who = ''; const h2 = C.holder(T2, G[0]);
  check('a job is with the last to take it, or be given it, and let go it is nobody\'s; taking is not a job of its own', h1 === 'bb' && h2 === '' && !C.jobs(T2, C.fold(T2, N), null, 'bb').some(j => j.k === 'take'), [h1, h2]);
  const [di, dv] = e(0, { k: 'fence', pad: 'C10', c: 'LOOSE', job: 1, due: N + 2 * D }); T2.e[di] = dv; const a1 = C.ahead(T2, N, 1, null, 'bb'), a2 = C.ahead(T2, N, 2, null, 'bb');
  check('a day to come has what is promised for it and nothing else dated', !a1.some(j => j.id === di) && a2.some(j => j.id === di) && a2.every(j => j.u > 0), [a1.map(j => j.id), a2.map(j => j.id)]);
  const g2 = MAP.pads.map(p => ({ c: p.c, u: p.u, ha: ha(P[p.c]), m: C.middle(P[p.c]) })), F2 = { P: { B10: { mobs: [], rest: 40 }, B7: { mobs: [], rest: 3 } } }, nx = C.nextPads(F2, g2, 'B6', N).map(q => q.c), alone = c => C.nextPads(F2, g2.filter(p => p.c === c || p.c === 'C1'), 'none', N)[0].c;
  check('where next: well rested first, then not known, then just grazed', alone('B10') === 'B10' && alone('B7') === 'C1' && !nx.includes('B6'), [alone('B10'), alone('B7')]); }
check('every cause and class is a short label', Object.values(C.EV).every(x => x.w && x.w.length < 14 && (x.c || []).every(c => c.length < 18)));
process.exit(bad ? 1 : 0);
