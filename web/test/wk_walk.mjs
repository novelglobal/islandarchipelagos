import fs from 'node:fs';
export default async ({ open, log, sleep }) => { const W = JSON.parse(fs.readFileSync(new URL('./wk_walk.json', import.meta.url)));
  for (const [dev, vp] of [['iPhone 14 Pro', { width: 393, height: 660 }], ['iPhone SE', undefined]]) {
    const h = await open(dev, { vp, geo: { latitude: W[0][0], longitude: W[0][1], accuracy: W[0][2] } }), { p, pic, tap, txt } = h; await tap('#nav [data-n=near]'); await sleep(2500); const n = dev === 'iPhone SE' ? 'k' : 'j'; let lost = 0, bare = 0, lists = new Set(), slow = 0, changes = 0, last = '';
    for (let i = 0; i < W.length; i++) { const t = Date.now(); await h.c.setGeolocation({ latitude: W[i][0], longitude: W[i][1], accuracy: W[i][2] }); await sleep(1000);
      const q = await p.evaluate(() => { const c = document.getElementById('mc'), l = document.getElementById('lg'), b = l.hidden ? innerHeight - 74 : l.getBoundingClientRect().top; return { me: c.me, b, w: innerWidth, sm: (c.sm || []).length, s: document.getElementById('mp').dataset.s, names: [...document.querySelectorAll('.nrl b')].map(e => e.textContent).join('|'), t: document.getElementById('lgt').textContent }; });
      if (!q.me || q.me[0] < 10 || q.me[0] > q.w - 10 || q.me[1] < 10 || q.me[1] > q.b - 4) lost++; if (!q.sm) bare++; if (q.names !== last) changes++; last = q.names; lists.add(q.names);
      if (i === 30) { await tap('#lg .lgz'); await sleep(400); } if (i === 50) { await tap('#nav [data-n=near]'); await sleep(400); } if ([5, 20, 32, 38, 48, 60].includes(i)) await pic(n + String(i).padStart(2, '0')); }
    log('WALK', dev, JSON.stringify({ steps: W.length, lost, bare, changes, lists: lists.size })); log(await txt('#nrb')); await h.c.close(); } };
