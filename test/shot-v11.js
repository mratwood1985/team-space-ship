// v11 screenshots: skill tree, support HUD, engineer panel numbers, enemy engine ports, port-buy screen.
//   node test/shot-v11.js http://localhost:8091/ /workspace/spaceship-game/screens
const puppeteer = require('puppeteer-core');
const URL = process.argv[2] || 'http://localhost:8091/', OUT = process.argv[3] || 'screens';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const errs = [], p = await b.newPage(); await p.setViewport({ width: 1366, height: 1100 });
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  const shot = async n => { await p.evaluate(() => { const bn = document.getElementById('banner'); if (bn) bn.style.opacity = 0; const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; const c = document.getElementById('card'); if (c) c.classList.add('hide'); const cm = document.getElementById('comm'); if (cm) cm.classList.add('hide'); const w = document.getElementById('stuntxt'); if (w) w.style.opacity = 0; }); await p.screenshot({ path: `${OUT}/v11-${n}.png` }); console.log('shot', n); };
  const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o);
  const send = o => p.evaluate(o => TSS.send(o), o);
  const closeOv = async () => { if (await p.evaluate(() => !document.getElementById('menu').classList.contains('hide'))) { await p.keyboard.press('Escape'); await sleep(250); } };
  await p.goto(URL + '?room=V11S' + Math.floor(Math.random() * 900), { waitUntil: 'load' });
  await p.waitForSelector('#prefroles [data-r="3"]', { timeout: 8000 });
  await p.type('#name', 'Atwood'); await p.click('#prefroles [data-r="3"]'); await p.click('#go'); await sleep(1800);
  await send({ t: 'start' }); await sleep(5200); await p.keyboard.press('Escape'); await sleep(400); await closeOv();
  await dev({ op: 'give', cr: 20000, cores: 12 }); await dev({ op: 'setmk', mk: 3 }); await sleep(400);

  // ----- 01 skill tree (upgrade phase so nodes are buyable) -----
  await dev({ op: 'phase', ph: 'upgrade', secs: 120 }); await sleep(600);
  await p.evaluate(() => { const c = document.getElementById('card'); if (c) c.classList.add('hide'); });
  if (await p.evaluate(() => document.getElementById('upp').classList.contains('hide'))) { await p.keyboard.press('u'); await sleep(500); }
  await p.evaluate(() => {
    const u = document.getElementById('upp'); if (!u) return;
    u.style.maxHeight = '96vh'; u.scrollTop = 0;
    u.querySelectorAll('.row').forEach((r, i) => { if (i === 0 && /Morph Metal|HULL PLATING|SELL/.test(r.innerText)) r.style.display = 'none'; });
    const treeBtn = [...u.querySelectorAll('[data-tree]')].find(b => /Engineer/.test(b.textContent || ''));
    if (treeBtn) treeBtn.click();
  });
  await sleep(500);
  await p.evaluate(() => { const u = document.getElementById('upp'); if (!u) return; const s = u.querySelector('.supbuy') || u.querySelector('.pyr'); if (s) u.scrollTop += s.getBoundingClientRect().top - u.getBoundingClientRect().top - 8; else u.scrollTop = 0; });
  const tree = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.pyrrow')].map(r => r.querySelectorAll('.pn').length);
    const title = (document.querySelector('.ph') || {}).innerText || '';
    const sup = /Support Ability/.test(document.getElementById('upp').innerText);
    return { rows, title, sup };
  });
  check(tree.rows.join() === '5,4,3,3,3', 'skill tree rows ' + tree.rows.join() + ' (want 5,4,3,3,3)');
  check(/every/.test(tree.title) || /5, 4, 3/.test(tree.title), 'tree heading: ' + (tree.title || '').slice(0, 80));
  check(tree.sup, 'Support Ability is on the upgrade screen');
  await shot('01-skill-tree');

  // buy the support ability so the HUD shows it owned
  await p.evaluate(() => { const b = document.querySelector('[data-buy="sup"]'); if (b && !b.disabled) b.click(); });
  await sleep(400);

  // ----- 03 engineer panel (mission) -----
  await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 4, kind: 'side', mod: 'none', ch: 0, pre: 0 } }); await sleep(1800); await closeOv();
  await send({ t: 'role', role: 3 }); await sleep(600);
  await p.evaluate(() => { const c = document.getElementById('card'); if (c) c.click(); });
  await dev({ op: 'ship', v: { inv: 999, hull: 40, x: 0, y: 0, a: -1.57, pip: [4, 0, 0, 0], lock: 0 } });
  await send({ t: 'i', ax: 0, ay: -300, thr: 0.4, idle: 0 });
  await sleep(800);
  const nums = await p.evaluate(() => {
    const used = (document.getElementById('rrused') || {}).innerText || '';
    const net = (document.getElementById('rrnet') || {}).innerText || '';
    const info = (document.getElementById('thrinfo') || {}).innerText || '';
    return { used, net, info };
  });
  check(/gen 5/.test(nums.used) && /1\/s per square/.test(nums.used), 'engineer panel lists gen 5/s and 1/s per square: ' + nums.used);
  check(/generator/.test(nums.net) && /drain/.test(nums.net), 'engineer net line: ' + nums.net.replace(/\s+/g, ' '));
  await shot('03-engineer-panel-numbers');

  // ----- 02 support HUD in mission -----
  await sleep(300);
  const hud = await p.evaluate(() => {
    const bar = document.getElementById('abar');
    const t = bar ? bar.innerText : '';
    const f = bar && [...bar.querySelectorAll('.ab')].some(el => /Throttle Kick|F/.test(el.innerText) && el.getAttribute('data-act') === 'f');
    return { t: t.replace(/\s+/g, ' '), f: !!f };
  });
  check(hud.f || /Throttle Kick/.test(hud.t) || /\bF\b/.test(hud.t), 'support ability is on the HUD: ' + hud.t.slice(0, 120));
  await shot('02-support-ability-hud');

  // ----- 04 enemy with engine ports -----
  await dev({ op: 'clear' });
  await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999 } });
  await dev({ op: 'spawn', type: 7, a: 0, d: 280, L: 8, static: 1, hpx: 40 });
  await sleep(700);
  await p.evaluate(() => TSS.setZ && TSS.setZ(1.2));
  await sleep(500);
  const ports = await p.evaluate(() => {
    const ev = (window.TSS && TSS.last && TSS.last.e) || (window.lastSnap && lastSnap.e) || [];
    // fallback: look at TSS snapshot via any exposed hook
    return ev;
  });
  await shot('04-enemy-engine-ports');
  await p.evaluate(() => TSS.setZ && TSS.setZ(0.7));

  // ----- 05 port-buy screen -----
  await send({ t: 'role', role: 0 }); await sleep(500);
  await dev({ op: 'noport', r: 0, sl: 0 }); await sleep(300);
  await dev({ op: 'phase', ph: 'upgrade', secs: 120 }); await sleep(600);
  if (await p.evaluate(() => document.getElementById('upp').classList.contains('hide'))) { await p.keyboard.press('u'); await sleep(500); }
  await p.evaluate(() => {
    const u = document.getElementById('upp'); if (!u) return;
    const treeBtn = [...u.querySelectorAll('[data-tree]')].find(b => /Pilot/.test(b.textContent || ''));
    if (treeBtn) treeBtn.click();
  });
  await sleep(400);
  await p.evaluate(() => {
    const u = document.getElementById('upp');
    const h = [...u.querySelectorAll('h4, .ph')].find(x => /Ship ports/.test(x.textContent || ''));
    if (h) u.scrollTop += h.getBoundingClientRect().top - u.getBoundingClientRect().top - 12;
  });
  await sleep(400);
  const buy = await p.evaluate(() => /Wing Cannon|Needle Gun|Homing|port/i.test(document.getElementById('upp').innerText));
  check(buy, 'port-buy choices are visible');
  await shot('05-port-buy-screen');

  console.log(errs.length ? 'ERRORS:\n' + errs.slice(0, 8).join('\n') : 'no page errors');
  if (errs.length) ok = false;
  await b.close(); console.log(ok ? 'SHOTS OK' : 'SHOTS HAD FAILURES');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
