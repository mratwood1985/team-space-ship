// v14 variety update: >= 10 variants for every sound and every animation, >= 10 new music tracks, no-repeat picking.
//   node test/v14-test.js http://localhost:8091
const fs = require('fs'), path = require('path');
const D = require('../public/defs.js'), V = require('../public/variety.js');
const BASE = process.argv[2] || 'http://localhost:8091';
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };
const gjs = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
(async () => {
  check(D.VERSION >= 14, 'VERSION 14+');
  // ---- manifest: sounds
  const sk = Object.keys(V.SFX_KEYS);
  const sfxObj = gjs.slice(gjs.indexOf('const SFX = {'), gjs.indexOf('};', gjs.indexOf('const SFX = {'))).match(/^  (\w+)\(/gm).map(x => x.trim().slice(0, -1));
  const sfxFns = new Set(sfxObj.concat([...gjs.matchAll(/SFX\.(\w+) = function/g)].map(m => m[1])));
  const missing = [...sfxFns].filter(k => !sk.some(x => x === k || x.startsWith(k + ':')));
  check(missing.length === 0, `every SFX function (${sfxFns.size}) has manifest keys${missing.length ? ' (missing ' + missing + ')' : ''}`);
  for (const g of ['laser:1', 'laser:2', 'laser:1.5', 'laser:5', 'laser:7', 'elaser:0', 'elaser:1', 'elaser:ion', 'boom:0', 'boom:4']) check(sk.includes(g), 'per gun type / size key ' + g);
  const evCodes = new Set([...gjs.matchAll(/k === '(\w+)'/g)].map(m => m[1]));
  const soundEv = [...evCodes].filter(k => { const re = new RegExp(`k === '${k}'[^\\n]*?(tone|noise)\\(`); return re.test(gjs); });
  const evMiss = soundEv.filter(k => V.sfxKeyForEvent(k) === 'misc');
  check(evMiss.length === 0, `every event with an inline sound (${soundEv.length}) has its own sound key${evMiss.length ? ' (missing ' + evMiss + ')' : ''}`);
  let sfxBad = 0; for (const k of sk) { const vs = Array.from({ length: V.NV }, (_, i) => V.sfxVariant(k, i)); const sig = new Set(vs.map(v => [v.n, v.wave && JSON.stringify(v.wave), v.lp > 0, v.hp, v.bp, v.det > 0, v.sub, v.rev, v.drive, v.oct, v.click, v.vib > 0, v.breath].join('|'))); if (sig.size < 10) sfxBad++; }
  check(sk.length >= 70 && sfxBad === 0, `${sk.length} sound keys x ${V.NV} structurally different variants (waveform / pitch envelope / filter / layers / noise), not just pitch jitter`);
  check(V.SFX_PROFILES.length >= 10 && new Set(V.SFX_PROFILES.map(p => p.n)).size === V.SFX_PROFILES.length, V.SFX_PROFILES.length + ' sound profiles: ' + V.SFX_PROFILES.map(p => p.n).join(', '));
  // ---- manifest: animations
  const vk = Object.keys(V.VFX_KEYS);
  let vfxBad = 0; for (const k of vk) { const vs = Array.from({ length: V.NV }, (_, i) => V.vfxVariant(k, i)); if (new Set(vs.map(v => v.pal)).size < 10 || new Set(vs.map(v => v.pat)).size < 10 || new Set(vs.map(v => v.acc)).size < 10) vfxBad++; }
  check(vk.length >= 40 && vfxBad === 0, `${vk.length} animation keys x ${V.NV} variants, each with a different palette, particle pattern and accent shape`);
  const evMap = [...evCodes].map(k => V.vfxKeyForEvent(k)); check(evMap.every(k => V.VFX_KEYS[k]), `all ${evCodes.size} client event codes map to an animation key`);
  for (const k of ['muzzle_player', 'trail_gun', 'trail_enemy', 'impact', 'shield_ripple', 'explosion:0', 'explosion:4', 'debris', 'port_destroyed', 'engine_exhaust', 'hyper_tear', 'wormhole', 'kamikaze_blast', 'volatile_blast', 'creature_bite', 'fire', 'ion_wave', 'solar_flare', 'pickup', 'ui_toast', 'ui_banner', 'ui_panel'])
    check(!!V.VFX_KEYS[k], 'animation key ' + k);
  check(V.PALETTES.length >= 10 && V.PATTERNS.length >= 10 && V.ACCENTS.length >= 10 && V.SHAPES.length >= 5, `${V.PALETTES.length} palettes, ${V.PATTERNS.length} particle patterns, ${V.ACCENTS.length} accent styles, ${V.SHAPES.length} spark shapes`);
  for (const hook of ["vxEnt('shield_ripple'", "vxEnt('engine_exhaust'", "vxEnt('trail_enemy'", "vxEnt('wormhole'", "vxPick('hyper_tear')", "vxEnt('fire'", "vxPick('ion_wave')", "vxPick('solar_flare')", "vxEnt('creature_bite'", "vxEnt('potato'", "'ui_toast'", "'ui_banner'", "'ui_panel'", "vxBegin('explosion:'"])
    check(gjs.includes(hook), 'continuous effect hooked: ' + hook);
  // ---- music
  const T = V.TRACKS; check(T.length >= 10, T.length + ' new music tracks');
  check(new Set(T.map(t => t.id)).size === T.length && new Set(T.map(t => t.mel.join())).size === T.length && new Set(T.map(t => t.bassPat.join())).size === T.length, 'every track has its own melody and bass line');
  const bpms = T.map(t => t.bpm); check(Math.max(...bpms) - Math.min(...bpms) >= 60 && new Set(bpms).size >= 10, `distinct tempos ${Math.min(...bpms)}-${Math.max(...bpms)} BPM`);
  check(new Set(T.map(t => t.root % 12 + ':' + t.scale.join())).size >= 10, 'distinct keys / scales');
  check(new Set(T.map(t => t.lead + t.bass + t.pad)).size >= 8 && new Set(T.map(t => t.form.join())).size >= 6, 'varied instruments and song structures');
  check(T.some(t => t.bar === 12) && T.some(t => t.wob) && T.some(t => t.swing > 0.15) && T.some(t => t.bpm < 90) && T.some(t => t.bpm > 145), 'includes a waltz, wobble bass, swung, ambient-slow and fast tracks');
  for (const t of T) console.log(`   ${t.n} · ${t.style} · ${t.bpm} BPM · ${(V.trackSteps(t) / 4 * 60 / t.bpm).toFixed(0)} s`);
  check(/THEMES\[p\.kind === 'theme'/.test(gjs) && /musicStinger\(kind\)/.test(gjs) && /mpBpm/.test(gjs), 'per-mission themes, stingers and level tempo scaling are kept');
  // ---- picker
  { const pick = V.makePicker(); let rep = 0, prev = -1; const cnt = new Array(V.NV).fill(0); for (let i = 0; i < 100000; i++) { const v = pick('x'); if (v === prev) rep++; prev = v; cnt[v]++; } check(rep === 0 && Math.min(...cnt) > 6000, 'picker: 100k picks, no immediate repeats, all 12 variants used'); }
  // ---- live: health + in-browser self test
  try { const h = await (await fetch(BASE + '/health')).json(); check(h.v >= 14, '/health reports v 14+'); } catch (e) { check(false, '/health ' + e.message); }
  let puppeteer = null; try { puppeteer = require('puppeteer-core'); } catch (e) { }
  if (puppeteer && fs.existsSync(process.env.CHROME || '/usr/bin/google-chrome')) {
    const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    try {
      const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1280, height: 720 });
      await p.goto(BASE + '/?room=V14T' + Math.floor(Math.random() * 9000), { waitUntil: 'load' }); await p.waitForSelector('#prefroles [data-r="0"]', { timeout: 8000 });
      await p.click('#prefroles [data-r="0"]'); await p.click('#go'); await new Promise(r => setTimeout(r, 2500));
      const m0 = await p.evaluate(() => TSS.v14.music); check(m0.cur && m0.cur.kind === 'track' && m0.title, 'title/lobby screen plays a v14 track (' + m0.title + ')');
      const r = await p.evaluate(() => TSS.v14.selfTest(40));
      const sMin = Math.min(...Object.values(r.sfx)), vMin = Math.min(...Object.values(r.vfx));
      check(sMin >= 10, `runtime: every sound key produced >= 10 different variants in 40 plays (min ${sMin}, ${Object.keys(r.sfx).length} keys)`);
      check(vMin >= 10, `runtime: every animation key produced >= 10 different variants in 40 plays (min ${vMin}, ${Object.keys(r.vfx).length} keys)`);
      check(r.sfxRep === 0 && r.vfxRep === 0, 'runtime: no variant played twice in a row');
      check(r.musRep === 0 && new Set(r.music.slice(0, 12)).size === 12, 'music shuffle: all 12 tracks before any repeat, never back to back');
      check(r.peak <= 90, 'voice limiter: 300 explosions at once peak at ' + r.peak + ' voices');
      await p.evaluate(() => { TSS.send({ t: 'start' }); }); await new Promise(r => setTimeout(r, 4000));
      const m1 = await p.evaluate(() => ({ m: TSS.v14.music, ph: TSS.snap && TSS.snap.ph }));
      check(m1.ph !== 'mission' || (m1.m.cur.kind === 'theme' && m1.m.players >= 1), `mission start crossfades to the mission theme (${m1.ph}: ${m1.m.cur.kind} ${m1.m.cur.id})`);
      check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    } finally { await b.close(); }
  } else console.log('SKIP browser checks (no puppeteer/chrome)');
  console.log(ok ? 'V14 TESTS PASSED' : 'V14 TESTS FAILED'); process.exit(ok ? 0 : 1);
})();
