'use strict';
(() => {
const $ = id => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d');
const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round, sqrt, exp, ceil } = Math;
const TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const lerp = (a, b, t) => a + (b - a) * t, lerpA = (a, b, t) => a + wrap(b - a) * t;
const D = window.DEFS, { ROLES, RNAME, RSHORT, PORT_NAMES, TREE_OF, TREES, ABIL, NODE_COST, infCost, infCap, ETYPES, DIFFS, MTYPES, MK_COST, MK_NAMES, PORT_COST, portUpCost, PORT_MAX_LV, CORE_RATE, pyrAllowed, rowUnlocked, nodeOwned, pyrCanBuy, SHIELD_ARC_MAX, ARENA, EFIRE_WEAK_LV, EFIRE_WEAK, RR_CFG, RR_NAMES, SUPPORT, ABIL_KEYS, ABIL_ACTS, SHIELD_HP0, BASE_SPD } = D;
const PILOT = 0, GUNR = 1, REPAIR = 2, ENG = 3, SHIELD = 4, GUNL = 5;
const RICON = ['✈', '⟫', '✚', '⚙', '◐', '⟪'];
const PILOT_YEL = '#ffe21a', PLAYER_RED = '#ff3030', ENEMY_GREEN = '#39ff4a', PORT_ORANGE = '#ff9a1a';
const SHIELD_BLUE = '#4aa8ff';
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
const ROLE_HELP = [
  'Steer by aiming (mouse/stick). Click = nose laser (your lasers, rockets and missiles are bright yellow). <b>Z / X = strafe thrusters</b> (left / right; the <b>Strafe Thrusters</b> upgrade in your pyramid has no level cap and grows +10% per level): a slow sideways shift that cannot be destroyed but stops when the Engines are down. You <b>cannot</b> change speed: that is the Engineer. If the Cockpit is destroyed the ship drifts straight ahead until it is repaired. Your vote counts extra on the star map.',
  'Aim + hold click to fire your starboard (right) turret. Your red bolts shoot down missiles and flak. If the port turret is destroyed you get a full 360° arc.',
  '<b>Click a damaged port</b> in your big side panel (or press 1-6, 0 = hull) to start repairing it: it then repairs <b>automatically</b>, and the port\'s own <b>minigame</b> makes it faster (up to +100%). Your little starship drones are out by default and <b>fly themselves</b>: they burn nearby enemies with a short-range laser and pick up credits and items. <b>Click anywhere on the map</b> to send them to that spot (to grab loot or shoot from another angle), right-click to call them back. <b>Recall them (G)</b> to repair 50% faster. You cannot repair the Repair Bay; if it is destroyed your crewmates must click it back online, and until then you can neither repair nor use the drone.',
  'You alone control speed: ↑/↓ arrow keys or the mouse wheel = throttle. <b>The engines spool up slowly</b> toward the throttle you set, and <b>throttle above 40% drains your reroute power</b> (more the higher it is; 40% and below is free). You also <b>reroute power</b>: you have <b>40 squares</b> (10 per row, all fillable at once) to spread over Engines (top speed, <b>faster turning</b> and quicker throttle), Weapons (gun fire rate), Shields (<b>more HP and regen, the 20s reboot counts down faster, ion bolts recharge faster</b>) and Repair (faster repairs). Keys 1-4 add a slot, Shift+1-4 remove one. The generator makes <b>5 energy/s</b>. Each filled square drains <b>0.25/s</b> (4 squares = −1, all 40 = −10). Throttle above 40% drains up to <b>2/s at full throttle</b> (40% and below is free). Reroute upgrades still improve the trade. At 0 energy rerouting is off and engine thrust is capped at 25% for 20 s. <b>A = Proton Bomb</b> (own cooldown, no energy). Engines destroyed = the ship slowly stalls until repaired.',
  '<b>Click = ION BOLT</b> (blue, long range, 7 s cooldown, costs 1.5 shield HP): a hit stuns an enemy for 3 s (no firing or steering) and tears down its shield. Aim to place the blue shield arc: it stays where you point it even when the ship turns. It blocks ALL enemy fire until its HP is gone, then it needs 20 s to recharge. The uncapped <b>Energy Siphon</b> upgrade (U) turns blocked lasers and ion bolts into energy for the engineer power pool. Buy HP and arc width (starts 15°, max 90°) in the upgrades; the Lance abilities fire the shield as a weapon.',
  'Aim + hold click to fire your port (left) turret. Your red bolts shoot down missiles and flak. If the starboard turret is destroyed you get a full 360° arc.'];
const COMMON = 'Your station destroyed? Ask the Repair crew to click it. <b>If the Repair Bay is destroyed, everybody mashes CLICK RAPIDLY</b> to fix it. <b>A / S / D</b> (and Q, E, R, V, B if you buy more) = your abilities from the skill tree (U). <b>F</b> = Support Ability (bought separately, boosts another role). <b>Tab</b> switch role · <b>H</b> help · <b>Esc</b> menu (Resume / Restart Game: with other players aboard a restart is a vote).';

// ---------- state ----------
let ws = null, me = { role: -1, cr: 0, tr: null, code: '', pid: 0 }, snaps = [], offset = null, lastSnap = null, cur = null;
let W = 0, H = 0, DPR = 1, DPX = 1, DPY = 1, Z = 1, camX = 0, camY = 0, shake = 0, flash = 0, flashC = '#f00';
const bolts = new Map(), parts = [], partPool = [];
let joined = false, prefRole = -1, wantedRoom = new URLSearchParams(location.search).get('room') || new URLSearchParams(location.search).get('ship') || (location.pathname.match(/^\/r\/(\w+)/) || [])[1] || '';
let cid = localStorage.getItem('tss_cid'); if (!cid) { cid = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('tss_cid', cid); }
$('name').value = localStorage.getItem('tss_name') || '';
if (wantedRoom) { $('joininfo').textContent = 'Joining private ship ' + wantedRoom.toUpperCase() + '. Bots keep the seats warm.'; $('go').textContent = 'JOIN SHIP ' + wantedRoom.toUpperCase() + ' ▶'; }

// ---------- audio ----------
const A = { ctx: null, master: null, sfx: null, mus: null, muted: localStorage.getItem('tss_mute') === '1', music: localStorage.getItem('tss_music') !== '0', last: {}, noise: null };
function audioInit() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
  try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const c = A.ctx;
  A.master = c.createGain(); A.master.gain.value = A.muted ? 0 : 0.8;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
  A.master.connect(comp); comp.connect(c.destination);
  A.sfx = c.createGain(); A.sfx.gain.value = 0.55; A.sfx.connect(A.master);
  A.mus = c.createGain(); A.mus.gain.value = A.music ? 0.22 : 0; A.musF = c.createBiquadFilter(); A.musF.type = 'lowpass'; A.musF.frequency.value = 1400; A.musF.connect(A.mus); A.mus.connect(A.master);
  const len = c.sampleRate; A.noise = c.createBuffer(1, len, c.sampleRate); const d = A.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = random() * 2 - 1;
  musicStart();
}
function gate(k, ms) { const n = performance.now(); if (A.last[k] && n - A.last[k] < ms) return false; A.last[k] = n; return true; }
function panNode(x) { const p = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null; if (p) { p.pan.value = clamp((x - camX) / 700, -0.9, 0.9); p.connect(A.sfx); return p; } return A.sfx; }
// v14: tone() and noise() moved to the variety engine (every call picks one of 12 structural variants)
const SFX = {
  laser(k, x) { if (k === 8) k = 5; if (k === 6) return; if (k === 7) { if (gate('l7', 110)) { tone(520, 0.22, 'sawtooth', 0.07, 1300, x); tone(1500, 0.1, 'square', 0.03, 600, x); } return; } if (k === 5) { if (gate('l5', 150)) { tone(240, 0.28, 'sawtooth', 0.08, 1500, x); tone(90, 0.3, 'square', 0.05, 40, x); } return; } if (k === 3) k = 1.5; if (k === 2) { if (gate('l2', 70)) tone(700, 0.11, 'sawtooth', 0.05, 160, x); } else if (k === 3) { if (gate('l3', 80)) tone(1800, 0.06, 'square', 0.025, 900, x); } else if (gate('l1', 45)) { tone(1100 + random() * 150, 0.1, 'sawtooth', 0.035, 200, x); tone(2200 + random() * 200, 0.04, 'triangle', 0.015, 400, x); } },
  elaser(t, x, ion) { if (ion) { if (gate('ion', 120)) { tone(180, 0.4, 'sawtooth', 0.09, 60, x); noise(0.3, 0.1, 900, 100, 'lowpass', x); } return; } if (t === 1) { if (gate('em', 120)) noise(0.25, 0.05, 600, 2400, 'bandpass', x); } else if (gate('el', 70)) tone(520, 0.12, 'square', 0.022, 150, x); },
  rocket(x) { if (gate('rk', 90)) noise(0.3, 0.07, 500, 3000, 'bandpass', x); },
  boom(sz, x) { if (!gate('boom' + sz, 50)) return; const d = 0.28 + sz * 0.28; noise(d, 0.2 + sz * 0.1, 2400, 40, 'lowpass', x); tone(110, d, 'sine', 0.24 + sz * 0.05, 22, x); tone(55, d * 0.8, 'triangle', 0.08, 18, x); },
  block(t, x) { if (gate('blk', 40)) tone(t ? 700 : 1100, 0.12, 'triangle', 0.07, t ? 1100 : 1600, x); },
  armor(x) { if (gate('arm', 60)) tone(300, 0.06, 'square', 0.03, 200, x); },
  hit() { if (gate('hit', 90)) { noise(0.38, 0.38, 3200, 180, 'lowpass'); tone(90, 0.32, 'square', 0.13, 36); tone(180, 0.16, 'sawtooth', 0.05, 50); } },
  alarm() { for (let i = 0; i < 3; i++) { tone(880, 0.12, 'square', 0.06, null, null, i * 0.26); tone(620, 0.12, 'square', 0.06, null, null, i * 0.26 + 0.13); } },
  fixed() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, 'triangle', 0.07, null, null, i * 0.06)); },
  coin() { if (gate('coin', 45)) { tone(1500, 0.06, 'square', 0.035); tone(2250, 0.08, 'square', 0.03, null, null, 0.05); } },
  core() { [880, 1320, 1760, 2640].forEach((f, i) => tone(f, 0.15, 'sine', 0.07, null, null, i * 0.05)); },
  flip(m) { tone(m ? 500 : 900, 0.15, 'sine', 0.08, m ? 1300 : 350); },
  bomb() { noise(0.3, 0.12, 400, 2000, 'bandpass'); tone(200, 0.3, 'sawtooth', 0.05, 80); },
  ui() { if (!gate('ui', 40)) return; tone(1640, 0.06, 'sine', 0.05, 880); tone(2620, 0.045, 'triangle', 0.03, 1480); noise(0.05, 0.03, 4200, 900, 'bandpass'); },
  pd(x) { if (gate('pd', 40)) tone(2400, 0.04, 'square', 0.03, 1200, x); },
  win() { musicStinger('win'); },
  lose() { musicStinger('lose'); },
  wave() { tone(220, 0.5, 'sawtooth', 0.06, 880); tone(330, 0.5, 'sawtooth', 0.04, 1320); },
  launch() { tone(300, 0.25, 'triangle', 0.07, 1200); },
  ability() { tone(400, 0.2, 'sawtooth', 0.06, 1600); tone(800, 0.25, 'triangle', 0.05, 2400, null, 0.05); },
  buff() { [660, 880, 1100].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, null, null, i * 0.07)); },
  charge(x) { tone(120, 0.9, 'sawtooth', 0.05, 900, x); },
  pip() { tone(1300, 0.04, 'square', 0.03, 1700); },
};
// --- music v11: procedural themes per mission type/level, plus short win/lose stingers ---
const MUS = { step: 0, next: 0, timer: null, theme: 'lobby', bpm: 128, duck: 0 };
const THEMES = {
  lobby:     { bpm: 118, root: 45, scale: [0, 3, 7, 8, 10, 12], bass: [0, 0, 7, 3], arp: [0, 3, 7, 12], drive: 0.35, pulse: 0 },
  pirates:   { bpm: 140, root: 43, scale: [0, 3, 5, 7, 10, 12], bass: [0, 0, 10, 7], arp: [0, 3, 7, 10], drive: 0.7, pulse: 1 },
  escort:    { bpm: 132, root: 45, scale: [0, 2, 5, 7, 9, 12], bass: [0, 7, 5, 3], arp: [0, 4, 7, 12], drive: 0.55, pulse: 1 },
  defend:    { bpm: 124, root: 41, scale: [0, 3, 6, 7, 10, 12], bass: [0, 0, 3, 7], arp: [0, 3, 6, 10], drive: 0.6, pulse: 1 },
  defend2:   { bpm: 128, root: 40, scale: [0, 3, 6, 7, 10, 12], bass: [0, 3, 7, 10], arp: [0, 3, 7, 12], drive: 0.65, pulse: 1 },
  flagship:  { bpm: 108, root: 38, scale: [0, 3, 7, 8, 10, 15], bass: [0, 0, 7, 8], arp: [0, 7, 10, 15], drive: 0.8, pulse: 1 },
  station:   { bpm: 120, root: 42, scale: [0, 2, 5, 7, 10, 12], bass: [0, 5, 7, 10], arp: [0, 5, 7, 12], drive: 0.55, pulse: 1 },
  siege:     { bpm: 126, root: 41, scale: [0, 3, 5, 7, 10, 14], bass: [0, 0, 10, 5], arp: [0, 3, 7, 14], drive: 0.7, pulse: 1 },
  hostages:  { bpm: 148, root: 47, scale: [0, 3, 5, 8, 10, 12], bass: [0, 8, 5, 3], arp: [0, 3, 8, 12], drive: 0.75, pulse: 1 },
  passengers:{ bpm: 126, root: 48, scale: [0, 4, 7, 9, 11, 12], bass: [0, 7, 4, 9], arp: [0, 4, 7, 12], drive: 0.45, pulse: 0 },
  finale:    { bpm: 100, root: 36, scale: [0, 3, 6, 7, 10, 15], bass: [0, 0, 6, 10], arp: [0, 6, 10, 15], drive: 0.9, pulse: 1 },
  survival:  { bpm: 136, root: 44, scale: [0, 3, 7, 10, 12, 14], bass: [0, 7, 10, 3], arp: [0, 3, 7, 12], drive: 0.6, pulse: 1 }
};
const mf = n => 440 * Math.pow(2, (n - 69) / 12);
function pickTheme(s) {
  const ph = s && s.ph, M = s && s.mi;
  if (ph === 'lobby' || ph === 'intro' || ph === 'map' || ph === 'upgrade' || !M) return 'lobby';
  const typ = M.type || 'survival';
  return THEMES[typ] ? typ : 'survival';
}
function setTheme(name, lv) {
  const th = THEMES[name] || THEMES.lobby;
  MUS.theme = name;
  MUS.bpm = th.bpm + (lv ? min(16, lv * 1.2) : 0);
}
function musOsc(c, type, f, t, d, vol, dest, f2) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(max(20, f2), t + d);
  g.gain.setValueAtTime(vol * (MUS.duck > t ? 0.15 : 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.02);
}
// v14: musicStart()/musicStinger() live in the variety engine (track rotation + crossfades)
function setMute(m) { A.muted = m; localStorage.setItem('tss_mute', m ? '1' : '0'); if (A.master) A.master.gain.value = m ? 0 : 0.8; $('b-mute').textContent = m ? '🔇' : '🔊'; }
function setMusic(m) { A.music = m; localStorage.setItem('tss_music', m ? '1' : '0'); if (A.mus) A.mus.gain.value = m ? 0.22 : 0; $('b-mus').style.opacity = m ? 1 : 0.4; }
setMute(A.muted); setMusic(A.music);

// ---------- particles ----------
function P(o) {
  if (parts.length >= QUAL.parts) { const q = parts[0]; parts[0] = parts[parts.length - 1]; parts.pop(); if (q) partPool.push(q); }
  const p = partPool.pop() || {};
  p.k = o.k; p.x = o.x; p.y = o.y; p.vx = o.vx; p.vy = o.vy; p.life = o.life; p.max = o.max; p.s = o.s; p.c = o.c; p.w = o.w; p.r = o.r; p.r0 = o.r0; p.r1 = o.r1; p.a = o.a; p.va = o.va; p.sh = 0; p.pv = 0;
  const V = VX.cur; if (V) { p.pv = V.pal; if (p.c) p.c = vcol(p.c, V.pal); p.life *= V.life; p.max *= V.life; if (p.vx !== undefined) { p.vx *= V.speed; p.vy *= V.speed; } if (p.k === 0) p.sh = QUAL.low ? 0 : V.shape; if (p.k === 1) p.w = (p.w || 3) * V.width; }   // v14 variant
  parts.push(p);
}
function sparks(x, y, n, col, sp = 300, life = 0.5, size = 2) { const V = VX.cur, pat = V ? V.pat : 0, ax = random() * TAU; if (V) n = min(80, round(n * V.count)); for (let i = 0; i < n; i++) { const [a, vf] = vxDir(pat, i, n, ax), v = sp * vf * (pat === 1 || pat === 8 ? 1 : 1); P({ k: 0, x, y, vx: cos(a) * v, vy: sin(a) * v, life: life * (0.5 + random()), max: life, s: size, c: col }); } }
function ring(x, y, r0, r1, life, col, w = 3) { P({ k: 1, x, y, r0, r1, life, max: life, c: col, w }); const V = VX.cur; if (V && V.echo && parts.length < QUAL.parts * 0.8) P({ k: 1, x, y, r0: r0 * 0.5, r1: r1 * (0.55 + V.width * 0.2), life: life * 1.35, max: life * 1.35, c: VY.PALETTES[V.pal].ac, w: max(1, w * 0.5) }); }
function explosion(x, y, sz, r) { vxBegin('explosion:' + clamp(sz | 0, 0, 4)); try { explosion0(x, y, sz, r); } finally { vxEnd(); } }
function explosion0(x, y, sz, r) {
  const n = [8, 18, 30, 70, 110][sz] || 20, R = r || (10 + sz * 18);
  P({ k: 2, x, y, life: 0.16 + sz * 0.05, max: 0.16 + sz * 0.05, r: R * 1.6 + 20, c: '#fff' });
  ring(x, y, 4, R * 2 + 30, 0.35 + sz * 0.1, '#ffb050', 2 + sz);
  for (let i = 0; i < 4 + sz * 4; i++) { const a = random() * TAU, d = random() * R * 0.7; P({ k: 5, x: x + cos(a) * d, y: y + sin(a) * d, vx: cos(a) * 30, vy: sin(a) * 30, life: 0.5 + random() * 0.5 + sz * 0.1, max: 1 + sz * 0.1, s: 8 + R * 0.4 * random() + sz * 5 }); }
  sparks(x, y, n, '#ffcf6a', 200 + sz * 90, 0.6 + sz * 0.15, 2 + sz * 0.4);
  sparks(x, y, n / 2, '#fff', 150 + sz * 60, 0.4, 1.5);
  for (let i = 0; i < 2 + sz * 2; i++) { const a = random() * TAU, v = 40 + random() * 80; P({ k: 3, x, y, vx: cos(a) * v, vy: sin(a) * v, life: 0.9 + random() * 0.9, max: 1.8, s: 10 + sz * 7, c: '#332a28' }); }
  for (let i = 0; i < 1 + sz * 2; i++) { const a = random() * TAU, v = 120 + random() * 220; P({ k: 4, x, y, vx: cos(a) * v, vy: sin(a) * v, a: random() * TAU, va: (random() - .5) * 20, life: 1, max: 1, s: 3 + sz * 2, c: '#8a8f99' }); }
  ring(x, y, 2, R * 3 + 40, 0.5 + sz * 0.1, 'rgba(255,255,255,.6)', 1.5);
  { const V = VX.cur; if (V && V.v % 3 === 1) sparks(x, y, 6 + sz * 4, VY.PALETTES[V.pal].ac, 320 + sz * 80, 0.5, 2.5); if (V && V.v % 4 === 2) ring(x, y, R * 0.4, R * 1.6 + 30, 0.25 + sz * 0.05, VY.PALETTES[V.pal].ac, 6 + sz); }   // v14: extra layers on some variants
  for (let i = 0; i < 6 + sz * 4; i++) { const a = random() * TAU, v = 260 + random() * (240 + sz * 100); P({ k: 6, x, y, vx: cos(a) * v, vy: sin(a) * v, life: 0.35 + random() * 0.35, max: 0.7, s: 1.5 + random() * (1 + sz * 0.4), c: random() < 0.5 ? '#ffe9a0' : '#ff8a3a' }); }
  const d = hypot(x - camX, y - camY); if (d < 900) shake = max(shake, (sz * 4 + 2) * (1 - d / 900));
  SFX.boom(min(sz, 4), x);
}
function stepParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); partPool.push(p); continue; }
    if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; const f = p.k === 3 || p.k === 5 ? 0.96 : 0.93; p.vx *= f; p.vy *= f; } if (p.va) p.a += p.va * dt;
  }
}

// ---------- sprites (pre-rendered vector art) ----------
const SPR = {}, SS = 2;
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// v4: extra detail pass over every pre-rendered sprite: light/shade gradient, edge darkening, panel seams, rivets, running lights (only paints where the sprite already has pixels)
function sprDetail(g, w, h, R, key) {
  const rock = key.startsWith('rock'), big = max(w, h);
  g.save(); g.globalCompositeOperation = 'source-atop';
  const lg = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); lg.addColorStop(0, 'rgba(255,255,255,.17)'); lg.addColorStop(0.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,24,.32)'); g.fillStyle = lg; g.fillRect(-w / 2, -h / 2, w, h);
  const rg = g.createRadialGradient(0, 0, big * 0.18, 0, 0, big * 0.62); rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,10,.3)'); g.fillStyle = rg; g.fillRect(-w / 2, -h / 2, w, h);
  const n = rock ? 6 : clamp(floor(big / 9), 4, 22);
  for (let i = 0; i < n; i++) {   // panel seams: a dark groove with a light lip beside it
    const x = (R() - 0.5) * w * 0.8, y = (R() - 0.5) * h * 0.8, hz = R() < 0.5, l = big * (0.1 + R() * 0.16), cr = rock ? R() * 1.2 - 0.6 : 0;
    g.lineWidth = max(0.5, big / 150); g.strokeStyle = 'rgba(0,0,0,.34)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hz ? l : cr * l * 0.3), y + (hz ? cr * l * 0.3 : l)); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(x + 0.7, y + 0.7); g.lineTo(x + 0.7 + (hz ? l : cr * l * 0.3), y + 0.7 + (hz ? cr * l * 0.3 : l)); g.stroke();
  }
  if (!rock) {
    const rv = clamp(floor(big / 5), 4, 40);
    for (let i = 0; i < rv; i++) { const x = (R() - 0.5) * w * 0.85, y = (R() - 0.5) * h * 0.85; g.fillStyle = R() < 0.55 ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.3)'; g.fillRect(x, y, big > 60 ? 1.4 : 0.9, big > 60 ? 1.4 : 0.9); }
    const lights = clamp(floor(big / 18), 1, 7); for (let i = 0; i < lights; i++) { const x = (R() - 0.5) * w * 0.7, y = (R() - 0.5) * h * 0.7; g.fillStyle = R() < 0.5 ? 'rgba(130,230,255,.9)' : 'rgba(255,190,90,.9)'; g.beginPath(); g.arc(x, y, max(0.6, big / 90), 0, TAU); g.fill(); }
  } else { for (let i = 0; i < 5; i++) { const x = (R() - 0.5) * w * 0.6, y = (R() - 0.5) * h * 0.6, r = big * (0.04 + R() * 0.07); g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(x - 0.6, y - 0.6, r, PI * 0.9, PI * 1.9); g.stroke(); } }
  g.restore();
}
function spr(key, w, h, fn) { let c = SPR[key]; if (c) return c; c = SPR[key] = document.createElement('canvas'); c.width = w * SS; c.height = h * SS; const g = c.getContext('2d'); g.scale(SS, SS); g.translate(w / 2, h / 2); g.lineJoin = 'round'; const R_ = rng(key.length * 7919 + key.charCodeAt(0) * 31); fn(g, R_); sprDetail(g, w, h, R_, key); c.hw = w / 2; c.hh = h / 2; return c; }
function blit(c, x, y, a, s = 1, alpha = 1) { cx.save(); cx.translate(x, y); cx.rotate(a); if (alpha < 1) cx.globalAlpha = alpha; cx.drawImage(c, -c.hw * s, -c.hh * s, c.hw * 2 * s, c.hh * 2 * s); cx.restore(); }
const poly = (g, p) => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); };
const mirror = p => p.concat(p.slice().reverse().map(([x, y]) => [x, -y]));
function metal(g, r, c1 = '#c9ced6', c2 = '#6d737d') { const gr = g.createLinearGradient(-r * 0.4, -r, r * 0.4, r); gr.addColorStop(0, c1); gr.addColorStop(0.55, c2); gr.addColorStop(1, '#3a3e46'); return gr; }
function greeble(g, R, n, x0, x1, y0, y1, dark = 'rgba(0,0,0,.28)', light = 'rgba(255,255,255,.18)') { for (let i = 0; i < n; i++) { const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), w = 1 + R() * 5, h = 1 + R() * 3; g.fillStyle = R() < 0.6 ? dark : light; g.fillRect(x, y, w, h); } }
function panelLines(g, R, n, x0, x1, y0, y1) { g.strokeStyle = 'rgba(20,24,30,.45)'; g.lineWidth = 0.6; for (let i = 0; i < n; i++) { g.beginPath(); if (R() < 0.5) { const x = x0 + R() * (x1 - x0); g.moveTo(x, y0 + R() * (y1 - y0) * 0.5); g.lineTo(x, y1 - R() * (y1 - y0) * 0.5); } else { const y = y0 + R() * (y1 - y0); g.moveTo(x0 + R() * (x1 - x0) * 0.5, y); g.lineTo(x1 - R() * (x1 - x0) * 0.5, y); } g.stroke(); } }
function shipBody(g, R, pts, r, c1, c2) { poly(g, pts); g.fillStyle = metal(g, r, c1, c2); g.fill(); g.save(); g.clip(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); } panelLines(g, R, 26, x0, x1, y0, y1); greeble(g, R, 50, x0, x1, y0, y1); const sh = g.createLinearGradient(0, y0, 0, y1); sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = sh; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.restore(); g.strokeStyle = 'rgba(10,12,16,.9)'; g.lineWidth = 1.2; poly(g, pts); g.stroke(); }
// player ship: a distinct hull per Mk. Local coords: nose = +x, starboard = +y. The geometry (D.GEO) matches the server hit boxes.
const GEO = D.GEO, secIdx = D.secIdx;
const TIER = [
  { c1: '#d9dde3', c2: '#747a85', acc: '#d02a2a', lite: '#ff8a8a' },
  { c1: '#c0c6cf', c2: '#4a5260', acc: '#ffa21a', lite: '#ffd38a' },
  { c1: '#9aa3b8', c2: '#262c3c', acc: '#37d6ff', lite: '#bff4ff' },
  { c1: '#d6dcea', c2: '#1a2a3e', acc: '#7dffd0', lite: '#e6fff5' },   // v7 Mk IV Leviathan: pale Morph Metal with mint-green veins
];
const ENGN = [[[-46, -9], [-46, 0], [-46, 9]], [[-84, -13], [-84, 13], [-80, 0]], [[-112, -18], [-112, -7], [-112, 7], [-112, 18]], [[-126, -27], [-126, -16], [-126, -5], [-126, 5], [-126, 16], [-126, 27]]];
function socket(g, x, y, r = 6) { g.fillStyle = '#12151a'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#6f7682'; g.lineWidth = 1.2; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x, y, r - 2, 0, TAU); g.stroke(); }
function stationArt(g, mk, tc) {
  const G = GEO[mk];
  // cockpit canopy
  const [cx0, cy0] = G.st[0]; const cg = g.createLinearGradient(cx0 - 8, cy0 - 5, cx0 + 8, cy0 + 5); cg.addColorStop(0, '#bff'); cg.addColorStop(0.5, '#3a8fb0'); cg.addColorStop(1, '#0a2a44'); g.fillStyle = cg; g.beginPath(); g.ellipse(cx0, cy0, 8 + mk * 2, 4.5 + mk, 0, 0, TAU); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1; g.stroke();
  // engine bay
  const [ex, ey] = G.st[3]; g.fillStyle = '#20242b'; g.fillRect(ex - 6, ey - 8 - mk * 3, 14 + mk * 2, 16 + mk * 6); g.fillStyle = tc.acc; g.fillRect(ex - 6, ey - 1, 14 + mk * 2, 2);
  // deflector dish (blue)
  const [sx, sy] = G.st[4]; g.fillStyle = '#26323f'; g.beginPath(); g.arc(sx, sy, 7, 0, TAU); g.fill(); g.fillStyle = '#3aa8ff'; g.beginPath(); g.arc(sx, sy, 4, 0, TAU); g.fill(); g.strokeStyle = '#bfe4ff'; g.lineWidth = 0.8; g.stroke();
  // repair bay hatch
  const [rx, ry] = G.st[2]; g.fillStyle = '#26352b'; g.fillRect(rx - 7, ry - 6, 14, 12); g.fillStyle = '#4cff7a'; g.fillRect(rx - 1, ry - 4, 2, 8); g.fillRect(rx - 4, ry - 1, 8, 2); g.strokeStyle = '#111'; g.lineWidth = 1; g.strokeRect(rx - 7, ry - 6, 14, 12);
  // turret rings (guns are drawn live on top)
  for (const i of [1, 5]) socket(g, G.st[i][0], G.st[i][1], 8 + mk);
}
function playerSprite(mk) {
  const tc = TIER[mk], dims = [[130, 92], [196, 136], [256, 156], [316, 190]][mk];
  return spr('pl' + mk, dims[0], dims[1], (g, R) => {
    const G = GEO[mk];
    if (mk === 0) { // Mk I Corvette: sleek red-striped wedge
      for (const s of [-1, 1]) shipBody(g, R, [[18, 9 * s], [-12, 32 * s], [-36, 34 * s], [-32, 14 * s]], 40, tc.c1, tc.c2);
      shipBody(g, R, mirror([[54, 0], [42, -5], [26, -9], [8, -13], [-22, -17], [-38, -15], [-47, -8]]), 40, tc.c1, tc.c2);
      g.fillStyle = tc.acc; for (const s of [-1, 1]) { g.fillRect(-34, 22 * s - 2, 22, 3); g.fillRect(8, 11 * s - 1.5, 16, 3); }
    } else if (mk === 1) { // Mk II Gunship: wide wings with weapon pods, twin nacelles, canards
      for (const s of [-1, 1]) {
        shipBody(g, R, [[62, 8 * s], [44, 26 * s], [32, 24 * s], [44, 8 * s]], 30, tc.c1, tc.c2);
        shipBody(g, R, [[26, 14 * s], [-6, 52 * s], [-48, 56 * s], [-58, 42 * s], [-40, 18 * s]], 70, tc.c1, tc.c2);
        shipBody(g, R, [[-60, 8 * s], [-70, 18 * s], [-90, 18 * s], [-92, 8 * s]], 20, '#7c828d', '#2c3037');
        g.fillStyle = tc.acc; g.fillRect(-46, 48 * s - 2, 30, 3);
      }
      shipBody(g, R, mirror([[74, 0], [58, -6], [36, -10], [10, -16], [-30, -20], [-60, -22], [-78, -14], [-82, -6]]), 70, tc.c1, tc.c2);
      shipBody(g, R, mirror([[44, 0], [20, -7], [-28, -11], [-44, -6]]), 50, '#e2e5ea', '#808793');
      g.fillStyle = tc.acc; g.fillRect(-20, -1.5, 32, 3);
    } else if (mk === 3) { // v7 Mk IV Leviathan: swept morph-metal wings, twin bow spears, glowing spine, six engines
      for (const s of [-1, 1]) {
        shipBody(g, R, [[78, 24 * s], [62, 62 * s], [24, 82 * s], [-30, 86 * s], [-88, 76 * s], [-112, 44 * s], [-84, 28 * s]], 120, tc.c1, tc.c2);
        shipBody(g, R, [[46, 66 * s], [14, 84 * s], [-30, 88 * s], [-40, 74 * s]], 40, '#46567a', '#141c30');
        shipBody(g, R, [[112, 10 * s], [98, 22 * s], [70, 26 * s], [76, 8 * s]], 24, '#e6ecf8', '#5a6a8a');
        g.strokeStyle = tc.acc; g.lineWidth = 1.8; g.beginPath(); g.moveTo(62, 62 * s); g.lineTo(24, 82 * s); g.lineTo(-30, 86 * s); g.lineTo(-88, 76 * s); g.moveTo(98, 22 * s); g.lineTo(70, 26 * s); g.stroke();
        g.fillStyle = tc.lite; for (let k = 0; k < 7; k++) g.fillRect(40 - k * 18, 74 * s - 1, 5, 2.2);
        g.strokeStyle = 'rgba(125,255,208,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(20, 30 * s); g.quadraticCurveTo(10, 60 * s, -50, 70 * s); g.stroke();
      }
      shipBody(g, R, mirror([[116, 0], [100, -7], [66, -15], [30, -26], [-20, -30], [-70, -32], [-114, -30], [-128, -22], [-131, 0]]), 130, tc.c1, tc.c2);
      shipBody(g, R, mirror([[84, 0], [34, -11], [-44, -17], [-110, -21], [-118, 0]]), 90, '#c4cde0', '#44506c');
      shipBody(g, R, mirror([[36, 0], [20, -11], [-10, -11], [-26, 0]]), 34, '#e4eaf4', '#6a7894');
      g.strokeStyle = tc.acc; g.lineWidth = 2; g.beginPath(); g.moveTo(112, 0); g.lineTo(-120, 0); g.stroke(); g.strokeStyle = 'rgba(125,255,208,.5)'; g.lineWidth = 1; for (const y of [-12, 12]) { g.beginPath(); g.moveTo(80, y * 0.3); g.lineTo(-100, y); g.stroke(); }
      g.fillStyle = tc.acc; g.fillRect(-6, -2.5, 16, 5); g.fillStyle = '#e6c870'; g.fillRect(-112, -26, 3, 52);
      for (const y of [-27, -16, -5, 5, 16, 27]) { g.fillStyle = '#0e1116'; g.beginPath(); g.arc(-127, y, 6, 0, TAU); g.fill(); g.fillStyle = tc.acc; g.beginPath(); g.arc(-127, y, 2.5, 0, TAU); g.fill(); }
    } else { // Mk III Battlecruiser: armored sponsons, command tower, quad engines
      for (const s of [-1, 1]) {
        shipBody(g, R, [[60, 22 * s], [52, 50 * s], [20, 62 * s], [-24, 64 * s], [-70, 58 * s], [-82, 36 * s], [-60, 26 * s]], 90, tc.c1, tc.c2);
        shipBody(g, R, [[34, 54 * s], [12, 66 * s], [-20, 68 * s], [-26, 58 * s]], 30, '#59627a', '#1c2130');
        g.strokeStyle = tc.acc; g.lineWidth = 1.6; g.beginPath(); g.moveTo(52, 50 * s); g.lineTo(20, 62 * s); g.lineTo(-24, 64 * s); g.lineTo(-70, 58 * s); g.stroke();
        g.fillStyle = tc.lite; for (let k = 0; k < 6; k++) g.fillRect(30 - k * 18, 60 * s - 1, 5, 2);
      }
      shipBody(g, R, mirror([[94, 0], [82, -6], [58, -12], [30, -20], [-10, -24], [-60, -26], [-100, -26], [-110, -20], [-113, 0]]), 110, tc.c1, tc.c2);
      shipBody(g, R, mirror([[60, 0], [30, -9], [-40, -14], [-90, -18], [-96, 0]]), 80, '#b8c0d0', '#454d62');
      shipBody(g, R, mirror([[26, 0], [12, -9], [-12, -9], [-22, 0]]), 30, '#d8dee8', '#68728a'); // command tower
      g.fillStyle = tc.acc; g.fillRect(-4, -2, 14, 4); g.fillStyle = '#d8b35a'; g.fillRect(-100, -22, 3, 44);
      for (const y of [-18, -7, 7, 18]) { g.fillStyle = '#0e1116'; g.beginPath(); g.arc(-111, y, 6, 0, TAU); g.fill(); g.fillStyle = tc.acc; g.beginPath(); g.arc(-111, y, 2.4, 0, TAU); g.fill(); }
    }
    if (mk === 0) { g.fillStyle = '#2b2f36'; g.fillRect(-52, -14, 8, 28); for (const [x, y] of ENGN[0]) { g.fillStyle = '#0e1116'; g.beginPath(); g.arc(x - 3, y, 4.5, 0, TAU); g.fill(); } }
    if (mk === 1) { for (const [x, y] of ENGN[1]) { g.fillStyle = '#0e1116'; g.beginPath(); g.arc(x - 4, y, 5.5, 0, TAU); g.fill(); g.fillStyle = tc.acc; g.beginPath(); g.arc(x - 4, y, 2, 0, TAU); g.fill(); } }
    stationArt(g, mk, tc);
    for (const row of G.po) for (const p of row) socket(g, p[0], p[1], 6); // empty hard-points: room for the extra ports
  });
}
// extra-port hardware, drawn live at its mount (local coords). ang = barrel angle relative to the ship
function drawPortIcon(id, x, y, ang, lv, T, role) {
  cx.save(); cx.translate(x, y); cx.lineJoin = 'round';
  const base = () => { cx.fillStyle = '#4a505a'; cx.beginPath(); cx.arc(0, 0, 6.5, 0, TAU); cx.fill(); cx.strokeStyle = '#151820'; cx.lineWidth = 1; cx.stroke(); };
  base(); cx.rotate(ang);
  const barrel = (ox, len, w, col) => { cx.fillStyle = col || '#2a2d33'; cx.fillRect(2, ox - w / 2, len, w); cx.fillStyle = role === 0 ? PILOT_YEL : '#ff4a3a'; cx.fillRect(2 + len - 2, ox - w / 2, 2, w); };
  if (id === 'twin') { barrel(-3, 14, 2.4); barrel(3, 14, 2.4); }
  else if (id === 'rockets') { cx.fillStyle = '#8c929c'; cx.fillRect(-2, -6, 14, 12); cx.strokeStyle = '#222'; cx.strokeRect(-2, -6, 14, 12); for (const o of [-3.5, 0, 3.5]) { cx.fillStyle = '#1a1c20'; cx.beginPath(); cx.arc(12, o, 1.8, 0, TAU); cx.fill(); cx.fillStyle = role === 0 ? PILOT_YEL : '#ff3a2a'; cx.beginPath(); cx.arc(12, o, 0.9, 0, TAU); cx.fill(); } }
  else if (id === 'hmsl') { cx.fillStyle = '#6a707a'; cx.fillRect(-3, -7, 12, 14); cx.strokeStyle = '#222'; cx.strokeRect(-3, -7, 12, 14); for (const o of [-3.5, 3.5]) { cx.save(); cx.rotate(o > 0 ? 0.7 : -0.7); cx.fillStyle = '#e8ecf0'; cx.fillRect(0, o * 0.2 - 1.3, 12, 2.6); cx.fillStyle = PILOT_YEL; cx.fillRect(10, o * 0.2 - 1.3, 3, 2.6); cx.restore(); } }
  else if (id === 'pulse') { cx.fillStyle = '#20242b'; cx.fillRect(0, -4, 9, 8); for (const o of [-2.5, 0, 2.5]) { cx.fillStyle = PILOT_YEL; cx.fillRect(8, o - 0.8, 6 - abs(o), 1.6); } cx.fillStyle = '#fff6b0'; cx.beginPath(); cx.arc(9, 0, 1.2 + 0.4 * sin(T * 14), 0, TAU); cx.fill(); }
  else if (id === 'lance') { cx.fillStyle = '#2b2f37'; cx.fillRect(-2, -3, 18, 6); cx.fillStyle = '#586070'; cx.fillRect(2, -4.5, 6, 9); cx.fillStyle = PILOT_YEL; cx.fillRect(14, -2.2, 5, 4.4); cx.fillStyle = '#fffbd0'; cx.beginPath(); cx.arc(19, 0, 1.6, 0, TAU); cx.fill(); }
  else if (id === 'flak') { cx.fillStyle = '#3a3e46'; cx.beginPath(); cx.arc(0, 0, 5.5, 0, TAU); cx.fill(); barrel(-2.2, 12, 2.6, '#1d2026'); barrel(2.2, 12, 2.6, '#1d2026'); cx.fillStyle = '#ff9a1a'; cx.fillRect(5, -1, 4, 2); }
  else if (id === 'surge') { cx.rotate(-ang); cx.strokeStyle = '#ffd24a'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(-5, 5); cx.lineTo(-1, -1); cx.lineTo(1, 1); cx.lineTo(5, -5); cx.stroke(); cx.fillStyle = 'rgba(255,220,90,.35)'; cx.beginPath(); cx.arc(0, 0, 6.5, 0, TAU); cx.fill(); }
  else if (id === 'flare') { cx.rotate(-ang); cx.fillStyle = '#3a2a24'; cx.fillRect(-5, -5, 10, 10); cx.fillStyle = (T * 3 | 0) % 2 ? '#ff9a3a' : '#a04a1a'; for (const o of [-3, 0, 3]) { cx.beginPath(); cx.arc(o, 0, 1.4, 0, TAU); cx.fill(); } }
  else if (id === 'boost') { cx.rotate(-ang + PI); cx.fillStyle = '#2a2f38'; cx.beginPath(); cx.moveTo(-4, -5); cx.lineTo(5, -3); cx.lineTo(5, 3); cx.lineTo(-4, 5); cx.closePath(); cx.fill(); cx.fillStyle = `rgba(120,220,255,${0.5 + 0.3 * sin(T * 9)})`; cx.fillRect(5, -2.5, 3, 5); }
  else if (id === 'arclens') { cx.rotate(-ang); cx.strokeStyle = '#8fd8ff'; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(0, 0, 5.5, -1.1, 1.1); cx.stroke(); cx.beginPath(); cx.arc(0, 0, 3, -1.1, 1.1); cx.stroke(); cx.fillStyle = '#d8f4ff'; cx.beginPath(); cx.arc(1, 0, 1.2, 0, TAU); cx.fill(); }
  else if (id === 'ioncap') { cx.rotate(-ang); cx.fillStyle = '#243050'; cx.fillRect(-4, -6, 8, 12); cx.fillStyle = `rgba(100,170,255,${0.6 + 0.3 * sin(T * 6)})`; cx.fillRect(-2.5, -4.5, 5, 9); cx.strokeStyle = '#9cf'; cx.strokeRect(-4, -6, 8, 12); }
  else if (id === 'ablate') { cx.rotate(-ang); cx.fillStyle = '#5a4a40'; for (let k = 0; k < 3; k++) cx.fillRect(-6 + k * 4.2, -5, 3.6, 10); cx.fillStyle = '#c08a60'; for (let k = 0; k < 3; k++) cx.fillRect(-6 + k * 4.2, -5, 3.6, 2.5); }
  else if (id === 'nanites') { cx.rotate(-ang); cx.fillStyle = '#7dffb0'; for (let k = 0; k < 7; k++) { const a = k * 0.9 + T * 1.5, r = 2 + (k % 3) * 1.6; cx.beginPath(); cx.arc(cos(a) * r, sin(a) * r, 0.9, 0, TAU); cx.fill(); } }
  else if (id === 'foam') { cx.rotate(-ang); cx.fillStyle = '#26303a'; cx.fillRect(-4, -6, 8, 12); cx.fillStyle = '#ff7a3a'; cx.fillRect(-3, -4, 6, 3); cx.fillStyle = '#e8eef4'; cx.beginPath(); cx.arc(0, 3, 2, 0, TAU); cx.fill(); }
  else if (id === 'magdr') { cx.rotate(-ang); cx.strokeStyle = '#e66'; cx.lineWidth = 2; cx.beginPath(); cx.arc(0, 0, 4.5, PI * 0.2, PI * 1.8); cx.stroke(); cx.strokeStyle = '#69f'; cx.beginPath(); cx.moveTo(-4.5, 1.5); cx.lineTo(-4.5, 5); cx.moveTo(4.5, 1.5); cx.lineTo(4.5, 5); cx.stroke(); }
  else if (id === 'scatter') { for (let k = -2; k <= 2; k++) { cx.save(); cx.rotate(k * 0.22); barrel(0, 11, 1.8); cx.restore(); } }
  else if (id === 'beam') { cx.fillStyle = '#20242b'; cx.fillRect(0, -3, 11, 6); cx.strokeStyle = '#ff5a4a'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(11, 0, 3 + sin(T * 8) * 0.6, 0, TAU); cx.stroke(); cx.fillStyle = '#ff9a8a'; cx.beginPath(); cx.arc(11, 0, 1.4, 0, TAU); cx.fill(); }
  else if (id === 'mines') { cx.rotate(-ang); cx.fillStyle = '#2c3036'; cx.fillRect(-5, -5, 10, 10); cx.fillStyle = (T * 2 | 0) % 2 ? '#f33' : '#600'; cx.beginPath(); cx.arc(0, 0, 2, 0, TAU); cx.fill(); }
  else if (id === 'tractor') { cx.rotate(-ang); cx.strokeStyle = '#6df'; cx.lineWidth = 1.2; for (const r of [3, 5, 7]) { cx.globalAlpha = 0.9 - (r - 3) * 0.12; cx.beginPath(); cx.arc(0, 0, r, 0, TAU); cx.stroke(); } cx.globalAlpha = 1; }
  else if (id === 'aux') { cx.rotate(-ang); cx.fillStyle = '#2a2f38'; cx.fillRect(-5, -6, 10, 12); const gl = 0.6 + sin(T * 5) * 0.25; cx.fillStyle = `rgba(255,220,90,${gl})`; cx.fillRect(-3, -4, 6, 8); }
  else if (id === 'rear') { cx.rotate(-ang + PI); cx.fillStyle = '#26323f'; cx.beginPath(); cx.moveTo(-4, -6); cx.lineTo(6, 0); cx.lineTo(-4, 6); cx.closePath(); cx.fill(); cx.fillStyle = '#3aa8ff'; cx.beginPath(); cx.arc(1, 0, 2.2, 0, TAU); cx.fill(); }
  else if (id === 'reflect') { cx.rotate(-ang); cx.strokeStyle = '#8fd8ff'; cx.lineWidth = 1; for (let k = 0; k < 6; k++) { const a = k * PI / 3; cx.beginPath(); cx.moveTo(cos(a) * 5, sin(a) * 5); cx.lineTo(cos(a + PI / 3) * 5, sin(a + PI / 3) * 5); cx.stroke(); } cx.fillStyle = 'rgba(100,200,255,.4)'; cx.beginPath(); cx.arc(0, 0, 3, 0, TAU); cx.fill(); }
  else if (id === 'capbank') { cx.rotate(-ang); for (let k = -1; k <= 1; k++) { cx.fillStyle = '#2f3a52'; cx.fillRect(-6 + k * 4.5, -5, 3.6, 10); cx.fillStyle = '#4ac0ff'; cx.fillRect(-5.6 + k * 4.5, -3 + (k + 1) % 2, 2.8, 4); } }
  else if (id === 'drone2') { cx.rotate(-ang); cx.fillStyle = '#26303a'; cx.fillRect(-6, -5, 12, 10); cx.fillStyle = '#c08cff'; cx.fillRect(-2.5, -2.5, 5, 5); }
  else if (id === 'sdrone') { cx.rotate(-ang); cx.strokeStyle = '#9cf'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(0, 0, 5, 0, TAU); cx.stroke(); cx.fillStyle = '#c08cff'; cx.beginPath(); cx.arc(cos(T * 3) * 5, sin(T * 3) * 5, 1.8, 0, TAU); cx.fill(); }
  else if (id === 'sniper') { cx.fillStyle = '#20242b'; cx.fillRect(-3, -2, 20, 4); cx.fillStyle = '#ff7af5'; cx.fillRect(15, -2.6, 3, 5.2); cx.fillStyle = '#586070'; cx.fillRect(2, -4.5, 6, 3); cx.fillStyle = '#ffd0fa'; cx.beginPath(); cx.arc(18.5, 0, 1.3, 0, TAU); cx.fill(); }
  else if (id === 'laser') { cx.fillStyle = '#32363e'; cx.fillRect(-1, -3.5, 9, 7); barrel(0, 13, 3.4, '#1d2026'); cx.fillStyle = '#ff9a1a'; cx.fillRect(2, -1, 5, 2); }
  else if (id === 'welder') { cx.rotate(-ang); cx.strokeStyle = '#aab'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(-4, 4); cx.lineTo(0, -2); cx.lineTo(5, 0); cx.stroke(); if ((T * 9 | 0) % 3 === 0) { cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(5, 0, 1.6, 0, TAU); cx.fill(); } }
  else if (id === 'needle') { barrel(-2, 15, 1.4); barrel(0, 17, 1.4); barrel(2, 15, 1.4); }
  else if (id === 'swarm') { cx.fillStyle = '#5a606a'; cx.fillRect(-3, -6, 12, 12); for (const [ox, oy] of [[3, -3], [3, 3], [7, 0]]) { cx.fillStyle = '#1a1c20'; cx.beginPath(); cx.arc(ox, oy, 1.8, 0, TAU); cx.fill(); cx.fillStyle = PILOT_YEL; cx.beginPath(); cx.arc(ox, oy, 0.8, 0, TAU); cx.fill(); } }
  else if (id === 'gyro') { cx.rotate(-ang + T * 4); cx.strokeStyle = PILOT_YEL; cx.lineWidth = 1.4; cx.beginPath(); cx.ellipse(0, 0, 5.5, 2.4, 0, 0, TAU); cx.stroke(); cx.beginPath(); cx.ellipse(0, 0, 2.4, 5.5, 0, 0, TAU); cx.stroke(); }
  else if (id === 'coolant') { cx.rotate(-ang); cx.fillStyle = '#20323e'; cx.fillRect(-5, -6, 10, 12); cx.strokeStyle = '#6ef'; cx.lineWidth = 1.2; cx.beginPath(); for (let k = 0; k < 4; k++) { cx.moveTo(-4, -4.5 + k * 3); cx.lineTo(4, -3 + k * 3); } cx.stroke(); }
  else if (id === 'emp') { cx.rotate(-ang); cx.fillStyle = '#1e2430'; cx.beginPath(); cx.arc(0, 0, 5.5, 0, TAU); cx.fill(); cx.strokeStyle = `rgba(140,200,255,${0.5 + 0.4 * sin(T * 7)})`; cx.lineWidth = 1.2; for (const r of [2.5, 4.5]) { cx.beginPath(); cx.arc(0, 0, r, 0, TAU); cx.stroke(); } }
  else if (id === 'flywheel') { cx.rotate(-ang + T * 9); cx.fillStyle = '#3a404a'; cx.beginPath(); cx.arc(0, 0, 5.5, 0, TAU); cx.fill(); cx.fillStyle = '#ffd24a'; for (let k = 0; k < 4; k++) { cx.rotate(PI / 2); cx.fillRect(1, -0.8, 4.5, 1.6); } }
  else if (id === 'coil') { cx.rotate(-ang); cx.strokeStyle = '#4ac0ff'; cx.lineWidth = 1.3; cx.beginPath(); for (let k = 0; k <= 12; k++) { const yy = -6 + k; const xx = sin(k * 1.6 + T * 4) * 4; k ? cx.lineTo(xx, yy) : cx.moveTo(xx, yy); } cx.stroke(); }
  else if (id === 'pulsar') { cx.rotate(-ang); cx.fillStyle = '#1f2c40'; cx.beginPath(); cx.arc(0, 0, 5, 0, TAU); cx.fill(); const f = (T * 0.8) % 1; cx.strokeStyle = `rgba(120,200,255,${1 - f})`; cx.lineWidth = 1.4; cx.beginPath(); cx.arc(0, 0, 2 + f * 6, 0, TAU); cx.stroke(); }
  else if (id === 'harden') { cx.rotate(-ang); cx.fillStyle = '#2f3a52'; cx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * PI / 3; k ? cx.lineTo(cos(a) * 6, sin(a) * 6) : cx.moveTo(cos(a) * 6, sin(a) * 6); } cx.closePath(); cx.fill(); cx.strokeStyle = '#8fd8ff'; cx.lineWidth = 1.2; cx.stroke(); }
  else if (id === 'hregen') { cx.rotate(-ang); cx.fillStyle = '#1e3a2a'; cx.fillRect(-5, -5, 10, 10); cx.fillStyle = `rgba(125,255,170,${0.6 + 0.3 * sin(T * 5)})`; cx.fillRect(-1.2, -4, 2.4, 8); cx.fillRect(-4, -1.2, 8, 2.4); }
  else if (id === 'scrap') { cx.rotate(-ang); cx.strokeStyle = '#c9b27a'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(-5, 4); cx.lineTo(-1, -2); cx.lineTo(4, -5); cx.moveTo(-1, -2); cx.lineTo(4, 1); cx.stroke(); cx.fillStyle = '#ffd54a'; cx.beginPath(); cx.arc(4, 3.5, 1.6, 0, TAU); cx.fill(); }
  else if (id === 'bulk') { cx.rotate(-ang); cx.fillStyle = '#6a6458'; cx.fillRect(-6, -6, 12, 12); cx.strokeStyle = '#2a2620'; cx.lineWidth = 1; cx.strokeRect(-6, -6, 12, 12); cx.beginPath(); cx.moveTo(-6, 0); cx.lineTo(6, 0); cx.moveTo(0, -6); cx.lineTo(0, 6); cx.stroke(); }
  cx.rotate(-ang); cx.fillStyle = '#ffd54a'; for (let k = 0; k < min(5, (lv / 2) | 0); k++) cx.fillRect(-6 + k * 3, 8, 2, 2); // level pips
  cx.restore();
}

const ESPR = {
  probe: g => { g.strokeStyle = '#555'; g.lineWidth = 1.2; for (let i = 0; i < 5; i++) { const a = PI * 0.6 + i * 0.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(a + PI) * -16, sin(a) * 14); g.stroke(); } const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 10); gr.addColorStop(0, '#777'); gr.addColorStop(1, '#1b1d22'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill(); g.fillStyle = '#f33'; g.beginPath(); g.arc(7, 0, 2.2, 0, TAU); g.fill(); },
  fighter: (g, R) => { for (const s of [-1, 1]) { const w = mirror([[14, 15 * s], [9, 17 * s]]).map(([x, y]) => [x, y]); poly(g, [[-14, 13 * s], [-9, 18 * s], [9, 18 * s], [14, 13 * s], [9, 16 * s], [-9, 16 * s]]); g.fillStyle = '#5b6068'; g.fill(); g.strokeStyle = '#1a1c20'; g.stroke(); g.fillStyle = '#2a2d33'; g.fillRect(-12, 13.5 * s - (s > 0 ? 0 : 2), 24, 2); g.strokeStyle = '#777'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 14 * s); g.stroke(); g.lineWidth = 1; } const gr = g.createRadialGradient(-2, -2, 1, 0, 0, 7); gr.addColorStop(0, '#bfc4cc'); gr.addColorStop(1, '#3a3e45'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(3, 0, 3.4, 0, TAU); g.fill(); g.strokeStyle = '#666'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(3, 0); g.lineTo(3 + cos(i * PI / 4) * 3.4, sin(i * PI / 4) * 3.4); g.stroke(); } },
  interceptor: g => { for (const s of [-1, 1]) { poly(g, [[0, 3 * s], [-4, 16 * s], [14, 18 * s], [2, 14 * s], [-2, 6 * s]]); g.fillStyle = '#4c5159'; g.fill(); g.strokeStyle = '#15171a'; g.stroke(); } const gr = g.createRadialGradient(-2, -2, 1, 0, 0, 6); gr.addColorStop(0, '#c7ccd3'); gr.addColorStop(1, '#3a3e45'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(2.5, 0, 3, 0, TAU); g.fill(); g.fillStyle = '#f44'; g.fillRect(13, -18, 2, 1.5); g.fillRect(13, 16.5, 2, 1.5); },
  bomber: (g, R) => { for (const s of [-1, 1]) { shipBody(g, R, [[18, 7 * s], [6, 2 * s], [-16, 3 * s], [-20, 9 * s], [-16, 14 * s], [8, 13 * s]], 16, '#a6abb3', '#50555d'); } g.fillStyle = '#5b6068'; g.fillRect(-6, -8, 10, 16); g.fillStyle = '#111'; g.beginPath(); g.arc(14, -8, 3, 0, TAU); g.fill(); g.fillStyle = '#7f3'; g.fillRect(-21, -12, 2, 6); g.fillRect(-21, 6, 2, 6); },
  raider: (g, R) => { const b = mirror([[22, 0], [14, -5], [-6, -6], [-16, -16], [-22, -16], [-20, -5]]); shipBody(g, R, b, 20, '#b88a5a', '#5a3b22'); for (const s of [-1, 1]) { g.fillStyle = '#6b4a2e'; g.fillRect(-24, 14 * s - 3, 22, 6); g.fillStyle = '#f80'; g.fillRect(-26, 14 * s - 2, 3, 4); } g.fillStyle = '#ffcf6a'; g.beginPath(); g.arc(10, 0, 3, 0, TAU); g.fill(); g.fillStyle = '#e33'; g.fillRect(-4, -2, 6, 4); },
  mine: g => { g.strokeStyle = '#888'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = i * PI / 4; g.beginPath(); g.moveTo(cos(a) * 6, sin(a) * 6); g.lineTo(cos(a) * 13, sin(a) * 13); g.stroke(); } const gr = g.createRadialGradient(-2, -2, 1, 0, 0, 8); gr.addColorStop(0, '#99a'); gr.addColorStop(1, '#223'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); },
  gunship: (g, R) => { const b = mirror([[48, 0], [30, -8], [0, -14], [-30, -22], [-46, -18], [-46, 0]]); shipBody(g, R, b, 40, '#bfc4cc', '#575c64'); g.fillStyle = '#2b2e34'; g.fillRect(-14, -6, 22, 12); g.fillStyle = '#9fe'; g.fillRect(30, -2, 6, 4); for (const y of [-12, 0, 12]) { g.fillStyle = '#7f7'; g.fillRect(-48, y - 2, 3, 4); } },
  frigate: (g, R) => { shipBody(g, R, mirror([[90, 0], [80, -14], [44, -26], [26, -28], [20, -10]]), 60, '#d0d4da', '#666b73'); g.fillStyle = '#3a3e45'; g.fillRect(-60, -4, 82, 8); shipBody(g, R, mirror([[-36, -6], [-40, -22], [-78, -32], [-92, -26], [-92, 0]]), 60, '#c7ccd3', '#5b6068'); g.fillStyle = '#6f6'; for (const y of [-20, -8, 8, 20]) g.fillRect(-94, y - 2, 3, 4); g.fillStyle = '#9fe'; g.fillRect(70, -3, 8, 6); },
  destroyer: (g, R) => { const tri = [[150, 0], [-110, -80], [-110, 80]]; shipBody(g, R, tri, 120, '#d6dade', '#6a7078'); g.strokeStyle = 'rgba(30,34,40,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(150, 0); g.lineTo(-110, 0); g.stroke(); shipBody(g, R, mirror([[60, 0], [20, -10], [-70, -26], [-96, -26], [-96, 0]]), 80, '#e0e3e7', '#7b818a'); shipBody(g, R, mirror([[-58, 0], [-60, -18], [-86, -20], [-90, 0]]), 30, '#eef0f2', '#8c929a'); g.fillStyle = '#ccd'; g.beginPath(); g.arc(-80, -14, 4, 0, TAU); g.arc(-80, 14, 4, 0, TAU); g.fill(); for (const y of [-50, -26, 0, 26, 50]) { g.fillStyle = '#8f8'; g.fillRect(-113, y - 4, 4, 8); } },
  station: (g, R) => { const gr = g.createRadialGradient(-50, -50, 10, 0, 0, 142); gr.addColorStop(0, '#c4c8ce'); gr.addColorStop(0.7, '#6e737b'); gr.addColorStop(1, '#2f3238'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 140, 0, TAU); g.fill(); g.save(); g.beginPath(); g.arc(0, 0, 140, 0, TAU); g.clip(); panelLines(g, R, 120, -140, 140, -140, 140); greeble(g, R, 400, -140, 140, -140, 140); for (let k = -4; k <= 4; k++) { g.strokeStyle = 'rgba(20,22,28,.35)'; g.beginPath(); g.ellipse(0, 0, 140, abs(k) * 34 + 1, 0, 0, TAU); g.stroke(); } g.fillStyle = 'rgba(15,16,20,.85)'; g.fillRect(-140, -4, 280, 8); g.restore(); const dg = g.createRadialGradient(46, -54, 2, 46, -54, 30); dg.addColorStop(0, '#5f6'); dg.addColorStop(0.25, '#445'); dg.addColorStop(1, '#1f2126'); g.fillStyle = dg; g.beginPath(); g.arc(46, -54, 28, 0, TAU); g.fill(); g.strokeStyle = '#111'; g.stroke(); },
};
const ESIZE = { probe: [40, 40], fighter: [40, 44], interceptor: [40, 44], bomber: [50, 40], raider: [56, 44], mine: [32, 32], gunship: [100, 56], frigate: [190, 72], destroyer: [270, 170], station: [290, 290] };
function enemySprite(t, sc) { const T = ETYPES[t], k = T.id; if (!ESPR[k]) return null; const [w, h] = ESIZE[k]; sc = sc || 1; if (sc < 1.12) { const c = spr('e' + k, w, h, ESPR[k]); c.bs = sc; return c; } const q = Math.round(sc * 5) / 5, c = spr('e' + k + '@' + q, w * q, h * q, (g, R) => { g.scale(q, q); ESPR[k](g, R); }); c.bs = sc / q; return c; }
const SCT = {};
function scaledType(t, sc) { const T0 = ETYPES[t]; if (!sc || sc < 1.005) return T0; const key = t + '@' + sc.toFixed(2); let T1 = SCT[key]; if (T1) return T1; const H = T0.hull, h = H ? Object.assign({}, H, { a: H.a && H.a * sc, b: H.b && H.b * sc, r: H.r && H.r * sc, p: H.p && H.p.map(q => [q[0] * sc, q[1] * sc]) }) : H; return SCT[key] = Object.assign({}, T0, { r: T0.r * sc, hull: h, ports: T0.ports && T0.ports.map(q => Object.assign({}, q, { x: q.x * sc, y: q.y * sc })) }); }
function rockSprite(r, seed) { return spr('rock' + seed % 6 + '_' + round(r / 6), r * 2.4, r * 2.4, g => { const R = rng(seed); const pts = []; for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, d = r * (0.75 + R() * 0.3); pts.push([cos(a) * d, sin(a) * d]); } poly(g, pts); const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r); gr.addColorStop(0, '#8a7a68'); gr.addColorStop(1, '#2e2620'); g.fillStyle = gr; g.fill(); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc((R() - .5) * r, (R() - .5) * r, 2 + R() * r * 0.2, 0, TAU); g.fill(); } }); }
const ASPR = {
  fr: () => spr('afr', 90, 50, (g, R) => { shipBody(g, R, mirror([[40, 0], [34, -10], [-30, -12], [-40, -8]]), 40, '#c9c0a8', '#6b6250'); for (let i = 0; i < 4; i++) { g.fillStyle = ['#7a6040', '#4a6a7a', '#7a4a40', '#5a7a4a'][i]; g.fillRect(-26 + i * 14, -18, 12, 8); g.fillRect(-26 + i * 14, 10, 12, 8); } g.fillStyle = '#9fe'; g.fillRect(34, -3, 5, 6); g.fillStyle = '#6cf'; g.fillRect(-43, -6, 3, 12); }),
  fs: () => spr('afs', 200, 200, (g, R) => { g.strokeStyle = '#99a3ad'; g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 80, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 80, 0, TAU); g.stroke(); for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * PI / 2); g.fillStyle = '#7d868f'; g.fillRect(16, -4, 60, 8); g.restore(); } const gr = g.createRadialGradient(-6, -6, 2, 0, 0, 22); gr.addColorStop(0, '#e6eaee'); gr.addColorStop(1, '#5b636b'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill(); g.fillStyle = '#5cf'; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.fillRect(cos(a) * 80 - 1.5, sin(a) * 80 - 1.5, 3, 3); } }),
  pax: () => spr('apax', 130, 70, (g, R) => { shipBody(g, R, mirror([[56, 0], [44, -12], [-40, -16], [-56, -10]]), 56, '#dfe6ee', '#6a7686'); g.fillStyle = '#3a4a60'; g.fillRect(-30, -9, 62, 18); for (let i = 0; i < 8; i++) { g.fillStyle = '#ffe9a0'; g.fillRect(-26 + i * 7.5, -6, 4.5, 12); } g.fillStyle = '#9fe'; g.fillRect(44, -4, 7, 8); g.fillStyle = '#6cf'; g.fillRect(-60, -9, 4, 18); }),
  pod: () => spr('apod', 40, 30, (g, R) => { shipBody(g, R, mirror([[14, 0], [10, -7], [-12, -8], [-14, -4]]), 14, '#e8e2d0', '#857a60'); g.fillStyle = '#6cf'; g.fillRect(4, -3, 6, 6); }),
};
// v3 enemy art
Object.assign(ESPR, {
  warden: (g, R) => { shipBody(g, R, mirror([[18, 0], [8, -7], [-8, -9], [-16, -4], [-16, 0]]), 18, '#aab0c2', '#444a60'); g.strokeStyle = '#c9a0ff'; g.lineWidth = 2; g.beginPath(); g.arc(14, 0, 9, -1.2, 1.2); g.stroke(); g.fillStyle = '#d9b8ff'; g.beginPath(); g.arc(14, 0, 2.5, 0, TAU); g.fill(); for (const s of [-1, 1]) { g.fillStyle = '#2a2d33'; g.fillRect(2, 8 * s - 1, 12, 2); g.fillStyle = '#6f6'; g.fillRect(14, 8 * s - 1, 2, 2); } g.fillStyle = '#9fe'; g.fillRect(6, -2, 4, 4); },
  lancer: (g, R) => { shipBody(g, R, mirror([[26, 0], [14, -5], [-10, -8], [-24, -6], [-26, 0]]), 24, '#9aa2b0', '#3c424e'); g.fillStyle = '#20242b'; g.fillRect(8, -2.5, 24, 5); g.strokeStyle = '#39ff4a'; g.lineWidth = 1.5; for (const x of [12, 18, 24]) { g.beginPath(); g.arc(x, 0, 3.4, 0, TAU); g.stroke(); } for (const s of [-1, 1]) { poly(g, [[-6, 6 * s], [-16, 16 * s], [-24, 14 * s], [-18, 6 * s]]); g.fillStyle = '#4c525e'; g.fill(); g.strokeStyle = '#15171a'; g.stroke(); } g.fillStyle = '#ffcf6a'; g.fillRect(-27, -3, 2, 6); },
  swarm: g => { g.strokeStyle = '#555'; g.lineWidth = 1.2; for (const a of [-0.9, 0, 0.9]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(-9, a * 9); g.stroke(); } poly(g, [[9, 0], [-4, -5], [-4, 5]]); const gr = g.createLinearGradient(-4, 0, 9, 0); gr.addColorStop(0, '#333'); gr.addColorStop(1, '#8a9099'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#111'; g.stroke(); g.fillStyle = '#f33'; g.beginPath(); g.arc(4, 0, 1.4, 0, TAU); g.fill(); },
  corvette: (g, R) => { shipBody(g, R, mirror([[58, 0], [48, -9], [24, -17], [-20, -20], [-46, -16], [-58, -8], [-58, 0]]), 56, '#b6bfd0', '#46506a'); shipBody(g, R, mirror([[30, 0], [14, -8], [-30, -11], [-40, -6]]), 30, '#cfd6e3', '#6b768e'); g.fillStyle = '#26324a'; g.fillRect(-10, -5, 28, 10); for (const x of [-16, 0, 16]) for (const s of [-1, 1]) { g.fillStyle = '#7d89a8'; g.fillRect(x - 3, 17 * s - (s > 0 ? 0 : 2), 6, 2); } g.fillStyle = '#9fe'; g.fillRect(40, -2.5, 8, 5); g.fillStyle = '#6f6'; for (const y of [-10, -3, 3, 10]) g.fillRect(-60, y - 1.5, 3, 3); },
  mcruiser: (g, R) => { shipBody(g, R, mirror([[66, 0], [54, -10], [30, -20], [-30, -24], [-58, -18], [-68, -8], [-68, 0]]), 64, '#c2b9a8', '#5c5040'); for (const s of [-1, 1]) { shipBody(g, R, [[46, 10 * s], [38, 26 * s], [4, 28 * s], [8, 12 * s]], 24, '#8a8f6a', '#3a3d28'); g.fillStyle = '#1a1c14'; for (let k = 0; k < 4; k++) g.fillRect(8 + k * 8, 26 * s - 2, 5, 4); g.fillStyle = '#6f6'; for (let k = 0; k < 4; k++) g.fillRect(8 + k * 8, 26 * s - 1, 5, 2); } g.fillStyle = '#2d281e'; g.fillRect(-60, -6, 8, 12); g.fillStyle = '#9fe'; g.fillRect(50, -2.5, 8, 5); g.fillStyle = '#f93'; g.fillRect(-70, -4, 3, 8); },
  carrier: (g, R) => { shipBody(g, R, mirror([[124, 0], [112, -10], [74, -26], [20, -42], [-70, -46], [-112, -38], [-124, -20], [-124, 0]]), 130, '#c6ccd6', '#4d5666'); g.fillStyle = '#2a303b'; g.fillRect(-100, -30, 150, 60); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; for (let x = -96; x < 48; x += 14) { g.beginPath(); g.moveTo(x, -30); g.lineTo(x, 30); g.stroke(); } g.fillStyle = '#ffd24a'; for (let x = -92; x < 46; x += 14) { g.fillRect(x, -29, 6, 2); g.fillRect(x, 27, 6, 2); } shipBody(g, R, mirror([[90, 0], [70, -8], [40, -12], [40, 0]]), 40, '#dde2ea', '#7a8498'); g.fillStyle = '#9fe'; g.fillRect(100, -3, 10, 6); g.fillStyle = '#7bff9a'; for (const y of [-14, -5, 5, 14]) g.fillRect(-127, y - 2, 4, 4); },
  dreadnought: (g, R) => { const tri = [[200, 0], [-150, -110], [-150, 110]]; shipBody(g, R, tri, 200, '#cfd5df', '#4a5262'); shipBody(g, R, mirror([[150, 0], [60, -14], [-90, -52], [-136, -52], [-136, 0]]), 160, '#dfe3ea', '#6d778c'); shipBody(g, R, mirror([[70, 0], [30, -10], [-96, -30], [-126, -30], [-126, 0]]), 110, '#e8ecf2', '#8791a6'); g.strokeStyle = 'rgba(25,30,40,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(200, 0); g.lineTo(-150, 0); g.stroke(); shipBody(g, R, mirror([[-60, 0], [-70, -22], [-118, -26], [-124, 0]]), 50, '#f0f2f5', '#9aa4b8'); g.fillStyle = '#a6e0ff'; g.beginPath(); g.arc(-96, -16, 5, 0, TAU); g.arc(-96, 16, 5, 0, TAU); g.fill(); g.fillStyle = '#39ff4a'; g.globalAlpha = 0.75; g.fillRect(150, -2, 44, 4); g.globalAlpha = 1; for (const y of [-80, -52, -26, 0, 26, 52, 80]) { g.fillStyle = '#8f8'; g.fillRect(-153, y - 4, 4, 8); } },
});
Object.assign(ESPR, { // v6: kamikaze bomb ship: stubby hazard-striped hull, spiked nose, big red bomb belly
  kamikaze: (g, R) => { g.strokeStyle = '#3a3d44'; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-6, 7 * s); g.lineTo(-14, 15 * s); g.stroke(); }
    g.fillStyle = '#4b4f58'; g.strokeStyle = '#15171a'; g.lineWidth = 1.2; poly(g, [[20, 0], [10, -9], [-10, -11], [-16, -6], [-16, 6], [-10, 11], [10, 9]]); g.fill(); g.stroke();
    g.fillStyle = '#ffcc1a'; for (let i = 0; i < 3; i++) { g.fillRect(-9 + i * 7, -10, 3.5, 20); }
    g.fillStyle = '#1a1c20'; g.beginPath(); g.arc(2, 0, 6.5, 0, TAU); g.fill(); g.fillStyle = '#ff2a1a'; g.beginPath(); g.arc(2, 0, 4.4, 0, TAU); g.fill(); g.fillStyle = '#ffd0c0'; g.beginPath(); g.arc(1, -1, 1.6, 0, TAU); g.fill();
    g.fillStyle = '#c9ccd2'; poly(g, [[20, 0], [27, -2], [27, 2]]); g.fill(); poly(g, [[20, -5], [25, -8], [22, -2]]); g.fill(); poly(g, [[20, 5], [25, 8], [22, 2]]); g.fill(); }
});
Object.assign(ESIZE, { kamikaze: [60, 44], warden: [48, 40], lancer: [64, 44], swarm: [28, 24], corvette: [150, 60], mcruiser: [160, 74], carrier: [280, 120], dreadnought: [450, 290] });
// enemy shield bubble (violet: neither the player's blue nor the enemy green)
function enemyShield(x, y, r, f, T) {
  if (VX.eid != null) vxAccent(vxEnt('shield_ripple', VX.eid), x, y, r * 1.08, T, '#d6a8ff', 0.3 + 0.3 * f);   // v14 shield ripple variant
  cx.save(); cx.translate(x, y); const pulse = 0.5 + sin(T * 4 + x) * 0.15;
  const gr = cx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.05); gr.addColorStop(0, 'rgba(180,120,255,0)'); gr.addColorStop(0.85, `rgba(190,130,255,${0.12 * pulse + 0.1 * f})`); gr.addColorStop(1, `rgba(220,180,255,${0.5 * f + 0.15})`);
  cx.fillStyle = gr; cx.beginPath(); cx.arc(0, 0, r * 1.05, 0, TAU); cx.fill();
  cx.strokeStyle = `rgba(215,170,255,${0.35 + 0.5 * f})`; cx.lineWidth = 2; cx.setLineDash([10, 6]); cx.lineDashOffset = -T * 20; cx.beginPath(); cx.arc(0, 0, r * 1.04, 0, TAU); cx.stroke(); cx.setLineDash([]); cx.restore();
}

// ---------- planets: per-pixel fractal noise on a lit sphere ----------
const PSIZE = 320;
function h3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vn(x, y, z) { const xi = floor(x), yi = floor(y), zi = floor(z), xf = x - xi, yf = y - yi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const a = (i, j, k) => h3(xi + i, yi + j, zi + k); return lerp(lerp(lerp(a(0, 0, 0), a(1, 0, 0), u), lerp(a(0, 1, 0), a(1, 1, 0), u), v), lerp(lerp(a(0, 0, 1), a(1, 0, 1), u), lerp(a(0, 1, 1), a(1, 1, 1), u), v), w); }
function fbm(x, y, z, o = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vn(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ramp = (stops, t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i]; return mixc(c0, c1, (t - t0) / (t1 - t0 || 1)); } return stops[stops.length - 1][1]; };
const R3 = a => a.map(([t, c]) => [t, hex(c)]);
const PK = {
  rocky: { atm: '#ffc89a', f: 2.2, ramp: R3([[0, '#3b2c22'], [0.4, '#6b5240'], [0.6, '#9b7b5d'], [0.8, '#c4a27c'], [1, '#e8d3b0']]) },
  desert: { atm: '#ffe0a8', f: 1.8, ramp: R3([[0, '#7a4a22'], [0.4, '#b9803f'], [0.65, '#e0b878'], [1, '#f8e2b0']]), dunes: 1 },
  ice: { atm: '#bfeaff', f: 2.4, ramp: R3([[0, '#7ea8c4'], [0.5, '#cfe8f5'], [1, '#ffffff']]), cracks: 1 },
  lava: { atm: '#ff7a3a', f: 2.6, ramp: R3([[0, '#1a0a06'], [0.45, '#3a1a10'], [0.55, '#8a2a10'], [0.7, '#ff5a1a'], [1, '#ffd070']]), lava: 1 },
  ocean: { atm: '#7fc8ff', f: 2.0, sea: 0.5, deep: '#0b2f66', shallow: '#2a7ad0', land: R3([[0, '#3f7a3a'], [0.5, '#6b8f46'], [0.8, '#8a7a52'], [1, '#d8d4c4']]), clouds: 0.55, caps: 1 },
  jungle: { atm: '#9fe89a', f: 2.2, sea: 0.38, deep: '#0d3a4a', shallow: '#1f8a8c', land: R3([[0, '#134a1c'], [0.5, '#2d7a2a'], [0.8, '#5a9a3a'], [1, '#a8c070']]), clouds: 0.5, caps: 0.5 },
  toxic: { atm: '#c8ff7a', f: 2.4, ramp: R3([[0, '#2e3d10'], [0.4, '#6a8a20'], [0.7, '#b8d040'], [1, '#f0f090']]), clouds: 0.8, cloudCol: '#e8f58a' },
  gas: { atm: '#ffd9a0', bands: R3([[0, '#7a4a2a'], [0.25, '#c48a52'], [0.5, '#e6c898'], [0.75, '#a2643a'], [1, '#f2dcb0']]), spot: 1 },
  storm: { atm: '#9ad0ff', bands: R3([[0, '#1d3a5a'], [0.3, '#3c6a9a'], [0.55, '#8ab4d8'], [0.8, '#2a4a70'], [1, '#c8e0f4']]), swirl: 1 },
  ringed: { atm: '#ffe6b0', bands: R3([[0, '#a07a50'], [0.3, '#d8b888'], [0.6, '#b8946a'], [1, '#efdcb8']]), ring: 1 },
  moon: { atm: null, f: 3.0, ramp: R3([[0, '#4a4a4e'], [0.5, '#8a8a8e'], [1, '#c8c8cc']]), craters: 1 },
  city: { atm: '#7fb0ff', f: 2.0, sea: 0.48, deep: '#0a1f48', shallow: '#1a4a98', land: R3([[0, '#2a4a30'], [0.6, '#4a6a3a'], [1, '#8a8a70']]), clouds: 0.4, lights: 1 },
};
function planetCanvas(pl) {
  const key = 'P' + pl.seed + pl.kind; if (SPR[key]) return SPR[key];
  const size = PSIZE, c = SPR[key] = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const K = PK[pl.kind] || PK.rocky, R = rng(pl.seed), sd = R() * 100, C = size / 2, rad = size * (PK[pl.kind] && PK[pl.kind].ring ? 0.25 : 0.36);
  const tilt = (R() - 0.5) * 0.8, ct = cos(tilt), st = sin(tilt), L = [-0.55, -0.45, 0.7], ll = hypot(...L); L[0] /= ll; L[1] /= ll; L[2] /= ll;
  const img = g.createImageData(size, size), D_ = img.data, atmC = K.atm ? hex(K.atm) : null;
  const craters = []; if (K.craters) for (let i = 0; i < 28; i++) craters.push([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, 0.05 + R() * R() * 0.22]);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const dx = (px - C) / rad, dy = (py - C) / rad, d2_ = dx * dx + dy * dy, o = (py * size + px) * 4;
    if (d2_ > 1.0) { // atmosphere halo
      if (atmC) { const e = Math.max(0, 1 - (sqrt(d2_) - 1) / 0.16); if (e > 0) { const lit = clamp(0.35 + (dx * L[0] + dy * L[1]) * -0.5, 0.1, 1); D_[o] = atmC[0]; D_[o + 1] = atmC[1]; D_[o + 2] = atmC[2]; D_[o + 3] = e * e * 150 * lit; } }
      continue;
    }
    const dz = sqrt(1 - d2_); let x = dx, y = dy * ct - dz * st, z = dy * st + dz * ct; // rotate for axial tilt
    let col, spec = 0, night = 0;
    if (K.bands) { const warp = fbm(x * 2 + sd, y * 2, z * 2, 3) * (K.swirl ? 0.5 : 0.22); let t = (y + warp * 0.6 + sin(y * 14 + fbm(x * 3, y * 3, sd) * 3) * 0.05) * 3.2; t = (t - floor(t)); const n = fbm(x * 6 + sd, y * 14, z * 6, 4); col = ramp(K.bands, clamp(t * 0.85 + n * 0.3, 0, 1));
      if (K.spot) { const sx = x - 0.35, sy = y - 0.3, e = (sx * sx / 0.04 + sy * sy / 0.012); if (e < 1) col = mixc(col, hex('#b84a2a'), (1 - e) * 0.8); }
      if (K.swirl) { const a = atan2(y - 0.1, x + 0.2), r = hypot(x + 0.2, y - 0.1); const sw = sin(a * 2 + r * 18 + fbm(x * 4, y * 4, z * 4) * 4); if (r < 0.5) col = mixc(col, [235, 245, 255], clamp(sw * 0.4 * (0.5 - r) * 2, 0, 0.5)); } }
    else {
      const f = K.f, h = fbm(x * f + sd, y * f + sd, z * f, 6);
      if (K.sea !== undefined) { // continents + sea
        if (h < K.sea) { const t = clamp(h / K.sea, 0, 1); col = mixc(hex(K.deep), hex(K.shallow), t * t * t); spec = 0.6; } else { col = ramp(K.land, clamp((h - K.sea) / (1 - K.sea) * 1.6, 0, 1)); }
        const lat = abs(y); if (K.caps && lat > 0.82 - fbm(x * 4, y * 4, z * 4 + sd, 3) * 0.2 * K.caps - (h > K.sea ? 0.04 : 0)) col = mixc(col, [245, 248, 255], 0.85);
      } else {
        col = ramp(K.ramp, clamp(h * 1.25 - 0.1, 0, 1));
        if (K.dunes) { const dn = sin((x * 5 + fbm(x * 3, y * 3, z * 3 + sd, 3) * 4) * 3); col = mixc(col, [255, 240, 200], clamp(dn * 0.12, 0, 0.18)); }
        if (K.cracks) { const cr = abs(fbm(x * 7 + sd, y * 7, z * 7, 3) - 0.5); if (cr < 0.018) col = mixc(col, [90, 140, 190], 0.7); }
        if (K.lava) { const cr = abs(fbm(x * 4.5 + sd, y * 4.5, z * 4.5, 4) - 0.5); if (cr < 0.045) { col = mixc(col, [255, 150, 40], 1 - cr / 0.045); night = 1; } }
        if (K.craters) for (const q of craters) { const cd = hypot(x - q[0], y - q[1], z - q[2]); if (cd < q[3] && z > -0.1) { const t = cd / q[3]; col = mixc(col, t > 0.8 ? [220, 220, 224] : [50, 50, 54], t > 0.8 ? (t - 0.8) * 3 : (0.8 - t) * 0.6); } }
      }
      { const dt3 = fbm(x * K.f * 4 + sd * 3, y * K.f * 4, z * K.f * 4, 3), sl = fbm(x * K.f * 9 + sd, y * K.f * 9, z * K.f * 9, 2); col = [col[0], col[1], col[2]].map(v => v * (0.84 + 0.3 * dt3 + 0.06 * (sl - 0.5))); }
      if (K.clouds) { const cl = fbm(x * 3.2 + sd * 2, y * 3.6, z * 3.2, 5); const cc = clamp((cl - (0.72 - K.clouds * 0.25)) * 3.4, 0, 0.8); if (cc > 0) col = mixc(col, K.cloudCol ? hex(K.cloudCol) : [250, 252, 255], cc); }
    }
    // lighting: lambert + terminator softness; atmosphere limb glow
    const nx = dx, ny = dy, nz = dz, lam = nx * L[0] + ny * L[1] + nz * L[2], lit = clamp(lam * 1.15 + 0.08, 0, 1), amb = 0.07;
    let sh = amb + (1 - amb) * lit * lit * (3 - 2 * lit);
    if (K.lights && lit < 0.25) { const cn = fbm(x * 14 + sd, y * 14, z * 14, 3); if (cn > 0.62 && (K.sea === undefined || fbm(x * K.f + sd, y * K.f + sd, z * K.f, 6) > K.sea)) { const li = (cn - 0.62) * 6 * (0.25 - lit) * 4; col = mixc(col, [255, 210, 120], clamp(li, 0, 1)); sh = max(sh, 0.5 * clamp(li, 0, 1)); } }
    let r = col[0] * sh, gg = col[1] * sh, b = col[2] * sh;
    if (night) { r += col[0] * 0.5 * (1 - sh); gg += col[1] * 0.3 * (1 - sh); }
    if (spec) { const hh = clamp(nx * (L[0]) + ny * (L[1]) + nz * (L[2] + 1), 0, 2) / 2; const sp = Math.pow(hh, 40) * spec * lit; r += 255 * sp; gg += 255 * sp; b += 255 * sp; }
    if (atmC) { const rim = Math.pow(1 - nz, 2.6) * (0.2 + 0.8 * clamp(lam + 0.4, 0, 1)); r = r * (1 - rim * 0.6) + atmC[0] * rim * 0.6; gg = gg * (1 - rim * 0.6) + atmC[1] * rim * 0.6; b = b * (1 - rim * 0.6) + atmC[2] * rim * 0.6; }
    const edge = clamp((1 - sqrt(d2_)) * rad / 1.5, 0, 1);
    D_[o] = r; D_[o + 1] = gg; D_[o + 2] = b; D_[o + 3] = 255 * edge;
  }
  g.putImageData(img, 0, 0);
  if (K.ring) { // tilted ring: back half behind the planet already hidden by painting order -> draw whole ring, then redraw the planet front over the near half
    const rr = rad * 1.9, ry = rr * 0.28, rot = -0.35 + (R() - 0.5) * 0.3;
    const pl2 = document.createElement('canvas'); pl2.width = pl2.height = size; pl2.getContext('2d').drawImage(c, 0, 0);
    g.clearRect(0, 0, size, size);
    const drawRing = (back) => { g.save(); g.translate(C, C); g.rotate(rot); g.beginPath(); g.rect(-size, back ? -size : 0, size * 2, size); g.clip();
      for (let k = 0; k < 14; k++) { const t = k / 13, r0 = rr * (0.62 + t * 0.38), a = 0.12 + 0.45 * abs(sin(k * 1.9 + pl.seed)) * (k % 5 === 4 ? 0.2 : 1); g.strokeStyle = `rgba(${220 - k * 3},${196 - k * 4},${150 - k * 4},${a})`; g.lineWidth = rr * 0.035; g.beginPath(); g.ellipse(0, 0, r0, r0 * 0.28, 0, 0, TAU); g.stroke(); } g.restore(); };
    drawRing(true); g.drawImage(pl2, 0, 0); drawRing(false);
  }
  return c;
}

// starfield + nebula
const STARS = []; for (let l = 0; l < 3; l++) for (let i = 0; i < 120; i++) STARS.push({ l, x: random() * 2000, y: random() * 2000, s: random() * 1.3 + 0.3 + l * 0.35, c: ['#9bf', '#fff', '#ffd', '#cdf'][floor(random() * 4)] });
STARS.sort((a, b) => a.l - b.l || (a.c < b.c ? -1 : a.c > b.c ? 1 : 0));
let bgPlCache = { k: '', c: null };
function bgPlanetSpr(pl, sz) { const s2 = max(64, round(sz / 32) * 32), k = pl.seed + '|' + pl.kind + '|' + s2; if (bgPlCache.k === k && bgPlCache.c) return bgPlCache.c; const pc = planetCanvas(pl, 512), c = document.createElement('canvas'); c.width = c.height = s2; const g = c.getContext('2d'); g.globalAlpha = 0.6; g.drawImage(pc, 0, 0, s2, s2); bgPlCache = { k, c }; return c; }
function drawStars() {
  let lastC = null, lastA = -1;
  const n = QUAL.starLayers * 120;
  for (let i = 0; i < n; i++) {
    const s = STARS[i], f = 0.15 + s.l * 0.25, x = ((s.x - camX * f) % 2000 + 2000) % 2000, y = ((s.y - camY * f) % 2000 + 2000) % 2000;
    if (x > W || y > H) continue;
    const a = 0.5 + s.l * 0.2;
    if (s.c !== lastC) { cx.fillStyle = s.c; lastC = s.c; }
    if (a !== lastA) { cx.globalAlpha = a; lastA = a; }
    cx.fillRect(x, y, s.s, s.s);
  }
  cx.globalAlpha = 1;
}
const neb = document.createElement('canvas'); neb.width = neb.height = 512; { const g = neb.getContext('2d'); g.fillStyle = '#04050c'; g.fillRect(0, 0, 512, 512); g.globalAlpha = 0.9; for (let i = 0; i < 9; i++) { const x = random() * 512, y = random() * 512, r = 80 + random() * 160, col = ['#3a1a6a', '#6a1a3a', '#1a3a6a', '#2a1050'][i % 4]; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, col + '40'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); } } g.globalAlpha = 1; }
// v16: glow sprites are cached per (colour, radius). Fractional radii are bucketed (callers pass a destination size) and colours are
// snapped to a 5-bit-per-channel grid (±4/255: invisible on a soft glow), so pulsing/variant/power-tinted glows reuse sprites instead of
// creating a new canvas + gradient every frame; the cache is also capped (oldest dropped) so a long session cannot grow it without bound.
const glowC = new Map(), GQ = c => { const v = parseInt(c.slice(1), 16), q = x => min(255, round(x / 8) * 8).toString(16).padStart(2, '0'); return '#' + q(v >> 16 & 255) + q(v >> 8 & 255) + q(v & 255); };
function glow(col, r) { if (r !== (r | 0)) r = r < 16 ? ceil(r) : r < 64 ? ceil(r / 4) * 4 : ceil(r / 16) * 16; if (col.length === 4) col = '#' + col[1] + col[1] + col[2] + col[2] + col[3] + col[3]; if (col.length === 7 && col[0] === '#') col = GQ(col); const k = col + r; let c = glowC.get(k); if (c) return c;
  if (glowC.size >= 700) { let n = 0; for (const kk of glowC.keys()) { glowC.delete(kk); if (++n >= 200) break; } }
  c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, col); gr.addColorStop(0.35, col + '88'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); glowC.set(k, c); return c; }
// v12: stay at full quality unless FPS sits well below 50 on a weak machine
const QUAL = { parts: 1500, radMotes: 46, starLayers: 3, low: 0, lowT: 0, okT: 0, lv: 0, failAt: [0, 0, 0, 0], dpr: 0 };
// v16: render-resolution tiers (backing-store scale). Tier 0 = crisp (devicePixelRatio, capped at 1.5 and a ~4.2 MP budget);
// a weak machine steps down to 1.25, then 1.0 (CSS pixels), then 0.85 before anything else is cut. Uniform X/Y scale always.
const RS_CAP = [1.5, 1.25, 1, 0.85], RS_BUDGET = 4.2e6;
function renderScale() { const dpr = devicePixelRatio || 1, cap = RS_CAP[QUAL.lv]; let s = min(dpr, cap); if (cap >= 1 && W * H * s * s > RS_BUDGET) s = max(min(1, dpr), sqrt(RS_BUDGET / (W * H))); return s; }
function qualTick(dt, fpsNow) {
  if (QUAL.lock) return;
  if ((devicePixelRatio || 1) !== QUAL.dpr) { QUAL.dpr = devicePixelRatio || 1; resize(); }   // moved to another monitor / browser zoom
  if (fpsNow < 40) { QUAL.lowT += dt; QUAL.okT = 0; } else if (fpsNow > 56) { QUAL.okT += dt; QUAL.lowT = 0; } else { QUAL.lowT = max(0, QUAL.lowT - dt * 0.5); QUAL.okT = max(0, QUAL.okT - dt * 0.5); }
  const now = performance.now();
  if (QUAL.lowT > 1.5 && QUAL.lv < 3 && !(QUAL.lv >= 2 && fpsNow > 30)) { QUAL.failAt[QUAL.lv] = now; applyQual(QUAL.lv + 1); QUAL.lowT = 0; fps = 48; }
  else if (QUAL.okT > 4 && QUAL.lv > 0 && now - QUAL.failAt[QUAL.lv - 1] > 45000) { applyQual(QUAL.lv - 1); QUAL.okT = 0; }
}
function applyQual(lv) {
  lv = typeof lv === 'number' ? lv : lv ? 1 : 0; QUAL.lv = clamp(lv, 0, 3);
  const low = QUAL.lv > 0; QUAL.low = low ? 1 : 0; QUAL.parts = low ? 900 : 1500; QUAL.radMotes = low ? 30 : 46; QUAL.starLayers = low ? 2 : 3;
  resize();
}

// ---------- net ----------
function connect() {
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  ws = new WebSocket(url);
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'join', name: $('name').value.trim(), cid, room: me.code && !me.pub ? me.code : wantedRoom, role: me.role >= 0 ? me.role : prefRole })); };
  ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.t === 's') onSnap(m); else if (m.t === 'me') onMe(m); else if (m.t === 'toast') toast(m.m, '#ffd54a'); };
  ws.onclose = () => { if (joined) { toast('Connection lost: reconnecting…', '#f88'); setTimeout(connect, 1200); } };
}
function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function onMe(m) {
  const roleChanged = m.role !== me.role; Object.assign(me, m); localStorage.setItem('tss_cid', m.cid); cid = m.cid;
  if (roleChanged) { showCard(); abKey = ''; if (lastSnap) thr = lastSnap.sh.thr; upTree = TREE_OF[me.role]; }
  if (!$('upp').classList.contains('hide')) renderUp();
  if (!$('rolesp').classList.contains('hide')) renderRoles();
}
function onSnap(m) {
  m.tm = m.T; const est = m.T - performance.now() / 1000;
  offset = offset == null || abs(est - offset) > 1 ? est : (est > offset ? offset + (est - offset) * 0.3 : offset + (est - offset) * 0.03);
  m.eMap = new Map(m.e.map(e => [e[0], e])); m.bMap = new Map(m.eb.map(b => [b[0], b])); m.pMap = new Map(m.pp.map(p => [p[0], p])); m.aMap = new Map(m.al.map(a => [a[0], a])); m.kMap = new Map(m.pk.map(p => [p[0], p]));
  const prev = lastSnap; lastSnap = m; if (m.gx) { GAL.gx = m.gx; GAL.nodes = m.gx.n; } try { v18BarkFrame(m); } catch (err) { } snaps.push(m); if (snaps.length > 30) snaps.shift();
  if (!prev || prev.ph !== m.ph) phaseChange(prev ? prev.ph : '', m.ph, m);
  hudDom(m);
}
SFX.lance = function () { tone(90, 0.9, 'sawtooth', 0.14, 900); noise(0.7, 0.15, 3000, 200, 'bandpass'); };
// ---------- section / port names ----------
function portInfo(role, slot) { const c = lastSnap && lastSnap.crew[role]; const p = c && c[7] && c[7][slot]; if (!p) return null; const t = TREES[TREE_OF[role]].ports.find(x => x[0] === p[0]); return { id: p[0], lv: p[1], name: t ? t[1] : p[0], desc: t ? t[2] : '' }; }
function secName(k) { if (k < 6) return PORT_NAMES[k]; const r = D.secRole(k), sl = D.secSlot(k), p = portInfo(r, sl); return RSHORT[r] + ' ' + (sl === 2 ? 'Elite ' : '') + (p ? p.name : 'port ' + (sl + 1)); }
function secShort(k) { if (k < 6) return PORT_NAMES[k].replace(' Gun Turret', ' Gun').replace('Deflector Generator', 'Deflector'); const r = D.secRole(k), sl = D.secSlot(k), p = portInfo(r, sl); return RSHORT[r] + ' ' + (sl === 2 ? 'Elite ' : '') + (p ? p.name : 'port'); }
const secRole = D.secRole, HULL_T = D.HULL_T, NSEC = D.NSEC;
const hitT = new Map(), floaters = [];
function siphonFlash() {   // v10: engineer energy bar flashes when the shield feeds the pool
  const w = document.querySelector('.rrbar'); if (!w) return; w.classList.add('siphon'); clearTimeout(siphonFlash.t); siphonFlash.t = setTimeout(() => w.classList.remove('siphon'), 450);
}
function evName(i) { const c = lastSnap && lastSnap.crew[i]; return c ? c[0] : RNAME[i]; }
function secWorldLocal(k, mk) { return D.secLocal(GEO[mk], k); }
function processEvents(s) {   // v14: every event runs inside its sound-variant and animation-variant context
  for (const e of s.ev) { const k = e[0], pa = AV.cur; AV.cur = { key: VY.sfxKeyForEvent(k), v: null }; vxBegin(VY.vfxKeyForEvent(k)); VX.lock = k === 'b' ? vLock(famOfKind(e[6])) : k === 'ef' ? (e[4] ? vLock('ion') : vLock('grn', tierOf(e[5]))) : k === 'ion' || k === 'ionf' ? vLock('ion') : null; try { processEvent1(e, s); } finally { VX.lock = null; vxEnd(); AV.cur = pa; } }
}
function processEvent1(e, s) {
  {
    const k = e[0]; v18Event(e, s); if (v7Event(e, s) || v8Event(e, s) || v13Event(e, s) || v15Event(e, s)) return;
    if (k === 'b') { bolts.set(e[1], { x: e[2], y: e[3], vx: e[4], vy: e[5], kind: e[6], life: e[7] }); SFX.laser(e[6], e[2]); if (e[6] !== 4) P({ k: 2, x: e[2], y: e[3], life: e[6] === 5 ? 0.14 : 0.06, max: e[6] === 5 ? 0.14 : 0.06, r: e[6] === 5 ? 34 : 10, c: e[6] === 3 ? PORT_ORANGE : e[6] === 5 ? '#ff7af5' : e[6] === 2 || e[6] === 7 ? PILOT_YEL : PLAYER_RED }); }
    else if (k === 'x') { const b = bolts.get(e[1]); if (b) { sparks(b.x, b.y, 4, '#ff8a60', 140, 0.25, 1.5); bolts.delete(e[1]); } }
    else if (k === 'ef') { P({ k: 2, x: e[1], y: e[2], life: e[4] ? 0.25 : 0.08, max: e[4] ? 0.25 : 0.08, r: e[4] ? 30 : 12, c: ENEMY_GREEN }); SFX.elaser(e[3], e[1], e[4]); }
    else if (k === 'boom') explosion(e[1], e[2], e[3], e[4]);
    else if (k === 'kz') { const ke = lastSnap && lastSnap.e.find(q => q[0] === e[1]); if (e[2] === 1) { if (gate('kz1', 80)) { tone(900, 0.5, 'square', 0.06, 500, ke ? ke[2] : undefined); tone(1350, 0.5, 'square', 0.04, 750, ke ? ke[2] : undefined); } } else if (gate('kz2', 80)) { noise(0.5, 0.12, 400, 2800, 'bandpass', ke ? ke[2] : undefined); } }
    else if (k === 'kx') { explosion(e[1], e[2], 3, 70); ring(e[1], e[2], 10, 105, 0.45, '#ff8a1a', 5); ring(e[1], e[2], 6, 70, 0.3, '#fff0a0', 3); sparks(e[1], e[2], 30, '#ffb04a', 380, 0.6, 2.6); if (e[3]) shake = max(shake, 12); }
    else if (k === 'snp') { ring(e[1], e[2], 6, 60, 0.25, '#ff7af5', 3); shake = max(shake, 2); }
    else if (k === 'dg') { if (SFX.ui) SFX.ui(); }
    else if (k === 'hit') hitT.set(e[3], performance.now());
    else if (k === 'esh') { hitT.set(e[3], performance.now()); sparks(e[1] + (random() - .5) * 40, e[2] + (random() - .5) * 40, 3, '#d6a8ff', 120, 0.25, 1.5); if (gate('esh', 60)) tone(1500, 0.07, 'triangle', 0.04, 900, e[1]); }
    else if (k === 'shk') { ring(e[1], e[2], 6, e[3] * 1.4, 0.5, '#d6a8ff', 4); sparks(e[1], e[2], 24, '#e6c8ff', 260, 0.6, 2.2); toast('Enemy shield broken: hit the hull now', '#d6a8ff'); tone(300, 0.4, 'sawtooth', 0.07, 1200, e[1]); }
    else if (k === 'arm') { sparks(e[1], e[2], 5, '#cfe6ff', 160, 0.25, 1.5); SFX.armor(e[1]); }
    else if (k === 'pk') { explosion(e[3], e[4], 1, 14); toast(e[5] ? '💥 Enemy shipping dock destroyed: no more fighters' : '💥 Enemy gun port destroyed', '#ffcf6a'); }
    else if (k === 'dock') { ring(e[1], e[2], 4, 40, 0.4, '#ffd24a', 3); sparks(e[1], e[2], 10, '#ffd24a', 120, 0.4, 2); SFX.launch(); }
    else if (k === 'pd') { sparks(e[1], e[2], 6, ENEMY_GREEN, 160, 0.25, 1.5); SFX.pd(e[1]); }
    else if (k === 'blk') { ring(e[1], e[2], 2, 24, 0.25, SHIELD_BLUE, 2); sparks(e[1], e[2], 5, SHIELD_BLUE, 120, 0.25, 1.5); SFX.block(e[3], e[1]); }
    else if (k === 'enabs') { floaters.push({ x: e[1], y: e[2] - 16, t: 1.1, s: '+' + e[3] + ' ⚡', c: '#ffd54a' }); siphonFlash(); sparks(e[1], e[2], 6, '#ffd54a', 90, 0.3, 1.6); }
    else if (k === 'shb') { toast('🛡 SHIELD DOWN: 20s to power back up', '#7ab8ff'); tone(500, 0.6, 'sawtooth', 0.09, 70); if (lastSnap) { const sh = lastSnap.sh; ring(sh.x, sh.y, 40, 130, 0.5, SHIELD_BLUE, 5); sparks(sh.x, sh.y, 30, SHIELD_BLUE, 260, 0.6, 2); } if (me.role === SHIELD) banner('SHIELD DOWN<br><span style="font-size:.5em">20s recharge</span>', 1.6); }
    else if (k === 'shu') { toast('🛡 Shield online', '#7ab8ff'); [600, 900, 1300].forEach((f, i) => tone(f, 0.15, 'triangle', 0.07, null, null, i * 0.06)); }
    else if (k === 'lance') { SFX.lance(); shake = max(shake, 8); toast(e[1] ? '🛡 NOVA LANCE: shield fired in all directions' : '🛡 SHIELD LANCE fired', '#7ab8ff'); }
    else if (k === 'flare') { ring(e[1], e[2], 10, 360, 0.5, '#ffd890', 3); tone(900, 0.3, 'triangle', 0.07, 200); }
    else if (k === 'warp') { ring(e[1], e[2], 40, 4, 0.4, '#bff', 3); ring(e[3], e[4], 4, 50, 0.4, '#bff', 3); tone(200, 0.35, 'sine', 0.1, 1600); }
    else if (k === 'graze') { sparks(e[1], e[2], 6, '#fff', 150, 0.3, 1.5); }
    else if (k === 'sh') { sparks(e[1], e[2], 14, '#ff6a3a', 260, 0.5, 2); SFX.hit(); shake = max(shake, 9); if (secRole(e[3]) === me.role) { flash = 0.35; flashC = '#f00'; } }
    else if (k === 'sd') { SFX.alarm();
      if (e[1] === REPAIR) banner(me.role === REPAIR ? 'YOUR REPAIR BAY IS DESTROYED<br><span style="font-size:.5em">no repairs or drones until your crew fixes it</span>' : 'REPAIR BAY DESTROYED!<br><span style="font-size:.5em;color:#ffd54a">REPAIR IT IMMEDIATELY · CLICK RAPIDLY</span>', 3.2);
      else if (e[1] === me.role) banner('YOUR STATION IS DOWN<br><span style="font-size:.5em">the Repair crew must click it to repair it</span>', 2.6); }
    else if (k === 'pwr') { if (e[1]) { toast('⚡ Power restored: rerouting back online', '#ffd54a'); tone(700, 0.2, 'triangle', 0.08, 1200); } else { banner('POWER DEPLETED<br><span style="font-size:.5em;color:#ffd54a">rerouting offline · engine thrust 25% · 20s to recharge</span>', 3.2); SFX.alarm(); } }
    else if (k === 'pax') { banner('PASSENGERS ABOARD!<br><span style="font-size:.5em;color:#ffd54a">fly them back to the start</span>', 3.2); SFX.wave(); }
    else if (k === 'dr') { if (me.role === REPAIR) toast(e[1] ? '🛸 Drone recalled: repairs are 50% faster' : '🛸 Drone launched', e[1] ? '#6f6' : '#6df'); }
    else if (k === 'sr') { toast('✔ ' + secName(e[1]) + ' back online', '#7f7'); SFX.fixed(); }
    else if (k === 'port') { toast('🛠 ' + RSHORT[e[1]] + ' port ' + (e[2] + 1) + ' installed: ' + (portInfo(e[1], e[2]) || { name: e[3] }).name, '#6df'); SFX.core(); }
    else if (k === 'cv') { SFX.coin(); }
    else if (k === 'pip') { if (me.role === ENG) SFX.pip(); }
    else if (k === 'ab') { const a = ABIL[e[2]]; if (e[1] === me.role) SFX.ability(); else if (a && a.buff) toast('⚡ ' + evName(e[1]) + ': ' + a.n, '#ffd54a'); if (e[2] === 'cry') { banner('⚔ BATTLE CRY', 1.4); SFX.buff(); } if ((e[2] === 'aegis' || e[2] === 'surge' || e[2] === 'rally' || e[2] === 'medic') && e[1] !== me.role) SFX.buff(); }
    else if (k === 'sup') { const rec = e[4] || []; SFX.buff(); toast('✦ ' + (e[3] || 'Support ability'), rec.includes(me.role) ? '#7fe07f' : '#ffd54a'); if (rec.includes(me.role)) { banner((e[3] || 'BOOST') + '', 1.3); } }
    else if (k === 'buff') { if (e[2] === me.role) { banner(e[1] === 'reroute' ? '⚡ ENGINE POWER REROUTED TO YOU<br><span style="font-size:.5em">+50% fire rate · faster turret · +30% damage</span>' : '💉 STIM: +40% station speed', 1.8); SFX.buff(); } }
    else if (k === 'bl') SFX.bomb();
    else if (k === 'launch') { if (me.role === REPAIR) SFX.launch(); }
    else if (k === 'rk') SFX.rocket();
    else if (k === 'chg') SFX.charge();
    else if (k === 'pick') { if (e[1]) { SFX.core(); toast('◆ Morph Metal collected!', '#6df'); } else SFX.coin(); if (cur) floaters.push({ x: cur.x, y: cur.y - 40, t: 1, s: e[1] ? '+1 ◆' : '+' + e[2] + ' ¢', c: e[1] ? '#6df' : '#ffd54a' }); }
    else if (k === 'jump') { ring(e[1], e[2], 4, 120, 0.6, '#9cf', 4); toast('🚀 Freighter jumped to safety', '#9cf'); }
    else if (k === 'resc') { ring(e[1], e[2], 4, 80, 0.5, '#7f7', 3); toast('🛟 Hostage pod rescued', '#7f7'); SFX.fixed(); }
    else if (k === 'wave') { banner('WAVE ' + e[1], 1.5); SFX.wave(); }
    else if (k === 'boss') { banner('⚠ FLAGSHIP INBOUND', 2.2); SFX.alarm(); }
    else if (k === 'ms') { const lv = e[3] | 0; banner(e[1] + '<br><span style="font-size:.45em">' + (MTYPES[e[2]] || {}).n + ' · Lv ' + lv + '</span>', 2.4); SFX.wave();
      const fk = 'tss_full_' + me.code;
      if (lv > EFIRE_WEAK_LV) { if (!localStorage.getItem(fk)) { localStorage.setItem(fk, '1'); setTimeout(() => { banner('LEVEL ' + lv + ': ENEMY FIRE IS NOW AT FULL STRENGTH<br><span style="font-size:.45em;color:#ffd54a">levels 1–' + EFIRE_WEAK_LV + ' had ' + round((1 - EFIRE_WEAK) * 100) + '% weaker enemy bullets</span>', 5); SFX.alarm(); }, 2600); toast('⚠ Enemy fire is now at FULL strength (level ' + lv + '+)', '#f88'); } else toast('Enemy fire: full strength', '#f88'); }
      else toast('ℹ Level ' + lv + ': enemy bullet damage reduced by ' + round((1 - EFIRE_WEAK) * 100) + '% (full strength from level ' + (EFIRE_WEAK_LV + 1) + ')', '#9cf'); }
    else if (k === 'win') { banner('MISSION COMPLETE', 2.4); SFX.win(); }
    else if (k === 'lose') { banner('SHIP LOST', 2.4); SFX.lose(); }
    else if (k === 'mk') { toast('🛠 Ship upgraded to ' + MK_NAMES[e[1]] + ': the hull grew new hard-points', '#6df'); SFX.core(); }
    else if (k === 'join') toast('👤 ' + e[1] + ' joined as ' + RNAME[e[2]]);
    else if (k === 'leave') toast(e[1] + ' left · a bot took over ' + RNAME[e[2]], '#99a');
    else if (k === 'swap') toast(e[1] + ' moved to ' + RNAME[e[2]]);
  }
}

const IBUF = { o: {}, e: [], eb: [], pp: [], al: [], pk: [], dr: [] };
function interp() {
  if (!snaps.length) return null;
  const rt = performance.now() / 1000 + offset - 0.11;
  let a = snaps[0], b = snaps[snaps.length - 1];
  for (let i = snaps.length - 1; i > 0; i--) if (snaps[i - 1].tm <= rt) { a = snaps[i - 1]; b = snaps[i]; break; }
  for (const s of snaps) if (!s.done && s.tm <= rt) { s.done = true; processEvents(s); }
  const t_ = b.tm > a.tm ? clamp((rt - a.tm) / (b.tm - a.tm), 0, 1.2) : 1;
  const A_ = a.sh, B = b.sh, L = (p, q, i) => lerp(p[i], q[i], t_);
  const o = IBUF.o;
  o.s = b; o.sh = B; o.x = lerp(A_.x, B.x, t_); o.y = lerp(A_.y, B.y, t_); o.a = lerpA(A_.a, B.a, t_); o.sa = lerpA(A_.sa, B.sa, t_); o.tl = lerpA(A_.tl, B.tl, t_); o.tr = lerpA(A_.tr, B.tr, t_);
  const dr = IBUF.dr; dr.length = B.dr.length;
  for (let i = 0; i < B.dr.length; i++) { const d = B.dr[i], p = A_.dr[i]; dr[i] = d && p ? [lerp(p[0], d[0], t_), lerp(p[1], d[1], t_), lerpA(p[2], d[2], t_), d[3], d[4]] : d; }
  o.dr = dr;
  o.sd = B.sd && A_.sd ? [lerp(A_.sd[0], B.sd[0], t_), lerp(A_.sd[1], B.sd[1], t_)] : B.sd;
  const ee = IBUF.e; ee.length = b.e.length;
  for (let i = 0; i < b.e.length; i++) {
    const e = b.e[i], p = a.eMap.get(e[0]);
    if (!p) { ee[i] = e; continue; }
    let n = ee[i]; if (!n || n._b !== 1) { n = ee[i] = e.slice(); n._b = 1; } else { for (let j = 0; j < e.length; j++) n[j] = e[j]; n.length = e.length; }
    n[2] = L(p, e, 2); n[3] = L(p, e, 3); n[4] = lerpA(p[4], e[4], t_);
    if (e[8] && p[8]) n[8] = e[8].map((q, k) => p[8][k] ? [q[0], lerpA(p[8][k][1], q[1], t_), q[2]] : q);
  }
  o.e = ee;
  const eb = IBUF.eb; eb.length = b.eb.length;
  for (let i = 0; i < b.eb.length; i++) {
    const q = b.eb[i];
    if (q[7]) { const p = a.bMap.get(q[0]); eb[i] = p ? [q[0], L(p, q, 1), L(p, q, 2), q[3], q[4], q[5]] : q; }
    else { const dt_ = rt - b.tm, d_ = q[6] * (a.bMap.has(q[0]) ? dt_ : max(0, dt_)); eb[i] = [q[0], q[1] + cos(q[3]) * d_, q[2] + sin(q[3]) * d_, q[3], q[4], q[5]]; }
  }
  o.eb = eb;
  const pp = IBUF.pp; pp.length = b.pp.length;
  for (let i = 0; i < b.pp.length; i++) { const q = b.pp[i], p = a.pMap.get(q[0]); pp[i] = p ? [q[0], L(p, q, 1), L(p, q, 2), lerpA(p[3], q[3], t_), q[4]] : q; }
  o.pp = pp;
  const al = IBUF.al; al.length = b.al.length;
  for (let i = 0; i < b.al.length; i++) { const q = b.al[i], p = a.aMap.get(q[0]); al[i] = p ? [q[0], q[1], L(p, q, 2), L(p, q, 3), lerpA(p[4], q[4], t_), q[5], q[6], lerpA(p[7], q[7], t_), q[8], q[9]] : q; }
  o.al = al;
  o.wv = b.wv;
  const pk = IBUF.pk; pk.length = b.pk.length;
  for (let i = 0; i < b.pk.length; i++) { const q = b.pk[i], p = a.kMap.get(q[0]); pk[i] = p ? [q[0], L(p, q, 1), L(p, q, 2), q[3]] : q; }
  o.pk = pk;
  while (snaps.length > 2 && snaps[1].tm < rt - 0.5) snaps.shift();
  return o;
}

// ---------- input ----------
let lastAct = performance.now(); for (const ev of ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel']) addEventListener(ev, () => lastAct = performance.now(), { passive: true, capture: true });
const K = {}; let mouse = { x: 0, y: 0, down: 0 }, thr = 0.65, rtSel = -1, acts = [];
const joy = { on: 0, id: null, vx: 0, vy: 0, lastA: -PI / 2 }, tb = { f: 0, as: 0 };
function act(a) { acts.push(a); }
function rapTake() { const n = rapClicks; rapClicks = 0; return n; }
function setThr(v) { thr = clamp(Math.round(v * 100) / 100, 0.01, 1); }
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && !joined) launch(); return; }
  const k = e.key.toLowerCase(); if (k === ' ' || k === 'tab') e.preventDefault(); if (K[k]) return; K[k] = 1; audioInit(); if (!joined) return;
  if (k === 'a' || k === 's' || k === 'd') act({ a: 'q', s: 'e', d: 'r' }[k]);   // v6: abilities are A / S / D (wire names stay q/e/r)
  if (k === 'q') act('q2'); if (k === 'e' && me.role !== ENG) act('e2'); if (k === 'r') act('r2'); if (k === 'v') act('v'); if (k === 'b') act('b');
  if (k === 'f') act('f'); if (k === 'g') act('ext');   // v13: Repair crew extinguishes solar-flare fires   // v11 support ability
  if (k === 'm') setMute(!A.muted); if (k === 'n') setMusic(!A.music);
  if (k === 'h' || k === '?') toggleCard(); if (k === 'tab') togglePanel('rolesp'); if (k === 'u') togglePanel('upp');
  if (k === 'escape') escKey();
  if (me.role === ENG) { const dm = e.code.match(/^Digit([1-4])$/); if (dm) act((e.shiftKey ? 'd' : 'u') + dm[1]); if (k === 'c' || k === '0') act('z'); }
  if (me.role === REPAIR && k === 'g') act('dr');
  if (k === ' ' && me.role !== REPAIR && lastSnap && lastSnap.ph === 'mission' && lastSnap.sh.dn[REPAIR]) rapHit();
  if (me.role === REPAIR && k >= '0' && k <= '6') rtSel = k === '0' ? HULL_T : +k - 1;
  if (me.role === ENG && k === 'arrowup') { setThr(thr < 0.1 ? thr + 0.03 : thr + 0.1); e.preventDefault(); } if (me.role === ENG && k === 'arrowdown') { setThr(thr <= 0.1 ? thr - 0.03 : thr - 0.1); e.preventDefault(); }   // v6: S is an ability key now, engine throttle moved to the arrow keys / wheel
});
addEventListener('keyup', e => { K[e.key.toLowerCase()] = 0; });
addEventListener('blur', () => { for (const k in K) K[k] = 0; mouse.down = 0; });
cv.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
let dmPending = null;   // v6: one-shot 'send the drones here' command (repair player): left-click = go there, right-click = call them back to auto mode
cv.addEventListener('mousedown', e => { audioInit(); mouse.x = e.clientX; mouse.y = e.clientY; if (e.button !== 2) mouse.down = 1;
  if (me.role === REPAIR && lastSnap && lastSnap.ph === 'mission') { if (e.button === 0) { const [wx, wy] = aimWorld(cur || lastSnap.sh); dmPending = [round(wx), round(wy)]; SFX.ui(); } else if (e.button === 2) dmPending = []; } });
addEventListener('mouseup', e => { if (e.button !== 2) mouse.down = 0; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (me.role === ENG) setThr(thr - Math.sign(e.deltaY) * 0.0625); e.preventDefault(); }, { passive: false });
function setupTouch() {
  if (!isTouch) return; $('touch').classList.remove('hide');
  const jz = $('joy'), kn = $('knob');
  const upd = t => { const r = jz.getBoundingClientRect(), cxm = r.left + r.width / 2, cym = r.top + r.height / 2; let dx = (t.clientX - cxm) / (r.width / 2), dy = (t.clientY - cym) / (r.height / 2); const l = hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.vx = dx; joy.vy = dy; kn.style.transform = `translate(${dx * 42}px,${dy * 42}px)`; if (l > 0.2) joy.lastA = atan2(dy, dx); };
  jz.addEventListener('touchstart', e => { audioInit(); const t = e.changedTouches[0]; joy.on = 1; joy.id = t.identifier; upd(t); e.preventDefault(); }, { passive: false });
  jz.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === joy.id) upd(t); e.preventDefault(); }, { passive: false });
  const end = e => { for (const t of e.changedTouches) if (t.identifier === joy.id) { joy.on = 0; joy.vx = joy.vy = 0; kn.style.transform = ''; } };
  jz.addEventListener('touchend', end); jz.addEventListener('touchcancel', end);
  const hold = (id, k) => { const b = $(id); b.addEventListener('touchstart', e => { audioInit(); tb[k] = 1; e.preventDefault(); }, { passive: false }); b.addEventListener('touchend', e => { tb[k] = 0; e.preventDefault(); }, { passive: false }); };
  hold('t-f', 'f'); hold('t-as', 'as'); hold('t-sl', 'sl'); hold('t-sr', 'sr');
  const tap = (id, fn) => $(id).addEventListener('touchstart', e => { audioInit(); fn(); e.preventDefault(); }, { passive: false });
  tap('t-q', () => act('q')); tap('t-e', () => act('e')); tap('t-r', () => act('r')); tap('t-up', () => togglePanel('upp'));
}
function aimWorld(s) {
  if (isTouch && s) {
    const R = me.role === REPAIR ? 300 : 420, l = hypot(joy.vx, joy.vy);
    if (me.role === REPAIR) return [s.x + joy.vx * R, s.y + joy.vy * R];
    return [s.x + cos(joy.lastA) * R * max(0.4, l), s.y + sin(joy.lastA) * R * max(0.4, l)];
  }
  return [(mouse.x - W / 2) / Z + camX, (mouse.y - H / 2) / Z + camY];
}
setInterval(() => {
  if (!joined || !cur) return;
  const [ax, ay] = aimWorld(cur);
  const fire = mouse.down || K['enter'] || tb.f || (isTouch && joy.on && hypot(joy.vx, joy.vy) > 0.85 && (me.role === GUNL || me.role === GUNR || me.role === PILOT));
  send({ t: 'i', ax: round(ax), ay: round(ay), f: fire ? 1 : 0, as: 0, thr: round(thr * 1000) / 1000, rt: rtSel, sx: me.role === PILOT && !menuOpen() ? (((K['x'] || tb.sr) ? 1 : 0) - ((K['z'] || tb.sl) ? 1 : 0)) : 0, mb: me.role === REPAIR && MG.key ? round(MG.boost * 100) / 100 : 0, ck: rapTake(), idle: performance.now() - lastAct > 30000 ? 1 : 0, a: acts.splice(0, 6), dm: dmPending ? (() => { const d = dmPending; dmPending = null; return d; })() : undefined });
}, 50);

// ---------- UI ----------
function toast(m, c) { const d = document.createElement('div'); d.innerHTML = m; if (c) d.style.color = c; $('toasts').appendChild(d); vxUi(d, 'ui_toast'); setTimeout(() => d.remove(), 3300); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); }
let bannerT = 0; function banner(t, d = 2) { $('banner').innerHTML = t; bannerT = d; vxUi($('banner'), 'ui_banner'); }
let cardTimer = null;
function abilityList(r) { const T = TREES[TREE_OF[r]], inn = D.INNATE[TREE_OF[r]], P = me.tr && me.tr[TREE_OF[r]], l = []; if (inn) l.push(`<b class="y">A</b> ${ABIL[inn].n}`); if (P) P.path.forEach((i, rw) => { const n = T.rows[rw][i]; if (n && n.ab) l.push(`<b class="y">${rw < 2 ? 'S' : 'D'}</b> ${ABIL[n.ab].n}`); }); return l.join(' · ') || 'none yet'; }
function showCard() {
  const r = me.role; if (r < 0) return;
  $('card').innerHTML = `<span class="x">H toggles · click to close</span><h2>${RICON[r]} YOU ARE: ${RNAME[r]} · ${PORT_NAMES[r]}</h2><div>${ROLE_HELP[r]}</div><div style="margin-top:4px">Abilities: ${abilityList(r)}</div><div class="small" style="margin-top:6px;color:#bb9">${COMMON}${isTouch ? '<br>Touch: stick aims · FIRE · Q/E/R abilities · ASSIST · ★ upgrades' : ''}</div>`;
  $('card').classList.remove('hide'); clearTimeout(cardTimer); cardTimer = setTimeout(() => $('card').classList.add('hide'), 10000);
}
function toggleCard() { if ($('card').classList.contains('hide')) showCard(); else $('card').classList.add('hide'); }
$('card').onclick = () => $('card').classList.add('hide');
function togglePanel(id) { const p = $(id), was = p.classList.contains('hide'); $('rolesp').classList.add('hide'); $('upp').classList.add('hide'); if (was) { p.classList.remove('hide'); vxUi(p, 'ui_panel'); id === 'rolesp' ? renderRoles() : renderUp(); } }
const closeBtn = '<div style="text-align:right;margin-top:10px"><button data-close>Close (Esc)</button></div>';
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) e.target.closest('.panel').classList.add('hide'); });
function renderRoles() {
  const s = lastSnap; if (!s) return;
  const order = [PILOT, GUNL, GUNR, SHIELD, ENG, REPAIR];
  $('rolesp').innerHTML = '<h2>⇄ SWITCH STATION</h2><div class="small" style="margin-bottom:8px">Take any bot seat instantly. Credits are yours; each role has its own skill tree.</div><div class="rgrid">' + order.map(i => { const c = s.crew[i], mine = i === me.role; return `<button data-r="${i}" ${mine ? 'style="border-color:#ffd54a;color:#ffd54a"' : ''}>${RICON[i]} ${RNAME[i]}<small>${PORT_NAMES[i]} · ${mine ? 'YOU' : c[1] ? '🤖 ' + c[0] + ' (bot): take over' : '👤 ' + c[0]}</small></button>`; }).join('') + '</div>' + closeBtn;
  $('rolesp').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { send({ t: 'role', role: +b.dataset.r }); SFX.ui(); setTimeout(() => $('rolesp').classList.add('hide'), 150); });
}
// ----- upgrade screen: skill pyramid -----
let upTree = 'pilot', portPending = null;
const TREE_LABEL = { pilot: 'Pilot', gun: 'Gunners', engineer: 'Engineer', shield: 'Shields', repair: 'Repair/Drone' };
const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
const fxHtml = ls => ls.map(l => { const [a, b] = l.split(': '); return `<span class="fxl"><u>${cap1(a)}</u>: ${b}</span>`; }).join('');
function nodeText(n, P, r, mk) {
  if (n.ab) return `<small>${n.d}</small>`;
  const got = (P.got || []).map((arr, rr) => rr === r ? (arr || []).slice() : (arr || []).slice());
  const P2 = { path: P.path || [], got, i: P.i || {}, b: P.b || {} };
  return `<small class="fxs">${fxHtml(D.fxLines(upTree, P2, n.fx, mk))}</small>`;
}
function pyrNode(T, P, r, i, mk, inMission) {
  const n = T.rows[r][i], picked = nodeOwned(P, r, i), open = rowUnlocked(P, r), allowed = open && !picked, cost = NODE_COST[r], can = allowed && me.cr >= cost && !inMission;
  const cls = ['pn', picked ? 'own' : '', allowed ? 'ok' : '', !open ? 'lock' : '', n.ab ? 'act' : '', n.cap ? 'cap' : ''].join(' ');
  const tag = n.ab ? `<span class="y">ACTIVE</span> ` : '';
  return `<button class="${cls}" data-buy="node" data-id="${n.id}" ${can ? '' : 'disabled'} title="${n.d.replace(/"/g, '&quot;')}"><b>${picked ? '✔ ' : ''}${tag}${n.n}</b>${nodeText(n, P, r, mk)}<i>${picked ? 'OWNED' : allowed ? cost + '¢' : 'row ' + (r + 1) + ' locked'}</i></button>`;
}
function renderUp() {
  if (me.role < 0 || !me.tr || !lastSnap) return;
  const s = lastSnap, mk = s.mk, T = TREES[upTree], P = me.tr[upTree], inMission = s.ph === 'mission' || s.ph === 'result';
  const btn = (attrs, html, dis, cls = '') => `<button class="nd ${cls}" ${attrs} ${dis ? 'disabled' : ''}>${html}</button>`;
  const myT = TREE_OF[me.role];
  let h = `<h2>★ UPGRADES · <span class="y">${me.cr} ¢</span> · <span class="c">${s.co} ◆ Morph Metal</span> · ${MK_NAMES[mk]}${s.hpl ? ` · <span class="g">+${s.hpl} hull plating</span>` : ''}</h2>`;
  h += `<div class="row" style="margin:4px 0">${Object.keys(TREES).map(k => `<button data-tree="${k}" style="flex:0 0 auto;min-width:0;${k === upTree ? 'border-color:#ffd54a;color:#ffd54a' : ''}">${TREE_LABEL[k]}${k === myT ? ' (you)' : ''}</button>`).join('')}</div>`;
  if (inMission) h += '<div class="small r">Purchases unlock after the mission. You can still plan here.</div>';
  h += `<details class="small"><summary>Credits, Morph Metal and Mk costs</summary>Credits come from kills, big-ship drops and a completion bonus (the whole crew earns the same). Missions are long: expect to need <b>many</b> to finish a tree. Morph Metal (◆) is rare and shared: Mk II costs ${MK_COST[1]} ◆, Mk III ${MK_COST[2]} ◆, <b>Mk IV Leviathan ${MK_COST[3]} ◆</b>. After Mk IV each spare ◆ is either sold for <b>${CORE_RATE} ¢</b> per crew member or poured into the hull for <b>+${D.HULL_PER_METAL} max hull HP</b> (permanent).</details>`;
  // ship tier panel
  const nextMk = mk + 1;
  h += `<div class="mkrow"><canvas id="mkprev" width="260" height="110"></canvas><div>` + (nextMk <= 3
    ? `<div class="small">Ship upgrade: the hull physically grows (the Mk IV Leviathan is the biggest) and every crew station gains <b>one new permanent port socket</b>${nextMk === 3 ? ' — an <b class="c">Elite</b> one: stronger than any earlier port' : ''}.</div><button data-mk ${s.co < MK_COST[nextMk] || inMission ? 'disabled' : ''} style="border-color:#6df;margin-top:4px">🛠 Upgrade ship to <b>${MK_NAMES[nextMk]}</b> · ${MK_COST[nextMk]} ◆ (crew-wide, resets damage)</button>`
    : `<div class="small g">Ship fully upgraded (${MK_NAMES[3]}). <b>${s.co} ◆ Morph Metal</b> banked: choose what to do with it.</div><div class="row"><button data-core ${s.co < 1 || inMission ? 'disabled' : ''} style="border-color:#ffd54a;margin-top:4px">◆ → ¢ SELL 1 Morph Metal: +${CORE_RATE} ¢ for every crew member</button><button data-corehull ${s.co < 1 || inMission ? 'disabled' : ''} style="border-color:#6f6;margin-top:4px">◆ → ♥ HULL PLATING: +${D.HULL_PER_METAL} max hull HP for the ship, permanent (now ${s.sh.hm}, +${s.hpl || 0} from metal)</button></div>`) + `</div></div>`;
  // skill tree (v11: 5-4-3-3-3, buy every node, top to bottom)
  const ownedN = (P.got || []).reduce((n, a) => n + (a ? a.length : 0), 0), totalN = T.rows.reduce((n, r) => n + r.length, 0);
  const openR = T.rows.findIndex((_, r) => !rowUnlocked(P, r));
  const Sup = SUPPORT[upTree];
  if (Sup) {
    const owned = !!P.sup, canS = !owned && me.cr >= Sup.cost && !inMission;
    h += `<div class="supbuy ${owned ? 'own' : ''}"><div><b>✦ Support Ability · ${Sup.n}</b> <span class="y">[F]</span><small>${Sup.d} · cooldown ${Sup.cd}s. Bought separately from the tree. You activate it; another role gets the boost.</small></div><button data-buy="sup" data-id="${Sup.id}" ${canS ? '' : 'disabled'}>${owned ? 'OWNED' : Sup.cost + '¢'}</button></div>`;
  }
  h += `<h4 class="ph">${T.name || TREE_LABEL[upTree]} skill tree <span class="small">· rows of 5, 4, 3, 3, 3. Buy top to bottom (a row unlocks after you buy in the row above) but you can buy <b>every</b> node, not just one per row. Later rows cost more; the bottom row is the best. ${ownedN}/${totalN} owned.${openR < 0 ? ' <b class="g">Every row unlocked.</b>' : ' Next locked row ' + (openR + 1) + ' · ' + NODE_COST[openR] + '¢ once the row above has a purchase.'}</span></h4>`;
  h += '<div class="pyr">' + T.rows.map((row, r) => '<div class="pyrrow" data-r="' + r + '">' + row.map((n, i) => pyrNode(T, P, r, i, mk, inMission)).join('') + '</div>').join('') + '</div>';
  h += '<div class="row">' + T.inf.map(x => { const lv = P.i[x[0]] || 0, c = infCost(lv), cap = infCap(upTree, x[0], lv); return btn(`data-buy="inf" data-id="${x[0]}"`, `<b>${x[1]}</b> · Lv ${lv} · ${cap ? 'MAX' : c + '¢'}<small class="fxs">${fxHtml(D.fxLines(upTree, P, { [x[2]]: x[3] }, mk))}<span class="fxe">${x[0] === 'i_arc' ? 'each level +5°, max 90°' : 'each level +10% (no cap)'}</span></small>`, cap || me.cr < c || inMission); }).join('') + '</div>';
  h += '<div class="row">' + T.big.map(x => { const own = P.b[x[0]]; return btn(`data-buy="big" data-id="${x[0]}"`, `${own ? '✔ ' : '★ '}<b>${x[1]}</b> ${own ? '' : '· ' + x[3] + '¢'}${x[4] > mk ? ` · <span class="c">needs ${MK_NAMES[x[4]]}</span>` : ''}<small class="fxs"><span class="fxl">${x[2]}</span>${Object.keys(x[5] || {}).length ? fxHtml(D.fxLines(upTree, P, x[5], mk)) : ''}</small>`, own || me.cr < x[3] || x[4] > mk || inMission, own ? 'own' : ''); }).join('') + '</div>';
  // ports (this seat only; permanent)
  if (upTree === myT) {
    const crew = s.crew[me.role], inst = crew[7] || [0, 0];
    h += `<h4 class="ph">Ship ports for your station (${RNAME[me.role]}) <span class="small">· a port is a real section on the hull: it can be destroyed on its own (small fire, benefits lost) and each port is upgraded separately. <b class="r">A port choice is permanent.</b></span></h4><div class="row">`;
    for (let sl = 0; sl < 3; sl++) {
      h += `<div class="col"><h4>${sl === 2 ? '<span class="c">★ ELITE</span> Port 3' : 'Port ' + (sl + 1)} ${sl >= mk ? `<span class="c">(needs ${MK_NAMES[sl + 1]})</span>` : ''}</h4>${sl === 2 ? `<div class="small">Elite: effect ×${D.ELITE.eff}, upgrades ×${D.ELITE.per}, +${D.ELITE.maxLv} max upgrade levels, +${D.ELITE.secHp} section HP.${upTree === 'gun' ? ' <b class="y">Gun ports here can take ★ Double Barrel: twice as many rounds.</b>' : ''}</div>` : upTree === 'gun' ? '<div class="small">Gunners: the same 5 guns are offered in every port slot (you may pick one twice).</div>' : ''}`;
      const p = inst[sl];
      if (p) { const t = T.ports.find(x => x[0] === p[0]), lv = p[1], c = portUpCost(lv), u = p[2] || {}, opts = D.portUps ? D.portUps(upTree, p[0], sl) : (D.PORT_UPS[upTree + '.' + p[0]] || [D.PU_HP]), eli = sl === 2, EP = eli ? D.ELITE.per : 1;
        h += `<div class="nd own"><b>✔ ${eli ? 'Elite ' : ''}${t[1]}</b> · ${lv} upgrade level${lv === 1 ? '' : 's'} bought<small>${t[2]} <b>Next upgrade costs ${c}¢</b> (price rises with each level bought on this port).</small></div>`;
        h += opts.map(d0 => { const d = eli && d0.o !== 'dbl' ? Object.assign({}, d0, { per: d0.per * EP, max: d0.max + D.ELITE.maxLv }) : d0, l = u[d.o] || 0, full = l >= d.max; return btn(`data-pup="${sl}" data-opt="${d.o}"`, `▲ <b>${d.n}</b> · Lv ${l}/${d.max} ${full ? '(max)' : '· ' + c + '¢'}<small class="fxs"><span class="fxl">${d.d}</span><span class="fxl"><u>Now</u>: ${l ? D.puVal(d, l) : 'none'}${full ? '' : ' → ' + D.puVal(d, l + 1)}</span></small>`, full || me.cr < c || inMission); }).join(''); }
      else h += T.ports.filter(p => { const ps = D.PORT_SLOTS && D.PORT_SLOTS[upTree] && D.PORT_SLOTS[upTree][sl]; return !ps || ps.includes(p[0]); }).map(p => { const pend = portPending && portPending[0] === sl && portPending[1] === p[0]; return btn(`data-port="${sl}" data-id="${p[0]}"`, `<b>${pend ? '⚠ CLICK AGAIN: PERMANENT · ' : ''}${sl === 2 ? 'Elite ' : ''}${p[1]}</b> · ${PORT_COST[sl]}¢<small class="fxs"><span class="fxl">${p[2]}</span><span class="fxl"><u>Upgrades</u>: ${(D.portUps ? D.portUps(upTree, p[0], sl) : D.PORT_UPS[upTree + '.' + p[0]] || []).map(d => d.o === 'dbl' ? '<b class="y">★ ' + d.n + '</b>' : d.n).join(' · ')}</span></small>`, sl >= mk || me.cr < PORT_COST[sl] || inMission, pend ? 'warn' : ''); }).join('');
      h += '</div>';
    }
    h += '</div>';
  } else h += '<div class="small">Switch to that station (⇄) to buy ports for it.</div>';
  h += '<div id="upfoot"><span id="upst" class="small"></span><span><button data-close>Close (U)</button> <button id="rdy" class="hide">READY ✔</button></span></div>';
  $('upp').innerHTML = h; upFoot();
  { const c = $('mkprev').getContext('2d'); c.clearRect(0, 0, 260, 110); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, 260, 110); const sp = playerSprite(mk), W0 = sp.hw * 2, H0 = sp.hh * 2, sc = min(1, 150 / W0, 100 / H0); c.drawImage(sp, 80 - W0 * sc / 2, 55 - H0 * sc / 2, W0 * sc, H0 * sc);
    if (nextMk <= 2) { const sp2 = playerSprite(nextMk), W2 = sp2.hw * 2, H2 = sp2.hh * 2, sc2 = min(1, 110 / W2, 100 / H2); c.globalAlpha = 0.6; c.drawImage(sp2, 200 - W2 * sc2 / 2, 55 - H2 * sc2 / 2, W2 * sc2, H2 * sc2); c.globalAlpha = 1; c.fillStyle = '#6df'; c.font = '16px monospace'; c.fillText('▶', 142, 60); } }
  $('upp').querySelectorAll('[data-tree]').forEach(b => b.onclick = () => { upTree = b.dataset.tree; SFX.ui(); renderUp(); });
  $('upp').querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { send({ t: 'buy', tree: upTree, kind: b.dataset.buy, id: b.dataset.id }); SFX.coin(); });
  $('upp').querySelectorAll('[data-port]').forEach(b => b.onclick = () => { const sl = +b.dataset.port, id = b.dataset.id; if (portPending && portPending[0] === sl && portPending[1] === id) { send({ t: 'buy', tree: upTree, kind: 'port', id, slot: sl }); portPending = null; SFX.core(); } else { portPending = [sl, id]; SFX.ui(); renderUp(); } });
  $('upp').querySelectorAll('[data-pup]').forEach(b => b.onclick = () => { send({ t: 'buy', tree: upTree, kind: 'pup', slot: +b.dataset.pup, opt: b.dataset.opt }); SFX.coin(); });
  const mb = $('upp').querySelector('[data-mk]'); if (mb) mb.onclick = () => { send({ t: 'mk' }); SFX.core(); };
  const cb = $('upp').querySelector('[data-core]'); if (cb) cb.onclick = () => { send({ t: 'core' }); SFX.coin(); };
  const ch_ = $('upp').querySelector('[data-corehull]'); if (ch_) ch_.onclick = () => { send({ t: 'core', hull: 1 }); SFX.core(); };
  $('rdy').onclick = () => { const r = lastSnap && lastSnap.rdy && lastSnap.rdy.includes(me.pid); send({ t: 'ready', v: r ? 0 : 1 }); SFX.ui(); };
}
function upFoot() {
  const s = lastSnap, st = $('upst'), rb = $('rdy'); if (!s || !st) return;
  if (s.ph === 'upgrade') { const hum = s.crew.filter(c => !c[1]).length, r = (s.rdy || []).length, mine = (s.rdy || []).includes(me.pid); rb.classList.remove('hide'); rb.textContent = mine ? 'READY ✔ (undo)' : 'READY ▶'; rb.style.background = mine ? 'rgba(20,80,30,.9)' : ''; const wt = (s.wait || []).map(n => esc9(n)); st.innerHTML = `No timer: take your time. Ready <b class="y">${r}/${hum}</b> players${wt.length ? ' · waiting for <b class="y">' + wt.join(', ') + '</b>' : ' · launching…'} · bots are always ready`; }
  else { rb.classList.add('hide'); st.textContent = s.ph === 'map' ? 'Voting on the star map…' : 'Mission in progress'; }
}

// ----- star map -----
// v16: mission-card art is rendered at the card's real on-screen size (x devicePixelRatio, cap 2) with uniform scaling,
// so planets stay round at every window width instead of being stretched into the 84px-tall slot.
function mcDraw(c, o) {
  if (!o) return; const cw = c.clientWidth || 240, ch = c.clientHeight || 84, d = min(devicePixelRatio || 1, 2), bw = round(cw * d), bh = round(ch * d);
  if (c.width !== bw) c.width = bw; if (c.height !== bh) c.height = bh; c.dataset.w = cw;
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); const sc = max(cw / 512, ch / 512); g.drawImage(neb, 0, 0, cw / sc, ch / sc, 0, 0, cw, ch);
  g.fillStyle = '#fff'; for (let i = 0; i < 30; i++) g.fillRect((i * 97) % cw, (i * 53) % ch, 1, 1);
  const ps = ch * 1.333; g.drawImage(planetCanvas(o.planet), cw / 2 - ps / 2, ch * 0.483 - ps / 2, ps, ps);
}
function mcRefit() { const s = lastSnap; if (!s || !s.opts) return; $('mcards').querySelectorAll('canvas[data-pl]').forEach(c => { if (+c.dataset.w !== c.clientWidth) mcDraw(c, s.opts[+c.dataset.pl]); }); }
addEventListener('resize', () => setTimeout(mcRefit, 50));
function renderMap(s) {
  const wt = (s.wait || []).map(n => esc9(n)); $('maph').innerHTML = '★ STAR MAP · choose the next mission · <span class="y">' + (wt.length ? 'waiting for ' + wt.join(', ') : 'everyone voted: launching…') + '</span>';
  const hum = s.crew.filter(c => !c[1]).length;
  $('mapsub').innerHTML = `Campaign: ${s.md} main missions cleared · ${MK_NAMES[s.mk]} · ${s.co} ◆ Morph Metal<br>One vote each · <b class="y">a tie goes to the pilot's pick</b>${s.crew[0][1] ? ' (the pilot is a bot: the crew tiebreak decides)' : ''} · ${hum} player${hum === 1 ? '' : 's'} aboard. No timer: launches once every player has voted.`;
  const key = s.opts.map(o => o.id).join() + '|' + JSON.stringify(s.votes) + s.my;
  galSetup(); galTip(); const onMap = mapOps(GAL.gx, s.opts), k2 = key + '|' + [...onMap].join(); if (renderMap.key === k2) return; renderMap.key = k2; PNL.clear();
  $('mcards').style.display = s.opts.every(o => onMap.has(o.id)) ? 'none' : '';
  $('mcards').innerHTML = s.opts.map((o, i) => { if (onMap.has(o.id)) return ''; const v = s.votes[o.id] || 0, M = MTYPES[o.type]; return `<div class="mc ${o.kind} ${s.my === o.id ? 'voted' : ''}" data-id="${o.id}"><canvas width="240" height="120" data-pl="${i}"></canvas><span class="${o.kind === 'main' ? 'y' : 'small'}">${o.kind === 'main' ? '★ MAIN MISSION' : '◇ SIDE MISSION'}</span> · <span class="d${o.diff}">${DIFFS[o.diff].n}</span> · Lv ${o.level}<b>${o.title ? (o.ch ? 'Ch.' + o.ch + ' · ' : '') + o.title + ' — ' : ''}${o.planet.name}</b><span class="c">${M.n}</span><br><span class="small">${M.d}${o.mod && o.mod !== 'none' ? ' · ' + (MODL[o.mod] || '☄ ' + o.mod) : ''}</span><br><span class="small" style="color:${o.level > EFIRE_WEAK_LV ? '#f99' : '#9cf'}">${o.level > EFIRE_WEAK_LV ? '⚠ enemy fire: FULL strength' : 'enemy fire: -' + round((1 - EFIRE_WEAK) * 100) + '% (levels 1–' + EFIRE_WEAK_LV + ')'}</span><br><span class="small">Reward ×${DIFFS[o.diff].m}${o.diff >= 2 || o.kind === 'main' ? ' · +1 ◆ core' : ''}</span>${v13Card(o)}<br><span class="v">${v ? '▮'.repeat(min(v, 12)) + ' ' + v : ''}</span></div>`; }).join('');
  $('mcards').querySelectorAll('canvas[data-pl]').forEach(c => mcDraw(c, s.opts[+c.dataset.pl]));
  $('mcards').querySelectorAll('.mc').forEach(d => d.onclick = () => { const op = s.opts.find(q => q.id === d.dataset.id); if (op && op.type === 'fleet') return v13Suicide(op.id); send({ t: 'vote', id: d.dataset.id }); SFX.ui(); });
}
function phaseChange(from, to, s) {
  $('map').classList.toggle('hide', to !== 'map'); if (to === 'map') renderMap.key = '';
  if (to === 'upgrade') { upTree = TREE_OF[me.role] || 'pilot'; $('rolesp').classList.add('hide'); $('upp').classList.remove('hide'); renderUp(); }
  if (from === 'upgrade' && to === 'map') $('upp').classList.add('hide');
  if (to === 'result' && s.res) setTimeout(() => { const r = s.res; banner((r.win ? 'MISSION COMPLETE' : 'SHIP LOST') + `<br><span style="font-size:.45em">${r.win ? `+${r.bonus} ¢ completion bonus${r.cores ? ' · +' + r.cores + ' ◆' : ''}` : 'Regroup, upgrade, try again'}</span>`, 2.6); }, 300);
  if (to === 'mission' && !$('upp').classList.contains('hide')) $('upp').classList.add('hide');
  if (to === 'intro') startIntro(true);
  if (to === 'mission') chapterStart(s);
  if (to === 'result') chapterEnd(s);
  if (to !== 'mission') { $('comm').classList.add('hide'); commT = 0; }
}
// v5: the repair drone is a little starship with a short-range laser beam
function drawDrone(d, T) {
  const [x, y, a, hp, fi] = d; cx.drawImage(glow('#7fe8ff', 20), x - 20, y - 20); cx.drawImage(glow('#6cf', 10), x - cos(a) * 11 - 10, y - sin(a) * 11 - 10);
  cx.save(); cx.translate(x, y); cx.rotate(a); cx.scale(1.35, 1.35);
  cx.fillStyle = '#26323f'; cx.beginPath(); cx.moveTo(-7, -2); cx.lineTo(-13, -11); cx.lineTo(-3, -6); cx.closePath(); cx.fill(); cx.beginPath(); cx.moveTo(-7, 2); cx.lineTo(-13, 11); cx.lineTo(-3, 6); cx.closePath(); cx.fill();
  const g = cx.createLinearGradient(0, -7, 0, 7); g.addColorStop(0, '#f2f6fa'); g.addColorStop(0.5, '#9fb0c2'); g.addColorStop(1, '#4a5868'); cx.fillStyle = g;
  cx.beginPath(); cx.moveTo(14, 0); cx.lineTo(5, -6); cx.lineTo(-9, -5); cx.lineTo(-11, 0); cx.lineTo(-9, 5); cx.lineTo(5, 6); cx.closePath(); cx.fill(); cx.strokeStyle = '#1c2530'; cx.lineWidth = 1; cx.stroke();
  cx.fillStyle = '#5fe0ff'; cx.beginPath(); cx.ellipse(3, 0, 4.5, 2.6, 0, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.7)'; cx.fillRect(1, -1.6, 3, 1);
  cx.fillStyle = '#6fe0ff'; cx.fillRect(-12, -1.5, 3, 3); cx.fillStyle = '#ff9a40'; cx.fillRect(14, -1, 3, 2);
  cx.restore(); if (fi) cx.drawImage(glow('#aff', 14), x + cos(a) * 21 - 14, y + sin(a) * 21 - 14);
  if (hp < 1) hpBar(x, y - 18, 22, hp, hp < 0.4 ? '#f55' : '#7f7');
}
let abKey = '';
function hudDom(s) {
  v8Dom(s);
  const M = s.mi, sh = s.sh;
  let obj = '';
  if (s.ph === 'mission' && M) {
    if (M.type === 'survival') obj = `LAST STAND: survive ${max(0, M.dur - M.tm)}s more · ${M.left} hostiles`;
    else if (M.type === 'bombrun') obj = `KAMIKAZE SWARM: wave ${M.wave}/${M.waves} · ${M.left} bombers/hostiles. Shoot them early, or keep the shield facing them`;
    else if (M.type === 'siege') obj = `Destroy both fortresses · ${M.stl === undefined ? 2 : M.stl} left · ${M.left} hostiles`;
    else if (M.type === 'pirates' || M.type === 'defend') obj = `Wave ${M.wave}/${M.waves} · ${M.left} hostiles`;
    else if (M.type === 'flagship') obj = M.wave < M.waves ? `Escort wave ${M.wave}/${M.waves}` : `Destroy the flagship's gun ports · ${M.left} hostiles`;
    else if (M.type === 'station') obj = `Knock out every station battery · ${M.left} hostiles`;
    else if (M.type === 'hostages') obj = `Pods rescued ${M.got}/${M.need} (lost ${M.lost}) · fly over a pod`;
    else if (M.type === 'passengers') obj = M.pax ? `Passengers aboard! Return to the start · ${round(max(0, sh.x - (M.sx + 420)))}px to go` : `Fly to the far end and pick up the passengers · ${round(max(0, M.px - 150 - sh.x))}px to go`;
    else if (M.type === 'escort') obj = `Freighters home ${M.got} · ${s.al.filter(a => a[1] === 'fr').length} en route`;
  }
  $('mi').innerHTML = s.ph === 'mission' && M ? `<b>${M.ttl ? 'Ch.' + M.ch + ' · ' + M.ttl + ' — ' : ''}${M.planet.name}</b> · ${MTYPES[M.type].n}${M.ext ? ' <span class="y">★ EXTENDED</span>' : ''} · <span class="d${M.diff}">${DIFFS[M.diff].n}</span> Lv ${M.lv}<br>${obj}<br><span class="y">${me.cr} ¢</span> · <span class="c">${s.co} ◆</span> · ${MK_NAMES[s.mk]} · ship ${me.code}${me.pub ? ' (public)' : ''}`
    : `<b>${s.ph === 'map' ? 'STAR MAP' : s.ph === 'upgrade' ? 'UPGRADE BAY' : 'DEBRIEF'}</b> · <span class="y">${me.cr} ¢</span> · <span class="c">${s.co} ◆</span> · ship ${me.code}`;
  $('crew').innerHTML = s.crew.map((c, i) => crewLine(s, c, i)).join('');
  if (s.ph === 'map') renderMap(s);
  if (s.ph === 'upgrade' || !$('upp').classList.contains('hide')) upFoot();
  if (isTouch) $('touch').style.visibility = (!$('upp').classList.contains('hide') || !$('rolesp').classList.contains('hide') || !$('map').classList.contains('hide')) ? 'hidden' : '';
  const inM = s.ph === 'mission' && me.role >= 0;
  $('abar').classList.toggle('hide', !inM || isTouch); $('engp').classList.toggle('hide', !(inM && me.role === ENG)); $('repp').classList.toggle('hide', !(inM && me.role === REPAIR)); rapPanel(s);
  if (inM) { if (isTouch) touchLabels(s); else abilityBar(s); if (me.role === ENG) engPanel(s); if (me.role === REPAIR) repPanel(s); }
  const myB = me.role >= 0 ? s.crew[me.role][6] : []; $('buffs').innerHTML = inM && myB.length ? myB.map(b => ({ cry: '⚔ Battle Cry', reroute: '⚡ Rerouted engine power', rhalf: '⚡ Split power', stim: '💉 Stim', over: '🔥 Overcharge', ovl: '⚡ Overload', overwatch: '✦ Overwatch fire rate', cover: '✦ Covering Fire', kick: '✦ Speed burst', medfield: '✦ Med-Field repairs', feed: '✦ Power Feed' }[b] || b)).join(' · ') : '';
}
// ----- live HUD pieces (v3) -----
const HINTS = [[['Click', 'nose laser'], ['Aim', 'steer']], [['Click', 'fire turrets']], [['Click a port', 'start repair'], ['Click map', 'send drones'], ['G', 'recall drones: +50%']], [['↑/↓', 'throttle'], ['1-4 / Shift', 'power slots']], [['Aim', 'aim the arc'], ['Click', 'ION BOLT: stuns 3s'], ['Ship turns', 'arc stays put']], [['Click', 'fire turrets']]];
function crewLine(s, c, i) { const sh = s.sh, down = []; for (let k = 0; k < NSEC; k++) if (sh.dn[k] && secRole(k) === i) down.push(secShort(k)); return `<div class="${i === me.role ? 'me' : c[1] ? 'bot' : ''} ${down.length ? 'dn' : ''}">${RICON[i]} ${RSHORT[i]} ${c[1] ? '🤖' : '👤'} ${c[0]}${c[4] ? ' (idle·bot)' : ''}${c[3] ? ' 🔧' : ''}${down.length ? ' ✖ ' + down.join(', ') + ' DOWN' : ''}${c[6].length ? ' <span class="y">' + c[6].map(b => '⚡' + b).join(' ') + '</span>' : ''}</div>`; }
function abilityBar(s) {
  const r = me.role, ab = (s.crew[r][5] || []).filter(Boolean), stl = me.tr && me.tr.pilot && me.tr.pilot.i ? me.tr.pilot.i.i_strafe || 0 : 0;
  const sup = s.crew[r][8] || [0, 0, 0, null], tk = TREE_OF[r], Sup = SUPPORT[tk];
  const key = r + '|' + ab.map(a => a ? a[0] : '-').join() + '|F' + (sup[0] || 0) + '|' + (r === 0 ? stl : '');
  if (key !== abKey) {
    abKey = key;
    const acts = ABIL_ACTS || ['q', 'e', 'r', 'q2', 'e2', 'r2', 'v', 'b'];
    let html = ab.map((a, i) => `<div class="ab ${ABIL[a[0]] && ABIL[a[0]].buff ? 'buff' : ''}" data-act="${acts[i] || ('a' + i)}" title="${ABIL[a[0]] ? ABIL[a[0]].d : ''}"><span class="k">${(ABIL_KEYS && ABIL_KEYS[i]) || ''}</span>${ABIL[a[0]] ? ABIL[a[0]].n : a[0]}<div class="cdv"></div><div class="cdt"></div></div>`).join('');
    if (Sup) html += `<div class="ab supab ${sup[0] ? '' : 'lock'}" data-act="f" title="${Sup.d}"><span class="k">F</span>${sup[0] ? Sup.n : Sup.n + '<br><small>buy in U</small>'}<div class="cdv"></div><div class="cdt"></div></div>`;
    html += (r === 0 ? `<div class="ab hint strafeh" id="strafeh" title="Z / X fire the strafe thrusters (slide sideways). Strafe Thrusters is a pilot upgrade with no level cap: every level adds +10% strafe power."><span class="k" style="font-size:12px">Z / X</span>strafe<br><small>Thrusters Lv ${stl} · upgrade: U</small></div>` : '') + HINTS[r].map(h => `<div class="ab hint"><span class="k" style="font-size:12px">${h[0]}</span>${h[1]}</div>`).join('') + (r === SHIELD ? `<div class="ab hint" id="modehint"></div>` : '');
    $('abar').innerHTML = html;
    $('abar').querySelectorAll('[data-act]').forEach(d => { const f = e => { e.preventDefault(); act(d.dataset.act); }; d.addEventListener('mousedown', f); d.addEventListener('touchstart', f, { passive: false }); });
  }
  $('abar').querySelectorAll('[data-act]').forEach(d => {
    if (d.dataset.act === 'f') { const f = sup[2] ? sup[1] / sup[2] : 0; const cdv = d.querySelector('.cdv'), cdt = d.querySelector('.cdt'); if (cdv) cdv.style.height = (f * 100) + '%'; if (cdt) cdt.textContent = sup[1] > 0 ? Math.ceil(sup[1]) : ''; d.classList.toggle('ready', !!(sup[0] && sup[1] <= 0)); return; }
    const acts = ABIL_ACTS || ['q', 'e', 'r', 'q2', 'e2', 'r2', 'v', 'b'];
    const i = acts.indexOf(d.dataset.act); const a = i >= 0 ? ab[i] : null; if (!a) return;
    const f = a[2] ? a[1] / a[2] : 0; d.querySelector('.cdv').style.height = (f * 100) + '%'; d.querySelector('.cdt').textContent = a[1] > 0 ? Math.ceil(a[1]) : ''; d.classList.toggle('ready', a[1] <= 0);
  });
  const mh = $('modehint'); if (mh) { const sh = s.sh, dn = sh.shd > 0 || sh.shp <= 0; mh.innerHTML = `<span class="k" style="font-size:12px;color:${dn ? '#f88' : '#7ab8ff'}">${dn ? 'DOWN ' + Math.ceil(sh.shd) + 's' : sh.arc + '° ARC'}</span>${dn ? 'recharging' : 'HP ' + sh.shp.toFixed(1) + '/' + sh.shm.toFixed(1)}`; mh.style.borderColor = dn ? '#f88' : '#7ab8ff'; }
}
function touchLabels(s) {
  const ab = s.crew[me.role][5];
  ['q', 'e', 'r'].forEach((k, i) => { const a = ab[i], b = $('t-' + k); const t = a ? (a[1] > 0 ? Math.ceil(a[1]) + 's' : ABIL[a[0]].n.split(' ').pop().slice(0, 7)) : '🔒'; const h = `<b>${{ q: 'A', e: 'S', r: 'D' }[k]}</b><br><small>${t}</small>`; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } b.style.opacity = a && a[1] <= 0 ? 1 : 0.5; });
  $('t-alt').style.display = 'none';
}
// ---------- v4: repair side panel, per-station minigames, CLICK RAPIDLY ----------
const MGW = 360, MGH = 170;
const MG = { key: '', kind: '', boost: 0, bt: 0, mx: 180, my: 90, dn: 0, clk: 0, t: 0, S: {}, fl: 0 };
const MGN = {
  track: ['SIGNAL TRACE · Cockpit', 'Keep your cursor on the moving beacon'],
  seq: ['BOLT SEQUENCE · Turret', 'Click the numbered bolts in order 1 → 5'],
  press: ['FUEL PRESSURE · Engines', 'HOLD the mouse to raise pressure, release to drop it. Keep the needle in the green band'],
  timing: ['FREQUENCY LOCK · Deflector', 'Click when the sweep is inside the green band'],
  dial: ['BAY CALIBRATION · Repair Bay', 'Click when the dial needle crosses the green arc'],
  weld: ['SEAM WELD · Hull', 'HOLD the mouse and trace the glowing seam with the torch'],
  wire: ['WIRE PATCH · Port', 'Click a terminal on the left, then the matching colour on the right']
};
function mgKind(t) { return t === PILOT ? 'track' : (t === GUNL || t === GUNR) ? 'seq' : t === ENG ? 'press' : t === SHIELD ? 'timing' : t === REPAIR ? 'dial' : t === HULL_T ? 'weld' : 'wire'; }
const WCOL = ['#ff5a5a', '#5ad0ff', '#ffd54a', '#6dff8a'];
function mgInit(kind) {
  const S = MG.S;
  if (kind === 'seq') { S.next = 1; S.nodes = []; for (let n = 1; n <= 5; n++) { let p, k = 0; do { p = { x: 24 + Math.random() * 312, y: 48 + Math.random() * 108, n }; k++; } while (k < 40 && S.nodes.some(q => hypot(q.x - p.x, q.y - p.y) < 40)); S.nodes.push(p); } }
  if (kind === 'press') S.p = 0.3;
  if (kind === 'timing') S.c = (Math.random() - 0.5) * 1.2;
  if (kind === 'dial') S.c = Math.random() * PI * 2;
  if (kind === 'weld') { S.ph = Math.random() * 6; S.prog = 0; }
  if (kind === 'wire') { const o = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } S.right = o; S.sel = -1; S.done = [0, 0, 0, 0]; }
}
// v5 fix: no pointer capture (a lost pointerup used to leave the canvas swallowing every later click, so switching ports got stuck); listen on window instead
(function () {
  const c = $('rg'); const pos = e => { const r = c.getBoundingClientRect(); MG.mx = (e.clientX - r.left) * MGW / r.width; MG.my = (e.clientY - r.top) * MGH / r.height; };
  c.addEventListener('pointerdown', e => { pos(e); MG.dn = 1; MG.clk = 1; e.preventDefault(); });
  addEventListener('pointermove', e => { if (MG.dn || e.target === c) pos(e); });
  const up = () => { MG.dn = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up); document.addEventListener('visibilitychange', up);
})();
const seamY = (x, ph) => 108 + 26 * sin(x / 46 + ph) + 10 * sin(x / 17 + ph * 2);
function mgGood(ok, dt, tau) { MG.boost += ((ok ? 1 : 0) - MG.boost) * (1 - exp(-dt / tau)); }
function mgBank(dt) { MG.bt = max(0, MG.bt - dt); MG.boost = clamp(MG.bt / 2.5, 0, 1); }
const MGF = {
  track(g, dt, tol) {
    const t = MG.t, bx = 180 + cos(t * 0.9) * 130 + sin(t * 2.1) * 22, by = 98 + sin(t * 1.3) * 42 + cos(t * 2.7) * 10, d = hypot(MG.mx - bx, MG.my - by), ok = d < 28 * tol;
    mgGood(ok, dt, 1.2);
    g.strokeStyle = '#123'; g.lineWidth = 1; for (let x = 0; x <= MGW; x += 30) { g.beginPath(); g.moveTo(x, 24); g.lineTo(x, MGH); g.stroke(); } for (let y = 24; y <= MGH; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(MGW, y); g.stroke(); }
    g.strokeStyle = ok ? '#6f6' : '#fa4'; g.lineWidth = 2; g.beginPath(); g.arc(bx, by, 28 * tol, 0, 7); g.stroke();
    g.fillStyle = ok ? 'rgba(102,255,102,.32)' : 'rgba(255,170,68,.32)'; g.beginPath(); g.arc(bx, by, 13, 0, 7); g.fill(); g.fillStyle = ok ? '#6f6' : '#fa4'; g.beginPath(); g.arc(bx, by, 8, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(MG.mx - 9, MG.my); g.lineTo(MG.mx + 9, MG.my); g.moveTo(MG.mx, MG.my - 9); g.lineTo(MG.mx, MG.my + 9); g.stroke();
  },
  seq(g, dt, tol) {
    const S = MG.S; mgBank(dt);
    if (MG.clk) { const h = S.nodes.find(q => hypot(q.x - MG.mx, q.y - MG.my) < 17 && q.n >= S.next - 0 && q.n === S.next); const any = S.nodes.find(q => hypot(q.x - MG.mx, q.y - MG.my) < 17);
      if (h) { S.next++; MG.fl = 0; SFX.ui && SFX.ui(); if (S.next > 5) { MG.bt = min(7, MG.bt + 4 + tol); mgInit('seq'); } } else if (any && any.n > S.next) { S.next = 1; MG.fl = 0.3; } }
    for (const q of S.nodes) { const done = q.n < S.next; g.fillStyle = done ? '#1c5a2a' : '#1a2a44'; g.strokeStyle = done ? '#6f6' : q.n === S.next ? '#ffd54a' : '#6af'; g.lineWidth = q.n === S.next ? 3 : 2; g.beginPath(); g.arc(q.x, q.y, 15, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 16px monospace'; g.textAlign = 'center'; g.fillText(q.n, q.x, q.y + 6); for (let a = 0; a < 6; a++) { g.fillStyle = '#9ab'; g.fillRect(q.x + cos(a * 1.047) * 15 - 1, q.y + sin(a * 1.047) * 15 - 1, 2, 2); } }
    g.textAlign = 'left'; if (MG.fl > 0) { MG.fl -= dt; g.fillStyle = 'rgba(255,60,60,.25)'; g.fillRect(0, 24, MGW, MGH); }
  },
  press(g, dt, tol) {
    const S = MG.S, t = MG.t, c = 0.55 + 0.2 * sin(t * 0.6) + 0.1 * sin(t * 1.7), hw = 0.12 * tol;
    S.p = clamp(S.p + (MG.dn ? 0.55 : -0.38) * dt + 0.03 * sin(t * 3.1) * dt, 0, 1); const ok = abs(S.p - c) < hw; mgGood(ok, dt, 1.0);
    const x0 = 30, w = 300, y0 = 70, hh = 40; g.fillStyle = '#0a1420'; g.fillRect(x0, y0, w, hh); g.strokeStyle = '#456'; g.strokeRect(x0, y0, w, hh);
    g.fillStyle = 'rgba(60,255,90,.4)'; g.fillRect(x0 + (c - hw) * w, y0, hw * 2 * w, hh); g.strokeStyle = '#6f6'; g.strokeRect(x0 + (c - hw) * w, y0, hw * 2 * w, hh);
    g.fillStyle = '#26466b'; g.fillRect(x0, y0 + 28, S.p * w, 12);
    for (let i = 0; i <= 10; i++) { g.fillStyle = '#678'; g.fillRect(x0 + i * w / 10 - 0.5, y0 + hh + 2, 1, i % 5 ? 4 : 8); }
    g.fillStyle = ok ? '#fff' : '#f84'; g.fillRect(x0 + S.p * w - 3, y0 - 10, 6, hh + 20);
    g.fillStyle = '#9ab'; g.font = '13px monospace'; g.fillText(MG.dn ? 'pressurising…' : 'venting…', x0, 148);
  },
  timing(g, dt, tol) {
    const S = MG.S, p = sin(MG.t * 2.1), hw = 0.17 * tol; mgBank(dt); const ok = abs(p - S.c) < hw;
    if (MG.clk) { if (ok) { MG.bt = min(7, MG.bt + 3); S.c = (Math.random() - 0.5) * 1.3; SFX.ui && SFX.ui(); } else { MG.bt = max(0, MG.bt - 1.5); MG.fl = 0.25; } }
    const X = v => (v + 1) / 2 * 300 + 30; g.fillStyle = '#0a1420'; g.fillRect(30, 60, 300, 56); g.strokeStyle = '#456'; g.strokeRect(30, 60, 300, 56);
    g.fillStyle = 'rgba(60,255,90,.4)'; g.fillRect(X(S.c - hw), 60, X(S.c + hw) - X(S.c - hw), 56); g.strokeStyle = '#6f6'; g.strokeRect(X(S.c - hw), 60, X(S.c + hw) - X(S.c - hw), 56);
    g.strokeStyle = '#1b3550'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(30 + i * 37.5, 60); g.lineTo(30 + i * 37.5, 116); g.stroke(); }
    g.fillStyle = ok ? 'rgba(255,255,255,.3)' : 'rgba(255,136,68,.3)'; g.fillRect(X(p) - 5, 52, 10, 72); g.fillStyle = ok ? '#fff' : '#f84'; g.fillRect(X(p) - 2, 52, 4, 72);
    if (MG.fl > 0) { MG.fl -= dt; g.fillStyle = 'rgba(255,60,60,.25)'; g.fillRect(0, 24, MGW, MGH); }
  },
  dial(g, dt, tol) {
    const S = MG.S, a = (MG.t * 2.6) % (PI * 2), hw = 0.5 * tol; mgBank(dt); const dd = atan2(sin(a - S.c), cos(a - S.c)), ok = abs(dd) < hw;
    if (MG.clk) { if (ok) { MG.bt = min(7, MG.bt + 3); S.c = Math.random() * PI * 2; SFX.ui && SFX.ui(); } else { MG.bt = max(0, MG.bt - 1.5); MG.fl = 0.25; } }
    const cx = 180, cy = 100, r = 52; g.lineWidth = 10; g.strokeStyle = '#13273d'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(60,255,90,.7)'; g.beginPath(); g.arc(cx, cy, r, S.c - hw, S.c + hw); g.stroke(); g.lineWidth = 1;
    for (let i = 0; i < 24; i++) { const q = i * PI / 12; g.strokeStyle = '#567'; g.beginPath(); g.moveTo(cx + cos(q) * (r + 9), cy + sin(q) * (r + 9)); g.lineTo(cx + cos(q) * (r + (i % 6 ? 12 : 16)), cy + sin(q) * (r + (i % 6 ? 12 : 16))); g.stroke(); }
    g.strokeStyle = ok ? '#fff' : '#f84'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + cos(a) * (r + 4), cy + sin(a) * (r + 4)); g.stroke(); g.fillStyle = '#9ab'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
    if (MG.fl > 0) { MG.fl -= dt; g.fillStyle = 'rgba(255,60,60,.25)'; g.fillRect(0, 24, MGW, MGH); }
  },
  weld(g, dt, tol) {
    const S = MG.S; let on = false;
    if (MG.dn && abs(MG.my - seamY(MG.mx, S.ph)) < 15 * tol && abs(MG.mx - (30 + S.prog)) < 46) { on = true; S.prog = max(S.prog, MG.mx - 30); }
    mgGood(on, dt, 0.7); if (S.prog >= 298) { S.ph = Math.random() * 6; S.prog = 0; MG.boost = 1; }
    g.lineWidth = 10; g.strokeStyle = '#1c2a3c'; g.beginPath(); for (let x = 30; x <= 330; x += 4) g[x === 30 ? 'moveTo' : 'lineTo'](x, seamY(x, S.ph)); g.stroke();
    g.lineWidth = 5; g.strokeStyle = '#ff9a3a'; g.beginPath(); for (let x = 30; x <= 30 + S.prog; x += 4) g[x === 30 ? 'moveTo' : 'lineTo'](x, seamY(x, S.ph)); g.stroke();
    g.fillStyle = '#9ab'; g.fillRect(30 + S.prog - 1, seamY(30 + S.prog, S.ph) - 12, 2, 24);
    if (on) { for (let i = 0; i < 4; i++) { g.fillStyle = '#ffe9a0'; g.fillRect(MG.mx + (Math.random() - 0.5) * 18, MG.my + (Math.random() - 0.5) * 18, 2, 2); } }
    g.strokeStyle = on ? '#fff' : MG.dn ? '#f84' : '#9ab'; g.lineWidth = 2; g.beginPath(); g.arc(MG.mx, MG.my, 8, 0, 7); g.stroke();
  },
  wire(g, dt, tol) {
    const S = MG.S; mgBank(dt);
    if (MG.clk) {
      for (let i = 0; i < 4; i++) { const y = 52 + i * 34; if (hypot(MG.mx - 40, MG.my - y) < 17 && !S.done[i]) S.sel = i;
        if (hypot(MG.mx - 320, MG.my - y) < 17 && S.sel >= 0) { const col = S.right[i]; if (col === S.sel) { S.done[col] = 1; S.sel = -1; SFX.ui && SFX.ui(); if (S.done.every(v => v)) { MG.bt = min(7, MG.bt + 4 + tol); mgInit('wire'); return; } } else { S.sel = -1; MG.fl = 0.25; } } }
    }
    for (let i = 0; i < 4; i++) {
      const y = 52 + i * 34, col = WCOL[i]; const ri = S.right.indexOf(i), ry = 52 + ri * 34;
      if (S.done[i]) { g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.moveTo(40, y); g.bezierCurveTo(130, y, 230, ry, 320, ry); g.stroke(); }
      else if (S.sel === i) { g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(40, y); g.lineTo(MG.mx, MG.my); g.stroke(); g.setLineDash([]); }
    }
    for (let i = 0; i < 4; i++) { const y = 52 + i * 34; g.fillStyle = '#0a1420'; g.strokeStyle = WCOL[i]; g.lineWidth = S.sel === i ? 4 : 2; g.beginPath(); g.arc(40, y, 12, 0, 7); g.fill(); g.stroke(); g.fillStyle = WCOL[i]; g.beginPath(); g.arc(40, y, 5, 0, 7); g.fill();
      const col = S.right[i]; g.strokeStyle = WCOL[col]; g.lineWidth = 2; g.fillStyle = '#0a1420'; g.beginPath(); g.arc(320, y, 12, 0, 7); g.fill(); g.stroke(); g.fillStyle = WCOL[col]; g.beginPath(); g.arc(320, y, S.done[col] ? 8 : 4, 0, 7); g.fill(); }
    if (MG.fl > 0) { MG.fl -= dt; g.fillStyle = 'rgba(255,60,60,.25)'; g.fillRect(0, 24, MGW, MGH); }
  }
};
const rtOK = (sh, k) => k === HULL_T ? sh.h < sh.hm - 0.05 : (sh.sc[k] >= 0 && (sh.dn[k] || sh.sc[k] < 0.995));
function mgFrame(dt) {
  if (me.role !== REPAIR || !lastSnap || lastSnap.ph !== 'mission') { MG.boost = 0; return; }
  const c = $('rg'), g = c.getContext('2d'), sh = lastSnap.sh, tk = sh.tk, tgt = tk[0];
  g.clearRect(0, 0, MGW, MGH); g.fillStyle = '#020610'; g.fillRect(0, 0, MGW, MGH);
  if (tgt < 0 || sh.dn[REPAIR]) {
    MG.boost = 0; MG.key = ''; if ($('mgh').dataset.k) { $('mgh').dataset.k = ''; $('mgh').textContent = ''; }
    g.fillStyle = '#34506e'; g.font = 'bold 15px monospace'; g.textAlign = 'center';
    g.fillText(sh.dn[REPAIR] ? 'REPAIR BAY OFFLINE' : 'REPAIR IDLE', 180, 80); g.font = '12px monospace'; g.fillStyle = '#6a86a6';
    g.fillText(sh.dn[REPAIR] ? 'your crewmates must fix it' : 'click a damaged port in the list above', 180, 102); g.textAlign = 'left'; MG.clk = 0; return;
  }
  const kind = mgKind(tgt), key = kind + tgt;
  if (MG.key !== key) { MG.key = key; MG.kind = kind; MG.boost = 0; MG.bt = 0; MG.S = {}; MG.t = 0; MG.fl = 0; mgInit(kind); }
  MG.t += dt; const st = me.tr && D.treeStats('repair', me.tr.repair), tol = 1 + (st ? st.band || 0 : 0);
  MGF[kind](g, dt, tol); MG.clk = 0;
  g.fillStyle = 'rgba(2,6,16,.85)'; g.fillRect(0, 0, MGW, 22); g.fillStyle = '#ffd54a'; g.font = 'bold 13px monospace'; g.fillText(MGN[kind][0], 6, 15);
  g.fillStyle = '#6df'; g.textAlign = 'right'; g.fillText('bonus +' + round(MG.boost * 100) + '%', MGW - 6, 15); g.textAlign = 'left';
  g.fillStyle = '#123'; g.fillRect(0, 21, MGW, 3); g.fillStyle = '#6df'; g.fillRect(0, 21, MGW * MG.boost, 3);
  if ($('mgh').dataset.k !== kind) { $('mgh').dataset.k = kind; $('mgh').textContent = MGN[kind][1]; }
}
// build the panel once
let repBuilt = 0, repKey = '';
function repSelect(t) { rtSel = t; repKey = ''; SFX.ui && SFX.ui(); }   // v5: switching is immediate, also mid-repair (pointerdown, rows are never rebuilt under the cursor)
function repBuild() {
  repBuilt = 1;
  $('hlist').addEventListener('pointerdown', e => { const r = e.target.closest('[data-t]'); if (!r) return; e.preventDefault(); const t = +r.dataset.t; if (r.classList.contains('lock')) { toast('The Repair Bay cannot be repaired by you while it is destroyed. Your crew must click it.', '#f88'); return; } repSelect(t); });
  $('hullrow').addEventListener('pointerdown', e => { e.preventDefault(); repSelect(HULL_T); });
  $('drnb').addEventListener('pointerdown', e => { e.preventDefault(); act('dr'); });
}
function hcol(f, dn) { return dn ? '#f33' : f < 0.35 ? '#f84' : f < 0.7 ? '#fd4' : '#5f8'; }
function repPanel(s) {
  if (!repBuilt) repBuild();
  const sh = s.sh, tk = sh.tk, t = tk[0], off = tk[2], mult = tk[3];
  if (rtSel >= 0 && !rtOK(sh, rtSel) && t < 0) rtSel = -1;
  const down = !!sh.dn[REPAIR], anyDmg = sh.h < sh.hm - 0.05 || sh.sc.some((v, k) => v >= 0 && (sh.dn[k] || v < 0.995));
  let m;
  if (down) m = '<span class="r">⚠ YOUR REPAIR BAY IS DESTROYED.</span> You cannot repair ports or launch drones. Your crewmates are clicking it back online (they must repair it).';
  else if (t < 0) m = anyDmg ? '<b class="y">▶ Click a damaged port below to start repairing it.</b> Repair then runs automatically; the minigame makes it faster.' : '<span class="g">All systems nominal.</span> Repairs start when you click a damaged port.';
  else m = `Repairing <b class="y">${t === HULL_T ? 'Hull' : secName(t)}</b> · speed <b class="c">×${mult.toFixed(2)}</b> <small>(minigame up to +100%${off ? ', drone recalled +50%' : ''})</small>`;
  const key = [down, t, off, m, rtSel, sh.h.toFixed(1), sh.hm, sh.sc.map((v, k) => v < 0 ? '-' : round(v * 100) + (sh.dn[k] ? 'd' : '')).join(','), (sh.sch || []).join(','), (sh.scm || []).join(','), sh.dr.length, s.mk].join('|');
  if (repKey !== key) {
    repKey = key; $('repmsg').innerHTML = m;
    const hf = sh.h / sh.hm; $('hbi').style.width = round(hf * 100) + '%'; $('hbi').style.background = hcol(hf, 0); $('hbt').textContent = round(sh.h) + ' / ' + round(sh.hm) + ' HP';
    $('hullrow').className = (t === HULL_T ? 'act ' : '') + (rtSel === HULL_T ? 'sel' : '') + (hf < 0.995 ? ' dmg' : '');
    const ids = []; for (let k = 0; k < NSEC; k++) if (sh.sc[k] >= 0) ids.push(k);
    const idk = ids.join() + '|' + s.mk;
    if (repPanel.idk !== idk) { repPanel.idk = idk;
      $('hlist').innerHTML = ids.map(k => `<div class="hr" data-t="${k}"><span class="hn">${k < 6 ? (k + 1) + ' ' : ''}${secShort(k)}</span><div class="hb"><i></i></div><b></b><em></em></div>`).join(''); }
    $('hlist').querySelectorAll('.hr').forEach(r => { const k = +r.dataset.t, f = sh.sc[k], dn = sh.dn[k], dmg = dn || f < 0.995, lock = k === REPAIR && down;
      r.className = 'hr' + (dn ? ' dn' : '') + (dmg ? ' dmg' : '') + (rtSel === k ? ' sel' : '') + (t === k ? ' act' : '') + (lock ? ' lock' : '');
      const bi = r.querySelector('.hb i'); bi.style.width = round(f * 100) + '%'; bi.style.background = hcol(f, dn); const ch = sh.sch && sh.sch[k] != null ? sh.sch[k] : +(f * 3).toFixed(1), cm = sh.scm && sh.scm[k] ? sh.scm[k] : 3, fm = v => Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : v.toFixed(1), bEl = r.querySelector('b'); bEl.textContent = dn ? `DOWN 0/${fm(cm)}` : `${fm(ch)}/${fm(cm)} HP`; bEl.className = cm > 3.05 ? 'up' : ''; r.querySelector('em').textContent = t === k ? 'REPAIRING' : lock ? 'locked' : dmg ? 'click to repair' : ''; });
    const d = $('drnb'); d.disabled = down; d.className = off ? 'off' : '';
    d.innerHTML = down ? '🛸 Drone unavailable: Repair Bay destroyed' : off ? '🛸 DRONE RECALLED · <b>repairing 50% faster</b><small>click (or G) to launch the drone again</small>' : `🛸 ${s.sh.dr.filter(Boolean).length} DRONE${s.sh.dr.filter(Boolean).length === 1 ? '' : 'S'} OUT · <b>click this (or G) to RECALL: repairs 50% faster</b><small>they fly themselves. <b>Click the map</b> to send them to a spot, right-click = back to auto</small>`;
  }
}
// ----- the Repair Bay is destroyed: everybody else must click it back -----
let rapClicks = 0, rapBuilt = 0, rapFixedT = 0;
function rapHit(e) { if (e && e.preventDefault) e.preventDefault(); rapClicks++; lastAct = performance.now(); const b = $('rapb'); b.classList.add('hit'); clearTimeout(rapHit.t); rapHit.t = setTimeout(() => b.classList.remove('hit'), 70); if (rapHit.n++ % 3 === 0) SFX.ui && SFX.ui(); }
rapHit.n = 0;
function rapPanel(s) {
  const sh = s.sh, show = s.ph === 'mission' && me.role >= 0 && me.role !== REPAIR && sh.dn[REPAIR] === 1;
  if (!rapBuilt) { rapBuilt = 1; const b = $('rapb'); b.addEventListener('pointerdown', rapHit); b.addEventListener('keydown', e => e.preventDefault()); }
  const was = !$('rapid').classList.contains('hide'); $('rapid').classList.toggle('hide', !show);
  if (show) { const f = sh.sc[REPAIR] < 0 ? 0 : sh.sc[REPAIR], sp = clamp(sh.tk[4], 0, 1); $('rapf').style.width = round(f * 100) + '%'; $('rapp').textContent = round(f * 100) + '% repaired'; $('raps').textContent = 'crew repair speed: ' + round(sp * 100) + '% of normal'; $('raps').style.color = sp > 0.85 ? '#6f6' : '#fd4'; $('raphint').textContent = me.role >= 0 && sh.dn[me.role] ? 'Your own station is down too, but you can still help!' : 'Click the button (or tap SPACE) as fast as you can. Every crewmate clicking = full speed.'; }
  if (was && !show && s.ph === 'mission') { toast('✔ Repair Bay repaired', '#6f6'); }
}

// ----- v5 Engineer: power rerouting panel (v18: 40 squares over 4 options, all fillable) -----
const RR_COL = ['#6cf', '#ff6a6a', '#7ab8ff', '#6fe08a'];
const RR_DESC = [l => `top speed +${(l * RR_CFG.eng * 100).toFixed(1)}%, turn rate +${round(l * RR_CFG.turn * 100)}%, throttle response +${round(l * RR_CFG.acc * 100)}%`, l => `gun fire rate +${round(l * RR_CFG.wpn * 100)}%`, l => `shield HP +${round(l * RR_CFG.shHp * 100)}%, regen +${round(l * RR_CFG.shd * 100)}%, 20s reboot ${round(l * RR_CFG.shd * 100)}% faster, ion recharge +${round(l * RR_CFG.ion * 100)}%, damage taken -${round(Math.min(0.6, l * RR_CFG.shDr) * 100)}%`, l => `repair speed +${round(l * RR_CFG.rep * 100)}%`];
function rrBuild() {
  if (engPanel.built) return; engPanel.built = 1;
  $('rrrows').innerHTML = RR_NAMES.map((n, k) => `<div class="rrr" data-k="${k}"><div class="rrh"><b style="color:${RR_COL[k]}">${k + 1} ${n}</b><span class="rrd"></span><button data-d="${k}">−</button><button data-u="${k}">+</button></div><div class="rrs">${'<i></i>'.repeat(10)}</div></div>`).join('');
  const pe = () => 0;
  $('rrrows').addEventListener('pointerdown', e => {
    const sg = e.target.closest('.rrs i'), row = e.target.closest('.rrr'); if (!row) return; const k = +row.dataset.k, P = lastSnap.sh.pip;
    e.preventDefault(); SFX.ui && SFX.ui();
    if (e.target.dataset.u !== undefined) { act('u' + (k + 1)); return; } if (e.target.dataset.d !== undefined) { act('d' + (k + 1)); return; }
    if (sg) { const idx = [...sg.parentNode.children].indexOf(sg) + 1, want = idx === P[k] ? idx - 1 : idx; let diff = want - P[k]; const used = P[0] + P[1] + P[2] + P[3]; if (diff > 0) diff = min(diff, RR_CFG.max - used); for (let q = 0; q < abs(diff); q++) act((diff > 0 ? 'u' : 'd') + (k + 1)); }
  });
  $('rrclear').onclick = () => act('z'); $('thr-').onclick = () => setThr(thr <= 0.1 ? thr - 0.03 : thr - 0.1); $('thr+').onclick = () => setThr(thr < 0.1 ? thr + 0.03 : thr + 0.1);
}
function engPanel(s) {
  rrBuild(); const sh = s.sh, P = sh.pip, used = sh.eu, lock = sh.lk > 0, st = me.tr && D.treeStats('engineer', me.tr.engineer), pe = 1 + (st ? st.pipEff || 0 : 0), dn = sh.dn[ENG];
  const td = sh.td || 0, net = lock ? sh.em / RR_CFG.lock : sh.rg - sh.rd * (dn ? 0 : 1) - td;
  const key = [P.join(), used, lock, dn, round(sh.en), sh.em, sh.rd, sh.rg, round(sh.lk), round(thr * 100), sh.spd, td, round(sh.thr * 100), me.tr ? JSON.stringify(st && st.pipEff) : ''].join('|');
  if (engPanel.k === key) return; engPanel.k = key;
  $('rrused').innerHTML = `slots <b class="${used >= RR_CFG.max ? 'r' : 'y'}">${used}/${RR_CFG.max}</b> · <span class="small">gen ${RR_CFG.base}/s · −${RR_CFG.sq}/s per slot (40 = −${RR_CFG.max}/s) · throttle max 2/s</span>`;
  const f = clamp(sh.en / sh.em, 0, 1); $('rrbar').style.width = (f * 100) + '%'; $('rrbar').style.background = lock ? 'linear-gradient(180deg,#fff6,#0003),#c33' : f < 0.25 ? 'linear-gradient(180deg,#fff6,#0003),#f84' : 'linear-gradient(180deg,#fff6,#0003),#ffd54a';
  $('rrenv').textContent = `${round(sh.en)} / ${sh.em}`;
  $('rrnet').innerHTML = lock ? `<span class="r">recharging +${(sh.em / RR_CFG.lock).toFixed(1)}/s</span>` : `generator <b class="g">+${sh.rg.toFixed(1)}</b> · drain <b class="r">−${(dn ? 0 : sh.rd).toFixed(1)}</b>${td > 0 ? ` · throttle <b class="r">−${td.toFixed(1)}</b>` : ''} = <b class="${net >= 0 ? 'g' : 'r'}">${net >= 0 ? '+' : ''}${net.toFixed(1)}/s</b>${net < 0 && sh.en > 0 ? ` · empty in <b class="r">${Math.ceil(sh.en / -net)}s</b>` : ''}`;
  $('rrlock').classList.toggle('hide', !lock); $('rrlock').innerHTML = lock ? `⚠ POWER DEPLETED<br><small>rerouting OFFLINE · engine thrust capped at 25% · power back in <b>${Math.ceil(sh.lk)}s</b></small><div class="lkb"><i style="width:${round((1 - sh.lk / RR_CFG.lock) * 100)}%"></i></div>` : '';
  $('rrrows').classList.toggle('off', lock || dn);
  $('rrrows').querySelectorAll('.rrr').forEach((row, k) => { row.querySelector('.rrd').textContent = RR_DESC[k](P[k] * pe); row.querySelector('.rrh b').textContent = (k + 1) + ' ' + RR_NAMES[k] + ' ' + P[k];
    row.querySelectorAll('.rrs i').forEach((i, j) => { i.className = j < P[k] ? 'on' : ''; i.style.background = j < P[k] ? RR_COL[k] : ''; i.style.boxShadow = j < P[k] ? '0 0 6px ' + RR_COL[k] : ''; }); });
  $('thrbar').style.width = (thr * 100) + '%';
  $('thrmark').style.left = (sh.thr * 100) + '%';
  const ti = $('thrinfo'); if (ti) { const hi = thr > 0.405; ti.className = 'thrinfo ' + (hi ? 'hot' : 'cool'); ti.innerHTML = hi ? `⚡ Throttle above 40% drains reroute power: <b>−${td.toFixed(1)}/s</b> now (max 2/s at full throttle)` : '✓ Throttle at 40% or below: no power drain'; }
  const tp = $('thrpct'), ts = $('thrspd'); if (tp) tp.textContent = round(thr * 100) + '%'; if (ts) ts.textContent = sh.spd;
  $('thrt').innerHTML = `Set ${round(thr * 100)}% · engines at <b class="${abs(sh.thr - thr) > 0.03 ? 'y' : 'g'}">${round(sh.thr * 100)}%</b>${abs(sh.thr - thr) > 0.03 ? ' (spooling…)' : ''}${lock ? ' · <span class="r">power depleted: 25% thrust</span>' : ''}${dn ? ' · <span class="r">ENGINES DOWN: stalling</span>' : ''}${sh.dn[PILOT] ? ' · <span class="r">cockpit down: no steering</span>' : ''}`;
}
function launch() {
  if (joined) return; joined = true; audioInit(); localStorage.setItem('tss_name', $('name').value.trim());
  $('intro').classList.add('hide'); $('top').classList.remove('hide'); setupTouch(); connect();
}
const pr = $('prefroles');
pr.innerHTML = [PILOT, GUNL, GUNR, SHIELD, ENG, REPAIR].map(i => `<button data-r="${i}">${RICON[i]} ${RSHORT[i]}</button>`).join('') + '<button data-r="-1" class="sel">ANY</button>';
pr.querySelectorAll('button').forEach(b => b.onclick = () => { prefRole = +b.dataset.r; pr.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); });
$('go').onclick = () => wantedRoom ? launch() : openBrowser();   // v9: Launch opens the ship browser first (an invite link skips it)
$('mkpriv').onclick = () => { location.href = '/new'; };
$('joincode').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (c) location.href = '/?room=' + encodeURIComponent(c); };
function invite() { const url = location.origin + '/?room=' + me.code; (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Invite link copied: ' + url), () => prompt('Share this link', url)); }
$('b-inv').onclick = invite; $('b-role').onclick = () => togglePanel('rolesp'); $('b-up').onclick = () => togglePanel('upp'); $('b-help').onclick = toggleCard;
$('b-mute').onclick = () => setMute(!A.muted); $('b-mus').onclick = () => setMusic(!A.music);

// ---------- render ----------
function resize() { W = innerWidth; H = innerHeight; DPR = renderScale(); const bw = max(1, round(W * DPR)), bh = max(1, round(H * DPR)); if (cv.width !== bw) cv.width = bw; if (cv.height !== bh) cv.height = bh; cv.style.width = W + 'px'; cv.style.height = H + 'px'; DPX = bw / W; DPY = bh / H; Z = clamp(min(W, H) / (isTouch ? 1010 : 1330) * (W > H ? 1 : 1.1), 0.26, 1); }
addEventListener('resize', resize); resize();
let lastT = performance.now(), fps = 60, bgPlanet = null;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = min(0.05, (now - lastT) / 1000); lastT = now; fps = fps * 0.95 + (1 / max(dt, 0.001)) * 0.05;
  qualTick(dt, fps);
  cur = interp(); stepParts(dt); v7Frame(dt, cur); v8Frame(dt, cur); v13Frame(dt); v15Frame(dt);
  for (const [id, b] of bolts) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; if (b.life <= 0) bolts.delete(id); }
  for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.t -= dt; f.y -= 40 * dt; if (f.t <= 0) floaters.splice(i, 1); }
  if (bannerT > 0) { bannerT -= dt; const bn = $('banner'); bn.style.opacity = min(1, bannerT * 2); bn.style.visibility = ''; } else if (bannerT > -9) { bannerT = -9; const bn = $('banner'); bn.style.opacity = 0; bn.style.visibility = 'hidden'; for (let i = 0; i < 12; i++) bn.classList.remove('v14in' + i); }   // v18: the entrance animation can no longer pin the banner on screen
  // v19: when the Star Map is open it covers the viewport — only draw the Star Map (no wasted full-screen combat canvas behind it)
  if (mapOpen()) { galDraw(); return; }
  lastDrawT = now; draw(min(0.05, (now - lastDrawW) / 1000), now / 1000); lastDrawW = now; mgFrame(dt);
}
let lastDrawT = 0, lastDrawW = performance.now(); const mapEl = $('map'); function mapOpen() { return !mapEl.classList.contains('hide'); }
requestAnimationFrame(frame);
function draw(dt, T) {
  cx.setTransform(DPX, 0, 0, DPY, 0, 0);
  const o = cur; if (o) { camX = lerp(camX, o.x + o.sh.vx * 0.25, min(1, dt * 6)); camY = lerp(camY, o.y + o.sh.vy * 0.25, min(1, dt * 6)); }
  shake *= 0.88; const sx = (random() - .5) * shake, sy = (random() - .5) * shake;
  // background (v19: opaque pre-baked nebula tiles + pre-scaled planet sprite = zero full-screen alpha-blend)
  const nx = -((camX * 0.08) % 512 + 512) % 512, ny = -((camY * 0.08) % 512 + 512) % 512;
  for (let x = nx; x < W; x += 512) for (let y = ny; y < H; y += 512) cx.drawImage(neb, x, y);
  if (o && o.s.mi && o.s.mi.planet) bgPlanet = o.s.mi.planet; else if (o && o.s.opts) bgPlanet = o.s.opts[0].planet;
  if (bgPlanet) { const sz = min(W, H) * 0.8, pc = bgPlanetSpr(bgPlanet, sz); cx.drawImage(pc, (W * 0.8 - (camX * 0.02 % 300) - pc.width / 2) | 0, (H * 0.22 - (camY * 0.02 % 200) - pc.height / 2) | 0); }
  drawStars();
  if (!o) return;
  cx.save(); cx.translate(W / 2 + sx, H / 2 + sy); cx.scale(Z, Z); cx.translate(-camX, -camY);
  drawWorld(o, T); cx.restore();
  drawHUD(o, T);
  if (flash > 0) { flash -= dt; cx.fillStyle = flashC; cx.globalAlpha = max(0, flash) * 0.6; cx.fillRect(0, 0, W, H); cx.globalAlpha = 1; }
}
function streak(x, y, a, len, w, col, glowR, core) { const TV = VX.tv; if (TV) { len *= 0.7 + TV.speed * 0.55; w *= 0.75 + TV.width * 0.3; col = vcol(col, TV.pal); if (core) core = vcol(core, TV.pal); if (TV.acc % 4 === 1) { cx.fillStyle = col; for (let i = 1; i < 4; i++) { cx.globalAlpha = 0.5 - i * 0.12; cx.fillRect(x - cos(a) * len * (0.5 + i * 0.35) - w / 2, y - sin(a) * len * (0.5 + i * 0.35) - w / 2, w, w); } cx.globalAlpha = 1; } else if (TV.acc % 4 === 2) { cx.strokeStyle = col; cx.globalAlpha = 0.35; cx.lineWidth = w * 0.6; const ox = -sin(a) * w * 1.6, oy = cos(a) * w * 1.6; cx.beginPath(); cx.moveTo(x - cos(a) * len + ox, y - sin(a) * len + oy); cx.lineTo(x + ox, y + oy); cx.moveTo(x - cos(a) * len - ox, y - sin(a) * len - oy); cx.lineTo(x - ox, y - oy); cx.stroke(); cx.globalAlpha = 1; } else if (TV.acc % 4 === 3 && random() < 0.5) { cx.fillStyle = TV.pal ? VY.PALETTES[TV.pal].ac : '#fff'; cx.fillRect(x - 1.5, y - 1.5, 3, 3); } } const dx = cos(a) * len / 2, dy = sin(a) * len / 2; cx.drawImage(glow(col, glowR), x - glowR, y - glowR); cx.strokeStyle = col; cx.lineWidth = w * 2.3; cx.globalAlpha = 0.65; cx.beginPath(); cx.moveTo(x - dx, y - dy); cx.lineTo(x + dx, y + dy); cx.stroke(); cx.globalAlpha = 1;
  // v16: brighter, better-defined core: a near-white tint of the bullet's OWN hue (enemy cores keep their power tier, so weak greens stay dimmer) + a small hot head (cached glow sprite)
  const cc = core ? lift(core, 0.3) : lift(col, 0.72), hr = max(5, w * 3); cx.strokeStyle = cc; cx.lineWidth = w; cx.beginPath(); cx.moveTo(x - dx * 0.85, y - dy * 0.85); cx.lineTo(x + dx * 0.85, y + dy * 0.85); cx.stroke();
  cx.drawImage(glow(cc, hr), x + dx * 0.6 - hr, y + dy * 0.6 - hr, hr * 2, hr * 2); }
const LIFT = new Map(); function lift(c, f) { const k = c + f; let r = LIFT.get(k); if (r) return r; if (c.length === 4 && c[0] === '#') c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  if (c.length !== 7 || c[0] !== '#') r = c; else { const v = parseInt(c.slice(1), 16), m = x => round(x + (255 - x) * f).toString(16).padStart(2, '0'); r = '#' + m(v >> 16 & 255) + m(v >> 8 & 255) + m(v & 255); } if (LIFT.size > 2000) LIFT.clear(); LIFT.set(k, r); return r; }
function hpBar(x, y, w, f, col) { cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(x - w / 2, y, w, 4); cx.fillStyle = col; cx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 4); }
function drawWorld(o, T) {
  const s = o.s, sh = o.sh, view = (x, y, r) => abs(x - camX) < W / 2 / Z + r && abs(y - camY) < H / 2 / Z + r;
  // arena edge
  cx.strokeStyle = 'rgba(255,80,80,.25)'; cx.lineWidth = 6; cx.setLineDash([30, 20]); { const AX = s.mi && s.mi.bx || ARENA, AY = s.mi && s.mi.by || ARENA; cx.strokeRect(-AX, -AY, AX * 2, AY * 2); cx.setLineDash([]);
    if (s.mi && s.mi.type === 'passengers' && s.ph === 'mission') { const sx = s.mi.sx, px = s.mi.px; cx.strokeStyle = s.mi.pax ? 'rgba(120,255,160,.8)' : 'rgba(120,190,255,.5)'; cx.lineWidth = 4; cx.setLineDash([14, 10]); cx.strokeRect(sx - 420, -AY, 840, AY * 2); cx.setLineDash([]); cx.fillStyle = s.mi.pax ? '#8f8' : '#9cf'; cx.font = 'bold 16px monospace'; cx.textAlign = 'center'; cx.fillText(s.mi.pax ? 'HOME: bring the passengers here' : 'START', sx, -AY + 40); } }
  // escort jump point
  if (s.mi && s.mi.type === 'escort' && s.ph === 'mission') { const x = s.mi.jx, y = s.mi.jy; for (let i = 0; i < 4; i++) { cx.strokeStyle = `rgba(120,190,255,${0.5 - i * 0.1})`; cx.lineWidth = 4; cx.beginPath(); cx.arc(x, y, 50 + i * 18 + sin(T * 3 + i) * 6, T * (1 + i * 0.3), T * (1 + i * 0.3) + PI * 1.4); cx.stroke(); } cx.fillStyle = '#9cf'; cx.font = 'bold 16px monospace'; cx.textAlign = 'center'; cx.fillText('JUMP POINT', x, y - 100); }
  // pickups
  for (const p of o.pk) { if (!view(p[1], p[2], 40)) continue; const pu = 0.75 + 0.25 * sin(T * 6 + p[0]);
    if (p[3]) { cx.drawImage(glow('#7fffff', 34), p[1] - 34, p[2] - 34); cx.drawImage(glow('#55ddff', 22), p[1] - 22, p[2] - 22); cx.save(); cx.translate(p[1], p[2]); cx.rotate(T * 2); cx.fillStyle = '#dffcff'; cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(0, -12); cx.lineTo(9, 0); cx.lineTo(0, 12); cx.lineTo(-9, 0); cx.closePath(); cx.fill(); cx.stroke(); cx.restore(); }
    else { cx.save(); cx.globalAlpha = pu; cx.drawImage(glow('#ffe36a', 38), p[1] - 38, p[2] - 38); cx.restore(); cx.drawImage(glow('#ffcc33', 20), p[1] - 20, p[2] - 20); cx.strokeStyle = `rgba(255,236,120,${0.55 * pu})`; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[1], p[2], 15 + 3 * sin(T * 6 + p[0]), 0, TAU); cx.stroke();
      cx.save(); cx.translate(p[1], p[2]); cx.scale(max(0.25, abs(cos(T * 4 + p[0]))), 1); cx.fillStyle = '#fff2a8'; cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.fillRect(-6, -8, 12, 16); cx.strokeRect(-6, -8, 12, 16); cx.fillStyle = '#ffb81c'; cx.fillRect(-3.5, -5.5, 7, 11); cx.fillStyle = '#fff'; cx.fillRect(-1, -3.5, 2, 7); cx.restore();
      cx.fillStyle = `rgba(255,255,255,${pu})`; const sp = 3 + 2 * sin(T * 8 + p[0]); cx.fillRect(p[1] + 9 - sp / 2, p[2] - 10, sp, 1.2); cx.fillRect(p[1] + 9.4, p[2] - 10 - sp / 2 + 0.6, 1.2, sp); } }
  for (const m of s.mn) { cx.fillStyle = '#555'; cx.beginPath(); cx.arc(m[0], m[1], 7, 0, TAU); cx.fill(); if ((T * 3 | 0) % 2) cx.drawImage(glow('#ff4040', 10), m[0] - 10, m[1] - 10); }
  // allies
  for (const a of o.al) {
    if (!view(a[2], a[3], 120)) continue; const f = (a[1] === 'fs' && a[9] ? ASPR['fs' + a[9]] : ASPR[a[1]])(); blit(f, a[2], a[3], a[4]);
    if (a[1] === 'aw') { cx.drawImage(glow('#66eaff', 22), a[2] - cos(a[4]) * 30 - 22, a[3] - sin(a[4]) * 30 - 22); hpBar(a[2], a[3] - 40, 56, a[5], '#6ef'); cx.fillStyle = '#9ef'; cx.font = 'bold 10px monospace'; cx.textAlign = 'center'; cx.fillText('ALLY', a[2], a[3] - 46); }
    if (a[1] === 'fr') { cx.drawImage(glow('#66ccff', 16), a[2] - cos(a[4]) * 44 - 16, a[3] - sin(a[4]) * 44 - 16); hpBar(a[2], a[3] - 34, 50, a[5], '#6cf'); }
    if (a[1] === 'fs') { hpBar(a[2], a[3] - 104, 140, a[5], '#6cf');
      for (let q = 0; q < 4; q++) { const ma = a[4] + q * PI / 2, mx = a[2] + cos(ma) * 80, my = a[3] + sin(ma) * 80; cx.save(); cx.translate(mx, my); cx.fillStyle = '#3a424c'; cx.beginPath(); cx.arc(0, 0, 11, 0, TAU); cx.fill(); cx.strokeStyle = '#9fb4c8'; cx.lineWidth = 2; cx.stroke(); cx.rotate(a[7]); cx.fillStyle = '#c8d2dc'; cx.fillRect(2, -3, 24, 6); cx.fillStyle = '#5a6672'; cx.fillRect(2, -3, 24, 2); cx.fillStyle = '#ff6a50'; cx.fillRect(24, -3, 3, 6); if (a[8]) { cx.restore(); cx.drawImage(glow('#ff8060', 24), mx + cos(a[7]) * 28 - 24, my + sin(a[7]) * 28 - 24); continue; } cx.restore(); }
      cx.fillStyle = '#9cf'; cx.font = 'bold 11px monospace'; cx.textAlign = 'center'; cx.fillText('ARMED STATION', a[2], a[3] - 112); }
    if (a[1] === 'pax') { cx.drawImage(glow('#ffe9a0', 60), a[2] - 60, a[3] - 60); cx.strokeStyle = 'rgba(255,230,140,.7)'; cx.lineWidth = 2; cx.setLineDash([8, 8]); cx.beginPath(); cx.arc(a[2], a[3], 150, 0, TAU); cx.stroke(); cx.setLineDash([]); cx.fillStyle = '#ffe9a0'; cx.font = 'bold 14px monospace'; cx.textAlign = 'center'; cx.fillText('PASSENGERS: fly close to pick them up', a[2], a[3] - 100); }
    if (a[1] === 'pod') { if ((T * 2 | 0) % 2) cx.drawImage(glow('#66ff66', 18), a[2] - 18, a[3] - 18); cx.strokeStyle = 'rgba(100,255,100,.6)'; cx.lineWidth = 2; cx.setLineDash([6, 6]); cx.beginPath(); cx.arc(a[2], a[3], 110, 0, TAU); cx.stroke(); cx.setLineDash([]); if (a[6] > 0) { cx.strokeStyle = '#7f7'; cx.lineWidth = 5; cx.beginPath(); cx.arc(a[2], a[3], 26, -PI / 2, -PI / 2 + TAU * a[6]); cx.stroke(); } hpBar(a[2], a[3] - 26, 34, a[5], '#7f7'); }
  }
  v13Bg(o, T); v8World(o, T, view); v13World(o, T, view); v15World(o, T); v18World(T); v18Pull(o, T); v18RollTrail(o);
  // enemies
  for (const e of o.e) drawEnemy(e, T, view);
  // ship
  if (!sh.dead && s.ph !== 'result' || (s.ph === 'result' && !sh.dead)) drawShip(o, T); v7Ship(o, T); v8Ship(o, T); v13Ship(o, T); v18Bulwark(o, T);
  // drones
  for (const d of o.dr) if (d) drawDrone(d, T);
  if (o.sh.dg) { const [gx, gy, gf] = o.sh.dg, rr = 26 + sin(T * 6) * 4; cx.strokeStyle = `rgba(120,240,255,${0.35 + 0.4 * gf})`; cx.lineWidth = 2.5; cx.setLineDash([7, 6]); cx.beginPath(); cx.arc(gx, gy, rr + 18, T * 1.5, T * 1.5 + TAU); cx.stroke(); cx.setLineDash([]); cx.beginPath(); cx.arc(gx, gy, rr, 0, TAU); cx.stroke(); cx.beginPath(); cx.moveTo(gx - 12, gy); cx.lineTo(gx + 12, gy); cx.moveTo(gx, gy - 12); cx.lineTo(gx, gy + 12); cx.stroke(); cx.fillStyle = '#8ef'; cx.font = 'bold 12px monospace'; cx.textAlign = 'center'; cx.fillText('DRONES HOLD', gx, gy - rr - 26); cx.fillStyle = 'rgba(0,0,0,.5)'; cx.fillRect(gx - 22, gy + rr + 24, 44, 4); cx.fillStyle = '#8ef'; cx.fillRect(gx - 22, gy + rr + 24, 44 * gf, 4); }
  if (o.sd) { cx.strokeStyle = 'rgba(120,220,255,.8)'; cx.lineWidth = 3; cx.beginPath(); cx.arc(o.sd[0], o.sd[1], 18, 0, TAU); cx.stroke(); cx.fillStyle = '#9cf'; cx.beginPath(); cx.arc(o.sd[0], o.sd[1], 6, 0, TAU); cx.fill(); }
  // beams
  drawWaves(o, T); drawBeams(o, T);
  // player bolts (always red)
  for (const [bid, b] of bolts) { if (!view(b.x, b.y, 90)) continue; const a = atan2(b.vy, b.vx); VX.tv = vxEnt(b.kind === 2 || b.kind === 7 ? 'trail_pilot' : b.kind === 3 ? 'trail_port' : b.kind === 5 || b.kind === 8 ? 'trail_nova' : 'trail_gun', bid); VX.lock = vLock(famOfKind(b.kind));
    if (b.kind === 4) { cx.drawImage(glow('#ff3030', 8), b.x - 8, b.y - 8); }
    else if (b.kind === 5 || b.kind === 8) { // sniper shot: long and white-hot; v15: red halo (right/starboard) or orange halo (left/port)
      const fm = b.kind === 8 ? 'org' : 'red', pv = VX.tv ? VX.tv.pal : 0, c1 = famCol(fm, pv, 0.5), c2 = famCol(fm, pv, 0.78);
      cx.drawImage(glow(c1, 46), b.x - 46, b.y - 46); const dx = cos(a), dy = sin(a); cx.lineCap = 'round';
      cx.globalAlpha = 0.35; cx.strokeStyle = c1; cx.lineWidth = 14; cx.beginPath(); cx.moveTo(b.x - dx * 150, b.y - dy * 150); cx.lineTo(b.x + dx * 24, b.y + dy * 24); cx.stroke(); cx.globalAlpha = 1;
      cx.strokeStyle = c2; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(b.x - dx * 110, b.y - dy * 110); cx.lineTo(b.x + dx * 24, b.y + dy * 24); cx.stroke();
      cx.strokeStyle = '#fff'; cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(b.x - dx * 80, b.y - dy * 80); cx.lineTo(b.x + dx * 24, b.y + dy * 24); cx.stroke(); cx.lineCap = 'butt'; }
    else if (b.kind === 6) drawIonBolt(b.x, b.y, a, 0.8);
    else if (b.kind === 3) streak(b.x, b.y, a, 22, 2.3, PORT_ORANGE, 13);   // port gunner: orange
    else if (b.kind === 7) streak(b.x, b.y, a, 54, 4.2, PILOT_YEL, 24, '#fffbd0');   // v8 pilot Lance: thick yellow
    else if (b.kind === 2) streak(b.x, b.y, a, 28, 2.6, PILOT_YEL, 14, '#fffbd0');   // v8: the pilot's lasers are bright yellow
    else if (b.kind === 9) { VX.lock = null; streak(b.x, b.y, a, 30, 3, '#6ff0ff', 16, '#e8ffff'); }   // v15 allied warships
    else streak(b.x, b.y, a, 22, 2.2, PLAYER_RED, 12); }
  VX.lock = null; VX.tv = null; drawPlayerShots(o); VX.tv = VX.fv = null;
  for (const b of s.bo) { cx.drawImage(glow('#ffaa33', 22), b[0] - 22, b[1] - 22); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(b[0], b[1], 4, 0, TAU); cx.fill(); }
  // enemy fire (all lasers neon green)
  drawEnemyFire(o, view); VX.tv = VX.fv = null;
  // particles (v12: batch sparks by color, reuse fillStyle)
  let lastC = null;
  for (const p of parts) { const f = p.life / p.max; if (!view(p.x, p.y, 120)) continue;
    if (p.k === 0) { if (lastC !== p.c) { cx.fillStyle = p.c; lastC = p.c; } cx.globalAlpha = f; const ps = p.s;
      if (!p.sh) cx.fillRect(p.x - ps / 2, p.y - ps / 2, ps, ps);   // v14 spark shapes
      else if (p.sh === 1) { cx.beginPath(); cx.arc(p.x, p.y, ps * 0.6, 0, TAU); cx.fill(); }
      else if (p.sh === 2) { cx.beginPath(); cx.moveTo(p.x, p.y - ps); cx.lineTo(p.x + ps * 0.6, p.y); cx.lineTo(p.x, p.y + ps); cx.lineTo(p.x - ps * 0.6, p.y); cx.fill(); }
      else if (p.sh === 3) { cx.strokeStyle = p.c; cx.lineWidth = ps * 0.7; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - (p.vx || 0) * 0.035, p.y - (p.vy || 0) * 0.035); cx.stroke(); }
      else if (p.sh === 4) { cx.fillRect(p.x - ps, p.y - ps * 0.2, ps * 2, ps * 0.4); cx.fillRect(p.x - ps * 0.2, p.y - ps, ps * 0.4, ps * 2); }
      else { cx.beginPath(); cx.moveTo(p.x + ps, p.y); cx.lineTo(p.x - ps * 0.6, p.y - ps * 0.7); cx.lineTo(p.x - ps * 0.4, p.y + ps * 0.6); cx.fill(); } }
    else if (p.k === 1) { cx.globalAlpha = f; cx.strokeStyle = p.c; cx.lineWidth = p.w * f + 0.5; cx.beginPath(); cx.arc(p.x, p.y, lerp(p.r1, p.r0, f), 0, TAU); cx.stroke(); lastC = null; }
    else if (p.k === 2) { cx.globalAlpha = f; const r = p.r * (1.2 - f * 0.4); cx.drawImage(glow(p.c === '#fff' ? '#ffffff' : p.c, 64), p.x - r, p.y - r, r * 2, r * 2); lastC = null; }
    else if (p.k === 3) { cx.globalAlpha = f * 0.5; if (lastC !== p.c) { cx.fillStyle = p.c; lastC = p.c; } cx.beginPath(); cx.arc(p.x, p.y, p.s * (1.6 - f), 0, TAU); cx.fill(); }
    else if (p.k === 4) { cx.globalAlpha = f; cx.translate(p.x, p.y); cx.rotate(p.a || 0); cx.fillStyle = p.c; cx.beginPath(); cx.moveTo(p.s, 0); cx.lineTo(-p.s * 0.7, -p.s * 0.6); cx.lineTo(-p.s, p.s * 0.3); cx.closePath(); cx.fill(); cx.strokeStyle = 'rgba(255,200,120,.7)'; cx.lineWidth = 0.8; cx.stroke(); cx.rotate(-(p.a || 0)); cx.translate(-p.x, -p.y); lastC = null; }
    else if (p.k === 6) { cx.globalAlpha = f; cx.strokeStyle = p.c; cx.lineWidth = p.s; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); cx.stroke(); cx.lineCap = 'butt'; lastC = null; }
    else if (p.k === 5) { cx.globalAlpha = f; const r = p.s * (1.5 - f * 0.5); cx.drawImage(glow(vcol(f > 0.6 ? '#ffd890' : f > 0.3 ? '#ff7a2a' : '#7a2a10', p.pv), 64), p.x - r, p.y - r, r * 2, r * 2); lastC = null; } }
  cx.globalAlpha = 1;
  for (const f of floaters) { cx.globalAlpha = min(1, f.t * 2); cx.fillStyle = f.c; cx.font = 'bold 15px monospace'; cx.textAlign = 'center'; cx.fillText(f.s, f.x, f.y); } cx.globalAlpha = 1;
  // my aim cursor (world)
  if (joined && me.role >= 0 && s.ph === 'mission') { const [ax, ay] = aimWorld(o); cx.strokeStyle = me.role === SHIELD ? SHIELD_BLUE : me.role === REPAIR ? '#c8f' : '#ff5050'; cx.lineWidth = 2 / Z; cx.beginPath(); cx.arc(ax, ay, 10 / Z, 0, TAU); cx.moveTo(ax - 16 / Z, ay); cx.lineTo(ax - 6 / Z, ay); cx.moveTo(ax + 6 / Z, ay); cx.lineTo(ax + 16 / Z, ay); cx.stroke(); }
}
// ---------- v3 world drawing ----------
function drawWaves(o, T) {
  for (const w of o.s.wv || []) { const half = w.half !== undefined ? w.half : w[3], x = w[0], y = w[1], a = w[2], r = w[4], hf = w[3]; cx.save(); cx.translate(x, y);
    for (let k = 0; k < 4; k++) { const rr = r - k * 16; if (rr < 20) continue; cx.strokeStyle = `rgba(${120 + k * 30},${190 + k * 15},255,${0.85 - k * 0.2})`; cx.lineWidth = 16 - k * 3; cx.lineCap = 'round'; cx.beginPath(); cx.arc(0, 0, rr, a - hf, a + hf); cx.stroke(); }
    cx.drawImage(glow('#6cf', 90), cos(a) * r - 90, sin(a) * r - 90, 180, 180); cx.lineCap = 'butt'; cx.restore(); }
}
function hullPoint(Tt, a, x, y, px, py) { const c = cos(a), s_ = sin(a); return [x + px * c - py * s_, y + px * s_ + py * c]; }
function drawEnemy(e, T, view) {
  VX.eid = e[0]; VX.fv = vxEnt('engine_exhaust', e[0]);
  const [id, t, x, y, a, hp, warp, paint, ports, shf] = e, sc = e[13] || 1, Tt = scaledType(t, sc); if (!view(x, y, Tt.r + 80)) return;
  if (warp) { cx.strokeStyle = 'rgba(160,255,170,.7)'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x - cos(a) * 200, y - sin(a) * 200); cx.lineTo(x, y); cx.stroke(); cx.drawImage(glow('#aaffaa', 30), x - 30, y - 30); return; }
  if (t === 10) { blit(rockSprite(hp, id), x, y, a); return; }
  if (v18DrawEnemy(e, T, x, y, a, Tt) || v13DrawEnemy(e, T, x, y, a, Tt)) return;
  const sp = enemySprite(t, sc); if (!sp) return; const bs = sp.bs || 1;
  const big = Tt.mp;
  const back = big ? (Tt.hull.k === 'tri' ? Tt.hull.a * 0.75 : Tt.hull.k === 'circ' ? 0 : (Tt.hull.a || Tt.r) + 4) : Tt.r * 0.6, gr_ = big ? 20 + Tt.sz * 6 : 10;
  if (Tt.spd > 0) { const nB = big && Tt.sz >= 2 ? 3 : 1; for (let q = 0; q < nB; q++) { const off = (q - (nB - 1) / 2) * (Tt.r * 0.16); cx.drawImage(glow('#88ffaa', gr_), x - cos(a) * back - sin(a) * off - gr_, y - sin(a) * back + cos(a) * off - gr_, gr_ * 2, gr_ * 2); } }
  blit(sp, x, y, a, bs);
  const ht = hitT.get(id); if (ht && performance.now() - ht < 70) { cx.globalCompositeOperation = 'lighter'; blit(sp, x, y, a, bs, 0.35); cx.globalCompositeOperation = 'source-over'; }
  if (t === 5 && (T * 4 | 0) % 2) cx.drawImage(glow('#ff3030', 12), x - 12, y - 12);
  if (t === 18) { const kz = e[10] || 0;   // v6 telegraph: 0 = slow orange beacon, 1 = ARMING (red flashing blast ring + lines to the target), 2 = DASH (red streak trail)
    if (kz === 0) { cx.globalAlpha = 0.5 + 0.5 * sin(T * 6); cx.drawImage(glow('#ff8a1a', 20), x - 20, y - 20); cx.globalAlpha = 1; }
    else if (kz === 1) { const fl = (T * 12 | 0) % 2, br = 105; cx.drawImage(glow(fl ? '#ff2a1a' : '#ffcc1a', 46), x - 46, y - 46); cx.strokeStyle = fl ? 'rgba(255,50,30,.95)' : 'rgba(255,200,40,.8)'; cx.lineWidth = 3; cx.setLineDash([10, 8]); cx.beginPath(); cx.arc(x, y, br * (0.6 + 0.4 * ((T * 3) % 1)), 0, TAU); cx.stroke(); cx.beginPath(); cx.arc(x, y, br, 0, TAU); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = fl ? '#ff5a3a' : '#ffe05a'; cx.font = 'bold 18px monospace'; cx.textAlign = 'center'; cx.fillText('⚠', x, y - 34); }
    else { cx.save(); cx.globalCompositeOperation = 'lighter'; cx.strokeStyle = 'rgba(255,60,30,.7)'; cx.lineWidth = 9; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x - cos(a) * 130, y - sin(a) * 130); cx.lineTo(x - cos(a) * 14, y - sin(a) * 14); cx.stroke(); cx.strokeStyle = 'rgba(255,230,160,.9)'; cx.lineWidth = 3; cx.stroke(); cx.restore(); cx.lineCap = 'butt'; cx.drawImage(glow('#ff3a1a', 38), x - 38, y - 38); } }
  const portGlyph = (p, k) => {
    const P_ = Tt.ports[k], [px, py] = hullPoint(Tt, a, x, y, P_.x, P_.y);
    if (P_.w === 'eng') {
      const glowC = p[0] > 0 ? '#6dff9a' : '#ff6a20';
      if (p[0] <= 0) { cx.fillStyle = '#111'; cx.beginPath(); cx.arc(px, py, 10, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(255,120,40,.65)'; cx.beginPath(); cx.arc(px, py, 3 + sin(T * 9 + k) * 1.5, 0, TAU); cx.fill(); cx.drawImage(glow('#ff6a20', 28), px - 28, py - 28, 56, 56); if (random() < 0.2) P({ k: 3, x: px, y: py, vx: (random() - .5) * 16, vy: (random() - .5) * 16, life: 1.1, max: 1.1, s: 7, c: '#333' }); return; }
      cx.save(); cx.translate(px, py); cx.rotate(a + PI);
      cx.fillStyle = '#1a2420'; cx.fillRect(-8, -7, 16, 14); cx.strokeStyle = '#6dff9a'; cx.lineWidth = 1.5; cx.strokeRect(-8, -7, 16, 14);
      cx.fillStyle = 'rgba(80,255,140,0.7)'; cx.beginPath(); cx.moveTo(8, -5); cx.lineTo(18 + sin(T * 20 + k) * 3, 0); cx.lineTo(8, 5); cx.closePath(); cx.fill();
      cx.restore(); cx.drawImage(glow('#6dff9a', 22), px - 22, py - 22, 44, 44);
      cx.strokeStyle = p[0] > 0.5 ? '#5f5' : p[0] > 0.25 ? '#fd4' : '#f44'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(px, py, 13, -PI / 2, -PI / 2 + TAU * p[0]); cx.stroke();
      if (Tt.sz >= 2) { cx.fillStyle = '#8f8'; cx.font = 'bold 9px monospace'; cx.textAlign = 'center'; cx.fillText('ENG', px, py - 16); }
      return;
    }
    if (P_.w === 'dock') { // shipping dock / hangar bay
      const pa_ = a + (P_.f || PI);
      if (p[0] <= 0) { cx.fillStyle = '#111'; cx.beginPath(); cx.arc(px, py, 14, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(255,120,40,.7)'; cx.beginPath(); cx.arc(px, py, 5 + sin(T * 9 + k) * 2, 0, TAU); cx.fill(); cx.drawImage(glow('#ff6a20', 30), px - 30, py - 30, 60, 60); if (random() < 0.2) P({ k: 3, x: px, y: py, vx: (random() - .5) * 20, vy: (random() - .5) * 20, life: 1.2, max: 1.2, s: 8, c: '#333' }); return; }
      cx.save(); cx.translate(px, py); cx.rotate(pa_); const open = 0.5 + 0.5 * sin(T * 1.5 + k);
      cx.fillStyle = '#20242c'; cx.fillRect(-16, -15, 32, 30); cx.strokeStyle = '#ffd24a'; cx.lineWidth = 2; cx.strokeRect(-16, -15, 32, 30);
      cx.fillStyle = `rgba(255,210,70,${0.25 + open * 0.4})`; cx.fillRect(-12, -11, 24, 22);
      cx.fillStyle = '#ffd24a'; for (let q = -2; q <= 2; q++) { cx.save(); cx.translate(-14, q * 6); cx.rotate(0.6); cx.fillRect(-3, -1, 6, 2); cx.restore(); }
      cx.restore(); cx.drawImage(glow('#ffd24a', 34), px - 34, py - 34, 68, 68);
      cx.strokeStyle = p[0] > 0.5 ? '#5f5' : p[0] > 0.25 ? '#fd4' : '#f44'; cx.lineWidth = 3.5; cx.beginPath(); cx.arc(px, py, 22, -PI / 2, -PI / 2 + TAU * p[0]); cx.stroke();
      if (Tt.sz >= 2 && p[0] > 0) { cx.fillStyle = '#ffd24a'; cx.font = 'bold 10px monospace'; cx.textAlign = 'center'; cx.fillText('DOCK', px, py - 28); }
      return; }
    if (p[0] <= 0) { cx.fillStyle = '#111'; cx.beginPath(); cx.arc(px, py, 9, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(255,120,40,.6)'; cx.beginPath(); cx.arc(px, py, 3 + sin(T * 9 + k) * 1.5, 0, TAU); cx.fill(); if (random() < 0.1) P({ k: 3, x: px, y: py, vx: (random() - .5) * 20, vy: (random() - .5) * 20, life: 1, max: 1, s: 5, c: '#333' }); return; }
    const pa = a + p[1], heavy = P_.w === 'ion', len = heavy ? 18 : 13;
    cx.strokeStyle = '#2a2d33'; cx.lineWidth = heavy ? 6 : 4; cx.beginPath(); cx.moveTo(px, py); cx.lineTo(px + cos(pa) * len, py + sin(pa) * len); cx.stroke();
    cx.fillStyle = P_.w === 'msl' ? '#8a8f6a' : P_.w === 'flak' ? '#8a7a6a' : '#7d838c'; cx.beginPath(); cx.arc(px, py, heavy ? 10 : 7.5, 0, TAU); cx.fill(); cx.strokeStyle = '#111'; cx.lineWidth = 1.5; cx.stroke();
    cx.strokeStyle = p[0] > 0.5 ? '#5f5' : p[0] > 0.25 ? '#fd4' : '#f44'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(px, py, heavy ? 13 : 10.5, -PI / 2, -PI / 2 + TAU * p[0]); cx.stroke();
    if (p[2]) cx.drawImage(glow(heavy ? '#4aa8ff' : '#39ff4a', heavy ? 40 : 26), px + cos(pa) * len - (heavy ? 40 : 26), py + sin(pa) * len - (heavy ? 40 : 26));
  };
  if (ports) ports.forEach((p, k) => { const gs = sqrt(sc); if (gs > 1.02) { const P0 = Tt.ports[k], [qx, qy] = hullPoint(Tt, a, x, y, P0.x, P0.y); cx.save(); cx.translate(qx, qy); cx.scale(gs, gs); cx.translate(-qx, -qy); portGlyph(p, k); cx.restore(); } else portGlyph(p, k); });
  if (shf !== undefined && shf > 0) enemyShield(x, y, Tt.r * (big ? 1.05 : 1.5), shf, T);
  if (!big && hp < 1) hpBar(x, y - Tt.r - 10, Tt.r * 2, hp, '#5f5');
  if (!big && shf > 0) hpBar(x, y - Tt.r - 15, Tt.r * 2, shf, '#c9a0ff');
  if (big && shf > 0) hpBar(x, y - Tt.r - 22, min(160, Tt.r * 1.6), shf, '#c9a0ff');
  v7EnemyFx(e, x, y, Tt, big); v13EnemyPost(e, x, y, a, Tt, T);
  if (paint) { cx.strokeStyle = '#ff4040'; cx.lineWidth = 2; const r = Tt.r + 12; cx.save(); cx.translate(x, y); cx.rotate(T * 2); for (let i = 0; i < 4; i++) { cx.rotate(PI / 2); cx.beginPath(); cx.arc(0, 0, r, 0.2, 0.9); cx.stroke(); } cx.restore(); }
}
function drawShip(o, T) {
  const sh = o.sh, x = o.x, y = o.y, a = o.a, s = o.s, mk = s.mk, G = GEO[mk], ca = cos(a), sa_ = sin(a);
  const L2W = (lx, ly) => [x + lx * ca - ly * sa_, y + lx * sa_ + ly * ca];
  // shield: BLUE only, aimed in world space (turning the ship does not rotate it)
  if (s.ph === 'mission' || s.ph === 'result') {
    const R = G.sr, f = sh.shm ? clamp(sh.shp / sh.shm, 0, 1) : 0;
    if (sh.shd > 0 || sh.shp <= 0) { // recharging: dotted ghost + timer
      cx.strokeStyle = 'rgba(80,150,255,.28)'; cx.lineWidth = 2; cx.setLineDash([5, 9]); cx.beginPath(); cx.arc(x, y, R, o.sa - sh.arc * PI / 360, o.sa + sh.arc * PI / 360); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = '#7ab8ff'; cx.font = 'bold 12px monospace'; cx.textAlign = 'center'; cx.fillText(Math.ceil(sh.shd) + 's', x + cos(o.sa) * (R + 16), y + sin(o.sa) * (R + 16) + 4);
    } else {
      const half = sh.arc * PI / 360;
      if (sh.bub) { cx.strokeStyle = `rgba(150,215,255,.85)`; cx.lineWidth = 4; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.stroke(); cx.fillStyle = 'rgba(80,160,255,.1)'; cx.fill(); }
      const arcs = [[o.sa, half]]; if (sh.rear) arcs.push([o.sa + PI, half * 0.6]);
      for (const [c, h] of arcs) {
        const gr = cx.createRadialGradient(x, y, R - 20, x, y, R + 4); gr.addColorStop(0, 'rgba(60,140,255,0)'); gr.addColorStop(1, `rgba(90,170,255,${0.15 + 0.3 * f})`);
        cx.fillStyle = gr; cx.beginPath(); cx.moveTo(x, y); cx.arc(x, y, R + 4, c - h, c + h); cx.closePath(); cx.globalAlpha = 0.8; cx.fill(); cx.globalAlpha = 1;
        cx.lineCap = 'round'; cx.strokeStyle = '#2a7fff'; cx.globalAlpha = 0.3 + 0.25 * f; cx.lineWidth = 24; cx.beginPath(); cx.arc(x, y, R, c - h, c + h); cx.stroke(); cx.globalAlpha = 0.55 + 0.45 * f; cx.strokeStyle = '#7cc4ff'; cx.lineWidth = 7; cx.stroke(); cx.strokeStyle = '#e8f6ff'; cx.lineWidth = 2; cx.stroke(); cx.globalAlpha = 1; cx.lineCap = 'butt';
        for (const e of [-1, 1]) cx.drawImage(glow('#6cf', 12), x + cos(c + e * h) * R - 12, y + sin(c + e * h) * R - 12, 24, 24);
      }
      vxAccent(vxEnt('shield_ripple', 'me' + (s.mi && s.mi.n || '') + (s.mi && s.mi.lv || 0)), x, y, R + 6, T, '#7cc4ff', 0.25 + 0.25 * f);   // v14
      if (sh.fort) { cx.strokeStyle = 'rgba(160,220,255,.7)'; cx.lineWidth = 2; cx.setLineDash([10, 8]); cx.beginPath(); cx.arc(x, y, R + 9, T, T + TAU); cx.stroke(); cx.setLineDash([]); }
    }
  }
  if (sh.aeg) { cx.strokeStyle = 'rgba(255,215,80,.7)'; cx.lineWidth = 2; cx.setLineDash([8, 6]); cx.beginPath(); cx.arc(x, y, G.hr + 34, T, T + TAU); cx.stroke(); cx.setLineDash([]); }
  // engines
  const eg = sh.dn[ENG] ? 0.2 : clamp(sh.spd / 300, 0.2, 1.4) * (sh.burn ? 1.6 : 1);
  const EXV = vxEnt('engine_exhaust', 'me' + (s.mi && s.mi.n || '') + (s.mi && s.mi.lv || 0)); VX.stack.push(VX.cur); VX.cur = EXV;   // v14: the player's exhaust gets a fresh variant every mission
  for (const [lx, ly] of ENGN[mk]) { const [ex, ey] = L2W(lx - 2, ly), r = (10 + mk * 3) + eg * (14 + mk * 4) * (0.8 + EXV.life * 0.3) + random() * 3; cx.drawImage(glow(vcol(sh.burn ? '#ffd890' : mk === 3 ? '#9fffd8' : mk === 2 ? '#7fe8ff' : mk === 1 ? '#ffc070' : '#8fd8ff', EXV.pal), 32), ex - r, ey - r, r * 2, r * 2); if (eg > 0.4 && random() < 0.5) { const sp_ = (random() - .5) * (EXV.pat === 2 ? 10 : EXV.pat === 7 ? 90 : 40); P({ k: 0, x: ex, y: ey, vx: -ca * 200 - sa_ * sp_, vy: -sa_ * 200 + ca * sp_, life: 0.25, max: 0.25, s: 2, c: '#9df' }); } }
  vxEnd();
  const roll = sh.roll || 0, rph = v18RollPhase(sh), rc = rph == null ? 1 - abs(roll) * 0.5 : cos(rph), rs = rph == null ? 0 : sin(rph);
  cx.save(); cx.translate(x, y); cx.rotate(a); if (rph != null) { cx.translate(0, rs * G.hr * 0.22 * (sh.rl ? sh.rl[0] : 1)); cx.scale(1 + 0.08 * rs * rs, abs(rc) < 0.06 ? (rc < 0 ? -0.06 : 0.06) : rc); } else cx.scale(1, rc); cx.translate(-x, -y);
  blit(playerSprite(mk), x, y, 0, 1, sh.inv ? (rph != null ? 0.85 : 0.55) : 1);
  if (rph != null) v18RollShade(mk, x, y, rc, rs, G);
  // installed port hardware (drawn live)
  for (let r = 0; r < 6; r++) for (let sl = 0; sl < mk; sl++) { const p = s.crew[r][7] && s.crew[r][7][sl]; if (!p) continue; const k = D.secIdx(r, sl), pos = G.po[r][sl]; if (!pos) continue; const dead = sh.dn[k], pang = (sh.pa.find(q => q[0] === k) || [0, 0])[1];
    if (dead) { cx.fillStyle = '#1b1210'; cx.beginPath(); cx.arc(x + pos[0], y + pos[1], 7, 0, TAU); cx.fill(); continue; }
    drawPortIcon(p[0], x + pos[0], y + pos[1], r === 1 || r === 5 ? pang - a : 0, p[1], T, r); }
  cx.restore();
  // station turrets (GUNR=1 starboard, GUNL=5 port)
  for (const [gi, ta] of [[1, o.tr], [5, o.tl]]) { const [lx, ly] = G.st[gi], [px, py] = L2W(lx, ly), wa = a + ta, sc = 1 + mk * 0.12; cx.strokeStyle = '#2a2d33'; cx.lineWidth = 3; for (const off of [-2.5 * sc, 2.5 * sc]) { cx.beginPath(); cx.moveTo(px - sin(wa) * off, py + cos(wa) * off); cx.lineTo(px + cos(wa) * 17 * sc - sin(wa) * off, py + sin(wa) * 17 * sc + cos(wa) * off); cx.stroke(); } cx.fillStyle = sh.dn[gi] ? '#422' : '#a9afb8'; cx.beginPath(); cx.arc(px, py, 7 * sc, 0, TAU); cx.fill(); cx.strokeStyle = '#222'; cx.lineWidth = 1.2; cx.stroke(); cx.fillStyle = '#c33'; cx.fillRect(px + cos(wa) * 15 * sc - 1.5, py + sin(wa) * 15 * sc - 1.5, 3, 3); }
  // gunner port turrets (separate barrels aimed independently)
  // damaged / destroyed sections: small fire + smoke
  for (let k = 0; k < NSEC; k++) { const r = sh.sc[k]; if (r < 0) continue; const [lx, ly] = D.secLocal(G, k), [px, py] = L2W(lx, ly);
    if (sh.dn[k]) { const fl = 14 + sin(T * 18 + k) * 3; cx.drawImage(glow('#ff5a18', 24), px - fl, py - fl, fl * 2, fl * 2); cx.drawImage(glow('#ffd070', 12), px - 7, py - 9 - random() * 3, 14, 14); if (random() < 0.35) P({ k: 3, x: px, y: py, vx: (random() - .5) * 30, vy: (random() - .5) * 30, life: 1.2, max: 1.2, s: 6, c: '#333' }); if (random() < 0.2) sparks(px, py, 2, '#ffb050', 120, 0.3, 1.5); }
    else if (r < 0.5 && random() < 0.06) P({ k: 3, x: px, y: py, vx: 0, vy: 0, life: 0.8, max: 0.8, s: 4, c: '#555' }); }
  // repair target highlight
  if (me.role === REPAIR && sh.tk[0] >= 0 && sh.tk[0] < NSEC) { const k = sh.tk[0], [lx, ly] = D.secLocal(G, k), [px, py] = L2W(lx, ly); cx.strokeStyle = '#c8f'; cx.lineWidth = 2; cx.beginPath(); cx.arc(px, py, 12 + sin(T * 8) * 2, 0, TAU); cx.stroke(); }
}
function drawBeams(o, T) {
  for (const b of o.sh.bm) { if (!b) continue; if (b[0] >= 100) { const px = b[1], py = b[2], ex = px + cos(b[3]) * b[4], ey = py + sin(b[3]) * b[4]; cx.lineCap = 'round'; cx.strokeStyle = 'rgba(80,230,255,.30)'; cx.lineWidth = 7 + sin(T * 50) * 1.5; cx.beginPath(); cx.moveTo(px, py); cx.lineTo(ex, ey); cx.stroke(); cx.strokeStyle = '#7ff4ff'; cx.lineWidth = 2.4; cx.stroke(); cx.strokeStyle = '#fff'; cx.lineWidth = 0.9; cx.stroke(); cx.lineCap = 'butt'; cx.drawImage(glow('#6ff', 12), ex - 12, ey - 12); continue; } const orange = b[0] >= 6 && ((b[0] - 6) >> 1) === GUNL, px = b[1], py = b[2], ex = px + cos(b[3]) * b[4], ey = py + sin(b[3]) * b[4]; cx.lineCap = 'round'; cx.strokeStyle = orange ? 'rgba(255,150,30,.38)' : 'rgba(255,40,40,.35)'; cx.lineWidth = 12 + sin(T * 40) * 3; cx.beginPath(); cx.moveTo(px, py); cx.lineTo(ex, ey); cx.stroke(); cx.strokeStyle = orange ? '#ffa83a' : '#ff6060'; cx.lineWidth = 4; cx.stroke(); cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.stroke(); cx.lineCap = 'butt'; cx.drawImage(glow(orange ? '#ff9a1a' : '#ff4040', 20), ex - 20, ey - 20); }
}
// v6: missiles and rockets are bigger and brighter and have a small flickering flame at the tail
function flame(x, y, a, len, w, outer, inner) {
  const FV = VX.fv; if (FV) { outer = vcol(outer, FV.pal); inner = vcol(inner, FV.pal); len *= 0.75 + FV.life * 0.4; w *= 0.8 + FV.width * 0.25; if (FV.acc % 3 === 1 && !VX.fk) { VX.fk = 1; flame(x, y, a + 0.25, len * 0.6, w * 0.6, outer, inner); flame(x, y, a - 0.25, len * 0.6, w * 0.6, outer, inner); VX.fk = 0; } }   // v14 exhaust variants
  const L = len * (FV && FV.acc % 3 === 2 ? 0.75 + 0.35 * sin(performance.now() / (40 + FV.v * 9)) : 0.8 + random() * 0.45);
  cx.save(); cx.translate(x, y); cx.rotate(a); cx.globalCompositeOperation = 'lighter';
  cx.fillStyle = outer; cx.globalAlpha = 0.9; cx.beginPath(); cx.moveTo(0, -w); cx.quadraticCurveTo(-L * 0.55, -w * 0.9, -L, 0); cx.quadraticCurveTo(-L * 0.55, w * 0.9, 0, w); cx.closePath(); cx.fill();
  cx.fillStyle = inner; cx.globalAlpha = 1; cx.beginPath(); cx.moveTo(0, -w * 0.5); cx.quadraticCurveTo(-L * 0.3, -w * 0.4, -L * 0.55, 0); cx.quadraticCurveTo(-L * 0.3, w * 0.4, 0, w * 0.5); cx.closePath(); cx.fill();
  cx.restore();
}
function missileBody(x, y, a, len, w, hull, tip) { cx.save(); cx.translate(x, y); cx.rotate(a); cx.fillStyle = '#e8eef2'; cx.fillRect(-len / 2, -w / 2, len, w); cx.fillStyle = hull; cx.fillRect(-len / 2, -w / 2, len * 0.28, w); cx.fillStyle = tip; cx.beginPath(); cx.moveTo(len / 2, -w / 2); cx.lineTo(len / 2 + w * 0.9, 0); cx.lineTo(len / 2, w / 2); cx.closePath(); cx.fill(); cx.fillStyle = hull; cx.fillRect(-len / 2 - 2, -w * 1.15, 5, w * 0.7); cx.fillRect(-len / 2 - 2, w * 0.45, 5, w * 0.7); cx.restore(); }
function drawEnemyFire(o, view) {   // v15: every enemy shot is green; dull olive when weak → blinding neon when powerful. Ion shots are light blue.
  for (const b of (V15DEMO.length ? o.eb.concat(V15DEMO) : o.eb)) { if (!view(b[1], b[2], 40)) continue; VX.tv = vxEnt('trail_enemy', b[0]); VX.fv = vxEnt('trail_missile', b[0]);
    const t = b[4] === 5 ? 1 : tierOf(b[8]), pv = VX.tv ? VX.tv.pal : 0, GS = grnSet(pv, t), G = GS.G, GL = GS.GL; VX.lock = b[4] === 3 ? null : GS.L;
    if (b[4] === 0) streak(b[1], b[2], b[3], b[5] ? 34 : 20, b[5] ? 4 : 2.2, G, b[5] ? 24 : 12, GS.C);
    else if (b[4] === 1) { const a = b[3], tx = b[1] - cos(a) * 9, ty = b[2] - sin(a) * 9;
      cx.drawImage(glow(G, 30), b[1] - 30, b[2] - 30); flame(tx, ty, a, 20, 4.2, G, GL); cx.drawImage(glow(GL, 14), tx - cos(a) * 8 - 14, ty - sin(a) * 8 - 14);
      missileBody(b[1], b[2], a, 15, 5.5, G, GL); if (random() < 0.7) P({ k: 3, x: tx - cos(a) * 10, y: ty - sin(a) * 10, vx: 0, vy: 0, life: 0.55, max: 0.55, s: 5, c: famCol('grn', 0, 0.3, t * 0.5) }); }
    else if (b[4] === 3) drawIonBolt(b[1], b[2], b[3], 1);
    else if (b[4] === 5) streak(b[1], b[2], b[3], 26, 2.6, G, 16, '#ffffff');   // v13: bolt reflected by a Vael prism shield (max-power green)
    else { cx.drawImage(glow(G, 14), b[1] - 14, b[2] - 14); cx.fillStyle = GL; cx.beginPath(); cx.arc(b[1], b[2], 3, 0, TAU); cx.fill(); } }
  VX.lock = null;
}
function drawPlayerShots(o) {
  for (const p of o.pp) { const a = p[3], tx = p[1] - cos(a) * 9, ty = p[2] - sin(a) * 9; VX.tv = vxEnt('trail_gun', p[0]); VX.fv = vxEnt('trail_missile', p[0]);
    if (p[4] >= 2) { v8Shot(p); continue; }
    if (p[4]) { cx.drawImage(glow('#ff3a2a', 20), p[1] - 20, p[2] - 20); flame(p[1] - cos(a) * 5, p[2] - sin(a) * 5, a, 13, 2.6, '#ff3a1a', '#ffe0c0'); streak(p[1], p[2], a, 14, 2.4, PLAYER_RED, 12); }
    else { cx.drawImage(glow('#ff2a2a', 34), p[1] - 34, p[2] - 34); flame(tx, ty, a, 24, 4.6, '#ff3a14', '#fff0c8'); cx.drawImage(glow('#ff6a3a', 16), tx - cos(a) * 9 - 16, ty - sin(a) * 9 - 16);
      missileBody(p[1], p[2], a, 17, 6, '#ff2020', '#ff6a5a'); if (random() < 0.8) P({ k: 3, x: tx - cos(a) * 12, y: ty - sin(a) * 12, vx: 0, vy: 0, life: 0.6, max: 0.6, s: 6, c: '#7a3a30' }); } }
}
function hudBar(x, y, w, h, f, col, bg) {
  f = clamp(f, 0, 1); cx.fillStyle = bg; cx.fillRect(x, y, w, h); cx.fillStyle = col; cx.fillRect(x, y, w * f, h);
  cx.fillStyle = 'rgba(255,255,255,.28)'; cx.fillRect(x, y, w * f, h * 0.42); cx.fillStyle = 'rgba(0,0,0,.28)'; cx.fillRect(x, y + h * 0.65, w * f, h * 0.35);
  cx.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 1; i < 10; i++) cx.fillRect(x + w * i / 10, y, 1, h); cx.strokeStyle = 'rgba(160,210,240,.5)'; cx.lineWidth = 1; cx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
function drawHUD(o, T) {
  const s = o.s, sh = o.sh; if (s.ph !== 'mission') return;
  const ind = (x, y, col, sz) => { const dx = x - camX, dy = y - camY, hw = W / 2 / Z, hh = H / 2 / Z; if (abs(dx) < hw && abs(dy) < hh) return; const a = atan2(dy, dx), k = min((W / 2 - 24) / abs(cos(a) || 1e-6), (H / 2 - 24) / abs(sin(a) || 1e-6)); const px = W / 2 + cos(a) * k, py = H / 2 + sin(a) * k; cx.save(); cx.translate(px, py); cx.rotate(a); cx.fillStyle = col; cx.beginPath(); cx.moveTo(sz, 0); cx.lineTo(-sz * 0.6, -sz * 0.6); cx.lineTo(-sz * 0.6, sz * 0.6); cx.closePath(); cx.fill(); cx.restore(); };
  for (const e of o.e) if (e[1] !== 10) ind(e[2], e[3], ETYPES[e[1]].mp ? '#9f9' : 'rgba(57,255,74,.7)', ETYPES[e[1]].mp ? 12 : 7);
  for (const a of o.al) ind(a[2], a[3], a[1] === 'pod' ? '#7f7' : a[1] === 'pax' ? '#ffe9a0' : '#6cf', 10);
  if (s.mi && s.mi.type === 'passengers' && s.mi.pax) ind(s.mi.sx, 0, '#8f8', 12);
  if (s.mi && s.mi.type === 'escort') ind(s.mi.jx, s.mi.jy, '#9cf', 12);
  for (const p of o.pk) if (p[3]) ind(p[1], p[2], '#6df', 8);
  v7Hud(o, T); v8Hud(o, T); v13Hud(o, T);
  const bw = min(250, W * 0.34), bx = 12, by = H - (isTouch ? 238 : 106);
  cx.textAlign = 'left'; cx.font = 'bold 11px monospace';
  { cx.fillStyle = 'rgba(8,16,28,.6)'; const ph_ = me.role === SHIELD ? 142 : 128; cx.fillRect(bx - 8, by - 24, bw + 16, ph_); cx.strokeStyle = 'rgba(110,170,230,.45)'; cx.lineWidth = 1; cx.strokeRect(bx - 7.5, by - 23.5, bw + 15, ph_ - 1); cx.fillStyle = 'rgba(110,170,230,.8)'; for (const [qx, qy] of [[bx - 8, by - 22], [bx + bw + 8, by - 22], [bx - 8, by + 88], [bx + bw + 8, by + 88]]) cx.fillRect(qx - 2, qy - 2, 4, 4); }
  hudPortrait(bx, by, bw, W, H, sh);
  { const hf_ = sh.h / sh.hm, crit_ = hf_ <= 0.1 && !sh.dead, fl_ = crit_ && (T * 5 | 0) % 2; cx.font = 'bold 14px monospace'; cx.fillStyle = crit_ ? (fl_ ? '#fff' : '#f44') : hf_ < 0.5 ? '#fc8' : '#cde'; cx.fillText(`HULL ${sh.h.toFixed(1)}/${sh.hm}${crit_ ? '  ⚠ CRITICAL' : ''}`, bx, by - 5);
    hudBar(bx, by, bw, 18, hf_, crit_ ? (fl_ ? '#ff8a8a' : '#f22') : hf_ < 0.35 ? '#f44' : hf_ < 0.5 ? '#fb4' : '#8ff', 'rgba(0,30,40,.75)'); cx.fillStyle = 'rgba(255,255,255,.55)'; cx.fillRect(bx + bw * 0.5 - 0.5, by - 2, 1, 22); cx.fillStyle = 'rgba(255,90,90,.8)'; cx.fillRect(bx + bw * 0.1 - 0.5, by - 2, 1, 22); cx.font = 'bold 11px monospace'; }
  const down = sh.shd > 0 || sh.shp <= 0;
  cx.fillStyle = down ? '#f88' : '#7ab8ff'; cx.fillText(down ? `SHIELD DOWN · ${Math.ceil(sh.shd)}s` : `SHIELD ${sh.shp.toFixed(1)}/${sh.shm.toFixed(1)} · ${sh.arc}° arc`, bx, by + 34);
  hudBar(bx, by + 38, bw, 10, down ? 1 - sh.shd / 20 : clamp(sh.shp / sh.shm, 0, 1), down ? '#a44' : '#4aa8ff', 'rgba(0,20,50,.75)');
  cx.fillStyle = sh.lk > 0 ? '#ff6a6a' : '#ffd54a'; cx.fillText(sh.lk > 0 ? `POWER DEPLETED · back in ${Math.ceil(sh.lk)}s · 25% thrust` : `POWER ${sh.en}/${sh.em}${sh.eu ? ' · ' + sh.eu + '/' + RR_CFG.max + ' slots' : ''}`, bx, by + 62); hudBar(bx, by + 66, bw, 8, sh.en / sh.em, '#ffd54a', 'rgba(40,40,0,.75)');
  cx.fillStyle = '#9ab'; cx.fillText(isTouch ? `SPD ${sh.spd}` : `SPD ${sh.spd} · THR ${round(sh.thr * 100)}% · RR E${sh.pip[0]} W${sh.pip[1]} S${sh.pip[2]} R${sh.pip[3]}`, bx, by + 90);
  if (me.role === SHIELD) { const rd = sh.ic <= 0.001; cx.fillStyle = rd ? '#7fd0ff' : '#789'; cx.fillText(rd ? '⚡ ION BOLT READY · click (costs ' + D.ION_COST + ' shield)' : '⚡ ion bolt ' + round((1 - sh.ic) * 100) + '%', bx, by + 104); }
  // ship schematic: every section, extra ports included
  const scx = W - 74, scy = isTouch ? 300 : 124, G = GEO[s.mk], K_ = 0.6;
  cx.fillStyle = 'rgba(5,10,20,.6)'; cx.beginPath(); cx.arc(scx, scy, 62, 0, TAU); cx.fill();
  const kk = K_ * 100 / G.len * 1.1;
  cx.save(); cx.translate(scx, scy); cx.rotate(-PI / 2); cx.scale(kk, kk); const sp = playerSprite(s.mk); cx.globalAlpha = 0.5; cx.drawImage(sp, -sp.hw, -sp.hh, sp.hw * 2, sp.hh * 2); cx.globalAlpha = 1; cx.restore();
  for (let k = 0; k < NSEC; k++) { const r = sh.sc[k]; if (r < 0) continue; const [lx, ly] = D.secLocal(G, k); const px = scx + ly * kk, py = scy - lx * kk, mine = secRole(k) === me.role;
    cx.fillStyle = sh.dn[k] ? ((T * 4 | 0) % 2 ? '#f33' : '#600') : r < 1 ? '#fd4' : '#4d8'; cx.beginPath(); cx.arc(px, py, k < 6 ? 5.5 : 3.8, 0, TAU); cx.fill(); if (mine) { cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.stroke(); } }
  cx.fillStyle = '#9ab'; cx.font = '9px monospace'; cx.textAlign = 'center'; cx.fillText('▲ NOSE', scx, scy - 68);
  const warn = []; if (sh.dn[PILOT]) warn.push('COCKPIT DOWN: ship drifting, no steering'); if (sh.dn[ENG]) warn.push('ENGINES DOWN: stalling'); if (sh.dn[SHIELD]) warn.push('DEFLECTOR GENERATOR DOWN: shield offline'); if (sh.dead) warn.push('SHIP DESTROYED');
  if (warn.length) { cx.textAlign = 'center'; cx.font = 'bold 14px monospace'; cx.fillStyle = (T * 3 | 0) % 2 ? '#f55' : '#fa5'; warn.forEach((w, i) => cx.fillText('⚠ ' + w, W / 2, (isTouch ? 170 : 96) + i * 18)); }
  cx.fillStyle = '#456'; cx.font = '10px monospace'; cx.textAlign = 'right'; cx.fillText(round(fps) + 'fps', W - 6, H - 4);
}

// ================= v7: story, roster, comms, voice, alarm, ion/stun visuals =================
const ST = window.STORY, FINN = ST.CREW[REPAIR];
const portraitSrc = id => 'img/' + id + '.webp';
// v18c: free tunnels sometimes drop image requests (502) - retry failed images a few times so portraits never go missing
const imgRetry = el => { const n = +(el.dataset.rt || 0); if (n >= 5 || !el.src || el.src.startsWith('data:')) return; el.dataset.rt = n + 1; const base = el.src.replace(/[?&]rt=\d+$/, ''); setTimeout(() => { el.src = base + (base.includes('?') ? '&' : '?') + 'rt=' + (n + 1); }, 400 + 600 * n); };
window.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG') imgRetry(t); }, true);
function faceHtml(w, size) { return w.img ? `<img src="${portraitSrc(w.img)}" alt="" width="${size}" height="${size}">` : `<div style="width:${size}px;height:${size}px;display:grid;place-items:center;font-size:${size * 0.5}px;border:2px solid ${w.col};border-radius:8px;background:#0a1410;flex:none">${w.id === 'cmd' || w.name === 'Command' ? '★' : '🐊'}</div>`; }
// ----- roster (opening page) -----
(function buildRoster() {
  const order = [PILOT, GUNL, GUNR, SHIELD, ENG, REPAIR];
  $('roster').innerHTML = order.map(i => { const c = ST.CREW[i]; return `<div class="rc" data-r="${i}" style="--c:${c.col}"><img src="${portraitSrc(c.img)}" alt="${c.name}" width="78" height="78"><div class="t"><b>${c.name}</b><em>${c.role} · ${c.animal} · ${c.sex === 'F' ? '♀' : '♂'}</em>${c.blurb}</div></div>`; }).join('');
  $('roster').querySelectorAll('.rc').forEach(d => d.onclick = () => { const b = pr.querySelector(`[data-r="${d.dataset.r}"]`); if (b) b.click(); $('roster').querySelectorAll('.rc').forEach(x => x.classList.toggle('sel', x === d)); });
  pr.querySelectorAll('button').forEach(b => { const o = b.onclick; b.onclick = e => { o(e); $('roster').querySelectorAll('.rc').forEach(x => x.classList.toggle('sel', x.dataset.r === b.dataset.r)); }; });
  const cr = ST.CMDRS.map(c => `<img src="${portraitSrc(c.img)}" title="${c.name}, ${c.title}" alt="${c.name}">`).join('');
  $('races').innerHTML =
    `<div class="rc big" style="--c:#ff7a5a"><div class="t"><b>${ST.RACES.vorrakh.name}</b><em>enemy · anthropomorphic crocodiles</em><div class="rcr">${cr}</div><span>${ST.RACES.vorrakh.blurb} Commanders: ${ST.CMDRS.map(c => c.name).join(', ')}.</span></div></div>` +
    `<div class="rc big" style="--c:#c9a0ff"><div class="t"><b>${ST.RACES.mireth.name}</b><em>friendly natives · anthropomorphic cats</em><div class="rcr"><img src="${portraitSrc('ishkara')}" title="Ishkara" alt="Ishkara"><img src="${portraitSrc('tavi')}" title="Tavi" alt="Tavi"></div><span>${ST.RACES.mireth.blurb} Meet Ishkara the Star-Weaver and Tavi the scout.</span></div></div>` +
    `<div class="rc big" style="--c:#4dffb0"><img src="${portraitSrc('szarkath')}" alt="Szarkath" width="64" height="64"><div class="t"><b>${ST.VILLAIN.name}</b><em>the final boss</em><span>Ten thousand years asleep, and he still talks too much. He taunts you from the dark, sends his fleets after you, and waits at the Hollow Gate.</span></div></div>`;
})();
// ----- dialogue panels: never block play. Click = next line, Skip / Esc = close. Auto-advances. -----
const dlg = { q: [], i: 0, t: 0, dur: 4, on: 0, head: '', ids: null };
function dlgShow() {
  const l = dlg.q[dlg.i], w = ST.WHO[l[0]] || ST.WHO.cmd, el = $('dlg');
  el.style.setProperty('--c', w.col); el.classList.remove('hide');
  el.innerHTML = faceHtml(Object.assign({ id: l[0] }, w), 84) + `<div style="flex:1;min-width:0"><div class="ch">${dlg.head} · ${dlg.i + 1}/${dlg.q.length}</div><div class="dn">${w.name}</div><div class="dt">${l[1]}</div><div class="dh"><span>click: next · Esc: skip · the game keeps running</span><button id="dskip">Skip ▶▶</button></div></div>`;
  $('dskip').onclick = e => { e.stopPropagation(); dlgEnd(); };
  dlg.t = 0; dlg.dur = Math.max(3.6, l[1].length * 0.055); avWith('ev:dlg', () => { tone(1500, 0.05, 'square', 0.03); tone(1100, 0.06, 'square', 0.03, null, null, 0.07); })
  vStopDlg(); const vid = dlg.ids && dlg.ids[dlg.i];   // v18: every cutscene line is voiced (the panel waits for the clip); the next clip is prefetched
  if (dlg.ids && dlg.ids[dlg.i + 1]) vLoad(dlg.ids[dlg.i + 1]);
  if (vid) { const i0 = dlg.i; vPlay(vid, l[1], l[0], 1, { dlg: 1, done: d => { if (dlg.on && dlg.i === i0) dlg.dur = Math.max(dlg.dur, d + 0.9); } }); }
}
function dlgStart(lines, head, ids) { if (!lines || !lines.length || dlg.on) return; dlg.ids = ids || null; dlg.q = lines; dlg.i = 0; dlg.on = 1; dlg.head = head; dlgShow(); }
function dlgNext() { dlg.i++; if (dlg.i >= dlg.q.length) dlgEnd(); else dlgShow(); }
function dlgEnd() { vStopDlg(); dlg.on = 0; $('dlg').classList.add('hide'); const cb = dlg.onEnd; dlg.onEnd = null; if (cb) cb(); }
$('dlg').onclick = () => dlgNext();
window.addEventListener('keydown', e => { if (e.key === 'Escape' && dlg.on) dlgEnd(); });
function chapterStart(s) { const M = s.mi; if (M && M.pre && M.ch) { const C = ST.CHAPTERS[M.ch]; dlgStart(C.pre, 'Chapter ' + M.ch + ' · ' + C.title, C.pre.map((_, i) => ST.csId(M.ch, 'pre', i))); } }
function chapterEnd(s) { const r = s.res; if (r && r.win && r.ch) { const C = ST.CHAPTERS[r.ch]; dlgStart(C.post.concat(r.ch === 12 ? ST.EPILOGUE : []), 'Chapter ' + r.ch + ' complete · ' + C.title, C.post.map((_, i) => ST.csId(r.ch, 'post', i)).concat(r.ch === 12 ? ST.EPILOGUE.map((_, i) => ST.csId('ep', 'e', i)) : [])); } }
// ----- in-mission comm popups -----
let commT = 0;
function commShow(who, text, tag, vid) {
  const w = ST.WHO[who] || (typeof who === 'object' ? who : ST.WHO.cmd), el = $('comm'); w.id = w.id || who;
  el.style.setProperty('--c', w.col); el.innerHTML = faceHtml(w, 58) + `<div style="flex:1"><div class="cs">${tag || 'INCOMING TRANSMISSION'}</div><div class="cn">${w.name}</div><div class="ct">${text}</div></div>`;
  el.classList.remove('hide'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; commT = 5.4;
  avWith('ev:comm', () => { tone(1700, 0.05, 'square', 0.035); tone(1250, 0.05, 'square', 0.035, null, null, 0.07); })
  if (vid) vPlay(vid, text, w.id, 1);
}
const cmdClip = (w, k, ix) => k + '_' + (cmdKey(w) === 'lt' ? 'lt' + ix : cmdKey(w));
const cmdKey = w => ['kraal', 'durmok', 'grakk', 'sskarra'].includes(w.id) ? w.id : 'lt';
const cmdWho = i => i === 99 ? Object.assign({ id: 'szarkath' }, ST.VILLAIN, { col: ST.VILLAIN.col }) : (ci => ci ? { id: ci.id, name: ci.name, img: ci.img, col: '#ff7a5a' } : ST.WHO.cmd)(ST.cmdInfo(i));
function v7Event(e, s) {
  const k = e[0];
  if (k === 'comm') {
    if (e[1] === 'v') { const t = e[3] ? ST.SENDS[e[2] % ST.SENDS.length] : ST.TAUNTS[e[2] % ST.TAUNTS.length]; commShow('szarkath', t, e[3] ? 'VILLAIN · REINFORCEMENTS INBOUND' : 'VILLAIN TRANSMISSION', e[3] ? 'vs' + (e[2] % ST.SENDS.length) : 'vt' + (e[2] % ST.TAUNTS.length)); }
    else if (e[1] === 'c') { const cv = floor(random() * ST.CARE_VAR.length), l = e[3] ? ['tavi', ST.CARE_VAR[cv]] : ST.CAT_COMMS[e[2] % ST.CAT_COMMS.length]; commShow(l[0], l[1], 'MIRETH ALLIES', e[3] ? 'cat_care_' + cv : 'cat' + (e[2] % ST.CAT_COMMS.length)); if (e[3]) { SFX.core(); toast('🐾 Mireth care package: hull repaired + credits', '#c9a0ff'); } }
    return 1; }
  if (k === 'cmd') {
    const w = cmdWho(e[1]);
    if (e[2] === 0) { const ix = ST.cmdLine(cmdKey(w), 'i', e[3]); commShow(w, e[1] === 99 ? ST.BOSS_LINES.open : ST.CMD_INTRO[ix], e[1] === 99 ? 'FINAL BOSS' : 'COMMANDER ' + (w.name || '').toUpperCase(), e[1] === 99 ? 'vb_open' : cmdClip(w, 'ci', ix)); toast('☠ ' + w.name + ' commands this ship', '#ff7a5a'); }
    else if (e[2] === 2) { const ix = ST.cmdLine(cmdKey(w), 'd', e[3]); commShow(w, e[1] === 99 ? ST.BOSS_LINES.kill : ST.CMD_DEATH[ix], e[1] === 99 ? 'THE DROWNED KING FALLS' : 'COMMANDER DOWN', e[1] === 99 ? 'vb_kill' : cmdClip(w, 'cd', ix)); banner('☠ ' + w.name.toUpperCase() + ' ELIMINATED', 2.2); SFX.core(); }
    return 1; }
  if (k === 'boss') { commShow('szarkath', e[1] === 2 ? ST.BOSS_LINES.p2 : ST.BOSS_LINES.p3, 'FINAL BOSS · PHASE ' + e[1], e[1] === 2 ? 'vb_p2' : 'vb_p3'); banner(e[1] === 2 ? 'THE TIDE RISES' : 'THE KING IS FURIOUS', 2.4); shake = max(shake, 14); return 1; }
  if (k === 'ion') { const kind = e[4]; sparks(e[1], e[2], 22, '#6fb8ff', 300, 0.6, 2); sparks(e[1], e[2], 8, '#ffffff', 200, 0.3, 2); P({ k: 5, x: e[1], y: e[2], life: 0.4, max: 0.4, s: 110, c: '#3a8cff' }); SFX.stun(); if (kind === 2) { shake = max(shake, 16); flash = 0.45; flashC = '#38f'; toast('⚡ ION HIT: the ship is STUNNED for ' + D.ION_STUN + 's', '#7fd0ff'); } return 1; }
  if (k === 'ionb') { sparks(e[1], e[2], 16, '#6fb8ff', 220, 0.5, 2); SFX.stun(); return 1; }
  if (k === 'ionf') { sparks(e[1], e[2], 8, '#7fd0ff', 160, 0.3, 2); SFX.ionf(); return 1; }
  if (k === 'hc') { toast('♥ Morph Metal bonded to the hull: +' + D.HULL_PER_METAL + ' max hull', '#6f6'); SFX.core(); return 1; }
  if (k === 'sd' && s.ph === 'mission') { const kk = e[1], nm = kk < 6 ? PORT_NAMES[kk] : RNAME[D.secRole(kk)] + ' ' + (D.secSlot(kk) === 2 ? 'elite ' : '') + ((portInfo(D.secRole(kk), D.secSlot(kk)) || { name: 'port' }).name); const pn = kk < 6 ? PORT_NAMES[kk] : (portInfo(D.secRole(kk), D.secSlot(kk)) || { name: 'port' }).name; feedAdd('⚠ ' + nm + ' destroyed'); return 0; }
  return 0;
}
SFX.stun = function () { if (!gate('stun', 120)) return; tone(1400, 0.3, 'sawtooth', 0.08, 120); noise(0.3, 0.12, 4000, 400, 'bandpass'); tone(90, 0.4, 'square', 0.07, 40); };
SFX.ionf = function () { if (!gate('ionf', 120)) return; tone(300, 0.35, 'sawtooth', 0.09, 1400); tone(1900, 0.18, 'sine', 0.04, 500); };
// ----- v8 voices: prerecorded neural TTS clips (public/voice/*.mp3, edge-tts, ~1.1 MB in total), lazy-loaded and played through WebAudio so they follow the game volume/mute.
// Lines without a clip (or if a clip fails to load) fall back to speechSynthesis with the most natural installed voice (Natural/Neural/Online/Google), pitch 1, rate 1.
const VOICE = { buf: {}, loading: {}, bad: {}, cur: null, pri: 0, pre: 0, played: 0, synth: 0, dropped: 0 };
// v18: voices on/off + volume in the Esc menu (default on, remembered on this device)
const VSET = (() => { let o = { on: true, vol: 1 }; try { const j = JSON.parse(localStorage.getItem('sbVoices') || 'null'); if (j) o = { on: j.on !== false, vol: clamp(+j.vol || 0, 0, 1) }; } catch (e) { } return o; })();
function vSet(on, vol) { VSET.on = !!on; VSET.vol = clamp(vol, 0, 1); try { localStorage.setItem('sbVoices', JSON.stringify(VSET)); } catch (e) { } if (A.voice) A.voice.gain.value = 1.25 * VSET.vol; if (!VSET.on) { if (VOICE.cur) { try { VOICE.cur.stop(); } catch (e) { } VOICE.cur = null; VOICE.pri = 0; } if (window.speechSynthesis) speechSynthesis.cancel(); } }
document.addEventListener('input', e => { if (e.target && e.target.id === 'mvvol') vSet(VSET.on, e.target.value / 100); });
const vSlug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
function vLoad(id) {
  if (VOICE.buf[id]) return Promise.resolve(VOICE.buf[id]); if (VOICE.bad[id] || !A.ctx) return Promise.resolve(null); if (VOICE.loading[id]) return VOICE.loading[id];
  return VOICE.loading[id] = fetch('voice/' + id + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => { const p = A.ctx.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }))
    .then(b => { VOICE.buf[id] = b; delete VOICE.loading[id]; return b; }).catch(() => { VOICE.bad[id] = 1; delete VOICE.loading[id]; return null; });
}
function vPrefetch() {   // once per page, when the first mission starts: the short callouts everyone hears most
  if (VOICE.pre || !A.ctx) return; VOICE.pre = 1; const ids = ['finn_half_0', 'finn_half_1', 'finn_half_2', 'finn_half_3', 'finn_low_0', 'finn_low_1', 'finn_low_2', 'finn_low_3', 'pz_rad', 'pz_cold', 'pz_well'];
  ids.forEach((id, i) => setTimeout(() => vLoad(id), 400 + i * 350));
}
const FEM = { ishkara: 1, tavi: 1, sskarra: 1 };
let voicePick = {};
function pickVoice(who) {
  const g = FEM[who] ? 'f' : 'm'; if (voicePick[g] || !window.speechSynthesis) return voicePick[g] || null; const vs = speechSynthesis.getVoices(); if (!vs.length) return null;
  const mRe = /(andrew|guy|ryan|brian|christopher|davis|eric|roger|steffan|thomas|william|daniel|david|mark|george|alex|james|male)/i, fRe = /(aria|jenny|ava|emma|michelle|sonia|natasha|libby|samantha|zira|hazel|susan|karen|female)/i;
  const sc = v => (/(natural|neural|online)/i.test(v.name) ? 10 : /google/i.test(v.name) ? 8 : 0) + (/^en[-_](us|gb)/i.test(v.lang) ? 3 : /^en/i.test(v.lang) ? 2 : -20) + ((g === 'm' ? mRe.test(v.name) && !/female/i.test(v.name) : fRe.test(v.name) || /female/i.test(v.name)) ? 4 : 0) + (v.localService ? 0.5 : 0);
  return voicePick[g] = vs.slice().sort((a, b) => sc(b) - sc(a))[0] || null;
}
if (window.speechSynthesis) { try { speechSynthesis.onvoiceschanged = () => { voicePick = {}; }; } catch (e) { } }
const VPROF = { def: [1, 1.05], szarkath: [0.1, 0.82], skids: [1.2, 1.15], boomer: [0.85, 1.08], finn: [1, 1.05], mort: [0.85, 1.0], ophelia: [1.1, 1.05], ember: [0.9, 1.12], tavi: [1.15, 1.05], ishkara: [1, 0.95], kraal: [0.6, 0.95], durmok: [0.6, 0.9], grakk: [0.45, 0.9], sskarra: [0.75, 0.95], lt: [0.7, 1], cmd: [0.9, 1] };   // [pitch, rate] when a line has no prerecorded clip (Szarkath: as deep and slow as speech synthesis goes)
function vSpeak(text, who) {
  if (!window.speechSynthesis) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), v = pickVoice(who), P = VPROF[who] || VPROF.def; if (v) { u.voice = v; u.lang = v.lang; } u.pitch = P[0]; u.rate = P[1]; u.volume = 0.95 * VSET.vol; VOICE.synth++; setTimeout(() => speechSynthesis.speak(u), 100); } catch (e) { }
}
function vStopDlg() { if (VOICE.cur && VOICE.cur.__dlg) { try { VOICE.cur.stop(); } catch (e) { } VOICE.cur = null; VOICE.pri = 0; } }
function vPlay(id, text, who, pri, opt) {   // pri 1 = comm line, 2 = urgent callout: a lower priority never cuts a playing higher one
  if (A.muted || window.__noVoice || !VSET.on) return; const t0 = performance.now();
  if (VOICE.cur && VOICE.pri > pri) return;
  vLoad(id).then(buf => {
    if (A.muted || !VSET.on || performance.now() - t0 > (opt && opt.dlg ? 9000 : 6000)) { VOICE.dropped++; return; } if (VOICE.cur && VOICE.pri > pri) { VOICE.dropped++; return; }
    if (!buf || !A.ctx) { vSpeak(text, who); return; }   // v18: every line gets a voice: no clip -> speech synthesis with the character's pitch/rate
    if (A.ctx.state === 'suspended') A.ctx.resume();
    if (VOICE.cur) { try { VOICE.cur.stop(); } catch (e) { } }
    if (!A.voice) { A.voice = A.ctx.createGain(); A.voice.gain.value = 1.25 * VSET.vol; A.voice.connect(A.master); } VOICE.played++;
    const src = A.ctx.createBufferSource(); src.buffer = buf; src.connect(A.voice); src.__dlg = opt && opt.dlg; if (opt && opt.done) opt.done(buf.duration); VOICE.cur = src; VOICE.pri = pri; src.onended = () => { if (VOICE.cur === src) { VOICE.cur = null; VOICE.pri = 0; } };
    src.start(A.ctx.currentTime + 0.05);
  });
}
// ----- Finn's callouts: comm beep + popup + voice clip, rate-limited; every client reads the same snapshot so everyone hears them -----
let voiceLast = -1e9, halfFlag = 0, lowFlag = 0;
function finnSay(spoken, shown, urgent, vid) {
  const now = performance.now(); if (now - voiceLast < (urgent ? 3000 : 7500)) return; voiceLast = now;
  avWith('ev:finn', () => { tone(1560, 0.06, 'square', 0.05); tone(1040, 0.08, 'square', 0.05, null, null, 0.09); })
  commShow('finn', shown, 'REPAIR · FINN HALLORAN');
  vPlay(vid, spoken, 'finn', urgent ? 2 : 1);
}
// ----- ship alarm below 10% hull (everybody hears it until the hull is back above 10% or the ship is destroyed) -----
let alarmT = 0;
function v7Frame(dt, o) {
  if (commT > 0) { commT -= dt; if (commT <= 0) $('comm').classList.add('hide'); }
  if (dlg.on) { dlg.t += dt; if (dlg.t > dlg.dur) dlgNext(); }
  const s = lastSnap; if (!s || !o) return; const sh = s.sh, inM = s.ph === 'mission', fr = sh.h / sh.hm;
  if (inM) vPrefetch(); const low = inM && fr <= 0.1 && !sh.dead; $('alarmbar').classList.toggle('hide', !low);
  if (low) { alarmT -= dt; if (alarmT <= 0) { alarmT = 1.0; avWith('ev:lowhull', () => { tone(880, 0.42, 'sawtooth', 0.075, 600); tone(640, 0.42, 'square', 0.045, 440, null, 0.44); }); } if (!lowFlag) { lowFlag = 1; { const vi = floor(random() * ST.FINN_VAR.low.length); finnSay(ST.FINN_VAR.low[vi], ST.FINN_VAR.low[vi], 1, 'finn_low_' + vi); } } } else { alarmT = 0; if (fr > 0.12) lowFlag = 0; }
  if (inM && !sh.dead) { if (fr < 0.5 && fr > 0.1 && !halfFlag) { halfFlag = 1; { const vi = floor(random() * ST.FINN_VAR.half.length); finnSay(ST.FINN_VAR.half[vi], ST.FINN_VAR.half[vi], 1, 'finn_half_' + vi); } } if (fr > 0.58) halfFlag = 0; } else if (!inM) { halfFlag = 0; lowFlag = 0; }
  const stn = inM && sh.st > 0 && !sh.dead; $('stun').classList.toggle('hide', !stn); $('stuntxt').classList.toggle('hide', !stn); if (stn) $('stuntxt').firstChild.nodeValue = '⚡ STUNNED ' + sh.st.toFixed(1) + 's';
}
// ----- v8: the player's character portrait, framed with their name, sitting on top of the hull panel (bottom-left). Falls back to the right of the panel when there is no room above it (short phone screens). -----
const hpImgs = {};
function hudPortrait(bx, by, bw, W, H, sh) {
  const c = ST.CREW[me.role]; if (!c) return; let im = hpImgs[c.img]; if (!im) { im = hpImgs[c.img] = new Image(); im.onerror = () => imgRetry(im); im.src = portraitSrc(c.img); } if (!im.complete || !im.naturalWidth) return;
  const ps = H < 560 ? 48 : 72, tw = 150, pTop = by - 24, topFree = H < 700 ? 150 : 138;
  let x = bx - 8, y = pTop - ps - 8; if (y < topFree) { x = bx + bw + 16; y = pTop + 128 - ps; }   // no vertical room: dock beside the panel instead
  const crit = sh.h / sh.hm <= 0.1 && !sh.dead, hurt = sh.st > 0, col = crit ? ((performance.now() / 200 | 0) % 2 ? '#ff5a5a' : '#ffb0b0') : hurt ? '#7fd0ff' : c.col;
  cx.save(); cx.fillStyle = 'rgba(8,16,30,.72)'; cx.fillRect(x, y, ps + tw, ps + 4); cx.strokeStyle = 'rgba(110,170,230,.45)'; cx.lineWidth = 1; cx.strokeRect(x + .5, y + .5, ps + tw - 1, ps + 3);
  cx.fillStyle = col; cx.globalAlpha = crit ? 0.45 : 0.28; cx.fillRect(x - 2, y - 2, ps + 10, ps + 8); cx.globalAlpha = 1; cx.fillRect(x + 1, y + 1, ps + 4, ps + 2); cx.drawImage(im, x + 3, y + 3, ps, ps);
  cx.fillStyle = 'rgba(4,8,16,.82)'; cx.fillRect(x + 3, y + 3 + ps - 15, ps, 15); cx.textAlign = 'center'; cx.font = 'bold 11px monospace'; cx.fillStyle = '#fff'; cx.fillText(c.name.split(' ')[0].toUpperCase(), x + 3 + ps / 2, y + 3 + ps - 4);
  cx.textAlign = 'left'; cx.fillStyle = col; cx.font = 'bold 13px monospace'; cx.fillText(c.name, x + ps + 12, y + 20); cx.fillStyle = '#9ab'; cx.font = '11px monospace'; cx.fillText(c.role, x + ps + 12, y + 36); cx.fillText(c.animal + ' · ' + (c.sex === 'F' ? '♀' : '♂'), x + ps + 12, y + 50);
  cx.restore();
}
// ----- drawing: stun arcs, commander names, ion bolts, boss bar -----
function stunArcs(x, y, r) {
  cx.save(); cx.globalCompositeOperation = 'lighter'; cx.strokeStyle = 'rgba(80,170,255,.32)'; cx.lineWidth = 6 / Z; cx.beginPath(); cx.arc(x, y, R, a0, a1); cx.stroke(); cx.strokeStyle = 'rgba(140,210,255,.92)'; cx.lineWidth = 2 / Z;
  for (let k = 0; k < 5; k++) { const a0 = random() * TAU, a1 = a0 + 0.5 + random() * 0.7; cx.beginPath(); let px = x + cos(a0) * r, py = y + sin(a0) * r; cx.moveTo(px, py);
    for (let q = 1; q <= 5; q++) { const aa = a0 + (a1 - a0) * q / 5, rr = r * (0.92 + random() * 0.22); cx.lineTo(x + cos(aa) * rr, y + sin(aa) * rr); } cx.stroke(); }
  cx.globalAlpha = 0.18 + 0.1 * sin(performance.now() / 70); cx.fillStyle = '#4af'; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); cx.restore();
}
function v7EnemyFx(e, x, y, Tt, big) {
  if (e[11] > 0) { stunArcs(x, y, Tt.r * (big ? 0.55 : 1.15)); cx.save(); cx.translate(x, y - Tt.r - (big ? 52 : 30)); cx.scale(1 / Z, 1 / Z); cx.fillStyle = '#9cf'; cx.font = 'bold 13px monospace'; cx.textAlign = 'center'; cx.fillText('⚡ STUNNED ' + e[11].toFixed(1) + 's', 0, 0); cx.restore(); }
  if (e[12]) { const w = cmdWho(e[12]); cx.save(); cx.translate(x, y - Tt.r - (big ? 40 : 18) - (e[11] > 0 ? 18 : 0)); cx.scale(1 / Z, 1 / Z); cx.font = 'bold ' + (e[12] === 99 ? 15 : 12) + 'px monospace'; cx.textAlign = 'center'; cx.lineWidth = 3; cx.strokeStyle = 'rgba(0,0,0,.85)'; const txt = (e[12] === 99 ? '👑 ' : '☠ ') + w.name; cx.strokeText(txt, 0, 0); cx.fillStyle = e[12] === 99 ? '#4dffb0' : '#ff9a7a'; cx.fillText(txt, 0, 0); cx.restore(); }
}
function v7Ship(o, T) { const sh = o.sh; if (sh.st > 0 && !sh.dead) { const [x, y] = [o.x, o.y]; stunArcs(x, y, GEO[o.s.mk].hr * 1.25); stunArcs(x, y, GEO[o.s.mk].hr * 0.9); } }
function drawIonBolt(x, y, a, scale) {   // v15: ion shots are always light blue
  const pl = VX.lock; VX.lock = vLock('ion');
  cx.drawImage(glow('#7fd4ff', 54 * scale), x - 54 * scale, y - 54 * scale, 108 * scale, 108 * scale); streak(x, y, a, 58 * scale, 6 * scale, '#a8e6ff', 30 * scale);
  cx.save(); cx.globalCompositeOperation = 'lighter'; cx.strokeStyle = 'rgba(205,240,255,.9)'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(x, y);
  for (let q = 1; q <= 4; q++) { const bx = x - cos(a) * q * 12 * scale + (random() - 0.5) * 14 * scale, by = y - sin(a) * q * 12 * scale + (random() - 0.5) * 14 * scale; cx.lineTo(bx, by); } cx.stroke();
  cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x, y, 4.5 * scale, 0, TAU); cx.fill(); cx.restore(); VX.lock = pl;
}
function v7Hud(o, T) {
  const s = o.s; if (s.ph !== 'mission') return; const bo = o.e.find(e => e[1] === 19); if (!bo) return;
  const ports = bo[8] || [], alive = ports.filter(p => p[0] > 0).length, tot = ports.length || 1, shf = bo[9], bw = min(460, W * 0.5), bx = W / 2 - bw / 2, by = isTouch ? 8 : 40;
  cx.save(); cx.fillStyle = 'rgba(0,16,10,.7)'; cx.fillRect(bx - 8, by - 6, bw + 16, 52); cx.strokeStyle = '#4dffb0'; cx.strokeRect(bx - 7.5, by - 5.5, bw + 15, 51);
  cx.fillStyle = '#4dffb0'; cx.font = 'bold 13px monospace'; cx.textAlign = 'center'; cx.fillText('👑 SZARKATH · THE DROWNED THRONE · hard-points ' + alive + '/' + tot, W / 2, by + 9);
  hudBar(bx, by + 16, bw, 12, alive / tot, '#4dffb0', 'rgba(0,30,20,.8)'); if (shf > 0) hudBar(bx, by + 32, bw, 8, shf, '#c9a0ff', 'rgba(30,0,50,.8)'); cx.restore();
}
ESPR.overlord = (g, R) => {
  shipBody(g, R, [[250, 0], [-190, -150], [-190, 150]], 260, '#43585f', '#08121a');
  shipBody(g, R, mirror([[214, 0], [92, -26], [-92, -84], [-172, -92], [-178, 0]]), 180, '#557078', '#0e1a22');
  shipBody(g, R, mirror([[130, 0], [40, -20], [-120, -54], [-160, -54], [-160, 0]]), 120, '#2e4048', '#08121a');
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const x0 = -60 - k * 24; g.fillStyle = '#1a2a30'; g.beginPath(); g.moveTo(x0, 70 * s + k * 10 * s); g.lineTo(x0 - 18, 130 * s + k * 6 * s); g.lineTo(x0 - 30, 78 * s + k * 10 * s); g.closePath(); g.fill(); g.strokeStyle = '#4dffb0'; g.lineWidth = 1; g.stroke(); }
  g.strokeStyle = '#4dffb0'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(246, 0); g.lineTo(-186, 0); g.stroke(); g.lineWidth = 1.2; for (const y of [-30, 30, -70, 70]) { g.beginPath(); g.moveTo(190, y * 0.1); g.lineTo(-170, y); g.stroke(); }
  const cg = g.createRadialGradient(-30, 0, 2, -30, 0, 34); cg.addColorStop(0, '#eafff4'); cg.addColorStop(0.35, '#4dffb0'); cg.addColorStop(1, 'rgba(10,60,40,0)'); g.fillStyle = cg; g.beginPath(); g.arc(-30, 0, 34, 0, TAU); g.fill();
  g.fillStyle = '#d6b85a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(236, 6 * s); g.lineTo(272, 14 * s); g.lineTo(240, 20 * s); g.closePath(); g.fill(); }
  for (const y of [-60, -30, 0, 30, 60]) { g.fillStyle = '#071014'; g.fillRect(-192, y - 7, 6, 14); g.fillStyle = '#4dffb0'; g.fillRect(-196, y - 3, 4, 6); }
};
ESIZE.overlord = [580, 400];

// =====================================================================================
// v8 client: lobby, intro, Esc menu, left text feed, radar, hazard zones, gravity wells,
// strafe thrusters, yellow pilot weapons, scaled enemies and the new station sprites
// =====================================================================================
const MODL = { asteroids: '☄ asteroid field', nebula: '🌫 nebula', rad: '☢ radiation zones', cold: '❄ cold zones', wells: '● gravity wells' };
// ----- left-side text feed (replaces the repair crew's spoken "port destroyed" calls)
function feedAdd(t, cls) {
  const f = $('feed'); if (!f) return; const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; f.appendChild(d); setTimeout(() => d.remove(), 9100);
  while (f.children.length > 7) f.firstChild.remove();
}
// ----- Esc menu
function menuOpen() { return !$('menu').classList.contains('hide'); }
function menuClose() { $('menu').classList.add('hide'); restartArmed = 0; }
let restartArmed = 0;
function menuRender() {
  const priv = !me.pub, solo = !lastSnap || (lastSnap.crew || []).filter(c => !c[1]).length <= 1;
  $('menu').innerHTML = `<div class="mb"><h2>☰ GAME MENU</h2>
    <button data-m="resume">▶ Resume</button>
    <button data-m="restart" class="warn">${restartArmed ? '⚠ CLICK AGAIN: ' + (solo ? 'restart the whole game' : 'start a restart vote') : solo ? '↻ Restart Game' : '↻ Restart Game (start a vote)'}</button>
    <button data-m="help">? Controls &amp; help (H)</button>
    <button data-m="mute">${A.muted ? '🔇 Sound: off' : '🔊 Sound: on'}</button>
    <button data-m="music">${A.music ? '♪ Music: on' : '♪ Music: off'}</button>
    <button data-m="voices" id="mvoices">${VSET.on ? '🗣 Voices: on' : '🤐 Voices: off'}</button>
    <div class="small" style="display:flex;align-items:center;gap:8px;justify-content:center">Voice volume <input id="mvvol" type="range" min="0" max="100" value="${round(VSET.vol * 100)}" style="width:140px"></div>
    <button data-m="leave">⏏ Leave to the title screen</button>
    <div class="small">The game keeps running while this menu is open.<br>Restart resets the campaign, ports, upgrades and credits for everyone on this ${priv ? 'ship' : 'public ship'} and returns to the character lobby.${solo ? '' : ' With other players aboard it starts a vote: a majority of Yes votes restarts.'}</div></div>`;
}
function menuToggle() { if (menuOpen()) menuClose(); else { restartArmed = 0; menuRender(); $('menu').classList.remove('hide'); vxUi($('menu'), 'ui_panel'); } }
$('menu').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { if (e.target === $('menu')) menuClose(); return; } const m = b.dataset.m;
  if (m === 'resume') menuClose();
  else if (m === 'restart') { if (!restartArmed) { restartArmed = 1; menuRender(); setTimeout(() => { if (restartArmed) { restartArmed = 0; if (menuOpen()) menuRender(); } }, 4000); } else { restartArmed = 0; send({ t: 'restart' }); menuClose(); } }
  else if (m === 'help') { menuClose(); showCard(); }
  else if (m === 'mute') { setMute(!A.muted); menuRender(); }
  else if (m === 'music') { setMusic(!A.music); menuRender(); }
  else if (m === 'voices') { vSet(!VSET.on, VSET.vol); menuRender(); if (VSET.on) vPlay('mort_thr', ST.THR_TIP, 'mort', 1); }
  else if (m === 'leave') location.reload();
});
$('b-menu').onclick = () => menuToggle();
function escKey() {
  if (dlg.on) return;
  if (menuOpen()) return menuClose();
  const open = ['rolesp', 'upp', 'card'].some(id => !$(id).classList.contains('hide'));
  if (open) { $('rolesp').classList.add('hide'); $('upp').classList.add('hide'); $('card').classList.add('hide'); return; }
  menuToggle();
}
// ----- lobby (private ships) + arrival cutscene
let introSeen = 0, lobbyKey = ''; try { introSeen = +(sessionStorage.getItem('tss_intro') || 0); } catch (_) { }
function startIntro(blocking) {
  if (dlg.on) return; introSeen = 1; try { sessionStorage.setItem('tss_intro', '1'); } catch (_) { }
  dlgStart(ST.INTRO, 'Arrival · The Hollow Reach', ST.INTRO.map((_, i) => ST.csId('intro', 'i', i)));
  if (blocking) dlg.onEnd = () => send({ t: 'ready' });
}
function lobbyRender(s) {
  const L = $('lobby'), cr = s.crew || [], me_ = me.role, key = JSON.stringify([cr.map(c => [c[0], c[1]]), s.lb, me_, me.code]);
  if (key === lobbyKey) return; lobbyKey = key;
  const humans = cr.filter(c => !c[1]).length, go = s.lb > 0;
  L.innerHTML = `<h1>SHIP LOBBY</h1><div class="lsub">Pick your character: each one can only be flown by one player. Empty seats are flown by bots. Everybody on ship <b>${me.code || ''}</b> launches together.${me.code ? ' Share the invite link so friends can pick a seat.' : ''}</div>
  <div class="lgrid">${cr.map((c, i) => { const w = Object.assign({ id: ST.CREW[i].id }, ST.WHO[ST.CREW[i].id]), mine = i === me_, human = !c[1]; return `<div class="lc ${human ? 'taken' : 'free'} ${mine ? 'mine' : ''}" data-r="${i}" style="--c:${w.col}">${faceHtml(w, 68)}<div><b>${w.name}</b><small>${RICON[i]} ${RNAME[i]} · ${PORT_NAMES[i]}</small><div class="who">${mine ? '★ YOU' : human ? '👤 ' + c[0].replace(/[<>&]/g, '') : '🤖 bot · click to take this seat'}</div></div>${mine ? '<span class="tag">YOUR SEAT</span>' : ''}</div>`; }).join('')}</div>
  <div class="lcnt">${go ? 'Launching in ' + Math.ceil(s.lb) + '… (click again to cancel)' : humans + ' of 6 seats are human · ' + (6 - humans) + ' bot' + (6 - humans === 1 ? '' : 's')}</div>
  <button class="lgo" data-go="1">${go ? '✖ Cancel launch' : '▶ START: launch the ship'}</button>
  <div class="small">${me.code ? 'Invite link: ' + location.origin + '/?ship=' + me.code : ''}</div>`;
}
$('lobby').addEventListener('click', e => {
  const c = e.target.closest('.lc'); if (c && c.classList.contains('free')) { send({ t: 'role', role: +c.dataset.r }); lobbyKey = ''; return; }
  if (e.target.closest('[data-go]')) { send({ t: 'start' }); lobbyKey = ''; }
});
function v8Dom(s) {
  const ph = s.ph, L = $('lobby'); rvUI(s); engTip(s);
  { const pk = me.role >= 0 && s.crew[me.role] ? JSON.stringify(s.crew[me.role][7]) : ''; if (pk !== v8Dom.pk) { v8Dom.pk = pk; if (!$('upp').classList.contains('hide')) renderUp(); } }   // v9: refresh the port list as soon as the bought port shows up in the snapshot
  document.body.classList.toggle('pil', me.role === 0);
  $('feed').classList.toggle('hide', ph !== 'mission');
  if (ph === 'lobby') { L.classList.remove('hide'); lobbyRender(s); }
  else if (ph === 'intro' && !dlg.on) { L.classList.remove('hide'); lobbyKey = ''; const rd = (s.rdy || []).length, hum = (s.crew || []).filter(c => !c[1]).length; L.innerHTML = `<h1>ARRIVAL</h1><div class="lsub">Waiting for the rest of the crew to finish the briefing… ${rd}/${hum}</div>`; }
  else { L.classList.add('hide'); lobbyKey = ''; }
  if (ph === 'map' && me.pub && s.md === 0 && !introSeen && !dlg.on) startIntro(false);
  if (s.ph !== 'mission') $('feed').innerHTML = '';
}
// ----- v8 events
function v8Event(e, s) {
  const k = e[0];
  if (k === 'zone') { commShow('skids', ST.ZONE_LINES[e[1]], 'PILOT · HAZARD BRIEFING', 'pz_' + e[1]); feedAdd(({ rad: '☢ Radiation zone: the hull burns inside it', cold: '❄ Cold zone: engines slowed inside it', well: '● Gravity well: rockets, missiles, mines, bombs and drones that enter never escape; it swallows bugs and potatoes too' })[e[1]], 'w'); return 1; }
  if (k === 'wsw') { sparks(e[1], e[2], 6, '#b050ff', 120, 0.4, 2); if (gate('wsw', 120)) tone(180, 0.2, 'sine', 0.05, 40, e[1]); return 1; }
  if (k === 'restart') { introSeen = 0; try { sessionStorage.removeItem('tss_intro'); } catch (_) { } toast('↻ Game restarted', '#9cf'); feedAdd('Game restarted', 'i'); return 1; }
  if (k === 'intro') return 1;
  if (k === 'rv') { toast('↻ ' + esc9(e[1]) + ' started a restart vote', '#ffd54a'); feedAdd('Restart vote started by ' + esc9(e[1]), 'w'); tone(660, 0.12, 'triangle', 0.06); tone(880, 0.12, 'triangle', 0.06, null, null, 0.14); return 1; }
  if (k === 'rvr') { toast(e[1] ? '↻ Restart vote passed: back to the lobby' : '✖ Restart vote failed', e[1] ? '#9cf' : '#f99'); return 1; }
  if (k === 'emp') { ring(e[1], e[2], 20, e[3], 0.55, '#8cf0ff', 5); ring(e[1], e[2], 10, e[3] * 0.7, 0.4, '#ffffff', 2); if (gate('emp', 300)) tone(140, 0.35, 'sawtooth', 0.07, 60, e[1]); return 1; }
  if (k === 'spulse') { ring(e[1], e[2], 30, e[3], 0.45, '#5ab8ff', 6); if (gate('spulse', 300)) tone(520, 0.25, 'sine', 0.06, 1200, e[1]); return 1; }
  return 0;
}
// ----- v9: restart vote banner, engineer throttle tip, ship browser
const esc9 = t => String(t == null ? '' : t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
function rvUI(s) {
  const el = $('rvote'), rv = s.rv; if (!el) return;
  if (!rv) { if (!el.classList.contains('hide')) { el.classList.add('hide'); el.dataset.k = ''; } return; }
  const mine = rv.y.includes(me.pid) ? 1 : rv.n.includes(me.pid) ? 0 : -1, k = JSON.stringify([rv.y, rv.n, rv.t, rv.need, mine]); el.classList.remove('hide'); if (el.dataset.k === k) return; el.dataset.k = k;
  el.innerHTML = `<div class="rvh">↻ RESTART VOTE</div><div><b>${esc9(rv.by)}</b> wants to restart the game from the beginning. Everyone goes back to the lobby (pick characters again) with fresh credits and upgrades.</div>
  <div class="rvc"><span class="g">✔ Yes ${rv.y.length}</span> · <span class="r">✖ No ${rv.n.length}</span> · needs <b>${rv.need}</b> yes · <b class="y">${rv.t}s</b> left</div>
  ${mine < 0 ? '<div class="rvb"><button data-rv="1">✔ YES, restart</button><button data-rv="0">✖ NO, keep playing</button></div>' : `<div class="small">You voted <b>${mine ? 'YES' : 'NO'}</b> · <button class="mini" data-rv="${mine ? 0 : 1}">change to ${mine ? 'NO' : 'YES'}</button></div>`}`;
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-rv]'); if (b && $('rvote').contains(b)) { send({ t: 'rvote', v: +b.dataset.rv }); $('rvote').dataset.k = ''; } });
let engTipT = 0;
function engTip(s) {   // one-time comm from Mort explaining the throttle lag + the >40% power drain
  if (s.ph !== 'mission' || me.role !== ENG) { engTipT = 0; return; }
  if (!$('card').classList.contains('hide')) return;   // wait until the role card is closed
  engTipT++; if (engTipT < 30) return;
  try { if (localStorage.getItem('tss_thrtip')) return; localStorage.setItem('tss_thrtip', '1'); } catch (_) { }
  commShow('mort', ST.THR_TIP, 'ENGINEER TIP · THROTTLE', 'mort_thr'); feedAdd('Throttle above 40% drains reroute power', 'i');
}
let brTimer = 0;
const BR_PH = { lobby: 'in the lobby', intro: 'briefing', map: 'on the star map', mission: 'on a mission', result: 'mission over', upgrade: 'upgrading' };
function openBrowser() {
  audioInit(); localStorage.setItem('tss_name', $('name').value.trim());
  $('intro').classList.add('hide'); $('browser').classList.remove('hide'); brLoad(); clearInterval(brTimer); brTimer = setInterval(brLoad, 3000);
}
function closeBrowser() { clearInterval(brTimer); $('browser').classList.add('hide'); }
async function brLoad() { let L = null; try { L = await (await fetch('/rooms', { cache: 'no-store' })).json(); } catch (_) { } brRender(L); }
function brRender(L) {
  const list = (L || []).filter(r => r.humans > 0 || !r.empty).sort((a, b) => b.humans - a.humans || (b.lv || 0) - (a.lv || 0)), MK = ['Mk I', 'Mk II', 'Mk III', 'Mk IV'];
  $('brlist').innerHTML = L == null ? '<div class="small">Could not reach the server…</div>' : list.length ? list.map(r => { const full = r.humans >= (r.cap || 6); return `<div class="brr">
    <div class="bri"><b>${r.pub ? '🌐 Public ship' : '🚀 Ship'} ${esc9(r.code)}</b> <span class="small">${BR_PH[r.phase] || r.phase}${r.mission ? ': ' + esc9(r.mission) : ''}</span>
    <div class="small">Level <b class="y">${r.lv || r.mainDone + 1}</b> · ${r.mainDone} main mission${r.mainDone === 1 ? '' : 's'} cleared · ${MK[r.mk] || ''} · 👤 <b>${r.humans}/${r.cap || 6}</b> players${(r.names || []).length ? ': ' + r.names.map(esc9).join(', ') : ''} · 🤖 ${6 - r.humans} bots</div></div>
    <button data-join="${esc9(r.code)}" ${full ? 'disabled' : ''}>${full ? 'FULL' : 'JOIN ▶'}</button></div>`; }).join('') : '<div class="small brn">No ships are flying right now. Create one, or start the public ship.</div>';
}
$('browser').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.join) { wantedRoom = t.dataset.join === 'PUBLIC' ? '' : t.dataset.join; closeBrowser(); launch(); }
  else if (t.id === 'brnew') { wantedRoom = Math.random().toString(36).slice(2, 7).toUpperCase(); try { history.replaceState(null, '', '/?room=' + wantedRoom); } catch (_) { } closeBrowser(); launch(); }
  else if (t.id === 'brpub') { wantedRoom = ''; closeBrowser(); launch(); }
  else if (t.id === 'brback') { closeBrowser(); $('intro').classList.remove('hide'); }
});
// ----- hazard zones + gravity wells (world space)
// v9 radiation look: shimmering glow, drifting toxic smoke, rippling rings radiating outward, heat-haze bands
function radFx(x, y, r, T) {
  cx.fillStyle = `rgba(150,255,80,${0.05 + 0.045 * sin(T * 9) * sin(T * 3.3)})`; cx.fillRect(x - r, y - r, r * 2, r * 2);   // shimmer
  const sm = glow('#5fbf3a', 64), n = 16;
  for (let i = 0; i < n; i++) { const h = (i * 7919 + 31) % 997 / 997, h2 = (i * 6007 + 3) % 983 / 983, f = (T * (0.03 + 0.02 * h) + h2) % 1, a = h * TAU + T * 0.06 * (i % 2 ? 1 : -1), d = r * (0.1 + 0.85 * f), sz = r * (0.22 + 0.2 * h) * (0.7 + 0.6 * f);
    cx.globalAlpha = 0.33 * sin(f * PI) * (0.7 + 0.3 * sin(T * 1.7 + i)); cx.drawImage(sm, x + cos(a) * d - sz, y + sin(a) * d - sz, sz * 2, sz * 2); }
  cx.globalAlpha = 1; cx.lineWidth = 3;
  for (let i = 0; i < 4; i++) { const f = (T * 0.22 + i / 4) % 1, rr = r * (0.08 + 0.95 * f); cx.strokeStyle = `rgba(190,255,110,${0.5 * (1 - f) * min(1, f * 6)})`; cx.beginPath();
    for (let q = 0; q <= 48; q++) { const aa = q / 48 * TAU, w = rr + 7 * sin(aa * 7 + T * 4 + i) * (0.4 + f); q ? cx.lineTo(x + cos(aa) * w, y + sin(aa) * w) : cx.moveTo(x + cos(aa) * w, y + sin(aa) * w); } cx.stroke(); }
  cx.lineWidth = 2; for (let k = 0; k < 6; k++) { const yy = y - r + ((k / 6 + T * 0.05) % 1) * 2 * r; cx.strokeStyle = 'rgba(220,255,160,.10)'; cx.beginPath(); for (let q = 0; q <= 20; q++) { const xx = x - r + q / 20 * 2 * r; const w = yy + 5 * sin(q * 0.9 + T * 6 + k); q ? cx.lineTo(xx, w) : cx.moveTo(xx, w); } cx.stroke(); }
}
function v8World(o, T, view) {
  const s = o.s;
  for (const z of s.zn || []) {
    const [zk, x, y, r] = z; if (!view(x, y, r)) continue; const rad = zk === 0, c0 = rad ? '90,255,60' : '120,200,255';
    cx.save(); cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.clip();
    const g = cx.createRadialGradient(x, y, r * 0.2, x, y, r); g.addColorStop(0, `rgba(${c0},${rad ? 0.16 : 0.2})`); g.addColorStop(1, `rgba(${c0},${rad ? 0.34 : 0.4})`); cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2);
    if (rad) radFx(x, y, r, T);
    const motes = QUAL.radMotes; for (let i = 0; i < motes; i++) { const h = (i * 7919 + 13) % 997 / 997, h2 = (i * 104729 + 7) % 991 / 991, a = h * TAU + (rad ? T * 0.05 : T * 0.02) * (i % 2 ? 1 : -1), d = sqrt(h2) * r * 0.95; const px = x + cos(a) * d + (rad ? 0 : sin(T * 0.6 + i) * 8), py = y + sin(a) * d + (rad ? 0 : T * 6 % 40 - 20 + 0); cx.fillStyle = `rgba(${rad ? '200,255,120' : '230,248,255'},${0.25 + 0.3 * sin(T * 2 + i)})`; cx.beginPath(); cx.arc(px, py, rad ? 3 + (i % 4) : 2 + (i % 3), 0, TAU); cx.fill(); }
    cx.restore();
    cx.strokeStyle = `rgba(${c0},.85)`; cx.lineWidth = 5; cx.setLineDash(rad ? [22, 14] : [4, 12]); cx.lineDashOffset = -T * 20; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.stroke(); cx.setLineDash([]); cx.lineDashOffset = 0;
    cx.save(); cx.translate(x, y); cx.globalAlpha = 0.55; cx.strokeStyle = cx.fillStyle = rad ? '#c8ff70' : '#e6f6ff';
    if (rad) { cx.rotate(T * 0.15); cx.beginPath(); cx.arc(0, 0, 14, 0, TAU); cx.fill(); for (let i = 0; i < 3; i++) { cx.beginPath(); cx.moveTo(0, 0); cx.arc(0, 0, 70, i * TAU / 3 - 0.5, i * TAU / 3 + 0.5); cx.closePath(); cx.globalAlpha = 0.5; cx.fill(); } cx.globalAlpha = 0.9; cx.fillStyle = '#10200a'; cx.beginPath(); cx.arc(0, 0, 11, 0, TAU); cx.fill(); }
    else { cx.lineWidth = 4; for (let i = 0; i < 6; i++) { cx.rotate(PI / 3); cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, 64); cx.moveTo(0, 38); cx.lineTo(14, 52); cx.moveTo(0, 38); cx.lineTo(-14, 52); cx.stroke(); } }
    cx.restore();
    cx.fillStyle = `rgba(${c0},.95)`; cx.font = 'bold 15px monospace'; cx.textAlign = 'center'; cx.fillText(rad ? '☢ RADIATION: HULL DAMAGE' : '❄ COLD ZONE: SLOWED', x, y - r - 12);
  }
  for (const w of s.gw || []) {
    const [x, y, R] = w; if (!view(x, y, R + 30)) continue;
    const g = cx.createRadialGradient(x, y, 20, x, y, R); g.addColorStop(0, 'rgba(70,10,110,.34)'); g.addColorStop(0.7, 'rgba(70,20,120,.12)'); g.addColorStop(1, 'rgba(120,40,200,.04)'); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.fill();
    for (let i = 0; i < 3; i++) { const f = ((T * 0.35 + i / 3) % 1); cx.strokeStyle = `rgba(190,110,255,${0.5 * f})`; cx.lineWidth = 3; cx.beginPath(); cx.arc(x, y, R * (1 - f) + 14, 0, TAU); cx.stroke(); }
    cx.strokeStyle = 'rgba(205,130,255,.95)'; cx.lineWidth = 5; cx.setLineDash([26, 12]); cx.lineDashOffset = T * 16; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.stroke(); cx.setLineDash([]); cx.lineDashOffset = 0;
    cx.strokeStyle = 'rgba(150,70,230,.35)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, y, R - 9, 0, TAU); cx.stroke();
    cx.lineCap = 'round'; for (let i = 0; i < 4; i++) { const a0 = T * 1.2 + i * PI / 2; cx.strokeStyle = 'rgba(180,100,255,.5)'; cx.lineWidth = 3; cx.beginPath(); for (let q = 0; q <= 16; q++) { const rr = 14 + q * 5, aa = a0 + q * 0.17; q ? cx.lineTo(x + cos(aa) * rr, y + sin(aa) * rr) : cx.moveTo(x + cos(aa) * rr, y + sin(aa) * rr); } cx.stroke(); } cx.lineCap = 'butt';
    cx.drawImage(glow('#a040ff', 46), x - 46, y - 46, 92, 92);
    cx.fillStyle = '#000'; cx.beginPath(); cx.arc(x, y, 13, 0, TAU); cx.fill(); cx.strokeStyle = '#c070ff'; cx.lineWidth = 3; cx.stroke();
    cx.fillStyle = 'rgba(205,140,255,.95)'; cx.font = 'bold 14px monospace'; cx.textAlign = 'center'; cx.fillText('● GRAVITY WELL · ordnance + drones never escape · eats bugs and potatoes', x, y - R - 10);
  }
}
// ----- strafe thrusters + hazard tint on the player ship
function v8Ship(o, T) {
  const sh = o.sh; if (sh.dead || !sh.lat || abs(sh.lat) < 4) return; const G = GEO[o.s.mk], ca = cos(o.a), sa = sin(o.a), side = sh.lat > 0 ? -1 : 1, f = min(1, abs(sh.lat) / 46);
  const mv = o.a + (sh.lat > 0 ? PI / 2 : -PI / 2);   // direction we are drifting; the plume streams the other way
  for (const lx of [G.hr * 0.45, -G.hr * 0.45]) { const ly = side * (G.hr * 0.55), wx = o.x + lx * ca - ly * sa, wy = o.y + lx * sa + ly * ca, r = 9 + 9 * f + random() * 2; cx.drawImage(glow('#aeeeff', 24), wx - r * 1.4, wy - r * 1.4, r * 2.8, r * 2.8); flame(wx, wy, mv, 14 + 22 * f, 3.4, '#4fc8ff', '#ffffff');
    if (random() < 0.6) P({ k: 0, x: wx, y: wy, vx: -sa * side * 90 + (random() - 0.5) * 20, vy: ca * side * 90 + (random() - 0.5) * 20, life: 0.3, max: 0.3, s: 2, c: '#cfeeff' }); }
}
// ----- HUD: hazard vignette, radar
const radarK = { r: 2600, bg: null, blip: null, blipT: 0, S: 0 };
function radarBg(R) {
  if (radarK.bg && radarK.R === R) return radarK.bg;
  const S = (R + 4) * 2, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2);
  g.fillStyle = 'rgba(4,16,12,.74)'; g.beginPath(); g.arc(0, 0, R + 2, 0, TAU); g.fill(); g.strokeStyle = 'rgba(110,255,170,.55)'; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
  g.strokeStyle = 'rgba(110,255,170,.2)'; g.lineWidth = 1; for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.arc(0, 0, R * f, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke();
  radarK.bg = c; radarK.R = R; radarK.S = S; return c;
}
function v8Hud(o, T) {
  const s = o.s, sh = o.sh; if (s.ph !== 'mission') return;
  if (sh.zk) { const rad = sh.zk === 1, a = 0.16 + 0.07 * sin(T * 4); const g = cx.createRadialGradient(W / 2, H / 2, min(W, H) * 0.3, W / 2, H / 2, max(W, H) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, rad ? `rgba(90,255,40,${a + 0.12})` : `rgba(120,200,255,${a + 0.14})`); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    cx.fillStyle = rad ? '#bfff70' : '#d8f2ff'; cx.font = 'bold 16px monospace'; cx.textAlign = 'center'; cx.fillText(rad ? '☢ INSIDE A RADIATION ZONE: the hull is burning, get out' : '❄ INSIDE A COLD ZONE: engines slowed, get out', W / 2, H - 112); }
  const R = 58, rx = W - 74 - 62 - 14 - R, ry = isTouch ? 300 : 124, k = R / radarK.r, bg = radarBg(R), S = radarK.S;
  cx.drawImage(bg, rx - S / 2, ry - S / 2);
  cx.save(); cx.translate(rx, ry); cx.beginPath(); cx.arc(0, 0, R, 0, TAU); cx.clip();
  const sweep = T * 1.6 % TAU; cx.fillStyle = 'rgba(110,255,170,.08)'; cx.beginPath(); cx.moveTo(0, 0); cx.arc(0, 0, R, sweep - 0.6, sweep); cx.closePath(); cx.fill();
  const px = o.x, py = o.y, pt = (x, y) => { let dx = (x - px) * k, dy = (y - py) * k, d = hypot(dx, dy), e = 0; if (d > R - 3) { dx *= (R - 3) / d; dy *= (R - 3) / d; e = 1; } return [dx, dy, e]; };
  for (const z of s.zn || []) { const [dx, dy] = [(z[1] - px) * k, (z[2] - py) * k]; cx.fillStyle = z[0] === 0 ? 'rgba(120,255,60,.26)' : 'rgba(130,210,255,.28)'; cx.beginPath(); cx.arc(dx, dy, z[3] * k, 0, TAU); cx.fill(); }
  for (const w of s.gw || []) { const [dx, dy] = [(w[0] - px) * k, (w[1] - py) * k]; cx.strokeStyle = 'rgba(190,110,255,.6)'; cx.lineWidth = 1; cx.beginPath(); cx.arc(dx, dy, w[2] * k, 0, TAU); cx.stroke(); cx.fillStyle = '#c070ff'; cx.beginPath(); cx.arc(dx, dy, 2.2, 0, TAU); cx.fill(); }
  for (const a of o.al) { const [dx, dy, e] = pt(a[2], a[3]); cx.fillStyle = a[1] === 'pod' ? '#7f7' : a[1] === 'pax' ? '#ffe9a0' : '#5cf'; cx.globalAlpha = e ? 0.55 : 1; const z = a[1] === 'fs' ? 3.6 : a[1] === 'fr' || a[1] === 'pax' ? 2.8 : 2; cx.fillRect(dx - z, dy - z, z * 2, z * 2); }
  for (const e of o.e) { if (e[1] === 10) continue; const [dx, dy, ed] = pt(e[2], e[3]), T_ = ETYPES[e[1]], z = STATION_T.has(e[1]) ? 4.2 : T_.mp ? 3.4 : e[1] === 5 ? 1.2 : 1.8; cx.fillStyle = e[1] === 19 ? '#ff5aff' : '#ff4040'; cx.globalAlpha = ed ? 0.5 : 1; cx.beginPath(); cx.arc(dx, dy, z, 0, TAU); cx.fill(); }
  cx.globalAlpha = 1; const hw = W / 2 / Z * k, hh = H / 2 / Z * k; cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 1; cx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  cx.rotate(o.a); cx.fillStyle = '#fff'; cx.beginPath(); cx.moveTo(6, 0); cx.lineTo(-4, -4); cx.lineTo(-4, 4); cx.closePath(); cx.fill();
  cx.restore();
  cx.fillStyle = 'rgba(160,255,200,.8)'; cx.font = '9px monospace'; cx.textAlign = 'center'; cx.fillText('RADAR  ■ friendly  ● hostile', rx, ry + R + 12);
}
const STATION_T = new Set(D.STATION_TYPES || [9]);
// ----- per-frame: geiger clicks in radiation, wind in the cold
function v8Frame(dt, o) {
  const s = lastSnap; if (!s || s.ph !== 'mission') return; const z = s.sh.zk;
  if (z === 1 && gate('geiger', 90 + random() * 160)) { avWith('ev:geiger', () => { noise(0.02, 0.07, 3500, 1800, 'highpass'); }) }
  if (z === 2 && gate('wind', 700)) avWith('ev:wind', () => { noise(0.6, 0.04, 900, 300, 'bandpass'); });
}
// ----- shots: pilot homing missiles, flak, yellow pilot rockets
function v8Shot(p) {
  const a = p[3], k = p[4], tx = p[1] - cos(a) * 9, ty = p[2] - sin(a) * 9;
  if (k === 3) { cx.drawImage(glow('#ffb040', 22), p[1] - 22, p[2] - 22); cx.fillStyle = '#fff2c0'; cx.beginPath(); cx.arc(p[1], p[2], 4, 0, TAU); cx.fill(); cx.strokeStyle = '#ff9a1a'; cx.lineWidth = 2; cx.stroke(); return; }
  if (k === 2) { cx.drawImage(glow(PILOT_YEL, 28), p[1] - 28, p[2] - 28); flame(tx, ty, a, 26, 3.6, '#ffb010', '#fffbd0'); missileBody(p[1], p[2], a, 18, 5, PILOT_YEL, '#fff6a0'); if (random() < 0.9) P({ k: 3, x: tx - cos(a) * 14, y: ty - sin(a) * 14, vx: 0, vy: 0, life: 0.7, max: 0.7, s: 5, c: '#8a7a30' }); return; }
  cx.drawImage(glow(PILOT_YEL, 34), p[1] - 34, p[2] - 34); flame(tx, ty, a, 24, 4.6, '#ffb010', '#fffbd0'); cx.drawImage(glow('#ffd040', 16), tx - cos(a) * 9 - 16, ty - sin(a) * 9 - 16);
  missileBody(p[1], p[2], a, 17, 6, PILOT_YEL, '#fff6a0'); if (random() < 0.8) P({ k: 3, x: tx - cos(a) * 12, y: ty - sin(a) * 12, vx: 0, vy: 0, life: 0.6, max: 0.6, s: 6, c: '#7a6a30' });
}
// ----- new station sprites (enemy) and friendly station variants
const stMounts = (g, idx) => { for (const p of ETYPES[idx].ports) { g.fillStyle = '#3c434d'; g.beginPath(); g.arc(p.x * 0.97, p.y * 0.97, 17, 0, TAU); g.fill(); g.strokeStyle = '#98a2ae'; g.lineWidth = 2; g.stroke(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.beginPath(); g.arc(p.x * 0.97, p.y * 0.97, 12, 0, TAU); g.stroke(); } };
const lightsAlong = (g, R, n, fn) => { for (let i = 0; i < n; i++) { const [x, y] = fn(i); g.fillStyle = R() < 0.6 ? 'rgba(255,225,140,.95)' : 'rgba(140,230,255,.9)'; g.fillRect(x - 1.5, y - 1.5, 3, 3); } };
ESPR.rockfort = (g, R) => {
  const N = 32, pts = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, d = 168 * (0.84 + R() * 0.16); pts.push([cos(a) * d, sin(a) * d]); }
  poly(g, pts); const gr = g.createRadialGradient(-50, -60, 10, 0, 0, 178); gr.addColorStop(0, '#b3a28c'); gr.addColorStop(0.55, '#6e6050'); gr.addColorStop(1, '#2a221c'); g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 22; i++) { const x = (R() - 0.5) * 320, y = (R() - 0.5) * 320, r = 6 + R() * 26; g.fillStyle = 'rgba(24,16,10,.4)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,235,210,.25)'; g.lineWidth = 1.6; g.beginPath(); g.arc(x - 1, y - 1, r, PI * 0.9, PI * 1.7); g.stroke(); }
  g.strokeStyle = 'rgba(30,20,12,.28)'; g.lineWidth = 2; for (let i = 0; i < 12; i++) { const y = -150 + i * 27 + R() * 10; g.beginPath(); g.moveTo(-170, y); g.bezierCurveTo(-60, y + R() * 30 - 15, 60, y + R() * 30 - 15, 170, y + R() * 20); g.stroke(); }
  g.fillStyle = metal(g, 90, '#bcc3cb', '#58606a'); g.fillRect(-74, -50, 148, 100); g.strokeStyle = '#161a20'; g.lineWidth = 2.5; g.strokeRect(-74, -50, 148, 100);
  g.fillStyle = '#434a54'; for (const [x, y] of [[-74, -50], [74, -50], [-74, 50], [74, 50]]) { g.fillRect(x - 11, y - 11, 22, 22); g.strokeRect(x - 11, y - 11, 22, 22); }
  lightsAlong(g, R, 14, i => [-60 + (i % 7) * 20, i < 7 ? -22 : 22]);
  g.fillStyle = '#1a2026'; g.fillRect(-18, -12, 36, 24); g.fillStyle = '#ff6a50'; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
  g.strokeStyle = '#9aa4b0'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -50); g.lineTo(0, -88); g.moveTo(-8, -76); g.lineTo(8, -76); g.stroke();
  g.restore(); stMounts(g, 20);
};
ESIZE.rockfort = [380, 380];
ESPR.ringstation = (g, R) => {
  const rg = g.createLinearGradient(-160, -160, 160, 160); rg.addColorStop(0, '#d2d8e0'); rg.addColorStop(0.5, '#7a828c'); rg.addColorStop(1, '#343a42');
  g.strokeStyle = rg; g.lineWidth = 42; g.beginPath(); g.arc(0, 0, 136, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; for (const r of [115, 157]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  for (let i = 0; i < 16; i++) { const a = i * TAU / 16; g.beginPath(); g.moveTo(cos(a) * 115, sin(a) * 115); g.lineTo(cos(a) * 157, sin(a) * 157); g.stroke(); }
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * PI / 4); g.fillStyle = '#6b737d'; g.fillRect(40, -6, 76, 12); g.strokeStyle = '#1a1e24'; g.lineWidth = 1.5; g.strokeRect(40, -6, 76, 12); g.restore(); }
  const hg = g.createRadialGradient(-12, -12, 4, 0, 0, 48); hg.addColorStop(0, '#e8edf2'); hg.addColorStop(0.6, '#7d858f'); hg.addColorStop(1, '#2e343c'); g.fillStyle = hg; g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.fill(); g.strokeStyle = '#161a20'; g.lineWidth = 2; g.stroke();
  g.strokeStyle = '#49e6ff'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.stroke(); g.fillStyle = 'rgba(100,230,255,.55)'; g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill();
  lightsAlong(g, R, 40, i => [cos(i * TAU / 40 + 0.04) * 136, sin(i * TAU / 40 + 0.04) * 136]);
  stMounts(g, 21);
};
ESIZE.ringstation = [350, 350];
ESPR.crossstation = (g, R) => {
  const T0 = ETYPES[22].hull.p; poly(g, T0); const cg = g.createLinearGradient(-200, -200, 200, 200); cg.addColorStop(0, '#cfd5dc'); cg.addColorStop(0.5, '#737b86'); cg.addColorStop(1, '#2c323a'); g.fillStyle = cg; g.fill(); g.strokeStyle = '#14181e'; g.lineWidth = 3; g.stroke();
  g.save(); poly(g, T0); g.clip(); panelLines(g, R, 90, -200, 200, -200, 200); greeble(g, R, 300, -200, 200, -200, 200);
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; for (const [x0, y0, x1, y1] of [[40, -200, 40, 200], [-40, -200, -40, 200], [-200, 40, 200, 40], [-200, -40, 200, -40]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  g.restore();
  for (const [x, y] of [[196, 0], [-196, 0], [0, 196], [0, -196]]) { g.fillStyle = '#8b939e'; g.beginPath(); g.arc(x, y, 30, 0, TAU); g.fill(); g.strokeStyle = '#161a20'; g.lineWidth = 2; g.stroke(); }
  lightsAlong(g, R, 36, i => { const arm = i % 4, t = 70 + floor(i / 4) * 12; return arm === 0 ? [t, 0] : arm === 1 ? [-t, 0] : arm === 2 ? [0, t] : [0, -t]; });
  const hub = g.createRadialGradient(0, 0, 2, 0, 0, 48); hub.addColorStop(0, '#fff0e0'); hub.addColorStop(0.3, '#ff6a50'); hub.addColorStop(0.6, '#5a626c'); hub.addColorStop(1, '#2a3038'); g.fillStyle = hub; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; i ? g.lineTo(cos(a) * 48, sin(a) * 48) : g.moveTo(cos(a) * 48, sin(a) * 48); } g.closePath(); g.fill(); g.strokeStyle = '#14181e'; g.lineWidth = 2; g.stroke();
  stMounts(g, 22);
};
ESIZE.crossstation = [430, 430];
ESPR.spindle = (g, R) => {
  const sg = g.createLinearGradient(0, -64, 0, 64); sg.addColorStop(0, '#dde2e8'); sg.addColorStop(0.45, '#7d858f'); sg.addColorStop(1, '#2a3038'); g.fillStyle = sg; g.beginPath(); g.ellipse(0, 0, 195, 64, 0, 0, TAU); g.fill(); g.strokeStyle = '#14181e'; g.lineWidth = 3; g.stroke();
  g.save(); g.beginPath(); g.ellipse(0, 0, 195, 64, 0, 0, TAU); g.clip(); panelLines(g, R, 60, -195, 195, -64, 64); greeble(g, R, 220, -195, 195, -64, 64);
  g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 2; for (let i = -8; i <= 8; i++) { const x = i * 22; g.beginPath(); g.moveTo(x, -64); g.lineTo(x * 1.0, 64); g.stroke(); }
  g.fillStyle = '#5b636d'; g.fillRect(-26, -64, 52, 128); g.strokeStyle = '#14181e'; g.strokeRect(-26, -64, 52, 128);
  g.restore();
  for (const x of [-172, 172]) { const eg = g.createRadialGradient(x, 0, 2, x, 0, 30); eg.addColorStop(0, '#eaf8ff'); eg.addColorStop(0.5, '#49b8d8'); eg.addColorStop(1, '#2a3a44'); g.fillStyle = eg; g.beginPath(); g.arc(x, 0, 26, 0, TAU); g.fill(); g.strokeStyle = '#14181e'; g.lineWidth = 2; g.stroke(); }
  lightsAlong(g, R, 26, i => [-110 + (i % 13) * 18, i < 13 ? -44 : 44]);
  g.fillStyle = '#1a2026'; g.fillRect(-14, -9, 28, 18); g.fillStyle = '#ffd24a'; g.fillRect(-9, -5, 18, 10);
  stMounts(g, 23);
};
ESIZE.spindle = [420, 150];
// friendly outposts: variants 1..3 (0 is the classic ring); turret mounts are at radius 80 on the four axes in every variant
ASPR.fs1 = () => spr('afs1', 200, 200, (g, R) => { poly(g, [[92, 0], [0, 92], [-92, 0], [0, -92]]); const gr = g.createLinearGradient(-92, -92, 92, 92); gr.addColorStop(0, '#c9d0d8'); gr.addColorStop(1, '#4a525c'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#1a1e24'; g.lineWidth = 3; g.stroke(); poly(g, [[56, 0], [0, 56], [-56, 0], [0, -56]]); g.fillStyle = '#6a727c'; g.fill(); g.stroke(); g.fillStyle = '#7fdcff'; g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); });
ASPR.fs2 = () => spr('afs2', 200, 200, (g, R) => { const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, d = 86 * (0.82 + R() * 0.18); pts.push([cos(a) * d, sin(a) * d]); } poly(g, pts); const gr = g.createRadialGradient(-20, -20, 8, 0, 0, 92); gr.addColorStop(0, '#a89684'); gr.addColorStop(1, '#2e251e'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#1a140e'; g.lineWidth = 2; g.stroke(); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(20,12,8,.35)'; g.beginPath(); g.arc((R() - .5) * 120, (R() - .5) * 120, 5 + R() * 11, 0, TAU); g.fill(); } g.fillStyle = metal(g, 40, '#c4ccd4', '#5a626c'); g.fillRect(-30, -22, 60, 44); g.strokeStyle = '#161a20'; g.lineWidth = 2; g.strokeRect(-30, -22, 60, 44); g.fillStyle = '#7fdcff'; for (let i = 0; i < 5; i++) g.fillRect(-24 + i * 11, -6, 6, 12); });
ASPR.fs3 = () => spr('afs3', 200, 200, (g, R) => { for (let i = 0; i < 4; i++) { g.save(); g.rotate(PI / 4 + i * PI / 2); g.fillStyle = '#2a4a8a'; g.fillRect(34, -10, 58, 20); g.strokeStyle = '#9fc4ff'; g.lineWidth = 1.2; g.strokeRect(34, -10, 58, 20); for (let q = 1; q < 4; q++) { g.beginPath(); g.moveTo(34 + q * 14.5, -10); g.lineTo(34 + q * 14.5, 10); g.stroke(); } g.restore(); } for (const r of [80, 56, 32]) { g.strokeStyle = r === 80 ? '#aab3bd' : '#7d868f'; g.lineWidth = r === 80 ? 11 : 7; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); } g.fillStyle = '#e6edf4'; g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fill(); g.fillStyle = '#4ac0ff'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); });
// the Drowned Throne gets extra armour: golden crown spikes, hull rune rings
const _ov = ESPR.overlord;
ESPR.overlord = (g, R) => {
  _ov(g, R);
  g.fillStyle = '#d6b85a'; g.strokeStyle = '#3a2e10'; g.lineWidth = 1.2; for (let i = -4; i <= 4; i++) { const y = i * 30, x = -196; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x - 28 + abs(i) * 3, y); g.lineTo(x, y + 9); g.closePath(); g.fill(); g.stroke(); }
  g.strokeStyle = 'rgba(77,255,176,.6)'; g.lineWidth = 1.6; for (const r of [52, 74]) { g.beginPath(); g.arc(-30, 0, r, 0, TAU); g.stroke(); } for (let i = 0; i < 12; i++) { const a = i * TAU / 12; g.beginPath(); g.moveTo(-30 + cos(a) * 52, sin(a) * 52); g.lineTo(-30 + cos(a) * 74, sin(a) * 74); g.stroke(); }
  g.fillStyle = '#26363e'; for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(150 - k * 56, s * (30 + k * 10), 9, 0, TAU); g.fill(); g.strokeStyle = '#4dffb0'; g.stroke(); }
};

// ======================= v13 client: new races, hazards, mega ships, Fleet Assault =======================
const V13 = D.V13, V13T = new Set([24, 25, 26, 27, 28, 29, 30, 32, 33, 34]);
const swDead = { seed: -1, d: new Uint8Array(V13.SWARM_N) }, swQ = [0, 0, 0, 0];
let ionFlash = 0, sunFlash = 0, hyperFx = [];
const raceCol = (s, i) => { const r = s && s.x13 && s.x13.races && s.x13.races[i]; return r ? r[1] : '#ff5ad8'; };
function biteHoles(bites, x, y, a, sc) {   // eaten-cookie holes: dark cut-outs with charred, glowing rims
  if (!bites || !bites.length) return; const c = cos(a), s_ = sin(a);
  for (const b of bites) { const px = x + (b[0] * c - b[1] * s_) * sc, py = y + (b[0] * s_ + b[1] * c) * sc, r = b[2] * sc;
    cx.fillStyle = '#05060c'; cx.beginPath(); cx.arc(px, py, r, 0, TAU); cx.fill();
    const bv = vxEnt('creature_bite', round(b[0]) + ',' + round(b[1])); cx.strokeStyle = vcol('rgba(255,120,40,.55)', bv.pal); cx.lineWidth = max(1.5, r * 0.18 * bv.width); cx.beginPath(); for (let q = 0; q <= 10; q++) { const aa = q / 10 * TAU, rr = r * (1 + (0.06 + bv.v * 0.012) * sin(aa * (3 + bv.v % 5) + b[0])); q ? cx.lineTo(px + cos(aa) * rr, py + sin(aa) * rr) : cx.moveTo(px + cos(aa) * rr, py + sin(aa) * rr); } cx.stroke();
    cx.strokeStyle = 'rgba(40,30,25,.9)'; cx.lineWidth = max(1, r * 0.08); cx.stroke(); }
}
function v13Fire(x, y, n, R, T) { vxAccent(vxEnt('fire', VX.eid != null ? VX.eid : 'me'), x, y, R * 0.6, T, '#ff8a2a', 0.5); for (let i = 0; i < n * 3; i++) { const a = i * 2.4 + T * 0.7, px = x + cos(a) * R * 0.5, py = y + sin(a) * R * 0.5, f = 12 + 6 * sin(T * 14 + i); cx.drawImage(glow('#ff6a10', 28), px - f, py - f * 1.3, f * 2, f * 2); cx.drawImage(glow('#ffe080', 12), px - 6, py - 10 - random() * 4, 12, 12); if (random() < 0.25) P({ k: 3, x: px, y: py, vx: (random() - .5) * 20, vy: -30, life: 1, max: 1, s: 6, c: '#3a2a20' }); } }
function v13DrawEnemy(e, T, x, y, a, Tt) {
  const t = e[1], X = e[14] || [0, -1, 0, 0, 0], fl = X[0]; if (!V13T.has(t)) return false;
  if (t === 32) {   // space potato: cloaked as an asteroid, eyes and pores show when it wakes
    const r = Tt.r; blit(rockSprite(round(r), e[0]), x, y, a);
    cx.save(); cx.translate(x, y); cx.rotate(a);
    if (!(fl & 4)) { cx.fillStyle = 'rgba(190,150,90,.55)'; cx.beginPath(); cx.ellipse(0, 0, r * 1.05, r * 0.8, 0, 0, TAU); cx.fill(); for (let i = 0; i < 9; i++) { cx.fillStyle = 'rgba(80,55,30,.7)'; cx.beginPath(); cx.arc(cos(i * 2.3) * r * 0.6, sin(i * 3.1) * r * 0.45, 2 + i % 3, 0, TAU); cx.fill(); }
      for (const s of [-1, 1]) { cx.fillStyle = '#fff6c0'; cx.beginPath(); cx.arc(r * 0.45, s * r * 0.25, 7, 0, TAU); cx.fill(); cx.fillStyle = '#200'; cx.beginPath(); cx.arc(r * 0.52, s * r * 0.25, 3.5, 0, TAU); cx.fill(); }
      cx.strokeStyle = '#3a1a10'; cx.lineWidth = 3; cx.beginPath(); cx.arc(r * 0.8, 0, r * 0.3, -1, 1); cx.stroke(); }
    else { const bl = (T * 0.4 + e[0] * 0.13) % 1; if (bl > 0.96) { for (const s of [-1, 1]) { cx.fillStyle = 'rgba(255,240,180,.5)'; cx.fillRect(r * 0.4, s * r * 0.25 - 1, 8, 2); } } }
    cx.restore(); if (!(fl & 4)) vxAccent(vxEnt('potato', e[0]), x, y, r * 1.15, T, '#ffcf70', 0.35); if (fl & 8) { cx.drawImage(glow('#ffb060', 30), x - 30, y - 30); if (random() < 0.3) sparks(x, y, 2, '#ffcf70', 90, 0.3, 1.5);  v18Label(x, y - r - 14, '🥔 POTATO EATING HULL · SHOOT IT OFF', '#ffcf70'); }
    if (!(fl & 4) && X[4] < 1) hpBar(x, y - r - 10, r * 1.6, X[4], '#fc6');
    return true;
  }
  if (t === 33 || t === 34) {   // hyperspace creatures + hives, colored per race
    const col = raceCol(lastSnap, X[1]), r = Tt.r;
    if (t === 34) { const p = 1 + 0.05 * sin(T * 3 + e[0]); cx.drawImage(glow(col, r * 1.6), x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2); cx.fillStyle = '#2a1424'; cx.beginPath(); for (let q = 0; q <= 16; q++) { const aa = q / 16 * TAU, rr = r * p * (0.85 + 0.15 * sin(aa * 5 + T)); q ? cx.lineTo(x + cos(aa) * rr, y + sin(aa) * rr) : cx.moveTo(x + cos(aa) * rr, y + sin(aa) * rr); } cx.fill(); cx.strokeStyle = col; cx.lineWidth = 4; cx.stroke();
      for (let i = 0; i < 7; i++) { const aa = i * 0.9 + e[0], d = r * 0.5; cx.fillStyle = col; cx.globalAlpha = 0.5 + 0.5 * sin(T * 4 + i); cx.beginPath(); cx.arc(x + cos(aa) * d, y + sin(aa) * d, 10, 0, TAU); cx.fill(); } cx.globalAlpha = 1; hpBar(x, y - r - 16, r * 1.6, e[5], col); cx.fillStyle = col; cx.font = 'bold 13px monospace'; cx.textAlign = 'center'; cx.fillText('HIVE', x, y - r - 22); return true; }
    const tq = X[3]; if (tq) { const ex = x + cos(a) * tq[0], ey = y + sin(a) * tq[0]; cx.strokeStyle = '#ff7fb0'; cx.lineWidth = 7; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x + cos(a) * r * 0.7, y + sin(a) * r * 0.7); cx.quadraticCurveTo(x + cos(a) * tq[0] * 0.5 + sin(T * 20) * 10, y + sin(a) * tq[0] * 0.5 + cos(T * 20) * 10, ex, ey); cx.stroke(); cx.strokeStyle = '#ffd0e0'; cx.lineWidth = 2; cx.stroke(); cx.lineCap = 'butt'; cx.fillStyle = '#ff4f8f'; cx.beginPath(); cx.arc(ex, ey, tq[1] ? 11 : 8, 0, TAU); cx.fill();  if (tq[1]) v18Label(x, y - r - 14, '👅 TONGUE GRAPPLE · SHOOT TO CUT FREE', '#ff9fc0'); }
    cx.save(); cx.translate(x, y); cx.rotate(a); cx.fillStyle = col; cx.beginPath(); cx.ellipse(-r * 0.1, 0, r, r * 0.75, 0, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 5; i++) { cx.beginPath(); cx.arc(-r * 0.6 + i * r * 0.25, (i % 2 ? 1 : -1) * r * 0.35, r * 0.12, 0, TAU); cx.fill(); }
    const mo = 0.35 + 0.25 * (tq ? 1 : sin(T * 6 + e[0]) * 0.5 + 0.5); cx.fillStyle = '#300814'; cx.beginPath(); cx.moveTo(r * 0.95, 0); cx.arc(r * 0.55, 0, r * 0.42, -mo, mo); cx.closePath(); cx.fill(); cx.fillStyle = '#fff'; for (const s of [-1, 1]) for (let q = 0; q < 3; q++) { cx.beginPath(); cx.moveTo(r * (0.62 + q * 0.12), s * r * 0.22); cx.lineTo(r * (0.68 + q * 0.12), s * r * 0.08); cx.lineTo(r * (0.74 + q * 0.12), s * r * 0.22); cx.fill(); }
    for (const s of [-1, 1]) { cx.fillStyle = '#ffffa0'; cx.beginPath(); cx.arc(r * 0.15, s * r * 0.45, 6, 0, TAU); cx.fill(); cx.fillStyle = '#000'; cx.beginPath(); cx.arc(r * 0.2, s * r * 0.45, 3, 0, TAU); cx.fill(); }
    cx.restore(); if (e[5] < 1) hpBar(x, y - r - 10, r * 1.8, e[5], col); return true;
  }
  if (t === 24 || t === 25) {   // Vael prism ships: crystalline mirror-sheen hull + shimmering reflective bubble
    const r = Tt.r; cx.save(); cx.translate(x, y); cx.rotate(a);
    const gr = cx.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, '#f4fbff'); gr.addColorStop(0.45, '#8fb8d8'); gr.addColorStop(0.55, '#ffffff'); gr.addColorStop(1, '#5a7a9a'); cx.fillStyle = gr;
    cx.beginPath(); cx.moveTo(r * 1.1, 0); cx.lineTo(0, -r * 0.6); cx.lineTo(-r * 0.9, -r * (t === 25 ? 1 : 0.8)); cx.lineTo(-r * 0.5, 0); cx.lineTo(-r * 0.9, r * (t === 25 ? 1 : 0.8)); cx.lineTo(0, r * 0.6); cx.closePath(); cx.fill(); cx.strokeStyle = '#e0f4ff'; cx.lineWidth = 1.5; cx.stroke();
    cx.strokeStyle = 'rgba(60,90,130,.6)'; cx.beginPath(); cx.moveTo(r * 1.1, 0); cx.lineTo(-r * 0.5, 0); cx.moveTo(0, -r * 0.6); cx.lineTo(-r * 0.5, 0); cx.lineTo(0, r * 0.6); cx.stroke(); cx.restore();
    cx.drawImage(glow('#bfe8ff', 14), x - cos(a) * r * 0.7 - 14, y - sin(a) * r * 0.7 - 14);
    if (e[9] > 0 && CO.seen.pearl && performance.now() - CO.seen.pearl < 60000) v18Label(x, y - r * 1.7 - 8, 'PEARL SHIELD · bombs / missiles / ion', '#e8f6ff');
    const shf = e[9]; if (shf > 0) { const R = r * 1.7, sh = (T * 0.8 + e[0] * 0.1) % 1; cx.save(); cx.globalCompositeOperation = 'lighter'; const g = cx.createRadialGradient(x, y, R * 0.6, x, y, R); g.addColorStop(0, 'rgba(200,240,255,0)'); g.addColorStop(0.8, `rgba(170,220,255,${0.1 + 0.15 * shf})`); g.addColorStop(1, `rgba(255,255,255,${0.35 + 0.4 * shf})`); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.fill();
      cx.strokeStyle = `rgba(255,255,255,${0.6 * shf})`; cx.lineWidth = 3; cx.beginPath(); cx.arc(x, y, R, sh * TAU, sh * TAU + 1.2); cx.stroke(); cx.strokeStyle = 'rgba(255,180,255,.4)'; cx.beginPath(); cx.arc(x, y, R - 3, sh * TAU + PI, sh * TAU + PI + 0.8); cx.stroke(); cx.restore();
      hpBar(x, y - R - 8, r * 2, shf, '#e6f6ff'); }
    if (e[5] < 1) hpBar(x, y - r - 12, r * 2, e[5], '#5f5'); return true;
  }
  // kamikaze family: dart, bomber, siege ram, EMP, cluster. All glow with a volatile core
  const r = Tt.r, kz = e[10] || 0, cc = t === 29 ? '#6cf0ff' : t === 30 ? '#ffd040' : '#ff5a1a';
  cx.save(); cx.translate(x, y); cx.rotate(a); cx.fillStyle = t === 28 ? '#4a4038' : '#5a4a44'; cx.strokeStyle = '#1a1210'; cx.lineWidth = 1.5;
  cx.beginPath(); if (t === 26) { cx.moveTo(r * 1.3, 0); cx.lineTo(-r, -r * 0.6); cx.lineTo(-r * 0.6, 0); cx.lineTo(-r, r * 0.6); }
  else if (t === 28) { cx.moveTo(r * 1.15, 0); cx.lineTo(r * 0.5, -r * 0.75); cx.lineTo(-r, -r * 0.8); cx.lineTo(-r, r * 0.8); cx.lineTo(r * 0.5, r * 0.75); }
  else { cx.moveTo(r, 0); cx.lineTo(0, -r * 0.8); cx.lineTo(-r, -r * 0.5); cx.lineTo(-r, r * 0.5); cx.lineTo(0, r * 0.8); }
  cx.closePath(); cx.fill(); cx.stroke(); if (t === 28) { cx.fillStyle = '#887'; cx.fillRect(r * 0.6, -r * 0.5, r * 0.5, r); for (let q = -2; q <= 2; q++) { cx.fillStyle = '#ccb'; cx.beginPath(); cx.moveTo(r * 1.1, q * r * 0.2); cx.lineTo(r * 1.35, q * r * 0.2); cx.lineTo(r * 1.1, q * r * 0.2 + 4); cx.fill(); } }
  if (t === 30) for (let q = 0; q < 3; q++) { cx.fillStyle = '#ffd040'; cx.beginPath(); cx.arc(-r * 0.3, (q - 1) * r * 0.45, r * 0.2, 0, TAU); cx.fill(); }
  cx.restore(); const pul = 0.6 + 0.4 * sin(T * (kz ? 18 : 5) + e[0]), gr2 = r * (1.1 + pul * 0.5); cx.globalAlpha = pul; cx.drawImage(glow(cc, gr2), x - gr2, y - gr2, gr2 * 2, gr2 * 2); cx.globalAlpha = 1;
  if (kz === 1) { cx.strokeStyle = 'rgba(255,60,30,.9)'; cx.lineWidth = 3; cx.setLineDash([8, 6]); cx.beginPath(); cx.arc(x, y, r * 2.2 + 50, 0, TAU); cx.stroke(); cx.setLineDash([]); cx.fillStyle = '#ff5a3a'; cx.font = 'bold 18px monospace'; cx.textAlign = 'center'; cx.fillText('⚠', x, y - r - 16); }
  if (kz === 2) { cx.strokeStyle = 'rgba(255,90,30,.6)'; cx.lineWidth = r * 0.6; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x - cos(a) * r * 5, y - sin(a) * r * 5); cx.lineTo(x, y); cx.stroke(); cx.lineCap = 'butt'; }
  if (e[5] < 1) hpBar(x, y - r - 10, r * 2, e[5], '#f84');
  return true;
}
function v13EnemyPost(e, x, y, a, Tt, T) {
  const X = e[14]; if (!X) return; const fl = X[0];
  if (X[2]) biteHoles(X[2], x, y, a, 1);
  if (fl & 2 && Tt.mp) { const p = 0.5 + 0.5 * sin(T * 5 + e[0]); cx.globalAlpha = 0.35 + 0.4 * p; const rr = 26 + Tt.sz * 10 + (Tt.mega ? 60 : 0); cx.drawImage(glow('#ff3a10', rr), x - rr, y - rr, rr * 2, rr * 2); cx.globalAlpha = 1; if (p > 0.92) { cx.fillStyle = '#ffb060'; cx.font = 'bold 11px monospace'; cx.textAlign = 'center'; cx.fillText('☢ VOLATILE CORE', x, y + 4); } }
  if (fl & 16) v13Fire(x, y, 1, min(120, Tt.r), T);
  if (Tt.mega || e[1] === 35) { const ports = e[8] || [], left = ports.filter(p => p[0] > 0).length; cx.fillStyle = '#ffdd55'; cx.font = 'bold 22px monospace'; cx.textAlign = 'center'; cx.fillText((Tt.mega ? 'COLOSSUS' : 'FLEET HOMEBASE') + ' · ' + left + ' PORTS LEFT', x, y - (Tt.hull.b || Tt.hull.r) - 30); }
}
function v13Ship(o, T) {
  const x13 = o.s.x13, sh = o.sh; if (!x13 || sh.dead) return; const G = GEO[o.s.mk];
  if (x13.bt && x13.bt.length) biteHoles(x13.bt, o.x, o.y, o.a, 1);
  if (x13.fire > 0) { v13Fire(o.x, o.y, x13.fire, G.hr, T); cx.fillStyle = '#ffb060'; cx.font = 'bold 13px monospace'; cx.textAlign = 'center'; cx.fillText('🔥 HULL ON FIRE' + (me.role === REPAIR ? ' · press G to extinguish (' + V13.EXT_COST + ' energy)' : ' · Repair crew: G to extinguish'), o.x, o.y + G.sr + 22); }
  if (x13.io > 0) { for (let i = 0; i < 4; i++) { const a = random() * TAU, r = G.sr * (0.6 + random() * 0.5); cx.strokeStyle = 'rgba(255,60,60,.8)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(o.x + cos(a) * r, o.y + sin(a) * r); cx.lineTo(o.x + cos(a + 0.3) * r * 0.8, o.y + sin(a + 0.3) * r * 0.8); cx.stroke(); } }
}
function v13Bg(o, T) {   // world-space background layers: sun + flare front, ionic wave bands
  const x13 = o.s.x13; if (!x13 || o.s.ph !== 'mission') return;
  if (x13.su) { const [sx, sy, fr] = x13.su, R = 900;
    const g = cx.createRadialGradient(sx, sy, R * 0.2, sx, sy, R * 3.2); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(0.25, 'rgba(255,190,60,.85)'); g.addColorStop(0.5, 'rgba(255,120,20,.25)'); g.addColorStop(1, 'rgba(255,80,0,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(sx, sy, R * 3.2, 0, TAU); cx.fill();
    cx.fillStyle = '#fff6d8'; cx.beginPath(); cx.arc(sx, sy, R * 0.8, 0, TAU); cx.fill();
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + T * 0.05, l = R * (1.1 + 0.25 * sin(T * 0.7 + i * 2)); cx.strokeStyle = 'rgba(255,200,80,.35)'; cx.lineWidth = 40; cx.beginPath(); cx.moveTo(sx + cos(a) * R * 0.8, sy + sin(a) * R * 0.8); cx.lineTo(sx + cos(a) * l, sy + sin(a) * l); cx.stroke(); }
    if (fr > 0) { const FLV = VX.flV || (VX.flV = vxPick('solar_flare')); vxAccent(FLV, sx, sy, fr, T, '#ffd890', 0.35); vxAccent(FLV, sx, sy, max(10, fr - 160 * FLV.width), -T, VY.PALETTES[FLV.pal].ac, 0.25); }
    if (fr > 0) { const w = 380, g2 = cx.createRadialGradient(sx, sy, max(0, fr - w), sx, sy, fr + 40); g2.addColorStop(0, 'rgba(255,200,60,0)'); g2.addColorStop(0.75, 'rgba(255,215,90,.38)'); g2.addColorStop(0.97, 'rgba(255,250,200,.75)'); g2.addColorStop(1, 'rgba(255,220,120,0)'); cx.fillStyle = g2; cx.beginPath(); cx.arc(sx, sy, fr + 40, 0, TAU); cx.fill(); } }
  if (x13.iw) { const [wx, dir] = x13.iw, top = camY - H / Z, bot = camY + H / Z;
    const IV = VX.ionV || (VX.ionV = vxPick('ion_wave')); for (let yy = top; yy <= bot; yy += 260) vxAccent(IV, wx, yy, 40, T, '#ff4060', 0.6);   // v14 ion wave variant
    for (let k = 0; k < 4; k++) { const xx = wx - dir * k * 90 * (0.7 + IV.width * 0.3); cx.strokeStyle = vcol(`rgba(255,${40 + k * 30},${60 + k * 20},${0.75 - k * 0.15})`, IV.pal % 3 === 0 ? 0 : IV.pal); cx.lineWidth = 26 - k * 5; cx.beginPath(); for (let yy = top; yy <= bot; yy += 40) { const ox = xx + sin(yy / 90 + T * 6 + k) * 40; yy === top ? cx.moveTo(ox, yy) : cx.lineTo(ox, yy); } cx.stroke(); }
    cx.fillStyle = 'rgba(255,40,60,.08)'; cx.fillRect(wx - (dir > 0 ? 800 : 0), top, 800, bot - top); }
}
function v13World(o, T, view) {
  const x13 = o.s.x13; if (!x13) return;
  if (x13.wh) { const [x, y, R, tl] = x13.wh; if (view(x, y, R)) {
    const g = cx.createRadialGradient(x, y, 10, x, y, R); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.08, 'rgba(10,0,30,1)'); g.addColorStop(0.2, 'rgba(120,40,255,.5)'); g.addColorStop(0.6, 'rgba(40,120,255,.12)'); g.addColorStop(1, 'rgba(40,120,255,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.fill();
    cx.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a0 = -T * 1.8 + i * TAU / 8; cx.strokeStyle = i % 2 ? 'rgba(170,120,255,.6)' : 'rgba(120,220,255,.5)'; cx.lineWidth = 6; cx.beginPath(); for (let q = 0; q <= 24; q++) { const rr = 70 + q * 22, aa = a0 + q * 0.16; q ? cx.lineTo(x + cos(aa) * rr, y + sin(aa) * rr) : cx.moveTo(x + cos(aa) * rr, y + sin(aa) * rr); } cx.stroke(); } cx.lineCap = 'butt';
    cx.fillStyle = '#000'; cx.beginPath(); cx.arc(x, y, 66, 0, TAU); cx.fill(); cx.strokeStyle = '#d8b0ff'; cx.lineWidth = 4; cx.stroke(); { const wv = vxEnt('wormhole', round(x) + ',' + round(y)); vxAccent(wv, x, y, R * 0.45, T, '#b080ff', 0.7); vxAccent(wv, x, y, R * 0.8, -T * 0.6, '#78dcff', 0.4); }   // v14
    cx.fillStyle = '#e0c8ff'; cx.font = 'bold 16px monospace'; cx.textAlign = 'center'; cx.fillText('◎ WORMHOLE · fly in: 3× harder, 3× enemies, 4× reward · closes in ' + tl + 's', x, y - 90); } }
  if (x13.sw) { const [seed, n, c, t0, kills] = x13.sw, sw = { seed, c }, t = t0 + (performance.now() / 1000 - (o.s._swT || 0)) * 0;
    if (swDead.seed !== seed) { swDead.seed = seed; swDead.d.fill(0); } if (x13.swd) for (const i of x13.swd) swDead.d[i] = 1;
    const tt = swTime(x13.sw[3]), vx = W / 2 / Z + 30, vy = H / 2 / Z + 30, cols = ['#8a929c', '#b0a080', '#c8ccd2'], sz = [5, 9, 15];
    for (let cl = 0; cl < 3; cl++) { cx.fillStyle = cols[cl]; cx.beginPath(); const s = sz[cl];
      for (let i = 0; i < n; i++) { if (swDead.d[i]) continue; V13.swPos(i, tt, sw, swQ); if (swQ[3] !== cl) continue; const x = swQ[0], y = swQ[1]; if (abs(x - camX) > vx || abs(y - camY) > vy) continue; const a = swQ[2], ca = cos(a) * s, sa = sin(a) * s;
        cx.moveTo(x + ca, y + sa); cx.lineTo(x - ca * 0.8 - sa * 0.6, y - sa * 0.8 + ca * 0.6); cx.lineTo(x - ca * 0.8 + sa * 0.6, y - sa * 0.8 - ca * 0.6); }
      cx.fill(); }
    cx.fillStyle = '#6dff9a'; cx.beginPath(); for (let i = 0; i < n; i += 2) { if (swDead.d[i]) continue; V13.swPos(i, tt, sw, swQ); const x = swQ[0], y = swQ[1]; if (abs(x - camX) > vx || abs(y - camY) > vy) continue; cx.rect(x - cos(swQ[2]) * 6 - 1, y - sin(swQ[2]) * 6 - 1, 2, 2); } cx.fill(); }
  for (const h of hyperFx) { if (!h.vo) h.vo = vxPick('hyper_tear'); vxAccent(h.vo, h.x, h.y, 120 + (1 - h.t / 1.6) * 200, T, h.c, 0.6 * h.t / 1.6); }   // v14 tear variants
  for (const h of hyperFx) { const f = h.t / 1.6; cx.save(); cx.translate(h.x, h.y); cx.rotate(h.a); cx.globalCompositeOperation = 'lighter'; const L = 420 * min(1, (1 - f) * 3), Wd = 60 * sin(f * PI); cx.fillStyle = h.c; cx.globalAlpha = 0.6 * f + 0.2; cx.beginPath(); cx.ellipse(0, 0, L, Wd, 0, 0, TAU); cx.fill(); cx.fillStyle = '#fff'; cx.globalAlpha = f; cx.beginPath(); cx.ellipse(0, 0, L * 0.8, Wd * 0.3, 0, 0, TAU); cx.fill(); cx.restore(); }
}
function v13Hud(o, T) {
  const s = o.s, x13 = s.x13; if (!x13 || s.ph !== 'mission') return;
  if (ionFlash > 0) { cx.fillStyle = `rgba(255,20,40,${ionFlash * 0.35})`; cx.fillRect(0, 0, W, H); }
  if (x13.ion && random() < 0.012) ionFlash = max(ionFlash, 0.35);
  if (sunFlash > 0) { cx.fillStyle = `rgba(255,210,90,${sunFlash * 0.45})`; cx.fillRect(0, 0, W, H); }
  const tags = []; if (x13.ion) tags.push(['⚡ IONIC STORM +50%', '#ff6a7a']); if (x13.sun) tags.push(['☀ SUN MISSION +75%', '#ffd060']); if (x13.worm) tags.push(['◎ WORMHOLE RIFT ×4 reward', '#d8b0ff']); if (x13.bal > 1.01) tags.push(['ENEMY ADAPTATION ×' + x13.bal.toFixed(2), '#9fd']);
  if (x13.io > 0) tags.push(['⚡ SHIELDS DISABLED ' + x13.io.toFixed(1) + 's', '#ff4050']);
  if (x13.sw) tags.push(['FLEET ASSAULT · swarm kills ' + x13.sw[4], '#f66']);
  cx.font = 'bold 13px monospace'; cx.textAlign = 'left'; tags.forEach((t, i) => { cx.fillStyle = 'rgba(0,0,0,.55)'; const w = cx.measureText(t[0]).width + 14; cx.fillRect(W / 2 - 300 + 0, 54 + i * 20, w, 18); cx.fillStyle = t[1]; cx.fillText(t[0], W / 2 - 293, 67 + i * 20); });
}
function v13Frame(dt) { ionFlash = max(0, ionFlash - dt * 1.5); sunFlash = max(0, sunFlash - dt * 0.9); for (let i = hyperFx.length - 1; i >= 0; i--) { hyperFx[i].t -= dt; if (hyperFx[i].t <= 0) hyperFx.splice(i, 1); } }
// ----- v18: one-time callouts (per session) that explain what is happening to the ship + pearl-shield reminders -----
const CO = { seen: {}, last: {}, n: {}, q: [], encT: 0 };
function callout(key, force) {
  const C = ST.CALLOUTS && ST.CALLOUTS[key]; if (!C) return false; const now = performance.now(); CO.n[key] = (CO.n[key] || 0) + 1;
  if (!CO.seen[key]) { if (!force && dlg.on) { if (!CO.q.includes(key)) CO.q.push(key); return false; } CO.seen[key] = now; CO.last[key] = now; commShow(C[0], C[1], 'ENEMY INTEL', 'co_' + key); feedAdd('ℹ ' + C[1], 'w'); return true; }
  const tt = ST.CALLOUT_TOAST && ST.CALLOUT_TOAST[key]; if (tt && now - CO.last[key] > 40000) { CO.last[key] = now; toast('💠 ' + tt, '#e8f6ff'); return true; } return false;
}
// ----- v18: character barks (class events, with humour) + story-progress lines at mission start; every line is voiced -----
const BK = { last: 0, n: {}, booms: [], ph: '', stage: {}, pgT: 0, full: 0, rollN: -1, rot: 0 };
function bark(who, ev, force) {
  const L = ST.BARKS && ST.BARKS[who] && ST.BARKS[who][ev]; if (!L || !VSET.on && !force) return false; const now = performance.now();
  if (!force && (now - BK.last < 22000 || dlg.on || commT > 0.5)) return false; if (!force && random() > 0.55) return false;
  const i = (BK.n[who + ev] = ((BK.n[who + ev] == null ? floor(random() * L.length) : BK.n[who + ev]) + 1) % L.length);
  BK.last = now; commShow(who, L[i], 'CREW CHATTER', `bk_${who}_${ev}_${i}`); return true;
}
function v18Stage(s) { const gx = (typeof GAL !== 'undefined' && GAL.gx) || null; if (gx && gx.g === 2) return 'g2'; const md = s.md || 0; return md < 4 ? 'g1e' : md < 8 ? 'g1m' : 'g1l'; }
function v18Progress(s) {   // a story-progress line from a crew member (rotating) at the start of a mission, plus Szarkath once per stage
  const st = v18Stage(s), P = ST.PROG && ST.PROG[st]; if (!P || dlg.on) return;
  if (!BK.stage[st]) { BK.stage[st] = 1; BK.last = performance.now(); commShow('szarkath', P.szarkath, 'INCOMING TRANSMISSION', `pg_${st}_szarkath`); return; }
  if (random() > 0.6) return; const crew = ['skids', 'boomer', 'finn', 'mort', 'ophelia', 'ember'], who = crew[BK.rot++ % 6]; BK.last = performance.now(); commShow(who, P[who], 'CREW CHATTER', `pg_${st}_${who}`);
}
function v18BarkFrame(s) {
  if (!s) return; if (s.ph !== BK.ph) { if (s.ph === 'mission') BK.pgT = performance.now() + 5500; BK.ph = s.ph; BK.full = 0; }
  if (BK.pgT && performance.now() > BK.pgT) { BK.pgT = 0; if (s.ph === 'mission' && commT <= 0.5) v18Progress(s); }
  const sh = s.sh; if (!sh || s.ph !== 'mission') return;
  if (sh.rl && sh.rl[1] !== BK.rollN) { BK.rollN = sh.rl[1]; bark('skids', 'roll'); }
  if (sh.eu >= 40 && !BK.full) { BK.full = 1; bark('mort', 'full'); } else if (sh.eu < 30) BK.full = 0;
  v19EncounterCheck(s);
}
// v19: first-encounter crew callouts for every special enemy type
const V19_ENC_MAP = {
  3: 'bomber', 5: 'mine', 6: 'capship', 7: 'capship', 8: 'dreadnought', 9: 'station',
  11: 'warden', 12: 'lancer', 14: 'capship', 15: 'capship', 16: 'carrier', 17: 'dreadnought',
  18: 'kamikaze', 19: 'overlord', 20: 'station', 21: 'station', 22: 'station', 23: 'station',
  24: 'pearl', 25: 'pearl', 26: 'kamikaze', 27: 'kamikaze', 28: 'kamikaze', 29: 'kemp', 30: 'kcluster',
  31: 'megaship', 32: 'potato', 33: 'tongue', 34: 'hive', 35: 'megaship',
  36: 'empress', 37: 'superweapon', 38: 'superweapon', 39: 'cube', 40: 'cube', 41: 'cube'
};
function v19EncounterCheck(s) {
  const now = performance.now();
  if (CO.q.length && !dlg.on && commT <= 0.5) {
    while (CO.q.length) { const k = CO.q.shift(); if (!CO.seen[k]) { callout(k, 1); return; } }
  }
  if (now - CO.encT < 450 || !s.e || !s.e.length) return;
  CO.encT = now;
  const sh = s.sh;
  for (let i = 0; i < s.e.length; i++) {
    const e = s.e[i], key = V19_ENC_MAP[e[1]];
    if (!key || CO.seen[key] || CO.q.includes(key)) continue;
    // Trigger as soon as the special enemy is within sensor/view range (1800px) or anywhere for bosses/stations
    const dx = e[2] - sh.x, dy = e[3] - sh.y;
    if (dx * dx + dy * dy < 1800 * 1800 || e[1] === 19 || e[1] >= 31) {
      callout(key);
      break;
    }
  }
}
function v18BarkEvent(k, e) {
  if (BK.ph !== 'mission') return;
  if (k === 'boom' && e[3] >= 1) { const now = performance.now(); BK.booms.push(now); while (BK.booms.length && now - BK.booms[0] > 6000) BK.booms.shift(); if (BK.booms.length >= 5) { BK.booms.length = 0; bark(random() < 0.5 ? 'boomer' : 'ember', 'streak'); } }
  else if (k === 'shb') bark('ophelia', 'shb'); else if (k === 'shu') bark('ophelia', 'shu');
  else if (k === 'pwr' && e[1] === 0) bark('mort', 'lock'); else if (k === 'sd') bark('finn', 'sd');
  else if (k === 'bpatch') bark('finn', 'patch'); else if (k === 'bulw' && e[1]) bark('skids', 'bulw');
  else if (k === 'cdf' && CO.seen.cube && performance.now() - CO.seen.cube > 8000) bark(random() < 0.5 ? 'boomer' : 'ember', 'cube');
}
function v18Event(e, s) {
  const k = e[0]; v18BarkEvent(k, e); if (v18CubeEvent(k, e)) return;
  if (k === 'rfl') callout('pearl');
  else if (k === 'bite' && e[3] === 0) callout('bite');
  else if (k === 'latch' && e[2] === 0) callout('potato');
  else if (k === 'grab' && e[2] === 0) callout('tongue');
  else if (k === 'bpatch') feedAdd('🔧 Bite hole patched' + (e[1] ? ` (${e[1]} left)` : ' (hull clean)'), 'i');
}
function v18Label(x, y, txt, col, fs = 11) { cx.font = `bold ${fs}px monospace`; cx.textAlign = 'center'; const w = cx.measureText(txt).width + 10; cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(x - w / 2, y - fs, w, fs + 4); cx.fillStyle = col; cx.fillText(txt, x, y); }
// ----- v18: the Tessarine Lattice (shimmering teal-and-black cube ships; big ones are stacks of blocks that break away) -----
const rnd18 = (a, b) => a + random() * (b - a), V18D = D.V18, CUBE_SPR = new Map(), CUBE_DEB = [];
function cubeSprite(sz) {   // one block: black body, bevelled teal edges, an inner facet and a teal core (cached per size)
  sz = max(6, round(sz)); let c = CUBE_SPR.get(sz); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = sz + 4; c.hw = c.hh = (sz + 4) / 2; const x = c.getContext('2d'), h = sz / 2, o = 2;
  const g = x.createLinearGradient(o, o, o + sz, o + sz); g.addColorStop(0, '#0f2a2c'); g.addColorStop(0.5, '#030607'); g.addColorStop(1, '#0a1416'); x.fillStyle = g; x.fillRect(o, o, sz, sz);
  x.fillStyle = 'rgba(64,240,220,.22)'; x.beginPath(); x.moveTo(o, o); x.lineTo(o + sz, o); x.lineTo(o + sz * 0.8, o + sz * 0.2); x.lineTo(o + sz * 0.2, o + sz * 0.2); x.closePath(); x.fill();   // lit top bevel
  x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.moveTo(o + sz, o + sz); x.lineTo(o, o + sz); x.lineTo(o + sz * 0.2, o + sz * 0.8); x.lineTo(o + sz * 0.8, o + sz * 0.8); x.closePath(); x.fill();
  x.strokeStyle = '#3ff0dc'; x.lineWidth = max(1, sz / 16); x.strokeRect(o + 0.5, o + 0.5, sz - 1, sz - 1);
  x.strokeStyle = 'rgba(80,255,230,.55)'; x.lineWidth = max(1, sz / 28); x.strokeRect(o + sz * 0.2, o + sz * 0.2, sz * 0.6, sz * 0.6);
  x.beginPath(); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { x.moveTo(o + a * sz, o + b * sz); x.lineTo(o + sz * (0.2 + 0.6 * a), o + sz * (0.2 + 0.6 * b)); } x.stroke();
  const cg = x.createRadialGradient(o + h, o + h, 0, o + h, o + h, sz * 0.22); cg.addColorStop(0, 'rgba(180,255,245,.95)'); cg.addColorStop(1, 'rgba(40,220,200,0)'); x.fillStyle = cg; x.fillRect(o, o, sz, sz);
  CUBE_SPR.set(sz, c); return c;
}
// block layouts in block units (the first ones are the core; the last ones break off first)
const CUBE_LAY = { 1: [[0, 0]], 5: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
  13: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0.5, 2], [0.5, -2]] };
function v18DrawEnemy(e, T, x, y, a, Tt) {
  if (!Tt.cube) return false;
  const B = V18D.BLOCKS[e[1]] || 1, lay = CUBE_LAY[B], nb = B > 1 ? max(1, Math.ceil(e[5] * B)) : 1, r = Tt.r, bs = B === 1 ? r * 1.35 : B === 5 ? r * 0.68 : r * 0.5, spr = cubeSprite(bs), T2 = T * 2.2 + e[0] * 0.37;
  cx.drawImage(glow('#2ee8d0', r * 1.5), x - r * 1.5, y - r * 1.5, r * 3, r * 3);   // teal aura
  cx.save(); cx.translate(x, y); cx.rotate(a + (B === 1 ? T * 0.9 + e[0] : 0)); const breathe = B > 1 ? 1 + 0.035 * sin(T * 1.7 + e[0]) : 1;
  for (let i = 0; i < nb; i++) { const q = lay[i], bx = q[0] * bs * 1.04 * breathe, by = q[1] * bs * 1.04 * breathe; cx.drawImage(spr, bx - spr.hw, by - spr.hh);
    const sh = sin(T2 * 2 - (q[0] + q[1]) * 0.9); if (sh > 0.35) { cx.globalAlpha = (sh - 0.35) * 0.55; cx.fillStyle = '#9ffff0'; cx.fillRect(bx - bs / 2, by - bs / 2, bs, bs); cx.globalAlpha = 1; } }   // shimmer sweeping across the blocks
  cx.fillStyle = 'rgba(60,255,225,.8)'; const bk = B === 1 ? 0 : -1; cx.fillRect(-r * 0.95 - 4, -2, 5, 4); if (B > 1) { cx.fillRect(-r * 0.95 - 4, -bs * 0.6, 4, 3); cx.fillRect(-r * 0.95 - 4, bs * 0.6 - 3, 4, 3); }   // thruster slits
  cx.restore();
  if (e[5] < 1) hpBar(x, y - r - 12, r * 1.7, e[5], '#3ff0dc');
  if (CO.seen.cube && performance.now() - CO.seen.cube < 45000) v18Label(x, y - r - 20, '▣ TESSARINE · lasers / ion only', '#7ffff0');
  return true;
}
let v18Wt = 0;
function v18World(T) {   // tumbling blocks that broke off a cube ship
  const now = performance.now(), dt = v18Wt ? min(0.1, (now - v18Wt) / 1000) : 0; v18Wt = now;
  for (let i = CUBE_DEB.length - 1; i >= 0; i--) { const d = CUBE_DEB[i]; d.t -= dt; if (d.t <= 0) { CUBE_DEB.splice(i, 1); continue; } d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.sp * dt;
    blit(cubeSprite(d.s), d.x, d.y, d.a, 1, min(1, d.t / 0.8)); }
}
function v18Pull(o, T) {   // wormhole pull vs engines: a readable warning + a visible tug line on the ship
  const sh = o.s.sh, wp = sh && sh.wp, wh = o.s.x13 && o.s.x13.wh; if (!wp || !wh) return; const [pv, eng] = wp, x = o.x, y = o.y, a = atan2(wh[1] - y, wh[0] - x), bad = pv > eng, r = pv / max(1, eng);
  cx.save(); cx.globalCompositeOperation = 'lighter'; cx.setLineDash([10, 9]); cx.lineDashOffset = -T * 120; cx.strokeStyle = bad ? 'rgba(255,70,90,.85)' : 'rgba(190,140,255,.7)'; cx.lineWidth = 2 + min(8, r * 5);
  cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + cos(a) * min(260, 60 + r * 160), y + sin(a) * min(260, 60 + r * 160)); cx.stroke(); cx.setLineDash([]);
  for (let i = 0; i < 6; i++) { const q = ((T * 1.4 + i / 6) % 1), d = 40 + q * 220, aa = a + (1 - q) * 0.7 * (i % 2 ? 1 : -1); cx.drawImage(glow(bad ? '#ff5070' : '#b08cff', 8), x + cos(aa) * d - 8, y + sin(aa) * d - 8); }
  cx.restore();
  const t1 = `⚠ WORMHOLE PULL ${pv} vs ENGINES ${eng}`, t2 = bad ? 'TOO STRONG: afterburner, reroute ENGINES, Throttle Kick, or ride it in (harder rift, 4x pay)' : 'you can climb out: full throttle away from the core';
  v18Label(x, y - 104, t1, bad ? '#ff6a80' : '#d6b8ff', 16); v18Label(x, y - 84, t2, bad ? '#ffb0bc' : '#c8c0ff', 13);
}
// barrel roll: the client animates a full 360-degree roll locally (smooth at any frame rate) whenever the server starts one
const ROLL = { n: -1, t0: 0, side: 1 }, SPR_DARK = new Map();
function v18RollPhase(sh) {
  const rl = sh.rl, now = performance.now(); if (rl && rl[1] !== ROLL.n) { ROLL.n = rl[1]; ROLL.t0 = now - rl[2] * 1000; ROLL.side = rl[0]; }
  const f = (now - ROLL.t0) / 1000 / D.V18.ROLL_T; if (ROLL.n < 0 || f >= 1 || f < 0) return null; const e = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f); return ROLL.side * e * TAU;
}
function v18RollShade(mk, x, y, rc, rs, G) {   // the belly is darker, a bright glint sweeps across as the hull turns edge-on, wingtip vapour traces the spiral
  const sp = playerSprite(mk); let dk = SPR_DARK.get(sp); if (!dk) { dk = document.createElement('canvas'); dk.width = sp.width; dk.height = sp.height; dk.hw = sp.hw; dk.hh = sp.hh; const q = dk.getContext('2d'); q.drawImage(sp, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = '#05070f'; q.fillRect(0, 0, dk.width, dk.height); SPR_DARK.set(sp, dk); }
  const shade = (1 - rc) * 0.38; if (shade > 0.02) blit(dk, x, y, 0, 1, min(0.75, shade));
  const gl = max(0, 1 - abs(rc) * 3); if (gl > 0.05) { cx.save(); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = gl * 0.8; cx.drawImage(glow('#cfefff', G.hr), x - G.hr, y - G.hr, G.hr * 2, G.hr * 2); cx.restore(); }
}
function v18RollTrail(o) { const sh = o.s.sh; if (!sh) return; const ph = v18RollPhase(sh); if (ph == null) return; const G = GEO[o.s.mk] || GEO[0], a = o.a, w = G.hr * 0.95, c = cos(ph);
  for (const sd of [-1, 1]) { const px = o.x - sin(a) * w * c * sd, py = o.y + cos(a) * w * c * sd; sparks(px, py, 1, sd * sin(ph) > 0 ? '#e8f8ff' : '#7fb8ff', 30, 0.45, 2.2); } }
// Bulwark Shield: a bright hard-light arc in front of the cockpit
function v18Bulwark(o, T) { const sh = o.s.sh; if (!sh || !sh.bw) return; const G = GEO[o.s.mk] || GEO[0], R = G.hr + D.V18.BULW.r, A = D.V18.BULW.arc, x = o.x, y = o.y, a = o.a, f = min(1, sh.bw / 0.6);
  cx.save(); cx.globalCompositeOperation = 'lighter'; const g = cx.createRadialGradient(x, y, R * 0.55, x, y, R + 14); g.addColorStop(0, 'rgba(255,230,140,0)'); g.addColorStop(0.75, `rgba(255,215,110,${0.18 * f})`); g.addColorStop(1, `rgba(255,250,210,${0.55 * f})`);
  cx.fillStyle = g; cx.beginPath(); cx.moveTo(x, y); cx.arc(x, y, R + 14, a - A, a + A); cx.closePath(); cx.fill();
  cx.strokeStyle = `rgba(255,240,170,${0.9 * f})`; cx.lineWidth = 4; cx.beginPath(); cx.arc(x, y, R, a - A, a + A); cx.stroke();
  cx.lineWidth = 1.5; for (let k = 0; k < 7; k++) { const aa = a - A + (k + 0.5) / 7 * 2 * A, pr = 0.5 + 0.5 * sin(T * 8 + k); cx.strokeStyle = `rgba(255,255,230,${0.35 * pr * f})`; cx.beginPath(); cx.arc(x, y, R - 6, aa - 0.06, aa + 0.06); cx.stroke(); }
  cx.restore(); v18Label(x + cos(a) * (R + 30), y + sin(a) * (R + 30), `BULWARK ${sh.bw.toFixed(1)}s`, '#ffe9a0'); }
function v18CubeEvent(k, e) {
  if (k === 'bulw') { if (e[1]) { toast('🛡 BULWARK SHIELD UP · nothing gets through the front for 5s', '#ffe08a'); if (gate('bulw', 300)) { tone(520, 0.25, 'triangle', 0.07, 1040); tone(780, 0.3, 'sine', 0.05, 1560, null, 0.08); } } return 1; }
  if (k === 'bwb') { ring(e[1], e[2], 4, 26, 0.22, '#ffe9a0', 2); sparks(e[1], e[2], 6, '#fff2c0', 200, 0.3, 1.8); if (gate('bwb', 70)) tone(1800, 0.05, 'triangle', 0.04, 2600, e[1]); return 1; }
  if (k === 'wpull') { callout('worm'); return 1; }
  if (k === 'cdf') { const x = e[1], y = e[2]; ring(x, y, 8, 46, 0.3, '#5ffff0', 2); sparks(x, y, 10, '#8ffff4', 260, 0.35, 1.8); const a = random() * TAU; P({ k: 2, x, y, life: 0.2, max: 0.2, r: 34, c: '#40e8d8' });
    CUBE_DEB.length < 40 && CUBE_DEB.push({ x, y, vx: cos(a) * 420, vy: sin(a) * 420, a, sp: 18, t: 0.45, s: 5 }); if (gate('cdf', 90)) tone(2900, 0.06, 'triangle', 0.05, 1800, x); callout('cube'); return 1; }
  if (k === 'cblk') { const a = random() * TAU; if (CUBE_DEB.length < 40) CUBE_DEB.push({ x: e[2], y: e[3], vx: cos(a) * rnd18(60, 160), vy: sin(a) * rnd18(60, 160), a, sp: rnd18(-4, 4), t: 2.2, s: 22 }); sparks(e[2], e[3], 14, '#5ffff0', 200, 0.5, 2); ring(e[2], e[3], 6, 60, 0.35, '#2ee8d0', 3); if (gate('cblk', 120)) noise(0.2, 0.12, 1600, 300, 'bandpass', e[2]); return 1; }
  if (k === 'cube') { callout('cube'); return 1; }
  return 0;
}
function v13Event(e, s) {
  const k = e[0];
  if (k === 'rfl') { if (e[3] === 9) { if (gate('rfl9', 60)) { ring(e[1], e[2], 10, 46, 0.25, '#e8f6ff', 2); } } else { ring(e[1], e[2], 4, 30, 0.22, '#ffffff', 2); sparks(e[1], e[2], 6, '#dff4ff', 220, 0.3, 1.6); if (gate('rfl', 70)) tone(2400, 0.08, 'sine', 0.05, 3600, e[1]); } return 1; }
  if (k === 'mboom') { const [, x, y, rad, sz] = e; explosion(x, y, 3, rad * 0.5); ring(x, y, 20, rad, 0.7, '#ffcf70', 8 + sz * 3); ring(x, y, 10, rad * 1.25, 1.0, '#ff6a20', 4); P({ k: 2, x, y, life: 0.5, max: 0.5, r: rad * 0.9, c: '#ffd890' }); sparks(x, y, min(160, 20 + rad / 3), '#ffb04a', 260 + rad, 0.9, 3); shake = max(shake, min(60, 6 + rad / 12)); if (rad > 400) { flash = 0.5; flashC = '#ffcf90'; } noise(0.9 + rad / 600, 0.2, 600, 60, 'lowpass', x); return 1; }
  if (k === 'pot') { ring(e[2], e[3], 20, 120, 0.5, '#ffcf70', 4); feedAdd('🥔 A space potato uncloaked from the asteroids!', 'w'); if (gate('pot', 400)) tone(120, 0.5, 'sawtooth', 0.08, 60, e[2]); return 1; }
  if (k === 'latch') { if (e[2] === 0) { feedAdd('🥔 Space potato latched onto our hull — shoot it off!', 'w'); toast('🥔 SPACE POTATO IS EATING THE HULL', '#fc6'); } return 1; }
  if (k === 'unlatch') { feedAdd('🥔 Potato shot off', 'i'); return 1; }
  if (k === 'bite') { sparks(e[1], e[2], 14, '#ff9a5a', 220, 0.5, 2.4); P({ k: 2, x: e[1], y: e[2], life: 0.25, max: 0.25, r: 40, c: '#ff8040' }); if (gate('bite', 120)) noise(0.25, 0.14, 900, 200, 'bandpass', e[1]); if (e[3] === 0) { shake = max(shake, 10); feedAdd('🦷 Something bit a chunk out of the ship!', 'w'); } return 1; }
  if (k === 'grab') { if (e[2] === 0) toast('👅 TONGUE GRAPPLE! Shoot the creature to break free', '#ff7fb0'); if (gate('grab', 200)) tone(200, 0.3, 'sine', 0.08, 90); return 1; }
  if (k === 'tongue') { if (gate('tng', 150)) tone(500, 0.18, 'sawtooth', 0.04, 180); return 1; }
  if (k === 'tcut') { feedAdd('Tongue severed', 'i'); return 1; }
  if (k === 'hyper') { hyperFx.push({ x: e[1], y: e[2], a: random() * PI, t: 1.6, c: e[5] }); ring(e[1], e[2], 30, 500, 1.0, e[5], 6); flash = 0.3; flashC = e[5]; shake = max(shake, 14); banner('HYPERSPACE INVASION<br><span style="font-size:.45em">The Space ' + esc9(e[4]) + ' are attacking everyone · new mission unlocked: Exterminate the Space ' + esc9(e[4]) + '</span>', 3.5); feedAdd('🌀 The Space ' + esc9(e[4]) + ' invade out of hyperspace!', 'w'); tone(80, 1.4, 'sawtooth', 0.12, 600); return 1; }
  if (k === 'hspawn') { ring(e[1], e[2], 6, 50, 0.3, '#ff7fb0', 3); return 1; }
  if (k === 'hivek') { feedAdd('Hive destroyed!', 'i'); return 1; }
  if (k === 'exterm') { banner('RACE EXTERMINATED<br><span style="font-size:.45em">The Space ' + esc9(e[1]) + ' will never invade again</span>', 3.5); return 1; }
  if (k === 'worm') { feedAdd('◎ A WORMHOLE has torn open! Fly in for a 3× harder level and 4× reward', 'w'); toast('◎ WORMHOLE OPENED', '#d8b0ff'); tone(60, 2, 'sine', 0.12, 30); return 1; }
  if (k === 'wormx') { feedAdd('Wormhole collapsed', 'i'); return 1; }
  if (k === 'wsuck') { sparks(e[1], e[2], 10, '#c8a0ff', 160, 0.5, 2); return 1; }
  if (k === 'wormin') { flash = 1; flashC = '#b080ff'; shake = 30; banner('SUCKED INTO THE WORMHOLE<br><span style="font-size:.45em">3× harder · 3× the enemies · 4× the reward. Good luck.</span>', 3.5); noise(1.5, 0.25, 200, 2000, 'bandpass'); return 1; }
  if (k === 'ionw') { VX.ionV = vxPick('ion_wave'); ionFlash = 0.7; feedAdd('⚡ Ionic wave incoming!', 'w'); noise(1.2, 0.12, 2500, 400, 'bandpass'); return 1; }
  if (k === 'ionhit') { ionFlash = 1; flash = 0.25; flashC = '#ff2030'; toast('⚡ IONIC WAVE: SHIELDS DOWN', '#ff6070'); tone(60, 0.6, 'square', 0.1, 30); return 1; }
  if (k === 'flare0') { VX.flV = vxPick('solar_flare'); sunFlash = 0.6; feedAdd('☀ SOLAR FLARE erupting from the sun!', 'w'); tone(110, 1.5, 'sawtooth', 0.08, 220); return 1; }
  if (k === 'ignite') { sunFlash = 1; toast('🔥 Solar flare: the hull is on fire!', '#ffb060'); return 1; }
  if (k === 'ext') { sparks(e[1], e[2], 30, '#cfefff', 200, 0.6, 2); feedAdd('🧯 Fires extinguished', 'i'); noise(0.6, 0.1, 4000, 1500, 'highpass'); return 1; }
  if (k === 'extno') { if (me.role === REPAIR) toast('Not enough engineer power to put out the fire (' + V13.EXT_COST + ' needed)', '#f99'); return 1; }
  if (k === 'swk') { swDead.d[e[1]] = 1; explosion(e[2], e[3], 1, 10); return 1; }
  if (k === 'fleetno') { toast('Fleet Assault needs EVERY crew member to agree. Launching another mission.', '#f99'); return 1; }
  if (k === 'mega') { banner('COLOSSUS INBOUND<br><span style="font-size:.45em">A mega ship bigger than your screen. Destroy EVERY port to bring it down</span>', 3.5); return 1; }
  if (k === 'v13m') return 1;
  return 0;
}
function v13Card(o) {
  let t = ''; if (o.ion) t += '<br><span class="small" style="color:#ff6a7a">⚡ Ionic storm: waves knock out shields · reward +50%</span>';
  if (o.sun) t += '<br><span class="small" style="color:#ffd060">☀ Sun mission: solar flares set ships on fire · reward +75%</span>';
  if (o.type === 'exterm') t += `<br><span class="small" style="color:${o.rcol}">🌀 Hive invasion: destroy every hive to wipe out the Space ${esc9(o.rname)}</span>`;
  if (o.type === 'fleet') t += '<br><b style="color:#f44">☠ SUICIDE MISSION · every crew member must agree</b>';
  if (o.type === 'cannonbase') t += '<br><b style="color:#ff8a6a">☠ Secret base: destroy the superweapon prototype before it is armed</b>';
  if (o.type === 'cannon') t += '<br><b style="color:#f66">☠ ALL FORCES: the superweapon is armed and destroying worlds</b>';
  if (o.type === 'finale2') t += "<br><b style=\"color:#d8a0ff\">♛ Empress Vyx'tal of the Sylith</b>";
  if (o.type === 'jump') t += '<br><b style="color:#c8a0ff">🌀 To another galaxy: everything is harder. One-way trip</b>';
  if (o.allied) t += `<br><b style="color:#8fffd0">⚔ ${o.allied} allied fleets fly with you</b>`;
  if (o.rmul && o.rmul > 1) t += `<br><span class="small" style="color:#9f9">Reward ×${o.rmul} bonus</span>`;
  return t;
}
function v13Suicide(id) {
  let d = $('suicide'); if (!d) { d = document.createElement('div'); d.id = 'suicide'; d.className = 'ov'; d.style.cssText = 'z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(40,0,0,.78)'; document.body.appendChild(d); }
  d.classList.remove('hide'); d.style.display = 'flex';
  d.innerHTML = `<div style="max-width:560px;border:3px solid #f33;background:#1a0406;padding:22px;font-family:monospace;color:#fdd;text-align:center;box-shadow:0 0 40px #f00"><h2 style="color:#f44;margin:0 0 10px">☠ WARNING: SUICIDE MISSION ☠</h2><p>FLEET ASSAULT: a homebase wider than your screen, several motherships and <b>thousands</b> of enemy ships of every size.</p><p>Only a <b>fully upgraded ship with every class maxed out</b> can even partially survive. Anything less <b>will be destroyed with the entire crew</b>.</p><p class="small">Every crew member must accept for it to launch.</p><button id="sui-yes" style="background:#a00;color:#fff;font-weight:bold;padding:8px 18px;margin:6px">I UNDERSTAND · ACCEPT</button><button id="sui-no" style="padding:8px 18px;margin:6px">Back out</button></div>`;
  $('sui-yes').onclick = () => { send({ t: 'vote', id }); d.style.display = 'none'; SFX.ui && SFX.ui(); };
  $('sui-no').onclick = () => { d.style.display = 'none'; };
}
const swClk = { v: -1, at: 0 };
function swTime(v) { if (v !== swClk.v) { swClk.v = v; swClk.at = performance.now(); } return v + (performance.now() - swClk.at) / 1000; }
ESPR.megaship = (g, R) => { const A = 900, B = 360;
  const gr = g.createLinearGradient(0, -B, 0, B); gr.addColorStop(0, '#9aa2ad'); gr.addColorStop(0.5, '#d4d8de'); gr.addColorStop(1, '#4a5058'); g.fillStyle = gr;
  g.beginPath(); g.moveTo(A + 20, 0); g.bezierCurveTo(A * 0.7, -B * 1.05, -A * 0.6, -B * 1.08, -A, -B * 0.55); g.lineTo(-A - 10, B * 0.55); g.bezierCurveTo(-A * 0.6, B * 1.08, A * 0.7, B * 1.05, A + 20, 0); g.fill(); g.strokeStyle = '#2a2e34'; g.lineWidth = 4; g.stroke();
  g.save(); g.clip(); panelLines(g, R, 420, -A, A, -B, B); greeble(g, R, 1600, -A, A, -B, B);
  g.fillStyle = 'rgba(30,34,40,.75)'; g.fillRect(-A * 0.85, -30, A * 1.7, 60); for (let i = -6; i <= 6; i++) { g.fillStyle = '#3a414b'; g.fillRect(i * 120 - 40, -B * 0.6, 80, B * 1.2); g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeRect(i * 120 - 40, -B * 0.6, 80, B * 1.2); }
  lightsAlong(g, R, 260, () => [-A + R() * 2 * A, -B + R() * 2 * B]); g.restore();
  g.fillStyle = '#7fe0ff'; for (let i = 0; i < 8; i++) g.fillRect(A * 0.6 + i * 18, -6, 10, 12);
  for (const y of [-220, -110, 0, 110, 220]) { g.fillStyle = '#7f7'; g.fillRect(-A - 14, y - 12, 8, 24); } };
ESPR.homebase = (g, R) => { const r = 560; const gr = g.createRadialGradient(-160, -160, 40, 0, 0, r); gr.addColorStop(0, '#cdd2d8'); gr.addColorStop(0.7, '#5e646c'); gr.addColorStop(1, '#262a30'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); panelLines(g, R, 300, -r, r, -r, r); greeble(g, R, 1400, -r, r, -r, r); for (const rr of [460, 360, 240, 140]) { g.strokeStyle = 'rgba(20,24,30,.6)'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.stroke(); } lightsAlong(g, R, 220, () => { const a = R() * TAU, d = R() * r; return [cos(a) * d, sin(a) * d]; }); g.restore();
  const cg = g.createRadialGradient(0, 0, 10, 0, 0, 120); cg.addColorStop(0, '#9fffd0'); cg.addColorStop(0.4, '#2a7a5a'); cg.addColorStop(1, '#1a1e24'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 110, 0, TAU); g.fill(); g.strokeStyle = '#4dffb0'; g.lineWidth = 3; g.stroke(); };
ESIZE.megaship = [1900, 800]; ESIZE.homebase = [1180, 1180];

// ---------- v14 variety engine: sound variants ----------
const VY = window.VARIETY, VPICK = VY.makePicker();
const AV = { cur: null, voices: 0, cache: {}, last: {}, seen: {}, drive: {} };
function avVarOf(key, v) { const ck = key + '#' + v; return AV.cache[ck] || (AV.cache[ck] = VY.sfxVariant(key, v)); }
function avGet() {
  let c = AV.cur; const now = performance.now();
  if (!c) { c = AV.misc; if (!c || now - c.at > 70) c = AV.misc = { key: 'misc', v: null, at: now }; }
  if (c.v === null) { c.v = VPICK('a:' + c.key); c.p = avVarOf(c.key, c.v); AV.last[c.key] = c.v; (AV.seen[c.key] || (AV.seen[c.key] = new Set())).add(c.v); }
  return c.p;
}
function avWith(key, fn) { const prev = AV.cur; AV.cur = { key, v: null }; try { return fn(); } finally { AV.cur = prev; } }
const avMax = () => QUAL.low ? 40 : 64;
function avTrack(n) { AV.voices++; n.onended = () => { AV.voices--; }; }
function driveCurve(k) { if (AV.drive[k]) return AV.drive[k]; const n = 256, cu = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cu[i] = Math.tanh(x * k) / Math.tanh(k); } return AV.drive[k] = cu; }
function avOsc(c, type, f, f2, d, vol, t, dest, vib) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(max(20, f), t);
  if (f2) o.frequency.exponentialRampToValueAtTime(max(20, f2), t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.035; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + d + 0.02); }
  o.connect(g); g.connect(dest); avTrack(o); o.start(t); o.stop(t + d + 0.02);
}
function avNoise(c, d, vol, f, f2, type, dest, t, q, rate) {
  const s = c.createBufferSource(); s.buffer = A.noise; s.playbackRate.value = rate || (0.7 + random() * 0.6);
  const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q || 1; fl.frequency.setValueAtTime(max(30, f), t); fl.frequency.exponentialRampToValueAtTime(max(30, f2), t + d);
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  s.connect(fl); fl.connect(g); g.connect(dest); avTrack(s); s.start(t, random() * 0.5); s.stop(t + d + 0.05);
}
function avChain(c, p, F, D_, t, x) {   // per-variant filter / drive insert in front of the panner
  let dest = x == null ? A.sfx : panNode(x);
  if (p.lp || p.hp || p.bp) { const fl = c.createBiquadFilter(); fl.type = p.bp ? 'bandpass' : p.lp ? 'lowpass' : 'highpass'; fl.Q.value = p.q;
    if (p.bp) { fl.frequency.setValueAtTime(max(60, F * 0.7), t); fl.frequency.exponentialRampToValueAtTime(max(80, F * 2.6), t + D_); } else fl.frequency.value = p.lp || p.hp; fl.connect(dest); dest = fl; }
  if (p.drive) { const ws = c.createWaveShaper(); ws.curve = driveCurve(p.drive); const g = c.createGain(); g.gain.value = 0.55; ws.connect(g); g.connect(dest); dest = ws; }
  return dest;
}
// tone()/noise(): every call goes through the variant picked for the current sound key (12 structural variants per key)
function tone(f, d, type = 'square', vol = 0.1, f2 = null, x = null, delay = 0) {
  if (!A.ctx || A.muted || AV.voices > avMax() + 16) return; const c = A.ctx, t = c.currentTime + delay, p = avGet(); if (AV.dry) return;
  let F = f * p.pm, F2 = f2 ? f2 * p.pm : null; if (p.rev && F2) { const z = F; F = F2; F2 = z; }
  const D_ = d * p.dm, ty = (p.wave && p.wave[type]) || type, spare = AV.voices < avMax();
  const layers = spare ? (p.det ? 1 : 0) + (p.sub ? 1 : 0) + (p.oct ? 1 : 0) : 0, vv = vol / Math.sqrt(1 + 0.5 * layers), dest = avChain(c, p, F, D_, t, x);
  avOsc(c, ty, F, F2, D_, vv, t, dest, p.vib);
  if (!spare) return;
  if (p.det) { const m = Math.pow(2, p.det / 1200); avOsc(c, ty, F * m, F2 && F2 * m, D_, vv * 0.6, t, dest); }
  if (p.sub) avOsc(c, 'sine', F / 2, F2 && F2 / 2, D_ * 1.1, vv * 0.7, t, dest);
  if (p.oct) avOsc(c, 'sine', F * 2, F2 && F2 * 2, D_ * 0.8, vv * 0.35, t, dest);
  if (p.click) avNoise(c, 0.025, vv * 0.8, 6000, 2500, 'highpass', dest, t);
  if (p.breath) avNoise(c, D_ * 0.6, vv * 0.22, 7000, 3500, 'highpass', dest, t);
}
function noise(d, vol = 0.2, f = 1200, f2 = 100, type = 'lowpass', x = null, delay = 0) {
  if (!A.ctx || A.muted || AV.voices > avMax() + 16) return; const c = A.ctx, t = c.currentTime + delay, p = avGet(); if (AV.dry) return;
  let F = f * p.nf * p.pm, F2 = f2 * p.nf * p.pm; if (p.rev) { const z = F; F = F2; F2 = z; }
  const D_ = d * p.dm, ty = p.bp ? 'bandpass' : (p.v % 4 === 1 ? p.nt : type), dest = avChain(c, Object.assign({}, p, { bp: false }), F, D_, t, x);
  avNoise(c, D_, vol, F, F2, ty, dest, t, p.bp ? p.q : p.q * 0.8, (0.55 + random() * 0.3) * (p.pm > 1.2 ? 1.6 : p.pm < 0.85 ? 0.6 : 1));
  if (AV.voices >= avMax()) return;
  if (p.sub) avOsc(c, 'sine', 70 * p.pm, 35, min(0.6, D_), vol * 0.6, t, dest);
  if (p.oct || p.breath) avOsc(c, 'triangle', max(200, F * 0.5), F2 * 0.5, min(0.25, D_), vol * 0.18, t, dest);
  if (p.click) avOsc(c, 'square', 2400 * p.pm, 600, 0.03, vol * 0.25, t, dest);
}
const SFX_KEYOF = { laser: (k) => 'laser:' + (k === 3 ? 1.5 : [1, 2, 4, 5, 7].includes(k) ? k : 1), elaser: (t, x, ion) => ion ? 'elaser:ion' : 'elaser:' + (t === 1 ? 1 : 0), boom: (sz) => 'boom:' + clamp(sz | 0, 0, 4) };
function v14WrapSfx() { for (const k of Object.keys(SFX)) { const f = SFX[k]; if (typeof f !== 'function' || f.__v14) continue; const kf = SFX_KEYOF[k]; const w = function (...a) { return avWith(kf ? kf(...a) : k, () => f.apply(this, a)); }; w.__v14 = 1; SFX[k] = w; } }
// ---------- v14 variety engine: animation variants ----------
const VX = { cur: null, ent: new Map(), cache: {}, last: {}, seen: {}, col: new Map(), stack: [] };
function vxVarOf(key, v) { const ck = key + '#' + v; return VX.cache[ck] || (VX.cache[ck] = Object.assign({ key }, VY.vfxVariant(key, v))); }
function vxPick(key) { const v = VPICK('v:' + key); VX.last[key] = v; (VX.seen[key] || (VX.seen[key] = new Set())).add(v); return vxVarOf(key, v); }
function vxBegin(key) { VX.stack.push(VX.cur); VX.cur = key ? vxPick(key) : null; }
function vxEnd() { VX.cur = VX.stack.pop() || null; }
function vxEnt(key, id) { const k = key + ':' + id; let o = VX.ent.get(k); if (!o) { if (VX.ent.size > 3000) VX.ent.clear(); o = vxPick(key); VX.ent.set(k, o); } return o; }
// colour remap through the variant palette (cached per colour+palette; palette 0 = stock colours)
function hexRgb(c) { if (c[0] === '#') { if (c.length === 4) return [parseInt(c[1] + c[1], 16), parseInt(c[2] + c[2], 16), parseInt(c[3] + c[3], 16), 1]; return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 1]; }
  const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const q = m[1].split(',').map(Number); return [q[0], q[1], q[2], q.length > 3 ? q[3] : 1]; }
function vcol(c, pal) {
  if (VX.lock && typeof c === 'string') return vcolLock(c, pal);   // v15 colour families
  if (!pal || typeof c !== 'string') return c; const k = c + '|' + pal; let r = VX.col.get(k); if (r) return r;
  const rgb = hexRgb(c); if (!rgb) { VX.col.set(k, c); return c; } const P_ = VY.PALETTES[pal];
  let [R, G, B, Al] = rgb; R /= 255; G /= 255; B /= 255; const mx = max(R, G, B), mn = min(R, G, B); let hh = 0, ss = 0, ll = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; ss = ll > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; hh *= 60; }
  hh = (hh + P_.hs + 360) % 360; ss = clamp(ss * P_.sm, 0, 1); ll = clamp(ll + P_.la, 0.05, 0.97);
  const q2 = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss, p2 = 2 * ll - q2, hu = hh / 360, h2r = t => { t = (t + 1) % 1; return t < 1 / 6 ? p2 + (q2 - p2) * 6 * t : t < 0.5 ? q2 : t < 2 / 3 ? p2 + (q2 - p2) * (2 / 3 - t) * 6 : p2; };
  const rr = round(h2r(hu + 1 / 3) * 255), gg = round(h2r(hu) * 255), bb = round(h2r(hu - 1 / 3) * 255);   // hex out (glow() appends hex alpha)
  r = Al < 1 || c[0] !== '#' ? `rgba(${rr},${gg},${bb},${Al})` : '#' + ((1 << 24) | (rr << 16) | (gg << 8) | bb).toString(16).slice(1);
  if (VX.col.size > 6000) VX.col.clear(); VX.col.set(k, r); return r;
}
// spark direction patterns (12): returns an angle and speed factor for spark i of n
function vxDir(pat, i, n, axis) {
  switch (pat) {
    case 1: return [i / n * TAU, 1];                                    // shell: even spacing, equal speed
    case 2: return [axis + (random() - 0.5) * 1.1, 0.6 + random() * 0.8]; // cone
    case 3: return [i / n * TAU * 2 + axis, 0.4 + i / n];                // spiral
    case 4: return [axis + floor(random() * 4) * PI / 2 + (random() - .5) * 0.18, 0.4 + random()]; // cross
    case 5: return [axis + floor(random() * 6) * PI / 3 + (random() - .5) * 0.12, 0.5 + random()]; // star
    case 6: return [random() * TAU, i % 2 ? 1.3 : 0.45];                 // double band
    case 7: return [axis + (random() - 0.5) * 2.2, 0.9 + random() * 0.6]; // fountain (wide cone)
    case 8: return [random() * TAU, 0.95 + random() * 0.1];              // halo (thin ring)
    case 9: return [axis + floor(random() * 3) * TAU / 3 + (random() - .5) * 0.5, 0.3 + random()]; // clumps
    case 10: return [random() * TAU, 1.6 + random() * 0.4];              // burst and hang
    case 11: return [random() * TAU, 0.15 + random() * 0.3];             // drift
    default: return [random() * TAU, 0.3 + random()];                   // scatter (stock)
  }
}
// cheap decorative overlay, 12 styles: used by the continuous effects (shields, wormhole, tears, fire, ion, flares, bites, potato, exhaust...)
function vxAccent(vo, x, y, r, T, col, alpha = 0.55) {
  if (!vo || QUAL.low && vo.acc % 2) return; const c = vcol(col || '#ffffff', vo.pal), sp = vo.spin * (0.6 + vo.speed);
  cx.save(); cx.globalAlpha = alpha; cx.strokeStyle = c; cx.fillStyle = c; cx.lineWidth = max(1, 1.6 * vo.width); cx.translate(x, y);
  switch (vo.acc) {
    case 0: for (let i = 0; i < 6; i++) { const a = T * sp + i * TAU / 6; cx.fillRect(cos(a) * r - 2, sin(a) * r - 2, 4, 4); } break;
    case 1: cx.setLineDash([r * 0.18, r * 0.12]); cx.lineDashOffset = T * 40 * sp; cx.beginPath(); cx.arc(0, 0, r, 0, TAU); cx.stroke(); cx.setLineDash([]); break;
    case 2: for (let i = 0; i < 3; i++) { const a = T * sp + i * TAU / 3; cx.beginPath(); cx.arc(0, 0, r * 0.85, a, a + 1.1); cx.stroke(); } break;
    case 3: for (let i = 0; i < 4; i++) { const a = T * sp * 0.5 + i * PI / 2, px = cos(a) * r, py = sin(a) * r; cx.beginPath(); cx.moveTo(px + cos(a + 2.5) * 8, py + sin(a + 2.5) * 8); cx.lineTo(px, py); cx.lineTo(px + cos(a - 2.5) * 8, py + sin(a - 2.5) * 8); cx.stroke(); } break;
    case 4: cx.rotate(T * sp * 0.3); cx.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * PI / 3; i ? cx.lineTo(cos(a) * r, sin(a) * r) : cx.moveTo(cos(a) * r, sin(a) * r); } cx.stroke(); break;
    case 5: for (let k = 0; k < 2; k++) { let a = random() * TAU, px = cos(a) * r * 0.3, py = sin(a) * r * 0.3; cx.beginPath(); cx.moveTo(px, py); for (let j = 0; j < 4; j++) { px += cos(a) * r * 0.22 + (random() - .5) * r * 0.25; py += sin(a) * r * 0.22 + (random() - .5) * r * 0.25; cx.lineTo(px, py); } cx.stroke(); } break;
    case 6: for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + T * sp * 0.2; cx.beginPath(); cx.arc(cos(a) * r, sin(a) * r, 1.8 + (i % 3), 0, TAU); cx.fill(); } break;
    case 7: for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + T * sp * 0.4; cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(cos(a - 0.4) * r * 1.1, sin(a - 0.4) * r * 1.1, cos(a) * r, sin(a) * r); cx.quadraticCurveTo(cos(a + 0.4) * r * 1.1, sin(a + 0.4) * r * 1.1, 0, 0); cx.stroke(); } break;
    case 8: { const pl = 0.75 + 0.25 * sin(T * 6 * vo.speed); for (let i = 0; i < 8; i++) { const a = i * PI / 4; cx.beginPath(); cx.moveTo(cos(a) * r * 0.7, sin(a) * r * 0.7); cx.lineTo(cos(a) * r * (0.7 + 0.35 * pl), sin(a) * r * (0.7 + 0.35 * pl)); cx.stroke(); } } break;
    case 9: for (let i = 0; i < 2; i++) { const ph = (T * 0.8 * vo.speed + i * 0.5) % 1; cx.globalAlpha = alpha * (1 - ph); cx.beginPath(); cx.arc(0, 0, r * (0.6 + ph * 0.6), 0, TAU); cx.stroke(); } break;
    case 10: cx.rotate(T * sp * 0.6); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; cx.beginPath(); cx.moveTo(cos(a) * r, sin(a) * r); cx.lineTo(cos(a + 0.35) * r * 0.8, sin(a + 0.35) * r * 0.8); cx.lineTo(cos(a - 0.35) * r * 0.8, sin(a - 0.35) * r * 0.8); cx.closePath(); cx.stroke(); } break;
    default: for (let i = 0; i < 2; i++) { if (sin(T * 9 * vo.speed + i * 2.1) < 0.2) continue; const a = i * 2.3 + vo.v, px = cos(a) * r * 0.8, py = sin(a) * r * 0.8; cx.fillRect(px - 7, py - 0.8, 14, 1.6); cx.fillRect(px - 0.8, py - 7, 1.6, 14); }
  }
  cx.restore();
}
// UI transition variants: 12 keyframe animations for toasts, banners and panels
(function () { const st = document.createElement('style'); const frames = [
  'opacity:0;transform:translateX(30px)', 'opacity:0;transform:translateY(-18px)', 'opacity:0;transform:scale(.6)', 'opacity:0;transform:scale(1.4)', 'opacity:0;transform:rotate(-6deg) translateX(20px)', 'opacity:0;filter:blur(6px)',
  'opacity:0;transform:skewX(-20deg)', 'opacity:0;transform:translateY(22px)', 'opacity:0;letter-spacing:.5em', 'opacity:0;transform:scaleY(.1)', 'opacity:0;transform:scaleX(.1)', 'opacity:0;transform:perspective(400px) rotateX(70deg)'];
  st.textContent = frames.map((f, i) => `@keyframes v14in${i}{from{${f}}to{opacity:1}} .v14in${i}{animation:v14in${i} ${(0.22 + (i % 4) * 0.08).toFixed(2)}s ${['ease-out', 'cubic-bezier(.2,1.6,.4,1)', 'ease-in-out', 'steps(4)'][i % 4]} backwards}`).join('\n');
  document.head.appendChild(st); })();
function vxUi(el, key) { if (!el) return; const v = vxPick(key).v; for (let i = 0; i < 12; i++) el.classList.remove('v14in' + i); void el.offsetWidth; el.classList.add('v14in' + v); }
// ---------- v14 music: 12 new procedural tracks + per-mission themes, shuffled with crossfades ----------
const MP = { players: [], bag: [], hist: [], cur: null, mode: null, nextIsTheme: 0, force: 0, XF: 3 };
function mpBus(c) { const g = c.createGain(), raw = c.createGain(); g.gain.value = 0; raw.gain.value = 0; g.connect(A.musF); raw.connect(A.mus); return { g, raw }; }
function mpNextTrackId() {   // shuffle bag: every track once before any repeats, never the same one back to back
  if (!MP.bag.length) { const ids = VY.TRACKS.map(t => t.id); for (let i = ids.length - 1; i > 0; i--) { const j = floor(random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } if (ids[ids.length - 1] === MP.hist[MP.hist.length - 1]) ids.unshift(ids.pop()); MP.bag = ids; }
  const id = MP.bag.pop(); MP.hist.push(id); if (MP.hist.length > 40) MP.hist.shift(); return id;
}
function mpStart(kind, id) {   // crossfade the current player out and a new one in
  const c = A.ctx; if (!c) return; const now = c.currentTime;
  for (const p of MP.players) if (!p.out) { p.out = now + MP.XF; for (const g of [p.bus.g, p.bus.raw]) { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0.0001, now + MP.XF); } }
  const bus = mpBus(c); for (const g of [bus.g, bus.raw]) { g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(1, now + MP.XF); }
  const tr = kind === 'track' ? VY.TRACKS.find(t => t.id === id) : null;
  const p = { kind, id, tr, step: 0, next: now + 0.05, bus, out: 0, len: tr ? VY.trackSteps(tr) : 16 * 48 };
  MP.players.push(p); MP.cur = p; return p;
}
function mpBpm(p, lv) { if (p.kind === 'theme') return MUS.bpm; const b = p.tr.bpm; return MP.mode === 'mission' ? b * (1 + min(0.14, (lv || 0) * 0.012)) : b; }
function mpEnv(c, t, a, d, vol, g) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + a + d); }
function mOsc(c, type, f, t, a, d, vol, dest, f2) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(max(20, f2), t + a + d); mpEnv(c, t, a, d, vol, g); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + d + 0.05); return o; }
function mNoise(c, nb, t, d, vol, type, f, dest, q) { const s = c.createBufferSource(); s.buffer = nb; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.8; const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, random() * 0.5); s.stop(t + d + 0.05); }
// one 16th-note step of a v14 track (also used by the offline WAV renderer)
function trackStep(c, nb, tr, st, t0, sp, dest, raw) {
  const BAR = tr.bar || 16, s = st % VY.trackSteps(tr), barI = floor(s / BAR), sec = tr.form[floor(barI / VY.SECTION_BARS)] || 'A', pos = s % BAR, sc = tr.scale;
  const N = deg => tr.root + sc[((deg % sc.length) + sc.length) % sc.length] + 12 * floor(deg / sc.length);
  const cd = tr.prog[barI % tr.prog.length], cr = N(cd), t = t0 + (pos % 2 ? sp * (tr.swing || 0) : 0), fade = sec === 'o' ? max(0.15, 1 - (barI % VY.SECTION_BARS) / VY.SECTION_BARS) : 1;
  const D_ = tr.drums, hit = (pat, i) => pat && pat[i % pat.length] === 'x' || pat && pat[i % pat.length] === 'o';
  if (sec !== 'i') {
    if (sec !== 'b' && hit(D_.k, pos)) mOsc(c, 'sine', 160, t, 0.003, 0.22, 0.6 * fade, raw, 42);
    if (sec !== 'b' && hit(D_.s, pos)) { mNoise(c, nb, t, 0.16, 0.22 * fade, 'bandpass', 1900, raw, 0.7); mOsc(c, 'triangle', 210, t, 0.002, 0.09, 0.12 * fade, raw, 130); }
    if (D_.c && sec !== 'b' && hit(D_.c, pos)) for (let k = 0; k < 3; k++) mNoise(c, nb, t + k * 0.012, 0.06, 0.12 * fade, 'bandpass', 1300, raw, 1.4);
    if (hit(D_.h, pos)) mNoise(c, nb, t, D_.h[pos % D_.h.length] === 'o' ? 0.14 : 0.04, (sec === 'b' ? 0.04 : 0.06) * fade, 'highpass', 7500, raw);
  } else if (pos % 4 === 0) mNoise(c, nb, t, 0.05, 0.025, 'highpass', 8000, raw);
  const bp = tr.bassPat[pos % tr.bassPat.length];
  if (bp !== null && bp !== undefined && sec !== 'b') {
    const f = mf(cr - 12 + bp);
    if (tr.wob) { const o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(); o.type = tr.bass; o.frequency.value = f; fl.type = 'lowpass'; fl.Q.value = 8; fl.frequency.setValueAtTime(200, t); fl.frequency.linearRampToValueAtTime(1600, t + sp * 0.8); fl.frequency.linearRampToValueAtTime(260, t + sp * 1.6); mpEnv(c, t, 0.005, sp * 1.6, 0.22 * fade, g); o.connect(fl); fl.connect(g); g.connect(dest); o.start(t); o.stop(t + sp * 1.7); }
    else mOsc(c, tr.bass, f, t, 0.005, sp * 1.6, (tr.bass === 'sine' ? 0.34 : 0.22) * fade, dest);
  }
  if (pos === 0) for (const dd of [0, 2, 4]) mOsc(c, tr.pad, mf(N(cd + dd)), t, min(0.6, BAR * sp * 0.3), BAR * sp * 0.85, (tr.pad === 'sine' ? 0.05 : 0.026) * fade, dest);
  if ((sec === 'A' || sec === 'B') && tr.mel) {
    let dg = tr.mel[pos % tr.mel.length];
    if (dg !== null && dg !== undefined) { if (sec === 'B') dg += (barI % 2 ? 2 : 0) + 7 * (barI % 4 === 3 ? 1 : 0); mOsc(c, tr.lead, mf(N(cd + dg) + 12), t, 0.008, sp * (tr.lead === 'sine' ? 2.2 : 1.4), (tr.lead === 'sine' ? 0.09 : tr.lead === 'triangle' ? 0.08 : 0.045) * fade, dest);
      if (sec === 'B' && tr.lead !== 'sine') mOsc(c, 'sine', mf(N(cd + dg + 2) + 12), t, 0.01, sp * 1.2, 0.03 * fade, dest); }
  }
  if (tr.arp && sec !== 'i' && pos % 2 === 0) { const ch = [0, 2, 4, 7]; mOsc(c, 'triangle', mf(N(cd + ch[(pos / 2 + barI) % 4]) + 12), t, 0.004, sp * 0.9, 0.028 * fade, dest); }
  if (tr.bells && (sec === 'b' || sec === 'i' || pos % 8 === 6) && random() < 0.35) mOsc(c, 'sine', mf(N(cd + 7 + floor(random() * 5)) + 12), t, 0.003, sp * 6, 0.035 * fade, dest);
}
function themeStep(c, th, st, t0, sp, dest, raw) {   // the v11 per-mission theme, unchanged musically
  const step = st % 32, bar = floor((st % 64) / 16), root = th.root, bassN = root + th.bass[bar % th.bass.length] + (step % 8 === 4 ? 12 : 0);
  if (step % 2 === 0) musOsc(c, 'sawtooth', mf(bassN - 12), t0, sp * 1.8, 0.28 + th.drive * 0.08, dest);
  const ar = th.arp, an = root + ar[(step * 3 + bar) % ar.length] + (step % 8 > 5 ? 12 : 0);
  musOsc(c, th.drive > 0.65 ? 'sawtooth' : 'square', mf(an), t0, sp * 0.85, 0.05 + th.drive * 0.03, dest);
  if (th.pulse && step % 4 === 0) musOsc(c, 'sine', 150 + th.drive * 20, t0, 0.16, 0.55 + th.drive * 0.2, raw, 40);
  if (step % 2 === 1 || step % 8 === 4) mNoise(c, A.noise, t0, step % 8 === 4 ? 0.14 : 0.04, (step % 8 === 4 ? 0.2 : 0.05) * (0.7 + th.drive * 0.4), 'highpass', step % 8 === 4 ? 1200 : 7000, raw);
  if (th.drive > 0.6 && step % 16 === 8) musOsc(c, 'triangle', mf(root + 19), t0, sp * 3, 0.04, dest, mf(root + 31));
}
function musicStart() {
  if (MUS.timer) return;
  MUS.timer = setInterval(() => {
    const c = A.ctx; if (!c) return;
    const s = lastSnap, name = pickTheme(s), mode = name === 'lobby' ? 'menu' : 'mission', lv = s && s.mi && s.mi.lv;
    if (name !== MUS.theme) setTheme(name, lv);
    if (mode !== MP.mode || MP.force) {   // title/lobby/map: shuffle the new tracks; missions open on their own theme, then rotate through tracks
      const was = MP.mode; MP.mode = mode; MP.force = 0;
      if (mode === 'menu') mpStart('track', mpNextTrackId()); else mpStart('theme', name);
      MP.nextIsTheme = 0; if (was === null && mode === 'menu') MP.title = MP.cur.id;
    } else if (MP.cur && MP.cur.step >= MP.cur.len) {
      if (mode === 'mission' && MP.nextIsTheme) { MP.nextIsTheme = 0; mpStart('theme', name); } else { MP.nextIsTheme = mode === 'mission' ? 1 : 0; mpStart('track', mpNextTrackId()); }
    }
    for (let i = MP.players.length - 1; i >= 0; i--) {
      const p = MP.players[i]; if (p.out && c.currentTime > p.out + 0.2) { try { p.bus.g.disconnect(); p.bus.raw.disconnect(); } catch (e) { } MP.players.splice(i, 1); continue; }
      const sp = 60 / mpBpm(p, lv) / 4, th = THEMES[p.kind === 'theme' ? p.id : 'lobby'] || THEMES.lobby;
      if (p.next < c.currentTime - 0.5) p.next = c.currentTime + 0.02;
      while (p.next < c.currentTime + 0.15) {
        if (A.music && !A.muted && !(MUS.duck > p.next)) { if (p.kind === 'theme') themeStep(c, th, p.step, p.next, sp, p.bus.g, p.bus.raw); else trackStep(c, A.noise, p.tr, p.step, p.next, sp, p.bus.g, p.bus.raw); }
        p.next += sp; p.step++;
      }
    }
  }, 30);
}
// stinger variants: transposition, contour and timbre differ per variant (12)
const STING_T = [0, 2, 3, 5, 7, -2, -3, -5, 4, -4, 1, 6], STING_W = ['triangle', 'square', 'sine', 'sawtooth'];
function musicStinger(kind) {
  audioInit(); const c = A.ctx; if (!c || A.muted) return;
  const v = VPICK('a:' + kind); AV.last[kind] = v; (AV.seen[kind] || (AV.seen[kind] = new Set())).add(v); if (AV.dry) return;
  const t0 = c.currentTime, dest = A.mus || A.master, tr = STING_T[v], w = STING_W[v % 4], gap = 0.8 + (v % 5) * 0.1;
  MUS.duck = t0 + (kind === 'win' ? 1.8 : 1.6);
  if (kind === 'win') {
    let notes = [60, 64, 67, 72, 76, 79, 84]; if (v % 3 === 1) notes = [60, 67, 64, 72, 67, 76, 84]; if (v % 3 === 2) notes = [60, 62, 64, 67, 69, 72, 79, 84];
    notes.forEach((n, i) => { musOsc(c, w, mf(n + tr), t0 + i * 0.09 * gap, 0.45, 0.16, dest); musOsc(c, STING_W[(v + 1) % 4], mf(n - 12 + tr), t0 + i * 0.09 * gap, 0.4, 0.05, dest); });
    musOsc(c, 'sine', 220 * Math.pow(2, tr / 12), t0, 1.2, 0.2, dest, 80);
  } else {
    let notes = [62, 58, 55, 50, 46, 43]; if (v % 3 === 1) notes = [62, 61, 58, 57, 50, 49]; if (v % 3 === 2) notes = [67, 63, 60, 55, 51, 48, 43];
    notes.forEach((n, i) => musOsc(c, v % 2 ? 'sawtooth' : 'square', mf(n + tr), t0 + i * 0.16 * gap, 0.5, 0.11, dest, mf(n - 5 + tr)));
    musOsc(c, 'sine', 90, t0, 1.4, 0.22, dest, 30);
    if (A.noise) mNoise(c, A.noise, t0, 1.2, 0.15, 'lowpass', 300 + v * 60, dest);
  }
}
// ---------- v14 hooks: self-test + offline track renderer (used by test/v14-test.js and the WAV samples) ----------
v14WrapSfx();
function v14PlayKey(key) {
  if (key.startsWith('laser:')) return SFX.laser(key === 'laser:1.5' ? 3 : +key.slice(6));
  if (key === 'elaser:ion') return SFX.elaser(0, null, 1); if (key.startsWith('elaser:')) return SFX.elaser(+key.slice(7), null, 0);
  if (key.startsWith('boom:')) return SFX.boom(+key.slice(5));
  if (SFX[key.replace(/:.*/, '')] && !key.startsWith('ev:') && key !== 'misc') return SFX[key]();
  return avWith(key, () => { tone(800, 0.05, 'square', 0.02); noise(0.05, 0.02); });
}
const V14T = {
  get music() { return { cur: MP.cur && { kind: MP.cur.kind, id: MP.cur.id, step: MP.cur.step, len: MP.cur.len }, title: MP.title, hist: MP.hist.slice(), players: MP.players.length }; },
  get voices() { return AV.voices; },
  selfTest(N = 40) {
    audioInit(); const out = { sfx: {}, vfx: {}, sfxRep: 0, vfxRep: 0, music: [], musRep: 0, peak: 0 }; const wasM = A.muted; A.muted = false; AV.dry = 1;
    for (const key of Object.keys(VY.SFX_KEYS)) { let prev = -1; const seen = new Set(); for (let i = 0; i < N; i++) { A.last = {}; AV.last[key] = -1; v14PlayKey(key); const v = AV.last[key]; if (v >= 0) { if (v === prev) out.sfxRep++; prev = v; seen.add(v); } } out.sfx[key] = seen.size; }
    AV.dry = 0;
    for (const key of Object.keys(VY.VFX_KEYS)) { let prev = -1; const seen = new Set(); for (let i = 0; i < N; i++) { vxBegin(key); sparks(-99999, -99999, 2, '#ff8800', 100, 0.01, 1); ring(-99999, -99999, 1, 2, 0.01, '#fff'); vxEnd(); const v = VX.last[key]; if (v === prev) out.vfxRep++; prev = v; seen.add(v); } out.vfx[key] = seen.size; }
    MP.bag = []; let pm = MP.hist[MP.hist.length - 1]; for (let i = 0; i < 30; i++) { const id = mpNextTrackId(); if (id === pm) out.musRep++; pm = id; out.music.push(id); }
    if (A.master) { const g = A.master.gain.value; A.master.gain.value = 0; for (let i = 0; i < 300; i++) { A.last = {}; SFX.boom(i % 5, 0); out.peak = max(out.peak, AV.voices); } A.master.gain.value = g; }
    A.muted = wasM; return out;
  },
  vfxSample(key, x, y) { vxBegin(key); try { if (key.startsWith('explosion:')) explosion(x, y, +key.slice(10)); else { sparks(x, y, 24, '#ffcf6a', 260, 0.9, 2.4); ring(x, y, 6, 90, 0.7, '#ffb050', 4); P({ k: 2, x, y, life: 0.3, max: 0.3, r: 40, c: '#fff' }); } } finally { vxEnd(); } },
  async renderTrack(id, secs = 20) {   // offline render to a 16-bit WAV (base64)
    const tr = VY.TRACKS.find(t => t.id === id), sr = 22050, c = new OfflineAudioContext(2, sr * secs, sr), nb = c.createBuffer(1, sr, sr), d = nb.getChannelData(0); for (let i = 0; i < sr; i++) d[i] = random() * 2 - 1;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; const g = c.createGain(); g.gain.value = 0.5; lp.connect(g); g.connect(c.destination);
    const sp = 60 / tr.bpm / 4; let st = 0; const skip = tr.form[0] === 'i' ? VY.SECTION_BARS * (tr.bar || 16) / 2 : 0; for (let t = 0.05; t < secs - 0.5; t += sp) trackStep(c, nb, tr, skip + st++, t, sp, lp, g);
    const buf = await c.startRendering(), n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1), ab = new ArrayBuffer(44 + n * 4), v = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }; ws(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); ws(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, n * 4, true);
    let pk = 0; for (let i = 0; i < n; i++) pk = max(pk, abs(L[i]), abs(R[i])); const nm = pk > 0 ? 0.89 / pk : 1;
    for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, clamp(L[i] * nm, -1, 1) * 32767, true); v.setInt16(46 + i * 4, clamp(R[i] * nm, -1, 1) * 32767, true); }
    let bin = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(bin);
  }
};
// ---------- v15: shot colour families, galaxy map, superweapons, allied fleets, second galaxy ----------
// Shot colours (the v14 animation variants are kept, but their palettes are constrained to a hue family):
// nose cannon (pilot) = yellows · RIGHT cannon = starboard gunner = reds · LEFT cannon = port gunner = oranges · enemy fire = greens by power · ion = light blue
const FAMH = { yel: [50, 0.96, 0.56], red: [357, 0.95, 0.52], org: [27, 1, 0.54], ion: [196, 0.95, 0.76], grn: [112, 1, 0.5] };
function hslHex(h, s, l) { h = ((h % 360) + 360) % 360 / 360; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return '#' + ((1 << 24) | (round(f(h + 1 / 3) * 255) << 16) | (round(f(h) * 255) << 8) | round(f(h - 1 / 3) * 255)).toString(16).slice(1); }
const FAMC = new Map();
function famCol(fam, v, l0, tier) { const ck = fam + (v | 0) + '|' + (l0 == null ? 'n' : round(l0 * 40)) + '|' + round((tier || 0) * 20); let r = FAMC.get(ck); if (!r) { r = famCol0(fam, v, l0 == null ? null : round(l0 * 40) / 40, round((tier || 0) * 20) / 20); if (FAMC.size < 4000) FAMC.set(ck, r); } return r; }
function famCol0(fam, v, l0, tier) {
  let [h, s, l] = FAMH[fam]; const j = ((v * 7) % 12) / 11 - 0.5;
  if (fam === 'grn') { const t = clamp(tier || 0, 0, 1); h = 80 + 40 * t + j * 6; s = 0.3 + 0.7 * t; l = 0.24 + 0.32 * t + (t > 0.82 ? (t - 0.82) * 1.9 : 0); }
  else { h += j * (fam === 'ion' ? 8 : 12); s = clamp(s - abs(j) * 0.15, 0, 1); l += j * 0.1; }
  const L = l0 == null ? l : clamp(l + (l0 - 0.5) * (fam === 'grn' ? 0.45 : 0.55), 0.1, fam === 'grn' && (tier || 0) < 0.5 ? 0.7 : 0.96);
  return hslHex(h, s, L);
}
const lightOf = c => { const q = hexRgb(c); if (!q) return 0.5; return (max(q[0], q[1], q[2]) + min(q[0], q[1], q[2])) / 510; };
const tierOf = pw => clamp(Math.log(max(pw || 0.3, 0.2) / 0.35) / Math.log(28), 0, 1);
const famOfKind = k => k === 2 || k === 7 ? 'yel' : k === 1 || k === 5 ? 'red' : k === 3 || k === 8 ? 'org' : k === 6 ? 'ion' : null;
const LKS = {}; function vLock(f, t) { if (!f) return null; const q = round((t || 0) * 20), k = f + q; return LKS[k] || (LKS[k] = { f, t: q / 20 }); }
const GRN = new Map(); function grnSet(pv, t) { const q = round(t * 20), k = (pv | 0) * 32 + q; let r = GRN.get(k); if (!r) { const tt = q / 20; r = { G: famCol('grn', pv, 0.5, tt), GL: famCol('grn', pv, 0.75, tt), C: tt > 0.75 ? '#f4fff0' : famCol('grn', pv, 0.62 + 0.3 * tt, tt), L: vLock('grn', tt), t: tt }; GRN.set(k, r); } return r; }
function vcolLock(c, pal) { const L = VX.lock, k = c + '|' + pal + '|' + L.f + L.t; let r = VX.col.get(k); if (r) return r; const l0 = lightOf(c); r = l0 > 0.93 && !(L.f === 'grn' && L.t < 0.6) ? c : famCol(L.f, pal || 0, l0, L.t); VX.col.set(k, r); return r; }
// ---- v17 maps: GALAXY (sectors on a slowly turning spiral) -> SECTOR (star systems, nebulas, deep-space sites, jump lines)
//      -> STAR SYSTEM (sun(s), planets orbiting + spinning, belts/stations/convoys = the missions, info shown on the places).
// Cheap by design: one map level drawn at a time, static layers cached until the data changes, planets pre-rendered once into
// small rotation strips (24 frames) and upscaled, shadows/suns/glows are cached sprites, animation at 20-25 fps.
const GAL = { gx: null, hover: -1, nodes: [], cv: null, vn: [] };
const KIND_ICON = { haven: '★', planet: '●', station: '◎', convoy: '⇄', sector: '⬡', nebula: '☁', sun: '☀', mine: '⛏', belt: '∴', outpost: '▲', secret: '☠', source: '♛', unk: '?' };
const KIND_COL = { haven: '#7dffa0', planet: '#8fc4ff', station: '#c8d4e0', convoy: '#ffd890', sector: '#9aa8c0', nebula: '#c890ff', sun: '#ffd24a', mine: '#d0a070', belt: '#b0a090', outpost: '#ff8a6a', secret: '#ff3a3a', source: '#ff4adf', unk: '#556' };
const CTL_COL = { k: '#ff4a4a', r: '#4ae8ff', n: '#a0a6b8', b: '#e050ff', '?': '#1a1c28' }, CTL_N = { k: 'Kingdom-controlled', r: 'Resistance-controlled', n: 'Neutral territory', b: 'Bug dominion', '?': 'Unexplored' };
const GV = { mode: 'sys', sec: 0, at: -1, g: null, hit: [], hitS: [], hov: null, warp: null, pend: null, s: 1 };
const GALS = { st: null, key: '', last: 0 };
const LVL = ['sys', 'sec'], LVL_N = { sys: '☀ System', sec: '✦ Sector' };
function galSize() {
  const c = GAL.cv, cw = GAL.cw || c.clientWidth || 1000, d = min(devicePixelRatio || 1, RS_CAP[QUAL.lv] || 1, 1.5), bw = max(200, round(cw * d)), bh = round(bw * 620 / 1000);
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; GALS.key = ''; } return [bw / 1000, bh / 620];
}
function galSetup() {
  if (GAL.cv) return; const c = document.createElement('canvas'); c.id = 'galaxy'; c.width = 1000; c.height = 620; c.style.cssText = 'width:100%;display:block;position:relative;cursor:pointer';
  const tip = document.createElement('div'); tip.id = 'galtip'; tip.className = 'small'; tip.style.cssText = 'text-align:center;min-height:3.9em;color:#ffe9a0;margin-top:4px;line-height:1.35';
  const bar = document.createElement('div'); bar.id = 'galbar'; bar.style.cssText = 'display:flex;justify-content:center;gap:6px;margin-top:8px;flex-wrap:wrap';
  const bs = 'font-size:12px;padding:4px 11px;cursor:pointer;background:#1a1208;color:#ffe9a0;border:1px solid #fa4;border-radius:7px';
  bar.innerHTML = `<button id="galz" style="${bs}">⊖ Zoom out [Z]</button>` + LVL.map(m => `<button data-lv="${m}" style="${bs}">${LVL_N[m]}</button>`).join('') + `<button id="galx" style="${bs}">⊕ Zoom in [X]</button>`;
  const wrap = document.createElement('div'); wrap.id = 'galwrap'; wrap.style.cssText = 'position:relative;width:100%;max-width:1000px;margin:6px auto 0;border:1px solid #5a3a20;border-radius:10px;overflow:hidden;background:#04030a';
  wrap.appendChild(c);
  const vbar = document.createElement('div'); vbar.id = 'galvote'; vbar.style.cssText = 'max-width:1000px;margin:5px auto 0;padding:6px 12px;border-radius:8px;font-size:13px;font-weight:bold;text-align:center;background:rgba(16,24,44,.9);border:1px solid #48a;color:#cfe';
  const sub = $('mapsub'); sub.parentNode.insertBefore(bar, sub.nextSibling); bar.parentNode.insertBefore(vbar, bar.nextSibling); vbar.parentNode.insertBefore(wrap, vbar.nextSibling); wrap.parentNode.insertBefore(tip, wrap.nextSibling); GAL.cv = c; if (window.ResizeObserver) new ResizeObserver(() => { GAL.cw = c.clientWidth; }).observe(c);   // no layout reads in the draw loop
  $('galz').onclick = () => { galStep(1); SFX.ui(); }; $('galx').onclick = () => { galStep(-1); SFX.ui(); };
  bar.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { galLevel(b.dataset.lv, true); SFX.ui(); });
  const pos = ev => { const r = c.getBoundingClientRect(); return [(ev.clientX - r.left) * 1000 / r.width, (ev.clientY - r.top) * 620 / r.height]; };
  const hit = ev => { const [x, y] = pos(ev); const rc = c.getBoundingClientRect(), u = 1000 / max(1, rc.width);   // u = map units per CSS px
    for (let i = GV.hit.length - 1; i >= 0; i--) { const t = GV.hit[i], b = t.box; if (b && x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]) return t; }   // v18b: the whole info box is clickable
    let best = null, bd = 1e9, bo = null, bdo = 1e9;
    for (const t of GV.hit) { if (t.box) continue; const r = t.css && GV.mode === 'sys' ? max(t.r, 28 * u) : t.r, d = (t.x - x) ** 2 + (t.y - y) ** 2; if (d >= r * r) continue;
      if (t.op) { if (d < bd) { bd = d; best = t; } } else if (!t.weak && d < bdo) { bdo = d; best = bo = t; } }
    return best || bo; };
  c.onmousemove = ev => { const t = hit(ev); c.style.cursor = t ? 'pointer' : 'default'; if ((t && t.key) !== (GV.hov && GV.hov.key)) { GV.hov = t; GAL.hover = t && t.id != null ? t.id : -1; galTip(); GALS.last = 0; } };
  c.onmouseleave = () => { if (GV.hov) { GV.hov = null; GAL.hover = -1; galTip(); GALS.last = 0; } };
  c.onclick = ev => galAct(hit(ev));
  c.addEventListener('wheel', ev => { ev.preventDefault(); galStep(ev.deltaY > 0 ? 1 : -1); }, { passive: false });
  galBar();
}
function galBar() { const b = $('galbar'); if (!b) return; b.querySelectorAll('[data-lv]').forEach(x => { const on = x.dataset.lv === GV.mode; x.style.background = on ? '#fa4' : '#1a1208'; x.style.color = on ? '#1a1208' : '#ffe9a0'; }); }
function galLevel(m, user) { if (m === 'gal' || !LVL.includes(m)) m = 'sec'; const g = GAL.gx; if (g) GV.sec = g.sec0; GV.mode = m; GV.hov = null; GALS.key = ''; GALS.last = 0; galBar(); galTip(); }
function galStep(d) { const i = clamp(LVL.indexOf(GV.mode) + d, 0, LVL.length - 1); if (GAL.gx) GV.sec = GAL.gx.sec0; GV.mode = LVL[i]; GV.hov = null; GALS.key = ''; GALS.last = 0; galBar(); galTip(); }
function galZoom(m) { galLevel(m === 'all' || m === 'gal' ? 'sec' : m === 'near' ? 'sys' : m, true); }
function galVote(op) { if (!op) return; if (op.type === 'fleet' && op.suicide && !op.allied) return v13Suicide(op.id); send({ t: 'vote', id: op.id }); SFX.ui(); }
function galAct(t) {
  const g = GAL.gx; if (!t || !g) return;
  if (t.k === 'sector') { GV.sec = t.id; GV.mode = 'sec'; GV.hov = null; GALS.key = ''; GALS.last = 0; galBar(); galTip(); return; }
  if (t.op) return galVote(t.op);
  if (t.k === 'node' && t.id === g.at) return galLevel('sys');
  if (t.k === 'node' || t.k === 'gate') { toast(t.unk ? '🌑 Unexplored: nobody knows what is out there yet' : '🚫 Out of range: you can only jump to locations next to you (or confront the Source with the jump intel)', '#f99'); return; }
}
function galPt(id) { const c = GAL.cv; if (!c) return null; const t = GV.hit.find(q => q.id === id && q.op) || GV.hit.find(q => q.id === id); if (!t) return null; const r = c.getBoundingClientRect(); return { x: r.left + t.x * r.width / 1000, y: r.top + t.y * r.height / 620, vis: t.x > 0 && t.x < 1000 && t.y > 0 && t.y < 620, k: t.k }; }
addEventListener('keydown', e => { if (!GAL.cv || !mapOpen() || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return; if (e.key === 'z' || e.key === 'Z') galStep(1); else if (e.key === 'x' || e.key === 'X') galStep(-1); });
const optsOf = () => (lastSnap && lastSnap.opts) || [];
function opLine(op) { const M = MTYPES[op.type] || { n: op.type }; return op.title || M.n; }
function galTip() {
  const g = GAL.gx, s = lastSnap, el = $('galtip'); if (!g || !el) return; const t = GV.hov;
  const ctrl = `<b>${esc9(g.gn)}</b> · the Resistance vs ${esc9(g.foe)}${g.ds ? ' · <span style="color:#f66">' + g.ds + ' worlds destroyed</span>' : ''}`;
  if (!t) { el.innerHTML = ctrl + '<br><span style="opacity:.8">' + (GV.mode === 'sys' ? 'Each marked planet is a mission (its info box is at the side, linked to the planet). Click a planet or its box to vote. Jump gates at the edge lead to neighboring systems.' : 'Star systems in this sector, joined by jump lines. Click a marked system to vote to jump there, or click your current system to open its planets.') + ' · Z Sector · X System</span>'; return; }
  if (t.op) { const op = t.op, M = MTYPES[op.type] || { n: op.type, d: '' }, v = (s.votes && s.votes[op.id]) || 0;
    el.innerHTML = `<b class="y">${esc9(opLine(op))}</b> · ${op.kind === 'main' ? '★ MAIN' : '◇ SIDE'} · <span class="d${op.diff}">${DIFFS[op.diff].n}</span> · Lv ${op.level} · ${esc9(M.n)}${op.hard ? ' · <b style="color:#f66">HEAVILY DEFENDED</b>' : ''}<br><span class="small">${M.d || ''}${op.mod && op.mod !== 'none' ? ' · ' + (MODL[op.mod] || '☄ ' + op.mod) : ''} · ${op.level > EFIRE_WEAK_LV ? '⚠ enemy fire: FULL strength' : 'enemy fire: -' + round((1 - EFIRE_WEAK) * 100) + '%'} · Reward ×${DIFFS[op.diff].m}</span>${v13Card(op)}<br>${s.my === op.id ? '<b style="color:#ffd24a">✓ your vote</b>' : '<b>click to vote</b>'}${v ? ' · ' + v + ' vote' + (v > 1 ? 's' : '') : ''}`; return; }
  if (t.k === 'sector') { const sc = g.sec[t.id]; el.innerHTML = `<b style="color:${CTL_COL[sc[4]]}">${esc9(sc[1])}</b> · ${CTL_N[sc[4]]}${t.id === g.sec0 ? ' · <b style="color:#7ff">YOU ARE HERE</b>' : ''}${sc[6] ? '<br><b style="color:#5ffff0">▣ Tessarine Lattice space</b><span class="small"> · heavy cube-ship presence: rockets, missiles and bombs deflect, use lasers and ion</span>' : ''}<br><span class="small">click to open the sector map</span>`; return; }
  const n = GAL.nodes.find(q => q[0] === t.id); if (!n) { el.innerHTML = ctrl; return; }
  if (n[2] === 'unk') { el.innerHTML = '<b style="color:#889">Unexplored</b><br><span class="small">dark space: jump closer to see what is there</span>'; return; }
  const st = { free: '<span style="color:#7ff">Resistance</span>', kingdom: n[14] ? '<span style="color:#aab">neutral</span>' : '<span style="color:#f77">Kingdom-held</span>', destroyed: '<span style="color:#999">DESTROYED</span>', razed: '<span style="color:#aaa">razed</span>' }[n[5]] || n[5];
  el.innerHTML = `<b style="color:${KIND_COL[n[2]]}">${KIND_ICON[n[2]] || '●'} ${esc9(n[1])}</b> · ${n[12] ? D.V17.SUNS[n[12]].n + ' system · ' + n[13] + ' planet' + (n[13] === 1 ? '' : 's') : D.V15.KINDS[n[2]] || n[2]} · ${st}${n[10] === 1 ? ' <span style="color:#889">(last seen)</span>' : ''}${n[11] & 1 ? ' · <b style="color:#f66">Kingdom fleet</b>' : ''}${n[11] & 2 ? ' · <b style="color:#7ff">Resistance squadron</b>' : ''}${n[6] & 1 ? ' · <b style="color:#fa4">⚠ under counter-attack</b>' : ''}${n[6] & 2 ? ' · <b style="color:#f6d">🌀 infested</b>' : ''}<br>${n[0] === g.at ? '<b style="color:#7ff">▲ YOU ARE HERE</b> · click to open the system' : '<span style="color:#888">no mission offered here right now</span>'}`;
}
// ---- cached art: planet rotation strips, terminator shadows, suns, the spiral galaxy ----
const PPAL = { rocky: [[128, 108, 92], [84, 74, 64], [170, 150, 128]], ice: [[196, 222, 240], [140, 182, 216], [246, 250, 255]], lava: [[46, 18, 14], [255, 96, 24], [120, 34, 12]], ocean: [[26, 76, 168], [62, 140, 76], [236, 238, 244]],
  desert: [[204, 162, 100], [150, 108, 66], [232, 204, 150]], toxic: [[120, 150, 40], [78, 98, 28], [206, 226, 96]], jungle: [[40, 112, 52], [28, 70, 124], [96, 168, 72]], gas: [[214, 172, 120], [168, 118, 78], [244, 224, 192]],
  ringed: [[222, 202, 150], [182, 150, 100], [244, 232, 200]], storm: [[92, 124, 204], [58, 80, 164], [186, 206, 244]], moon: [[152, 150, 148], [100, 98, 96], [204, 202, 200]], city: [[58, 58, 70], [255, 212, 120], [100, 100, 122]] };
const PF = new Map(); let PFbusy = 0; const PF_N = 24;
function pfKey(p) { return p[10] + p[1] + (p[2] <= 8 ? 32 : p[2] <= 16 ? 48 : 64); }
function pfMake(p) {   // p = [name, pk, sz, R, ph, per, spin, tilt, ring, moons, seed, st]
  const S = p[2] <= 8 ? 32 : p[2] <= 16 ? 48 : 64, c = document.createElement('canvas'); c.width = S * PF_N; c.height = S; const g = c.getContext('2d'), im = g.createImageData(S * PF_N, S), d = im.data;
  const R = rng(p[10] | 0), GW = 48, GH = 24, grid = new Float32Array(GW * GH); for (let i = 0; i < grid.length; i++) grid[i] = R();
  const nz = (u, v) => { u = ((u % GW) + GW) % GW; v = clamp(v, 0, GH - 1.001); const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, x1 = (x0 + 1) % GW, a = grid[y0 * GW + x0], b = grid[y0 * GW + x1], c2 = grid[(y0 + 1) * GW + x0], e = grid[(y0 + 1) * GW + x1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c2 * (1 - fx) + e * fx) * fy; };
  const pal = PPAL[p[1]] || PPAL.rocky, pk = p[1], gas = pk === 'gas' || pk === 'ringed' || pk === 'storm', ph0 = R() * 6, half = S / 2;
  for (let f = 0; f < PF_N; f++) { const lon0 = f / PF_N * 2 * PI;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const nx = (x + 0.5 - half) / half, ny = (y + 0.5 - half) / half, r2 = nx * nx + ny * ny; if (r2 > 1) continue; const nzz = sqrt(1 - r2), lat = Math.asin(ny), lon = atan2(nx, nzz) + lon0;
      const u = lon / (2 * PI) * GW, v = (lat / PI + 0.5) * (GH - 1), n1 = nz(u, v) * 0.65 + nz(u * 2.3 + 7, v * 2.1) * 0.35; let col, t;
      if (gas) { t = 0.5 + 0.5 * sin(lat * 11 + n1 * 2.6 + ph0); col = n1 > 0.8 && pk === 'storm' ? pal[2] : null; if (!col) col = [pal[0][0] * t + pal[1][0] * (1 - t), pal[0][1] * t + pal[1][1] * (1 - t), pal[0][2] * t + pal[1][2] * (1 - t)]; }
      else if (pk === 'ocean' || pk === 'jungle') col = abs(lat) > 1.25 ? pal[2] : n1 > 0.56 ? pal[1] : pal[0];
      else if (pk === 'lava') col = n1 > 0.63 ? pal[1] : n1 > 0.5 ? pal[2] : pal[0];
      else if (pk === 'city') col = n1 > 0.62 && ((x + y + f) % 3 === 0) ? pal[1] : pal[0];
      else { t = clamp((n1 - 0.25) * 1.6, 0, 1); col = n1 > 0.8 ? pal[2] : [pal[0][0] * t + pal[1][0] * (1 - t), pal[0][1] * t + pal[1][1] * (1 - t), pal[0][2] * t + pal[1][2] * (1 - t)]; }
      const sh = 0.55 + 0.45 * nzz, o = (y * S * PF_N + f * S + x) * 4; d[o] = col[0] * sh; d[o + 1] = col[1] * sh; d[o + 2] = col[2] * sh; d[o + 3] = r2 > 0.92 ? 255 * (1 - (r2 - 0.92) / 0.08) : 255;
    } }
  g.putImageData(im, 0, 0); c.S = S; return c;
}
function pfGet(p) { const k = pfKey(p); let c = PF.get(k); if (c) return c; if (PFbusy) return null; PFbusy = 1; c = pfMake(p); PF.set(k, c); if (PF.size > 60) PF.delete(PF.keys().next().value); return c; }   // at most one new planet per frame
const SHD = {}; function shadowSpr() { if (SHD.c) return SHD.c; const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.beginPath(); g.arc(32, 32, 32, 0, TAU); g.clip(); const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, 'rgba(0,0,8,0)'); gr.addColorStop(0.42, 'rgba(0,0,8,0.04)'); gr.addColorStop(0.56, 'rgba(0,0,8,0.62)'); gr.addColorStop(1, 'rgba(0,0,8,0.93)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); return SHD.c = c; }
const SUNC = {}; function sunSpr(t, R) { const k = t + R; if (SUNC[k]) return SUNC[k]; const S = D.V17.SUNS[t], G = round(R * 2.8), c = document.createElement('canvas'); c.width = c.height = G * 2; const g = c.getContext('2d');
  g.drawImage(glow(S.c, G), 0, 0); const gr = g.createRadialGradient(G - R * 0.3, G - R * 0.3, R * 0.1, G, G, R); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, S.c2); gr.addColorStop(1, S.c); g.fillStyle = gr; g.beginPath(); g.arc(G, G, R, 0, TAU); g.fill(); return SUNC[k] = c; }
const SUNK = {}; function sunCore(t, R) { const k = t + R; if (SUNK[k]) return SUNK[k]; const S = D.V17.SUNS[t], c = document.createElement('canvas'); c.width = c.height = R * 2 + 4; const g = c.getContext('2d'), h = R + 2;
  const gr = g.createRadialGradient(h - R * 0.3, h - R * 0.3, R * 0.1, h, h, R); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, S.c2); gr.addColorStop(1, S.c); g.fillStyle = gr; g.beginPath(); g.arc(h, h, R, 0, TAU); g.fill(); return SUNK[k] = c; }
const GSPIN = { d: 0.018, m: new Map(), w: 0, made: 0 };
function gspin(k) { const c0 = GAL.cv; if (GSPIN.w !== c0.width) { GSPIN.m.clear(); GSPIN.w = c0.width; } let L = GSPIN.m.get(k); if (L) return L; if (GSPIN.made === GALS.last && GSPIN.m.size) return null;   // at most one new layer per draw
  GSPIN.made = GALS.last; L = GSPIN.m.size > 2 ? GSPIN.m.get([...GSPIN.m.keys()].sort((a, b) => a - b)[0]) : document.createElement('canvas'); for (const [q, v] of GSPIN.m) if (v === L) GSPIN.m.delete(q);
  L.width = c0.width; L.height = c0.height; const x = L.getContext('2d'), sx = c0.width / 1000, sy = c0.height / 620; x.setTransform(sx, 0, 0, sy, 0, 0); galBg(x); x.save(); x.translate(500, 318); x.scale(1.7, 1.02); x.rotate(k * GSPIN.d); x.drawImage(spiralSpr(), -280, -280); x.restore(); GSPIN.m.set(k, L); return L; }
let GGB = null; function galGBG() { if (GGB) return GGB; GGB = document.createElement('canvas'); GGB.width = 1000; GGB.height = 620; const g = GGB.getContext('2d'); galBg(g); g.drawImage(galDisc(), 0, 0); return GGB; }
let GDISC = null; function galDisc() { if (GDISC) return GDISC; const c = document.createElement('canvas'); c.width = 1000; c.height = 620; const g = c.getContext('2d'); g.drawImage(glow('#ffe8c0', 120), 500 - 150, 318 - 100, 300, 200); g.globalAlpha = 0.45; g.drawImage(glow('#b080ff', 250), 500 - 420, 318 - 260, 840, 520); g.globalAlpha = 1; return GDISC = c; }
let GARM = null; function galArms() { if (GARM) return GARM; const R = rng(77), A = []; for (let arm = 0; arm < 2; arm++) for (let i = 0; i < 420; i++) { const t = i / 420, a = arm * PI + t * 3.4 * PI, rr = 30 + t * 240, j = (R() - 0.5) * (18 + t * 40); A.push(cos(a) * rr + cos(a + 1.57) * j, sin(a) * rr + sin(a + 1.57) * j, 0.25 + 0.6 * (1 - t) * R(), R() < 0.25 ? '#ff9ad0' : R() < 0.5 ? '#9ac8ff' : '#fff0d8'); } return GARM = A; }
let SPIRAL = null; function spiralSpr() { if (SPIRAL) return SPIRAL; const S = 560, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = rng(77);
  g.drawImage(glow('#ffe8c0', 120), S / 2 - 120, S / 2 - 120); g.globalAlpha = 0.5; g.drawImage(glow('#b080ff', 250), S / 2 - 250, S / 2 - 250); g.globalAlpha = 1;
  for (let arm = 0; arm < 2; arm++) for (let i = 0; i < 700; i++) { const t = i / 700, a = arm * PI + t * 3.4 * PI, rr = 30 + t * 240, j = (R() - 0.5) * (18 + t * 40), x = S / 2 + cos(a) * rr + cos(a + 1.57) * j, y = S / 2 + sin(a) * rr + sin(a + 1.57) * j;
    g.globalAlpha = 0.08 + 0.25 * (1 - t); const col = R() < 0.25 ? '#ff9ad0' : R() < 0.5 ? '#9ac8ff' : '#fff0d8'; g.drawImage(glow(col, 10), x - 10, y - 10); if (R() < 0.35) { g.globalAlpha = 0.9; g.fillStyle = '#fff'; g.fillRect(x, y, 1.2, 1.2); } }
  g.globalAlpha = 1; return SPIRAL = c; }
let GBG = null; function galBg(x) { if (!GBG) { GBG = document.createElement('canvas'); GBG.width = 1000; GBG.height = 620; galBg0(GBG.getContext('2d')); } x.drawImage(GBG, 0, 0); }
function galBg0(x) { x.fillStyle = '#04030a'; x.fillRect(0, 0, 1000, 620); x.globalAlpha = 0.5; x.drawImage(neb, 0, 0, 512, 512 * 620 / 1000, 0, 0, 1000, 620); x.globalAlpha = 1; for (let i = 0; i < 160; i++) { x.fillStyle = i % 9 ? 'rgba(255,255,255,.45)' : '#ffe9c0'; x.fillRect((i * 271) % 1000, (i * 137 + (i % 7) * 31) % 620, i % 13 ? 1 : 2, i % 13 ? 1 : 2); } }function galHead(x, a, b) { x.textAlign = 'left'; x.fillStyle = '#ffe9a0'; x.font = 'bold 15px monospace'; x.fillText(a, 14, 22); x.font = '11px monospace'; x.fillStyle = '#c8b8a0'; x.fillText(b, 14, 38); }
function galArc(x, g) { const arcT = { war: g.bf && !g.bd ? `⚠ SECRET BASE FOUND: they are building a ${g.wpn}. Raid it (heavily defended) or wait for ${g.boss} to fall` : '', cannon: `☠ ${g.boss} FLED to his base: his CRUSADE has destroyed ${g.ds} world${g.ds === 1 ? '' : 's'}/suns. FINAL STAND now!`, source: `${g.boss} is defeated. Gather the ${g.al} allied fleets and confront the Source.`, peace: 'PEACE has broken out. A giant wormhole has opened…', peace2: 'Peace across two galaxies.' }[g.arc] || '';
  if (arcT) { x.textAlign = 'left'; x.fillStyle = g.arc === 'cannon' ? '#ff6a6a' : g.bf && !g.bd ? '#ffb050' : '#9fd8ff'; x.font = 'bold 12px monospace'; x.fillText(arcT, 14, 606); }
  x.textAlign = 'right'; x.font = '10px monospace'; (g.log || []).forEach((t, i) => { x.fillStyle = `rgba(220,210,190,${0.45 + i * 0.12})`; x.fillText(t, 986, 22 + i * 13); }); x.textAlign = 'center'; }
// mission info drawn right on the map: one small cached card per option
const spD = () => GAL.cv ? clamp(ceil(GAL.cv.width / 1000 * 4) / 4, 1, 2) : 2;   // sprite pixel density = the map canvas' own scale (no costly downscaling)
const TXS = new Map(); function txt(x, t, px, py, font, col, al) {   // cached text sprites: fillText is slow, the map labels move every frame
  const d = spD(), k = t + '|' + font + col + d; let c = TXS.get(k); if (!c) { c = document.createElement('canvas'); const g = c.getContext('2d'); g.font = font; const w = ceil(g.measureText(t).width) + 4, h = ceil(parseInt(font.replace(/^\D*/, '')) * 1.5) + 2; c.width = w * d; c.height = h * d; c.w = w; c.h = h; g.scale(d, d); g.font = font; g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(t, 2, h / 2); if (TXS.size > 300) TXS.clear(); TXS.set(k, c); }
  const ox = al === 'left' ? 0 : al === 'right' ? c.w : c.w / 2; x.drawImage(c, px - ox - 2, py - c.h * 0.68, c.w, c.h); }
const PNL = new Map();
function panelSpr(op, jump) {
  const s = lastSnap || {}, v = (s.votes && s.votes[op.id]) || 0, mine = s.my === op.id, d = spD(), k = op.id + '|' + v + '|' + (mine ? 1 : 0) + '|' + (jump || '') + d; let c = PNL.get(k); if (c) return c;
  const Wd = 214, Hd = v ? 60 : 50; c = document.createElement('canvas'); c.width = Wd * d; c.height = Hd * d; c.w = Wd; c.h = Hd; const g = c.getContext('2d'); g.scale(d, d);
  g.fillStyle = mine ? 'rgba(42,32,8,.94)' : 'rgba(8,10,22,.88)'; g.strokeStyle = mine ? '#ffd24a' : op.kind === 'main' ? '#ffe9a0' : op.hard ? '#ff5a4a' : '#5ad'; g.lineWidth = mine ? 2.8 : 1.2; g.beginPath(); g.roundRect ? g.roundRect(1, 1, Wd - 2, Hd - 2, 6) : g.rect(1, 1, Wd - 2, Hd - 2); g.fill(); g.stroke();
  const M = MTYPES[op.type] || { n: op.type }, cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
  g.textAlign = 'left'; g.font = 'bold 10px monospace'; g.fillStyle = op.kind === 'main' ? '#ffe9a0' : '#9fd8ff'; g.fillText((jump === 2 ? '⟫⟫ HYPERJUMP · ' : jump ? '⟫ JUMP · ' : '◉ HERE · ') + (op.kind === 'main' ? '★ MAIN · ' : '') + 'Lv ' + op.level, 7, 13);
  g.fillStyle = ['#8f8', '#fd6', '#f96', '#f55'][op.diff] || '#fff'; g.textAlign = 'right'; g.fillText(DIFFS[op.diff].n, Wd - 7, 13); g.textAlign = 'left';
  g.font = 'bold 11px monospace'; g.fillStyle = '#fff'; g.fillText(cut(opLine(op), 29), 7, 28); g.font = '10px monospace'; g.fillStyle = '#c8d0e0'; g.fillText(cut(M.n + ' · ×' + DIFFS[op.diff].m + (op.hard ? ' · HEAVILY DEFENDED' : op.ion ? ' · ion storm' : op.sun ? ' · solar flares' : ''), 33), 7, 42);
  if (v) { g.fillStyle = '#ffd24a'; g.fillText('▮'.repeat(min(v, 10)) + ' ' + v + (mine ? ' · your vote' : ''), 7, 55); }
  if (PNL.size > 80) PNL.clear(); PNL.set(k, c); return c;
}
// ---- level 1: the STAR SYSTEM ----
function sysGeo(g) { const y = g.sys; let mR = 0; for (const p of y.p) mR = max(mR, p[3] + p[2] * 2); for (const q of y.pl) mR = max(mR, q[4] + 10);
  const k = min(400 / mR, 1.5); return { cx: 500, cy: 318, k, sq: 0.42 }; }
// v18b: planets sit still at their own fixed angle (no more orbiting: they were hard to click)
function sysPlanet(G, p, T) { const a = p[4]; return [G.cx + cos(a) * p[3] * G.k, G.cy + sin(a) * p[3] * G.k * G.sq, a]; }
const prad = (G, p) => clamp(p[2] * (0.85 + G.k * 0.8), 5, 50);
function sysStatic(x, g, s) {
  galBg(x); const y = g.sys, G = sysGeo(g); x.lineWidth = 1;
  // v18b: no orbit rings any more (planets no longer travel on them)
  x.setLineDash([]); const R = rng(g.at * 31 + 7);
  for (const q of y.pl) if (q[0] === 'belt') for (let i = 0; i < 260; i++) { const a = R() * TAU, rr = q[4] * G.k * (0.94 + R() * 0.12); x.fillStyle = R() < 0.3 ? '#a89880' : '#6a6058'; const z = 0.8 + R() * 1.6; x.fillRect(G.cx + cos(a) * rr, G.cy + sin(a) * rr * G.sq, z, z); }
  if (y.dead) { x.drawImage(glow('#5a3a6a', 60), G.cx - 60, G.cy - 60); x.fillStyle = '#000'; x.beginPath(); x.arc(G.cx, G.cy, 16, 0, TAU); x.fill(); x.strokeStyle = '#a070ff'; x.lineWidth = 2; x.beginPath(); x.arc(G.cx, G.cy, 18, 0, TAU); x.stroke(); }
  else { const S = D.V17.SUNS[y.sun], rS = round(S.r * clamp(G.k * 1.4, 0.7, 1.4)), sp = sunSpr(y.sun, rS); if (y.sun2) { x.globalAlpha = 0.6; x.drawImage(glow(S.c, rS * 2.4), G.cx - rS * 2.4, G.cy - rS * 2.4); x.globalAlpha = 1; } else x.drawImage(sp, G.cx - sp.width / 2, G.cy - sp.height / 2); }
  galHead(x, `${g.g === 2 ? 'SECTOR II · ' : ''}${GAL.here ? GAL.here[1] : ''} System`, `${D.V17.SUNS[y.sun].n}${y.sun2 ? ' + ' + D.V17.SUNS[y.sun2].n : ''} · ${y.p.filter(p => p[11] === 'ok').length} of ${y.p.length} planet${y.p.length === 1 ? '' : 's'} · Sector: ${g.sec[g.sec0] ? g.sec[g.sec0][1] : g.gn}`);
  galArc(x, g);
}
// ---- v18b: fixed, well-spread system layout (planets, places, gates, mission info boxes) ----
const LAY = { key: '', L: null };
const PNL_W = 214, PNL_H = v => v ? 60 : 50;
function layRectHit(a, b, pad) { pad = pad || 0; return a[0] < b[0] + b[2] + pad && b[0] < a[0] + a[2] + pad && a[1] < b[1] + b[3] + pad && b[1] < a[1] + a[3] + pad; }
function laySegRect(x0, y0, x1, y1, r) {   // does the segment touch the rect (sampled)
  for (let k = 0; k <= 24; k++) { const f = k / 24, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f; if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) return true; } return false; }
function sysLayout(g, s) {
  const y = g.sys, G = sysGeo(g), opts = optsOf(), voteKey = opts.map(o => o.id + ':' + ((s.votes && s.votes[o.id]) || 0)).join(',');
  const key = g.at + '|' + g.g + '|' + voteKey + '|' + y.p.map(p => p[11]).join('') + '|' + y.pl.length;
  if (LAY.key === key && LAY.g === g) return LAY.L;
  const N = new Map(GAL.nodes.map(n => [n[0], n])), A = N.get(g.at), adj = new Set(); for (const [a, b] of g.e) { if (a === g.at) adj.add(b); if (b === g.at) adj.add(a); }
  for (const o of opts) if (o.node != null && o.node !== g.at) adj.add(o.node);
  const gates = [...adj].map(id => { const B = N.get(id); return { id, B, a: B && A ? atan2(B[4] - A[4], B[3] - A[3]) : 0 }; }).sort((u, v) => u.a - v.a).filter(q => q.B);
  if (gates.length > 1) { const mid = (gates[0].a + gates[gates.length - 1].a) / 2, sp = max(0.5, (gates[gates.length - 1].a - gates[0].a) / (gates.length - 1)); gates.forEach((q, i) => q.a = mid + (i - (gates.length - 1) / 2) * sp); }
  for (const q of gates) { q.x = clamp(G.cx + cos(q.a) * 470, 268, 724); q.y = clamp(G.cy + sin(q.a) * 262, 76, 566); q.op = opts.find(o => o.node === q.id && o.type !== 'fleet') || opts.find(o => o.node === q.id); q.hyper = q.B[9] !== (GAL.here ? GAL.here[9] : 0); q.dead = q.B[5] === 'destroyed'; }
  // mission boxes: fixed slots down the left and right edges (never on top of the system)
  const pans = [];
  for (const q of gates) if (q.op) pans.push({ op: q.op, j: q.hyper ? 2 : 1, tx: q.x, ty: q.y, ga: q.a });
  const plOps = []; y.pl.forEach((q, i) => { const op = opts.find(o => o.node === g.at && o.pl === i); if (op) plOps.push({ op, j: 0, i }); });
  pans.sort((u, v) => v.j - u.j);
  const all = pans.concat(plOps); for (const q of all) { q.w = PNL_W; q.h = PNL_H((s.votes && s.votes[q.op.id]) || 0); }
  const side = [[], []];   // 0 left, 1 right
  for (const q of pans) side[cos(q.ga) < 0 ? 0 : 1].push(q);
  plOps.forEach((q, k) => side[side[0].length <= side[1].length ? 0 : 1].push(q));
  for (let sd = 0; sd < 2; sd++) { const L = side[sd]; if (!L.length) continue; const tot = L.reduce((a, q) => a + q.h, 0), gap = clamp((520 - tot) / (L.length + 1), 8, 40); let yy = 86 + max(0, (520 - tot - gap * (L.length - 1)) / 2);
    for (const q of L) { q.sd = sd; q.bx = sd ? 994 - q.w : 6; q.by = yy; q.rect = [q.bx, q.by, q.w, q.h]; yy += q.h + gap; } }
  const boxes = all.map(q => q.rect);
  // obstacles for planets/places: the boxes, the header, the sun, the gates, YOU
  const S = D.V17.SUNS[y.sun], rS = round(S.r * clamp(G.k * 1.4, 0.7, 1.4)), sunR = y.sun2 ? rS * 1.6 : rS;
  const obs = boxes.map(r => r.slice()).concat([[G.cx - sunR - 6, G.cy - sunR - 6, sunR * 2 + 12, sunR * 2 + 12], [G.cx + 52, G.cy - 76, 40, 40], [0, 0, 1000, 50]]);
  for (const q of gates) obs.push([q.x - 30, q.y - 22, 60, 58]);
  const inBox = (x, y, hw, hh) => { const r = [x - hw, y - hh, hw * 2, hh * 2]; if (r[0] < 8 || r[0] + r[2] > 992 || r[1] < 52 || r[1] + r[3] > 606) return true; return obs.some(o => layRectHit(r, o, 4)); };
  // planets: deterministic candidates on a full ellipse around the sun, scored for spread
  const n = y.p.length, seed = ((g.at | 0) * 2654435761 + (g.g | 0) * 97) >>> 0, R0 = rng(seed || 7), a0 = R0() * TAU;
  const pl = y.p.map((p, i) => ({ i, p, r: prad(G, p), orb: p[3] * G.k }));
  const placedP = [];
  for (const q of pl) {
    const hw = q.r * (q.p[8] ? 2.1 : 1) + 8, hh = q.r + 6, cands = [];
    for (const f of [1, 1.15, 0.87, 1.3, 0.75, 1.45]) for (let k = 0; k < 72; k++) { const a = a0 + q.i * 2.39996 + k * TAU / 72; cands.push([G.cx + cos(a) * q.orb * f, G.cy + sin(a) * q.orb * f * 0.62, a]); }
    let best = null, bs = -1e9;
    for (const [x, yy, a] of cands) { if (inBox(x, yy + 7, hw, hh + 8)) continue;
      let dmin = 1e9; for (const o of placedP) dmin = min(dmin, hypot(x - o.x, (yy - o.y) * 1.25) - o.r - q.r);
      for (const b of boxes) { const cx = clamp(x, b[0], b[0] + b[2]), cy = clamp(yy, b[1], b[1] + b[3]); dmin = min(dmin, hypot(x - cx, yy - cy) - q.r); }
      const sc = dmin - abs(hypot(x - G.cx, (yy - G.cy) / 0.62) - q.orb) * 0.35;
      if (sc > bs) { bs = sc; best = [x, yy, a]; } if (dmin > 150) break; }
    if (!best) best = cands[0]; q.x = best[0]; q.y = best[1]; q.a = best[2]; placedP.push(q);
    obs.push([q.x - hw, q.y - hh, hw * 2, hh * 2 + 16]);
  }
  // places
  const places = [];
  y.pl.forEach((q, i) => { const P = { i, q, op: opts.find(o => o.node === g.at && o.pl === i) };
    if (q[1] >= 0 && pl[q[1]]) { const o = pl[q[1]]; P.pi = q[1]; if (q[0] === 'station') { P.x = o.x + o.r + 10; P.y = o.y - o.r - 6; } else { P.x = o.x; P.y = o.y; } }
    else if (q[0] === 'belt') { const a = 2.2 + i; P.x = G.cx + cos(a) * q[4] * G.k; P.y = G.cy + sin(a) * q[4] * G.k * G.sq;
      if (inBox(P.x, P.y, 22, 22)) { let best = null, bd = 1e9; for (let k = 0; k < 48; k++) { const b = a + k * TAU / 48, x = G.cx + cos(b) * q[4] * G.k, yy = G.cy + sin(b) * q[4] * G.k * G.sq; if (!inBox(x, yy, 22, 22)) { const d = abs(k); if (d < bd) { bd = d; best = [x, yy]; } } } if (best) { P.x = best[0]; P.y = best[1]; } }
      obs.push([P.x - 22, P.y - 22, 44, 44]); }
    else { P.convoy = 1; let best = null, bs = -1e9; for (let k = 0; k < 60; k++) { const a = a0 + i + k * TAU / 60; for (const rr of [1, 0.85, 1.12]) { const x = G.cx + cos(a) * 380 * rr, yy = G.cy + sin(a) * 200 * rr; if (inBox(x, yy, 24, 20)) continue;
        let dm = 1e9; for (const o of placedP) dm = min(dm, hypot(x - o.x, yy - o.y) - o.r); const sc = dm - abs(sin(a)) * 20; if (sc > bs) { bs = sc; best = [x, yy]; } } }
      if (!best) best = [G.cx, G.cy - 200]; P.x = best[0]; P.y = best[1]; obs.push([P.x - 24, P.y - 20, 48, 40]); }
    places.push(P); });
  // leader lines from each local mission box to its place
  for (const q of plOps) { const P = places[q.i]; q.tx = P.x; q.ty = P.y; }
  LAY.key = key; LAY.g = g; LAY.L = { G, pl, places, gates, pans: all, sunR }; return LAY.L;
}
function sysDraw(x, g, s, T) {
  const y = g.sys, G = sysGeo(g), hit = GV.hit, opts = optsOf(); hit.length = 0; const LY = sysLayout(g, s); GV.lay = LY;
  // sun(s): the single sun's big glow lives in the cached static layer; only its disk is redrawn (between far and near planets)
  const S = D.V17.SUNS[y.sun], rS = round(S.r * clamp(G.k * 1.4, 0.7, 1.4));
  const drawSun = () => { if (y.dead) return; if (y.sun2) { const S2 = D.V17.SUNS[y.sun2], r2 = round(S2.r * 0.7), sp = sunSpr(y.sun, rS), sp2 = sunSpr(y.sun2, r2), a = T * 0.5, d = rS + r2 + 6; x.drawImage(sp, G.cx + cos(a) * d * 0.4 - sp.width / 2, G.cy + sin(a) * d * 0.18 - sp.height / 2); x.drawImage(sp2, G.cx - cos(a) * d * 0.9 - sp2.width / 2, G.cy - sin(a) * d * 0.4 - sp2.height / 2); }
    else { const c = sunCore(y.sun, rS); x.drawImage(c, G.cx - c.width / 2, G.cy - c.height / 2); } };
  // planets, depth sorted (far side first)
  const P = LY.pl.map(q => ({ p: q.p, i: q.i, px: q.x, py: q.y, a: q.a })).sort((u, v) => u.py - v.py); PFbusy = 0;
  const pos = [];
  // v18b: a station icon belongs to its planet: it never takes a click that lands on the planet body / the planet's own mission marker
  const inPlanet = (h, pl) => { const q = LY.pl.find(z => z.i === pl); if (!q) return false; const rr = max(q.r + 12, 22); return (h.x - q.x) ** 2 + (h.y - q.y) ** 2 < rr * rr; };
  const drawPl = q => { const p = q.p, r = prad(G, p); pos[q.i] = [q.px, q.py, r];
    if (p[11] !== 'ok') { const R = rng(p[10]); x.fillStyle = '#6a5a50'; for (let k = 0; k < 14; k++) { const a = R() * TAU + T * 0.1, d = r * (0.3 + R() * 1.4); x.fillRect(q.px + cos(a) * d, q.py + sin(a) * d * 0.7, 2, 2); } txt(x, '✖ ' + p[0], q.px, q.py + r + 12, '9px monospace', '#ff6a3a'); return; }
    const ringR = r * 2.1, tl = p[7];
    if (p[8]) { x.save(); x.translate(q.px, q.py); x.rotate(tl); x.strokeStyle = 'rgba(220,200,160,.55)'; x.lineWidth = max(1.5, r * 0.25); x.beginPath(); x.ellipse(0, 0, ringR, ringR * 0.3, 0, PI, TAU); x.stroke(); x.restore(); }
    const sp = pfGet(p); x.save(); x.translate(q.px, q.py);
    if (sp) { const sd = r * 2, f = (((floor(T * p[6] / 6 * PF_N) % PF_N) + PF_N) % PF_N); x.save(); x.rotate(tl); x.drawImage(sp, f * sp.S, 0, sp.S, sp.S, -r, -r, sd, sd); x.restore(); x.rotate(atan2(G.cy - q.py, G.cx - q.px) + PI); x.drawImage(shadowSpr(), -r, -r, sd, sd); }
    else { x.fillStyle = '#556'; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); }
    x.restore();
    if (p[8]) { x.save(); x.translate(q.px, q.py); x.rotate(tl); x.strokeStyle = 'rgba(240,220,180,.7)'; x.lineWidth = max(1.5, r * 0.25); x.beginPath(); x.ellipse(0, 0, ringR, ringR * 0.3, 0, 0, PI); x.stroke(); x.restore(); }
    for (let m = 0; m < p[9]; m++) { const a = T * (0.9 - m * 0.2) * (p[6] < 0 ? -1 : 1) + m * 2.1, d = r + 7 + m * 5; x.fillStyle = '#c8c4c0'; x.fillRect(q.px + cos(a) * d - 1, q.py + sin(a) * d * 0.5 - 1, 2.2, 2.2); }
    txt(x, p[0], q.px, q.py + r + 11, '9px monospace', 'rgba(220,225,240,.75)');
  };
  if (!(GV.dbg & 1)) { for (const q of P) if (q.py < G.cy) drawPl(q); drawSun(); for (const q of P) if (q.py >= G.cy) drawPl(q); }
  // places (missions inside this system) and gates (jumps to the next systems)
  const panels = [];
  for (const P of LY.places) { const q = P.q, i = P.i, px = P.x, py = P.y;
    if (P.convoy) { x.fillStyle = '#ffd890'; for (let k = 0; k < 3; k++) x.fillRect(px - 9 + k * 7, py - 1.5, 5, 3); }
    else if (q[0] === 'station') { x.strokeStyle = '#c8d4e0'; x.lineWidth = 1.5; x.strokeRect(px - 4, py - 4, 8, 8); x.beginPath(); x.moveTo(px - 8, py); x.lineTo(px + 8, py); x.stroke(); }
    const op = P.op;
    const isPl = P.pi != null && q[0] !== 'station', pr = isPl ? LY.pl[P.pi].r : 12;
    if (q[3] === 'free') { x.strokeStyle = 'rgba(95,240,255,.65)'; x.lineWidth = 1.4; x.beginPath(); x.arc(px, py, pr + 4, 0, TAU); x.stroke(); }
    const hr = isPl ? max(28, pr + 14) : 28;
    if (op) {
      const pul = 1 + 0.08 * sin(T * 4 + i), mine = s.my === op.id, hot = GV.hov && GV.hov.op === op;
      const ringR = (isPl ? pr + 9 : 18) * pul;
      if (mine || hot) { x.save(); x.strokeStyle = mine ? 'rgba(255,210,74,.45)' : 'rgba(255,255,255,.35)'; x.lineWidth = 6; x.beginPath(); x.arc(px, py, ringR + 2, 0, TAU); x.stroke(); x.restore(); }
      x.strokeStyle = mine ? '#ffd24a' : op.kind === 'main' ? '#ffe9a0' : '#7ef'; x.lineWidth = mine ? 3 : 2; x.setLineDash(mine ? [] : [5, 3]); x.lineDashOffset = T * 10; x.beginPath(); x.arc(px, py, ringR, 0, TAU); x.stroke(); x.setLineDash([]);
      const by = py - pr - 16, v = (s.votes && s.votes[op.id]) || 0;
      const badge = mine ? '✓ VOTE' : op.kind === 'main' ? '★ MAIN' : '◆ MISSION';
      x.font = 'bold 9px monospace'; x.textAlign = 'center';
      const bw = x.measureText(badge + (v ? ' (' + v + ')' : '')).width + 10;
      x.fillStyle = mine ? '#ffd24a' : op.kind === 'main' ? 'rgba(42,32,8,.92)' : 'rgba(10,22,42,.9)';
      x.strokeStyle = mine ? '#fff' : op.kind === 'main' ? '#ffd24a' : '#7ef'; x.lineWidth = 1.2;
      x.beginPath(); x.roundRect ? x.roundRect(px - bw / 2, by - 7, bw, 14, 4) : x.rect(px - bw / 2, by - 7, bw, 14); x.fill(); x.stroke();
      x.fillStyle = mine ? '#120e02' : op.kind === 'main' ? '#ffe9a0' : '#dff8ff';
      x.fillText(badge + (v ? ' (' + v + ')' : ''), px, by + 3);
    }
    hit.push({ k: 'place', key: 'p' + i, id: op ? op.id : 'p' + i, op, x: px, y: py, r: hr, css: 1 });
    if (q[0] === 'station' && P.pi != null) { const h = hit[hit.length - 1]; if (inPlanet(h, P.pi)) h.weak = 1; }
    if (P.pi != null && q[0] === 'station') {   // v18b: clicking the host planet also picks its station's mission when the planet itself has none
      const o = LY.pl[P.pi], own = y.pl.some((z, zi) => z[1] === P.pi && z[0] !== 'station' && opts.some(w => w.node === g.at && w.pl === zi));
      if (!own) hit.push({ k: 'place', key: 'sp' + i, id: op ? op.id : 'p' + i, op, x: o.x, y: o.y, r: max(28, o.r + 12), css: 1, planet: 1 }); }
  }
  for (const q of LY.gates) { const { id, B, x: gx, y: gy, op, hyper, dead } = q;
    x.save(); x.translate(gx, gy); x.rotate(T * (hyper ? 1.2 : 0.7)); x.strokeStyle = dead ? '#555' : hyper ? '#c890ff' : '#7fd8ff'; x.lineWidth = 2; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(0, 0, 11, k * 2.09, k * 2.09 + 1.4); x.stroke(); } x.restore();
    txt(x, (hyper ? '⟫⟫ ' : '⟫ ') + (B[2] === 'unk' ? 'uncharted' : B[1]), gx, gy + 24, '9px monospace', dead ? '#777' : B[10] ? '#dde' : '#778');
    if (op) { const mine = s.my === op.id; x.strokeStyle = mine ? '#ffd24a' : '#fff'; x.lineWidth = mine ? 3 : 1.6; x.setLineDash([4, 3]); x.lineDashOffset = T * 10; x.beginPath(); x.arc(gx, gy, 17 * (1 + 0.12 * sin(T * 4 + id)), 0, TAU); x.stroke(); x.setLineDash([]); }
    hit.push({ k: 'gate', key: 'g' + id, id, op, unk: B[2] === 'unk', x: gx, y: gy, r: 28, css: 1 }); }
  // v18b: the mission info boxes sit in fixed columns at the sides, joined to their place by a thin leader line; the whole box is clickable
  const hv = GV.hov;
  for (const q of LY.pans) { const c = panelSpr(q.op, q.j), w = c.w, h = c.h, mine = s.my === q.op.id, hot = hv && hv.op === q.op;
    const ex = q.sd ? q.bx : q.bx + w, ey = q.by + h / 2;
    const dxL = q.tx - ex, dyL = q.ty - ey, dL = hypot(dxL, dyL) || 1, tgtP = q.j === 0 && LY.places[q.i] && LY.places[q.i].pi != null ? LY.pl[LY.places[q.i].pi].r + 11 : 18;
    const lx2 = q.tx - (dxL / dL) * min(tgtP, dL * 0.8), ly2 = q.ty - (dyL / dL) * min(tgtP, dL * 0.8);
    x.strokeStyle = mine ? '#ffd24a' : hot ? '#fff' : 'rgba(150,190,230,.5)'; x.lineWidth = mine ? 2.5 : hot ? 2 : 1.1; x.setLineDash(mine ? [] : [4, 4]); x.beginPath(); x.moveTo(ex, ey); x.lineTo(lx2, ly2); x.stroke(); x.setLineDash([]);
    x.drawImage(c, q.bx, q.by, w, h);
    if (hot && !mine) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(q.bx - 1, q.by - 1, w + 2, h + 2); }
    hit.push({ k: 'panel', key: 'c' + q.op.id, id: q.op.id, op: q.op, x: q.bx + w / 2, y: q.by + h / 2, r: h * 0.75, box: [q.bx - 2, q.by - 2, w + 4, h + 4] }); }
  // YOU
  x.save(); x.translate(G.cx + 70, G.cy - 50 - 3 * sin(T * 3)); x.fillStyle = '#7ff'; x.beginPath(); x.moveTo(0, 8); x.lineTo(-7, -6); x.lineTo(7, -6); x.closePath(); x.fill(); x.restore(); txt(x, 'YOU', G.cx + 70, G.cy - 60 - 3 * sin(T * 3), 'bold 10px monospace', '#7ff');
}
// ---- level 2: the SECTOR (star systems + deep-space sites joined by jump lines) ----
function secFit(g, si) { const ns = GAL.nodes.filter(n => n[9] === si); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const n of ns) { x0 = min(x0, n[3]); x1 = max(x1, n[3]); y0 = min(y0, n[4]); y1 = max(y1, n[4]); }
  if (!ns.length) { x0 = 400; x1 = 600; y0 = 200; y1 = 400; } const k = min(760 / max(x1 - x0, 120), 400 / max(y1 - y0, 90), 3.2), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { k, f: (px, py) => [500 + (px - cx) * k, 320 + (py - cy) * k], ns }; }
function secStatic(x, g, s, F) {
  galBg(x); const N = new Map(GAL.nodes.map(n => [n[0], n])), si = GV.sec, sc = g.sec[si] || [si, '?', 0, 0, '?', 0];
  x.globalAlpha = 0.16; x.drawImage(glow(CTL_COL[sc[4]], 300), 200, 20, 600, 600); x.globalAlpha = 1;
  for (const n of F.ns) if (n[2] === 'nebula' && n[10]) { const [px, py] = F.f(n[3], n[4]); x.globalAlpha = 0.55; x.drawImage(glow('#a060ff', 90), px - 90, py - 90); x.drawImage(glow('#ff70c0', 50), px - 20, py - 60); x.globalAlpha = 1; }
  for (const [a, b] of g.e) { const A = N.get(a), B = N.get(b); if (!A || !B) continue; const ia = A[9] === si, ib = B[9] === si; if (!ia && !ib) continue;
    const [ax, ay] = ia ? F.f(A[3], A[4]) : F.f(B[3], B[4]); if (ia && ib) { const [bx, by] = F.f(B[3], B[4]), dark = A[2] === 'unk' || B[2] === 'unk', dead = A[5] === 'destroyed' || B[5] === 'destroyed';
      x.strokeStyle = dead ? 'rgba(120,120,120,.2)' : dark ? 'rgba(90,100,130,.25)' : A[5] === 'free' && B[5] === 'free' ? 'rgba(110,230,255,.45)' : 'rgba(200,180,255,.3)'; x.lineWidth = 1.6; x.setLineDash(dark ? [3, 6] : []); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.setLineDash([]); continue; }
    const O = ia ? B : A, osc = g.sec[O[9]] || [0, '?'], [ox, oy] = F.f(O[3], O[4]), a2 = atan2(oy - ay, ox - ax), ex = clamp(ax + cos(a2) * 150, 30, 970), ey = clamp(ay + sin(a2) * 150, 56, 580);
    x.strokeStyle = 'rgba(200,140,255,.35)'; x.lineWidth = 1.4; x.setLineDash([2, 5]); x.beginPath(); x.moveTo(ax, ay); x.lineTo(ex, ey); x.stroke(); x.setLineDash([]); x.fillStyle = '#c8a0ff'; x.font = '9px monospace'; x.textAlign = 'center'; x.fillText('⟫⟫ ' + osc[1], ex, ey + (ey > ay ? 12 : -6)); }
  for (const n of F.ns) { const [id, name, kind, , , st, fl, , , , vis] = n, [px, py] = F.f(n[3], n[4]), dead = st === 'destroyed';
    if (kind === 'unk') { x.drawImage(glow('#000000', 34), px - 34, py - 34); x.fillStyle = '#2a2c3a'; x.beginPath(); x.arc(px, py, 10, 0, TAU); x.fill(); x.fillStyle = '#667'; x.font = 'bold 12px monospace'; x.textAlign = 'center'; x.fillText('?', px, py + 4); continue; }
    x.globalAlpha = vis === 1 ? 0.6 : 1;
    if (dead) { x.strokeStyle = '#777'; x.lineWidth = 1.5; for (let k = 0; k < 7; k++) { const a = k * 0.9 + id; x.beginPath(); x.moveTo(px + cos(a) * 4, py + sin(a) * 4); x.lineTo(px + cos(a) * (10 + (k % 3) * 5), py + sin(a) * (10 + (k % 3) * 5)); x.stroke(); } }
    else if (n[12]) { const sp = sunSpr(n[12], kind === 'source' ? 14 : 9); x.drawImage(sp, px - sp.width / 2, py - sp.height / 2); for (let k = 0; k < n[13]; k++) { const a = k * 1.3 + id; x.fillStyle = '#9ab'; x.fillRect(px + cos(a) * (16 + k * 3) - 1, py + sin(a) * (16 + k * 3) * 0.5 - 1, 2.4, 2.4); } }
    else { const col = KIND_COL[kind] || '#9cf'; x.drawImage(glow(col, 18), px - 18, py - 18); x.fillStyle = '#fff'; x.font = 'bold 14px monospace'; x.textAlign = 'center'; x.fillText(KIND_ICON[kind] || '●', px, py + 5); }
    x.lineWidth = 2; x.strokeStyle = dead ? '#444' : st === 'free' ? '#5ff0ff' : st === 'razed' ? '#888' : n[14] ? '#a0a6b8' : '#ff4a4a'; x.beginPath(); x.arc(px, py, 21, 0, TAU); x.stroke();
    if (fl & 2) { x.strokeStyle = '#e050ff'; x.setLineDash([2, 3]); x.beginPath(); x.arc(px, py, 25, 0, TAU); x.stroke(); x.setLineDash([]); }
    x.fillStyle = dead ? '#777' : '#e8e0d0'; x.font = (kind === 'source' || kind === 'secret' ? 'bold ' : '') + '10px monospace'; x.textAlign = 'center'; x.fillText((dead ? '✖ ' : '') + name + (vis === 1 ? ' ·last seen' : ''), px, py + 36);
    x.globalAlpha = 1; }
  galHead(x, `${g.g === 2 ? 'SECTOR II · ' : ''}${sc[1] === '?' ? 'Uncharted sector' : sc[1]}`, `${CTL_N[sc[4]]} · ${F.ns.length} star systems in sector · ${F.ns.filter(n => n[2] === 'unk').length} uncharted`);
  galArc(x, g);
}
function secDraw(x, g, s, T, F) {
  const hit = GV.hit, opts = optsOf(), N = new Map(GAL.nodes.map(n => [n[0], n])); hit.length = 0;
  x.setLineDash([8, 6]); x.lineDashOffset = -T * 20; x.lineWidth = 2.5;
  for (const [a, b] of g.e) { if (a !== g.at && b !== g.at) continue; const A = N.get(a), B = N.get(b); if (!A || !B || A[9] !== GV.sec || B[9] !== GV.sec) continue; const [ax, ay] = F.f(A[3], A[4]), [bx, by] = F.f(B[3], B[4]); x.strokeStyle = 'rgba(255,233,160,.7)'; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
  x.setLineDash([]);
  for (const n of F.ns) { const [id, , kind, , , , fl] = n, [px, py] = F.f(n[3], n[4]), op = opts.find(o => o.node === id && o.type !== 'fleet' && !o.local) || opts.find(o => o.node === id && !o.local);
    if (n[11] & 1) { x.fillStyle = '#ff5a4a'; for (let k = 0; k < 3; k++) { const a = T * 0.6 + k * 2.1; x.save(); x.translate(px + cos(a) * 30, py + sin(a) * 18); x.rotate(a + 1.57); x.beginPath(); x.moveTo(0, -5); x.lineTo(4, 4); x.lineTo(-4, 4); x.closePath(); x.fill(); x.restore(); } }
    if (n[11] & 2) { x.fillStyle = '#5ff0ff'; for (let k = 0; k < 2; k++) { const a = -T * 0.8 + k * 3.1; x.save(); x.translate(px + cos(a) * 33, py + sin(a) * 20); x.rotate(a - 1.57); x.beginPath(); x.moveTo(0, -5); x.lineTo(4, 4); x.lineTo(-4, 4); x.closePath(); x.fill(); x.restore(); } }
    if (fl & 1) { x.fillStyle = (T * 3 | 0) % 2 ? '#ffb030' : '#ff5020'; x.font = 'bold 15px monospace'; x.textAlign = 'center'; x.fillText('!', px + 26, py - 16); }
    if (op) { const mine = s.my === op.id; x.strokeStyle = mine ? '#ffd24a' : op.kind === 'main' ? '#ffe9a0' : '#fff'; x.lineWidth = mine ? 3.5 : 2; x.setLineDash([5, 4]); x.lineDashOffset = T * 12; x.beginPath(); x.arc(px, py, 29 * (1 + 0.12 * sin(T * 4 + id)), 0, TAU); x.stroke(); x.setLineDash([]); }
    hit.push({ k: 'node', key: 'n' + id, id, op, unk: kind === 'unk', x: px, y: py, r: 30 }); }
  const A = N.get(g.at); if (A && A[9] === GV.sec) { const [ax, ay] = F.f(A[3], A[4]); x.save(); x.translate(ax, ay - 40 - 3 * sin(T * 3)); x.fillStyle = '#7ff'; x.beginPath(); x.moveTo(0, 8); x.lineTo(-7, -6); x.lineTo(7, -6); x.closePath(); x.fill(); x.font = 'bold 10px monospace'; x.textAlign = 'center'; x.fillText('YOU', 0, -10); x.restore();
    if (g.q) { const [qx, qy] = F.f(g.q[0], g.q[1]), ex = clamp(qx, 40, 960), ey = clamp(qy, 60, 570); galQ(x, ax, ay, ex, ey, T); } }
}
// the hidden base: nothing but a dotted line to a question mark until it is actually found
function galQ(x, ax, ay, qx, qy, T) { x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1.5; x.setLineDash([2, 7]); x.lineDashOffset = -T * 14; x.beginPath(); x.moveTo(ax, ay); x.lineTo(qx, qy); x.stroke(); x.setLineDash([]);
  x.fillStyle = 'rgba(20,20,30,.8)'; x.beginPath(); x.arc(qx, qy, 13, 0, TAU); x.fill(); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 1.2; x.beginPath(); x.arc(qx, qy, 13, 0, TAU); x.stroke(); x.fillStyle = '#fff'; x.font = 'bold 16px monospace'; x.textAlign = 'center'; x.fillText('?', qx, qy + 6); }
// ---- level 3: the GALAXY (a slowly turning spiral; sectors tinted by who controls them, unexplored = dark) ----
function galPos(g) { const S = g.sec, order = S.slice().sort((a, b) => a[2] - b[2]), out = new Map(), rot = GV.T * 0.012;
  order.forEach((sc, i) => { const t = 1 - i / max(1, order.length - 1) * 0.86, arm = sc[3] > 330 ? 1 : 0, a = arm * PI + t * 3.4 * PI * 0.92 + rot, rr = 36 + t * 232; out.set(sc[0], [500 + cos(a) * rr * 1.7, 318 + sin(a) * rr * 1.02]); }); return out; }
function galLevelDraw(x, g, s, T) {
  const hit = GV.hit; hit.length = 0; GV.T = T;
  x.drawImage(galGBG(), 0, 0);   // cached rotation-symmetric glow; the turning is done by the arm stars below (cheap point sprites, no big rotated image)
  { const rot = T * 0.012, cr = cos(rot), sr = sin(rot), A = galArms(); for (let i = 0; i < A.length; i += 4) { const px = A[i], py = A[i + 1]; x.fillStyle = A[i + 3]; x.globalAlpha = A[i + 2]; x.fillRect(500 + (px * cr - py * sr) * 1.7 - 1, 318 + (px * sr + py * cr) * 1.02 - 1, 2.2, 2.2); } x.globalAlpha = 1; }
  const P = galPos(g);
  for (const [a, b] of g.hl) { const A = P.get(a), B = P.get(b), sa = g.sec[a], sb = g.sec[b]; if (!A || !B) continue; const dk = !sa[5] || !sb[5]; x.strokeStyle = dk ? 'rgba(90,90,120,.3)' : 'rgba(200,170,255,.55)'; x.lineWidth = 1.6; x.setLineDash(dk ? [3, 7] : [10, 6]); x.lineDashOffset = -T * 8; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
  x.setLineDash([]);
  for (const sc of g.sec) { const [px, py] = P.get(sc[0]), seen = sc[5], c = CTL_COL[sc[4]];
    if (!seen) { x.globalAlpha = 0.92; x.drawImage(glow('#000000', 62), px - 62, py - 62); x.globalAlpha = 1; x.fillStyle = '#556'; x.font = 'bold 15px monospace'; x.textAlign = 'center'; x.fillText('?', px, py + 5); }
    else { x.globalAlpha = 0.55; x.drawImage(glow(c, 46), px - 46, py - 46); x.globalAlpha = 1; x.strokeStyle = c; x.lineWidth = 2; x.beginPath(); x.arc(px, py, 20, 0, TAU); x.stroke(); x.fillStyle = '#fff'; x.font = 'bold 10px monospace'; x.textAlign = 'center'; x.fillText(sc[1], px, py + 34);  if (sc[6]) { const c9 = cubeSprite(10), c7 = cubeSprite(7); x.drawImage(c9, px + 10, py - 20); x.drawImage(c7, px + 20, py - 9); x.fillStyle = '#5ffff0'; x.font = 'bold 9px monospace'; x.fillText('▣ TESSARINE SPACE', px, py + 45); } }
    if (sc[0] === GV.sec) { x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.arc(px, py, 27, 0, TAU); x.stroke(); }
    hit.push({ k: 'sector', key: 's' + sc[0], id: sc[0], x: px, y: py, r: 30 }); }
  const Y = P.get(g.sec0); if (Y) { x.save(); x.translate(Y[0], Y[1] - 30 - 3 * sin(T * 3)); x.fillStyle = '#7ff'; x.beginPath(); x.moveTo(0, 8); x.lineTo(-7, -6); x.lineTo(7, -6); x.closePath(); x.fill(); x.font = 'bold 10px monospace'; x.textAlign = 'center'; x.fillText('YOU', 0, -10); x.restore();
    if (g.q) { let bs = null, bd = 1e12; for (const sc of g.sec) { const d = (sc[2] - g.q[0]) ** 2 + (sc[3] - g.q[1]) ** 2; if (d < bd) { bd = d; bs = sc[0]; } } const Q = P.get(bs); if (Q) galQ(x, Y[0], Y[1], Q[0] + 26, Q[1] - 22, T); }
    const src = GAL.nodes.find(n => n[0] === g.src), SP = src && P.get(src[9]); if (SP && src[9] !== g.sec0 && g.arc !== 'peace' && g.arc !== 'peace2') { x.strokeStyle = g.arc === 'source' ? 'rgba(120,255,200,.8)' : 'rgba(255,60,220,.4)'; x.lineWidth = 2; x.setLineDash([3, 9]); x.lineDashOffset = -T * 40; x.beginPath(); x.moveTo(Y[0], Y[1]); x.quadraticCurveTo((Y[0] + SP[0]) / 2, min(Y[1], SP[1]) - 90, SP[0], SP[1]); x.stroke(); x.setLineDash([]);
      x.fillStyle = g.arc === 'source' ? '#8fffd0' : '#ff7ae8'; x.font = 'bold 10px monospace'; x.textAlign = 'center'; x.fillText(g.arc === 'source' ? `ALL ${g.al} ALLIED FLEETS READY → THE SOURCE` : 'jump intel → the Source', (Y[0] + SP[0]) / 2, min(Y[1], SP[1]) - 50); } }
  galHead(x, `${g.g === 2 ? 'GALAXY II · ' : ''}${g.gn}`, `The Resistance vs ${g.foe} · boss: ${g.boss} (${g.sp})`);
  x.textAlign = 'left'; x.font = '10px monospace'; let lx = 14; for (const k of ['k', 'r', 'n', 'b', '?']) { x.fillStyle = k === '?' ? '#667' : CTL_COL[k]; const lb = '● ' + CTL_N[k]; x.fillText(lb, lx, 588); lx += x.measureText(lb).width + 14; }
  galArc(x, g);
}
// ---- the warp / hyperjump transition (short, cheap: 70 streaks) ----
function warpDraw(x, T) { const w = GV.warp; if (!w) return; const u = (performance.now() - w.t0) / 1000 / w.d; if (u >= 1) { GV.warp = null; GALS.key = ''; return; }
  const a = u < 0.2 ? u / 0.2 : u > 0.75 ? (1 - u) / 0.25 : 1, col = w.k === 2 ? '200,150,255' : w.k === 3 ? '160,255,220' : '150,210,255'; x.fillStyle = `rgba(2,2,10,${0.97 * a})`; x.fillRect(0, 0, 1000, 620);
  const R = rng(w.seed), sp = u * u * (w.k === 2 ? 1.6 : 1); x.lineCap = 'round';
  for (let i = 0; i < 70; i++) { const an = R() * TAU, r0 = 20 + R() * 380, r1 = r0 + 30 + sp * 900 * (0.4 + R()); x.strokeStyle = `rgba(${col},${a * (0.3 + R() * 0.7)})`; x.lineWidth = 1 + R() * 2; x.beginPath(); x.moveTo(500 + cos(an) * r0, 310 + sin(an) * r0 * 0.7); x.lineTo(500 + cos(an) * r1, 310 + sin(an) * r1 * 0.7); x.stroke(); }
  x.globalAlpha = a * (0.5 + 0.5 * sin(u * PI)); x.drawImage(glow(w.k === 2 ? '#b080ff' : '#9fd8ff', 120), 380, 190); x.globalAlpha = a; x.fillStyle = '#fff'; x.font = 'bold 26px monospace'; x.textAlign = 'center';
  x.fillText((w.k === 2 ? '⟫⟫ HYPERJUMP → ' : w.k === 3 ? '◎ WORMHOLE → ' : '⟫ WARP JUMP → ') + w.name, 500, 318); x.font = '12px monospace'; x.fillText(w.k === 2 ? 'crossing into the ' + w.sec + ' sector' : w.k === 3 ? 'thrown across the galaxy' : 'jump line to the next system', 500, 342); x.globalAlpha = 1; x.lineCap = 'butt'; }
function warpStart(k, name, sec) { GV.warp = { t0: performance.now(), d: k === 2 ? 1.8 : k === 3 ? 1.6 : 1.2, k, name, sec, seed: (random() * 1e6) | 0 }; }
// which options sit on the map (places / gates); anything else (wormhole prompt, odd fleets) keeps a small card below
function mapOps(g, opts) { const on = new Set(); if (!g) return on; const seen = new Set();
  const pls = new Set(); for (const o of opts) if (o.node === g.at && o.pl != null && g.sys && g.sys.pl[o.pl] && !pls.has(o.pl)) { pls.add(o.pl); on.add(o.id); }
  for (const o of opts) if (!o.local && o.node != null && o.node !== g.at && o.type !== 'fleet' && !seen.has(o.node)) { seen.add(o.node); on.add(o.id); }
  for (const o of opts) if (!o.local && o.node != null && o.node !== g.at && !seen.has(o.node)) { seen.add(o.node); on.add(o.id); }
  return on; }
function galDraw(force) {
  const s = lastSnap, g = GAL.gx, c = GAL.cv; if (!c || !g || $('map').classList.contains('hide')) return; const now = performance.now();
  if (g.at !== GV.at) { GV.at = g.at; GV.sec = g.sec0; GV.mode = g.sys ? 'sys' : 'sec'; GALS.key = ''; galBar(); }
  if (GV.mode === 'sys' && !g.sys) GV.mode = 'sec'; if (GV.sec == null || !g.sec[GV.sec]) GV.sec = g.sec0;
  if (GV.pend) { const p = GV.pend; GV.pend = null; warpStart(p[0], p[1], p[2]); }
  if (!force && now - GALS.last < (GV.warp ? 30 : GV.mode === 'gal' ? 400 : GV.mode === 'sys' ? 62 : 50)) return;   // the galaxy turns imperceptibly slowly: ~2.5 redraws/s (hover and clicks redraw at once)
  GALS.last = now;
  GAL.here = GAL.nodes.find(n => n[0] === g.at);
  const [sx, sy] = galSize(), x = c.getContext('2d'), T = now / 1000, F = GV.mode === 'sec' ? secFit(g, GV.sec) : null;
  if (GV.mode === 'gal') { x.setTransform(sx, 0, 0, sy, 0, 0); galLevelDraw(x, g, s || {}, T); }
  else { const key = GV.mode + GV.sec + '|' + c.width;
    if (!GALS.st || GALS.key !== key || GALS.g !== g) { GALS.g = g; if (!GALS.st) GALS.st = document.createElement('canvas'); const st = GALS.st; if (st.width !== c.width || st.height !== c.height) { st.width = c.width; st.height = c.height; }
      const sx2 = st.getContext('2d'); sx2.setTransform(sx, 0, 0, sy, 0, 0); if (GV.mode === 'sys') sysStatic(sx2, g, s || {}); else secStatic(sx2, g, s || {}, F); GALS.key = key; }
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(GALS.st, 0, 0); x.setTransform(sx, 0, 0, sy, 0, 0);
    if (GV.mode === 'sys') sysDraw(x, g, s || {}, T); else secDraw(x, g, s || {}, T, F); }
  const h = GV.hov; if (h && h.box) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(h.box[0] - 1, h.box[1] - 1, h.box[2] + 2, h.box[3] + 2); }
  else if (h) { x.strokeStyle = '#fff'; x.lineWidth = h.op ? 2 : 1; x.beginPath(); x.arc(h.x, h.y, h.op ? h.r + 3 : h.r * 0.8, 0, TAU); x.stroke(); if (h.op && GV.mode === 'sys') { const pn = GV.hit.find(q => q.box && q.op === h.op); if (pn) { x.strokeRect(pn.box[0] - 1, pn.box[1] - 1, pn.box[2] + 2, pn.box[3] + 2); } } }
  if (g.pr === 'jump') {   // the giant wormhole: "Do we go?"
    const cxp = 500, cyp = 300; x.save(); x.globalAlpha = 0.92; x.drawImage(glow('#9a6aff', 240), cxp - 240, cyp - 240); x.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a0 = -T * 1.4 + i * TAU / 12; x.strokeStyle = i % 2 ? 'rgba(180,130,255,.75)' : 'rgba(120,230,255,.6)'; x.lineWidth = 5; x.beginPath(); for (let q = 0; q <= 28; q++) { const f = q / 28, r = 200 * (1 - f) + 18, a = a0 + f * 4.2; q ? x.lineTo(cxp + cos(a) * r, cyp + sin(a) * r * 0.8) : x.moveTo(cxp + cos(a) * r, cyp + sin(a) * r * 0.8); } x.stroke(); }
    x.fillStyle = '#000'; x.beginPath(); x.arc(cxp, cyp, 40, 0, TAU); x.fill(); x.restore();
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = 'bold 30px monospace'; x.fillText('DO WE GO?', cxp, cyp - 220); x.font = '13px monospace'; x.fillStyle = '#d8c8ff'; x.fillText('Peace has broken out. A gigantic wormhole has opened. The whole crew votes below.', cxp, cyp + 240);
  }
  warpDraw(x, T); x.textAlign = 'center';
  const vb = $('galvote'); if (vb && s) {
    const opts = optsOf(), myOp = s.my ? opts.find(o => o.id === s.my) : null;
    const totV = Object.values(s.votes || {}).reduce((a, b) => a + b, 0);
    const vk = (myOp ? myOp.id : '') + '|' + totV + '|' + opts.length;
    if (vb.dataset.k !== vk) {
      vb.dataset.k = vk;
      if (myOp) {
        const M = MTYPES[myOp.type] || { n: myOp.type }, v = (s.votes && s.votes[myOp.id]) || 0;
        vb.style.borderColor = '#ffd24a'; vb.style.background = 'rgba(48,36,8,.95)'; vb.style.color = '#ffe9a0';
        vb.innerHTML = `✓ YOUR VOTE: <span style="color:#fff">${esc9(opLine(myOp))}</span> · ${esc9(M.n)} · <span class="d${myOp.diff}">${DIFFS[myOp.diff].n}</span> · Lv ${myOp.level} · <span style="color:#ffd24a">${v} vote${v === 1 ? '' : 's'}</span>`;
      } else {
        vb.style.borderColor = '#48a'; vb.style.background = 'rgba(14,22,42,.92)'; vb.style.color = '#cfe';
        vb.innerHTML = `👆 CLICK A PLANET OR MISSION BOX TO VOTE · ${opts.length} mission${opts.length === 1 ? '' : 's'} available${totV ? ` · ${totV} crew vote${totV === 1 ? '' : 's'} cast` : ''}`;
      }
    }
  }
}
function v15Frame(dt) { for (let i = FX15.length - 1; i >= 0; i--) { FX15[i].t -= dt; if (FX15[i].t <= 0) FX15.splice(i, 1); } }
const FX15 = [], V15DEMO = [];   // V15DEMO: test-only static enemy shots for the colour screenshot
function v15World(o, T) {   // beams, tracers, lashes
  for (const f of FX15) {
    if (f.k === 'kf') { const a = f.t / 0.22; cx.globalAlpha = a; cx.strokeStyle = famCol('grn', f.v, 0.55, f.p); cx.lineWidth = 2 + f.p * 2; cx.beginPath(); cx.moveTo(f.x1, f.y1); cx.lineTo(f.x2, f.y2); cx.stroke(); cx.globalAlpha = 1; }
    else if (f.k === 'pcch') { const a = 1 - f.t / f.d; cx.save(); cx.globalAlpha = 0.25 + 0.5 * a; cx.strokeStyle = '#ff3030'; cx.lineWidth = 2 + 8 * a; cx.setLineDash([24, 18]); cx.beginPath(); cx.moveTo(f.x, f.y); cx.lineTo(f.x + cos(f.a) * 5000, f.y + sin(f.a) * 5000); cx.stroke(); cx.setLineDash([]); { const gr_ = 120 * a + 20; cx.drawImage(glow('#ff5030', gr_), f.x - gr_, f.y - gr_, gr_ * 2, gr_ * 2); } cx.restore(); }
    else if (f.k === 'pcb') { const a = f.t / 0.7; cx.save(); cx.globalCompositeOperation = 'lighter'; cx.lineCap = 'round'; for (const [w, c] of [[180, 'rgba(255,60,30,.35)'], [90, 'rgba(255,140,60,.7)'], [30, '#fff6d0']]) { cx.globalAlpha = a; cx.strokeStyle = c; cx.lineWidth = w * (0.6 + 0.4 * a); cx.beginPath(); cx.moveTo(f.x1, f.y1); cx.lineTo(f.x2, f.y2); cx.stroke(); } cx.restore(); }
    else if (f.k === 'glash') { const a = f.t / 0.6; cx.globalAlpha = a; cx.strokeStyle = '#d070ff'; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(f.x1, f.y1); const mx = (f.x1 + f.x2) / 2 + sin(f.t * 40) * 40, my = (f.y1 + f.y2) / 2 + cos(f.t * 40) * 40; cx.quadraticCurveTo(mx, my, f.x2, f.y2); cx.stroke(); cx.globalAlpha = 1; }
  }
}
function v15Event(e, s) {
  const k = e[0], nm = n => esc9(String(n || ''));
  if (k === 'kf') { if (FX15.length < 80) FX15.push({ k: 'kf', x1: e[1], y1: e[2], x2: e[3], y2: e[4], p: tierOf(e[5]), v: floor(random() * 12), t: 0.22 }); if (random() < 0.5) sparks(e[3], e[4], 3, '#ff9af0', 120, 0.3, 1.6); return 1; }
  if (k === 'pcch') { FX15.push({ k: 'pcch', x: e[1], y: e[2], a: e[3], d: e[4], t: e[4] }); if (gate('pcch', 500)) tone(60, 2.0, 'sawtooth', 0.09, 900); return 1; }
  if (k === 'pcb') { FX15.push({ k: 'pcb', x1: e[1], y1: e[2], x2: e[3], y2: e[4], t: 0.7 }); shake = max(shake, 22); flash = 0.4; flashC = '#ff6030'; noise(1.2, 0.3, 3000, 60, 'lowpass'); tone(50, 1.2, 'sawtooth', 0.2, 25); return 1; }
  if (k === 'crush') { ring(e[1], e[2], e[3], 60, 1.0, '#ffb040', 10); ring(e[1], e[2], e[3] * 0.7, 40, 0.8, '#ff4020', 6); shake = max(shake, 10); tone(45, 1.0, 'sine', 0.2, 20); return 1; }
  if (k === 'spore') { sparks(e[1], e[2], 30, '#d070ff', 260, 0.7, 2.6); tone(300, 0.4, 'triangle', 0.06, 90); return 1; }
  if (k === 'glash') { FX15.push({ k: 'glash', x1: e[1], y1: e[2], x2: e[3], y2: e[4], t: 0.6 }); toast('🕸 GRAVITY LASH: the Empress drags you in', '#d8a0ff'); tone(140, 0.5, 'sawtooth', 0.08, 50); return 1; }
  if (k === 'wreloc') { banner('WORMHOLE JUMP<br><span style="font-size:.45em">thrown across the galaxy to ' + nm(e[2]) + ' · new neighbours, new dangers</span>', 3); feedAdd('◎ Wormhole relocated the crew to ' + nm(e[2]), 'w'); return 1; }
  if (k === 'liberate') { feedAdd('✊ ' + nm(e[2]) + ' liberated from the Kingdom', 'i'); tone(660, 0.3, 'triangle', 0.06, 990); return 1; }
  if (k === 'nodelost') { feedAdd('✖ ' + nm(e[2]) + ' fell back to the Kingdom', 'w'); toast('✖ ' + nm(e[2]) + ' was lost to the Kingdom', '#f88'); tone(300, 0.4, 'square', 0.05, 120); return 1; }
  if (k === 'threat') { feedAdd('⚠ The Kingdom is counter-attacking ' + nm(e[2]) + ': defend it or lose it', 'w'); return 1; }
  if (k === 'infest' || k === 'spread') { feedAdd('🌀 The Space ' + nm(e[3]) + ' ' + (k === 'infest' ? 'infested ' : 'spread to ') + nm(e[2]), 'w'); return 1; }
  if (k === 'suppress') { feedAdd('🛡 Kingdom purge fleets suppressed the creatures at ' + nm(e[2]), 'i'); return 1; }
  if (k === 'cleanse') { feedAdd('✔ ' + nm(e[2]) + ' is free of creatures', 'i'); return 1; }
  if (k === 'basefound') { banner('SECRET BASE FOUND<br><span style="font-size:.45em">' + nm(e[1]) + ': they are building a ' + nm(e[2]) + '. Raid it before it is armed</span>', 3.6); tone(220, 0.8, 'sawtooth', 0.08, 880); return 1; }
  if (k === 'baseraid') { banner('SECRET BASE DESTROYED<br><span style="font-size:.45em">' + nm(e[1]) + ' will never fire</span>', 3); return 1; }
  if (k === 'bossflee') { banner('THE BOSS FLED!<br><span style="font-size:.45em">to his base at ' + nm(e[1]) + ' · his CRUSADE begins: the ' + nm(e[2]) + ' will destroy planets and whole suns every jump until you stop him</span>', 4.4); SFX.alarm(); return 1; }
  if (k === 'pkill') { feedAdd('💥 ' + nm(e[3]) + ' (' + nm(e[2]) + ') was shattered by the ' + nm(e[4]), 'w'); toast('💥 The crusade shattered ' + nm(e[3]), '#f66'); noise(1.2, 0.18, 1500, 40, 'lowpass'); return 1; }
  if (k === 'warp') { GV.pend = [e[1], e[3], (GAL.gx && GAL.gx.sec && GAL.gx.sec[e[4]] && GAL.gx.sec[e[4]][1]) || 'next']; if (e[1] === 2) tone(120, 1.2, 'sawtooth', 0.05, 900); return 1; }
  if (k === 'pdestroy') { const W_ = e[4] ? 'the whole ' + nm(e[2]) + ' system (sun and all)' : nm(e[2]); feedAdd('💥 ' + W_ + ' was DESTROYED by the ' + nm(e[3]), 'w'); toast('💥 ' + W_ + ' destroyed by the ' + nm(e[3]), '#f66'); if (e[4]) { flash = 0.25; flashC = '#ffb060'; } noise(1.4, 0.2, 1500, 40, 'lowpass'); return 1; }
  if (k === 'cannondown') { banner('SUPERWEAPON DESTROYED<br><span style="font-size:.45em">the ' + nm(e[1]) + ' is gone and the boss is beaten. Now: the Source</span>', 4); return 1; }
  if (k === 'bossdown') { banner('THE BOSS IS DEFEATED<br><span style="font-size:.45em">his secret base is already rubble. Rally the fleets for the Source</span>', 3.6); return 1; }
  if (k === 'fstand') { banner('FINAL STAND<br><span style="font-size:.45em">' + e[2] + ' allied fleets fly with you</span>', 3); return 1; }
  if (k === 'armada') { banner('THE ARMADA ARRIVES<br><span style="font-size:.45em">' + e[1] + ' allied fleets are already cutting down the swarm</span>', 3.2); return 1; }
  if (k === 'empress') { banner("EMPRESS VYX'TAL<br><span style=\"font-size:.45em\">Sylith Hive-Throne · spiral spores · gravity lash</span>", 3.4); tone(90, 1.4, 'sawtooth', 0.1, 260); return 1; }
  if (k === 'pcbase') { toast('☠ The superweapon prototype is here: destroy it before it is armed', '#ff8a6a'); return 1; }
  if (k === 'peace') { banner(e[1] === 1 ? 'PEACE BREAKS OUT<br><span style="font-size:.45em">the Wicked Kingdom has fallen… and a gigantic wormhole opens</span>' : 'PEACE ACROSS TWO GALAXIES<br><span style="font-size:.45em">the Sylith Hive-Empire has fallen</span>', 5); musicStinger('win'); return 1; }
  if (k === 'gjump') { banner('GALAXY II<br><span style="font-size:.45em">' + nm(e[2]) + ' · everything is harder here</span>', 4.5); flash = 1; flashC = '#b080ff'; return 1; }
  if (k === 'gstay') { toast('☮ The crew stays. The wormhole will wait.', '#bdf'); return 1; }
  return 0;
}
// sprites for the v15 enemies and allied warships
ESPR.pcannon = (g, R) => { const r = 480; const gr = g.createRadialGradient(-140, -140, 30, 0, 0, r); gr.addColorStop(0, '#b8bec6'); gr.addColorStop(0.7, '#4a5058'); gr.addColorStop(1, '#1c1f24'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = '#2a2e34'; g.lineWidth = 6; for (let i = 1; i < 5; i++) { g.beginPath(); g.arc(0, 0, r * i / 5, 0, TAU); g.stroke(); } for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.beginPath(); g.moveTo(cos(a) * 120, sin(a) * 120); g.lineTo(cos(a) * r, sin(a) * r); g.stroke(); }
  greeble(g, R, 500, -r * 0.7, r * 0.7, -r * 0.7, r * 0.7); g.fillStyle = '#16181c'; g.fillRect(0, -70, r + 20, 140); g.fillStyle = '#5a6068'; g.fillRect(40, -54, r - 30, 108); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#ff5a30' : '#ffb060'; g.fillRect(70 + i * 44, -60, 10, 120); }
  const cg = g.createRadialGradient(0, 0, 10, 0, 0, 150); cg.addColorStop(0, '#fff6d0'); cg.addColorStop(0.3, '#ff7030'); cg.addColorStop(1, 'rgba(120,20,10,0)'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 150, 0, TAU); g.fill(); };
ESPR.suncrusher = (g, R) => { const A = 760, B = 300; const gr = g.createLinearGradient(0, -B, 0, B); gr.addColorStop(0, '#3a2a40'); gr.addColorStop(0.5, '#8a6a90'); gr.addColorStop(1, '#2a1a30'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, A, B, 0, 0, TAU); g.fill();
  g.strokeStyle = '#1a1020'; g.lineWidth = 5; for (let i = -6; i <= 6; i++) { g.beginPath(); g.ellipse(0, 0, A * (1 - abs(i) / 8), B, 0, 0, TAU); g.stroke(); } greeble(g, R, 700, -A * 0.85, A * 0.85, -B * 0.7, B * 0.7, 'rgba(0,0,0,.35)', 'rgba(255,200,255,.18)');
  for (const sx of [-1, 1]) { g.fillStyle = '#20141e'; g.beginPath(); g.moveTo(A * 0.9 * sx, -60); g.lineTo(A * 1.04 * sx, 0); g.lineTo(A * 0.9 * sx, 60); g.closePath(); g.fill(); }
  const cg = g.createRadialGradient(0, 0, 10, 0, 0, 200); cg.addColorStop(0, '#fff'); cg.addColorStop(0.25, '#ffd24a'); cg.addColorStop(0.6, 'rgba(255,120,30,.5)'); cg.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 200, 0, TAU); g.fill(); };
ESPR.empress = (g, R) => { const A = 270, B = 190;   // Sylith: crystalline insectoid hive-throne
  for (let i = 0; i < 6; i++) { const a = PI * 0.25 + i * PI * 0.1; for (const sy of [-1, 1]) { g.strokeStyle = '#5a2a70'; g.lineWidth = 16 - i; g.beginPath(); g.moveTo(cos(a) * 60, sy * sin(a) * 60); g.quadraticCurveTo(cos(a) * 220, sy * sin(a) * 260, cos(a + 0.6) * 300 - 120, sy * sin(a) * 250); g.stroke(); } }
  const gr = g.createRadialGradient(-60, -40, 10, 0, 0, A); gr.addColorStop(0, '#ffd0ff'); gr.addColorStop(0.35, '#b050e0'); gr.addColorStop(0.75, '#4a1a6a'); gr.addColorStop(1, '#1a0828'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, A * 0.82, B * 0.78, 0, 0, TAU); g.fill();
  for (let i = 0; i < 26; i++) { const a = R() * TAU, d = R() * 0.7, x = cos(a) * A * d, y = sin(a) * B * d, s = 10 + R() * 22; g.fillStyle = R() < 0.5 ? 'rgba(120,255,240,.7)' : 'rgba(255,120,255,.65)'; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.4, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.4, y); g.closePath(); g.fill(); }
  g.fillStyle = '#2a0a3a'; g.beginPath(); g.ellipse(A * 0.62, 0, 70, 50, 0, 0, TAU); g.fill(); for (const sy of [-1, 1]) { g.fillStyle = '#7ffff0'; g.beginPath(); g.arc(A * 0.7, sy * 22, 11, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(A * 0.72, sy * 20, 4, 0, TAU); g.fill(); }
  g.strokeStyle = '#d090ff'; g.lineWidth = 6; for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(A * 0.78, sy * 30); g.quadraticCurveTo(A * 1.0, sy * 70, A * 0.95, sy * 120); g.stroke(); } };
ESIZE.pcannon = [1080, 1080]; ESIZE.suncrusher = [1600, 660]; ESIZE.empress = [640, 560];
ASPR.aw = () => playerSprite(2);

window.TSS = { v18: { VOICE, VSET, vSet, CO, BK, bark, callout, get dlg() { return dlg; }, get commT() { return commT; } }, get view() { return { lv: QUAL.lv, dpr: DPR, bw: cv.width, bh: cv.height, W, H }; }, setQual(l, lock) { applyQual(l); QUAL.lock = !!lock; }, worldToScreen(x, y) { return [(x - camX) * Z + W / 2, (y - camY) * Z + H / 2]; }, planet: planetCanvas, PK, send, get snap() { return lastSnap; }, get bolts() { return bolts; }, get cur() { return cur; }, me, get camZ() { return Z; }, setZ(v) { Z = v; }, setUp(t) { upTree = t; renderUp(); }, get fps() { return fps; }, get qual() { return QUAL; }, v13Suicide, v14: V14T, v15: { famCol, tierOf, famOfKind, GAL, galDraw, GV, sysLayout, galPt, galZoom, galLevel, warpStart, PF, mapOps, demo(rows) { V15DEMO.length = 0; V15DEMO.push(...(rows || [])); } } };
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button, .pn, .nd, .mc, .ab'); if (b && SFX.ui) SFX.ui(); }, true);
})();
