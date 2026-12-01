// v12: version bump + renderer caches still present, full quality by default
const fs = require('fs');
const path = require('path');
const D = require('../public/defs.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true;
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
(async () => {
  const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  check(D.VERSION === 12, 'VERSION is 12 (' + D.VERSION + ')');
  check(/function drawStars/.test(gjs) && /STARS/.test(gjs), 'starfield is batched by color');
  check(/radarBg/.test(gjs), 'radar disc is cached and redrawn with a live sweep');
  check(/partPool/.test(gjs) && /IBUF/.test(gjs), 'particles and interpolation reuse objects');
  check(/QUAL/.test(gjs) && /parts: 1500/.test(gjs) && /fpsNow < 40/.test(gjs), 'auto-scaler defaults to 1500 particles and only kicks in below 40 FPS');
  check(/qualTick/.test(gjs), 'quality scaler is ticked every frame');
  try {
    const h = await (await fetch(BASE + '/health')).json();
    check(h.v === 12, '/health shows v 12 (local ' + h.v + ')');
    check(h.tickMs !== undefined, '/health reports tickMs');
  } catch (e) { check(false, '/health: ' + e.message); }
  console.log(ok ? 'V12 TESTS PASSED' : 'V12 TESTS FAILED');
  process.exit(ok ? 0 : 1);
})();
