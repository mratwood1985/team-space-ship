// v15 screenshots: galaxy map, shot colour families, planet cannon, the "Do we go?" wormhole and galaxy II. Optional FPS (Fleet Assault).
//   node test/shot-v15.js http://localhost:8091/ /workspace/spaceship-game/screens [fps]
const puppeteer = require('puppeteer-core');
const URL = process.argv[2] || 'http://localhost:8091/', OUT = process.argv[3] || '/workspace/spaceship-game/screens', FPS_ONLY = process.argv[4] === 'fps';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o), send = o => p.evaluate(o => TSS.send(o), o);
  const closeOv = async (keepMap) => p.evaluate(km => { ['menu', 'card', 'comm', 'dlg', 'intro', 'suicide'].forEach(id => { const e = document.getElementById(id); if (e) { e.classList.add('hide'); if (id === 'suicide') e.style.display = 'none'; } }); const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; const bn = document.getElementById('banner'); if (bn) bn.innerHTML = ''; }, keepMap);
  const shot = async (n, clip) => { await closeOv(); await p.screenshot({ path: `${OUT}/v15-${n}.png` }); console.log('shot', n); };
  const fps = async () => { const f = []; for (let i = 0; i < 6; i++) { await sleep(1000); f.push(await p.evaluate(() => TSS.fps)); } return f.slice(1); };
  const mission = async (over, z, noClear) => { await dev({ op: 'mission', i: 0, over: Object.assign({ kind: 'side', mod: 'none', ch: 0, pre: 0, wormAt: -1, invAt: -1 }, over) }); await sleep(800); await closeOv(); if (!noClear) await dev({ op: 'clear' }); await dev({ op: 'ship', v: { inv: 999, x: 0, y: 0, vx: 0, vy: 0, a: 0 } }); if (z) await p.evaluate(z => TSS.setZ(z), z); await sleep(300); };
  await p.goto(URL + '?room=V15S' + Math.floor(Math.random() * 9000), { waitUntil: 'load' });
  await p.waitForSelector('#prefroles [data-r="0"]', { timeout: 8000 });
  await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1600);
  await send({ t: 'start' }); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 20000 }); await sleep(400); await p.keyboard.press('Escape'); await send({ t: 'ready', v: 1 }); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map', { timeout: 20000 }); await sleep(200); await closeOv();
  let fleet = null;
  if (!FPS_ONLY) {
    // 1. galaxy map mid-campaign: liberated worlds, infestations, threats, the secret base found
    await dev({ op: 'galwin', n: 4 }); await dev({ op: 'gal', bf: 1 }); await dev({ op: 'galinf', node: 9, race: 0 }); await dev({ op: 'galturn', n: 2 }); await sleep(900);
    await p.evaluate(() => { const c = document.getElementById('galaxy'); if (c) c.scrollIntoView(); }); await sleep(400); await shot('01-galaxy-map');
    // 2. shot colours: nose (yellow), right/starboard (red), left/port (orange), ion (light blue), enemy greens weak → strong
    await mission({ type: 'survival', level: 6 }, 0.62); await dev({ op: 'mset', v: { trickle: 1e9 } }); await dev({ op: 'ship', v: { inv: 999, hull: 90000, hm: 90000, x: 0, y: 0, a: -1.57 } });
    // enemies of rising power around the ship: weak shots are dull olive, the strongest are blinding neon green
    const lv = [1, 4, 9, 16, 24, 32]; for (let i = 0; i < 6; i++) await dev({ op: 'spawn', type: [1, 2, 4, 7, 8, 11][i], a: -0.3 + i * 0.55, d: 400, L: lv[i], hpx: 40 });
    await dev({ op: 'spawn', type: 12, a: 2.9, d: 420, L: 8, hpx: 40 }); await dev({ op: 'spawn', type: 12, a: 3.6, d: 420, L: 20, hpx: 40 });
    await send({ t: 'i', ax: 0, ay: -600, f: 1, thr: 0, idle: 0 }); await sleep(2600);
    await p.evaluate(() => { const B = TSS.bolts, K = [[2, -470, -330], [7, -470, -300], [1, -250, -330], [5, -250, -300], [3, -30, -330], [8, -30, -300], [6, 190, -315]];
      let id = 9e8; for (let r = 0; r < 2; r++) for (const [k, x, y] of K) B.set(id++, { x: x + r * 40, y: y + r * 60 - 120, vx: 30, vy: 0, kind: k, life: 1.2 }); });
    await sleep(120); await shot('02-shot-colours');
    // close-up: static enemy shots, power 0.3 (dull olive) → 12 (blinding neon), plus missiles and an enemy ion bolt; player cannons above
    await p.evaluate(() => { const c = TSS.cur || { x: 0, y: 0 }, x0 = c.x - 330, y0 = c.y + 90, P = [0.3, 0.6, 1.2, 2.2, 4, 7, 12], R = [];
      P.forEach((pw, i) => { R.push([8e8 + i, x0 + i * 95, y0, 0, 0, 0, 0, 0, pw]); R.push([8e8 + 50 + i, x0 + i * 95, y0 + 60, 0, 0, 1, 0, 0, pw]); R.push([8e8 + 100 + i, x0 + i * 95, y0 + 120, 0, 1, 0, 0, 0, pw]); });
      R.push([8e8 + 200, x0 + 720, y0 + 60, 0, 3, 0, 0, 0, 3]); TSS.v15.demo(R); TSS.setZ(1.1);
      const B = TSS.bolts, K = [[2, -330, -160], [7, -330, -120], [1, -110, -160], [5, -110, -120], [3, 110, -160], [8, 110, -120], [6, 330, -140]]; let id = 9.5e8; for (const [k, x, y] of K) B.set(id++, { x: c.x + x, y: c.y + y, vx: 1, vy: 0, kind: k, life: 2 }); });
    await sleep(150); await shot('02b-shot-colour-chart'); await p.evaluate(() => TSS.v15.demo([]));
    // 3. the planet cannon (Final Stand) with allied fleets
    await dev({ op: 'gal', arc: 'cannon', armed: 1 }); await sleep(300);
    await mission({ type: 'cannon', level: 14, diff: 3, kind: 'main' }, 0.24, true); await dev({ op: 'ship', v: { inv: 999, hull: 90000, hm: 90000 } }); await sleep(6200); await shot('03-planet-cannon-final-stand');
    // 4. peace → the giant wormhole "Do we go?" prompt
    await dev({ op: 'clear' }); await dev({ op: 'gal', arc: 'peace', prompt: 'jump' }); await dev({ op: 'phase', ph: 'map' }); await sleep(1500);
    await p.evaluate(() => { const c = document.getElementById('galaxy'); if (c) c.scrollIntoView(); }); await sleep(300); await shot('04-do-we-go-wormhole');
    const oj = await p.evaluate(() => ((TSS.snap.opts || []).find(o => o.type === 'jump') || {}).id); console.log('jump option', oj, await p.evaluate(() => TSS.snap.ph)); if (oj) await send({ t: 'vote', id: oj }); await sleep(2500);
    await p.evaluate(() => { const c = document.getElementById('galaxy'); if (c) c.scrollIntoView(); }); await sleep(600); await shot('06-galaxy2-map');
    await mission({ type: 'finale2', level: 20, diff: 3, kind: 'main' }, 0.3, true); await dev({ op: 'ship', v: { inv: 999, hull: 90000, hm: 90000 } }); await send({ t: 'i', ax: 600, ay: 0, f: 1, thr: 0, idle: 0 }); await sleep(5000); await shot('07-galaxy2-empress');
  }
  // Fleet Assault FPS (with the v15 allied armada)
  await mission({ type: 'fleet', level: 16, diff: 3, suicide: 1 }, 0.4, true);
  await dev({ op: 'ship', v: { x: 0, y: -1200, a: -1.57, vx: 0, vy: 0, inv: 999, hull: 90000, hm: 90000 } }); await send({ t: 'i', ax: 0, ay: -600, f: 1, thr: 0, idle: 0 }); await sleep(2000);
  fleet = await fps(); if (!FPS_ONLY) await shot('05-fleet-assault');
  console.log('FPS fleet', fleet.map(f => f.toFixed(1)).join(' '), 'avg', (fleet.reduce((a, b) => a + b, 0) / fleet.length).toFixed(1));
  await b.close(); console.log('SHOTS OK');
})().catch(e => { console.error(e); process.exit(1); });
