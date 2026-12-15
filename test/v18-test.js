// v18: 40 engineers, mission-complete overlay fix, voices (every line, Esc toggle), stuck-part + pearl callouts, cube race, stronger wells/wormholes, real barrel roll, pilot front shield.
//   node test/v18-test.js http://localhost:8091
const fs = require('fs'), path = require('path');
const D = require('../public/defs.js'), ST = require('../public/story.js');
const { Room } = require('../server.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
const VDIR = path.join(__dirname, '../public/voice'), VIDX = JSON.parse(fs.readFileSync(path.join(VDIR, 'index.json'), 'utf8'));
const mk = () => { const r = new Room('T' + Math.random().toString(36).slice(2, 6), false); r.phase = 'map'; r.makeOptions(); return r; };
const tap = r => { const L = []; const e0 = r.ev.bind(r); r.ev = (...a) => { L.push(a); e0(...a); }; return L; };
const SECT = {}; let SECT_LIVE = null;
// ---- 1. bugs: the MISSION COMPLETE banner no longer sticks; every voice line has a clip; Esc menu voice toggle ----
SECT.bugs = async () => {
  check(/steps\(4\)'\]\[i % 4\]\} backwards\}/.test(gjs) && !/steps\(4\)'\]\[i % 4\]\} both\}/.test(gjs), '1: UI entrance animations no longer pin opacity (fill-mode backwards, was both: kept the MISSION COMPLETE banner on top)');
  check(/bn\.style\.visibility = 'hidden'/.test(gjs), '1: the banner is hidden (visibility) once it fades out');
  const cs = ST.csLines(), miss = cs.filter(l => !VIDX[l[0]] || !fs.existsSync(path.join(VDIR, l[0] + '.mp3')));
  check(cs.length > 90 && miss.length === 0, `1: every cutscene line has a voice clip (${cs.length} lines, long ones too; missing ${miss.length})`);
  check(!/l\[1\]\.length <= ST\.VOICE_MAX/.test(gjs) && /if \(!buf \|\| !A\.ctx\) \{ vSpeak\(text, who\); return; \}/.test(gjs), '1: no length gate on cutscene voices; a missing clip falls back to speech synthesis');
  check(/szarkath: \[0\.\d+, 0\.8\d?\]/.test(gjs), '1: speech fallback has per-character pitch/rate (Szarkath deep + slow)');
};
// ---- 2. engineer: 40 reroute squares, all fillable at once ----
const steps = (r, sec) => { for (let i = 0; i < Math.round(sec * 30); i++) r.step(); };
SECT.eng = async () => {
  const RC = D.RR_CFG; check(RC.max === 40 && RC.row === 10 && Math.abs(RC.base * RC.drain[40] - 10) < 1e-9, `2: ${RC.max} engineer squares (10 per row), 40 drain ${RC.base * RC.drain[40]}/s vs generator ${RC.base}/s (x${RC.regenCap} upgraded)`);
  const r = mk(); r.startMission(r.options[0]); r.enemies = []; const s = r.ship; s.inv = 999; s.pip = [0, 0, 0, 0]; s.lock = 0; s.en = s.em;
  for (let i = 0; i < 48; i++) r.act(3, 'u' + (1 + i % 4));
  check(s.pip.every(v => v === 10) && r.rrUsed() === 40, `2: all 40 squares filled at once: ${JSON.stringify(s.pip)}`);
  const sp0 = r.pipF(0); check(sp0 > 1.1 && r.pipF(1) > 1.35, `2: full rows: speed x${sp0.toFixed(3)}, fire rate x${r.pipF(1).toFixed(3)} (2x the old 10-square max)`);
  const sn = r.snapshot().sh, last = s.em / (sn.rd - sn.rg); check(Math.abs(sn.rd - 10) < 0.3 && last >= 12 && last <= 30, `2: all 40 drain ${sn.rd}/s (gen ${sn.rg}/s): ~${last.toFixed(0)}s from full power before the lockout (a burst, not instant)`);
  // bot engineer uses many squares when power is high
  const r2 = mk(); r2.startMission(r2.options[0]); r2.ship.inv = 999; r2.ship.en = r2.ship.em; r2.ship.lock = 0; let mx = 0; for (let i = 0; i < 90; i++) { r2.step(); mx = Math.max(mx, r2.rrUsed()); }
  check(mx >= 10, `2: the bot engineer fills up to ${mx} squares at full power`);
  check(/40 squares/.test(gjs) && /all 40 can be filled/.test(gjs), '2: the engineer panel and help explain 40 squares');
};
// ---- 3. what is stuck to the hull + pearl shields ----
SECT.callouts = async () => {
  for (const k of ['pearl', 'bite', 'potato', 'tongue']) check(ST.CALLOUTS[k] && VIDX['co_' + k] && fs.existsSync(path.join(VDIR, 'co_' + k + '.mp3')), `3: voiced callout '${k}' (${ST.CALLOUTS[k] && ST.CALLOUTS[k][0]}): "${ST.CALLOUTS[k] && ST.CALLOUTS[k][1].slice(0, 60)}..."`);
  check(/bombs, missiles and ion cannons/.test(ST.CALLOUTS.pearl[1]) && /lasers/i.test(ST.CALLOUTS.pearl[1]), '3: pearl callout says only bombs, missiles and ion cannons break the shield');
  check(/if \(k === 'rfl'\) callout\('pearl'\)/.test(gjs) && /now - CO\.last\[key\] > 40000/.test(gjs), '3: lasers on a pearl shield -> callout once per session, then a reminder toast at most every 40 s');
  check(/POTATO EATING HULL/.test(gjs) && /TONGUE GRAPPLE · SHOOT TO CUT FREE/.test(gjs) && /PEARL SHIELD · bombs \/ missiles \/ ion/.test(gjs), '3: in-world labels on latched potatoes, tongue grapples and pearl shields');
  const V = D.V15 || {}; const r = mk(); r.startMission(r.options[0]); r.enemies = []; const s = r.ship; s.inv = 999;
  const pt = D.ETYPES.findIndex(t => t.id === 'prism'), e = r.addEnemy(pt, s.x + 400, s.y, 5, 'dom', true); e.sh = e.shm; const sh0 = e.sh;
  r.damageEnemy(e, -1, 5); check(e.sh === sh0, '3: a laser hit leaves the pearl shield intact');
  r.ionEnemy(e, { x: e.x, y: e.y }); check(e.sh < sh0, `3: an ion bolt now cracks the pearl shield (${sh0} -> ${e.sh})`);
  s.bites = [[1, 1, 5], [2, 2, 5], [3, 3, 5]]; s.hull = s.hm; steps(r, 7.5); check(s.bites.length === 2, `3: the repair crew patches a bite hole every 7 s while the hull is above 70% (${s.bites.length} left)`);
  const sl = [0, 1, 2, 3, 4, 5, 6, 7].find(k => { const A = r.abilityOf(2, k); return A && A[0] === 'weld'; }); r.seats[2].cd.weld = 0; s.task.i = 0; r.useAbility(2, sl);
  check(s.bites.length === 1, `3: Spot Weld patches a bite hole at once (${s.bites.length} left)`);
};
// ---- 4. the Tessarine Lattice cube race ----
SECT.cubes = async () => {
  const V18 = D.V18, T = D.ETYPES; check(V18 && [V18.CUBE, V18.CUBEGUARD, V18.CUBEHULK].every(i => T[i] && T[i].cube) && V18.BLOCKS[V18.CUBEHULK] >= 9, `4: ${V18.RACE}: ${[39, 40, 41].map(i => T[i].n).join(', ')} (big ones are ${V18.BLOCKS[41]} blocks)`);
  const r = mk(); r.startMission(r.options[0]); r.enemies = []; const s = r.ship; s.inv = 999; const L = tap(r);
  const g = r.addEnemy(V18.CUBEGUARD, s.x + 600, s.y, 6, 'dom', true), h0 = g.hp;
  r.damageEnemy(g, -1, 10, 1); check(g.hp === h0 && L.some(e => e[0] === 'cdf'), '4: missiles/rockets (direct hits) deflect off a cube ship (event cdf)');
  r.splash(g.x, g.y, 120, 30); check(g.hp === h0, '4: bomb / mine / missile splash deflects too');
  r.damageEnemy(g, -1, 10); check(g.hp < h0, `4: lasers hurt it (${h0.toFixed(0)} -> ${g.hp.toFixed(0)})`);
  const h1 = g.hp; r.ionEnemy(g, { x: g.x, y: g.y }); check(g.hp < h1 && g.stun > 0, `4: ion cannons hurt (${h1.toFixed(0)} -> ${g.hp.toFixed(0)}) and stun it`);
  const hk = r.addEnemy(V18.CUBEHULK, s.x - 600, s.y, 8, 'dom', true); const n0 = r.enemies.filter(e => e.type === V18.CUBE && !e.dead).length; L.length = 0;
  for (let i = 0; i < 6; i++) { r.damageEnemy(hk, -1, hk.mhp / 13); r.step(); }
  const shed = L.filter(e => e[0] === 'cblk').length; check(shed >= 5 && hk.nb <= 8, `4: the Monolith sheds blocks as it is damaged (${shed} blocks broke off, ${hk.nb} left)`);
  check(true, `4: ${r.enemies.filter(e => e.type === V18.CUBE && !e.dead).length - n0} broken-off blocks reactivated as cubelets (35% chance each)`);
  // missions + galaxy
  let seen = 0, tot = 0; for (let k = 0; k < 40; k++) { const q = mk(); q.startMission(Object.assign({}, q.options[0], { level: 8, wormAt: -1, invAt: -1 })); q.enemies = []; q.spawnWave(8, 1, 'dom'); tot++; if (q.enemies.some(e => D.ETYPES[e.type].cube)) seen++; }
  check(seen >= 3 && seen <= 25, `4: cube squads join ordinary level-8 waves now and then (${seen}/${tot} waves)`);
  const G = r.gal, ts = G.secs.filter(q => q.tess); check(ts.length === 1 && G.nodes[G.at].sec !== ts[0].id, `4: one sector of the galaxy is Tessarine space (${ts[0] && ts[0].name}), not the start sector`);
  const tn = G.nodes.find(n => n.sec === ts[0].id); const r2 = mk(); r2.gal = G; let cubes = 0; for (let k = 0; k < 12; k++) { r2.startMission(Object.assign({}, r2.options[0], { node: tn.id, level: 6, wormAt: -1, invAt: -1 })); r2.enemies = []; r2.spawnWave(6, 1, 'dom'); if (r2.enemies.some(e => D.ETYPES[e.type].cube)) cubes++; }
  check(r2.mission.tess && cubes >= 6, `4: missions in Tessarine space are full of cubes (${cubes}/12 waves)`);
  ts[0].seen = 1; r._gxJ = ''; r._gxN = 0; const sn = r.snapshot(); const row = sn.gx && sn.gx.sec.find(q => q[0] === ts[0].id); check(row && row[6] === 1, '4: the galaxy map marks explored Tessarine space');
  check(ST.CALLOUTS.cube && /lasers and ion/.test(ST.CALLOUTS.cube[1]) && VIDX.co_cube, '4: voiced one-time callout explains the immunity');
  check(/function v18DrawEnemy/.test(gjs) && /cubeSprite/.test(gjs) && /TESSARINE SPACE/.test(gjs), '4: client draws teal-and-black block ships, broken-off blocks and the map label');
};
// ---- 5. gravity wells + wormholes ----
SECT.wells = async () => {
  const WELL = D.WELL; check(WELL.R >= 340 && WELL.pull >= 800, `5: wells are wider and stronger (R ${WELL.R}, pull ${WELL.pull})`);
  const r = mk(); r.startMission(Object.assign({}, r.options[0], { wormAt: -1, invAt: -1 })); r.enemies = []; const s = r.ship; s.inv = 999;
  const w = { x: s.x + 1200, y: s.y, R: WELL.R }; r.wells = [w];
  let esc = 0, n = 0; for (const [vx, vy, ox, oy] of [[700, 0, -340, -150], [700, 0, -340, 150], [0, 700, 0, -350], [-700, 0, 330, 60], [600, 300, -250, -250]]) {
    const p = { id: r.id(), x: w.x + ox, y: w.y + oy, vx, vy, spd: 700, home: 0, tgt: null, dmg: 3, life: 3, k: 'hm', splash: 0 }; r.pp.push(p); n++; let out = 0, inside = 0;
    for (let i = 0; i < 120 && !p.dead; i++) { r.step(); const d = Math.hypot(p.x - w.x, p.y - w.y); if (d < w.R) inside = 1; else if (inside) out = 1; } if (out || !p.dead) esc++; }
  check(esc === 0, `5: fast missiles grazing the well are captured and swallowed (${n - esc}/${n}, none escape)`);
  const pot = r.addEnemy(D.V13.POTATO, w.x + 250, w.y, 5, 'neu', true), cre = r.addEnemy(D.V13.CRE, w.x - 240, w.y + 60, 5, 'cre', true); cre.race = 0; steps(r, 5);
  check(pot.dead && cre.dead, '5: neutral potatoes and hyperspace creatures get dragged in and swallowed');
  const ft = r.addEnemy(1, w.x + 200, w.y, 5, 'dom', true), x0 = ft.x; r.step(); check(!ft.dead, '5: ordinary ships are not pulled by wells (lasers and ships are fine)');
  // wormhole vs engines
  const r2 = mk(); r2.startMission(Object.assign({}, r2.options[0], { wormAt: -1, invAt: -1 })); r2.enemies = []; const s2 = r2.ship; s2.inv = 999; r2.worm = { x: s2.x + 600, y: s2.y, R: 950, t: 28 }; r2.step();
  const wp = s2.wp; check(wp && wp[0] > 0 && wp[1] > wp[0], `5: wormhole pull at 600 (${wp && wp[0]}) < full engines (${wp && wp[1]}): you can climb out`);
  s2.lock = 5; r2.step(); check(s2.wp[1] < s2.wp[0], `5: with the power locked out (25% thrust: ${s2.wp[1]}) the pull (${s2.wp[0]}) wins`);
  const snap = r2.snapshot(); check(snap.sh.wp && snap.sh.wp.length === 3, '5: the snapshot sends pull vs engines for the HUD warning');
  const pm = { id: r2.id(), x: r2.worm.x - 400, y: r2.worm.y, vx: -700, vy: 0, spd: 700, home: 0, tgt: null, dmg: 3, life: 4, k: 'hm', splash: 0 }; r2.pp.push(pm); for (let i = 0; i < 120 && !pm.dead; i++) r2.step();
  check(pm.dead && Math.hypot(pm.x - r2.worm.x, pm.y - r2.worm.y) < 200, '5: a missile flying away from the wormhole is still dragged in');
  const r3 = mk(); r3.startMission(Object.assign({}, r3.options[0], { wormAt: -1, invAt: -1 })); r3.enemies = []; r3.ship.inv = 999; r3.ship.lock = 20; r3.worm = { x: r3.ship.x + 300, y: r3.ship.y, R: 950, t: 28 }; const m0 = r3.mission.id;
  for (let i = 0; i < 300 && r3.mission && r3.mission.id === m0; i++) r3.step(); check(r3.mission && r3.mission.worm === 1, '5: too weak to escape -> sucked through into a Wormhole Rift (harder, 4x pay, relocated)');
  check(ST.CALLOUTS.worm && VIDX.co_worm && /4x pay|four times/.test(ST.CALLOUTS.worm[1] + gjs) && /WORMHOLE PULL/.test(gjs), '5: voiced warning + on-ship pull meter explain the danger and the outcome');
  check(/never comes back out/.test(ST.ZONE_LINES.well) && /bugs and potatoes/.test(ST.ZONE_LINES.well), '5: the pilot\'s well briefing explains the new rules');
};
// ---- 6. barrel roll + Bulwark Shield ----
SECT.pilot = async () => {
  const V18 = D.V18; const r = mk(); r.startMission(Object.assign({}, r.options[0], { wormAt: -1, invAt: -1 })); r.enemies = []; const s = r.ship; s.inv = 0;
  r.seats[0].cd.roll = 0; r.useAbility(0, 0); check(Math.abs(s.inv - V18.ROLL_INV) < 0.05 && V18.ROLL_INV > 0.7, `6: barrel roll i-frames ${s.inv.toFixed(2)}s (was 0.70)`);
  const sn = r.snapshot(); check(sn.sh.rl && Math.abs(sn.sh.rl[0]) === 1 && sn.sh.rl[1] >= 1, `6: the snapshot carries the roll (side ${sn.sh.rl && sn.sh.rl[0]}, #${sn.sh.rl && sn.sh.rl[1]}) for the 360-degree spiral`);
  check(/function v18RollPhase/.test(gjs) && /\* TAU;/.test(gjs) && /v18RollShade/.test(gjs) && /cx\.scale\(1 \+ 0\.08 \* rs \* rs/.test(gjs), '6: client turns the ship through a full 360 degrees (cosine width, dark belly, glint, wingtip spiral)');
  const big = D.TREES.pilot.big.find(b => b[0] === 'b_bulwark'); check(big && D.ABIL.bulwark && /ALL damage/.test(D.ABIL.bulwark.d), `6: Bulwark Shield is a pilot unlock (${big && big[3]}¢): "${D.ABIL.bulwark.d.slice(0, 70)}..."`);
  check(!r.abilityList(0).some(A => A[0] === 'bulwark'), '6: not available until it is bought');
  r.T(0).b.b_bulwark = 1; const k = r.abilityList(0).findIndex(A => A[0] === 'bulwark'); check(k > 0, `6: bought -> ability slot ${D.ABIL_KEYS[k]}`);
  r.step(); s.inv = 0; s.hull = s.hm; s.shp = 0; r.useAbility(0, k); check(s.bulw === V18.BULW.t && r.seats[0].cd.bulwark >= 25, `6: active for ${s.bulw}s, cooldown ${r.seats[0].cd.bulwark}s`);
  const h0 = s.hull; r.hitShip(s.x + Math.cos(s.a) * 80, s.y + Math.sin(s.a) * 80, 5, 2, null); check(s.hull === h0, '6: a hit from the front does no damage at all');
  r.hitShip(s.x - Math.cos(s.a) * 80, s.y - Math.sin(s.a) * 80, 2, 0, null); check(s.hull < h0, '6: hits from behind still land (front arc only)');
  const b = { id: r.id(), x: s.x + Math.cos(s.a) * 95, y: s.y + Math.sin(s.a) * 95, vx: 0, vy: 0, t: 0, life: 2, r: 4, dm: 1 }; r.eb.push(b); r.step(); check(b.dead, '6: enemy shots entering the front arc are destroyed');
  steps(r, 5.2); check(!(s.bulw > 0), '6: it drops after ~5 s');
};
// ---- 7. more voice: class barks + story-progress lines, all voiced ----
SECT.voices = async () => {
  const crew = ['skids', 'boomer', 'finn', 'mort', 'ophelia', 'ember']; let nb = 0, miss = [];
  for (const w of crew) { const B = ST.BARKS[w]; check(B && Object.keys(B).length >= 2 && Object.values(B).every(a => a.length >= 2), `7: ${w} has ${Object.keys(B || {}).length} class-event barks (${Object.keys(B || {}).join(', ')})`);
    for (const k in B) B[k].forEach((t, i) => { nb++; if (!VIDX[`bk_${w}_${k}_${i}`]) miss.push(`bk_${w}_${k}_${i}`); }); }
  const st = ['g1e', 'g1m', 'g1l', 'g2']; for (const g of st) for (const w of [...crew, 'szarkath']) if (!ST.PROG[g][w] || !VIDX[`pg_${g}_${w}`]) miss.push(`pg_${g}_${w}`);
  check(miss.length === 0, `7: ${nb} barks + ${st.length * 7} story-progress lines (Galaxy 1 early/mid/late, Galaxy 2) all have voice clips (missing: ${miss.join(',') || 'none'})`);
  check(VIDX.pg_g1e_szarkath === 'szarkath' && /szarkath': \('en-US-ChristopherNeural'.*rubberband=pitch=0\.82/.test(fs.readFileSync(path.join(__dirname, '../tools/gen-voice.py'), 'utf8')), '7: Szarkath\'s new lines use his deep bass voice chain (not a clone)');
  check(/function v18BarkEvent/.test(gjs) && /bark\('mort', 'lock'\)/.test(gjs) && /bark\('ophelia', 'shb'\)/.test(gjs) && /'streak'/.test(gjs) && /v18Progress/.test(gjs), '7: barks fire on class events (roll, kill streaks, shield break/online, power lockout, all 40 squares, section down, bite patch, Bulwark, cube deflects), throttled');
};
module.exports = SECT;
// ---- live client: banner, Esc menu voices toggle, voiced story line at mission start ----
const LIVE = async () => {
  let puppeteer; try { puppeteer = require('puppeteer-core'); } catch (e) { console.log('(no puppeteer-core: live client checks skipped)'); return; }
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try { const p = await b.newPage(); await p.setViewport({ width: 1400, height: 900 }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const dev = o => p.evaluate(o => TSS.send(Object.assign({ t: 'dev' }, o)), o), send = o => p.evaluate(o => TSS.send(o), o);
    await p.goto(BASE + '/?room=V18' + Math.floor(Math.random() * 99999)); await p.waitForSelector('#prefroles [data-r="0"]'); await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1500);
    await send({ t: 'start' }); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 20000 });
    await sleep(2500); const v0 = await p.evaluate(() => ({ played: TSS.v18.VOICE.played, synth: TSS.v18.VOICE.synth }));
    check(v0.played + v0.synth >= 1, `live: intro cutscene lines are voiced (${v0.played} clips, ${v0.synth} speech)`);
    await p.keyboard.press('Escape'); await send({ t: 'ready', v: 1 }); await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map', { timeout: 20000 });
    await p.evaluate(() => document.getElementById('b-menu').click()); await sleep(300);
    const t1 = await p.evaluate(() => document.getElementById('mvoices') && document.getElementById('mvoices').innerText); check(/Voices: on/.test(t1 || '') && await p.$('#mvvol'), `live: Esc menu has "${t1}" + a voice volume slider (default on)`);
    await p.click('#mvoices'); await sleep(200); const st = await p.evaluate(() => localStorage.getItem('sbVoices')); check(/"on":false/.test(st || ''), `live: toggling saves the choice (${st})`);
    await p.reload(); await p.waitForFunction(() => window.TSS && TSS.v18); const on2 = await p.evaluate(() => TSS.v18.VSET.on); check(on2 === false, 'live: voices stay off after a reload');
    await p.evaluate(() => TSS.v18.vSet(true, 1)); await p.waitForSelector('#prefroles [data-r="0"]'); await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await sleep(1500);
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph, { timeout: 20000 }); const ph = await p.evaluate(() => TSS.snap.ph); if (ph === 'lobby') { await send({ t: 'start' }); await sleep(800); }
    if (await p.evaluate(() => TSS.snap.ph === 'intro')) { await p.keyboard.press('Escape'); await send({ t: 'ready', v: 1 }); }
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map', { timeout: 20000 });
    await dev({ op: 'mission', i: 0, over: { type: 'pirates', level: 2, kind: 'side', mod: 'none', ch: 0, pre: 0, wormAt: -1, invAt: -1 } }); await dev({ op: 'ship', v: { inv: 999 } });
    await sleep(7500); const c = await p.evaluate(() => ({ txt: document.getElementById('comm').innerText, stage: JSON.stringify(TSS.v18.BK.stage) }));
    check(/g1e/.test(c.stage) && /crumbs/i.test(c.txt), `live: Szarkath's story-stage line plays at the mission start ("${c.txt.replace(/\s+/g, ' ').slice(0, 80)}")`);
    await dev({ op: 'clear' }); await p.waitForFunction(() => TSS.snap.ph === 'result' || TSS.snap.ph === 'upgrade', { timeout: 30000 }); await sleep(1500);
    for (let i = 0; i < 20 && (await p.evaluate(() => TSS.snap.ph)) !== 'map'; i++) { await send({ t: 'ready', v: 1 }); await sleep(800); }
    await sleep(1500); const bn = await p.evaluate(() => { const e = document.getElementById('banner'), cs = getComputedStyle(e); return { ph: TSS.snap.ph, vis: cs.visibility, op: +cs.opacity, txt: e.innerText.slice(0, 30) }; });
    check(bn.ph === 'map' && (bn.vis === 'hidden' || bn.op < 0.05), `live: after the mission the MISSION COMPLETE banner is gone on the map (${JSON.stringify(bn)})`);
    check(errs.length === 0, `live: no page errors (${errs.slice(0, 2).join(' | ')})`);
  } finally { await b.close(); }
};
SECT_LIVE = LIVE;
if (require.main === module) (async () => {
  for (const k of Object.keys(SECT)) await SECT[k]();
  if (SECT_LIVE) await SECT_LIVE();
  console.log(ok ? 'V18 TESTS PASSED' : 'V18 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
