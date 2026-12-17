'use strict';
// Spacebelts Optional v18: ion bolts crack pearl (Vael) shields, bite holes get patched, the Vexil cube race (laser/ion only),
// stronger gravity wells + wormhole pull, real barrel roll i-frames, the pilot's Bulwark front shield.
module.exports = function install(Room, H) {
  const { D, ETYPES, clamp, rnd, pick } = H;
  const V18 = D.V18, isCube = e => ETYPES[e.type] && ETYPES[e.type].cube;
  const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round } = Math;
  const P = Room.prototype, DT = 1 / 30;
  const W = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  const REPAIR = D.ROLES.indexOf('repair'), PILOT = D.ROLES.indexOf('pilot'), BW = D.V18.BULW;
  const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
  // ---- pearl shields: ion bolts now crack them too (bombs, missiles and ion cannons; lasers bounce) ----
  W('ionEnemy', function (o, e, b) { if (!e.refl) return o.call(this, e, b); try { this._ionR = 1; return o.call(this, e, b); } finally { this._ionR = 0; } });
  W('damageEnemy', function (o, e, port, dmg, x) {
    if (!e.dead && isCube(e) && (x || this._x) && !this._ionR) { e.dfl = (e.dfl || 0) + 1; this.ev('cdf', round(e.x), round(e.y), e.id); return; }   // the Tessarine Lattice: rockets, missiles, bombs deflect
    return o.call(this, e, port, dmg, x || (this._ionR ? 1 : x)); });
  // ion cannons hurt cubes (laser + ion only race)
  W('ionEnemy', function (o, e, b) { const r = o.call(this, e, b); if (isCube(e) && !e.dead) { try { this._ionR = 1; this.damageEnemy(e, -1, V18.ION_DMG * (1 + 0.08 * ((this.mission && this.mission.level) || 1))); } finally { this._ionR = 0; } } return r; });
  // ---- bite holes (the black chunks on the hull): the repair crew patches one every 7 s while the hull is above 70%; Spot Weld patches one at once ----
  P.v18Eaten = function () { for (const e of this.enemies) if (!e.dead && e.lat && e.lt === 0) return true; return false; };   // can't patch while something is still chewing
  P.v18Bites = function () {
    const s = this.ship; if (!s.bites || !s.bites.length || s.dead) { this._bp = 0; return; }
    if (this.up(REPAIR) && s.hull > s.hm * 0.7 && !this.v18Eaten()) { this._bp = (this._bp || 0) + DT; if (this._bp >= 7) { this._bp = 0; s.bites = s.bites.slice(1); this.ev('bpatch', s.bites.length); } } else this._bp = 0;
  };
  W('useAbility', function (o, i, slot) { const A = this.abilityOf(i, slot), seat = this.seats[i], c0 = A && seat ? seat.cd[A[0]] || 0 : 0; const r = o.call(this, i, slot);
    const s = this.ship; if (A && A[0] === 'weld' && (seat.cd.weld || 0) > c0 && s.bites && s.bites.length && !this.v18Eaten()) { s.bites = s.bites.slice(1); this.ev('bpatch', s.bites.length); } return r; });
  W('step', function (o) { o.call(this); if (this.phase === 'mission' && this.mission) { try { this.v18Tick(); } catch (err) { console.error('v18Tick', err); } } });
  // ---- the Tessarine Lattice: compound ships shed blocks as they are damaged; some blocks reactivate as cubelets ----
  P.v18Cubes = function () {
    let n = 0;
    for (const e of this.enemies) { if (e.dead || !isCube(e)) continue; n++; const B = V18.BLOCKS[e.type] || 1; if (B <= 1) continue;
      const nb = Math.max(1, Math.ceil(e.hp / e.mhp * B)); if (e.nb == null) e.nb = B;
      while (e.nb > nb) { e.nb--; const a = random() * 2 * PI, d = e.r * 0.8, bx = e.x + cos(a) * d, by = e.y + sin(a) * d; this.ev('cblk', e.id, round(bx), round(by), e.nb);
        if (random() < 0.35 && (this._cubeN || 0) < 10 && this.phase === 'mission') { const c = this.addEnemy(V18.CUBE, bx, by, e.L, e.fac, true); c.rush = 1; c.vx = cos(a) * 160; c.vy = sin(a) * 160; } } }
    this._cubeN = n;
  };
  W('spawnWave', function (o, L, w, fac, anchor, opt) {
    const n0 = this.enemies.length; o.call(this, L, w, fac, anchor, opt); const M = this.mission;
    if (fac === 'cre' || fac === 'neu' || !M || L < V18.FROM_L) return;
    const pr = M.tess ? V18.SECTOR_P : min(0.32, 0.08 + 0.03 * (L - V18.FROM_L)); if (random() >= pr) return;
    const sp = this.enemies[n0] || this.ship, ax = sp.x + rnd(-200, 200), ay = sp.y + rnd(-200, 200); this.v18SpawnCubes(L, fac, ax, ay, M.tess ? 1.6 : 1);
  });
  P.v18SpawnCubes = function (L, fac, x, y, k) {
    const out = [], nC = Math.round((2 + floor(random() * (1 + L / 4))) * k); for (let i = 0; i < nC; i++) out.push(this.addEnemy(V18.CUBE, x + rnd(-150, 150), y + rnd(-150, 150), L, fac));
    if (L >= 5 && random() < 0.55 * k) out.push(this.addEnemy(V18.CUBEGUARD, x + rnd(-120, 120), y + rnd(-120, 120), L, fac));
    if ((L >= 7 || (k > 1 && L >= 5)) && random() < 0.3 * k) out.push(this.addEnemy(V18.CUBEHULK, x + rnd(-100, 100), y + rnd(-100, 100), L, fac));
    for (const e of out) e.rush = 1; this.ev('cube', round(x), round(y)); return out;
  };
  // v19: in a single-sector Star Map, 2 non-starting systems are Tessarine space (heavy cube presence)
  W('genGalaxy', function (o, g) { const r = o.call(this, g); const G = r; if (G && G.nodes) {
      const c = G.nodes.filter(n => n.id !== G.at && n.kind !== 'haven' && n.kind !== 'source' && n.id !== G.base && n.col >= 2);
      const pool = c.length ? c : G.nodes.filter(n => n.id !== G.at && n.kind !== 'source');
      for (let k = 0; k < Math.min(2, pool.length); k++) { const ix = floor(random() * pool.length); pool.splice(ix, 1)[0].tess = 1; } } return r; });
  W('startMission', function (o, m) { o.call(this, m); const M = this.mission, G = this.gal; if (M && G && M.node != null && G.nodes[M.node] && (G.nodes[M.node].tess || (G.secs[G.nodes[M.node].sec] && G.secs[G.nodes[M.node].sec].tess))) M.tess = 1; });
  W('snapshot', function (o) { const out = o.call(this); const G = this.gal; if (out && out.gx && out.gx.sec && G && G.secs) for (const row of out.gx.sec) { const sc = G.secs[row[0]]; if (sc && sc.tess && row[5]) row[6] = 1; }
    if (out && this.mission && this.mission.tess) out.tess = 1;
    if (out && out.sh && this.worm && this.ship.wp) out.sh.wp = this.ship.wp;
    if (out && out.sh) { const s = this.ship; if (s.rollT > 0) out.sh.rl = [s.rollS, s.rollN, Math.round((V18.ROLL_T - s.rollT) * 100) / 100]; if (s.bulw > 0) out.sh.bw = Math.round(s.bulw * 10) / 10; } return out; });
  W('v13Dev', function (o, m, c) {
    if (m.op === 'dmg') { const e = this.enemies.find(q => q.id === m.id && !q.dead); if (e) { if (m.x) this.damageEnemy(e, -1, +m.v || 10, 1); else this.damageEnemy(e, -1, +m.v || 10); } return true; }
    if (m.op === 'welldemo') { const s = this.ship, wx = s.x + 520, wy = s.y; this.wells.push({ x: round(wx), y: round(wy), R: WELL.R });
      for (let k = 0; k < 3; k++) { const e = this.addEnemy(D.V13.POTATO, wx + 200 + k * 60, wy - 220 + k * 160, 5, 'neu', true); e.st = 0; }
      for (let k = 0; k < 3; k++) { const c = this.addEnemy(D.V13.CRE, wx - 150 + k * 120, wy + 260, 5, 'cre', true); c.race = 0; }
      for (let k = 0; k < 10; k++) { const a = -0.5 + k * 0.1; this.pp.push({ id: this.id(), x: s.x + 40, y: s.y, vx: cos(a) * 520, vy: sin(a) * 520, spd: 520, home: 0, tgt: null, dmg: 3, life: 4, k: 'dart', splash: 0 }); }
      return true; }
    if (m.op === 'big') { const P = this.T(m.r | 0); if (P) { P.b = P.b || {}; P.b[m.id] = 1; } return true; }
    if (m.op === 'cubes') { const s = this.ship; this.v18SpawnCubes(m.L || 8, 'dom', s.x + 500, s.y, m.k || 1.6); return true; }
    return o.call(this, m, c); });
  // ---- gravity wells (and wormholes): anything explosive that enters the field is captured and spirals into the core; never escapes ----
  const WELL = D.WELL, WP = V18.WORM_PULL, ORD = q => q;
  P.v18Cap = function (q, cx, cy, R, core, tag) {   // returns true when q reaches the core
    const dx = cx - q.x, dy = cy - q.y, d = hypot(dx, dy) || 1; if (!q.wcap) { if (d >= R) return false; q.wcap = tag; q.wsp = random() < 0.5 ? 1 : -1; }
    if (d < core) { this.ev('wsw', round(q.x), round(q.y)); return true; }
    const f = 1 - min(1, d / R), vr = 200 + 760 * f, vt = (150 + 330 * f) * q.wsp;
    q.vx = dx / d * vr - dy / d * vt; q.vy = dy / d * vr + dx / d * vt; q.home = 0; q.tg = null; q.tgt = null; q.tx = cx; q.ty = cy;
    if (d > R) { q.x = cx - dx / d * R; q.y = cy - dy / d * R; }   // can't climb back out
    if (q.life != null && q.life < 0.6) q.life = 0.6;   // it falls in rather than fizzling at the rim
    q.x += q.vx * DT * 0.35; q.y += q.vy * DT * 0.35; return false;
  };
  P.wellPull = function (q, mul) { for (const w of this.wells) { if (q.wcap && q.wcap !== w) continue; if (this.v18Cap(q, w.x, w.y, w.R, WELL.core, w)) return true; if (q.wcap === w) return false; } return false; };
  P.v18Neutrals = function (cx, cy, R, core, k) {   // neutral bugs / potatoes / creatures get dragged in and swallowed
    for (const e of this.enemies) { if (e.dead || e.warp > 0 || !(e.fac === 'neu' || e.fac === 'cre') || ETYPES[e.type].mp || e.type === D.V13.HIVE || e.lat) continue; const dx = cx - e.x, dy = cy - e.y, d = hypot(dx, dy) || 1; if (d >= R) continue;
      if (d < core + e.r * 0.3) { e.dead = 1; this.ev('wsuck', round(e.x), round(e.y)); continue; } const pv = (90 + 620 * (1 - d / R) ** 1.2) * k * DT; e.x += dx / d * min(d, pv); e.y += dy / d * min(d, pv); e.wpl = 1; }
  };
  P.v18Wells = function () { for (const w of this.wells) this.v18Neutrals(w.x, w.y, w.R, WELL.core, 1);
    const W_ = this.worm; if (!W_) return; const R = W_.R * V18.WORM_ORD, C = V18.WORM_CORE;
    for (const L of [this.pp, this.bombs, this.mines]) for (const q of L) if (!q.dead && this.v18Cap(q, W_.x, W_.y, R, C, W_)) q.dead = 1;
    for (const b of this.eb) if (!b.dead && (b.t === 1 || b.t === 2) && this.v18Cap(b, W_.x, W_.y, R, C, W_)) b.dead = 1;
  };
  // ---- wormhole vs the ship: the pull grows toward the core; the engines (top speed incl. afterburner) decide whether you can climb out ----
  P.v18WormShip = function (w) {
    const s = this.ship, dx = w.x - s.x, dy = w.y - s.y, d = hypot(dx, dy) || 1; if (d > w.R) { s.wp = null; return false; } if (d < V18.WORM_CORE) return true;
    const pv = WP[0] + WP[1] * (1 - d / w.R) ** WP[2], eng = (s.maxSp || 300) * (s.lock > 0 ? 0.25 : 1) * (s.burn > 0 && s.lock <= 0 ? 1.8 : 1);
    s.x += dx / d * pv * DT; s.y += dy / d * pv * DT; s.wp = [round(pv), round(eng), round(d)];
    if (!this._wWarn && pv > eng * 0.6) { this._wWarn = 1; this.ev('wpull', round(pv), round(eng)); } return false;
  };
  // ---- barrel roll: a real 360-degree spiral (0.9 s) with slightly longer i-frames (0.95 s, was 0.7) ----
  W('useAbility', function (o, i, slot) { const A = this.abilityOf(i, slot), s = this.ship, seat = this.seats[i], c0 = A && seat ? seat.cd[A[0]] || 0 : 0;
    if (A && A[0] === 'bulwark') { if (s.dead || !this.up(i) || c0 > 0) return; seat.cd.bulwark = D.ABIL.bulwark.cd * A[1] * (1 - this.S(i, 'cdr')); seat.cdm = seat.cdm || {}; seat.cdm.bulwark = seat.cd.bulwark; s.bulw = BW.t; this.ev('bulw', 1); return; }
    const r = o.call(this, i, slot);
    if (A && A[0] === 'roll' && (seat.cd.roll || 0) > c0) { s.inv = max(s.inv, V18.ROLL_INV + this.S(i, 'rollInv')); s.rollS = s.roll >= 0 ? 1 : -1; s.rollT = V18.ROLL_T; s.rollN = (s.rollN || 0) + 1; }
    return r; });
  // ---- Bulwark Shield (pilot, bought as a pilot upgrade): blocks ALL damage from the front arc for 5 s ----
  W('abilityList', function (o, i) { const out = o.call(this, i); if (i === PILOT && this.big(PILOT, 'b_bulwark')) out.push(['bulwark', 1]); return out; });
  P.inBulw = function (x, y) { const s = this.ship; return s.bulw > 0 && abs(wrap(atan2(y - s.y, x - s.x) - s.a)) <= BW.arc; };
  W('hitShip', function (o, x, y, h, st, b) { if (this.inBulw(x, y)) { this.ev('bwb', round(x), round(y)); return; } return o.call(this, x, y, h, st, b); });
  W('chewTarget', function (o, e, tg, dps) { if (tg === this.ship && this.inBulw(e.x, e.y)) return; return o.call(this, e, tg, dps); });
  P.v18Ship = function () {
    const s = this.ship; if (s.rollT > 0) s.rollT = max(0, s.rollT - DT);
    if (s.bulw > 0) { s.bulw = max(0, s.bulw - DT); const R = (this.geo ? this.geo().hr : 60) + BW.r;
      for (const b of this.eb) { if (b.dead) continue; const dx = b.x - s.x, dy = b.y - s.y; if (dx * dx + dy * dy < R * R && this.inBulw(b.x, b.y)) { b.dead = 1; this.ev('x', b.id); this.ev('bwb', round(b.x), round(b.y)); } }
      if (s.bulw <= 0) this.ev('bulw', 0); }
    // bot pilots raise it when shots pour in from the front
    const seat = this.seats[PILOT]; if (seat && !seat.human && this.big(PILOT, 'b_bulwark') && !(seat.cd.bulwark > 0) && !(s.bulw > 0)) { let n = 0; for (const b of this.eb) if (!b.dead && (b.x - s.x) ** 2 + (b.y - s.y) ** 2 < 330 * 330 && this.inBulw0(b.x, b.y)) n++; if (n >= 4) { const k = this.abilityList(PILOT).findIndex(A => A[0] === 'bulwark'); if (k >= 0) this.useAbility(PILOT, k); } }
  };
  P.inBulw0 = function (x, y) { const s = this.ship; return abs(wrap(atan2(y - s.y, x - s.x) - s.a)) <= BW.arc; };
  P.v18Tick = function () { this.v18Ship(); this.v18Bites(); this.v18Cubes(); if (this.wells.length || this.worm) this.v18Wells(); };
};
