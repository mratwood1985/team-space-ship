// v13 (Update 11): all 10 features. Server logic is tested on Room objects directly; client hooks are checked in the source; /health must be 13.
//   node test/v13-test.js http://localhost:8091
const fs = require('fs'), path = require('path');
const D = require('../public/defs.js'), V = D.V13;
const { Room } = require('../server.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const steps = (r, sec) => { for (let i = 0; i < Math.round(sec * 30) && r.phase === 'mission'; i++) r.step(); };
const room = (over) => { const r = new Room('T' + Math.random().toString(36).slice(2, 6), false); r.startMission(Object.assign({}, r.options[1], { wormAt: -1, invAt: -1 }, over)); r.enemies = r.enemies.filter(e => e.type === 10 || over.keep); return r; };
const inv = r => { r.ship.inv = 1e9; r.ship.hull = r.ship.hm = 1e6; };
const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
(async () => {
  check(D.VERSION >= 13, 'VERSION 13+');
  // 1. reflective race
  { const r = room({ type: 'pirates', level: 8 }); inv(r); const e = r.addEnemy(24, r.ship.x + 300, r.ship.y, 8, 'dom', true); e.static = 1; const sh0 = e.sh;
    check(e.refl && e.sh > 0 && D.ETYPES[24].refl, '1: Vael prism ship has a reflective shield');
    const n0 = r.eb.length; r.addBolt(r.ship.x + 250, r.ship.y, 0, 800, 5, 0, 1, 1); r.events = []; let rfb = 0; for (let i = 0; i < 6; i++) { r.step(); if (r.eb.some(b => b.rf && b.t === 5) && r.events.some(v => v[0] === 'rfl')) rfb = 1; }
    check(e.sh === sh0 && !e.dead, '1: a laser bolt does no shield damage while the shield is up');
    check(rfb, '1: the bolt is reflected back as a visible enemy bolt (can hit the player)');
    r.splash(e.x, e.y, 80, 6); check(e.sh < sh0, '1: bombs / missiles (explosive splash) DO damage the reflective shield');
    r.damageEnemy(e, -1, 1e4, 1); check(e.sh === 0, '1: explosives drop the shield');
    const hp0 = e.hp; r.damageEnemy(e, -1, 1); check(e.hp < hp0, '1: once the shield is down, regular weapons damage the hull');
    let early = 0, late = 0; for (let i = 0; i < 200; i++) { const a = room({ type: 'pirates', level: 3 }); a.spawnWave(3, 0, 'dom'); early += a.enemies.filter(q => q.refl).length; const b = room({ type: 'pirates', level: 14 }); b.spawnWave(14, 0, 'dom'); late += b.enemies.filter(q => q.refl).length; if (i > 40) break; }
    const mid = room({ type: 'pirates', level: 5 }); let midN = 0; for (let i = 0; i < 40; i++) { mid.enemies = []; mid.spawnWave(5, 0, 'dom'); midN += mid.enemies.filter(q => q.refl).length; }
    check(early === 0 && late > midN && midN > 0, `1: they arrive slowly (Lv3: ${early}, Lv5: ${midN}, Lv14: ${late} over the same number of waves)`);
    check(/v13DrawEnemy/.test(gjs) && /prism/i.test(gjs) && /b\[4\] === 5/.test(gjs), '1: client draws mirror-sheen ships, the shimmer bubble and reflected bolts'); }
  // 2. anti-overscaling
  { const weak = room({ type: 'pirates', level: 6 }); const strong = new Room('S', false); strong.mk = 3;
    for (let k = 0; k < 6; k++) for (let sl = 0; sl < 3; sl++) strong.ports[k][sl] = { id: D.TREES[D.TREE_OF[k]].ports[sl][0], lv: 12, u: {} };
    for (const st of strong.seats) { const P = st.bot.t[D.TREE_OF[st.idx]]; D.TREES[D.TREE_OF[st.idx]].rows.forEach((row, ri) => { P.got[ri] = row.map((_, i) => i); }); P.i = {}; for (const x of D.TREES[D.TREE_OF[st.idx]].inf) P.i[x[0]] = 30; P.b = { b_twin: 1, b_tc: 1 }; }
    strong.calcStats(); strong.startMission(Object.assign({}, strong.options[1], { type: 'pirates', level: 6, wormAt: -1, invAt: -1 }));
    const bw = weak.bal, bs = strong.bal, ew = weak.addEnemy(1, 0, 0, 6, 'dom', true), es = strong.addEnemy(1, 0, 0, 6, 'dom', true);
    const pw = weak.v13Power(), ps = strong.v13Power();
    check(bw < 1.5 && bs > 3, `2: enemy adaptation tracks crew power (normal x${bw.toFixed(2)}, maxed x${bs.toFixed(2)}; power ${pw.toFixed(1)} vs ${ps.toFixed(1)})`);
    check(ps / es.mhp <= Math.max(pw / ew.mhp, Room.prototype.v13Base(6) / ew.mhp) * 1.0001, '2: a maxed crew can never out-damage enemy defences faster than the level baseline (damage/HP ratio capped)');
    const b0 = strong.eb.length; strong.fireEB(0, 0, 0, 'las', strong.ship, 6); check(strong.eb[b0].dm > 1.5, '2: enemy weapon output scales up with the crew too (x' + strong.eb[b0].dm.toFixed(2) + ')'); }
  // 3. kamikaze family + scaled explosions
  { const kinds = [26, 27, 28, 29, 30]; check(kinds.every(t => D.ETYPES[t].kami > 0) && new Set(kinds.map(t => D.ETYPES[t].r)).size >= 4, '3: five kamikaze kinds in different sizes (dart, bomber, siege ram, EMP, cluster)');
    const r = room({ type: 'pirates', level: 8 }); inv(r); const rads = {};
    for (const t of [26, 28, 7, 17]) { r.events = []; const e = r.addEnemy(t, 2000, 2000, 8, 'dom', true); e.vol = 1; r.killEnemy(e, 1); const m = r.events.find(v => v[0] === 'mboom'); rads[t] = m ? m[3] : 0; }
    check(rads[26] > 0 && rads[26] < rads[28] && rads[7] < rads[17], `3: blast radius scales with ship size (dart ${rads[26]}, siege ${rads[28]}, frigate ${rads[7]}, dreadnought ${rads[17]})`);
    let vol = 0; for (let i = 0; i < 300; i++) { const e = r.addEnemy(16, 3000, 3000, 10, 'dom', true); if (e.vol) vol++; e.dead = 1; } check(vol > 30 && vol < 200, '3: large ships are sometimes fitted with volatile cores (' + vol + '/300)');
    const c = r.addEnemy(30, 1000, 1000, 8, 'dom', true); const n0 = r.enemies.length; r.killEnemy(c, 1); check(r.enemies.length >= n0 + 3, '3: cluster kamikaze splits into darts');
    check(/VOLATILE CORE/.test(gjs) && /'mboom'/.test(gjs), '3: client: glowing volatile cores + shockwave/shake scaled by radius'); }
  // 4. mega ships
  { const T = D.ETYPES[V.MEGA]; check(T.hull.a * 2 > 1280 && T.hull.b * 2 > 720, `4: mega ship hull ${T.hull.a * 2}x${T.hull.b * 2} is bigger than a 1280x720 screen`);
    check(T.ports.length >= 40, '4: mega ship has ' + T.ports.length + ' ports/turrets');
    const r = room({ type: 'pirates', level: 14 }); inv(r); const m = r.addEnemy(V.MEGA, 0, 2500, 14, 'dom', true);
    r.damageEnemy(m, -2, 1e9, 1); r.damageEnemy(m, -1, 1e9, 1); check(!m.dead, '4: the hull cannot be killed while ports remain');
    m.ports.forEach((p, k) => { if (k) r.damageEnemy(m, k, 1e9, 1); }); check(!m.dead, '4: still alive with 1 port left');
    r.events = []; r.damageEnemy(m, 0, 1e9, 1); check(m.dead && r.events.some(v => v[0] === 'mboom' && v[3] > 1500), '4: the last port triggers a massive chain-reaction explosion');
    check(/PORTS LEFT/.test(gjs), '4: remaining port count shown on the ship'); }
  // 5. space potatoes
  { const r = room({ type: 'pirates', level: 6 }); inv(r); const s = r.ship; s.vx = s.vy = 0; const p = r.addEnemy(V.POTATO, s.x + 300, s.y, 6, 'neu', true);
    check(p.fac === 'neu' && r.hostiles() === 0, '5: potatoes are neutral (do not count as mission hostiles)');
    const snap0 = r.snapshot().e.find(e => e[0] === p.id); check(snap0[14] && (snap0[14][0] & 4), '5: cloaked as an asteroid until something comes close');
    steps(r, 3); check(p.lat && p.st === 2, '5: it lunges and latches onto the player ship');
    s.inv = 0; s.hull = s.hm = 1e6; const h0 = s.hull; let hmin = h0; for (let i = 0; i < 150 && r.phase === 'mission'; i++) { r.step(); hmin = Math.min(hmin, s.hull); } check(hmin < h0 && (s.bites || []).length > 0, '5: while latched it eats the hull (bites appear)');
    r.damageEnemy(p, -1, p.mhp * 0.4); r.step(); check(!p.lat && p.st === 3, '5: a decent amount of damage shoots it off');
    const r2 = room({ type: 'pirates', level: 6 }); r2.ship.x = 3000; r2.ship.y = 3000; const en = r2.addEnemy(7, 0, 0, 6, 'dom', true); en.static = 1; const p2 = r2.addEnemy(V.POTATO, 150, 0, 6, 'neu', true); steps(r2, 4);
    check(p2.lt === en.id && p2.lat, '5: it attacks enemy ships too');
    const r3 = room({ type: 'pirates', level: 4, mod: 'asteroids', keep: 1 }); check(r3.enemies.some(e => e.type === V.POTATO), '5: they hide in asteroid fields'); }
  // 6. hyperspace creature races + extermination timeline
  { const r = room({ type: 'pirates', level: 7 }); inv(r); check(r.races.length >= 3 && new Set(r.races.map(x => x.name)).size === r.races.length, '6: a pool of ' + r.races.length + ' randomly named races (' + r.races.map(x => x.name).join(', ') + ')');
    r.events = []; r.invade(0); const cre = r.enemies.filter(e => e.type === V.CRE); check(cre.length >= 3 && r.events.some(v => v[0] === 'hyper'), '6: a race warps in out of hyperspace');
    const n = r.races[0].name; r.endMission(true); const ex = r.options.find(o => o.type === 'exterm' && o.race === 0);
    check(ex && (ex.title === 'Exterminate the Space ' + n || ex.title.includes('Space ' + n)), '6: unlocks mission "' + (ex && ex.title) + '"');
    const r2 = room({ type: 'pirates', level: 7 }); inv(r2); r2.ship.vx = r2.ship.vy = 0; const c = r2.addEnemy(V.CRE, r2.ship.x + 350, r2.ship.y, 7, 'cre', true); c.tc = 0; c.a = Math.PI;
    let grabbed = 0; for (let i = 0; i < 30 * 8; i++) { r2.step(); if (c.tq && c.tq.g) grabbed = 1; } check(grabbed && (r2.ship.bites || []).length > 0, '6: tongue grapple + bite holes on the player ship');
    const r3 = room({ type: 'pirates', level: 7 }); r3.ship.x = 3500; const big = r3.addEnemy(17, 0, 0, 7, 'dom', true); big.static = 1; for (let k = 0; k < 4; k++) { const q = r3.addEnemy(V.CRE, 300 + k * 30, 100, 7, 'cre', true); q.tc = 0; }
    steps(r3, 12); check((big.bites || []).length >= 2, '6: creatures munch on enemy ships too (cookie bites: ' + (big.bites || []).length + ')');
    const lo = room({ type: 'pirates', level: 2 }).addEnemy(V.CRE, 0, 0, 2, 'cre', true), hi = room({ type: 'pirates', level: 14 }).addEnemy(V.CRE, 0, 0, 14, 'cre', true); check(hi.mhp > lo.mhp * 2, '6: they scale with the level');
    const rh = new Room('H', false); rh.races[1].seen = 1; rh.makeOptions(); const xo = rh.options.find(o => o.type === 'exterm'); rh.startMission(Object.assign({}, xo, { wormAt: -1, invAt: -1 }));
    const hives = rh.enemies.filter(e => e.type === V.HIVE); check(hives.length >= 3 && rh.enemies.filter(e => e.type === V.CRE).length >= 10, '6: hive mission: ' + hives.length + ' hives + a swarm (massive nastiness)');
    inv(rh); for (const h of hives) rh.killEnemy(h, 1); for (const e of rh.enemies) if (e.type === V.CRE) rh.killEnemy(e, 1); rh.step(); rh.step();
    check(rh.races[1].ext === 1 && rh.result && rh.result.win, '6: destroying every hive exterminates that race');
    rh.phase = 'map'; check(!rh.options.some(o => o.type === 'exterm' && o.race === 1) && rh.races.filter(x => !x.ext).length >= 2, '6: the other races remain'); }
  // 7. wormholes
  { const r = room({ type: 'pirates', level: 6, diff: 1, rmul: 1 }); inv(r); r.v13Dev({ op: 'worm', dx: 300 }); let entered = 0; for (let i = 0; i < 30 * 6; i++) { r.step(); if (r.mission.worm) { entered = 1; break; } }
    const M = r.mission; check(entered && M.emul === 3 && M.dmul === 3 && M.rmul === 4, '7: the wormhole sucks the ship into a 3x harder level with 3x enemies and a 4x reward');
    const e = r.addEnemy(1, 0, 0, 6, 'dom', true), base = new Room('B', false); base.startMission(Object.assign({}, base.options[1], { type: 'pirates', level: 6, wormAt: -1, invAt: -1 })); const e0 = base.addEnemy(1, 0, 0, 6, 'dom', true);
    check(Math.abs((e.mhp / r.bal) / (e0.mhp / base.bal) - 3) < 0.05, '7: wormhole enemies have 3x the health');
    const w = new Room('W', false); w.startMission(Object.assign({}, w.options[1], { type: 'pirates', level: 6, diff: 1, worm: 1, rmul: 4, emul: 3, dmul: 3, wormAt: -1, invAt: -1 })); w.enemies = []; const cr0 = w.crewEarned; w.endMission(true);
    const baseBonus = Math.round((15 + 5 * 6) * D.DIFFS[1].m); check(w.result.bonus === baseBonus * 4, '7: completing it pays 4x (' + w.result.bonus + ' vs ' + baseBonus + ')');
    let opened = 0; for (let i = 0; i < 400; i++) { const q = new Room('Q', false); q.startMission(Object.assign({}, q.options[1], { type: 'pirates', level: 5 })); if (q.mission.wormAt > 0) opened++; } check(opened > 2 && opened < 60, '7: wormholes are rare (' + opened + '/400 missions)');
    check(/WORMHOLE/.test(gjs), '7: swirling wormhole drawn on the client'); }
  // 8. ionic storms
  { let ion = 0, tot = 0; for (let i = 0; i < 60; i++) { const q = new Room('I', false); q.mainDone = 4; q.makeOptions(); for (const o of q.options) if (o.kind === 'side') { tot++; if (o.ion) { ion++; if (o.rmul < 1.5) ok = false; } } } check(ion > 0 && ion < tot, `8: ionic storms are randomly attached to side missions (${ion}/${tot}), reward x1.5`);
    const r = room({ type: 'pirates', level: 6, ion: 1, ionT: 0 }); inv(r); const e = r.addEnemy(14, r.ship.x + 100, r.ship.y + 50, 6, 'dom', true); e.static = 1; r.events = [];
    let hit = 0, eHit = 0; for (let i = 0; i < 30 * 30 && !(hit && eHit); i++) { r.step(); if (r.events.some(v => v[0] === 'ionhit')) hit = 1; if (e.sh === 0) eHit = 1; if (r.mission.iw == null && r.mission.ionT > 0) r.mission.ionT = 0; }
    check(hit && !r.shieldUp(), '8: an ionic wave disables the player shield'); check(eHit, '8: ...and enemy shields too');
    check(/IONIC STORM/.test(gjs) && /ionFlash/.test(gjs), '8: red flashes + wave bands on the client, +50% shown on mission card');
    const w = new Room('IW', false); w.startMission(Object.assign({}, w.options[1], { type: 'pirates', level: 6, diff: 1, ion: 1, rmul: 1.5, wormAt: -1, invAt: -1 })); w.enemies = []; w.endMission(true); check(w.result.bonus === Math.round(45 * 1.5), '8: +0.5x reward (' + w.result.bonus + ')'); }
  // 9. sun missions
  { let r = null; for (let att = 0; att < 6; att++) { r = room({ type: 'pirates', level: 6, sun: 1, flT: 0, rmul: 1.75 }); if (r.phase === 'mission') { r.noAutoExt = 1; inv(r); r.ship.hm = r.ship.hull = 2000; r.ship.inv = 0; let l = 0; for (let i = 0; i < 30 * 14 && !l && r.phase === 'mission'; i++) { r.step(); if (r.ship.fire > 0) l = 1; } if (l) break; } }   // (v15: a few option types end at once once the enemies are removed: retry)
    inv(r); r.noAutoExt = 1; r.ship.hm = r.ship.hull = 2000; r.ship.inv = 0; let lit = 0; for (let i = 0; i < 30 * 40 && !lit; i++) { r.step(); if (r.ship.fire > 0) lit = 1; }
    check(lit, '9: a solar flare wave sets the ship on fire'); const h0 = r.ship.hull; let hm9 = h0; r.ship.en = 5; for (let i = 0; i < 30; i++) { r.step(); hm9 = Math.min(hm9, r.ship.hull); } check(hm9 < h0 && r.ship.fire > 0, '9: fire burns the hull over time');
    r.ship.en = 5; check(r.extinguish(2) === false && r.ship.fire > 0, '9: not enough engineer power -> the fire cannot be put out');
    r.ship.en = 80; check(r.extinguish(2) === true && r.ship.fire === 0 && r.ship.en === 80 - V.EXT_COST, '9: the Repair crew puts it out by spending ' + V.EXT_COST + ' energy');
    const w = new Room('SW', false); w.startMission(Object.assign({}, w.options[1], { type: 'pirates', level: 6, diff: 1, sun: 1, rmul: 1.75, wormAt: -1, invAt: -1 })); w.enemies = []; w.endMission(true); check(w.result.bonus === Math.round(45 * 1.75), '9: +0.75x reward (' + w.result.bonus + ')');
    check(/flare0/.test(gjs) && /act\('ext'\)/.test(gjs), '9: golden flare wave on the client + G key for the repair crew'); }
  // 10. Fleet Assault
  { const r = new Room('F', false); r.mainDone = 5; r.makeOptions(); const fo = r.options.find(o => o.type === 'fleet'); check(fo && fo.suicide, '10: Fleet Assault offered on the star map');
    check(/SUICIDE MISSION/.test(gjs) && /v13Suicide/.test(gjs), '10: explicit suicide warning dialog before voting');
    const c1 = { pid: 1, prof: { name: 'a' } }, c2 = { pid: 2, prof: { name: 'b' } }; r.clients = new Set([c1, c2]); r.votes.set(1, fo.id); r.votes.set(2, r.options[0].id); r.seatOf = () => null;
    check(r.chooseMission().type !== 'fleet', '10: it does not launch unless every crew member agrees'); r.votes.set(2, fo.id); check(r.chooseMission().type === 'fleet', '10: launches when all agree');
    r.clients = new Set(); r.startMission(Object.assign({}, fo)); const hb = r.enemies.find(e => e.type === V.HOME);
    check(hb && hb.r * 2 > 640 && r.enemies.filter(e => e.moor).length >= 3 && r.sw.n >= 2000, `10: homebase ${hb.r * 2}px wide (> half a screen), ${r.enemies.filter(e => e.moor).length} motherships, ${r.sw.n} swarm ships`);
    const t0 = process.hrtime.bigint(); let t = 0; for (; t < 30 * 300 && r.phase === 'mission' && !r.ship.dead; t++) r.step(); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / t;
    check(r.ship.dead, `10: a normal ship is destroyed (after ${(t / 30).toFixed(0)} s)`); check(ms < 8, '10: server tick stays cheap with the swarm (' + ms.toFixed(2) + ' ms/tick)');
    const snapL = JSON.stringify(r.snapshot()).length; check(snapL < 60000, '10: swarm is not streamed ship-by-ship (snapshot ' + snapL + ' bytes)');
    const q = [0, 0, 0, 0], a = V.swPos(5, 10, r.sw, q).slice(), b = V.swPos(5, 10, r.sw, q).slice(); check(a.join() === b.join(), '10: deterministic shared orbit function for the swarm'); }
  try { const h = await (await fetch(BASE + '/health')).json(); check(h.v >= 13, '/health reports v 13+'); } catch (e) { check(false, '/health ' + e.message); }
  console.log(ok ? 'V13 TESTS PASSED' : 'V13 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
