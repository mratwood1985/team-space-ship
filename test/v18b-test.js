// v18b: system map planets/places stand still; clicking a planet body or its info box votes for the mission
const puppeteer = require('puppeteer-core');
const BASE = (process.argv[2] || 'http://localhost:8091').replace(/\/$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const open = async (dpr, vw) => {
      const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.setViewport({ width: vw || 1500, height: 950, deviceScaleFactor: dpr });
      const send = o => p.evaluate(o => TSS.send(o), o);
      await p.goto(BASE + '/?room=V18B' + Math.floor(Math.random() * 99999)); await p.waitForSelector('#prefroles [data-r="0"]'); await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1500);
      await send({ t: 'start' }); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 60000 }); await p.keyboard.press('Escape'); await send({ t: 'ready', v: 1 });
      await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map' && TSS.v15.GAL.gx, { timeout: 60000 }); await sleep(1500);
      await p.evaluate(() => { ['menu', 'card', 'comm', 'dlg', 'intro'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); });
        window.__v = []; const ws0 = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { try { const m = JSON.parse(d); if (m && m.t === 'vote') window.__v.push(m.id); } catch (e) { } return ws0.call(this, d); }; });
      p.errs = errs; return p;
    };
    const state = p => p.evaluate(() => { const V = TSS.v15; return { mode: V.GV.mode, hits: V.GV.hit.map(h => ({ k: h.k, key: h.key, id: h.id, op: h.op ? h.op.id : null, suicide: !!(h.op && h.op.suicide), x: h.x, y: h.y, r: h.r, box: h.box || null })), lay: V.GV.lay ? { pl: V.GV.lay.pl.map(q => [q.x, q.y, q.r]), pans: V.GV.lay.pans.map(q => q.rect) } : null }; });
    const sig = s => JSON.stringify(s.hits.map(h => [h.key, h.x.toFixed(2), h.y.toFixed(2)]));
    const scr = (p, x, y) => p.evaluate((x, y) => { const r = document.getElementById('galaxy').getBoundingClientRect(); return [r.left + x * r.width / 1000, r.top + y * r.height / 620, r.width / 1000]; }, x, y);
    const clickMap = async (p, x, y) => { const [sx, sy] = await scr(p, x, y); await p.mouse.move(sx, sy); await sleep(150); const hov = await p.evaluate(() => { const h = TSS.v15.GV.hov; return { key: h && h.key, cur: document.getElementById('galaxy').style.cursor }; }); await p.mouse.click(sx, sy); await sleep(450); hov.vote = await p.evaluate(() => window.__v.length ? window.__v[window.__v.length - 1] : null); return hov; };
    for (const [dpr, vw] of [[1, 1500], [1.5, 1500], [1, 1100]]) {
      const tag = `DPR ${dpr}, ${vw}px wide`;
      // ---- A: positions static, layout sane, planet/place click ----
      let p = await open(dpr, vw);
      const A = await state(p); await sleep(3000); const B = await state(p);
      check(A.mode === 'sys', `${tag}: map opens on the system view`);
      check(sig(A) === sig(B), `${tag}: planets, places, gates and info boxes do not move over 3 s`);
      const pl = A.lay.pl, pans = A.lay.pans; let bad = 0;
      for (let i = 0; i < pl.length; i++) { const [x, y, r] = pl[i]; if (x - r < 4 || x + r > 996 || y - r < 48 || y + r > 612) bad++;
        for (let j = i + 1; j < pl.length; j++) if (Math.hypot(x - pl[j][0], y - pl[j][1]) < r + pl[j][2] + 6) bad++;
        for (const q of pans) { const cx = Math.max(q[0], Math.min(x, q[0] + q[2])), cy = Math.max(q[1], Math.min(y, q[1] + q[3])); if (Math.hypot(x - cx, y - cy) < r + 2) bad++; } }
      for (let i = 0; i < pans.length; i++) for (let j = i + 1; j < pans.length; j++) { const a = pans[i], c = pans[j]; if (a[0] < c[0] + c[2] && c[0] < a[0] + a[2] && a[1] < c[1] + c[3] && c[1] < a[1] + a[3]) bad++; }
      check(A.lay && bad === 0, `${tag}: ${pl.length} planets are inside the map and clear of each other and of the ${pans.length} info boxes (${bad} problems)`);
      const locals = A.hits.filter(h => h.k === 'place' && h.op);
      check(locals.length >= 1, `${tag}: ${locals.length} local mission places on the system map`);
      const L0 = locals[0]; const hov = await clickMap(p, L0.x + Math.min(L0.r * 0.3, 6), L0.y - 2);
      check(hov.vote === L0.op, `${tag}: clicking the planet/place body votes for its mission (${hov.vote} vs ${L0.op}); hover key ${hov.key}, cursor ${hov.cur}`);
      check(hov.cur === 'pointer', `${tag}: hovering a mission place shows the pointer cursor`);
      check(p.errs.length === 0, `${tag}: no page errors ${p.errs.join(' | ')}`);
      await p.close();
      // ---- B: a click near (not exactly on) a place, within the generous radius ----
      p = await open(dpr, vw); const B0 = await state(p); const loc2 = B0.hits.filter(h => h.k === 'place' && h.op);
      if (loc2.length) { const o = loc2[loc2.length - 1], [, , u] = await scr(p, 0, 0); const hr = Math.max(o.r, 28 * u), off = hr * 0.82;   // inside the (generous) hit radius;   // inside the new hit radius, outside the old 26-unit one when possible
        // pick a direction that doesn't land on another target
        let done = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]]) { const x = o.x + dx * off, y = o.y + dy * off;
          const clash = B0.hits.some(h => h.op && h.op !== o.op && (h.box ? x >= h.box[0] && x <= h.box[0] + h.box[2] && y >= h.box[1] && y <= h.box[1] + h.box[3] : Math.hypot(h.x - x, h.y - y) < h.r + 4)); if (clash) continue;
          const hv = await clickMap(p, x, y); if (hv.vote !== o.op) continue;
          check(true, `${tag}: a click ${off.toFixed(0)} map units from a place centre (hit radius ${hr.toFixed(0)}) still selects it (${hv.vote} vs ${o.op})`); done = true; break; }
        if (!done) check(false, tag + ': a click near a mission place selects it (no direction worked)'); }
      await p.close();
      // ---- C: info box clicks (middle, then corner) ----
      for (const corner of [false, true]) {
        p = await open(dpr, vw); const C = await state(p); const panels = C.hits.filter(h => h.k === 'panel' && !h.suicide);
        if (!corner) check(panels.length >= 2 && panels.every(h => h.box), `${tag}: ${panels.length} mission info boxes with full-box hit areas`);
        const q = corner ? panels[panels.length - 1] : panels[0];
        if (q) { const hv = await clickMap(p, corner ? q.box[0] + 6 : q.x, corner ? q.box[1] + q.box[3] - 5 : q.y);
          check(hv.vote === q.op && hv.cur === 'pointer', `${tag}: clicking ${corner ? 'a corner of' : 'the middle of'} an info box votes for its mission (${hv.vote} vs ${q.op}), hover cursor ${hv.cur}`); }
        if (!corner) {   // zoom levels still work, and the system is static after coming back
          await p.evaluate(() => TSS.v15.galLevel('sec', true)); await sleep(500); const ms = await p.evaluate(() => TSS.v15.GV.mode);
          await p.evaluate(() => TSS.v15.galLevel('gal', true)); await sleep(700); const mg = await p.evaluate(() => TSS.v15.GV.mode);
          if (process.env.GALCLICK) { const gp = await p.evaluate(() => { const hs = TSS.v15.GV.hit.filter(q => q.k === 'sector'); const h = hs[0]; const r = document.getElementById('galaxy').getBoundingClientRect(); return h && [r.left + h.x * r.width / 1000, r.top + h.y * r.height / 620]; });
            if (gp) { await p.mouse.click(gp[0], gp[1]); await sleep(500); } }
          check(ms === 'sec' && mg === 'gal', `${tag}: zoom out to the sector and galaxy views still works (${ms}, ${mg})`);
          await p.evaluate(() => TSS.v15.galLevel('sys', true)); await sleep(600); const D = await state(p); await sleep(2000); const E = await state(p);
          check(D.mode === 'sys' && sig(D) === sig(E), `${tag}: back on the system view, places are still static`);
        }
        check(p.errs.length === 0, `${tag}: no page errors ${p.errs.join(' | ')}`);
        await p.close();
      }
    }
  } catch (e) { check(false, 'error: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' | ')); }
  await b.close(); console.log(ok ? 'V18B TESTS PASSED' : 'V18B TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
