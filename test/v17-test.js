// v17: galaxy -> sector -> star-system maps, places as missions, living war + fog of war, hidden secret base, boss crusade.
//   node test/v17-test.js http://localhost:8091
const fs = require('fs'), path = require('path');
const D = require('../public/defs.js'), V = D.V15, V17 = D.V17;
const { Room } = require('../server.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
const mk = () => { const r = new Room('T' + Math.random().toString(36).slice(2, 6), false); r.phase = 'map'; r.makeOptions(); return r; };
const tap = r => { const L = []; const e0 = r.ev.bind(r); r.ev = (...a) => { L.push(a); e0(...a); }; return L; };
const win = (r, op, over) => { r.startMission(Object.assign({}, op, { wormAt: -1, invAt: -1 }, over || {})); r.enemies = []; r.endMission(true); };
(async () => {
  check(D.VERSION >= 17 && V17 && V17.SUNS && V17.PTYPES, 'defs: VERSION ' + D.VERSION + ', sun + planet catalogues');
  // ---- 1. structure: sectors, systems, planets ----
  { const r = mk(), G = r.gal, sysN = G.nodes.filter(n => n.sys);
    check(G.secs.length >= 4 && G.nodes.every(n => n.sec >= 0 && n.sec < G.secs.length) && G.secs.every(s => G.nodes.some(n => n.sec === s.id)), `1: ${G.secs.length} sectors (${G.secs.map(s => s.name).join(', ')}), every location in one`);
    check(sysN.length >= 8 && G.nodes.some(n => !n.sys), `1: ${sysN.length} star systems + ${G.nodes.length - sysN.length} deep-space sites (nebulas, stations, convoy lanes, patrol sectors)`);
    const ps = [].concat(...sysN.map(n => n.sys.p)), suns = new Set(sysN.map(n => n.sys.sun));
    check(suns.size >= 3 && Object.keys(V17.SUNS).every(k => V17.SUNS[k].c), `1: varied suns (${[...suns].join(', ')})`);
    check(ps.some(p => p.spin < 0) && ps.some(p => Math.abs(p.tilt) > 1.3) && ps.some(p => p.sz >= 18) && ps.some(p => p.sz <= 6) && ps.every(p => p.per > 0 && p.R > 0), `1: ${ps.length} planets: retrograde spinners, some on their sides, giants and dwarfs, each with its own orbit + spin`);
    let rings = 0, gas = 0; for (let i = 0; i < 6; i++) { const q = [].concat(...mk().gal.nodes.filter(n => n.sys).map(n => n.sys.p)); rings += q.filter(p => p.ring).length; gas += q.filter(p => p.ty === 'gas' || p.ty === 'ringed' || p.ty === 'storm').length; }
    check(rings > 0 && gas > 0, `1: gas giants (${gas}) and ringed worlds (${rings}) across galaxies`);
    // ---- 2. places are missions ----
    const loc = r.options.filter(o => o.local);
    check(loc.length >= 1 && loc.every(o => o.node === G.at && o.pl != null && G.nodes[G.at].sys.pl[o.pl] && o.name === G.nodes[G.at].sys.pl[o.pl].name), `2: ${loc.length} local missions sit on places in this system (${loc.map(o => o.name).join(', ')})`);
    check(!r.options.some(o => /^Patrol /.test(o.title || '') && !o.local), '2: no generic "patrol" card any more');
    const jumps = r.options.filter(o => !o.local && o.node != null && o.node !== G.at && G.nodes[o.node].sys); check(jumps.every(o => o.pl != null), '2: jump missions also name the place in the destination system');
    const L = tap(r), op = loc[0], at0 = G.at; win(r, op); check(G.nodes[at0].sys.pl[op.pl].st === 'free' && G.at === at0, '2: winning a local mission frees that place and keeps the crew in the system');
    const jo = r.options.find(o => !o.local && o.node != null && o.node !== G.at && G.nodes[o.node].st !== 'destroyed' && o.type !== 'fleet' && o.type !== 'cannonbase'); const from = G.nodes[G.at];
    win(r, jo); const w = L.find(e => e[0] === 'warp'); check(G.at === jo.node && w && w[1] === (from.sec !== G.nodes[G.at].sec ? 2 : 1), `2: travelling is a warp jump (${w && (w[1] === 2 ? 'hyperjump to another sector' : 'sector jump')})`); }
  // ---- 3. living war + fog ----
  { const r = mk(), G = r.gal, L = tap(r); const k0 = G.kLost + G.rLost, st0 = G.nodes.map(n => n.st + n.inf).join(); let moved = 0; const pos0 = G.fl.map(f => f.at).join(), nf0 = G.fl.length, sum0 = G.fl.reduce((a, f) => a + f.str, 0);
    for (let i = 0; i < 16; i++) r.galTurn(); moved = pos0 !== G.fl.map(f => f.at).join();
    check(moved && (G.kLost + G.rLost > k0 || G.nodes.map(n => n.st + n.inf).join() !== st0 || G.fl.length !== nf0 || G.fl.reduce((a, f) => a + f.str, 0) !== sum0), `3: fleets move and fight every turn on their own (Kingdom losses ${G.kLost}, Resistance losses ${G.rLost})`);
    const s = r.snapshot(), unk = s.gx.n.filter(n => n[2] === 'unk'), far = G.nodes.filter(n => !n.seen && n.id !== G.base && n.id !== G.src);
    check(unk.length >= 5 && unk.every(n => n[1] === '?' && n[5] === 'unk') && far.length === unk.length - 0, `3: ${unk.length} unexplored locations sent dark (no name/kind/state)`);
    const seenFar = G.nodes.find(n => n.seen && !G.live.has(n.id)); if (seenFar) { seenFar.st = seenFar.st === 'free' ? 'kingdom' : 'free'; r._gyJ = ''; r._gxN = 0; const s2 = r.snapshot(); const row = s2.gx.n.find(q => q[0] === seenFar.id); check(row && row[5] === seenFar.k.st && row[5] !== seenFar.st && row[10] === 1, '3: a location out of sensor range shows its LAST-KNOWN state, not the truth'); seenFar.st = seenFar.k.st; }
    const near = G.nodes[G.nodes[G.at].adj[0]]; near.st = near.st === 'free' ? 'kingdom' : 'free'; r._gyJ = ''; r._gxN = 0; const s3 = r.snapshot(); check(s3.gx.n.find(q => q[0] === near.id)[5] === near.st, '3: in sensor range the map shows the true current state');
    check(s3.gx.sec.length === G.secs.length && s3.gx.sec.some(q => q[5] === 0 && q[1] === '?') && s3.gx.hl.length >= 3, '3: galaxy payload: sectors (unexplored ones hidden) + hyperjump lanes'); }
  // ---- 4. the secret base ----
  { const r = mk(), G = r.gal, s = r.snapshot(); const base = G.nodes[G.base];
    check(!G.bf && s.gx.q && !s.gx.n.some(n => n[0] === G.base) && !JSON.stringify(s.gx).includes(base.name) && !/secret base/i.test(JSON.stringify(s.gx.log)), '4: undiscovered base: only a "?" point is sent (no name, no text)');
    check(!/Somewhere on this map a secret base hides/.test(gjs) && !/SECRET JUMP INTEL/.test(gjs), '4: client never calls out the secret base before it is found');
    G.bf = 1; G.at = base.adj[0]; r.makeOptions(); const raid = r.options.find(o => o.type === 'cannonbase');
    check(raid && raid.hard && raid.level >= r.mainDone + 1 + V17.RAID_EARLY.lv && raid.dmul > 1 && raid.emul > 1, `4: raiding it before the boss falls is brutal (Lv ${raid && raid.level}, x${raid && raid.dmul} enemy hull, x${raid && raid.emul} enemies)`);
    win(r, raid); check(G.bd === 1, '4: (an early raid can still win)');
    const L = tap(r); win(r, { id: 'x', kind: 'main', type: 'finale', level: 6, diff: 2, planet: base.pl, node: G.at, mod: 'none' });
    check(G.arc === 'cannon' && G.bf && !G.bd && L.some(e => e[0] === 'bossflee'), '4: the defeated boss flees to the base anyway (ruins re-armed) and starts his crusade');
    r.makeOptions(); const fs_ = r.options.find(o => o.type === 'cannon'); check(fs_ && fs_.level === r.mainDone + 1 + V17.RAID_LATE.lv && fs_.diff === V17.RAID_LATE.diff, `4: after the boss is beaten the base is beatable with a little challenge (Lv ${fs_ && fs_.level}, ${fs_ && D.DIFFS[fs_.diff].n})`);
    const pk0 = G.pk || 0, sk0 = G.sk || 0; let pk = 0, sk = 0, bad = 0; for (let i = 0; i < 10; i++) { const d0 = G.destroyed; r.galTurn(); if (G.destroyed !== d0 + 1) bad++; } pk = (G.pk || 0) - pk0; sk = (G.sk || 0) - sk0;
    check(!bad && pk + sk === 10 && L.some(e => e[0] === 'pkill' || e[0] === 'pdestroy'), `4: the crusade destroys a planet (${pk}) or a whole sun with its system (${sk}) every turn`);
    const r2 = mk(); r2.galJump(); const G2 = r2.gal; G2.bd = 1; G2.at = G2.nodes[G2.base].adj[0]; win(r2, { id: 'y', kind: 'main', type: 'finale2', level: 9, diff: 2, planet: G2.nodes[G2.base].pl, node: G2.at, mod: 'none' });
    check(G2.arc === 'cannon' && G2.rebuilt, '4: galaxy II too: the Empress flees to her Sun Crusher forge'); let s2 = 0; for (let i = 0; i < 8; i++) r2.galTurn(); check((G2.sk || 0) >= (G2.pk || 0), `4: the Sun Crusher mostly crushes whole suns (${G2.sk || 0} systems, ${G2.pk || 0} planets)`); }
  // ---- 5. live client: three map levels ----
  try {
    const puppeteer = require('puppeteer-core'); const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1366, height: 768 });
    await p.goto(BASE + '/?room=V17T' + Math.floor(Math.random() * 9000)); await p.waitForSelector('#prefroles [data-r="0"]'); await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1500);
    await p.evaluate(() => TSS.send({ t: 'start' })); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 20000 }); await p.evaluate(() => TSS.send({ t: 'ready', v: 1 }));
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map' && TSS.v15.GAL.gx, { timeout: 20000 }); await sleep(1800);
    const A = await p.evaluate(() => { const V = TSS.v15, g = V.GAL.gx, o = TSS.snap.opts, on = V.mapOps(g, o); return { mode: V.GV.mode, places: V.GV.hit.filter(h => h.k === 'place').length, gates: V.GV.hit.filter(h => h.k === 'gate').length, opsOn: V.GV.hit.filter(h => h.op).length, all: o.every(q => on.has(q.id)), cards: getComputedStyle(document.getElementById('mcards')).display, pf: V.PF.size, sys: !!g.sys }; });
    check(A.mode === 'sys' && A.sys && A.places >= 2 && A.gates >= 1 && A.pf >= 1, `5: the map opens on the STAR SYSTEM (${A.places} places, ${A.gates} jump gates, ${A.pf} planet sprites rendered)`);
    check(A.all && A.cards === 'none' && A.opsOn >= 2, `5: every mission sits on a place or gate with its info there (card row hidden: ${A.cards})`);
    const key = async k => { await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press(k); await sleep(400); return p.evaluate(() => TSS.v15.GV.mode); };
    const m1 = await key('z'), h1 = await p.evaluate(() => TSS.v15.GV.hit.filter(h => h.k === 'node').length), m2 = await key('z'), h2 = await p.evaluate(() => ({ s: TSS.v15.GV.hit.filter(h => h.k === 'sector').length, n: TSS.v15.GAL.gx.sec.length })), m3 = await key('x'), m4 = await key('x');
    check(m1 === 'sec' && h1 >= 2 && m2 === 'gal' && h2.s === h2.n && m3 === 'sec' && m4 === 'sys', `5: Z zooms out system -> sector (${h1} sites) -> galaxy (${h2.s} sectors), X zooms back in`);
    const fog = await p.evaluate(() => { const g = TSS.v15.GAL.gx; return { unk: g.n.filter(n => n[2] === 'unk').length, dark: g.sec.filter(s => !s[5]).length, q: !!g.q, txt: document.getElementById('galtip').textContent + document.getElementById('map').textContent }; });
    check(fog.unk > 0 && fog.dark > 0 && fog.q && !/secret base/i.test(fog.txt), `5: unexplored space is dark (${fog.unk} locations, ${fog.dark} sectors); the hidden base is only a "?" (no text)`);
    await p.evaluate(() => TSS.v15.galLevel('gal', true)); await sleep(300); const r0 = await p.evaluate(() => TSS.v15.GV.hit.map(h => h.x.toFixed(1)).join()); await sleep(1500); const r1 = await p.evaluate(() => TSS.v15.GV.hit.map(h => h.x.toFixed(1)).join());
    check(r0 !== r1, '5: the galaxy slowly rotates (sector markers move with it)');
    await p.evaluate(() => TSS.v15.galLevel('sys', true)); await sleep(400);
    await p.evaluate(() => TSS.v15.warpStart(2, 'Test Reach', 'Test')); await sleep(500); check(await p.evaluate(() => !!TSS.v15.GV.warp), '5: hyperjump warp transition plays'); await sleep(2000); check(await p.evaluate(() => !TSS.v15.GV.warp), '5: ...and ends by itself (short)');
    const loc = await p.evaluate(() => { const o = TSS.snap.opts.find(q => q.local); return o && o.id; });
    if (loc) { await p.evaluate(id => { const q = TSS.v15.galPt(id), c = document.getElementById('galaxy'); const ev = t => c.dispatchEvent(new MouseEvent(t, { clientX: q.x, clientY: q.y, bubbles: true })); ev('mousemove'); ev('click'); }, loc); await sleep(600);
      check(await p.evaluate(id => TSS.snap.my === id || TSS.snap.ph !== 'map', loc), '5: clicking a place in the system votes for its local mission');
      check(await p.evaluate(() => /click to vote|your vote/.test(document.getElementById('galtip').textContent)), '5: hovering a place shows its full mission card'); }
    check(errs.length === 0, '5: no page errors' + (errs.length ? ': ' + errs.join(' | ') : '')); await b.close();
  } catch (e) { check(false, 'live client: ' + e.message); }
  console.log(ok ? 'ALL V17 TESTS PASSED' : 'SOME V17 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
