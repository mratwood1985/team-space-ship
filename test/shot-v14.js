// v14 variety screenshots + FPS (busy fight, Fleet Assault). Works against v13 too for FPS comparison (shots need v14).
//   node test/shot-v14.js http://localhost:8091/ /workspace/spaceship-game/screens [fpsOnly]
const puppeteer = require('puppeteer-core');
const URL = process.argv[2] || 'http://localhost:8091/', OUT = process.argv[3] || '/workspace/spaceship-game/screens', FPS_ONLY = process.argv[4] === 'fps';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o), send = o => p.evaluate(o => TSS.send(o), o);
  const closeOv = async () => p.evaluate(() => { ['menu','card','comm','dlg','intro','suicide'].forEach(id => { const e = document.getElementById(id); if (e) { e.classList.add('hide'); if (id === 'suicide') e.style.display = 'none'; } }); const bn = document.getElementById('banner'); if (bn) { bn.innerHTML = ''; } const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
  const shot = async n => { await closeOv(); await p.screenshot({ path: `${OUT}/v14-${n}.png` }); console.log('shot', n); };
  const fps = async () => { const f = []; for (let i = 0; i < 6; i++) { await sleep(1000); f.push(await p.evaluate(() => TSS.fps)); } return f.slice(1); };
  const mission = async (over, z, noClear) => { await dev({ op: 'mission', i: 0, over: Object.assign({ kind: 'side', mod: 'none', ch: 0, pre: 0, wormAt: -1, invAt: -1 }, over) }); await sleep(800); await closeOv(); if (!noClear) await dev({ op: 'clear' }); await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 9000, hm: 9000 } }); await p.evaluate(z => TSS.setZ(z), z); };
  await p.goto(URL + '?room=V14S' + Math.floor(Math.random() * 9000), { waitUntil: 'load' });
  await p.waitForSelector('#prefroles [data-r="0"]', { timeout: 8000 });
  await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1600);
  await send({ t: 'start' }); await sleep(400); await p.keyboard.press('Escape'); await sleep(200); await closeOv();
  // busy fight
  await mission({ type: 'pirates', level: 10 }, 0.6); await dev({ op: 'setmk', mk: 3 });
  const types = [1, 2, 4, 7, 8, 11, 16]; for (let i = 0; i < 16; i++) await dev({ op: 'spawn', type: types[i % types.length], a: i * 0.4, d: 360 + (i % 4) * 70, L: 10 });
  await send({ t: 'i', ax: 600, ay: 0, f: 1, thr: 0.5, idle: 0 }); await sleep(1500);
  const fight = await fps(); if (!FPS_ONLY) await shot('03-fight-trails-shields');
  // Fleet Assault
  await mission({ type: 'fleet', level: 16, diff: 3, suicide: 1 }, 0.4, true);
  await dev({ op: 'ship', v: { x: 0, y: -1200, a: -1.57, vx: 0, vy: 0, inv: 999, hull: 90000, hm: 90000 } }); await send({ t: 'i', ax: 0, ay: -600, f: 1, thr: 0, idle: 0 }); await sleep(2000);
  const fleet = await fps(); if (!FPS_ONLY) await shot('04-fleet-assault');
  if (!FPS_ONLY) {
    // explosion variety: 12 consecutive explosions of the same size, each a different variant
    await mission({ type: 'pirates', level: 3 }, 0.42); await send({ t: 'i', ax: 600, ay: 0, f: 0, thr: 0, idle: 0 }); await sleep(600); await closeOv();
    await p.evaluate(() => { for (let i = 0; i < 12; i++) TSS.v14.vfxSample('explosion:2', -900 + (i % 4) * 600, -420 + Math.floor(i / 4) * 400); }); await sleep(260); await shot('01-explosion-variety');
    await p.evaluate(() => { for (let i = 0; i < 12; i++) TSS.v14.vfxSample('impact', -900 + (i % 4) * 600, -420 + Math.floor(i / 4) * 400); }); await sleep(330); await shot('02-impact-spark-variety');
    await p.evaluate(() => { const k = ['volatile_blast', 'kamikaze_blast', 'hyper_tear', 'shield_break', 'creature_bite', 'pickup', 'emp', 'extinguish', 'port_destroyed', 'swarm_kill', 'reflect', 'warp']; for (let i = 0; i < 12; i++) TSS.v14.vfxSample(k[i], -900 + (i % 4) * 600, -420 + Math.floor(i / 4) * 400); }); await sleep(140); await shot('05-effect-family-variety');
    await mission({ type: 'pirates', level: 7, ion: 1, sun: 1, ionT: 0.4, flT: 0.2 }, 0.5); await dev({ op: 'worm', dx: 520, dy: -60 }); await sleep(2200); await shot('06-wormhole-ion-flare');
  }
  console.log('FPS fight', fight.map(f => f.toFixed(1)).join(' '), 'avg', (fight.reduce((a, b) => a + b, 0) / fight.length).toFixed(1));
  console.log('FPS fleet', fleet.map(f => f.toFixed(1)).join(' '), 'avg', (fleet.reduce((a, b) => a + b, 0) / fleet.length).toFixed(1));
  await b.close(); console.log('SHOTS OK');
})().catch(e => { console.error(e); process.exit(1); });
