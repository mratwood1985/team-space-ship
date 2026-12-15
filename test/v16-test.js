// v16: performance (galaxy-map static cache + 20 fps animation, map-screen world at 30 fps, glow-sprite cache fixes, change-only galaxy
// payloads, render-resolution tiers) + display (uniform aspect at every window size, DPR-aware crisp canvases, round mission-card planets)
// + galaxy-map close view / whole-galaxy zoom.      node test/v16-test.js http://localhost:8091
const fs = require('fs'), path = require('path');
const D = require('../public/defs.js');
const { Room } = require('../server.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
(async () => {
  check(D.VERSION >= 16, 'defs VERSION ' + D.VERSION);
  // ---- server: the galaxy map is only sent when it changes ----
  { const r = new Room('T' + Math.random().toString(36).slice(2, 6), false); r.phase = 'map'; let n = 0; for (let i = 0; i < 40; i++) if (r.snapshot().gx) n++;
    check(r.gal && n >= 1 && n <= 2, `galaxy payload sent ${n}x in 40 unchanged map snapshots (v15 sent it every 4th)`);
    r.gal.nodes[0].heat = (r.gal.nodes[0].heat || 0) + 1; r.gal.log.push('test change'); let m = 0; for (let i = 0; i < 8; i++) if (r.snapshot().gx) m++; check(m === 1, 'a change to the map is sent at once'); }
  // ---- client source checks ----
  check(/RS_CAP = \[1\.5, 1\.25, 1, 0\.85\]/.test(gjs) && /cv\.style\.width = W \+ 'px'/.test(gjs) && /setTransform\(DPX, 0, 0, DPY/.test(gjs), 'main canvas: DPR-aware backing store, capped at 1.5, adaptive tiers, uniform scale');
  check(/if \(r !== \(r \| 0\)\) r = /.test(gjs) && /glowC\.size >= 700/.test(gjs), 'glow sprites: fractional radii bucketed, cache capped');
  check(/object-fit:cover/.test(html) && /function mcDraw/.test(gjs), 'mission-card art rendered at its real size (no stretching)');
  check(/function lift\(c, f\)/.test(gjs) && /const cc = core \? lift\(core, 0\.3\) : lift\(col, 0\.72\)/.test(gjs), 'bullets: brighter near-white core tinted with the bullet\'s own hue (cached glow head, no per-frame gradients)');
  try {
    const puppeteer = require('puppeteer-core'); const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1366, height: 768 });
    await p.goto(BASE + '/?room=V16T' + Math.floor(Math.random() * 9000)); await p.waitForSelector('#prefroles [data-r="0"]'); await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1500);
    await p.evaluate(() => TSS.send({ t: 'start' })); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 20000 }); await p.evaluate(() => TSS.send({ t: 'ready', v: 1 }));
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map' && TSS.v15.GAL.gx, { timeout: 20000 }); await sleep(1200);
    const geo = () => p.evaluate(() => { const c = document.getElementById('c'), cards = [...document.querySelectorAll('#mcards canvas')].map(k => [k.width / k.height, k.clientWidth / k.clientHeight]), g = document.getElementById('galaxy');
      return { b: c.width / c.height, css: c.clientWidth / c.clientHeight, bw: c.width, cw: c.clientWidth, cards, gal: g ? [g.width / g.height, g.clientWidth / g.clientHeight, g.width / g.clientWidth] : null }; });
    for (const [w, h, d] of [[1920, 1080, 1], [1366, 768, 1], [2560, 1440, 1], [700, 1200, 1], [1280, 800, 2]]) {
      await p.setViewport({ width: w, height: h, deviceScaleFactor: d }); await sleep(700); const G = await geo();
      const same = (a, b2) => Math.abs(a / b2 - 1) < 0.006;
      check(same(G.b, G.css) && same(G.cw, w) && G.cards.every(([a, b2]) => same(a, b2)) && G.gal && same(G.gal[0], G.gal[1]) && G.bw <= w * Math.min(d, 1.5) + 1 && G.bw >= w * Math.min(d, 1) - 1,
        `${w}x${h}@${d}: main canvas ${G.bw}px backing for ${G.cw} css px, aspect kept; ${G.cards.length} leftover cards + star map unstretched (galaxy ${G.gal && G.gal[2].toFixed(2)}x)`);
    }
    await p.setViewport({ width: 1366, height: 768 }); await sleep(800);
    // v17: the zoom levels are now the three maps (system / sector / galaxy); the votable gates must stay on screen and be clickable
    const v0 = await p.evaluate(() => { const g = TSS.v15.GAL.gx, s = TSS.snap; return { mode: TSS.v15.GV.mode, vis: s.opts.filter(o => o.node != null && o.node !== g.at && o.type !== 'fleet').map(o => TSS.v15.galPt(o.node)).every(q => q && q.vis) }; });
    check(v0.mode === 'sys' && v0.vis, 'star map opens on our own system with every votable jump gate on screen');
    await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('z'); await p.keyboard.press('z'); await sleep(500);
    const v1 = await p.evaluate(() => ({ mode: TSS.v15.GV.mode, all: TSS.v15.GV.hit.filter(h => h.k === 'sector').every(h => h.x > 0 && h.x < 1000 && h.y > 0 && h.y < 620) }));
    check(v1.mode === 'gal' && v1.all, 'Z zooms out to the WHOLE galaxy (every sector on screen)');
    await p.click('#galx'); await p.click('#galx'); await sleep(500); check(await p.evaluate(() => TSS.v15.GV.mode === 'sys'), 'the zoom-in button goes back down to the system');
    const tgt = await p.evaluate(() => { const g = TSS.v15.GAL.gx, o = TSS.snap.opts.find(o => o.type !== 'fleet' && o.node != null && o.node !== g.at); return o && [o.node, o.id]; });
    await p.evaluate(id => { const q = TSS.v15.galPt(id), c = document.getElementById('galaxy'); const ev = t => c.dispatchEvent(new MouseEvent(t, { clientX: q.x, clientY: q.y, bubbles: true })); ev('mousemove'); ev('click'); }, tgt[0]);
    await sleep(600); check(await p.evaluate(id => TSS.snap.my === id || TSS.snap.ph !== 'map', tgt[1]), 'clicking a jump gate votes for it (hit-test in display units)');
    check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : '')); await b.close();
  } catch (e) { check(false, 'live client: ' + e.message); }
  console.log(ok ? 'ALL V16 TESTS PASSED' : 'SOME V16 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
