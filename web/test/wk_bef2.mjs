export default async ({ open, log, sleep }) => { const V = { width: 402, height: 660 }; const F = [{ id: 'spot1', k: 'other', n: 'Coulter Pine Sign', note: '', by: 'zzzz', g: [[-39.878428, 175.965021]], pi: [''], ph: [], ob: [], at: Date.now() - 9e6, ed: Date.now() - 9e6 }];
  const init = `if (!localStorage.getItem('sd')) { localStorage.setItem('sd', '1'); localStorage.setItem('da.conifers.feat.v1', ${JSON.stringify(JSON.stringify(F))}); }`;
  const h = await open('iPhone 14 Pro', { vp: V, init }), { p, pic, txt } = h; await sleep(2500); await pic('f00-early'); await sleep(4500); await pic('f01-open');
  const c = async (q, w = 1500) => { await p.evaluate(q => { const e = document.querySelector(q); if (!e) throw Error('no ' + q); e.click(); }, q); await sleep(w); };
  await c('#me', 2000); await pic('f04-whole');
  const at = async (n, s) => { const g = await open('iPhone 14 Pro', { vp: V, init: init + `if (!sessionStorage.getItem('da.conifers.at')) sessionStorage.setItem('da.conifers.at', '${s}');` }); await sleep(6500); await g.pic(n); return g; };
  await at('f07-mid', '[-39.8782,175.9651,3]'); await at('f08-close', '[-39.87845,175.96525,8]'); const g = await at('f09-gateclose', '[-39.8804,175.9641,6]'); await g.p.evaluate(() => 0);
};
