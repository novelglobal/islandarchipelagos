/* Direct Action · the Worker. Cloudflare serves any file in dist/ before this runs; everything else arrives here.

   /api/ is the app's own server, on one small database (D1):
   · stories people send: each waits for approval before anyone else sees it, or any printer prints it
   · the print queue of each partner place, which the receiver there (a Raspberry Pi) pulls from
   · the approval page's requests, behind the ADMIN_KEY secret

   Kept to a minimum: no accounts, no addresses kept. A sender's network address is only ever counted, hashed with a
   salt that changes each day, and forgotten within the hour. A story not approved within 30 days is deleted; a print
   job waits a day at most for its printer (one waiting for approval, a week), and once printed only its status is kept, for a week. A preview build has its own database. */
import FARM from '../../repo-static/farm-core.js';
import { BUILD, PREVIEW, PARTNERS, PART_IDS, PART_KIND } from './stamp.js';
import { FIRST_PLAY } from './first-play.js';
import { CLUB_BOOKS, yearOf, fullOf } from './club-books.js';
import { LABEL, WELCOME, NOTES, BASE_TEXTS } from './label.js';
import { plate } from './course-plate.js';

const JSON_H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const TEXT_H = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: JSON_H });
const fail = (status, error) => json({ error }, status);
const now = () => Date.now();
const H = 3600e3, DAY = 24 * H;
/* a whole class can share one Wi-Fi, which looks like one place from here: what each phone does once around a print has room for all of them */
const CLASS = 60;
const LIMIT = { example: 700e3, body: 4.2e6, sig: 9000, record: 20e3, cells: 60e3, cellsN: 200, photo: 420e3, full: 14e6, bodyBig: 20e6, escpos: 900e3, mesh: 240, waiting: 2000, perPrinter: 40, sends: 60, gap: 60e3 };
/* a pack of cells: up to 200, each with a place on the ground and a short name */
const cellsOk = t => { if (typeof t !== 'string' || t.length > LIMIT.cells) return false; let d; try { d = JSON.parse(t); } catch (e) { return false; }
  return !!d && Array.isArray(d.cells) && d.cells.length >= 1 && d.cells.length <= LIMIT.cellsN && d.cells.every(c => c && Number.isFinite(c.lat) && Number.isFinite(c.lng) && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180 && typeof c.n === 'string' && c.n.length <= 80); };
const CODE = /^DA-[0-9A-HJKMNP-TV-Z]{4}$/;
/* a maker's own three characters (no I, O, 0 or 1), printed on what they make: with it they find and take down their own things */
/* a maker's code; 888 is the master's, the main board's, reserved on every island: it opens the showcase on a phone and is never
   anyone's (no phone makes it, since every code mixes letters and numbers, and none may talk, post or claim with it) */
const SHOWCASE = '888', WHO0 = /^(?:[A-HJ-NP-Z2-9]{3}|[A-HJ-NP-Z2-9]{6})$/, WHO = { test: s => WHO0.test(s) && s !== SHOWCASE };

/* ───────── the database: made on first use, the same in a preview's database and the live one ───────── */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, code TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, body TEXT NOT NULL,
     photo BLOB, lat REAL, lng REAL, dest TEXT, created INTEGER NOT NULL, decided INTEGER)`,
  `CREATE INDEX IF NOT EXISTS stories_status ON stories(status, decided)`,
  `CREATE INDEX IF NOT EXISTS stories_code ON stories(code)`,
  /* a maker by their three characters: when first and last seen, how many sent, the stage they were at (for the approval page only) */
  `CREATE TABLE IF NOT EXISTS makers (who TEXT PRIMARY KEY, first INTEGER NOT NULL, last INTEGER NOT NULL, posts INTEGER NOT NULL DEFAULT 0, stage TEXT)`,
  /* the board: a few words by a maker (shown by their kin, never their code), in one of the journey's four sections, or a reply to one */
  `CREATE TABLE IF NOT EXISTS talk (id TEXT PRIMARY KEY, sec TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, re TEXT, at INTEGER NOT NULL, hidden INTEGER)`,
  `CREATE INDEX IF NOT EXISTS talk_sec ON talk(sec, at)`,
  `CREATE TABLE IF NOT EXISTS printers (id TEXT PRIMARY KEY, name TEXT, paper TEXT, mesh INTEGER DEFAULT 0, auto INTEGER DEFAULT 0, token TEXT, seen INTEGER, created INTEGER)`,
  `CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, printer TEXT NOT NULL, story TEXT, code TEXT, escpos TEXT, mesh TEXT, status TEXT NOT NULL,
     lease INTEGER, tries INTEGER DEFAULT 0, error TEXT, created INTEGER NOT NULL, done INTEGER)`,
  `CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(printer, status, created)`,
  /* a piece's print, found by the piece: the approval page's lists ask it of every piece */
  `CREATE INDEX IF NOT EXISTS jobs_story ON jobs(story, created)`,
  `CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, t INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, slug TEXT UNIQUE, title TEXT NOT NULL, summary TEXT, body TEXT, cat TEXT, links TEXT, day TEXT, status TEXT NOT NULL DEFAULT 'draft', cover BLOB, created INTEGER, updated INTEGER)`,
  `CREATE INDEX IF NOT EXISTS hits_k ON hits(k, t)`,
  /* OpenStreetMap as asked of Overpass, kept a tile at a time for everyone: a tile's elements as JSON, and when they came */
  `CREATE TABLE IF NOT EXISTS osm (k TEXT PRIMARY KEY, body TEXT NOT NULL, at INTEGER NOT NULL)`,
  /* stage 5: the listed places of the human ecology, beyond the ones written into places.js: added on the approval page, or
     suggested by anyone and waiting there until shown */
  `CREATE TABLE IF NOT EXISTS places (id TEXT PRIMARY KEY, n TEXT NOT NULL, cat TEXT, role TEXT, addr TEXT, sub TEXT, url TEXT, what TEXT,
     lat REAL NOT NULL, lng REAL NOT NULL, status TEXT NOT NULL, src TEXT, created INTEGER NOT NULL, decided INTEGER)`,
  `CREATE INDEX IF NOT EXISTS places_status ON places(status, decided)`,
  /* traffic: how many of each thing happened on a day, nothing more (no addresses, no visitors told apart) */
  `CREATE TABLE IF NOT EXISTS traffic (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, k))`,
  /* species: every kind of life the devices have met, told once by the first device to meet it (iNaturalist's id, names, group, mark, a photograph) */
  `CREATE TABLE IF NOT EXISTS species (id INTEGER PRIMARY KEY, n TEXT NOT NULL, cn TEXT, ic TEXT, g TEXT, ph TEXT, first INTEGER NOT NULL)`,
  /* tapes: a loop recorded on the radio, its file kept in R2 for half a moon to be saved from any phone, then cleared */
  /* a card's own pictures, kept in R2 (card/<card>/<slot>): up to ten to turn through, or one behind it; and how fast they turn, how strongly it shows */
  `CREATE TABLE IF NOT EXISTS cardpics (card TEXT NOT NULL, slot INTEGER NOT NULL, type TEXT NOT NULL, bytes INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (card, slot))`,
  `CREATE TABLE IF NOT EXISTS cardset (card TEXT PRIMARY KEY, speed REAL, shade REAL)`,
  `CREATE TABLE IF NOT EXISTS tapes (id TEXT PRIMARY KEY, who TEXT, name TEXT NOT NULL, type TEXT NOT NULL, bytes INTEGER NOT NULL, at INTEGER NOT NULL)`,
  /* CLASS: an island's classes (one document), a student's week ticked, and the code or island a student linked */
  `CREATE TABLE IF NOT EXISTS classes (isle TEXT PRIMARY KEY, doc TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS class_marks (isle TEXT NOT NULL, cls TEXT NOT NULL, sid TEXT NOT NULL, week INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (isle, cls, sid, week))`,
  `CREATE TABLE IF NOT EXISTS class_links (isle TEXT NOT NULL, cls TEXT NOT NULL, sid TEXT NOT NULL, link TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (isle, cls, sid))`,
];
/* SCHEMA_V: the database's version. Raise it by one whenever a table or a column is added below: each database (the live one and the
   preview's) then makes the changes once and keeps the number, and every start after is one read */
const SCHEMA_V = 28;
const readied = new WeakMap();
function ready(db) {
  if (!readied.has(db)) readied.set(db, (async () => {
    const at = await db.prepare("SELECT v FROM settings WHERE k = '~schema'").first().catch(() => null);
    if (!at || +at.v < SCHEMA_V) await upgrade(db, at ? +at.v || 0 : 0);
    /* every partner place has a print queue from the start; a printer joins it when its token is made on the approval page */
    if (PARTNERS.length) await db.batch(PARTNERS.map(p => db.prepare('INSERT OR IGNORE INTO printers (id, name, paper, created, links, two) VALUES (?, ?, ?, ?, ?, 1)').bind(p.id, p.n, p.paper, now(), '*')));
    /* a copy of the site from before the second island's new id may have put its old queue back: an unpaired one goes */
    await db.prepare('DELETE FROM printers WHERE id = ? AND token IS NULL').bind(['pic', 'kles'].join('')).run();
    await numberPrinters(db);
  })().catch(e => { readied.delete(db); throw e; }));
  return readied.get(db);
}
async function upgrade(db, was = 0) {
    await db.batch(SCHEMA.map(q => db.prepare(q)));
    /* live: shown online on the map, switched on the approval page (a column added after the first release) */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN live INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
    /* star: a story the approval page holds up, first on the board */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN star INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
    /* who: the maker's three characters; gone: when its maker took it down (off the site, still all here on the approval page) */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN who TEXT').run(); } catch (e) { /* already there */ }
    try { await db.prepare('ALTER TABLE stories ADD COLUMN gone INTEGER').run(); } catch (e) { /* already there */ }
    /* thumb: a small one-bit picture of the print, "w,h,base64", for the touch screen to show while it waits */
    try { await db.prepare('ALTER TABLE jobs ADD COLUMN thumb TEXT').run(); } catch (e) { /* already there */ }
    /* the same small picture kept on the piece itself, so one sent with no printer still shows in admin */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN thumb TEXT').run(); } catch (e) { /* already there */ }
    /* note: a test slip's record for the approval page's test log (its number, every setting, what each letter was, a small picture), kept after its bytes go */
    try { await db.prepare('ALTER TABLE jobs ADD COLUMN note TEXT').run(); } catch (e) { /* already there */ }
    /* version 20. bench: a ghost's parts and the cables between them, as its bench left them (spec/parts) */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN bench TEXT').run(); } catch (e) { /* already there */ }
    /* origin: where a story came from, for the approval page only: the page, the city and country Cloudflare saw (never the address), phone or computer, the stage, its mesh line */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN origin TEXT').run(); } catch (e) { /* already there */ }
    /* full: its full-size photograph is kept in Cloudflare's storage (R2, bound as MEDIA), for the approval page only */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN full INTEGER').run(); } catch (e) { /* already there */ }
    /* lv: the furthest a maker's journey has reached (0 to 4), so a code typed on another phone brings it back */
    try { await db.prepare('ALTER TABLE makers ADD COLUMN lv INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
    /* kin: each maker's own species and mark, handed out in turn so no two share one (0, 1, 2 ...) */
    try { await db.prepare('ALTER TABLE makers ADD COLUMN kin INTEGER').run(); } catch (e) { /* already there */ }
    /* printed: when a printer first printed something of this maker's. Only a code a printer has given opens the talk (a save never
       does). Those already printed for, by what is still kept, keep it */
    try { await db.prepare('ALTER TABLE makers ADD COLUMN printed INTEGER').run();
      await db.prepare("UPDATE makers SET printed = last WHERE printed IS NULL AND who IN (SELECT s.who FROM stories s WHERE s.who IS NOT NULL AND (s.stage = 'booth' OR s.id IN (SELECT story FROM jobs WHERE status = 'printed') OR (s.dest != '' AND s.dest != 'mesh' AND s.status = 'shown')))").run(); } catch (e) { /* already there */ }
    /* k: what a word in the talk is for: said, a swap, or sharing */
    try { await db.prepare('ALTER TABLE talk ADD COLUMN k TEXT').run(); } catch (e) { /* already there */ }
    /* art: the poster as designed, kept in R2 (its size), for the wall of posters; quiet: its talk closed on the approval page */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN art INTEGER').run(); } catch (e) { /* already there */ }
    try { await db.prepare('ALTER TABLE stories ADD COLUMN quiet INTEGER').run(); } catch (e) { /* already there */ }
    /* version 3. grp: the portfolio group a piece is filed under on the approval page (kept here; not on the site yet) */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN grp TEXT').run(); } catch (e) { /* already there */ }
    /* can: what a printer's receiver says it can do besides print ('off'); off: when TURN OFF was pressed for it */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN can TEXT').run(); } catch (e) { /* already there */ }
    /* warm: when someone last set out towards a print (the make step), so the printers ask quickly for a while */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN warm INTEGER').run(); } catch (e) { /* already there */ }
    try { await db.prepare('ALTER TABLE printers ADD COLUMN off INTEGER').run(); } catch (e) { /* already there */ }
    /* touch: the hash of a small touch screen's token; while set, that screen is where a held slip is printed or squashed */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN touch TEXT').run(); } catch (e) { /* already there */ }
    try { await db.prepare('ALTER TABLE printers ADD COLUMN touch_seen INTEGER').run(); } catch (e) { /* already there */ }
    /* the Wi-Fi each is on and how strongly, as each last said (JSON: { n, rssi, at }); and a Wi-Fi setup asked for */
    for (const col of ['net TEXT', 'touch_net TEXT', 'wifi INTEGER', 'upd INTEGER', 'rst INTEGER']) { try { await db.prepare(`ALTER TABLE printers ADD COLUMN ${col}`).run(); } catch (e) { /* already there */ } }
    try { await db.prepare('ALTER TABLE printers ADD COLUMN refused TEXT').run(); } catch (e) { /* already there */ }
    /* two: an island granted two-way. novel.global may always use an island's printer; two-way lets the island's own experiences print on novel.global's too */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN two INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
    /* version 6. number: its island number on the novel.global network (numberPrinters) */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN number INTEGER').run(); } catch (e) { /* already there */ }
    /* version 7. owner: the hash of the island keeper's key (handed over once, at pairing); self: it joined by itself, while joining was open */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN owner TEXT').run(); } catch (e) { /* already there */ }
    try { await db.prepare('ALTER TABLE printers ADD COLUMN self INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
    /* version 8. links: the connections it has switched on (LINKS, or * for all). novel.global's printers and the starting ones have every one, and two-way */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN links TEXT').run(); } catch (e) { /* already there */ }
    await db.prepare("UPDATE printers SET links = '*', two = 1 WHERE links IS NULL AND COALESCE(self, 0) = 0").run();
    /* version 2. pic, cov: a photograph or a portfolio cover kept in R2 (its size), no longer inside the database */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN pic INTEGER').run(); } catch (e) { /* already there */ }
    try { await db.prepare('ALTER TABLE posts ADD COLUMN cov INTEGER').run(); } catch (e) { /* already there */ }
    /* version 11. the second island takes its new id and name, wherever either was written down, and the first three their names and numbers */
    { const was = ['pic', 'kles'].join(''), Was = was[0].toUpperCase() + was.slice(1), to = 'milkbar', run = async (q, ...a) => { try { await db.prepare(q).bind(...a).run(); } catch (e) { /* no such table yet */ } };
      if (await db.prepare('SELECT 1 FROM printers WHERE id = ?').bind(was).first()) {
        await run('DELETE FROM printers WHERE id = ? AND token IS NULL', to);
        if (!(await db.prepare('SELECT 1 FROM printers WHERE id = ?').bind(to).first())) {
          await run('UPDATE printers SET id = ? WHERE id = ?', to, was);
          for (const [t, c] of [['jobs', 'printer'], ['stories', 'dest'], ['cardpics', 'card'], ['cardset', 'card'], ['passes', 'island'], ['asks', 'island'], ['pairs', 'printer']]) await run(`UPDATE ${t} SET ${c} = ? WHERE ${c} = ?`, to, was); } }
      await run("UPDATE printers SET name = 'Milk Bar' WHERE id = ?", to);
      await run("UPDATE printers SET name = 'Dead Tree' WHERE name = 'ISLAND CE40'");
      await run("UPDATE settings SET v = REPLACE(REPLACE(REPLACE(v, ?, 'Milk Bar'), ?, 'Milk Bar'), ?, ?) WHERE k IN ('pops', 'isles', 'cards', 'printq', 'curations')", Was + ' Milk Bar', Was, was, to);
      await run('UPDATE stories SET origin = REPLACE(origin, ?, ?) WHERE origin LIKE ?', `"pop":"${was}"`, `"pop":"${to}"`, `{"pop":"${was}"%`);
      await run("UPDATE places SET n = 'Milk Bar', url = '' WHERE n = ?", Was + ' Milk Bar');
      const dead = await db.prepare("SELECT id FROM printers WHERE name = 'Dead Tree' ORDER BY created LIMIT 1").first().catch(() => null);
      for (const [id, n] of [[to, 2], [dead && dead.id, 3]]) { if (!id || !(await db.prepare('SELECT 1 FROM printers WHERE id = ? AND token IS NOT NULL').bind(id).first().catch(() => null))) continue;
        const top = (await db.prepare('SELECT max(number) AS n FROM printers').first()).n || 3;
        await run('UPDATE printers SET number = ? WHERE number = ? AND id != ?', Math.max(top, 3) + 1, n, id); await run('UPDATE printers SET number = ? WHERE id = ?', n, id); } }
    /* version 13. keep: until when a maker's code is kept. New, two weeks; each thing made or saved, a month from then. Codes already
       here are given a month from this upgrade, so none is lost the day it lands */
    try { await db.prepare('ALTER TABLE makers ADD COLUMN keep INTEGER').run(); await db.prepare('UPDATE makers SET keep = ? WHERE keep IS NULL').bind(now() + KEEP.made).run(); } catch (e) { /* already there */ }
    /* version 14. Each island's own: gap (seconds between one person's prints; empty, the site's), pack (which cards), ways (how its passes
       are given), mods (codes that help run it). Each maker's animal (their second key, never shown) and when their home key was first given */
    for (const q of ['ALTER TABLE printers ADD COLUMN gap INTEGER', 'ALTER TABLE printers ADD COLUMN pack TEXT', 'ALTER TABLE printers ADD COLUMN ways TEXT', 'ALTER TABLE printers ADD COLUMN mods TEXT', 'ALTER TABLE makers ADD COLUMN animal INTEGER', 'ALTER TABLE makers ADD COLUMN claimed INTEGER']) { try { await db.prepare(q).run(); } catch (e) { /* already there */ } }
    /* version 15. An island's use for its stamps (v0.7 D): a class roll or a shop's card, and how many stamps make one */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN use TEXT').run(); } catch (e) { /* already there */ }
    /* version 16. here: a story sent by a code stamped at an island that day, a person who was there (never which island) */
    try { await db.prepare('ALTER TABLE stories ADD COLUMN here INTEGER').run(); } catch (e) { /* already there */ }
    /* version 17. joins: an island's joins (its prints echoed to other islands, or sent only there; another island's cards mirrored);
       ghost: an island with no printer yet, its paper drawn by its twin until a printer is added */
    for (const q of ['ALTER TABLE printers ADD COLUMN joins TEXT', 'ALTER TABLE printers ADD COLUMN ghost INTEGER DEFAULT 0']) { try { await db.prepare(q).run(); } catch (e) { /* already there */ } }
    /* version 18. home: an island's own home (its main cards in order, which nines stand and which of their cards, and its label) */
    try { await db.prepare('ALTER TABLE printers ADD COLUMN home TEXT').run(); } catch (e) { /* already there */ }
    /* version 23. via: how a code was made real, 'ghost' when a ghost island's set-up gave it (else by a print); gave: the code a ghost
       gave, once it was switched on and paired */
    for (const q of ['ALTER TABLE makers ADD COLUMN via TEXT', 'ALTER TABLE printers ADD COLUMN gave TEXT', 'ALTER TABLE printers ADD COLUMN kept TEXT']) { try { await db.prepare(q).run(); } catch (e) { /* already there */ } }
    /* version 22. test_of: a TEST, the ghost a real island keeps beside it (that island's id); moves: the real island's last five MOVEs, each with what it took the place of, for UNDO */
    for (const q of ['ALTER TABLE printers ADD COLUMN test_of TEXT', 'ALTER TABLE printers ADD COLUMN moves TEXT']) { try { await db.prepare(q).run(); } catch (e) { /* already there */ } }
    /* version 21. GREY 16 ORDER 2 is every photograph's default (photo test 2, B): the saved print settings let go of their dots, their
       grey order and the photograph tweaks made for dots, once; the set, words, speed and curve stay */
    if (was && was < 21) { try { const r = await db.prepare("SELECT v FROM settings WHERE k = 'printq'").first(); const q = r && r.v ? JSON.parse(r.v) : null;
      if (q && typeof q === 'object') { for (const k of ['dither', 'order', 'gamma', 'sharpen', 'local', 'contrast', 'clip']) delete q[k]; await db.prepare("UPDATE settings SET v = ? WHERE k = 'printq'").bind(JSON.stringify(q)).run(); } } catch (e) { /* none saved */ } }
    /* version 28. an island a trial run paired by mistake, on for two minutes and never printed to: that one only, known by its id, its number and when it was made */
    if (was && was < 28) { try { const r = await db.prepare("SELECT id FROM printers WHERE id = 'kines-2' AND number = 4 AND self = 1 AND created BETWEEN 1798284420000 AND 1798284780000 AND NOT EXISTS (SELECT 1 FROM jobs WHERE printer = 'kines-2') AND NOT EXISTS (SELECT 1 FROM stories WHERE dest = 'kines-2')").first();
      if (r) await pairs(db); if (r) await db.batch([db.prepare('DELETE FROM pairs WHERE printer = ?').bind(r.id), db.prepare('DELETE FROM printers WHERE id = ?').bind(r.id)]); } catch (e) { /* nothing to let go of */ } }
    await db.prepare("INSERT INTO settings (k, v) VALUES ('~schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(SCHEMA_V)).run();
}
/* each printer's island number, given the first time it is paired, in that order: novel.global's own is 1, the islands 2 and up. It stays
   through unpairing and is never given again; ISLAND N on the approval page sets it by hand */
async function numberPrinters(db) {
  await db.prepare("UPDATE printers SET number = 1 WHERE id = 'novelglobal' AND number IS NULL").run();
  const { results } = await db.prepare("SELECT id FROM printers WHERE number IS NULL AND token IS NOT NULL AND id != 'novelglobal' ORDER BY created, id").all(); if (!results.length) return;
  let n = Math.max(1, (await db.prepare("SELECT max(COALESCE((SELECT max(number) FROM printers), 0), COALESCE((SELECT CAST(v AS INTEGER) FROM settings WHERE k = '~number'), 0)) AS n").first()).n || 0);
  await db.batch(results.map(r => db.prepare('UPDATE printers SET number = ? WHERE id = ?').bind(++n, r.id)));
}
/* a preview keeps to its own database, so testing never reaches real stories or a real printer */
/* ───────── staying inside Cloudflare's free allowances. Each copy of the Worker counts its requests and the rows it writes, and adds
   them to the day's count about once a minute (one write, not one a request). Past six tenths of a day's allowance the site goes
   calm (the printers ask less often); past eight and a half it rests (talk and new places wait for tomorrow, printing goes on) ───────── */
const CAP = { req: 100e3, w: 100e3, r2: 10e9 };   // the Workers free plan's requests a day, D1's rows written a day, R2's free storage
const USE = { day: '', req: 0, w: 0, keys: {}, at: 0, sum: { req: 0, w: 0 }, level: 0, warmAt: 0 };
const levelOf = () => { const r = Math.max((USE.sum.req + USE.req) / CAP.req, (USE.sum.w + USE.w) / CAP.w); return r >= 0.85 ? 2 : r >= 0.6 ? 1 : 0; };
const metered = new WeakMap();
function meterOf(db) {
  if (!db) return db; if (metered.has(db)) return metered.get(db);
  const add = r => { USE.w += (r && r.meta && r.meta.rows_written) || 0; return r; };
  try { const SP = Object.getPrototypeOf(db.prepare('SELECT 1')); if (!SP.__ng) { const run = SP.run; SP.run = async function (...a) { return add(await run.apply(this, a)); }; SP.__ng = true; } } catch (e) { /* uncounted */ }
  const m = new Proxy(db, { get(t, k) { if (k === 'batch') return async s => { const r = await t.batch(s); (r || []).forEach(add); return r; }; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
  metered.set(db, m); return m;
}
const dbOf = env => meterOf((PREVIEW && env.DB_PREVIEW) || env.DB);
function settle(env, ctx, force) {
  const db = dbOf(env), t = now(), day = new Date(t).toISOString().slice(0, 10);
  if (USE.day !== day) { if (USE.day) force = true; }
  if (!db || (!force && (!ctx || t - USE.at < 60e3))) return;
  const d = USE.day || day, rows = { ...USE.keys, '~req': USE.req, '~w': USE.w }; USE.keys = {}; USE.req = 0; USE.w = 0; USE.at = t;
  if (USE.day !== day) { USE.day = day; USE.sum = { req: 0, w: 0 }; }
  const p = (async () => { try { await ready(db);
    const up = Object.entries(rows).filter(([, n]) => n > 0).map(([k, n]) => db.prepare('INSERT INTO traffic (day, k, n) VALUES (?, ?, ?) ON CONFLICT(day, k) DO UPDATE SET n = n + excluded.n').bind(d, k, n));
    if (up.length) await db.batch(up);
    const { results } = await db.prepare("SELECT k, n FROM traffic WHERE day = ? AND k IN ('~req', '~w')").bind(day).all();
    for (const r of results) USE.sum[r.k.slice(1)] = r.n; USE.level = levelOf();
  } catch (e) { /* counted next time */ } })();
  if (ctx) ctx.waitUntil(p); return p;
}
/* how long a printer or its screen waits before asking again: quick while someone is on their way to print (or a slip waits), slow otherwise */
const waitOf = (p, busy) => { const L = Math.max(USE.level, levelOf()), warm = busy || (p.warm && now() - p.warm < 5 * 60e3); return warm ? [2, 4, 8][L] : [20, 60, 120][L]; };

/* ───────── small tools ───────── */
const enc = new TextEncoder();
async function sha256(s) { const d = await crypto.subtle.digest('SHA-256', enc.encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const rid = (n = 16) => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };
async function same(a, b) { const [x, y] = await Promise.all([sha256(String(a)), sha256(String(b))]); return crypto.subtle.timingSafeEqual ? crypto.subtle.timingSafeEqual(enc.encode(x), enc.encode(y)) : x === y; }
const bearer = req => (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
const b64ok = (s, max) => typeof s === 'string' && s.length <= max && /^[A-Za-z0-9+/=_-]*$/.test(s);
/* a print and nothing else, the same rule as the island program's own (kit/island/shelf.go), QR codes and the code page beside it: pictures (GS v 0, or
   the greys of GS ( L kept in working memory and printed), text, feeds, alignment, speed and head parts, a cut. Never stored settings, never a stored
   picture, never a command it does not know; and never more than about five metres of paper. Read command by command, never searched: a picture's own
   dots can look like anything */
const PAPER_MAX = 40000, CUTS_MAX = 60;
function slipOk(s) { let b; try { b = atob(s); } catch (e) { return false; } const n = b.length, c = i => b.charCodeAt(i), le = i => c(i) | c(i + 1) << 8;
  let i = 0, rows = 0, cuts = 0, h = 1, w = 1, wait = 0, mod = 3;
  while (i < n) { const x = c(i);
    if (x === 0x0A || x === 0x0D) { rows += 30 * h; i++; }
    else if (x >= 0x20 && x !== 0x7F) { rows += 0.7 * h * w; i++; }
    else if (x === 0x1B) { const k = c(i + 1); if (k === 0x40) { h = w = 1; i += 2; continue; }
      if (![0x61, 0x64, 0x4D, 0x45, 0x21, 0x2D, 0x4A, 0x74].includes(k) || i + 2 >= n) return false; const v = c(i + 2);
      if (k === 0x64) rows += 30 * h * v; else if (k === 0x4A) rows += v; else if (k === 0x21) { h = v & 0x10 ? 2 : 1; w = v & 0x20 ? 2 : 1; } i += 3; }
    else if (x === 0x1D) { const k = c(i + 1);
      if (k === 0x76) { const m = c(i + 3); if (i + 8 > n || c(i + 2) !== 0x30 || !(m <= 3 || (m >= 0x30 && m <= 0x33))) return false; const bw = le(i + 4), y = le(i + 6); if (!bw || bw > 128 || !y) return false; rows += y * (m & 2 ? 2 : 1); i += 8 + bw * y; if (i > n) return false; }
      else if (k === 0x56) { const m = c(i + 2); if ([0, 1, 0x30, 0x31].includes(m)) i += 3; else if (m === 0x41 || m === 0x42) { if (i + 3 >= n) return false; rows += c(i + 3); i += 4; } else return false; if (++cuts > CUTS_MAX) return false; }
      else if (k === 0x21) { if (i + 2 >= n) return false; h = (c(i + 2) & 7) + 1; w = (c(i + 2) >> 4 & 7) + 1; i += 3; }
      else if (k === 0x28) { if (i + 5 > n) return false; const f = c(i + 2), len = le(i + 3), p = i + 5; if (len < 2 || p + len > n) return false;
        if (f === 0x4B) { if (len !== 2 || (c(p) !== 0x32 && c(p) !== 0x61)) return false; }
        else if (f === 0x4C) { if (c(p) !== 0x30) return false; if (c(p + 1) === 0x70) { if (len < 10) return false; wait = Math.max(wait, le(p + 8) * Math.max(1, c(p + 4))); } else if (c(p + 1) === 0x32) { rows += wait; wait = 0; } else return false; }
        else if (f === 0x6B) { const g = c(p + 1); if (c(p) !== 0x31 || ![0x41, 0x43, 0x45, 0x50, 0x51].includes(g)) return false; if (g === 0x43) mod = c(p + 2) || 3; if (g === 0x51) rows += 60 * mod; }
        else return false; i = p + len; }
      else return false; }
    else return false;
    if (rows > PAPER_MAX) return false; }
  return n > 0; }
/* an upload's original file, as it came (a photograph of any of the usual kinds), with its kind */
function dataFile(s, max) { const m = typeof s === 'string' && s.match(/^data:(image\/(?:jpeg|png|webp|heic|heif|gif|avif));base64,([A-Za-z0-9+/=]+)$/); if (!m || m[2].length > max) return null; const bin = atob(m[2]); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return { bytes: out, type: m[1] }; }
function dataURL(s, max = LIMIT.photo) { const m = typeof s === 'string' && s.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/); if (!m || m[1].length > max) return null; const bin = atob(m[1]); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out[0] === 0xFF && out[1] === 0xD8 ? out : null; }
async function body(req, max = LIMIT.body) {
  const n = +(req.headers.get('content-length') || 0); if (n > max) throw Object.assign(new Error('too large'), { status: 413 });
  const t = await req.text(); if (t.length > max) throw Object.assign(new Error('too large'), { status: 413 });
  try { return JSON.parse(t || '{}'); } catch (e) { throw Object.assign(new Error('not json'), { status: 400 }); }
}
/* one print a minute for each person: it takes time to make, and the paper is for art. Their code if they have one, else their address under the daily hash. The seconds left, or 0 */
async function printGap(db, env, req, who, set, P) { const sec = P && P.gap != null ? +P.gap : +(await settingsOf(db)).printGap || 0; if (!sec) return 0; const GAP = sec * 1000;
  const ip = req.headers.get('cf-connecting-ip') || 'local'; const day = new Date().toISOString().slice(0, 10); const t0 = now();
  const sk = typeof set === 'string' && /^[A-Za-z0-9]{6,24}$/.test(set) ? `gapset:${set}` : null;
  if (sk) { const g = await db.prepare('SELECT count(*) AS n, min(t) AS t FROM hits WHERE k = ? AND t > ?').bind(sk, t0 - 600e3).first(); if (g && g.n > 0 && g.n < 12 && g.t > t0 - 180e3) { await db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(sk, t0).run(); return 0; } }
  const ks = [who ? `gap:${who}` : `gap:${(await sha256(`${ip}|${day}|${env.ADMIN_KEY || ''}|gap`)).slice(0, 24)}`], t = now();
  const r = await db.prepare(`SELECT max(t) AS t FROM hits WHERE k IN (${ks.map(() => '?').join(',')}) AND t > ?`).bind(...ks, t - GAP).first(); if (r && r.t) return Math.ceil((r.t + GAP - t) / 1000);
  if (sk) ks.push(sk); await db.batch(ks.map(k => db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(k, t))); return 0; }
/* how often a visitor has asked: counted under a hash that changes daily, kept an hour */
async function tooMany(db, env, req, kind, max, windowMs) {
  const ip = req.headers.get('cf-connecting-ip') || 'local'; const day = new Date().toISOString().slice(0, 10);
  const k = `${kind}:${(await sha256(`${ip}|${day}|${env.ADMIN_KEY || ''}|direct-action`)).slice(0, 24)}`; const t = now();
  const { n } = await db.prepare('SELECT count(*) AS n FROM hits WHERE k = ? AND t > ?').bind(k, t - windowMs).first();
  if (n >= max) return true;
  await db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(k, t).run(); return false;
}
/* where a request comes from: its address, or for the long kind the half that names the household */
const whereOf = req => { const ip = req.headers.get('cf-connecting-ip') || 'local'; if (!ip.includes(':') || ip.includes('.')) return ip; const [a, b] = ip.split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : [];
  return (b === undefined ? x : [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill('0'), ...y]).slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(':'); };
/* codes and passwords that were not right, by how many different ones came from one place: [how many, for how long]. The same one again counts once, so a
   page left open with an old one runs nothing out. Past the number nothing from there is taken until the time is up. A phone holding its code's home key
   is never counted. Kept as every count here is: hashed, for the hour */
const GUESS = { admin: [10, 10 * 60e3], edit: [15, 10 * 60e3], code: [12, H], home: [6, H], ask: [120, H], read: [300, H], class: [120, 10 * 60e3], name: [12, 10 * 60e3], isle: [60, 10 * 60e3] };
/* of: the one thing tried (a student's name), where each has a share of its own */
const guessAt = async (env, req, kind, of) => `g.${kind}:${(await sha256(`${whereOf(req)}|${new Date().toISOString().slice(0, 10)}|${env.ADMIN_KEY || ''}|guess${of ? '|' + of : ''}`)).slice(0, 24)}:`;
const guessOne = async (env, req, kind, what, of) => (await guessAt(env, req, kind, of)) + (await sha256(`${what}|${env.ADMIN_KEY || ''}|${kind}`)).slice(0, 12);
async function guessNote(db, env, req, kind, what, of) { const k = await guessOne(env, req, kind, what, of), t = now(); await db.prepare('INSERT INTO hits (k, t) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM hits WHERE k = ? AND t > ?)').bind(k, t, k, t - GUESS[kind][1]).run(); }
/* more: this one is written down already, before it was looked at */
async function guessShut(db, env, req, kind, more, of) { const h = await guessAt(env, req, kind, of), { n } = await db.prepare('SELECT count(DISTINCT k) AS n FROM hits WHERE k > ? AND k < ? AND t > ?').bind(h, h + '~', now() - GUESS[kind][1]).first(); return n >= GUESS[kind][0] + (more ? 1 : 0); }
/* a code about to be used: true when this place has had its share. guessRight lets go of it once it proves right */
async function guessCode(db, env, req, kind, who) { if (await holdsHome(env, req, who)) return false; await guessNote(db, env, req, kind, who); return guessShut(db, env, req, kind, true); }
const guessRight = async (db, env, req, kind, who) => db.prepare('DELETE FROM hits WHERE k = ?').bind(await guessOne(env, req, kind, who)).run();
const holdsHome = async (env, req, who, k) => { const h = k || req.headers.get('x-home') || ''; return !!codeKey(env) && /^[0-9a-f]{16}$/.test(h) && same(h, await homeKey(env, who)); };
/* a print waiting for its printer is let go a day after it was sent, approved or last tried; one waiting for approval is kept a week, the newest twenty of
   each printer, and after its first day holds no place in the queue */
const HOLD = { for: 7 * DAY, n: 20 };
const stale = t => `max(created, COALESCE(lease, 0)) < ${t - DAY}`;
const inQueue = (a = '') => `(${a}status IN ('queued', 'printing') OR (${a}status = 'held' AND ${a}created > ${now() - DAY}))`;
/* the housekeeping runs after an answer has gone, never before one: once in five minutes for the whole site (~tidy says when it last ran) */
const TIDY = 5 * 60e3; let tidyAt = 0;
function tidyUp(db, env, ctx, soon) { const t = now(); if (!soon && t - tidyAt < TIDY) return; tidyAt = t;
  const p = (async () => { const r = await db.prepare("INSERT INTO settings (k, v) VALUES ('~tidy', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE CAST(v AS INTEGER) < ? OR CAST(v AS INTEGER) > ?").bind(String(t), t - TIDY, t + TIDY).run(); if (r.meta && r.meta.changes) await tidy(db, env); })().catch(() => { /* the next one */ });
  if (ctx) ctx.waitUntil(p); }
/* a farm's slip waits six hours for its printer, then goes */
const FARM_FOR = 6 * H, FARM_OLD = "UPDATE jobs SET status = 'expired', escpos = NULL, done = ? WHERE code = 'FARM' AND status IN ('queued', 'printing', 'held') AND created < ?";
/* the housekeeping: what has waited too long goes, and what was printed keeps only its status */
async function tidy(db, env) {
  const t = now(); await tapesGo(db, env); await codesGo(db, t); if (env.MEDIA) await pinBytes(db, env).catch(() => 0);
  await db.batch([
    db.prepare('DELETE FROM hits WHERE t < ?').bind(t - H),
    db.prepare(`UPDATE jobs SET status = 'expired', escpos = NULL, mesh = NULL, done = ? WHERE status IN ('queued', 'printing') AND ${stale(t)}`).bind(t),
    db.prepare("UPDATE jobs SET status = 'expired', escpos = NULL, mesh = NULL, done = ? WHERE status = 'held' AND created < ? AND (story IS NULL OR created < ? OR (SELECT count(*) FROM jobs h WHERE h.printer = jobs.printer AND h.status = 'held' AND h.created > jobs.created) >= ?)").bind(t, t - DAY, t - HOLD.for, HOLD.n),
    db.prepare(FARM_OLD).bind(t, t - FARM_FOR),
    db.prepare("UPDATE jobs SET escpos = NULL, mesh = NULL WHERE status IN ('printed', 'failed', 'expired') AND escpos IS NOT NULL"),
    db.prepare('DELETE FROM jobs WHERE done IS NOT NULL AND done < ?').bind(t - 7 * DAY),
    db.prepare("DELETE FROM stories WHERE status IN ('waiting', 'refused', 'deleted') AND created < ?").bind(t - 365 * DAY),
    db.prepare('DELETE FROM traffic WHERE day < ?').bind(new Date(t - 400 * DAY).toISOString().slice(0, 10)),
    db.prepare('DELETE FROM osm WHERE at < ?').bind(t - 45 * DAY),
    db.prepare("DELETE FROM places WHERE status IN ('waiting', 'refused', 'deleted') AND created < ?").bind(t - 365 * DAY),
  ]);
}

async function codesGo(db, t) {
  const { results } = await db.prepare('SELECT who FROM makers WHERE COALESCE(keep, first + ?) < ? LIMIT 200').bind(KEEP.fresh, t).all(); if (!results.length) return 0;
  const ops = []; for (const { who } of results) { ops.push(db.prepare('UPDATE stories SET who = NULL WHERE who = ?').bind(who), db.prepare('UPDATE tapes SET who = NULL WHERE who = ?').bind(who), db.prepare('DELETE FROM makers WHERE who = ?').bind(who)); }
  await db.batch(ops); try { await linkTable(db); await db.batch(results.map(({ who }) => db.prepare('DELETE FROM links WHERE who = ?').bind(who))); } catch (e) { /* no links */ }
  await stampTable(db); await db.batch(results.map(({ who }) => db.prepare('DELETE FROM stamps WHERE who = ?').bind(who)));
  return results.length; }
/* ───────── what the public sees ───────── */
const storyOut = r => ({ id: r.id, code: r.code, kind: r.kind, body: r.body, photo: !!r.has_photo, dest: r.dest || '', at: r.decided || r.created, star: !!r.star, printed: r.printed || 0, ...(r.here ? { here: true } : {}) });
const PUBLIC_COLS = "id, code, kind, body, dest, created, decided, (photo IS NOT NULL OR pic IS NOT NULL) AS has_photo, star, here, (SELECT count(*) FROM jobs j WHERE j.story = stories.id AND j.status = 'printed') AS printed";

async function listStories(db, url) {
  const sb = await seenBy(db, url); if (!sb.all && !sb.isle) return json({ stories: [], at: now() });
  const since = Math.max(0, +(url.searchParams.get('since') || 0));
  const { results } = await db.prepare(`SELECT ${PUBLIC_COLS} FROM stories WHERE status = 'shown' AND gone IS NULL AND kind NOT IN ('example', 'message', 'play') AND decided > ?${sb.isle ? ' AND dest = ?' : ''} ORDER BY decided DESC LIMIT 200`).bind(since, ...(sb.isle ? [sb.isle] : [])).all();
  return json({ stories: results.map(storyOut), at: now() });
}
/* the example board everyone sees: the latest one approved, or none (then the example built into the site stands) */
async function exampleBoard(db) {
  const r = await db.prepare("SELECT body, decided FROM stories WHERE kind = 'example' AND status = 'shown' ORDER BY decided DESC LIMIT 1").first();
  let board = null; try { board = r ? JSON.parse(r.body) : null; } catch (e) { board = null; }
  return json({ board, at: r ? r.decided : 0 });
}
async function oneStory(db, code, url) {
  const sb = await seenBy(db, url); if (!sb.all && !sb.isle) return fail(404, 'not found');
  const r = await db.prepare(`SELECT ${PUBLIC_COLS} FROM stories WHERE status = 'shown' AND gone IS NULL AND kind NOT IN ('message', 'play') AND code = ?${sb.isle ? ' AND dest = ?' : ''} ORDER BY decided DESC LIMIT 1`).bind(code, ...(sb.isle ? [sb.isle] : [])).first();
  return r ? json({ story: storyOut(r) }) : fail(404, 'not found');
}
async function photo(db, env, id, any, url) {
  const r = await db.prepare(`SELECT photo, pic, status, kind, gone, dest FROM stories WHERE id = ?`).bind(id).first(); const sb = any ? {} : await seenBy(db, url);
  if (!r || !(r.photo || r.pic) || (!any && (r.status !== 'shown' || r.gone || r.kind === 'message' || !(sb.all || (sb.isle && r.dest === sb.isle))))) return fail(404, 'not found');
  const o = !r.photo && env.MEDIA ? await env.MEDIA.get(photoKey(id)) : null; if (!r.photo && !o) return fail(404, 'not found');
  return new Response(o ? o.body : new Uint8Array(r.photo), { headers: { 'content-type': 'image/jpeg', 'cache-control': any ? 'no-store' : 'public, max-age=3600', 'x-content-type-options': 'nosniff' } });
}
/* a maker's own, by their three characters: what they sent (the words only of what is on the site), and taking one down.
   Taken down is off the site only: the approval page keeps it as it was. Asked too often from one place, it waits */
/* a maker's kin, given if they have none yet (makers from before kin, or one only known by a code typed) */
async function kinOf(db, who) {
  let mk = await db.prepare('SELECT lv, kin, printed, via FROM makers WHERE who = ?').bind(who).first(); if (!mk) return null;
  if (mk.kin == null) { await db.prepare('UPDATE makers SET kin = (SELECT COALESCE(MAX(kin), -1) + 1 FROM makers) WHERE who = ? AND kin IS NULL').bind(who).run(); mk = await db.prepare('SELECT lv, kin, printed, via FROM makers WHERE who = ?').bind(who).first(); }
  return mk;
}
/* the board: the latest of a section (or all), each by its maker's kin; written only with a code a print gave (a maker the site knows) */
const SECS = ['notice', 'story', 'make', 'print'];
const POSTER_SEC = /^p\.DA-[0-9A-HJKMNP-TV-Z]{4}$/, SONG_SEC = /^p\.S-[0-9a-z]{6}$/, CARD_SEC = /^c\.[a-z0-9-]{1,24}\.(open|help|show|make)$/;
/* a talk's place: a step, or a poster shown on the site (never a private message, never one taken down); its own maker can
   always talk on it, shown or still a draft */
async function secOf(db, s, who) {
  if (SECS.includes(s) || SONG_SEC.test(s || '') || CARD_SEC.test(s || '')) return s;   // every card's own rooms, the steps and a song's art: anyone with a code
  if (!POSTER_SEC.test(s || '')) return null;
  if (who && (await db.prepare("SELECT 1 AS k FROM stories WHERE code = ? AND who = ? AND gone IS NULL AND kind != 'message'").bind(s.slice(2), who).first())) return s;
  if (!(await madeOn(db))) return null;
  return (await db.prepare("SELECT 1 AS k FROM stories WHERE code = ? AND status = 'shown' AND gone IS NULL AND quiet IS NULL AND kind != 'message'").bind(s.slice(2)).first()) ? s : null;
}
const TALK_K = ['swap', 'share', 'spot'];
/* a code a printer has given: the talk is read and written only with one */
/* a code unused is let go: two weeks from when it was given, unless something is made or saved with it (each one keeps it a month from then) */
const KEEP = { fresh: 14 * DAY, made: 30 * DAY };
const keepMade = (db, who) => db.prepare('UPDATE makers SET keep = max(COALESCE(keep, 0), ?) WHERE who = ?').bind(now() + KEEP.made, who);
async function coded(db, who) { if ((await settingsOf(db)).allOpen) return true; return !!(await db.prepare('SELECT 1 AS k FROM makers WHERE who = ? AND printed IS NOT NULL').bind(who).first()); }
async function talkList(db, env, req, url) {
  const s = url.searchParams.get('s'), who = url.searchParams.get('who') || ''; if (!WHO.test(who)) return fail(400, 'talk');
  if (await tooMany(db, env, req, 'talkr', 120, 10 * 60e3)) return fail(429, 'too many');
  const sec = await secOf(db, s, who); if (!sec) return fail(400, 'talk');
  if (!(await coded(db, who))) return fail(401, 'code');
  const { results } = await db.prepare(`SELECT t.id, t.sec, t.text, t.re, t.at, t.k, m.kin FROM talk t LEFT JOIN makers m ON m.who = t.who WHERE t.hidden IS NULL${sec ? ' AND t.sec = ?' : ''} ORDER BY t.at DESC LIMIT 80`).bind(...(sec ? [sec] : [])).all();
  return json({ talk: results });
}
/* bot protection (Cloudflare Turnstile, free): a person's token checked once the TURNSTILE_SECRET secret is set; until then everyone passes */
async function human(env, req, tok) {
  if (!env.TURNSTILE_SECRET) return true; if (typeof tok !== 'string' || !tok || tok.length > 2048) return false;
  const f = new FormData(); f.append('secret', env.TURNSTILE_SECRET); f.append('response', tok); const ip = req.headers.get('cf-connecting-ip'); if (ip) f.append('remoteip', ip);
  try { const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: f }); return !!(await r.json()).success; } catch (e) { return false; }
}
/* a preview writes and deletes only under its own preview/ in R2; what it has none of its own of, it reads from the live site's */
const PRE = PREVIEW ? 'preview/' : '';
const r2Get = async (env, key, opt) => { const o = await env.MEDIA.get(PRE + key, opt); return o || !PRE ? o : env.MEDIA.get(key, opt); };
const r2Head = async (env, key) => { const o = await env.MEDIA.head(PRE + key); return o || !PRE ? o : env.MEDIA.head(key); };
const r2Put = (env, key, b, type, opt) => env.MEDIA.put(PRE + key, b, { httpMetadata: { contentType: type }, ...opt });
const r2Del = (env, k) => env.MEDIA.delete(Array.isArray(k) ? k.map(x => PRE + x) : PRE + k);
/* everything under a beginning, this copy's own alone, or with the live site's beside it: { k: the key, n: its size } */
async function r2Keys(env, prefix, both) { const out = new Map(); for (const p of both && PRE ? ['', PRE] : [PRE]) { let cursor; do { const l = await env.MEDIA.list({ prefix: p + prefix, cursor, limit: 1000 }); l.objects.forEach(o => out.set(o.key.slice(p.length), o.size)); cursor = l.truncated ? l.cursor : null; } while (cursor && out.size < 20000); } return [...out].map(([k, n]) => ({ k, n })); }
/* where a story's full photograph is kept in R2; a preview build keeps its own apart */
const mediaKey = id => `${PREVIEW ? 'preview/' : ''}full/${id}.jpg`;
const photoKey = id => `${PREVIEW ? 'preview/' : ''}photo/${id}.jpg`, coverKey = id => `${PREVIEW ? 'preview/' : ''}cover/${id}.jpg`;
/* a piece's small picture for the approval page's tiles, made there once from its photograph or poster */
const smallKey = id => `${PREVIEW ? 'preview/' : ''}small/${id}.jpg`;
/* a photograph into R2 while there is room under the 8 GB kept for it: true once it is there */
async function toR2(db, env, key, bytes) { if (!env.MEDIA || !bytes || (await r2Bytes(db)) + bytes.length >= CAP.r2 * 0.8) return false; try { await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: 'image/jpeg' } }); return true; } catch (e) { return false; } }
/* the photographs still inside the database moved to R2, a few at a time (the approval page's overview asks for it as it refreshes) */
async function movePhotos(db, env, n = 10) {
  if (!env.MEDIA) return 0; let moved = 0;
  const { results: st } = await db.prepare('SELECT id, photo FROM stories WHERE photo IS NOT NULL LIMIT ?').bind(n).all();
  for (const r of st) { const b = new Uint8Array(r.photo); if (await toR2(db, env, photoKey(r.id), b)) { await db.prepare('UPDATE stories SET photo = NULL, pic = ? WHERE id = ?').bind(b.length, r.id).run(); moved++; } }
  const { results: po } = await db.prepare('SELECT id, cover FROM posts WHERE cover IS NOT NULL LIMIT ?').bind(n).all();
  for (const r of po) { const b = new Uint8Array(r.cover); if (await toR2(db, env, coverKey(r.id), b)) { await db.prepare('UPDATE posts SET cover = NULL, cov = ? WHERE id = ?').bind(b.length, r.id).run(); moved++; } }
  return moved;
}
async function talkSay(db, env, req) {
  const b = await body(req); const who = typeof b.who === 'string' ? b.who : '', text = typeof b.text === 'string' ? b.text.trim().slice(0, 280) : '';
  const sec = WHO.test(who) && text ? await secOf(db, b.s, who) : null; if (!sec) return fail(400, 'talk');
  if (levelOf() >= 2) return fail(503, 'resting');
  if (await tooMany(db, env, req, 'talk', 20, 10 * 60e3)) return fail(429, 'too many');
  if (!(await human(env, req, b.cf))) return fail(403, 'human');
  /* only those who have a code already may talk: one a printer has given (kept in check by the limits, the hours and the approval page, which can hide a word) */
  if (!(await coded(db, who))) return fail(401, 'code');
  const mk = await kinOf(db, who); if (!mk) return fail(400, 'talk');
  const re = typeof b.re === 'string' && /^[a-z0-9]{6,24}$/.test(b.re) ? b.re : null, id = rid(), t = now();
  await db.batch([db.prepare('INSERT INTO talk (id, sec, who, text, re, at, k) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, sec, who, text, re, t, TALK_K.includes(b.k) ? b.k : null), db.prepare('UPDATE makers SET last = ? WHERE who = ?').bind(t, who)]);
  return json({ id, kin: mk.kin, at: t }, 201);
}
/* a tape: the loop as recorded (WAV, or what the phone made), up to 16 MB, from a maker's code; kept half a moon, then cleared.
   Its name is the one it is saved under, the same wherever it is saved from */
const TAPE = { bytes: 16e6, keep: 14 * DAY, types: /^audio\/(wav|x-wav|webm|mp4|ogg)$/ };
const tapeKey = id => `${PREVIEW ? 'preview/' : ''}tape/${id}`;
async function tapeUp(db, env, req, url) {
  const who = url.searchParams.get('who') || '', type = String(req.headers.get('content-type') || '').split(';')[0].trim();
  const name = String(url.searchParams.get('name') || '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').slice(0, 80);
  if (!WHO.test(who) || !TAPE.types.test(type) || !/^novel-global-[a-z0-9-]+\.(wav|webm|m4a|ogg)$/.test(name)) return fail(400, 'tape');
  if (!env.MEDIA) return fail(503, 'no room');
  const n = +(req.headers.get('content-length') || 0); if (n > TAPE.bytes) return fail(413, 'too big');
  if (await tooMany(db, env, req, 'tape', 12, H)) return fail(429, 'too many');
  const b = new Uint8Array(await req.arrayBuffer()); if (!b.length || b.length > TAPE.bytes) return fail(413, 'too big');
  if ((await r2Bytes(db)) + b.length >= CAP.r2 * 0.8) return fail(503, 'no room');
  const id = rid(12), t = now(); await env.MEDIA.put(tapeKey(id), b, { httpMetadata: { contentType: type } });
  await db.batch([db.prepare('INSERT INTO tapes (id, who, name, type, bytes, at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, who, name, type, b.length, t), keepMade(db, who)]);
  return json({ id, url: `/api/tapes/${id}`, name, until: t + TAPE.keep }, 201);
}
async function tapeGet(db, env, id) {
  if (!/^[a-z0-9]{6,24}$/.test(id)) return fail(404, 'not found');
  const r = await db.prepare('SELECT name, type, at FROM tapes WHERE id = ?').bind(id).first(); if (!r || now() - r.at > TAPE.keep || !env.MEDIA) return fail(404, 'not found');
  const o = await env.MEDIA.get(tapeKey(id)); if (!o) return fail(404, 'not found');
  return new Response(o.body, { headers: { 'content-type': r.type, 'content-disposition': `attachment; filename="${r.name}"`, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } });
}
/* the tapes older than half a moon: their files cleared from R2 and their rows gone, a few at a time */
async function tapesGo(db, env) {
  const { results } = await db.prepare('SELECT id FROM tapes WHERE at < ? LIMIT 50').bind(now() - TAPE.keep).all().catch(() => ({ results: [] }));
  for (const r of results) { if (env && env.MEDIA) await env.MEDIA.delete(tapeKey(r.id)).catch(() => {}); await db.prepare('DELETE FROM tapes WHERE id = ?').bind(r.id).run(); }
}
/* one's own printed poster put live by its maker's code: shown on the site's wall for everyone at once, no approval first (the
   approval page can still take it down); never one refused or taken down, never a message */
async function live(db, env, req) {
  const b = await body(req), who = typeof b.who === 'string' ? b.who : '';
  if (!WHO.test(who) || !CODE.test(b.code || '')) return fail(400, 'live');
  if (await tooMany(db, env, req, 'live', CLASS, 10 * 60e3)) return fail(429, 'too many');
  if (!(await madeOn(db))) return fail(503, 'closed'); if (await guessCode(db, env, req, 'code', who)) return fail(429, 'too many');
  const s = await db.prepare("SELECT id, status, art FROM stories WHERE code = ? AND who = ? AND gone IS NULL AND kind NOT IN ('message', 'example') ORDER BY created DESC LIMIT 1").bind(b.code, who).first(); if (s) await guessRight(db, env, req, 'code', who);
  if (!s || ['refused', 'deleted', 'expired'].includes(s.status)) return fail(404, 'not found');
  if (!s.art) return fail(409, 'no picture');
  if (s.status !== 'shown') await db.prepare("UPDATE stories SET status = 'shown', decided = ? WHERE id = ?").bind(now(), s.id).run();
  return json({ ok: true, id: s.id });
}
async function mine(db, env, req, who, id) {
  if (!WHO.test(who || '')) return fail(400, 'who');
  if (await tooMany(db, env, req, 'mine', 4 * CLASS, 10 * 60e3)) return fail(429, 'too many');
  const hk = new URL(req.url).searchParams.get('k'), holds = await holdsHome(env, req, who) || await holdsHome(env, req, who, hk);
  if (!holds && (id ? await guessCode(db, env, req, 'code', who) : await guessShut(db, env, req, 'ask'))) return fail(429, 'too many');
  await db.prepare('UPDATE makers SET last = ? WHERE who = ?').bind(now(), who).run();
  if (id) { const r = await db.prepare('UPDATE stories SET gone = ? WHERE id = ? AND who = ? AND gone IS NULL').bind(now(), id, who).run(); if (!(r.meta && r.meta.changes)) return fail(404, 'not found'); await guessRight(db, env, req, 'code', who); return json({ ok: true }); }
  const { results } = await db.prepare(`SELECT id, code, kind, status, body, created, decided, (photo IS NOT NULL OR pic IS NOT NULL) AS has_photo FROM stories WHERE who = ? AND gone IS NULL AND kind NOT IN ('example', 'play', 'message') ORDER BY created DESC LIMIT 100`).bind(who).all();
  const mk = await kinOf(db, who), kp = await db.prepare('SELECT COALESCE(keep, first + ?) AS k FROM makers WHERE who = ?').bind(KEEP.fresh, who).first(); if (!kp && !holds) await guessNote(db, env, req, 'ask', who);
  const st = hk && await holdsHome(env, req, who, hk) ? await stampsOf(db, who) : null;
  const own = st ? { stamps: st, animal: ((await db.prepare('SELECT animal FROM makers WHERE who = ?').bind(who).first()) || {}).animal != null, mods: (await db.prepare('SELECT id, name, number FROM printers WHERE mods LIKE ?').bind('%"' + who + '"%').all()).results.map(p => ({ id: p.id, name: p.name || p.id, number: p.number || null })) } : null;
  return json({ ...(own || {}), keep: (kp && kp.k) || 0, lv: (mk && mk.lv) || 0, kin: mk ? mk.kin : null, printed: !!(mk && mk.printed), open: !!(await settingsOf(db)).allOpen, ...(mk && mk.printed ? { via: mk.via === 'ghost' ? 'ghost' : 'print' } : {}), mine: results.map(r => ({ id: r.id, code: r.code, kind: r.kind, shown: r.status === 'shown', at: r.created, photo: r.status === 'shown' && !!r.has_photo, body: r.status === 'shown' ? r.body : '' })) });
}
/* SLIPS: the pinetum's and the farm's own paper, only while CONIFER PRINT is on. What the owner typed for them: the lines of the days about now, and the looks ticked */
const looksOf = (t, all) => { let j = null; try { j = JSON.parse(t || '{}'); } catch (e) { j = null; } return Object.fromEntries(Object.entries(j && typeof j === 'object' && !Array.isArray(j) ? j : {}).filter(([k, v]) => v && typeof v === 'object' && (all || (v.ok === true && !(v.hand && /^Taxus\b/.test(k)))))); };
const daysOf = (t, all) => String(t || '').split('\n').map(l => l.trim()).filter(l => { const m = /^(\d{4}-\d{2}-\d{2})\s+\S/.exec(l); return m && (all || Math.abs(Date.parse(m[1]) - now()) < 2 * DAY); });
/* and the printers that can take one now: joined, heard from in the last two minutes, with paper, open to it */
const slipTo = async (db, s) => (await db.prepare(`SELECT p.id, p.name, p.paper, p.links, p.auto, p.net, (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND ${inQueue('j.')}) AS q FROM printers p WHERE p.token IS NOT NULL AND p.ghost IS NOT 1 AND p.test_of IS NULL AND p.seen > ? ORDER BY p.created`).bind(now() - 2 * 60e3).all()).results
  .filter(p => (s.freePrint || p.auto) && (p.id === 'novelglobal' || linksOf(p.links).includes('wish')) && p.q < LIMIT.perPrinter && !/"p":0\b/.test(p.net || '')).map(p => ({ id: p.id, name: p.name || p.id, paper: p.paper || '80' }));
async function slipsGet(db) { const s = await settingsOf(db); return s.coniferPrint ? json({ days: daysOf(s.pinetumDays), looks: looksOf(s.looks), to: await slipTo(db, s) }) : fail(404, 'not found'); }
/* one of them to a printer: it waits there and nothing else is written. A farm's needs the farm's own key */
async function slipsSend(db, env, req) { const s = await settingsOf(db); if (!s.coniferPrint) return fail(404, 'not found'); const b = await body(req, LIMIT.bodyBig), farm = b.page === 'farm', t = now();
  if (await tooMany(db, env, req, 'send', LIMIT.sends, 10 * 60e3)) return fail(429, 'too many');
  if (farm) { const k = bearer(req); if (!KEEPS.key.test(k) || !env.MEDIA || !(await env.MEDIA.head(`${PRE}keep/${k}/farm.json`))) return fail(401, 'key'); } else if (b.page !== 'pinetum') return fail(400, 'page');
  const once = typeof b.once === 'string' && /^[A-Za-z0-9]{12,40}$/.test(b.once) ? `once:${b.once}:` : '';
  if (once) { const w = await db.prepare('SELECT k FROM hits WHERE k > ? AND k < ? LIMIT 1').bind(once, once + '~').first(), j = w && await db.prepare('SELECT id, status FROM jobs WHERE id = ?').bind(w.k.slice(once.length + 2)).first(); if (j) return json({ job: j, again: true }); }
  if (typeof b.escpos !== 'string' || !b.escpos || !b64ok(b.escpos, LIMIT.escpos)) return fail(400, 'the print is too long'); if (!slipOk(b.escpos)) return fail(400, 'not a print');
  const P = typeof b.dest === 'string' ? await db.prepare('SELECT id, auto, ghost, links, gap, token FROM printers WHERE id = ?').bind(b.dest).first() : null; if (!P || P.ghost) return fail(400, 'dest');
  if (P.id !== 'novelglobal' && !linksOf(P.links).includes('wish')) return fail(403, 'this island has not switched on W.I.S.H.'); if (!s.freePrint && !P.auto) return fail(403, 'approval');
  await db.prepare(FARM_OLD).bind(t, t - FARM_FOR).run(); const { q } = await db.prepare(`SELECT count(*) AS q FROM jobs WHERE printer = ? AND ${inQueue()}`).bind(P.id).first(); if (q >= LIMIT.perPrinter) return fail(503, 'its queue is full');
  const gap = await printGap(db, env, req, null, null, P); if (gap) return json({ error: 'wait', wait: gap }, 429);
  const id = rid(); await db.batch([db.prepare("INSERT INTO jobs (id, printer, story, code, escpos, mesh, status, created) VALUES (?, ?, NULL, ?, ?, NULL, 'queued', ?)").bind(id, P.id, farm ? 'FARM' : 'PINETUM', b.escpos, t), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(t, P.id), ...(once ? [db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(once + 'j.' + id, t + DAY)] : [])]);
  return json({ job: { id, status: 'queued' } }, 201); }
/* a story sent: it waits for approval. A job for the partner's printer waits with it, unless that printer prints without approval.
   dest 'mesh': no print, only its mesh line, to every paired printer whose radio is on (MESH), to go out over the local mesh */
async function send(db, env, req) {
  const b = await body(req, LIMIT.bodyBig);
  /* a send refused for a printer is noted on it, for the approval page to show */
  const refuse = async (code, why) => { if (typeof b.dest === 'string' && b.dest && b.dest !== 'mesh') { try { await db.prepare('UPDATE printers SET refused = ? WHERE id = ?').bind(JSON.stringify({ why, at: now() }), b.dest).run(); } catch (e) { /* no such printer */ } } return fail(code, why); };
  if (await tooMany(db, env, req, 'send', LIMIT.sends, 10 * 60e3)) return refuse(429, 'too many sends from one place in ten minutes');
  /* the same send again (its answer was lost on the way): what it came to the first time, and nothing printed twice. Kept a day */
  const once = typeof b.once === 'string' && /^[A-Za-z0-9]{12,40}$/.test(b.once) ? `once:${b.once}:` : '';
  if (once) { const w = await db.prepare('SELECT k FROM hits WHERE k > ? AND k < ? LIMIT 1').bind(once, once + '~').first(); if (w) { const [t0, i0] = w.k.slice(once.length).split('.');
    const s0 = t0 === 's' ? await db.prepare('SELECT id, status FROM stories WHERE id = ?').bind(i0).first() : null, j0 = await db.prepare(`SELECT id, status FROM jobs WHERE ${t0 === 's' ? 'story' : 'id'} = ? ORDER BY created DESC LIMIT 1`).bind(i0).first();
    if (s0 || j0) return json({ id: s0 ? s0.id : null, status: s0 ? s0.status : 'private', job: j0 || null, again: true, ...(j0 && j0.status !== 'held' ? { straight: true } : {}) }); } }
  const did = x => db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(once + x, now() + DAY);
  const kind = ['record', 'cells', 'example', 'message'].includes(b.kind) ? b.kind : 'story';
  /* a pop-up's own link: open only while the pop-up is, and its prints go straight out on its printer (or novel.global's) unless it asks for approval */
  /* a phone that came in by the pop-up's link carries its key (a cookie): with FREE PRINTING on, every card it prints goes straight out too */
  const popCk = (/(?:^|;\s*)pop=([a-z0-9]{6,40})/.exec(req.headers.get('cookie') || '') || [])[1] || '';
  const popP = b.from === 'pop' ? await popFind(db, env, b.pop, b.popId) : popCk ? await popFind(db, env, popCk, '') : null; if (b.from === 'pop' && !popP) return fail(403, 'closed');
  const popAuto = !!(popP && popP.auto !== false && (b.from === 'pop' || popP.free === true) && typeof b.dest === 'string' && (b.dest === (popP.to || '') || b.dest === popP.id || b.dest === 'novelglobal'));
  if (!CODE.test(b.code || '')) return fail(400, 'code');
  /* a message to novel.global (the portfolio's send message) is a story kept private: printed once approved, never listed */
  if ((kind === 'story' || kind === 'message') && !(typeof b.body === 'string' && /^[A-Za-z0-9_-]{20,}$/.test(b.body) && b.body.length <= LIMIT.sig)) return fail(400, 'story');
  if (kind === 'record' && !(typeof b.body === 'string' && b.body.length <= LIMIT.record && (() => { try { return typeof JSON.parse(b.body) === 'object'; } catch (e) { return false; } })())) return refuse(400, 'record too long');
  if (kind === 'cells' && (!cellsOk(b.body) || b.dest || b.photo)) return fail(400, 'cells');
  /* BOARD 00, the example, rewritten: only while it is open to editing on the approval page, and shown only once approved */
  if (kind === 'example' && !(await settingsOf(db)).exampleEdit) return fail(403, 'locked');
  if (kind === 'example' && (b.dest || b.photo || !(typeof b.body === 'string' && b.body.length <= LIMIT.example && (() => { try { const j = JSON.parse(b.body); return !!j && Array.isArray(j.objects); } catch (e) { return false; } })()))) return fail(400, 'example');
  const lat = +b.lat, lng = +b.lng; if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail(400, 'where');
  const pic = b.photo ? dataURL(b.photo) : null;   // a photograph too large or of another kind is left off; the print still goes
  const dest = typeof b.dest === 'string' && b.dest ? b.dest : ''; const toMesh = dest === 'mesh';
  const P = dest && !toMesh ? await db.prepare('SELECT * FROM printers WHERE id = ?').bind(dest).first() : null;
  if (dest && !toMesh && !P) return fail(400, 'dest');
  if (P && P.id !== 'novelglobal' && !P.ghost && b.stage !== 'stack' && !linksOf(P.links).includes('wish')) return refuse(403, 'this island has not switched on W.I.S.H.');
  /* sent from a ghost island to novel.global's own printer: as the approval page says (GHOST PRINTS) */
  const fromG = P && P.id === 'novelglobal' && typeof b.isle === 'string' && JOIN_ID.test(b.isle) ? await db.prepare('SELECT id FROM printers WHERE id = ? AND ghost = 1').bind(b.isle).first() : null, gp = fromG ? (await settingsOf(db)).ghostPrint : '';
  if (gp === 'off') return refuse(403, 'novel.global is not taking prints from ghost islands');
  if (toMesh && !(typeof b.mesh === 'string' && b.mesh)) return fail(400, 'mesh');
  if (dest && b.escpos != null && !b64ok(b.escpos, LIMIT.escpos)) return refuse(400, 'the print is too long');
  if (dest && b.escpos && !slipOk(b.escpos)) return refuse(400, 'not a print');
  /* a private pop-up (as each is, until its place chooses to keep its prints): the print waits for its printer and nothing else is written:
     no story, no picture, no maker, no place, no approval. The print itself is wiped the moment it is printed, or after six hours unprinted */
  if (popP && b.from === 'pop' && (popP.private !== false || b.keep === false)) {
    if (!P || !b.escpos || !(dest === (popP.to || '') || dest === popP.id || dest === 'novelglobal')) return fail(400, 'dest');
    const tp = now(); await db.prepare("UPDATE jobs SET status = 'failed', error = 'not printed in time', escpos = NULL, done = ? WHERE story IS NULL AND status IN ('queued', 'held') AND created < ?").bind(tp, tp - 6 * 36e5).run();
    const { q } = await db.prepare(`SELECT count(*) AS q FROM jobs WHERE printer = ? AND ${inQueue()}`).bind(dest).first(); if (q >= LIMIT.perPrinter) return fail(503, 'its queue is full');
    const gap = await printGap(db, env, req, typeof b.who === 'string' && WHO.test(b.who) ? b.who : null, b.set, P); if (gap) return json({ error: 'wait', wait: gap }, 429);
    const jb = { id: rid(), status: 'queued' };
    await db.batch([db.prepare('INSERT INTO jobs (id, printer, story, code, escpos, mesh, status, created) VALUES (?, ?, NULL, ?, ?, NULL, ?, ?)').bind(jb.id, dest, b.code, b.escpos, jb.status, tp), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(tp, dest), ...(once ? [did('j.' + jb.id)] : [])]);
    return json({ id: null, status: 'private', job: jb, straight: true }, 201);
  }
  /* FREE PRINTING (on to begin with): every print goes straight out. PRINT PASS (off to begin with): a printed pass is neither asked for nor used up */
  const SP = await settingsOf(db), free = !!SP.freePrint;
  /* the mesh is off unless the owner turns it on (meshOn): then nothing goes to it and no mesh line rides on a print */
  if (!SP.meshOn) { if (toMesh) return refuse(403, 'the mesh is off'); b.mesh = null; }
  let passed = false, pf = null; if (P && typeof b.pass === 'string' && codeKey(env)) pf = await passFind(db, env, b.pass, P.id);
  if (pf && SP.passOn && (b.escpos || b.mesh)) passed = await passUse(db, pf.code, pf.day, P.id);
  if (b.mesh != null && (typeof b.mesh !== 'string' || enc.encode(b.mesh).length > LIMIT.mesh)) return fail(400, 'mesh');
  const { n } = await db.prepare("SELECT count(*) AS n FROM stories WHERE status = 'waiting'").first(); if (n >= LIMIT.waiting) return refuse(503, 'too many stories waiting for approval');
  const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null;
  if (pf && who) await stampPut(db, env, who, pf);
  let here = null; if (who) { await stampTable(db); here = (await db.prepare('SELECT 1 AS y FROM stamps WHERE who = ? AND day = ? LIMIT 1').bind(who, melDay()).first()) ? 1 : null; }
  const cf = req.cf || {}, ua = req.headers.get('user-agent') || '', str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const origin = JSON.stringify({ ...(popP && b.from === 'pop' ? { pop: String(popP.id).slice(0, 24) } : {}), from: str(b.from, 24), stage: str(b.stage, 60), city: str(cf.city, 40), region: str(cf.region, 40), country: str(cf.country, 4), dev: /Mobi|Android|iPhone|iPad/i.test(ua) ? 'phone' : 'computer', mesh: str(b.mesh, 240) });
  const id = rid(); const t = now(); const inR2 = pic ? await toR2(db, env, photoKey(id), pic) : false;
  /* a ghost's stories stay its own: never waiting for approval, never shown */
  const live = !dest && kind === 'record' && !!(await settingsOf(db)).sendLive, st0 = P && P.ghost ? 'ghost' : live ? 'shown' : 'waiting';
  const th0 = typeof b.thumb === 'string' && /^\d{1,3},\d{1,4},[A-Za-z0-9+/=]{1,24000}$/.test(b.thumb) ? b.thumb : null;
  const ops = [db.prepare('INSERT INTO stories (id, code, kind, status, body, photo, pic, lat, lng, dest, created, decided, who, origin, here, thumb) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, b.code, kind, st0, b.body, inR2 ? null : pic, inR2 ? pic.length : null, lat, lng, dest || null, t, live ? t : null, who, origin, here, th0)];
  let job = null, relay = null, only = false;
  if (P && (b.escpos || b.mesh)) {
    const { q } = await db.prepare(`SELECT count(*) AS q FROM jobs WHERE printer = ? AND ${inQueue()}`).bind(dest).first(); if (q >= LIMIT.perPrinter) return refuse(503, 'its queue is full');
    const gap = await printGap(db, env, req, who, b.set, P); if (gap) return json({ error: 'wait', wait: gap }, 429);
    /* held for the touch screen only while it is there: a screen not heard from for two and a half minutes is passed by */
    /* touch screens are off unless the owner turns them on (touchOn): then nothing waits on one */
    const touchOn = !!(await settingsOf(db)).touchOn, screenGone = P.touch && (!touchOn || !P.touch_seen || t - P.touch_seen > 150e3);
    job = { id: rid(), status: P.ghost ? 'queued' : gp === 'approve' ? 'held' : gp === 'straight' || free || P.auto || screenGone || passed || popAuto ? 'queued' : 'held' };
    const thumb = typeof b.thumb === 'string' && /^\d{1,3},\d{1,4},[A-Za-z0-9+/=]{1,24000}$/.test(b.thumb) ? b.thumb : null;
    /* joins: the same print at the islands this one echoes to; sent only there, nothing prints here and the receipt follows it there */
    const J = joinsOf(P), R = J.to.length && b.escpos ? await relayTo(db, J.to, P.id, !!P.ghost) : []; only = J.only && R.length > 0;
    if (!only) ops.push(db.prepare('INSERT INTO jobs (id, printer, story, code, escpos, mesh, status, created, thumb) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(job.id, dest, id, b.code, b.escpos || null, P.mesh ? (b.mesh || null) : null, job.status, t, thumb));
    if (R.length) { relay = R.map(r => ({ id: r.id, name: r.name || r.id, number: r.number || null, status: free || r.auto ? 'queued' : 'held' }));
      relay.forEach((r, i) => { const jid = only && !i ? job.id : rid(); ops.push(db.prepare('INSERT INTO jobs (id, printer, story, code, escpos, mesh, status, created, thumb) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(jid, r.id, id, b.code, b.escpos, R[i].mesh ? (b.mesh || null) : null, r.status, t - (only ? 0 : 1), thumb), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(t, r.id)); });
      if (only) job.status = relay[0].status; }
  }
  if (toMesh) { const gm = await printGap(db, env, req, who); if (gm) return json({ error: 'wait', wait: gm }, 429);
    const { results: radios } = await db.prepare(`SELECT p.id, p.auto, (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND ${inQueue('j.')}) AS q
      FROM printers p WHERE p.mesh = 1 AND p.token IS NOT NULL`).all();
    for (const r of radios) { if (r.q >= LIMIT.perPrinter) continue; const jb = { id: rid(), status: 'queued' }; job = job || jb;
      ops.push(db.prepare('INSERT INTO jobs (id, printer, story, code, escpos, mesh, status, created) VALUES (?, ?, ?, ?, NULL, ?, ?, ?)').bind(jb.id, r.id, id, b.code, b.mesh, jb.status, t)); }
  }
  const lv = Math.max(0, Math.min(4, Math.round(+b.lv || 0)));
  if (who) ops.push(db.prepare('INSERT INTO makers (who, first, last, posts, stage, lv, kin) VALUES (?, ?, ?, 1, ?, ?, (SELECT COALESCE(MAX(kin), -1) + 1 FROM makers)) ON CONFLICT(who) DO UPDATE SET last = excluded.last, posts = posts + 1, stage = COALESCE(excluded.stage, stage), lv = max(COALESCE(lv, 0), excluded.lv)').bind(who, t, t, typeof b.stage === 'string' && b.stage ? b.stage.slice(0, 60) : null, lv));
  if (dest && !toMesh) ops.push(db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(t, dest));
  if (who) ops.push(keepMade(db, who));
  if (once) ops.push(did('s.' + id));
  await db.batch(ops);
  /* the full photograph, kept in R2 when it is bound; the print and the site never need it */
  const lowRes = (await settingsOf(db)).lowRes, full = env.MEDIA && b.full && !lowRes ? dataFile(b.full, LIMIT.full) : null, art = env.MEDIA && b.art ? dataURL(b.art, LIMIT.full) : null;
  if (art && (await r2Bytes(db)) + art.length < CAP.r2 * 0.8) { try { await env.MEDIA.put(`art/${id}`, art, { httpMetadata: { contentType: 'image/jpeg' } }); await db.prepare('UPDATE stories SET art = ? WHERE id = ?').bind(art.length, id).run(); } catch (e) { /* kept without it */ } }
  if (full && (await r2Bytes(db)) + full.bytes.length < CAP.r2 * 0.8) { try { await env.MEDIA.put(mediaKey(id), full.bytes, { httpMetadata: { contentType: full.type } }); await db.prepare('UPDATE stories SET full = ? WHERE id = ?').bind(full.bytes.length, id).run(); } catch (e) { /* the story is kept without it */ } }
  const home = who ? await homeGive(db, env, req, who, b) : null; let gift = null;
  { const pw = P && who && codeKey(env) ? waysOf(P) : null; if (pw && pw.includes('random') && crypto.getRandomValues(new Uint8Array(1))[0] < 52) { const m = await passMake(db, env, P.id, 1); gift = { code: m.passes[0], island: P.id, day: m.day }; } }
  return json({ id, status: st0, job, ...(relay ? { relay, only } : {}), ...(home ? { home } : {}), ...(gift ? { gift } : {}), ...(passed ? { passed: true } : {}), ...((popAuto || free) && job && job.status === 'queued' ? { straight: true } : {}) }, 201);
}
/* the sender's receipt: where their story is, and where its print is in the queue */
async function receipt(db, id) {
  const s = await db.prepare('SELECT id, code, status, dest FROM stories WHERE id = ?').bind(id).first(); if (!s) return fail(404, 'not found');
  const j = await db.prepare('SELECT j.id, j.printer, j.status, j.created, j.done, j.error, j.thumb, p.name FROM jobs j LEFT JOIN printers p ON p.id = j.printer WHERE j.story = ? ORDER BY j.created DESC LIMIT 1').bind(id).first();
  let ahead = 0; if (j && j.status === 'queued') ({ ahead } = await db.prepare("SELECT count(*) AS ahead FROM jobs WHERE printer = ? AND status IN ('queued', 'printing') AND created < ?").bind(j.printer, j.created).first());
  return json({ id, code: s.code, status: s.status, dest: s.dest || '', job: j ? { status: j.status, ahead, done: j.done || null, error: j.status === 'failed' ? String(j.error || '').slice(0, 60) : null, at: j.printer, name: j.name || j.printer, thumb: j.thumb || null } : null });
}
/* every pull adds to the engine: a device tells the kinds of life it has met for the first time, and those new here are kept (an
   insert that finds one already kept writes nothing). Resting, they wait for the device's next pull */
const PH_OK = /^https:\/\/(inaturalist-open-data\.s3\.amazonaws\.com|static\.inaturalist\.org)\/[\w./-]{1,240}$/;
async function learnKinds(db, env, req) {
  if (levelOf() >= 2) return fail(503, 'resting');
  const b = await body(req), list = Array.isArray(b.kinds) ? b.kinds.slice(0, 60) : []; if (!list.length) return fail(400, 'kinds');
  if (await tooMany(db, env, req, 'kinds', CLASS, 10 * 60e3)) return fail(429, 'too many');
  const s = (v, n, re) => (typeof v === 'string' && v.length <= n && (!re || re.test(v)) ? v : ''), t = now();
  const ok = list.filter(k => k && Number.isInteger(k.id) && k.id > 0 && k.id < 1e10 && s(k.n, 120));
  if (!ok.length) return fail(400, 'kinds');
  const r = await db.batch(ok.map(k => db.prepare('INSERT OR IGNORE INTO species (id, n, cn, ic, g, ph, first) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(k.id, s(k.n, 120), s(k.cn, 120), s(k.ic, 30, /^[A-Za-z]+$/), s(k.g, 24, /^[a-z-]+$/), s(k.ph, 300, PH_OK), t)));
  return json({ added: r.reduce((n, x) => n + ((x && x.meta && x.meta.changes) || 0), 0) });
}
/* the site's own settings, for everyone: whether the nature station stays on for every visitor (lifeLock, on unless unlocked);
   whether BOARD 00, the example, can be rewritten and sent here for approval (exampleEdit, off unless switched on) */
/* lowRes: keep only the print-sized photograph, never the full-size one (off: full size in R2) */
/* madeShow: what people make (stories, posters, packs, their photographs and talk) shown to visitors; off, every one of them stays a
   draft, decided on here and seen by no one else. exampleShow: the example poster and BOARD 00 shown to visitors */
/* buoyScrap: the radio card's buoy built from found things, drawn by hand; off, the clean one */
/* moonShow: the moon tonight beside SOUND in the dark, and the moon each thing was made under in the corner of every print and piece kept */
/* sendLive: a piece sent to novel.global with no printer (and no mesh) shown on the site at once; off, it waits here for approval. A print
   is the only thing that opens the devices, either way */
/* allOpen: everything open to everyone: nothing waits on a code having been printed (with FREE PRINTING on, as built, no pass is asked for
   either). It opens, it never proves: a code is printed, and present, only by a print or a pass at an island (Proof of Presence) */
/* every setting, once: [kind, default (on/off) | choices (the first is as built) | most characters, hidden from visitors].
   Grouped by the approval page that sets it. SETTINGS, CHOICES, TEXTS and HIDDEN_TEXTS below are read from it */
const ON = 'on', ONE = 'one', TEXT = 'text', HIDE = 1;
const SET = {
  /* ACCESS → SHOWING */ madeShow: [ON, false], sendLive: [ON, false], sandbox: [ON, true], exampleShow: [ON, true], exampleEdit: [ON, false],
  /* ACCESS → OPENING */ allOpen: [ON, true], freePrint: [ON, true], passOn: [ON, true], codeLen: [ONE, [3, 6]], ghostPrint: [ONE, ['approve', 'straight', 'off']],
    openJoin: [ON, true], ghostOn: [ON, true], meshOn: [ON, false], coniferPrint: [ON, false], editPass: [TEXT, 60, HIDE], pinetumDays: [TEXT, 8000, HIDE], looks: [TEXT, 60000, HIDE], access: [ONE, ['open', 'pop']], codeNotes: [TEXT, 3000],
  /* ISLANDS */ builds: [TEXT, 4000, HIDE], touchOn: [ON, false], touchPass: [ONE, ['', 'show', 'type']], welcome: [TEXT, 3000],
    popOn: [ON, false], popKey: [TEXT, 40, HIDE], pops: [TEXT, 600000, HIDE], isles: [TEXT, 400000, HIDE],
  /* PRINT */ printq: [TEXT, 800], styles: [TEXT, 100000], printGap: [ONE, [0, 30, 60, 120, 300, 600]],
  /* SITE → HOME */ opener: [TEXT, 3000], bizcard: [TEXT, 2000], species: [TEXT, 2000], showcase: [TEXT, 600], cards: [TEXT, 8000],
    cartridges: [ON, false], oneIsland: [ON, true], smallTalk: [ON, false], smallFind: [ON, false], jellyStamp: [ON, false],
  /* SITE → FIRST VISIT */ label: [TEXT, 8000], notes: [TEXT, 12000], note: [TEXT, 80000, HIDE], noteKey: [TEXT, 40, HIDE], noteSlip: [TEXT, 700, HIDE], notePub: [TEXT, 2, HIDE],
    start: [TEXT, 600], notice: [TEXT, 1500], country: [TEXT, 600],
  /* SITE → WORDS, BOARDS */ say: [TEXT, 32000], words: [TEXT, 4000], template: [TEXT, 6000],
  /* SITE → MAP */ lifeLock: [ON, true], moonShow: [ON, true], buoyScrap: [ON, true], cities: [TEXT, 40000],
  /* SITE → PICTURES */ photos: [TEXT, 3000], lowRes: [ON, false],
  /* SITE → DEVICES */ gates: [TEXT, 300], fx: [TEXT, 20], phreak: [ON, false],
  /* SITE → BLOG */ blogShow: [ON, false], curations: [TEXT, 6000], sources: [TEXT, 8000], groups: [TEXT, 600, HIDE],
  /* PROJECTS */ courses: [TEXT, 120000, HIDE], coursesOpen: [TEXT, 2], wild: [TEXT, 160000, HIDE], bookclub: [TEXT, 12000], events: [TEXT, 3000],
  /* KEEP (set by a reset) */ epoch: [TEXT, 40],
};
const setOf = kind => Object.entries(SET).filter(([, x]) => x[0] === kind);
const SETTINGS = Object.fromEntries(setOf(ON).map(([k, x]) => [k, x[1]]));
/* choices, one of a few: how long a new code is (3 or 6), and what an island's touch screen does with passes (nothing, shows one, takes one typed) */
const CHOICES = Object.fromEntries(setOf(ONE).map(([k, x]) => [k, x[1]]));
/* what an island may set for itself: its cards (a pack), how its passes are given, the gap between one person's prints, and who helps run it */
const PACKS = { full: null, builder: ['intro', 'wish', 'research', 'zine', 'kit', 'space', 'slot-3'], utilities: ['intro', 'weather', 'news', 'events', 'fiction', 'nonfiction', 'survival', 'cards', 'tarot'] };
const WAYS = ['touch', 'print', 'intro', 'random'];
/* v0.7 D: what an island's stamps are for. class: a roll the keeper sees (codes and their counts this moon); shop: a card, every few stamps
   one full. Either way the holder keeps the record on their own code */
const USES = ['class', 'shop'], EVERY = [3, 5, 10], MOON = Math.round(29.53 * DAY);
const useOf = p => { const u = jsonOf(p && p.use); return u && USES.includes(u.kind) ? { kind: u.kind, every: EVERY.includes(+u.every) ? +u.every : 5 } : null; };
const jsonOf = v => { try { return JSON.parse(v || 'null'); } catch (e) { return null; } };
const waysOf = p => { const w = jsonOf(p && p.ways); return Array.isArray(w) ? w.filter(x => WAYS.includes(x)) : null; };
const modsOf = p => { const m = jsonOf(p && p.mods); return Array.isArray(m) ? m.filter(x => WHO.test(String(x))) : []; };
/* an island's own setup, as sent by its keeper or the approval page: only what is known is kept; mods only from the keeper or the approval page */
function isleSetup(b, withMods) { const o = {};
  if (b.gap === null || b.gap === '') o.gap = null; else if (b.gap !== undefined && CHOICES.printGap.includes(+b.gap)) o.gap = +b.gap;
  if (typeof b.pack === 'string' && b.pack in PACKS) o.pack = b.pack === 'full' ? null : b.pack;
  if (b.ways === null) o.ways = null; else if (Array.isArray(b.ways)) o.ways = JSON.stringify([...new Set(b.ways.map(String).filter(x => WAYS.includes(x)))]);
  if (b.use === null || b.use === '') o.use = null; else if (b.use && USES.includes(b.use.kind)) o.use = JSON.stringify({ kind: b.use.kind, every: EVERY.includes(+b.use.every) ? +b.use.every : 5 });
  if (withMods && Array.isArray(b.mods)) o.mods = JSON.stringify([...new Set(b.mods.map(x => String(x).toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(x => WHO.test(x)))].slice(0, 8));
  return o; }
async function isleSet(db, id, o) { const ks = Object.keys(o); if (!ks.length) return; await db.prepare(`UPDATE printers SET ${ks.map(k => k + ' = ?').join(', ')} WHERE id = ?`).bind(...ks.map(k => o[k]), id).run(); }
/* builds: what each island's keeper may change. The approval page gives each island one build (FULL, SIMPLE, or its own list);
   a keeper is never shown what is not in theirs, and what is not in it is refused here too */
const BUILD_PARTS = ['name', 'pics', 'links', 'cards', 'picks', 'passes', 'use', 'gap', 'gang', 'joins', 'home'];
/* an island's home, as its keeper sets it: main (the big cards, in order: the first is its main), nines (which nines stand, in order),
   off (cards of those nines left out), label (what a first visit meets there: words, More, links, and a film the approval page gives it).
   main or nines left unset: the site's own */
const MAINS = ['radio', 'wish', 'research', 'zine', 'kit', 'space', 'portfolio'], NINES = ['utils', 'soon', 'dev'];
/* the i's sections (repo-static/info.js): words, a link, a film, a picture, an amount so far of an amount, a countdown; at most twelve */
const PART_K = ['text', 'link', 'film', 'pic', 'goal', 'count'];
const partsOf = a => (Array.isArray(a) ? a : []).filter(p => p && typeof p === 'object' && PART_K.includes(p.k)).slice(0, 12).map(p => {
  const t = typeof p.t === 'string' ? p.t.replace(/\r/g, '').trim().slice(0, p.k === 'text' ? 600 : 80) : '', u = typeof p.u === 'string' && /^https:\/\/[^\s"<>]{3,300}$/.test(p.u) ? p.u : '', n = v => { const x = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(x) ? Math.round(x * 100) / 100 : null; };
  if (p.k === 'text') return t ? { k: 'text', t } : null;
  if (p.k === 'link' || p.k === 'film' || p.k === 'pic') return u ? { k: p.k, u, ...(t ? { t } : {}) } : null;
  if (p.k === 'goal') { const have = n(p.have), of = n(p.of); return of > 0 && have != null ? { k: 'goal', have, of, ...(typeof p.unit === 'string' && p.unit.trim() ? { unit: p.unit.trim().slice(0, 4) } : {}), ...(t ? { t } : {}) } : null; }
  const at = Date.parse(p.at); return Number.isFinite(at) ? { k: 'count', at: new Date(at).toISOString(), ...(t ? { t } : {}) } : null; }).filter(Boolean);
const homeOfIsle = v => { const h = jsonOf(v); if (!h || typeof h !== 'object') return null;
  const ids = (a, ok, n) => Array.isArray(a) ? [...new Set(a.map(String).filter(ok))].slice(0, n) : null, txt = (x, n) => typeof x === 'string' ? x.replace(/\r/g, '').slice(0, n) : '';
  const L = h.label && typeof h.label === 'object' ? h.label : null;
  const label = L ? { on: L.on !== false, top: txt(L.top, 60), title: txt(L.title, 80), body: txt(L.body, 1500), fold: Math.max(0, Math.min(6, Math.round(+L.fold) || 0)),
    links: (Array.isArray(L.links) ? L.links : []).filter(k => k && typeof k.t === 'string' && k.t.trim() && /^https:\/\/[^\s"<>]{1,300}$/.test(k.u || '')).slice(0, 4).map(k => ({ t: k.t.trim().slice(0, 60), to: 'url', u: k.u })),
    ...(L.film && FILM.file.test(L.film.file || '') ? { film: { on: true, file: L.film.file } } : {}), ...(partsOf(L.parts).length ? { parts: partsOf(L.parts) } : {}) } : null;
  /* its radio: where Direct Action Radio listens from this island (a centre, how far in km, whose Country); unset, the site's own */
  const R = h.radio && typeof h.radio === 'object' ? h.radio : null, rlat = R ? +R.lat : NaN, rlng = R ? +R.lng : NaN;
  const radio = R && Number.isFinite(rlat) && Number.isFinite(rlng) && Math.abs(rlat) <= 85 && Math.abs(rlng) <= 180 && (rlat || rlng) ? { lat: Math.round(rlat * 1e5) / 1e5, lng: Math.round(rlng * 1e5) / 1e5, km: [1, 3, 10, 30].includes(+R.km) ? +R.km : 3, ...(txt(R.name, 40).trim() ? { name: txt(R.name, 40).trim() } : {}), ...(txt(R.country, 60).trim() ? { country: txt(R.country, 60).trim() } : {}), ...(txt(R.sov, 60).trim() ? { sov: txt(R.sov, 60).trim() } : {}) } : null;
  const Hh = h.hero && typeof h.hero === 'object' ? h.hero : null, hero = Hh ? { title: txt(Hh.title, 80).trim(), body: txt(Hh.body, 800).trim(), ...(/^\d$/.test(String(Hh.pic)) ? { pic: +Hh.pic } : {}) } : null;
  /* its shelf: which of the site's books its book card holds, in order; unset, all of them */
  const books = Array.isArray(h.books) ? [...new Set(h.books.map(Number).filter(i => BOOKS.some(b => b[0] === i)))].slice(0, 40) : [];
  return { ...(books.length ? { books } : {}), ...(txt(h.line, 60).trim() ? { line: txt(h.line, 60).replace(/\s+/g, ' ').trim() } : {}), ...(hero && (hero.title || hero.body || hero.pic != null) ? { hero } : {}), ...(h.share ? { share: true } : {}), ...(radio ? { radio } : {}), main: ids(h.main, x => MAINS.includes(x), MAINS.length), nines: ids(h.nines, x => NINES.includes(x), 3), off: ids(h.off, x => /^[a-z0-9-]{1,24}$/.test(x), 40) || [],
    ...(label && (label.top || label.title || label.body || label.film || label.parts) ? { label } : {}) }; };
/* a keeper's change laid over what is there; a label's film is the approval page's to give (film: true keeps it) */
const homeIn = (was, b, film) => { const o = homeOfIsle(JSON.stringify(was || {})) || {}, n = b && typeof b === 'object' ? b : {};
  ['main', 'nines', 'off', 'line', 'hero', 'share', 'radio', 'books'].forEach(k => { if (k in n) o[k] = n[k]; });
  if ('label' in n) { const f = o.label && o.label.film; o.label = n.label && typeof n.label === 'object' ? { ...n.label } : null; if (o.label) { if (film === true) { if (f) o.label.film = f; else delete o.label.film; } else if (film !== undefined) o.label.film = film ? { file: film } : null; } }
  else if (film !== undefined && film !== true) o.label = { ...(o.label || {}), film: film ? { file: film } : null };
  const h = homeOfIsle(JSON.stringify(o)); return h && (h.main || h.nines || h.off.length || h.label || h.line || h.hero || h.share || h.radio || h.books) ? JSON.stringify(h) : null; };
/* an island shown by its link: a real island always, a ghost only while its keeper shares it. Its name, its home and its pictures; never its key or code */
async function visit(db, env, id) { if (!JOIN_ID.test(id || '')) return fail(404, 'not found');
  const p = await db.prepare('SELECT id, name, ghost, home, test_of, token IS NOT NULL AS paired FROM printers WHERE id = ?').bind(id).first(), h = p && homeOfIsle(p.home);
  if (!p || p.id === 'novelglobal' || p.test_of || (p.ghost ? !(h && h.share) : !p.paired)) return fail(404, 'not found');
  const { results: cps } = await db.prepare('SELECT slot, at FROM cardpics WHERE card = ? ORDER BY slot').bind(p.id).all();
  return json({ id: p.id, name: p.name || p.id, ghost: !!p.ghost, home: h || null, pics: await Promise.all(cps.map(async r => ({ slot: r.slot, url: await picUrl(env, p.id, r.slot, r.at, p.ghost) }))) }); }
/* joins: { to: up to three islands that print what prints here, only: what prints here goes only to them (the sender keeps the story),
   mirror: one island whose card pictures and picks show here }. A target takes prints only with W.I.S.H. on in its connections; a
   mirror shows pictures only with ART on and picks only with CARDS on. One hop: a print relayed is never relayed again */
const JOIN_ID = /^[a-z0-9-]{1,40}$/;
const joinsOf = p => { const j = jsonOf(p && p.joins) || {}, ok = x => typeof x === 'string' && JOIN_ID.test(x) && x !== (p && p.id);
  const to = [...new Set((Array.isArray(j.to) ? j.to : []).filter(ok))].slice(0, 3); return { to, only: !!j.only && to.length > 0, mirror: ok(j.mirror) ? j.mirror : null }; };
const joinsIn = (j, id) => { const o = joinsOf({ id, joins: JSON.stringify(j || {}) }); return o.to.length || o.mirror ? JSON.stringify(o) : null; };
const linksAt = r => r.id === 'novelglobal' ? LINKS : linksOf(r.links);
/* the islands a print here goes on to: each one there, paired or a ghost, taking W.I.S.H., its queue not full */
/* a ghost relays only to ghosts: nothing it makes reaches a real printer. A TEST is reached only from its own real island (JOIN echo, for trials) */
async function relayTo(db, ids, from, ghost) { if (!ids.length) return [];
  const { results } = await db.prepare(`SELECT p.id, p.name, p.number, p.auto, p.mesh, p.links, p.ghost, p.test_of, p.token IS NOT NULL AS paired, (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND ${inQueue('j.')}) AS q FROM printers p WHERE p.id IN (${ids.map(() => '?').join(', ')})`).bind(...ids).all();
  return ids.map(id => results.find(r => r.id === id)).filter(r => r && r.id !== from && (r.paired || r.ghost) && (!ghost || r.ghost) && (!r.test_of || r.test_of === from) && linksAt(r).includes('wish') && r.q < LIMIT.perPrinter); }
/* an island that mirrors another shows its picks, when that one shares its cards */
async function isleSrc(db, id) { const p = await db.prepare('SELECT id, joins FROM printers WHERE id = ?').bind(id).first(), m = p && joinsOf(p).mirror; if (!m) return id;
  const s = await db.prepare('SELECT id, links FROM printers WHERE id = ?').bind(m).first(); return s && linksAt(s).includes('cards') ? m : id; }
const BUILDS = { full: BUILD_PARTS, simple: ['name', 'pics', 'gap', 'passes', 'home'] };
const buildOf = (st, id) => { const d = jsonOf(st && st.builds) || {}, v = (d.isles || {})[id] ?? d.def ?? 'full'; return Array.isArray(v) ? v.filter(x => BUILD_PARTS.includes(x)) : (BUILDS[v] || BUILDS.full); };
const isleOut = p => ({ gap: p.gap == null ? null : p.gap, pack: p.pack || 'full', ways: waysOf(p), use: useOf(p), packs: Object.keys(PACKS), allWays: WAYS, gaps: CHOICES.printGap, uses: USES, everys: EVERY });
/* a class's roll: the codes stamped here this moon and how often; no days, no places */
async function rollOf(db, id) { await stampTable(db);
  const { results } = await db.prepare('SELECT who, count(*) AS n FROM stamps WHERE island = ? AND at > ? GROUP BY who ORDER BY n DESC, who LIMIT 400').bind(id, now() - MOON).all();
  return results.map(x => ({ who: x.who, n: x.n })); }
const madeOn = async db => !!(await settingsOf(db)).madeShow;
/* WHO SEES WHAT PEOPLE MAKE. As built: the maker, by their code, on any device (/api/mine), and the members of an open island, what was
   made there. EVERYONE (madeShow, on the approval page) shows what is approved to every visitor. A member is a code that has printed at
   that island; an island is open while the approval page has it online on the map and it is open or has its pop-up on (as /api/isles) */
async function isleOpen(db, id) {
  if (!/^[a-z0-9-]{1,40}$/.test(id || '')) return false;
  const p = await db.prepare('SELECT live FROM printers WHERE id = ? AND token IS NOT NULL').bind(id).first(); if (!p || !p.live) return false;
  const st = await settingsOf(db); let pl = {}; try { pl = st.isles ? JSON.parse(st.isles) : {}; } catch (e) { pl = {}; }
  if (pl[id] && pl[id].hide) return false; if (pl[id] && pl[id].open === true) return true;
  return (await popsOf(db)).some(q => q && q.on && (q.to === id || (!q.to && q.id === id)));
}
async function memberOf(db, id, who) {
  if (!WHO.test(who || '') || !(await isleOpen(db, id))) return false;
  return !!(await db.prepare('SELECT 1 AS y FROM jobs j JOIN stories s ON s.id = j.story WHERE j.printer = ? AND s.who = ? LIMIT 1').bind(id, who).first());
}
/* what a visitor may see of people's makes: everything approved, or one island's, or nothing; { all, isle } */
async function seenBy(db, url) { if (await madeOn(db)) return { all: true };
  const q = url ? url.searchParams : new URLSearchParams(), isle = q.get('isle') || '';
  return (await memberOf(db, isle, q.get('who') || '')) ? { isle } : {}; }
/* and words: the first board's template, as rewritten on the approval page (empty: the site's own, in config.js) */
/* gates: how the devices are earned (JSON: mode earn | open | closed, at: the posters for each); fx: the aura's motion (calm | base | chaos);
   curations: the portfolio's twelve groups (JSON: [{ k, name, about }]) */
/* start: the start page and the booth (JSON: discWords, checklist, printNight paper | day | night, boothHome s, boothGap minutes between prints from one phone) */
/* notice: the words above the rings on a first visit (JSON: off, head, text; empty: the site's own); country: the words over El Niño's
   map the first time it opens on a phone (JSON: off, head, text; empty: the Country and its sovereignty from config.js) */
/* printq: how prints are made (JSON: preset soft | crisp | bold | screen | graphic, and any of its tweaks set apart: clip, gamma, contrast,
   sharpen, dither (auto: chosen for each picture), lineCut, bolden, minText, heat; and cal { b, m, w }, the curve read off the printed
   calibration strip; empty: crisp as it is) */
/* styles: the artists' mod packs added on the approval page (JSON: { packs: [{ name, by, styles: [...], off: [style ids not shown] }] };
   every style is checked again on each phone by thermal.js before it is used) */
/* groups: the portfolio's groups a piece can be filed under on the approval page, one to a line (kept here; not on the site yet) */
const TEXTS = Object.fromEntries(setOf(TEXT).map(([k, x]) => [k, x[1]]));
/* texts the public settings never show: the pop-up's private link, and the approval page's own groups */
const HIDDEN_TEXTS = setOf(TEXT).filter(([, x]) => x[2] === HIDE).map(([k]) => k);
/* what the full-size photographs take in R2: full holds each one's size (1, for those kept before sizes were, counts as the largest) */
async function r2Bytes(db) { const r = await db.prepare(`SELECT coalesce(sum(CASE WHEN full = 1 THEN ${LIMIT.full} ELSE coalesce(full, 0) END), 0) + coalesce(sum(art), 0) + coalesce(sum(pic), 0) AS b FROM stories WHERE full IS NOT NULL OR art IS NOT NULL OR pic IS NOT NULL`).first(); const c = await db.prepare('SELECT coalesce(sum(cov), 0) AS b FROM posts').first().catch(() => null); const tp = await db.prepare('SELECT coalesce(sum(bytes), 0) AS b FROM tapes').first().catch(() => null); const cp = await db.prepare('SELECT coalesce(sum(bytes), 0) AS b FROM cardpics').first().catch(() => null); const pn = await db.prepare("SELECT CAST(v AS INTEGER) AS b FROM settings WHERE k = '~pinb'").first().catch(() => null); return ((r && r.b) || 0) + ((c && c.b) || 0) + ((tp && tp.b) || 0) + ((cp && cp.b) || 0) + ((pn && pn.b) || 0); }
/* the wall of posters: every poster shown on the site, as designed, the starred first; each with how much its talk has said */
async function posters(db, url) {
  const sb = await seenBy(db, url); if (!sb.all && !sb.isle) return json({ posters: [] });
  const { results } = await db.prepare("SELECT s.id, s.code, s.created AS at, s.star, s.quiet IS NOT NULL AS quiet, m.kin, (SELECT count(*) FROM talk t WHERE t.sec = 'p.' || s.code AND t.hidden IS NULL) AS said FROM stories s LEFT JOIN makers m ON m.who = s.who WHERE s.status = 'shown' AND s.gone IS NULL AND s.art IS NOT NULL AND s.kind != 'message'" + (sb.isle ? ' AND s.dest = ?' : '') + " ORDER BY s.star DESC, s.created DESC LIMIT 120").bind(...(sb.isle ? [sb.isle] : [])).all();
  return new Response(JSON.stringify({ posters: results.map(r => ({ ...r, star: !!r.star, quiet: !!r.quiet })) }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=120' } });
}
async function posterArt(db, env, id, any, url) {
  const sb = any ? { all: true } : await seenBy(db, url); if (!sb.all && !sb.isle) return fail(404, 'not found');
  const s = await db.prepare(`SELECT id FROM stories WHERE id = ? AND art IS NOT NULL${any ? '' : " AND status = 'shown' AND gone IS NULL AND kind != 'message'"}${sb.isle ? ' AND dest = ?' : ''}`).bind(id, ...(sb.isle ? [sb.isle] : [])).first(); if (!s || !env.MEDIA) return fail(404, 'not found');
  const o = await env.MEDIA.get(`art/${id}`); if (!o) return fail(404, 'not found');
  return new Response(o.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': any ? 'no-store' : 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
}
async function settingsOf(db) { const { results } = await db.prepare('SELECT k, v FROM settings').all(); const out = { ...SETTINGS, ...Object.fromEntries(Object.keys(TEXTS).map(k => [k, ''])) }; for (const k in CHOICES) out[k] = CHOICES[k][0]; for (const r of results) { if (r.k in CHOICES) { const v = CHOICES[r.k].find(x => String(x) === r.v); if (v !== undefined) out[r.k] = v; } else if (r.k in SETTINGS) out[r.k] = r.v === '1'; else if (r.k in TEXTS) out[r.k] = r.v; } const had = new Set(results.map(r => r.k)); for (const k in BASE_TEXTS) if (!had.has(k)) out[k] = BASE_TEXTS[k]; if (!out.label) out.label = LABEL_TEXT; if (!out.notes) out.notes = NOTES_TEXT; return out; }
const LABEL_TEXT = JSON.stringify(LABEL), NOTES_TEXT = JSON.stringify(NOTES);
/* the partner places: whether a printer is there and listening, and how much it has printed */
/* a ghost is in the list only for the phone holding its key */
async function partners(db, req) { const k = req ? bearer(req) : '', oh = /^[A-Za-z0-9_-]{16,64}$/.test(k) ? await sha256(k) : null, meshOn = !!(await settingsOf(db)).meshOn;
  const { results: all } = await db.prepare(`SELECT p.id, p.name, p.paper, p.mesh, p.live, p.two, p.links, p.pack, p.joins, p.ghost, p.test_of, p.home, p.owner, p.token IS NOT NULL AS paired, p.seen,
      (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status IN ('queued', 'printing')) AS queued,
      (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status = 'printed') AS printed FROM printers p ORDER BY p.created`).all();
  const results = all.filter(p => !p.ghost || (oh && p.owner === oh));
  /* a TEST is named nowhere else either: not in its real island's joins */
  const hid = new Set(all.filter(p => p.test_of && !(oh && p.owner === oh)).map(p => p.id)), joinsOut = p => { const j = joinsOf(p); return { ...j, to: j.to.filter(x => !hid.has(x)), mirror: hid.has(j.mirror) ? null : j.mirror }; };
  return json({ meshOn, partners: results.map(p => ({ id: p.id, name: p.name, ...(p.pack && PACKS[p.pack] ? { pack: p.pack, cards: PACKS[p.pack] } : {}), paper: p.paper, paired: !!p.paired, mesh: meshOn && !!p.mesh && !!p.paired, live: !!p.live, two: !!p.two, links: p.id === 'novelglobal' ? LINKS : linksOf(p.links), ready: !!p.seen && now() - p.seen < 2 * 60e3, queued: p.queued, printed: p.printed, ...(p.ghost ? { ghost: true } : {}), ...(p.home && homeOfIsle(p.home) ? { home: homeOfIsle(p.home) } : {}), ...(() => { const j = joinsOut(p); return { ...(j.to.length ? { to: j.to, only: j.only } : {}), ...(j.mirror ? { mirror: j.mirror } : {}) }; })() })) });
}

/* the film under the label: one file from the films bucket, played in the page and nowhere else. A play is asked for first and counted: so
   many a day in all, so many a day from one place, both set on the approval page. What comes back is an address signed for a few hours,
   which answers a player on this site, a piece at a time: never a tab, a save, or another site */
const FILM = { file: /^\w[\w.-]{0,79}\.(mp4|webm|mov)$/, life: 4 * 3600e3, piece: 4 << 20 };
const hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
/* k: a card note's film (its file set on the approval page, LABEL, CARD NOTES), under the label film's limits; none: the label's own */
async function filmOf(db, k) { const s = await settingsOf(db); let L = {}, N = {}; try { L = JSON.parse(s.label || '{}') || {}; } catch (e) { L = {}; }
  if (!k) { const f = L.film; return f && f.on && FILM.file.test(f.file || '') ? f : null; }
  /* i-<island>: an island's label film, given on the approval page; under the label film's limits */
  if (/^i-[a-z0-9-]{1,40}$/.test(k)) { const r = await db.prepare('SELECT home FROM printers WHERE id = ?').bind(k.slice(2)).first(), h = r && homeOfIsle(r.home), f = h && h.label && h.label.film; return f && FILM.file.test(f.file || '') ? { ...f, max: (L.film || {}).max, each: (L.film || {}).each } : null; }
  try { N = JSON.parse(s.notes || '{}') || {}; } catch (e) { N = {}; } const f = /^[a-z]{2,12}$/.test(k) && N.films && N.films[k];
  return f && FILM.file.test(f.file || '') ? { ...f, max: (L.film || {}).max, each: (L.film || {}).each } : null; }
const filmSig = async (env, file, exp) => hex(await mac(codeKey(env), `film|${file}|${exp}`)).slice(0, 32);
const filmToday = async db => { const r = await db.prepare("SELECT n FROM traffic WHERE day = ? AND k = 'film'").bind(melDay()).first(); return r ? r.n : 0; };
async function filmAsk(db, env, req) {
  const k = new URL(req.url).searchParams.get('k') || '', f = await filmOf(db, k); if (!f || !env.FILMS || !codeKey(env)) return fail(404, 'none');
  const max = Math.max(1, Math.min(1e6, Math.round(+f.max) || 300)), each = Math.max(1, Math.min(500, Math.round(+f.each) || 6));
  if ((await filmToday(db)) >= max || await tooMany(db, env, req, 'film', each, DAY)) return fail(429, 'rest');
  await db.prepare("INSERT INTO traffic (day, k, n) VALUES (?, 'film', 1) ON CONFLICT(day, k) DO UPDATE SET n = n + 1").bind(melDay()).run();
  const exp = now() + FILM.life; return json({ u: `/api/film/${exp}.${await filmSig(env, f.file, exp)}${k ? '.' + k : ''}` });
}
async function filmPlay(db, env, req, tok) {
  const m = /^(\d{13})\.([0-9a-f]{32})(?:\.([a-z]{2,12}|i-[a-z0-9-]{1,40}))?$/.exec(tok || ''), f = await filmOf(db, m ? m[3] : ''); if (!f || !env.FILMS || !codeKey(env) || !m || +m[1] < now()) return fail(404, 'none');
  if (!(await same(m[2], await filmSig(env, f.file, m[1])))) return fail(404, 'none');
  const dest = req.headers.get('sec-fetch-dest'), site = req.headers.get('sec-fetch-site'), r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if ((dest && dest !== 'video') || (site && site !== 'same-origin') || !r || (!r[1] && !r[2])) return fail(403, 'no');
  const head = await env.FILMS.head(f.file); if (!head) return fail(404, 'none');
  const size = head.size; let a = 0, b = size - 1; if (r[1]) { a = +r[1]; if (r[2]) b = Math.min(b, +r[2]); } else a = Math.max(0, size - +r[2]);
  if (a > b || a >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  b = Math.min(b, a + FILM.piece - 1); const o = await env.FILMS.get(f.file, { range: { offset: a, length: b - a + 1 } }); if (!o) return fail(404, 'none');
  return new Response(o.body, { status: 206, headers: { 'content-type': (head.httpMetadata && head.httpMetadata.contentType) || (/\.webm$/.test(f.file) ? 'video/webm' : 'video/mp4'), 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': String(b - a + 1),
    'cache-control': 'private, no-store', 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin', 'x-robots-tag': 'noindex, noarchive' } });
}
/* the islands, for someone looking for one: each printer that is paired, whether it is on, whether a pop-up is open on it, and, while it is
   open, where it is (as the approval page set it down: its address, its place on the map, a few words, a picture). At a glance as well: its
   paper, its Wi-Fi in bars, a radio, how many prints wait; and, while open, its pop-up (its card, its own home) to print at it or make it home.
   Never a key: a pop-up still asks its code */
async function isles(db, req) {
  const st = await settingsOf(db); let pl = {}; try { pl = st.isles ? JSON.parse(st.isles) : {}; } catch (e) { pl = {}; }
  const pops = (await popsOf(db)).filter(p => p && p.on);
  const { results } = await db.prepare(`SELECT id, name, number, seen, net, mesh, live, home, (SELECT count(*) FROM jobs j WHERE j.printer = printers.id AND j.status IN ('queued', 'printing')) AS queued FROM printers WHERE token IS NOT NULL ORDER BY number, created`).all();
  /* open only while the approval page has it ONLINE ON THE MAP (printers), and a pop-up is on for it or it is ticked open.
     A pop-up belongs to the island it is set to, else the island of its own name; only one with neither falls to novel.global */
  const ids = new Set(results.map(p => p.id)), popOf = id => pops.find(q => q.to === id) || pops.find(q => !q.to && q.id === id) || (id === 'novelglobal' ? pops.find(q => !q.to && !ids.has(q.id)) : undefined);
  const PICS_OF = {}; if (results.length) { const { results: cp } = await db.prepare('SELECT card, slot, at FROM cardpics WHERE card IN (SELECT id FROM printers WHERE COALESCE(ghost, 0) = 0) ORDER BY slot').all(); cp.forEach(r => { (PICS_OF[r.card] = PICS_OF[r.card] || []).push(`/api/cards/${r.card}/${r.slot}?v=${r.at}`); }); }
  const out = results.filter(p => !(pl[p.id] && pl[p.id].hide)).map(p => { const d = pl[p.id] || {}, pop = popOf(p.id), open = !!p.live && (!!pop || d.open === true), o = { id: p.id, name: p.name || p.id, number: p.number || null, on: !!p.seen && now() - p.seen < 2 * 60e3 && !/"p":0\b/.test(p.net || ''), open };
    let n = null; try { n = p.net ? JSON.parse(p.net) : null; } catch (e) { n = null; }
    { const ih = homeOfIsle(p.home); if (ih) { o.ih = ih; if (ih.line) o.line = ih.line; } } { const ps = (PICS_OF[p.id] || []).slice(0, 3); if (ps.length) o.pics = ps; }
    o.paper = n && (n.p === 0 || n.p === 1) ? n.p : null; o.sig = n && Number.isFinite(n.rssi) ? (n.rssi >= -55 ? 3 : n.rssi >= -67 ? 2 : n.rssi >= -78 ? 1 : 0) : null; o.mesh = !!st.meshOn && !!p.mesh; o.queue = p.queued || 0;
    if (open) { ['addr', 'words', 'pic', 'find'].forEach(k => { if (typeof d[k] === 'string' && d[k]) o[k] = d[k]; }); if (Number.isFinite(+d.lat) && Number.isFinite(+d.lng) && (d.lat || d.lng)) { o.lat = +d.lat; o.lng = +d.lng; } else if (n && Array.isArray(n.ll)) o.near = n.ll;
      if (pop && /^[a-z0-9-]{1,40}$/.test(pop.id || '')) { o.pop = pop.id; o.card = !!pop.card; if (pop.home && typeof pop.home === 'object') o.home = pop.home; } }
    return o; });
  return json({ isles: out, paired: results.length, meshOn: !!st.meshOn });
}

/* ───────── a printer's receiver: it asks for the next job, prints it, and says how it went ───────── */
async function printerAuth(db, req, id, can) {
  const p = await db.prepare('SELECT * FROM printers WHERE id = ?').bind(id).first(); const tok = bearer(req);
  if (!p || !p.token || !tok || !(await same(await sha256(tok), p.token))) return null;
  if (!p.seen || now() - p.seen > 60e3 || (can !== undefined && can !== p.can)) await (can === undefined ? db.prepare('UPDATE printers SET seen = ? WHERE id = ?').bind(now(), id) : db.prepare('UPDATE printers SET seen = ?, can = ? WHERE id = ?').bind(now(), can, id)).run(); return p;
}
/* whether the island browser lists it as open, told to the island on every ask so its own entry says the same; looked up once a minute */
const OPENS = new Map();
async function openKept(db, id) { const o = OPENS.get(id), t = now(); if (o && t - o.t < 60e3) return o.v; const v = await isleOpen(db, id); if (OPENS.size > 400) OPENS.clear(); OPENS.set(id, { t, v }); return v; }
async function next(db, env, req, id) {
  const can = (new URL(req.url).searchParams.get('can') || '').slice(0, 40);
  const p = await printerAuth(db, req, id, can); if (!p) return fail(401, 'token');
  const pk = new URL(req.url).searchParams.get('pk') === '1' && codeKey(env) ? await isleKey(env, id) : '';
  const t = now();
  { const pn = netOf(new URL(req.url), req.cf); if (pn) { const o = JSON.parse(pn), was = (() => { try { return JSON.parse(p.net || 'null'); } catch (e) { return null; } })();
      /* moved: it asks from another town or network than before; kept on its line for a week */
      if (was && was.w && o.w && was.w !== o.w) o.moved = { from: was.w, at: o.at }; else if (was && was.moved && o.at - was.moved.at < 7 * DAY) o.moved = was.moved;
      if (!was || was.n !== o.n || was.w !== o.w || was.p !== o.p || was.g !== o.g || was.c !== o.c || Math.abs((was.rssi || 0) - (o.rssi || 0)) > 6 || o.at - was.at > 60e3) await db.prepare('UPDATE printers SET net = ? WHERE id = ?').bind(JSON.stringify(o), id).run(); } }
  /* UPDATE, pressed on the approval page in the last two minutes: the receiver fetches its latest self (only one that says it can) */
  if (p.upd) { await db.prepare('UPDATE printers SET upd = NULL WHERE id = ?').bind(id).run(); if (t - p.upd < 2 * 60e3 && /\bupdate\b/.test(can)) return json({ update: true }); }
  /* CHANGE WI-FI, pressed on the approval page in the last two minutes: the receiver opens its setup Wi-Fi (only one that says it can) */
  if (p.wifi) { await db.prepare('UPDATE printers SET wifi = NULL WHERE id = ?').bind(id).run(); if (t - p.wifi < 2 * 60e3 && /\bwifi\b/.test(can)) return json({ wifi: true }); }
  /* RESTART, pressed in the last two minutes: the Pi turns off and on again by itself (only one that says it can) */
  if (p.rst) { await db.prepare('UPDATE printers SET rst = NULL WHERE id = ?').bind(id).run(); if (t - p.rst < 2 * 60e3 && /\brestart\b/.test(can)) return json({ restart: true }); }
  /* TURN OFF, pressed on the approval page in the last two minutes, comes before any slip. An older one is dropped, so a
     printer moved and switched on days later is never turned off by it; a receiver that cannot turn off is never sent it */
  if (p.off) { await db.prepare('UPDATE printers SET off = NULL WHERE id = ?').bind(id).run(); if (t - p.off < 2 * 60e3 && /\boff\b/.test(can)) return json({ off: true }); }
  /* the oldest job waiting, or one whose printer went quiet while printing it: taken for a minute. Paper always first: a line for the
     mesh alone waits until no print does, since the radio can take most of a minute to answer and a print should never wait on it */
  if (p.touch && (!(await settingsOf(db)).touchOn || !p.touch_seen || t - p.touch_seen > 150e3)) await db.prepare("UPDATE jobs SET status = 'queued' WHERE printer = ? AND status = 'held' AND created < ? AND created > ?").bind(id, t - 20e3, t - DAY).run();
  const j = await db.prepare(`SELECT * FROM jobs WHERE printer = ? AND (status = 'queued' OR (status = 'printing' AND lease < ?)) AND NOT ${stale(t)} AND NOT (code IS 'FARM' AND created < ?) ORDER BY (escpos IS NULL), created LIMIT 1`).bind(id, t, t - FARM_FOR).first();
  const hint = { 'x-wait': String(waitOf(p, !!j)), 'x-island': String(p.number || ''), 'x-open': p.live && await openKept(db, id) ? '1' : '0', ...(pk ? { 'x-pk': pk } : {}) };
  if (!j) return new Response(null, { status: 204, headers: { ...TEXT_H, ...hint } });
  if (j.tries >= 5) { await db.prepare("UPDATE jobs SET status = 'failed', error = 'tried five times', escpos = NULL, done = ? WHERE id = ?").bind(t, j.id).run(); return new Response(null, { status: 204, headers: TEXT_H }); }
  /* a slip with both paper and a mesh line: the line goes on as a job of its own, taken next, so a print that fails never keeps it off the mesh */
  if (j.escpos && j.mesh) { await db.batch([db.prepare("INSERT INTO jobs (id, printer, story, code, mesh, status, created) VALUES (?, ?, ?, ?, ?, 'queued', ?)").bind(rid(), id, j.story, j.code, j.mesh, j.created), db.prepare('UPDATE jobs SET mesh = NULL WHERE id = ?').bind(j.id)]); j.mesh = null; }
  await db.prepare("UPDATE jobs SET status = 'printing', lease = ?, tries = tries + 1 WHERE id = ?").bind(t + 300e3, j.id).run();
  const r = json({ job: j.id, code: j.code, escpos: j.escpos || null, mesh: j.mesh || null }); for (const k in hint) r.headers.set(k, hint[k]); return r;
}
async function usedOff(db, env, req, id) {
  if (!(await printerAuth(db, req, id))) return fail(401, 'token'); const b = await body(req, 8192), day = String(b.day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(b.codes)) return fail(400, 'used');
  let n = 0; for (const c of b.codes.slice(0, 60)) { const k = passNorm(c); if (PASS.test(k)) { await passUse(db, k.length === 6 ? k.slice(0, 3) + '-' + k.slice(3) : k, day, id); n++; } }
  /* v0.7 E: passes kept on codes at the island with no internet, stamped here once it is back: only a pass of this island's for that day,
     within the last two days, and each pass on one code only */
  let s = 0; if (Array.isArray(b.stamps) && codeKey(env) && now() - Date.parse(day + 'T00:00:00+10:00') < 3 * DAY) for (const x of b.stamps.slice(0, 60)) {
    const k = passNorm(x && x.code), who = String((x && x.who) || '').toUpperCase(); if (!PASS.test(k) || !WHO.test(who)) continue;
    const ok = k.length === 3 ? (await pass3Day(env, id, day)).has(k) : await passMac(env, id, day, k.slice(0, 3)) === k.slice(3); if (!ok) continue;
    if (await stampPut(db, env, who, { p: { id }, code: k.length === 6 ? k.slice(0, 3) + '-' + k.slice(3) : k, day })) s++; }
  return json({ ok: true, n, s });
}
/* stage L2: what an island printed on its own Wi-Fi with no internet, sent once it is back. Each kept once by its own id (sent twice,
   the second is dropped), printed, with its small picture, on the twin's roll. A clock that drifted with no internet is held to the
   last ninety days and now */
async function outboxIn(db, req, id) {
  if (!(await printerAuth(db, req, id))) return fail(401, 'token'); const b = await body(req, 131072), t = now();
  if (!Array.isArray(b.prints)) return fail(400, 'prints');
  const ops = []; for (const x of b.prints.slice(0, 40)) { const oid = String((x && x.id) || ''); if (!/^[0-9a-f]{8,32}$/.test(oid)) continue;
    const at = Math.max(t - 90 * DAY, Math.min(t, Math.round(+x.at * 1000) || t)), code = /^[A-Z0-9-]{1,12}$/.test(String(x.code || '')) ? x.code : null;
    const thumb = typeof x.thumb === 'string' && /^\d{1,3},\d{1,4},[A-Za-z0-9+/=]{1,24000}$/.test(x.thumb) ? x.thumb : null;
    ops.push(db.prepare("INSERT OR IGNORE INTO jobs (id, printer, code, status, created, done, thumb, note) VALUES (?, ?, ?, 'printed', ?, ?, ?, 'off')").bind(`ob.${id}.${oid}`, id, code, at, at, thumb)); }
  const n = ops.length ? (await db.batch(ops)).reduce((s, r) => s + ((r.meta && r.meta.changes) || 0), 0) : 0;
  return json({ ok: true, n });
}
/* ───────── a printer's touch screen: the slips held for it, each shown with the jellyfish; one press prints it, a long press squashes it ───────── */
async function touchAuth(db, req, id) {
  const p = await db.prepare('SELECT * FROM printers WHERE id = ?').bind(id).first(); const tok = bearer(req);
  if (!p || !p.touch || !tok || !(await same(await sha256(tok), p.touch))) return null;
  if (!p.touch_seen || now() - p.touch_seen > 60e3) await db.prepare('UPDATE printers SET touch_seen = ? WHERE id = ?').bind(now(), id).run(); return p;
}
const netOf = (url, cf) => { const n = (url.searchParams.get('net') || '').slice(0, 40), r = +url.searchParams.get('rssi'), ip = url.searchParams.get('ip') || '', w = cf ? [cf.city, cf.region, cf.country, cf.asOrganization].filter(x => typeof x === 'string' && x).join(', ').slice(0, 90) : ''; const ll = cf && Number.isFinite(+cf.latitude) && Number.isFinite(+cf.longitude) && (+cf.latitude || +cf.longitude) ? [Math.round(+cf.latitude * 100) / 100, Math.round(+cf.longitude * 100) / 100] : null; return n ? JSON.stringify({ n, ...(w ? { w } : {}), ...(ll ? { ll } : {}), rssi: Number.isFinite(r) ? Math.max(-120, Math.min(0, Math.round(r))) : null, ...(/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? { ip } : {}), ...(/^[\w .·:-]{1,24}$/.test(url.searchParams.get('v') || '') ? { v: url.searchParams.get('v') } : {}), ...(/^[01]$/.test(url.searchParams.get('prn') || '') ? { p: +url.searchParams.get('prn') } : {}), ...(/^(2\.4|5)$/.test(url.searchParams.get('ghz') || '') ? { g: url.searchParams.get('ghz') } : {}), ...(/^(2\.4|5)$/.test(url.searchParams.get('can') || '') ? { c: url.searchParams.get('can') } : {}), at: now() }) : null; };
async function touchList(db, req, id, env) {
  const p0 = await touchAuth(db, req, id); if (!p0) return fail(401, 'token');
  { const tn = netOf(new URL(req.url)); if (tn) { const o = JSON.parse(tn), was = (() => { try { return JSON.parse(p0.touch_net || 'null'); } catch (e) { return null; } })(); if (!was || was.n !== o.n || Math.abs((was.rssi || 0) - (o.rssi || 0)) > 6 || o.at - was.at > 60e3) await db.prepare('UPDATE printers SET touch_net = ? WHERE id = ?').bind(tn, id).run(); } }
  const { results } = await db.prepare(`SELECT j.id, j.code, j.created, j.escpos IS NOT NULL AS paper, j.thumb, s.body FROM jobs j LEFT JOIN stories s ON s.id = j.story WHERE j.printer = ? AND j.status = 'held' AND j.created > ? ORDER BY j.created LIMIT 5`).bind(id, now() - DAY).all();
  const c = await db.prepare("SELECT sum(status = 'held' AND created > ?) AS w, sum(status IN ('queued', 'printing')) AS q FROM jobs WHERE printer = ?").bind(now() - DAY, id).first();
  const pw = waysOf(p0), tp0 = (await settingsOf(db)).touchPass, tp = pw ? (pw.includes('touch') ? tp0 || 'show' : '') : tp0; let pass = null;
  if (tp === 'show' && codeKey(env)) { const day = melDay(), key = await isleKey(env, id); await passTable(db);
    for (let n = PASS_SLOTS.screen[0]; n < PASS_SLOTS.screen[1] && !pass; n++) { const c = await pass3(key, day, n); if (!(await db.prepare('SELECT 1 FROM passes WHERE code = ? AND day = ?').bind(id + ':' + c, day).first())) pass = c; } }
  return json({ ...(tp ? { pass: tp === 'show' ? pass : 'type' } : {}), mark: codeKey(env) ? await markOf(env, id) : null, wait: waitOf(p0, !!(c && (c.w || c.q))), waiting: (c && c.w) || 0, printing: (c && c.q) || 0, held: results.map((r, i) => { let b = {}; try { b = JSON.parse(r.body || '{}'); } catch (e) { /* none */ }
    return { job: r.id, code: r.code || '', at: r.created, say: String(b.text || '').slice(0, 140), wish: (Array.isArray(b.wish) ? b.wish : []).map(w => String(w).slice(0, 90)).slice(0, 4), life: b.tx && b.tx.cn ? String(b.tx.cn).slice(0, 40) : '', paper: !!r.paper, ...(i === 0 && r.thumb ? { img: r.thumb } : {}) }; }) });
}
async function touchAct(db, env, req, id, job) {
  if (!(await touchAuth(db, req, id))) return fail(401, 'token');
  const b = await body(req);
  /* the screen's hidden menu: the printer's Pi asked to turn off, as TURN OFF on the approval page does */
  if (job === 'off' && b.action === 'off') { await db.prepare('UPDATE printers SET off = ? WHERE id = ? AND token IS NOT NULL').bind(now(), id).run(); return json({ ok: true }); }
  /* a pass typed on the screen (when the approval page lets it): today's, from this island, once */
  if (job === 'pass' && b.action === 'type') { if ((await settingsOf(db)).touchPass !== 'type') return fail(403, 'off'); const f = await passFind(db, env, String(b.code || ''), id); if (!f) return fail(404, 'not found');
    return (await passUse(db, f.code, f.day, id)) ? json({ ok: true, code: f.code, mark: await markOf(env, id, f.day) }) : fail(409, 'used'); }
  if (b.action === 'print') { await db.batch([db.prepare("UPDATE jobs SET status = 'queued', lease = ? WHERE id = ? AND printer = ? AND status = 'held'").bind(now(), job, id), db.prepare("UPDATE stories SET status = 'shown', decided = ? WHERE id = (SELECT story FROM jobs WHERE id = ?) AND status = 'waiting'").bind(now(), job), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(now(), id)]); return json({ ok: true }); }
  if (b.action === 'squash') { await db.batch([db.prepare("UPDATE stories SET status = 'refused', decided = ? WHERE id = (SELECT story FROM jobs WHERE id = ?) AND status = 'waiting'").bind(now(), job), db.prepare("DELETE FROM jobs WHERE id = ? AND printer = ? AND status = 'held'").bind(job, id)]); return json({ ok: true }); }
  return fail(400, 'action');
}
async function report(db, req, id, job) {
  if (!(await printerAuth(db, req, id))) return fail(401, 'token');
  const b = await body(req); const ok = b.status === 'printed'; if (!ok && b.status !== 'failed') return fail(400, 'status');
  await db.prepare(`UPDATE jobs SET status = ?, error = ?, done = ?, escpos = NULL, mesh = NULL WHERE id = ? AND printer = ? AND (status = 'printing'${ok ? " OR (status = 'expired' AND tries > 0)" : ''})`).bind(ok ? 'printed' : 'failed', ok ? null : String(b.error || '').slice(0, 200), now(), job, id).run();
  if (ok) await db.prepare("UPDATE makers SET printed = ?, via = NULL WHERE (printed IS NULL OR via = 'ghost') AND who = (SELECT s.who FROM jobs j JOIN stories s ON s.id = j.story WHERE j.id = ?)").bind(now(), job).run();
  return json({ ok: true });
}

/* ───────── an island pairs without a token typed: it asks for a code, prints it, and asks again until the code is approved on the
   approval page; then it is handed its printer and a token, once. A code lasts a quarter of an hour; only its hash of the island's
   own secret is kept, and no token is kept at all (it is made at the moment it is handed over). The table is made on first use ───────── */
const PAIR_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PAIR_FOR = 15 * 60e3;
const pairsReady = new WeakMap();
const pairs = db => { if (!pairsReady.has(db)) pairsReady.set(db, db.prepare('CREATE TABLE IF NOT EXISTS pairs (code TEXT PRIMARY KEY, device TEXT NOT NULL, name TEXT, printer TEXT, created INTEGER NOT NULL)').run().then(() => db.prepare('ALTER TABLE pairs ADD COLUMN paper TEXT').run().catch(() => {})).catch(e => { pairsReady.delete(db); throw e; })); return pairsReady.get(db); };
const pairCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
async function pairAsk(db, env, req) {
  if (await tooMany(db, env, req, 'pair', 12, H)) return fail(429, 'too many');
  await pairs(db); const b = await body(req, 2048), t = now();
  const a = crypto.getRandomValues(new Uint8Array(8)), code = [...a].map(x => PAIR_ABC[x % 32]).join(''), device = rid(32);
  const name = String(b.name || '').replace(/[^\w .·'&-]/g, '').trim().slice(0, 40), paper = ['58', '80'].includes(String(b.paper)) ? String(b.paper) : null;
  await db.batch([db.prepare('DELETE FROM pairs WHERE created < ?').bind(t - PAIR_FOR), db.prepare('INSERT INTO pairs (code, device, name, paper, created) VALUES (?, ?, ?, ?, ?)').bind(code, await sha256(device), name, paper, t)]);
  return json({ code, device, every: 5, expires: t + PAIR_FOR }, 201);
}
/* the places are for islands in use: a real one heard from, or paired, in the last month. Ghosts have their own; one never heard from lets its place go */
const ISLANDS_MAX = 160, IN_USE = 30 * DAY;
const islesIn = async db => (await db.prepare('SELECT count(*) AS n FROM printers WHERE token IS NOT NULL AND COALESCE(ghost, 0) = 0 AND COALESCE(seen, created) > ?').bind(now() - IN_USE).first()).n;
const ghostsIn = async db => (await db.prepare('SELECT count(*) AS n FROM printers WHERE ghost = 1 AND COALESCE(seen, created) > ?').bind(now() - IN_USE).first()).n;
/* the connections a printer can switch on: each lets one kind of thing from the network work on it, or its own be shared out.
   wish: W.I.S.H. pieces and their codes print here; radio: songs; art: styles, stamps and icons; words: copy; cards: its experiences
   shown and wired on the switchboard; codes: its find-codes open the other islands in the same connections */
const LINKS = ['wish', 'radio', 'art', 'words', 'cards', 'codes'];
const linksOf = v => v === '*' || v == null ? LINKS.slice() : String(v || '').split(',').filter(x => LINKS.includes(x));
const linksIn = a => { const l = LINKS.filter(x => (a || []).includes(x)); return l.length === LINKS.length ? '*' : l.join(','); };
async function newPrinter(db, name, paper, self) {
  const base = String(name || 'island').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'island';
  let id = base; for (let i = 2; await db.prepare('SELECT 1 FROM printers WHERE id = ?').bind(id).first(); i++) id = `${base}-${i}`;
  await db.prepare('INSERT INTO printers (id, name, paper, created, self, links, two) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, String(name || id).slice(0, 40), paper || '80', now(), self ? 1 : 0, self ? '' : '*', self ? 0 : 1).run();
  return id;
}
async function pairPoll(db, env, req) {
  await pairs(db); const b = await body(req, 2048); if (typeof b.device !== 'string' || b.device.length > 64) return fail(400, 'device');
  const r = await db.prepare('SELECT * FROM pairs WHERE device = ? AND created > ?').bind(await sha256(b.device), now() - PAIR_FOR).first();
  if (!r) return fail(404, 'gone');
  if (!r.printer) {
    const open = (await settingsOf(db)).openJoin;
    if (!open || (await islesIn(db)) >= ISLANDS_MAX) return json({ waiting: true, every: 5 }, 202);
    r.printer = await newPrinter(db, r.name || 'island', r.paper, true);
  }
  const tok = rid(32), key = rid(32), g = await db.prepare('SELECT ghost, owner FROM printers WHERE id = ?').bind(r.printer).first(), adopt = !!(g && g.ghost && g.owner);
  /* a ghost given its printer: the island stays as it was (its keeper's key, joins, cards); it only stops being a ghost */
  await db.batch([db.prepare('UPDATE printers SET token = ?, owner = ?, ghost = 0, seen = NULL, can = NULL, off = NULL, paper = COALESCE(?, paper) WHERE id = ?').bind(await sha256(tok), adopt ? g.owner : await sha256(key), r.paper || null, r.printer), db.prepare('DELETE FROM pairs WHERE code = ?').bind(r.code)]);
  await numberPrinters(db); const p = await db.prepare('SELECT number FROM printers WHERE id = ?').bind(r.printer).first();
  return json({ printer: r.printer, token: tok, ...(adopt ? { adopted: true } : { key }), number: (p && p.number) || null, ...(codeKey(env) ? { pass: await isleKey(env, r.printer) } : {}) });
}
/* ───────── a card's own pictures: the approval page sets novel.global's cards; an island keeper sets their own island's card (its printer's id) ───────── */
const CARD_ID = /^[a-z0-9-]{1,24}$/, PICS = 10, PIC_MAX = 1.6e6;
const picType = b => b[0] === 0xFF && b[1] === 0xD8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : null;
async function cardSet(db, card, b) {
  const was = (await db.prepare('SELECT speed, shade FROM cardset WHERE card = ?').bind(card).first()) || {};
  const speed = b.speed != null && isFinite(+b.speed) ? Math.max(1, Math.min(60, +b.speed)) : was.speed == null ? null : was.speed;
  const shade = b.shade != null && isFinite(+b.shade) ? Math.max(0, Math.min(1, +b.shade)) : was.shade == null ? null : was.shade;
  await db.prepare('INSERT INTO cardset (card, speed, shade) VALUES (?, ?, ?) ON CONFLICT(card) DO UPDATE SET speed = excluded.speed, shade = excluded.shade').bind(card, speed, shade).run();
  return { ok: true, card, speed, shade };
}
async function cardPut(db, env, req, card, slot) {
  const n = +slot; if (!/^\d$/.test(String(slot)) || n >= PICS) return fail(400, 'slot');
  if (req.method === 'DELETE') { if (env.MEDIA) await r2Del(env, `card/${card}/${n}`).catch(() => {}); await db.prepare('DELETE FROM cardpics WHERE card = ? AND slot = ?').bind(card, n).run(); return json({ ok: true }); }
  if (!env.MEDIA) return fail(503, 'no media');
  const b = new Uint8Array(await req.arrayBuffer()); if (!b.length || b.length > PIC_MAX) return fail(413, 'too big'); const type = picType(b); if (!type) return fail(415, 'not a picture');
  if ((await r2Bytes(db)) + b.length >= CAP.r2 * 0.8) return fail(507, 'full');
  await r2Put(env, `card/${card}/${n}`, b, type);
  await db.prepare('INSERT INTO cardpics (card, slot, type, bytes, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(card, slot) DO UPDATE SET type = excluded.type, bytes = excluded.bytes, at = excluded.at').bind(card, n, type, b.length, now()).run();
  return json({ ok: true, card, slot: n });
}
/* a ghost's card (a TEST's too) is never in the list: its pictures show only to its keeper */
async function cardList(db) {
  const { results: pics } = await db.prepare('SELECT card, slot, at FROM cardpics WHERE card NOT IN (SELECT id FROM printers WHERE ghost = 1) ORDER BY card, slot').all(), { results: set } = await db.prepare('SELECT card, speed, shade FROM cardset WHERE card NOT IN (SELECT id FROM printers WHERE ghost = 1)').all();
  const out = {}; const of = c => out[c] || (out[c] = { pics: [], speed: null, shade: null });
  for (const r of pics) of(r.card).pics.push(`/api/cards/${r.card}/${r.slot}?v=${r.at}`);
  for (const r of set) { const o = of(r.card); o.speed = r.speed; o.shade = r.shade; }
  /* an island mirroring another shows that island's pictures, while that one has ART on */
  const { results: jr } = await db.prepare("SELECT id, links, joins FROM printers WHERE joins LIKE '%\"mirror\":\"%' OR id IN (SELECT DISTINCT card FROM cardpics)").all();
  for (const r of jr) { const m = joinsOf(r).mirror, s = m && jr.find(x => x.id === m); if (s && out[m] && linksAt(s).includes('art')) out[r.id] = { ...out[m], mirror: m }; }
  return new Response(JSON.stringify({ cards: out }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=60' } });
}
/* a ghost's picture answers only a link its keeper was given: signed with the site's secret, never guessable from its name */
const picSig = async (env, card, slot, at) => (await sha256('pic|' + (env.ADMIN_KEY || '') + '|' + card + '|' + slot + '|' + at)).slice(0, 24);
const picUrl = async (env, card, slot, at, ghost) => `/api/cards/${card}/${slot}?v=${at}` + (ghost ? `&s=${await picSig(env, card, slot, at)}` : '');
async function cardPic(db, env, card, slot, url) {
  if (!CARD_ID.test(card) || !/^\d$/.test(slot) || !env.MEDIA) return fail(404, 'not found');
  const g = await db.prepare('SELECT p.ghost, c.at FROM printers p LEFT JOIN cardpics c ON c.card = p.id AND c.slot = ? WHERE p.id = ?').bind(+slot, card).first(), ghost = !!(g && g.ghost);
  if (ghost && (!url || g.at == null || url.searchParams.get('s') !== await picSig(env, card, slot, g.at))) return fail(404, 'not found');
  const o = await r2Get(env, `card/${card}/${slot}`); if (!o) return fail(404, 'not found');
  return new Response(o.body, { headers: { 'content-type': (o.httpMetadata && o.httpMetadata.contentType) || 'image/jpeg', 'cache-control': ghost ? 'private, max-age=3600' : 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}
async function keeperPic(db, env, req, slot) {
  if (await tooMany(db, env, req, 'keeper', 60, 10 * 60e3)) return fail(429, 'too many');
  const k = await keyOf(req); if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) return fail(401, 'key');
  const p = await db.prepare('SELECT id FROM printers WHERE owner = ?').bind(await sha256(k)).first(); if (!p || p.id === 'novelglobal' || !CARD_ID.test(p.id)) return fail(401, 'key');
  if (!buildOf(await settingsOf(db), p.id).includes('pics')) return fail(403, 'not in this island\'s build');
  return cardPut(db, env, req, p.id, slot);
}
/* the island keeper's own door: their key opens their one printer's row, never novel.global's, another island's, or any story */
async function keeper(db, env, req) {
  if (await tooMany(db, env, req, 'keeper', 60, 10 * 60e3)) return fail(429, 'too many');
  const k = await keyOf(req), cols = 'id, name, paper, number, two, links, seen, gap, pack, ways, mods, use, joins, ghost, home, test_of, moves, bench, token IS NOT NULL AS paired, (SELECT count(*) FROM jobs j WHERE j.printer = printers.id AND j.status IN (\'queued\', \'held\')) AS queued, (SELECT count(*) FROM jobs j WHERE j.printer = printers.id AND j.status = \'printed\') AS printed FROM printers';
  let p = null, mod = null;
  if (/^[A-HJ-NP-Z2-9]{3,6}\.[0-9a-f]{16}$/.test(k)) { const [w, hk] = k.split('.'); if (!codeKey(env) || !await same(hk, await homeKey(env, w))) return fail(401, 'key'); mod = w;
    const want = new URL(req.url).searchParams.get('id') || ''; p = (await db.prepare(`SELECT ${cols} WHERE mods LIKE ? ORDER BY number`).bind('%"' + w + '"%').all()).results.find(x => !want || x.id === want) || null;
  } else { if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) return fail(401, 'key'); p = await db.prepare(`SELECT ${cols} WHERE owner = ?`).bind(await sha256(k)).first(); }
  if (!p || p.id === 'novelglobal') return fail(401, 'key');
  if (!mod && p.ghost && !p.test_of) await keptSeal(db, env, k, p.id);
  const can = buildOf(await settingsOf(db), p.id), has = x => can.includes(x);
  if (req.method === 'POST') { const b = await body(req, LIMIT.escpos + 4096);
    /* TEST, MOVE, UNDO: the keeper's own key on the real island only; a gang code or the TEST itself never moves anything */
    if (TEST_DO.includes(b.action)) { if (mod) return fail(403, 'keeper'); const r = b.action === 'test' ? await testNew(db, env, req, p, k) : await moveDo(db, env, p, b, has); if (r) return r; p = await db.prepare(`SELECT ${cols} WHERE id = ?`).bind(p.id).first(); } else {
    if (b.action === 'picks') { if (!has('picks')) return fail(403, 'build'); return islePick(db, p, b); } if (b.action) { if (!has('passes')) return fail(403, 'build'); return passDo(db, env, p, b); }
    /* only what this island's build holds */
    if (!has('name')) delete b.name; if (!has('pics')) delete b.speed; if (!has('links')) delete b.links; if (!has('cards')) delete b.pack; if (!has('passes')) delete b.ways; if (!has('use')) delete b.use; if (!has('gap')) delete b.gap; if (!has('gang')) delete b.mods; if (!has('joins')) delete b.joins; if (!has('home')) delete b.home;
    if (b.home && typeof b.home === 'object') { p.home = homeIn(jsonOf(p.home), b.home, true); await db.prepare('UPDATE printers SET home = ? WHERE id = ?').bind(p.home, p.id).run(); }
    if (b.joins && typeof b.joins === 'object') { const j = joinsIn(b.joins, p.id), jo = joinsOf({ id: p.id, joins: j }), want = [...jo.to, ...(jo.mirror ? [jo.mirror] : [])];
      const got = want.length ? (await db.prepare(`SELECT id, ghost, test_of FROM printers WHERE id IN (${want.map(() => '?').join(', ')}) AND (token IS NOT NULL OR ghost = 1)`).bind(...want).all()).results : [], there = got.map(r => r.id);
      if (want.some(x => !there.includes(x))) return fail(400, 'no such island');
      if (got.some(r => r.test_of && r.test_of !== p.id)) return fail(400, 'test');   /* a TEST is joined only by its own real island */
      if (p.ghost && got.some(r => !r.ghost)) return fail(400, 'ghost');   /* a ghost joins only ghosts: nothing it makes reaches a real printer */ p.joins = j; await db.prepare('UPDATE printers SET joins = ? WHERE id = ?').bind(j, p.id).run(); }
    const name = String(b.name || '').replace(/[^\w .·'&-]/g, '').trim().slice(0, 40); if (name) { await db.prepare('UPDATE printers SET name = ? WHERE id = ?').bind(name, p.id).run(); p.name = name; }
    if (b.speed != null) await cardSet(db, p.id, { speed: b.speed });
    if (Array.isArray(b.links)) { p.links = linksIn(b.links.map(String)); await db.prepare('UPDATE printers SET links = ? WHERE id = ?').bind(p.links, p.id).run(); }
    const su = isleSetup(b, !mod); await isleSet(db, p.id, su); Object.assign(p, su); } }
  const cps = (await db.prepare('SELECT slot, at FROM cardpics WHERE card = ? ORDER BY slot').bind(p.id).all()).results, cst = (await db.prepare('SELECT speed FROM cardset WHERE card = ?').bind(p.id).first()) || {};
  const u = useOf(p), roll = u && u.kind === 'class' && !mod && has('use') ? await rollOf(db, p.id) : null;   // the roll: the island's keeper and the approval page only
  /* joins: this island's, and the islands it can join (those taking prints, or sharing cards or art, and any it already joins) */
  let jn = null; if (has('joins')) { const J = joinsOf(p), { results: os } = await db.prepare('SELECT id, name, number, links, ghost, test_of FROM printers WHERE id != ? AND (token IS NOT NULL OR ghost = 1) ORDER BY ghost, number, created LIMIT 200').bind(p.id).all();
    jn = { ...J, isles: os.map(o => { const l = linksAt(o); return { id: o.id, name: o.name || o.id, number: o.number || null, ghost: !!o.ghost, test_of: o.test_of, takes: l.includes('wish'), cards: l.includes('cards'), art: l.includes('art') }; }).filter(o => (o.ghost ? J.to.includes(o.id) || J.mirror === o.id || o.test_of === p.id : !p.ghost) && (o.takes || o.cards || o.art || J.to.includes(o.id) || J.mirror === o.id)).map(({ test_of, ...o }) => test_of ? { ...o, test: true } : o) }; }   /* ghosts are listed to no one, but a real island its own TEST; a ghost is offered no real island */
  const tst = !mod && !p.ghost && p.paired && has('home') ? await testOut(db, env, p) : {};
  return json({ id: p.id, build: can, ...(jn ? { joins: jn } : {}), ...(has('home') ? { home: homeOfIsle(p.home) } : {}), ...(p.ghost ? { ghost: true, built: (benchOf(p.bench).o || [])[2] === 3 } : {}), ...(p.test_of && !mod ? { testOf: p.test_of } : {}), ...tst, name: p.name, paper: p.paper, number: p.number, two: !!p.two, links: linksOf(p.links), all: LINKS, ...isleOut(p), ...(roll ? { roll } : {}), ...(mod ? { mod: true } : { mods: modsOf(p) }), pics: await Promise.all(cps.map(async r => ({ slot: r.slot, url: await picUrl(env, p.id, r.slot, r.at, p.ghost) }))), speed: cst.speed == null ? null : cst.speed, mark: codeKey(env) ? await markOf(env, p.id) : null, ready: !!p.seen && now() - p.seen < 120e3, queued: p.queued, printed: p.printed });
}
/* ───────── a ghost island: an island with no printer yet. Its keeper gets its key once; its paper is the twin, a page that takes its
   prints and draws them. ADD A PRINTER on the twin takes the pair code a Pi prints, and the Pi pairs as this same island ───────── */
const GHOSTS_MAX = 40;
async function ghostNew(db, env, req) {
  if (await tooMany(db, env, req, 'ghost', 3, DAY)) return fail(429, 'too many');
  if (!(await settingsOf(db)).ghostOn) return fail(403, 'closed');
  if ((await ghostsIn(db)) >= GHOSTS_MAX) return json({ waiting: true }, 202);
  const b = await body(req, 1024), name = String(b.name || '').replace(/[^\w .·'&-]/g, '').trim().slice(0, 40) || 'ghost';
  const id = await newPrinter(db, name, String(b.paper) === '58' ? '58' : '80', true), key = rid(32);
  await db.prepare("UPDATE printers SET ghost = 1, owner = ?, links = 'wish,radio,art,words,cards,codes' WHERE id = ?").bind(await sha256(key), id).run();
  return json({ id, key, name }, 201);
}
/* ───────── TEST: the ghost a real island's keeper keeps beside it, and MOVE: what works carried from it to the real island ───────── */
/* one key, one island: a TEST's key is made from its real island's key one way, so the real key opens the TEST with ?isle=test and never the other way round */
const testKey = async k => (await sha256('test|' + k)).slice(0, 32);
const keyOf = async req => { const k = bearer(req); return new URL(req.url).searchParams.get('isle') === 'test' && /^[A-Za-z0-9_-]{16,64}$/.test(k) ? testKey(k) : k; };
const TEST_DO = ['test', 'move', 'undo'], MOVES = { home: 'home', label: 'home', card: 'pics', build: null }, MOVES_KEPT = 5;
/* one TEST a real island, under the ghosts' own limits; it is a ghost in every way (never listed, never on the map, never live, relays only to ghosts) */
async function testNew(db, env, req, p, k) {
  if (p.ghost || !p.paired) return fail(400, 'not real');
  if (await db.prepare('SELECT 1 FROM printers WHERE test_of = ?').bind(p.id).first()) return fail(409, 'one test');
  if (await tooMany(db, env, req, 'ghost', 3, DAY)) return fail(429, 'too many');
  if (!(await settingsOf(db)).ghostOn) return fail(403, 'closed');
  if ((await ghostsIn(db)) >= GHOSTS_MAX) return json({ waiting: true }, 202);
  const id = await newPrinter(db, String(p.name || p.id).slice(0, 34) + ' test', p.paper === '58' ? '58' : '80', true);
  await db.prepare("UPDATE printers SET ghost = 1, test_of = ?, owner = ?, links = 'wish,radio,art,words,cards,codes' WHERE id = ?").bind(p.id, await sha256(await testKey(k)), id).run();
  return null;
}
/* the keeper's view of both sides: the TEST's home, card and build beside the real island's, and what UNDO would put back */
async function testOut(db, env, p) { const mv = jsonOf(p.moves), moves = Array.isArray(mv) ? mv.map(m => m.w) : [];
  const t = await db.prepare('SELECT id, name, home, bench FROM printers WHERE test_of = ? AND ghost = 1').bind(p.id).first(); if (!t) return { test: null, moves };
  const ps = (await db.prepare('SELECT slot, at FROM cardpics WHERE card = ? ORDER BY slot').bind(t.id).all()).results, st = await db.prepare('SELECT speed FROM cardset WHERE card = ?').bind(t.id).first();
  return { test: { id: t.id, name: t.name || t.id, home: homeOfIsle(t.home), pics: await Promise.all(ps.map(async r => ({ slot: r.slot, url: await picUrl(env, t.id, r.slot, r.at, true) }))), speed: st && st.speed != null ? st.speed : null, bench: benchOf(t.bench) }, bench: benchOf(p.bench), moves }; }
/* MOVE one thing from the TEST: home (big cards, nines, cards left out, line), label (its film stays the approval page's), card (pictures
   and speed), build (the bench). Each keeps what it replaced; UNDO puts back the last, exactly; the last five are kept */
async function moveDo(db, env, p, b, has) {
  if (p.ghost || !p.paired) return fail(400, 'not real');
  const mv = jsonOf(p.moves), L = Array.isArray(mv) ? mv : [], save = () => db.prepare('UPDATE printers SET moves = ? WHERE id = ?').bind(L.length ? JSON.stringify(L) : null, p.id).run();
  if (b.action === 'undo') { const m = L[L.length - 1]; if (!m) return fail(404, 'none'); if (m.w === 'card' && !env.MEDIA) return fail(503, 'no media');
    if (m.w === 'home' || m.w === 'label') await db.prepare('UPDATE printers SET home = ? WHERE id = ?').bind(m.was || null, p.id).run();
    if (m.w === 'build') await db.prepare('UPDATE printers SET bench = ? WHERE id = ?').bind(m.was || null, p.id).run();
    if (m.w === 'card') { await cardOnto(db, env, p.id, m.was || { pics: [], set: null }, `move/${p.id}/${m.at}`); await cardDrop(env, p.id, m); }
    L.pop(); await save(); return null; }
  const w = String(b.what || ''); if (!(w in MOVES)) return fail(400, 'what'); if (MOVES[w] && !has(MOVES[w])) return fail(403, 'build');
  const T = await db.prepare('SELECT id, home, bench FROM printers WHERE test_of = ? AND ghost = 1').bind(p.id).first(); if (!T) return fail(404, 'no test');
  const m = { w, at: now() };
  if (w === 'home' || w === 'label') { const th = homeOfIsle(T.home) || {}; m.was = p.home || null;
    await db.prepare('UPDATE printers SET home = ? WHERE id = ?').bind(homeIn(jsonOf(p.home), w === 'label' ? { label: th.label || null } : { main: th.main || null, nines: th.nines || null, off: th.off || [], line: th.line || '' }, true), p.id).run(); }
  /* the build alone: the parts and cables, never the TEST's first start or its paper */
  if (w === 'build') { m.was = p.bench || null; const nb = benchOf(T.bench); await db.prepare('UPDATE printers SET bench = ? WHERE id = ?').bind(T.bench ? JSON.stringify({ p: nb.p, j: nb.j, f: nb.f, m: 0 }) : null, p.id).run(); }
  if (w === 'card') { if (!env.MEDIA) return fail(503, 'no media');
    const was = { pics: (await db.prepare('SELECT slot, type, bytes, at FROM cardpics WHERE card = ? ORDER BY slot').bind(p.id).all()).results, set: await db.prepare('SELECT speed, shade FROM cardset WHERE card = ?').bind(p.id).first() || null };
    for (const r of was.pics) { const o = await r2Get(env, `card/${p.id}/${r.slot}`); if (o) await r2Put(env, `move/${p.id}/${m.at}/${r.slot}`, await o.arrayBuffer(), r.type); }
    const its = { pics: (await db.prepare('SELECT slot, type, bytes FROM cardpics WHERE card = ? ORDER BY slot').bind(T.id).all()).results.map(r => ({ ...r, at: m.at })), set: await db.prepare('SELECT speed, shade FROM cardset WHERE card = ?').bind(T.id).first() || null };
    await cardOnto(db, env, p.id, its, `card/${T.id}`); m.was = was; }
  L.push(m); for (const g of L.splice(0, Math.max(0, L.length - MOVES_KEPT))) await cardDrop(env, p.id, g);
  await save(); return null;
}
/* a card's pictures and speed laid on an island's card, exactly: each picture from <from>/<slot> in R2, its other slots cleared */
async function cardOnto(db, env, id, c, from) {
  const { results: had } = await db.prepare('SELECT slot FROM cardpics WHERE card = ?').bind(id).all();
  for (const r of had) if (!c.pics.some(x => x.slot === r.slot)) await r2Del(env, `card/${id}/${r.slot}`);
  for (const r of c.pics) { const o = await r2Get(env, `${from}/${r.slot}`); if (o) await r2Put(env, `card/${id}/${r.slot}`, await o.arrayBuffer(), r.type); }
  await db.batch([db.prepare('DELETE FROM cardpics WHERE card = ?').bind(id), ...c.pics.map(r => db.prepare('INSERT INTO cardpics (card, slot, type, bytes, at) VALUES (?, ?, ?, ?, ?)').bind(id, r.slot, r.type, r.bytes, r.at)),
    c.set ? db.prepare('INSERT INTO cardset (card, speed, shade) VALUES (?, ?, ?) ON CONFLICT(card) DO UPDATE SET speed = excluded.speed, shade = excluded.shade').bind(id, c.set.speed, c.set.shade) : db.prepare('DELETE FROM cardset WHERE card = ?').bind(id)]);
}
/* a card move no longer kept lets go of the pictures it kept */
async function cardDrop(env, id, m) { if (m.w !== 'card' || !env.MEDIA || !m.was) return; for (const r of m.was.pics || []) await r2Del(env, `move/${id}/${m.at}/${r.slot}`).catch(() => {}); }
/* the twin: an island's paper as a page. Any keeper sees their island's last prints (each print's bytes only while it waits, as on the
   printer; a print's small picture after). A ghost's twin takes what waits and prints it: on screen, or on a USB printer beside it */
async function twin(db, env, req, url) {
  if (await tooMany(db, env, req, 'twin', 300, 10 * 60e3)) return fail(429, 'too many');
  const k = await keyOf(req); if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) return fail(401, 'key');
  const p = await db.prepare('SELECT id, name, number, paper, ghost, mesh, links, joins, seen, bench, test_of, gave, token IS NOT NULL AS paired FROM printers WHERE owner = ?').bind(await sha256(k)).first(); if (!p || p.id === 'novelglobal') return fail(401, 'key');
  if (p.ghost && p.gave && !p.test_of) await keptSeal(db, env, k, p.id);
  const t = now();
  if (req.method === 'POST') { const b = await body(req, 8192);
    if (typeof b.pair === 'string') return ghostAdopt(db, p, b.pair);
    if (typeof b.reward === 'string') return ghostReward(db, env, req, p, b.reward, k);
    if (b.bench && typeof b.bench === 'object') { if (!p.ghost) return fail(400, 'not a ghost'); const v = benchIn(b.bench); if (!v) return fail(400, 'bench');
      /* a radio on the bench joined to a Pi or a supply is the ghost's MESH: what is sent to it carries its mesh line */
      const kindOf = iid => PART_KIND[(v.p.find(x => x[0] === iid) || [])[1]], feeds = { pi: 1, power: 1, converter: 1, battery: 1 };
      const mesh = v.p.some(x => PART_KIND[x[1]] === 'radio' && v.j.some(j => { const a = j[0].split('.')[0], b = j[1].split('.')[0]; return (a === x[0] && feeds[kindOf(b)]) || (b === x[0] && feeds[kindOf(a)]); })) ? 1 : 0;
      await db.prepare('UPDATE printers SET bench = ?, mesh = ? WHERE id = ?').bind(JSON.stringify(v), mesh, p.id).run(); return json({ ok: true, bench: v, mesh: !!mesh }); }
    if (typeof b.job === 'string' && p.ghost) { const ok = b.ok !== false; await db.prepare("UPDATE jobs SET status = ?, error = ?, done = ?, escpos = NULL, mesh = NULL WHERE id = ? AND printer = ? AND status = 'printing'").bind(ok ? 'printed' : 'failed', ok ? null : String(b.error || '').slice(0, 60), t, b.job, p.id).run(); return json({ ok: true }); }
    return fail(400, 'action'); }
  let took = [];
  if (p.ghost) { if (!p.seen || t - p.seen > 30e3) await db.prepare('UPDATE printers SET seen = ? WHERE id = ?').bind(t, p.id).run();
    /* with a USB printer the twin holds each print until it says it printed; on screen alone, it is printed the moment it is drawn */
    const usb = url.searchParams.get('usb') === '1', { results } = await db.prepare(`SELECT id, code, escpos, mesh, created, thumb, story FROM jobs WHERE printer = ? AND (status = 'queued' OR (status = 'printing' AND lease < ?)) AND NOT ${stale(t)} ORDER BY created LIMIT 6`).bind(p.id, t).all();
    took = results;
    if (took.length) await db.batch(took.map(j => usb ? db.prepare("UPDATE jobs SET status = 'printing', lease = ?, tries = tries + 1 WHERE id = ?").bind(t + 300e3, j.id) : db.prepare("UPDATE jobs SET status = 'printed', done = ?, escpos = NULL, mesh = NULL WHERE id = ?").bind(t, j.id))); }
  const { results: roll } = await db.prepare("SELECT j.id, j.code, j.status, j.created, j.done, j.thumb, j.mesh IS NOT NULL AS radio, j.note IS 'off' AS off, CASE WHEN j.status IN ('held', 'queued') THEN j.escpos END AS escpos FROM jobs j WHERE j.printer = ? AND j.code IS NOT 'FARM' ORDER BY j.created DESC LIMIT 24").bind(p.id).all();
  const J = joinsOf(p), ids = [...J.to, ...(J.mirror ? [J.mirror] : [])], nm = ids.length ? (await db.prepare(`SELECT id, name, number, seen, ghost FROM printers WHERE id IN (${ids.map(() => '?').join(', ')})`).bind(...ids).all()).results : [];
  const isleOf = id => { const r = nm.find(x => x.id === id) || { id }; return { id, name: r.name || id, number: r.number || null, ready: !!r.seen && t - r.seen < 120e3, ghost: !!r.ghost }; };
  return json({ id: p.id, name: p.name || p.id, number: p.number || null, paper: p.paper || '80', ghost: !!p.ghost, paired: !!p.paired, mesh: !!p.mesh, ready: !!p.seen && t - p.seen < 120e3, ...(p.ghost ? { bench: benchOf(p.bench) } : {}),
    joins: { to: J.to.map(isleOf), only: J.only, mirror: J.mirror ? isleOf(J.mirror) : null }, took: took.map(j => ({ id: j.id, code: j.code, escpos: j.escpos, mesh: j.mesh, at: j.created })), roll });
}
/* a ghost's bench: up to 12 parts (p: [its own id, the part's id]) and 24 cables (j: ["p1.usb", "p2.usb"]), every part one in spec/parts,
   every cable between two of its parts. The joins are checked again on the bench; here only the shape */
function benchIn(b) { const P = Array.isArray(b.p) ? b.p : [], J = Array.isArray(b.j) ? b.j : []; if (P.length > 12 || J.length > 24) return null;
  const p = [], own = new Set(); for (const x of P) { if (!Array.isArray(x) || !/^p\d{1,3}$/.test(x[0]) || own.has(x[0]) || !PART_IDS.includes(x[1])) return null; own.add(x[0]); p.push([x[0], x[1]]); }
  const end = e => typeof e === 'string' && /^p\d{1,3}\.[a-z0-9]{1,8}$/.test(e) && own.has(e.split('.')[0]), j = [];
  for (const x of J) { if (!Array.isArray(x) || !end(x[0]) || !end(x[1]) || x[0].split('.')[0] === x[1].split('.')[0]) return null; j.push([x[0], x[1]]); }
  /* f: each SD flashed on the bench, [its own id, the island OS version, the name it was given]; never the Wi-Fi, which stays on the screen */
  const F = Array.isArray(b.f) ? b.f : [], fl = [], sd = new Set(p.filter(x => /^sd-/.test(x[1])).map(x => x[0])); if (F.length > 12) return null;
  for (const x of F) { if (!Array.isArray(x) || !sd.has(x[0]) || !/^v\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(x[1]) || !/^[a-z0-9-]{1,32}$/.test(x[2])) return null; fl.push([x[0], x[1], x[2]]); }
  /* m: millimetres of the 80 m roll used by prints on the twin */
  const m = Math.max(0, Math.min(80000, Math.round(+b.m || 0)));
  /* o: the first start, [the SD it started from, its version, how far it got: 1 the setup Wi-Fi, 2 on Wi-Fi, 3 paired]; a ghost's pair code pairs nothing */
  const o = Array.isArray(b.o) && sd.has(b.o[0]) && /^v\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(b.o[1]) && [1, 2, 3].includes(b.o[2]) ? [b.o[0], b.o[1], b.o[2]] : null;
  return { p, j, f: fl, m, ...(o ? { o } : {}) }; }
function benchOf(s) { let b = null; try { b = JSON.parse(s || 'null'); } catch (e) { b = null; } return b && Array.isArray(b.p) ? { p: b.p, j: b.j || [], f: b.f || [], m: +b.m || 0, ...(Array.isArray(b.o) ? { o: b.o } : {}) } : { p: [], j: [], f: [], m: 0 }; }
/* the island OS as the real Raspberry Pi Imager lists it: the latest release's os-list.json (kit/image/os-list.py), cached an hour.
   A ghost's bench flashes this, version and sizes as they are */
async function osNow() { let o = null; try { const r = await fetch('https://github.com/novelglobal/islandarchipelagos/releases/latest/download/os-list.json', { headers: UA, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } } }); if (r.ok) o = ((await r.json()).os_list || [])[0] || null; } catch (e) { o = null; }
  const v = o && (/\/download\/(v\d+\.\d+\.\d+)\//.exec(o.url || '') || [])[1];
  if (!v) return new Response(JSON.stringify({ os: null }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=300' } });
  return new Response(JSON.stringify({ os: { version: v, download: +o.image_download_size || 0, size: +o.extract_size || 0, sha: String(o.extract_sha256 || '').slice(0, 12), devices: Array.isArray(o.devices) ? o.devices.slice(0, 8) : [] } }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=1800' } }); }
/* the set-up's reward: a ghost built, switched on and paired on its bench gives its maker's code, made real as a print would make it
   (via 'ghost', for its badge). One code to a ghost. With proof of presence on (access 'pop'), only a print makes a code real */
/* a ghost kept with its maker's code: its key sealed with the site's secret, so the code (with its home key here, or its animal on
   another phone) brings the island back. The key itself is never needed by the person */
async function keySeal(env, id, k) { const p = await mac(codeKey(env), 'kept:' + id), b = enc.encode(k); if (b.length > 32) return null; let o = ''; for (let i = 0; i < b.length; i++) o += (b[i] ^ p[i]).toString(16).padStart(2, '0'); return o; }
async function keyOpen(env, id, s) { const p = await mac(codeKey(env), 'kept:' + id); let o = ''; for (let i = 0; i < s.length / 2; i++) o += String.fromCharCode(parseInt(s.substr(i * 2, 2), 16) ^ p[i]); return o; }
async function keptSeal(db, env, k, id) { if (!codeKey(env) || !/^[A-Za-z0-9_-]{16,32}$/.test(k)) return;
  const r = await db.prepare('SELECT gave, kept FROM printers WHERE id = ? AND ghost = 1 AND test_of IS NULL').bind(id).first(); if (!r || !r.gave || r.kept) return;
  const s = await keySeal(env, id, k); if (s) await db.prepare('UPDATE printers SET kept = ? WHERE id = ?').bind(s, id).run(); }
async function islesOf(db, env, who) { const { results } = await db.prepare('SELECT id, name, kept FROM printers WHERE gave = ? AND ghost = 1 AND test_of IS NULL AND kept IS NOT NULL ORDER BY created').bind(who).all();
  const out = []; for (const r of results) out.push({ id: r.id, name: r.name || r.id, key: await keyOpen(env, r.id, r.kept) }); return out; }
async function ghostReward(db, env, req, p, who, k) {
  if (!p.ghost || p.test_of) return fail(400, 'not a ghost'); if (!WHO.test(who)) return fail(400, 'who');
  const o = benchOf(p.bench).o; if (!o || o[2] !== 3) return fail(409, 'not on');
  if (p.gave && p.gave !== who) return fail(409, 'given');
  if ((await settingsOf(db)).access === 'pop') return fail(403, 'presence');
  const t = now();
  await db.prepare('INSERT INTO makers (who, first, last, posts, kin) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(kin), -1) + 1 FROM makers)) ON CONFLICT(who) DO NOTHING').bind(who, t, t).run();
  await db.batch([db.prepare("UPDATE makers SET printed = ?, via = 'ghost' WHERE who = ? AND printed IS NULL").bind(t, who), keepMade(db, who), db.prepare('UPDATE printers SET gave = ? WHERE id = ?').bind(who, p.id)]); await keptSeal(db, env, k, p.id);
  const mk = await db.prepare('SELECT via, kin FROM makers WHERE who = ?').bind(who).first(), home = await homeGive(db, env, req, who, { home: 1 });
  return json({ ok: true, who, via: mk && mk.via === 'ghost' ? 'ghost' : 'print', kin: mk ? mk.kin : null, ...(home ? { home } : {}) }, 201); }
async function ghostAdopt(db, p, code) {
  if (!p.ghost) return fail(400, 'not a ghost');
  if (p.test_of) return fail(400, 'test');   /* a TEST is never given a printer: what works moves to its real island */
  await pairs(db); code = pairCode(code);
  const r = code.length === 8 && await db.prepare('SELECT code, printer FROM pairs WHERE code = ? AND created > ?').bind(code, now() - PAIR_FOR).first();
  if (!r) return fail(404, 'no such code');
  if (r.printer && r.printer !== p.id) return fail(409, 'taken');
  if ((await islesIn(db)) >= ISLANDS_MAX) return json({ waiting: true }, 202);
  await db.prepare('UPDATE pairs SET printer = ? WHERE code = ?').bind(p.id, code).run();
  return json({ ok: true, printer: p.id });
}
/* passes made for one island, and its own slips sent straight to it */
async function passDo(db, env, p, b) {
  if (!codeKey(env)) return fail(503, 'passes');
  if (b.action === 'look') return json({ island: p.id, name: p.name || p.id, mark: await markOf(env, p.id) });
  if (b.action === 'passes') { const n = Math.max(1, Math.min(10, Math.round(+b.n || 1)));
    let head = null; if (b.escpos != null) { if (!b64ok(b.escpos, LIMIT.escpos)) return fail(400, 'head'); const h = [...atob(b.escpos)].map(c => c.charCodeAt(0)); if (h[0] !== 0x1B || h[1] !== 0x40 || !slipOk(b.escpos)) return fail(400, 'head'); head = h.slice(-7).join() === '27,100,4,29,86,66,0' ? h.slice(0, -7) : h; }
    const { q } = await db.prepare(`SELECT count(*) AS q FROM jobs WHERE printer = ? AND ${inQueue()}`).bind(p.id).first(); if (q + n > LIMIT.perPrinter) return fail(503, 'its queue is full');
    const m = await passMake(db, env, p.id, n), t = now();
    await db.batch([...m.passes.map((c, i) => db.prepare("INSERT INTO jobs (id, printer, code, escpos, status, created) VALUES (?, ?, 'DA-PASS', ?, 'queued', ?)").bind(rid(), p.id, passSlip(p.name || p.id, m.mark, c, head), t + i)), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(t, p.id)]);
    return json({ ok: true, n, island: p.id, name: p.name || p.id, mark: m.mark }); }
  return fail(400, 'action');
}
/* the approval page: a code looked up (from the island's slip, scanned), then approved for a printer here or a new one by the island's name */
async function adminPair(db, req, code) {
  await pairs(db); code = pairCode(code);
  const r = code.length === 8 && await db.prepare('SELECT code, name, paper, printer, created FROM pairs WHERE code = ? AND created > ?').bind(code, now() - PAIR_FOR).first();
  if (!r) return fail(404, 'no such code, or it is older than a quarter of an hour');
  if (req.method === 'GET') return json(r);
  const b = await body(req); let id = String(b.printer || '');
  if (!id) id = await newPrinter(db, b.name || r.name || 'island', r.paper, false); else if (!(await db.prepare('SELECT 1 FROM printers WHERE id = ?').bind(id).first())) return fail(404, 'no such printer');
  await db.prepare('UPDATE pairs SET printer = ? WHERE code = ?').bind(id, code).run();
  return json({ ok: true, printer: id });
}

/* ───────── the manual: the owner's own book, never in the code. Kept in R2 under manual/<version>/ and read only by a browser signed in
   to the approval page (a cookie for /admin/manual only, signed with the ADMIN_KEY, so the key itself is never in an address).
   A new one is sent file by file into a version of its own, then made the one read, and the one before it goes ───────── */
const MAN = { files: 5000, file: 16 << 20, meta: 'manual.json', cookie: 'ng_man', life: 12 * 3600 };
const MAN_SEG = /^[A-Za-z0-9_()+,@-][A-Za-z0-9._()+,@ -]{0,119}$/, MAN_V = /^[a-z0-9]{12}$/;
const MAN_TYPE = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8', vtt: 'text/vtt; charset=utf-8', xml: 'application/xml; charset=utf-8',
  svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', avif: 'image/avif', ico: 'image/x-icon',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', epub: 'application/epub+zip', zip: 'application/zip' };
/* a file's place in the book: plain names only, nothing hidden, never a step up */
const manPath = parts => { const a = (Array.isArray(parts) ? parts : String(parts || '').split('/')).filter(x => x !== ''); return a.length && a.length < 12 && a.every(x => MAN_SEG.test(x)) ? a.join('/') : ''; };
const manType = p => MAN_TYPE[(p.split('.').pop() || '').toLowerCase()] || '';
const MAN_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'self'";
/* which version is read: asked of R2 at most every half minute by each copy of the Worker, and at once after a change */
let MANV = { at: 0, meta: null };
async function manMeta(env, fresh) {
  if (!env.MEDIA) return null; if (!fresh && Date.now() - MANV.at < 30e3) return MANV.meta;
  const o = await r2Get(env, MAN.meta); let m = null; try { m = o ? JSON.parse(await o.text()) : null; } catch (e) { m = null; }
  MANV = { at: Date.now(), meta: m && MAN_V.test(m.v || '') ? m : null }; return MANV.meta; }
const manSig = async (env, exp) => btoa(String.fromCharCode(...await mac(env.ADMIN_KEY, 'manual:' + exp))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function manTicket(env, req) { const exp = Math.floor(Date.now() / 1000) + MAN.life, sec = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${MAN.cookie}=${exp}.${await manSig(env, exp)}; Path=/admin/manual; Max-Age=${MAN.life}; HttpOnly; SameSite=Strict${sec}`; }
async function manSigned(env, req) { if (!env.ADMIN_KEY) return false;
  const c = (req.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith(MAN.cookie + '=')), v = c ? c.slice(MAN.cookie.length + 1) : '', [exp, sig] = v.split('.');
  if (!/^\d{10}$/.test(exp || '') || +exp < Date.now() / 1000 || +exp > Date.now() / 1000 + MAN.life + 60 || !sig) return false;
  return same(sig, await manSig(env, exp)); }
async function manDrop(env, keep) { const gone = (await r2Keys(env, 'manual/')).map(o => o.k).filter(k => !keep || !k.startsWith(`manual/${keep}/`)); for (let i = 0; i < gone.length; i += 1000) await r2Del(env, gone.slice(i, i + 1000)); return gone.length; }
/* the approval page's side: what is kept (and the cookie to read it), a new version begun, each file sent, the new version made the one read, or none */
async function manualApi(env, req, rest) {
  if (!env.MEDIA) return fail(503, 'no R2 bucket (MEDIA)');
  const m = req.method;
  if (!rest.length && m === 'GET') { const meta = await manMeta(env, true); return new Response(JSON.stringify({ on: !!meta, ...(meta || {}) }), { headers: { ...JSON_H, 'set-cookie': await manTicket(env, req) } }); }
  if (!rest.length && m === 'POST') { const b = await body(req);
    if (b.action === 'start') { const live = await manMeta(env, true); await manDrop(env, live && live.v); const v = [...crypto.getRandomValues(new Uint8Array(12))].map(x => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join(''); return json({ v }); }
    if (b.action === 'done') { const v = String(b.v || ''); if (!MAN_V.test(v)) return fail(400, 'v');
      const files = await r2Keys(env, `manual/${v}/`); if (!files.some(f => f.k === `manual/${v}/index.html`)) return fail(400, 'no index.html');
      let title = ''; try { const h = await (await r2Get(env, `manual/${v}/index.html`)).text(); title = ((/<title[^>]*>([^<]{0,160})<\/title>/i.exec(h) || [])[1] || '').trim(); } catch (e) { title = ''; }
      const meta = { v, at: now(), n: files.length, bytes: files.reduce((a, f) => a + f.n, 0), title: title.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'") };
      await r2Put(env, MAN.meta, JSON.stringify(meta), 'application/json'); MANV = { at: Date.now(), meta }; await manDrop(env, v); return json({ on: true, ...meta }); }
    if (b.action === 'drop') { await r2Del(env, MAN.meta); MANV = { at: Date.now(), meta: null }; return json({ ok: true, gone: await manDrop(env, null) }); }
    return fail(400, 'action'); }
  if (rest.length >= 2 && m === 'PUT') { const v = rest[0], p = manPath(rest.slice(1)); if (!MAN_V.test(v)) return fail(400, 'v'); if (!p) return fail(400, 'path'); const type = manType(p); if (!type) return fail(415, 'kind');
    const live = await manMeta(env, true); if (live && live.v === v) return fail(409, 'that version is the one read');
    if (+(req.headers.get('content-length') || 0) > MAN.file) return fail(413, 'too big'); const buf = await req.arrayBuffer(); if (buf.byteLength > MAN.file) return fail(413, 'too big');
    await r2Put(env, `manual/${v}/${p}`, buf, type); return json({ ok: true, n: buf.byteLength }); }
  return fail(404, 'not found');
}
/* the book's own web fonts are the site's (Poppins and IBM Plex Mono, kept here), so it reads with no font service asked */
const MAN_FONTS = '<style>' + [['Poppins', 400, 'poppins-latin-400-normal'], ['Poppins', 500, 'poppins-latin-400-normal'], ['Poppins', 600, 'poppins-latin-600-normal'], ['Poppins', 700, 'poppins-latin-700-normal'],
  ['IBM Plex Mono', 400, 'ibm-plex-mono-latin-400-normal'], ['IBM Plex Mono', 500, 'ibm-plex-mono-latin-500-normal'], ['IBM Plex Mono', 600, 'ibm-plex-mono-latin-600-normal']]
  .map(([f, w, file]) => `@font-face{font-family:'${f}';font-style:normal;font-weight:${w};font-display:swap;src:url(/vendor/fonts/${file}.woff2) format('woff2')}`).join('') + '</style>';
const manFonts = h => { let put = false; return h.replace(/<link\b[^>]*\bhref=["']https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi, () => { if (put) return ''; put = true; return MAN_FONTS; }); };
/* the book read: only with the cookie; each file as its kind, never kept by anything but this browser, framed only by the approval page */
async function manualFile(req, env, url) {
  const H = { 'cache-control': 'private, no-cache', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow, noarchive', 'referrer-policy': 'same-origin', 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': MAN_CSP };
  const no = (st, t) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title><body style="font:600 12px ui-monospace,monospace;letter-spacing:.12em;padding:24px"><a href="/admin">${t}</a>`, { status: st, headers: { ...H, 'cache-control': 'no-store', 'content-type': 'text/html; charset=utf-8' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return no(405, 'APPROVAL');
  if (!(await manSigned(env, req))) return no(401, 'APPROVAL');
  let rest; try { rest = url.pathname.slice('/admin/manual/'.length).split('/').map(decodeURIComponent); } catch (e) { return no(404, 'NOT FOUND'); }
  if (!rest.length || rest[rest.length - 1] === '') { rest = rest.filter(x => x !== ''); rest.push('index.html'); }
  const p = manPath(rest), type = p && manType(p); if (!type) return no(404, 'NOT FOUND');
  const meta = await manMeta(env); if (!meta) return no(404, 'NO MANUAL YET');
  const html = /^text\/html/.test(type), suf = html ? '.' + BUILD : '', inm = (req.headers.get('if-none-match') || '').replace(/^W\//, '').replace(/"/g, '');
  const want = inm && (!suf || inm.endsWith(suf)) ? inm.slice(0, inm.length - suf.length) : '';
  const o = await r2Get(env, `manual/${meta.v}/${p}`, want ? { onlyIf: { etagDoesNotMatch: want } } : undefined); if (!o) return no(404, 'NOT FOUND');
  const tag = `"${o.etag}${suf}"`; if (!o.body) return new Response(null, { status: 304, headers: { ...H, etag: tag } });
  const h = { ...H, 'content-type': type, etag: tag };
  if (html) { const t = manFonts(await o.text()); return new Response(req.method === 'HEAD' ? null : t, { headers: h }); }
  return new Response(req.method === 'HEAD' ? null : o.body, { headers: { ...h, 'content-length': String(o.size) } });
}

/* ───────── the approval page: everything waiting, shown, refused; the printers and their tokens ───────── */
async function adminAuth(db, env, req) {
  if (!env.ADMIN_KEY) return fail(503, 'set the ADMIN_KEY secret in Cloudflare first');
  if (await guessShut(db, env, req, 'admin')) return fail(429, 'too many');
  if (await same(bearer(req), env.ADMIN_KEY)) return null;
  await guessNote(db, env, req, 'admin', bearer(req)); return fail(401, 'password');
}
/* the password people type to change the farm and the pinetum: set on the approval page, it opens those two and nothing else. 2: the approval page's
   own key; 1: that password, in any case, with or without its accents; 0: neither; -1: too many tried from there, so this one was not looked at */
const plainPass = v => String(v || '').normalize('NFD').replace(/[^\x20-\x7e]/g, '').trim().toLowerCase();
async function editAuth(db, env, req) { const b = bearer(req); if (!b) return 0; if (await guessShut(db, env, req, 'edit')) return -1; if (env.ADMIN_KEY && await same(b, env.ADMIN_KEY)) return 2;
  const p = plainPass((await settingsOf(db)).editPass); if (p.length > 3 && await same(plainPass(b), p)) return 1; await guessNote(db, env, req, 'edit', b); return 0; }
/* what a phone let in by the password opens the farm with: made of the farm's key and the password, so it ends when either does */
const LENT = /^zzlent[a-f0-9]{20}$/, lentKey = async (db, env, w) => { const p = plainPass((await settingsOf(db)).editPass); return w && p.length > 3 ? 'zzlent' + (await sha256(`lent|${w.key}|${p}|${env.ADMIN_KEY || ''}`)).slice(0, 20) : ''; };
async function admin(db, env, req, parts, ctx) {
  if (parts[0] === 'changes' && parts[1] && !parts[2] || parts[0] === 'farm' && !parts[1] && req.method === 'POST') { const lv = await editAuth(db, env, req); if (lv < 1) return lv ? fail(429, 'too many') : fail(401, 'password'); return parts[0] === 'farm' ? farmAdmin(env, req, lv, db) : chgApi(env, req, parts[1], lv); }
  const no = await adminAuth(db, env, req); if (no) return no;
  const [what, id] = parts;
  if (what === 'manual') return manualApi(env, req, parts.slice(1));
  /* the owner marks a code as printed (their own phone, or a maker they know) */
  if (what === 'codes' && !id && req.method === 'GET') { const r = await db.prepare("SELECT sum(CASE WHEN printed IS NOT NULL AND via IS NOT 'ghost' THEN 1 ELSE 0 END) AS print, sum(CASE WHEN printed IS NOT NULL AND via = 'ghost' THEN 1 ELSE 0 END) AS ghost FROM makers").first(); return json({ print: (r && r.print) || 0, ghost: (r && r.ghost) || 0 }); }
  if (what === 'makers' && !id && req.method === 'POST') { const b = await body(req);
    if (b.wipe != null) { if (b.wipe !== 'ghost' && b.wipe !== 'all') return fail(400, 'wipe');
      const r = await db.prepare(b.wipe === 'ghost' ? "UPDATE makers SET printed = NULL, via = NULL WHERE printed IS NOT NULL AND via = 'ghost'" : 'UPDATE makers SET printed = NULL, via = NULL WHERE printed IS NOT NULL').run();
      return json({ ok: true, wiped: (r.meta && r.meta.changes) || 0 }); }
    if (typeof b.who !== 'string' || !WHO.test(b.who)) return fail(400, 'who'); await makerPrinted(db, b.who); return json({ ok: true }); }
  if (what === 'links' && !id && req.method === 'GET') { await linkTable(db); const { results } = await db.prepare('SELECT who, k, v, at FROM links ORDER BY at DESC LIMIT 500').all(); return json({ links: results }); }
  if (what === 'slips' && !id && req.method === 'GET') { const s = await settingsOf(db); return json({ ok: true, days: daysOf(s.pinetumDays, true), looks: looksOf(s.looks) }); }
  if (what === 'pinetum' && !id) return pinetumAdmin(env, req);
  if (what === 'farm' && !id) return farmAdmin(env, req, 2);
  if (what === 'notes' && !id && req.method === 'GET') { await noteTable(db); const { results } = await db.prepare('SELECT id, card, t, at FROM notes ORDER BY at DESC LIMIT 500').all(); return json({ notes: results }); }
  if (what === 'notes' && id && req.method === 'DELETE') { await noteTable(db); await db.prepare('DELETE FROM notes WHERE id = ?').bind(id).run(); return json({ ok: true }); }
  if (what === 'links' && id && parts[2] && req.method === 'DELETE') { await linkTable(db); await db.prepare('DELETE FROM links WHERE who = ? AND k = ?').bind(id, parts[2]).run(); return json({ ok: true }); }
  if (what === 'cards' && id && CARD_ID.test(id)) { if (parts[2] != null && !parts[3] && (req.method === 'PUT' || req.method === 'DELETE')) return cardPut(db, env, req, id, parts[2]); if (!parts[2] && req.method === 'POST') { const b = await body(req, 1024); return json(await cardSet(db, id, b)); } }
  if (what === 'stories' && !id && req.method === 'GET') {
    const st = ['waiting', 'shown', 'refused', 'deleted'].includes(new URL(req.url).searchParams.get('status')) ? new URL(req.url).searchParams.get('status') : 'waiting';
    const { results } = await db.prepare(`SELECT s.id, s.code, s.kind, s.status, s.body, s.lat, s.lng, s.dest, s.created, s.decided, (s.photo IS NOT NULL OR s.pic IS NOT NULL) AS has_photo, s.full, s.star, s.who, s.gone, s.origin, s.art, s.quiet, s.grp, (SELECT count(*) FROM talk t WHERE t.sec = 'p.' || s.code) AS said,
        (SELECT j.printer || ' ' || j.status || COALESCE(' ' || j.error, '') FROM jobs j WHERE j.story = s.id ORDER BY j.created DESC LIMIT 1) AS jobat,
        COALESCE(s.thumb, (SELECT j.thumb FROM jobs j WHERE j.story = s.id AND j.thumb IS NOT NULL LIMIT 1)) AS thumb,
        (SELECT j.status FROM jobs j WHERE j.story = s.id ORDER BY j.created DESC LIMIT 1) AS job FROM stories s WHERE s.status = ? ORDER BY s.created DESC LIMIT 1000`).bind(st).all();
    return json({ stories: results.map(r => ({ ...r, photo: !!r.has_photo, has_photo: undefined })) });
  }
  if (what === 'stories' && id === 'clear' && req.method === 'POST') {   // everything waiting refused at once, its held prints with it
    await db.batch([db.prepare("DELETE FROM jobs WHERE status = 'held' AND story IN (SELECT id FROM stories WHERE status = 'waiting')"), db.prepare("UPDATE stories SET status = 'refused', decided = ? WHERE status = 'waiting'").bind(now())]);
    return json({ ok: true });
  }
  if (what === 'stories' && id && req.method === 'POST') {
    const b = await body(req); const t = now();
    if (b.action === 'show') { if ((await db.prepare('SELECT status FROM stories WHERE id = ?').bind(id).first() || {}).status === 'ghost') return fail(403, 'ghost');
      /* its print has a day from now to reach the printer, however long it waited here; late: it waited past keeping, and nothing will print */
      const r = await db.batch([db.prepare("UPDATE stories SET status = 'shown', decided = ? WHERE id = ?").bind(t, id), db.prepare("UPDATE jobs SET status = 'queued', lease = ? WHERE story = ? AND status = 'held'").bind(t, id), db.prepare('UPDATE printers SET warm = ? WHERE id IN (SELECT printer FROM jobs WHERE story = ?)').bind(t, id)]);
      const late = !(r[1].meta && r[1].meta.changes) && !!(await db.prepare("SELECT 1 FROM jobs WHERE story = ? AND status = 'expired' AND lease IS NULL").bind(id).first()); return json({ ok: true, ...(late ? { late: true } : {}) }); }
    if (b.action === 'refuse') { await db.batch([db.prepare("UPDATE stories SET status = 'refused', decided = ? WHERE id = ?").bind(t, id), db.prepare("DELETE FROM jobs WHERE story = ? AND status IN ('held', 'queued')").bind(id)]); return json({ ok: true }); }
    if (b.action === 'big' || b.action === 'small') { const r = await db.prepare("SELECT body FROM stories WHERE id = ? AND kind = 'play'").bind(id).first(); if (!r) return fail(404, 'not found'); let j = {}; try { j = JSON.parse(r.body) || {}; } catch (e) { return fail(400, 'play'); }
      if (b.action === 'big') j.big = 'yes'; else delete j.big; await db.prepare('UPDATE stories SET body = ? WHERE id = ?').bind(JSON.stringify(j), id).run(); return json({ ok: true, big: j.big || '' }); }
    /* the showcase, curated: a star stands first; a shelf groups it; off keeps its link but out of the showcase */
    const pr = ['star', 'unstar', 'off', 'on', 'shelf'].includes(b.action) ? await db.prepare("SELECT body FROM stories WHERE id = ? AND kind = 'play'").bind(id).first() : null;
    if (!pr && ['off', 'on', 'shelf'].includes(b.action)) return fail(404, 'not found');
    if (pr) { const r = pr; let j = {}; try { j = JSON.parse(r.body) || {}; } catch (e) { return fail(400, 'play'); }
      if (b.action === 'star') j.star = 1; if (b.action === 'unstar') delete j.star; if (b.action === 'off') j.off = 1; if (b.action === 'on') delete j.off;
      if (b.action === 'shelf') { const v = shelfName(b.shelf); if (v) j.shelf = v; else delete j.shelf; }
      await db.prepare('UPDATE stories SET body = ? WHERE id = ?').bind(JSON.stringify(j), id).run(); return json({ ok: true, star: !!j.star, off: !!j.off, shelf: j.shelf || '' }); }
    if (b.action === 'ungone') { await db.prepare('UPDATE stories SET gone = NULL WHERE id = ?').bind(id).run(); return json({ ok: true }); }   // taken down by its maker, put back
    /* its words changed on the approval page (a record's words; a packed story is left as it was sent) */
    if (b.action === 'edit') { const text = typeof b.text === 'string' ? b.text.trim().slice(0, 280) : null; const r = await db.prepare('SELECT kind, body FROM stories WHERE id = ?').bind(id).first(); if (text == null || !r || r.kind === 'story' || r.kind === 'message') return fail(400, 'edit');
      let j = {}; try { j = JSON.parse(r.body) || {}; } catch (e) { return fail(400, 'edit'); } j.text = text; await db.prepare('UPDATE stories SET body = ? WHERE id = ?').bind(JSON.stringify(j), id).run(); return json({ ok: true }); }
    /* a reply from novel.global, said in the piece's own talk */
    if (b.action === 'reply') { const text = typeof b.text === 'string' ? b.text.trim().slice(0, 280) : ''; const r = await db.prepare('SELECT code FROM stories WHERE id = ?').bind(id).first(); if (!text || !r || !r.code) return fail(400, 'reply');
      const tid = rid(); await db.prepare("INSERT INTO talk (id, sec, who, text, re, at, k) VALUES (?, ?, 'NG', ?, NULL, ?, 'ng')").bind(tid, 'p.' + r.code, text, t).run(); return json({ ok: true, id: tid }); }
    /* filed under a portfolio group, or under none */
    if (b.action === 'group') { const g = typeof b.grp === 'string' && b.grp.trim() ? b.grp.trim().slice(0, 40) : null; await db.prepare('UPDATE stories SET grp = ? WHERE id = ?').bind(g, id).run(); return json({ ok: true }); }
    /* a poster's talk closed (nothing more said or read there) or opened again */
    if (b.action === 'quiet' || b.action === 'unquiet') { await db.prepare('UPDATE stories SET quiet = ? WHERE id = ?').bind(b.action === 'quiet' ? now() : null, id).run(); return json({ ok: true }); }
    if (b.action === 'star' || b.action === 'unstar') { await db.prepare('UPDATE stories SET star = ? WHERE id = ?').bind(b.action === 'star' ? 1 : 0, id).run(); return json({ ok: true }); }
    /* deleted is archived: off the site and out of every queue, still here on the approval page, and brought back as waiting */
    if (b.action === 'delete') { await db.batch([db.prepare("DELETE FROM jobs WHERE story = ? AND status IN ('held', 'queued')").bind(id), db.prepare("UPDATE stories SET status = 'deleted', decided = ? WHERE id = ?").bind(t, id)]); return json({ ok: true }); }
    if (b.action === 'restore') { await db.prepare("UPDATE stories SET status = 'waiting', decided = NULL WHERE id = ?").bind(id).run(); return json({ ok: true }); }
    if (b.action === 'purge') { if (env.MEDIA) { await env.MEDIA.delete(mediaKey(id)).catch(() => {}); await env.MEDIA.delete(`art/${id}`).catch(() => {}); await env.MEDIA.delete(photoKey(id)).catch(() => {}); await env.MEDIA.delete(smallKey(id)).catch(() => {}); } await db.batch([db.prepare('DELETE FROM jobs WHERE story = ?').bind(id), db.prepare("DELETE FROM stories WHERE id = ? AND status = 'deleted'").bind(id)]); return json({ ok: true }); }
    return fail(400, 'action');
  }
  if (what === 'photos' && id) return photo(db, env, id, true);
  /* a piece's small picture: kept for a week in the approval page's browser (it never changes); none yet is an empty answer, and the
     page makes it and sends it once, a small JPEG */
  if (what === 'small' && id && /^[a-z0-9]{8,40}$/.test(id) && (req.method === 'GET' || req.method === 'PUT')) {
    if (req.method === 'GET') { const o = env.MEDIA ? await env.MEDIA.get(smallKey(id)) : null; if (!o) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }); return new Response(o.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=604800, immutable', 'x-content-type-options': 'nosniff' } }); }
    const b = new Uint8Array(await req.arrayBuffer()); if (!b.length || b.length > 160e3 || b[0] !== 0xFF || b[1] !== 0xD8) return fail(400, 'small');
    if (!(await db.prepare('SELECT 1 AS k FROM stories WHERE id = ?').bind(id).first())) return fail(404, 'not found');
    return (await toR2(db, env, smallKey(id), b)) ? json({ ok: true }) : fail(507, 'full'); }
  if (what === 'full' && id) { const o = env.MEDIA ? await env.MEDIA.get(mediaKey(id)) : null; if (!o) return fail(404, 'not found'); return new Response(o.body, { headers: { 'content-type': (o.httpMetadata && o.httpMetadata.contentType) || 'image/jpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }); }
  if (what === 'art' && id && req.method === 'GET') return posterArt(db, env, id, true);
  if (what === 'species' && !id && req.method === 'GET') { const { results } = await db.prepare('SELECT * FROM species ORDER BY first DESC LIMIT 5000').all(); return json({ species: results }); }
  if (what === 'species' && id && req.method === 'POST') { await db.prepare('DELETE FROM species WHERE id = ?').bind(+id || 0).run(); return json({ ok: true }); }
  if (what === 'talk' && !id && req.method === 'GET') { const { results } = await db.prepare('SELECT t.*, m.kin FROM talk t LEFT JOIN makers m ON m.who = t.who ORDER BY t.at DESC LIMIT 300').all(); return json({ talk: results }); }
  if (what === 'talk' && id && req.method === 'POST') { const b = await body(req); if (b.action === 'hide' || b.action === 'show') { await db.prepare('UPDATE talk SET hidden = ? WHERE id = ?').bind(b.action === 'hide' ? now() : null, id).run(); return json({ ok: true }); } if (b.action === 'delete') { await db.prepare('DELETE FROM talk WHERE id = ?').bind(id).run(); return json({ ok: true }); } return fail(400, 'action'); }
  /* one maker: everything they did (what they sent, in every state, and what they said on the board), and deleting them:
     their stories to the archive (still kept, to purge from there), their board posts and their record gone */
  if (what === 'makers' && id && req.method === 'GET') {
    const m = await db.prepare('SELECT * FROM makers WHERE who = ?').bind(id).first(); if (!m) return fail(404, 'not found');
    const { results: st } = await db.prepare("SELECT s.id, s.code, s.kind, s.status, s.body, s.created, s.decided, s.gone, s.origin, (s.photo IS NOT NULL OR s.pic IS NOT NULL) AS has_photo, COALESCE(s.thumb, (SELECT j.thumb FROM jobs j WHERE j.story = s.id AND j.thumb IS NOT NULL LIMIT 1)) AS thumb FROM stories s WHERE s.who = ? ORDER BY s.created DESC LIMIT 500").bind(id).all();
    const { results: tk } = await db.prepare('SELECT id, sec, text, re, at, hidden FROM talk WHERE who = ? ORDER BY at DESC LIMIT 500').bind(id).all();
    return json({ maker: m, stories: st.map(r => ({ ...r, photo: !!r.has_photo, has_photo: undefined })), talk: tk });
  }
  if (what === 'makers' && id && req.method === 'POST') { const b = await body(req); if (b.action !== 'delete') return fail(400, 'action');
    await db.batch([db.prepare("DELETE FROM jobs WHERE status IN ('held', 'queued') AND story IN (SELECT id FROM stories WHERE who = ?)").bind(id), db.prepare("UPDATE stories SET status = 'deleted', decided = ? WHERE who = ? AND status != 'deleted'").bind(now(), id), db.prepare('DELETE FROM talk WHERE who = ?').bind(id), db.prepare('DELETE FROM makers WHERE who = ?').bind(id)]);
    return json({ ok: true }); }
  if (what === 'makers' && !id && req.method === 'GET') { const { results } = await db.prepare(`SELECT m.who, m.first, m.last, m.posts, m.stage, m.kin, m.lv, (SELECT count(*) FROM talk t WHERE t.who = m.who) AS said, (SELECT count(*) FROM stories s WHERE s.who = m.who AND s.status = 'shown' AND s.gone IS NULL) AS shown, (SELECT count(*) FROM stories s WHERE s.who = m.who AND s.gone IS NOT NULL) AS gone FROM makers m ORDER BY m.last DESC LIMIT 500`).all(); return json({ makers: results }); }
  /* the portfolio's posts: every one, drafts too; one to edit; saved; deleted */
  if (what === 'posts' && !id && req.method === 'GET') { const { results } = await db.prepare(`SELECT ${POST_COLS} FROM posts ORDER BY day DESC, created DESC LIMIT 500`).all(); return json({ posts: results.map(postOut) }); }
  if (what === 'posts' && !id && req.method === 'POST') return savePost(db, env, req);
  if (what === 'posts' && id && parts[2] === 'cover') return postCover(db, env, id, true);
  if (what === 'posts' && id && req.method === 'GET') return onePost(db, id, true);
  if (what === 'posts' && id && req.method === 'POST') { const b = await body(req); if (b.action !== 'delete') return fail(400, 'action'); await db.prepare("UPDATE posts SET status = 'deleted', updated = ? WHERE id = ?").bind(now(), id).run(); return json({ ok: true }); }
  if (what === 'settings' && req.method === 'POST') { const b = await body(req); const put = (k, v) => db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, v).run();
    for (const k of Object.keys(SETTINGS)) if (typeof b[k] === 'boolean') await put(k, b[k] ? '1' : '0');
    for (const k in CHOICES) if (b[k] !== undefined && CHOICES[k].some(x => String(x) === String(b[k]))) await put(k, String(b[k]));
    for (const [k, max] of Object.entries(TEXTS)) if (typeof b[k] === 'string') await put(k, b[k].replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').slice(0, max));
    return json(await settingsOf(db)); }
  if (what === 'settings' && req.method === 'GET') return json(await settingsOf(db));
  if (what === 'places' && id === 'import' && req.method === 'POST') return importPlaces(db, req);
  if (what === 'places') return adminPlaces(db, req, id);
  /* the counts read here include this copy's, not yet added */
  if ((what === 'overview' || what === 'traffic') && req.method === 'GET') await settle(env, null, true);
  if (what === 'overview' && req.method === 'GET') { tidyUp(db, env, ctx, true); await movePhotos(db, env).catch(() => 0); return overview(db); }
  if (what === 'traffic' && req.method === 'GET') { const { results } = await db.prepare('SELECT day, k, n FROM traffic WHERE day >= ? ORDER BY day DESC, k').bind(new Date(now() - 60 * DAY).toISOString().slice(0, 10)).all(); return json({ traffic: results }); }
  if (what === 'export' && req.method === 'GET') return exportAll(db, env);
  if (what === 'restore' && req.method === 'POST') return restoreAll(db, env, req);
  if (what === 'reset' && req.method === 'POST') return resetSite(db, env, req);
  if (what === 'pair' && id && (req.method === 'GET' || req.method === 'POST')) return adminPair(db, req, id);
  if (what === 'film' && !id && req.method === 'GET') { const f = await filmOf(db); return json({ today: await filmToday(db), bucket: !!env.FILMS, found: !!(f && env.FILMS && await env.FILMS.head(f.file)) }); }
  /* the test log: the test slips sent from PRINT QUALITY, newest first, with their records; next: the number the next one prints */
  if (what === 'tests' && !id && req.method === 'GET') { const { results } = await db.prepare("SELECT j.printer, p.name, j.status, j.error, j.created, j.done, j.note FROM jobs j LEFT JOIN printers p ON p.id = j.printer WHERE j.code = 'DA-STRIP' AND j.note IS NOT NULL ORDER BY j.created DESC LIMIT 40").all();
    const all = await db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE code = 'DA-STRIP' AND note IS NOT NULL").first(); return json({ tests: results, next: (all ? all.n : 0) + 1 }); }
  if (what === 'printers' && !id) {
    const { results } = await db.prepare(`SELECT p.id, p.name, p.number, p.paper, p.mesh, p.auto, p.live, p.two, p.links, p.self, p.joins, p.ghost, p.home, p.token IS NOT NULL AS paired, p.touch IS NOT NULL AS touch, p.touch_seen, p.refused, p.seen, p.can, p.off, p.rst, p.net, p.touch_net, p.wifi, p.upd, p.gap, p.pack, p.ways, p.mods, p.use,
        (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status = 'printed' AND j.done > (strftime('%s', 'now') - 86400) * 1000) AS day,
        (SELECT json_object('code', j.code, 'status', j.status, 'at', j.created, 'error', j.error, 'mesh', j.mesh IS NOT NULL, 'paper', j.escpos IS NOT NULL) FROM jobs j WHERE j.printer = p.id AND j.code IS NOT 'FARM' ORDER BY j.created DESC LIMIT 1) AS last,
        (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status = 'held') AS held,
        (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status IN ('queued', 'printing')) AS queued,
        (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status = 'printed') AS printed,
        (SELECT count(*) FROM jobs j WHERE j.printer = p.id AND j.status = 'failed') AS failed FROM printers p ORDER BY p.created`).all();
    const rolls = {}; for (const p of results) { const u = useOf(p); if (u && u.kind === 'class') rolls[p.id] = await rollOf(db, p.id); }
    return json({ printers: results.map(p => ({ ...p, joins: joinsOf(p), ghost: !!p.ghost, ...(PARTNERS.some(x => x.id === p.id) ? { starts: true } : {}), home: homeOfIsle(p.home), pack: p.pack || 'full', ways: waysOf(p), mods: modsOf(p), use: useOf(p), ...(rolls[p.id] ? { roll: rolls[p.id] } : {}) })), packs: Object.keys(PACKS), allWays: WAYS, gaps: CHOICES.printGap });
  }
  if (what === 'printers' && id && req.method === 'POST') {
    const b = await body(req); const p = await db.prepare('SELECT id FROM printers WHERE id = ?').bind(id).first(); if (!p) return fail(404, 'not found');
    /* a printer's token is shown once, here, and kept only as a hash */
    if (b.action === 'token') { const tok = rid(32); await db.prepare('UPDATE printers SET token = ? WHERE id = ?').bind(await sha256(tok), id).run(); await numberPrinters(db); return json({ token: tok }); }
    if (b.action === 'number') { const n = +b.number; if (!Number.isInteger(n) || n < 2 || id === 'novelglobal') return fail(400, 'number');
      if (await db.prepare('SELECT 1 FROM printers WHERE number = ? AND id != ?').bind(n, id).first()) return fail(409, 'that number is taken');
      await db.prepare('UPDATE printers SET number = ? WHERE id = ?').bind(n, id).run(); return json({ ok: true, number: n }); }
    /* the touch screen's own token, shown once; a printer with one holds every slip for its screen */
    if (b.action === 'touch') { if (!b.on) { await db.prepare('UPDATE printers SET touch = NULL WHERE id = ?').bind(id).run(); return json({ ok: true }); } const tok = rid(24); await db.prepare('UPDATE printers SET touch = ?, auto = 0 WHERE id = ?').bind(await sha256(tok), id).run(); return json({ token: tok }); }
    if (b.action === 'setup') { await isleSet(db, id, isleSetup(b, true)); const q = await db.prepare('SELECT gap, pack, ways, mods, use FROM printers WHERE id = ?').bind(id).first(); return q ? json({ ...isleOut(q), mods: modsOf(q) }) : fail(404, 'not found'); }
    if (b.action === 'unpair') { await db.prepare('UPDATE printers SET token = NULL, seen = NULL, can = NULL, off = NULL WHERE id = ?').bind(id).run(); return json({ ok: true }); }
    /* DELETE: only an island not in use (never heard from, or not for a month), never novel.global's nor a starting place. What was made there stays; its number is never given again */
    if (b.action === 'drop') { const r = await db.prepare('SELECT seen, number FROM printers WHERE id = ?').bind(id).first(); if (PARTNERS.some(x => x.id === id) || (r.seen && r.seen > now() - IN_USE)) return fail(409, 'in use');
      const { results: pics } = await db.prepare('SELECT slot FROM cardpics WHERE card = ?').bind(id).all(); if (env.MEDIA && pics.length) await r2Del(env, pics.map(x => `card/${id}/${x.slot}`)).catch(() => {});
      await db.batch([db.prepare("INSERT INTO settings (k, v) VALUES ('~number', ?) ON CONFLICT(k) DO UPDATE SET v = max(CAST(v AS INTEGER), CAST(excluded.v AS INTEGER))").bind(String(r.number || 0)),
        ...['jobs WHERE printer', 'cardpics WHERE card', 'cardset WHERE card', 'printers WHERE id'].map(q => db.prepare(`DELETE FROM ${q} = ?`).bind(id))]); return json({ ok: true }); }
    /* TURN OFF: the receiver is handed it the next time it asks, if that is within two minutes */
    if (b.action === 'wifi') { await db.prepare('UPDATE printers SET wifi = ? WHERE id = ? AND token IS NOT NULL').bind(now(), id).run(); return json({ ok: true }); }
    if (b.action === 'update') { await db.prepare('UPDATE printers SET upd = ? WHERE id = ? AND token IS NOT NULL').bind(now(), id).run(); return json({ ok: true }); }
    if (b.action === 'restart') { await db.prepare('UPDATE printers SET rst = ? WHERE id = ? AND token IS NOT NULL').bind(now(), id).run(); return json({ ok: true }); }
    if (b.action === 'off') { await db.prepare('UPDATE printers SET off = ? WHERE id = ? AND token IS NOT NULL').bind(now(), id).run(); return json({ ok: true }); }
    if (b.action === 'home') { const r = await db.prepare('SELECT home FROM printers WHERE id = ?').bind(id).first(), f = typeof b.film === 'string' ? (FILM.file.test(b.film.trim()) ? b.film.trim() : '') : undefined;
      if (f === '' && b.film.trim()) return fail(400, 'film'); const h = homeIn(jsonOf(r && r.home), b.home || {}, f === undefined ? true : f); await db.prepare('UPDATE printers SET home = ? WHERE id = ?').bind(h, id).run(); return json({ ok: true, home: homeOfIsle(h) }); }
    if (b.action === 'joins') { const j = joinsIn(b.joins, id); await db.prepare('UPDATE printers SET joins = ? WHERE id = ?').bind(j, id).run(); return json({ ok: true, joins: joinsOf({ id, joins: j }) }); }
    if (b.action === 'links' && Array.isArray(b.links)) { await db.prepare('UPDATE printers SET links = ? WHERE id = ?').bind(linksIn(b.links.map(String)), id).run(); return json({ ok: true }); }
    if (b.action === 'auto' || b.action === 'mesh' || b.action === 'live' || b.action === 'two') { await db.prepare(`UPDATE printers SET ${b.action} = ? WHERE id = ?`).bind(b.on ? 1 : 0, id).run(); return json({ ok: true }); }
    /* its name, said everywhere it is shown (the site shows its first word); its id, and so every link and token, stays as it is */
    if (b.action === 'name') { const n = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!n) return fail(400, 'name'); await db.prepare('UPDATE printers SET name = ? WHERE id = ?').bind(n, id).run(); return json({ ok: true, name: n }); }
    if (b.action === 'paper' && ['58', '80'].includes(String(b.paper))) { await db.prepare('UPDATE printers SET paper = ? WHERE id = ?').bind(String(b.paper), id).run(); return json({ ok: true }); }
    /* the calibration strip, drawn on the approval page as the printer's own dots */
    if (b.action === 'passes' || b.action === 'look') return passDo(db, env, { id, name: (await db.prepare('SELECT name FROM printers WHERE id = ?').bind(id).first() || {}).name }, b);
    if (b.action === 'strip') { if (!b64ok(b.escpos, LIMIT.escpos)) return fail(400, 'strip'); const note = typeof b.note === 'string' && b.note.length <= 60e3 ? b.note : null;
      await db.batch([db.prepare("INSERT INTO jobs (id, printer, code, escpos, status, created, note) VALUES (?, ?, 'DA-STRIP', ?, 'queued', ?, ?)").bind(rid(), id, b.escpos, now(), note), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(now(), id)]); return json({ ok: true }); }
    if (b.action === 'test') { await db.batch([db.prepare("INSERT INTO jobs (id, printer, code, mesh, status, created) VALUES (?, ?, 'DA-TEST', ?, 'queued', ?)").bind(rid(), id, 'DIRECT ACTION - test print', now()), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(now(), id)]); return json({ ok: true }); }
    return fail(400, 'action');
  }
  return fail(404, 'not found');
}

/* ───────── a photograph passed through, so the page may read its pixels: to dither it for a slip, a PNG or a printer.
   iNaturalist's photographs only; kept a day at the edge ───────── */
const IMG_HOSTS = ['inaturalist-open-data.s3.amazonaws.com', 'static.inaturalist.org'];
async function imgThrough(url) {
  let t; try { t = new URL(url.searchParams.get('u') || ''); } catch (e) { return fail(400, 'u'); }
  if (t.protocol !== 'https:' || !IMG_HOSTS.includes(t.hostname) || !t.pathname.startsWith('/photos/')) return fail(400, 'u');
  const r = await fetch(t.toString(), { cf: { cacheEverything: true, cacheTtl: 86400 } }); const type = r.headers.get('content-type') || '';
  if (!r.ok || !type.startsWith('image/') || +(r.headers.get('content-length') || 0) > 8e6) return fail(502, 'img');
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' } });
}

/* a sound from iNaturalist passed through the same way, so the radio can lay an album's track onto a recording */
async function sndThrough(url) {
  let t; try { t = new URL(url.searchParams.get('u') || ''); } catch (e) { return fail(400, 'u'); }
  if (t.protocol !== 'https:' || !IMG_HOSTS.includes(t.hostname) || !t.pathname.startsWith('/sounds/')) return fail(400, 'u');
  const r = await fetch(t.toString(), { cf: { cacheEverything: true, cacheTtl: 604800 } }); const type = r.headers.get('content-type') || '';
  if (!r.ok || !/^(audio\/|video\/mp4)/.test(type) || +(r.headers.get('content-length') || 0) > 16e6) return fail(502, 'snd');
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=604800', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' } });
}

/* ───────── live data through novel.global (stage 4): iNaturalist and OpenStreetMap are asked here, once for everyone, and never by
   a visitor's browser. What comes back is kept: iNaturalist's answers at the edge for minutes (sightings) to a week (names), and
   OpenStreetMap's a tile at a time in the database for two weeks (places) or a month (water). A failure is never kept ───────── */
const UA = { 'user-agent': 'novel.global (https://novel.global)', accept: 'application/json' };
/* the iNaturalist routes the site uses, and how long each answer is good for, in seconds */
const INAT_PATHS = [[/^observations$/, 180], [/^observations\/histogram$/, 86400], [/^observations\/\d{1,12}$/, 3600], [/^taxa$/, 604800], [/^taxa\/\d{1,10}$/, 604800]];
let inatRest = 0;   // while iNaturalist turns novel.global away: answered at once, so the browser goes round
async function inatThrough(url) {
  const path = url.pathname.slice('/api/inat/'.length), rule = INAT_PATHS.find(r => r[0].test(path));
  if (!rule || url.search.length > 2000) return fail(400, 'inat');
  if (Date.now() < inatRest) return fail(429, 'inat');
  let r; try { r = await fetch(`https://api.inaturalist.org/v1/${path}${url.search}`, { headers: UA, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': rule[1], '300-599': 0 } } }); } catch (e) { return fail(502, 'inat'); }
  if (!r.ok) { if (r.status === 429 || r.status === 403) inatRest = Date.now() + 60e3; return fail(r.status === 429 ? 429 : 502, 'inat'); }
  return new Response(r.body, { headers: { ...JSON_H, 'cache-control': `public, max-age=${Math.min(rule[1], 300)}` } });
}
/* weather cart feed, kept an hour */
const WX_D = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max';
const WXC = new Map();
async function wxThrough(url) {
  const pair = k => { const a = (url.searchParams.get(k) || '').split(',').map(Number); return a.length === 2 && a.every(Number.isFinite) && Math.abs(a[0]) <= 90 && Math.abs(a[1]) <= 180 ? a.map(v => v.toFixed(2)) : null; };
  const at = pair('at'), sea = pair('sea'); if (!at || (url.searchParams.has('sea') && !sea)) return fail(400, 'at');
  const key = at + '|' + sea, hit = WXC.get(key); if (hit && Date.now() - hit.t < 3600e3) return new Response(hit.s, { headers: { ...JSON_H, 'cache-control': 'public, max-age=1800' } });
  const get = u => fetch(u, { headers: UA, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } } }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const [f, m] = await Promise.all([get(`https://api.open-meteo.com/v1/forecast?latitude=${at[0]}&longitude=${at[1]}&daily=${WX_D}&timezone=auto&forecast_days=7`),
    sea ? get(`https://marine-api.open-meteo.com/v1/marine?latitude=${sea[0]}&longitude=${sea[1]}&hourly=sea_level_height_msl&timezone=auto&forecast_days=7`) : null]);
  if (!f || !f.daily) return hit ? new Response(hit.s, { headers: { ...JSON_H, 'cache-control': 'no-store' } }) : fail(502, 'wx');
  const s = JSON.stringify({ at: Date.now(), daily: f.daily, tide: m && m.hourly && Array.isArray(m.hourly.sea_level_height_msl) && m.hourly.sea_level_height_msl.every(Number.isFinite) ? m.hourly.sea_level_height_msl : null });
  if (WXC.size > 200) WXC.clear(); WXC.set(key, { t: Date.now(), s });
  return new Response(s, { headers: { ...JSON_H, 'cache-control': 'public, max-age=1800' } });
}
/* news cart feed: Wikipedia's In the news and On this day, kept an hour */
const NEWS = { t: 0, s: '' };
const plain = h => String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n === 160 ? 32 : +n)).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const ECO = /\b(climate|ecolog\w*|environment\w*|species|wildlife|animals?|biodivers\w*|extinct\w*|conservation\w*|deforest\w*|forests?|coral|reefs?|oceans?|marine|whales?|dolphins?|sharks?|birds?|insects?|bees|turtles?|elephants?|tigers?|wolf|wolves|koalas?|habitats?|national parks?|emissions?|carbon|fossil fuels?|droughts?|wildfires?|bushfires?|heatwaves?|glaciers?|ice sheets?|pollution|endangered|livestock|pesticides?)\b/i;
async function ceDay(d) {
  try { const r = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&page=Portal:Current_events/${d.getUTCFullYear()}_${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]}_${d.getUTCDate()}&prop=text&format=json&formatversion=2`, { headers: UA, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } } });
    if (!r.ok) return []; const h = String(((await r.json()).parse || {}).text || ''), b = h.slice(Math.max(0, h.indexOf('current-events-content'))), out = [];
    for (const m of b.matchAll(/<li>((?:(?!<li>|<ul>|<\/li>)[\s\S])*?)<\/li>/g)) { const t = plain(m[1]).replace(/[\u200b-\u200d]/g, '').replace(/(\s*\([^()]*\))+\s*$/, '').trim(); if (t.length > 40 && t.length < 400) out.push(t); }
    return out; } catch (e) { return []; }
}
async function moreNews(day, news) {
  const a = day.split('-').map(Number), d0 = Date.UTC(a[0], a[1] - 1, a[2]), seen = new Set(news.map(s => s.slice(0, 40)));
  let pool = []; for (let i = 0; i < 3 && (i < 2 || pool.length < 10); i++) pool = pool.concat(await ceDay(new Date(d0 - i * 864e5)));
  pool = pool.filter(s => { const k = s.slice(0, 40); if (seen.has(k)) return false; seen.add(k); return true; });
  const more = pool.slice(0, 10);
  if (![...news, ...more].some(s => ECO.test(s))) { let eco = pool.find(s => ECO.test(s)); for (let i = 2; !eco && i < 5; i++) eco = (await ceDay(new Date(d0 - i * 864e5))).find(s => ECO.test(s)); if (eco) more.splice(Math.min(4, more.length), more.length > 4 ? 1 : 0, eco); }
  return more.map(s => s.slice(0, 320));
}
async function newsThrough() {
  if (NEWS.s && Date.now() - NEWS.t < 3600e3) return new Response(NEWS.s, { headers: { ...JSON_H, 'cache-control': 'public, max-age=1800' } });
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date());
  let j = null; try { const r = await fetch(`https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${day.replace(/-/g, '/')}`, { headers: UA, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } } }); if (r.ok) j = await r.json(); } catch (e) { /* none */ }
  if (!j) return NEWS.s ? new Response(NEWS.s, { headers: { ...JSON_H, 'cache-control': 'no-store' } }) : fail(502, 'news');
  /* the last day or two of events, nothing older; In the news (the same for a week or more) only when there are none */
  const itn = (j.news || []).slice(0, 5).map(n => plain(n.story).slice(0, 320)).filter(Boolean), fresh = await moreNews(day, []);
  const news = fresh.length ? fresh.slice(0, 5) : itn, more = fresh.length ? fresh.slice(5, 10) : [];
  NEWS.s = JSON.stringify({ day, news, more,
    otd: (j.onthisday || []).slice(0, 3).map(o => ({ y: +o.year || 0, t: plain(o.text).slice(0, 240) })).filter(o => o.t) }); NEWS.t = Date.now();
  return new Response(NEWS.s, { headers: { ...JSON_H, 'cache-control': 'public, max-age=1800' } });
}
/* book cart feed: one public-domain book, a page at a time */
/* twenty public-domain books, a page a print; always opens on page 1 */
const BOOKS = [
  [4341, 'Mutual Aid', 'Peter Kropotkin', 1902, 'Evolution read as cooperation: ants, birds, villages and guilds that last by helping each other. A field guide for anyone building a commons.', '^INTRODUCTION$'],
  [23428, 'The Conquest of Bread', 'Peter Kropotkin', 1892, 'A working plan for a city that feeds, houses and warms everyone first. Read it for the arithmetic of enough.', '^THE CONQUEST OF BREAD$'],
  [3261, 'News from Nowhere', 'William Morris', 1890, 'A man wakes in a future London of gardens, craft and no money. Work turns to pleasure and the Thames runs clean.', '^CHAPTER I: DISCUSSION'],
  [32, 'Herland', 'Charlotte Perkins Gilman', 1915, 'Three explorers find a country of women who have run it well for two thousand years. A sharp, funny audit of what passes for normal.', '^CHAPTER 1\\.'],
  [18247, 'The Last Man', 'Mary Shelley', 1826, 'A plague empties the world one city at a time. Shelley on grief, politics and who is left to remember.'],
  [21970, 'The Scarlet Plague', 'Jack London', 1912, 'Sixty years after the sickness, an old man tells boys on a wild coast what the cities were. Short, bleak and clear.'],
  [1906, 'Erewhon', 'Samuel Butler', 1872, 'A country that jails the sick, nurses the criminal and once smashed its machines in case they evolved. The Book of the Machines still reads as news.', '^CHAPTER I\\. WASTE LANDS$'],
  [10002, 'The House on the Borderland', 'William Hope Hodgson', 1908, 'A recluse\u2019s journal from a house at the edge of time. He watches the sun die from his study chair.', '^THE FINDING OF THE MANUSCRIPT$'],
  [8492, 'The King in Yellow', 'Robert W. Chambers', 1895, 'Stories around a play that unmakes whoever reads it. Art as contagion; the first four are the ones to keep.'],
  [769, 'The Book of Tea', 'Kakuzo Okakura', 1906, 'A small case for the imperfect, made through a cup of tea. On rooms, flowers and living lightly.', '^I\\. The Cup of Humanity'],
  [216, 'Tao Teh King', 'Laozi, tr. James Legge', 1891, 'Eighty-one short chapters on yielding, emptiness and the strength of water. Small enough to carry, deep enough to keep returning to.', '^Ch\\. 1\\.'],
  [59709, 'Chuang Tzu', 'Zhuangzi, tr. Herbert Giles', 1889, 'A butterfly dream, a useless tree that lives long, a cook whose knife never dulls. Philosophy told as jokes and parables.'],
  [1017, 'The Soul of Man under Socialism', 'Oscar Wilde', 1891, 'Wilde argues for socialism so that everyone can become an individual. Machines take the dull work; people make art.', '^THE chief advantage'],
  [833, 'The Theory of the Leisure Class', 'Thorstein Veblen', 1899, 'Where conspicuous consumption was named. A dry, exact anatomy of status, waste and display.', '^Chapter One'],
  [1022, 'Walking', 'Henry David Thoreau', 1862, 'An essay on sauntering toward the wild. The line about wildness preserving the world begins here.', '^I wish to speak'],
  [201, 'Flatland', 'Edwin A. Abbott', 1884, 'A square in a flat world is shown a third dimension. A satire of rank and a lesson in seeing past your own plane.', '^PART I\\b'],
  [408, 'The Souls of Black Folk', 'W. E. B. Du Bois', 1903, 'Essays that named double consciousness and the colour line. History, sociology and song in one book.', '^The Forethought$'],
  [1408, 'The Natural History of Selborne', 'Gilbert White', 1789, 'Letters from a parish naturalist who watched swifts, tortoises and earthworms for decades. The root text of attending to one place.', '^LETTERS to THOMAS PENNANT'],
  [36541, 'Unto This Last', 'John Ruskin', 1862, 'Four essays against an economics of pure profit. There is no wealth but life.', '^UNTO THIS LAST:$'],
  [11438, 'The Willows', 'Algernon Blackwood', 1907, 'Two men canoe the Danube into a marsh where the land itself seems to watch. Nature as presence, past the edge of the known.', '^I\\.$']
];
/* three shelves: made up, true, and how to get by */
BOOKS.push(
  [34607, 'Woodcraft and Camping', 'George Washington Sears', 1884, 'Nessmuk, a small man in a light canoe, on travelling light, cooking simply and sleeping dry.', ''],
  [29558, 'Boy Scouts Handbook', 'Boy Scouts of America', 1911, 'Knots, fires, first aid, tracking, and finding north without a compass.', ''],
  [28255, 'Shelters, Shacks and Shanties', 'Daniel Carter Beard', 1914, 'A roof from what is to hand: lean-tos, bark huts and log cabins, drawn step by step.', ''],
  [44215, 'The Book of Camp-Lore and Woodcraft', 'Daniel Carter Beard', 1920, 'Fires for every weather, packs, camp tools and the old knots.', ''],
  [54138, 'Camp Cookery', 'Maria Parloa', 1878, 'Bread, fish and stews over a fire, and what to pack, from a teacher of cooking.', ''],
  [48929, 'Backwoods Surgery & Medicine', 'Charles Stuart Moody', 1910, 'Care far from a doctor, as it was done in 1910. Read it as history.', '']);
const SHELF = { fic: [3261, 32, 18247, 21970, 1906, 10002, 8492, 201, 11438], how: [34607, 29558, 28255, 44215, 54138, 48929] };
/* an island's own shelf: the books its keeper chose, in their order (s=4341.32.3261); any not on the site's shelf are passed over */
const shelfPick = s => { const ids = /^\d{1,7}(?:\.\d{1,7}){0,39}$/.test(s || '') ? s.split('.').map(Number) : []; return ids.map(i => BOOKS.find(b => b[0] === i)).filter(Boolean); };
const shelfOf = s => shelfPick(s).length ? shelfPick(s) : s === 'fic' || s === 'how' ? BOOKS.filter(b => SHELF[s].includes(b[0])) : s === 'non' ? BOOKS.filter(b => !SHELF.fic.includes(b[0]) && !SHELF.how.includes(b[0])) : BOOKS;
const BOOKP = new Map(), BOOKW = new Map();
/* Gutenberg, then its mirror (the id's digits as folders, all but the last), then the copy kept when either last answered */
const gutDir = id => { const d = String(id); return d.length < 2 ? '0/' + d : d.slice(0, -1).split('').join('/') + '/' + d; };
async function gutText(id) {
  const urls = [`https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`, `https://gutenberg.pglaf.org/${gutDir(id)}/${id}-0.txt`, `https://gutenberg.pglaf.org/${gutDir(id)}/${id}.txt`];
  for (const u of urls) { try { const r = await fetch(u, { headers: UA, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 30 * 86400, '300-599': 0 } } }); if (!r.ok) continue;
    const by = new Uint8Array(await r.arrayBuffer()); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(by); } catch { t = new TextDecoder('windows-1252').decode(by); }
    if (t.includes('*** START') && t.includes('*** END')) return t; } catch {} }
  return '';
}
async function bookPages(bk, env) {
  if (BOOKP.has(bk[0])) return BOOKP.get(bk[0]);
  const kept = 'books/' + bk[0] + '.json';
  try { const o = env && env.MEDIA ? await env.MEDIA.get(kept) : null; const pg = o ? await o.json() : null; if (Array.isArray(pg) && pg.length) { BOOKP.set(bk[0], pg); return pg; } } catch {}
  const t = env && env.NO_NET ? '' : await gutText(bk[0]);
  if (!t) return null;
  const a = t.indexOf('*** START'), b = t.indexOf('*** END'); if (a < 0 || b < 0) return null;
  const body = t.slice(t.indexOf('\n', a) + 1, b).replace(/\r/g, '').replace(/^Produced by.*$/m, '');
  const paras = body.split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').replace(/_/g, '').replace(/--/g, '\u2014').trim()).filter(p => p && !/^\[Illustration/.test(p));
  let s = bk[5] ? paras.findIndex(p => new RegExp(bk[5]).test(p)) : -1;
  if (s < 0) { s = paras.findIndex(p => p.length >= 300); if (s < 0) s = 0; let k = 0; while (s > 0 && k < 2 && paras[s - 1].length < 70) { s--; k++; } }
  paras.splice(0, s);
  const pages = []; let cur = '';
  const add = x => { if (cur && cur.length + x.length > 4800) { pages.push(cur); cur = ''; } cur = cur ? cur + '\n\n' + x : x; };
  paras.forEach(p => { if (p.length <= 4800) return add(p); let bit = ''; p.split(/(?<=[.;:!?])\s+/).forEach(x => { if (bit && bit.length + x.length > 4000) { add(bit); bit = ''; } bit = bit ? bit + ' ' + x : x; }); if (bit) add(bit); });
  if (cur) pages.push(cur); if (pages.length) { BOOKP.set(bk[0], pages); try { if (env && env.MEDIA && !(await env.MEDIA.head(kept))) { const js = JSON.stringify(pages); if (js.length < 4e6) await env.MEDIA.put(kept, js, { httpMetadata: { contentType: 'application/json' } }); } } catch {} } return pages;
}
/* a book's pages laid again at a shorter length (SHORT, MEDIUM), paragraph by paragraph, a long one by its sentences; kept once each */
const BOOKL = new Map();
function bookLen(id, pages, max) { const k = id + ':' + max; if (BOOKL.has(k)) return BOOKL.get(k);
  const out = []; let cur = ''; const add = x => { if (cur && cur.length + x.length > max) { out.push(cur); cur = ''; } cur = cur ? cur + '\n\n' + x : x; };
  pages.join('\n\n').split(/\n\n+/).forEach(p => { if (p.length <= max) return add(p); let bit = ''; p.split(/(?<=[.;:!?])\s+/).forEach(x => { if (bit && bit.length + x.length > max * 0.8) { add(bit); bit = ''; } bit = bit ? bit + ' ' + x : x; }); if (bit) add(bit); });
  if (cur) out.push(cur); if (BOOKL.size > 60) BOOKL.clear(); BOOKL.set(k, out); return out; }
async function bookThrough(url, env, ctx) {
  /* the site's shelf alone (for a keeper choosing their island's): no book is fetched */
  if (url.searchParams.has('list')) return json({ ids: BOOKS.map(b => b[0]), all: BOOKS.map(b => b[1] + ' · ' + b[2]) });
  const q = url.searchParams, L = shelfOf(q.get('s')), bi = Math.max(1, Math.min(L.length, Math.round(+q.get('b') || 1))), bk = L[bi - 1];
  let work = BOOKW.get(bk[0]); if (!work && !BOOKP.has(bk[0])) { work = bookPages(bk, env).finally(() => BOOKW.delete(bk[0])); BOOKW.set(bk[0], work); if (ctx && ctx.waitUntil) ctx.waitUntil(work.catch(() => null)); }
  let pages = BOOKP.get(bk[0]) || await Promise.race([work, new Promise(ok => setTimeout(() => ok('wait'), 3500))]);
  if (pages === 'wait') return json({ b: bi, books: L.length, all: L.map(x => x[1] + ' · ' + x[2]), ids: L.map(x => x[0]), title: bk[1], author: bk[2], year: bk[3], review: bk[4], p: 1, of: 1, text: '', warming: 1 });
  if (!pages || !pages.length) return fail(502, 'book');
  const zl = { s: 1500, m: 3000 }[q.get('z')]; if (zl) pages = bookLen(bk[0], pages, zl);
  const n = pages.length, p0 = Math.max(1, Math.min(1e6, Math.round(+q.get('p') || 1))), p = ((p0 - 1) % n) + 1;
  return json({ b: bi, books: L.length, all: L.map(x => x[1] + ' · ' + x[2]), ids: L.map(x => x[0]), title: bk[1], author: bk[2], year: bk[3], review: p === 1 ? bk[4] : '', p, of: n, text: pages[p - 1] });
}
/* ───────── CLASS (/class): a teacher's card on their island. Up to four classes at once, each its students, its weeks and what each
   week holds, and its dates (what is due). Locked, students see names, the week's content and the dates; each opens their own name with
   their species, ticks this week only, and can link their print code or their ghost island. Unlocked, it is the owner's to edit. The
   species are never shown to anyone but the owner ───────── */
const CLS = { classes: 4, students: 60, weeks: 20, items: 12, dates: 20, file: 15 * 1024 * 1024 };
const clsTxt = (v, n) => typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, n) : '';
const clsDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(Date.parse(v)) ? v : '';
const clsUrl = v => typeof v === 'string' && /^(https:\/\/[^\s"<>]{3,500}|\/api\/class\/file\/[a-z0-9-]{1,40}\/[a-z0-9]{8,16})$/.test(v) ? v : '';
const clsId = (v, d) => typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v) ? v : d;
/* one week's items: words, a checklist, a link, a file (a PDF or Google Slides), a book from the book club */
const clsItem = it => { if (!it || typeof it !== 'object') return null; const k = ['text', 'list', 'link', 'file', 'book'].includes(it.k) ? it.k : null; if (!k) return null;
  const o = { k, t: clsTxt(it.t, k === 'text' ? 3000 : 120), ...(it.hide ? { hide: true } : {}) };
  if (k === 'list') o.l = (Array.isArray(it.l) ? it.l : []).map(x => clsTxt(x, 160)).filter(Boolean).slice(0, 20);
  if (k === 'link' || k === 'file') { o.u = clsUrl(it.u); if (!o.u) return null; }
  if (k === 'book') { o.a = clsTxt(it.a, 80); const bu = clsUrl(it.u); if (bu) o.u = bu; if (!o.t) return null; }
  return k === 'text' && !o.t ? null : o; };
const clsOne = (c, i) => { c = c && typeof c === 'object' ? c : {};
  const students = (Array.isArray(c.students) ? c.students : []).map((s, j) => s && typeof s === 'object' && clsTxt(s.name, 60) ? { id: clsId(s.id, 's' + j), name: clsTxt(s.name, 60), sp: clsTxt(s.sp, 40).toUpperCase() } : null).filter(Boolean).slice(0, CLS.students);
  const weeks = Math.max(1, Math.min(CLS.weeks, Math.round(+c.weeks) || 12)), content = {};
  for (let w = 1; w <= weeks; w++) { const l = (c.content && Array.isArray(c.content[w]) ? c.content[w] : []).map(clsItem).filter(Boolean).slice(0, CLS.items); if (l.length) content[w] = l; }
  const dates = (Array.isArray(c.dates) ? c.dates : []).map(d => d && typeof d === 'object' && clsTxt(d.t, 120) ? { t: clsTxt(d.t, 120), due: clsDay(d.due), w: clsTxt(d.w, 12), r: clsTxt(d.r, 3000), u: clsUrl(d.u) } : null).filter(Boolean).slice(0, CLS.dates);
  const wk = {}; for (let w = 1; w <= weeks; w++) { const x = c.wk && c.wk[w]; if (!x || typeof x !== 'object') continue; const n = clsTxt(x.n, 40), code = clsTxt(x.code, 24).toUpperCase().replace(/\s+/g, ' '), read = clsTxt(x.read, 300), copy = clsTxt(x.copy, 1500), chal = clsTxt(x.chal, 600);
    if (n || code || read || copy || chal) wk[w] = { ...(n ? { n } : {}), ...(code ? { code } : {}), ...(read ? { read } : {}), ...(copy ? { copy } : {}), ...(chal ? { chal } : {}) }; }
  return { id: clsId(c.id, 'c' + i), name: clsTxt(c.name, 80) || 'CLASS', start: clsDay(c.start), weeks, wk, breaks: (Array.isArray(c.breaks) ? c.breaks : []).map(clsDay).filter(Boolean).slice(0, 6), students, content, dates }; };
const clsDoc = d => { d = d && typeof d === 'object' ? d : {}; const classes = (Array.isArray(d.classes) ? d.classes : []).slice(0, CLS.classes).map(clsOne);
  return { locked: !!d.locked, classes }; };
/* the teaching week a day falls in: weeks run Monday to Sunday from the start; a break week (its Monday listed) is not counted */
const clsMonday = s => { const t = Date.parse(s + 'T00:00:00Z'), d = new Date(t).getUTCDay(); return t - ((d + 6) % 7) * DAY; };
function clsWeekOf(c, day) { if (!c.start) return 0; const t = Date.parse(day + 'T00:00:00Z'), m0 = clsMonday(c.start), br = new Set(c.breaks.map(b => clsMonday(b)));
  if (t < Date.parse(c.start + 'T00:00:00Z')) return 0; let n = 0;
  for (let m = m0; n < c.weeks; m += 7 * DAY) { if (br.has(m)) { if (t >= m && t < m + 7 * DAY) return 0; continue; } n++; if (t >= m && t < m + 7 * DAY) return n; } return 0; }
/* each class's weeks as days: week n's Monday, and the last day the course runs */
function clsCal(c) { if (!c.start) return { days: [], end: '' }; const br = new Set(c.breaks.map(b => clsMonday(b))), out = []; let m = clsMonday(c.start);
  while (out.length < c.weeks) { if (!br.has(m)) out.push(new Date(m).toISOString().slice(0, 10)); m += 7 * DAY; }
  return { days: out, end: out.length ? new Date(Date.parse(out[out.length - 1]) + 4 * DAY).toISOString().slice(0, 10) : '' }; }
/* who may change a class: the island's keeper by their key, or the approval page for novel.global's own */
async function clsOwner(db, env, req) { const k = bearer(req); if (!k) return null; if (env.ADMIN_KEY && !(await guessShut(db, env, req, 'admin')) && await same(k, env.ADMIN_KEY)) return 'novelglobal';
  /* an island's old key is counted as that, never against the approval page's password */
  const ik = /^[A-Za-z0-9_-]{16,64}$/.test(k); if (ik && await guessShut(db, env, req, 'isle')) return null; const p = ik ? await db.prepare('SELECT id FROM printers WHERE owner = ?').bind(await sha256(k)).first() : null; if (!p) await guessNote(db, env, req, ik ? 'isle' : 'admin', k); return p ? p.id : null; }
const clsGet = async (db, isle) => { const r = await db.prepare('SELECT doc FROM classes WHERE isle = ?').bind(isle).first(); return r ? clsDoc(jsonOf(r.doc) || {}) : null; };
/* what anyone sees: names without species, the week's content but not what is hidden, the dates */
const clsPublic = (d, day) => ({ locked: true, classes: d.classes.filter(c => c.students.length).map(c => ({ id: c.id, name: c.name, start: c.start, weeks: c.weeks, breaks: c.breaks, ...clsCal(c), now: clsWeekOf(c, day),
  wk: Object.fromEntries(Object.entries(c.wk || {}).map(([w, x]) => { const { code, ...o } = x; return [w, { ...o, ...(code ? { lock: true } : {}) }]; })),
  students: c.students.map(s => ({ id: s.id, name: s.name })), content: Object.fromEntries(Object.entries(c.content).map(([w, l]) => [w, l.filter(i => !i.hide)]).filter(([, l]) => l.length)), dates: c.dates })) });
/* a course card: a name, and twelve weeks, each a name, a question, four lines, a slip and its slides */
const crsTxt = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, n) : '';
function coursesOf(j) { const l = Array.isArray(j) ? j : j && typeof j === 'object' ? Object.values(j) : [];
  return l.slice(0, 6).map(c => { if (!c || typeof c !== 'object' || !/^[a-z0-9-]{1,20}$/.test(c.id || '')) return null;
    const weeks = (Array.isArray(c.weeks) ? c.weeks : []).slice(0, 16).map(w => w && typeof w === 'object' ? { n: crsTxt(w.n, 40), q: crsTxt(w.q, 200), d: crsTxt(w.d, 400), p: crsTxt(w.p, 400), l: crsTxt(w.l, 400), k: crsTxt(w.k, 400),
      s: (Array.isArray(w.s) ? w.s : []).slice(0, 40).map(x => crsTxt(x, 120)), a: (Array.isArray(w.a) ? w.a : []).slice(0, 40).map(x => crsTxt(x, 200)), o: crsTxt(w.o, 200), ph: crsTxt(w.ph, 200), deck: /^[\w-]{10,80}$/.test(w.deck || '') ? w.deck : '' } : null).filter(Boolean);
    return weeks.length ? { id: c.id, name: crsTxt(c.name, 80), look: c.look === 'fai' ? 'fai' : 'sis', weeks } : null; }).filter(Boolean); }
/* the Wild Axis: its cards as the owner keeps them in admin (WORDS > WILD AXIS), cleaned to known fields and sizes */
function wildOf(j) { const o = j && typeof j === 'object' ? j : {}, l = Array.isArray(o) ? o : Array.isArray(o.cards) ? o.cards : [];
  const cards = l.slice(0, 40).map(c => { if (!c || typeof c !== 'object' || !/^[IVXLC0]{1,7}$/.test(c.n || '')) return null; const w0 = c.w && typeof c.w === 'object' ? c.w : {}, w = {};
    ['W', 'I', 'S', 'H'].forEach(k => { const t = crsTxt(w0[k], 3000); if (t) w[k] = t; });
    const v = (Array.isArray(c.v) ? c.v : [c.s].concat(Array.isArray(c.r) ? c.r : [])).slice(0, 8).map(x => crsTxt(x, 5000)).filter(Boolean);
    const l = (Array.isArray(c.l) ? c.l : []).slice(0, 12).map(x => x && typeof x === 'object' && /^https:\/\/[^\s"<>]{4,300}$/.test(x.u || '') && crsTxt(x.t, 90) ? { t: crsTxt(x.t, 90), d: crsTxt(x.d, 80), u: x.u } : null).filter(Boolean);
    return { n: c.n, t: crsTxt(c.t, 80), h: crsTxt(c.h, 400), f: crsTxt(c.f, 90), i: crsTxt(c.i, 2000), v, w, l }; }).filter(c => c && c.t);
  const q = (o.cover && Array.isArray(o.cover.q) ? o.cover.q : []).slice(0, 8).map(x => crsTxt(x, 200)).filter(Boolean);
  return { cover: { q }, cards }; }
/* the face: paper and ink as the course cards' own page draws them, Poppins carried inside (an image loads no fonts of its own) */
const FACE_NAME = { sis: 'Sustainable Innovation Strategies', fai: 'Fashion AI' };
const FACE_INK = { '--s1': '#2F8F8A', '--s2': '#5E9A4C', '--s3': '#D9A43A', '--f1': '#C35A6E', '--f2': '#D48A3A', '--f3': '#1D3F8F', '--ink': '#1A1E24' };
const svgEsc = t => String(t || '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const wrapAt = (t, n, most) => { const out = []; let line = ''; for (const w of String(t || '').split(/\s+/).filter(Boolean)) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line);
  if (out.length > most) { out.length = most; out[most - 1] = out[most - 1].replace(/\s*\S*$/, '') + '…'; } return out; };
async function faceFont(env, url, f) { try { const r = await env.ASSETS.fetch(new Request(new URL('/vendor/fonts/' + f, url.origin))); if (!r.ok) return ''; const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); } catch { return ''; } }
async function courseFace(env, url, c) {
  const look = c.look === 'fai' ? ['--f1', '--f2', '--f3'] : ['--s1', '--s2', '--s3'], w1 = c.weeks[0] || {}, [b4, b6] = await Promise.all(['poppins-latin-400-normal.woff2', 'poppins-latin-600-normal.woff2'].map(f => faceFont(env, url, f)));
  const art = plate({ id: c.id, look: c.look, c: look }, 1).replace(/var\((--[\w-]+)\)/g, (m, v) => FACE_INK[v] || '#1A1E24').replace(/ class="wc"/g, ' style="mix-blend-mode:multiply"')
    .replace('<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">', '<svg x="0" y="150" width="600" height="400" viewBox="20 0 360 240" preserveAspectRatio="xMidYMid slice">');
  const name = wrapAt(c.name, 22, 2).map((l, i) => `<text x="40" y="${78 + i * 46}" font-family="P" font-weight="600" font-size="38" fill="#1A1E24">${svgEsc(l)}</text>`).join('');
  const q = wrapAt(w1.q, 28, 2).map((l, i) => `<text x="40" y="${620 + i * 40}" font-family="P" font-size="31" fill="#1A1E24">${svgEsc(l)}</text>`).join('');
  let tabs = '', x = 40, n = 0; const unit = (520 - 3 * 12 - 11 * 5) / 12; [3, 3, 4, 2].forEach((len, si) => { if (si) x += 12; for (let i = 0; i < len; i++) { tabs += `<rect x="${x.toFixed(1)}" y="744" width="${unit.toFixed(1)}" height="${n === 0 ? 4 : 3}" fill="${n === 0 ? '#1A1E24' : '#D3D9DB'}"/>`; x += unit + 5; n++; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800"><defs><style>${b4 ? `@font-face{font-family:P;src:url(data:font/woff2;base64,${b4});font-weight:400}` : ''}${b6 ? `@font-face{font-family:P;src:url(data:font/woff2;base64,${b6});font-weight:600}` : ''}</style>`
    + '<filter id="wc" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="26"/><feGaussianBlur stdDeviation="2.4"/></filter></defs>'
    + `<rect width="600" height="800" rx="6" fill="#F8F9F7"/>${name}${art}${q}${tabs}</svg>`;
}
async function classApi(req, env, url, db, ctx) {
  const p = url.pathname.split('/').filter(Boolean).slice(2), m = req.method, day = melDay();
  /* a file kept for a class: a PDF its owner put up */
  if (p[0] === 'file' && m === 'GET') { if (!env.MEDIA || !/^[a-z0-9-]{1,40}$/.test(p[1] || '') || !/^[a-z0-9]{8,16}$/.test(p[2] || '')) return fail(404, 'not found');
    const o = await r2Get(env, `class/${p[1]}/${p[2]}.pdf`); if (!o) return fail(404, 'not found');
    return new Response(o.body, { headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } }); }
  if (p[0] === 'file' && m === 'POST') { const isle = await clsOwner(db, env, req); if (!isle) return fail(401, 'key'); if (!env.MEDIA) return fail(503, 'no store');
    const b = new Uint8Array(await req.arrayBuffer()); if (!b.length || b.length > CLS.file) return fail(400, 'size'); if (String.fromCharCode(...b.slice(0, 5)) !== '%PDF-') return fail(400, 'pdf');
    const id = rid(12).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12).padEnd(8, '0'); await r2Put(env, `class/${isle}/${id}.pdf`, b, 'application/pdf');
    return json({ u: `/api/class/file/${isle}/${id}` }, 201); }
  /* a student opens their name: their species, then this week ticked (only this week), and a code or a ghost island linked if they like */
  if (p[0] === 'in' && m === 'POST') { /* a whole class shares one Wi-Fi: only what was wrong is counted closely */
    if (await guessShut(db, env, req, 'class') || await tooMany(db, env, req, 'class', 400, 10 * 60e3)) return fail(429, 'slow down');
    const b = await body(req, 4096), isle = /^[a-z0-9-]{1,40}$/.test(b.isle || '') ? b.isle : 'novelglobal', d = await clsGet(db, isle); if (!d || !d.locked) return fail(404, 'no class');
    const c = d.classes.find(x => x.id === b.c), s = c && c.students.find(x => x.id === b.s); if (!s) return fail(404, 'not found');
    /* one name can be tried twelve times from one place, however busy the rest of the room is */
    const nm = `${isle}|${c.id}|${s.id}`, said = String(b.sp || '').trim().toUpperCase().slice(0, 80); if (await guessShut(db, env, req, 'name', false, nm)) return fail(429, 'slow down');
    if (!s.sp || String(b.sp || '').trim().toUpperCase().replace(/\s+/g, ' ') !== s.sp) { await guessNote(db, env, req, 'class', `${nm}|${said}`); await guessNote(db, env, req, 'name', said, nm); return fail(403, 'species'); }
    const wk = clsWeekOf(c, day), t = now(), ops = [];
    const wcode = (c.wk && c.wk[wk] && c.wk[wk].code) || ''; if (b.here && wk && wcode && String(b.code || '').trim().toUpperCase().replace(/\s+/g, ' ') !== wcode) { await guessNote(db, env, req, 'class', `${isle}|${c.id}|${wk}|${String(b.code || '').trim().toUpperCase().slice(0, 80)}`); return fail(403, 'code'); }
    if (b.here && wk) ops.push(db.prepare('INSERT OR IGNORE INTO class_marks (isle, cls, sid, week, at) VALUES (?, ?, ?, ?, ?)').bind(isle, c.id, s.id, wk, t));
    const link = typeof b.link === 'string' ? b.link.trim() : null; if (link !== null) { const ok = /^(?:[A-HJ-NP-Z2-9]{3}|[A-HJ-NP-Z2-9]{6})$/i.test(link) || JOIN_ID.test(link) || link === '';
      if (!ok) return fail(400, 'link'); ops.push(link ? db.prepare('INSERT INTO class_links (isle, cls, sid, link, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(isle, cls, sid) DO UPDATE SET link = excluded.link, at = excluded.at').bind(isle, c.id, s.id, link.toUpperCase() === link || /^[a-z]/.test(link) ? link : link.toUpperCase(), t) : db.prepare('DELETE FROM class_links WHERE isle = ? AND cls = ? AND sid = ?').bind(isle, c.id, s.id)); }
    if (ops.length) await db.batch(ops);
    const { results } = await db.prepare('SELECT week FROM class_marks WHERE isle = ? AND cls = ? AND sid = ? ORDER BY week').bind(isle, c.id, s.id).all(), ln = await db.prepare('SELECT link FROM class_links WHERE isle = ? AND cls = ? AND sid = ?').bind(isle, c.id, s.id).first();
    return json({ ok: true, now: wk, here: results.map(r => r.week), link: ln ? ln.link : '' }); }
  if (p.length) return fail(404, 'not found');
  /* the owner: the whole of it, species and who came which week; and the changes */
  const own = await clsOwner(db, env, req);
  if (m === 'POST') { if (!own) return fail(401, 'key'); const b = await body(req, 400e3), doc = clsDoc(b.doc);
    await db.prepare('INSERT INTO classes (isle, doc, at) VALUES (?, ?, ?) ON CONFLICT(isle) DO UPDATE SET doc = excluded.doc, at = excluded.at').bind(own, JSON.stringify(doc), now()).run(); }
  if (own && (m === 'POST' || url.searchParams.get('own') === '1')) { const d = (await clsGet(db, own)) || { locked: false, classes: [] };
    const { results: mk } = await db.prepare('SELECT cls, sid, week FROM class_marks WHERE isle = ?').bind(own).all(), { results: lk } = await db.prepare('SELECT cls, sid, link FROM class_links WHERE isle = ?').bind(own).all();
    return json({ own: true, isle: own, doc: d, cal: d.classes.map(c => ({ ...clsCal(c), now: clsWeekOf(c, day) })), marks: mk, links: lk }); }
  const isle = /^[a-z0-9-]{1,40}$/.test(url.searchParams.get('isle') || '') ? url.searchParams.get('isle') : 'novelglobal', d = await clsGet(db, isle);
  return json(d && d.locked && d.classes.some(c => c.students.length) ? { isle, ...clsPublic(d, day) } : { isle, locked: false });
}
/* ───────── the book club (another island's card, /bookclub): a hundred titles a genre from Open Library, most printed first (it changes
   slowly, so each list is kept a month); a book's preview (its description and first line); a book a list names, looked up. Each answer
   is kept (R2), so the club opens at once after the first ask, and an island keeps the lists on its shelf ───────── */
const CLUB = [['fiction', 'fiction'], ['crime', 'mystery_and_detective_stories'], ['sf', 'science_fiction'], ['fantasy', 'fantasy'], ['romance', 'romance'], ['horror', 'horror'],
  ['historical', 'historical_fiction'], ['short', 'short_stories'], ['poetry', 'poetry'], ['drama', 'drama'], ['essays', 'essays'], ['biography', 'biography'], ['history', 'history'],
  ['philosophy', 'philosophy'], ['art', 'art'], ['nature', 'nature'], ['food', 'cooking'], ['travel', 'travel'], ['young', 'young_adult_fiction'], ['children', 'juvenile_fiction'], ['graphic', 'graphic_novels']];
const CLUBM = new Map(), OL = 'https://openlibrary.org';
const clubText = (v, n) => String(v && typeof v === 'object' ? v.value || '' : v || '').replace(/\r/g, '').replace(/\[\d+\]|\(\[source\]\[\d+\]\)|\[source\]\[\d+\]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
async function clubKept(env, ctx, key, age, make) {
  const t = now(), m = CLUBM.get(key); if (m && t - m.at < age) return m;
  let old = m || null; if (!old) try { const o = env.MEDIA ? await env.MEDIA.get(key) : null; old = o ? await o.json() : null; } catch { old = null; }
  if (old && t - old.at < age) { CLUBM.set(key, old); return old; }
  /* NO_NET: the test servers ask nothing outside, so a test passes or fails the same on every machine */
  let fresh = null; if (!env.NO_NET) try { fresh = await make(); } catch { fresh = null; }
  if (!fresh) return old;
  fresh.at = t; CLUBM.set(key, fresh); if (env.MEDIA) { const put = env.MEDIA.put(key, JSON.stringify(fresh), { httpMetadata: { contentType: 'application/json' } }).catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(put); else await put; }
  return fresh;
}
/* English only: Open Library lists each edition's first line, in any language; the club takes the first that reads as English */
const EN_W = new Set(['the', 'and', 'of', 'a', 'to', 'in', 'i', 'was', 'it', 'he', 'she', 'that', 'is', 'my', 'his', 'her', 'with', 'for', 'on', 'had', 'as', 'at', 'there', 'one', 'when', 'we', 'you', 'not', 'this', 'from', 'by', 'were', 'have', 'an', 'all', 'they', 'be', 'but']);
const isEn = t => { const s = String(t || ''), w = s.toLowerCase().match(/[a-z\u00c0-\u024f']+/g) || [], odd = (s.match(/[\u0100-\u024f\u0370-\u1fff\u3000-\uffff]/g) || []).length;
  return w.length > 0 && odd <= Math.max(1, s.length * 0.01) && (w.length < 4 || w.filter(x => EN_W.has(x)).length / w.length >= 0.12); };
const enOf = a => (Array.isArray(a) ? a : [a]).map(x => clubText(x, 400)).find(x => x && isEn(x)) || '';
const olGet = async u => { const r = await fetch(OL + u, { headers: UA, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('ol ' + r.status); return r.json(); };
async function clubThrough(req, env, url, db, ctx) {
  const q = url.searchParams, out = o => new Response(JSON.stringify(o), { headers: { ...JSON_H, 'cache-control': 'public, max-age=3600' } });
  const asked = async () => !(await tooMany(db, env, req, 'club', 60, 10 * 60e3));
  /* a genre: its hand-kept shelf, full books (public domain) first, each part by its year. Nothing asked of anyone, so it opens at once, offline too */
  if (q.has('g')) { const g = CLUB.find(x => x[0] === q.get('g')); if (!g || !CLUB_BOOKS[g[0]]) return fail(400, 'g');
    const books = CLUB_BOOKS[g[0]].map(b => ['', b[0], b[1], b[2], 0, '', fullOf(b[2]) && b[3] !== 0 ? 1 : 0]).sort((a, b) => (b[6] - a[6]) || (yearOf(a[3]) - yearOf(b[3])));
    return new Response(JSON.stringify({ g: g[0], books }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=86400' } }); }
  if (q.has('w')) { const w = q.get('w'); if (!/^OL\d{1,10}W$/.test(w)) return fail(400, 'w');
    const d = await clubKept(env, ctx, 'bookclub/w2-' + w + '.json', 90 * DAY, async () => { if (!(await asked())) return null;
      const [wk, s] = await Promise.all([olGet(`/works/${w}.json`), olGet(`/search.json?q=key:/works/${w}&fields=first_sentence,number_of_pages_median,ia,public_scan_b&limit=1`).catch(() => ({}))]); const d0 = (s.docs || [])[0] || {};
      const dd = clubText(wk.description, 8000); return { w, d: isEn(dd) ? dd : '', f: enOf(d0.first_sentence || []), pp: d0.number_of_pages_median || null, ia: d0.public_scan_b && d0.ia ? String(d0.ia[0]).slice(0, 80) : '' }; });
    return d ? out(d) : fail(502, 'preview'); }
  if (q.has('q')) { const t = String(q.get('q')).replace(/\s+/g, ' ').trim().slice(0, 160); if (t.length < 2) return fail(400, 'q');
    const d = await clubKept(env, ctx, 'bookclub/q2-' + encodeURIComponent(t.toLowerCase()).slice(0, 400) + '.json', 90 * DAY, async () => { if (!(await asked())) return null;
      const j = await olGet(`/search.json?q=${encodeURIComponent(t)}&fields=key,title,author_name,first_publish_year,edition_count,first_sentence&limit=1`), b = (j.docs || [])[0];
      return b ? { book: [String(b.key || '').replace('/works/', ''), clubText(b.title, 160), (b.author_name || []).slice(0, 2).join(', ').slice(0, 80), b.first_publish_year || null, b.edition_count || 0, ''], f: enOf(b.first_sentence || []) } : { book: null }; });
    return d ? out(d) : fail(502, 'look'); }
  return out({ genres: CLUB.map(g => g[0]) });
}
/* the two things asked of OpenStreetMap: the places with a name (as the radar's knots), and the water. Built here from a box of
   whole tiles, so nothing else can be asked through novel.global */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const OSM_Q = {
  places: { tile: 0.01, most: 8, keep: 14 * DAY, q: bb => `[out:json][timeout:25];(nwr["shop"]["name"](${bb});nwr["amenity"~"^(cafe|restaurant|fast_food|bar|pub|ice_cream|food_court|biergarten|fuel|car_wash|car_rental|pharmacy|bank|veterinary|marketplace|nightclub|theatre|arts_centre|music_venue|cinema|community_centre|events_venue|library|social_centre|townhall|coworking_space|studio)$"]["name"](${bb});nwr["craft"]["name"](${bb});nwr["office"]["name"](${bb});nwr["leisure"~"^(hackerspace|swimming_pool|sports_centre|garden)$"]["name"](${bb});nwr["tourism"~"^(gallery|museum)$"]["name"](${bb}););out center tags qt;` },
  water: { tile: 0.05, most: 1, keep: 30 * DAY, q: bb => `[out:json][timeout:25];(way["waterway"~"^(river|stream|canal)$"](${bb});way["natural"="water"](${bb});way["waterway"="riverbank"](${bb});relation["natural"="water"](${bb}););out geom(${bb}) qt;` },
  /* the ground of a small walk (the conifer list's map): tracks and paths, fences, streams and ponds, woods, single trees and a named park's edge */
  ground: { tile: 0.01, most: 4, keep: 30 * DAY, q: bb => `[out:json][timeout:25];(way["highway"](${bb});way["barrier"~"^(fence|wall|hedge|gate)$"](${bb});way["waterway"](${bb});way["natural"~"^(water|wood|tree_row|scrub)$"](${bb});way["landuse"~"^(forest|meadow|grass|farmland)$"](${bb});way["leisure"~"^(park|nature_reserve|garden)$"](${bb});way["boundary"="protected_area"](${bb});node["natural"="tree"](${bb});nwr["name"~"pinetum",i](${bb}););out geom qt;` },
};
const osmOut = elements => new Response(JSON.stringify({ elements }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=3600' } });
async function osmThrough(db, env, req, url) {
  const kind = url.searchParams.get('q'), K = OSM_Q[kind], bb = (url.searchParams.get('bb') || '').split(',').map(Number);
  if (!K || bb.length !== 4 || !bb.every(Number.isFinite)) return fail(400, 'bb');
  const ix = bb.map(v => Math.round(v / K.tile)); if (bb.some((v, i) => Math.abs(v / K.tile - ix[i]) > 1e-6)) return fail(400, 'bb');
  const [i0, j0, i1, j1] = ix; if (i1 <= i0 || j1 <= j0 || i1 - i0 > K.most || j1 - j0 > K.most || Math.abs(bb[0]) > 90 || Math.abs(bb[2]) > 90 || Math.abs(bb[1]) > 180 || Math.abs(bb[3]) > 180) return fail(400, 'bb');
  const keyOf = (i, j) => `${kind}:${i},${j}`, keys = []; for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) keys.push(keyOf(i, j));
  const { results } = await db.prepare(`SELECT k, body, at FROM osm WHERE k IN (${keys.map(() => '?').join(',')})`).bind(...keys).all();
  const have = new Map(results.map(r => [r.k, r])), t = now(), stale = keys.filter(k => !have.has(k) || t - have.get(k).at > K.keep);
  const all = () => keys.flatMap(k => (have.has(k) ? JSON.parse(have.get(k).body) : []));
  if (!stale.length) return osmOut(all());
  /* asked of Overpass only for the tiles missing, at most so often from one place; meanwhile what is kept, even if old, still serves */
  if (await tooMany(db, env, req, 'osm', 40, 10 * 60e3)) return have.size ? osmOut(all()) : fail(429, 'osm');
  const sq = stale.map(k => k.split(':')[1].split(',').map(Number)), box = [Math.min(...sq.map(q => q[0])), Math.min(...sq.map(q => q[1])), Math.max(...sq.map(q => q[0])) + 1, Math.max(...sq.map(q => q[1])) + 1].map(v => (v * K.tile).toFixed(4)).join(',');
  for (const u of OVERPASS) {
    let j; try { const r = await fetch(`${u}?data=${encodeURIComponent(K.q(box))}`, { headers: UA, signal: AbortSignal.timeout(20000) }); if (!r.ok) continue; j = await r.json(); } catch (e) { continue; }
    if (!j || !Array.isArray(j.elements) || (j.remark && /error|time/i.test(j.remark))) continue;
    /* each element kept with the tile it stands in (water: its one tile, whole); a tile with nothing in it is kept too, as empty */
    const by = new Map(stale.map(k => [k, []]));
    for (const el of j.elements) { if (K.most === 1) { by.get(stale[0]).push(el); continue; } const bd = el.bounds, la = el.lat != null ? el.lat : el.center ? el.center.lat : bd && (bd.minlat + bd.maxlat) / 2, ln = el.lon != null ? el.lon : el.center ? el.center.lon : bd && (bd.minlon + bd.maxlon) / 2; if (la == null) continue;
      const k = keyOf(Math.floor(la / K.tile), Math.floor(ln / K.tile)); if (by.has(k)) by.get(k).push(el); }
    const ops = []; for (const [k, els] of by) { const body = JSON.stringify(els); have.set(k, { k, body, at: t }); if (body.length < 1.5e6) ops.push(db.prepare('INSERT OR REPLACE INTO osm (k, body, at) VALUES (?, ?, ?)').bind(k, body, t)); }
    if (ops.length) await db.batch(ops);
    return osmOut(all());
  }
  return have.size ? osmOut(all()) : fail(502, 'osm');
}

/* the height of the ground (Open-Meteo, from the Copernicus 90 m model), ten by ten points to a 0.01° tile, kept with the rest of OpenStreetMap: the conifer list's contours */
async function elevThrough(db, env, req, url) {
  const ij = (url.searchParams.get('t') || '').split(',').map(Number); if (ij.length !== 2 || !ij.every(Number.isInteger) || Math.abs(ij[0]) > 9000 || Math.abs(ij[1]) > 18000) return fail(400, 't');
  const k = `elev:${ij[0]},${ij[1]}`, row = await db.prepare('SELECT body FROM osm WHERE k = ?').bind(k).first(); if (row) return osmOut(JSON.parse(row.body));
  if (await tooMany(db, env, req, 'elev', 30, 10 * 60e3)) return fail(429, 'elev');
  const la = [], lo = []; for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) { la.push(((ij[0] + (a + 0.5) / 10) * 0.01).toFixed(5)); lo.push(((ij[1] + (b + 0.5) / 10) * 0.01).toFixed(5)); }
  let j; try { const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${la.join(',')}&longitude=${lo.join(',')}`, { headers: UA, signal: AbortSignal.timeout(15000) }); if (r.ok) j = await r.json(); } catch (e) { /* none this time */ }
  if (!j || !Array.isArray(j.elevation) || j.elevation.length !== 100 || !j.elevation.every(Number.isFinite)) return fail(502, 'elev');
  const body = [{ t: ij, h: j.elevation.map(v => Math.round(v * 10) / 10) }]; await db.prepare('INSERT OR REPLACE INTO osm (k, body, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(body), now()).run();
  return osmOut(body);
}

/* the open terrain tiles (AWS Open Data, terrarium PNGs: in New Zealand from LINZ's 8 m model), one tile of the conifer list's walk at a time,
   at the one zoom it asks for, kept in Cloudflare's cache for a month */
/* ───────── a card's FEEDBACK: a line or two sent from inside a card, read only on the approval page (NOTES), never shown anywhere else ───────── */
const notesReady = new WeakMap();
const noteTable = db => { if (!notesReady.has(db)) notesReady.set(db, db.prepare('CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, card TEXT NOT NULL, t TEXT NOT NULL, at INTEGER NOT NULL)').run().catch(e => { notesReady.delete(db); throw e; })); return notesReady.get(db); };
async function notePost(db, env, req) { if (await tooMany(db, env, req, 'notes', 20, 10 * 60e3)) return fail(429, 'slow down');
  const b = await body(req, 8192), card = typeof b.card === 'string' && /^[a-z0-9-]{1,30}$/.test(b.card) ? b.card : '', t = typeof b.t === 'string' ? b.t.trim().slice(0, 2000) : '';
  const w = typeof b.w === 'string' ? b.w.replace(/[\r\n]+/g, ' ').trim().slice(0, 80) : '';
  if (!card || !t) return fail(400, 'note'); await noteTable(db); await db.prepare('INSERT INTO notes (id, card, t, at) VALUES (?, ?, ?, ?)').bind(rid(12), card, w ? t + '\n— ' + w : t, now()).run(); return json({ ok: true }, 201); }
/* every card's notes as rows for the owner's spreadsheet (=IMPORTDATA of this address): only with the feed's word, kept off this code as its hash */
const NOTES_FEED = '7fcf9bfa47c316c0fca8a846dc2ea9a7d2325b599767ce0fa362b25f4ab7a484';
async function notesFeed(db, env, url) { const t = url.searchParams.get('t') || ''; if (!t || !((env.NOTES_FEED && t === env.NOTES_FEED) || await sha256(t) === NOTES_FEED)) return fail(404, 'not found');
  await noteTable(db); const { results } = await db.prepare('SELECT card, t, at FROM notes ORDER BY at DESC LIMIT 2000').all();
  const q = v => { const x = String(v == null ? '' : v).replace(/\r?\n/g, ' '); if (/^-?\d+(\.\d+)?$/.test(x)) return x; return /[",]/.test(x) || /^[=+\-@]/.test(x) ? '"' + (/^[=+\-@]/.test(x) ? "'" : '') + x.replace(/"/g, '""') + '"' : x; };
  const PG = { conifers: 'PINETUM' }, two = t => { const i = String(t).lastIndexOf('\n— '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 3)]; };
  return new Response(['DATE,PAGE,NOTE,WHERE'].concat((results || []).map(n => [new Date(+n.at).toISOString().slice(0, 16).replace('T', ' '), PG[n.card] || n.card.toUpperCase(), ...two(n.t)].map(q).join(','))).join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'private, no-store' } }); }
/* ───────── KEEP: a card's own data and photographs, off the phone, in R2 under a key the phone made (26 letters and numbers; no name, no
   account, no list of keys). Only someone holding the key reads it back; a new phone given the key brings it all back ───────── */
const KEEPS = { key: /^[a-z0-9]{26}$/, name: /^(conifers\.json|farm\.json|[pf]-[a-z0-9]{4,24}\.jpg)$/, json: 6 * 1024 * 1024, jpg: 3 * 1024 * 1024 };
/* two keeps of the conifer list made one: each tree and each thing by its id, the later edit winning; what was deleted stays deleted
   unless edited after; finds and own names joined; the longer walked line */
/* a thing's history from two copies: each change once (by when and by whom), newest first, at most 24 */
const hxU = (a, b, cap = 24) => { const m = new Map(); for (const e of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) { if (!e || typeof e !== 'object' || !(+e.at > 0) || !e.f || typeof e.f !== 'object') continue; const k = e.at + '|' + (e.by || ''), h = m.get(k); if (!h || Object.keys(e.f).length > Object.keys(h.f).length) m.set(k, { at: +e.at, by: String(e.by || '').slice(0, 8), f: e.f }); } return [...m.values()].sort((x, y) => y.at - x.at).filter((q, i, v) => i < cap - 1 || i === v.length - 1); };
/* the same tree changed on two phones before either heard of the other: what only one of them changed is taken from that one; what both changed is the later
   one's, and the other's is put in the history, where it can be taken back from */
const GCX = [['x', 'la', 'lo', 'k', 'sh']], GRC = [['lat', 'lon', 'cr', 'ch', 'pl', 'cw', 'sh', 'src', 'acc', 'gh'], ['l', 'ls'], ['no'], ['hm'], ['st'], ['vf']];
function mixEd(nw, ol, G9) { if (!Array.isArray(nw.hx) || !Array.isArray(ol.hx)) return nw; const un = (x, y) => x.hx.filter(e => e && e.f && typeof e.f === 'object' && !y.hx.some(q => q && q.at === e.at && (q.by || '') === (e.by || ''))), A = un(nw, ol), B = un(ol, nw); if (!A.length || !B.length) return nw;
  const J = v => JSON.stringify(v == null ? '' : v), has = (L, g) => L.some(e => g.some(f => f in e.f)), lost = {}; let out = null;
  for (const g of G9) { if (!has(B, g) || g.every(f => J(nw[f]) === J(ol[f]))) continue; out = out || { ...nw }; if (has(A, g)) { for (const f of g) if (J(ol[f]) !== J(nw[f])) lost[f] = ol[f] == null ? '' : ol[f]; } else for (const f of g) { if (ol[f] == null) delete out[f]; else out[f] = ol[f]; } }
  if (!out) return nw; if (Object.keys(lost).length) out.hx = [{ at: (+ol.ed || 0) + 1, by: B[0].by || '', f: lost }, ...out.hx]; out.ed = (+nw.ed || 0) + 1; return out; }
function keepMerge(o, n) { const g = {}, ok = x => x && typeof x === 'object' && !Array.isArray(x);
  for (const s of [o.gone, n.gone]) if (ok(s)) for (const k in s) if (+s[k] > (g[k] || 0)) g[k] = +s[k];
  /* the same tree from two phones: the later edit's words, and the photographs of both (less those deleted) */
  const by = (a, b) => { const m = new Map(); for (const x of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) { if (!ok(x) || typeof x.id !== 'string' || (g[x.id] && (+x.ed || 0) <= g[x.id])) continue; const h = m.get(x.id); if (!h) { m.set(x.id, x); continue; }
      const n0 = (+x.ed || 0) > (+h.ed || 0) ? x : h, ol = n0 === x ? h : x, nw = mixEd(n0, ol, GRC); if (Array.isArray(nw.ph) || Array.isArray(ol.ph) || Array.isArray(nw.ob) || Array.isArray(ol.ob)) { const un = k => { const out = [], seen = new Map(); for (const p of [...(Array.isArray(nw[k]) ? nw[k] : []), ...(Array.isArray(ol[k]) ? ol[k] : [])]) { if (!ok(p) || typeof p.id !== 'string' || g[p.id]) continue; const i = seen.get(p.id); if (i == null) { seen.set(p.id, out.length); out.push(p); } else if ((+p.ta || 0) > (+out[i].ta || 0)) out[i] = p; /* a photograph's tag: the one said last */ } return out; }; m.set(x.id, { ...nw, ph: un('ph'), ob: un('ob'), ...(nw.hx || ol.hx ? { hx: hxU(nw.hx, ol.hx) } : {}) }); } else m.set(x.id, nw.hx || ol.hx ? { ...nw, hx: hxU(nw.hx, ol.hx) } : nw); } return [...m.values()]; };
  /* a kind ticked and unticked: each by when, the later winning */
  const found = {}, unfound = {}; for (const s of [o.found, n.found]) if (ok(s)) for (const k in s) if (+s[k] > (found[k] || 0)) found[k] = +s[k]; for (const s of [o.unfound, n.unfound]) if (ok(s)) for (const k in s) if (+s[k] > (unfound[k] || 0)) unfound[k] = +s[k];
  for (const k in unfound) if (found[k] && found[k] <= unfound[k]) delete found[k];
  const mine = Array.isArray(o.mine) ? o.mine.filter(Array.isArray) : []; for (const x of Array.isArray(n.mine) ? n.mine : []) if (Array.isArray(x) && x[0] && !mine.some(y => y[0] === x[0])) mine.push(x);
  const track = Array.isArray(n.track) && n.track.length > (Array.isArray(o.track) ? o.track.length : 0) ? n.track : Array.isArray(o.track) ? o.track : [];
  /* each phone's own walked line, the longer of each kept */
  const tracks = {}; for (const s of [o.tracks, n.tracks]) if (ok(s)) for (const k in s) if (/^[a-z0-9]{4}$/.test(k) && Array.isArray(s[k]) && s[k].length > (tracks[k] ? tracks[k].length : 0)) tracks[k] = s[k].slice(-12000);
  const sAt = x => Array.isArray(x.site) ? +x.siteAt || 1 : 0, site = sAt(n) > sAt(o) ? n : o;
  return { v: 2, at: Date.now(), records: by(o.records, n.records), feat: by(o.feat, n.feat), found, unfound, mine, track, tracks, site: Array.isArray(site.site) ? site.site : null, siteAt: sAt(site) || 0, gone: g,
    notes: by(o.notes, n.notes).filter(x => typeof x.t === 'string').map(x => ({ ...x, t: x.t.slice(0, 2000) })).sort((a, b) => (+b.at || 0) - (+a.at || 0)).slice(0, 500) }; }
/* ───────── THE PINETUM'S OWN RECORD: every tree met there, from every phone, open to all and approved by default (the approval page can
   mark a tree VERIFIED, NEEDS ID or HIDDEN). Only trees, their observations and their photographs: never notes, walks or ticks ───────── */
const PIN = { json: 8 * 1024 * 1024, jpg: 3 * 1024 * 1024, all: 4e9, comp: 2 * 1024 * 1024, st: /^(VERIFIED|NEEDS ID|HIDDEN)$/, photo: /^p-[a-z0-9]{4,24}\.jpg$/ };
const pinTree = r => { if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string' || r.id.length > 40) return null; const { gx, ...t } = r; if (typeof t.lat !== 'number' || typeof t.lon !== 'number' || Math.abs(t.lat + 39.8784) > 0.02 || Math.abs(t.lon - 175.9652) > 0.025) return null; /* only what stands in the pinetum */ if (t.sh != null && !pinSh(t.sh)) delete t.sh; return JSON.stringify(t).length > 40000 ? null : t; };
/* a way (the road, a track, a path) as a phone sent it: inside the pinetum, at most 400 points, with its history */
const pinIn = (la, lo) => typeof la === 'number' && typeof lo === 'number' && Math.abs(la + 39.8784) <= 0.02 && Math.abs(lo - 175.9652) <= 0.025;
const pinWay = w => { if (!w || typeof w !== 'object' || Array.isArray(w) || typeof w.id !== 'string' || !/^[a-z0-9]{2,40}$/i.test(w.id) || !/^(path|track|road)$/.test(w.k) || !Array.isArray(w.g) || w.g.length < 2 || w.g.length > 400) return null;
  if (!w.g.every(p => Array.isArray(p) && pinIn(p[0], p[1]))) return null; const o = { id: w.id, k: w.k, g: w.g.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), at: +w.at || 0, ed: +w.ed || 0, by: typeof w.by === 'string' ? w.by.slice(0, 8) : '' };
  if (w.x) o.x = 1; const hx = hxU(w.hx, [], 12); if (hx.length) o.hx = hx; return JSON.stringify(o).length > 30000 ? null : o; };
/* a laser crown set right: taken away (x), moved (la, lo inside the pinetum) or made larger or smaller (k), with its history */
const pinSh = a => Array.isArray(a) && a.length > 11 && a.length < 37 && a.every(v => typeof v === 'number' && v >= 0.2 && v <= 20);
const pinCx = c => { if (!c || typeof c !== 'object' || Array.isArray(c) || typeof c.id !== 'string' || !/^[a-z0-9]{2,40}$/i.test(c.id)) return null; const o = { id: c.id, at: +c.at || 0, ed: +c.ed || 0, by: typeof c.by === 'string' ? c.by.slice(0, 8) : '' };
  if (c.x) o.x = 1; if (c.la != null || c.lo != null) { if (!pinIn(+c.la, +c.lo)) return null; o.la = +(+c.la).toFixed(7); o.lo = +(+c.lo).toFixed(7); } if (c.k != null && c.k !== '') { const k = +c.k; if (!(k >= 0.3 && k <= 3)) return null; o.k = +k.toFixed(3); }
  /* an outline drawn by hand: how far it reaches each way, in metres */ if (c.sh != null && c.sh !== '') { if (!pinSh(c.sh)) return null; o.sh = c.sh.map(v => +(+v).toFixed(2)); }
  const hx = hxU(c.hx, [], 12); if (hx.length) o.hx = hx; return JSON.stringify(o).length > 8000 ? null : o; };
const pinFeat = f => { if (!f || typeof f !== 'object' || Array.isArray(f) || typeof f.id !== 'string' || !/^[a-z0-9]{2,40}$/i.test(f.id) || !/^(walk|track|fence|drain|pond|weed|gate|seat|hazard|other)$/.test(f.k) || !Array.isArray(f.g) || !f.g.length || f.g.length > 400 || !f.g.every(p => Array.isArray(p) && pinIn(p[0], p[1]))) return null;
  const o = { id: f.id, k: f.k, n: String(f.n || '').slice(0, 60), note: String(f.note || '').slice(0, 1200), g: f.g.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), at: +f.at || 0, ed: +f.ed || 0, by: typeof f.by === 'string' ? f.by.slice(0, 8) : '' }; for (const k of ['s', 'p', 'c', 'dn']) if (f[k]) o[k] = String(f[k]).slice(0, 20);
  if (+f.mv > 0) o.mv = +f.mv; /* where it was before each move, kept */ const hx = hxU(f.hx, [], 12); if (hx.length) o.hx = hx;
  if (Array.isArray(f.pi)) o.pi = f.pi.slice(0, 400).map(x => (typeof x === 'string' ? x.slice(0, 40) : null)); if (f.ss && typeof f.ss === 'object') o.ss = f.ss; o.ph = (Array.isArray(f.ph) ? f.ph : []).filter(p => p && /^[a-z0-9]{4,24}$/.test(p.id)).slice(0, 24).map(p => ({ id: p.id, tag: String(p.tag || '').slice(0, 20) })); return JSON.stringify(o).length > 40000 ? null : o; };
const waysMerge = (a, b) => { const m = new Map(); for (const w of [...a, ...b]) { if (!w || typeof w.id !== 'string') continue; const h = m.get(w.id); if (!h) { m.set(w.id, w); continue; } const n0 = (+w.ed || 0) > (+h.ed || 0) ? w : h, ol = n0 === w ? h : w, nw = w.g ? n0 : mixEd(n0, ol, GCX), hx = hxU(nw.hx, ol.hx, 12); m.set(w.id, hx.length ? { ...nw, hx } : nw); } return [...m.values()].slice(0, 2000); };
const pinIs = j => { const x = j && typeof j === 'object' ? j : {}, ob = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), ar = v => (Array.isArray(v) ? v : []); return { records: ar(x.records), gone: ob(x.gone), st: ob(x.st), ways: ar(x.ways), cx: ar(x.cx), feat: ar(x.feat), pk: ob(x.pk), back: ob(x.back), at: +x.at || 0 }; };
async function pinRead(env) { let o = await env.MEDIA.get(PRE + 'pinetum/commons.json'); const own = !!o; if (!o && PRE) o = await env.MEDIA.get('pinetum/commons.json'); let j = {}; if (o) { try { j = await o.json(); } catch (e) { j = {}; } } return { o, own, j: pinIs(j) }; }
const pinOpen = j => ({ at: j.at, st: Object.fromEntries(Object.entries(j.st || {}).filter(([, v]) => v !== 'HIDDEN')), records: (j.records || []).filter(r => (j.st || {})[r.id] !== 'HIDDEN'), gone: j.gone || {}, ways: Array.isArray(j.ways) ? j.ways : [], cx: Array.isArray(j.cx) ? j.cx : [], feat: (j.feat || []).filter(f => !f.x && (j.st || {})[f.id] !== 'HIDDEN'), back: j.back || {} });
/* the long memory: once a month the shared record keeps a copy of itself (and on the approval page whenever asked), never changed after */
const PSNAP = /^\d{4}-\d\d(-\d\d)?$/;
async function pinSnap(env, j, k, at = 'snap/') { const key = 'pinetum/' + at + k + '.json'; if (await env.MEDIA.head(PRE + key)) return false; await r2Put(env, key, JSON.stringify({ ...j, k }), 'application/json'); return true; }
async function pinSnaps(env, at = 'snap/') { const p = 'pinetum/' + at; return (await r2Keys(env, p, true)).map(o => ({ k: o.k.slice(p.length, -5), b: o.n })).filter(x => (at === 'snap/' ? PSNAP : PBEF).test(x.k)).sort((a, b) => (a.k < b.k ? -1 : 1)); }
/* and before anything is taken away: once an hour, and each time a copy is put back, the record as it stood. Only the approval page sees these; the newest 60 are kept */
const PBEF = /^\d{4}-\d\d-\d\d-\d{6}$/;
async function pinBefore(env, j, k) { if (!(await pinSnap(env, j, k, 'before/'))) return; const all = (await r2Keys(env, 'pinetum/before/')).map(o => o.k).sort(); if (all.length > 60) await r2Del(env, all.slice(0, all.length - 60)); }
/* fn makes the new record from the old. room: how much larger it may grow; past that it is made again, tight, leaving out what does not fit */
async function pinWrite(env, fn, room = Infinity) { for (let i = 0; i < 6; i++) { const { o, own, j } = await pinRead(env), was = o ? o.size : 0; let n = fn(j, 0); if (!n) return null; n.at = Date.now(); let out = JSON.stringify(n);
    if (out.length - was > Math.max(room, 0) || out.length > PIN.json) { n = fn(j, 1); n.at = Date.now(); out = JSON.stringify(n); } if (out.length > was && (out.length > PIN.json || out.length - was > Math.max(room, 0) + 500)) return 'size';
    const done = await r2Put(env, 'pinetum/commons.json', out, 'application/json', own ? { onlyIf: { etagMatches: o.etag } } : {}); if (done) return { j: n, etag: done.httpEtag, was: j, grew: Math.max(0, out.length - was) }; } return 'busy'; }
/* a copy put back: what it holds and the record has none of (trees, photographs, observations) returns; with whole, everything stands as it was in the
   copy. An id put back is told to every phone (back), or a phone that still remembers it gone would take it away again */
function pinBack(cur, old, whole, t) { const m = new Map(cur.records.map(r => [r.id, r])), gone = { ...cur.gone }, back = { ...cur.back }, st = { ...cur.st }; let n = 0;
  const free = id => { if (id && gone[id]) { delete gone[id]; back[id] = t; } }, ids = r => [...(r.ph || []), ...(r.ob || [])].map(p => p && p.id), has = new Set(old.records.map(r => r && r.id));
  for (const r0 of old.records) { const r = pinTree(r0); if (!r) continue; const c = m.get(r.id); free(r.id); const k0 = ids(r).filter(id => gone[id]).length; ids(r).forEach(free);
    if (!c) { m.set(r.id, { ...r, ed: t }); if (old.st[r.id] && !st[r.id]) st[r.id] = old.st[r.id]; n++; continue; }
    if (whole) { if (JSON.stringify(c) !== JSON.stringify(r)) { m.set(r.id, { ...r, ed: t, hx: hxU(r.hx, c.hx) }); n++; } continue; }
    const add = k => { const h = new Set((c[k] || []).map(p => p.id)); return (r[k] || []).filter(p => p && p.id && !h.has(p.id)); }, ph = add('ph'), ob = add('ob'); if (ph.length || ob.length) { m.set(r.id, { ...c, ph: [...(c.ph || []), ...ph], ob: [...(c.ob || []), ...ob] }); n++; } else if (k0) n++; }
  if (whole) for (const id of [...m.keys()]) if (!has.has(id)) { m.delete(id); gone[id] = t; delete back[id]; n++; }
  const lay = (now, then, off) => { const h = new Map(now.map(x => [x.id, x])); for (const x of then) { const c = h.get(x.id); if (!c || (whole && JSON.stringify(c) !== JSON.stringify(x))) { h.set(x.id, { ...x, ed: t }); n++; } } if (whole) { const o = new Set(then.map(x => x.id)); for (const x of now) if (!o.has(x.id)) { h.set(x.id, off(x)); n++; } } return [...h.values()]; };
  return { n, j: { ...cur, records: [...m.values()], gone, back, st, ways: lay(cur.ways, old.ways, x => ({ ...x, x: 1, ed: t })), cx: lay(cur.cx, old.cx, x => ({ id: x.id, at: x.at, ed: t, by: x.by })), feat: lay(cur.feat, old.feat, x => ({ ...x, x: 1, ed: t })) } }; }
/* what one address may do to the record in an hour: how much it may add, how many photographs and observations of other people's it may take away, how
   many phones it may be, how many bytes of photographs it may send (f). More than any walk needs; the rest waits on the phone and goes with a later send. Counted under the daily hash, kept an hour */
const PURSE = { g: 1.5e6, d: 60, i: 20, f: 200e6 };
async function pinPurse(db, env, req) { const ip = req.headers.get('cf-connecting-ip') || 'local', day = new Date().toISOString().slice(0, 10), h = `pinb:${(await sha256(`${ip}|${day}|${env.ADMIN_KEY || ''}|pinb`)).slice(0, 24)}:`;
  const { results } = await db.prepare('SELECT k FROM hits WHERE k > ? AND k < ? AND t > ?').bind(h, h + '~', now() - H).all(), left = { ...PURSE }; for (const r of results) { const x = r.k.slice(h.length); left[x[0]] -= +x.slice(1).split('.')[0] || 0; }
  return { left, spend: async o => { const q = Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(h + k + n, now())); if (q.length) await db.batch(q); } }; }
/* what a phone sent, laid over the record. Nothing is later than now, so no edit can hold a tree for good; a tree stays the phone's that met it, whatever
   a later edit says; and a tree is taken away only by that phone, which proves itself by a word only it and this site know (kept here as its hash) */
function pinLay(j, n, o, tight) { const { me, kh, t, left, used } = o, T = x => Math.min(+x || 0, t), late = r => (r && (+r.ed > t || (Array.isArray(r.hx) && r.hx.some(e => e && +e.at > t))) ? { ...r, ed: T(r.ed), ...(Array.isArray(r.hx) ? { hx: r.hx.filter(e => e && +e.at <= t) } : {}) } : r);
  used.d = used.i = used.x = 0; const was = j.records.map(late), fw = j.feat.map(late), kept = new Map([...was, ...fw].map(r => [r.id, r])), PT = { m: null }, part = () => { if (!PT.m) { PT.m = new Map(); for (const r of [...was, ...fw]) for (const k of ['ph', 'ob']) if (Array.isArray(r[k])) for (const p of r[k]) if (p && p.id) PT.m.set(p.id, [r, p]); } return PT.m; };
  const pk = { ...j.pk }; if (me && kh && !pk[me] && left.i > 0) { pk[me] = kh; used.i = 1; } const mine = !!me && (!pk[me] || pk[me] === kh);
  const g = {}, G = {}; for (const k in j.gone) G[k] = T(j.gone[k]);
  if (n.gone && typeof n.gone === 'object') for (const k in n.gone) { const at = T(n.gone[k]); if (k.length > 40 || !(at > (G[k] || 0)) || at <= (j.back[k] || 0) || (j.back[k] && +n.gone[k] > t + 300e3)) continue; const r = kept.get(k), p = r ? null : part().get(k); if (!r && !p) continue; if (p && p[1].c === 'NAME SET' && !o.adm) continue;
    if (r) { if (!o.adm && (r.by && !(mine && r.by === me) || !r.by && !me)) continue; used.x++; }
    else if (!o.adm && !(mine && (p[0].by === me || p[1].by === me))) { if (used.d >= left.d) continue; used.d++; } g[k] = at; if (p) used.x++; }
  let add = 0; const size = x => (x ? JSON.stringify(x).length : 0), fits = (x, h) => { if (!tight) return true; const d = Math.max(size(x) - size(h), [...(x.ph || []), ...(x.ob || [])].reduce((a, p) => a + (p && !part().has(p.id) ? size(p) : 0), 0)); if (d <= 0) return true; if (add + d > left.g) return false; add += d; return true; };
  const core = r => JSON.stringify(Object.keys(r).filter(k => !/^(ed|at|by|hx|ph|ob|gx)$/.test(k)).sort().map(k => [k, r[k]]));
  /* a name an admin settled (an observation NAME SET, or a tree's own with ls) is changed by an admin alone, and no one else empties the name another phone gave */
  const plain = (r, h) => { if (Array.isArray(r.ob) && r.ob.length) { const ob = r.ob.map(x => { const k = x && x.id ? part().get(x.id) : null; return x && x.c === 'NAME SET' || k && k[1].c === 'NAME SET' ? k && k[1] : x; }).filter(Boolean); r = { ...r, ob }; }
    /* the outline of a tree is its finder's, or an admin's, to draw */ if (h && !(mine && h.by === me) && JSON.stringify(h.sh || 0) !== JSON.stringify(r.sh || 0)) { const { sh, ...q } = r; r = { ...q, ...(h.sh ? { sh: h.sh, cw: h.cw } : {}) }; }
    const back = q => ({ ...r, ...q, ed: (+r.ed || 0) + 1 }); if (h && h.ls) return r.l === h.l && JSON.stringify(r.ls) === JSON.stringify(h.ls) ? r : back({ l: h.l, ls: h.ls }); if (r.ls) { const { ls, ...q } = r; r = q; }
    if (h && h.l && !r.l && !(mine && h.by === me) && !(h.hx || []).some(e => e && e.by === me && e.f && 'l' in e.f && !e.f.l)) return back({ l: h.l }); return r; };
  const recs = []; for (const x of n.records) { const r0 = pinTree(x); if (!r0) continue; const h = kept.get(r0.id); let r = late(r0); if (h) { if (h.by && r.by !== h.by) r = { ...r, by: h.by }; /* a phone whose clock is ahead sends the same tree again: not an edit */ if (+r0.ed > t && core(h) === core(r)) r.ed = h.ed; } if (!o.adm) r = plain(r, h); if (fits(r, h)) recs.push(r); }
  const lay = (now, sent, max, ok) => { const a = now.map(late), h = new Map(a.map(x => [x.id, x])); return waysMerge(a, (Array.isArray(sent) ? sent.slice(0, max) : []).map(ok).filter(x => x && fits(x, h.get(x.id))).map(late)).slice(0, max); };
  const fs = (Array.isArray(n.feat) ? n.feat.slice(0, 2000) : []).map(pinFeat).filter(Boolean).map(late).map(f => (kept.get(f.id) && kept.get(f.id).by ? { ...f, by: kept.get(f.id).by } : f)).filter(f => fits(f, kept.get(f.id)));
  const mm = keepMerge({ records: was, feat: fw, gone: G }, { records: recs, feat: fs, gone: g });
  return { records: mm.records, feat: mm.feat.slice(0, 2000), gone: mm.gone, st: j.st, ways: lay(j.ways, n.ways, 2000, x => { const v = pinWay(x), h = v && j.ways.find(q => q.id === v.id); if (h && h.by) { if (v.x && !h.x && !o.adm && !(mine && h.by === me)) return null; v.by = h.by; } return v; }), cx: lay(j.cx, n.cx, 4000, x => { const v = pinCx(x); if (!v || o.adm) return v; /* a tree of the survey is moved, shaped or parted by an admin alone; a visitor can say there is none */ const h = j.cx.find(q => q.id === v.id) || {}; let df = 0; for (const f of ['la', 'lo', 'k', 'sh']) if (JSON.stringify(v[f] == null ? '' : v[f]) !== JSON.stringify(h[f] == null ? '' : h[f])) { df = 1; if (h[f] == null) delete v[f]; else v[f] = h[f]; } if (df && !!v.x === !!h.x) return null; return v; }), pk, back: j.back }; }
/* what the pinetum's photographs take in R2: counted once from the files themselves, then added to with each one kept (~pinb). They stop at PIN.all, or where
   everything else kept there stops; a photograph not taken stays on its phone, which asks again */
async function pinBytes(db, env) { const r = await db.prepare("SELECT CAST(v AS INTEGER) AS b FROM settings WHERE k = '~pinb'").first(); if (r) return r.b || 0;
  const b = (await r2Keys(env, 'pinetum/p-')).reduce((a, o) => a + o.n, 0); await db.prepare("INSERT OR IGNORE INTO settings (k, v) VALUES ('~pinb', ?)").bind(String(b)).run(); return b; }
async function pinetumApi(db, env, req, name) { const m = req.method; if (!env.MEDIA) return fail(503, 'no store');
  if (!name && m === 'GET') { const { o, j } = await pinRead(env); if (o && req.headers.get('if-none-match') === o.httpEtag) return new Response(null, { status: 304, headers: { etag: o.httpEtag, 'cache-control': 'no-store' } });
    return new Response(JSON.stringify(pinOpen(j)), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...(o ? { etag: o.httpEtag } : {}) } }); }
  if (!name && m === 'PUT') { if (await tooMany(db, env, req, 'pinetum', 600, 10 * 60e3)) return fail(429, 'slow down');
    const b = await req.text(); if (!b || b.length > PIN.json) return fail(400, 'size'); let n; try { n = JSON.parse(b); } catch (e) { return fail(400, 'json'); } if (!n || !Array.isArray(n.records)) return fail(400, 'json');
    const me = typeof n.me === 'string' && /^[a-z0-9]{4}$/.test(n.me) ? n.me : '';
    const kh = typeof n.key === 'string' && /^[a-z0-9]{20,40}$/.test(n.key) ? (await sha256('pin|' + n.key)).slice(0, 24) : '', purse = await pinPurse(db, env, req), used = { d: 0, i: 0, x: 0 }, t = now(), lv = bearer(req) ? await editAuth(db, env, req) : 0, adm = lv > 0;
    const w = await pinWrite(env, (j, tight) => pinLay(j, n, { me, kh, t, left: purse.left, used, adm }, tight), purse.left.g);
    if (w === 'size' || w === 'busy') return fail(w === 'size' ? 400 : 409, w); await purse.spend({ g: w.grew, d: used.d, i: used.i });
    await chgNote(env, 'pinetum', '', w.was, w.j, me, adm);
    try { if (used.x) await pinBefore(env, w.was, new Date().toISOString().replace(/T(..).*/, '-$10000')); await pinSnap(env, w.j, new Date().toISOString().slice(0, 7)); } catch (e) { /* the next one keeps it */ }
    return new Response(JSON.stringify(pinOpen(w.j)), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', etag: w.etag, ...(bearer(req) ? { 'x-edit': String(lv > 0 ? 1 : lv) } : {}) } }); }
  if (name === 'snaps' && m === 'GET') return json({ snaps: await pinSnaps(env) });
  /* the words on the one-page sign (/pinetum-sign): open to read, changed with the password alone */
  if (name === 'sign') { if (m === 'GET') { const r = await db.prepare("SELECT v FROM settings WHERE k = '~pinsign'").first(); let w = {}; try { w = r ? JSON.parse(r.v) : {}; } catch (e) { w = {}; } return json(w); }
    if (m !== 'PUT') return fail(405, 'method'); if (await tooMany(db, env, req, 'pinsign', 60, 10 * 60e3)) return fail(429, 'slow down'); if ((await editAuth(db, env, req)) < 1) return fail(403, 'key');
    const b = await body(req), w = {}; for (const [k, n] of Object.entries({ h: 60, l: 130, a: 90, b: 90, c: 90, f: 90 })) { const t = b && typeof b[k] === 'string' ? b[k].replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : ''; if (!t) return fail(400, 'words'); w[k] = t; }
    await db.prepare("INSERT INTO settings (k, v) VALUES ('~pinsign', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(w)).run(); return json(w); }
  /* every open tree as rows, for a spreadsheet that reads it by itself (=IMPORTDATA): the pinetum's live master list, newest seen first */
  if (name === 'trees.csv' && m === 'GET') { const { j } = await pinRead(env), o = pinOpen(j), q = v => { const x = String(v == null ? '' : v).replace(/\r?\n/g, ' '); if (/^-?\d+(\.\d+)?$/.test(x)) return x; return /[",]/.test(x) || /^[=+\-@]/.test(x) ? '"' + (/^[=+\-@]/.test(x) ? "'" : '') + x.replace(/"/g, '""') + '"' : x; }, d = t => t ? new Date(+t).toISOString().slice(0, 10) : '';
    const seen = r => Math.max(+r.at || 0, ...(r.ob || []).map(x => +x.at || 0), ...(r.ph || []).map(x => +x.at || 0)), rows = o.records.filter(r => r && r.lat != null).sort((a, b) => seen(b) - seen(a));
    return new Response(['NO.,NAME,HEIGHT M,GIRTH CM,STATUS,HEALTH,LABEL,ID,MARK,LAT,LON,FIRST,LAST SEEN,SEEN,PHOTOS,PHOTO,CHANGES'].concat(rows.map(r => [r.no, r.l, r.hm || (r.ch ? Math.round(r.ch) : ''), r.gi, r.st, r.cd, r.lb, r.vf, o.st[r.id] || '', (+r.lat).toFixed(6), (+r.lon).toFixed(6), d(r.at), d(seen(r)), (r.ob || []).length, (r.ph || []).length, (r.ph || [])[0] ? new URL(req.url).origin + '/api/pinetum/p-' + r.ph[0].id + '.jpg' : '', (r.hx || []).length].map(q).join(','))).join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store' } }); }
  { const sm = /^snap-(\d{4}-\d\d(?:-\d\d)?)\.json$/.exec(name || ''); if (sm && m === 'GET') { const o = await r2Get(env, 'pinetum/snap/' + sm[1] + '.json'); if (!o) return fail(404, 'not found'); let j = {}; try { j = await o.json(); } catch (e) { return fail(404, 'not found'); } return new Response(JSON.stringify({ k: sm[1], ...pinOpen(j) }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=31536000, immutable' } }); } }
  if (name === 'companion.json' && m === 'GET') { const o = await r2Get(env, 'pinetum/companion.json'); return o ? new Response(o.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : json({ blocks: [], items: [] }); }
  if (!PIN.photo.test(name || '')) return fail(404, 'not found');
  if (m === 'GET') { const o = await r2Get(env, 'pinetum/' + name); if (!o) return fail(404, 'not found'); return new Response(o.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }); }
  if (m === 'PUT') { if (await tooMany(db, env, req, 'pinetum-p', 300, 10 * 60e3)) return fail(429, 'slow down'); if (+(req.headers.get('content-length') || 0) > PIN.jpg) return fail(400, 'jpeg');
    const u8 = new Uint8Array(await req.arrayBuffer()); if (!u8.length || u8.length > PIN.jpg || u8[0] !== 0xFF || u8[1] !== 0xD8) return fail(400, 'jpeg');
    if (await r2Head(env, 'pinetum/' + name)) return json({ ok: true }); const purse = await pinPurse(db, env, req); if (purse.left.f < u8.length) return fail(429, 'slow down');
    if ((await pinBytes(db, env)) + u8.length > PIN.all || (await r2Bytes(db)) + u8.length > CAP.r2 * 0.8) return fail(507, 'full');
    await r2Put(env, 'pinetum/' + name, u8, 'image/jpeg'); await purse.spend({ f: u8.length }); await db.prepare("UPDATE settings SET v = CAST(CAST(v AS INTEGER) + ? AS TEXT) WHERE k = '~pinb'").bind(u8.length).run(); return json({ ok: true }); }
  return fail(405, 'method'); }
/* the approval page: every tree (the hidden too), a tree's mark, and the pinetum's own lists (blocks, sections, species, numbered trees) */
async function pinetumAdmin(env, req) { if (!env.MEDIA) return fail(503, 'no store');
  if (req.method === 'GET') { const { j } = await pinRead(env); const c = await r2Get(env, 'pinetum/companion.json'); let cj = null; try { cj = c ? await c.json() : null; } catch (e) { cj = null; } const { pk, back, ...open } = j; return json({ ...open, companion: cj, snaps: await pinSnaps(env), before: await pinSnaps(env, 'before/'), size: JSON.stringify(j).length, max: PIN.json }); }
  if (req.method !== 'POST') return fail(405, 'method'); const b = await body(req);
  if (b && b.snap) { const { j } = await pinRead(env), k = new Date().toISOString().slice(0, 10); return json({ ok: true, k, made: await pinSnap(env, j, k) }); }
  if (b && b.companion) { const t = JSON.stringify(b.companion); if (t.length > PIN.comp || typeof b.companion !== 'object') return fail(400, 'size'); await r2Put(env, 'pinetum/companion.json', t, 'application/json'); return json({ ok: true }); }
  /* PUT BACK: what a copy holds and the record has lost returns. AS IT WAS (whole): the record stands as it did in the copy. The record as it is now is kept first, so either can be undone */
  if (b && typeof b.back === 'string') { const at = b.before ? 'before/' : 'snap/'; if (!(b.before ? PBEF : PSNAP).test(b.back)) return fail(400, 'copy'); const c = await r2Get(env, 'pinetum/' + at + b.back + '.json'); let old = null; try { old = c ? pinIs(await c.json()) : null; } catch (e) { old = null; } if (!old || !old.records.length) return fail(404, 'no copy');
    const { j } = await pinRead(env); await pinBefore(env, j, new Date().toISOString().replace(/T(..):(..):(..).*/, '-$1$2$3')); let k = 0; const w = await pinWrite(env, cur => { const r = pinBack(cur, old, !!b.whole, now()); k = r.n; return k ? r.j : null; }); return typeof w === 'string' ? fail(409, w) : json({ ok: true, n: k }); }
  if (!b || typeof b.id !== 'string' || (b.s && !PIN.st.test(b.s))) return fail(400, 'mark');
  const w = await pinWrite(env, j => { if (b.s) j.st[b.id] = b.s; else delete j.st[b.id]; return j; }); return typeof w === 'string' ? fail(409, w) : json({ ok: true }); }
/* THE FARM, OPEN: names, shapes and places only, made here from what the farm's KEY keeps. A field not named here never leaves */
const FKIND = /^(pad|gate|trough|tank|pump|bridge|yard|roof|pond|track|pipe|drain|line|trap|place|road|stream|area|tree|site|plot|run)$/, FSTR = { c: 12, nm: 60, w: 24, u: 24, gr: 160, col: 9, sp: 80, tag: 24, from: 60, ap: 80, pad: 40 };
function farmOpen(S, hide, an) { const o = {}; for (const [id, v] of Object.entries(S.o || {})) { if (!v || !FKIND.test(v.k) || hide[id]) continue; const w = { id, k: v.k, ed: +v.ed || 0 }; if (v.x) { w.x = 1; o[id] = w; continue; } for (const f in FSTR) if (typeof v[f] === 'string' && v[f]) w[f] = v[f].slice(0, FSTR[f]); for (const f of ['h', 'r', 'par']) if (Number.isFinite(v[f])) w[f] = v[f];
  for (const f of ['p', 'at']) if (Array.isArray(v[f]) && v[f].length <= 4000 && v[f].every(Number.isFinite)) w[f] = v[f]; o[id] = w; }
  const M = an ? Object.values(FARM.fold({ set: {}, o: S.o || {}, e: S.e || {} }, now()).M).filter(q => q.n > 0 && !hide[q.m.id] && !hide[q.pad]).slice(0, 300).map(q => ({ id: q.m.id, kind: String(q.m.kind || '').slice(0, 24), cls: String(q.m.cls || '').slice(0, 24), nm: String(q.m.nm || '').slice(0, 60), br: String(q.m.br || '').slice(0, 24), n: q.n, pad: String(q.pad || '').slice(0, 40), t: q.since || 0, ed: +q.m.ed || 0 })) : null; const gc = {}; for (const [k, v] of Object.entries((S.set || {}).gc || {}).slice(0, 80)) if (k.length <= 24 && /^#[0-9a-f]{6}$/i.test(v)) gc[k] = v; return { v: 1, nm: String((S.set || {}).nm || '').slice(0, 60), gc, o, ...(M ? { m: M } : {}) }; }
const farmWhich = async env => { const o = await env.MEDIA.get(PRE + 'farm/which.json'); let j = null; try { j = o ? await o.json() : null; } catch (e) { j = null; } return j && KEEPS.key.test(j.key || '') ? { key: j.key, hide: j.hide || {}, an: j.an ? 1 : 0 } : null; };
const farmPub = (env, S, w) => r2Put(env, 'farm/open.json', JSON.stringify(farmOpen(S, w.hide, w.an)), 'application/json');
async function farmApi(env, req) { if (req.method !== 'GET') return fail(405, 'method'); if (!env.MEDIA) return fail(503, 'no store'); const o = await r2Get(env, 'farm/open.json'), h = { 'content-type': 'application/json', 'cache-control': 'no-store', ...(o ? { etag: o.httpEtag } : {}) }; if (o && req.headers.get('if-none-match') === o.httpEtag) return new Response(null, { status: 304, headers: h }); return new Response(o ? o.body : '{"v":1,"nm":"","o":{}}', { headers: h }); }
async function farmAdmin(env, req, lv, db) { if (!env.MEDIA) return fail(503, 'no store'); const w = await farmWhich(env); if (req.method === 'GET') { const o = await r2Get(env, 'farm/open.json'); return json({ key: w ? w.key.slice(0, 5) : '', an: w ? w.an : 0, hide: w ? w.hide : {}, open: o ? await o.json() : null }); }
  /* in with the approval page's key: the farm itself, to open and change like any phone on it */
  const b = await body(req); let n = w; if (b && b.enter) return json({ key: !w ? '' : lv > 1 || b.has === w.key ? w.key : await lentKey(db, env, w), an: w ? w.an : 0, full: lv > 1 ? 1 : 0 }); /* what everyone sees is the owner's to say */ if (lv < 2) return fail(403, 'key'); if (b && b.key === '') { for (const k of ['farm/which.json', 'farm/open.json']) await env.MEDIA.delete(PRE + k); return json({ ok: true }); } if (b && typeof b.key === 'string') { if (!KEEPS.key.test(b.key)) return fail(400, 'key'); n = { key: b.key, ...(w && w.key === b.key ? { hide: w.hide, an: w.an } : { hide: {}, an: 0 }) }; } else if (b && b.an != null && w) n = { ...w, an: b.an ? 1 : 0 }; else if (b && typeof b.hide === 'string' && w) { n = { ...w, hide: { ...w.hide } }; if (b.on) n.hide[b.hide.slice(0, 60)] = 1; else delete n.hide[b.hide]; } else return fail(400, 'farm');
  await r2Put(env, 'farm/which.json', JSON.stringify(n), 'application/json'); const f = await env.MEDIA.get(`${PRE}keep/${n.key}/farm.json`); let S = {}; try { S = f ? await f.json() : {}; } catch (e) { S = {}; } await farmPub(env, S, n); return json({ ok: true }); }
const farmMerge = (a, b) => FARM.merge(a, b);
/* ───────── CHANGES: every change kept on the farm or the pinetum, by what it was and what it became, so the approval page's key can take any one
   of them back, or put it on again, whoever made it and whenever. Only the fields that changed are held; what was changed since stays changed ───────── */
const CHG = { max: 500, bytes: 1.5e6, join: 120e3, skip: /^(ed|by|was|hx|gx|pb|phx|phk|doneT|kh)$/ }, chgKey = (p, key) => p === 'farm' ? `farm/log-${key}.json` : 'pinetum/log.json';
const chgRead = async (env, k) => { const o = await env.MEDIA.get(PRE + k); let L = []; try { L = o ? (await o.json()).L || [] : []; } catch (e) { L = []; } return { o, L: Array.isArray(L) ? L : [] }; };
const chgPut = async (env, k, o, L) => { L = L.slice(-CHG.max); let t = JSON.stringify({ L }); while (t.length > CHG.bytes && L.length > 1) { L = L.slice(Math.ceil(L.length / 4)); t = JSON.stringify({ L }); } return env.MEDIA.put(PRE + k, t, { httpMetadata: { contentType: 'application/json' }, ...(o ? { onlyIf: { etagMatches: o.etag } } : {}) }); };
const chgMaps = (p, j) => { const by = L => Object.fromEntries((Array.isArray(L) ? L : []).filter(x => x && x.id).map(x => [x.id, x])); return p === 'farm' ? { o: j.o || {}, e: j.e || {}, set: { set: { id: 'set', ...(j.set || {}) } } } : { records: by(j.records), feat: by(j.feat), ways: by(j.ways), cx: by(j.cx) }; };
/* photographs and sightings are the same in any order; nothing, an empty list and no field are one */
const chgSame = v => v == null || v === '' || Array.isArray(v) && !v.length ? '' : JSON.stringify(Array.isArray(v) && v[0] && v[0].id ? v.map(x => Object.fromEntries(Object.entries(x || {}).sort())).sort((x, y) => (x.id < y.id ? -1 : 1)) : v);
/* first touched, a thing the map already has is a change to it, not a new one: what it was before is what the map draws */
const chgBase = (p, s, b) => { if (p === 'farm') { if (s !== 'o' || !/^[A-Z]/.test(b.id)) return; const o = { id: b.id, k: b.k, c: b.c }; if (/^E\d+-/.test(b.id)) for (const f of ['at', 'h', 'r']) if (b[f] != null) o[f] = b[f]; return o; } if (s === 'cx') return { id: b.id, at: b.at }; if (s === 'ways' && !/^w[a-z0-9]{10,}$/.test(b.id)) { const h = (Array.isArray(b.hx) ? b.hx : []).reduceRight((o, e) => ({ ...e.f, ...o }), {}), o = { id: b.id, k: h.k || b.k, g: h.g || b.g, at: b.at }; return o; } };
function chgDiff(p, was, is) { const A = chgMaps(p, was), B = chgMaps(p, is), out = []; for (const s in B) for (const id of new Set([...Object.keys(A[s]), ...Object.keys(B[s])])) { const b = B[s][id], a = A[s][id] || b && chgBase(p, s, b); if (a === b || (b || a).k === 'slip') continue; if (!a || !b) { const { was: w, ...v } = b || a; if (b) delete v.hx; if (!v.x) out.push({ s, id, ...(b ? { nw: v } : { rm: v }), at: +v.ed || 0, by: String(v.by || '').slice(0, 8) }); continue; }
    const F = {}; for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) if (!CHG.skip.test(f) && chgSame(a[f]) !== chgSame(b[f])) F[f] = [a[f] == null ? null : a[f], b[f] == null ? null : b[f]]; if (Object.keys(F).length) out.push({ s, id, F, by: String(b.by || '').slice(0, 8) }); } return out; }
async function chgNote(env, p, key, was, is, by, adm) { try { let D = chgDiff(p, was, is); if (!D.length) return; const NW = D.filter(d => d.nw);
    /* many new at once are one line, taken back together; a first sync, with nothing before it, is no change */
    if (NW.length > 80) { D = D.filter(d => !d.nw); if (Object.values(chgMaps(p, was)).some(m => Object.keys(m).some(k => k !== 'set'))) D.push({ s: NW[0].s, id: '', by: NW[0].by, many: NW.map(d => [d.s, d.id]) }); if (!D.length) return; } const k = chgKey(p, key), t = now(); for (let i = 0; i < 4; i++) { const { o, L } = await chgRead(env, k);
    for (const d of D) { const h = d.many ? null : L.findLast(x => x.s === d.s && x.id === d.id), who = by || d.by; if (h && !h.un && !h.rm && d.F && h.by === who && !!h.adm === !!adm && t - h.t < CHG.join && !d.F.x) { h.t = t; if (h.nw) { for (const f in d.F) if (d.F[f][1] == null) delete h.nw[f]; else h.nw[f] = d.F[f][1]; } else { for (const f in d.F) { h.F[f] = [h.F[f] ? h.F[f][0] : d.F[f][0], d.F[f][1]]; if (JSON.stringify(h.F[f][0]) === JSON.stringify(h.F[f][1])) delete h.F[f]; } if (!Object.keys(h.F).length) L.splice(L.indexOf(h), 1); } continue; }
      const { at, by: b0, ...v } = d; L.push({ n: rid(10), t, by: who, ...(adm ? { adm: 1 } : {}), ...v }); }
    if (await chgPut(env, k, o, L)) return; } } catch (e) { /* the change itself is kept; only its line here is not */ } }
/* one change taken back (un) or put on again: said as a new edit, so every phone follows. A field stands as the last change to it still standing
   left it, so an older one taken back leaves a newer one alone; photographs and sightings are each their own. box: what was taken away whole, to
   come back as it was then, and whether anything moved */
const chgStand = (T, on, was, is, none) => { const l = T.findLast(on); return l ? is(l) : T.length ? was(T[0]) : none; };
function chgLay(p, j, c, un, L, box) { const t = now(), farm = p === 'farm', M = chgMaps(p, j)[c.s] || {}, cur = M[c.id], ids = v => (Array.isArray(v) ? v : []).map(x => x && x.id).filter(Boolean); let v;
  if (c.many) { let n = j, k = 0; const was = {}; for (const [s, id] of c.many) { if (!un && !(c.was || {})[id]) continue; const b = {}, r = chgLay(p, n, { s, id, nw: {}, was: farm || un ? null : c.was[id] }, un, L, b); if (!r || un && b.off) continue; n = r; k++; was[id] = b.was || 1; } if (!k) return null; if (un) box.was = was; box.moved = 1; return n; }
  if (c.nw || c.rm) { const on = c.nw ? !un : un, w = c.was || c.nw || c.rm; if (on) { v = cur ? { ...cur } : { ...w }; delete v.x; } else { if (!cur) return null; if (cur.x) box.off = 1; v = { ...cur, x: 1 }; if (!farm) box.was = cur; } box.moved = 1; }
  else { if (!cur) return null; v = { ...cur }; const C = L.filter(x => x.s === c.s && x.id === c.id && x.F), then = x => !x.un, next = x => x.n === c.n ? !un : !x.un;
    for (const f in c.F) { const [a, b] = c.F[f], T = C.filter(x => x.F[f]);
      if (f === 'ph' || f === 'ob') { const of = (x, i, id) => (Array.isArray(x.F[f][i]) ? x.F[f][i] : []).find(q => q && q.id === id) || null, sm = q => q ? chgSame([q]) : ''; let N = Array.isArray(cur[f]) ? cur[f].slice() : [];
        for (const id of new Set([...ids(a), ...ids(b)])) { const Q = T.filter(x => sm(of(x, 0, id)) !== sm(of(x, 1, id))); if (!Q.some(x => x.n === c.n)) continue; const was = chgStand(Q, then, x => of(x, 0, id), x => of(x, 1, id), null), to = chgStand(Q, next, x => of(x, 0, id), x => of(x, 1, id), null), at = N.findIndex(q => q && q.id === id); if (!was !== (at < 0) || sm(was) === sm(to)) continue; box.moved = 1; if (at >= 0) { if (to) N[at] = to; else N.splice(at, 1); } else if (to) N.splice(Math.max(0, ids(c.F[f][un ? 0 : 1]).indexOf(id)), 0, to); }
        if (N.length || Array.isArray(cur[f])) v[f] = N; continue; }
      const was = chgStand(T, then, x => x.F[f][0], x => x.F[f][1]), to = chgStand(T, next, x => x.F[f][0], x => x.F[f][1]); if (chgSame(cur[f]) !== chgSame(was) || chgSame(was) === chgSame(to)) continue; box.moved = 1; if (to == null) delete v[f]; else v[f] = to; }
    if (!box.moved) return j; }
  v.ed = Math.max(t, (cur && +cur.ed || 0) + 1); const lost = [], back = []; for (const f of ['ph', 'ob']) { const a = ids(cur && cur[f]), b = ids(v[f]); lost.push(...a.filter(i => !b.includes(i))); back.push(...b.filter(i => !a.includes(i))); }
  if (farm) { if (c.s === 'set') { delete v.id; return { ...j, set: v }; } if (lost.length || back.length) { v.phx = [...new Set((v.phx || []).concat(lost))].filter(i => !back.includes(i)); v.phk = [...new Set((v.phk || []).filter(i => !lost.includes(i)).concat(back))]; } if (c.F && c.F.done) v.doneT = v.ed; return { ...j, [c.s]: { ...j[c.s], [c.id]: v } }; }
  const gone = { ...j.gone }, bk = { ...j.back }, off = !!v.x && (c.s === 'records' || c.s === 'feat'); lost.forEach(i => { gone[i] = t; delete bk[i]; }); back.concat(off ? [] : [c.id]).forEach(i => { if (gone[i]) { delete gone[i]; bk[i] = t; } });
  if (off) { gone[c.id] = v.ed; delete bk[c.id]; return { ...j, gone, back: bk, [c.s]: j[c.s].filter(x => x.id !== c.id) }; }
  if (cur && c.F && Array.isArray(cur.hx)) v.hx = hxU([{ at: v.ed, by: '', f: Object.fromEntries(Object.keys(c.F).filter(f => !/^(ph|ob)$/.test(f)).map(f => [f, cur[f] == null ? null : cur[f]])) }], cur.hx);
  return { ...j, gone, back: bk, [c.s]: cur ? j[c.s].map(x => x.id === c.id ? v : x) : j[c.s].concat(v) }; }
/* a mob and the split (or the arrival) that made it are one change: either alone would lose the animals between them */
const chgWith = (L, c) => { if (!c.nw) return []; const near = x => Math.abs(x.t - c.t) < CHG.join, from = (x, id) => x.s === 'e' && x.nw && (x.nw.k === 'split' && x.nw.mob2 === id || x.nw.k === 'start' && x.nw.mob === id);
  if (c.s === 'o' && c.nw.k === 'mob') return L.filter(x => from(x, c.id)); if (c.s !== 'e' || !/^(split|start)$/.test(c.nw.k)) return []; const id = c.nw.k === 'split' ? c.nw.mob2 : c.nw.mob; return L.filter(x => x.s === 'o' && x.id === id && x.nw && near(x)); };
async function chgApi(env, req, p, lv) { if (!env.MEDIA) return fail(503, 'no store'); if (p !== 'farm' && p !== 'pinetum') return fail(404, 'not found'); const w = p === 'farm' ? await farmWhich(env) : null; if (p === 'farm' && !w) return req.method === 'GET' ? json({ L: [], names: {}, full: lv > 1 ? 1 : 0 }) : fail(404, 'farm'); const k = chgKey(p, w && w.key);
  if (req.method === 'GET') { const { L } = await chgRead(env, k), cut = v => typeof v === 'string' ? v.slice(0, 60) : typeof v === 'number' || typeof v === 'boolean' ? v : v == null ? null : 0, f = w && await env.MEDIA.get(`${PRE}keep/${w.key}/farm.json`), j = f ? await f.json().catch(() => ({})) : p === 'pinetum' ? (await pinRead(env)).j : {}, M = chgMaps(p, j), ob = (s, id) => (M[s] || {})[id] || {};
    return json({ full: lv > 1 ? 1 : 0, names: w ? Object.fromEntries(Object.values(j.o || {}).filter(o => o && o.k === 'who' && o.nm).map(o => [o.id.slice(4), o.nm])) : {}, L: L.slice(-200).reverse().map(c => { const o = { ...(c.nw || c.rm || {}), ...ob(c.s, c.id) }; return { n: c.n, t: c.t, by: c.by, adm: c.adm, un: c.un ? 1 : 0, s: c.s, id: c.id, k: cut(o.k), nm: cut(o.nm || o.n && typeof o.n === 'string' && o.n || o.l || o.w || ''), c: cut(o.c), no: cut(o.no), cls: cut(o.cls), pad: cut(o.pad), mob: cut(o.mob), ...(c.many ? { many: c.many.length } : c.nw ? { nw: 1 } : c.rm ? { rm: 1 } : { F: Object.fromEntries(Object.entries(c.F).map(([q, v]) => [q, v.map(cut)])) }) }; }) }); }
  if (req.method !== 'POST') return fail(405, 'method'); const b = await body(req), un = !!b.un, all = (await chgRead(env, k)).L, one = all.find(c => c.n === b.n); let box = {}, also = []; if (!one) return fail(404, 'change'); if (!!one.un === un) return json({ ok: true });
  if (p === 'pinetum') { const r = await pinWrite(env, j => { box = {}; const n = chgLay(p, j, one, un, all, box); if (!n) box.none = 1; return n === j ? null : n; }); if (typeof r === 'string') return fail(409, r); if (box.none) return fail(409, 'gone'); }
  else { let ok = 0; for (let i = 0; i < 6 && !ok; i++) { const nm = `${PRE}keep/${w.key}/farm.json`, o = await env.MEDIA.get(nm); if (!o) return fail(404, 'farm'); let j; try { j = await o.json(); } catch (e) { return fail(409, 'gone'); } box = {}; let n = chgLay(p, j, one, un, all, box); if (!n) return fail(409, 'gone'); if (n === j) break; also = []; for (const c of chgWith(all, one)) if (!!c.un !== un) { const x = {}, r = chgLay(p, n, c, un, all, x); if (r) { n = r; also.push([c.n, x]); } } ok = await env.MEDIA.put(nm, JSON.stringify(n), { httpMetadata: { contentType: 'application/json' }, onlyIf: { etagMatches: o.etag } }); if (ok) await farmPub(env, n, w); } if (!ok && box.moved) return fail(409, 'busy'); }
  for (let i = 0; i < 4; i++) { const { o, L } = await chgRead(env, k), any = [[b.n, box], ...also].filter(([n, x]) => { const c = L.find(q => q.n === n); if (!c) return false; if (un) c.un = now(); else delete c.un; if (x.was) c.was = x.was; else if (!un && !c.rm) delete c.was; return true; }); if (!any.length) break; if (await chgPut(env, k, o, L)) break; } return json({ ok: true, ...(box.moved ? {} : { kept: 1 }) }); }
async function keepApi(db, env, req, key, name) { const m = req.method;
  if (LENT.test(key || '')) { if (!env.MEDIA) return fail(503, 'no store'); const w = await farmWhich(env); if (!w || !(await same(key, await lentKey(db, env, w)))) return fail(403, 'ended'); if (name !== 'farm.json' && !/^f-/.test(name || '')) return fail(404, 'not found'); key = w.key; }
  if (!KEEPS.key.test(key || '')) return fail(404, 'not found'); if (!env.MEDIA) return fail(503, 'no store'); const base = `${PRE}keep/${key}/`;
  /* a preview's farm starts empty; its conifer list starts from the live one, and is kept apart from there on */
  const got = async n => { const o = await env.MEDIA.get(base + n); return o || !PRE || /^f/.test(n) ? { o, own: !!o } : { o: await env.MEDIA.get(`keep/${key}/${n}`), own: false }; };
  if (!name && m === 'GET') { return json({ files: (await r2Keys(env, `keep/${key}/`, true)).map(o => ({ n: o.k.slice(key.length + 6), b: o.n })) }); }
  /* the notes of a list, as rows a spreadsheet can read (=IMPORTDATA of this address): newest first */
  if (name === 'notes.csv' && m === 'GET') { const { o } = await got('conifers.json'); let j = null; try { j = o ? JSON.parse(await o.text()) : null; } catch (e) { j = null; }
    const q = v => { if (typeof v === 'number') return String(v); const t = String(v == null ? '' : v).replace(/\r?\n/g, ' '); return /[",]/.test(t) || /^[=+\-@]/.test(t) ? '"' + (/^[=+\-@]/.test(t) ? "'" : '') + t.replace(/"/g, '""') + '"' : t; };
    const rows = (Array.isArray(j && j.notes) ? j.notes : []).filter(n => n && typeof n.t === 'string').sort((x, y) => (+y.at || 0) - (+x.at || 0))
      .map(n => [new Date(+n.at || 0).toISOString().slice(0, 16).replace('T', ' '), n.by || '', Array.isArray(n.v) ? n.v[0] || '' : '', Array.isArray(n.v) ? n.v[1] || '' : '', Array.isArray(n.v) ? n.v[2] || '' : '', n.t].map(q).join(','));
    return new Response(['DATE,PHONE,VIEW,LAT,LON,NOTE'].concat(rows).join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'private, no-store' } }); }
  if (!KEEPS.name.test(name || '')) return fail(404, 'not found'); const isJ = name.endsWith('.json');
  if (m === 'GET') { const { o } = await got(name); if (!o) return fail(404, 'not found'); if (isJ && req.headers.get('if-none-match') === o.httpEtag) return new Response(null, { status: 304, headers: { etag: o.httpEtag, 'cache-control': 'private, no-store' } });
    if (isJ) return new Response(o.body, { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', etag: o.httpEtag } }); return new Response(o.body, { headers: { 'content-type': isJ ? 'application/json' : 'image/jpeg', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } }); }
  if (m === 'PUT') { if (await tooMany(db, env, req, 'keep', 600, 10 * 60e3)) return fail(429, 'slow down');
    const b = new Uint8Array(await req.arrayBuffer()); if (!b.length || b.length > (isJ ? KEEPS.json : KEEPS.jpg)) return fail(400, 'size');
    if (isJ) { let j; try { j = JSON.parse(new TextDecoder().decode(b)); } catch (e) { return fail(400, 'json'); } const farm = name === 'farm.json', ob = x => !!x && typeof x === 'object' && !Array.isArray(x);
      if (!ob(j) || (farm ? !ob(j.o) || !ob(j.e) : !Array.isArray(j.records))) return fail(400, 'json');
      /* the farm: only what is a thing or a record under its own id */
      const tidy = x => Object.fromEntries(Object.entries(ob(x) ? x : {}).filter(([k, v]) => /^[A-Za-z0-9.-]{1,60}$/.test(k) && ob(v) && v.id === k && +v.ed > 0).map(([k, v]) => [k, +v.ed > Date.now() + 864e5 ? { ...v, ed: Date.now() } : v]));
      if (farm) j = { v: 1, set: ob(j.set) ? j.set : {}, o: tidy(j.o), e: tidy(j.e) };
      /* several phones on one KEY: what comes in is laid over what is kept, the newer of each tree winning, and kept only if no other phone
         kept in between (else read again and laid again); the whole goes back, so each phone has everyone's */
      for (let i = 0; i < 6; i++) { const { o: cur, own } = await got(name); let old = {}; if (cur) { const raw = await cur.text(); try { old = JSON.parse(raw); if (!ob(old)) throw 0; } catch (e) { old = {}; await env.MEDIA.put(base + 'aside-' + Date.now() + '.json', raw); /* one that cannot be read is put aside whole, never written over */ } }
        const out = JSON.stringify(farm ? farmMerge(old, j) : keepMerge(old, j)); if (out.length > KEEPS.json) return fail(400, 'size');
        const done = await env.MEDIA.put(base + name, out, { httpMetadata: { contentType: 'application/json' }, ...(own ? { onlyIf: { etagMatches: cur.etag } } : {}) });
        let pub = 0; if (done && farm) try { const w = await farmWhich(env); if (w && w.key === key) { await farmPub(env, JSON.parse(out), w); pub = 1; } } catch (e) { /* the phone asks again */ }
        if (done && farm) await chgNote(env, 'farm', key, old, JSON.parse(out), '', 0);
        if (done) return new Response(out, { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', etag: done.httpEtag, ...(pub ? { 'x-farm': '1' } : {}) } }); }
      return fail(409, 'busy'); }
    if (b[0] !== 0xFF || b[1] !== 0xD8) return fail(400, 'jpeg');
    await env.MEDIA.put(base + name, b, { httpMetadata: { contentType: isJ ? 'application/json' : 'image/jpeg' } }); return json({ ok: true }); }
  return fail(405, 'method'); }
async function terrainThrough(db, env, req, url) {
  const z = +url.searchParams.get('z'), x = +url.searchParams.get('x'), y = +url.searchParams.get('y');
  if (z !== 15 || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return fail(400, 'tile');
  const key = new Request(`https://novel.global/terrain/${z}/${x}/${y}.png`), C = typeof caches !== 'undefined' ? caches.default : null;
  if (C) { const hit = await C.match(key); if (hit) return hit; }
  if (await tooMany(db, env, req, 'terrain', 60, 10 * 60e3)) return fail(429, 'terrain');
  let r; try { r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, { headers: { 'user-agent': UA['user-agent'], accept: 'image/png' }, signal: AbortSignal.timeout(15000) }); } catch (e) { r = null; }
  if (!r || !r.ok) return fail(502, 'terrain');
  const b = await r.arrayBuffer(); if (b.byteLength > 2e6) return fail(502, 'terrain');
  const out = new Response(b, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=2592000' } }); if (C) try { await C.put(key, out.clone()); } catch (e) { /* served all the same */ }
  return out;
}

/* ───────── stage 5, places and people: a place is its name, what kind of place (cat), what it does near a life (role), where it is
   (address, suburb, lat, lng), its own site and a line on what it does. Shown ones are read by every visitor and join the listed
   places on the map, in search and on the radar; a suggestion waits on the approval page like a story ───────── */
const PLACE_CATS = ['brand', 'circular', 'service', 'artists', 'third', 'network'];
const PLACE_COLS = 'id, n, cat, role, addr, sub, url, what, lat, lng, status, src, created, decided';
function placeOf(b) {
  const n = str(b.n, 80), lat = +b.lat, lng = +b.lng, url = str(b.url, 300);
  if (!n || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { n, cat: PLACE_CATS.includes(b.cat) ? b.cat : 'service', role: /^[a-z]{1,20}$/.test(b.role || '') ? b.role : '', addr: str(b.addr, 120), sub: str(b.sub, 60),
    url: /^https:\/\/[^\s<>"]+$/.test(url) ? url : '', what: str(b.what, 200), lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
}
async function listPlaces(db) {
  const { results } = await db.prepare("SELECT id, n, cat, role, addr, sub, url, what, lat, lng FROM places WHERE status = 'shown' ORDER BY n LIMIT 2000").all();
  return new Response(JSON.stringify({ places: results }), { headers: { ...JSON_H, 'cache-control': 'public, max-age=300' } });
}
async function suggestPlace(db, env, req) {
  if (levelOf() >= 2) return fail(503, 'resting');
  if (await tooMany(db, env, req, 'place', 6, 10 * 60e3)) return fail(429, 'too many places from one place in ten minutes');
  const p = placeOf(await body(req)); if (!p) return fail(400, 'place');
  const { n } = await db.prepare("SELECT count(*) AS n FROM places WHERE status = 'waiting'").first(); if (n >= 500) return fail(503, 'too many places waiting');
  const id = rid(); await db.prepare('INSERT INTO places (id, n, cat, role, addr, sub, url, what, lat, lng, status, src, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, p.n, p.cat, p.role, p.addr, p.sub, p.url, p.what, p.lat, p.lng, 'waiting', 'suggested', now()).run();
  return json({ id, status: 'waiting' }, 201);
}
async function adminPlaces(db, req, id) {
  if (req.method === 'GET') { const st = ['waiting', 'shown', 'refused', 'deleted'].includes(new URL(req.url).searchParams.get('status')) ? new URL(req.url).searchParams.get('status') : 'waiting';
    const { results } = await db.prepare(`SELECT ${PLACE_COLS} FROM places WHERE status = ? ORDER BY created DESC LIMIT 1000`).bind(st).all(); return json({ places: results }); }
  if (req.method !== 'POST') return fail(405, 'method');
  const b = await body(req), t = now();
  /* added here: shown at once */
  if (!id) { const p = placeOf(b); if (!p) return fail(400, 'place'); const nid = rid();
    await db.prepare('INSERT INTO places (id, n, cat, role, addr, sub, url, what, lat, lng, status, src, created, decided) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(nid, p.n, p.cat, p.role, p.addr, p.sub, p.url, p.what, p.lat, p.lng, 'shown', 'admin', t, t).run(); return json({ id: nid, status: 'shown' }, 201); }
  if (b.action === 'show' || b.action === 'refuse') { await db.prepare('UPDATE places SET status = ?, decided = ? WHERE id = ?').bind(b.action === 'show' ? 'shown' : 'refused', t, id).run(); return json({ ok: true }); }
  if (b.action === 'delete') { await db.prepare("UPDATE places SET status = 'deleted', decided = ? WHERE id = ?").bind(t, id).run(); return json({ ok: true }); }
  if (b.action === 'restore') { await db.prepare("UPDATE places SET status = 'waiting', decided = NULL WHERE id = ?").bind(id).run(); return json({ ok: true }); }
  if (b.action === 'purge') { await db.prepare("DELETE FROM places WHERE id = ? AND status = 'deleted'").bind(id).run(); return json({ ok: true }); }
  if (b.action === 'edit') { const p = placeOf(b); if (!p) return fail(400, 'place');
    await db.prepare('UPDATE places SET n = ?, cat = ?, role = ?, addr = ?, sub = ?, url = ?, what = ?, lat = ?, lng = ? WHERE id = ?').bind(p.n, p.cat, p.role, p.addr, p.sub, p.url, p.what, p.lat, p.lng, id).run(); return json({ ok: true }); }
  return fail(400, 'action');
}

/* ───────── the approval page's own: the whole site at a glance, everything as one file, places brought in by the hundred, and the
   site set back to its base. A reset archives (nothing is lost: it can be brought back from the archive) and never touches the
   printers, their tokens, or the password ───────── */
const COUNT = async (db, table, extra = '') => { const { results } = await db.prepare(`SELECT status, count(*) AS n FROM ${table} ${extra} GROUP BY status`).all(); return Object.fromEntries(results.map(r => [r.status, r.n])); };
async function overview(db) {
  const day = new Date().toISOString().slice(0, 10), wk = new Date(now() - 7 * DAY).toISOString().slice(0, 10);
  const [stories, places, posts, jobs] = await Promise.all([COUNT(db, 'stories'), COUNT(db, 'places'), COUNT(db, 'posts'), COUNT(db, 'jobs', `WHERE created > ${now() - 7 * DAY}`)]);
  const { results: pr } = await db.prepare('SELECT id, name, seen, token IS NOT NULL AS paired, mesh, auto, touch IS NOT NULL AS touch FROM printers ORDER BY id').all();
  const { results: tr } = await db.prepare('SELECT k, sum(n) AS n, max(day = ?) AS today FROM traffic WHERE day >= ? GROUP BY k').bind(day, wk).all();
  const { results: td } = await db.prepare('SELECT k, n FROM traffic WHERE day = ?').bind(day).all(); const today = Object.fromEntries(td.map(r => [r.k, r.n]));
  const r2 = await r2Bytes(db), use = { req: (today['~req'] || 0) + USE.req, w: (today['~w'] || 0) + USE.w, r2, cap: CAP, level: levelOf() };
  return json({ use, stories, places, posts, jobs, printers: pr, week: Object.fromEntries(tr.map(r => [r.k, r.n])), today, at: now() });
}
/* the tables a backup holds whole, each with its columns. Not in it: prints waiting, counts of visits an hour, the day's passes, map tiles (all short-lived), and the printers' secrets */
const KEPT = { species: 'id, n, cn, ic, g, ph, first', traffic: 'day, k, n', stamps: 'pass, who, island, day, at', gifts: 'k, n, at', links: 'who, k, v, at', play_likes: 'code, who, at', play_stats: 'code, opens', isle_plays: 'isle, code, at', notes: 'id, card, t, at',
  classes: 'isle, doc, at', class_marks: 'isle, cls, sid, week, at', class_links: 'isle, cls, sid, link, at', cardpics: 'card, slot, type, bytes, at', cardset: 'card, speed, shade', tapes: 'id, who, name, type, bytes, at' };
const STORY_KEPT = 'id, code, kind, status, body, lat, lng, dest, created, decided, star, who, gone, origin, here, grp, quiet';
const lateTables = db => Promise.all([stampTable(db), giftTable(db), linkTable(db), playTable(db), islePlayTable(db), noteTable(db)]);
async function exportAll(db, env) {
  await lateTables(db);
  const q = async s => (await db.prepare(s).all()).results;
  const out = { site: 'novel.global', build: BUILD, at: new Date().toISOString(),
    talk: await q('SELECT * FROM talk ORDER BY at DESC'), makers: await q('SELECT * FROM makers ORDER BY first'),
    stories: await q(`SELECT ${STORY_KEPT}, full, pic, art, (photo IS NOT NULL OR pic IS NOT NULL) AS has_photo FROM stories ORDER BY created DESC`),
    places: await q(`SELECT ${PLACE_COLS} FROM places ORDER BY created DESC`), posts: await q('SELECT id, slug, title, summary, body, cat, links, day, status, created, updated, cov FROM posts ORDER BY created DESC'),
    printers: await q('SELECT id, name, paper, mesh, auto, live, seen, token IS NOT NULL AS paired FROM printers ORDER BY id'), settings: await settingsOf(db).then(x => { delete x.note; delete x.noteKey; delete x.noteSlip; delete x.notePub; return x; }), };
  for (const t in KEPT) out[t] = await q(`SELECT ${KEPT[t]} FROM ${t}${t === 'species' ? ' ORDER BY first' : t === 'traffic' ? ' ORDER BY day DESC, k' : ''}`);
  /* the pinetum's own record, which is not in the database: its trees, ways, crowns and marks, and its lists */
  if (env && env.MEDIA) { const { j } = await pinRead(env), c = await r2Get(env, 'pinetum/companion.json'); let cj = null; try { cj = c ? await c.json() : null; } catch (e) { cj = null; } out.pinetum = { record: j, companion: cj }; }
  return new Response(JSON.stringify(out, null, 1), { headers: { ...JSON_H, 'content-disposition': `attachment; filename="novel-global-${out.at.slice(0, 10)}.json"` } });
}
/* a backup brought back (the file DATA downloads): settings set as they were; places, posts, makers, the talk and the stories put back
   where they are missing, nothing here overwritten (a code that is back already is only given what it has none of). A code brought back is kept
   a month from today, however old the backup. A photograph is shown again if its file is still in R2; one that is not stays in the backup's
   zip; printers are paired again, by hand */
async function restoreAll(db, env, req) {
  const t = await req.text(); if (t.length > 60e6) return fail(413, 'too large'); let j; try { j = JSON.parse(t); } catch (e) { return fail(400, 'not json'); }
  if (!j || j.site !== 'novel.global') return fail(400, 'not a backup'); await lateTables(db);
  const v = x => (typeof x === 'string' || typeof x === 'number' ? x : x === true ? 1 : x === false ? 0 : null), ops = [], n = {};
  const put = (tab, cols, rows) => { const ok = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object' && v(r[cols[0]]) != null).slice(0, 20000); n[tab] = ok.length;
    for (const r of ok) ops.push(db.prepare(`INSERT OR IGNORE INTO ${tab} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map(c => v(r[c])))); };
  const set = (k, x) => ops.push(db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, x));
  for (const [k, x] of Object.entries(j.settings || {})) { if (k in SETTINGS && typeof x === 'boolean') set(k, x ? '1' : '0'); else if (k in CHOICES && CHOICES[k].some(c => String(c) === String(x))) set(k, String(x)); else if (k in TEXTS && typeof x === 'string') set(k, x.slice(0, TEXTS[k])); }
  put('places', PLACE_COLS.split(', '), j.places);
  /* which files are there: a row says it has one only if it does */
  const rows = x => (Array.isArray(x) ? x.filter(r => r && typeof r === 'object') : []), files = async (p, any, end = '') => new Set(env && env.MEDIA && any ? (await r2Keys(env, p, p === 'art/')).map(o => o.k.slice(p.length, end ? -end.length : undefined)) : []);
  const S = rows(j.stories), F = { pic: await files('photo/', S.some(r => r.has_photo || r.pic), '.jpg'), full: await files('full/', S.some(r => r.full), '.jpg'), art: await files('art/', S.some(r => r.art)) }, C = await files('cover/', rows(j.posts).some(r => r.cov), '.jpg'), K = await files('card/', rows(j.cardpics).length), T = await files('tape/', rows(j.tapes).length);
  put('posts', ['id', 'slug', 'title', 'summary', 'body', 'cat', 'links', 'day', 'status', 'created', 'updated', 'cov'], rows(j.posts).map(r => ({ ...r, cov: C.has(r.id) ? r.cov : null })));
  const until = now() + KEEP.made, mk = ['who', 'first', 'last', 'posts', 'stage', 'lv', 'kin', 'printed', 'keep', 'claimed', 'animal', 'via'];
  { const ok = rows(j.makers).filter(r => typeof r.who === 'string' && v(r.first) != null).slice(0, 20000); n.makers = ok.length;
    for (const r of ok) ops.push(db.prepare(`INSERT INTO makers (${mk.join(', ')}) VALUES (${mk.map(() => '?').join(', ')}) ON CONFLICT(who) DO UPDATE SET first = min(first, excluded.first), lv = max(COALESCE(lv, 0), COALESCE(excluded.lv, 0)), keep = max(COALESCE(keep, 0), excluded.keep), ${['printed', 'claimed', 'animal', 'via'].map(c => `${c} = COALESCE(${c}, excluded.${c})`).join(', ')}`)
      .bind(...mk.map(c => c === 'keep' ? Math.max(+r.keep || 0, until) : c === 'last' ? v(r.last) || v(r.first) : c === 'posts' ? +r.posts || 0 : v(r[c])))); }
  put('talk', ['id', 'sec', 'who', 'text', 're', 'at', 'hidden', 'k'], j.talk);
  put('stories', [...STORY_KEPT.split(', '), 'pic', 'full', 'art'], S.map(r => ({ ...r, pic: F.pic.has(r.id) ? +r.pic || 1 : null, full: F.full.has(r.id) ? r.full : null, art: F.art.has(r.id) ? r.art : null })));
  for (const t in KEPT) put(t, KEPT[t].split(', '), t === 'cardpics' ? rows(j.cardpics).filter(r => K.has(`${r.card}/${r.slot}`)) : t === 'tapes' ? rows(j.tapes).filter(r => T.has(r.id)) : j[t]);
  for (let i = 0; i < ops.length; i += 50) await db.batch(ops.slice(i, i + 50));
  if (env && env.MEDIA && j.pinetum && typeof j.pinetum === 'object') { let k = 0; const w = await pinWrite(env, cur => { const b = pinBack(cur, pinIs(j.pinetum.record), false, now()); k = b.n; return k ? b.j : null; }); n.trees = typeof w === 'string' ? 0 : k;
    if (j.pinetum.companion && !(await r2Head(env, 'pinetum/companion.json'))) await r2Put(env, 'pinetum/companion.json', JSON.stringify(j.pinetum.companion), 'application/json'); }
  return json({ ok: true, ...n });
}
async function importPlaces(db, req) {
  const b = await body(req); const list = Array.isArray(b.places) ? b.places.slice(0, 2000) : []; const t = now(); const ops = []; let bad = 0;
  for (const raw of list) { const p = placeOf(raw || {}); if (!p) { bad++; continue; } ops.push(db.prepare('INSERT INTO places (id, n, cat, role, addr, sub, url, what, lat, lng, status, src, created, decided) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(rid(), p.n, p.cat, p.role, p.addr, p.sub, p.url, p.what, p.lat, p.lng, 'shown', 'import', t, t)); }
  for (let i = 0; i < ops.length; i += 50) await db.batch(ops.slice(i, i + 50));
  return json({ added: ops.length, bad });
}
async function resetSite(db, env, req) {
  const b = await body(req), t = now(), ops = [];
  /* a fresh start, for good: every maker and code, poster (BOARD 00 aside), word of talk, tape, print, pass, joined island, like and play
     count gone, their photographs and recordings with them; each pop-up's gang let go; the epoch moved, so every phone lets go
     of what it kept on its next visit. Kept: the printers and their tokens, the pop-ups and their keys, the islands' places, the cards and
     their pictures, posts, places, the species met (the radio's sightings), the radio's songs and the stickers (both built in), films, the
     words and settings, the counts and the password. 888 is no maker, so it stays */
  if (b.fresh) { const done = { files: 0 };
    if (env.MEDIA) { const keys = [], pre = PREVIEW ? 'preview/' : '';
      /* each print's files by its own name (art/ is shared with the preview, so never swept by prefix); then whatever is left under this
         site's own full/, photo/, tape/ and small/, so nothing orphaned stays. Deleted a thousand at a time: one request each, well inside the limit */
      const { results } = await db.prepare("SELECT id FROM stories WHERE kind != 'example'").all(); for (const r of results) keys.push(mediaKey(r.id), photoKey(r.id), `art/${r.id}`, smallKey(r.id));
      for (const p of ['full/', 'photo/', 'tape/', 'small/']) { let cur; do { const l = await env.MEDIA.list({ prefix: pre + p, cursor: cur, limit: 1000 }); for (const o of l.objects) keys.push(o.key); cur = l.truncated ? l.cursor : null; } while (cur && keys.length < 200000); }
      const all = [...new Set(keys)]; for (let i = 0; i < all.length; i += 1000) { try { await env.MEDIA.delete(all.slice(i, i + 1000)); } catch (e) { /* gone already */ } } done.files = all.length; }
    await Promise.all([stampTable(db), giftTable(db), linkTable(db), playTable(db), islePlayTable(db), passTable(db), passNTable(db), askTable(db)]);
    ops.push(db.prepare('DELETE FROM jobs'), db.prepare("DELETE FROM stories WHERE kind != 'example'"), db.prepare('DELETE FROM makers'), db.prepare('DELETE FROM talk'), db.prepare('DELETE FROM tapes'), db.prepare('DELETE FROM hits'),
      db.prepare('DELETE FROM stamps'), db.prepare('DELETE FROM gifts'), db.prepare('DELETE FROM links'), db.prepare('DELETE FROM play_likes'), db.prepare('DELETE FROM play_stats'), db.prepare('DELETE FROM isle_plays'), db.prepare('DELETE FROM passes'), db.prepare('DELETE FROM passn'), db.prepare('DELETE FROM asks'),
      db.prepare("INSERT INTO settings (k, v) VALUES ('epoch', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind('e' + t.toString(36)));
    const st = await settingsOf(db); let pd = null; try { pd = st.pops ? JSON.parse(st.pops) : null; } catch (e) { pd = null; }
    if (pd && Array.isArray(pd.pops) && pd.pops.some(p => p && p.mods && p.mods.length)) { pd.pops.forEach(p => { if (p) delete p.mods; }); ops.push(db.prepare("UPDATE settings SET v = ? WHERE k = 'pops'").bind(JSON.stringify(pd))); }
    b.done = done; }
  if (b.stories) ops.push(db.prepare("DELETE FROM jobs WHERE status IN ('held', 'queued')"), db.prepare("UPDATE stories SET status = 'deleted', decided = ? WHERE status != 'deleted' AND kind != 'example'").bind(t));
  if (b.example) ops.push(db.prepare("UPDATE stories SET status = 'deleted', decided = ? WHERE kind = 'example'").bind(t));
  if (b.places) ops.push(db.prepare("UPDATE places SET status = 'deleted', decided = ? WHERE status != 'deleted'").bind(t));
  if (b.posts) ops.push(db.prepare("UPDATE posts SET status = 'draft', updated = ? WHERE status = 'published'").bind(t));
  if (b.words) ops.push(db.prepare("DELETE FROM settings WHERE k IN ('template', 'words', 'cities')"));
  if (b.settings) ops.push(db.prepare("DELETE FROM settings WHERE k IN ('lifeLock', 'exampleEdit', 'phreak', 'sendLive', 'gates', 'fx', 'start', 'notice', 'country')"));
  if (b.traffic) ops.push(db.prepare('DELETE FROM traffic'));
  if (!ops.length) return fail(400, 'nothing');
  await db.batch(ops); return json({ ok: true, ...(b.done ? { files: b.done.files } : {}) });
}
/* traffic: a day's count of each kind of thing, added after the answer has gone */
const BEATS = ['open-aura', 'open-studio', 'open-portfolio', 'begin', 'print', 'wall', 'song', 'device'];
/* the journey, counted step by step (never who): levels reached, discs and the eye pressed, steps opened, devices, the booth, the desk */
const JOURNEY = /^(lv[1-6]|disc-[0-2]|eye|step-[0-3]|dev-[0-3]|booth-(open|print|save)|desk-(open|play|keep)|yours|talk|plain-(asked|ddg|still)|showcase)$/;
function trafficKey(url, m) {
  const p = url.pathname.replace(/^\/api\//, '').split('/')[0];
  if (p === 'beat') { const k = url.searchParams.get('k'); return BEATS.includes(k) || JOURNEY.test(k || '') ? k : null; }
  if (['inat', 'osm', 'img', 'wx', 'news', 'book', 'c', 'places', 'stories', 'posts', 'receipts'].includes(p)) return p + (m === 'POST' ? ':sent' : '');
  return null;
}
function tally(url, m) { USE.req++; const k = trafficKey(url, m); if (k) USE.keys[k] = (USE.keys[k] || 0) + 1; }

/* ───────── the portfolio: posts written on the approval page, drafts until published. Only published posts are read here ───────── */
const POST_COLS = 'id, slug, title, summary, cat, day, status, (cover IS NOT NULL OR cov IS NOT NULL) AS has_cover, updated';
const postOut = r => ({ ...r, cover: !!r.has_cover, has_cover: undefined, links: r.links ? JSON.parse(r.links) : undefined });
async function listPosts(db) { const { results } = await db.prepare(`SELECT ${POST_COLS} FROM posts WHERE status = 'published' ORDER BY day DESC, created DESC LIMIT 300`).all(); return json({ posts: results.map(postOut) }); }
async function onePost(db, slug, any) {
  const r = await db.prepare(`SELECT ${POST_COLS}, body, links FROM posts WHERE ${any ? 'id' : 'slug'} = ?${any ? '' : " AND status = 'published'"}`).bind(slug).first();
  return r ? json({ post: postOut(r) }) : fail(404, 'not found');
}
async function postCover(db, env, key, any) {
  const r = await db.prepare(`SELECT id, cover, cov FROM posts WHERE ${any ? 'id' : 'slug'} = ?${any ? '' : " AND status = 'published'"}`).bind(key).first();
  if (!r || !(r.cover || r.cov)) return fail(404, 'not found');
  const o = !r.cover && env.MEDIA ? await env.MEDIA.get(coverKey(r.id)) : null; if (!r.cover && !o) return fail(404, 'not found');
  return new Response(o ? o.body : new Uint8Array(r.cover), { headers: { 'content-type': 'image/jpeg', 'cache-control': any ? 'no-store' : 'public, max-age=600', 'x-content-type-options': 'nosniff' } });
}
const slugOf = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'post';
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
async function savePost(db, env, req) {
  const b = await body(req); const title = str(b.title, 140); if (!title) return fail(400, 'title');
  const links = (Array.isArray(b.links) ? b.links : []).map(u => str(u, 300)).filter(u => /^https:\/\/[^\s]+$/.test(u)).slice(0, 12);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(b.day || '') ? b.day : new Date().toISOString().slice(0, 10);
  const status = b.status === 'published' ? 'published' : 'draft'; const t = now();
  const pic = b.cover ? dataURL(b.cover) : null; if (b.cover && !pic) return fail(400, 'cover');
  const id = typeof b.id === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(b.id) ? b.id : rid();
  const was = await db.prepare('SELECT id, slug FROM posts WHERE id = ?').bind(id).first();
  /* a post keeps its address once made; a new one takes its title's, numbered if that is taken */
  let slug = was ? was.slug : slugOf(str(b.slug, 60) || title); if (!was) for (let i = 2; await db.prepare('SELECT 1 FROM posts WHERE slug = ?').bind(slug).first(); i++) slug = `${slugOf(title).slice(0, 55)}-${i}`;
  const f = [title, str(b.summary, 400), str(b.body, 40000), str(b.cat, 40).toUpperCase(), JSON.stringify(links), day, status, t];
  /* the cover into R2 when it can (its old one there let go when it is changed or taken off), else kept in the database */
  const inR2 = pic ? await toR2(db, env, coverKey(id), pic) : false; if (!inR2 && (pic || b.cover === null) && env.MEDIA) await env.MEDIA.delete(coverKey(id)).catch(() => {});
  const cv = pic || b.cover === null ? [inR2 ? null : pic, inR2 ? pic.length : null] : null;
  if (was) await db.prepare(`UPDATE posts SET title = ?, summary = ?, body = ?, cat = ?, links = ?, day = ?, status = ?, updated = ?${cv ? ', cover = ?, cov = ?' : ''} WHERE id = ?`).bind(...f, ...(cv || []), id).run();
  else await db.prepare('INSERT INTO posts (title, summary, body, cat, links, day, status, updated, cover, cov, id, slug, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...f, inR2 ? null : pic, inR2 ? pic.length : null, id, slug, t).run();
  return json({ id, slug, status }, was ? 200 : 201);
}

/* ───────── the router ───────── */
/* plays: small things made in the builder's LIVE bench; they wait for approval, then stand as small cards. Their code runs only in a
   sandbox with no network, on the phone that opens it */
const PLAY_TH = ['dots', 'lilac', 'cyan', 'coral', 'pink', 'print'], PLAY_OPEN = 40, PLAY_MONTH = 150, PLAY_CODE = 5;
/* a play's card art: one picture kept with it (jpeg, webp or png, as a data URL under 200 kB); big is asked for by its maker and given by novel.global */
const playArt = v => typeof v === 'string' && v.length <= 200e3 && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;
const playPicV = j => j && j.art ? String(j.art.length % 100000) : '';
async function playPic(db, c) {
  if (!/^PL-[A-Z2-9]{4}$/.test(c)) return fail(400, 'code');
  const r = await db.prepare("SELECT body FROM stories WHERE kind = 'play' AND status = 'shown' AND gone IS NULL AND code = ?").bind(c).first(); if (!r) return fail(404, 'not found');
  let j = {}; try { j = JSON.parse(r.body); } catch (e) { return fail(404, 'not found'); }
  const m = /^data:(image\/(?:jpeg|webp|png));base64,(.+)$/.exec(j.art || ''); if (!m) return fail(404, 'none');
  const bin = atob(m[2]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Response(u, { headers: { 'content-type': m[1], 'cache-control': 'public, max-age=600', 'x-content-type-options': 'nosniff' } });
}
async function playSend(db, env, req) {
  if (await tooMany(db, env, req, 'play', 6, 10 * 60e3)) return fail(429, 'slow down');
  const b = await body(req, 300e3); const n = typeof b.n === 'string' ? b.n.trim().toUpperCase().slice(0, 24) : '', src = typeof b.src === 'string' ? b.src : '';
  if (!n || !src.trim() || src.length > 40e3) return fail(400, 'play');
  const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null; if (!who) return fail(400, 'who');
  /* only a code a print gave (proof a person stood at a printer), or the owner's own key; while the sandbox is on, it goes up at once */
  const own = !!env.ADMIN_KEY && !!bearer(req) && !(await guessShut(db, env, req, 'admin')) && await same(bearer(req), env.ADMIN_KEY); if (bearer(req) && !own) await guessNote(db, env, req, 'admin', bearer(req));
  if (!own && !(await coded(db, who))) return fail(401, 'code');
  /* open, within a month's measure: sized for about ten makers a month. A printed code puts its first three of a month straight up while
     the site has put up fewer than forty; past that they wait for approval; five a code and a hundred and fifty in all is the ceiling */
  const since = now() - 30 * 864e5;
  const { m } = await db.prepare("SELECT count(*) AS m FROM stories WHERE kind = 'play' AND created > ?").bind(since).first();
  const { k } = await db.prepare("SELECT count(*) AS k FROM stories WHERE kind = 'play' AND who = ? AND created > ?").bind(who, since).first();
  if (!own && m >= PLAY_MONTH) return fail(503, 'full'); if (!own && k >= PLAY_CODE) return fail(429, 'enough');
  const up = own || (!!(await settingsOf(db)).sandbox && m < PLAY_OPEN && k < 3);
  const { w } = await db.prepare("SELECT count(*) AS w FROM stories WHERE kind = 'play' AND status = 'waiting'").first(); if (!up && w >= 200) return fail(503, 'full');
  const code = 'PL-' + rid(4).toUpperCase(), th = PLAY_TH.includes(b.th) ? b.th : 'print', fr = ['dots', 'steps', 'stripe', 'coral', 'lunch', 'print'].includes(b.fr) ? b.fr : '';
  const t = now();
  await keepMade(db, who).run();
  await db.prepare('INSERT INTO stories (id, code, kind, status, body, created, decided, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(rid(), code, 'play', up ? 'shown' : 'waiting', JSON.stringify({ n, th, fr, src, ...(playArt(b.art) ? { art: playArt(b.art) } : {}), ...(b.sz === 'big' ? { big: 'ask' } : {}), ...(partsOf(b.info).length ? { info: partsOf(b.info) } : {}) }), t, up ? t : null, who).run();
  return json({ code, shown: up }, 201);
}
/* a pass from a printer's slip makes this phone's code a printed one: one use, the day it was printed */
async function makerPass(db, env, req) {
  if (await tooMany(db, env, req, 'maker', CLASS, 10 * 60e3)) return fail(429, 'too many');
  const b = await body(req); const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null, pass = typeof b.pass === 'string' ? b.pass.toUpperCase().replace(/\s+/g, '') : '';
  if (!who || !PASS.test(pass) || !codeKey(env)) return fail(400, 'pass');
  const f = await passFind(db, env, pass, isleHint(b.island)); if (!f) return fail(404, 'not found'); if (f.amb) return passWhich(f);
  if (!(await passUse(db, f.code, f.day, f.p.id))) return fail(409, 'used');
  await makerPrinted(db, who); await stampPut(db, env, who, f); const home = await homeGive(db, env, req, who, b); return json({ ok: true, island: f.p.id, ...(home ? { home } : {}) }, 201);
}
/* v0.7 C. A stamp: a pass from a printer kept on a code, the proof its holder was there. A pass stamps one code only, the first to keep it.
   What a code's stamps are is told only with its home key, handed to the phone that kept one: a short code alone never shows where its holder has been */
const stampsReady = new WeakMap();
const stampTable = db => { if (!stampsReady.has(db)) stampsReady.set(db, db.batch([db.prepare('CREATE TABLE IF NOT EXISTS stamps (pass TEXT PRIMARY KEY, who TEXT NOT NULL, island TEXT NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL)'), db.prepare('CREATE INDEX IF NOT EXISTS stamps_who ON stamps (who)')]).catch(e => { stampsReady.delete(db); throw e; })); return stampsReady.get(db); };
async function homeGive(db, env, req, who, b) { if (!codeKey(env)) return null; const key = await homeKey(env, who); if (await same(req.headers.get('x-home') || '', key)) return key;
  if (!b || !b.home) return null;   // only a page that keeps the key asks for it
  const r = await db.prepare('UPDATE makers SET claimed = ? WHERE who = ? AND claimed IS NULL').bind(now(), who).run(); return r.meta && r.meta.changes ? key : null; }
/* small lasting notes: an intro pass given, wrong animals tried */
const giftsReady = new WeakMap();
const giftTable = db => { if (!giftsReady.has(db)) giftsReady.set(db, db.prepare('CREATE TABLE IF NOT EXISTS gifts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL)').run().catch(e => { giftsReady.delete(db); throw e; })); return giftsReady.get(db); };
/* the animal: a code's second key, chosen (or given at random) on the phone that holds the home key. A code and its animal open the home on
   another phone; three wrong animals lock the code's home for a week */
const ANIMALS = 64, TRIES = { n: 3, for: 7 * DAY };
async function homePost(db, env, req) {
  if (await tooMany(db, env, req, 'home', CLASS, 10 * 60e3)) return fail(429, 'too many');
  const b = await body(req), who = typeof b.who === 'string' && WHO.test(b.who.toUpperCase()) ? b.who.toUpperCase() : null; if (!who || !codeKey(env)) return fail(400, 'who');
  if (b.k == null && await guessCode(db, env, req, 'home', who)) return fail(429, 'too many');
  const mk = await db.prepare('SELECT animal FROM makers WHERE who = ?').bind(who).first(); if (!mk) return fail(404, 'not found');
  const key = await homeKey(env, who), a = Number.isInteger(b.animal) && b.animal >= 0 && b.animal < ANIMALS ? b.animal : null;
  if (b.k != null) { if (b.k !== key) return fail(401, 'key');
    /* a different animal chosen by the phone that holds the key: the old one's wrong tries are let go, and the home opens again */
    if (a != null) { await db.prepare('UPDATE makers SET animal = ? WHERE who = ?').bind(a, who).run(); if (a !== mk.animal) { await giftTable(db); await db.prepare('DELETE FROM gifts WHERE k = ?').bind('try:' + who).run(); } }
    return json({ ok: true, animal: a != null ? a : mk.animal, isles: await islesOf(db, env, who) }); }
  /* each try is written down before it is looked at, so many at once are still counted one by one */
  await giftTable(db); const tk = 'try:' + who, t = now(), tr = await db.prepare('INSERT INTO gifts (k, n, at) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN ? - at < ? THEN n + 1 ELSE 1 END, at = CASE WHEN ? - at < ? THEN at ELSE ? END RETURNING n').bind(tk, t, t, TRIES.for, t, TRIES.for, t).first();
  if (tr && tr.n > TRIES.n) return fail(423, 'locked');
  if (a == null || mk.animal == null || a !== mk.animal) return fail(403, 'no');
  await db.prepare('DELETE FROM gifts WHERE k = ?').bind(tk).run(); await guessRight(db, env, req, 'home', who); await db.prepare('UPDATE makers SET last = ? WHERE who = ?').bind(t, who).run();
  return json({ ok: true, home: key, animal: a, isles: await islesOf(db, env, who) }); }
/* a pass for finishing an island's intro, where the island gives them so: once for each code at each island */
async function giftPost(db, env, req) {
  if (await tooMany(db, env, req, 'gift', 6, 60 * 60e3)) return fail(429, 'too many');
  const b = await body(req), who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null, id = String(b.island || '');
  if (!who || b.why !== 'intro' || !/^[a-z0-9-]{1,40}$/.test(id) || !codeKey(env)) return fail(400, 'gift');
  const p = await db.prepare("SELECT id, ways FROM printers WHERE id = ? AND (token IS NOT NULL OR id = 'novelglobal')").bind(id).first(); if (!p) return fail(404, 'no such island');
  const w = waysOf(p); if (!w || !w.includes('intro')) return fail(403, 'not here');
  await giftTable(db); const r = await db.prepare('INSERT OR IGNORE INTO gifts (k, n, at) VALUES (?, 1, ?)').bind('intro:' + p.id + ':' + who, now()).run(); if (!(r.meta && r.meta.changes)) return fail(409, 'given');
  const m = await passMake(db, env, p.id, 1); return json({ code: m.passes[0], island: p.id, day: m.day }, 201); }
async function homeKey(env, who) { return hex(await mac(codeKey(env), 'home:' + who)).slice(0, 16); }
async function stampPut(db, env, who, f) { await stampTable(db);
  await db.prepare('INSERT OR IGNORE INTO stamps (pass, who, island, day, at) VALUES (?, ?, ?, ?, ?)').bind(f.p.id + ':' + f.code + ':' + f.day, who, f.p.id, f.day, now()).run();
  const r = await db.prepare('SELECT who FROM stamps WHERE pass = ?').bind(f.p.id + ':' + f.code + ':' + f.day).first(); if (!r || r.who !== who) return false;
  await makerPrinted(db, who); await keepMade(db, who).run(); return true; }
async function stampPost(db, env, req) {
  if (await tooMany(db, env, req, 'stamp', CLASS, 10 * 60e3)) return fail(429, 'too many');
  const b = await body(req); const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null;
  if (!who || typeof b.pass !== 'string' || !codeKey(env)) return fail(400, 'pass');
  const f = await passFind(db, env, b.pass, isleHint(b.island)); if (!f) return fail(404, 'not found'); if (f.amb) return passWhich(f);
  if (!(await stampPut(db, env, who, f))) return fail(409, 'taken');
  const home = await homeGive(db, env, req, who, b), at = (await stampsOf(db, who)).find(x => x.id === f.p.id) || {};
  return json({ ok: true, island: f.p.id, name: f.p.name || f.p.id, n: at.n || 1, ...(at.use ? { use: at.use, full: (at.n || 1) % at.use.every === 0 } : {}), ...(home ? { home } : {}) }, 201); }
async function stampsOf(db, who) { await stampTable(db);
  const { results } = await db.prepare('SELECT s.island AS id, p.name AS name, p.number AS number, p.use AS use, count(*) AS n FROM stamps s LEFT JOIN printers p ON p.id = s.island WHERE s.who = ? GROUP BY s.island ORDER BY min(s.at)').bind(who).all();
  return results.map(x => { const u = useOf(x); return { id: x.id, name: x.name || x.id, number: x.number || null, n: x.n, ...(u ? { use: u } : {}) }; }); }
async function makerPrinted(db, who) { const t = now();
  await db.prepare('INSERT INTO makers (who, first, last, posts, kin) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(kin), -1) + 1 FROM makers)) ON CONFLICT(who) DO NOTHING').bind(who, t, t).run();
  await db.prepare("UPDATE makers SET printed = CASE WHEN printed IS NULL OR via = 'ghost' THEN ? ELSE printed END, via = NULL WHERE who = ?").bind(t, who).run(); }
/* a printed code, linked by its maker to a way back to them: mesh, email, mobile or Steam. Optional; seen only on the admin page */
const LINK_K = { mesh: /^[!A-Za-z0-9 ._-]{2,40}$/, email: /^[^\s@<>"]{1,64}@[^\s@<>"]{1,120}\.[a-z]{2,24}$/i, mobile: /^\+?[0-9 ()-]{6,22}$/, steam: /^[A-Za-z0-9_:/.-]{2,80}$/ };
const linksReady = new WeakMap();
const linkTable = db => { if (!linksReady.has(db)) linksReady.set(db, db.prepare('CREATE TABLE IF NOT EXISTS links (who TEXT NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, k))').run().catch(e => { linksReady.delete(db); throw e; })); return linksReady.get(db); };
async function linkSet(db, env, req) {
  if (await tooMany(db, env, req, 'link', CLASS, 10 * 60e3)) return fail(429, 'too many');
  const b = await body(req); const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null, k = typeof b.k === 'string' ? b.k : '', v = typeof b.v === 'string' ? b.v.trim() : '';
  if (!who || !LINK_K[k] || (v && !LINK_K[k].test(v))) return fail(400, 'link');
  if (await guessCode(db, env, req, 'code', who)) return fail(429, 'too many');
  if (!(await coded(db, who))) return fail(401, 'code'); await guessRight(db, env, req, 'code', who); await linkTable(db);
  if (!v) await db.prepare('DELETE FROM links WHERE who = ? AND k = ?').bind(who, k).run();
  else await db.prepare('INSERT INTO links (who, k, v, at) VALUES (?, ?, ?, ?) ON CONFLICT(who, k) DO UPDATE SET v = excluded.v, at = excluded.at').bind(who, k, v, now()).run();
  return json({ ok: true }, 201);
}
/* the showcase: nine at a time, by what is liked, what is fresh, or from the start (archive); the first play stands first */
const playTables = new WeakMap();
const playTable = db => { if (!playTables.has(db)) playTables.set(db, db.batch([db.prepare('CREATE TABLE IF NOT EXISTS play_likes (code TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (code, who))'), db.prepare('CREATE TABLE IF NOT EXISTS play_stats (code TEXT PRIMARY KEY, opens INTEGER NOT NULL DEFAULT 0)')]).catch(e => { playTables.delete(db); throw e; })); return playTables.get(db); };
/* two made in the same moment keep one order by their code, or a page could show one twice and lose the other */
const PLAY_ORDER = { fresh: 's.decided DESC, s.code', archive: 's.decided ASC, s.code', liked: 'lk DESC, s.decided DESC, s.code' };
/* the island's own picks: a keeper's shelf of plays, shown as its own group */
const islePlays = new WeakMap();
const islePlayTable = db => { if (!islePlays.has(db)) islePlays.set(db, db.prepare('CREATE TABLE IF NOT EXISTS isle_plays (isle TEXT NOT NULL, code TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (isle, code))').run().catch(e => { islePlays.delete(db); throw e; })); return islePlays.get(db); };
/* how the showcase stands, set by novel.global: how many it shows at most, starred only, the shelves in order */
function showcaseOf(st) { let j = {}; try { j = JSON.parse(st.showcase || '{}') || {}; } catch (e) { j = {}; }
  return { cap: Math.max(0, Math.min(5000, Math.round(+j.cap || 0))), star: !!j.star, shelves: Array.isArray(j.shelves) ? j.shelves.map(x => String(x).toUpperCase().replace(/[^A-Z0-9 &-]/g, '').trim().slice(0, 16)).filter(Boolean).slice(0, 12) : [], heroes: Math.max(0, Math.min(6, j.heroes == null ? 3 : Math.round(+j.heroes))) }; }
const shelfName = v => String(v || '').toUpperCase().replace(/[^A-Z0-9 &-]/g, '').trim().slice(0, 16);
const playOut = (r, j) => ({ c: r.code, n: j.n, th: j.th, fr: j.fr || '', lk: r.lk, pic: playPicV(j), big: j.big === 'yes', ...(j.star ? { star: true } : {}), ...(j.shelf ? { sh: j.shelf } : {}) });
async function playList(db, url) {
  await playTable(db); await islePlayTable(db); const q0 = url.searchParams, o = PLAY_ORDER[q0.get('o')] ? q0.get('o') : 'fresh', pg = Math.max(0, Math.min(500, Math.round(+q0.get('pg') || 0)));
  const SC = showcaseOf(await settingsOf(db)), q = String(q0.get('q') || '').trim().slice(0, 24), sh = shelfName(q0.get('sh')), isle = /^[a-z0-9-]{1,40}$/.test(q0.get('isle') || '') ? q0.get('isle') : '', all = !q && !sh && !isle;
  /* a page from where the phone says (the cards of its own take the first places), or nine at a time */
  const n = q0.has('n') ? Math.max(1, Math.min(9, Math.round(+q0.get('n') || 9))) : (pg || !all ? 9 : 8), off = q0.has('off') ? Math.max(0, Math.min(5000, Math.round(+q0.get('off') || 0))) : all ? Math.max(0, pg * 9 - 1) : pg * 9;
  const w = ["s.kind = 'play'", "s.status = 'shown'", 's.gone IS NULL', 's.code != ?', "json_extract(s.body, '$.off') IS NULL", "COALESCE(json_extract(s.body, '$.big'), '') != 'yes'"], b = [FIRST_PLAY.code];
  if (q) { w.push("(upper(json_extract(s.body, '$.n')) LIKE ? OR s.code = ?)"); b.push('%' + q.toUpperCase().replace(/[%_]/g, '') + '%', q.toUpperCase()); }
  if (sh) { w.push("json_extract(s.body, '$.shelf') = ?"); b.push(sh); }
  if (isle) { w.push('s.code IN (SELECT code FROM isle_plays WHERE isle = ?)'); b.push(await isleSrc(db, isle)); }
  const pub = await madeOn(db), me = WHO.test(q0.get('who') || '') ? q0.get('who') : '', isleOk = !!isle && await memberOf(db, isle, me);
  /* everyone's only when EVERYONE is on; otherwise those starred here, and the asker's own */
  if (SC.star && all) w.push("json_extract(s.body, '$.star') IS NOT NULL");
  else if (!pub && !isleOk) { w.push(`(json_extract(s.body, '$.star') IS NOT NULL${me ? ' OR s.who = ?' : ''})`); if (me) b.push(me); }
  const W0 = w.join(' AND '), { t } = await db.prepare(`SELECT count(*) AS t FROM stories s WHERE ${W0}`).bind(...b).first(), total = SC.cap && all ? Math.min(SC.cap, t) : t;
  const lim = Math.max(0, Math.min(n, total - off));
  const { results } = lim ? await db.prepare(`SELECT s.code, s.body, (SELECT count(*) FROM play_likes l WHERE l.code = s.code) AS lk FROM stories s WHERE ${W0} ORDER BY (json_extract(s.body, '$.star') IS NOT NULL) DESC, ${PLAY_ORDER[o]} LIMIT ? OFFSET ?`).bind(...b, lim, off).all() : { results: [] };
  const l = results.map(r => { try { return playOut(r, JSON.parse(r.body)); } catch (e) { return null; } }).filter(Boolean);
  const more = off + l.length < total;
  if (!pg && !off && all) { const fl = await db.prepare('SELECT count(*) AS n FROM play_likes WHERE code = ?').bind(FIRST_PLAY.code).first(); l.unshift({ c: FIRST_PLAY.code, n: FIRST_PLAY.n, th: FIRST_PLAY.th, fr: FIRST_PLAY.fr, first: true, lk: fl ? fl.n : 0 }); }
  /* the heroes stand with the big cards whatever the page; the shelves and islands to group by, with how many each holds */
  const hr = SC.heroes ? (await db.prepare(`SELECT s.code, s.body, 0 AS lk FROM stories s WHERE s.kind = 'play' AND s.status = 'shown' AND s.gone IS NULL AND json_extract(s.body, '$.off') IS NULL AND json_extract(s.body, '$.big') = 'yes' ORDER BY (json_extract(s.body, '$.star') IS NOT NULL) DESC, s.decided DESC LIMIT ?`).bind(SC.heroes).all()).results : [];
  const heroes = hr.map(r => { try { return playOut(r, JSON.parse(r.body)); } catch (e) { return null; } }).filter(Boolean);
  const shc = (await db.prepare("SELECT json_extract(body, '$.shelf') AS sh, count(*) AS n FROM stories WHERE kind = 'play' AND status = 'shown' AND gone IS NULL AND json_extract(body, '$.off') IS NULL AND json_extract(body, '$.shelf') IS NOT NULL GROUP BY sh").all()).results;
  const shelves = shc.sort((x, y) => { const a = SC.shelves.indexOf(x.sh), c = SC.shelves.indexOf(y.sh); return (a < 0 ? 99 : a) - (c < 0 ? 99 : c) || y.n - x.n; }).slice(0, 12).map(r => ({ sh: r.sh, n: r.n }));
  const isles = (await db.prepare("SELECT i.isle AS id, COALESCE(p.name, i.isle) AS name, count(*) AS n FROM isle_plays i JOIN stories s ON s.code = i.code AND s.kind = 'play' AND s.status = 'shown' AND s.gone IS NULL LEFT JOIN printers p ON p.id = i.isle GROUP BY i.isle ORDER BY n DESC LIMIT 8").all()).results;
  return json({ plays: l, o, pg, more, total, off, heroes, shelves, isles, q, sh, isle });
}
/* an island's keeper picks plays for its own shelf, or takes them off: forty at most */
async function islePick(db, p, b) { await islePlayTable(db);
  if (b.play != null) { const c = String(b.play).toUpperCase(); if (!/^PL-[A-Z2-9]{4}$/.test(c)) return fail(400, 'code');
    if (b.on === false) await db.prepare('DELETE FROM isle_plays WHERE isle = ? AND code = ?').bind(p.id, c).run();
    else { if (!(await db.prepare("SELECT 1 AS y FROM stories WHERE kind = 'play' AND status = 'shown' AND gone IS NULL AND code = ?").bind(c).first())) return fail(404, 'not found');
      const { k } = await db.prepare('SELECT count(*) AS k FROM isle_plays WHERE isle = ?').bind(p.id).first(); if (k >= 40) return fail(429, 'enough');
      await db.prepare('INSERT OR IGNORE INTO isle_plays (isle, code, at) VALUES (?, ?, ?)').bind(p.id, c, now()).run(); } }
  const { results } = await db.prepare("SELECT i.code AS c, json_extract(s.body, '$.n') AS n FROM isle_plays i JOIN stories s ON s.code = i.code AND s.kind = 'play' WHERE i.isle = ? ORDER BY i.at DESC").bind(p.id).all();
  return json({ picks: results }); }
/* a like: one for each code, on each play */
async function playLike(db, env, req, c) {
  if (!/^PL-[A-Z2-9]{4}$/.test(c)) return fail(400, 'code'); if (await tooMany(db, env, req, 'like', 40, 10 * 60e3)) return fail(429, 'slow down');
  const b = await body(req); const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null; if (!who) return fail(400, 'who'); await playTable(db);
  if (c !== FIRST_PLAY.code && !(await db.prepare("SELECT 1 AS y FROM stories WHERE kind = 'play' AND status = 'shown' AND gone IS NULL AND code = ?").bind(c).first())) return fail(404, 'not found');
  await db.prepare('INSERT OR IGNORE INTO play_likes (code, who, at) VALUES (?, ?, ?)').bind(c, who, now()).run();
  const { n } = await db.prepare('SELECT count(*) AS n FROM play_likes WHERE code = ?').bind(c).first(); return json({ n }, 201);
}
/* a maker's own: what they made, how often it was opened and liked; theirs to change */
async function playMine(db, url) {
  const who = url.searchParams.get('who') || ''; if (!WHO.test(who)) return fail(400, 'who'); await playTable(db);
  const { results } = await db.prepare("SELECT s.code, s.body, s.status, (SELECT count(*) FROM play_likes l WHERE l.code = s.code) AS lk, (SELECT opens FROM play_stats t WHERE t.code = s.code) AS op FROM stories s WHERE s.kind = 'play' AND s.who = ? AND s.gone IS NULL ORDER BY s.created DESC LIMIT 20").bind(who).all();
  return json({ plays: results.map(r => { try { const j = JSON.parse(r.body); return { c: r.code, n: j.n, th: j.th, fr: j.fr || '', src: j.src, up: r.status === 'shown', lk: r.lk || 0, op: r.op || 0, pic: playPicV(j), big: j.big || '', ...(j.info ? { info: j.info } : {}) }; } catch (e) { return null; } }).filter(Boolean) });
}
async function playEdit(db, env, req, c) {
  if (!/^PL-[A-Z2-9]{4}$/.test(c)) return fail(400, 'code'); if (await tooMany(db, env, req, 'play', 20, 10 * 60e3)) return fail(429, 'slow down');
  const b = await body(req, 300e3); const who = typeof b.who === 'string' && WHO.test(b.who) ? b.who : null; if (!who) return fail(400, 'who'); if (await guessCode(db, env, req, 'code', who)) return fail(429, 'slow down');
  const r = await db.prepare("SELECT id, body FROM stories WHERE kind = 'play' AND code = ? AND who = ? AND gone IS NULL").bind(c, who).first(); if (!r) return fail(404, 'not found'); await guessRight(db, env, req, 'code', who);
  const j = JSON.parse(r.body);
  if (typeof b.n === 'string' && b.n.trim()) j.n = b.n.trim().toUpperCase().slice(0, 24);
  if (PLAY_TH.includes(b.th)) j.th = b.th;
  if (typeof b.fr === 'string' && ['', 'dots', 'steps', 'stripe', 'coral', 'lunch', 'print'].includes(b.fr)) j.fr = b.fr;
  if (typeof b.src === 'string') { if (!b.src.trim() || b.src.length > 40e3) return fail(400, 'play'); j.src = b.src; }
  if (b.art === '') delete j.art; else if (b.art !== undefined) { if (!playArt(b.art)) return fail(400, 'art'); j.art = b.art; }
  if (b.sz === 'small') delete j.big; else if (b.sz === 'big' && j.big !== 'yes') j.big = 'ask';
  if (b.info !== undefined) { const pi = partsOf(b.info); if (pi.length) j.info = pi; else delete j.info; }
  await db.prepare('UPDATE stories SET body = ? WHERE id = ?').bind(JSON.stringify(j), r.id).run(); return json({ code: c, ok: true }, 201);
}
async function playOne(db, c) {
  if (!/^PL-[A-Z2-9]{4}$/.test(c)) return fail(400, 'code'); if (c === FIRST_PLAY.code) return json({ n: FIRST_PLAY.n, th: FIRST_PLAY.th, fr: FIRST_PLAY.fr, src: FIRST_PLAY.src, first: true, by: FIRST_PLAY.by });
  const r = await db.prepare("SELECT body, created FROM stories WHERE kind = 'play' AND status = 'shown' AND gone IS NULL AND code = ?").bind(c).first(); if (!r) return fail(404, 'not found');
  try { await playTable(db); await db.prepare('INSERT INTO play_stats (code, opens) VALUES (?, 1) ON CONFLICT(code) DO UPDATE SET opens = opens + 1').bind(c).run(); } catch (e) { /* counted next time */ }
  const j = JSON.parse(r.body), nm = String(j.n || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()), a = ((r.created / 864e5 - Date.UTC(2000, 0, 6, 18, 14) / 864e5) / 29.530588853 % 1 + 1) % 1, ph = a < 0.03 || a > 0.97 ? 'new moon' : a < 0.22 ? 'waxing crescent' : a < 0.28 ? 'first quarter' : a < 0.47 ? 'waxing gibbous' : a < 0.53 ? 'full moon' : a < 0.72 ? 'waning gibbous' : a < 0.78 ? 'last quarter' : 'waning crescent';
  return json({ ...j, art: undefined, pic: playPicV(j), by: `${nm ? nm + '. ' : ''}${ph[0].toUpperCase() + ph.slice(1)}, ${new Date(r.created).toLocaleString('en-AU', { month: 'long', year: 'numeric', timeZone: 'Australia/Melbourne' })}.` });
}
/* ───────── codes: one reader for every family; carts keep a 3-letter code a moon quarter; passes last a day at one island ───────── */
const ABC = 'ABCDEFGHJKMNPQRSTVWXYZ';
const MARKS = [['🌊', 'WAVE'], ['🐚', 'SHELL'], ['🦀', 'CRAB'], ['🐙', 'OCTOPUS'], ['🌙', 'MOON'], ['☀️', 'SUN'], ['🌿', 'FERN'], ['🍄', 'MUSHROOM'],
  ['🐝', 'BEE'], ['🦋', 'BUTTERFLY'], ['🌵', 'CACTUS'], ['🌻', 'SUNFLOWER'], ['🐟', 'FISH'], ['🦉', 'OWL'], ['🐢', 'TURTLE'], ['⭐', 'STAR']];
const melDay = (t = now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date(t));
const quarterOf = (t = now()) => Math.floor((t / 864e5 - Date.UTC(2000, 0, 6, 18, 14) / 864e5) / (29.530588853 / 4));
const codeKey = env => env.PASS_KEY || env.ADMIN_KEY || '';
async function mac(key, s) { const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(s))); }
const letters = (b, n) => [...b.slice(0, n)].map(x => ABC[x % 22]).join('');
const cartCode = async (env, id, q = quarterOf()) => letters(await mac(codeKey(env), `cart:${q}:${id}`), 3);
/* each island its own key, worked out from the site's (never kept anywhere), handed to the island when it pairs or asks: the island and the
   site then make and check the same passes and the same mark of the day, the island with no internet */
const isleKeys = new Map();
async function isleKey(env, island) { const k = codeKey(env) + '|' + island; if (!isleKeys.has(k)) { if (isleKeys.size > 400) isleKeys.clear(); isleKeys.set(k, hex(await mac(codeKey(env), `island:${island}`))); } return isleKeys.get(k); }
async function markOf(env, island, day = melDay()) { const m = MARKS[(await mac(await isleKey(env, island), `mark:${day}`))[0] % MARKS.length]; return { e: m[0], w: m[1] }; }
const passMac = async (env, island, day, n) => letters(await mac(await isleKey(env, island), `pass:${day}:${n}`), 3);
/* a short pass: 3 of PC, a letter and a number always (so never a cart's 3 letters or the keypad's 3 digits), one of PASS_N a day per island:
   0 to 29 handed out here, 30 to 49 by the island itself with no internet, 50 to 59 shown on its touch screen */
const PC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', PASS_N = 60, PASS_SLOTS = { site: [0, 30], island: [30, 50], screen: [50, 60] };
async function pass3(key, day, n) { const b = await mac(key, `p3:${day}:${n}`); const c = [PC[b[0] % 22], PC[22 + b[1] % 8], PC[b[2] % 30]]; if (b[3] & 1) [c[0], c[1]] = [c[1], c[0]]; return c.join(''); }
const pass3s = new Map();
async function pass3Day(env, island, day) { const k = island + ':' + day; if (!pass3s.has(k)) { if (pass3s.size > 400) pass3s.clear(); const key = await isleKey(env, island), m = new Map(); for (let n = 0; n < PASS_N; n++) { const c = await pass3(key, day, n); if (!m.has(c)) m.set(c, n); } pass3s.set(k, m); } return pass3s.get(k); }
const PASS = /^(?:(?=[A-HJKMNP-TV-Z2-9]*[2-9])(?=[A-HJKMNP-TV-Z2-9]*[A-HJKMNP-TV-Z])[A-HJKMNP-TV-Z2-9]{3}|[A-HJKMNP-TV-Z]{3}-?[A-HJKMNP-TV-Z]{3})$/;
const passNorm = c => String(c || '').toUpperCase().replace(/[\s-]+/g, '');
const passesReady = new WeakMap();
const passTable = db => { if (!passesReady.has(db)) passesReady.set(db, db.prepare('CREATE TABLE IF NOT EXISTS passes (code TEXT NOT NULL, day TEXT NOT NULL, island TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (code, day))').run().catch(e => { passesReady.delete(db); throw e; })); return passesReady.get(db); };
async function cartIds(env) { try { const r = await env.ASSETS.fetch(new Request('https://x/stacks/index.json')); if (!r.ok) return []; const j = await r.json(); return (Array.isArray(j) ? j : j.stacks || []).map(s => typeof s === 'string' ? s : s && s.id).filter(s => /^[a-z0-9-]{1,40}$/.test(String(s))); } catch (e) { return []; } }
async function cartFor(env, url) { const id = url.searchParams.get('for') || ''; if (!/^[a-z0-9-]{1,40}$/.test(id) || !codeKey(env)) return fail(400, 'for'); return json({ code: await cartCode(env, id) }); }
/* passes made for an island: as long as the approval page says (3, or 6 as before), the short ones each from the day's next slot */
const passNs = new WeakMap();
const passNTable = db => { if (!passNs.has(db)) passNs.set(db, db.prepare('CREATE TABLE IF NOT EXISTS passn (island TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (island, day))').run().catch(e => { passNs.delete(db); throw e; })); return passNs.get(db); };
async function passMake(db, env, island, n) { const day = melDay(), out = [], len = +(await settingsOf(db)).codeLen === 6 ? 6 : 3;
  if (len === 3) { await passNTable(db); const [a0, a1] = PASS_SLOTS.site, key = await isleKey(env, island);
    const r = await db.prepare('INSERT INTO passn (island, day, n) VALUES (?, ?, ?) ON CONFLICT(island, day) DO UPDATE SET n = n + ? RETURNING n').bind(island, day, n, n).first(), top = a0 + ((r && r.n) || n);
    for (let s = top - n; s < top && s < a1; s++) out.push(await pass3(key, day, s)); }
  while (out.length < n) { const a = crypto.getRandomValues(new Uint8Array(3)), nn = letters(a, 3); if (/^(DA|PL)/.test(nn)) continue; /* those open a wish's code or a play's */ out.push(nn + '-' + await passMac(env, island, day, nn)); }
  return { day, mark: await markOf(env, island, day), passes: out }; }
/* the pop-up (a card for one place and one weekend): open only by its private link on the poster there, or a pass that place's printer printed */
/* every pop-up lives in the pops text: {pops:[{id, name, on, key, to, logos, donate, tips, animals}], tpl:[...]}; the first one, Milk Bar, may still be the old popOn/popKey pair */
async function popsOf(db) { const s = await settingsOf(db); let d = {}; try { d = s.pops ? JSON.parse(s.pops) : {}; } catch (e) { d = {}; } const l = Array.isArray(d.pops) ? d.pops : [];
  if (s.popKey && !l.some(p => p.id === 'milkbar')) l.unshift({ id: 'milkbar', name: 'Milk Bar', on: !!s.popOn, key: s.popKey }); return l; }
async function popFind(db, env, k, id) { if (typeof k !== 'string' || !k) return null; const l = (await popsOf(db)).filter(p => p && p.on);
  for (const p of l) if (typeof p.key === 'string' && p.key && k.length === p.key.length && await same(k, p.key)) return p;
  const ps = k.toUpperCase().replace(/\s+/g, ''); if (PASS.test(ps) && codeKey(env)) { const want = l.filter(p => p.id === id)[0] || (l.length === 1 ? l[0] : null); if (want && await passFind(db, env, ps)) return want; } return null; }
async function popOk(db, env, k, id) { return !!(await popFind(db, env, k, id)); }
/* the desk: the place hosting a pop-up looks after it by its own private link (p.desk), with no approval-page key: its words, logos, picture,
   tips, animals, open or closed, and whether prints are kept. Kept prints show there in colour; private ones are never written at all */
const POP_AN = ['frill', 'roo', 'dingo', 'emu', 'quokka', 'wombat', 'echidna', 'none'];
const popImg = (v, max) => typeof v === 'string' && v.length <= max && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
async function deskFind(db, d) { if (typeof d !== 'string' || !/^[a-z0-9]{12,40}$/.test(d)) return null; const s = await settingsOf(db); let doc = {}; try { doc = s.pops ? JSON.parse(s.pops) : {}; } catch (e) { doc = {}; }
  const l = Array.isArray(doc.pops) ? doc.pops : []; for (const p of l) if (p && typeof p.desk === 'string' && p.desk.length === d.length && await same(d, p.desk)) return { doc, p }; return null; }
/* the printers a place may choose between and look after from its desk: those the approval page ticked for it (p.allow), or the one it was given */
const deskAllow = p => { const l = (Array.isArray(p.allow) ? p.allow : []).filter(x => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x)); if (p.to && !l.includes(p.to)) l.unshift(p.to); return l.length ? l : ['novelglobal']; };
async function deskPrinters(db, p) { const out = []; for (const id of deskAllow(p)) { const r = await db.prepare(`SELECT id, name, seen, can, net, off, wifi, rst, token IS NOT NULL AS paired,
      (SELECT count(*) FROM jobs j WHERE j.printer = printers.id AND j.status IN ('queued', 'printing')) AS queued,
      (SELECT count(*) FROM jobs j WHERE j.printer = printers.id AND j.status = 'printed' AND j.done > ?) AS day FROM printers WHERE id = ?`).bind(now() - DAY, id).first(); if (!r) continue;
    let n = null; try { n = r.net ? JSON.parse(r.net) : null; } catch (e) { n = null; }
    out.push({ id: r.id, name: r.name || r.id, paired: !!r.paired, seen: r.seen || null, can: r.can || '', queued: r.queued || 0, day: r.day || 0, net: n ? { n: n.n, rssi: n.rssi == null ? null : n.rssi, at: n.at, ...(n.p === 0 || n.p === 1 ? { p: n.p } : {}) } : null, off: r.off || null, wifi: r.wifi || null, rst: r.rst || null }); } return out; }
const deskPosts = (db, id) => db.prepare("SELECT id, created FROM stories WHERE origin LIKE ? AND art IS NOT NULL AND gone IS NULL ORDER BY created DESC LIMIT 80").bind('{"pop":"' + String(id).replace(/[%_"\\]/g, '') + '"%').all();
async function deskGet(db, env, req, url) { if (await tooMany(db, env, req, 'desk', 120, 10 * 60e3)) return fail(429, 'too many');
  const f = await deskFind(db, url.searchParams.get('d') || ''); if (!f) return fail(404, 'closed'); const p = f.p, pub = {};
  ['id', 'name', 'on', 'key', 'to', 'logos', 'donate', 'tips', 'animals', 'promo', 'pimg', 'about'].forEach(k => { if (p[k] !== undefined) pub[k] = p[k]; }); pub.private = p.private !== false;
  const { results } = pub.private ? { results: [] } : await deskPosts(db, p.id);
  /* the private page, where there is one: its link and the few words that go on a slip with it, for the place to print and hand over */
  const st = await settingsOf(db), page = st.noteKey && st.note ? { k: st.noteKey, words: st.noteSlip || '' } : null;
  return json({ ok: true, pop: pub, posts: results.map(r => ({ id: r.id, at: r.created })), printers: await deskPrinters(db, p), now: now(), page }); }
async function deskArt(db, env, req, url, id) { const f = await deskFind(db, url.searchParams.get('d') || ''); if (!f || !env.MEDIA) return fail(404, 'closed');
  const r = await db.prepare('SELECT origin FROM stories WHERE id = ? AND gone IS NULL').bind(id).first(); let o = {}; try { o = JSON.parse((r && r.origin) || '{}'); } catch (e) { o = {}; } if (o.pop !== f.p.id) return fail(404, 'not found');
  const a = await env.MEDIA.get(`art/${id}`); if (!a) return fail(404, 'not found');
  return new Response(a.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } }); }
async function deskSet(db, env, req) { if (await tooMany(db, env, req, 'desk', 120, 10 * 60e3)) return fail(429, 'too many');
  const b = await body(req, 700e3), f = await deskFind(db, b.d || ''); if (!f) return fail(404, 'closed'); const p = f.p, v = b.set && typeof b.set === 'object' ? b.set : {}, txt = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, n), web = x => typeof x === 'string' && /^https:\/\/[^\s<>"']{3,300}$/.test(x);
  /* TURN OFF and CHANGE WI-FI for one of its printers: handed to that printer's Pi the next time it asks, within two minutes */
  if (b.act === 'off' || b.act === 'wifi' || b.act === 'restart') { if (!deskAllow(p).includes(b.printer)) return fail(403, 'printer'); await db.prepare(`UPDATE printers SET ${b.act === 'restart' ? 'rst' : b.act} = ? WHERE id = ? AND token IS NOT NULL`).bind(now(), b.printer).run(); return json({ ok: true }); }
  if (typeof v.to === 'string') { if (!deskAllow(p).includes(v.to)) return fail(403, 'printer'); p.to = v.to; }
  if (typeof v.name === 'string' && txt(v.name, 40)) p.name = txt(v.name, 40);
  if (typeof v.on === 'boolean') p.on = v.on;
  if (typeof v.private === 'boolean') p.private = v.private;
  if (typeof v.promo === 'string') p.promo = txt(v.promo, 140);
  if (typeof v.about === 'string') p.about = txt(v.about, 400);
  if (v.pimg === '') delete p.pimg; else if (v.pimg !== undefined) { if (!popImg(v.pimg, 160e3)) return fail(400, 'picture'); p.pimg = v.pimg; }
  if (Array.isArray(v.logos)) { const L = []; for (const g of v.logos.slice(0, 4)) { const src = g && g.src; if (!(typeof src === 'string' && (/^pop\/[a-z0-9-]+\.png$/.test(src) || popImg(src, 90e3)))) return fail(400, 'logo'); L.push({ src, href: web(g.href) ? g.href : '' }); } p.logos = L; }
  if (v.donate === null) p.donate = null; else if (v.donate && typeof v.donate === 'object') { if (!web(v.donate.url)) return fail(400, 'link'); p.donate = { url: v.donate.url, label: txt(v.donate.label, 24) || 'DONATE' }; }
  if (v.tips === null) p.tips = null; else if (v.tips && typeof v.tips === 'object') { const by = {}; POP_AN.forEach(a => { const t = txt(v.tips.by && v.tips.by[a], 200); if (t) by[a] = t; }); p.tips = Object.keys(by).length ? { title: txt(v.tips.title, 24), by } : null; }
  if (Array.isArray(v.animals)) { const A = POP_AN.filter(a => v.animals.includes(a)); p.animals = A.length ? A : POP_AN.slice(); }
  /* WIPE: every print it kept, and each one's picture, gone for good */
  let wiped = 0; if (b.wipe === true) { const { results } = await db.prepare("SELECT id FROM stories WHERE origin LIKE ?").bind('{"pop":"' + String(p.id).replace(/[%_"\\]/g, '') + '"%').all();
    for (const r of results) { if (env.MEDIA) { try { await env.MEDIA.delete([`art/${r.id}`, photoKey(r.id), mediaKey(r.id), smallKey(r.id)]); } catch (e) { /* none kept */ } } await db.batch([db.prepare('DELETE FROM jobs WHERE story = ?').bind(r.id), db.prepare('DELETE FROM stories WHERE id = ?').bind(r.id)]); wiped++; } }
  const out = JSON.stringify(f.doc); if (out.length > TEXTS.pops) return fail(413, 'too large');
  await db.prepare("INSERT INTO settings (k, v) VALUES ('pops', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(out).run();
  return json({ ok: true, wiped }); }
async function popGet(db, env, req, url) { if (await tooMany(db, env, req, 'pop', 40, 10 * 60e3)) return fail(429, 'too many');
  const p = await popFind(db, env, url.searchParams.get('k') || '', url.searchParams.get('p') || ''); if (!p) return fail(404, 'closed');
  const pub = {}; ['id', 'name', 'to', 'logos', 'donate', 'tips', 'animals', 'home', 'card', 'free', 'promo', 'pimg'].forEach(f => { if (p[f] !== undefined) pub[f] = p[f]; });
  pub.keep = p.private === false;
  const r = json({ ok: true, pop: pub }); if (typeof p.key === 'string' && /^[a-z0-9]{6,40}$/.test(p.key)) r.headers.append('set-cookie', 'pop=' + p.key + '; Path=/api; Max-Age=259200; HttpOnly; Secure; SameSite=Lax'); return r; }
/* a pass looked up: today's, at the island named (the one the phone is at, or the one it was told), else at any island; its slot says where it
   was given out. Each island makes its passes from its own key, most of them with no internet, so two islands can make the same code on a day
   and neither can know it. Named, the island decides. Not named, a code more than one island made is no one island's: it comes back as
   { amb: [those islands] } and is used nowhere until the island is named. A site slot not yet handed out is no pass anyone holds, so where
   another island's slot also matches, that one is left out first */
const ISLE = /^[a-z0-9-]{1,40}$/, isleHint = v => (typeof v === 'string' && ISLE.test(v) ? v : '');
async function passFind(db, env, code, only) { const c = passNorm(code), day = melDay(); if (!PASS.test(c)) return null;
  const { results } = await (only ? db.prepare('SELECT id, name, number FROM printers WHERE id = ?').bind(only) : db.prepare("SELECT id, name, number FROM printers WHERE token IS NOT NULL OR id = 'novelglobal'")).all();
  let hit = [];
  for (const p of results) {
    if (c.length === 3) { const n = (await pass3Day(env, p.id, day)).get(c); if (n != null) hit.push({ p, day, code: c, slot: n }); }
    else if (await passMac(env, p.id, day, c.slice(0, 3)) === c.slice(3)) hit.push({ p, day, code: c.slice(0, 3) + '-' + c.slice(3) }); }
  if (hit.length > 1 && c.length === 3) { await passNTable(db); const [a0, a1] = PASS_SLOTS.site, out = [];
    for (const h of hit) { if (h.slot < a0 || h.slot >= a1) { out.push(h); continue; } const r = await db.prepare('SELECT n FROM passn WHERE island = ? AND day = ?').bind(h.p.id, day).first(); if (h.slot < a0 + ((r && r.n) || 0)) out.push(h); }
    if (out.length) hit = out; }
  return hit.length > 1 ? { amb: hit.map(h => h.p), day, code: hit[0].code } : hit[0] || null; }
/* told back when a code is more than one island's today: which they are, so the phone can ask where it is */
const passWhich = f => json({ error: 'which island', islands: f.amb.map(p => ({ id: p.id, name: p.name || p.id, number: p.number || null })) }, 409);
async function passUse(db, code, day, island) { await passTable(db); const r = await db.prepare('INSERT OR IGNORE INTO passes (code, day, island, used) VALUES (?, ?, ?, ?)').bind(island + ':' + code, day, island, now()).run(); return !!(r.meta && r.meta.changes); }
/* a pass asked for from a phone: the printer's own text and QR, so the code is only ever on the paper; 5 to 10 minutes apart, 10 a day per island */
const asksReady = new WeakMap();
const askTable = db => { if (!asksReady.has(db)) asksReady.set(db, db.prepare('CREATE TABLE IF NOT EXISTS asks (island TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, next INTEGER NOT NULL, PRIMARY KEY (island, day))').run().catch(e => { asksReady.delete(db); throw e; })); return asksReady.get(db); };
function passSlip(name, mark, code, head) {
  const o = [], put = (...b) => o.push(...b), txt = s => put(...enc.encode(String(s).replace(/[^\x20-\x7E]/g, '')), 10), size = n => put(0x1D, 0x21, n);
  if (head) { o.push(...head); put(0x1B, 0x61, 1); } else { put(0x1B, 0x40, 0x1B, 0x61, 1); size(0x11); txt('PASS'); size(0); txt(String(name).toUpperCase().slice(0, 32)); txt('-'.repeat(32)); put(10); size(0x22); txt(mark.w); }
  put(10); size(0x33); txt(code); size(0); put(10);
  const d = enc.encode('https://novel.global/c#' + code.replace('-', '')), n = d.length + 3;
  put(0x1D, 0x28, 0x6B, 4, 0, 0x31, 0x41, 0x32, 0, 0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x43, 6, 0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x45, 0x31, 0x1D, 0x28, 0x6B, n & 0xFF, n >> 8, 0x31, 0x50, 0x30, ...d, 0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x51, 0x30);
  put(10); size(0x01); txt('novel.global/c'); size(0); put(0x1B, 0x64, 4, 0x1D, 0x56, 0x42, 0);
  let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.slice(i, i + 0x8000)); return btoa(s);
}
async function passAsk(db, env, req) {
  if (!codeKey(env)) return fail(503, 'passes');
  const b = await body(req, 512), id = String(b.ask || ''); if (!/^[a-z0-9-]{1,40}$/.test(id)) return fail(400, 'ask');
  const p = await db.prepare("SELECT id, name, seen, ways FROM printers WHERE id = ? AND (token IS NOT NULL OR id = 'novelglobal')").bind(id).first(); if (!p) return fail(404, 'no such island');
  { const pw = waysOf(p); if (pw && !pw.includes('print')) return fail(403, 'not here'); }
  await askTable(db); const t = now(), day = melDay(t), a = await db.prepare('SELECT n, next FROM asks WHERE island = ? AND day = ?').bind(id, day).first();
  if (a && a.n >= 10) return fail(429, 'today');
  if (a && t < a.next) return fail(429, 'just printed');
  if (await tooMany(db, env, req, 'passask', 4, 60 * 60e3)) return fail(429, 'too many');
  const { q } = await db.prepare(`SELECT count(*) AS q FROM jobs WHERE printer = ? AND ${inQueue()}`).bind(id).first(); if (q >= LIMIT.perPrinter) return fail(503, 'its queue is full');
  const m = await passMake(db, env, id, 1);
  await db.batch([db.prepare('INSERT INTO asks (island, day, n, next) VALUES (?, ?, 1, ?) ON CONFLICT(island, day) DO UPDATE SET n = n + 1, next = excluded.next').bind(id, day, t + Math.round((5 + Math.random() * 5) * 60e3)), db.prepare("INSERT INTO jobs (id, printer, code, escpos, status, created) VALUES (?, ?, 'DA-PASS', ?, 'queued', ?)").bind(rid(), id, passSlip(p.name || id, m.mark, m.passes[0]), t), db.prepare('UPDATE printers SET warm = ? WHERE id = ?').bind(t, id)]);
  return json({ ok: true, name: p.name || id, ready: !!p.seen && t - p.seen < 120e3 });
}
async function codeRead(db, env, req, raw) {
  if (await tooMany(db, env, req, 'code', 40, 10 * 60e3)) return fail(429, 'too many');
  const c = String(raw || '').toUpperCase().replace(/\s+/g, '').slice(0, 12), at = isleHint(new URL(req.url).searchParams.get('at'));
  /* six letters with no dash can be a pass that happens to begin like a wish or a play: looked for as one before it is refused */
  const six = PASS.test(passNorm(c)) && !!codeKey(env);
  if (/^DA-?[0-9A-HJKMNP-TV-Z]{4}$/.test(c)) { const code = 'DA-' + c.replace(/^DA-?/, ''); const r = await db.prepare("SELECT 1 FROM stories WHERE code = ? AND status = 'shown' AND gone IS NULL").bind(code).first();
    if (r) return json({ kind: 'wish', code, go: '/#n=' + code }); if (!six) return fail(404, 'not found'); }
  if (/^PL-?[A-Z2-9]{4}$/.test(c)) { const code = 'PL-' + c.replace(/^PL-?/, ''); const r = await db.prepare("SELECT 1 FROM stories WHERE kind = 'play' AND status = 'shown' AND gone IS NULL AND code = ?").bind(code).first();
    if (r || code === FIRST_PLAY.code) return json({ kind: 'play', code, go: '/play.html?c=' + code }); if (!six) return fail(404, 'not found'); }
  if (six) { const f = await passFind(db, env, c, at); if (!f) return fail(404, 'not found'); if (f.amb) return passWhich(f); await passTable(db);
    const u = await db.prepare('SELECT used FROM passes WHERE code = ? AND day = ?').bind(f.p.id + ':' + f.code, f.day).first();
    return json({ kind: 'pass', code: f.code, island: f.p.id, name: f.p.name || f.p.id, number: f.p.number || null, used: !!u, mark: await markOf(env, f.p.id, f.day) }); }
  if (/^[A-HJKMNP-TV-Z]{3}$/.test(c) && codeKey(env)) { const q = quarterOf();
    for (const id of await cartIds(env)) if (await cartCode(env, id, q) === c) return json({ kind: 'cart', code: c, id, go: '/x#' + id });
    return fail(404, 'not found'); }
  if (/^\d{3}$/.test(c)) return fail(404, 'type it on the island');
  return fail(404, 'not found');
}
async function api(req, env, url, ctx) {
  tally(url, req.method); settle(env, ctx);
  if (url.pathname === '/api/beat') return new Response(null, { status: 204, headers: TEXT_H });
  if (url.pathname === '/api/img' && req.method === 'GET') return imgThrough(url);
  if (url.pathname === '/api/snd' && req.method === 'GET') return sndThrough(url);
  if (url.pathname.startsWith('/api/inat/') && req.method === 'GET') return inatThrough(url);
  if (url.pathname === '/api/wx' && req.method === 'GET') return wxThrough(url);
  if (url.pathname === '/api/news' && req.method === 'GET') return newsThrough();
  if (url.pathname === '/api/book' && req.method === 'GET') return bookThrough(url, env, ctx);
  if (url.pathname === '/api/c' && req.method === 'GET') return cartFor(env, url);
  const db = dbOf(env); if (!db) return fail(503, 'no database');
  if (url.pathname === '/api/bookclub' && req.method === 'GET') return clubThrough(req, env, url, db, ctx);
  if (url.pathname === '/api/class' || url.pathname.startsWith('/api/class/')) return classApi(req, env, url, db, ctx);
  /* the course cards (/courses): their weeks, kept in admin (WORDS > COURSES), never in the code */
  if (url.pathname === '/api/courses' && req.method === 'GET') { await ready(db); const r = await db.prepare("SELECT v FROM settings WHERE k = 'courses'").first();
    return json({ courses: coursesOf(r ? jsonOf(r.v) : null) }); }
  /* a course card's face for the home: its name, its plate, week one's name and question, the twelve weeks as tabs */
  if (url.pathname === '/api/wild' && req.method === 'GET') { await ready(db); const r = await db.prepare("SELECT v FROM settings WHERE k = 'wild'").first();
    return json(wildOf(r ? jsonOf(r.v) : null)); }
  if (url.pathname.startsWith('/api/courses/card/') && req.method === 'GET') { const id = url.pathname.slice(18); if (!/^[a-z0-9-]{1,20}$/.test(id)) return fail(404, 'not found'); await ready(db);
    const r = await db.prepare("SELECT v FROM settings WHERE k = 'courses'").first(), c = coursesOf(r ? jsonOf(r.v) : null).find(x => x.id === id);
    return new Response(await courseFace(env, url, c || { id, name: FACE_NAME[id] || '', look: id === 'fai' ? 'fai' : 'sis', weeks: [] }), { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } }); }
  await ready(db); tidyUp(db, env, ctx);
  const p = url.pathname.replace(/^\/api\//, '').split('/').filter(Boolean).map(decodeURIComponent); const m = req.method;
  /* reading as a code: past this place's share of codes nobody has, it reads as anyone does */
  if (m === 'GET' && ['stories', 'photos', 'posters', 'plays'].includes(p[0])) { const w = url.searchParams.get('who') || ''; if (WHO.test(w) && !(await holdsHome(env, req, w))) {
    if (await guessShut(db, env, req, 'read')) url.searchParams.delete('who'); else if (!(await db.prepare('SELECT 1 FROM makers WHERE who = ?').bind(w).first())) await guessNote(db, env, req, 'read', w); } }
  if (p[0] === 'stories' && !p[1] && m === 'GET') return listStories(db, url);
  if (p[0] === 'stories' && !p[1] && m === 'POST') return send(db, env, req);
  if (p[0] === 'stories' && p[1] && m === 'GET') return CODE.test(p[1]) ? oneStory(db, p[1], url) : fail(400, 'code');
  if (p[0] === 'receipts' && p[1] && m === 'GET') return receipt(db, p[1]);
  if (p[0] === 'c' && p[1] && !p[2] && m === 'GET') return codeRead(db, env, req, p[1]);
  if (p[0] === 'c' && !p[1] && m === 'POST') return passAsk(db, env, req);
  if (p[0] === 'plays' && !p[1] && m === 'GET') return playList(db, url);
  if (p[0] === 'plays' && p[1] === 'mine' && !p[2] && m === 'GET') return playMine(db, url);
  if (p[0] === 'plays' && p[1] && p[2] === 'like' && m === 'POST') return playLike(db, env, req, p[1]);
  if (p[0] === 'plays' && p[1] && p[2] === 'edit' && m === 'POST') return playEdit(db, env, req, p[1]);
  if (p[0] === 'plays' && !p[1] && m === 'POST') return playSend(db, env, req);
  if (p[0] === 'maker' && !p[1] && m === 'POST') return makerPass(db, env, req);
  if (p[0] === 'stamp' && !p[1] && m === 'POST') return stampPost(db, env, req);
  if (p[0] === 'home' && !p[1] && m === 'POST') return homePost(db, env, req);
  if (p[0] === 'gift' && !p[1] && m === 'POST') return giftPost(db, env, req);
  if (p[0] === 'link' && !p[1] && m === 'POST') return linkSet(db, env, req);
  if (p[0] === 'plays' && p[1] && !p[2] && m === 'GET') return playOne(db, p[1]);
  if (p[0] === 'plays' && p[1] && p[2] === 'art' && m === 'GET') return playPic(db, p[1]);
  if (p[0] === 'talk' && !p[1] && m === 'GET') return talkList(db, env, req, url);
  if (p[0] === 'talk' && !p[1] && m === 'POST') return talkSay(db, env, req);
  if (p[0] === 'live' && !p[1] && m === 'POST') return live(db, env, req);
  if (p[0] === 'tapes' && !p[1] && m === 'POST') return tapeUp(db, env, req, url);
  if (p[0] === 'tapes' && p[1] && !p[2] && m === 'GET') return tapeGet(db, env, p[1]);
  if (p[0] === 'mine' && p[1] && !p[3] && (m === 'GET' && !p[2] || m === 'POST' && p[2])) return mine(db, env, req, p[1], p[2]);
  if (p[0] === 'photos' && p[1] && m === 'GET') return photo(db, env, p[1], false, url);
  if (p[0] === 'partners' && m === 'GET') return partners(db, req);
  if (p[0] === 'visit' && p[1] && m === 'GET') return visit(db, env, p[1]);
  /* the island browser: the open islands may be shown on any site (read only, nothing private in it) */
  if (p[0] === 'isles' && m === 'GET') { const r = await isles(db, req); r.headers.set('access-control-allow-origin', '*'); return r; }
  /* the joined slip's words, for a printer that has just joined a Wi-Fi: plain lines a receipt can print */
  if (p[0] === 'welcome' && m === 'GET') { let w = null; try { w = JSON.parse((await settingsOf(db)).welcome || 'null'); } catch (e) { w = null; } w = w && typeof w === 'object' ? w : WELCOME;
    const a = s => String(s == null ? '' : s).normalize('NFKD').replace(/[^\x20-\x7e]/g, '').slice(0, 42);
    return json({ on: w.on !== false, head: a(w.head || ''), url: /^https:\/\/[^\s]{1,200}$/.test(w.url || '') ? w.url : '', lines: (Array.isArray(w.lines) ? w.lines : []).slice(0, 40).map(a) }); }
  if (p[0] === 'osm' && !p[1] && m === 'GET') return osmThrough(db, env, req, url);
  if (p[0] === 'elev' && !p[1] && m === 'GET') return elevThrough(db, env, req, url);
  if (p[0] === 'terrain' && !p[1] && m === 'GET') return terrainThrough(db, env, req, url);
  if (p[0] === 'notes' && !p[1] && m === 'POST') return notePost(db, env, req);
  if (p[0] === 'notes.csv' && !p[1] && m === 'GET') return notesFeed(db, env, url);
  if (p[0] === 'keep' && p[1] && !p[3]) return keepApi(db, env, req, p[1], p[2]);
  if (p[0] === 'pinetum' && !p[2]) return pinetumApi(db, env, req, p[1]);
  if (p[0] === 'slips' && !p[1] && m === 'GET') return slipsGet(db);
  if (p[0] === 'slips' && !p[1] && m === 'POST') return slipsSend(db, env, req);
  if (p[0] === 'farm' && !p[1]) return farmApi(env, req);
  if (p[0] === 'places' && !p[1] && m === 'GET') return listPlaces(db);
  if (p[0] === 'places' && !p[1] && m === 'POST') return suggestPlace(db, env, req);
  if (p[0] === 'posts' && !p[1] && m === 'GET') return listPosts(db);
  if (p[0] === 'posts' && p[1] && p[2] === 'cover' && m === 'GET') return postCover(db, env, p[1], false);
  if (p[0] === 'posts' && p[1] && !p[2] && m === 'GET') return onePost(db, p[1], false);
  if (p[0] === 'settings' && m === 'GET') { const s = await settingsOf(db), noteK = s.notePub === '1' && s.note && s.noteKey ? s.noteKey : ''; HIDDEN_TEXTS.forEach(k => { delete s[k]; }); return json({ ...s, ...(noteK ? { noteK } : {}), cfsite: env.TURNSTILE_SITE || '', media: !!env.MEDIA, calm: levelOf() }); }
  /* a private page: words kept on the approval page, read only by their own link; never kept by a browser, never in a backup, never listed */
  if (p[0] === 'note' && !p[1] && m === 'GET') { if (await tooMany(db, env, req, 'note', 40, 10 * 60e3)) return fail(429, 'too many'); const st = await settingsOf(db), k = url.searchParams.get('k') || '';
    if (!st.noteKey || !st.note || k.length !== st.noteKey.length || !(await same(k, st.noteKey))) return fail(404, 'not found');
    return new Response(st.note, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive', 'x-content-type-options': 'nosniff' } }); }
  if (p[0] === 'pop' && !p[1] && m === 'GET') return popGet(db, env, req, url);
  if (p[0] === 'pop' && p[1] === 'desk' && !p[2] && m === 'GET') return deskGet(db, env, req, url);
  if (p[0] === 'pop' && p[1] === 'desk' && !p[2] && m === 'POST') return deskSet(db, env, req);
  if (p[0] === 'pop' && p[1] === 'desk' && p[2] === 'art' && p[3] && m === 'GET') return deskArt(db, env, req, url, p[3]);
  if (p[0] === 'example' && m === 'GET') return exampleBoard(db);
  if (p[0] === 'species' && !p[1] && m === 'POST') return learnKinds(db, env, req);
  if (p[0] === 'posters' && !p[1] && m === 'GET') return posters(db, url);
  if (p[0] === 'posters' && p[1] && !p[2] && m === 'GET') return posterArt(db, env, p[1], false, url);
  /* someone has set out towards a print: every printer asks quickly for the next few minutes (at most one write a minute from each copy) */
  if (p[0] === 'warm' && !p[1] && m === 'POST') { if (now() - USE.warmAt > 60e3) { USE.warmAt = now(); await db.prepare('UPDATE printers SET warm = ? WHERE token IS NOT NULL OR touch IS NOT NULL').bind(now()).run(); } return new Response(null, { status: 204, headers: TEXT_H }); }
  if (p[0] === 'film' && !p[1] && m === 'POST') return filmAsk(db, env, req);
  if (p[0] === 'film' && p[1] && !p[2] && m === 'GET') return filmPlay(db, env, req, p[1]);
  /* a receiver set up under an id its printer no longer goes by is known by its token */
  if ((p[0] === 'printers' || p[0] === 'touch') && p[1] && bearer(req) && !(await db.prepare('SELECT 1 FROM printers WHERE id = ?').bind(p[1]).first())) { const r = await db.prepare(`SELECT id FROM printers WHERE ${p[0] === 'touch' ? 'touch' : 'token'} = ?`).bind(await sha256(bearer(req))).first(); if (r) p[1] = r.id; }
  if (p[0] === 'printers' && p[1] && p[2] === 'next' && m === 'GET') return next(db, env, req, p[1]);
  if (p[0] === 'printers' && p[1] && p[2] === 'used' && !p[3] && m === 'POST') return usedOff(db, env, req, p[1]);
  if (p[0] === 'printers' && p[1] && p[2] === 'outbox' && !p[3] && m === 'POST') return outboxIn(db, req, p[1]);
  if (p[0] === 'printers' && p[1] && p[2] === 'jobs' && p[3] && m === 'POST') return report(db, req, p[1], p[3]);
  if (p[0] === 'pair' && !p[1] && m === 'POST') return pairAsk(db, env, req);
  if (p[0] === 'pair' && p[1] === 'poll' && !p[2] && m === 'POST') return pairPoll(db, env, req);
  if (p[0] === 'island' && !p[1] && (m === 'GET' || m === 'POST')) return keeper(db, env, req);
  if (p[0] === 'ghost' && !p[1] && m === 'POST') return ghostNew(db, env, req);
  if (p[0] === 'twin' && !p[1] && (m === 'GET' || m === 'POST')) return twin(db, env, req, url);
  if (p[0] === 'os' && !p[1] && m === 'GET') return osNow();
  if (p[0] === 'island' && p[1] === 'pics' && p[2] && !p[3] && (m === 'PUT' || m === 'DELETE')) return keeperPic(db, env, req, p[2]);
  if (p[0] === 'cards' && !p[1] && m === 'GET') return cardList(db);
  if (p[0] === 'cards' && p[1] && p[2] && !p[3] && m === 'GET') return cardPic(db, env, p[1], p[2], url);
  if (p[0] === 'touch' && p[1] && !p[2] && m === 'GET') return touchList(db, req, p[1], env);
  if (p[0] === 'touch' && p[1] && p[2] && m === 'POST') return touchAct(db, env, req, p[1], p[2]);
  /* LOCK on the approval page: the manual's cookie gone too */
  if (p[0] === 'manual' && p[1] === 'out' && !p[2] && m === 'POST') return new Response(null, { status: 204, headers: { ...TEXT_H, 'set-cookie': `${MAN.cookie}=; Path=/admin/manual; Max-Age=0; HttpOnly; SameSite=Strict` } });
  if (p[0] === 'admin') return admin(db, env, req, p.slice(1), ctx);
  return fail(404, 'not found');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') return new Response(`ok ${BUILD}${PREVIEW ? ' preview' : ''}`, { headers: TEXT_H });
    if (url.pathname.startsWith('/api/')) {
      /* the app's own pages only: a request from another site is refused */
      const origin = request.headers.get('origin'); if (origin && request.method !== 'GET' && origin !== url.origin) return fail(403, 'origin');
      try { return await api(request, env, url, ctx); } catch (e) { return fail(e.status || 500, e.status ? e.message : 'error'); }
    }
    /* the manual, read only from the approval page */
    if (url.pathname === '/admin/manual') return Response.redirect(url.origin + '/admin/manual/', 302);
    if (url.pathname.startsWith('/admin/manual/')) { try { return await manualFile(request, env, url); } catch (e) { return new Response('error', { status: 500, headers: TEXT_H }); } }
    /* a pop-up's link under an address that is no longer a page still opens the pop-up */
    /* an island copying the shelf checks every file by its sum, so a page goes to it exactly as built, in a type and under a word that nothing on the way adds to */
    if (/^island\//.test(request.headers.get('user-agent') || '') && url.pathname.endsWith('.html')) { const at = url.pathname === '/index.html' ? '/' : url.pathname.slice(0, -5), r = await env.ASSETS.fetch(new Request(url.origin + at));
      return r.ok ? new Response(r.body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store, no-transform', 'x-content-type-options': 'nosniff' } }) : r; }
    const res = await env.ASSETS.fetch(request);
    if (res.status === 404 && request.method === 'GET' && url.searchParams.get('k') && /^\/[a-z0-9-]{1,40}$/.test(url.pathname)) return Response.redirect(url.origin + '/popup' + url.search, 302);
    return res;
  },
};
