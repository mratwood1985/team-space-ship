// v15: shot colour families, galaxy map (adjacency, wormholes, secret base, boss flight, allied fleets, peace → galaxy II), neutral spread/suppression.
//   node test/v15-test.js http://localhost:8091
const fs = require('fs'), path = require('path');
const D = require('../public/defs.js'), V = D.V15, V13 = D.V13;
const { Room } = require('../server.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8'), sjs = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const mk = () => new Room('T' + Math.random().toString(36).slice(2, 6), false);
const tap = r => { const L = []; const e0 = r.ev.bind(r); r.ev = (...a) => { L.push(a); e0(...a); }; return L; };   // rooms with no clients drop their events each tick
const win = (r, op, over) => { r.startMission(Object.assign({}, op, { wormAt: -1, invAt: -1 }, over || {})); r.enemies = []; r.endMission(true); };
const hue = h => { const n = parseInt(h.slice(1), 16), R = (n >> 16) / 255, G = (n >> 8 & 255) / 255, B = (n & 255) / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn; let hh = 0; if (d) hh = mx === R ? ((G - B) / d + 6) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; return [hh * 60, (mx + mn) / 2, d]; };
(async () => {
  check(D.VERSION >= 15 && D.ETYPES.length === 39 && D.ETYPES[V.EMPRESS].id === 'empress' && D.ETYPES[V.CRUSHER].id === 'suncrusher' && D.ETYPES[V.PCANNON].id === 'pcannon', 'defs: VERSION 15, Empress / Sun Crusher / Worldbreaker cannon enemy types');
  check(['cannonbase', 'cannon', 'finale2', 'jump', 'stay'].every(t => D.MTYPES[t] && D.MTYPES[t].adv), 'new mission types are story-only (never random side missions)');
  // ---- 1. shot colours ----
  check(/gi === GUNL \? 3 : 1/.test(sjs) && /gi === GUNL \? 8 : 5/.test(sjs), '1: LEFT (port, GUNL) cannon fires kind 3 / sniper 8; RIGHT (starboard, GUNR) fires kind 1 / sniper 5');
  check(/famOfKind = k => k === 2 \|\| k === 7 \? 'yel' : k === 1 \|\| k === 5 \? 'red' : k === 3 \|\| k === 8 \? 'org' : k === 6 \? 'ion'/.test(gjs), '1: nose = yellow, right = red, left = orange, ion = light blue colour families');
  check(/VX\.lock && typeof c === 'string'\) return vcolLock/.test(gjs) && /function drawEnemyFire[\s\S]{0,400}grnSet\(pv, t\)/.test(gjs), '1: v14 variants kept, but every variant palette is locked to its family; enemy fire uses the green power scale');
  { const r = mk(); r.startMission(Object.assign({}, r.options[0], { type: 'pirates', level: 9, wormAt: -1, invAt: -1 })); r.events = [];
    r.fireEB(r.ship.x + 400, r.ship.y, Math.PI, 'las', null, 1); r.fireEB(r.ship.x + 400, r.ship.y, Math.PI, 'las', null, 20);
    const ef = r.events.filter(e => e[0] === 'ef'), snap = r.snapshot(), pw = snap.eb.map(b => b[8]);
    check(ef.length === 2 && ef[1][5] > ef[0][5] && pw.length >= 2 && pw[pw.length - 1] > pw[0], `1: enemy shot power travels to the client (muzzle ${ef.map(e => e[5])}, bolts ${pw})`); }
  // ---- 2. galaxy map ----
  const r = mk(), G = r.gal;
  { const seen = new Set([G.at]), q = [G.at]; while (q.length) { const n = q.shift(); for (const j of G.nodes[n].adj) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    check(G.nodes.length >= 18 && seen.size === G.nodes.length, `2: ${V.GAL[1].name}: ${G.nodes.length} named locations, all connected`);
    const kinds = new Set(G.nodes.map(n => n.kind)); check(kinds.size >= 8 && kinds.has('secret') && kinds.has('source'), `2: a wide variety of stops: ${[...kinds].join(', ')}`); }
  const adjOK = rr => { const A = new Set(rr.galAdj(rr.gal.at).map(n => n.id)); return rr.options.filter(o => o.type !== 'fleet').every(o => o.node === rr.gal.at || A.has(o.node)); };
  check(adjOK(r) && r.options.some(o => o.kind === 'main'), '2: every mission is on an adjacent location (or here)');
  check(r.options.some(o => o.type === 'fleet' && /CONFRONT THE SOURCE/.test(o.title) && o.suicide && o.node === G.src), '2: "Confront the Source" (secret jump intel) is always offered and stays a suicide vote');
  check(!r.galAdj(G.at).some(n => n.id === G.base) || G.bf, '2: the secret base is hidden until found');
  { const op = r.options.find(o => o.type !== 'fleet' && o.node !== G.at), tgt = op.node; win(r, op); check(G.at === tgt && G.nodes[tgt].st === 'free' && adjOK(r), `2: winning at ${G.nodes[tgt].name} liberates it and moves the crew there (new neighbours)`); }
  { let lost = 0; for (let i = 0; i < 6; i++) { const nd = G.nodes.find(n => n.st === 'free' && n.id !== G.at); if (!nd) break; nd.thr = 1; r.startMission(Object.assign({}, r.options[0], { type: 'defend', node: nd.id, wormAt: -1, invAt: -1 })); r.endMission(false); if (nd.st === 'kingdom') lost++; break; }
    check(lost === 1, '2: losing a defence mission loses that world to the Kingdom (real consequences)'); }
  // wormhole relocation
  { const r2 = mk(); r2.startMission(Object.assign({}, r2.options[0], { type: 'pirates', wormAt: -1, invAt: -1 })); const at0 = r2.gal.at; r2.events = []; r2.enterWorm();
    check(r2.gal.at !== at0 && !r2.gal.nodes[at0].adj.includes(r2.gal.at) && r2.events.some(e => e[0] === 'wreloc'), `2: a mission wormhole throws the crew across the map (${r2.gal.nodes[at0].name} → ${r2.gal.nodes[r2.gal.at].name})`);
    r2.enemies = []; r2.endMission(true); check(adjOK(r2), '2: after the wormhole the map offers the new adjacent locations'); }
  // ---- 3. secret base: discovery, early raid ----
  { const r3 = mk(), g = r3.gal; g.discP = 1; const nb = g.nodes[g.base].adj.map(j => g.nodes[j]).find(n => n.kind !== 'source'); g.at = nb.id; r3.galDiscover(nb);
    check(g.bf === 1, '3: exploring next to the secret base can reveal it'); r3.makeOptions();
    const raid = r3.options.find(o => o.type === 'cannonbase'); check(!!raid && raid.node === g.base, '3: once found it can be raided early (Raid the Secret Base)');
    r3.startMission(Object.assign({}, raid, { wormAt: -1, invAt: -1 })); check(r3.enemies.some(e => e.type === V.PCANNON), '3: the raid features the unfinished Worldbreaker cannon'); r3.enemies = []; r3.endMission(true);
    check(g.bd === 1, '3: raid won: the base is razed'); r3.startMission(Object.assign({}, r3.options[0], { type: 'finale', kind: 'main', wormAt: -1, invAt: -1 })); r3.enemies = []; r3.endMission(true);
    check(g.arc === 'cannon' && g.rebuilt === 1, '3: (v17) boss beaten with the base already raided: he STILL flees to its ruins and starts his crusade'); }
  // ---- 4. boss flees → planet cannon → allied fleets → Source → peace → galaxy II ----
  { const r4 = mk(), g = r4.gal; r4.startMission(Object.assign({}, r4.options[0], { type: 'finale', kind: 'main', wormAt: -1, invAt: -1 })); r4.enemies = []; r4.events = []; r4.endMission(true);
    check(g.arc === 'cannon' && g.armed && g.bf && r4.events.some(e => e[0] === 'bossflee'), '4: boss defeated before the base was found: he flees to the base and arms the planet cannon');
    const d0 = g.destroyed; r4.galTurn(); r4.galTurn(); check(g.destroyed >= d0 + 2 && g.nodes.filter(n => n.st === 'destroyed').length + (g.pk || 0) - g.nodes.filter(n => n.st === 'destroyed' && n.sys && !n.sys.dead).length >= g.destroyed - 0, `4: the armed weapon destroys a world (planet or whole system) every turn (${g.destroyed} destroyed)`);
    const fs_ = r4.options[0]; check(fs_.type === 'cannon' && fs_.kind === 'main' && /FINAL STAND/.test(fs_.title), '4: FINAL STAND is offered first');
    r4.startMission(Object.assign({}, fs_, { wormAt: -1, invAt: -1 })); const aw = r4.allies.filter(a => a.k === 'aw').length;
    check(aw >= 3 && r4.enemies.some(e => e.type === V.PCANNON) && r4.enemies.some(e => e.type === 19), `4: all forces: ${aw} allied warships vs the cannon and the boss`);
    for (let i = 0; i < 400; i++) r4.step(); check(r4.events !== null, '4: Final Stand runs'); r4.enemies = []; r4.endMission(true);
    check(g.arc === 'source' && r4.options[0].type === 'fleet' && r4.options[0].allied >= 3, `4: cannon destroyed → the Source with ${r4.options[0].allied} allied fleets`);
    r4.startMission(Object.assign({}, r4.options[0], { wormAt: -1, invAt: -1 })); const al = r4.allies.filter(a => a.k === 'aw').length, sw = r4.sw ? r4.sw.dead.reduce((a, b) => a + b, 0) : 0;
    check(al >= 3 && sw > 0, `4: the allied armada flies to the Source and has already cut down ${sw} swarm ships`);
    { const rN = mk(); rN.startMission(Object.assign({}, rN.options.find(o => o.type === 'fleet'), { wormAt: -1, invAt: -1 })); const al_ = x => x.sw.dead.filter(d => !d).length, hN = al_(rN), hA = al_(r4); check(hA < hN * 0.6, `4: with the allies the Source is far weaker (${hA} swarm ships left vs ${hN} without them)`); }
    if (r4.mission) { r4.enemies = []; r4.endMission(true); }
    check(g.arc === 'peace' && g.prompt === 'jump' && r4.options.length === 2 && r4.options[0].type === 'jump', '4: peace breaks out → giant wormhole: "Do we go?" vote');
    r4.startMission(r4.options[0]); const g2 = r4.gal;
    check(g2.g === 2 && g2 !== g && r4.phase === 'map' && g2.nodes.length >= 22 && V.GAL[2].boss !== V.GAL[1].boss, `4: we go: ${V.GAL[2].name}, ${g2.nodes.length} locations, a different foe (${V.GAL[2].foe})`);
    check(adjOK(r4) && r4.options.every(o => o.level >= 15), '4: galaxy II missions are harder (higher levels)');
    r4.startMission(Object.assign({}, r4.options[0], { type: 'pirates', wormAt: -1, invAt: -1 })); const hpx = r4.enemies.filter(e => e.type !== 10).map(e => e.mhp / Math.max(1, D.ETYPES[e.type].hp));
    check(r4.mission.emul >= V.G2_EN - 0.01 || hpx.some(x => x > 1), '4: galaxy II enemies are tougher'); r4.enemies = []; r4.endMission(true);
    r4.startMission(Object.assign({}, r4.options[0], { type: 'finale2', kind: 'main', wormAt: -1, invAt: -1 })); check(r4.enemies.some(e => e.type === V.EMPRESS), "4: galaxy II boss is Empress Vyx'tal (Sylith, a different species)");
    const T4 = tap(r4); r4.ship.inv = 1e9; r4.ship.hull = r4.ship.hm = 1e6; const em = r4.enemies.find(e => e.type === V.EMPRESS); for (let i = 0; i < 420; i++) { r4.ship.x = em.x; r4.ship.y = em.y + 900; r4.step(); } check(T4.some(e => e[0] === 'spore') && T4.some(e => e[0] === 'glash'), '4: the Empress has her own attacks (spore spiral / gravity lash)');
    r4.enemies = []; r4.endMission(true); check(g2.arc === 'cannon' && V.GAL[2].weapon === 'Sun Crusher', '4: she flees to her secret base where the Sun Crusher is being built');
    r4.startMission(Object.assign({}, r4.options[0], { wormAt: -1, invAt: -1 })); check(r4.enemies.some(e => e.type === V.CRUSHER), '4: galaxy II Final Stand vs the Sun Crusher'); }
  // ---- 5. neutral creatures: infest, hive, spread, Kingdom suppression ----
  { const r5 = mk(), g = r5.gal; r5.v13Init(); let sp = 0, sup = 0, mx = 0; const cap = Math.max(2, Math.floor(g.nodes.length * 0.15));
    for (const n of g.nodes.filter(n => n.kind !== 'source' && n.kind !== 'secret').slice(0, 10)) n.inf = 0;
    for (let i = 0; i < 40; i++) { r5.events = []; r5.galTurn(); sp += r5.events.filter(e => e[0] === 'spread' || e[0] === 'infest').length; sup += r5.events.filter(e => e[0] === 'suppress').length; mx = Math.max(mx, g.nodes.filter(n => n.inf >= 0).length); }
    check(sp > 0, `5: creatures infest and spread across the map (${sp} spreads in 40 turns)`);
    check(sup > 0 && mx <= cap, `5: the Kingdom always suppresses them (${sup} purges, never more than ${cap} infested worlds)`);
    const nd = g.nodes.find(n => n.kind === 'planet' && n.st === 'kingdom' && n.adj.some(j => !['source', 'secret'].includes(g.nodes[j].kind))); nd.inf = 1; g.at = nd.adj.find(j => !['source', 'secret'].includes(g.nodes[j].kind) && g.nodes[j].st !== 'destroyed'); r5.makeOptions(); const ex = r5.options.find(o => o.node === nd.id && o.type === 'exterm');
    check(!!ex && ex.type === 'exterm', '5: an infested neighbour offers an extermination mission');
    r5.startMission(Object.assign({}, ex, { wormAt: -1, invAt: -1 })); check(r5.enemies.some(e => e.type === V13.HIVE), '5: the infested world has a hive'); }
  { const r6 = mk(); r6.startMission(Object.assign({}, r6.options[0], { type: 'pirates', level: 30, wormAt: -1, invAt: -1 })); r6.v13Init(); r6.ship.inv = 1e9;
    const k = r6.addEnemy(7, r6.ship.x + 2000, r6.ship.y, 8, 'dom', true); k.static = 1; const c = r6.addEnemy(V13.CRE, k.x + 300, k.y, 30, 'cre', true); c.race = 0; c.fac = 'cre'; c.static = 1; c.hp = c.mhp = c.mhp * 20; const h0 = c.hp; const T6 = tap(r6);
    for (let i = 0; i < 90; i++) r6.step(); check(c.hp < h0 && T6.some(e => e[0] === 'kf'), `5: Kingdom ships fight even a hugely powerful creature (${Math.round(h0)} → ${Math.round(c.hp)} hp)`); }
  // ---- client hooks ----
  check(/function galDraw/.test(gjs) && /DO WE GO\?/.test(gjs) && /out of range/i.test(gjs) && /ESPR\.empress/.test(gjs) && /ESPR\.suncrusher/.test(gjs) && /ESPR\.pcannon/.test(gjs) && /ASPR\.aw/.test(gjs), 'client: galaxy map, "Do we go?" wormhole, new boss/superweapon sprites, allied warships');
  // ---- live ----
  try { const h = await (await fetch(BASE + '/health')).json(); check(h.v >= 15, '/health reports v 15'); } catch (e) { check(false, '/health ' + e.message); }
  try {
    const puppeteer = require('puppeteer-core'); const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1280, height: 860 });
    await p.goto(BASE + '/?room=V15T' + Math.floor(Math.random() * 9000)); await p.waitForSelector('#prefroles [data-r="0"]'); await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1500);
    await p.evaluate(() => TSS.send({ t: 'start' })); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 20000 }); await p.evaluate(() => TSS.send({ t: 'ready', v: 1 }));
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map' && TSS.v15.GAL.gx, { timeout: 20000 }); await sleep(800);
    const st = await p.evaluate(() => { const g = TSS.v15.GAL.gx, c = document.getElementById('galaxy'); return { n: g.n.length, has: !!c && c.width >= c.clientWidth && Math.abs(c.width / c.height - 1000 / 620) < 0.01, at: g.at, adj: g.n.filter(n => n[6] & 8).map(n => n[0]) }; });
    check(st.has && st.n >= 18 && st.adj.length >= 1, `live: galaxy map canvas shows ${st.n} locations, ${st.adj.length} adjacent`);
    const C = await p.evaluate(() => { const f = TSS.v15.famCol; return { yel: [0, 3, 7, 11].map(v => f('yel', v, 0.5)), red: [0, 3, 7, 11].map(v => f('red', v, 0.5)), org: [0, 3, 7, 11].map(v => f('org', v, 0.5)), ion: [0, 5, 11].map(v => f('ion', v, 0.5)), grn: [0, 0.25, 0.5, 0.75, 1].map(t => f('grn', 0, 0.5, t)) }; });
    const inH = (a, lo, hi) => a.every(c => { const h = hue(c)[0]; return lo < hi ? h >= lo && h <= hi : h >= lo || h <= hi; });
    check(inH(C.yel, 38, 64) && inH(C.red, 340, 14) && inH(C.org, 16, 38), `live: nose shades are yellow, right shades red, left shades orange (${C.yel[0]} ${C.red[0]} ${C.org[0]})`);
    check(inH(C.ion, 185, 210) && C.ion.every(c => hue(c)[1] > 0.62), `live: ion shots are light blue (${C.ion.join(' ')})`);
    const gl = C.grn.map(c => hue(c)); check(inH(C.grn, 70, 130) && gl.every((h, i) => !i || h[1] > gl[i - 1][1]) && gl[3][2] > gl[0][2] * 2, `live: enemy greens get brighter & more intense with power (${C.grn.join(' ')})`);
    const far = await p.evaluate(() => { const g = TSS.v15.GAL.gx, s = TSS.snap; const n = g.n.find(n => !(n[6] & 8) && n[0] !== g.at && !s.opts.some(o => o.node === n[0])); return n && n[0]; });
    const clickNode = id => p.evaluate(id => { const c = document.getElementById('galaxy'), n = TSS.v15.GAL.gx.n.find(q => q[0] === id), r = c.getBoundingClientRect(), q = TSS.v15.galPt ? TSS.v15.galPt(id) : { x: r.left + n[3] * r.width / 1000, y: r.top + n[4] * r.height / 620 }; const ev = t => c.dispatchEvent(new MouseEvent(t, { clientX: q.x, clientY: q.y, bubbles: true })); ev('mousemove'); ev('click'); }, id);
    const zoom = async (m, id) => { if (await p.evaluate(() => !!TSS.v15.galLevel)) { await p.evaluate((m, id) => { const V = TSS.v15, n = V.GAL.gx.n.find(q => q[0] === id); if (m === 'all' && n) { V.GV.sec = n[9]; V.galLevel('sec'); } else V.galLevel('sys', true); }, m, id); await sleep(500); } else if (await p.evaluate(() => !!TSS.v15.galZoom)) { await p.evaluate(m => TSS.v15.galZoom(m), m); await sleep(1500); } };
    const my0 = await p.evaluate(() => TSS.snap.my); if (far != null) { await zoom('all', far); await clickNode(far); await sleep(400); check(await p.evaluate(() => Object.keys(TSS.snap.votes || {}).length === 0 && typeof TSS.snap.my !== 'string'), 'live: clicking a far-away location does not vote (adjacent only)'); }
    const tgt = await p.evaluate(() => { const o = TSS.snap.opts.find(o => o.type !== 'fleet' && o.node != null && o.node !== TSS.v15.GAL.gx.at); return o && [o.node, o.id]; });
    await zoom('near'); await clickNode(tgt[0]); await sleep(500); check(await p.evaluate(id => TSS.snap.my === id || TSS.snap.ph !== 'map', tgt[1]), 'live: clicking an adjacent location votes for its mission');
    check(errs.length === 0, 'live: no page errors' + (errs.length ? ': ' + errs.join(' | ') : '')); await b.close();
  } catch (e) { check(false, 'live client: ' + e.message); }
  console.log(ok ? 'ALL V15 TESTS PASSED' : 'SOME V15 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
