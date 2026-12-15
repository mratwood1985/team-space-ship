'use strict';
// Spacebelts Optional v13: reflective Vael race, anti-overscaling balance, kamikaze family + volatile big ships, mega ships,
// asteroid-cloaked space potatoes, hyperspace creature races + extermination timeline, wormholes, ionic storms, sun missions, Fleet Assault.
module.exports = function install(Room, H) {
  const { D, ETYPES, DIFFS, DT, rnd, pick, clamp, wrap, d2, KAMI, BOLT_SPD } = H;
  const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round, sqrt } = Math;
  const V = D.V13, P = Room.prototype, PILOT = 0, GUNR = 1, REPAIR = 2, ENG = 3, SHIELD = 4, GUNL = 5;
  const RA = ['Gor', 'Vex', 'Mun', 'Sk', 'Bl', 'Zur', 'Thr', 'Kr', 'Ool', 'Snag', 'Gl', 'Mor', 'Quo', 'Fl'], RB = ['oo', 'ab', 'ib', 'ek', 'um', 'orp', 'ax', 'ilt', 'unk', 'izz'], RC = ['lings', 'oids', 'worms', 'mites', 'gulpers', 'maws', 'grubs', 'nids', 'slugs'];
  const RCOL = ['#ff5ad8', '#7dff5a', '#ffb347', '#5ad8ff', '#c08bff', '#ff6a5a'];
  const raceName = () => { const n = pick(RA) + pick(RB) + pick(RC); return n[0].toUpperCase() + n.slice(1); };
  const W = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  const isNeutral = e => e.fac === 'neu' || e.fac === 'cre';

  P.v13Init = function () { if (this.races) return; const c = RCOL.slice().sort(() => random() - 0.5); this.races = [0, 1, 2].map(i => ({ name: raceName(), col: c[i], seen: 0, ext: 0 })); this.bal = 1; };
  W('resetCampaign', function (o) { this.races = null; this.v13Init(); return o.call(this); });

  // ---------- 2. anti-overscaling: enemies adapt to the crew's real firepower ----------
  P.v13Power = function () {
    const S = (i, k) => this.S(i, k); let p = 0;
    for (const g of [GUNL, GUNR]) p += (1 + S(g, 'dmg')) * (1 + S(g, 'rof')) * (1 + S(g, 'crit')) * (this.big(g, 'b_twin') ? 2 : 1);
    p += (1 + S(PILOT, 'nDmg')) * (1 + S(PILOT, 'nRate')) * (1 + S(PILOT, 'crewRof'));
    let nP = 0; for (let r = 0; r < 6; r++) for (let sl = 0; sl < this.mk; sl++) { const q = this.ports[r][sl]; if (q) nP += 1 + 0.12 * (q.lv || 0) + (sl === 2 ? 0.6 : 0); }
    p += 0.55 * nP + 0.35 * this.mk + 0.25 * (1 + S(REPAIR, 'dDmg')) * (1 + S(REPAIR, 'drones')) + 0.2 * (1 + S(ENG, 'bombDmg'));
    p += 0.15 * (this.shieldMax() / D.SHIELD_HP0 - 1) + 0.15 * ((this.ship ? this.ship.hm : 40) / 40 - 1);
    return p;
  };
  P.v13Base = L => 3.25 * (1 + 0.14 * (L - 1));   // what a normally-upgraded crew has at mission level L
  P.v13Bal = function () { const L = this.mission ? this.mission.level : 1; this.pwr = this.v13Power(); this.bal = max(1, this.pwr / P.v13Base(L)); return this.bal; };

  W('addEnemy', function (o, type, x, y, L, fac, instant, bs) {
    const e = o.call(this, type, x, y, L, fac, instant, bs), T = ETYPES[type], M = this.mission;
    if (T.fix) { e.sc = 1; e.pk = 1; if (type !== 10) e.r = T.r; }
    if (T.refl) { e.refl = 1; e.sh = e.shm = T.sh * (1 + 0.12 * (L - 1)); }
    if (T.neutral) e.fac = 'neu';
    const b = (this.bal || 1) * (M && M.dmul || 1) * (M && M.hiveX && type === V.CRE ? 2.5 : 1);
    if (b !== 1 && type !== 10) { e.hp *= b; e.mhp *= b; e.sh *= b; e.shm *= b; if (e.ports) for (const p of e.ports) { p.hp *= b; p.mhp *= b; } }
    if (KAMI.has(type)) e.vol = 1;
    else if (T.sz >= 2 && T.mp && T.spd > 0 && L >= 5 && random() < 0.3) e.vol = 1;   // 3: big ships fitted with volatile cores
    if (T.mega) e.vol = 1;
    return e;
  });
  W('fireEB', function (o, x, y, ang, w, tg, L, extra) {
    const n0 = this.eb.length; o.call(this, x, y, ang, w, tg, L, extra); const M = this.mission, f = sqrt(this.bal || 1) * (M && M.dmul || 1);
    if (f !== 1) for (let i = n0; i < this.eb.length; i++) this.eb[i].dm = (this.eb[i].dm || 1) * f;
  });
  W('spawnWave', function (o, L, w, fac, anchor, opt = {}) {
    const M = this.mission; if (M && M.emul) opt = Object.assign({}, opt, { budget: round((opt.budget || min(26, 2 + Math.ceil(L * 0.9) + floor(w * 1.5))) * M.emul) });
    const n0 = this.enemies.length; o.call(this, L, w, fac, anchor, opt);
    // 1 + 3: the Vael reflector race shows up slowly from level 4, more often later; the kamikaze family mixes in from level 5
    if (fac !== 'cre' && fac !== 'neu') {
      const sp = this.enemies[n0] || this.ship, pr = L < 4 ? 0 : min(0.85, 0.12 + 0.07 * (L - 4)), nV = random() < pr ? 1 + floor(random() * min(5, 1 + L / 4)) : 0;
      for (let i = 0; i < nV; i++) { const e = this.addEnemy(L >= 9 && random() < 0.4 ? 25 : 24, sp.x + rnd(-140, 140), sp.y + rnd(-140, 140), L, fac); e.rush = 1; }
      if (L >= 5 && random() < min(0.7, 0.2 + 0.05 * L)) { const nK = 1 + floor(random() * (1 + L / 5)); for (let i = 0; i < nK; i++) { const t = pick(L >= 9 ? [26, 26, 27, 28, 29, 30] : [26, 26, 27, 29, 30]); const e = this.addEnemy(t, sp.x + rnd(-160, 160), sp.y + rnd(-160, 160), L, fac); e.rush = 1; } }
    }
  });

  // ---------- 1. reflection ----------
  P.reflectBolt = function (b, e) {
    b.dead = 1; this.ev('x', b.id); const L = this.mission ? this.mission.level : 1, s = this.ship;
    const back = atan2(-b.vy, -b.vx), toShip = atan2(s.y - e.y, s.x - e.x), a = (abs(wrap(back - toShip)) < 0.6 ? toShip : back) + rnd(-0.12, 0.12);
    this.fireEB(e.x + cos(a) * (e.r + 10), e.y + sin(a) * (e.r + 10), a, 'las', s, L, { rf: 1, t: 5 }); e.shT = 0;
    this.ev('rfl', round(b.x), round(b.y), round(a * 100) / 100);
  };
  W('damageEnemy', function (o, e, port, dmg, x) {
    if (e.dead) return;
    if (e.refl && e.sh > 0 && !x && !this._x) { e.shT = 0; this.ev('rfl', round(e.x), round(e.y), 9); return; }   // only bombs & missiles break a Vael shield
    if (e.lat) { e.dmgL = (e.dmgL || 0) + dmg; }
    if (e.tq && e.tq.g) { e.tq.cut = (e.tq.cut || 0) + dmg; }
    return o.call(this, e, port, dmg);
  });
  W('splash', function (o, x, y, rad, dmg, skip) { this._x = 1; try { o.call(this, x, y, rad, dmg, skip); } finally { this._x = 0; } this.swSplash(x, y, rad); });
  W('ionEnemy', function (o, e, b) { this._x = 0; return o.call(this, e, b); });

  // ---------- 3. kamikaze family + scaled explosions ----------
  W('kamiBlast', function (o, e) {
    const T = ETYPES[e.type], f = T.kami || 1, s = this.ship;
    if (e.type === 18) return o.call(this, e);
    this.hitShip(e.x, e.y, 3.2 * f, 2 + f, null);
    if (T.emp && !s.dead) { s.shp = 0; s.shDown = max(s.shDown, 8); s.stun = max(s.stun, 1.5); this.ev('shb'); this.ev('emp', round(e.x), round(e.y), 260); }
    this.ev('kx', round(e.x), round(e.y), 1); this.killEnemy(e, 0);
  });
  P.megaBoom = function (e) {
    const T = ETYPES[e.type], big = T.mega ? 3.2 : T.sz >= 2 ? 2.6 : KAMI.has(e.type) ? 2.2 + (T.kami || 1) * 0.5 : 2, rad = round(e.r * big + 50), s = this.ship, g = this.geo();
    const dmg = 4 + e.r * 0.12 * (T.kami || 1);
    this.ev('mboom', round(e.x), round(e.y), rad, T.sz, e.type);
    this.splash(e.x, e.y, rad, dmg, e);
    for (const q of this.enemies) if (!q.dead && q !== e && !ETYPES[q.type].mp && d2(q, e) < rad * rad) { q.hp -= dmg; if (q.hp <= 0) this.killEnemy(q, 0); }
    if (!s.dead && !KAMI.has(e.type) && d2(s, e) < (rad + g.hr) ** 2) { const k = 1 - sqrt(d2(s, e)) / (rad + g.hr); this.hitShip(e.x, e.y, (1 + e.r / 30) * (0.4 + k), 1 + 2 * k, null); }
  };
  W('killEnemy', function (o, e, byPlayer) {
    if (e.dead) return; o.call(this, e, byPlayer); const T = ETYPES[e.type], L = this.mission ? this.mission.level : 1;
    if (e.vol || KAMI.has(e.type)) this.megaBoom(e);
    if (T.cluster) for (let k = 0; k < 3; k++) { const a = k * 2.1 + random(), q = this.addEnemy(26, e.x + cos(a) * 40, e.y + sin(a) * 40, L, e.fac, true); q.rush = 1; }
    if (e.type === V.HIVE) this.ev('hivek', round(e.x), round(e.y), e.race | 0);
  });

  // ---------- 5/6/1: per-enemy AI for the new kinds ----------
  P.v13Targets = function (e, R) {   // nearest ship of ANY faction (players and enemies alike)
    const s = this.ship; let best = null, bd = R * R;
    if (!s.dead && this.phase === 'mission') { const q = d2(s, e) * 0.8; if (q < bd) { bd = q; best = s; } }
    for (const q of this.enemies) { if (q === e || q.dead || q.warp > 0 || q.type === 10 || isNeutral(q) || q.type === V.HOME) continue; const dd = d2(q, e); if (dd < bd) { bd = dd; best = q; } }
    return best;
  };
  P.addBite = function (tg, x, y) {
    const isS = tg === this.ship, a = isS ? tg.a : tg.a, dx = x - tg.x, dy = y - tg.y, c = cos(-a), s_ = sin(-a);
    let lx = dx * c - dy * s_, ly = dx * s_ + dy * c; const R = isS ? this.geo().hr * 1.1 : tg.r * (tg.sc ? 1 : 1), d = hypot(lx, ly) || 1, k = min(1, R * 0.95 / d); lx *= k; ly *= k;
    const br = isS ? this.geo().hr * rnd(0.32, 0.45) : clamp(tg.r * rnd(0.22, 0.34), 8, 140);
    const arr = tg.bites || (tg.bites = []); arr.push([round(lx), round(ly), round(br)]); if (arr.length > 14) arr.shift();
    this.ev('bite', round(x), round(y), isS ? 0 : tg.id);
  };
  P.chewTarget = function (e, tg, dps) {
    const s = this.ship;
    if (tg === s) { if (s.inv > 0) return; s.hull -= dps * DT; if (random() < DT * 0.8) this.hitShip(e.x, e.y, 0.2, 1, null); if (s.hull <= 0 && !s.dead) { s.hull = 0; s.dead = 1; s.deadT = 2.2; this.ev('boom', round(s.x), round(s.y), 3, 80); } return; }
    const T = ETYPES[tg.type];
    if (T.mp) { const live = tg.ports.map((p, k) => p.hp > 0 ? k : -1).filter(k => k >= 0); if (live.length) { const p = tg.ports[live[floor(random() * live.length)]]; p.hp -= dps * 4 * DT; if (p.hp <= 0) { p.hp = 0; if (tg.ports.every(q => q.hp <= 0)) this.killEnemy(tg, 0); } } }
    else { tg.hp -= dps * 3 * DT; if (tg.hp <= 0) this.killEnemy(tg, 0); }
  };
  P.findById = function (id) { if (id === 0) return this.ship; for (const q of this.enemies) if (q.id === id && !q.dead) return q; return null; };
  P.v13AI = function (e) {
    const s = this.ship, L = this.mission ? this.mission.level : 1;
    if (e.burn > 0) { e.burn -= DT; if (ETYPES[e.type].mp) { if (random() < DT * 2) this.chewTarget(e, e, 1.2); } else { e.hp -= e.mhp * 0.025 * DT; if (e.hp <= 0) { this.killEnemy(e, 0); return true; } } }
    if (e.refl) { if (e.shT > 4 && e.sh < e.shm) e.sh = min(e.shm, e.sh + e.shm * 0.22 * DT); return false; }
    if (e.type === V.POTATO) {   // 5: cloaked as an asteroid until something comes close, then lunges, latches and eats
      e.st = e.st || 0; e.cd2 = (e.cd2 || 0) - DT;
      if (e.st === 0) { e.x += (e.vx || 0) * DT; e.y += (e.vy || 0) * DT; e.a += 0.2 * DT; if (e.cd2 <= 0) { e.cd2 = 0.4; const tg = this.v13Targets(e, 380); if (tg) { e.st = 1; e.lt = tg === s ? 0 : tg.id; this.ev('pot', e.id, round(e.x), round(e.y)); } } return true; }
      const tg = this.findById(e.lt); if (!tg || (tg === s && s.dead)) { e.st = 0; e.lat = 0; return true; }
      if (e.st === 1) { const dx = tg.x - e.x, dy = tg.y - e.y, d = hypot(dx, dy) || 1, R = (tg === s ? this.geo().hr : tg.r) + e.r * 0.6; e.a = atan2(dy, dx); e.x += dx / d * min(d, 420 * DT); e.y += dy / d * min(d, 420 * DT); if (d < R + 6) { e.st = 2; e.lat = 1; e.dmgL = 0; e.la = atan2(e.y - tg.y, e.x - tg.x) - tg.a; e.ld = d; e.biteT = 1.2; this.ev('latch', e.id, tg === s ? 0 : tg.id); } return true; }
      if (e.st === 2) { const aa = tg.a + e.la; e.x = tg.x + cos(aa) * e.ld; e.y = tg.y + sin(aa) * e.ld; e.a = aa + PI;
        this.chewTarget(e, tg, 0.55 * (1 + 0.08 * L)); e.biteT -= DT; if (e.biteT <= 0) { e.biteT = 2.4; this.addBite(tg, (e.x + tg.x) / 2, (e.y + tg.y) / 2); }
        if (e.dmgL > e.mhp * 0.3) { e.st = 3; e.lat = 0; e.cd2 = 6; const fa = atan2(e.y - tg.y, e.x - tg.x); e.vx = cos(fa) * 260; e.vy = sin(fa) * 260; this.ev('unlatch', e.id); } return true; }
      if (e.st === 3) { e.x += e.vx * DT; e.y += e.vy * DT; e.vx *= 0.97; e.vy *= 0.97; if (e.cd2 <= 0) { e.st = 0; e.vx *= 0.1; e.vy *= 0.1; } return true; }
      return true;
    }
    if (e.type === V.HIVE) { e.a += 0.15 * DT; e.sp2 = (e.sp2 == null ? 3 : e.sp2) - DT; if (e.sp2 <= 0 && this.phase === 'mission') { e.sp2 = 5.5; const n = this.enemies.reduce((k, q) => k + (q.type === V.CRE && !q.dead ? 1 : 0), 0); if (n < 22 + L) { const a = random() * 2 * PI, c = this.addEnemy(V.CRE, e.x + cos(a) * e.r, e.y + sin(a) * e.r, L, 'cre', true); c.race = e.race; this.ev('hspawn', round(c.x), round(c.y)); } } return true; }
    if (e.type === V.CRE) {   // 6: hyperspace creatures: tongue grapple, reel in, bite chunks out of ANY ship
      e.tc = (e.tc == null ? rnd(1, 3) : e.tc) - DT; e.tt = (e.tt || 0) - DT;
      if (!e.tgt2 || e.tt <= 0 || (e.tgt2 !== s && e.tgt2.dead) || (e.tgt2 === s && s.dead)) { e.tgt2 = this.v13Targets(e, 2600) || null; e.tt = 3; }
      const tg = e.tgt2; if (!tg) { e.x += cos(e.a) * 40 * DT; e.y += sin(e.a) * 40 * DT; return true; }
      const dx = tg.x - e.x, dy = tg.y - e.y, d = hypot(dx, dy) || 1, ta = atan2(dy, dx), tr = tg === s ? this.geo().hr : tg.r, spd = 150 * (1 + 0.012 * L) * (e.stun > 0 ? 0.25 : 1);
      e.a = wrap(e.a + clamp(wrap(ta - e.a), -3 * DT, 3 * DT));
      const T = e.tq;
      if (T) {
        if (!T.g) { T.len += 1300 * DT; if (T.len >= d - tr * 0.6) { T.g = 1; T.cut = 0; this.ev('grab', e.id, tg === s ? 0 : tg.id); } if (T.len > 620) e.tq = null; }
        else {
          T.len = d - tr * 0.6; const pull = 120 * DT; if (tg === s) { s.x -= dx / d * pull * 0.6; s.y -= dy / d * pull * 0.6; } else if (!ETYPES[tg.type].mp || ETYPES[tg.type].spd > 0) { tg.x -= dx / d * pull; tg.y -= dy / d * pull; }
          e.x += dx / d * min(d, spd * 1.6 * DT); e.y += dy / d * min(d, spd * 1.6 * DT);
          if (d < tr + e.r * 0.8) { const L1 = 1 + 0.1 * (L - 1); this.addBite(tg, e.x, e.y);
            if (tg === s) this.hitShip(e.x, e.y, 1.1 * L1, 2, null); else if (ETYPES[tg.type].mp) this.chewTarget(e, tg, 6 * L1 / DT * 0.05); else { tg.hp -= tg.mhp * 0.35; if (tg.hp <= 0) this.killEnemy(tg, 0); }
            e.tq = null; e.tc = rnd(2.5, 4.5); e.x -= dx / d * 120; e.y -= dy / d * 120; }
          else if (T.cut > e.mhp * 0.25) { e.tq = null; e.tc = 3; this.ev('tcut', e.id); }
        }
      } else {
        if (d < 520 && e.tc <= 0 && abs(wrap(ta - e.a)) < 0.6) { e.tq = { len: 0, g: 0, tid: tg === s ? 0 : tg.id }; this.ev('tongue', e.id); }
        const want = d > 380 ? 1 : d < 230 ? -0.6 : 0; e.orbit = e.orbit || 1; e.vx = (dx / d * want - dy / d * e.orbit * 0.7) * spd; e.vy = (dy / d * want + dx / d * e.orbit * 0.7) * spd; e.x += e.vx * DT; e.y += e.vy * DT;
      }
      if (e.tq && e.tq.tid !== (tg === s ? 0 : tg.id)) e.tq = null;
      return true;
    }
    if (e.moor) { e.vx = 0; e.vy = 0; e.a += 0.03 * DT; }
    return false;
  };

  // ---------- missions: options, start, tick, end ----------
  W('makeOptions', function (o) {
    o.call(this); this.v13Init(); const n = this.mainDone + 1;
    for (const op of this.options) { if (op.kind !== 'side') continue; const L = op.level;
      if (L >= 2 && random() < 0.24) op.ion = 1;   // 8: ionic storm hazard
      if (L >= 3 && random() < 0.2) op.sun = 1;    // 9: sun mission
    }
    this.races.forEach((r, i) => { if (r.seen && !r.ext) this.options.push({ id: 'x' + this.id(), kind: 'side', level: max(2, n + 1), diff: 2, type: 'exterm', race: i, rname: r.name, rcol: r.col, planet: this.mkPlanet(), mod: 'none', title: 'Exterminate the Space ' + r.name }); });
    if (n >= 4) this.options.push({ id: 'f' + this.id(), kind: 'side', level: n + 10, diff: 3, type: 'fleet', suicide: 1, planet: this.mkPlanet(), mod: 'none', title: 'FLEET ASSAULT (SUICIDE)' });
    for (const op of this.options) { op.name = op.name || op.planet.name; op.rmul = +(1 + (op.ion ? V.ION_BONUS : 0) + (op.sun ? V.SUN_BONUS : 0) + (op.type === 'fleet' ? 5 : 0) + (op.type === 'exterm' ? 1 : 0)).toFixed(2); }
  });
  W('chooseMission', function (o) {   // 10: everybody aboard must agree to the suicide mission
    const m = o.call(this); if (m && m.type === 'fleet') { const hum = [...this.clients]; if (!hum.length || hum.some(c => this.votes.get(c.pid) !== m.id)) { this.ev('fleetno'); return this.options.find(x => x.type !== 'fleet') || this.options[0]; } }
    return m;
  });
  W('startMission', function (o, m) {
    this.v13Init(); this.worm = null; this.v13Bal();
    o.call(this, m); const M = this.mission, L = M.level, s = this.ship, [bx, by] = this.bnd();
    s.bites = m.keepBites || []; s.fire = 0; s.ionOff = 0;
    if (m.keepHull) { s.hull = min(s.hm, m.keepHull); }
    M.rmul = m.rmul || 1;
    if (M.ion) { M.ionT = m.ionT != null ? m.ionT : rnd(7, 13); M.iw = null; }
    if (M.sun) { M.sunX = -bx * 1.15; M.sunY = -by * 0.9; M.flT = m.flT != null ? m.flT : rnd(9, 15); M.fl = null; }
    M.wormAt = m.wormAt != null ? m.wormAt : (!M.worm && M.type !== 'fleet' && random() < 0.06 ? rnd(40, 140) : -1);
    M.invAt = m.invAt != null ? m.invAt : (!M.worm && M.type !== 'exterm' && M.type !== 'fleet' && L >= 3 && random() < 0.28 && this.races.some(r => !r.ext) ? rnd(25, 70) : -1);
    // 5: space potatoes hide in asteroid fields
    const potatoes = M.mod === 'asteroids' || M.type === 'passengers' || (L >= 2 && random() < 0.3) || m.potato;
    if (potatoes && M.type !== 'fleet') { const nC = M.type === 'passengers' ? 6 : 2; for (let c = 0; c < nC; c++) { const a = random() * 2 * PI, d = M.type === 'passengers' ? 0 : rnd(900, 2600), cxp = M.type === 'passengers' ? rnd(-bx + 800, bx - 800) : s.x + cos(a) * d, cyp = M.type === 'passengers' ? rnd(-by + 100, by - 100) : s.y + sin(a) * d;
      if (M.type !== 'passengers') for (let k = 0; k < 6; k++) this.addEnemy(10, cxp + rnd(-260, 260), cyp + rnd(-260, 260), L, 'dom', true);
      for (let k = 0; k < (M.type === 'passengers' ? 1 : 2); k++) { const p = this.addEnemy(V.POTATO, cxp + rnd(-220, 220), cyp + rnd(-220, 220), L, 'neu', true); p.r = rnd(34, 46); p.vx = rnd(-8, 8); p.vy = rnd(-8, 8); } } }
    // 4: mega ships at later levels
    if ((m.mega || (L >= 12 && random() < 0.3 && ['pirates', 'survival', 'flagship', 'siege'].includes(M.type))) && M.type !== 'fleet') { const a = random() * 2 * PI; const mg = this.addEnemy(V.MEGA, clamp(cos(a) * 2600, -bx + 950, bx - 950), clamp(sin(a) * 2600, -by + 400, by - 400), L, 'dom', true); mg.a = a + PI; this.ev('mega', mg.id); }
    if (M.type === 'exterm') {   // 6: the hive: massive nastiness
      M.hiveX = 1; M.fac = 'cre'; const race = M.race | 0; const nH = 3 + floor(L / 6);
      for (let k = 0; k < nH; k++) { const a = k / nH * 2 * PI + rnd(-0.3, 0.3), d = rnd(1500, 2600), h = this.addEnemy(V.HIVE, cos(a) * d, sin(a) * d, L, 'cre', true); h.race = race; }
      for (let k = 0; k < 10 + L; k++) { const a = random() * 2 * PI, d = rnd(900, 2400), c = this.addEnemy(V.CRE, cos(a) * d, sin(a) * d, L, 'cre', true); c.race = race; }
    }
    if (M.type === 'fleet') this.fleetStart(M);
    this.ev('v13m', M.ion ? 1 : 0, M.sun ? 1 : 0, M.worm ? 1 : 0, M.type);
  });
  W('endMission', function (o, win) {
    const M = this.mission; o.call(this, win);
    if (win && M && M.rmul > 1) { const base = round((15 + 5 * M.level) * DIFFS[M.diff].m), extra = round(base * (M.rmul - 1)); this.grant(extra); this.result.bonus += extra; this.result.rmul = M.rmul; this.result.worm = M.worm ? 1 : 0; }
    if (win && M && M.type === 'exterm') { const r = this.races[M.race | 0]; if (r) { r.ext = 1; this.result.ext = r.name; this.ev('exterm', r.name); this.makeOptions(); } }
    this.worm = null; this.sw = null;
  });
  W('hostiles', function () { const M = this.mission; let n = 0; for (const e of this.enemies) if (e.type !== 10 && !e.dead && e.fac !== 'neu' && (e.fac !== 'cre' || (M && M.type === 'exterm'))) n++; return n; });
  W('shieldUp', function (o) { return o.call(this) && !(this.ship.ionOff > 0); });
  W('act', function (o, i, a) { if (a === 'ext') return this.extinguish(i); return o.call(this, i, a); });
  P.extinguish = function (i) {   // 9: the Repair crew puts out solar-flare fires if the engineer pool has the power
    const s = this.ship; if (i !== REPAIR || !(s.fire > 0) || !this.up(REPAIR)) return false;
    if (s.lock > 0 || s.en < V.EXT_COST) { this.ev('extno'); return false; }
    s.en -= V.EXT_COST; s.fire = 0; this.ev('ext', round(s.x), round(s.y)); return true;
  };
  W('step', function (o) { o.call(this); if (this.phase === 'mission' && this.mission && !this.ship.dead) { try { this.v13Tick(); } catch (err) { console.error('v13Tick', err); } } });
  P.v13Tick = function () {
    const M = this.mission, s = this.ship, L = M.level, [bx, by] = this.bnd();
    if ((this.tickN % 150) === 0) this.v13Bal();
    if (s.ionOff > 0) s.ionOff -= DT;
    // 8: ionic storm waves sweep across the map
    if (M.ion) { if (!M.iw) { M.ionT -= DT; if (M.ionT <= 0) { const dir = random() < 0.5 ? 1 : -1; M.iw = { x: -dir * (bx + 200), dir, p: s.x - (-dir * (bx + 200)) }; this.ev('ionw', dir); } }
      else { const w = M.iw, x0 = w.x; w.x += w.dir * 1500 * DT; const crossed = (s.x - x0) * (s.x - w.x) <= 0;
        if (crossed && random() < 0.8) { s.ionOff = 4.5; s.shp = 0; s.shDown = max(s.shDown, 0.01); this.ev('ionhit', round(s.x), round(s.y)); }
        for (const e of this.enemies) if (!e.dead && e.sh > 0 && (e.x - x0) * (e.x - w.x) <= 0 && random() < 0.8) { e.sh = 0; e.shT = 0; this.ev('shk', round(e.x), round(e.y), round(e.r)); }
        if (abs(w.x) > bx + 400) { M.iw = null; M.ionT = rnd(14, 22); } } }
    // 9: solar flares from the sun; fires burn the hull until the Repair crew puts them out
    if (M.sun) { if (!M.fl) { M.flT -= DT; if (M.flT <= 0) { M.fl = { r: 0 }; this.ev('flare0'); } }
      else { const r0 = M.fl.r; M.fl.r += 1250 * DT; const ds = hypot(s.x - M.sunX, s.y - M.sunY);
        if (ds > r0 && ds <= M.fl.r) { s.fire = min(3, (s.fire || 0) + 1 + floor(random() * 2)); this.ev('ignite', round(s.x), round(s.y)); }
        for (const e of this.enemies) { if (e.dead || e.type === 10) continue; const de = hypot(e.x - M.sunX, e.y - M.sunY); if (de > r0 && de <= M.fl.r) e.burn = 8; }
        if (M.fl.r > hypot(bx, by) * 2.6) { M.fl = null; M.flT = rnd(16, 26); } } }
    if (s.fire > 0) { s.hull -= 0.45 * s.fire * DT * (1 + 0.03 * (L - 1)); if (s.hull <= 0) { s.hull = 0; s.dead = 1; s.deadT = 2.2; this.ev('boom', round(s.x), round(s.y), 3, 80); return; }
      if (!this.noAutoExt && this.botCtl(REPAIR) && s.en >= V.EXT_COST + 5 && this.tickN % 30 === 0) this.extinguish(REPAIR); }
    // 7: wormholes
    if (M.wormAt > 0 && !this.worm && M.time > M.wormAt) { M.wormAt = -1; let x, y, g = 0; do { const a = random() * 2 * PI, d = rnd(900, 1600); x = clamp(s.x + cos(a) * d, -bx + 300, bx - 300); y = clamp(s.y + sin(a) * d, -by + 300, by - 300); } while (++g < 10 && hypot(x - s.x, y - s.y) < 700); this.worm = { x: round(x), y: round(y), R: 950, t: 28 }; this.ev('worm', this.worm.x, this.worm.y); }
    if (this.worm) { const w = this.worm; w.t -= DT; if (w.t <= 0) { this.ev('wormx', w.x, w.y); this.worm = null; }
      else { const pullIt = (o, f) => { const dx = w.x - o.x, dy = w.y - o.y, d = hypot(dx, dy) || 1; if (d > w.R) return false; if (d < 70) return true; const pv = (30 + 520 * (1 - d / w.R) ** 2) * f * DT; o.x += dx / d * pv; o.y += dy / d * pv; return false; };
        for (const e of this.enemies) { if (e.dead || ETYPES[e.type].mp || e.type === V.HIVE) continue; if (pullIt(e, 1)) { e.dead = 1; this.ev('wsuck', round(e.x), round(e.y)); } }
        if (this.v18WormShip ? this.v18WormShip(w) : pullIt(s, 1)) return this.enterWorm(); } }
    // 6: a creature race invades out of hyperspace
    if (M.invAt > 0 && M.time > M.invAt) { M.invAt = -1; this.invade(); }
    if (M.type === 'exterm') { const hives = this.enemies.filter(e => e.type === V.HIVE && !e.dead).length, cre = this.enemies.filter(e => e.type === V.CRE && !e.dead).length; M.stl = hives; if (!hives && cre <= 2) return this.endMission(true); }
    if (M.type === 'fleet') this.fleetTick(M);
  };
  P.invade = function (ri) {
    const M = this.mission, s = this.ship, L = M.level, open = this.races.map((r, i) => r.ext ? -1 : i).filter(i => i >= 0); if (!open.length) return;
    const race = ri != null ? ri : pick(open), r = this.races[race], a = random() * 2 * PI, d = rnd(650, 1000), [bx, by] = this.bnd();
    const x = clamp(s.x + cos(a) * d, -bx + 200, bx - 200), y = clamp(s.y + sin(a) * d, -by + 200, by - 200);
    r.seen = 1; this.ev('hyper', round(x), round(y), race, r.name, r.col);
    const n = 3 + floor(L / 3); for (let k = 0; k < n; k++) { const c = this.addEnemy(V.CRE, x + rnd(-160, 160), y + rnd(-160, 160), L, 'cre'); c.warp = 1.1 + k * 0.12; c.race = race; c.a = random() * 2 * PI; }
  };
  P.enterWorm = function () {   // 7: sucked through: a fresh level, 3x harder with 3x the enemies, 4x the reward
    const M0 = this.mission, s = this.ship;
    this.ev('wormin', round(s.x), round(s.y));
    const m = { id: 'w' + this.id(), kind: 'side', level: M0.level, diff: M0.diff, type: 'pirates', planet: this.mkPlanet(), mod: pick(['none', 'asteroids', 'rad']), name: 'Wormhole Rift', title: 'WORMHOLE RIFT',
      worm: 1, emul: V.WORM_ENEMIES, dmul: V.WORM_DIFF, rmul: V.WORM_REWARD * (M0.rmul || 1), keepHull: s.hull, keepBites: s.bites, ion: M0.ion, sun: M0.sun, wormAt: -1, invAt: -1 };
    this.startMission(m);
  };
  // ---------- 10: Fleet Assault ----------
  P.fleetStart = function (M) {
    const L = M.level, s = this.ship; s.x = 0; s.y = 3300; s.a = -PI / 2;
    M.fac = 'dom'; M.trickle = 6;
    const hb = this.addEnemy(V.HOME, 0, -2300, L, 'dom', true); hb.a = 0; hb.boss = 1; M.bossSpawned = 1;
    const cent = [[0, -2300, 620]];
    for (let k = 0; k < 4; k++) { const a = -PI / 2 + (k - 1.5) * 1.05, x = round(cos(a) * 2300), y = round(-2300 + 600 + sin(a) * 1400 + 1200); const ms = this.addEnemy(k % 2 ? 17 : 16, x, y, L, 'dom', true); ms.moor = 1; ms.a = a; ETYPES[ms.type].ports.forEach((P_, q) => { if (P_.w === 'eng') ms.ports[q].hp = 0; }); cent.push([x, y, ms.r * 1.2]); }
    this.sw = { seed: floor(random() * 1e6), c: cent, n: V.SWARM_N, dead: new Uint8Array(V.SWARM_N), kills: 0, t0: this.t, fire: 0, det: 6 };
    this.spawnWave(L, 2, 'dom', s, { budget: 12 });
  };
  P.swNear = function (R) {
    const sw = this.sw, s = this.ship, out = [], q = [0, 0, 0, 0], t = this.t - sw.t0;
    for (let i = 0; i < sw.n; i++) { if (sw.dead[i]) continue; V.swPos(i, t, sw, q); const dx = q[0] - s.x, dy = q[1] - s.y; if (dx * dx + dy * dy < R * R) out.push([i, q[0], q[1], q[3]]); }
    return out;
  };
  P.swKill = function (i, x, y) { const sw = this.sw; if (!sw || sw.dead[i]) return; sw.dead[i] = 1; sw.kills++; this.ev('swk', i, round(x), round(y)); if (random() < 0.15) this.dropCredits(x, y, 2); };
  P.swSplash = function (x, y, rad) { const sw = this.sw; if (!sw) return; const q = [0, 0, 0, 0], t = this.t - sw.t0; for (let i = 0; i < sw.n; i++) { if (sw.dead[i]) continue; V.swPos(i, t, sw, q); if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < rad * rad) this.swKill(i, q[0], q[1]); } };
  P.fleetTick = function (M) {
    const sw = this.sw, s = this.ship, L = M.level; if (!sw) return;
    const hb = this.enemies.find(e => e.type === V.HOME && !e.dead); if (!hb) return this.endMission(true);
    if (this.tickN % 2) return;
    const near = this.swNear(1300);
    // player bolts against the swarm (grid lookup)
    if (near.length) { const G = new Map(), cs = 64, key = (x, y) => ((x / cs) | 0) * 100003 + ((y / cs) | 0);
      for (const n of near) { const k = key(n[1] + 1e5, n[2] + 1e5); let a = G.get(k); if (!a) G.set(k, a = []); a.push(n); }
      for (const b of this.bolts) { if (b.dead) continue; const k = key(b.x + 1e5, b.y + 1e5), a = G.get(k); if (!a) continue; for (const n of a) { if (this.sw.dead[n[0]]) continue; if ((n[1] - b.x) ** 2 + (n[2] - b.y) ** 2 < (12 + n[3] * 8) ** 2) { this.swKill(n[0], n[1], n[2]); if (b.pierce > 0) b.pierce--; else { b.dead = 1; this.ev('x', b.id); break; } } } }
      for (const p of this.pp) { if (p.dead) continue; const k = key(p.x + 1e5, p.y + 1e5), a = G.get(k); if (a && a.length) { p.dead = 1; this.splash(p.x, p.y, max(60, p.splash || 0), p.dmg * 0.5); this.ev('boom', round(p.x), round(p.y), 0); } } }
    // the swarm fires: sheer numbers. Scales with the crew's power so nothing ever out-scales it
    const fr = 0.11 * (1 + 0.05 * L) * sqrt(this.bal || 1) * 2 * DT;
    for (const n of near) if (random() < fr * (1 + n[3]) && hypot(n[1] - s.x, n[2] - s.y) < 900) this.fireEB(n[1], n[2], atan2(s.y - n[2], s.x - n[1]) + rnd(-0.08, 0.08), n[3] === 2 ? 'msl' : n[3] === 1 ? 'flak' : 'las', s, L);
    // waves peel off the swarm as full ships
    sw.det -= DT * 2; if (sw.det <= 0 && this.hostiles() < 40) { sw.det = rnd(5, 8); let k = 0; for (const n of near) { if (k >= 8) break; if (hypot(n[1] - s.x, n[2] - s.y) < 700) continue; this.swKill(n[0], n[1], n[2]); const e = this.addEnemy(pick([1, 2, 2, 11, 24, 26, 27, 3]), n[1], n[2], L, 'dom', true); e.rush = 1; k++; } }
  };
  // ---------- snapshot ----------
  W('snapshot', function (o) {
    const out = o.call(this), M = this.mission, s = this.ship, r2 = v => round(v * 100) / 100;
    const map = new Map(); for (const e of this.enemies) map.set(e.id, e);
    for (const row of out.e) { const e = map.get(row[0]); if (!e) continue; const fl = (e.refl ? 1 : 0) | (e.vol ? 2 : 0) | (e.type === V.POTATO && !e.st ? 4 : 0) | (e.lat ? 8 : 0) | (e.burn > 0 ? 16 : 0);
      if (fl || e.bites || e.tq || e.race != null) row[14] = [fl, e.race == null ? -1 : e.race, e.bites || 0, e.tq ? [round(e.tq.len), e.tq.g ? 1 : 0] : 0, e.type === V.POTATO ? r2(e.hp / e.mhp) : 0]; }
    const x = { bal: r2(this.bal || 1), pw: r2(this.pwr || 0), io: r2(max(0, s.ionOff || 0)), fire: s.fire || 0, bt: s.bites || 0, races: (this.races || []).map(r => [r.name, r.col, r.seen, r.ext]) };
    if (M) { x.ion = M.ion ? 1 : 0; x.sun = M.sun ? 1 : 0; x.rm = M.rmul || 1; x.worm = M.worm ? 1 : 0; if (M.iw) x.iw = [round(M.iw.x), M.iw.dir]; if (M.sun) x.su = [round(M.sunX), round(M.sunY), M.fl ? round(M.fl.r) : -1]; }
    if (this.worm) x.wh = [this.worm.x, this.worm.y, this.worm.R, round(this.worm.t)];
    if (this.sw && M && M.type === 'fleet') { const sw = this.sw; x.sw = [sw.seed, sw.n, sw.c, r2(this.t - sw.t0), sw.kills]; if (this.tickN % 40 === 0) { const d = []; for (let i = 0; i < sw.n; i++) if (sw.dead[i]) d.push(i); x.swd = d; } }
    out.x13 = x; return out;
  });
  // ---------- dev hooks (tests / screenshots) ----------
  P.v13Dev = function (m) {
    const s = this.ship, L = m.L || 8;
    if (m.op === 'v13spawn') { const a = +m.a || 0, d = +m.d || 600; const e = this.addEnemy(m.type | 0, s.x + cos(a) * d, s.y + sin(a) * d, L, m.fac || 'dom', true); e.a = a + PI; if (m.static) { e.cd = 1e9; e.static = 1; } if (m.race != null) e.race = m.race; if (m.bites) e.bites = m.bites; return true; }
    if (m.op === 'invade') { this.invade(m.race); return true; }
    if (m.op === 'worm') { this.worm = { x: round(s.x + (m.dx || 500)), y: round(s.y + (m.dy || 0)), R: 950, t: 28 }; this.ev('worm', this.worm.x, this.worm.y); return true; }
    if (m.op === 'ionwave') { const M = this.mission; if (M) { M.ion = 1; M.iw = null; M.ionT = 0; } return true; }
    if (m.op === 'flare') { const M = this.mission; if (M) { if (!M.sun) { const [bx, by] = this.bnd(); M.sun = 1; M.sunX = -bx * 1.15; M.sunY = -by * 0.9; } M.fl = null; M.flT = 0; } return true; }
    if (m.op === 'bites') { s.bites = m.v || []; return true; }
    if (m.op === 'fire') { s.fire = +m.v || 2; return true; }
    return false;
  };
};
