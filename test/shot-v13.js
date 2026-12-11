// v13 feature screenshots + Fleet Assault FPS.
//   node test/shot-v13.js http://localhost:8091/ /workspace/spaceship-game/screens
const puppeteer = require('puppeteer-core');
const URL = process.argv[2] || 'http://localhost:8091/', OUT = process.argv[3] || '/workspace/spaceship-game/screens';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o);
  const send = o => p.evaluate(o => TSS.send(o), o);
  const closeOv = async () => p.evaluate(() => { ['menu','card','comm','dlg','intro'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); }); const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
  const shot = async (n, keep) => { if (!keep) await closeOv(); await p.screenshot({ path: `${OUT}/v13-${n}.png` }); console.log('shot', n); };
  const mission = async (over, z, noClear) => { await dev({ op: 'mission', i: 0, over: Object.assign({ kind: 'side', mod: 'none', ch: 0, pre: 0, wormAt: -1, invAt: -1 }, over) }); await sleep(800); await closeOv(); if (!noClear) await dev({ op: 'clear' }); await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 900, hm: 900 } }); await p.evaluate(z => TSS.setZ(z), z); };
  await p.goto(URL + '?room=V13S' + Math.floor(Math.random() * 9000), { waitUntil: 'load' });
  await p.waitForSelector('#prefroles [data-r="0"]', { timeout: 8000 });
  await p.evaluate(() => { try { localStorage.setItem('tss_mute','1'); localStorage.setItem('tss_music','0'); } catch(e){} });
  await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1600);
  await send({ t: 'start' }); await sleep(400); await p.keyboard.press('Escape'); await sleep(200); await closeOv();
  // 1 prism reflect
  await mission({ type: 'pirates', level: 9 }, 0.7);
  for (let i = 0; i < 3; i++) await dev({ op: 'v13spawn', type: i ? 24 : 25, a: -0.4 + i * 0.4, d: 380, L: 9, static: 1 });
  for (let i = 0; i < 3; i++) await dev({ op: 'v13spawn', type: 26 + i, a: 2 + i * 0.6, d: 420, L: 9 });
  await send({ t: 'i', ax: 600, ay: 0, f: 1, thr: 0, idle: 0 }); await sleep(1500); await shot('01-prism-reflect-kamikaze');
  // 2 megaship
  await mission({ type: 'pirates', level: 14 }, 0.32); await dev({ op: 'v13spawn', type: 31, a: -1.57, d: 900, L: 14, static: 1 }); await send({ t: 'i', ax: 0, ay: -600, f: 1, thr: 0, idle: 0 }); await sleep(1500); await shot('02-megaship');
  // 3 potato + creatures + bites
  await mission({ type: 'pirates', level: 7 }, 0.6);
  await dev({ op: 'v13spawn', type: 7, a: 0.3, d: 420, L: 7, static: 1, bites: 6 });
  await dev({ op: 'v13spawn', type: 32, a: 3.3, d: 160, L: 7, fac: 'neu' }); await dev({ op: 'bites', v: [[10,-14,9],[-18,8,11],[22,10,8],[-6,16,7]] });
  await dev({ op: 'invade' }); await sleep(2600); await shot('03-potato-creatures-bites');
  // 4 ion + sun
  await mission({ type: 'pirates', level: 7, ion: 1, sun: 1, ionT: 0.6, flT: 0.3 }, 0.55);
  for (let i = 0; i < 4; i++) await dev({ op: 'v13spawn', type: 2, a: i * 1.5, d: 420, L: 7 });
  await sleep(1800); await shot('04-ion-sun');
  await dev({ op: 'worm', dx: 380, dy: -120 }); await sleep(900); await shot('04b-wormhole');
  // 5 fleet warning
  await p.evaluate(() => TSS.v13Suicide('x')); await sleep(400); await shot('05-fleet-warning', true);
  await p.evaluate(() => { const d = document.getElementById('suicide'); if (d) d.style.display = 'none'; });
  // 6 fleet swarm + FPS
  await mission({ type: 'fleet', level: 16, diff: 3, suicide: 1 }, 0.4, true);
  await dev({ op: 'ship', v: { x: 0, y: -1200, a: -1.57, vx: 0, vy: 0, inv: 999, hull: 9000, hm: 9000 } });
  await send({ t: 'i', ax: 0, ay: -600, f: 1, thr: 0, idle: 0 });
  await sleep(2500); const fps = []; for (let i = 0; i < 5; i++) { await sleep(1000); fps.push(await p.evaluate(() => TSS.fps)); }
  await shot('06-fleet-swarm');
  console.log('FLEET FPS', fps.map(f => f.toFixed(1)).join(' '), 'qual', JSON.stringify(await p.evaluate(() => TSS.qual)));
  await b.close(); console.log('SHOTS OK');
})().catch(e => { console.error(e); process.exit(1); });
