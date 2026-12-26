// A preview beside the live site, both on one R2 bucket, as staging is: what a preview writes or deletes never reaches the live site's files. And the
// islands' places: only islands in use count, and one never used can be deleted. Runs two copies of the Worker locally. `npm run build` first.
import { createTestHarness } from 'wrangler';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), KEY = 'test-admin-key-not-a-real-one', TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'apart-'));
const results = []; const check = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || !info ? '' : ' — ' + info}`);
for (const [w, pre] of [['live', false], ['stage', true], ['old', false]]) {
  const d = path.join(TMP, w); fs.mkdirSync(path.join(d, 'dist'), { recursive: true }); fs.writeFileSync(path.join(d, 'dist', 'index.html'), '<!doctype html><title>x</title>');
  fs.cpSync(path.join(ROOT, 'src', 'worker'), path.join(d, 'src', 'worker'), { recursive: true }); fs.mkdirSync(path.join(d, 'repo-static')); fs.copyFileSync(path.join(ROOT, 'repo-static', 'farm-core.js'), path.join(d, 'repo-static', 'farm-core.js'));
  const st = path.join(d, 'src', 'worker', 'stamp.js'); fs.writeFileSync(st, fs.readFileSync(st, 'utf8').replace(/export const PREVIEW = \w+;/, `export const PREVIEW = ${pre};`));
  fs.writeFileSync(path.join(d, 'wrangler.jsonc'), fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8').replace('"name": "front"', `"name": "${w}"`).replaceAll('228fc077', w === 'old' ? '00000001' : '228fc077')); }
const server = createTestHarness({ root: TMP, workers: ['live', 'stage', 'old'].map(w => ({ configPath: `./${w}/wrangler.jsonc`, secrets: { ADMIN_KEY: KEY, PASS_KEY: 'pk-test', NO_NET: '1' } })) });
try {
  const O = (await server.listen()).url.origin;
  const on = w => async (p, { method = 'GET', body, key, raw, ip = '10.1.1.1', cookie } = {}) => { const h = { origin: O, 'cf-connecting-ip': ip }; if (key) h.authorization = 'Bearer ' + key; if (cookie) h.cookie = cookie; if (body !== undefined) h['content-type'] = 'application/json';
    const r = await server.getWorker(w).fetch(new URL(p, O), { method, headers: h, body: raw != null ? raw : body !== undefined ? JSON.stringify(body) : undefined }), b = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(b); } catch (e) { /* not json */ } return { status: r.status, json: j, text: b.toString('latin1'), cookie: (r.headers.get('set-cookie') || '').split(';')[0] }; };
  const live = on('live'), stage = on('stage'), T = (id, x = {}) => ({ id, by: 'aaaa', l: 'Tree ' + id, lat: -39.878, lon: 175.965, ed: 100, ...x }), ids = r => r.json.records.map(x => x.id).sort().join();
  const MEDIA = (await server.getWorker('live').getEnv()).MEDIA, keys = async () => (await MEDIA.list({ limit: 1000 })).objects.map(o => o.key + ' ' + o.etag).filter(k => !k.startsWith('preview/')).sort().join('\n');
  const PNG = c => Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF]), Buffer.from(c)]);
  /* the live site's own: a tree, the lists, a card's picture, the manual, a kept list, a photograph */
  await live('/api/pinetum', { method: 'PUT', body: { me: 'aaaa', records: [T('t1'), T('t2')] } }); await live('/api/admin/pinetum', { method: 'POST', key: KEY, body: { companion: { blocks: [], items: [{ l: 'live' }] } } });
  await live('/api/admin/cards/novelglobal/0', { method: 'PUT', key: KEY, raw: PNG('live') }); const K = 'k'.repeat(26); await live(`/api/keep/${K}/conifers.json`, { method: 'PUT', body: { v: 2, records: [T('k1')] } }); await live('/api/pinetum/p-abcd.jpg', { method: 'PUT', raw: PNG('live') });
  const book = async (call, words) => { const v = (await call('/api/admin/manual', { method: 'POST', key: KEY, body: { action: 'start' } })).json.v; await call(`/api/admin/manual/${v}/index.html`, { method: 'PUT', key: KEY, raw: `<title>${words}</title>` }); return call('/api/admin/manual', { method: 'POST', key: KEY, body: { action: 'done', v } }); };
  const title = async call => (await call('/api/admin/manual', { key: KEY })).json.title; await book(live, 'live');
  const was = await keys();
  const s0 = await stage('/api/pinetum'), sm0 = await title(stage), sk0 = await stage(`/api/keep/${K}/conifers.json`), sp0 = await stage('/api/pinetum/p-abcd.jpg');
  check('a preview with nothing of its own reads the live site\'s: the pinetum, the manual, a kept list, a photograph', ids(s0) === 't1,t2' && sm0 === 'live' && ids(sk0) === 'k1' && sp0.status === 200, JSON.stringify([ids(s0), sm0, sk0.status, sp0.status]));
  const s1 = await stage('/api/pinetum', { method: 'PUT', body: { me: 'aaaa', records: [T('t3')], gone: { t1: 200 } } }); await stage('/api/admin/pinetum', { method: 'POST', key: KEY, body: { companion: { blocks: [], items: [{ l: 'stage' }] } } }); await stage('/api/admin/pinetum', { method: 'POST', key: KEY, body: { snap: 1 } });
  await stage('/api/admin/cards/novelglobal/0', { method: 'PUT', key: KEY, raw: PNG('stage') }); await stage('/api/admin/cards/novelglobal/0', { method: 'DELETE', key: KEY }); await stage(`/api/keep/${K}/conifers.json`, { method: 'PUT', body: { v: 2, records: [T('k2')] } }); await book(stage, 'stage'); const sm1 = await title(stage); await stage('/api/admin/manual', { method: 'POST', key: KEY, body: { action: 'drop' } });
  const l1 = await live('/api/pinetum'), lk = await live(`/api/keep/${K}/conifers.json`), lc = await live('/api/cards/novelglobal/0'), lm = await title(live), sk1 = await stage(`/api/keep/${K}/conifers.json`), s2 = await stage('/api/pinetum', { method: 'PUT', body: { me: 'aaaa', records: [T('t4')] } });
  check('what a preview keeps, changes and deletes is its own: it goes on from the live site\'s, and not one of the live site\'s files is changed or gone', ids(s1) === 't2,t3' && ids(s2) === 't2,t3,t4' && sm1 === 'stage' && ids(sk1) === 'k1,k2' && ids(l1) === 't1,t2' && ids(lk) === 'k1' && /live/.test(lc.text) && lm === 'live' && (await keys()) === was,
    JSON.stringify([ids(s1), ids(s2), sm1, ids(sk1), ids(l1), ids(lk), lc.status, lm]));

  /* the islands' places */
  const DB = (await server.getWorker('live').getEnv()).DB, t = Date.now(), row = (id, x) => DB.prepare('INSERT INTO printers (id, name, paper, created, self, token, ghost, seen, number) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)').bind(id, id, '80', x.created || t, x.token || null, x.ghost || 0, x.seen || null, x.number || null);
  await DB.batch([...Array.from({ length: 170 }, (_, i) => row('left-' + i, { token: 'x' + i, created: t - 90 * 864e5, seen: i % 2 ? t - 60 * 864e5 : null, number: 100 + i })), ...Array.from({ length: 45 }, (_, i) => row('gone-ghost-' + i, { ghost: 1, created: t - 90 * 864e5 }))]);
  const join = async (name, ip) => { const p = await live('/api/pair', { method: 'POST', ip, body: { name, paper: '80' } }); return live('/api/pair/poll', { method: 'POST', ip, body: { device: p.json.device } }); };
  const j1 = await join('New One', '10.8.0.1'), gh = await live('/api/ghost', { method: 'POST', ip: '10.8.0.1', body: { name: 'gh' } });
  await DB.batch(Array.from({ length: 160 }, (_, i) => row('busy-' + i, { token: 'y' + i, created: t - 90 * 864e5, seen: t - 864e5 }))); const j2 = await join('New Two', '10.8.0.2');
  check('islands left behind and ghosts take no place from a new island; a hundred and sixty in use do, and the next waits for the approval page', j1.status === 200 && j2.status === 202 && ![202, 404].includes(gh.status), JSON.stringify([j1.status, j2.status, gh.status, gh.json]));
  const drop = id => live('/api/admin/printers/' + id, { method: 'POST', key: KEY, body: { action: 'drop' } }), num = j1.json.printer && (await DB.prepare('SELECT number FROM printers WHERE id = ?').bind(j1.json.printer).first()).number;
  const d1 = await drop('left-169'), d2 = await drop('busy-1'), d3 = await drop('novelglobal'), d4 = await drop('milkbar'), still = await DB.prepare("SELECT count(*) AS n FROM printers WHERE id IN ('left-169', 'busy-1', 'novelglobal', 'milkbar')").first();
  /* the newest number, deleted with its island, is never given again */
  await DB.batch([DB.prepare('UPDATE printers SET seen = NULL, created = ? WHERE id = ?').bind(t - 90 * 864e5, j1.json.printer), DB.prepare("UPDATE printers SET seen = ? WHERE id LIKE 'busy-%'").bind(t - 60 * 864e5)]); const d5 = await drop(j1.json.printer), j3 = await join('New Three', '10.8.0.3'), num3 = (await DB.prepare('SELECT number FROM printers WHERE id = ?').bind(j3.json.printer).first()).number;
  check('DELETE lets go of an island not in use, never one in use, novel.global\'s or a starting place; its number is never given again', d1.status === 200 && d2.status === 409 && d3.status === 409 && d4.status === 409 && still.n === 3 && d5.status === 200 && num3 > num, JSON.stringify([d1.status, d2.status, d3.status, d4.status, still, d5.status, num, num3]));
  /* a database from the version before: the one island a trial run paired by mistake goes, once; the same name made another day, or printed to, stays */
  { const O1 = (await server.getWorker('old').getEnv()).DB, at = 1798284500000; await O1.batch([O1.prepare('CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT)'), O1.prepare("INSERT INTO settings (k, v) VALUES ('~schema', '27')"),
      O1.prepare('CREATE TABLE printers (id TEXT PRIMARY KEY, name TEXT, paper TEXT, mesh INTEGER DEFAULT 0, auto INTEGER DEFAULT 0, token TEXT, seen INTEGER, created INTEGER, number INTEGER, self INTEGER DEFAULT 0)'),
      ...[['kines-2', 4, at], ['kines-3', 5, at], ['real-one', 6, at + 9e6]].map(([id, n, c]) => O1.prepare('INSERT INTO printers (id, name, paper, token, created, number, self) VALUES (?, ?, ?, ?, ?, ?, 1)').bind(id, 'KINES', '80', 'z' + id, c, n))]);
    const up = await on('old')('/api/islands'), left = (await O1.prepare("SELECT id FROM printers WHERE self = 1 ORDER BY id").all()).results.map(x => x.id).join(), v = (await O1.prepare("SELECT v FROM settings WHERE k = '~schema'").first()).v;
    check('the island a trial run paired by mistake is let go of, and no other', left === 'kines-3,real-one' && +v >= 28, JSON.stringify([up.status, left, v])); }
} catch (e) { results.push(`FAIL  apart: ${e.stack || e.message}`); }
await server.close(); fs.rmSync(TMP, { recursive: true, force: true });
console.log(results.join('\n')); const failed = results.filter(r => r.startsWith('FAIL')).length; console.log(`\n${results.length - failed}/${results.length} passed`); process.exitCode = failed ? 1 : 0;
