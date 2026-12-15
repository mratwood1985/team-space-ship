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
module.exports = SECT;
if (require.main === module) (async () => {
  for (const k of Object.keys(SECT)) await SECT[k]();
  if (SECT.live) await SECT.live();
  console.log(ok ? 'V18 TESTS PASSED' : 'V18 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
