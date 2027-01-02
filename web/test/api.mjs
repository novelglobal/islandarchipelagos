// The Worker's own checks: stories sent, held for approval, shown; print jobs held, queued, pulled and reported; the limits.
// Runs the Worker locally with a fresh database (wrangler's test harness). `npm run build` first, for src/worker/stamp.js.
import { createTestHarness } from 'wrangler';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const FARM = createRequire(import.meta.url)('../repo-static/farm-core.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'test-admin-key-not-a-real-one';
/* the day's passes, the same every day. A short pass is worked out from its island's key and the Melbourne day, so which codes two islands
   happen to share changes from day to day (on some days Tide Pool's matched Laundromate's, and a stamp went to the wrong island). The test's
   PASS_KEY is chosen for today so that today always looks the same: Tide Pool's passes are no other island's, and Laundromate and novelglobal
   share two codes, one each island made itself (BOTH) and one that is a Laundromate site slot not yet handed out (SITE). Within a few minutes
   of midnight in Melbourne the run waits for the new day, so the day can't turn under it. ISLES is every island the run pairs: checked at the end */
const { createHmac } = await import('crypto');
const DAYF = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }), melDay = (t = Date.now()) => DAYF.format(new Date(t));
const ISLES = ['novelglobal', 'laundromate', 'tide-pool', 'milkbar', 'kines', 'elsie', 'ghost-aa', 'ghost-bb', 'pi-aa', 'shut-gate', 'slip-press'];
const PCs = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', hmac = (k, m) => createHmac('sha256', k).update(m).digest();
const pass3 = (ik, day, n) => { const b = hmac(ik, `p3:${day}:${n}`); const c = [PCs[b[0] % 22], PCs[22 + b[1] % 8], PCs[b[2] % 30]]; if (b[3] & 1) [c[0], c[1]] = [c[1], c[0]]; return c.join(''); };
const dayOf = (pk, id, day) => { const ik = hmac(pk, 'island:' + id).toString('hex'), m = new Map(); for (let n = 0; n < 60; n++) { const c = pass3(ik, day, n); if (!m.has(c)) m.set(c, n); } return m; };
{ const d0 = melDay(); while (melDay(Date.now() + 6 * 60e3) !== d0 && melDay() === d0) await new Promise(r => setTimeout(r, 5e3)); }
const DAY0 = melDay(), { PK, BOTH, SITE } = (() => {
  for (let i = 0; i < 1e5; i++) { const pk = 'test-pass-key-' + i, L = dayOf(pk, 'laundromate', DAY0), N = dayOf(pk, 'novelglobal', DAY0); let both = '', site = '';
    for (const [c, n] of L) { const g = N.get(c); if (g == null || g < 30) continue; if (n >= 30 && !both) both = c; if (n >= 5 && n < 30 && !site) site = c; }
    if (!both || !site) continue;
    const T = dayOf(pk, 'tide-pool', DAY0), S = ISLES.filter(id => !['laundromate', 'novelglobal', 'tide-pool'].includes(id)).map(id => dayOf(pk, id, DAY0));
    if ([T, ...S].some(m => m.has(both) || m.has(site)) || [L, N, ...S].some(m => [...T.keys()].some(c => m.has(c)))) continue;
    return { PK: pk, BOTH: both, SITE: site }; }
  throw new Error('no pass key fits ' + DAY0); })();
const results = []; const check = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`);
const server = createTestHarness({ root: ROOT, workers: [{ configPath: './wrangler.jsonc', secrets: { ADMIN_KEY: KEY, PASS_KEY: PK, NO_NET: '1', NOTES_FEED: 'feedwordfeedword' } }] });
const { url } = await server.listen(); const O = url.origin;
let GAPN = 0;
const call = async (p, { method = 'GET', body, key, token, origin = O, raw, ip, gap, home } = {}) => {
  const headers = { origin }; if (ip) headers['cf-connecting-ip'] = ip; if (home) headers['x-home'] = home;
  /* one print a minute for each person: each test print comes from a person of its own, unless the test is about that minute */
  if (!gap && method === 'POST' && p === '/api/stories' && body && body.dest) headers['cf-connecting-ip'] = (ip || '10.77.0') + '.' + (++GAPN); if (body !== undefined) headers['content-type'] = 'application/json'; if (key) headers.authorization = `Bearer ${key}`; if (token) headers.authorization = `Bearer ${token}`;
  const r = await server.fetch(new URL(p, O), { method, headers, body: raw != null ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  const t = r.headers.get('content-type') || ''; return { status: r.status, type: t, acao: r.headers.get('access-control-allow-origin'), island: r.headers.get('x-island'), open: r.headers.get('x-open'), pk: r.headers.get('x-pk'), edit: r.headers.get('x-edit'), json: /json/.test(t) ? await r.json() : null, text: /text/.test(t) ? await r.text() : null, bin: /image/.test(t) ? Buffer.from(await r.arrayBuffer()) : null };
};
const SIG = Buffer.from(JSON.stringify({ c: 'DA-7K2Q', t: 'hs0d7', p: [-37.77, 144.96, 'bird', 'Noisy Miner', 'Manorina melanocephala', 'BRUNSWICK', 0], l: ['A line', '', '', ''], k: [], e: [] })).toString('base64url');
const JPEG_B = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]), JPEG = 'data:image/jpeg;base64,' + JPEG_B.toString('base64');
/* a print's bytes: started, what is given, fed and cut */
const SLIP = (...p) => Buffer.concat([Buffer.from([0x1B, 0x40]), ...p.map(x => Buffer.from(x)), Buffer.from([0x1B, 0x64, 4, 0x1D, 0x56, 0x42, 0])]);
const story = (code, extra = {}) => ({ kind: 'story', code, body: SIG, lat: -37.77, lng: 144.96, ...extra });

try {
  /* what is made is a draft until the approval page shows it on the site: these checks show it */
  { const st0 = await call('/api/settings'); check('what people make starts hidden from visitors, the example shown', st0.json.madeShow === false && st0.json.exampleShow === true, JSON.stringify(st0.json));
    check('free printing on and the print pass on, short codes, to begin with', st0.json.freePrint === true && st0.json.passOn === true && st0.json.codeLen === 3 && st0.json.touchPass === '', JSON.stringify([st0.json.freePrint, st0.json.passOn, st0.json.codeLen, st0.json.touchPass]));
    { const m3 = (await call('/api/mine/AB3')).json; check('everything open to begin with, and a code nobody has printed is still not a printed one (open never proves presence)', st0.json.allOpen === true && m3.open === true && m3.printed === false, JSON.stringify(m3)); }
    /* the checks below are of what codes and passes guard, so they run with ALL OPEN off */
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { madeShow: true, freePrint: false, passOn: true, allOpen: false } });
    check('with ALL OPEN off, a code nobody has printed is not a printed one', (await call('/api/mine/AB4')).json.printed === false, ''); }
  /* every line: the approval page changes a line, and every page that reads the settings (and every island, from its kept copy) has it */
  { const say = JSON.stringify({ GHOST: 'PHANTOM', 'PRINT AGAIN': 'GO' });
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { say } });
    const st1 = (await call('/api/settings')).json; check('a line changed on the approval page reaches the settings any page reads', st1.say === say, String(st1.say));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { say: 'x'.repeat(33000) } }); check('the lines are kept to their size (a page that cannot read them shows each line as built)', (await call('/api/settings')).json.say.length === 32000, '');
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { say: '' } }); }
  /* and the list the approval page edits holds every line of the paper's three cards and the home's toggle, and nothing they do not show */
  { const L = JSON.parse(fs.readFileSync(new URL('../repo-static/lines.json', import.meta.url), 'utf8')), pj = fs.readFileSync(new URL('../repo-static/paper.js', import.meta.url), 'utf8'), hj = fs.readFileSync(new URL('../src/base/home.js', import.meta.url), 'utf8');
    const three = pj.slice(pj.indexOf('var THREE = ['), pj.indexOf('];', pj.indexOf('var THREE = ['))), shown = [...three.matchAll(/(?:line|label): '([^']+)'|\['([^']+)', (?:null|'[^']*')\]/g)].map(m => m[1] || m[2]);
    check('every line of the paper\'s three cards is on the approval page\'s list, and only those', shown.every(t => L.PAPER.includes(t)) && L.PAPER.every(t => shown.includes(t)), JSON.stringify(shown.filter(t => !L.PAPER.includes(t))));
    check('the home\'s toggle word is on the list', L.HOME.every(t => hj.includes("'" + t + "'")), ''); }
  /* the shelf as an island copies it: every page it lists arrives exactly as its sum says, in a type nothing on the way writes into; a browser still goes on to the page's own address */
  { const { createHash } = await import('crypto'), L = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist/shelf.json'), 'utf8')).files.filter(f => f.p.endsWith('.html')), bad = [];
    for (const f of L) { const r = await server.fetch(new URL('/' + f.p, O), { headers: { 'user-agent': 'island/v1.5.0' }, redirect: 'manual' }), b = Buffer.from(await r.arrayBuffer());
      if (r.status !== 200 || createHash('sha256').update(b).digest('hex') !== f.h || !/no-transform/.test(r.headers.get('cache-control') || '') || /html/.test(r.headers.get('content-type') || '')) bad.push(f.p + ' ' + r.status + ' ' + b.length + '/' + f.n); }
    const w = await server.fetch(new URL('/paper.html', O), { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'manual' });
    check('an island copying the shelf is given each page as built; a browser still goes on to the page itself', L.length > 3 && !bad.length && w.status === 307 && w.headers.get('location') === '/paper', JSON.stringify([L.length, bad, w.status, w.headers.get('location')])); }
  /* the book club: a genre with nothing kept and Open Library out of reach still answers (the public-domain shelf); a bad ask is refused */
  { const g = await call('/api/bookclub?g=fiction'), po = await call('/api/bookclub?g=poetry'), all = await Promise.all(['fiction', 'crime', 'sf', 'fantasy', 'romance', 'horror', 'historical', 'short', 'poetry', 'drama', 'essays', 'biography', 'history', 'philosophy', 'art', 'nature', 'food', 'travel', 'young', 'children', 'graphic'].map(x => call('/api/bookclub?g=' + x)));
    const rc = g.json.books.find(b => b[1] === 'Robinson Crusoe'), fl = g.json.books.map(b => b[6]), sorted = fl.indexOf(0) > 0 && fl.slice(fl.indexOf(0)).every(x => x === 0);
    check('the book club\'s shelves are kept by hand: Robinson Crusoe is fiction, 1719, a full book; poetry holds no novel; every genre has its books, full books first, each with a title, an author and a year', g.status === 200 && rc && rc[3] === '1719' && rc[6] === 1 && !po.json.books.some(b => b[1] === 'Robinson Crusoe') && po.json.books.some(b => b[1] === 'Leaves of Grass' && b[3] === '1855') && sorted && all.every(r => r.status === 200 && r.json.books.length >= 15 && r.json.books.every(b => b[1] && b[2] && /\d/.test(b[3]))), JSON.stringify({ rc, n: all.map(r => r.json.books.length) }));
    const bad = await Promise.all(['g=nope', 'w=123', 'q=x'].map(q => call('/api/bookclub?' + q))); check('the book club refuses a genre it has not, a work id that is not one, a one-letter search', bad.every(r => r.status === 400), bad.map(r => r.status).join());
    const l = await call('/api/bookclub'); check('the book club lists its genres', Array.isArray(l.json.genres) && l.json.genres.includes('essays') && l.json.genres.length === 21, JSON.stringify(l.json)); }
  /* the course cards: their weeks kept in admin (WORDS > COURSES), each week cleaned; none in the settings anyone reads */
  { const empty = await call('/api/courses'); check('no courses until admin keeps some', empty.status === 200 && Array.isArray(empty.json.courses) && empty.json.courses.length === 0, JSON.stringify(empty.json));
    const wk = n => ({ n: 'W' + n, q: 'Q' + n + '?', d: 'd', p: 'p', l: 'l', k: 'k', s: ['a', 'b'], deck: 'x'.repeat(20) });
    const list = [{ id: 'aa', name: 'A', look: 'fai', weeks: [1, 2, 3].map(wk) }, { id: 'BAD ID', name: 'B', weeks: [wk(1)] }, { id: 'cc', name: 'C', weeks: [] }, { id: 'dd', name: 'D', look: 'odd', weeks: [{ ...wk(1), deck: 'no/slash', s: 'not a list' }] }];
    const sv = await call('/api/admin/settings', { method: 'POST', key: KEY, body: { courses: JSON.stringify(list) } }); const c = await call('/api/courses'), st = await call('/api/settings');
    check('admin keeps the courses: a good id with its weeks, a bad id or no weeks left out, an odd look and a bad deck made plain; the settings anyone reads do not carry them', sv.status === 200 && c.json.courses.map(x => x.id).join() === 'aa,dd' && c.json.courses[0].weeks.length === 3 && c.json.courses[0].look === 'fai' && c.json.courses[1].look === 'sis' && c.json.courses[1].weeks[0].deck === '' && c.json.courses[1].weeks[0].s.length === 0 && !('courses' in st.json), JSON.stringify(c.json).slice(0, 300));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { courses: '' } }); }
  { const empty = await call('/api/wild'); check('no Wild Axis cards until admin keeps some', empty.status === 200 && Array.isArray(empty.json.cards) && empty.json.cards.length === 0, JSON.stringify(empty.json));
    const deck = { cover: { q: ['a', 'b'] }, cards: [{ n: 'I', t: 'One', h: 'h', v: ['v1', 'v2'], i: 'i', w: { W: 'w', H: 'h', Z: 'no' }, l: [{ t: 'a', u: 'https://example.org/a' }, { t: 'b', u: 'javascript:alert(1)' }] }, { n: 'bad', t: 'Two' }, { n: 'II', t: '' }] };
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { wild: JSON.stringify(deck) } }); const w = await call('/api/wild'), st = await call('/api/settings');
    check('admin keeps the Wild Axis: a card with a numeral and a title, its versions and W.I.S.H. kept to their letters; the settings anyone reads do not carry it', w.json.cards.length === 1 && w.json.cards[0].v.length === 2 && Object.keys(w.json.cards[0].w).join() === 'W,H' && w.json.cards[0].l.length === 1 && w.json.cover.q.length === 2 && !('wild' in st.json), JSON.stringify(w.json).slice(0, 300));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { wild: '' } }); }
  /* CLASS: the owner (here novel.global's, by the approval page's key) keeps a class; locked, anyone sees names but never species;
     a student opens their name with their species, ticks this week only, links a code */
  { const mel = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date()), d0 = new Date(mel + 'T00:00:00Z'), mon = new Date(d0 - ((d0.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    const doc = { locked: false, classes: [{ id: 'c1', name: 'STUDIO', start: mon, weeks: 12, breaks: [], students: [{ id: 'a1', name: 'Ada', sp: 'wombat' }, { id: 'b2', name: 'Bo', sp: 'GALAH' }], wk: { 1: { n: 'Kelp', code: 'tide pool', read: 'Chapter one.', chal: 'Print a map.' } }, content: { 1: [{ k: 'text', t: 'Welcome.' }, { k: 'text', t: 'Notes for me.', hide: true }, { k: 'file', u: 'javascript:alert(1)' }] }, dates: [{ t: 'Brief 1', due: mon, w: '30', r: 'Clear.' }] }] };
    const o1 = await call('/api/class', { method: 'POST', key: KEY, body: { doc } }), p0 = await call('/api/class?isle=novelglobal');
    const o2 = await call('/api/class', { method: 'POST', key: KEY, body: { doc: { ...doc, locked: true } } }), p1 = await call('/api/class?isle=novelglobal'), c1 = (p1.json.classes || [])[0] || {};
    const bad = await call('/api/class/in', { method: 'POST', body: { isle: 'novelglobal', c: 'c1', s: 'a1', sp: 'koala' } }), nocode = await call('/api/class/in', { method: 'POST', body: { isle: 'novelglobal', c: 'c1', s: 'a1', sp: 'Wombat', here: true } }), ok = await call('/api/class/in', { method: 'POST', body: { isle: 'novelglobal', c: 'c1', s: 'a1', sp: 'Wombat', here: true, code: 'Tide  Pool', link: 'KTW' } });
    const again = await call('/api/class/in', { method: 'POST', body: { isle: 'novelglobal', c: 'c1', s: 'a1', sp: 'wombat', here: true, code: 'TIDE POOL' } }), anon = await call('/api/class', { method: 'POST', body: { doc } }), own = await call('/api/class?own=1', { key: KEY });
    check('CLASS: unlocked, nothing shows; locked, names, shown content and dates, never species or what is hidden; the wrong species is refused; the right one ticks this week only and links a code; only the owner changes it',
      o1.status === 200 && p0.json.locked === false && o2.status === 200 && p1.json.locked && c1.now === 1 && c1.students.length === 2 && !JSON.stringify(p1.json).includes('WOMBAT') && c1.content['1'].length === 1 && c1.dates[0].w === '30' && c1.weeks === 12 && c1.end
      && c1.wk['1'].n === 'Kelp' && c1.wk['1'].lock && c1.wk['1'].read === 'Chapter one.' && !JSON.stringify(p1.json).includes('TIDE') && nocode.status === 403 && JSON.stringify(nocode.json.here || null) === 'null' && bad.status === 403 && ok.status === 200 && JSON.stringify(ok.json.here) === '[1]' && ok.json.link === 'KTW' && JSON.stringify(again.json.here) === '[1]' && anon.status === 401 && own.json.marks.length === 1 && own.json.links[0].link === 'KTW' && own.json.doc.classes[0].students[0].sp === 'WOMBAT',
      JSON.stringify({ p0: p0.json, c1, bad: bad.status, ok: ok.json, again: again.json, anon: anon.status, own: own.json.marks }));
    { const go = (s, sp, ip) => call('/api/class/in', { method: 'POST', ip, body: { isle: 'novelglobal', c: 'c1', s, sp, here: true, code: 'TIDE POOL' } }), all = []; for (let i = 0; i < 70; i++) all.push((await go(i % 2 ? 'a1' : 'b2', i % 2 ? 'wombat' : 'galah', '10.77.0.1')).status);
      const w = []; for (let i = 0; i < 14; i++) w.push((await go('a1', 'guess ' + i, '10.77.0.2')).status); const after = (await go('a1', 'wombat', '10.77.0.2')).status, room = (await go('b2', 'galah', '10.77.0.2')).status, near = (await go('a1', 'wombat', '10.77.0.1')).status;
      check('CLASS: a whole class on one Wi-Fi all get in; one name tried over and over stops for that name, never for the room', all.every(x => x === 200) && w.slice(0, 12).every(x => x === 403) && w[12] === 429 && after === 429 && room === 200 && near === 200, JSON.stringify({ in: all.filter(x => x === 200).length, w: w.join(), after, room, near }));
      for (let i = 0; i < 14; i++) await call('/api/class?own=1', { key: 'old-island-key-number-' + i, ip: '10.77.0.3' }); const pw = await call('/api/class?own=1', { key: KEY, ip: '10.77.0.3' }), ad = await call('/api/admin/stories', { key: KEY, ip: '10.77.0.3' });
      check('old island keys tried from one place do not count against the approval page', pw.status === 200 && !!pw.json.doc && ad.status === 200, JSON.stringify([pw.status, ad.status])); }
    await call('/api/class', { method: 'POST', key: KEY, body: { doc: { locked: false, classes: [] } } }); }
  const h = await call('/api/health');
  check('health answers ok with the build', h.status === 200 && /^ok \w+/.test(h.text), h.text);
  const pa = await call('/api/partners');
  check('every partner place has a print queue, none paired yet', pa.status === 200 && ['milkbar', 'kines', 'elsie'].every(id => pa.json.partners.some(p => p.id === id && !p.paired && !p.ready)), JSON.stringify(pa.json));
  check('novel.global has its own print queue too', pa.json.partners.some(p => p.id === 'novelglobal'), JSON.stringify(pa.json.partners.map(p => p.id)));
  /* stage 5: a place suggested waits; shown on the approval page it is listed for everyone, changed, and deleted */
  const pg = await call('/api/places', { method: 'POST', body: { n: 'Test Repair Cafe', what: 'Fixes things', url: 'https://example.org/', lat: -37.77, lng: 144.97, cat: 'circular' }, ip: '10.9.9.9' });
  const pBad = await call('/api/places', { method: 'POST', body: { n: '', lat: 900, lng: 0 }, ip: '10.9.9.9' });
  const pl0 = await call('/api/places'), pw = await call('/api/admin/places?status=waiting', { key: KEY });
  await call(`/api/admin/places/${pg.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } }); const pl1 = await call('/api/places');
  await call(`/api/admin/places/${pg.json.id}`, { method: 'POST', key: KEY, body: { action: 'edit', n: 'Test Repair Café', lat: -37.771, lng: 144.971, cat: 'circular' } }); const pl2 = await call('/api/places');
  const pAdd = await call('/api/admin/places', { method: 'POST', key: KEY, body: { n: 'Added Here', lat: -37.76, lng: 144.96 } }), pNo = await call('/api/admin/places?status=waiting', { ip: '10.8.8.8' });
  await call(`/api/admin/places/${pg.json.id}`, { method: 'POST', key: KEY, body: { action: 'delete' } }); const pl3 = await call('/api/places');
  check('a place suggested waits, then is listed once shown, changed, added and deleted on the approval page', pg.status === 201 && pBad.status === 400 && !pl0.json.places.some(p => p.id === pg.json.id) && pw.json.places.some(p => p.id === pg.json.id)
    && pl1.json.places.some(p => p.id === pg.json.id) && pl2.json.places.some(p => p.n === 'Test Repair Café') && pAdd.status === 201 && pNo.status === 401 && !pl3.json.places.some(p => p.id === pg.json.id) && pl3.json.places.some(p => p.n === 'Added Here'),
    JSON.stringify([pg.status, pBad.status, pl1.json.places.length, pl3.json.places.map(p => p.n)]));
  /* stage 4: iNaturalist and OpenStreetMap through novel.global, and nothing else through it */
  const ia = await call('/api/inat/users/1'), ib = await call('/api/inat/observations/x'), ic = await call('/api/inat/../admin/stories');
  check('iNaturalist through novel.global: only the routes the site uses', ia.status === 400 && ib.status === 400 && ic.status !== 200, JSON.stringify([ia.status, ib.status, ic.status]));
  const oa = await call('/api/osm?q=shops&bb=-37.78,144.96,-37.77,144.97'), ob = await call('/api/osm?q=places&bb=-37.785,144.96,-37.77,144.97'), oc = await call('/api/osm?q=places&bb=-37.9,144.9,-37.7,145.1'),
    od = await call('/api/osm?q=water&bb=-37.8,144.95,-37.7,145.05'), oe = await call('/api/osm?q=places&bb=-37.77,144.96,-37.78,144.97'), of = await call('/api/osm?q=places&bb=1,2,3');
  check('OpenStreetMap through novel.global: only places or water, in whole tiles, a few at a time', [oa, ob, oc, od, oe, of].every(r => r.status === 400), JSON.stringify([oa, ob, oc, od, oe, of].map(r => r.status)));
  const im1 = await call('/api/img?u=' + encodeURIComponent('https://example.org/photos/1/medium.jpg')), im2 = await call('/api/img?u=' + encodeURIComponent('http://static.inaturalist.org/photos/1/medium.jpg')), im3 = await call('/api/img?u=' + encodeURIComponent('https://static.inaturalist.org/sounds/1.mp3'));
  check('photographs pass through from iNaturalist only', im1.status === 400 && im2.status === 400 && im3.status === 400, `${im1.status} ${im2.status} ${im3.status}`);

  /* the mesh is off as built: nothing goes to it, no island is shown on it; one switch in admin turns it on */
  { const ms0 = await call('/api/settings'), mz = await call('/api/stories', { method: 'POST', ip: '10.0.0.66', body: story('DA-M0FF', { dest: 'mesh', mesh: 'DA-M0FF A LINE' }) }), mp = await call('/api/partners');
    check('the mesh is off as built: not offered, refused if sent to; one switch turns it on', ms0.json.meshOn === false && mz.status === 403 && mp.json.meshOn === false, JSON.stringify([ms0.json.meshOn, mz.status, mp.json.meshOn]));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { meshOn: true } }); }
  /* a story sent to Milk Bar: it waits, and so does its print */
  const s1 = await call('/api/stories', { method: 'POST', body: story('DA-7K2Q', { dest: 'milkbar', escpos: Buffer.from([0x1B, 0x40, 65, 10]).toString('base64'), mesh: 'DA-7K2Q NOISY MINER', photo: JPEG }) });
  check('a story sent waits for approval, and its print waits with it', s1.status === 201 && s1.json.status === 'waiting' && s1.json.job && s1.json.job.status === 'held', JSON.stringify(s1.json));
  const pub0 = await call('/api/stories'); const one0 = await call('/api/stories/DA-7K2Q'); const ph0 = await call(`/api/photos/${s1.json.id}`);
  check('until it is approved nobody else sees it, nor its photograph', pub0.json.stories.length === 0 && one0.status === 404 && ph0.status === 404, `${pub0.json.stories.length} · ${one0.status} · ${ph0.status}`);
  const r0 = await call(`/api/receipts/${s1.json.id}`);
  check('the sender can see where it is', r0.status === 200 && r0.json.status === 'waiting' && r0.json.job.status === 'held', JSON.stringify(r0.json));

  /* the approval page */
  const a0 = await call('/api/admin/stories'); const a1 = await call('/api/admin/stories', { key: 'wrong' });
  check('the approval page refuses anyone without the password', a0.status === 401 && a1.status === 401, `${a0.status} · ${a1.status}`);
  const a2 = await call('/api/admin/stories?status=waiting', { key: KEY });
  check('with it, everything waiting is listed', a2.status === 200 && a2.json.stories.some(s => s.id === s1.json.id && s.photo && s.dest === 'milkbar' && s.job === 'held'), JSON.stringify(a2.json.stories.map(s => s.code)));
  const tok = await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'token' } });
  check('a printer token is made once, on the approval page', tok.status === 200 && /^[a-z2-9]{32}$/.test(tok.json.token), JSON.stringify(tok.json));
  const T = tok.json.token;
  const n0 = await call('/api/printers/milkbar/next', { token: T }); const nx = await call('/api/printers/milkbar/next', { token: 'nope' });
  check('a held print is not given to the printer; a wrong token gets nothing', n0.status === 204 && nx.status === 401, `${n0.status} · ${nx.status}`);
  const pa2 = await call('/api/partners');
  check('the printer that asked shows as ready', pa2.json.partners.find(p => p.id === 'milkbar').ready === true, JSON.stringify(pa2.json.partners[0]));

  await call(`/api/admin/stories/${s1.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  { const ov = await call('/api/admin/overview', { key: KEY }); check('a photograph is kept in R2, not in the database, and counted there', ov.json.use.r2 >= JPEG_B.length, JSON.stringify(ov.json.use)); }
  const pub1 = await call('/api/stories'); const one1 = await call('/api/stories/DA-7K2Q'); const ph1 = await call(`/api/photos/${s1.json.id}`); const r1 = await call(`/api/receipts/${s1.json.id}`);
  check('approved: it is shown to everyone, with its photograph, and its print joins the queue', pub1.json.stories.filter(s => s.kind === 'story').length === 1 && pub1.json.stories[0].body === SIG && one1.status === 200 && ph1.status === 200 && ph1.type === 'image/jpeg' && !!ph1.bin && ph1.bin.equals(JPEG_B) && r1.json.job.status === 'queued' && r1.json.job.ahead === 0, JSON.stringify({ n: pub1.json.stories.length, r: r1.json }));

  /* the receiver at Milk Bar pulls it, prints it, and says so */
  const j1 = await call('/api/printers/milkbar/next', { token: T }); const j2 = await call('/api/printers/milkbar/next', { token: T });
  check('the printer takes the job, with its ESC/POS bytes and its mesh line; nobody else gets it while it prints', j1.status === 200 && j1.json.code === 'DA-7K2Q' && j1.json.escpos && j1.json.mesh === null && j2.status === 204, JSON.stringify({ j1: j1.json && { ...j1.json, escpos: !!j1.json.escpos }, j2: j2.status }));
  await call(`/api/printers/milkbar/jobs/${j1.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } });
  const r2 = await call(`/api/receipts/${s1.json.id}`);
  check('and once printed, the sender sees it printed', r2.json.job.status === 'printed' && !!r2.json.job.done, JSON.stringify(r2.json));
  /* 1.0 C: the calibration strip goes to the printer with its own bytes; garbage is refused; the styles setting keeps a mod pack */
  { const esc = Buffer.from([0x1B, 0x40, 0x1D, 0x76, 0x30, 0, 1, 0, 1, 0, 0xFF]).toString('base64');
    const sp = await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'strip', escpos: esc } }), sx = await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'strip', escpos: '<b>' } });
    const js = await call('/api/printers/milkbar/next', { token: T }); if (js.json && js.json.job) await call(`/api/printers/milkbar/jobs/${js.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } });
    /* the test log: a test slip sent with its record keeps it after it prints; the next number follows */
    const tl0 = await call('/api/admin/tests', { key: KEY }), note = JSON.stringify({ n: tl0.json.next, kind: 'TUNE', said: ['SET CRISP'], keys: ['A  MID 0.53'] });
    await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'strip', escpos: esc, note } }); const jt = await call('/api/printers/milkbar/next', { token: T }); if (jt.json && jt.json.job) await call(`/api/printers/milkbar/jobs/${jt.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } });
    const tl1 = await call('/api/admin/tests', { key: KEY });
    check('the test log keeps the number, settings and letters after it prints, counts on to the next', tl1.status === 200 && tl1.json.tests[0].note === note && tl1.json.tests[0].status === 'printed' && tl1.json.next === tl0.json.next + 1, JSON.stringify([tl0.json && tl0.json.next, tl1.json && tl1.json.next, tl1.json && tl1.json.tests && tl1.json.tests[0]]));
    const pack = JSON.stringify({ packs: [{ name: 'A PACK', by: 'an artist', styles: [{ id: 'grain', fonts: { body: 'mono' } }], off: [] }] });
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { styles: pack } }); const pub = await call('/api/settings');
    check('the calibration strip prints with its own bytes (garbage refused); a mod pack is kept in the settings every phone reads', sp.status === 200 && sx.status === 400 && js.json && js.json.code === 'DA-STRIP' && js.json.escpos === esc && pub.json.styles === pack,
      JSON.stringify([sp.status, sx.status, js.json && js.json.code, pub.json.styles && pub.json.styles.length])); }

  /* held up on the approval page: starred for everyone, with how often it has printed */
  await call(`/api/admin/stories/${s1.json.id}`, { method: 'POST', key: KEY, body: { action: 'star' } });
  const sp = (await call('/api/stories')).json.stories.find(x => x.code === 'DA-7K2Q');
  check('a story starred on the approval page comes to everyone starred, with its prints counted', sp && sp.star === true && sp.printed === 1, JSON.stringify(sp && { star: sp.star, printed: sp.printed }));

  /* refused: never shown, never printed */
  const s2 = await call('/api/stories', { method: 'POST', body: story('DA-8M3R', { dest: 'milkbar', escpos: 'G0A=' }) });
  await call(`/api/admin/stories/${s2.json.id}`, { method: 'POST', key: KEY, body: { action: 'refuse' } });
  const r3 = await call(`/api/receipts/${s2.json.id}`); const one3 = await call('/api/stories/DA-8M3R'); const n3 = await call('/api/printers/milkbar/next', { token: T });
  check('refused: never shown, never printed', r3.json.status === 'refused' && !r3.json.job && one3.status === 404 && n3.status === 204, JSON.stringify({ r3: r3.json, one: one3.status, next: n3.status }));

  /* a printer trusted to print without approval */
  await call('/api/admin/printers/kines', { method: 'POST', key: KEY, body: { action: 'auto', on: true } });
  const s4 = await call('/api/stories', { method: 'POST', body: story('DA-9N4S', { dest: 'kines', escpos: 'G0A=' }) });
  check('a printer set to print without approval queues at once; the story still waits to be shown', s4.json.job.status === 'queued' && (await call('/api/stories/DA-9N4S')).status === 404, JSON.stringify(s4.json));

  /* the nature station: on the map for every visitor, unless unlocked on the approval page */
  const st0 = await call('/api/settings'); const stx = await call('/api/admin/settings', { method: 'POST', body: { lifeLock: false } });
  const st1 = await call('/api/admin/settings', { method: 'POST', key: KEY, body: { lifeLock: false } }); const st2 = await call('/api/settings');
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { lifeLock: true } }); const st3 = await call('/api/settings');
  check('the nature station is locked on for everyone until unlocked on the approval page; nobody else can', st0.json.lifeLock === true && stx.status === 401 && st1.json.lifeLock === false && st2.json.lifeLock === false && st3.json.lifeLock === true, JSON.stringify({ st0: st0.json, stx: stx.status, st2: st2.json, st3: st3.json }));

  /* the first board's template, in words: rewritten on the approval page and served to everyone; nobody else can; too long is cut */
  const tw = 'W · WHAT WE SAW\nCounts and maps.\n\n140.85 · NOTE\nA note.';
  const tpx = await call('/api/admin/settings', { method: 'POST', body: { template: 'no' } });
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { template: tw } }); const tp1 = (await call('/api/settings')).json.template;
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { template: 'x'.repeat(7000) } }); const tp2 = (await call('/api/settings')).json.template.length;
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { template: '' } }); const tp3 = (await call('/api/settings')).json.template;
  check('the first board\'s words are rewritten on the approval page and served to everyone; nobody else can; too long is cut; emptied, the site\'s own stand', tpx.status === 401 && tp1 === tw && tp2 === 6000 && tp3 === '', JSON.stringify({ tpx: tpx.status, tp1, tp2, tp3 }));
  /* INTENTION's and W.I.S.H.'s words, the same way: only those rewritten, as JSON */
  const ww = JSON.stringify({ 'w.word': 'stories', 'intention.ask': 'what will you do?' });
  const wwx = await call('/api/admin/settings', { method: 'POST', body: { words: ww } });
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { words: ww } }); const ww1 = (await call('/api/settings')).json.words;
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { words: '' } }); const ww2 = (await call('/api/settings')).json.words;
  check('INTENTION\'s and W.I.S.H.\'s words are rewritten on the approval page and served to everyone; nobody else can; emptied, the site\'s own stand', wwx.status === 401 && ww1 === ww && ww2 === '', JSON.stringify({ wwx: wwx.status, ww1, ww2 }));
  /* cities and data packs, written as words on the approval page and served to everyone */
  const cityW = '# Sydney\ncentre, -33.8688, 151.2093\nThe Rocks, -33.8599, 151.2090';
  const cityX = await call('/api/admin/settings', { method: 'POST', body: { cities: cityW } });
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { cities: cityW } }); const city1 = (await call('/api/settings')).json.cities;
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { cities: '' } }); const city2 = (await call('/api/settings')).json.cities;
  check('cities and their places are written on the approval page and served to everyone; nobody else can; emptied, none', cityX.status === 401 && city1 === cityW && city2 === '', JSON.stringify({ cityX: cityX.status, city1, city2 }));

  /* online on the map: switched on the approval page, with or without a Pi listening */
  const lv0 = (await call('/api/partners')).json.partners.find(p => p.id === 'elsie');
  const lvx = await call('/api/admin/printers/elsie', { method: 'POST', body: { action: 'live', on: true } });
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'live', on: true } });
  const lv1 = (await call('/api/partners')).json.partners.find(p => p.id === 'elsie');
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'live', on: false } });
  const lv2 = (await call('/api/partners')).json.partners.find(p => p.id === 'elsie');
  check('a printer is switched online on the map from the approval page, and off again; nobody else can', lv0.live === false && lvx.status === 401 && lv1.live === true && lv2.live === false, JSON.stringify({ lv0, lvx: lvx.status, lv1, lv2 }));
  /* the starting printers are two-way with every connection on, for remixing; TWO-WAY is switched on the approval page */
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'two', on: false } });
  const tw1 = (await call('/api/partners')).json.partners.find(p => p.id === 'elsie');
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'two', on: true } });
  const tw2 = (await call('/api/partners')).json.partners.find(p => p.id === 'elsie');
  check('a starting island is two-way with every connection on; the approval page makes it one-way, and two-way again', lv0.two === true && lv0.links.length === 6 && tw1.two === false && tw2.two === true, JSON.stringify({ lv0: lv0.two, links: lv0.links, tw1: tw1.two, tw2: tw2.two }));

  /* renamed on the approval page: the name changes everywhere, the id (and every link and token) stays; nobody else can */
  const nm1 = await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'name', name: '  Elsie   Corner  Bar ' } });
  const nmP = (await call('/api/partners')).json.partners.find(p => p.id === 'elsie');
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'name', name: lv0.name } });
  check('a printer is renamed on the approval page, its id kept', nm1.status === 200 && nmP && nmP.name === 'Elsie Corner Bar', JSON.stringify({ nm1: nm1.status, nmP }));

  /* to the local mesh: nothing printed; the mesh line goes to each paired printer whose radio is on, once approved */
  await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'mesh', on: true } });
  const MESH = 'DA-M5H1 NOISY MINER\n-37.7700,144.9600\nA line';
  const m0 = await call('/api/stories', { method: 'POST', ip: '10.0.0.6', body: story('DA-M5H1', { dest: 'mesh' }) });
  const m1 = await call('/api/stories', { method: 'POST', ip: '10.0.0.6', body: story('DA-M5H1', { dest: 'mesh', mesh: MESH }) });
  const pm = (await call('/api/partners')).json.partners;
  check('sent to the local mesh: it goes at once, with a mesh line for each radio that is on', m0.status === 400 && m1.status === 201 && m1.json.job && m1.json.job.status === 'queued' && pm.find(p => p.id === 'milkbar').mesh === true && pm.find(p => p.id === 'kines').mesh === false, JSON.stringify({ m0: m0.status, m1: m1.json, pm }));
  await call(`/api/admin/stories/${m1.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  const mj = await call('/api/printers/milkbar/next', { token: T });
  check('the radio gets the mesh line alone, no bytes to print', mj.status === 200 && mj.json.code === 'DA-M5H1' && mj.json.escpos === null && mj.json.mesh === MESH, JSON.stringify(mj.json));
  await call(`/api/printers/milkbar/jobs/${mj.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } });

  /* a touch screen beside a printer: its own token, shown once; every slip waits for it; a press prints, a long press squashes */
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { touchOn: true } });   // touch screens are off unless turned on
  const tc = await call('/api/admin/printers/kines', { method: 'POST', key: KEY, body: { action: 'touch', on: true } }); const TT = tc.json && tc.json.token;
  const tcx = await call('/api/admin/printers/kines', { method: 'POST', body: { action: 'touch', on: true } });
  await call('/api/touch/kines', { token: TT });   // the screen checks in (it asks every two seconds); a screen not heard from is passed by
  const WISH = { type: 'noticed', lat: -37.77, lng: 144.96, text: 'to keep the creek cool', wish: ['One', 'Two', 'Three', 'Four'], tx: { n: 'Manorina melanocephala', cn: 'Noisy Miner' } };
  const tA = await call('/api/stories', { method: 'POST', ip: '10.0.0.8', body: { kind: 'record', code: 'DA-T0CA', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const tB = await call('/api/stories', { method: 'POST', ip: '10.0.0.8', body: { kind: 'record', code: 'DA-T0CB', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const tl = await call('/api/touch/kines', { token: TT }); const tlx = await call('/api/touch/kines', { token: 'nope' }); const tly = await call('/api/touch/milkbar', { token: TT });
  const h0 = tl.json && tl.json.held.find(h => h.code === 'DA-T0CA');
  check('a touch screen has its own token, shown once; with it on, slips wait and it sees them with their words; no other token or printer', tcx.status === 401 && typeof TT === 'string' && TT.length > 16 && tA.json.job.status === 'held' && tl.status === 200 && h0 && h0.say === 'to keep the creek cool' && h0.wish.length === 4 && h0.life === 'Noisy Miner' && h0.paper === true && tl.json.waiting === 2 && tl.json.wait === 2 && tl.json.printing >= 1 && tlx.status === 401 && tly.status === 401,
    JSON.stringify({ tcx: tcx.status, tA: tA.json.job, tl: tl.status, waiting: tl.json && tl.json.waiting, printing: tl.json && tl.json.printing, h0, tlx: tlx.status, tly: tly.status }));
  const pr = await call(`/api/touch/kines/${tA.json.job.id}`, { method: 'POST', token: TT, body: { action: 'print' } });
  const sq = await call(`/api/touch/kines/${tB.json.job.id}`, { method: 'POST', token: TT, body: { action: 'squash' } });
  const rA = await call(`/api/receipts/${tA.json.id}`); const rB = await call(`/api/receipts/${tB.json.id}`); const tl2 = await call('/api/touch/kines', { token: TT });
  /* v0.7: the screen shows a pass to use once today, or takes one typed; a code used there is gone */
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { touchPass: 'show' } }); const ts1 = await call('/api/touch/kines', { token: TT }), tsc = ts1.json && ts1.json.pass;
  const tsT = await call('/api/touch/kines/pass', { method: 'POST', token: TT, body: { action: 'type', code: tsc } });
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { touchPass: 'type' } }); const tsT2 = await call('/api/touch/kines/pass', { method: 'POST', token: TT, body: { action: 'type', code: tsc } }), ts2 = await call('/api/touch/kines', { token: TT });
  const tsShow = await (async () => { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { touchPass: 'show' } }); return (await call('/api/touch/kines', { token: TT })).json.pass; })();
  const tsBad = await call('/api/admin/settings', { method: 'POST', key: KEY, body: { touchPass: 'loud', codeLen: 5 } }); await call('/api/admin/settings', { method: 'POST', key: KEY, body: { touchPass: '' } });
  check('a touch screen shows a short pass (a letter and a number) when set to, takes one typed once, then shows the next; only the choices given are kept',
    /^(?=.*[2-9])(?=.*[A-Z])[A-Z2-9]{3}$/.test(tsc || '') && tsT.status === 403 && tsT2.status === 200 && ts2.json.pass === 'type' && tsShow && tsShow !== tsc && tsBad.json.touchPass === 'show' && tsBad.json.codeLen === 3,
    JSON.stringify({ tsc, tsT: tsT.status, tsT2: tsT2.json, ts2: ts2.json && ts2.json.pass, tsShow, bad: [tsBad.json.touchPass, tsBad.json.codeLen] }));
  await call('/api/admin/printers/kines', { method: 'POST', key: KEY, body: { action: 'touch', on: false } }); const tl3 = await call('/api/touch/kines', { token: TT });
  check('one press prints (queued), a long press squashes (gone); turned off, the token stops at once', pr.status === 200 && sq.status === 200 && rA.json.job.status === 'queued' && !rB.json.job && tl2.json.held.every(h => h.job !== tA.json.job.id && h.job !== tB.json.job.id) && tl3.status === 401,
    JSON.stringify({ pr: pr.status, sq: sq.status, a: rA.json.job, b: rB.json.job, tl3: tl3.status }));
  /* the gap between one person's prints: none to begin with; set on the approval page (here a minute), and an island may set its own */
  const g01 = await call('/api/stories', { method: 'POST', ip: '10.66.0.9', gap: true, body: { kind: 'record', code: 'DA-G4Q1', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const g02 = await call('/api/stories', { method: 'POST', ip: '10.66.0.9', gap: true, body: { kind: 'record', code: 'DA-G4Q2', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const gs0 = (await call('/api/admin/settings', { key: KEY })).json.printGap; await call('/api/admin/settings', { method: 'POST', key: KEY, body: { printGap: 60 } });
  check('no gap between prints to begin with; the approval page sets one', g01.status === 201 && g02.status === 201 && gs0 === 0, JSON.stringify([g01.status, g02.status, gs0]));
  const g1 = await call('/api/stories', { method: 'POST', ip: '10.66.0.1', gap: true, body: { kind: 'record', code: 'DA-G4P1', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const g2 = await call('/api/stories', { method: 'POST', ip: '10.66.0.1', gap: true, body: { kind: 'record', code: 'DA-G4P2', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const g3 = await call('/api/stories', { method: 'POST', ip: '10.66.0.2', gap: true, body: { kind: 'record', code: 'DA-G4P3', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  check('one print a minute for each person; someone else prints at once', g1.status === 201 && g2.status === 429 && g2.json.wait > 50 && g2.json.wait <= 60 && g3.status === 201, JSON.stringify([g1.status, g2.status, g2.json, g3.status]));
  /* the pages of one deck go together: the first waits its minute, the rest follow; a new deck inside the minute waits */
  const dk = i => call('/api/stories', { method: 'POST', ip: '10.66.0.3', gap: true, body: { kind: 'record', code: 'DA-GDK' + 'ABCE'[i], body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=', set: i < 3 ? 'deckAB12cd' : 'deckZZ99yy' } });
  const d1 = await dk(0), d2 = await dk(1), d3 = await dk(2), d4 = await dk(3);
  check('a deck prints all its pages; a new one inside the minute waits', [d1, d2, d3].every(r => r.status === 201) && d4.status === 429, JSON.stringify([d1.status, d2.status, d3.status, d4.status]));
  const ng = i => call('/api/stories', { method: 'POST', ip: '10.66.0.4', gap: true, body: { kind: 'record', who: 'G5P', code: 'DA-GNG' + 'ABCD'[i], body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'novelglobal', escpos: 'G0A=' } });
  const gi = await call('/api/admin/printers/novelglobal', { method: 'POST', key: KEY, body: { action: 'setup', gap: 0 } }), d5a = await ng(0), d5 = await ng(1);
  await call('/api/admin/printers/novelglobal', { method: 'POST', key: KEY, body: { action: 'setup', gap: null } }); const d6a = await ng(2), d6 = await ng(3); await call('/api/admin/settings', { method: 'POST', key: KEY, body: { printGap: 0 } });
  check('an island with no gap of its own prints at once, while the site keeps one; set back, it follows the site', gi.json.gap === 0 && d5a.status === 201 && d5.status === 201 && d6a.status === 201 && d6.status === 429, JSON.stringify([gi.json.gap, d5a.status, d5.status, d6a.status, d6.status]));

  /* the showcase: nine at a time in an order; a like once for each code; the maker sees opens and likes, and changes only their own */
  const sc_pm = await call('/api/plays', { method: 'POST', key: KEY, ip: '10.0.0.61', body: { who: 'Q7M', n: 'tide clock', th: 'cyan', src: 'print("hi")' } });
  const sc_pc = sc_pm.json.code, sc_sl = await call('/api/plays?o=liked&pg=0');
  const sc_l1 = await call(`/api/plays/${sc_pc}/like`, { method: 'POST', ip: '10.0.0.62', body: { who: 'R4T' } }), sc_l2 = await call(`/api/plays/${sc_pc}/like`, { method: 'POST', ip: '10.0.0.62', body: { who: 'R4T' } });
  await call(`/api/plays/${sc_pc}`); const sc_e0 = await call(`/api/plays/${sc_pc}/edit`, { method: 'POST', ip: '10.0.0.63', body: { who: 'R4T', th: 'pink' } }), sc_e1 = await call(`/api/plays/${sc_pc}/edit`, { method: 'POST', ip: '10.0.0.63', body: { who: 'Q7M', th: 'pink' } });
  const sc_mn = (await call('/api/plays/mine?who=Q7M')).json.plays.find(x => x.c === sc_pc), sc_sl2 = await call('/api/plays?o=liked&pg=0');
  check('the showcase: nine in an order, a like once a code, opens and likes for the maker, only the maker changes it', sc_pm.status === 201 && sc_sl.json.o === 'liked' && Array.isArray(sc_sl.json.plays) && sc_sl.json.plays.length <= 9 && sc_l1.json.n === 1 && sc_l2.json.n === 1 && sc_e0.status === 404 && sc_e1.status === 201 && sc_mn && sc_mn.th === 'pink' && sc_mn.lk === 1 && sc_mn.op >= 1 && sc_sl2.json.plays[1].c === sc_pc,
    JSON.stringify({ sc_pm: sc_pm.status, l: [sc_l1.json, sc_l2.json], e: [sc_e0.status, sc_e1.status], sc_mn, first: sc_sl2.json.plays.map(x => x.c).slice(0, 3) }));

  /* the showcase at scale: thirty more made at once, paged nine at a time with none lost or twice, found by name or code, grouped on a shelf,
     a star first, one kept off, a hero always with the big cards, and as many as novel.global allows */
  const SCN = []; for (let i = 0; i < 30; i++) { const r = await call('/api/plays', { method: 'POST', key: KEY, ip: '10.9.' + i + '.1', body: { who: 'Q7M', n: 'scale ' + (i < 10 ? 'kite ' : 'lamp ') + i, th: 'cyan', src: 'print(1)' } }); SCN.push(r.json && r.json.code); }
  const scA = (await call('/api/plays?o=fresh&n=7&off=0')).json, seen = new Set(scA.plays.filter(x => !x.first).map(x => x.c)); let scOff = 7, scP = 0;
  while (scOff < scA.total && scP++ < 20) { const j = (await call(`/api/plays?o=fresh&n=9&off=${scOff}`)).json; j.plays.forEach(x => seen.add(x.c)); scOff += 9; }
  check('a hundred made at once still page through: every one once, nine a page, after the first page’s own cards', SCN.every(Boolean) && scA.total >= 31 && seen.size === scA.total && SCN.every(c => seen.has(c)), JSON.stringify({ total: scA.total, seen: seen.size }));
  const scQ = (await call('/api/plays?q=kite')).json, scC = (await call('/api/plays?q=' + SCN[25])).json;
  check('FIND: by name or by its code', scQ.total === 10 && scQ.plays.every(x => /KITE/.test(x.n)) && !scQ.plays.some(x => x.first) && scC.total === 1 && scC.plays[0].c === SCN[25], JSON.stringify({ q: scQ.total, c: scC.total }));
  const scW = async (c, o) => { const w = (await call('/api/admin/stories?status=shown', { key: KEY })).json.stories.find(x => x.code === c); return call(`/api/admin/stories/${w.id}`, { method: 'POST', key: KEY, body: o }); };
  await scW(SCN[3], { action: 'star' }); await scW(SCN[4], { action: 'off' }); await scW(SCN[5], { action: 'shelf', shelf: 'Games!' }); await scW(SCN[6], { action: 'shelf', shelf: 'games' }); await scW(SCN[7], { action: 'big' });
  const scS = (await call('/api/plays?o=fresh&n=8&off=0')).json, scG = (await call('/api/plays?sh=GAMES')).json, scO = (await call('/api/plays?q=' + SCN[4])).json, scH = (await call('/api/plays?pg=3')).json;
  check('curated: a star first, OFF out of it, a shelf to group by, a hero with the big cards on every page', scS.plays.filter(x => !x.first)[0].c === SCN[3] && scS.plays[1].star && scO.total === 0 && scG.total === 2 && scS.shelves.some(x => x.sh === 'GAMES' && x.n === 2) && scH.heroes.some(x => x.c === SCN[7]) && !scS.plays.some(x => x.c === SCN[7]),
    JSON.stringify({ first: scS.plays.slice(0, 2).map(x => x.c), sh: scS.shelves, g: scG.total, off: scO.total, h: scH.heroes.map(x => x.c) }));
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { showcase: JSON.stringify({ cap: 18, heroes: 0 }) } });
  const scK = (await call('/api/plays?n=9&off=9')).json, scK2 = (await call('/api/plays?n=9&off=18')).json;
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { showcase: JSON.stringify({ star: true }) } }); const scT = (await call('/api/plays?n=8&off=0')).json, scT2 = (await call('/api/plays?q=lamp')).json;
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { showcase: '' } });
  check('novel.global limits it: at most so many, or the starred only (a search still finds the rest)', scK.total === 18 && !scK.more && scK2.plays.length === 0 && !scK.heroes.length && scT.total === 1 && scT.plays.filter(x => !x.first).every(x => x.star) && scT2.total >= 19, JSON.stringify({ cap: [scK.total, scK.more, scK2.plays.length], star: scT.total, q: scT2.total }));

  /* a pack of cells: waits like any story, then everyone has it */
  const PACK = JSON.stringify({ title: 'Fruit and radios', by: 'neighbours', cells: [{ k: 'fruit', n: 'Lemon tree', lat: -37.7701, lng: 144.9602 }, { k: 'node', n: 'Rooftop repeater', lat: -37.7664, lng: 144.9731 }] });
  const c0 = await call('/api/stories', { method: 'POST', ip: '10.0.0.7', body: { kind: 'cells', code: 'DA-C3KS', body: PACK, lat: -37.768, lng: 144.967 } });
  const cbad = await Promise.all([{ cells: [] }, { cells: [{ n: 'x', lat: 'here', lng: 1 }] }, { cells: Array.from({ length: 201 }, () => ({ n: 'x', lat: -37.7, lng: 144.9 })) }]
    .map(b => call('/api/stories', { method: 'POST', ip: '10.0.0.7', body: { kind: 'cells', code: 'DA-C3KT', body: JSON.stringify(b), lat: -37.768, lng: 144.967 } })));
  const cw = (await call('/api/admin/stories?status=waiting', { key: KEY })).json.stories.find(s => s.code === 'DA-C3KS');
  await call(`/api/admin/stories/${c0.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  const cpub = (await call('/api/stories')).json.stories.find(s => s.code === 'DA-C3KS');
  check('a pack of cells waits for approval, then is shown to everyone; an empty, unplaced or oversized pack is refused', c0.status === 201 && !c0.json.job && cw && cw.kind === 'cells' && cpub && JSON.parse(cpub.body).cells.length === 2 && cbad.map(b => b.status).join() === '400,400,400', JSON.stringify({ c0: c0.status, bad: cbad.map(b => b.status), cpub: !!cpub }));

  /* what is refused at the door */
  const bad = await Promise.all([
    call('/api/stories', { method: 'POST', body: story('DA-IIII') }),
    call('/api/stories', { method: 'POST', body: story('DA-1234', { body: '<script>' }) }),
    call('/api/stories', { method: 'POST', body: story('DA-1234', { dest: 'nowhere' }) }),
    call('/api/stories', { method: 'POST', body: story('DA-1234', { photo: 'data:image/png;base64,AAAA' }) }),
    call('/api/stories', { method: 'POST', body: story('DA-1234'), origin: 'https://elsewhere.example' }),
    call('/api/stories', { method: 'POST', raw: '{"kind":"story",' + '"x":"' + 'a'.repeat(1000000) + '"}' }),
  ]);
  check('a bad code, a bad story, an unknown place, another site, too large: each refused; a photograph not a JPEG is left off and the rest goes', bad.map(b => b.status).join(',') === '400,400,400,201,403,400', bad.map(b => b.status).join(','));
  /* the portfolio: a post written on the approval page is a draft, unseen, until published */
  const pd0 = await call('/api/admin/posts', { method: 'POST', body: { title: 'Fan night, a case study', cat: 'work', summary: 'What happened', body: 'One.\n\nTwo.', links: ['https://example.org/a', 'javascript:alert(1)'], cover: JPEG } });
  const pd = await call('/api/admin/posts', { method: 'POST', key: KEY, body: { title: 'Fan night, a case study', cat: 'work', summary: 'What happened', body: 'One.\n\nTwo.', links: ['https://example.org/a', 'javascript:alert(1)'], cover: JPEG } });
  const po0 = await call('/api/posts'); const one0p = await call('/api/posts/fan-night-a-case-study');
  check('a post without the password is refused; with it, it waits as a draft nobody sees', pd0.status === 401 && pd.status === 201 && pd.json.slug === 'fan-night-a-case-study' && po0.json.posts.length === 0 && one0p.status === 404, `${pd0.status} ${pd.status} ${JSON.stringify(pd.json)} ${po0.json.posts.length} ${one0p.status}`);
  await call('/api/admin/posts', { method: 'POST', key: KEY, body: { id: pd.json.id, title: 'Fan night, a case study', cat: 'work', summary: 'What happened', body: 'One.\n\nTwo.', links: ['https://example.org/a'], status: 'published' } });
  const po1 = await call('/api/posts'); const po1one = await call('/api/posts/fan-night-a-case-study'); const cov = await call('/api/posts/fan-night-a-case-study/cover');
  check('published, it is listed with its category and cover, and only https links are kept', po1.json.posts.length === 1 && po1.json.posts[0].cat === 'WORK' && po1.json.posts[0].cover && po1one.json.post.links.join() === 'https://example.org/a' && cov.status === 200 && cov.type === 'image/jpeg' && !!cov.bin && cov.bin.equals(JPEG_B), `${JSON.stringify(po1.json)} ${cov.status}`);
  await call(`/api/admin/posts/${pd.json.id}`, { method: 'POST', key: KEY, body: { action: 'delete' } });
  check('deleted, it is gone', (await call('/api/posts')).json.posts.length === 0);
  /* in the field: the Pi and its screen say which Wi-Fi they are on, for the approval page; CHANGE WI-FI reaches only a receiver that says it can */
  const te = await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'token' } }); const TE = te.json.token;
  await call('/api/printers/elsie/next?net=Cafe%20Wi-Fi&rssi=-52', { token: TE }); const TT2 = (await call('/api/admin/printers/kines', { method: 'POST', key: KEY, body: { action: 'touch', on: true } })).json.token; await call('/api/touch/kines?net=Cafe%20Wi-Fi&rssi=-71', { token: TT2 });
  const pl = (await call('/api/admin/printers', { key: KEY })).json.printers, pe = pl.find(x => x.id === 'elsie'), pk = pl.find(x => x.id === 'kines');
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'wifi' } }); const wOld = await call('/api/printers/elsie/next', { token: TE });
  await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'wifi' } }); const wNew = await call('/api/printers/elsie/next?can=off%20wifi', { token: TE });
  check('the Pi and its screen say which Wi-Fi they are on; CHANGE WI-FI reaches only a receiver that says it can', JSON.parse(pe.net).n === 'Cafe Wi-Fi' && JSON.parse(pe.net).rssi === -52 && JSON.parse(pk.touch_net).n === 'Cafe Wi-Fi' && !(wOld.json && wOld.json.wifi) && wNew.json && wNew.json.wifi === true, JSON.stringify({ net: pe.net, tnet: pk.touch_net, old: wOld.status, nw: wNew.json }));
  /* the approval page's overhaul: archived not lost, brought back; counts of things; everything as one file; places by the hundred; settings; back to base */
  const ar = await call('/api/stories', { method: 'POST', body: story('DA-ARC1'), ip: '10.7.7.7' });
  await call(`/api/admin/stories/${ar.json.id}`, { method: 'POST', key: KEY, body: { action: 'refuse' } }); const arP = await call(`/api/admin/photos/${ar.json.id}`, { key: KEY });
  await call(`/api/admin/stories/${ar.json.id}`, { method: 'POST', key: KEY, body: { action: 'delete' } }); const arD = await call('/api/admin/stories?status=deleted', { key: KEY });
  await call(`/api/admin/stories/${ar.json.id}`, { method: 'POST', key: KEY, body: { action: 'restore' } }); const arW = await call('/api/admin/stories?status=waiting', { key: KEY });
  check('a story archived stays on the approval page and comes back to waiting', arD.json.stories.some(x => x.id === ar.json.id) && arW.json.stories.some(x => x.id === ar.json.id), JSON.stringify([arD.json.stories.length, arW.json.stories.length, arP.status]));
  /* a piece's small picture for the approval page's tiles: none at first, sent once (a JPEG, with the key), given back, gone with the piece */
  { const sm = await call('/api/stories', { method: 'POST', body: story('DA-SMA2'), ip: '10.7.7.8' }), id = sm.json.id, U = `/api/admin/small/${id}`;
    const s0 = await call(U, { key: KEY }), sNo = await call(U, { method: 'PUT', raw: JPEG_B, ip: '10.6.6.8' }), sBad = await call(U, { method: 'PUT', key: KEY, raw: Buffer.from('not a picture') }), sOk = await call(U, { method: 'PUT', key: KEY, raw: JPEG_B });
    const s1 = await call(U, { key: KEY }), sNone = await call('/api/admin/small/nosuchpiece22', { method: 'PUT', key: KEY, raw: JPEG_B });
    await call(`/api/admin/stories/${id}`, { method: 'POST', key: KEY, body: { action: 'delete' } }); await call(`/api/admin/stories/${id}`, { method: 'POST', key: KEY, body: { action: 'purge' } }); const s2 = await call(U, { key: KEY });
    check('a piece\'s small picture: none at first, only a JPEG with the key, given back to keep a week, never for a piece not there, gone when the piece is deleted for good',
      s0.status === 204 && sNo.status === 401 && sBad.status === 400 && sOk.status === 200 && s1.status === 200 && s1.type === 'image/jpeg' && !!s1.bin && s1.bin.equals(JPEG_B) && sNone.status === 404 && s2.status === 204,
      JSON.stringify([s0.status, sNo.status, sBad.status, sOk.status, s1.status, s1.type, sNone.status, s2.status])); }
  await call('/api/beat?k=open-aura'); await call('/api/beat?k=begin'); await call('/api/beat?k=nonsense'); await new Promise(r => setTimeout(r, 400));
  const ov = await call('/api/admin/overview', { key: KEY }), tr = await call('/api/admin/traffic', { key: KEY }), ovNo = await call('/api/admin/overview', { ip: '10.6.6.6' });
  check('the overview counts what waits and what happened (things, never people), and only with the password', ov.status === 200 && ov.json.stories.waiting >= 1 && Array.isArray(ov.json.printers) && tr.json.traffic.some(r => r.k === 'open-aura') && !tr.json.traffic.some(r => r.k === 'nonsense') && ovNo.status === 401, JSON.stringify({ today: ov.json.today, n: tr.json.traffic.length }));
  const wm = await call('/api/warm', { method: 'POST' });
  check('the day is measured against the free allowances, and setting out towards a print wakes the printers', wm.status === 204 && ov.json.use && ov.json.use.req > 0 && ov.json.use.cap.req === 100e3 && ov.json.use.level === 0, JSON.stringify(ov.json.use));
  const kind = { id: 12345, n: 'Gymnorhina tibicen', cn: 'Australian Magpie', ic: 'Aves', g: 'bird', ph: 'https://inaturalist-open-data.s3.amazonaws.com/photos/1/square.jpg' };
  const k1 = await call('/api/species', { method: 'POST', body: { kinds: [kind, { id: 'x', n: 'bad' }] } }), k2 = await call('/api/species', { method: 'POST', body: { kinds: [kind] } }), kl = await call('/api/admin/species', { key: KEY }), kn = await call('/api/admin/species', { ip: '10.7.7.7' });
  check('each kind of life met is kept once, for the approval page only', k1.json.added === 1 && k2.json.added === 0 && kl.json.species.some(x => x.id === 12345 && x.ph) && kn.status === 401, JSON.stringify([k1.json, k2.json, kn.status]));
  const im = await call('/api/admin/places/import', { method: 'POST', key: KEY, body: { places: [{ n: 'Imported One', lat: -37.77, lng: 144.96, cat: 'third' }, { n: 'Imported Two', lat: '-37.771', lng: '144.961' }, { n: '', lat: 1, lng: 1 }] } });
  const ex = await call('/api/admin/export', { key: KEY });
  check('everything comes away as one file (never a token), and places come in by the hundred', im.json.added === 2 && im.json.bad === 1 && ex.status === 200 && ex.json.places.some(p => p.n === 'Imported One') && ex.json.stories.length > 0 && !JSON.stringify(ex.json.printers).includes('token"'), JSON.stringify(im.json));
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { gates: JSON.stringify({ mode: 'open', at: [1, 2, 3] }), fx: 'chaos', phreak: true, curations: JSON.stringify([{ name: 'Radio', about: 'x' }]), notice: JSON.stringify({ off: true, text: 'A notice.' }), country: JSON.stringify({ off: false, head: 'A COUNTRY', text: '' }) } }); const stG = await call('/api/settings');
  check('settings for everyone: how devices are earned, the motion, the phreak, the twelve curations, the first visit notice, the Country over the map', JSON.parse(stG.json.gates).mode === 'open' && stG.json.fx === 'chaos' && stG.json.phreak === true && JSON.parse(stG.json.curations)[0].name === 'Radio' && JSON.parse(stG.json.notice).off === true && JSON.parse(stG.json.notice).text === 'A notice.' && JSON.parse(stG.json.country).head === 'A COUNTRY', JSON.stringify(stG.json).slice(0, 200));
  /* sent with no printer: waiting for approval, or on the site at once when the approval page says so; never a print */
  const sn0 = await call('/api/stories', { method: 'POST', ip: '10.0.0.31', body: { kind: 'record', who: 'K7S', code: 'DA-S3N0', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96 } });
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { sendLive: true } });
  const sn1 = await call('/api/stories', { method: 'POST', ip: '10.0.0.31', body: { kind: 'record', who: 'K7S', code: 'DA-S3N1', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96 } });
  const snp = await call('/api/stories', { method: 'POST', ip: '10.0.0.31', body: { kind: 'record', who: 'K7S', code: 'DA-S3N2', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'kines', escpos: 'G0A=' } });
  const snm = await call('/api/mine/K7S'); await call('/api/admin/settings', { method: 'POST', key: KEY, body: { sendLive: false } });
  check('sent with no printer: waiting for approval as built, on the site at once when STRAIGHT ON THE SITE is ticked (a print still waits), and never counted as printed', sn0.json.status === 'waiting' && sn1.json.status === 'shown' && snp.json.status === 'waiting' && snm.json.printed === false, JSON.stringify({ a: sn0.json.status, b: sn1.json.status, p: snp.json.status, printed: snm.json.printed }));
  /* the gallery's answers: its words edited, a reply from novel.global in its talk, filed under a portfolio group; and an upload's original kept as it came */
  const gid = sn0.json.id, gp = b => call('/api/admin/stories/' + gid, { method: 'POST', key: KEY, body: b });
  const ge = await gp({ action: 'edit', text: 'edited here' }), gr = await gp({ action: 'reply', text: 'thank you' }), gg = await gp({ action: 'group', grp: 'Radio' }), gbad = await call('/api/admin/stories/' + gid, { method: 'POST', key: KEY, body: { action: 'reply', text: '' } });
  const gl = ((await call('/api/admin/stories?status=waiting', { key: KEY })).json.stories || []).find(x => x.id === gid) || {}, gt = ((await call('/api/admin/talk', { key: KEY })).json.talk || []).find(t => t.text === 'thank you') || {};
  check('the gallery: its words edited, a reply said in its talk as novel.global, filed under a group', ge.status === 200 && gr.status === 200 && gg.status === 200 && gbad.status === 400 && JSON.parse(gl.body).text === 'edited here' && gl.grp === 'Radio' && gt.sec === 'p.DA-S3N0' && gt.k === 'ng', JSON.stringify({ g: gl.grp, t: gt.sec, k: gt.k }));
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const og = await call('/api/stories', { method: 'POST', ip: '10.0.0.32', body: { kind: 'record', who: 'K7S', code: 'DA-0R1G', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, full: png } });
  const ogr = og.json.id ? await call('/api/admin/full/' + og.json.id, { key: KEY }) : null;
  check('an upload\'s original is kept as it came (its own kind of file), for the approval page to download', !!ogr && ogr.status === 200 && ogr.type === 'image/png', String(ogr && ogr.status) + ' ' + (ogr && ogr.type));
  const rs0 = await call('/api/admin/reset', { method: 'POST', key: KEY, body: {} }); const rs = await call('/api/admin/reset', { method: 'POST', key: KEY, body: { places: true, settings: true } });
  const plR = await call('/api/places'), stR = await call('/api/settings'), prR = await call('/api/partners'), arch = await call('/api/admin/places?status=deleted', { key: KEY });
  check('back to base: places to the archive, settings as built, the printers untouched', rs0.status === 400 && rs.status === 200 && plR.json.places.length === 0 && arch.json.places.length >= 2 && stR.json.fx === '' && stR.json.phreak === false && prR.json.partners.length >= 4, JSON.stringify([plR.json.places.length, arch.json.places.length, stR.json.fx]));
  /* the receiver itself: pull.py, against this Worker, writing the slip to a file instead of a printer */
  const py = (process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']).find(c => { try { return spawnSync(c, ['--version']).status === 0; } catch (e) { return false; } });
  if (py) {
    const tk = (await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'token' } })).json.token;
    const BYTES = Buffer.from([0x1B, 0x40, 0x44, 0x41, 0x0A, 0x1D, 0x56, 0x42, 0x00]);
    const s5 = await call('/api/stories', { method: 'POST', ip: '10.0.0.5', body: story('DA-5P6T', { dest: 'elsie', escpos: BYTES.toString('base64') }) });
    await call(`/api/admin/stories/${s5.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'da-pull-'));
    const run = spawnSync(py, [path.join(ROOT, 'receiver/pull.py'), '--once', '--no-ready'], { env: { ...process.env, DA_SERVER: O, DA_PRINTER: 'elsie', DA_TOKEN: tk, DA_DRY: '1', DA_DRY_DIR: dir }, encoding: 'utf8', timeout: 60000 });
    const files = fs.readdirSync(dir); const got = files.length ? fs.readFileSync(path.join(dir, files[0])) : Buffer.alloc(0); const r5 = await call(`/api/receipts/${s5.json.id}`);
    check('the receiver pulls an approved slip, prints its bytes as sent, and reports it printed', run.status === 0 && got.equals(BYTES) && r5.json.job.status === 'printed', JSON.stringify({ exit: run.status, files, job: r5.json.job, log: (run.stdout + run.stderr).trim().split('\n').slice(-2) }));
    fs.rmSync(dir, { recursive: true, force: true });
    /* TURN OFF on the approval page: dropped by a receiver that cannot turn off; handed once to one that can, which prints a slip and leaves the note that turns its Pi off */
    await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'off' } });
    const old = await call('/api/printers/elsie/next', { token: tk });
    await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'off' } });
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'da-off-')); const note = path.join(dir2, 'off');
    const run2 = spawnSync(py, [path.join(ROOT, 'receiver/pull.py'), '--once', '--no-ready'], { env: { ...process.env, DA_SERVER: O, DA_PRINTER: 'elsie', DA_TOKEN: tk, DA_DRY: '1', DA_DRY_DIR: dir2, DA_OFF_FILE: note }, encoding: 'utf8', timeout: 60000 });
    const slips = fs.readdirSync(dir2).filter(f => f.startsWith('da-slip-')); const slip = slips.length ? fs.readFileSync(path.join(dir2, slips[0]), 'latin1') : '';
    const again = await call('/api/printers/elsie/next?can=off', { token: tk }); const pl = await call('/api/admin/printers', { key: KEY });
    check('TURN OFF: dropped by a receiver that cannot; handed once to one that can, which prints a slip and asks its Pi to turn off', old.status === 204 && run2.status === 0 && fs.existsSync(note) && /TURNING OFF/.test(slip) && again.status === 204 && pl.json.printers.find(p => p.id === 'elsie').can === 'off',
      JSON.stringify({ old: old.status, exit: run2.status, note: fs.existsSync(note), slips: slips.length, again: again.status, can: (pl.json.printers.find(p => p.id === 'elsie') || {}).can, log: (run2.stdout + run2.stderr).slice(-300) }));
    fs.rmSync(dir2, { recursive: true, force: true });
  } else results.push('SKIP  the receiver: no Python here');
  /* an island pairs without a token typed: a code asked for, looked up and approved here, then its token handed over once and working */
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { openJoin: false } });
  { const pk = await call('/api/pair', { method: 'POST', ip: '192.0.2.40', body: { name: 'Laundromate', paper: '58' } }), D = pk.json && pk.json.device, C = pk.json && pk.json.code;
    const w0 = await call('/api/pair/poll', { method: 'POST', body: { device: D } }), bad = await call('/api/pair/poll', { method: 'POST', body: { device: 'nope' } });
    const lk = await call(`/api/admin/pair/${C.slice(0, 4)}-${C.slice(4).toLowerCase()}`, { key: KEY }), lkNo = await call(`/api/admin/pair/${C}`);
    const ap = await call(`/api/admin/pair/${C}`, { method: 'POST', key: KEY, body: { printer: '' } });
    const got = await call('/api/pair/poll', { method: 'POST', body: { device: D } }), twice = await call('/api/pair/poll', { method: 'POST', body: { device: D } });
    const nx = await call(`/api/printers/${got.json && got.json.printer}/next`, { token: got.json && got.json.token }), pl = (await call('/api/admin/printers', { key: KEY })).json.printers;
    check('an island pairs by a printed code: approved on the approval page, it is handed a new printer and a working token once', pk.status === 201 && /^[A-Z2-9]{8}$/.test(C) && w0.status === 202 && bad.status === 404 && lk.status === 200 && lk.json.name === 'Laundromate'
      && [401, 429].includes(lkNo.status) && ap.json.printer === 'laundromate' && got.status === 200 && got.json.printer === 'laundromate' && got.json.token.length === 32 && twice.status === 404 && nx.status === 204 && pl.some(p => p.id === 'laundromate' && p.paired && String(p.paper) === '58') && lk.json.paper === '58',
      JSON.stringify([pk.status, w0.status, bad.status, lk.status, lkNo.status, ap.json, got.status, twice.status, nx.status]));
    const nums = pl.filter(p => p.number != null).map(p => p.number), mine = pl.find(p => p.id === 'laundromate') || {};
    const tk2 = got.json && got.json.token, mv = await call('/api/admin/printers/laundromate', { method: 'POST', key: KEY, body: { action: 'number', number: 9 } });
    const nx9 = await call('/api/printers/laundromate/next', { token: tk2 }), taken = await call('/api/admin/printers/elsie', { method: 'POST', key: KEY, body: { action: 'number', number: 9 } });
    check('island numbers: novel.global 1, each printer 2 and up the first time it is paired, the newest last, none shared, none for one never paired; an island is told its own when paired and on every ask; ISLAND N sets one by hand, never one taken',
      (pl.find(p => p.id === 'novelglobal') || {}).number === 1 && pl.every(p => p.id === 'novelglobal' || (p.paired ? p.number >= 2 : true)) && pl.some(p => !p.paired && p.number == null) && new Set(nums).size === nums.length
      && mine.number === Math.max(...nums) && mine.number >= 2 && got.json.number === mine.number && nx.island === String(mine.number) && mv.status === 200 && nx9.island === '9' && taken.status === 409,
      JSON.stringify({ nums, got: got.json && got.json.number, header: nx.island, mv: mv.status, nx9: nx9.island, taken: taken.status })); }
  /* open joining (the pilot): an island is in at its first ask, with a token and its keeper's key; it starts one-way with no connections */
  await call('/api/admin/settings', { method: 'POST', key: KEY, body: { openJoin: true } });
  { const pk = await call('/api/pair', { method: 'POST', ip: '192.0.2.41', body: { name: 'Tide Pool', paper: '80' } }), D = pk.json && pk.json.device;
    const got = await call('/api/pair/poll', { method: 'POST', body: { device: D } }), K = got.json && got.json.key, id = got.json && got.json.printer;
    const mine = await call('/api/island', { token: K }), wrong = await call('/api/island', { token: 'x'.repeat(32) }), none = await call('/api/island');
    const ng = await call('/api/island', { token: 'nope' }), pt = (await call('/api/partners')).json.partners.find(p => p.id === id) || {};
    check('open joining: a new island is in at its first ask, handed its token and its keeper\'s key once; one-way with no connections; the key opens its own island and nothing else',
      got.status === 200 && id === 'tide-pool' && got.json.token.length === 32 && K.length === 32 && mine.status === 200 && mine.json.id === id && mine.json.two === false && mine.json.links.length === 0
      && wrong.status === 401 && none.status === 401 && ng.status === 401 && pt.two === false && pt.links.length === 0, JSON.stringify([got.status, id, mine.status, mine.json, wrong.status, none.status, pt]));
    /* a W.I.S.H. piece prints there only once its keeper switches W.I.S.H. on; its own stacks always do */
    const esc = Buffer.from([0x1B, 0x40, 65, 10]).toString('base64');
    const no = await call('/api/stories', { method: 'POST', ip: '10.0.0.77', body: story('DA-4TPX', { kind: 'record', body: JSON.stringify(WISH), dest: id, escpos: esc }) }), own = await call('/api/stories', { method: 'POST', ip: '10.0.0.77', body: story('DA-4TPY', { kind: 'record', body: JSON.stringify(WISH), dest: id, escpos: esc, stage: 'stack' }) });
    const on = await call('/api/island', { method: 'POST', token: K, body: { links: ['wish', 'nonsense'] } }), yes = await call('/api/stories', { method: 'POST', ip: '10.0.0.77', body: story('DA-4TPZ', { kind: 'record', body: JSON.stringify(WISH), dest: id, escpos: esc }) });
    check('connections: a W.I.S.H. piece is refused by an island without W.I.S.H. on and printed once its keeper switches it on; its own stacks print either way; nothing but the six connections is kept',
      no.status === 403 && [200, 201].includes(own.status) && on.json.links.join() === 'wish' && [200, 201].includes(yes.status), JSON.stringify([no.status, own.status, on.json && on.json.links, yes.status]));
    /* passes: no screen ever sees a code; the printer gets it on paper; the reader knows it; it sends one print straight out, once */
    const PT = got.json.token, codeOf = async () => { for (let i = 0; i < 8; i++) { const r = await call(`/api/printers/${id}/next`, { token: PT }); const e = r.json && r.json.escpos; if (!e) return ''; const m = /[A-Z]{3}-[A-Z]{3}/.exec(Buffer.from(e, 'base64').toString('latin1')); if (r.json.code === 'DA-PASS' && m) return m[0]; } return ''; };
    /* the island's own picks: its keeper holds up plays, the showcase groups them under its name */
    const ipk1 = await call('/api/island', { method: 'POST', token: K, body: { action: 'picks', play: SCN[10] } }), ipk0 = await call('/api/island', { method: 'POST', token: K, body: { action: 'picks', play: 'PL-ZZZZ' } });
    const ipkS = (await call('/api/plays?isle=' + id)).json, ipkA = (await call('/api/plays')).json;
    const ipkB = await call('/api/island', { method: 'POST', token: K, body: { action: 'picks', play: SCN[10], on: false } }), ipkX = await call('/api/island', { method: 'POST', body: { action: 'picks', play: SCN[11] } });
    check('an island keeper picks plays for its own shelf, and takes them off', ipk1.status === 200 && ipk1.json.picks.length === 1 && ipk0.status === 404 && ipkS.total === 1 && ipkS.plays[0].c === SCN[10] && ipkA.isles.some(x => x.id === id && x.n === 1) && ipkB.json.picks.length === 0 && ipkX.status === 401,
      JSON.stringify({ ipk1: ipk1.status, ipk0: ipk0.status, s: ipkS.total, isles: ipkA.isles, ipkB: ipkB.json, x: ipkX.status }));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { codeLen: 6 } });
    const lk = await call('/api/island', { method: 'POST', token: K, body: { action: 'look' } }), ps = await call('/api/island', { method: 'POST', token: K, body: { action: 'passes', n: 2, escpos: esc } }), pc = await codeOf();
    /* the island is named, as the phone there names it: two islands can make the same code on one day, and unnamed it is no one island's */ const rd = await call('/api/c/' + pc + '?at=' + id), bad = await call('/api/c/' + (pc ? pc.slice(0, 4) + (pc[4] === 'A' ? 'B' : 'A') + pc.slice(5) : 'AAA-AAA'));
    const p1 = await call('/api/stories', { method: 'POST', ip: '10.0.0.78', body: story('DA-5TPA', { kind: 'record', body: JSON.stringify(WISH), dest: id, escpos: esc, pass: pc }) });
    const p2 = await call('/api/stories', { method: 'POST', ip: '10.0.0.78', body: story('DA-5TPB', { kind: 'record', body: JSON.stringify(WISH), dest: id, escpos: esc, pass: pc }) });
    const rd2 = await call('/api/c/' + pc.replace('-', '') + '?at=' + id), ad = await call('/api/admin/printers/novelglobal', { method: 'POST', key: KEY, body: { action: 'passes' } });
    const a1 = await call('/api/c', { method: 'POST', ip: '10.0.0.79', body: { ask: id } }), a2 = await call('/api/c', { method: 'POST', ip: '10.0.0.80', body: { ask: id } }), a3 = await call('/api/c', { method: 'POST', ip: '10.0.0.79', body: { ask: 'nowhere' } });
    const seen = JSON.stringify([lk.json, ps.json, ad.json, a1.json]);
    check('passes: no screen is handed a code, the printer is; the reader knows one; it sends one print straight out, once; a changed code is no pass; asked from a phone, one each quarter hour',
      lk.status === 200 && lk.json.mark && lk.json.mark.w && ps.status === 200 && ps.json.n === 2 && !/[A-Z]{3}-[A-Z]{3}/.test(seen) && /^[A-Z]{3}-[A-Z]{3}$/.test(pc) && rd.status === 200 && rd.json.kind === 'pass' && rd.json.island === id && rd.json.used === false && bad.status === 404
      && p1.json.passed === true && p1.json.job.status === 'queued' && !p2.json.passed && p2.json.job.status === 'held' && rd2.json.used === true && ad.status === 200 && a1.status === 200 && a2.status === 429 && a3.status === 404,
      JSON.stringify([lk.status, ps.json, pc, rd.json, bad.status, p1.json, p2.json, rd2.json, ad.status, a1.json, a2.json, a3.status]));
    /* the second pass from that slip makes a phone's code a printed one: once; then it may leave a way back, seen only on the admin page */
    const pc2 = await codeOf(), lk0 = await call('/api/link', { method: 'POST', ip: '10.0.0.81', body: { who: 'QX7', k: 'email', v: 'a@b.org' } });
    const mk1 = await call('/api/maker', { method: 'POST', ip: '10.0.0.81', body: { who: 'QX7', pass: pc2, island: id } }), mk2 = await call('/api/maker', { method: 'POST', ip: '10.0.0.81', body: { who: 'QX8', pass: pc2, island: id } });
    const lk1 = await call('/api/link', { method: 'POST', ip: '10.0.0.81', body: { who: 'QX7', k: 'email', v: 'a@b.org' } }), lk2 = await call('/api/link', { method: 'POST', ip: '10.0.0.81', body: { who: 'QX7', k: 'mobile', v: 'call me' } }), al = await call('/api/admin/links', { key: KEY });
    check('a pass from a slip makes a code a printed one, once; only a printed code may link a way back, and only the admin page sees it',
      /^[A-Z]{3}-[A-Z]{3}$/.test(pc2) && lk0.status === 401 && mk1.status === 201 && mk2.status === 409 && lk1.status === 201 && lk2.status === 400 && al.status === 200 && al.json.links.some(l => l.who === 'QX7' && l.v === 'a@b.org'),
      JSON.stringify([pc2, lk0.status, mk1.status, mk2.status, lk1.status, lk2.status, al.json]));
    /* v0.7: short passes, from the island's own key: the island is handed the key when it pairs (or asks), and works out the same codes and mark */
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { codeLen: 3 } });
    const IK = hmac(PK, 'island:' + id).toString('hex'), p3 = n => pass3(IK, melDay(), n);
    const nk = await call(`/api/printers/${id}/next?pk=1`, { token: PT }), nk0 = await call(`/api/printers/${id}/next`, { token: PT });
    const sp = await call('/api/island', { method: 'POST', token: K, body: { action: 'passes', n: 2, escpos: esc } }), sc1 = await (async () => { for (let i = 0; i < 8; i++) { const r = await call(`/api/printers/${id}/next`, { token: PT }); const e = r.json && r.json.escpos; if (!e) return ''; const m = /\x1d!3([A-Z2-9]{3})\n/.exec(Buffer.from(e, 'base64').toString('latin1')); if (r.json.code === 'DA-PASS' && m) return m[1]; } return ''; })();
    const sr = await call('/api/c/' + sc1.toLowerCase()), sr2 = await call(`/api/c/${sc1}?at=${id}`), sOff = p3(31), sMk = await call('/api/maker', { method: 'POST', ip: '10.0.0.82', body: { who: 'QX9', pass: sc1, home: 1 } });
    const uo = await call(`/api/printers/${id}/used`, { method: 'POST', token: PT, body: { day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date()), codes: [sOff] } }), uoX = await call(`/api/printers/${id}/used`, { method: 'POST', body: { day: '2026-01-01', codes: [] } });
    const sOffR = await call('/api/c/' + sOff), cart3 = await call('/api/c/ZZZ');
    check('short passes: the island is given its key once it asks; a pass printed is 3, a letter and a number, from the island\'s key; read by the reader at any island or this one; used once; one used at the island offline is told and never good again',
      (got.json.pass || '') === IK && nk.pk === IK && !nk0.pk && sp.status === 200 && /^[A-Z2-9]{3}$/.test(sc1) && [0, 1, 2, 3].map(p3).includes(sc1) && sr.json.kind === 'pass' && sr.json.island === id && sr2.json.kind === 'pass'
      && sMk.status === 201 && uo.status === 200 && uo.json.n === 1 && uoX.status === 401 && sOffR.json.kind === 'pass' && sOffR.json.used === true && cart3.status === 404,
      JSON.stringify({ gotPass: !!got.json.pass, nk: nk.pk === IK, nk0: nk0.pk, sp: sp.status, sc1, sr: sr.json, sr2: sr2.status, sMk: sMk.status, uo: uo.json, uoX: uoX.status, sOffR: sOffR.json, cart3: cart3.status }));
    /* v0.7: a code unused goes after two weeks; a pass kept on it, or something made with it, keeps it a month from then */
    const kp0 = (await call('/api/mine/QX9')).json.keep, DY = 864e5; await call('/api/stories', { method: 'POST', ip: '10.0.0.83', body: story('DA-5KPA', { who: 'QX9' }) }); const kp1 = (await call('/api/mine/QX9')).json.keep;
    check('a code is kept a month from when a pass is kept on it, and again from when something is made with it', Math.abs(kp0 - Date.now() - 30 * DY) < DY && Math.abs(kp1 - Date.now() - 30 * DY) < DY, JSON.stringify([(kp0 - Date.now()) / DY, (kp1 - Date.now()) / DY]));
    /* v0.7 C: a pass kept on a code is a stamp of the island; where a code has been is told only with its home key */
    const HK = w => createHmac('sha256', PK).update('home:' + w).digest('hex').slice(0, 16);
    const hm0 = await call('/api/mine/QX9'), hm1 = await call('/api/mine/QX9?k=' + HK('QX9')), hmX = await call('/api/mine/QX9?k=0000000000000000');
    const stT = await call('/api/stamp', { method: 'POST', ip: '10.0.0.83', body: { who: 'QY8', pass: sc1 } }), stN = await call('/api/stamp', { method: 'POST', ip: '10.0.0.83', body: { who: 'QY8', pass: p3(2), home: 1 } }), stB = await call('/api/stamp', { method: 'POST', ip: '10.0.0.83', body: { who: 'QY8', pass: 'ZZ2' } });
    const hm2 = await call('/api/mine/QY8?k=' + HK('QY8'));
    check('a pass kept on a code stamps it with the island, once and for that code only; the stamps are told only with its home key, handed back when it is kept',
      sMk.json.home === HK('QX9') && !hm0.json.stamps && !hmX.json.stamps && Array.isArray(hm1.json.stamps) && hm1.json.stamps.length === 1 && hm1.json.stamps[0].id === id && hm1.json.stamps[0].n === 1 && hm1.json.printed === true
      && stT.status === 409 && stN.status === 201 && stN.json.home === HK('QY8') && stN.json.island === id && stB.status === 404 && hm2.json.printed === true && hm2.json.stamps.length === 1,
      JSON.stringify({ home: sMk.json.home === HK('QX9'), hm0: !!hm0.json.stamps, hmX: !!hmX.json.stamps, hm1: hm1.json.stamps, stT: stT.status, stN: stN.json, stB: stB.status, hm2: hm2.json && [hm2.json.printed, hm2.json.stamps] }));
    /* v0.7 C: the home key is given once, to the first phone; the animal opens it on another; three wrong ones lock it for a week */
    const sx = await call('/api/stories', { method: 'POST', ip: '10.0.0.84', body: { kind: 'record', code: 'DA-AN1A', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, who: 'QY8', home: 1 } });
    const an0 = await call('/api/home', { method: 'POST', ip: '10.0.0.85', body: { who: 'QY8', animal: 5 } }), anS = await call('/api/home', { method: 'POST', ip: '10.0.0.85', body: { who: 'QY8', k: HK('QY8'), animal: 7 } }), anB = await call('/api/home', { method: 'POST', ip: '10.0.0.85', body: { who: 'QY8', k: 'ffffffffffffffff', animal: 1 } });
    const an1 = await call('/api/home', { method: 'POST', ip: '10.0.0.85', body: { who: 'QY8', animal: 6 } }), an2 = await call('/api/home', { method: 'POST', ip: '10.0.0.85', body: { who: 'qy8', animal: 7 } }), anM = await call('/api/mine/QY8?k=' + HK('QY8'));
    const an3 = []; for (const a of [1, 2, 3]) an3.push((await call('/api/home', { method: 'POST', ip: '10.0.0.86', body: { who: 'QY8', animal: a } })).status); const an4 = await call('/api/home', { method: 'POST', ip: '10.0.0.86', body: { who: 'QY8', animal: 7 } });
    check('the home key goes once, to the first phone; another phone opens it with the code and its animal, chosen only with the key; three wrong animals lock it',
      !sx.json.home && an0.status === 403 && anS.json.animal === 7 && anB.status === 401 && an1.status === 403 && an2.status === 200 && an2.json.home === HK('QY8') && anM.json.animal === true && an3.join() === '403,403,403' && an4.status === 423,
      JSON.stringify({ sxHome: sx.json.home, an0: an0.status, anS: anS.json, anB: anB.status, an1: an1.status, an2: an2.json, anM: anM.json.animal, an3, an4: an4.status }));
    /* an island's own setup: its pack, how its passes are given, its gap, and who helps run it (a code, opening it with its home key) */
    const su0 = await call('/api/island', { token: K }), su1 = await call('/api/island', { method: 'POST', token: K, body: { pack: 'utilities', ways: ['print', 'intro', 'random', 'loud'], gap: 30, mods: ['qx9', 'b!'] } });
    const suP = (await call('/api/partners')).json.partners.find(x => x.id === id), suM = await call('/api/mine/QX9?k=' + HK('QX9'));
    const md = await call('/api/island', { token: 'QX9.' + HK('QX9') }), mdX = await call('/api/island', { token: 'QX9.ffffffffffffffff' }), mdS = await call('/api/island', { method: 'POST', token: 'QX9.' + HK('QX9'), body: { pack: 'builder', mods: ['QX9', 'QY8'] } });
    const gf1 = await call('/api/gift', { method: 'POST', ip: '10.0.0.87', body: { who: 'QX9', island: id, why: 'intro' } }), gf2 = await call('/api/gift', { method: 'POST', ip: '10.0.0.87', body: { who: 'QX9', island: id, why: 'intro' } }), gfN = await call('/api/gift', { method: 'POST', ip: '10.0.0.87', body: { who: 'QX9', island: 'novelglobal', why: 'intro' } });
    await call('/api/island', { method: 'POST', token: K, body: { ways: ['touch'], gap: null, pack: 'full' } }); const ask0 = await call('/api/c', { method: 'POST', ip: '10.0.0.88', body: { ask: id } });
    check('an island sets its pack, its ways to give passes, its gap and its mods; a mod opens it with code and home key and may change all but the mods; an intro pass once a code where it is given so; asking where it prints none is refused',
      su0.json.pack === 'full' && su0.json.ways === null && su1.json.pack === 'utilities' && su1.json.ways.join() === 'print,intro,random' && su1.json.gap === 30 && su1.json.mods.join() === 'QX9' && suP.pack === 'utilities' && suP.cards.includes('weather') && suM.json.mods.length === 1 && suM.json.mods[0].id === id
      && md.status === 200 && md.json.mod === true && !md.json.mods && mdX.status === 401 && mdS.json.pack === 'builder' && gf1.status === 201 && /^[A-Z2-9]{3}$/.test(gf1.json.code) && gf2.status === 409 && gfN.status === 403 && ask0.status === 403,
      JSON.stringify({ su0: [su0.json.pack, su0.json.ways], su1: su1.json && [su1.json.pack, su1.json.ways, su1.json.gap, su1.json.mods], suP, suM: suM.json.mods, md: md.status, mdX: mdX.status, mdS: mdS.json && mdS.json.pack, gf: [gf1.status, gf1.json, gf2.status, gfN.status], ask0: ask0.status }));
    /* v0.7 D: what an island's stamps are for: a class roll (codes and counts this moon) or a shop card, every few stamps one full */
    const us0 = await call('/api/island', { method: 'POST', token: K, body: { use: { kind: 'loud' } } }), us1 = await call('/api/island', { method: 'POST', token: K, body: { use: { kind: 'class', every: 3 } } });
    const ust = []; for (const n of [6, 7, 8]) ust.push((await call('/api/stamp', { method: 'POST', ip: '10.0.0.89', body: { who: 'QZ7', pass: p3(n), island: id } })).json);
    const usA = (await call('/api/admin/printers', { key: KEY })).json.printers.find(x => x.id === id), usMod = await call('/api/island', { method: 'POST', token: K, body: { mods: ['QX9'] } }).then(() => call('/api/island', { token: 'QX9.' + HK('QX9') }));
    const usR = await call('/api/island', { token: K }), usM = await call('/api/mine/QZ7?k=' + HK('QZ7')), usS = await call('/api/island', { method: 'POST', token: K, body: { use: { kind: 'shop', every: 5 } } }), usR2 = await call('/api/island', { token: K });
    check('an island chooses a use for its stamps: a class sees its roll (codes and counts, no days); a shop keeps a card; the holder sees the count on their own code, and a full card when it comes',
      us0.json.use === null && us1.json.use.kind === 'class' && us1.json.use.every === 3 && ust.map(x => x.n).join() === '1,2,3' && !ust[0].full && ust[2].full === true
      && usR.json.roll.some(x => x.who === 'QZ7' && x.n === 3) && usA.roll.some(x => x.who === 'QZ7') && usMod.status === 200 && !usMod.json.roll && !JSON.stringify(usR.json.roll).includes('day') && usM.json.stamps[0].use.kind === 'class' && usS.json.use.kind === 'shop' && !usR2.json.roll,
      JSON.stringify({ us0: us0.json.use, us1: us1.json.use, ust, roll: usR.json.roll, usM: usM.json.stamps, usS: usS.json.use, r2: !!usR2.json.roll }));
    await call('/api/island', { method: 'POST', token: K, body: { use: null } });
    /* a code two islands made the same day: with no island named it is neither's, and the reader asks which; named, it is that island's, and
       the other island's same code is a pass of its own. A site slot not yet handed out gives way to another island's pass */
    const amC = await call('/api/c/' + BOTH, { ip: '10.0.0.92' }), amA = await call(`/api/c/${BOTH}?at=laundromate`, { ip: '10.0.0.92' }), amT = await call('/api/c/' + SITE, { ip: '10.0.0.92' });
    const amS = await call('/api/stamp', { method: 'POST', ip: '10.0.0.90', body: { who: 'QW6', pass: BOTH } }), amL = await call('/api/stamp', { method: 'POST', ip: '10.0.0.90', body: { who: 'QW6', pass: BOTH, island: 'laundromate' } });
    const amN = await call('/api/stamp', { method: 'POST', ip: '10.0.0.90', body: { who: 'QW5', pass: BOTH, island: 'novelglobal' } }), amN2 = await call('/api/stamp', { method: 'POST', ip: '10.0.0.90', body: { who: 'QW4', pass: BOTH, island: 'novelglobal' } });
    const amM = await call('/api/maker', { method: 'POST', ip: '10.0.0.91', body: { who: 'QW3', pass: BOTH } }), amW = await call('/api/mine/QW6?k=' + HK('QW6'));
    check('a code two islands made today is neither\'s until the island is named: the reader asks which, a stamp or a maker pass is refused; named, it is that island\'s, once, and the other\'s is its own; a site slot not handed out gives way',
      amC.status === 409 && amC.json.error === 'which island' && amC.json.islands.map(x => x.id).sort().join() === 'laundromate,novelglobal' && amA.status === 200 && amA.json.island === 'laundromate'
      && amS.status === 409 && amS.json.islands.length === 2 && amL.status === 201 && amL.json.island === 'laundromate' && amN.status === 201 && amN.json.island === 'novelglobal' && amN2.status === 409 && amN2.json.error === 'taken'
      && amM.status === 409 && amM.json.error === 'which island' && amW.json.stamps.length === 1 && amW.json.stamps[0].id === 'laundromate' && amT.status === 200 && amT.json.island === 'novelglobal',
      JSON.stringify({ BOTH, SITE, amC: [amC.status, amC.json], amA: amA.json, amS: [amS.status, amS.json], amL: amL.json, amN: amN.json, amN2: [amN2.status, amN2.json], amM: [amM.status, amM.json], amW: amW.json.stamps, amT: [amT.status, amT.json] }));
    /* builds: the approval page gives this island SIMPLE; its keeper is told only those parts, and the rest is refused or left as it was */
    const bd0 = (await call('/api/admin/settings', { key: KEY })).json.builds || '';
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { builds: JSON.stringify({ isles: { [id]: 'simple' } }) } });
    const bdG = await call('/api/island', { token: K }), bdP = await call('/api/island', { method: 'POST', token: K, body: { action: 'picks', play: SCN[10] } }), bdL = await call('/api/island', { method: 'POST', token: K, body: { links: ['wish'], gap: 60 } });
    const bdPub = (await call('/api/settings')).json;
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { builds: JSON.stringify({ isles: { [id]: ['name', 'picks'] } }) } }); const bdC = await call('/api/island', { token: K }), bdCP = await call('/api/island', { method: 'POST', token: K, body: { gap: 120 } });
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { builds: bd0 } }); const bdF = await call('/api/island', { token: K });
    check('a build sets what an island\'s keeper can change: SIMPLE tells only its parts and refuses picks and connections, a custom list holds only its own, and no visitor sees the builds',
      bdG.json.build.join() === 'name,pics,gap,passes,home' && bdP.status === 403 && bdL.json.gap === 60 && JSON.stringify(bdL.json.links) === JSON.stringify(bdG.json.links) && !('builds' in bdPub) && bdC.json.build.join() === 'name,picks' && bdCP.json.gap === 60 && bdF.json.build.length === 11,
      JSON.stringify({ g: bdG.json.build, p: bdP.status, l: [bdL.json.links, bdG.json.links, bdL.json.gap], pub: 'builds' in bdPub, c: bdC.json.build, cp: bdCP.json.gap, f: bdF.json.build }));
    await call('/api/island', { method: 'POST', token: K, body: { gap: null } });
    /* ghosts and joins: two islands with no printer, each printed by its twin. A echoes to B, then sends only to B (the receipt follows the
       print there); B turning W.I.S.H. off stops it; A mirrors B; A is given a Pi by its pair code and stays the same island */
    { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { freePrint: true } });
      const gA = await call('/api/ghost', { method: 'POST', body: { name: 'Ghost Aa' }, ip: '10.66.0.1' }), gB = await call('/api/ghost', { method: 'POST', body: { name: 'Ghost Bb' }, ip: '10.66.0.2' });
      const KA = gA.json.key, KB = gB.json.key, A = gA.json.id, B = gB.json.id, tw = (k, q = '') => call('/api/twin' + q, { token: k }), esc = Buffer.from([0x1B, 0x40, 72, 73, 10, 0x1D, 0x56, 0x42, 0]).toString('base64');
      const t0 = await tw(KA), map0 = await call('/api/isles'), pt0 = await call('/api/partners'), ptK = await call('/api/partners', { token: KA }), ptR = await call('/api/partners', { token: KB });
      const jBad = await call('/api/island', { method: 'POST', token: KA, body: { joins: { to: ['no-such-isle'] } } });
      const jReal = await call('/api/island', { method: 'POST', token: KA, body: { joins: { to: [B, 'milkbar'] } } }), jA = await call('/api/island', { method: 'POST', token: KA, body: { joins: { to: [B] } } });
      const e1 = await call('/api/stories', { method: 'POST', body: story('DA-9GHK', { dest: A, escpos: esc, thumb: '8,1,AA==' }) }), tA1 = await tw(KA), tB1 = await tw(KB), e1W = await call('/api/admin/stories?status=waiting', { key: KEY }), e1Show = await call(`/api/admin/stories/${e1.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
      await call('/api/island', { method: 'POST', token: KA, body: { joins: { to: [B], only: true } } });
      const e2 = await call('/api/stories', { method: 'POST', body: story('DA-9GHM', { dest: A, escpos: esc }) }), tA2 = await tw(KA), tB2 = await tw(KB), rc2 = await call(`/api/receipts/${e2.json.id}`);
      await call('/api/island', { method: 'POST', token: KB, body: { links: ['radio'] } });
      const e3 = await call('/api/stories', { method: 'POST', body: story('DA-9GHN', { dest: A, escpos: esc }) }), tA3 = await tw(KA);
      await call('/api/island', { method: 'POST', token: KB, body: { links: ['wish', 'cards', 'art'] } });
      const jM = await call('/api/island', { method: 'POST', token: KA, body: { joins: { mirror: B } } }), pt1 = await call('/api/partners', { token: KA });
      check('a ghost island has its key once and a twin, is kept off the map and off the partner list (but for its own key), and its joins go only to islands that are there',
        gA.status === 201 && !!KA && t0.status === 200 && t0.json.ghost === true && !t0.json.paired && !map0.json.isles.some(i => i.id === A) && !pt0.json.partners.some(p => p.id === A) && ptK.json.partners.some(p => p.id === A && p.ghost) && !ptR.json.partners.some(p => p.id === A) && jBad.status === 400 && jReal.status === 400 && jReal.json.error === 'ghost' && jA.json.joins.to.join() === B && jA.json.build.includes('joins'),
        JSON.stringify({ gA: gA.status, t0: t0.json, bad: jBad.status, jA: jA.json.joins }));
      check('ECHO prints at both islands, ONLY THERE prints only at the other (the receipt follows it), and nothing is relayed to an island with W.I.S.H. off; a ghost relays only to ghosts, and its stories never wait for approval nor can be shown',
        e1.json.relay && e1.json.relay[0].id === B && e1.json.status === 'ghost' && e1Show.status === 403 && !e1W.json.stories.some(x => x.id === e1.json.id) && e1.json.only === false && tA1.json.took.length === 1 && tB1.json.took.length === 1 && tB1.json.took[0].escpos === esc
        && e2.json.only === true && tA2.json.took.length === 0 && tB2.json.took.length === 1 && rc2.json.job.at === B && !e3.json.relay && tA3.json.took.length === 1,
        JSON.stringify({ e1: e1.json.relay, a1: tA1.json.took.length, b1: tB1.json.took.length, e2: [e2.json.only, tA2.json.took.length, tB2.json.took.length, rc2.json.job], e3: [e3.json.relay, tA3.json.took.length] }));
      /* a ghost island printing to novel.global's own printer: as the approval page says (waiting as built, or not taken) */
      const gq0 = await call('/api/stories', { method: 'POST', ip: '10.66.0.9', body: story('DA-9GQA', { dest: 'novelglobal', escpos: esc, isle: A }) });
      await call('/api/admin/settings', { method: 'POST', key: KEY, body: { ghostPrint: 'off' } }); const gq1 = await call('/api/stories', { method: 'POST', ip: '10.66.0.9', body: story('DA-9GQB', { dest: 'novelglobal', escpos: esc, isle: A }) });
      await call('/api/admin/settings', { method: 'POST', key: KEY, body: { ghostPrint: 'straight' } }); const gq2 = await call('/api/stories', { method: 'POST', ip: '10.66.0.9', body: story('DA-9GQC', { dest: 'novelglobal', escpos: esc, isle: A }) });
      await call('/api/admin/settings', { method: 'POST', key: KEY, body: { ghostPrint: 'approve' } });
      check('a ghost island prints on novel.global as the approval page says: waiting for approval as built, straight out, or not taken',
        gq0.status === 201 && gq0.json.job && gq0.json.job.status === 'held' && gq1.status === 403 && gq2.status === 201 && gq2.json.job.status === 'queued', JSON.stringify({ gq0: [gq0.status, gq0.json.job], gq1: gq1.status, gq2: [gq2.status, gq2.json.job] }));
      /* an island's home: its big cards in order, its nines, a card left out, its label (a link that is not https is dropped); the film is the approval page's */
      const hm1 = await call('/api/island', { method: 'POST', token: KB, body: { home: { line: '  Harbour   wall, by the sea  ' + 'x'.repeat(80), main: ['zine', 'radio', 'nope'], nines: ['soon', 'utils'], off: ['tarot'], label: { title: 'Harbour', body: 'One.\n\nTwo.', links: [{ t: 'Map', u: 'https://example.org/m' }, { t: 'Bad', u: 'http://example.org' }], film: { file: 'sneak.mp4' } } } } });
      const hmF = await call(`/api/admin/printers/${B}`, { method: 'POST', key: KEY, body: { action: 'home', film: 'harbour.mp4' } }), hmBad = await call(`/api/admin/printers/${B}`, { method: 'POST', key: KEY, body: { action: 'home', film: '../x' } });
      const hm2 = await call('/api/island', { method: 'POST', token: KB, body: { home: { nines: ['dev'] } } }), ptH = await call('/api/partners', { token: KB }), hmP = ptH.json.partners.find(p => p.id === B) || {};
      check('an island\'s home: its keeper sets its big cards in order, its nines and its label; a film comes only from the approval page and stays through the keeper\'s changes',
        JSON.stringify(hm1.json.home.main) === '["zine","radio"]' && hm1.json.home.line.startsWith('Harbour wall, by the sea x') && hm1.json.home.line.length <= 60 && hmP.home.line === hm1.json.home.line && hm1.json.home.nines.join() === 'soon,utils' && hm1.json.home.off.join() === 'tarot' && hm1.json.home.label.links.length === 1 && !hm1.json.home.label.film
        && hmF.json.home.label.film.file === 'harbour.mp4' && hmBad.status === 400 && hm2.json.home.nines.join() === 'dev' && hm2.json.home.label.film.file === 'harbour.mp4' && hmP.home && hmP.home.main.join() === 'zine,radio' && hmP.home.label.title === 'Harbour',
        JSON.stringify({ h1: hm1.json.home, f: hmF.json, bad: hmBad.status, h2: hm2.json.home, p: hmP.home }));
      /* the i's sections on its welcome: words, a link, a film, an amount, a countdown; bad ones dropped */
      const pt = await call('/api/island', { method: 'POST', token: KB, body: { home: { label: { title: 'Harbour', body: 'One.', parts: [{ k: 'text', t: 'Hello' }, { k: 'link', t: 'Map', u: 'https://example.org/m' }, { k: 'link', u: 'http://bad' }, { k: 'film', u: 'https://youtu.be/abcdefgh' }, { k: 'goal', have: '120', of: '$1,000', unit: '$', t: 'Roof' }, { k: 'count', at: '2027-01-01T00:00:00Z', t: 'Open' }, { k: 'script', t: 'x' }] } } } });
      const lpp = (pt.json.home.label || {}).parts || [];
      check('an island\'s i holds sections: words, links, films, an amount so far of an amount, a countdown; anything else or not https is dropped', lpp.map(x => x.k).join() === 'text,link,film,goal,count' && lpp[3].of === 1000 && lpp[3].have === 120 && lpp[4].at === '2027-01-01T00:00:00.000Z', JSON.stringify(lpp));
      /* its radio, anywhere: a centre, how far, the place and whose Country; nonsense is dropped; null gives back the site's own */
      const rd1 = await call('/api/island', { method: 'POST', token: KB, body: { home: { radio: { lat: -36.848461, lng: 174.763336, km: 10, name: 'Tāmaki Makaurau', country: 'Ngāti Whātua Ōrākei' } } } }),
        rd2 = await call('/api/island', { method: 'POST', token: KB, body: { home: { radio: { lat: 200, lng: 5 } } } }), rd3 = await call('/api/island', { method: 'POST', token: KB, body: { home: { radio: { lat: -36.8, lng: 174.7, km: 7 } } } }),
        rd4 = await call('/api/island', { method: 'POST', token: KB, body: { home: { radio: null } } });
      check('an island\'s radio listens from its own place: a centre, 1 to 30 km, the place and whose Country; nonsense dropped; unset, the site\'s own',
        rd1.json.home.radio && rd1.json.home.radio.lat === -36.84846 && rd1.json.home.radio.km === 10 && rd1.json.home.radio.country === 'Ngāti Whātua Ōrākei' && !rd2.json.home.radio && rd3.json.home.radio.km === 3 && !rd4.json.home.radio && rd4.json.home.main.join() === 'zine,radio',
        JSON.stringify([rd1.json.home.radio, rd2.json.home.radio, rd3.json.home.radio, rd4.json.home.radio]));
      check('MIRROR: an island shows another island\'s cards, and says so', jM.json.joins.mirror === B && jM.json.joins.to.length === 0 && pt1.json.partners.some(p => p.id === A && p.mirror === B), JSON.stringify(jM.json.joins));
      /* the bench: a ghost's parts (only those in spec/parts) and its cables between its own parts, kept with it */
      const bnS = (k, bench) => call('/api/twin', { method: 'POST', token: k, body: { bench } }), bn0 = await tw(KB);
      const bnOk = await bnS(KB, { p: [['p1', 'pi-3-a-plus'], ['p2', 'tm-t88v'], ['p3', 'sd-32']], j: [['p1.usb', 'p2.usb'], ['p1.sd', 'p3.sd']] });
      const bnB1 = await bnS(KB, { p: [['p1', 'pi-9']], j: [] }), bnB2 = await bnS(KB, { p: [['p1', 'pi-3-b']], j: [['p1.usb', 'p9.usb']] }), bnB3 = await bnS(KB, { p: [['p1', 'pi-3-b']], j: [['p1.usb', 'p1.pwr']] }), bnB4 = await bnS(KB, { p: Array.from({ length: 13 }, (x, i) => ['p' + (i + 1), 'sd-8']), j: [] }), bn1 = await tw(KB);
      const bnF = await bnS(KB, { p: [['p1', 'pi-3-a-plus'], ['p3', 'sd-32']], j: [], f: [['p3', 'v1.1.1', 'reef-hut']] }), bnF1 = await bnS(KB, { p: [['p1', 'pi-3-a-plus']], j: [], f: [['p1', 'v1.1.1', 'reef-hut']] }), bnF2 = await bnS(KB, { p: [['p3', 'sd-32']], j: [], f: [['p3', 'latest', 'reef-hut']] }), osq = await call('/api/os');
      const bnM = await Promise.all([1234.6, 99999, -5, 'x'].map(m => bnS(KB, { p: [['p1', 'tm-t88v']], j: [], m }))); check('the roll a ghost has used is kept with its bench, in whole millimetres, never past its 80 m nor under nothing', bnM.map(r => r.json.bench.m).join() === '1235,80000,0,0', bnM.map(r => r.json.bench && r.json.bench.m).join());
      check('a flashed SD is kept with the bench (its version and name only); only an SD on the bench, only a version; /api/os answers with the latest release or none',
        bnF.status === 200 && JSON.stringify(bnF.json.bench.f) === '[["p3","v1.1.1","reef-hut"]]' && bnF1.status === 400 && bnF2.status === 400 && osq.status === 200 && (osq.json.os === null || /^v\d+\.\d+\.\d+$/.test(osq.json.os.version)),
        JSON.stringify({ f: bnF.json, b1: bnF1.status, b2: bnF2.status, os: osq.json }));
      check('a ghost\'s bench keeps its parts (only those in spec/parts, twelve at most) and the cables between two of them, and comes back with its twin',
        JSON.stringify(bn0.json.bench) === '{"p":[],"j":[],"f":[],"m":0}' && bnOk.status === 200 && [bnB1, bnB2, bnB3, bnB4].every(r => r.status === 400) && bn1.json.bench.p.length === 3 && bn1.json.bench.j[0].join() === 'p1.usb,p2.usb',
        JSON.stringify({ b0: bn0.json.bench, ok: bnOk.status, bad: [bnB1, bnB2, bnB3, bnB4].map(r => r.status), b1: bn1.json.bench }));
      const pr = await call('/api/pair', { method: 'POST', body: { name: 'Pi Aa', paper: '80' }, ip: '10.66.0.3' }), ad0 = await call('/api/twin', { method: 'POST', token: KA, body: { pair: 'ZZZZZZZZ' } });
      const ad = await call('/api/twin', { method: 'POST', token: KA, body: { pair: pr.json.code } }), pp = await call('/api/pair/poll', { method: 'POST', body: { device: pr.json.device }, ip: '10.66.0.3' });
      const kA = await call('/api/island', { token: KA }), tA4 = await tw(KA);
      /* a radio on the bench, joined, is the ghost's MESH; off the bench, it is not */
      const bnR1 = await bnS(KB, { p: [['p1', 'pi-3-b-plus'], ['p2', 't-beam']], j: [['p1.usb2', 'p2.usb']] }), twR = await tw(KB), bnR0 = await bnS(KB, { p: [['p1', 'pi-3-b-plus'], ['p2', 't-beam']], j: [] }), twR0 = await tw(KB), bnRw = await bnS(KB, { p: [['p1', 'tm-t88v'], ['p2', 't-beam']], j: [['p1.usb', 'p2.usb']] });
      check('a T-Beam joined on a ghost\'s bench makes it MESH (its twin says so); unjoined, or joined only to a printer, not', bnR1.json.mesh === true && twR.json.mesh === true && bnR0.json.mesh === false && twR0.json.mesh === false && bnRw.json.mesh === false, JSON.stringify({ w: bnRw.json.mesh, a: bnR1.json.mesh, b: twR.json.mesh, c: bnR0.json.mesh, d: twR0.json.mesh }));
      /* the set-up's reward: a ghost built, switched on and paired gives its maker's code, made real (a ghost badge); one code a ghost;
         proof of presence closes it; the owner wipes the ghosts' codes; a print makes a ghost's code a printed one */
      { const was = (await tw(KB)).json.bench, rw = (who, ip) => call('/api/twin', { method: 'POST', token: KB, ip, body: { reward: who } }), mineOf = w => call('/api/mine/' + w);
        const r0 = await rw('GH7'); await bnS(KB, { p: [['p1', 'tm-t88v'], ['p2', 'sd-32']], j: [], f: [['p2', 'v1.1.1', 'reef']], o: ['p2', 'v1.1.1', 3] });
        const r1 = await rw('GH7'), m1 = await mineOf('GH7'), tk = await call('/api/talk?s=notice&who=GH7', { ip: '198.51.100.77' }), r2 = await rw('GH8'), c1 = await call('/api/admin/codes', { key: KEY });
        await call('/api/admin/settings', { method: 'POST', key: KEY, body: { access: 'pop' } }); const r3 = await rw('GH7'), st = (await call('/api/settings')).json.access;
        await call('/api/admin/settings', { method: 'POST', key: KEY, body: { access: 'open' } }); const wp = await call('/api/admin/makers', { method: 'POST', key: KEY, body: { wipe: 'ghost' } }), m2 = await mineOf('GH7');
        const r4 = await rw('GH7'); await call('/api/admin/makers', { method: 'POST', key: KEY, body: { who: 'GH7' } }); const m3 = await mineOf('GH7'), bad = await call('/api/admin/makers', { method: 'POST', key: KEY, body: { wipe: 'some' } });
        await bnS(KB, was);
        check('a ghost switched on and paired gives its maker’s code, made real with a ghost badge (it talks); one code to a ghost; proof of presence closes it; the ghosts’ codes can be wiped; a print makes it a printed code',
          r0.status === 409 && r1.status === 201 && r1.json.via === 'ghost' && /^[0-9a-f]{16}$/.test(r1.json.home || '') && m1.json.printed === true && m1.json.via === 'ghost' && tk.status === 200 && r2.status === 409 && c1.json.ghost >= 1 &&
          r3.status === 403 && st === 'pop' && wp.json.wiped >= 1 && m2.json.printed === false && !m2.json.via && r4.status === 201 && m3.json.via === 'print' && bad.status === 400,
          JSON.stringify({ r: [r0.status, r1.status, r1.json, r2.status, r3.status, r4.status], m: [m1.json.via, m2.json.printed, m3.json.via], tk: tk.status, c1: c1.json, wp: wp.json, st, bad: bad.status })); }
      const bnReal = await bnS(KA, { p: [], j: [] }); check('a real island\'s twin keeps no bench (a ghost\'s only)', bnReal.status === 400 && !('bench' in tA4.json), JSON.stringify({ s: bnReal.status, t: Object.keys(tA4.json) }));
      /* stage L2: prints made on the island's own Wi-Fi with no internet come home once it is back: each id once, printed, on its twin's roll as OFFLINE */
      { const PT = pp.json.token, PI = pp.json.printer, th = '8,2,' + Buffer.from([0xF0, 0x0F]).toString('base64'), at = Math.floor(Date.now() / 1000) - 600;
        const ob = (b, k = PT) => call(`/api/printers/${PI}/outbox`, { method: 'POST', token: k, body: b });
        const o1 = await ob({ prints: [{ id: 'a1b2c3d4e5f6000000010001', at, code: 'DA-7K2Q', from: 'tarot', thumb: th }, { id: 'a1b2c3d4e5f6000000010002', at: at + 60, code: 'DA-3K1D', from: 'weather', thumb: th }] });
        const o2 = await ob({ prints: [{ id: 'a1b2c3d4e5f6000000010001', at, code: 'DA-7K2Q', thumb: th }, { id: '../x', at }, { id: 'a1b2c3d4e5f6000000010003', at: 9e12, code: '<b>', thumb: '<svg>' }] });
        const o3 = await ob({ prints: [] }, 'nope'), o4 = await ob({}), roll = ((await tw(KA)).json.roll || []).filter(x => x.off), late = roll.find(x => x.id.endsWith('0003'));
        check('prints made offline come home once each, on the island\'s roll as OFFLINE with their pictures; a stranger, a bad id, a clock ahead and a bad picture are held off',
          o1.status === 200 && o1.json.n === 2 && o2.json.n === 1 && o3.status === 401 && o4.status === 400 && roll.length === 3 && roll.filter(x => x.thumb === th && x.status === 'printed').length === 2 && late && late.code === null && late.thumb === null && late.created <= Date.now(),
          JSON.stringify({ o1: o1.json, o2: o2.json, o3: o3.status, o4: o4.status, roll })); }
      /* stage F: A (real now) keeps a TEST beside it, opened by A's own key with ?isle=test; what works there MOVEs to A, and UNDO puts it back */
      { const isl = (q, o) => call(q, { ip: '10.66.1.1', ...o }), TQ = '?isle=test', put = (q, b, k) => server.fetch(new URL('/api/island/pics/' + q, O), { method: 'PUT', headers: { origin: O, 'cf-connecting-ip': '10.66.1.1', authorization: `Bearer ${k}` }, body: b });
        await isl('/api/island', { method: 'POST', token: KA, body: { home: { line: 'real line', label: { title: 'Real Reef', body: 'Here.' } } } });
        await call(`/api/admin/printers/${A}`, { method: 'POST', key: KEY, body: { action: 'home', film: 'reef.mp4' } });
        const tN = await isl('/api/island', { method: 'POST', token: KA, body: { action: 'test' }, ip: '10.66.0.7' }), T = tN.json && tN.json.test && tN.json.test.id;
        const tN2 = await isl('/api/island', { method: 'POST', token: KA, body: { action: 'test' }, ip: '10.66.0.7' }), tNg = await isl('/api/island', { method: 'POST', token: KB, body: { action: 'test' }, ip: '10.66.0.7' });
        const tK = await isl('/api/island' + TQ, { token: KA }), tT = await tw(KA, TQ), tA = await tw(KA);
        check('TEST: a real island makes one TEST, a ghost tied to it and opened by the same key with ?isle=test; a second, or one for a ghost, is refused',
          tN.status === 200 && !!T && T !== A && tN.json.moves.length === 0 && tN2.status === 409 && tNg.status === 400 && tK.json.id === T && tK.json.ghost === true && tK.json.testOf === A && !('test' in tK.json) && tT.json.id === T && tT.json.ghost === true && tA.json.id === A,
          JSON.stringify({ n: [tN.status, tN.json && tN.json.test], n2: tN2.status, ng: tNg.status, k: [tK.json.id, tK.json.ghost, tK.json.testOf], t: tT.json.id }));
        await isl('/api/island' + TQ, { method: 'POST', token: KA, body: { home: { line: 'test line', main: ['zine'], label: { title: 'Test Reef', body: 'Tried here.' } } } });
        const tPic = (await put('0' + TQ, JPEG_B, KA)).status, gPic = (await put('0', JPEG_B, KB)).status; await isl('/api/island' + TQ, { method: 'POST', token: KA, body: { speed: 5 } });
        const pt = [await call('/api/partners'), await call('/api/partners', { token: KA })], map = await call('/api/isles'), cl = await call('/api/cards');
        const jT = await isl('/api/island' + TQ, { method: 'POST', token: KA, body: { joins: { to: [A] } } }), jB = await isl('/api/island', { method: 'POST', token: KB, body: { joins: { to: [T] } } });
        const jA = await isl('/api/island', { method: 'POST', token: KA, body: { joins: { to: [T] } } }), ptJ = await call('/api/partners');
        const eA = await call('/api/stories', { method: 'POST', body: story('DA-9GTA', { dest: A, escpos: esc }) }), eT = await call('/api/stories', { method: 'POST', body: story('DA-9GTB', { dest: T, escpos: esc }) }), tT1 = await tw(KA, TQ);
        await isl('/api/island', { method: 'POST', token: KA, body: { joins: { mirror: B } } });
        const tSeen = await isl('/api/island' + TQ, { token: KA }), sUrl = ((tSeen.json.pics || [])[0] || {}).url || '', bare = await call('/api/cards/' + T + '/0'), signed = sUrl ? await call(sUrl) : {}, forged = await call('/api/cards/' + T + '/0?v=1&s=0000');
        check('a ghost\'s picture answers only the signed link its keeper is given: never by its name alone, never a forged one', bare.status === 404 && forged.status === 404 && /&s=[0-9a-f]{24}$/.test(sUrl) && signed.status === 200, JSON.stringify({ bare: bare.status, forged: forged.status, sUrl, signed: signed.status }));
        check('a TEST is in no public list (partners, the map, the cards, its real island\'s joins), nor is any ghost\'s card; it joins no real island and only its own real island joins it',
          tPic === 200 && gPic === 200 && !(B in cl.json.cards) && pt.every(r => !r.json.partners.some(x => x.id === T)) && !map.json.isles.some(i => i.id === T) && !(T in cl.json.cards) && jT.status === 400 && jT.json.error === 'ghost' && jB.status === 400 && jB.json.error === 'test'
          && jA.status === 200 && jA.json.joins.to.join() === T && jA.json.joins.isles.some(x => x.id === T && x.test) && !JSON.stringify(ptJ.json).includes(T),
          JSON.stringify({ pic: [tPic, gPic], cards: Object.keys(cl.json.cards), jT: [jT.status, jT.json.error], jB: [jB.status, jB.json.error], jA: jA.json.joins && jA.json.joins.to }));
        check('JOIN echo goes from the real island to its TEST for trials; a TEST relays to no real printer and its stories stay ghost',
          eA.json.relay && eA.json.relay.length === 1 && eA.json.relay[0].id === T && !eT.json.relay && eT.json.status === 'ghost' && tT1.json.took.length === 2,
          JSON.stringify({ eA: eA.json.relay, eT: [eT.json.relay, eT.json.status], took: tT1.json.took.length }));
        const mv = (k, what, q = '') => isl('/api/island' + q, { method: 'POST', token: k, body: what ? { action: 'move', what } : { action: 'undo' } });
        const m1 = await mv(KA, 'label'), pm1 = (await call('/api/partners')).json.partners.find(x => x.id === A) || {}, m2 = await mv(KA, 'home'), u1 = await mv(KA), u2 = await mv(KA), u3 = await mv(KA);
        check('MOVE label: the TEST\'s label shows on the real island (its film stays), the rest of its home as it was; MOVE home brings the big cards and line; UNDO puts each back exactly, last first',
          m1.status === 200 && m1.json.home.label.title === 'Test Reef' && m1.json.home.label.film.file === 'reef.mp4' && m1.json.home.line === 'real line' && pm1.home.label.title === 'Test Reef' && m1.json.moves.join() === 'label'
          && m2.json.home.line === 'test line' && m2.json.home.main.join() === 'zine' && m2.json.home.label.title === 'Test Reef' && m2.json.moves.join() === 'label,home'
          && u1.json.home.line === 'real line' && !u1.json.home.main && u1.json.home.label.title === 'Test Reef' && u2.json.home.label.title === 'Real Reef' && u2.json.home.label.film.file === 'reef.mp4' && u2.json.moves.length === 0 && u3.status === 404,
          JSON.stringify({ m1: m1.json.home, m2: m2.json.home, u1: u1.json.home, u2: u2.json.home, u3: u3.status }));
        await put('2', JPEG_B, KA); const aPic = await isl('/api/island', { token: KA });
        const mc = await mv(KA, 'card'), clM = await call('/api/cards'), uc = await mv(KA), back = uc.json.pics && uc.json.pics[0] ? await call(uc.json.pics[0].url) : {};
        await call('/api/twin' + TQ, { method: 'POST', token: KA, body: { bench: { p: [['p1', 'tm-t88v'], ['p2', 'sd-32']], j: [], f: [['p2', 'v1.1.1', 'reef']], m: 900, o: ['p2', 'v1.1.1', 3] } } }); const mb = await mv(KA, 'build'), ub = await mv(KA);
        check('MOVE card carries the TEST\'s pictures and speed onto the real card, and UNDO brings its own back; MOVE build carries the bench (its parts, cables and written SDs, never its first start or paper), UNDO clears it',
          aPic.json.pics.map(x => x.slot).join() === '2' && mc.json.pics.map(x => x.slot).join() === '0' && mc.json.speed === 5 && (clM.json.cards[A] || {}).pics.length === 1 && !(T in clM.json.cards)
          && uc.json.pics.map(x => x.slot).join() === '2' && uc.json.speed === null && back.status === 200 && back.bin && back.bin.equals(JPEG_B) && mb.json.bench.p.length === 2 && !mb.json.bench.o && mb.json.bench.m === 0 && mb.json.bench.f.length === 1 && ub.json.bench.p.length === 0,
          JSON.stringify({ a: aPic.json.pics, mc: [mc.status, mc.json], uc: [uc.status, uc.json, back.status], mb: mb.json.bench, ub: ub.json.bench }));
        const no = [await mv(KA, 'label', TQ), await mv(KB, 'label'), await mv('x'.repeat(32), 'label'), await mv(KA, 'nope')];
        for (let i = 0; i < 6; i++) await mv(KA, 'label'); const m6 = await isl('/api/island', { token: KA });
        check('only the real island\'s keeper can MOVE (not from the TEST, another island or a wrong key); the last five moves are kept',
          no[0].status === 400 && no[1].status === 400 && no[2].status === 401 && no[3].status === 400 && m6.json.moves.length === 5, JSON.stringify({ no: no.map(r => r.status), m: m6.json.moves })); }
      await call('/api/admin/settings', { method: 'POST', key: KEY, body: { ghostOn: false } }); const gC = await call('/api/ghost', { method: 'POST', body: { name: 'Ghost Cc' }, ip: '10.66.0.4' });
      await call('/api/admin/settings', { method: 'POST', key: KEY, body: { ghostOn: true, freePrint: false } });
      check('a ghost given a Pi by its pair code becomes that printer and keeps its key and joins; ghosts can be closed on the approval page',
        ad0.status === 404 && ad.status === 200 && pp.json.printer === A && !!pp.json.token && pp.json.adopted === true && !('key' in pp.json) && kA.status === 200 && !kA.json.ghost && kA.json.joins.mirror === B && tA4.json.paired && !tA4.json.ghost && gC.status === 403,
        JSON.stringify({ ad0: ad0.status, ad: ad.json, pp: pp.json, k: kA.status, gC: gC.status })); }
    /* v0.7 D: a post from a code stamped at an island that day is marked HERE, a person who was there; never which island */
    const ms0 = (await call('/api/admin/settings', { key: KEY })).json.madeShow; await call('/api/admin/settings', { method: 'POST', key: KEY, body: { madeShow: true } });
    const hr1 = await call('/api/stories', { method: 'POST', ip: '10.0.0.90', body: story('DA-HR1A', { who: 'QZ7' }) }), hr2 = await call('/api/stories', { method: 'POST', ip: '10.0.0.90', body: story('DA-HR2A', { who: 'QW3' }) });
    for (const r of [hr1, hr2]) await call(`/api/admin/stories/${r.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
    const hs1 = (await call('/api/stories/DA-HR1A')).json.story, hs2 = (await call('/api/stories/DA-HR2A')).json.story; await call('/api/admin/settings', { method: 'POST', key: KEY, body: { madeShow: !!ms0 } });
    check('a post from a code stamped at an island today is marked here, and shows nothing of where; one from a code with no stamp today is not', hs1 && hs1.here === true && !JSON.stringify(hs1).includes(id) && hs2 && !hs2.here, JSON.stringify({ hs1, hs2 }));
    /* v0.7 E: passes kept on codes at the island with no internet, told to the site when it is back: stamped once, only a real pass of that island and day */
    const dayM = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date());
    const off = await call(`/api/printers/${id}/used`, { method: 'POST', token: PT, body: { day: dayM, codes: [p3(40)], stamps: [{ code: p3(40), who: 'qv4' }, { code: 'ZZ2', who: 'QV4' }, { code: p3(41), who: 'b!' }, { code: p3(40), who: 'QV5' }] } });
    const offO = await call(`/api/printers/${id}/used`, { method: 'POST', token: PT, body: { day: '2026-01-01', codes: [], stamps: [{ code: p3(42), who: 'QV4' }] } }), offM = await call('/api/mine/QV4?k=' + HK('QV4'));
    check('stamps kept at the island with no internet are stamped once it is back: a real pass of that day, on one code only; an old day is not',
      off.status === 200 && off.json.s === 1 && offO.json.s === 0 && offM.json.stamps.length === 1 && offM.json.stamps[0].id === id, JSON.stringify({ off: off.json, offO: offO.json, offM: offM.json.stamps }));
    await call('/api/island', { method: 'POST', token: K, body: { ways: null, mods: [] } });
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { openJoin: false } });
    const pk2 = await call('/api/pair', { method: 'POST', ip: '192.0.2.42', body: { name: 'Shut Gate' } }), w2 = await call('/api/pair/poll', { method: 'POST', body: { device: pk2.json && pk2.json.device } });
    check('with open joining off, a new island waits for the approval page again', w2.status === 202, String(w2.status));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { openJoin: true } }); }
  /* a message to novel.global, from the portfolio: approved, it prints; it is never listed for anyone, nor its photograph */
  const ms = await call('/api/stories', { method: 'POST', ip: '203.0.113.77', body: story('DA-3MSG', { kind: 'message', dest: 'novelglobal', escpos: Buffer.from([0x1B, 0x40, 72, 10]).toString('base64'), photo: JPEG }) });
  await call(`/api/admin/stories/${ms.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  const mp = await call('/api/stories'); const mc = await call('/api/stories/DA-3MSG'); const mph = await call(`/api/photos/${ms.json.id}`); const mr = await call(`/api/receipts/${ms.json.id}`);
  check('a message is private: approved, its print joins the queue; it is never listed, found by its code, nor its photograph shown', ms.status === 201 && !mp.json.stories.some(x => x.code === 'DA-3MSG') && mc.status === 404 && mph.status === 404 && mr.json.job && mr.json.job.status === 'queued', JSON.stringify({ s: ms.status, listed: mp.json.stories.some(x => x.code === 'DA-3MSG'), mc: mc.status, mph: mph.status, job: mr.json.job }));
  /* a maker's own three characters: their things listed by them alone, taken down off the site by them, kept and put back on the approval page */
  const w1 = await call('/api/stories', { method: 'POST', ip: '198.51.100.9', body: story('DA-3WHY', { who: 'K7Q' }) });
  await call(`/api/admin/stories/${w1.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  const wl = await call('/api/mine/K7Q', { ip: '198.51.100.9' }), wo = await call('/api/mine/ZZ9', { ip: '198.51.100.9' }), wbad = await call('/api/mine/k7', { ip: '198.51.100.9' });
  const wpub = await call('/api/stories'), wnot = await call(`/api/mine/ZZ9/${w1.json.id}`, { method: 'POST', ip: '198.51.100.9', body: {} });
  const wdrop = await call(`/api/mine/K7Q/${w1.json.id}`, { method: 'POST', ip: '198.51.100.9', body: {} });
  const wpub2 = await call('/api/stories'), wone = await call('/api/stories/DA-3WHY'), wl2 = await call('/api/mine/K7Q', { ip: '198.51.100.9' }), wad = await call('/api/admin/stories?status=shown', { key: KEY });
  const kept = (wad.json.stories || []).find(x => x.id === w1.json.id) || {};
  await call(`/api/admin/stories/${w1.json.id}`, { method: 'POST', key: KEY, body: { action: 'ungone' } }); const wpub3 = await call('/api/stories');
  check('a maker code: their things listed by it alone (never with anyone else, never the code in public), taken down off the site by it only, still on the approval page, and put back from there',
    wl.json.mine.length === 1 && wl.json.mine[0].code === 'DA-3WHY' && wo.json.mine.length === 0 && wbad.status === 400 && wpub.json.stories.some(x => x.code === 'DA-3WHY' && !('who' in x)) && wnot.status === 404 &&
    wdrop.status === 200 && !wpub2.json.stories.some(x => x.code === 'DA-3WHY') && wone.status === 404 && wl2.json.mine.length === 0 && kept.who === 'K7Q' && !!kept.gone && wpub3.json.stories.some(x => x.code === 'DA-3WHY'),
    JSON.stringify({ wl: wl.json, wo: wo.json, wbad: wbad.status, wnot: wnot.status, wdrop: wdrop.status, wone: wone.status, kept: { who: kept.who, gone: kept.gone } }));
  /* the board: written only with a code a print gave, read by anyone by kin (never the code), a reply under what it answers, hidden from the approval page */
  const kp = await call('/api/stories', { method: 'POST', body: story('DA-4PQR', { dest: 'milkbar', who: 'K7Q', escpos: Buffer.from([0x1B, 0x40, 66, 10]).toString('base64') }) });
  await call(`/api/admin/stories/${kp.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  for (let i = 0; i < 12; i++) { const nj = await call('/api/printers/milkbar/next', { token: T }); if (nj.status !== 200) break; await call(`/api/printers/milkbar/jobs/${nj.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } }); }
  const kMine = await call('/api/mine/K7Q');
  check('a printer still marks the codes it printed for', kMine.json.printed === true, JSON.stringify([kMine.json.printed]));
  const kNo = await call('/api/talk', { method: 'POST', ip: '198.51.100.11', body: { s: 'make', who: 'ZZ8', text: 'hello' } });
  const kA = await call('/api/talk', { method: 'POST', ip: '198.51.100.11', body: { s: 'notice', who: 'K7Q', text: 'a lorikeet by the creek' } });
  const kB = await call('/api/talk', { method: 'POST', ip: '198.51.100.11', body: { s: 'notice', who: 'K7Q', text: 'and its parents', re: kA.json.id } });
  const kL = await call('/api/talk?s=notice&who=K7Q'), kS = await call('/api/talk?s=story&who=K7Q'), kAnon = await call('/api/talk?s=notice'), kGuess = await call('/api/talk?s=notice&who=ZZ8');
  await call(`/api/admin/talk/${kB.json.id}`, { method: 'POST', key: KEY, body: { action: 'hide' } }); const kL2 = await call('/api/talk?s=notice&who=K7Q'), kAd = await call('/api/admin/talk', { key: KEY });
  const pA = await call('/api/talk', { method: 'POST', ip: '198.51.100.12', body: { s: 'p.DA-4PQR', who: 'K7Q', text: 'swap for a magpie one?', k: 'swap' } }), pL = await call('/api/talk?s=p.DA-4PQR&who=K7Q'), pNx = await call('/api/talk?s=p.DA-ZZZZ&who=K7Q');
  const liv1 = await call('/api/live', { method: 'POST', ip: '198.51.100.13', body: { who: 'ZZ8', code: 'DA-4PQR' } }), liv2 = await call('/api/live', { method: 'POST', ip: '198.51.100.13', body: { who: 'K7Q', code: 'DA-4PQR' } }), liv3 = await call('/api/live', { method: 'POST', ip: '198.51.100.13', body: { who: 'K7Q', code: 'nope' } });
  const m888 = await call('/api/talk', { method: 'POST', ip: '198.51.100.14', body: { s: 'notice', who: '888', text: 'master' } }), m888b = await call('/api/live', { method: 'POST', ip: '198.51.100.14', body: { who: '888', code: 'DA-4PQR' } });
  check('888 is the master code, reserved: no one talks or posts with it', m888.status === 400 && m888b.status === 400, JSON.stringify([m888.status, m888b.status]));
  check('a printed poster put live for everyone only by its own code, and only with its picture', liv1.status === 404 && [200, 409].includes(liv2.status) && liv3.status === 400, JSON.stringify([liv1.status, liv2.status, liv3.status]));
  check('each poster shown on the site has its own talk, a word marked as a swap or a share', pA.status === 201 && pL.json.talk.length === 1 && pL.json.talk[0].k === 'swap' && pNx.status === 400, JSON.stringify([pA.status, pL.json, pNx.status]));
  check('the board: only a code a printer has given may read or talk (an unknown one is refused); a maker can, shown by their kin and never their code; a reply sits under what it answers; hidden, it leaves the board but stays on the approval page',
    kNo.status === 401 && kAnon.status === 400 && kGuess.status === 401 && kA.status === 201 && kB.status === 201 && Number.isInteger(kA.json.kin) && kL.json.talk.length === 2 && kL.json.talk.every(t => !('who' in t) && t.kin === kA.json.kin) && kL.json.talk.some(t => t.re === kA.json.id) && kS.json.talk.length === 0 && kL2.json.talk.length === 1 && kAd.json.talk.filter(t => t.k !== 'ng').length === 2 && kAd.json.talk.some(t => t.hidden && t.who === 'K7Q'),
    JSON.stringify({ no: kNo.status, a: kA.json, l: kL.json, ad: (kAd.json.talk || []).length }));
  /* a maker on the approval page: everything they did; deleted, their stories go to the archive and their posts and record go */
  const qA = await call('/api/stories', { method: 'POST', ip: '198.51.100.21', body: story('DA-4QXA', { who: 'Q4X', dest: 'milkbar', escpos: Buffer.from([0x1B, 0x40, 67, 10]).toString('base64') }) });
  await call(`/api/admin/stories/${qA.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
  for (let i = 0; i < 12; i++) { const nj = await call('/api/printers/milkbar/next', { token: T }); if (nj.status !== 200) break; await call(`/api/printers/milkbar/jobs/${nj.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } }); }
  await call('/api/talk', { method: 'POST', ip: '198.51.100.21', body: { s: 'make', who: 'Q4X', text: 'a kelp forest of paper' } });
  const qM = await call('/api/admin/makers/Q4X', { key: KEY }), qMx = await call('/api/admin/makers/Q4X');
  const qD = await call('/api/admin/makers/Q4X', { method: 'POST', key: KEY, body: { action: 'delete' } });
  const qM2 = await call('/api/admin/makers/Q4X', { key: KEY }), qT = await call('/api/talk?s=make&who=K7Q'), qAr = await call('/api/admin/stories?status=deleted', { key: KEY });
  check('a maker on the approval page: what they sent and said, for the approval page only; deleted, their stories are archived and their posts and record are gone',
    qA.status === 201 && qM.status === 200 && qM.json.stories.length === 1 && qM.json.talk.length === 1 && (qMx.status === 401 || qMx.status === 429) && qD.status === 200 && qM2.status === 404 && !qT.json.talk.some(t => t.text === 'a kelp forest of paper') && qAr.json.stories.some(x => x.code === 'DA-4QXA'),
    JSON.stringify({ m: qM.status, x: qMx.status, d: qD.status, m2: qM2.status }));
  { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { madeShow: false } }); const [hs, ho, hp, hph, hpa, ha] = await Promise.all([call('/api/stories'), call('/api/stories/DA-7K2Q'), call('/api/posters'), call(`/api/photos/${s1.json.id}`), call('/api/talk?s=p.DA-7K2Q&who=K7Q'), call('/api/admin/stories?status=shown', { key: KEY })]);
    check('switched off, visitors see nothing made (no stories, posters, photographs or poster talk), the approval page still sees it all', hs.json.stories.length === 0 && ho.status === 404 && hp.json.posters.length === 0 && hph.status === 404 && hpa.status >= 400 && ha.json.stories.length > 0, [hs.json.stories.length, ho.status, hp.json.posters.length, hph.status, hpa.status, ha.json.stories.length].join());
    /* WHO SEES WHAT PEOPLE MAKE, as built (THEIR CODE AND THEIR ISLAND): a code that has printed at an open island sees what was made
       there, on any device; a code that has not, or the island closed, sees nothing; made cards in the nine are only those starred */
    await call(`/api/admin/stories/${kp.json.id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
    await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'live', on: true } });
    const isl0 = (await call('/api/admin/settings', { key: KEY })).json.isles || '{}', islO = JSON.parse(isl0 || '{}'); islO.milkbar = { ...(islO.milkbar || {}), open: true };
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { isles: JSON.stringify(islO) } });
    const [mem, memP, out, anon] = await Promise.all([call('/api/stories?isle=milkbar&who=K7Q'), call('/api/posters?isle=milkbar&who=K7Q'), call('/api/stories?isle=milkbar&who=ZZ9'), call('/api/stories')]);
    islO.milkbar.open = false; await call('/api/admin/settings', { method: 'POST', key: KEY, body: { isles: JSON.stringify(islO) } }); const shut = await call('/api/stories?isle=milkbar&who=K7Q');
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { isles: isl0 } });
    check('as built, a member of an open island sees what was made there (and only there) on any device; a stranger, or a closed island, sees nothing', mem.json.stories.length > 0 && mem.json.stories.every(x => x.dest === 'milkbar') && Array.isArray(memP.json.posters) && out.json.stories.length === 0 && anon.json.stories.length === 0 && shut.json.stories.length === 0, [mem.json.stories.length, out.json.stories.length, anon.json.stories.length, shut.json.stories.length].join());
    const pl = await call('/api/plays'); check('as built, the cards people make are in the nine for everyone only when starred here (each still opens by its own code)', (pl.json.plays || []).every(x => x.first || x.star), JSON.stringify((pl.json.plays || []).map(x => [x.c, !!x.star])));
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { madeShow: true } }); }
  /* a pop-up is private until its place says otherwise: the print waits for the printer and nothing else is written; its place looks after it at its desk */
  { const K = 'abcdefghjkmn', DK = 'deskdeskdeskdesk22', raster = SLIP([0x1D, 0x76, 0x30, 0, 8, 0, 64, 0], Buffer.alloc(512, 1)).toString('base64');
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { pops: JSON.stringify({ pops: [{ id: 'cafe', name: 'Cafe', on: true, key: K, desk: DK, to: 'novelglobal' }], tpl: [] }) } });
    const before = (await call('/api/admin/stories?status=waiting', { key: KEY })).json.stories.length;
    const send = extra => call('/api/stories', { method: 'POST', body: { kind: 'record', code: 'DA-P0P1', body: JSON.stringify({ type: 'stack', stack: 'cafe' }), lat: -37.78, lng: 144.97, dest: 'novelglobal', escpos: raster, from: 'pop', stage: 'stack', pop: K, popId: 'cafe', ...extra } });
    const pv = await send({}), after = (await call('/api/admin/stories?status=waiting', { key: KEY })).json.stories.length, bad = await call('/api/stories', { method: 'POST', body: { kind: 'record', code: 'DA-P0P1', body: '{}', lat: 0, lng: 0, dest: 'novelglobal', escpos: raster, from: 'pop', pop: 'wrongwrongwr', popId: 'cafe' } });
    check('a private pop-up print is queued and nothing else is kept; a wrong key is refused', pv.status === 201 && pv.json.id === null && pv.json.status === 'private' && pv.json.job.status === 'queued' && after === before && bad.status === 403, JSON.stringify([pv.status, pv.json, before, after, bad.status]));
    const d0 = await call('/api/pop/desk?d=' + DK), dno = await call('/api/pop/desk?d=nopenopenopenope'), ds = await call('/api/pop/desk', { method: 'POST', body: { d: DK, set: { private: false, promo: 'Soup today', name: 'Cafe Two' } } }), pg = await call('/api/pop?k=' + K);
    check('the desk opens by its own link only, and what it saves shows on the pop-up', d0.status === 200 && d0.json.pop.private === true && d0.json.posts.length === 0 && dno.status === 404 && ds.status === 200 && pg.json.pop.keep === true && pg.json.pop.promo === 'Soup today' && pg.json.pop.name === 'Cafe Two' && pg.json.pop.desk === undefined && pg.json.pop.key === undefined, JSON.stringify([d0.status, dno.status, ds.status, pg.json]));
    const kp = await send({ code: 'DA-P0P2' }), slip = await send({ code: 'DA-P0P3', keep: false }), wp = await call('/api/pop/desk', { method: 'POST', body: { d: DK, wipe: true } });
    check('a pop-up that keeps its prints keeps them, a slip asked private is never kept, and WIPE takes them away', kp.status === 201 && !!kp.json.id && slip.json.id === null && wp.json.wiped === 1, JSON.stringify([kp.json, slip.json, wp.json]));
    const bl = await call('/api/pop/desk', { method: 'POST', body: { d: DK, set: { logos: [{ src: 'https://elsewhere.example/x.png', href: '' }] } } });
    check('the desk takes only pictures given to it, never a link to one elsewhere', bl.status === 400, String(bl.status));
    const dp = await call('/api/pop/desk?d=' + DK), o1 = await call('/api/pop/desk', { method: 'POST', body: { d: DK, act: 'off', printer: 'novelglobal' } }), o2 = await call('/api/pop/desk', { method: 'POST', body: { d: DK, act: 'off', printer: 'kines' } }), t2 = await call('/api/pop/desk', { method: 'POST', body: { d: DK, set: { to: 'kines' } } });
    check('the desk sees its printer, may turn it off or move its Wi-Fi, and never another place\'s', dp.json.printers.length === 1 && dp.json.printers[0].id === 'novelglobal' && o1.status === 200 && o2.status === 403 && t2.status === 403, JSON.stringify([dp.json.printers, o1.status, o2.status, t2.status])); }
  /* a private page: read only by its own link, never in the settings anyone can read, never in a backup */
  { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { note: '# Words\n\nPlain.', noteKey: 'notekeynotekeynotekey22' } });
    const ok = await call('/api/note?k=notekeynotekeynotekey22'), bad = await call('/api/note?k=notekeynotekeynotekey23'), pub = await call('/api/settings'), ex = await call('/api/admin/export', { key: KEY });
    check('a private page opens by its link alone, and is in no public setting and no backup', ok.status === 200 && /Plain/.test(ok.text) && bad.status === 404 && pub.json.note === undefined && pub.json.noteKey === undefined && pub.json.noteK === undefined && ex.json.settings.note === undefined && ex.json.settings.noteKey === undefined, JSON.stringify([ok.status, bad.status, pub.json.note, Object.keys(ex.json.settings).filter(k => /note/.test(k))])); }
  { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { notePub: '1' } }); const p2 = await call('/api/settings'); await call('/api/admin/settings', { method: 'POST', key: KEY, body: { notePub: '' } }); const p3 = await call('/api/settings');
    check('the private page is linked from the site only while novel.global says so', p2.json.noteK === 'notekeynotekeynotekey22' && p3.json.noteK === undefined && p2.json.note === undefined, JSON.stringify([p2.json.noteK, p3.json.noteK])); }
  /* RESTART: asked for on the approval page, handed once to a receiver that says it can; one that cannot is never sent it; a printer
     that says it is not answering is shown as off on the islands list */
  { await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'home', home: { line: 'Tea and toast' } } }); await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'restart' } });
    const r0 = await call('/api/printers/milkbar/next?can=off', { token: T }); await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'restart' } });
    const r1 = await call('/api/printers/milkbar/next?can=off%20restart&net=Home&prn=0', { token: T }), r2 = await call('/api/printers/milkbar/next?can=off%20restart&net=Home&prn=0', { token: T });
    const il = await call('/api/isles'), mine = (il.json.isles || []).find(i => i.id === 'milkbar'), pl = await call('/api/admin/printers', { key: KEY }), pr = (pl.json.printers || []).find(x => x.id === 'milkbar');
    await call('/api/printers/milkbar/next?net=Home&prn=1', { token: T });
    check('RESTART reaches a receiver that can, once; one that cannot is never sent it; a printer not answering shows as off', !(r0.json && r0.json.restart) && r1.json && r1.json.restart === true && !(r2.json && r2.json.restart) && mine && mine.on === false && mine.line === 'Tea and toast' && pr && /"p":0/.test(pr.net || ''), JSON.stringify([r0.status, r1.json, r2.status, mine, pr && pr.net])); }
  /* a receiver that still asks under an id its printer no longer goes by is known by its token */
  { const o = await call('/api/printers/an-older-name/next', { token: T }), x = await call('/api/printers/an-older-name/next', { token: 'nope' });
    check('a receiver asking under an older id is known by its token, and by nothing else', (o.status === 200 || o.status === 204) && x.status === 401, JSON.stringify([o.status, x.status])); }
  /* the film under the label: a play is asked for and counted, its address is signed, and it answers a player on this site only */
  { const d0 = await call('/api/settings'); let L0 = {}; try { L0 = JSON.parse(d0.json.label); } catch (e) { L0 = {}; }
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { label: JSON.stringify({ on: true, title: 'T', film: { on: true, file: 'none-there.mp4', max: 2, each: 5 } }) } });
    const a1 = await call('/api/film', { method: 'POST' }), a2 = await call('/api/film', { method: 'POST' }), a3 = await call('/api/film', { method: 'POST' }), u = (a1.json && a1.json.u) || '/api/film/x';
    const raw = (p, h) => fetch(O + p, { headers: h }).then(r => r.status);
    const noRange = await raw(u, {}), tab = await raw(u, { range: 'bytes=0-', 'sec-fetch-dest': 'document' }), other = await raw(u, { range: 'bytes=0-', 'sec-fetch-site': 'cross-site' }), forged = await raw(u.replace(/.$/, c => (c === 'a' ? 'b' : 'a')), { range: 'bytes=0-' }), ok = await raw(u, { range: 'bytes=0-', 'sec-fetch-dest': 'video', 'sec-fetch-site': 'same-origin' });
    const ad = await call('/api/admin/film', { key: KEY });
    check('the label is there from the start, with a film; a play is counted and stops at the day\'s limit; its address answers a player here only', L0.on === true && !!L0.film && a1.status === 200 && /^\/api\/film\/\d{13}\.[0-9a-f]{32}$/.test(u) && a2.status === 200 && a3.status === 429 && noRange === 403 && tab === 403 && other === 403 && forged === 404 && ok === 404 && ad.json.today === 2 && ad.json.found === false,
      JSON.stringify([L0.on, a1.status, a2.status, a3.status, noRange, tab, other, forged, ok, ad.json])); }
  /* the label a first visit meets, and the islands to be found: both as the approval page set them, a closed island's place kept back */
  { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { label: JSON.stringify({ on: true, title: 'T' }), isles: JSON.stringify({ novelglobal: { addr: '1 Test St', lat: -37.8, lng: 144.9 }, milkbar: { addr: '2 Test St', lat: -37.7, lng: 144.9, open: true } }) } });
    const ps = await call('/api/settings'), is = await call('/api/isles');
    check('the label is public, the islands list says who is on and open, and where only while open', /"title":"T"/.test(ps.json.label || '') && ps.json.isles === undefined && Array.isArray(is.json.isles) && is.json.isles.every(i => i.open || i.addr === undefined), JSON.stringify([ps.json.label, is.json]));
    check('the island browser: any site may read the open islands, and only them', (await call('/api/isles')).acao === '*' && (await call('/api/partners')).acao !== '*', '');
    const raw = JSON.stringify(is.json);
    { const pl0 = ((await call('/api/admin/printers', { key: KEY })).json.printers || []).find(x => x.id === 'milkbar'), was = !!(pl0 && pl0.live);
      await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'live', on: false } }); const off = ((await call('/api/isles')).json.isles || []).find(i => i.id === 'milkbar');
      await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'live', on: true } }); const on = ((await call('/api/isles')).json.isles || []).find(i => i.id === 'milkbar');
      await call('/api/admin/printers/milkbar', { method: 'POST', key: KEY, body: { action: 'live', on: was } });
      check('an island is open only while the approval page has it online on the map: off, it is closed and its place is hidden', off && off.open === false && off.addr === undefined && on && on.open === true && on.addr === '2 Test St', JSON.stringify([off, on])); }
    check('each island carries its glances (paper, Wi-Fi, radio, queue) and, open, its pop-up; never a key or a desk link', is.json.isles.length && is.json.isles.every(i => typeof i.queue === 'number' && 'paper' in i && 'sig' in i && typeof i.mesh === 'boolean' && (i.open || i.pop === undefined)) && !/"(key|desk|token|allow)"/.test(raw), raw.slice(0, 600)); }
  /* a tape: kept on novel.global to be saved from any phone, under its one name, and refused without a code or a proper name */
  { const up = (q, t = 'audio/wav') => server.fetch(new URL('/api/tapes?' + q, O), { method: 'POST', headers: { origin: O, 'content-type': t }, body: Buffer.alloc(2048, 7) });
    const a = await up('who=K7Q&name=novel-global-tape-carlton-ab12.wav'), aj = a.status === 201 ? await a.json() : {}, g = aj.url ? await server.fetch(new URL(aj.url, O)) : null;
    const no1 = (await up('who=&name=novel-global-tape-x-ab12.wav')).status, no2 = (await up('who=K7Q&name=song.wav')).status, no3 = (await up('who=K7Q&name=novel-global-tape-x-ab12.wav', 'text/html')).status;
    const cd = g ? g.headers.get('content-disposition') : '', len = g ? (await g.arrayBuffer()).byteLength : 0;
    check('a tape is kept for half a moon and saved under its one name; without a code, a proper name or a sound it is refused', a.status === 201 && aj.until - Date.now() > 13 * 864e5 && g && g.status === 200 && /novel-global-tape-carlton-ab12.wav/.test(cd) && len === 2048 && no1 === 400 && no2 === 400 && no3 === 400, JSON.stringify({ s: a.status, cd, len, no1, no2, no3 })); }
  /* a card's pictures: only the approval page puts them up; a picture or nothing, kept in its slot, listed with how fast they turn */
  { const put = (p, b, k) => server.fetch(new URL(p, O), { method: 'PUT', headers: { origin: O, ...(k ? { authorization: `Bearer ${k}` } : {}) }, body: b });
    const no = (await put('/api/admin/cards/wish/0', JPEG_B)).status, bad = (await put('/api/admin/cards/wish/0', Buffer.from('<html>'), KEY)).status, ok = (await put('/api/admin/cards/wish/3', JPEG_B, KEY)).status;
    await call('/api/admin/cards/wish', { method: 'POST', key: KEY, body: { speed: 8 } });
    const l = (await call('/api/cards')).json.cards.wish || {}, pic = l.pics && l.pics[0] ? await call(l.pics[0]) : {};
    const del = (await call('/api/admin/cards/wish/3', { method: 'DELETE', key: KEY })).status, after = ((await call('/api/cards')).json.cards.wish || {}).pics || [];
    check('a card\'s pictures: only the approval page puts them up, only pictures, listed by slot with their speed, and taken down again', (no === 401 || no === 429) && bad === 415 && ok === 200 && /\/api\/cards\/wish\/3\?/.test(l.pics[0]) && l.speed === 8 && pic.status === 200 && del === 200 && after.length === 0, JSON.stringify({ no, bad, ok, l, p: pic.status, del, after })); }
  /* one reader: a cart's code this moon quarter, a W.I.S.H. code, a keypad code */
  { const cc = await call('/api/c?for=weather'), rc = cc.json && cc.json.code ? await call('/api/c/' + cc.json.code.toLowerCase()) : {}, no = await call('/api/c/DA-ZZZZ'), dg = await call('/api/c/123'), junk = await call('/api/c/hello');
    check('one reader: a cart\'s three letters open it; an unknown code and a keypad code typed here say so', /^[A-HJKMNP-TV-Z]{3}$/.test(cc.json.code) && rc.status === 200 && rc.json.kind === 'cart' && rc.json.go === '/x#weather' && no.status === 404 && dg.status === 404 && /island/.test(dg.json.error) && junk.status === 404,
      JSON.stringify([cc.json, rc.json, no.status, dg.json, junk.status])); }
  /* a card's FEEDBACK: kept, seen only on the approval page, removable there; a card's KEEP: under a 26-letter key, only names it knows, a JPEG
     or the card's own json, read back only with the key */
  { const n1 = await call('/api/notes', { method: 'POST', ip: '10.8.0.1', body: { card: 'conifers', t: '  Add a seat layer  ' } }), n2 = await call('/api/notes', { method: 'POST', ip: '10.8.0.1', body: { card: 'Bad Card!', t: 'x' } }), n3 = await call('/api/notes', { method: 'POST', ip: '10.8.0.1', body: { card: 'conifers', t: '   ' } });
    const nOpen = await call('/api/admin/notes'), nl = await call('/api/admin/notes', { key: KEY }), one = (nl.json && nl.json.notes || []).find(x => x.t === 'Add a seat layer');
    const nd = one ? await call('/api/admin/notes/' + one.id, { method: 'DELETE', key: KEY }) : null, nl2 = await call('/api/admin/notes', { key: KEY });
    check('a card\'s FEEDBACK is kept for the approval page only, trimmed, and removed there', n1.status === 201 && n2.status === 400 && n3.status === 400 && (nOpen.status === 401 || nOpen.status === 429) && !!one && one.card === 'conifers' && nd.status === 200 && !(nl2.json.notes || []).some(x => x.id === one.id), JSON.stringify({ n1: n1.status, n2: n2.status, n3: n3.status, o: nOpen.status, one })); }
  { const K = 'abcdefghijklmnopqrstuvwxyz', doc = { v: 2, records: [{ id: 'r1', l: 'Cupressus dupreziana', no: '962568' }], feat: [] };
    const k1 = await call('/api/keep/' + K + '/conifers.json', { method: 'PUT', raw: JSON.stringify(doc) }), k2 = await call('/api/keep/' + K + '/conifers.json'), k3 = await call('/api/keep/' + K + '/p-abc123.jpg', { method: 'PUT', raw: JPEG_B }), k4 = await call('/api/keep/' + K + '/p-abc123.jpg');
    const kBadKey = await call('/api/keep/short/conifers.json'), kBadName = await call('/api/keep/' + K + '/other.txt', { method: 'PUT', raw: 'x' }), kNotJpeg = await call('/api/keep/' + K + '/p-abc124.jpg', { method: 'PUT', raw: 'not a jpeg' }), kNotDoc = await call('/api/keep/' + K + '/conifers.json', { method: 'PUT', raw: '{"a":1}' });
    const kList = await call('/api/keep/' + K), kOther = await call('/api/keep/zyxwvutsrqponmlkjihgfedcba/conifers.json');
    check('KEEP: a card\'s data and photographs kept under its own key, only known names, a JPEG or its json, read back with the key and never with another', k1.status === 200 && k2.status === 200 && k2.json.records[0].no === '962568' && k3.status === 200 && k4.status === 200 && kBadKey.status === 404 && kBadName.status === 404 && kNotJpeg.status === 400 && kNotDoc.status === 400 && kList.json.files.length === 2 && kOther.status === 404,
      JSON.stringify({ k1: k1.status, k2: k2.status, k3: k3.status, k4: k4.status, kBadKey: kBadKey.status, kBadName: kBadName.status, kNotJpeg: kNotJpeg.status, kNotDoc: kNotDoc.status, kList: kList.json, kOther: kOther.status })); }
  /* the farm's records: under its own key, each thing by its own id, the later edit winning, a photograph beside them */
  { const K = 'farmtestfarmtestfarmtestfa', put = (d, ip) => call('/api/keep/' + K + '/farm.json', { method: 'PUT', ip, raw: JSON.stringify({ v: 1, set: {}, o: {}, e: {}, ...d }) });
    const a = await put({ o: { B10: { id: 'B10', k: 'pad', nm: 'River', ed: 10 } }, e: { r1: { id: 'r1', k: 'dead', n: 2, t: 5, ed: 5 } } }, '10.8.0.1'), b = await put({ o: { B10: { id: 'B10', k: 'pad', nm: 'Flat', ed: 7 } }, e: { r2: { id: 'r2', k: 'dead', n: 1, t: 6, ed: 6 }, bad: { id: 'other', ed: 1 }, worse: 5 } }, '10.8.0.2');
    const g = await call('/api/keep/' + K + '/farm.json'), no = await call('/api/keep/' + K + '/farm.json', { method: 'PUT', raw: '{"records":[]}' }), ph = await call('/api/keep/' + K + '/f-abc123.jpg', { method: 'PUT', raw: JPEG_B }), ot = await call('/api/keep/zyxwvutsrqponmlkjihgfedcba/farm.json');
    check('the farm: two phones kept as one under its key, the later name standing, what is not a record left out, nothing without the key', a.status === 200 && b.status === 200 && g.json.o.B10.nm === 'River' && Object.keys(g.json.e).sort().join() === 'r1,r2' && no.status === 400 && ph.status === 200 && ot.status === 404, JSON.stringify({ a: a.status, b: b.status, g: g.json, no: no.status, ph: ph.status, ot: ot.status })); }
  /* the farm everyone sees: names, shapes and places from the one key the approval page chose; nothing else ever leaves it */
  { const K = 'openfarmopenfarmopenfarmop', K2 = 'elsefarmelsefarmelsefarmel', keep = (k, d, ip) => call('/api/keep/' + k + '/farm.json', { method: 'PUT', ip, raw: JSON.stringify({ v: 1, set: {}, o: {}, e: {}, ...d }) }), adm = body => call('/api/admin/farm', { method: 'POST', key: KEY, body }), open = async () => (await call('/api/farm')).json;
    const doc = { set: { nm: 'FARM', gc: { GRASS: '#4A7A3C', BAD: 'url(HIDDENURL)' }, ed: 9 }, o: { B10: { id: 'B10', k: 'pad', c: 'B10', nm: 'Flat', gr: 'GRASS,THISTLES', ed: 9, by: 'zzzz', was: [{ nm: 'HIDDENOLD' }] }, g: { id: 'g', k: 'gate', nm: 'Top', at: [1, 2], open: 1, facts: { a: 'HIDDENFACT' }, note: 'HIDDENNOTE', ed: 9 }, m1: { id: 'm1', k: 'mob', nm: 'HIDDENMOB', br: 'HIDDENBREED', next: ['HIDDENNEXT'], ed: 9 }, w1: { id: 'w1', k: 'who', nm: 'HIDDENNAME', ed: 9 }, 'slip-k7m2q': { id: 'slip-k7m2q', k: 'slip', t: 5, who: 'HIDDENWHO', L: ['HIDDENJOB'], ed: 9 }, T1: { id: 'T1', k: 'trough', x: 1, ed: 9 }, r1: { id: 'r1', k: 'run', w: 'BALE LINE', p: [1, 1, 5, 5], ed: 9 }, y9: { id: 'y9', k: 'yard', w: 'LOADING BAY', at: [3, 4], pad: 'B10', ed: 9 }, z1: { id: 'z1', k: 'place', c: 'Z1', nm: 'Willow bend', at: [7, 8], pad: 'B10', t: 5, note: 'HIDDENNOTE', ph: [{ id: 'HIDDENPIC' }], ed: 9 } }, e: { e1: { id: 'e1', k: 'treat', prod: 'HIDDENDRUG', ed: 9, t: 9 }, e2: { id: 'e2', k: 'note', thing: 'z1', at: [7, 8], pad: 'B10', note: 'HIDDENWORDS', ph: [{ id: 'HIDDENPIC' }], ed: 9, t: 9 } } };
    const n0 = await open(), k0 = await keep(K, doc, '10.8.1.1'), n1 = await open(), no = await call('/api/admin/farm', { method: 'POST', body: { key: K } }), set = await adm({ key: K }), n2 = await open(), v = await keep(K2, { o: { B10: { id: 'B10', k: 'pad', nm: 'Else', ed: 99 } } }, '10.8.1.2'), n3 = await open(), put = await call('/api/farm', { method: 'PUT', raw: '{}' });
    const e1 = await server.fetch(new URL('/api/farm', O)), tag = e1.headers.get('etag'), e2 = await server.fetch(new URL('/api/farm', O), { headers: { 'if-none-match': tag } }); await adm({ hide: 'B10', on: 1 }); const n4 = await open(); await adm({ hide: 'B10' }); await keep(K, { o: { B10: { ...doc.o.B10, nm: 'Newer', ed: 20 } } }, '10.8.1.1'); const n5 = await open(); await adm({ key: '' }); const n6 = await open();
    check('THE FARM, OPEN: empty until the approval page chooses the key; then names, shapes and places for everyone and nothing private; another key changes nothing, nobody writes to it, one thing can be hidden and put back, and it can be switched off', !Object.keys(n0.o).length && k0.status === 200 && !Object.keys(n1.o).length && [401, 429].includes(no.status) && set.status === 200 && n2.nm === 'FARM' && n2.o.B10.nm === 'Flat' && n2.o.B10.gr === 'GRASS,THISTLES' && JSON.stringify(n2.gc) === '{"GRASS":"#4A7A3C"}' && n2.o.g.at[1] === 2 && !n2.o['slip-k7m2q'] && n2.o.T1.x === 1 && n2.o.r1.w === 'BALE LINE' && n2.o.y9.w === 'LOADING BAY' && n2.o.y9.pad === 'B10' && n2.o.z1.nm === 'Willow bend' && !n2.o.z1.t && !n2.o.z1.ph && !n2.e && !/HIDDEN|zzzz|"open"/.test(JSON.stringify(n2)) && v.status === 200 && n3.o.B10.nm === 'Flat' && put.status === 405 && e2.status === 304 && !n4.o.B10 && n5.o.B10.nm === 'Newer' && !Object.keys(n6.o).length,
      JSON.stringify({ n0, n1, no: no.status, set: set.status, n2, v: v.status, put: put.status, e2: e2.status, n4: Object.keys(n4.o), n5: n5.o.B10, n6 })); }
  /* the animals too, when asked; in with the approval page's key; and every change taken back or put on again, whoever made it */
  { const K = 'changefarmchangefarmchange', T = Date.now(), put = (d, ip = '10.8.3.1') => call('/api/keep/' + K + '/farm.json', { method: 'PUT', ip, raw: JSON.stringify({ v: 1, set: {}, o: {}, e: {}, ...d }) }), adm = body => call('/api/admin/farm', { method: 'POST', key: KEY, body }), open = async () => (await call('/api/farm')).json, kept = async () => (await call('/api/keep/' + K + '/farm.json', { ip: '10.8.3.1' })).json, chg = async () => (await call('/api/admin/changes/farm', { key: KEY })).json.L, back = (n, un) => call('/api/admin/changes/farm', { method: 'POST', key: KEY, body: { n, un } });
    const mob = { id: 'm1', k: 'mob', kind: 'sheep', cls: 'EWES', nm: 'Top ewes', ed: T - 9e6, by: 'aaaa' }, st = { id: 's1', k: 'start', mob: 'm1', n: 25, pad: 'B10', t: T - 9e6, ed: T - 9e6, by: 'aaaa' }, tr = { id: 't1', k: 'treat', mob: 'm1', prod: 'HIDDENDRUG', t: T - 8e6, ed: T - 8e6, by: 'aaaa' }, B = { id: 'B10', k: 'pad', c: 'B10', nm: 'Flat', ed: T - 9e6, by: 'aaaa' };
    const e0 = (await adm({ enter: 1 })).json.key; await put({ o: { m1: mob, B10: B }, e: { s1: st, t1: tr } }); await adm({ key: K }); const o1 = await open(), e1 = (await adm({ enter: 1 })).json.key, no = await call('/api/admin/farm', { method: 'POST', key: 'wrong', body: { enter: 1 }, ip: '10.8.3.9' }), no2 = await call('/api/admin/changes/farm', { ip: '10.8.3.8' }); await adm({ an: 1 }); const o2 = await open();
    await put({ o: { B10: { ...B, nm: 'Stream flat', u: 'crop', ed: T - 5000, by: 'bbbb' } }, e: { s1: { ...st, x: 1, ed: T - 4000 } } }, '10.8.3.2'); await put({ o: { B10: { ...B, nm: 'Stream flat', u: 'crop', gr: 'THISTLES', ed: T - 3000, by: 'cccc' } } }, '10.8.3.3');
    const L = await chg(), nm = L.find(c => c.id === 'B10' && c.by === 'bbbb'), rm = L.find(c => c.id === 's1' && c.F && c.F.x), nw = L.find(c => c.id === 'm1'), n0 = (await open()).m.length; await back(nm.n, true); await back(rm.n, true); const k1 = await kept(), L1 = await chg(), o3 = await open(); await back(nm.n, false); await back(nw.n, true); const k2 = await kept(); await back(nw.n, false); const k3 = await kept(); await adm({ key: '' });
    check('the approval page\'s key opens the farm itself; animals are for everyone only when asked, by how many and where and never what was done to them; any change by anyone is taken back or put on again and what others changed since stays', !e0 && !o1.m && e1 === K && no.status === 401 && no2.status === 401 && o2.m.length === 1 && o2.m[0].n === 25 && o2.m[0].pad === 'B10' && o2.m[0].nm === 'Top ewes' && !/HIDDEN|aaaa/.test(JSON.stringify(o2)) && nm.F.nm.join() === 'Flat,Stream flat' && nm.by === 'bbbb' && n0 === 0 && k1.o.B10.nm === 'Flat' && !k1.o.B10.u && k1.o.B10.gr === 'THISTLES' && !k1.e.s1.x && o3.m[0].n === 25 && o3.o.B10.nm === 'Flat' && L1.find(c => c.n === nm.n).un === 1 && k2.o.B10.nm === 'Stream flat' && k2.o.m1.x === 1 && !k3.o.m1.x && k3.o.m1.nm === 'Top ewes',
      JSON.stringify({ e0, e1, no: no.status, no2: no2.status, m1: o1.m, m2: o2.m, L, k1: [k1.o.B10, k1.e.s1], k2: k2.o.m1, k3: k3.o.m1 })); }
  { const A = { me: 'adaa', key: 'adaaadaaadaaadaaadaaadaa' }, Z = { me: 'zdzz', key: 'zdzzzdzzzdzzzdzzzdzzzdzz' }, T = Date.now(), put = (w, d, o = {}) => call('/api/pinetum', { method: 'PUT', ip: '10.8.4.' + w.me.charCodeAt(0), ...o, raw: JSON.stringify({ ...w, records: [], ...d }) }), all = async () => (await call('/api/pinetum')).json, tree = async () => (await all()).records.find(r => r.id === 'chgtree'), chg = async () => (await call('/api/admin/changes/pinetum', { key: KEY })).json.L.filter(c => c.id === 'chgtree'), back = (n, un) => call('/api/admin/changes/pinetum', { method: 'POST', key: KEY, body: { n, un } });
    const r = { id: 'chgtree', l: 'Pinus nigra', lat: -39.8784, lon: 175.9652, at: T - 9e6, ed: T - 9e6, by: 'adaa', no: '7' }; await put(A, { records: [r] }); await put(Z, { records: [{ ...r, l: 'Pinus radiata', ed: T - 4000 }] }); const t1 = await tree(); await put(Z, { gone: { chgtree: T - 2000 } }); const t2 = await tree(); await put(Z, { gone: { chgtree: T - 1000 } }, { key: KEY }); const t3 = await tree(), L = await chg(), rm = L.find(c => c.rm), nm = L.find(c => c.F && c.F.l);
    await back(rm.n, true); const t4 = await tree(); await back(nm.n, true); const t5 = await tree(); await back(nm.n, false); const t6 = await tree(), j = await all(); await back(rm.n, false); const t7 = await tree(), wr = await put(Z, {}, { key: 'wrong' });
    check('the pinetum: a tree someone else put there is taken away only with the approval page\'s key; its going, and its name, are taken back and put on again, for every phone', t1.l === 'Pinus radiata' && !!t2 && !t3 && !!rm && rm.adm === 1 && t4.l === 'Pinus radiata' && t4.no === '7' && t5.l === 'Pinus nigra' && t6.l === 'Pinus radiata' && !j.gone.chgtree && !!j.back.chgtree && !t7 && [200, 429].includes(wr.status), JSON.stringify({ t1, t2: !!t2, t3: !!t3, L, t4, t5: t5 && t5.l, t6: t6 && t6.l, t7: !!t7, wr: wr.status })); }
  /* one change taken back leaves every other one: a newer number, someone else's photograph, all that was added to a tree since; ninety at once are one line; animals in a hidden paddock are hidden with it */
  /* the editing password: opens the farm's and the pinetum's changes and nothing else, however it is typed; empty, it opens nothing */
  { const W = { h: 'The pinetum', l: 'A map', a: 'Scan', b: 'Tap', c: 'Walk', d: 'Help', f: 'Free' }, put = (body, key) => call('/api/pinetum/sign', { method: 'PUT', key, ip: '10.8.6.9', body }), set = v => call('/api/admin/settings', { method: 'POST', key: KEY, body: { editPass: v } });
    const first = (await call('/api/pinetum/sign')).json; await set('Kōwhai'); const no = [(await put(W)).status, (await put(W, 'nope')).status, (await put({ ...W, h: '' }, 'kowhai')).status], yes = await put({ ...W, l: 'x'.repeat(400), z: 'no' }, 'kowhai'), now = (await call('/api/pinetum/sign')).json, pub = JSON.stringify((await call('/api/settings')).json).includes('The pinetum'); await set('');
    check('THE SIGN: its words are open to read, changed with the password alone, each cut to its length; nothing else is kept', JSON.stringify(first) === '{}' && no.join() === '403,403,400' && yes.status === 200 && now.h === W.h && now.l.length === 130 && !('z' in now) && !('d' in now) && !pub, JSON.stringify([first, no, yes.status, now, pub])); }
  { const K = 'passfarmpassfarmpassfarmpa', PW = 'Kōwhai', g = (p, key, o = {}) => call(p, { key, ip: '10.8.6.1', ...o }), set = v => call('/api/admin/settings', { method: 'POST', key: KEY, body: { editPass: v } }), ent = key => g('/api/admin/farm', key, { method: 'POST', body: { enter: 1 } }), was = (await call('/api/admin/farm', { method: 'POST', key: KEY, body: { enter: 1 } })).json.key;
    await call('/api/keep/' + K + '/farm.json', { method: 'PUT', ip: '10.8.6.2', raw: JSON.stringify({ v: 1, set: {}, o: { w1: { id: 'w1', k: 'who', nm: 'ANN', ed: Date.now(), by: 'aaaa' } }, e: {} }) }); const n0 = (await ent('kowhai')).status; await set(PW); await call('/api/admin/farm', { method: 'POST', key: KEY, body: { key: K } });
    const a = await ent('kowhai'), b = await ent('  KOWHAI'), full = await ent(KEY), ch = [(await g('/api/admin/changes/farm', 'kowhai')).status, (await g('/api/admin/changes/pinetum', 'kowhai')).status], no = [await g('/api/admin/farm', 'kowhai', { method: 'POST', body: { an: 1 } }), await g('/api/admin/farm', 'kowhai', { method: 'POST', body: { key: '' } }), await g('/api/admin/farm', 'kowhai'), await g('/api/admin/settings', 'kowhai'), await g('/api/admin/pinetum', 'kowhai')].map(r => r.status), pub = JSON.stringify((await call('/api/settings')).json).includes('owhai');
    const pp = async key => (await call('/api/pinetum', { method: 'PUT', key, ip: '10.8.6.3', raw: JSON.stringify({ me: 'paaa', key: 'paaapaaapaaapaaapaaapaaa', records: [] }) })).edit, x = [await pp('kowhai'), await pp('nope'), await pp()]; await set(''); const off = (await ent('kowhai')).status; await call('/api/admin/farm', { method: 'POST', key: KEY, body: { key: was || '' } });
    check('EDITING PASSWORD: opens the farm and both lists of changes in any case and without its accent, and no switch, list or setting of the approval page; never in what visitors are sent; a wrong one is told so; emptied, it opens nothing', n0 === 401 && /^zzlent/.test(a.json.key) && !a.json.full && b.json.key === a.json.key && full.json.key === K && full.json.full === 1 && ch.join() === '200,200' && no.join() === '403,403,401,401,401' && !pub && x[0] === '1' && x[1] === '0' && !x[2] && off === 401, JSON.stringify([n0, a.json, b.json, full.json, ch, no, pub, x, off])); }
  /* the key it lends: the farm and nothing beside it, until the password is changed; many wrong ones say wait, and stop neither another place nor the approval page */
  { const K = 'lentfarmlentfarmlentfarmle', set = v => call('/api/admin/settings', { method: 'POST', key: KEY, body: { editPass: v } }), ent = (key, ip, has) => call('/api/admin/farm', { method: 'POST', key, ip, body: { enter: 1, has } }), at = (k, o = {}) => call('/api/keep/' + k, { ip: '10.8.7.2', ...o }), doc = o => JSON.stringify({ v: 1, set: {}, o, e: {} }), T = Date.now(), who = (id, nm) => ({ [id]: { id, k: 'who', nm, ed: T, by: 'aaaa' } }), was = (await call('/api/admin/farm', { method: 'POST', key: KEY, body: { enter: 1 } })).json.key;
    await at(K + '/farm.json', { method: 'PUT', raw: doc(who('w1', 'ANN')) }); await call('/api/admin/farm', { method: 'POST', key: KEY, body: { key: K } }); await set('first one'); const L = (await ent('first one', '10.8.7.1')).json.key, own = (await ent('first one', '10.8.7.1', K)).json.key;
    const g = await at(L + '/farm.json'), p = await at(L + '/farm.json', { method: 'PUT', raw: doc(who('w2', 'BOB')) }), real = Object.keys((await at(K + '/farm.json')).json.o).sort().join(), beside = [await at(L), await at(L + '/conifers.json'), await at(L + '/notes.csv')].map(r => r.status).join();
    await set('second one'); const end = [await at(L + '/farm.json'), await at(L + '/farm.json', { method: 'PUT', raw: doc(who('w3', 'CAT')) })].map(r => r.status).join(), kept = Object.keys((await at(K + '/farm.json')).json.o).sort().join(), L2 = (await ent('second one', '10.8.7.1')).json.key;
    const wrong = []; for (let i = 0; i < 16; i++) wrong.push((await ent('wrong' + i, '10.8.7.9')).status); const shut = [(await ent('second one', '10.8.7.9')).status, (await call('/api/admin/changes/farm', { key: 'second one', ip: '10.8.7.9' })).status, (await call('/api/admin/settings', { key: KEY, ip: '10.8.7.9' })).status, (await ent('second one', '10.8.7.8')).status], pin = (await call('/api/pinetum', { method: 'PUT', key: 'second one', ip: '10.8.7.9', raw: JSON.stringify({ me: 'paab', key: 'paabpaabpaabpaabpaabpaab', records: [] }) })).edit; await set(''); await call('/api/admin/farm', { method: 'POST', key: KEY, body: { key: was || '' } });
    check('EDITING PASSWORD, the farm: opens it with a key that is not its own and gives nothing beside the farm; the password changed, that key neither reads nor writes; too many wrong ones say wait, not wrong, and only there', L !== K && own === K && g.status === 200 && p.status === 200 && real === 'w1,w2' && beside === '404,404,404' && end === '403,403' && kept === 'w1,w2' && L2 !== L && wrong[0] === 401 && wrong[15] === 429 && shut.join() === '429,429,200,200' && pin === '-1', JSON.stringify([L, own, g.status, p.status, real, beside, end, kept, wrong.join(), shut, pin])); }
  /* a group split off is one change with the split: taken back by either line, no animal is lost, whatever came after */
  { const K = 'pairfarmpairfarmpairfarmpa', T = Date.now(), was = (await call('/api/admin/farm', { method: 'POST', key: KEY, body: { enter: 1 } })).json.key, put = d => call('/api/keep/' + K + '/farm.json', { method: 'PUT', ip: '10.8.8.1', raw: JSON.stringify({ v: 1, set: {}, o: {}, e: {}, ...d }) }), mob = id => ({ id, k: 'mob', kind: 'sheep', cls: 'EWES', nm: id, ed: T, by: 'aaaa' }), sum = async () => { const M = Object.values(FARM.fold((await call('/api/keep/' + K + '/farm.json', { ip: '10.8.8.1' })).json, Date.now()).M).filter(q => q.n > 0); return M.map(q => q.m.id + q.n + '@' + q.pad).sort().join(' '); }, L = async () => (await call('/api/admin/changes/farm', { key: KEY })).json.L, back = (c, un) => call('/api/admin/changes/farm', { method: 'POST', key: KEY, body: { n: c.n, un } });
    await put({ o: { ma: mob('ma'), mb: mob('mb') }, e: { s1: { id: 's1', k: 'start', mob: 'ma', n: 310, pad: 'B10', t: T - 9e6, ed: T }, s2: { id: 's2', k: 'start', mob: 'mb', n: 50, pad: 'B6', t: T - 9e6, ed: T } } }); await call('/api/admin/farm', { method: 'POST', key: KEY, body: { key: K } });
    await put({ o: { mc: mob('mc') }, e: { p1: { id: 'p1', k: 'split', mob: 'ma', mob2: 'mc', n: 100, to: 'B7', pad: 'B10', t: T - 5e6, ed: T, by: 'aaaa' } } }); const a = await sum(), l0 = await L(), byMob = l0.find(c => c.id === 'mc'), byEv = l0.find(c => c.id === 'p1'); await back(byMob, true); const b = await sum(), both = (await L()).filter(c => c.un).length; await back(byEv, false); const c = await sum(), none = (await L()).filter(x => x.un).length;
    await put({ e: { j1: { id: 'j1', k: 'join', mob: 'mb', mob2: 'mc', pad: 'B6', t: T - 4e6, ed: T, by: 'aaaa' } } }); await back(byEv, true); const d = await sum(); await call('/api/admin/farm', { method: 'POST', key: KEY, body: { key: was || '' } });
    check('CHANGES: a split and the group it made are taken back and put on again as one, from either line; another group joined to it since keeps its animals and its paddock', a === 'ma210@B10 mb50@B6 mc100@B7' && b === 'ma310@B10 mb50@B6' && both === 2 && c === a && none === 0 && d === 'ma310@B10 mb50@B6', JSON.stringify([a, b, both, c, none, d])); }
  { const K = 'undofarmundofarmundofarmun', T = Date.now(), put = d => call('/api/keep/' + K + '/farm.json', { method: 'PUT', ip: '10.8.5.1', raw: JSON.stringify({ v: 1, set: {}, o: {}, e: {}, ...d }) }), adm = body => call('/api/admin/farm', { method: 'POST', key: KEY, body }), kept = async () => (await call('/api/keep/' + K + '/farm.json', { ip: '10.8.5.1' })).json, chg = async (id, p = 'farm') => (await call('/api/admin/changes/' + p, { key: KEY })).json.L.filter(c => id == null || c.id === id).reverse(), back = async (c, un, p = 'farm') => (await call('/api/admin/changes/' + p, { method: 'POST', key: KEY, body: { n: c.n, un } })).json;
    const st = { id: 's1', k: 'start', mob: 'm1', n: 40, pad: 'B10', t: T - 9e6, ed: T - 9000, by: 'aaaa' }, t = { id: 't1', k: 'trough', nm: 'A', at: [5, 5], ed: T - 9000, by: 'aaaa' }; await put({ o: { m1: { id: 'm1', k: 'mob', kind: 'sheep', cls: 'EWES', ed: T - 9000, by: 'aaaa' }, t1: t }, e: { s1: st } }); await adm({ key: K });
    await put({ e: { s1: { ...st, n: 400, by: 'bbbb', ed: T - 8000 } }, o: { t1: { ...t, ph: [{ id: 'pp1' }], by: 'bbbb', ed: T - 8000 } } }); await put({ e: { s1: { ...st, n: 44, by: 'cccc', ed: T - 7000 } }, o: { t1: { ...t, ph: [{ id: 'pp1' }, { id: 'pp2' }], by: 'cccc', ed: T - 7000 } } });
    const N = await chg('s1'), P = await chg('t1'), n = async () => (await kept()).e.s1.n, ph = async () => ((await kept()).o.t1.ph || []).map(p => p.id).join('+'), r = [], q = [], k0 = await back(N.at(-2), true); r.push(await n()); await back(N.at(-1), true); r.push(await n()); await back(N.at(-1), false); r.push(await n()); await back(N.at(-2), false); r.push(await n()); await back(N.at(-1), true); r.push(await n());
    await back(P.at(-2), true); q.push(await ph()); await back(P.at(-2), false); q.push(await ph()); await back(P.at(-1), true); q.push(await ph()); const l0 = (await chg()).length, o = {}; for (let i = 0; i < 90; i++) o['b' + i] = { id: 'b' + i, k: 'tree', nm: 'x', at: [i, 1], ed: T, by: 'dddd' }; await put({ o }); const l1 = await chg(), M = l1.at(-1), on = async () => Object.values((await kept()).o).filter(v => v.k === 'tree' && !v.x).length, m = [await on()]; await back(M, true); m.push(await on()); await back(M, false); m.push(await on());
    await adm({ an: 1 }); const h = [(await call('/api/farm')).json.m.length]; await adm({ hide: 'B10', on: 1 }); h.push((await call('/api/farm')).json.m.length); await adm({ key: '' });
    const W = c => ({ me: c.repeat(4), key: c.repeat(24) }), pin = (w, d) => call('/api/pinetum', { method: 'PUT', ip: '10.8.6.' + w.me.charCodeAt(0), raw: JSON.stringify({ ...w, records: [], ...d }) }), tree = async () => (await call('/api/pinetum')).json.records.find(x => x.id === 'undotree'), t0 = { id: 'undotree', l: 'Pinus nigra', lat: -39.8784, lon: 175.9652, at: T - 9e6, ed: T - 9000, by: 'gggg' }, x1 = { id: 'undoph1', by: 'hhhh', at: T }, x2 = { id: 'undoph2', by: 'jjjj', at: T };
    await pin(W('g'), { records: [t0] }); await pin(W('h'), { records: [{ ...t0, ph: [x1], ed: T - 8000 }] }); await pin(W('j'), { records: [{ ...t0, l: 'Pinus radiata', ph: [x1, x2], ed: T - 7000 }] }); const L = await chg('undotree', 'pinetum'), ids = x => (x && x.ph || []).map(p => p.id).sort().join('+'), z = [ids(await tree())]; await back(L[1], true, 'pinetum'); z.push(ids(await tree())); await back(L[1], false, 'pinetum'); z.push(ids(await tree())); await back(L[0], true, 'pinetum'); z.push(!!await tree()); await back(L[0], false, 'pinetum'); const e = await tree(); z.push(ids(e), e && e.l);
    check('one change taken back leaves the rest: a newer number, another person\'s photograph, and all that was done to a tree before its adding was taken back; ninety added at once are one line; animals in a hidden paddock are hidden', k0.kept === 1 && r.join() === '44,40,44,44,400' && q.join() === 'pp2,pp1+pp2,pp1' && l1.length === l0 + 1 && M.many === 90 && m.join() === '90,0,90' && h.join() === '1,0' && z.join() === 'undoph1+undoph2,undoph2,undoph1+undoph2,false,undoph1+undoph2,Pinus radiata', JSON.stringify({ k0, r, q, many: M.many, m, h, z })); }
  /* five phones on one KEY: each keep is laid over what is kept, the later edit of a tree winning, a delete carried to the rest */
  { const K = 'grouptestgrouptestgrouptes', put = (d, ip) => call('/api/keep/' + K + '/conifers.json', { method: 'PUT', ip, raw: JSON.stringify({ v: 2, ...d }) });
    const a = await put({ records: [{ id: 'a1', l: 'Pinus pinea', ed: 10 }, { id: 'x1', l: 'Abies alba', ed: 10 }], found: { 'Pinus pinea': 5 } }, '10.9.0.1');
    const b = await put({ records: [{ id: 'b1', l: 'Sequoia sempervirens', ed: 20 }, { id: 'a1', l: 'Pinus pineaa', ed: 5 }], feat: [{ id: 'f1', k: 'track', g: [[0, 0]], ed: 3 }] }, '10.9.0.2');
    const c = await put({ records: [], gone: { x1: 30 } }, '10.9.0.3'), dr = await server.fetch(new URL('/api/keep/' + K + '/conifers.json', O)), d = { json: await dr.json() }, e = await server.fetch(new URL('/api/keep/' + K + '/conifers.json', O), { headers: { 'if-none-match': dr.headers.get('etag') || 'none' } });
    const ids = j => (j.records || []).map(r => r.id).sort().join();
    const st = await call('/api/settings');
    check('KEEP with five phones: each phone\'s trees joined, the later edit kept, a delete carried to every phone, the whole sent back; unchanged reads answer 304; CONIFER PRINT is off until admin turns it on',
      ids(a.json) === 'a1,x1' && ids(b.json) === 'a1,b1,x1' && b.json.records.find(r => r.id === 'a1').l === 'Pinus pinea' && b.json.feat.length === 1 && b.json.found['Pinus pinea'] === 5 && ids(c.json) === 'a1,b1' && ids(d.json) === 'a1,b1' && e.status === 304 && st.json.coniferPrint === false,
      JSON.stringify({ a: ids(a.json), b: ids(b.json), c: ids(c.json), e: e.status, cp: st.json.coniferPrint })); }
  /* slips: nothing while off; on, the day's lines and only approved looks, and who can print now. A farm's slip is taken from the farm's own key
     alone and shows in no list anywhere; its bytes go when it is printed, or in six hours */
  { const FK = 'slipfarmslipfarmslipfarmsl', day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), set = body => call('/api/admin/settings', { method: 'POST', key: KEY, body }), INK = [0x1D, 0x76, 0x30, 0, 2, 0, 1, 0, 0xA7, 0x5C], esc = n => SLIP([...INK.slice(0, 6), 1, 0, 0xA7, n]).toString('base64'), post = (body, o = {}) => call('/api/slips', { method: 'POST', body: { dest: 'slip-press', escpos: esc(0x5C), ...body }, ip: '10.9.7.' + (++GAPN % 250), ...o });
    const was = (await call('/api/admin/export', { key: KEY })).json.settings || {}, off = [await call('/api/slips'), await post({ page: 'pinetum' }), await call('/api/admin/slips'), await call('/api/admin/slips', { key: KEY })];
    await call('/api/keep/' + FK + '/farm.json', { method: 'PUT', ip: '10.9.7.251', raw: JSON.stringify({ v: 1, set: {}, o: {}, e: {} }) });
    await set({ coniferPrint: true, freePrint: true, pinetumDays: `${day(0)} 14:30 Seed walk\n${day(40)} Far off\nnot a line`, looks: JSON.stringify({ 'Pinus radiata': { verb: 'COUNT', part: 'NEEDLES', pick: ['2', '3', '5'], is: '3', ok: true }, 'Pinus nigra': { verb: 'COUNT', is: '2', ok: false }, 'Taxus baccata': { verb: 'ROLL', ok: true, hand: true } }) });
    const pk = await call('/api/pair', { method: 'POST', ip: '192.0.2.77', body: { name: 'Slip Press', paper: '80' } }); await call('/api/admin/pair/' + pk.json.code, { method: 'POST', key: KEY, body: { action: 'approve' } }); const pp = (await call('/api/pair/poll', { method: 'POST', body: { device: pk.json.device } })).json, T = pp.token, OK = pp.key;
    await call('/api/admin/printers/slip-press', { method: 'POST', key: KEY, body: { action: 'links', links: ['wish'] } }); await call('/api/printers/slip-press/next', { token: T }); const on = (await call('/api/slips')).json, open = (await call('/api/settings')).json;
    const no = [await post({ page: 'farm' }), await post({ page: 'farm' }, { key: 'nofarmnofarmnofarmnofarmno' }), await post({ page: 'elsewhere' }), await post({ page: 'pinetum', escpos: 'AAAA' }), await post({ page: 'pinetum', dest: 'nowhere' })].map(r => r.status);
    const f = await post({ page: 'farm', once: 'farmonce12345678' }, { key: FK }), f2 = await post({ page: 'farm', once: 'farmonce12345678' }, { key: FK }), p = await post({ page: 'pinetum', escpos: esc(0x11) }), id = f.json.job && f.json.job.id;
    const lists = async () => { const o = {}; for (const [u, a] of [['/api/stories'], ['/api/partners'], ['/api/slips'], ['/api/settings'], ['/api/posts'], ['/api/isles'], ['/api/twin', { token: OK }], ['/api/island', { token: OK }], ['/api/receipts/' + id], ['/api/admin/export', { key: KEY }], ['/api/admin/stories', { key: KEY }], ['/api/admin/stories?status=waiting', { key: KEY }], ['/api/admin/printers', { key: KEY }], ['/api/admin/tests', { key: KEY }], ['/api/admin/makers', { key: KEY }]]) { const r = await call(u, a), t = JSON.stringify(r.json || r.text || ''); if (r.status !== 200 && !u.startsWith('/api/receipts/')) o['none ' + r.status + ' ' + u] = 1; if (t.includes(esc(0x5C)) || (id && t.includes(id)) || t.includes('"FARM"')) o[u] = 1; } return Object.keys(o); };
    const seen = await lists(), nx = [], ink = []; for (let i = 0; i < 6; i++) { const n = await call('/api/printers/slip-press/next', { token: T }); if (!n.json || !n.json.job) break; nx.push(n.json.job); ink.push(n.json.escpos); await call(`/api/printers/slip-press/jobs/${n.json.job}`, { method: 'POST', token: T, body: { status: 'printed' } }); } const seen2 = await lists();
    check('SLIPS: nothing while off, by anyone but the approval page; on, the day\'s lines, approved looks alone and the printer that can take one', off.map(r => r.status).join() === '404,404,401,200' && on.days.length === 1 && /Seed walk/.test(on.days[0]) && Object.keys(on.looks).join() === 'Pinus radiata' && on.to.some(x => x.id === 'slip-press') && !/token|links|net/.test(JSON.stringify(on.to)) && !('looks' in open) && !('pinetumDays' in open), JSON.stringify({ off: off.map(r => r.status), on }));
    check('A FARM\'S SLIP: only with the farm\'s own key; printed once, though sent twice; in no story, list, keeper\'s page or backup before it prints or after', no.join() === '401,401,400,400,400' && f.status === 201 && f2.json.again === true && p.status === 201 && nx.filter(x => x === id).length === 1 && ink.includes(esc(0x5C)) && ink.includes(esc(0x11)) && !seen.length && !seen2.length, JSON.stringify({ no, f: [f.status, f.json], f2: f2.json, p: [p.status, p.json], nx, seen, seen2 }));
    await set({ coniferPrint: false, pinetumDays: '', looks: '', freePrint: was.freePrint === undefined ? false : was.freePrint }); }
  /* two phones on one KEY: an untick reaches the other, each phone's walk is kept, both phones' photographs of one tree are kept (less a deleted one), the newer centre wins */
  { const K = 'synctestsynctestsynctestsy', put = (d, ip) => call('/api/keep/' + K + '/conifers.json', { method: 'PUT', ip, raw: JSON.stringify({ v: 2, ...d }) });
    await put({ records: [{ id: 't1', l: 'Pinus pinea', ed: 10, ph: [{ id: 'pa' }, { id: 'pb' }] }], found: { 'Pinus pinea': 5, 'Abies alba': 5 }, tracks: { aaaa: [[1, 1, 1], [2, 2, 2]] }, site: [-39.878, 175.965], siteAt: 10 }, '10.9.1.1');
    const b = await put({ records: [{ id: 't1', l: 'Pinus pinea', ed: 20, ph: [{ id: 'pc' }, { id: 'pb' }] }], unfound: { 'Abies alba': 9 }, tracks: { bbbb: [[3, 3, 3]] }, gone: { pb: 15 }, site: [-39.879, 175.966], siteAt: 20 }, '10.9.1.2');
    const c = await put({ records: [], found: { 'Abies alba': 30 }, site: [-39.870, 175.960], siteAt: 5 }, '10.9.1.3'), j = b.json, ph = (j.records[0].ph || []).map(p => p.id).sort().join();
    check('KEEP with two phones: an untick reaches the other, each phone\'s walk kept, both phones\' photographs of one tree kept less the deleted one, the newer centre wins, a later tick wins over an untick',
      !j.found['Abies alba'] && j.found['Pinus pinea'] === 5 && j.unfound['Abies alba'] === 9 && j.tracks.aaaa.length === 2 && j.tracks.bbbb.length === 1 && ph === 'pa,pc' && j.site[0] === -39.879 && c.json.found['Abies alba'] === 30 && c.json.site[0] === -39.879,
      JSON.stringify({ f: j.found, u: j.unfound, t: Object.keys(j.tracks || {}), ph, site: j.site, c: c.json.found, cs: c.json.site })); }
  /* the pinetum's own record: every phone's trees joined for everyone, observations of one tree from two phones both kept, approved by default;
     a phone takes away only its own; the approval page marks a tree VERIFIED or HIDDEN (gone for everyone, kept for the page); photographs only as JPEG */
  { const put = (d, ip) => call('/api/pinetum', { method: 'PUT', ip, raw: JSON.stringify(d) });
    await put({ me: 'aaaa', records: [{ id: 'q1', by: 'aaaa', l: 'Pinus pinea', lat: -39.878, lon: 175.965, ed: 10, gx: 5, ob: [{ id: 'o1', c: 'CANDLES', at: 1 }] }, { id: 'q2', by: 'aaaa', l: 'Abies alba', lat: -39.879, lon: 175.966, ed: 10 }, { id: 'q3', by: 'aaaa', l: 'Picea abies', lat: -37.8, lon: 144.9, ed: 10 }] }, '10.9.2.1');
    const b = await put({ me: 'bbbb', records: [{ id: 'q1', by: 'aaaa', l: 'Pinus pinea', lat: -39.878, lon: 175.965, ed: 20, ob: [{ id: 'o2', c: 'POLLEN', at: 2 }] }], gone: { q2: 30 } }, '10.9.2.2');
    const c = await put({ me: 'aaaa', records: [], gone: { q2: 40 } }, '10.9.2.1');
    const v = await call('/api/admin/pinetum', { method: 'POST', key: KEY, body: { id: 'q1', s: 'VERIFIED' } }), bad = await call('/api/admin/pinetum', { method: 'POST', key: KEY, body: { id: 'q1', s: 'MAYBE' } });
    const g1 = await call('/api/pinetum'); await call('/api/admin/pinetum', { method: 'POST', key: KEY, body: { id: 'q1', s: 'HIDDEN' } }); const g2 = await call('/api/pinetum'), ad = await call('/api/admin/pinetum', { key: KEY }), anon = await call('/api/admin/pinetum');
    const cp = await call('/api/admin/pinetum', { method: 'POST', key: KEY, body: { companion: { blocks: [{ id: 'B1', name: 'A' }], items: [{ no: '12', l: 'Pinus pinea', b: 'B1' }] } } }), cg = await call('/api/pinetum/companion.json');
    const pj = await call('/api/pinetum/p-abcd.jpg', { method: 'PUT', raw: 'nope' }), ob = (b.json.records.find(r => r.id === 'q1') || {}).ob || [];
    check('PINETUM: every phone\'s trees joined for everyone, both phones\' observations of a tree kept, only its own phone takes a tree away, a tree met far from the pinetum never kept, VERIFIED shown, HIDDEN gone for everyone but kept for the approval page, the pinetum\'s lists read by all, only JPEG photographs',
      ob.map(o => o.id).sort().join() === 'o1,o2' && b.json.records.some(r => r.id === 'q2') && !b.json.records.some(r => r.id === 'q3') && !c.json.records.some(r => r.id === 'q2') && !('gx' in b.json.records[0]) && v.status === 200 && bad.status === 400 && g1.json.st.q1 === 'VERIFIED' &&
      !g2.json.records.some(r => r.id === 'q1') && ad.json.records.some(r => r.id === 'q1') && ad.json.st.q1 === 'HIDDEN' && [401, 429].includes(anon.status) && cp.status === 200 && cg.json.items[0].l === 'Pinus pinea' && pj.status === 400,
      JSON.stringify({ ob, b: b.json.records.map(r => r.id), c: c.json.records.map(r => r.id), v: v.status, bad: bad.status, st: g1.json.st, g2: g2.json.records.length, anon: anon.status, cp: cp.status, pj: pj.status })); }
  /* the pinetum held safe: a phone's four letters are shown to all, so once it has sent its own word only that word takes its trees away; an edit from the
     future holds nothing; one address cannot fill the record; what is taken away can be put back, for every phone, and the record stood as it was */
  { const put = (d, ip) => call('/api/pinetum', { method: 'PUT', ip, raw: JSON.stringify(d) }), adm = body => call('/api/admin/pinetum', { method: 'POST', key: KEY, body }), T = (id, x = {}) => ({ id, by: 'eeee', l: 'Real ' + id, lat: -39.878, lon: 175.965, ed: 100, ...x });
    const A = 'a'.repeat(26), B = 'b'.repeat(26), of = (r, id) => (r.json.records || []).find(x => x.id === id), far = 9e15;
    const p0 = await put({ me: 'eeee', key: A, records: [T('s1'), T('s2', { ph: [{ id: 'ph1' }] }), T('s3')] }, '10.9.6.1');
    const f1 = await put({ me: 'eeee', key: B, records: [], gone: { s1: far } }, '10.9.6.2'), f2 = await put({ me: 'eeee', records: [], gone: { s1: far } }, '10.9.6.2'), f3 = await put({ me: 'ffff', key: B, records: [T('s1', { by: 'ffff', ed: 200 })], gone: {} }, '10.9.6.2'), f4 = await put({ me: 'ffff', key: B, records: [], gone: { s1: far } }, '10.9.6.2');
    check('PINETUM: a stranger quoting a phone\'s letters, or putting their own on its tree, takes nothing away; the word is never told', !!of(p0, 's1') && [f1, f2, f3, f4].every(r => of(r, 's1')) && of(f3, 's1').by === 'eeee' && !/"pk"/.test(JSON.stringify([f1.json, (await call('/api/pinetum')).json, (await call('/api/admin/pinetum', { key: KEY })).json])), JSON.stringify([f1, f2, f3, f4].map(r => of(r, 's1'))));
    const ft = (id, x) => ({ id, k: 'gate', n: 'Top gate', note: '', by: 'eeee', at: 5, ed: 5, ph: [], g: [[-39.8784, 175.9652]], ...x }), wy = x => ({ id: 'wown', k: 'path', g: [[-39.8784, 175.9652], [-39.879, 175.966]], at: 5, ed: 5, ...x }), fo = r => (r.json.feat || []).map(f => f.id).join(), wo = r => (r.json.ways || []).find(w => w.id === 'wown') || {};
    const t1 = await put({ me: 'eeee', key: A, records: [], ways: [wy({ by: 'eeee' })], feat: [ft('f1'), ft('f2', { k: 'walk', n: 'A walk', g: [[-39.8784, 175.9652], [-39.879, 175.966]] }), ft('f3', { g: [[-37, 175]] }), ft('f4', { k: 'mob' })] }, '10.9.7.1'), t2 = await put({ me: 'ffff', key: B, records: [], gone: { f1: Date.now() }, ways: [wy({ x: 1, ed: 9, by: 'ffff' })] }, '10.9.7.2'), t3 = await put({ me: 'ffff', key: B, records: [], ways: [wy({ k: 'road', ed: 9, by: 'ffff' })] }, '10.9.7.2'), t4 = await call('/api/pinetum'); await new Promise(r => setTimeout(r, 5)); const t5 = await put({ me: 'eeee', key: A, records: [], gone: { f1: Date.now() }, ways: [wy({ x: 1, ed: 20, by: 'eeee' })] }, '10.9.7.1');
    check('PINETUM: a gate and a walk named by one phone are on every phone, nothing drawn elsewhere or of no kind kept; anyone may set a path\'s kind, but only the phone that drew it takes it, or a thing, away', fo(t1) === 'f1,f2' && fo(t2) === 'f1,f2' && !wo(t2).x && wo(t3).k === 'road' && wo(t3).by === 'eeee' && fo(t4) === 'f1,f2' && t4.json.feat[0].n === 'Top gate' && fo(t5) === 'f2' && wo(t5).x === 1, JSON.stringify([t1, t2, t3, t5].map(r => [r.status, fo(r), wo(r)])));
    const v = await put({ me: 'ffff', key: B, records: [T('s3', { l: 'HELD', ed: far })] }, '10.9.6.2'), v2 = await put({ me: 'eeee', key: A, records: [T('s3', { l: 'Mine again', ed: Date.now() + 40 })] }, '10.9.6.1'), v3 = await put({ me: 'ffff', key: B, records: [T('s3', { l: 'Mine again', ed: far })] }, '10.9.6.2');
    check('PINETUM: an edit from the future counts as now, so the next edit wins', of(v, 's3').ed <= Date.now() && of(v2, 's3').l === 'Mine again' && of(v3, 's3').ed <= Date.now(), JSON.stringify([of(v, 's3'), of(v2, 's3'), of(v3, 's3')]));
    const big = 'x'.repeat(39000); let k = 0; for (let n = 0; n < 6; n++) await put({ me: 'gggg', records: Array.from({ length: 50 }, () => T('v' + k++, { by: 'gggg', note: big })) }, '10.9.6.3');
    const full = await call('/api/admin/pinetum', { key: KEY }), ok = await put({ me: 'eeee', key: A, records: [T('s4', { note: 'y'.repeat(20000) })] }, '10.9.6.1');
    check('PINETUM: one address may add only so much in an hour, and everyone else still can', full.json.size < 3e6 && full.json.size > 1e6 && full.json.max === 8 * 1024 * 1024 && ok.status === 200 && !!of(ok, 's4'), JSON.stringify([full.json.size, ok.status]));
    const m0 = (await call('/api/pinetum/snaps')).json.snaps[0].k; await adm({ back: m0 });   /* putting a copy back keeps the record as it stands first */
    const g = await put({ me: 'eeee', key: A, records: [T('s2', { ed: 300, ph: [] })], gone: { s1: Date.now(), ph1: Date.now() } }, '10.9.6.1'), ad = (await call('/api/admin/pinetum', { key: KEY })).json, bk = (ad.before || []).map(x => x.k).pop(), hid = await call('/api/pinetum/before/' + bk + '.json');
    const pub = await adm({ back: bk, before: true }), g2 = await call('/api/pinetum'), again = await put({ me: 'eeee', key: A, records: [], gone: { s1: g.json.gone.s1, ph1: g.json.gone.ph1 } }, '10.9.6.1');
    check('PINETUM: what a phone takes away is kept as it stood, seen only on the approval page; PUT BACK returns the tree and the photograph, and a phone that remembers them gone does not take them again',
      !of(g, 's1') && !(of(g, 's2').ph || []).length && !!bk && hid.status === 404 && pub.status === 200 && pub.json.n >= 2 && of(g2, 's1') && of(g2, 's2').ph.length === 1 && g2.json.back.s1 > 0 && of(again, 's1') && of(again, 's2').ph.length === 1, JSON.stringify({ g: g.json.gone, bk, hid: hid.status, n: pub.json, again: !!of(again, 's1') }));
    const g3 = await put({ me: 'eeee', key: A, records: [], gone: { s4: Date.now() + 1 } }, '10.9.6.1'), wh = await adm({ back: bk, before: true, whole: true }), g4 = await call('/api/pinetum'), nob = await adm({ back: '1999-01', whole: true }), late = await put({ me: 'hhhh', records: [T('s9', { by: 'hhhh' })] }, '10.9.6.4'), wh2 = await adm({ back: bk, before: true, whole: true }), g5 = await call('/api/pinetum'), re = await put({ me: 'hhhh', records: [T('s9', { by: 'hhhh' })] }, '10.9.6.4');
    check('PINETUM: AS IT WAS stands the whole record as the copy has it: a tree met since goes, for the phones holding it too; no such copy, nothing done',
      wh.status === 200 && nob.status === 404 && !!of(late, 's9') && !of(g5, 's9') && !of(re, 's9') && !!of(g5, 's1') && wh2.json.n >= 1, JSON.stringify({ g3: g3.status, wh: wh.json, n4: g4.json.records.length, nob: nob.status, wh2: wh2.json, re: !!of(re, 's9') })); }
  /* the ways (road, tracks, paths) shared and shaped by anyone: the later edit wins, both histories kept, a way outside the pinetum or too big refused;
     a tree's history from two phones joined; a copy of the record kept each month and on asking, read by all, never changed */
  { const put = (d, ip) => call('/api/pinetum', { method: 'PUT', ip, raw: JSON.stringify(d) }), g = [[-39.8790, 175.9650], [-39.8795, 175.9660]];
    await put({ me: 'aaaa', records: [{ id: 'h1', by: 'aaaa', l: 'Abies alba', lat: -39.878, lon: 175.965, ed: 50, hx: [{ at: 40, by: 'aaaa', f: { l: 'Abies' } }] }], ways: [{ id: 'lpx1', k: 'track', g, ed: 10, by: 'aaaa', hx: [{ at: 10, by: 'aaaa', f: { k: 'path' } }] }, { id: 'far', k: 'path', g: [[-37.8, 144.9], [-37.81, 144.91]], ed: 1 }, { id: 'bad', k: 'lane', g, ed: 1 }] }, '10.9.3.1');
    const w2 = await put({ me: 'bbbb', records: [{ id: 'h1', by: 'aaaa', l: 'Abies alba', lat: -39.878, lon: 175.965, ed: 60, hm: '20', hx: [{ at: 55, by: 'bbbb', f: { hm: '' } }] }], ways: [{ id: 'lpx1', k: 'road', g, ed: 20, by: 'bbbb', hx: [{ at: 20, by: 'bbbb', f: { k: 'track' } }] }] }, '10.9.3.2');
    const w = (w2.json.ways || []).find(x => x.id === 'lpx1') || {}, h = (w2.json.records.find(r => r.id === 'h1') || {}).hx || [];
    const ls = await call('/api/pinetum/snaps'), k = (ls.json.snaps || []).map(x => x.k)[0] || '', one = await call('/api/pinetum/snap-' + k + '.json'), no = await call('/api/pinetum/snap-1999-01.json'), cc = (await server.fetch(new URL('/api/pinetum/snap-' + k + '.json', O))).headers.get('cache-control') || '';
    const mk = await call('/api/admin/pinetum', { method: 'POST', key: KEY, body: { snap: 1 } }), again = await call('/api/admin/pinetum', { method: 'POST', key: KEY, body: { snap: 1 } }), ad = await call('/api/admin/pinetum', { key: KEY }), day = await call('/api/pinetum/snap-' + mk.json.k + '.json');
    check('PINETUM WAYS AND HISTORY: a way shaped on two phones, the later wins with both histories; one outside the pinetum or of no kind refused; a tree\'s history joined; a copy kept each month and when asked, once a day, read by all',
      w.k === 'road' && (w.hx || []).map(e => e.at).join() === '20,10' && !(w2.json.ways || []).some(x => x.id === 'far' || x.id === 'bad') && h.map(e => e.at).join() === '55,40' &&
      /^\d{4}-\d\d$/.test(k) && one.status === 200 && Array.isArray(one.json.records) && (day.json.ways || []).some(x => x.id === 'lpx1') && /immutable/.test(cc) && no.status === 404 &&
      mk.json.made === true && again.json.made === false && /^\d{4}-\d\d-\d\d$/.test(mk.json.k) && (ad.json.snaps || []).length >= 2,
      JSON.stringify({ w, h, snaps: ls.json, one: one.status, no: no.status, mk: mk.json, again: again.json })); }
  /* a laser crown taken away or redrawn by an admin: the later edit wins with both histories, one moved out of the pinetum or sized past reason refused;
     every open tree as rows for a spreadsheet, read by all, a name starting = kept as words, notes never in it */
  { const put = (d, ip, key) => call('/api/pinetum', { method: 'PUT', ip, key, raw: JSON.stringify(d) });
    await put({ me: 'cccc', records: [{ id: 'csv1', by: 'cccc', l: '=HYPERLINK("x")', lat: -39.8781, lon: 175.9651, ed: 70, note: 'private words', no: '41' }], cx: [{ id: 'c5338681764', x: 1, ed: 30, by: 'cccc', hx: [{ at: 30, by: 'cccc', f: { x: '' } }] }, { id: 'cfar', la: -37.8, lo: 144.9, ed: 30 }, { id: 'cbig', k: 9, ed: 30 }] }, '10.9.4.1');
    const c2 = await put({ me: 'dddd', records: [], cx: [{ id: 'c5338681764', la: -39.8785, lo: 175.9655, k: 1.2, ed: 40, by: 'dddd', hx: [{ at: 40, by: 'dddd', f: { la: '', lo: '', k: '' } }] }] }, '10.9.4.2', KEY);
    const cx = (c2.json.cx || []).find(o => o.id === 'c5338681764') || {}, csv = await server.fetch(new URL('/api/pinetum/trees.csv', O)), t = await csv.text(), row = t.split('\n').find(l => /,41,|^41,/.test(l)) || '';
    check('PINETUM CROWNS AND TREES.CSV: a crown taken away then redrawn on another phone, the later wins with both histories and what it replaced; one out of the pinetum or sized past reason refused; every open tree as rows, a formula kept as words, notes left out',
      cx.k === 1.2 && Math.abs(cx.la + 39.8785) < 1e-9 && (cx.hx || []).map(e => e.at).join() === '40,31,30' && cx.hx[1].f.x === 1 && !(c2.json.cx || []).some(o => o.id === 'cfar' || o.id === 'cbig') &&
      csv.status === 200 && /^text\/csv/.test(csv.headers.get('content-type') || '') && t.startsWith('NO.,NAME,HEIGHT M') && /^41,"'=HYPERLINK\(""x""\)"/.test(row) && /,-39\.878100,175\.965100,/.test(row) && !/private words/.test(t),
      JSON.stringify({ cx, cxs: (c2.json.cx || []).map(o => o.id), row, head: t.split('\n')[0] })); }
  /* two phones shape the same tree before either heard of the other: the later outline stands and the earlier is in the history; a name given meanwhile stays too. Only an
     admin shapes a tree of the survey, only its finder or an admin one that was added, and an outline that is none is refused */
  { const put = (d, ip, key) => call('/api/pinetum', { method: 'PUT', ip, key, raw: JSON.stringify(d) }), R = n => Array(24).fill(n), P = { lat: -39.8783, lon: 175.9653 }, cid = 'c5338681799', H = (at, by, f) => [{ at, by, f }], of = (q, k, id) => (q.json[k] || []).find(o => o.id === id) || {};
    await put({ me: 'sh01', key: 'shapeshapeshapeshape1', records: [{ id: 'shp1', by: 'sh01', l: '', ...P, pl: 1, cw: 2, sh: R(2), ed: 100, hx: H(100, 'sh01', { cw: '', sh: '' }) }] }, '10.9.5.1');
    const a = await put({ me: 'sh01', key: 'shapeshapeshapeshape1', records: [{ id: 'shp1', by: 'sh01', l: '', ...P, pl: 1, cw: 3, sh: R(3), ed: 200, hx: [...H(200, 'sh01', { cw: 2, sh: R(2) }), ...H(100, 'sh01', { cw: '', sh: '' })] }], cx: [{ id: cid, la: -39.8784, lo: 175.9654, k: 0.6, sh: R(2.5), ed: 210, by: 'sh01', hx: H(210, 'sh01', { la: '', lo: '', k: '', sh: '' }) }] }, '10.9.5.1', KEY);
    /* the other phone had the first outline only: it gives a name, and shapes the survey's tree its own way */
    const b = await put({ me: 'sh02', records: [{ id: 'shp1', by: 'sh01', l: 'Abies alba', ...P, pl: 1, cw: 2, sh: R(2), ed: 220, hx: [...H(220, 'sh02', { l: '' }), ...H(100, 'sh01', { cw: '', sh: '' })] }], cx: [{ id: cid, la: -39.87841, lo: 175.9654, k: 0.5, sh: R(1.5), ed: 230, by: 'sh02', hx: H(230, 'sh02', { la: '', lo: '', k: '', sh: '' }) }] }, '10.9.5.2', KEY);
    const r1 = of(b, 'records', 'shp1'), c1 = of(b, 'cx', cid), v = await put({ me: 'sh03', records: [{ ...r1, sh: R(9), cw: 9, ed: r1.ed + 50 }, { id: 'shp2', by: 'sh03', l: '', ...P, sh: [1, 2, 99], ed: 300 }], cx: [{ ...c1, sh: R(8), ed: c1.ed + 50 }, { id: 'c5338681798', k: 2, ed: 300, by: 'sh03' }, { id: 'c5338681797', x: 1, ed: 300, by: 'sh03' }] }, '10.9.5.3'), r2 = of(v, 'records', 'shp1'), c2 = of(v, 'cx', cid);
    check('PINETUM SHAPES: two phones shape and name one tree, and neither change is lost; the survey\'s trees are shaped by an admin alone, an added one by its finder or an admin; an outline that is none is refused',
      of(a, 'records', 'shp1').cw === 3 && r1.l === 'Abies alba' && r1.cw === 3 && r1.sh[0] === 3 && c1.sh[0] === 1.5 && c1.hx.some(e => e.f.sh && e.f.sh[0] === 2.5) && r2.sh[0] === 3 && r2.cw === 3 && c2.sh[0] === 1.5 && !of(v, 'records', 'shp2').sh && !of(v, 'cx', 'c5338681798').id && of(v, 'cx', 'c5338681797').x === 1,
      JSON.stringify({ r1, c1, r2, c2, s: v.status })); }
  /* every card's notes as rows for the owner's spreadsheet, only with the feed's word */
  { await call('/api/notes', { method: 'POST', ip: '10.8.0.9', body: { card: 'conifers', t: 'Zoom jumps', w: 'ab12 · TERRAIN · -39.87840 175.96520' } });
    const f = await server.fetch(new URL('/api/notes.csv?t=feedwordfeedword', O)), ft = await f.text(), no = await server.fetch(new URL('/api/notes.csv?t=wrong', O)), none = await server.fetch(new URL('/api/notes.csv', O));
    check('every card\'s notes as rows for the owner\'s spreadsheet, where it was and on which phone, only with the feed\'s word', f.status === 200 && ft.split('\n')[0] === 'DATE,PAGE,NOTE,WHERE' && /,PINETUM,Zoom jumps,ab12 · TERRAIN · -39\.87840 175\.96520\n/.test(ft) && no.status === 404 && none.status === 404, JSON.stringify({ s: f.status, ft: ft.slice(0, 300), no: no.status })); }
  /* notes on a list: kept with it, joined from every phone, read by a spreadsheet as rows, newest first */
  { const K = 'notestestnotestestnotestes', put = (d, ip) => call('/api/keep/' + K + '/conifers.json', { method: 'PUT', ip, raw: JSON.stringify({ v: 2, records: [], ...d }) });
    await put({ notes: [{ id: 'n1', t: 'Zoom jumps', at: 1000, ed: 1000, by: 'ab12', v: ['land', -39.8784, 175.9652] }] }, '10.9.1.1');
    const b = await put({ notes: [{ id: 'n2', t: '=1+1, "two"', at: 2000, ed: 2000, by: 'cd34' }] }, '10.9.1.2'), cr = await server.fetch(new URL('/api/keep/' + K + '/notes.csv', O)), csv = await cr.text(), none = await server.fetch(new URL('/api/keep/zzzzzzzzzzzzzzzzzzzzzzzzzz/notes.csv', O)), nt = await none.text();
    const L = csv.trim().split('\n');
    check('notes on a list: every phone\'s kept together and read as rows by a spreadsheet, newest first, no formula let in', b.json.notes.length === 2 && cr.status === 200 && /text\/csv/.test(cr.headers.get('content-type')) && L[0] === 'DATE,PHONE,VIEW,LAT,LON,NOTE' && /cd34/.test(L[1]) && /"'=1\+1, ""two"""$/.test(L[1]) && /ab12,land,-39.8784,175.9652,Zoom jumps$/.test(L[2]) && none.status === 200 && nt.trim() === 'DATE,PHONE,VIEW,LAT,LON,NOTE',
      JSON.stringify({ n: b.json.notes.length, s: cr.status, L, nt })); }
  /* the manual: the owner's book, in R2 and read only by a browser signed in to the approval page (a cookie for /admin/manual, never the key in an address).
     Sent file by file into a version of its own, made the one read when all is there; each file read as its kind, never a step outside it */
  { const F = (p, o = {}) => server.fetch(new URL(p, O), { redirect: 'manual', ...o, headers: { origin: O, ...(o.headers || {}) } }), K = { authorization: `Bearer ${KEY}` };
    const none = await F('/admin/manual/'), noKey = await F('/api/admin/manual'), m0 = await F('/api/admin/manual', { headers: K }), c0 = m0.headers.get('set-cookie') || '', j0 = await m0.json(), C = { cookie: c0.split(';')[0] };
    const nothing = await F('/admin/manual/', { headers: C });
    const start = async () => (await (await F('/api/admin/manual', { method: 'POST', headers: { ...K, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'start' }) })).json()).v;
    const put = (v, p, b, h = K) => F(`/api/admin/manual/${v}/${p}`, { method: 'PUT', headers: h, body: b });
    const done = async v => (await F('/api/admin/manual', { method: 'POST', headers: { ...K, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'done', v }) }));
    const v1 = await start(), html = '<!doctype html><title>The book</title><link href="https://fonts.googleapis.com/css2?family=Poppins" rel="stylesheet"><h1>One</h1>';
    const p1 = await put(v1, 'index.html', html), p2 = await put(v1, 'img/old.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'), pUp = await put(v1, '..%2Fx.html', 'x'), pDot = await put(v1, '.env', 'x'), pExe = await put(v1, 'a.exe', 'x'), pNo = await put(v1, 'b.html', 'x', {});
    const noIndex = await done(await start()); const vA = await start(); await put(vA, 'index.html', html); await put(vA, 'img/old.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'); const d1 = await (await done(vA)).json();
    const live = await put(vA, 'img/new.svg', '<svg/>'), idx = await F('/admin/manual/', { headers: C }), idxT = await idx.text(), svg = await F('/admin/manual/img/old.svg', { headers: C }), et = idx.headers.get('etag');
    const again = await F('/admin/manual/index.html', { headers: { ...C, 'if-none-match': et } }), up = await F('/admin/manual/%2e%2e/admin.html', { headers: C }), up2 = await F('/admin/manual/img/..%2F..%2Fadmin.html', { headers: C });
    const forged = await F('/admin/manual/', { headers: { cookie: 'ng_man=9999999999.AAAA' } }), bare = await F('/admin/manual', { headers: C });
    check('the manual: nothing read without signing in; the approval page is given a cookie only for /admin/manual; no manual until one is sent',
      none.status === 401 && (noKey.status === 401 || noKey.status === 429) && m0.status === 200 && j0.on === false && /^ng_man=\d{10}\.[\w-]+; Path=\/admin\/manual; Max-Age=\d+; HttpOnly; SameSite=Strict/.test(c0) && !c0.includes(KEY) && nothing.status === 404,
      JSON.stringify([none.status, noKey.status, m0.status, j0, c0, nothing.status]));
    check('the manual is sent file by file: a step up, a hidden file, an unknown kind or no key refused; made the one read only with an index.html; the one read never written over',
      p1.status === 200 && p2.status === 200 && pUp.status === 400 && pDot.status === 400 && pExe.status === 415 && (pNo.status === 401 || pNo.status === 429) && noIndex.status === 400 && d1.on === true && d1.n === 2 && d1.title === 'The book' && live.status === 409,
      JSON.stringify([p1.status, p2.status, pUp.status, pDot.status, pExe.status, pNo.status, noIndex.status, d1, live.status]));
    check('the manual read: each file as its kind, framed only by the approval page, its font service swapped for the site\'s own fonts, asked again cheaply; never a file outside it, never with a made-up cookie',
      idx.status === 200 && /^text\/html/.test(idx.headers.get('content-type')) && /frame-ancestors 'self'/.test(idx.headers.get('content-security-policy') || '') && idx.headers.get('x-frame-options') === 'SAMEORIGIN' && /private/.test(idx.headers.get('cache-control') || '') &&
      !/fonts\.googleapis/.test(idxT) && /\/vendor\/fonts\/poppins/.test(idxT) && /<h1>One<\/h1>/.test(idxT) && svg.status === 200 && svg.headers.get('content-type') === 'image/svg+xml' && again.status === 304 && up.status === 404 && up2.status === 404 && forged.status === 401 && bare.status === 302,
      JSON.stringify([idx.status, idx.headers.get('content-type'), svg.status, again.status, up.status, up2.status, forged.status, bare.status]));
    const vB = await start(); await put(vB, 'index.html', '<!doctype html><title>Two</title>'); const d2 = await (await done(vB)).json(), gone = await F('/admin/manual/img/old.svg', { headers: C }), two = await (await F('/admin/manual/', { headers: C })).text();
    const drop = await F('/api/admin/manual', { method: 'POST', headers: { ...K, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'drop' }) }), after = await F('/admin/manual/', { headers: C }), m2 = await (await F('/api/admin/manual', { headers: K })).json();
    const out = await F('/api/manual/out', { method: 'POST' });
    check('a new manual takes the old one\'s place whole (its files gone with it); REMOVE leaves none; LOCK takes the cookie away',
      d2.n === 1 && /<title>Two/.test(two) && gone.status === 404 && drop.status === 200 && after.status === 404 && m2.on === false && /^ng_man=; Path=\/admin\/manual; Max-Age=0/.test(out.headers.get('set-cookie') || ''),
      JSON.stringify([d2, gone.status, drop.status, after.status, m2.on, out.status])); }
  /* what waits, and for how long. The housekeeping is asked for by the approval page's overview; ~tidy set back lets it run again */
  { const DB = (await server.getWorker().getEnv()).DB, one = (q, ...a) => DB.prepare(q).bind(...a).first(), run = (q, ...a) => DB.prepare(q).bind(...a).run(), H1 = 36e5, D1 = 24 * H1;
    const sweep = async () => { await run("INSERT INTO hits (k, t) VALUES ('sweep', 1)"); await run("INSERT INTO settings (k, v) VALUES ('~tidy', '1') ON CONFLICT(k) DO UPDATE SET v = '1'"); await call('/api/admin/overview', { key: KEY });
      for (let i = 0; i < 100 && (await one("SELECT 1 AS y FROM hits WHERE k = 'sweep'")); i++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 150)); };
    const KT = (await call('/api/admin/printers/kines', { method: 'POST', key: KEY, body: { action: 'token' } })).json.token, ask = () => call('/api/printers/kines/next', { token: KT }), jobOf = id => one('SELECT * FROM jobs WHERE story = ?', id), show = id => call(`/api/admin/stories/${id}`, { method: 'POST', key: KEY, body: { action: 'show' } });
    for (let i = 0; i < 12 && (await ask()).status === 200; i++);
    await run("DELETE FROM jobs WHERE printer = 'kines'");
    const bytes = Buffer.from([0x1B, 0x40, 65, 10]).toString('base64'), sendK = async n => (await call('/api/stories', { method: 'POST', body: story('DA-6WT' + n, { dest: 'kines', escpos: bytes }) }));
    const a = (await sendK(1)).json, b = (await sendK(2)).json; await run('UPDATE jobs SET created = ? WHERE story = ?', Date.now() - 30 * H1, a.id); await run('UPDATE jobs SET created = ? WHERE story = ?', Date.now() - 8 * D1, b.id); await sweep();
    const ha = await jobOf(a.id), hb = await jobOf(b.id), sa = await show(a.id); await sweep(); const ga = await ask(), sb = await show(b.id), gb = await ask();
    check('a print approved after more than a day still prints; one that waited past a week is let go, and the approval page is told', a.job.status === 'held' && ha.status === 'held' && sa.json.ok && !sa.json.late && ga.status === 200 && ga.json.escpos === bytes && hb.status === 'expired' && sb.json.late === true && gb.status === 204,
      JSON.stringify([a.job.status, ha.status, sa.json, ga.status, hb.status, sb.json, gb.status]));
    /* that print's printer never says how it went, and is not heard from for days */
    await run('UPDATE jobs SET created = ?, lease = ? WHERE story = ?', Date.now() - 4 * D1, Date.now() - 26 * H1, a.id); const old = await ask(); await sweep(); const st = await jobOf(a.id);
    await call(`/api/printers/kines/jobs/${st.id}`, { method: 'POST', token: KT, body: { status: 'printed' } }); const said = await jobOf(a.id);
    check('a print whose printer went quiet is let go after a day, never printed days later, and its place given back; a word that it printed after all is still taken', old.status === 204 && st.status === 'expired' && st.escpos === null && said.status === 'printed', JSON.stringify([old.status, st.status, said.status]));
    await DB.batch(Array.from({ length: 12 }, (_, i) => DB.prepare("INSERT INTO jobs (id, printer, story, code, escpos, status, created) VALUES (?, 'kines', 's', 'DA-6WT9', 'AA==', 'held', ?)").bind('wait-' + i, Date.now() - 2 * D1 - i)));
    const more = await sendK(3); check('prints waiting more than a day for approval hold no place in the queue', more.status === 201 && more.json.job.status === 'held', JSON.stringify(more.json));
    /* the housekeeping never runs on a visitor's time: with one just done, none of many asks does it again */
    await run("UPDATE settings SET v = ? WHERE k = '~tidy'", String(Date.now())); await run("INSERT INTO hits (k, t) VALUES ('left', 1)"); for (let i = 0; i < 80; i++) await call('/api/settings'); const kept = await one("SELECT 1 AS y FROM hits WHERE k = 'left'"); await sweep(); const gone = await one("SELECT 1 AS y FROM hits WHERE k = 'left'");
    check('the housekeeping runs once in five minutes for the whole site, not on the way of anyone\'s ask', !!kept && !gone, JSON.stringify([kept, gone]));
    /* open: told to the island on every ask */
    const isl = (await call('/api/settings')).json.isles || '', o0 = await ask(); await run('UPDATE printers SET live = 1 WHERE id = ?', 'kines'); await call('/api/admin/settings', { method: 'POST', key: KEY, body: { isles: JSON.stringify({ kines: { open: true } }) } }); const o1 = await ask(), li = (await call('/api/isles')).json.isles.find(x => x.id === 'kines');
    await run('UPDATE printers SET live = 0 WHERE id = ?', 'kines'); const o2 = await ask(); await call('/api/admin/settings', { method: 'POST', key: KEY, body: { isles: isl } });
    check('an island is told whether it is listed as open, the same as the island browser says', o0.open === '0' && o1.open === '1' && li.open === true && o2.open === '0', JSON.stringify([o0.open, o1.open, li, o2.open]));
    await run("DELETE FROM jobs WHERE printer = 'kines'");
    /* the password: ten different wrong ones from one place, and that place waits */
    const adm = (key, ip) => call('/api/admin/stories', { key, ip }); for (let i = 0; i < 15; i++) await adm('left-open', '10.66.0.1'); const same1 = await adm(KEY, '10.66.0.1'); const w = []; for (let i = 0; i < 10; i++) w.push((await adm('no-' + i, '10.66.0.1')).status); const shut = await adm(KEY, '10.66.0.1'), els = await adm(KEY, '10.66.0.2'), cls = await call('/api/class?own=1', { key: KEY, ip: '10.66.0.1' });
    check('the password: a page left open with an old one shuts nothing; ten different wrong ones from one place and it waits, whatever it tries next; nowhere else does', same1.status === 200 && w[0] === 401 && shut.status === 429 && els.status === 200 && !(cls.json && cls.json.marks), JSON.stringify([same1.status, w, shut.status, els.status, cls.status]));
    /* a maker's code */
    const HK = x => createHmac('sha256', PK).update('home:' + x).digest('hex').slice(0, 16), tk = await call('/api/stories', { method: 'POST', ip: '10.66.1.1', body: story('DA-6KPT', { who: 'QT5' }) }), drop = (who, home, ip = '10.66.1.2') => call(`/api/mine/${who}/${tk.json.id}`, { method: 'POST', ip, home, body: {} });
    const dw = []; for (const c of 'ABCDEFGHJKLM') dw.push((await drop('T' + c + '4')).status); const dr = await drop('QT5'), up = await one('SELECT gone FROM stories WHERE id = ?', tk.json.id), dh = await drop('QT5', HK('QT5'));
    const tk2 = await call('/api/stories', { method: 'POST', ip: '10.66.1.1', body: story('DA-6KPV', { who: 'QT5' }) }), d2 = await call(`/api/mine/QT5/${tk2.json.id}`, { method: 'POST', ip: '10.66.1.1', body: {} });
    check('taking down with a code: past a dozen different wrong ones a place waits; the phone that holds the code\'s home key never does, nor does anyone elsewhere', dw.every(x => x === 404) && dr.status === 429 && !up.gone && dh.status === 200 && d2.status === 200, JSON.stringify([dw, dr.status, up, dh.status, d2.status]));
    const hm = (body, ip) => call('/api/home', { method: 'POST', ip, body }); await hm({ who: 'QT5', k: HK('QT5'), animal: 9 }, '10.66.1.1'); const hw = (await Promise.all([1, 2, 3, 4, 5, 6].map(a => hm({ who: 'QT5', animal: a }, '10.66.1.3')))).map(r => r.status), h9 = await hm({ who: 'QT5', animal: 9 }, '10.66.1.4');
    await hm({ who: 'QT5', k: HK('QT5'), animal: 9 }, '10.66.1.1'); const h9b = await hm({ who: 'QT5', animal: 9 }, '10.66.1.4'); await hm({ who: 'QT5', k: HK('QT5'), animal: 11 }, '10.66.1.1'); const h11 = await hm({ who: 'QT5', animal: 11 }, '10.66.1.4');
    check('a home locked by wrong animals, three even when many come at once, is opened again by its own phone choosing another animal', hw.filter(x => x === 403).length === 3 && hw.filter(x => x === 423).length === 3 && h9.status === 423 && h9b.status === 423 && h11.status === 200 && h11.json.home === HK('QT5'), JSON.stringify([hw, h9.status, h9b.status, h11.status]));
    const hx = []; for (const c of 'ABCDEFG') hx.push((await hm({ who: 'T' + c + '7', animal: 1 }, '10.66.1.5')).status); check('wrong tries at many homes from one place wait', hx.slice(0, 6).every(x => x === 404) && hx[6] === 429, JSON.stringify(hx));
    /* the pinetum's photographs, by their size */
    const pic = (n, ip) => call(`/api/pinetum/p-${n}.jpg`, { method: 'PUT', ip, raw: JPEG_B }), nb = async () => +((await one("SELECT v FROM settings WHERE k = '~pinb'")) || {}).v; const p1 = await pic('size1', '10.66.2.1'), b1 = await nb(), p1b = await pic('size1', '10.66.2.1'), b1b = await nb(), r2a = (await call('/api/admin/overview', { key: KEY })).json.use.r2;
    await run("UPDATE settings SET v = '4000000000' WHERE k = '~pinb'"); const p2 = await pic('size2', '10.66.2.1'), r2b = (await call('/api/admin/overview', { key: KEY })).json.use.r2; await run("UPDATE settings SET v = ? WHERE k = '~pinb'", String(b1));
    await run("UPDATE hits SET k = replace(k, ?, 'f199999999') WHERE k LIKE 'pinb:%'", 'f' + JPEG_B.length); const p3 = await pic('size3', '10.66.2.1'), p4 = await pic('size3', '10.66.2.2');
    check('the pinetum\'s photographs are held by their size: so much an hour from one place, so much in all, counted with the rest of what is kept; one not taken can be sent again', p1.status === 200 && b1 >= JPEG_B.length && p1b.status === 200 && b1b === b1 && p2.status === 507 && r2b > r2a + 3e9 && p3.status === 429 && p4.status === 200 && (await nb()) === b1 + JPEG_B.length,
      JSON.stringify([p1.status, b1, b1b, p2.status, r2a, r2b, p3.status, p4.status, await nb()])); }
  /* a phone's bytes reach a printer only if they are a print and nothing else: every kept print of the site's own engine goes, and a QR slip, and a picture
     whose own dots look like a setting; a setting stored, a picture stored in the printer, a command not known, or paper by the kilometre does not */
  { const send = (code, b, extra = {}) => call('/api/stories', { method: 'POST', body: story(code, { kind: 'record', body: JSON.stringify(WISH), dest: 'elsie', escpos: b.toString('base64'), ...extra }) });
    const eng = path.join(ROOT, '..', 'spec', 'fixtures', 'engine'), own = fs.existsSync(eng) ? ['greys.bin', 'dots.bin', 'art.bin'].map(f => fs.readFileSync(path.join(eng, f))) : [];
    const set = [0x1D, 0x28, 0x45, 3, 0, 1, 0x49, 0x4E], looks = Buffer.alloc(512); for (let i = 0; i + 8 <= 512; i += 8) looks.set(set, i);
    const qr = [0x1B, 0x74, 0, 0x1D, 0x28, 0x6B, 4, 0, 0x31, 0x41, 0x32, 0, 0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x43, 6, 0x1D, 0x28, 0x6B, 5, 0, 0x31, 0x50, 0x30, 65, 66, 0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x51, 0x30];
    const yes = [], no = []; let i = 0; for (const b of [...own, SLIP([0x1D, 0x76, 0x30, 0, 8, 0, 64, 0], looks), SLIP(qr)]) yes.push((await send('DA-W' + i++ + 'KA', b)).status);
    for (const [b, x] of [[SLIP(set)], [SLIP(set), { stage: 'stack' }], [SLIP([0x1C, 0x71, 1, 1, 0, 1, 0], Buffer.alloc(8))], [SLIP([0x1D, 0x28, 0x4C, 2, 0, 0x30, 0x43])], [SLIP([0x10, 0x14, 1, 0, 5])], [SLIP([0x1D, 0x76, 0x30, 0, 8, 0, 64, 0], Buffer.alloc(20))], [SLIP(Buffer.alloc(9000, 10))], [Buffer.from(set)]]) no.push((await send('DA-W' + i++ + 'KA', b, x)).status);
    check('a print and nothing else reaches a printer: the engine\'s own prints, a QR code and a picture that only looks like a setting go; settings, stored pictures, unknown commands, a cut-short picture and paper by the kilometre are refused, a stack\'s too',
      own.length === 3 && yes.every(x => x === 201) && no.every(x => x === 400), JSON.stringify({ yes, no })); }
  /* an answer lost on the way: the same send again comes to the same print; another send is another print */
  { const go = (once, code) => call('/api/stories', { method: 'POST', body: { kind: 'record', once, code, body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: 'elsie', escpos: 'G0A=' } }), a = await go('a1b2c3d4e5f6a7', 'DA-D1QR'), b = await go('a1b2c3d4e5f6a7', 'DA-D2QR'), c = await go('b1b2c3d4e5f6a7', 'DA-D1QR'), d = await go(undefined, 'DA-D1QR');
    check('the same send again prints once; another send prints', a.status === 201 && b.status === 200 && b.json.again && b.json.id === a.json.id && b.json.job.id === a.json.job.id && c.status === 201 && c.json.job.id !== a.json.job.id && d.status === 201, JSON.stringify({ a: a.json, b: b.json, c: c.json, d: d.json })); }
  /* a class of thirty on one Wi-Fi, all printing at one island at once, with a minute between one person's prints: every print is taken; the same person again waits */
  { await call('/api/admin/settings', { method: 'POST', key: KEY, body: { printGap: 60 } }); const L = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', pr = (who, i, to = 'elsie') => call('/api/stories', { method: 'POST', ip: '10.78.0.1', gap: true, body: { kind: 'record', who, code: 'DA-C' + L[i] + 'QR', body: JSON.stringify(WISH), lat: -37.77, lng: 144.96, dest: to, escpos: 'G0A=' } });
    const was = (await call('/api/admin/printers', { key: KEY })).json.printers.find(p => p.id === 'elsie').queue, r = await Promise.all([...Array(30)].map((_, i) => pr('K' + L[i] + 'Z', i))), again = await pr('KAZ', 0);
    await call('/api/admin/settings', { method: 'POST', key: KEY, body: { printGap: 0 } });
    check('a class of thirty on one Wi-Fi can all print at one island at once, with a gap set; the same person again waits', r.every(x => x.status === 201 && x.json.job) && again.status === 429 && again.json.error === 'wait', JSON.stringify({ was, r: r.map(x => x.status + (x.json && x.json.error || '')).join(), again: again.json })); }
  let last = 0; for (let i = 0; i < 61; i++) last = (await call('/api/stories', { method: 'POST', ip: '10.78.0.9', body: story('DA-2' + 'ABCDEFGHJKMNPQRSTVWXY'[i % 21] + 'Q' + 'RST'[Math.floor(i / 21)]) })).status;
  check('a visitor sending too many in ten minutes is asked to wait', last === 429, String(last));
  /* last of all, the fresh start: every maker, code, print, pass, like and gang gone, phones told to let go; printers, pop-ups, islands, posts, places and settings stay */
  let EX = null; { const ex0 = EX = (await call('/api/admin/export', { key: KEY })).json, ep0 = (await call('/api/settings')).json.epoch, pr0 = (ex0.printers || []).filter(p => p.paired).length, set0 = Object.keys(ex0.settings || {}).length;
    const lk0 = ((await call('/api/admin/links', { key: KEY })).json.links || []).length;
    const fr = await call('/api/admin/reset', { method: 'POST', key: KEY, body: { fresh: true } }), ex1 = (await call('/api/admin/export', { key: KEY })).json, ep1 = (await call('/api/settings')).json.epoch;
    const lk1 = ((await call('/api/admin/links', { key: KEY })).json.links || []).length, pl1 = (await call('/api/plays?o=fresh&n=9&off=0')).json, is1 = (await call('/api/isles')).json;
    const left = { makers: (ex1.makers || []).length, talk: (ex1.talk || []).length, stories: (ex1.stories || []).filter(x => x.kind !== 'example').length, links: lk1, plays: (pl1.plays || []).filter(x => !x.first).length };
    check('a fresh start wipes every maker, code, print, talk, link and play, and tells every phone to let go; the printers, islands, species met and settings stay',
      fr.status === 200 && (ex0.makers || []).length > 0 && (ex0.stories || []).length > 0 && Object.values(left).every(n => n === 0) && (ex1.species || []).length === (ex0.species || []).length && ep1 && ep1 !== ep0 && (ex1.printers || []).filter(p => p.paired).length === pr0 && Object.keys(ex1.settings || {}).length >= set0 && Array.isArray(is1.isles) && is1.isles.length === pr0,
      JSON.stringify({ status: fr.status, body: fr.json, before: { makers: (ex0.makers || []).length, stories: (ex0.stories || []).length, links: lk0 }, left, ep0, ep1 })); }
  /* the backup brought back after all of it is gone: every table as it was, a code with its printed proof, its home, animal and stamps, and a month from today
     however old the backup; a code already back is given only what it has none of; the pinetum's record too */
  { const had = EX, t0 = Date.now(), old = { ...had, makers: had.makers.map(m => ({ ...m, keep: 1000 })) }, one = had.makers.find(m => m.printed && m.claimed) || {};
    const up = await call('/api/admin/restore', { method: 'POST', key: KEY, body: old }), now2 = (await call('/api/admin/export', { key: KEY })).json, twice = await call('/api/admin/restore', { method: 'POST', key: KEY, body: old }), now3 = (await call('/api/admin/export', { key: KEY })).json;
    const T = ['makers', 'talk', 'stories', 'stamps', 'gifts', 'links', 'play_likes', 'play_stats', 'isle_plays', 'notes', 'classes', 'class_marks', 'class_links', 'species', 'cardpics', 'cardset', 'posts', 'places'], n = (x, t) => (x[t] || []).length, less = T.filter(t => n(now2, t) < n(had, t)), more = T.filter(t => n(now3, t) !== n(now2, t));
    const m2 = now2.makers.find(m => m.who === one.who) || {}, same = ['printed', 'claimed', 'animal', 'via', 'kin', 'posts', 'lv'].filter(c => (m2[c] ?? null) !== (one[c] ?? null)), pics = now2.stories.filter(s => s.has_photo).length;
    check('a backup brought back brings back everything it holds: each code with its proof, home, animal and stamps, kept a month from today; the talk, classes, links and likes; photographs whose files are still there; twice is no more than once',
      up.status === 200 && n(had, 'makers') > 0 && n(had, 'stamps') > 0 && !!one.who && less.length === 0 && more.length === 0 && same.length === 0 && now2.makers.every(m => m.keep > t0 + 29 * 864e5) && now2.pinetum.record.records.length > 0 && twice.status === 200,
      JSON.stringify({ up: up.json, less, more, same, one, m2, pics, zero: T.filter(t => !n(had, t)) })); }
  { const pd = ((await call('/api/admin/export', { key: KEY })).json.printers || []).filter(p => p.paired).map(p => p.id).filter(id => !ISLES.includes(id));
    check('every island the run pairs is one the day\'s passes were chosen for (ISLES, at the top)', pd.length === 0, JSON.stringify(pd)); }
} catch (e) { results.push(`FAIL  api: ${e.stack || e.message}`); }
await server.close();
console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL')).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exitCode = failed ? 1 : 0;
