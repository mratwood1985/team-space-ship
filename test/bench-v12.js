// FPS / tick benchmark for v12 optimization.
//   node test/bench-v12.js http://localhost:8091/ /workspace/spaceship-game/bench/before.json
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { Room } = require('../server.js');
const D = require('../public/defs.js');
const URL = process.argv[2] || 'http://localhost:8091/';
const OUT = process.argv[3] || '/workspace/spaceship-game/bench/out.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function stats(arr) {
  if (!arr.length) return { n: 0, avg: 0, p50: 0, p95: 0, p99: 0, low1: 0, min: 0, max: 0 };
  const a = arr.slice().sort((x, y) => x - y);
  const sum = a.reduce((s, v) => s + v, 0);
  const pct = p => a[Math.min(a.length - 1, Math.max(0, Math.floor(p * a.length)))];
  const avg = sum / a.length;
  const low1ms = pct(0.99); // 1% slowest frames (highest ms)
  return { n: a.length, avg: +avg.toFixed(3), p50: +pct(0.5).toFixed(3), p95: +pct(0.95).toFixed(3), p99: +pct(0.99).toFixed(3), low1fps: +(1000 / Math.max(low1ms, 0.001)).toFixed(1), fps: +(1000 / avg).toFixed(1), min: +a[0].toFixed(3), max: +a[a.length - 1].toFixed(3) };
}

async function serverScene(name, setup, seconds = 2) {
  const r = new Room('BN' + name, false);
  const c = { pid: 1, ws: { readyState: 0, send() {} }, prof: { name: 'Bench', cr: 0, earned: 0, t: {} }, inp: { ax: 400, ay: 0, f: 1, idle: 0, thr: 0.7, rt: -1, mb: 0, ck: 0, sx: 0 }, acts: [] };
  r.addClient(c, 0);
  setup(r, c);
  // warmup
  for (let i = 0; i < 10; i++) r.step();
  const times = [], sizes = [];
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) {
    const t0 = process.hrtime.bigint();
    r.step();
    const t1 = process.hrtime.bigint();
    times.push(Number(t1 - t0) / 1e6);
    if (i % 2 === 0) {
      const snap = r.snapshot();
      sizes.push(JSON.stringify(snap).length);
    }
  }
  const sh = r.ship;
  return {
    name,
    tickMs: stats(times),
    snapshotBytes: sizes.length ? Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length) : 0,
    snapshotMax: sizes.length ? Math.max(...sizes) : 0,
    enemies: r.enemies.filter(e => !e.dead).length,
    bolts: (r.eb && r.eb.length) + (r.bolts && r.bolts.length) + (r.pp && r.pp.length),
    zones: (r.zones && r.zones.length) || 0,
    wells: (r.wells && r.wells.length) || 0
  };
}

function startMis(r, over) {
  const m = Object.assign({}, r.options[0] || {}, over, { id: 'b', planet: r.mkPlanet ? r.mkPlanet() : { seed: 1, kind: 'rocky', name: 'x' } });
  r.startMission(m);
  const s = r.ship;
  Object.assign(s, { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 500, hm: 500 });
}

async function serverBench() {
  const out = [];
  out.push(await serverScene('fight', (r) => {
    startMis(r, { type: 'pirates', level: 10, kind: 'side', mod: 'none', ch: 0, pre: 0 });
    r.enemies = []; r.eb = [];
    const types = [1, 2, 4, 7, 8, 11, 16];
    for (let i = 0; i < 18; i++) {
      const a = i * 0.35, d = 420 + (i % 5) * 80;
      r.addEnemy(types[i % types.length], Math.cos(a) * d, Math.sin(a) * d, 10, 'dom', true);
    }
    r.ship.inv = 999; r.clients.values().next().value.inp.f = 1;
  }, 2.5));
  out.push(await serverScene('boss', (r) => {
    startMis(r, { type: 'finale', level: 12, kind: 'main', mod: 'none', ch: 12, pre: 0, title: 'x' });
    r.enemies = []; r.eb = [];
    const e = r.addEnemy(19, 500, 0, 12, 'dom', true);
    e.a = Math.PI;
  }, 2.5));
  out.push(await serverScene('hazards', (r) => {
    startMis(r, { type: 'pirates', level: 8, kind: 'side', mod: 'rad', ch: 0, pre: 0 });
    if (!r.zones.length) {
      r.zones.push({ k: 'rad', x: 200, y: 0, r: 420 });
      r.zones.push({ k: 'cold', x: -350, y: 200, r: 380 });
    }
    r.ship.x = 200; r.ship.y = 0;
    for (let i = 0; i < 6; i++) r.addEnemy(1, 200 + Math.cos(i) * 300, Math.sin(i) * 300, 8, 'dom', true);
  }, 2));
  out.push(await serverScene('wells', (r) => {
    startMis(r, { type: 'pirates', level: 8, kind: 'side', mod: 'wells', ch: 0, pre: 0 });
    if (!r.wells.length) {
      r.wells.push({ x: 180, y: 40, R: 300 });
      r.wells.push({ x: -220, y: -80, R: 300 });
      r.wells.push({ x: 40, y: 280, R: 300 });
    }
    for (let i = 0; i < 6; i++) r.addEnemy(4, Math.cos(i) * 500, Math.sin(i) * 500, 8, 'dom', true);
  }, 2));
  return out;
}

async function clientBench() {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-frame-rate-limit',
      '--disable-gpu-vsync',
      '--use-gl=angle',
      '--window-size=1280,720'
    ]
  });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument(() => {
    window.__BENCH = { frames: [], draws: { drawImage: 0, fillRect: 0, path: 0, save: 0, gradient: 0, n: 0 }, bytes: [], bytesN: 0 };
    const B = window.__BENCH;
    const hook = (proto, name, key) => {
      const orig = proto[name];
      proto[name] = function () { B.draws[key]++; return orig.apply(this, arguments); };
    };
    const P = CanvasRenderingContext2D.prototype;
    hook(P, 'drawImage', 'drawImage'); hook(P, 'fillRect', 'fillRect'); hook(P, 'beginPath', 'path'); hook(P, 'save', 'save');
    const cg = P.createRadialGradient, cl = P.createLinearGradient;
    P.createRadialGradient = function () { B.draws.gradient++; return cg.apply(this, arguments); };
    P.createLinearGradient = function () { B.draws.gradient++; return cl.apply(this, arguments); };
    const _raf = window.requestAnimationFrame.bind(window);
    let last = 0, rec = 0;
    window.__benchRec = 0;
    window.requestAnimationFrame = function (cb) {
      return _raf(t => {
        if (last && window.__benchRec) {
          B.frames.push(t - last);
          B.draws.n++;
        }
        last = t;
        cb(t);
      });
    };
    const WS = window.WebSocket;
    window.WebSocket = function (url, proto) {
      const ws = proto ? new WS(url, proto) : new WS(url);
      ws.addEventListener('message', ev => {
        const d = ev.data;
        const n = typeof d === 'string' ? d.length : (d && d.byteLength) || 0;
        B.bytesN += n;
        if (typeof d === 'string' && d[0] === '{' && d.indexOf('"t":"s"') >= 0) B.bytes.push(n);
      });
      return ws;
    };
    window.WebSocket.prototype = WS.prototype;
    window.WebSocket.OPEN = WS.OPEN; window.WebSocket.CLOSED = WS.CLOSED; window.WebSocket.CONNECTING = WS.CONNECTING; window.WebSocket.CLOSING = WS.CLOSING;
  });

  const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o);
  const send = o => p.evaluate(o => TSS.send(o), o);
  const closeOv = async () => {
    await p.evaluate(() => {
      const hide = id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); };
      hide('menu'); hide('card'); hide('comm'); hide('dlg'); hide('intro');
      const bn = document.getElementById('banner'); if (bn) bn.style.opacity = 0;
    });
  };
  const resetDraws = () => p.evaluate(() => { const D = window.__BENCH.draws; D.drawImage = D.fillRect = D.path = D.save = D.gradient = D.n = 0; window.__BENCH.frames = []; window.__BENCH.bytes = []; window.__BENCH.bytesN = 0; });
  const startRec = () => p.evaluate(() => { window.__benchRec = 1; });
  const stopRec = () => p.evaluate(() => { window.__benchRec = 0; return window.__BENCH; });

  await p.goto(URL + '?room=BNCH' + Math.floor(Math.random() * 9000) + '&mute=1', { waitUntil: 'load' });
  await p.waitForSelector('#prefroles [data-r="0"]', { timeout: 10000 });
  await p.evaluate(() => { try { localStorage.setItem('tss_mute', '1'); localStorage.setItem('tss_music', '0'); } catch (e) {} });
  const name = await p.$('#name'); if (name) { await name.click({ clickCount: 3 }); await p.keyboard.type('Bench'); }
  await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1600);
  await send({ t: 'start' }); await sleep(500);
  // skip intro
  await p.keyboard.press('Escape'); await sleep(200); await closeOv();
  await dev({ op: 'give', cr: 0, cores: 0 });
  await closeOv();

  async function runScene(name, setup, ms = 4500) {
    await closeOv();
    await setup();
    await sleep(700);
    await closeOv();
    await p.evaluate(() => { if (TSS.setZ) TSS.setZ(0.7); });
    await resetDraws();
    await startRec();
    await sleep(ms);
    const raw = await stopRec();
    const frames = raw.frames.slice(10); // drop warmup
    const d = raw.draws, n = Math.max(1, d.n);
    const snap = await p.evaluate(() => {
      const s = TSS.snap || {};
      return { ph: s.ph, e: (s.e || []).length, pp: (s.pp || []).length, eb: (s.eb || []).length, zn: (s.zn || []).length, gw: (s.gw || []).length, fps: (document.body.innerText.match(/(\d+)fps/) || [])[1] };
    });
    return {
      name,
      frameMs: stats(frames),
      canvasPerFrame: {
        drawImage: +(d.drawImage / n).toFixed(1),
        fillRect: +(d.fillRect / n).toFixed(1),
        path: +(d.path / n).toFixed(1),
        save: +(d.save / n).toFixed(1),
        gradient: +(d.gradient / n).toFixed(1)
      },
      snapshotBytesAvg: raw.bytes.length ? Math.round(raw.bytes.reduce((a, b) => a + b, 0) / raw.bytes.length) : 0,
      snapshotN: raw.bytes.length,
      scene: snap
    };
  }

  const scenes = [];
  scenes.push(await runScene('fight', async () => {
    await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 10, kind: 'side', mod: 'none', ch: 0, pre: 0 } });
    await sleep(800); await closeOv();
    await dev({ op: 'clear' });
    await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 500, hm: 500 } });
    await dev({ op: 'setmk', mk: 3 });
    const types = [1, 2, 4, 7, 8, 11, 16];
    for (let i = 0; i < 18; i++) {
      const a = i * 0.35;
      await dev({ op: 'spawn', type: types[i % types.length], a, d: 380 + (i % 4) * 70, L: 10 });
    }
    // keep firing
    await send({ t: 'i', ax: 600, ay: 0, f: 1, thr: 0.5, idle: 0 });
    // interval fire from the page
    await p.evaluate(() => {
      if (window.__fireIv) clearInterval(window.__fireIv);
      window.__fireIv = setInterval(() => { try { TSS.send({ t: 'i', ax: 700, ay: 40, f: 1, thr: 0.5, idle: 0 }); } catch (e) {} }, 50);
    });
  }, 5000));

  scenes.push(await runScene('boss', async () => {
    await p.evaluate(() => { if (window.__fireIv) clearInterval(window.__fireIv); });
    await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 12, kind: 'side', mod: 'none', ch: 0, pre: 0 } });
    await sleep(800); await closeOv();
    await dev({ op: 'clear' });
    await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 800, hm: 800 } });
    await dev({ op: 'spawn', type: 19, a: 0, d: 520, L: 12, static: 1, hpx: 40 });
    await p.evaluate(() => { TSS.setZ && TSS.setZ(0.45); });
    await send({ t: 'i', ax: 520, ay: 0, f: 1, thr: 0.4, idle: 0 });
    await p.evaluate(() => {
      if (window.__fireIv) clearInterval(window.__fireIv);
      window.__fireIv = setInterval(() => { try { TSS.send({ t: 'i', ax: 520, ay: 0, f: 1, thr: 0.4, idle: 0 }); } catch (e) {} }, 50);
    });
  }, 5000));

  scenes.push(await runScene('hazards', async () => {
    await p.evaluate(() => { if (window.__fireIv) clearInterval(window.__fireIv); });
    await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 8, kind: 'side', mod: 'rad', ch: 0, pre: 0 } });
    await sleep(900); await closeOv();
    await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 500, hm: 500 } });
    // if the mission already placed zones, sit inside one; otherwise we still measure shimmer if present
    await p.evaluate(() => {
      const s = TSS.snap; if (s && s.zn && s.zn[0]) TSS.send({ t: 'dev', op: 'ship', v: { x: s.zn[0][1], y: s.zn[0][2], inv: 999 } });
    });
    await p.evaluate(() => { TSS.setZ && TSS.setZ(0.55); });
  }, 4500));

  scenes.push(await runScene('wells', async () => {
    await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 8, kind: 'side', mod: 'wells', ch: 0, pre: 0 } });
    await sleep(900); await closeOv();
    await dev({ op: 'ship', v: { x: 0, y: 0, a: 0, vx: 0, vy: 0, inv: 999, hull: 500, hm: 500 } });
    await p.evaluate(() => {
      const s = TSS.snap; if (s && s.gw && s.gw[0]) TSS.send({ t: 'dev', op: 'ship', v: { x: s.gw[0][0] + 180, y: s.gw[0][1], inv: 999 } });
      TSS.setZ && TSS.setZ(0.55);
    });
  }, 4500));

  await p.evaluate(() => { if (window.__fireIv) clearInterval(window.__fireIv); });
  await b.close();
  return scenes;
}

(async () => {
  console.log('version', D.VERSION);
  console.log('--- server ---');
  const server = await serverBench();
  for (const s of server) console.log(s.name, 'tick', s.tickMs.avg + 'ms avg', 'p95', s.tickMs.p95, 'snap', s.snapshotBytes, 'e', s.enemies);
  console.log('--- client ---');
  const client = await clientBench();
  for (const s of client) console.log(s.name, s.frameMs.fps + ' fps', 'avg', s.frameMs.avg + 'ms', '1%low', s.frameMs.low1fps, 'p95', s.frameMs.p95, 'snap', s.snapshotBytesAvg, 'calls', JSON.stringify(s.canvasPerFrame), 'scene', JSON.stringify(s.scene));
  const report = { version: D.VERSION, at: new Date().toISOString(), server, client };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log('wrote', OUT);
})().catch(e => { console.error(e); process.exit(1); });
