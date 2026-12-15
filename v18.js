'use strict';
// Spacebelts Optional v18: ion bolts crack pearl (Vael) shields, bite holes get patched, the Vexil cube race (laser/ion only),
// stronger gravity wells + wormhole pull, real barrel roll i-frames, the pilot's Bulwark front shield.
module.exports = function install(Room, H) {
  const { D, ETYPES, clamp, rnd, pick } = H;
  const V18 = D.V18, isCube = e => ETYPES[e.type] && ETYPES[e.type].cube;
  const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round } = Math;
  const P = Room.prototype, DT = 1 / 30;
  const W = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  const REPAIR = D.ROLES.indexOf('repair');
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
  // galaxy: one sector of every galaxy is Tessarine space (heavy cube presence, shown on the map once explored)
  W('genGalaxy', function (o, g) { const r = o.call(this, g); const G = r; if (G && G.secs && G.nodes) {
      const bad = new Set([G.nodes[G.at] && G.nodes[G.at].sec]); for (const n of G.nodes) if (n.kind === 'haven' || n.kind === 'source' || n.id === G.base) bad.add(n.sec);
      const c = G.secs.filter(sc => !bad.has(sc.id)); if (c.length) pick(c).tess = 1; } return r; });
  W('startMission', function (o, m) { o.call(this, m); const M = this.mission, G = this.gal; if (M && G && M.node != null && G.nodes[M.node] && G.secs[G.nodes[M.node].sec] && G.secs[G.nodes[M.node].sec].tess) M.tess = 1; });
  W('snapshot', function (o) { const out = o.call(this); const G = this.gal; if (out && out.gx && out.gx.sec && G && G.secs) for (const row of out.gx.sec) { const sc = G.secs[row[0]]; if (sc && sc.tess && row[5]) row[6] = 1; }
    if (out && this.mission && this.mission.tess) out.tess = 1; return out; });
  W('v13Dev', function (o, m, c) {
    if (m.op === 'dmg') { const e = this.enemies.find(q => q.id === m.id && !q.dead); if (e) { if (m.x) this.damageEnemy(e, -1, +m.v || 10, 1); else this.damageEnemy(e, -1, +m.v || 10); } return true; }
    if (m.op === 'cubes') { const s = this.ship; this.v18SpawnCubes(m.L || 8, 'dom', s.x + 500, s.y, m.k || 1.6); return true; }
    return o.call(this, m, c); });
  P.v18Tick = function () { this.v18Bites(); this.v18Cubes(); };
};
