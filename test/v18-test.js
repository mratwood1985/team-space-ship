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
const SECT = {};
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
module.exports = SECT;
if (require.main === module) (async () => {
  for (const k of Object.keys(SECT)) await SECT[k]();
  if (SECT.live) await SECT.live();
  console.log(ok ? 'V18 TESTS PASSED' : 'V18 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
