#!/usr/bin/env node
/* Assemble the site in dist/: plain files, no bundler. `npm run build` */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const nm = path.join(root, 'node_modules'), out = path.join(root, 'dist'), src = path.join(root, 'src');
const read = p => fs.readFileSync(p, 'utf8');
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
/* the build: its commit, and its branch only when Cloudflare names it, so a local build looks like the live one */
const git = cmd => { try { return execSync(`git ${cmd}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const sha = (process.env.WORKERS_CI_COMMIT_SHA || git('rev-parse HEAD') || 'local').slice(0, 7);
const branch = (process.env.WORKERS_CI_BRANCH || '').replace(/[^\w./-]/g, '');
const preview = !!branch && branch !== 'main';
/* lighter over the wire: the app, its style, the QR code and the marks go out minified when esbuild is at hand (it comes with
   wrangler); the commented sources stay in src/. config.js and the other data files go out as written. DA_NOMIN=1 to read them */
let min = code => code;
try { const { transformSync } = await import('esbuild'); if (!process.env.DA_NOMIN) min = (code, loader) => transformSync(code, { loader, minify: true, legalComments: 'none' }).code; } catch { /* plain files */ }

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor/fonts'), { recursive: true });
fs.cpSync(path.join(root, 'repo-static'), out, { recursive: true });
/* the conifer list on its own address too (/pinetum), to keep on a phone's home screen and pass on as a link */
copy(path.join(out, 'conifers.html'), path.join(out, 'pinetum.html'));
copy(path.join(out, 'conifers.html'), path.join(out, 'pinetum-guide.html'));
copy(path.join(root, 'README.md'), path.join(out, 'README.md'));
copy(path.join(nm, 'maplibre-gl/dist/maplibre-gl.js'), path.join(out, 'vendor/maplibre-gl.js'));
copy(path.join(nm, 'maplibre-gl/dist/maplibre-gl.css'), path.join(out, 'vendor/maplibre-gl.css'));
fs.writeFileSync(path.join(out, 'vendor/qrcode.js'), '/* qrcode-generator 1.4.4, (c) 2009 Kazuhiko Arase, MIT licence: vendor/LICENSES.md */\n' + min(read(path.join(nm, 'qrcode-generator/qrcode.js')), 'js'));

/* type: Poppins (display, labels, text), IBM Plex Mono (numbers, coordinates, codes), VT323 for the teletype slip, and four faces for the press */
const fonts = [['Poppins', 200, 'normal', 'poppins'], ['Poppins', 400, 'normal', 'poppins'], ['Poppins', 400, 'italic', 'poppins'],
  ['Poppins', 600, 'normal', 'poppins'], ['Poppins', 700, 'normal', 'poppins'],
  ['IBM Plex Mono', 400, 'normal', 'ibm-plex-mono'], ['IBM Plex Mono', 500, 'normal', 'ibm-plex-mono'], ['IBM Plex Mono', 600, 'normal', 'ibm-plex-mono'],
  ['VT323', 400, 'normal', 'vt323'],
  /* for the press: a flourished serif, a blackletter as on a rider's arm, a spray can, and bubble letters */
  ['Playfair Display', 400, 'italic', 'playfair-display'], ['Playfair Display', 400, 'normal', 'playfair-display'], ['Playfair Display', 700, 'italic', 'playfair-display'],
  ['UnifrakturMaguntia', 400, 'normal', 'unifrakturmaguntia'], ['Sedgwick Ave Display', 400, 'normal', 'sedgwick-ave-display'], ['Rubik Bubbles', 400, 'normal', 'rubik-bubbles']];
const faces = [], files = [];
for (const [fam, w, st, pkg] of fonts) {
  const file = `${pkg}-latin-${w}-${st}.woff2`; files.push(`vendor/fonts/${file}`);
  copy(path.join(nm, `@fontsource/${pkg}/files/${file}`), path.join(out, 'vendor/fonts', file));
  faces.push(`@font-face{font-family:'${fam}';font-style:${st};font-weight:${w};font-display:swap;src:url(vendor/fonts/${file}) format('woff2')}`);
}
fs.writeFileSync(path.join(out, 'style.css'), '/* Type: Poppins, IBM Plex Mono, VT323, Playfair Display, UnifrakturMaguntia, Sedgwick Ave Display and Rubik Bubbles, SIL Open Font License, kept in vendor/fonts */\n' + faces.join('\n') + '\n\n' + min(read(path.join(src, 'app.css')), 'css'));
/* the app: every file in src/app, in name order, as one script */
fs.writeFileSync(path.join(out, 'app.js'), min(fs.readdirSync(path.join(src, 'app')).filter(f => f.endsWith('.js')).sort().map(f => read(path.join(src, 'app', f))).join('\n'), 'js'));
for (const name of ['config.js', 'at.js', 'places.js', 'examples.js', 'field.js', 'briefs.js', 'field.html']) copy(path.join(src, name), path.join(out, name));
fs.writeFileSync(path.join(out, 'marks.js'), min(read(path.join(src, 'marks.js')), 'js'));
/* the guide reads the same marks and words as the app, in the same type */
fs.writeFileSync(path.join(out, 'guide.html'), read(path.join(src, 'guide.html')).replace('/*FONTS*/', faces.join('\n')));
fs.writeFileSync(path.join(out, 'blog.html'), read(path.join(src, 'blog.html')).replace('/*FONTS*/', faces.join('\n')));
fs.writeFileSync(path.join(out, 'portfolio.html'), '<!doctype html><meta charset="utf-8"><script>location.replace("blog.html" + location.search + location.hash)</script>');
fs.appendFileSync(path.join(out, 'vendor/LICENSES.md'), '\n## Fonts, `fonts/`\n\nPoppins (Indian Type Foundry, Jonny Pinhorn), IBM Plex Mono (IBM, Mike Abbink, Bold Monday), VT323 (Peter Hull), Playfair Display (Claus Eggers Sorensen), UnifrakturMaguntia (j. "mach" wust), Sedgwick Ave Display (Kevin Burke, Pedro Vergani) and Rubik Bubbles (NaN, Luke Prowse), each under the SIL Open Font License 1.1: https://openfontlicense.org\n');
const sw = read(path.join(out, 'sw.js')).replace("'vendor/qrcode.js', ", "'vendor/qrcode.js', " + files.map(f => `'${f}'`).join(', ') + ', ');
fs.writeFileSync(path.join(out, 'sw.js'), sw);
/* a preview is never indexed by search engines */
if (preview) fs.appendFileSync(path.join(out, '_headers'), '\n/*\n  X-Robots-Tag: noindex, nofollow\n');
/* the Worker learns which build it is, so a preview keeps to its own database, and the partner places that print,
   from the same settings the app reads. Written here, never by hand, never committed */
const win = {}; vm.runInNewContext(read(path.join(src, 'config.js')) + '\n' + read(path.join(src, 'places.js')), { window: win });
const partners = (win.DA_PARTNERS || []).map(p => { const pl = (win.DA_PLACES || []).find(x => x.partner === p.id) || {}; return { id: p.id, n: pl.n || p.id, sub: pl.sub || '', paper: String(p.paper || 58), printer: !!p.printer }; });
if (win.DA_MASTER) partners.unshift({ id: win.DA_MASTER.id, n: win.DA_MASTER.n, sub: '', paper: String(win.DA_MASTER.paper || 80), printer: true });
/* the parts a ghost's bench joins, as data in spec/parts: to the twin as parts.js, their ids to the worker */
const partsDir = path.join(root, '..', 'spec', 'parts'), PARTS = fs.existsSync(partsDir) ? fs.readdirSync(partsDir).filter(f => f.endsWith('.json')).sort().map(f => { const { $schema, part, ...p } = JSON.parse(read(path.join(partsDir, f))); return p; }) : [];
/* in the order a builder meets them: the kinds as they are joined, the tested first, 80 mm before 58 */
const KINDS = ['printer', 'pi', 'sd', 'power', 'solar', 'battery', 'charger', 'converter', 'radio', 'screen', 'cable']; PARTS.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (b.tested ? 1 : 0) - (a.tested ? 1 : 0) || (b.paper || 0) - (a.paper || 0) || a.id.localeCompare(b.id, 'en', { numeric: true }));
fs.writeFileSync(path.join(out, 'parts.js'), '/* the parts, from spec/parts (MIT) */\nwindow.PARTS = ' + JSON.stringify(PARTS) + ';\n');
fs.writeFileSync(path.join(src, 'worker', 'stamp.js'), `/* written by build.mjs: never edited by hand, never committed */\nexport const BUILD = ${JSON.stringify(sha)};\nexport const PREVIEW = ${preview};\nexport const PARTNERS = ${JSON.stringify(partners)};\nexport const PART_IDS = ${JSON.stringify(PARTS.map(p => p.id))};\nexport const PART_KIND = ${JSON.stringify(Object.fromEntries(PARTS.map(p => [p.id, p.kind])))};\n`);
/* the studio: the whole radio, W.I.S.H. and PRINT, as it was built through the pilot, at /studio */
const body = read(path.join(src, 'body.html'));
fs.writeFileSync(path.join(out, 'studio.html'), `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>novel.global</title>
<meta name="description" content="novel.global: research and development for direct action. Listen to the lives around you, make a W.I.S.H., print it.">
<meta name="theme-color" content="#06090B">
<meta name="da-build" content="${sha}${preview ? ` ${branch}` : ''}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="icon" href="tex.svg" type="image/svg+xml">
<link rel="icon" href="tex-192.png" sizes="192x192">
<link rel="apple-touch-icon" href="tex-192.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preload" href="vendor/fonts/poppins-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="vendor/fonts/poppins-latin-200-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="vendor/fonts/ibm-plex-mono-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="vendor/maplibre-gl.css">
<link rel="stylesheet" href="style.css">
<script>
/* the old studio is only an engine inside the cards: opened on its own it goes home, a printed receipt or a radio song with it */
(function () { var h = location.hostname, dev = h === 'localhost' || h === '127.0.0.1' || h.slice(-5) === '.test', framed = false; try { framed = window.parent !== window && window.parent.location.origin === location.origin; } catch (e) { framed = false; }
  if (!dev && !framed) location.replace('/' + (/^#(x|mix)=/i.test(location.hash) ? location.hash : '')); })();
/* the studio is the devices site, the one for class: its devices on unless turned off in Settings; a link from the base still skips the first visit */
try { var dp = JSON.parse(localStorage.getItem('da.prefs') || '{}'); if (localStorage.getItem('da.devices.v2') === '0') document.documentElement.classList.add('plain');
  if ((function (h) { return h === 'localhost' || h === '127.0.0.1' || h.slice(-5) === '.test'; })(location.hostname) && /[?&]from=base/.test(location.search)) { window.__fromBase = true; if ((dp.journey || 0) < 4) { dp.journey = 4; localStorage.setItem('da.prefs', JSON.stringify(dp)); } history.replaceState(null, '', location.pathname + location.hash); } } catch (e) { document.documentElement.classList.add('plain'); }
</script>
</head>
<body>
${body}
<script src="config.js"></script>
<script src="at.js"></script>
<script src="home-back.js" defer data-top="40"></script>
<script src="places.js"></script>
<script src="examples.js"></script>
<script src="field.js"></script>
<script src="briefs.js"></script>
<script src="marks.js"></script>
<script src="vendor/maplibre-gl.js"></script>
<script src="vendor/qrcode.js"></script>
<script src="spot.js"></script>
<script src="away.js"></script>
<script src="app.js"></script>
</body>
</html>
`);
/* the base, at /: what was noticed, a photograph and a sentence, its key facts and a few connections, printed. No map library, no
   webfonts, no data until asked for: the field list, the outlook and the case studies come as one pack, base-db.json */
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] != null && o[k] !== '').map(k => [k, o[k]]));
const lib = {}; vm.runInNewContext(read(path.join(src, 'field.js')) + '\n' + read(path.join(src, 'briefs.js')), { window: lib });
const O = win.DA_OUTLOOK || {};
fs.writeFileSync(path.join(out, 'base-db.json'), JSON.stringify({
  v: sha,
  field: (lib.DA_FIELD || []).map(f => pick(f, ['id', 'cn', 'n', 'g', 'st', 'where', 'act', 'brd', 'heat', 'water', 'event', 'aware', 'harm', 'help', 'call', 'note'])),
  briefs: (lib.DA_BRIEFS || []).map(b => pick(b, ['id', 'th', 't', 'after', 'city', 'yr', 'fact', 'url', 'g', 'm', 'dz', 'i'])),
  outlook: pick(O, ['start', 'h', 'say', 'windows', 'nino', 'tmax', 'hot']),
  links: win.DA_LINKS || [],
  /* where a noticing is: the named places and waters near it, and the suburb's canopy */
  places: (win.DA_PLACES || []).map(p => [p.n, +(+p.lat).toFixed(5), +(+p.lng).toFixed(5)]),
  waters: ((win.DA_WATERS || {}).points || []).map(w => [w[0], w[1], w[2]]),
  canopy: Object.fromEntries(Object.entries(win.DA_CANOPY || {}).filter(([k, v]) => v && v.pc).map(([k, v]) => [k, v.pc])),
}));
const BASE = { imagery: win.DA_CONFIG.IMAGERY.url, maxzoom: win.DA_CONFIG.IMAGERY.maxzoom, credit: win.DA_CONFIG.IMAGERY.attribution, centre: [win.DA_CONFIG.SCAN.lat, win.DA_CONFIG.SCAN.lng], bbox: win.DA_CONFIG.BBOX,
  portal: win.DA_CONFIG.PORTAL_URL, inat: win.DA_CONFIG.INAT_API, master: win.DA_MASTER || null, printers: win.DA_PRINTERS || {}, contacts: win.DA_CONTACTS || [], words: win.DA_CONFIG.WORDS || {}, build: sha };
fs.writeFileSync(path.join(out, 'base.css'), min(read(path.join(src, 'base', 'base.css')), 'css'));
/* thermal-first printing and the styles, shared: put in front of the base and of the approval page */
const thermal = read(path.join(src, 'base', 'thermal.js'));
fs.writeFileSync(path.join(out, 'base.js'), min(thermal + '\n' + read(path.join(src, 'base', 'base.js')), 'js'));
fs.writeFileSync(path.join(out, 'admin.js'), thermal + '\n' + read(path.join(root, 'repo-static', 'admin.js')));
/* an island's experience played from its stack (x.html#<stack>), on the same dots */
fs.writeFileSync(path.join(out, 'x.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'x.js')), 'js'));
fs.writeFileSync(path.join(out, 'cart.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'cart.js')), 'js'));
fs.writeFileSync(path.join(out, 'art.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'art.js')), 'js'));
fs.writeFileSync(path.join(out, 'popup.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'popup.js')), 'js'));
fs.writeFileSync(path.join(out, 'desk.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'desk.js')), 'js'));
fs.writeFileSync(path.join(out, 'paper.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'paper.js')), 'js'));
fs.writeFileSync(path.join(out, 'bookclub.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'bookclub.js')), 'js'));
/* the pinetum's and the farm's slips: one file, asked for by neither page until printing is on; in no list of what a phone or an island keeps */
fs.writeFileSync(path.join(out, 'slips.js'), min([thermal, ...['kit.js', 'pinetum.js', 'farm.js'].map(f => path.join(src, 'slips', f)).filter(p => fs.existsSync(p)).map(read)].join('\n'), 'js'));
fs.writeFileSync(path.join(out, 'wild.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'wild.js')), 'js'));
fs.writeFileSync(path.join(out, 'class.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'class.js')), 'js'));
fs.writeFileSync(path.join(out, 'courses.js'), min(thermal + '\n' + read(path.join(root, 'repo-static', 'courses.js')).replace('/*PLATE*/', read(path.join(root, 'src', 'worker', 'course-plate.js')).replace(/^export function /gm, 'function ')), 'js'));
fs.writeFileSync(path.join(out, 'aura.css'), min(read(path.join(src, 'base', 'aura.css')), 'css'));
fs.writeFileSync(path.join(out, 'aura.js'), min(read(path.join(src, 'base', 'aura.js')), 'js'));
fs.writeFileSync(path.join(out, 'home.css'), min(read(path.join(src, 'base', 'home.css')), 'css'));
fs.writeFileSync(path.join(out, 'home.js'), min([path.join(src, 'base', 'slips-home.js'), path.join(src, 'base', 'home.js')].filter(p => fs.existsSync(p)).map(read).join('\n'), 'js'));
fs.writeFileSync(path.join(out, 'index.html'), read(path.join(src, 'base', 'index.html')).replace('/*BASE*/', 'window.BASE = ' + JSON.stringify(BASE).replace(/</g, '\\u003c') + ';').replace('%BUILD%', sha + (preview ? ` ${branch}` : '')));
/* every page asks before a link leaves novel.global (leave.js) */
for (const f of fs.readdirSync(out).filter(f => f.endsWith('.html') && !/^(play-box|island|t|portfolio)\.html$/.test(f))) { const h = read(path.join(out, f)); if (!h.includes('leave.js') && /<\/head>/i.test(h)) fs.writeFileSync(path.join(out, f), h.replace(/<\/head>/i, '<script src="/leave.js" defer></script></head>')); }
/* the security policy for every page (stage 4). Scripts only from novel.global, and the few small ones written into the pages, each
   allowed by its fingerprint (taken as a browser reads it, every line ending a plain newline); data from novel.global (which asks iNaturalist and OpenStreetMap for everyone, the browser going round to them only when it cannot) and the open
   sources still asked directly: the weather, the city's sensors and fountains, the map's imagery and height. Photographs and
   sounds shown from iNaturalist as they are. Nothing frames the site but itself, but for a card (/play). A source added to the config goes here too */
const inline = fs.readdirSync(out).filter(f => f.endsWith('.html')).flatMap(f => [...read(path.join(out, f)).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1].replace(/\r\n?/g, '\n')).digest('base64')}'`));
const DATA = ['https://api.inaturalist.org', 'https://overpass-api.de', 'https://overpass.kumi.systems', 'https://api.open-meteo.com', 'https://ensemble-api.open-meteo.com', 'https://data.melbourne.vic.gov.au', 'https://server.arcgisonline.com', 'https://s3.amazonaws.com', 'https://nz-imagery.s3-ap-southeast-2.amazonaws.com', 'https://en.wikipedia.org', 'https://upload.wikimedia.org', 'https://services.arcgis.com'];
const INAT_MEDIA = ['https://inaturalist-open-data.s3.amazonaws.com', 'https://static.inaturalist.org'];
const HUMAN = 'https://challenges.cloudflare.com';   // Cloudflare Turnstile, the bot check, once the site has a key
/* those that only ever answer with rows are left out of img-src. A line over 2,000 characters is refused by the host, so the build stops first */
const CSP = [`default-src 'self'`, `script-src 'self' ${HUMAN} ${[...new Set(inline)].join(' ')}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob: ${[...DATA.filter(h => !/overpass|open-meteo|services\.arcgis/.test(h)), ...INAT_MEDIA].join(' ')}`,
  `media-src 'self' data: blob: ${INAT_MEDIA.join(' ')}`, `connect-src 'self' data: blob: ${HUMAN} ${[...DATA, ...INAT_MEDIA].join(' ')}`, `font-src 'self' data:`, `worker-src 'self' blob:`, `frame-src 'self' ${HUMAN}`,
  `frame-ancestors 'self'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`].join('; ');
const TWIN_CSP = `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`;
fs.appendFileSync(path.join(out, '_headers'), `
# every page: the security policy, written by build.mjs
/*
  Content-Security-Policy: ${CSP}

# a card may run inside any site (browser.js, Archipelagos.card): the same policy, framed from anywhere; every other page stays unframed
/play
  ! Content-Security-Policy
  ! X-Frame-Options
  Content-Security-Policy: ${CSP.replace("frame-ancestors 'self'", 'frame-ancestors *')}
/play.html
  ! Content-Security-Policy
  ! X-Frame-Options
  Content-Security-Policy: ${CSP.replace("frame-ancestors 'self'", 'frame-ancestors *')}

# a play's sandbox: its own page, run with no origin and no network, so what someone made can run and reach nothing
/play-box.html
  ! Content-Security-Policy
/play-box
  ! Content-Security-Policy

# the twin: the one page that holds a Wi-Fi password and reaches a printer or radio beside the screen; its scripts and data from here alone
/twin
  ! Content-Security-Policy
  Content-Security-Policy: ${TWIN_CSP}
/twin.html
  ! Content-Security-Policy
  Content-Security-Policy: ${TWIN_CSP}
`);
for (const l of read(path.join(out, '_headers')).split('\n')) if (l.length > 2000) throw new Error('_headers: a line of ' + l.length + ' characters (the host takes 2,000): ' + l.slice(0, 60));
/* the shelf: what an island copies while it is online, to keep its carts working on its own Wi-Fi with none.
   Every file with its sha-256, and the feeds each cart asks for (the island keeps a snapshot of each). kit/island/shelf.go reads it */
{
  const FONTS = ['ibm-plex-mono-latin-500-normal', 'ibm-plex-mono-latin-600-normal', 'poppins-latin-400-normal', 'poppins-latin-600-normal', 'poppins-latin-700-normal', 'vt323-latin-400-normal'].map(f => `vendor/fonts/${f}.woff2`);
  const OFFLINE = { week: 1, news: 1, events: 1, book: 1, tarot: 1, cards: 1, species: 1, tape: 1 };
  const carts = JSON.parse(read(path.join(out, 'stacks', 'index.json'))).map(c => ({ ...c, s: JSON.parse(read(path.join(out, 'stacks', c.id + '.json'))) })).filter(c => OFFLINE[c.s.kind]);
  /* the book club's hundred a genre, kept on every island (the genres as in bookclub.js and the worker's CLUB) */
  const feeds = new Set(['/api/settings', '/api/courses', '/api/courses/card/sis', '/api/courses/card/fai', '/api/wild', ...['fiction', 'crime', 'sf', 'fantasy', 'romance', 'horror', 'historical', 'short', 'poetry', 'drama', 'essays', 'biography', 'history', 'philosophy', 'art', 'nature', 'food', 'travel', 'young', 'children', 'graphic'].map(g => `/api/bookclub?g=${g}`)]);
  for (const { s } of carts) {
    const w = s.where || [-37.77, 144.96];
    if (s.kind === 'week') feeds.add(`/api/wx?at=${w[0]},${w[1]}` + (s.sea ? `&sea=${s.sea[0]},${s.sea[1]}` : ''));
    if (s.kind === 'news') feeds.add('/api/news');
    /* the first three books, three pages each, kept on every island: a shelf that reads with no internet */
    if (s.kind === 'book') for (let b = 1; b <= 3; b++) for (let p = 1; p <= 3; p++) feeds.add(`/api/book?b=${b}&p=${p}` + (s.shelf ? `&s=${s.shelf}` : ''));
  }
  /* the paper works on an island's own Wi-Fi with none: it asks only for /api/settings, /api/partners and /api/stories, which the island answers */
  const files = ['paper.html', 'paper.js', 'bookclub.html', 'bookclub.js', 'courses.html', 'courses.js', 'wild.html', 'wild.js', 'wild-card.svg', 'noticings.html', 'noticings.js', 'conifers.html', 'conifers.js', 'tree-art.js', 'map-ui.css', 'pinetum-look.css', 'pinetum-history.html', 'vendor/lottie_light.min.js', 'pinetum-history/cone.json', 'pinetum-history/cone.webp', 'pinetum-history/1984.webp', 'pinetum-history/2026.webp', 'pinetum-photos.html', 'pinetum-land.js', 'pinetum-pages.js', 'pinetum-more/grow.webp', 'pinetum-more/kinds.webp', 'pinetum-more/photos.webp', 'pinetum-more/story.webp', 'pinetum-more/v-hills.webp', 'pinetum-more/v-land.webp', 'pinetum-more/v-photo.webp', 'pinetum-more/v-plan.webp', 'pinetum-more/walks.webp', 'pinetum-cone.svg', 'pinetum-192.png', 'vendor/newsreader.woff2', 'vendor/newsreader-italic.woff2', 'map-walks.js', 'map-face.js', 'pinetum-lidar.json', 'pinetum-ground.jpg', 'pinetum-art.webp', 'pinetum-bare.webp', 'pinetum-contours.png', 'pinetum-1994.json', 'pinetum-trees.json', 'pinetum-height.png', 'cards/noticings.svg', 'cards/conifers.svg', ...['cover', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'].map(n => `wild/${n}.webp`), 'vendor/fonts/ibm-plex-mono-latin-400-normal.woff2', 'vendor/fonts/playfair-display-latin-400-normal.woff2', 'vendor/fonts/playfair-display-latin-400-italic.woff2', 'vendor/fonts/playfair-display-latin-700-italic.woff2', 'iruk.svg', 'cart.html', 'cart.js', 'spot.js', 'away.js', 'leave.js', 'vendor/qrcode.js', ...FONTS, 'base-db.json', 'tapes/night-field.json', 'stacks/index.json', ...carts.map(c => `stacks/${c.id}.json`)]
    .map(f => { const b = fs.readFileSync(path.join(out, f)); return { p: f, h: crypto.createHash('sha256').update(b).digest('hex'), n: b.length }; });
  fs.writeFileSync(path.join(out, 'shelf.json'), JSON.stringify({ v: sha, files, feeds: [...feeds], carts: carts.map(c => ({ id: c.id, name: c.name })) }));
}
const listing = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? listing(path.join(dir, d.name), base) : [path.relative(base, path.join(dir, d.name))])).sort();
const all = listing(out);
console.log(`${all.length} files, ${Math.round(all.reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024)} KB in dist/, build ${sha}${preview ? `, PREVIEW ${branch}` : ''}`);
/* on Cloudflare, the worker's config also at the repo root */
if (process.env.WORKERS_CI && fs.existsSync(path.join(root, '..', 'engine'))) fs.writeFileSync(path.join(root, '..', 'wrangler.jsonc'), read(path.join(root, 'wrangler.jsonc')).replace('"node_modules/', '"web/node_modules/').replace('"src/worker/index.js"', '"web/src/worker/index.js"').replace('"./dist"', '"./web/dist"'));
