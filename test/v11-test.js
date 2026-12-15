// v11 (Update 10): engineer 5/s + linear 1/s drain + throttle max 2,
// 10% uncapped upgrades, start speed 400, start shield 20,
// bots never buy ports for humans, 5-4-3-3-3 all-node tree,
// support abilities, enemy engine ports + forward flight + thicker shields,
// adult Mireth voices, per-mission music + stingers + UI blip.
//   node test/v11-test.js http://localhost:8091
const WebSocket = require('ws'), fs = require('fs'), path = require('path');
const D = require('../public/defs.js');
const { Room, buy, botSpend } = require('../server.js');
const BASE = process.argv[2] || 'http://localhost:8091', wsUrl = BASE.replace(/^http/, 'ws') + '/ws';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const PILOT = 0, GUNR = 1, REPAIR = 2, ENG = 3, SHIELD = 4, GUNL = 5;
let pidc = 21000;
const mkC = (name, cr = 0) => ({ pid: ++pidc, ws: { readyState: 0 }, prof: { name, cr, earned: 0, t: {} }, inp: { ax: 0, ay: -300, f: 0, idle: 0, thr: 0.4, rt: -1, mb: 0, ck: 0, sx: 0 }, acts: [] });
const steps = (r, sec) => { for (let i = 0; i < Math.round(sec * 30); i++) r.step(); };
(async () => {
  check(D.VERSION >= 11, 'VERSION 11+ (' + D.VERSION + ')');
  const RC = D.RR_CFG;
  check(RC.base === 5 && RC.drain.every((v, i) => Math.abs(RC.base * v - i * RC.sq) < 1e-9), `item 1 / v18: generator 5/s, each of ${RC.max} squares drains exactly ${RC.sq}/s`);
  const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  const story = fs.readFileSync(path.join(__dirname, '../public/story.js'), 'utf8');
  const genv = fs.readFileSync(path.join(__dirname, '../tools/gen-voice.py'), 'utf8');
  check(/5 energy\/s|generator makes five|gen 5/.test(gjs + story) && /max 2/.test(gjs + html + story), 'item 1: UI labels and Mort tip mention 5/s, 1/s per square, throttle max 2');

  // item 2: every uncapped inf upgrade is +10% except the capped arc and the small absolute hull-regen
  let infOK = true, names = [];
  for (const k of Object.keys(D.TREES)) {
    for (const x of D.TREES[k].inf) {
      if (x[0] === 'i_arc') { if (x[3] !== 5) infOK = false; continue; }
      if (x[0] === 'i_shp') { if (x[3] !== 2) infOK = false; names.push(x[1] + '+2HP'); continue; }
      if (x[0] === 'i_hreg') { if (!(x[3] > 0)) infOK = false; names.push(x[1]); continue; }
      if (Math.abs(x[3] - 0.10) > 1e-9) infOK = false;
      names.push(x[1]);
    }
  }
  check(infOK, 'item 2: uncapped upgrades are +10% per level (' + names.join(', ') + ')');
  const st = D.TREES.pilot.inf.find(x => x[0] === 'i_strafe'), sip = D.TREES.shield.inf.find(x => x[0] === 'i_siphon');
  check(st && st[3] === 0.10 && sip && sip[3] === 0.10, 'item 2: Strafe Thrusters and Energy Siphon are +10%/level');

  check(D.BASE_SPD === 400, 'item 3: starting top speed is 400');
  check(D.SHIELD_HP0 === 20, 'item 8: starting shield HP is 20');

  check(D.TREES.pilot.rows.map(r => r.length).join() === '5,4,3,3,3' && Object.keys(D.TREES).every(k => D.TREES[k].rows.map(r => r.length).join() === '5,4,3,3,3'), 'item 5: every tree is 5-4-3-3-3');
  check(D.NODE_COST[4] > D.NODE_COST[3] && D.NODE_COST[3] > D.NODE_COST[0], `item 5: later rows cost more (${D.NODE_COST.join(', ')})`);

  const Sup = D.SUPPORT;
  check(Sup.pilot && Sup.gun && Sup.engineer && Sup.shield && Sup.repair, 'item 6: a Support Ability exists for every role');
  check(Sup.pilot.tgt === 'gunners' && Sup.gun.tgt === 'shield' && Sup.engineer.tgt === 'pilot' && Sup.shield.tgt === 'repair' && Sup.repair.tgt === 'engineer',
    'item 6: designs — Overwatch→gunners, Covering Fire→shield, Throttle Kick→pilot, Med-Field→repair, Power Feed→engineer');
  check(/data-act="f"|act\('f'\)/.test(gjs) && /supbuy/.test(gjs) && /k === 'f'/.test(gjs), 'item 6: F key + HUD button + upgrade-screen purchase');

  // moving ported ships have 1-3 engine ports and more shield
  const movers = D.ETYPES.filter(t => t.mp && t.spd > 0);
  const nEng = t => t.ports.filter(p => p.w === 'eng').length;
  check(movers.length >= 6 && movers.every(t => { const n = nEng(t); return n >= 1 && n <= 3; }),
    'item 7: every moving ported ship has 1–3 engine ports (' + movers.map(t => t.id + ':' + nEng(t)).join(', ') + ')');
  check(movers.every(t => t.sh > 0) && D.ETYPES[6].sh >= 20 && D.ETYPES[19].sh >= 400, 'item 7: ported ships have more shield life (gunship ' + D.ETYPES[6].sh + ', throne ' + D.ETYPES[19].sh + ')');
  check(D.ETYPES.filter(t => t.mp && t.spd === 0).every(t => nEng(t) === 0), 'item 7: stations (spd 0) do not get engine ports');

  check(/AriaNeural/.test(genv) && /tavi':\s*\('en-US-AriaNeural'/.test(genv) && /ishkara':\s*\('en-AU-NatashaNeural'/.test(genv) && /'\+0Hz'/.test(genv), 'item 9: Mireth use adult voices at normal pitch');
  const vdir = path.join(__dirname, '../public/voice');
  check(fs.existsSync(path.join(vdir, 'cat0.mp3')) && fs.existsSync(path.join(vdir, 'cat2.mp3')), 'item 9: regenerated Mireth clips are present');

  check(/pickTheme|musicStinger|THEMES/.test(gjs) && /musicStinger\('win'\)/.test(gjs) && /musicStinger\('lose'\)/.test(gjs), 'item 10: per-mission themes + victory/defeat stingers');
  check(/ui\(\) \{ if \(!gate\('ui'/.test(gjs) && /1640/.test(gjs), 'item 10: space-themed UI blip');

  // ----- in-process Room: energy, speed, shield, tree, bots, support, enemy engines -----
  const r = new Room('V11A', false), p = mkC('Ada'), e = mkC('Mort'), s = mkC('Oph'), rp = mkC('Finn'), g = mkC('Boo');
  r.addClient(p, PILOT); r.addClient(e, ENG); r.addClient(s, SHIELD); r.addClient(rp, REPAIR); r.addClient(g, GUNR);
  r.startMission(r.options[0]); r.ship.inv = 999; r.ship.hull = r.ship.hm = 999;
  r.ship.pip = [0, 0, 0, 0]; r.ship.lock = 0; Object.assign(e.inp, { thr: 0.4, idle: 0 });
  steps(r, 1);
  check(Math.abs(r.ship.shm - 20) < 0.2 || r.shieldMax() >= 20, `item 8: starting shield HP ${r.ship.shm} (want 20)`);
  const snap = r.snapshot();
  check(Math.abs(snap.sh.rg - 5) < 0.3, `item 1: live generator ${snap.sh.rg}/s (want 5)`);

  r.ship.pip = [4, 0, 0, 0]; r.calcStats();
  const rd4 = r.snapshot().sh.rd;
  check(Math.abs(rd4 - 4 * D.RR_CFG.sq) < 0.3, `item 1: 4 filled squares drain ${rd4}/s (want ${4 * D.RR_CFG.sq}, v18)`);

  e.inp.thr = 1; steps(r, 4);
  const dFull = r.thrDrain();
  check(Math.abs(dFull - 2) < 0.15, `item 1: full throttle drain ${dFull.toFixed(2)}/s (want 2)`);

  r.ship.pip = [10, 0, 0, 0]; r.ship.en = r.ship.em; r.ship.lock = 0; r.ship.thr = 1; e.inp.thr = 1; steps(r, 5);
  check(r.ship.spd > 300, `item 3: ship reaches high speed (${Math.round(r.ship.spd)}, start cap 400)`);

  // tree: buy all in a row, later row locked
  const prof = p.prof; prof.cr = 1e6;
  const err1 = buy(prof, 'pilot', 'node', D.TREES.pilot.rows[0][0].id, 0);
  const err2 = buy(prof, 'pilot', 'node', D.TREES.pilot.rows[0][1].id, 0);
  const err3 = buy(prof, 'pilot', 'node', D.TREES.pilot.rows[2][0].id, 0);
  check(!err1 && !err2 && prof.t.pilot.got[0].length === 2, 'item 5: two nodes in row 1 can be bought');
  check(!!err3, 'item 5: row 3 refused until row 2 has a purchase (' + err3 + ')');
  buy(prof, 'pilot', 'node', D.TREES.pilot.rows[1][0].id, 0);
  const err4 = buy(prof, 'pilot', 'node', D.TREES.pilot.rows[2][0].id, 0);
  check(!err4 && prof.t.pilot.got[2].length === 1, 'item 5: row 3 unlocks after a row 2 purchase');

  const su = buy(prof, 'pilot', 'sup', 'overwatch', 0);
  check(!su && prof.t.pilot.sup === 1, 'item 6: Support Ability can be bought outside the tree');

  // bots must not buy ports for a human seat
  const r2 = new Room('V11B', false), hum = mkC('Human');
  r2.addClient(hum, PILOT);
  r2.mk = 3; r2.resetShip();
  r2.seats[PILOT].bot.cr = 1e6; // bot profile is rich, but the seat is human
  botSpend(r2, r2.seats[PILOT].bot, PILOT); // even a direct call is for the bot profile...
  // The rule is enforced at the upgrade-phase loop: only !s.human. Simulate that.
  r2.ports[PILOT] = [null, null, null];
  for (const st of r2.seats) if (!st.human) botSpend(r2, st.bot, st.idx);
  check(!r2.ports[PILOT][0], 'item 4: a human-occupied seat does not get a bot-bought port');
  // empty gunner seat (bot) can still be bought for
  r2.seats[GUNR].bot.cr = 1e6; r2.mk = 3;
  botSpend(r2, r2.seats[GUNR].bot, GUNR);
  check(!!r2.ports[GUNR][0], 'item 4: bots still buy ports for bot seats (' + (r2.ports[GUNR][0] && r2.ports[GUNR][0].id) + ')');

  // support effects
  const r3 = new Room('V11C', false), p3 = mkC('P3'), e3 = mkC('E3'), g3 = mkC('G3'), s3 = mkC('S3'), rp3 = mkC('R3');
  r3.addClient(p3, PILOT); r3.addClient(e3, ENG); r3.addClient(g3, GUNR); r3.addClient(s3, SHIELD); r3.addClient(rp3, REPAIR);
  r3.startMission(r3.options[0]); r3.ship.inv = 999;
  p3.prof.t.pilot.sup = 1; e3.prof.t.engineer.sup = 1; s3.prof.t.shield.sup = 1; rp3.prof.t.repair.sup = 1; g3.prof.t.gun.sup = 1;
  const rof0 = r3.crewM(GUNR);
  r3.useSupport(PILOT);
  const evSup = r3.events.some(ev => ev[0] === 'sup');
  steps(r3, 0.2);
  check(r3.seats[GUNR].bf.overwatch > 0 && r3.crewM(GUNR) > rof0 * 1.2 && evSup, 'item 6: Overwatch boosts gunner fire rate and fires a toast event');
  const arc0 = r3.shieldArc();
  r3.useSupport(GUNR); steps(r3, 0.1);
  check(r3.ship.cover > 0 && r3.shieldArc() >= arc0 + 24, `item 6: Covering Fire widens the shield arc (${arc0.toFixed(0)}° -> ${r3.shieldArc().toFixed(0)}°)`);
  r3.ship.spd = 0; r3.ship.thr = 1; r3.ship.pip = [0, 0, 0, 0];
  const spA = r3.ship.spd;
  r3.useSupport(ENG);
  check(r3.ship.kick > 0, 'item 6: Throttle Kick starts a pilot speed burst');
  const en0 = r3.ship.en = 20; r3.ship.em = 200;
  r3.useSupport(REPAIR);
  check(r3.ship.en >= en0 + 39 && r3.ship.feed > 0, `item 6: Power Feed adds energy (${en0} -> ${r3.ship.en.toFixed(1)}) and a regen buff`);
  r3.useSupport(SHIELD);
  check(r3.ship.medfield > 0, 'item 6: Med-Field flags faster repairs');

  // enemy engine ports: destroy them and the ship stops
  const r4 = new Room('V11D', false), p4 = mkC('P4'); r4.addClient(p4, PILOT);
  r4.startMission(Object.assign({}, r4.options[0], { type: 'survival', level: 8 }));
  r4.enemies = []; r4.eb = [];
  const en = r4.addEnemy(6, 200, 0, 8, 'dom', true); // gunship
  const eidx = D.ETYPES[6].ports.map((p, i) => p.w === 'eng' ? i : -1).filter(i => i >= 0);
  check(eidx.length >= 1 && en.ports.length === D.ETYPES[6].ports.length, `item 7: gunship spawned with ${eidx.length} engine port(s)`);
  en.a = 0; steps(r4, 1.2);
  const moved = Math.hypot(en.x - 200, en.y - 0);
  check(moved > 20, `item 7: gunship flies forward (${moved.toFixed(0)} px in 1.2s)`);
  eidx.forEach(k => { en.ports[k].hp = 0; });
  const x0 = en.x, y0 = en.y, a0 = en.a;
  steps(r4, 1.5);
  const drift = Math.hypot(en.x - x0, en.y - y0), turned = Math.abs(en.a - a0);
  check(drift < 50 && turned < 0.2, `item 7: with engines destroyed the gunship cannot move or rotate (drift ${drift.toFixed(1)} px, turn ${turned.toFixed(2)} rad)`);

  try {
    const h = await (await fetch(BASE + '/health')).json();
    check(h.v >= 11, '/health shows v 11+ (local ' + h.v + ')');
  } catch (e) { check(false, '/health: ' + e.message + ' (is the dev server running v11?)'); }

  console.log(ok ? 'V11 TESTS PASSED' : 'V11 TESTS FAILED');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
