import { createRequire } from 'module'; import http from 'http'; import path from 'path';
const dir = process.argv[2], port = +process.argv[3], ctl = port + 1000;
const require = createRequire(path.join(dir, 'web/test/run.mjs')); const { createTestHarness } = await import(path.join(dir, 'web/node_modules/wrangler/wrangler-dist/cli.js')).catch(() => import('wrangler'));
const h = createTestHarness({ root: path.join(dir, 'web'), workers: [{ configPath: './wrangler.jsonc', secrets: { ADMIN_KEY: 'test-admin-key-not-a-real-one', PASS_KEY: 'pk-test', NO_NET: '1' } }] });
const O = (await h.listen()).url; let n = 0;
http.createServer((q, r) => { const hd = { ...q.headers, host: O.host }; if (hd.origin) hd.origin = O.origin; if (q.url.startsWith('/api/stories') && q.method === 'POST') hd['cf-connecting-ip'] = '10.9.' + ((++n) >> 8) + '.' + (n & 255);
  const p = http.request({ host: O.hostname, port: O.port, path: q.url, method: q.method, headers: hd }, s => { const o = { ...s.headers }; if (o.location) o.location = o.location.replace(O.origin, `http://localhost:${port}`); r.writeHead(s.statusCode, o); s.pipe(r); }); p.on('error', () => { try { r.destroy(); } catch (e) {} }); q.pipe(p); }).listen(port);
console.log('up', port, O.origin);
