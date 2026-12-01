// Comparison screenshots of the four bench scenes.
//   node test/shot-v12-scenes.js http://localhost:8091/ /workspace/spaceship-game/screens before
const puppeteer = require('puppeteer-core');
const URL = process.argv[2] || 'http://localhost:8091/';
const OUT = process.argv[3] || '/workspace/spaceship-game/screens';
const TAG = process.argv[4] || 'before';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o);
  const send = o => p.evaluate(o => TSS.send(o), o);
  const closeOv = async () => p.evaluate(() => { ['menu','card','comm','dlg','intro'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); }); const bn = document.getElementById('banner'); if (bn) { bn.style.opacity = 0; bn.innerHTML = ''; } const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; const w = document.getElementById('stuntxt'); if (w) w.style.opacity = 0; });
  const shot = async n => { await closeOv(); await p.screenshot({ path: `${OUT}/v12-${n}-${TAG}.png` }); console.log('shot', n, TAG); };
  await p.goto(URL + '?room=V12S' + Math.floor(Math.random()*9000), { waitUntil: 'load' });
  await p.waitForSelector('#prefroles [data-r="0"]', { timeout: 8000 });
  await p.evaluate(() => { try { localStorage.setItem('tss_mute','1'); localStorage.setItem('tss_music','0'); } catch(e){} });
  const name = await p.$('#name'); if (name) { await name.click({ clickCount: 3 }); await p.keyboard.type('Shot'); }
  await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1600);
  await send({ t: 'start' }); await sleep(400); await p.keyboard.press('Escape'); await sleep(200); await closeOv();

  // fight
  await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 10, kind: 'side', mod: 'none', ch: 0, pre: 0 } }); await sleep(800); await closeOv();
  await dev({ op: 'clear' }); await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 500, hm: 500 } }); await dev({ op: 'setmk', mk: 3 });
  const types = [1, 2, 4, 7, 8, 11, 16];
  for (let i = 0; i < 14; i++) await dev({ op: 'spawn', type: types[i % types.length], a: i * 0.45, d: 340 + (i % 4) * 60, L: 10 });
  await send({ t: 'i', ax: 600, ay: 0, f: 1, thr: 0.4, idle: 0 });
  await p.evaluate(() => TSS.setZ && TSS.setZ(0.65));
  await sleep(1200); await shot('01-fight');

  // boss
  await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 12, kind: 'side', mod: 'none', ch: 0, pre: 0 } }); await sleep(800); await closeOv();
  await dev({ op: 'clear' }); await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 800, hm: 800 } });
  await dev({ op: 'spawn', type: 19, a: 0, d: 480, L: 12, static: 1, hpx: 40 });
  await p.evaluate(() => TSS.setZ && TSS.setZ(0.42));
  await send({ t: 'i', ax: 480, ay: 0, f: 0, thr: 0.4, idle: 0 });
  await sleep(700); await closeOv(); await shot('02-boss');

  // hazards
  await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 8, kind: 'side', mod: 'rad', ch: 0, pre: 0 } }); await sleep(900); await closeOv();
  await p.evaluate(() => { const s = TSS.snap; if (s && s.zn && s.zn[0]) TSS.send({ t: 'dev', op: 'ship', v: { x: s.zn[0][1], y: s.zn[0][2], a: 0, vx: 0, vy: 0, inv: 999, hull: 500, hm: 500 } }); TSS.setZ && TSS.setZ(0.5); });
  await sleep(600); await shot('03-hazards');

  // wells
  await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 8, kind: 'side', mod: 'wells', ch: 0, pre: 0 } }); await sleep(900); await closeOv();
  await p.evaluate(() => { const s = TSS.snap; if (s && s.gw && s.gw[0]) TSS.send({ t: 'dev', op: 'ship', v: { x: s.gw[0][0] + 160, y: s.gw[0][1], a: 0, vx: 0, vy: 0, inv: 999 } }); TSS.setZ && TSS.setZ(0.5); });
  await sleep(600); await shot('04-wells');

  await b.close(); console.log('SHOTS OK', TAG);
})().catch(e => { console.error(e); process.exit(1); });
