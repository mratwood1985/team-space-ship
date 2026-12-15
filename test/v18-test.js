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
module.exports = SECT;
if (require.main === module) (async () => {
  for (const k of Object.keys(SECT)) await SECT[k]();
  if (SECT.live) await SECT.live();
  console.log(ok ? 'V18 TESTS PASSED' : 'V18 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
