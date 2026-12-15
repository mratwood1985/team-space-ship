'use strict';
// Spacebelts Optional v17: three map levels (galaxy of sectors -> sector of star systems / deep-space sites -> a star system
// whose planets, belts, stations and convoys ARE the missions), a living war (fleets move, fight, capture, take losses every
// turn whether or not the crew sees it; fog of war shows last-known state), a truly hidden secret base and the boss's crusade.
module.exports = function install(Room, H) {
  const { D, MTYPES, DIFFS, rnd, pick, clamp } = H;
  const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round } = Math;
  const V = D.V15, V17 = D.V17, P = Room.prototype;
  const W = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  const SYSK = new Set(V17.SYS_KINDS);
  const wpick = obj => { let t = 0; for (const k in obj) t += obj[k][0] != null ? obj[k][0] : obj[k].w; let r = random() * t; for (const k in obj) { r -= obj[k][0] != null ? obj[k][0] : obj[k].w; if (r <= 0) return k; } return Object.keys(obj)[0]; };
  const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
  const PK = { rocky: 'rocky', ice: 'ice', lava: 'lava', ocean: 'ocean', desert: 'desert', toxic: 'toxic', jungle: 'jungle', gas: 'gas', ringed: 'ringed', storm: 'storm', dwarf: 'moon', moon: 'moon', city: 'city' };
  const isSys = n => SYSK.has(n.kind);

  // ---------------- generation: sectors + star systems ----------------
  P.genSystem = function (n, g) {
    let sun = n.kind === 'sun' ? pick(['blue', 'redgiant', 'binary', 'yellow']) : n.kind === 'source' ? (g === 2 ? 'blue' : 'redgiant') : wpick(V17.SUNS);
    if (n.kind === 'haven') sun = 'yellow';
    const base = n.name.replace(/ (Prime|II|IV|Minor|Major|VII)$/, '').replace(/ (Star|Mines|Belt|Station)$/, '').replace(/^Outpost /, '');
    const np = n.kind === 'source' ? 5 : n.kind === 'secret' ? 3 : 2 + floor(random() * 4) + (sun === 'blue' || sun === 'redgiant' ? 1 : 0);
    const p = []; let R = 70 + V17.SUNS[sun].r;
    for (let i = 0; i < np; i++) {
      const ty = i === 0 && n.kind === 'haven' ? 'ocean' : wpick(V17.PTYPES), T = V17.PTYPES[ty], sz = round(rnd(T[1], T[2])), big = sz >= 18;
      R += (big ? 46 : 30) + sz + rnd(0, 24); const spin = rnd(3, 14) * (big ? 0.6 : 1), retro = random() < 0.18, side = random() < 0.12;
      p.push({ name: base + ' ' + ROM[i], ty, pk: PK[ty], sz, R: round(R), ph: +(random() * 2 * PI).toFixed(2), per: round(40 + R * 0.5 + rnd(0, 30)), spin: +(retro ? -spin : spin).toFixed(1),
        tilt: +((side ? rnd(1.35, 1.75) : rnd(-0.45, 0.45)) * (random() < 0.5 ? 1 : -1)).toFixed(2), ring: random() < T[3] ? 1 : 0, moons: big ? floor(rnd(0, 4)) : random() < 0.3 ? 1 : 0, seed: floor(random() * 1e6), st: 'ok' });
      R += sz;
    }
    // places = what you can fly to inside the system (mission anchors)
    const pl = p.map((q, i) => ({ k: n.kind === 'mine' && i === 1 ? 'mine' : n.kind === 'haven' && i === 0 ? 'haven' : n.kind === 'outpost' && i === p.length - 1 ? 'outpost' : 'planet', i, name: q.name, st: n.st === 'free' ? 'free' : 'kingdom' }));
    if (n.kind === 'belt' || n.kind === 'mine' || random() < 0.45) { const bi = floor(random() * (p.length + 1)), br = bi < p.length ? p[bi].R - p[bi].sz - 22 : R + 40; pl.push({ k: 'belt', i: -1, R: max(60 + V17.SUNS[sun].r, br), name: base + ' Belt', st: 'kingdom' }); }
    if (random() < 0.5 || n.kind === 'outpost') pl.push({ k: 'station', i: floor(random() * p.length), name: base + ' Orbital', st: 'kingdom' });
    if (random() < 0.35) pl.push({ k: 'convoy', i: -1, name: base + ' Supply Run', st: 'kingdom' });
    return { sun, sun2: sun === 'binary' ? pick(['red', 'white', 'orange']) : null, p, pl };
  };
  W('genGalaxy', function (o, g) {
    const G = o.call(this, g), N = G.nodes, cols = Math.max(...N.map(n => n.col)) + 1;
    // sectors: pairs of columns, split top/bottom; tiny groups merge into their neighbour
    const lastPair = floor((cols - 2) / 2), key = n => { const c = n.col === 0 ? 1 : n.col === cols - 1 ? cols - 2 : n.col; return 1 + min(lastPair, floor((c - 1) / 2)) * 2 + (n.y > 330 ? 1 : 0); };
    const groups = new Map(); for (const n of N) { const k = key(n); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
    for (const [k, a] of [...groups]) if (a.length < 3) { const alt = k % 2 ? k + 1 : k - 1; if (groups.has(alt)) { groups.get(alt).push(...a); groups.delete(k); } }
    const SN = ['Ashen', 'Cinder', 'Vigil', 'Hollow', 'Gilded', 'Shattered', 'Silent', 'Ember', 'Frost', 'Iron', 'Verdant', 'Black'], SS = ['Reach', 'March', 'Expanse', 'Deep', 'Verge', 'Drift', 'Frontier', 'Cradle'];
    G.secs = []; let si = 0; const used = new Set();
    for (const [k, a] of [...groups].sort((x, y) => x[0] - y[0])) { let nm; do { nm = pick(SN) + ' ' + pick(SS); } while (used.has(nm)); used.add(nm);
      const sc = { id: si, name: a.some(n => n.kind === 'haven') ? (g === 1 ? 'Haven Cradle' : 'Far Shore March') : a.some(n => n.kind === 'source') ? (g === 1 ? 'Throne Deep' : 'Hive-Crown Deep') : nm, x: round(a.reduce((t, n) => t + n.x, 0) / a.length), y: round(a.reduce((t, n) => t + n.y, 0) / a.length), seen: 0 };
      for (const n of a) n.sec = si; G.secs.push(sc); si++; }
    for (const n of N) { n.seen = n.exp ? 1 : 0; n.neu = (n.kind === 'nebula' || n.kind === 'sector') && n.st === 'kingdom' ? 1 : 0; if (isSys(n)) n.sys = this.genSystem(n, g); n.k = null; }
    { const ps = [].concat(...N.filter(n => n.sys).map(n => n.sys.p)); if (ps.length >= 4) {   // every galaxy shows the full variety
      if (!ps.some(q => q.spin < 0)) pick(ps).spin *= -1; if (!ps.some(q => abs(q.tilt) > 1.3)) pick(ps).tilt = 1.55;
      if (!ps.some(q => q.sz >= 18)) { const q = pick(ps); Object.assign(q, { ty: 'gas', pk: 'gas', sz: 24 }); } if (!ps.some(q => q.sz <= 6)) { const q = pick(ps.filter(x => x.sz < 18)); if (q) Object.assign(q, { ty: 'dwarf', pk: 'moon', sz: 5, ring: 0 }); } } }
    // the living war: Kingdom fleets + a Resistance squadron
    G.fl = []; G.kLost = 0; G.rLost = 0; G.fid = 0;
    const kn = N.filter(q => q.st === 'kingdom' && q.kind !== 'secret' && q.col >= 2);
    for (let i = 0; i < 3 + floor(N.length / 7); i++) if (kn.length) G.fl.push({ id: G.fid++, s: 'k', at: pick(kn).id, str: round(rnd(V17.KSTR[0], V17.KSTR[1])) });
    G.fl.push({ id: G.fid++, s: 'r', at: G.at, str: 4 });
    const bq = N[G.base]; G.q = [clamp(bq.x + round(rnd(-70, 70)), 40, 960), clamp(bq.y + round(rnd(-50, 50)), 40, 580)];   // the "?" (fuzzed: you only know something is out there)
    G.secs[N[G.at].sec].seen = 1; this.galSense(G);
    return G;
  });
  // what the crew can see right now: its location + every neighbour (live); everything seen before keeps its last-known state
  P.galSense = function (G) {
    G = G || this.gal; if (!G) return; const here = G.nodes[G.at]; const live = new Set([here.id, ...here.adj]);
    for (const id of live) { const n = G.nodes[id]; n.seen = 1; G.secs[n.sec].seen = 1; n.k = this.galTruth(n); }
    G.live = live;
  };
  P.galTruth = function (n) { const G = this.gal || {}; const f = (G.fl || []).filter(q => q.at === n.id); return { st: n.st, inf: n.inf, thr: n.thr, f: (f.some(q => q.s === 'k') ? 1 : 0) | (f.some(q => q.s === 'r') ? 2 : 0), np: n.sys ? n.sys.p.filter(q => q.st === 'ok').length : 0 }; };
  W('galLog', function (o, t) { o.call(this, t); });

  // ---------------- options: jump options + LOCAL missions at places in this system ----------------
  const kindTypes = (k, okT) => { const a = (V.KIND_TYPES[k] || ['pirates']).filter(t => okT.includes(t)); return a.length ? a : ['pirates']; };
  W('makeOptions', function (o) {
    o.call(this); const G = this.gal; if (!G || G.prompt === 'jump') return;
    const n = this.mainDone + 1, lvOff = (G.g - 1) * V.G2_LV, here = G.nodes[G.at];
    const okT = Object.keys(MTYPES).filter(t => !MTYPES[t].adv && !MTYPES[t].story && (!MTYPES[t].minL || n >= MTYPES[t].minL) && (t !== 'flagship' || n >= 3));
    // the v15 "patrol here" filler is replaced by real local places
    this.options = this.options.filter(op => !(op.kind === 'side' && op.node === G.at && /^Patrol /.test(op.title || '')));
    for (const op of this.options) { const nd = op.node != null ? G.nodes[op.node] : null; if (nd && nd.sys && op.pl == null) { const c = nd.sys.pl.filter(q => q.k !== 'belt' && q.k !== 'convoy' && !(q.i >= 0 && nd.sys.p[q.i].st !== 'ok')); const pp = c.find(q => q.k === 'haven' || q.k === 'outpost' || q.k === 'mine') || c[0]; if (pp) { op.pl = nd.sys.pl.indexOf(pp); } } }
    // the secret base: early raid = brutal; after the boss fled there = beatable with a little challenge
    for (const op of this.options) {
      if (op.type === 'cannonbase') { const R = V17.RAID_EARLY; Object.assign(op, { level: n + R.lv + lvOff, diff: 3, dmul: R.dmul, emul: R.emul, hard: 1, title: `RAID ${G.nodes[G.base].name} (heavily defended: ${V.GAL[G.g].boss} still commands it)` }); }
      if (op.type === 'cannon') { const R = V17.RAID_LATE; Object.assign(op, { level: n + R.lv + lvOff, diff: R.diff }); }
    }
    if (G.arc === 'peace' || G.arc === 'peace2' || !here.sys) return;
    const places = here.sys.pl.map((q, i) => [q, i]).filter(([q]) => !(q.i >= 0 && here.sys.p[q.i].st !== 'ok'));
    const used = new Set(this.options.filter(op => op.node === G.at).map(op => op.pl));
    const pickPl = places.filter(([, i]) => !used.has(i)).sort(() => random() - 0.5).slice(0, 2);
    for (const [q, i] of pickPl) {
      const pk = q.k === 'planet' || q.k === 'haven' ? 'planet' : q.k, diff = clamp(here.diff + (q.st === 'free' ? -1 : 0), 0, 3), level = max(1, max(1, n - 1) + DIFFS[diff].lv) + lvOff;
      const pq = q.i >= 0 ? here.sys.p[q.i] : null, ty = pick(kindTypes(pk === 'haven' ? 'planet' : pk, okT));
      this.options.push({ id: 'l' + this.id(), kind: 'side', local: 1, node: G.at, pl: i, diff, level, type: ty, planet: pq ? { name: pq.name, seed: pq.seed, kind: pq.pk } : { name: q.name, seed: (here.id + 1) * 977 + i, kind: 'rocky' }, name: q.name, title: (q.st === 'free' ? 'Patrol ' : 'Local: ') + q.name, mod: V.KIND_MOD[pk] || 'none', rmul: 1 });
    }
  });

  // ---------------- missions ----------------
  W('startMission', function (o, m) {
    const G = this.gal; o.call(this, m); const M = this.mission; if (!M || !m) return; if (m.pl != null) M.pl = m.pl; if (m.local) M.local = 1;
    if (G && M.node != null && G.nodes[M.node] && G.nodes[M.node].sec !== G.nodes[G.at].sec) M.hyper = 1;
  });
  W('endMission', function (o, win) {
    const M = this.mission, G = this.gal;
    if (G && M && win && (M.type === 'finale' || M.type === 'finale2') && G.bd) {   // the boss ALWAYS flees to the base, even to its ruins
      G.bd = 0; const b = G.nodes[G.base]; b.st = 'kingdom'; G.rebuilt = 1;
    }
    const from = G ? G.at : -1;
    o.call(this, win);
    if (!G || !M) return;
    if (win && M.node != null && M.pl != null) { const nd = G.nodes[M.node]; if (nd && nd.sys && nd.sys.pl[M.pl]) nd.sys.pl[M.pl].st = 'free'; }
    if (G.at !== from && G.nodes[from]) { const a = G.nodes[from], b = G.nodes[G.at]; this.ev('warp', a.sec !== b.sec ? 2 : 1, b.id, b.name, b.sec); }
    this.galSense(G);
  });
  W('enterWorm', function (o) { const G = this.gal, from = G ? G.at : -1; o.call(this); if (G && G.at !== from) { const b = G.nodes[G.at]; G.secs[b.sec].seen = 1; this.ev('warp', 3, b.id, b.name, b.sec); this.galSense(G); } });
  W('galDiscover', function (o, nd) { o.call(this, nd); });

  // ---------------- the world turn: crusade + fleets ----------------
  W('galTurn', function (o) {
    const G = this.gal; if (!G) return o.call(this);
    const armed = G.armed; if (G.arc === 'cannon') G.armed = 0;   // v17 runs the crusade itself (planets OR whole systems)
    o.call(this); G.armed = armed;
    if (G.arc === 'peace' || G.arc === 'peace2') { this.galSense(G); return; }
    if (G.armed && G.arc === 'cannon') this.galCrusade();
    this.galWar(); this.galSense(G);
  });
  P.galCrusade = function () {
    const G = this.gal, g2 = G.g === 2, wpn = V.GAL[G.g].weapon, ok = n => n.st !== 'destroyed' && n.id !== G.at && n.kind !== 'source' && n.kind !== 'secret' && n.kind !== 'haven';
    const sysT = G.nodes.filter(n => ok(n) && n.sys), any = G.nodes.filter(ok);
    G.ct = (G.ct || 0) + 1; const whole = (g2 ? G.ct % 4 !== 0 : G.ct % 3 === 0) || !sysT.some(n => n.sys.p.some(q => q.st === 'ok'));
    if (!whole) { const t = pick(sysT.filter(n => n.sys.p.some(q => q.st === 'ok'))), alive = t.sys.p.filter(q => q.st === 'ok'), q = pick(alive); q.st = 'dead'; G.pk = (G.pk || 0) + 1; G.destroyed++;
      if (alive.length === 1) { t.st = 'destroyed'; t.inf = -1; t.thr = 0; }
      this.ev('pkill', t.id, t.name, q.name, wpn); this.galLog(q.name + ' (' + t.name + ') was shattered by the ' + wpn); return; }
    const t = pick(sysT.length ? sysT : any); if (!t) return; t.st = 'destroyed'; t.inf = -1; t.thr = 0; if (t.sys) { t.sys.p.forEach(q => q.st = 'dead'); t.sys.dead = 1; } G.destroyed++; G.sk = (G.sk || 0) + 1;
    this.ev('pdestroy', t.id, t.name, wpn, t.sys ? 1 : 0); this.galLog((t.sys ? 'The whole ' + t.name + ' system' : t.name) + ' was destroyed by the ' + wpn);
  };
  P.galWar = function () {   // every fleet acts, seen or not; the crew only learns what its sensors (or later visits) show
    const G = this.gal, N = G.nodes, live = G.live || new Set(), see = id => live.has(id) || id === G.at;
    G.turn17 = (G.turn17 || 0) + 1;
    if (G.turn17 % V17.REINF === 0) { const kk = N.filter(n => n.st === 'kingdom' && n.kind !== 'secret' && !see(n.id)); if (kk.length) G.fl.push({ id: G.fid++, s: 'k', at: pick(kk).id, str: round(rnd(V17.KSTR[0], V17.KSTR[1])) }); }
    const fleetsAt = id => G.fl.filter(f => f.at === id && f.str > 0);
    for (const f of G.fl.slice()) {
      if (f.str <= 0) continue; const here = N[f.at], nb = here.adj.map(j => N[j]).filter(q => q.st !== 'destroyed' && q.kind !== 'source');
      if (f.s === 'k') {
        const tgt = nb.filter(q => q.st === 'free' && q.id !== G.at), bug = nb.filter(q => q.inf >= 0);
        if (tgt.length && random() < 0.5) {   // assault a Resistance world
          const t = pick(tgt), def = 2 + fleetsAt(t.id).filter(q => q.s === 'r').reduce((a, q) => a + q.str, 0) + (t.kind === 'haven' ? 4 : 0);
          const atk = f.str * rnd(0.6, 1.4), dv = def * rnd(0.6, 1.4);
          if (atk > dv) { t.st = 'kingdom'; t.thr = 0; f.at = t.id; f.str = max(1, f.str - 1); for (const r of fleetsAt(t.id).filter(q => q.s === 'r')) { r.str = max(0, r.str - 2); G.rLost++; } if (t.sys) t.sys.pl.forEach(p => p.st = 'kingdom'); if (see(t.id)) { this.ev('nodelost', t.id, t.name); this.galLog(t.name + ' was overrun by a Kingdom fleet'); } }
          else { f.str -= 2; G.kLost += 2; if (see(t.id)) this.galLog('A Kingdom fleet was thrown back at ' + t.name); }
        } else if (bug.length && random() < 0.5) { const t = pick(bug); f.at = t.id; t.inf = -1; f.str -= 1; G.kLost++; if (see(t.id)) this.ev('suppress', t.id, t.name); }
        else if (nb.length && random() < 0.6) { const k = nb.filter(q => q.st === 'kingdom'); if (k.length) { const t = pick(k); f.at = t.id; t.neu = 0; } }
      } else {
        const tgt = nb.filter(q => q.st === 'kingdom' && q.kind !== 'secret' && q.id !== G.at);
        if (tgt.length && random() < 0.45) { const t = pick(tgt), def = 1 + fleetsAt(t.id).filter(q => q.s === 'k').reduce((a, q) => a + q.str, 0);
          if (f.str * rnd(0.6, 1.4) > def * rnd(0.6, 1.4)) { t.st = 'free'; t.neu = 0; f.at = t.id; for (const k of fleetsAt(t.id).filter(q => q.s === 'k')) { k.str -= 2; G.kLost += 2; } if (t.sys) t.sys.pl.forEach(p => p.st = 'free'); if (see(t.id)) { this.ev('liberate', t.id, t.name); this.galLog('Resistance squadron freed ' + t.name); } }
          else { f.str -= 1; G.rLost++; } }
        else if (nb.length && random() < 0.4) { const fr = nb.filter(q => q.st === 'free' || q.kind === 'haven'); if (fr.length) f.at = pick(fr).id; }   // regroup / patrol friendly space
      }
    }
    for (const f of G.fl) if (f.str <= 0 && f.s === 'k') f.dead = 1;
    G.fl = G.fl.filter(f => f.str > 0);
    if (!G.fl.some(f => f.s === 'r') && random() < 0.3) G.fl.push({ id: G.fid++, s: 'r', at: G.at, str: 3 });
  };

  // ---------------- snapshot payload: fog of war + the three map levels ----------------
  W('snapshot', function (o) {
    this._gxJ = '';   // v17 does its own change detection (below) on the richer payload; keep v15's dedupe from hiding fog/fleet changes
    const out = o.call(this); const G = this.gal; if (!out.gx || !G) return out;
    const gx = out.gx, live = G.live || new Set([G.at]);
    gx.n = gx.n.map(r => { const n = G.nodes[r[0]], k = live.has(n.id) ? this.galTruth(n) : n.k;
      if (!n.seen && n.id !== G.src) return [n.id, '?', 'unk', n.x, n.y, 'unk', r[6] & 8, -1, 0, n.sec, 0, 0, '', 0, 0];
      const st = k ? k.st : n.st, fl = (k && k.thr ? 1 : 0) | (k && k.inf >= 0 ? 2 : 0) | (r[6] & 12);
      return [n.id, n.name, n.kind, n.x, n.y, n.id === G.src && !n.seen ? 'kingdom' : st, fl, k ? k.inf : -1, r[8], n.sec, live.has(n.id) ? 2 : 1, k ? k.f : 0, n.sys ? n.sys.sun : '', k ? k.np : 0, n.neu || 0];
    });
    gx.sec = G.secs.map(s => [s.id, s.seen ? s.name : '?', s.x, s.y, s.seen ? this.galCtl(s.id) : '?', s.seen]);
    const hl = new Set(); for (const n of G.nodes) for (const j of n.adj) { const a = n.sec, b = G.nodes[j].sec; if (a !== b) hl.add(min(a, b) + ':' + max(a, b)); }
    gx.hl = [...hl].map(s => s.split(':').map(Number));
    gx.q = !G.bf && !G.bd && G.arc === 'war' ? G.q : null;
    gx.sec0 = G.nodes[G.at].sec;
    const here = G.nodes[G.at]; gx.sys = here.sys ? { sun: here.sys.sun, sun2: here.sys.sun2, dead: here.sys.dead || 0, p: here.sys.p.map(q => [q.name, q.pk, q.sz, q.R, q.ph, q.per, q.spin, q.tilt, q.ring, q.moons, q.seed, q.st]), pl: here.sys.pl.map(q => [q.k, q.i, q.name, q.st, q.R || 0]) } : null;
    delete gx.log; gx.log = G.log.slice(-5);
    const js = JSON.stringify(gx);   // v16 change-detection, now on the v17 payload
    if (js === this._gyJ && this._gxN - (this._gyT || 0) < 60) delete out.gx; else { this._gyJ = js; this._gyT = this._gxN; }
    return out;
  });
  P.galCtl = function (si) {   // sector control as last known by the crew
    const G = this.gal, ns = G.nodes.filter(n => n.sec === si && n.seen), live = G.live || new Set(); if (!ns.length) return '?';
    let k = 0, r = 0, b = 0, u = 0; for (const n of ns) { const t = live.has(n.id) ? this.galTruth(n) : n.k || { st: n.st, inf: n.inf }; if (t.inf >= 0) b++; else if (t.st === 'free') r++; else if (t.st === 'kingdom' && n.neu) u++; else if (t.st === 'kingdom') k++; }
    const m = max(k, r, b, u); return b >= ns.length * 0.4 ? 'b' : m === r && r > 0 ? 'r' : m === k && k > 0 ? 'k' : 'n';
  };
  W('addClient', function (o, c, pref) { const r = o.call(this, c, pref); if (r) this._gyJ = ''; return r; });
  W('v13Dev', function (o, m, c) {
    if (o.call(this, m, c)) { if (this.gal) this.galSense(); return true; } const G = this.gal; if (!G) return false;
    if (m.op === 'galwar') { for (let i = 0; i < (m.n || 1); i++) this.galTurn(); this.makeOptions(); return true; }
    if (m.op === 'galsee') { for (const n of G.nodes) { n.seen = 1; G.secs[n.sec].seen = 1; n.k = this.galTruth(n); } return true; }
    return false;
  });
};
