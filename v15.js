'use strict';
// Spacebelts Optional v15: galaxy-map campaign (real locations, adjacency travel, consequences), wormhole relocation,
// hidden secret base + superweapon arc, allied fleets, peace + giant wormhole into galaxy 2, neutral infestations the Kingdom always contains.
module.exports = function install(Room, H) {
  const { D, ETYPES, WEAP, DIFFS, MTYPES, DT, rnd, pick, clamp, wrap, d2, segD2, BOLT_SPD } = H;
  const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round, sqrt } = Math;
  const V = D.V15, V13 = D.V13, P = Room.prototype;
  const W = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  const r1 = v => round(v * 10) / 10;
  const NA = ['Ar', 'Bel', 'Cor', 'Dra', 'Eph', 'Fal', 'Gal', 'Hes', 'Ith', 'Jor', 'Kel', 'Lum', 'Mor', 'Nyx', 'Ory', 'Pra', 'Quel', 'Ryn', 'Sol', 'Tar', 'Ul', 'Vey', 'Wen', 'Xan', 'Yr', 'Zeph'];
  const NB = ['a', 'ion', 'ara', 'ex', 'is', 'or', 'une', 'ath', 'os', 'ia', 'en', 'yx'], NC = ['', ' Prime', ' II', ' IV', ' Minor', ' Major', ' VII', ''];
  const SECT = ['Sector', 'Reach', 'Expanse', 'Verge', 'Drift'], NEB = ['Nebula', 'Veil', 'Shroud', 'Cloud'];
  const wpick = (list) => { let t = 0; for (const [, w] of list) t += w; let r = random() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };

  // ---------------- galaxy generation ----------------
  P.genGalaxy = function (g) {
    const GD = V.GAL[g], used = new Set(), nm = () => { let n, k = 0; do { n = pick(NA) + pick(NB) + pick(NC); } while (used.has(n) && ++k < 50); used.add(n); return n; };
    const nodes = [], cols = g === 1 ? 7 : 8, rows = 5;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      if (c === 0 && r !== 1) continue; if (c === cols - 1 && r !== 2) continue;
      if (c > 0 && c < cols - 1 && random() < 0.08) continue;
      const x = 60 + c * (880 / (cols - 1)) + (c > 0 && c < cols - 1 ? rnd(-34, 34) : 0), y = 66 + r * 110 + (c > 0 && c < cols - 1 ? rnd(-30, 30) : 0);
      nodes.push({ id: nodes.length, x: round(x), y: round(y), col: c, adj: [], st: 'kingdom', heat: 0, inf: -1, thr: 0, exp: 0, kind: 'planet' });
    }
    if (nodes.length > GD.N + 2) { const mid = nodes.filter(n => n.col > 0 && n.col < cols - 1); while (nodes.length > GD.N + 2) { const k = mid.splice(floor(random() * mid.length), 1)[0]; nodes.splice(nodes.indexOf(k), 1); } nodes.forEach((n, i) => n.id = i); }
    const link = (a, b) => { if (a === b || a.adj.includes(b.id)) return; a.adj.push(b.id); b.adj.push(a.id); };
    const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
    for (const n of nodes) { const near = nodes.filter(q => q !== n).sort((a, b) => dist(n, a) - dist(n, b)); for (const q of near.slice(0, 2)) if (n.adj.length < 4 && q.adj.length < 4 && dist(n, q) < 260) link(n, q); }
    // connectivity: join components by their closest pair
    for (let guard = 0; guard < 40; guard++) {
      const comp = new Array(nodes.length).fill(-1); let cN = 0; for (const n of nodes) { if (comp[n.id] >= 0) continue; const st = [n.id]; comp[n.id] = cN; while (st.length) { const k = st.pop(); for (const j of nodes[k].adj) if (comp[j] < 0) { comp[j] = cN; st.push(j); } } cN++; }
      if (cN <= 1) break; let best = null; for (const a of nodes) for (const b of nodes) if (comp[a.id] === 0 && comp[b.id] !== 0) { const d = dist(a, b); if (!best || d < best[2]) best = [a, b, d]; } link(best[0], best[1]);
    }
    const start = nodes.find(n => n.col === 0), src = nodes.find(n => n.col === cols - 1);
    for (const n of nodes) { n.kind = wpick(V.KIND_W); n.diff = clamp(floor(n.col / 2) + (random() < 0.3 ? -1 : 0) + (g - 1), 0, 3); }
    start.kind = 'haven'; start.st = 'free'; start.diff = 0; start.exp = 1; src.kind = 'source'; src.diff = 3;
    for (const k of ['station', 'convoy', 'sector', 'nebula', 'sun', 'mine', 'belt', 'outpost']) if (!nodes.some(n => n.kind === k)) { const pl = nodes.filter(n => n.kind === 'planet'); if (pl.length > 3) pick(pl).kind = k; }   // every kind of stop appears
    // the hidden secret base: mid/late map, at least two ways in
    const cand = nodes.filter(n => n.col >= 3 && n.col <= cols - 2 && n.adj.length >= 2 && n !== src && !n.adj.includes(src.id));
    const base = cand.length ? pick(cand) : nodes[floor(nodes.length / 2)]; base.kind = 'secret';
    for (const n of nodes) {
      if (n.kind === 'convoy') { const a = n.adj.map(i => nodes[i]).filter(q => q.kind !== 'secret'); n.name = a.length >= 2 ? `${nm().split(' ')[0]}–${nm().split(' ')[0]} Convoy Lane` : nm() + ' Convoy Lane'; }
      else if (n.kind === 'sector') n.name = nm().split(' ')[0] + ' ' + pick(SECT);
      else if (n.kind === 'nebula') n.name = nm().split(' ')[0] + ' ' + pick(NEB);
      else if (n.kind === 'sun') n.name = nm().split(' ')[0] + ' Star';
      else if (n.kind === 'mine') n.name = nm().split(' ')[0] + ' Mines';
      else if (n.kind === 'belt') n.name = nm().split(' ')[0] + ' Belt';
      else if (n.kind === 'station') n.name = nm().split(' ')[0] + ' Station';
      else if (n.kind === 'outpost') n.name = 'Outpost ' + nm().split(' ')[0];
      else if (n.kind === 'haven') n.name = g === 1 ? 'Resistance Haven' : 'Far Shore Landing';
      else if (n.kind === 'source') n.name = g === 1 ? 'The Throneworld (the Source)' : 'The Hive-Crown (the Source)';
      else if (n.kind === 'secret') n.name = g === 1 ? 'Black Talon Research Base' : 'Sylith Forge-Moon';
      else n.name = nm();
      n.pl = { name: n.name, seed: floor(random() * 1e6), kind: pick(D.PLANET_K) };
    }
    return { g, nodes, at: start.id, src: src.id, base: base.id, bf: 0, bd: 0, arc: 'war', prompt: null, bossDown: 0, armed: 0, destroyed: 0, discP: V.DISC_P, turn: 0, g2n: g === 2 ? this.mainDone : 0, log: [] };
  };
  P.galInit = function () { if (!this.gal) this.gal = this.genGalaxy(1); return this.gal; };
  P.galNode = function (id) { return this.gal && this.gal.nodes[id]; };
  P.galAdj = function (id) { const G = this.gal, n = G.nodes[id]; return n.adj.map(i => G.nodes[i]).filter(q => q.st !== 'destroyed' && (q.kind !== 'secret' || G.bf) && !(q.kind === 'secret' && G.bd) && q.kind !== 'source'); };
  P.galLog = function (t) { const G = this.gal; G.log.push(t); if (G.log.length > 8) G.log.shift(); };
  W('resetCampaign', function (o) { this.gal = null; o.call(this); });

  const kindType = (n, lv, okT) => { const opts = (V.KIND_TYPES[n.kind] || ['pirates']).filter(t => okT.includes(t)); return opts.length ? pick(opts) : 'pirates'; };
  // ---------------- mission options = the adjacent locations on the map ----------------
  W('makeOptions', function (o) {
    o.call(this); const G = this.galInit(), n = this.mainDone + 1, base = this.options;
    if (G.prompt === 'jump') { this.options = [
      { id: 'gj' + this.id(), kind: 'prompt', type: 'jump', level: n, diff: 3, planet: { name: 'The Great Wormhole', seed: 7, kind: 'gas' }, name: 'The Great Wormhole', title: 'DO WE GO? Enter the giant wormhole', mod: 'none', rmul: 1 },
      { id: 'gs' + this.id(), kind: 'prompt', type: 'stay', level: n, diff: 0, planet: G.nodes[G.at].pl, name: G.nodes[G.at].name, title: 'Stay and keep the peace', mod: 'none', rmul: 1 }]; this.votes.clear(); return; }
    const okT = Object.keys(MTYPES).filter(t => !MTYPES[t].adv && !MTYPES[t].story && (!MTYPES[t].minL || n >= MTYPES[t].minL) && (t !== 'flagship' || n >= 3));
    const main = base.find(x => x.kind === 'main'), sides = base.filter(x => x.kind === 'side' && x.type !== 'exterm' && x.type !== 'fleet'), exts = base.filter(x => x.type === 'exterm'), fleet0 = base.find(x => x.type === 'fleet');
    const adj = this.galAdj(G.at).sort((a, b) => (a.st === 'free') - (b.st === 'free') || (a.kind === 'secret') - (b.kind === 'secret') || b.x - a.x);
    const out = [], lvOff = (G.g - 1) * V.G2_LV;
    if (G.arc === 'cannon') { const bn = G.nodes[G.base]; out.push({ id: 'cs' + this.id(), kind: 'main', level: n + 2 + lvOff, diff: 3, type: 'cannon', node: bn.id, planet: bn.pl, name: bn.name, mod: 'none', title: `FINAL STAND: the ${V.GAL[G.g].weapon} at ${bn.name}`, allies: this.galAllies(), rmul: 3 }); }
    let mi = 0;
    if (main && G.arc === 'war') { const mn = adj.find(q => q.kind !== 'secret' && q.inf < 0 && !q.thr) || adj.find(q => q.kind !== 'secret') || G.nodes[G.at]; main.node = mn.id; main.name = mn.name; main.planet = mn.pl; main.level += lvOff; if (main.mod === 'none' && V.KIND_MOD[mn.kind]) main.mod = V.KIND_MOD[mn.kind];
      if (G.g === 2 && n - G.g2n >= V.BOSS2_AT && !G.bossDown) { main.type = 'finale2'; main.ch = 0; main.title = "Confront Empress Vyx'tal"; main.diff = 2; }
      else if (G.g === 2) { main.ch = 0; delete main.title; }
      out.push(main); mi = adj.indexOf(mn); }
    adj.forEach((nd, i) => {
      if (i === mi && main && G.arc === 'war' && nd.inf < 0) return;   // an infested main-mission world still offers its purge
      const sv = sides[i % max(1, sides.length)] || {}, diff = clamp(nd.diff + nd.heat, 0, 3), level = max(1, max(1, n - 1) + DIFFS[diff].lv) + lvOff;
      const op = { id: 's' + this.id(), kind: 'side', node: nd.id, diff, level, type: kindType(nd, level, okT), planet: nd.pl, name: nd.name, mod: V.KIND_MOD[nd.kind] || 'none', ion: level >= 2 && random() < 0.24 ? 1 : 0, sun: nd.kind === 'sun' || (level >= 3 && random() < 0.2) ? 1 : 0 };
      if (nd.kind === 'secret') Object.assign(op, { type: 'cannonbase', diff: 3, level: n + 3 + lvOff, title: `RAID the secret base: ${V.GAL[G.g].weapon} research`, mod: 'none' });
      else if (nd.inf >= 0 && this.races && this.races[nd.inf] && !this.races[nd.inf].ext) { const r = this.races[nd.inf]; Object.assign(op, { type: 'exterm', race: nd.inf, rname: r.name, rcol: r.col, title: `Purge the Space ${r.name} hive on ${nd.name}`, diff: 2 }); }
      else if (nd.thr) Object.assign(op, { type: 'defend', title: `DEFEND ${nd.name}: Kingdom counter-attack` });
      out.push(op);
    });
    if (out.filter(x => x.kind === 'side').length < 1) { const here = G.nodes[G.at], sv = sides[0] || {}; out.push({ id: 's' + this.id(), kind: 'side', node: here.id, diff: 0, level: max(1, n - 1) + lvOff, type: kindType(here, n, okT), planet: here.pl, name: here.name, mod: 'none', ion: sv.ion, title: 'Patrol ' + here.name }); }
    for (const x of exts) if (!out.some(q => q.type === 'exterm' && q.race === x.race)) { if (x.node == null) { const ni = G.nodes.find(q => q.inf === x.race && (q.id === G.at || G.nodes[G.at].adj.includes(q.id))); x.node = ni ? ni.id : G.at; } out.push(x); }
    const al = this.galAllies(), fl = Object.assign({}, fleet0 || { id: 'f' + this.id(), kind: 'side', level: n + 10, diff: 3, type: 'fleet', suicide: 1, planet: this.mkPlanet(), mod: 'none' });
    const src = G.nodes[G.src]; fl.node = src.id; fl.name = src.name; fl.planet = src.pl; fl.level += lvOff;
    if (G.arc === 'source') { fl.allied = al; fl.title = `CONFRONT THE SOURCE with ${al} allied fleets`; fl.kind = 'main'; out.unshift(fl); } else if (G.arc !== 'peace' && G.arc !== 'peace2') { fl.title = 'CONFRONT THE SOURCE · secret jump intel (SUICIDE)'; out.push(fl); }
    if (G.arc === 'peace') out.push({ id: 'gj' + this.id(), kind: 'side', type: 'jump', level: n, diff: 3, planet: { name: 'The Great Wormhole', seed: 7, kind: 'gas' }, name: 'The Great Wormhole', title: 'The giant wormhole still waits… DO WE GO?', mod: 'none', rmul: 1 });
    for (const op of out) { op.name = op.name || op.planet.name; op.rmul = op.rmul && op.type !== 'fleet' && op.kind !== 'side' ? op.rmul : +(1 + (op.ion ? V13.ION_BONUS : 0) + (op.sun ? V13.SUN_BONUS : 0) + (op.type === 'fleet' ? 5 : 0) + (op.type === 'exterm' ? 1 : 0) + (op.type === 'cannonbase' ? 1.5 : 0)).toFixed(2); }
    this.options = out; this.votes.clear();
  });
  P.galAllies = function () { const G = this.gal; if (!G) return 0; const free = G.nodes.filter(n => n.st === 'free').length; return clamp(2 + floor(free / 2), 3, 12); };

  // ---------------- missions ----------------
  W('chooseMission', function (o) { return o.call(this); });
  W('startMission', function (o, m) {
    const G = this.galInit();
    if (m && m.kind === 'prompt' || m && (m.type === 'jump' || m.type === 'stay')) {   // the "Do we go?" vote: no mission is flown
      if (m.type === 'jump') this.galJump(); else { G.prompt = null; G.arc = 'peace'; this.ev('gstay'); this.galLog('The crew chose to stay and keep the peace'); }
      this.makeOptions(); this.phase = 'map'; this.phaseT = this.humans() ? 16 : 2; this.votes.clear(); return;
    }
    if (m && G.g === 2) m = Object.assign({}, m, { dmul: (m.dmul || 1) * V.G2_HP, emul: (m.emul || 1) * V.G2_EN });
    o.call(this, m); const M = this.mission; if (!M) return; const L = M.level, s = this.ship;
    if (M.node == null && !M.worm) M.node = G.at; M.gal = G.g;
    const nd = G.nodes[M.node];
    if (nd && nd.inf >= 0 && M.type !== 'exterm' && M.type !== 'fleet' && this.races && this.races[nd.inf] && !this.races[nd.inf].ext) {   // an infested location: a hive and its brood fight everyone
      const a = random() * 2 * PI, hx = cos(a) * 1900, hy = sin(a) * 1900, hv = this.addEnemy(V13.HIVE, hx, hy, L, 'cre', true); hv.race = nd.inf; this.races[nd.inf].seen = 1;
      for (let k = 0; k < 3 + floor(L / 4); k++) { const c = this.addEnemy(V13.CRE, hx + rnd(-200, 200), hy + rnd(-200, 200), L, 'cre', true); c.race = nd.inf; }
    }
    if (M.type === 'cannonbase') { M.trickle = 22; M.fac = 'dom'; const c = this.addEnemy(V.PCANNON, 0, -1700, L, 'dom', true); c.static = 1; c.sw15 = 1; M.armed = 0; M.bossSpawned = 1; this.spawnWave(L, 0, 'dom'); this.ev('pcbase', G.g); }
    if (M.type === 'cannon') {
      M.trickle = 20; M.fac = 'dom'; M.armed = 1; M.bossSpawned = 1;
      const w = this.addEnemy(G.g === 2 ? V.CRUSHER : V.PCANNON, 0, -2000, L, 'dom', true); w.static = 1; w.sw15 = 1;
      const bo = this.addEnemy(G.g === 2 ? V.EMPRESS : 19, 700, -1300, L, 'dom', true); bo.boss = 1; bo.a = PI / 2; M.bossId = bo.id;
      this.spawnAllies(M.allies || this.galAllies(), L); this.spawnWave(L, 0, 'dom'); this.ev('fstand', G.g, M.allies || this.galAllies());
    }
    if (M.type === 'finale2') { M.trickle = 24; M.fac = 'dom'; const bo = this.addEnemy(V.EMPRESS, 0, -1700, L, 'dom', true); bo.boss = 1; bo.a = PI / 2; M.bossId = bo.id; M.bossSpawned = 1; this.ev('empress'); }
    if (M.type === 'fleet' && G.arc === 'source') {   // the allied armada: the swarm is already being cut down, the homebase is softened
      M.allied = M.allied || this.galAllies(); this.spawnAllies(M.allied, L);
      const hb = this.enemies.find(e => e.type === V13.HOME); if (hb) { hb.sh *= 0.4; hb.shm *= 0.4; for (const p of hb.ports) { p.hp *= 0.4; p.mhp = (p.mhp || p.hp) * 1; } }
      for (const e of this.enemies) if (e.moor) { e.hp *= 0.5; if (e.ports) for (const p of e.ports) p.hp *= 0.5; }
      if (this.sw) { const frac = min(0.8, 0.45 + 0.03 * M.allied); for (let i = 0; i < this.sw.n; i++) if (random() < frac) { this.sw.dead[i] = 1; } }
      this.ev('armada', M.allied);
    }
  });
  P.spawnAllies = function (n, L) {
    const s = this.ship; for (let i = 0; i < n; i++) { const a = PI / 2 + (i - (n - 1) / 2) * 0.32, d = 260 + (i % 3) * 90;
      this.allies.push({ id: this.id(), k: 'aw', x: s.x + cos(a) * d, y: s.y + sin(a) * d, a: -PI / 2, hp: 160 + 40 * L, mhp: 160 + 40 * L, r: 40, gc: rnd(0, 0.5), v: i % 4, ta: 0, gi: 0 }); }
  };
  W('enterWorm', function (o) {   // wormholes throw the crew to a different place on the galaxy map
    const G = this.galInit(), here = G.at, far = G.nodes.filter(n => n.id !== here && !G.nodes[here].adj.includes(n.id) && n.kind !== 'secret' && n.kind !== 'source' && n.st !== 'destroyed');
    const dest = far.length ? pick(far) : G.nodes[here];
    o.call(this); const M = this.mission; G.at = dest.id; dest.exp = 1; if (M) { M.node = dest.id; M.name = dest.name; M.planet = dest.pl; M.title = 'WORMHOLE → ' + dest.name; }
    this.ev('wreloc', dest.id, dest.name); this.galLog('A wormhole threw the crew to ' + dest.name);
  });
  W('invade', function (o, ri) {
    const n0 = this.enemies.length; o.call(this, ri); const G = this.gal, M = this.mission;
    if (G && M && M.node != null && this.enemies.length > n0 && random() < 0.6) { const nd = G.nodes[M.node], c = this.enemies[this.enemies.length - 1]; if (nd && nd.inf < 0 && nd.kind !== 'source' && c && c.race != null) { nd.inf = c.race; this.ev('infest', nd.id, nd.name, this.races[c.race].name); } }
  });
  W('endMission', function (o, win) {
    const M = this.mission, G = this.galInit(); o.call(this, win); if (!M) return;
    const nd = M.node != null ? G.nodes[M.node] : null;
    if (win) {
      if (nd && M.type !== 'fleet' && M.type !== 'cannon') {
        if (nd.st !== 'free') { nd.st = 'free'; this.ev('liberate', nd.id, nd.name); this.galLog(nd.name + ' liberated'); }
        nd.thr = 0; nd.heat = 0; if (nd.inf >= 0) { nd.inf = -1; this.ev('cleanse', nd.id, nd.name); }
        G.at = nd.id; nd.exp = 1; this.galDiscover(nd);
      }
      if (M.type === 'cannonbase') { G.bd = 1; G.bf = 1; const b = G.nodes[G.base]; b.st = 'razed'; this.ev('baseraid', b.name); this.galLog(b.name + ' destroyed before the weapon was armed'); }
      if (M.type === 'finale' || M.type === 'finale2') { G.bossDown = 1;
        if (!G.bd) { G.arc = 'cannon'; G.bf = 1; G.armed = 1; this.ev('bossflee', G.nodes[G.base].name, V.GAL[G.g].weapon); this.galLog(V.GAL[G.g].boss + ' fled to ' + G.nodes[G.base].name + ' and is arming the ' + V.GAL[G.g].weapon); }
        else { G.arc = 'source'; this.ev('bossdown', G.g); } }
      if (M.type === 'cannon') { G.arc = 'source'; G.bd = 1; G.armed = 0; G.nodes[G.base].st = 'razed'; this.ev('cannondown', V.GAL[G.g].weapon); this.galLog('The ' + V.GAL[G.g].weapon + ' is destroyed and ' + V.GAL[G.g].boss + ' is defeated'); }
      if (M.type === 'fleet') { const src = G.nodes[G.src]; src.st = 'free'; for (const q of G.nodes) if (q.st === 'kingdom') q.st = 'free'; G.arc = G.g === 1 ? 'peace' : 'peace2'; G.prompt = G.g === 1 ? 'jump' : null; this.ev('peace', G.g); this.galLog('PEACE: ' + V.GAL[G.g].foe + ' has fallen'); }
    } else if (nd && M.type !== 'fleet') {
      if (nd.st === 'free' && (M.type === 'defend' || M.type === 'defend2')) { nd.st = 'kingdom'; this.ev('nodelost', nd.id, nd.name); this.galLog(nd.name + ' fell back to the Kingdom'); }
      else nd.heat = min(2, nd.heat + 1);
    }
    this.galTurn(); this.makeOptions();
  });
  P.galDiscover = function (nd) {
    const G = this.gal; if (G.bf || G.bd) return;
    if (nd.adj.includes(G.base) && random() < G.discP) { G.bf = 1; this.ev('basefound', G.nodes[G.base].name, V.GAL[G.g].weapon); this.galLog('Scouts found ' + G.nodes[G.base].name + ': they are building a ' + V.GAL[G.g].weapon); }
  };
  P.galTurn = function () {   // the map moves on after every mission: counter-attacks, the superweapon, the creature spread and the Kingdom's purges
    const G = this.gal; if (!G || G.arc === 'peace' || G.arc === 'peace2') return; G.turn++;
    for (const n of G.nodes) if (n.thr && n.st === 'free' && n.id !== G.at) { if (n.thr >= 2) { n.st = 'kingdom'; n.thr = 0; this.ev('nodelost', n.id, n.name); this.galLog(n.name + ' was retaken by the Kingdom'); } else n.thr++; }
    if (random() < 0.35) { const cand = G.nodes.filter(n => n.st === 'free' && n.id !== G.at && !n.thr && n.adj.some(j => G.nodes[j].st === 'kingdom')); if (cand.length) { const t = pick(cand); t.thr = 1; this.ev('threat', t.id, t.name); } }
    if (G.armed && G.arc === 'cannon') {   // the armed superweapon destroys a world every turn
      const wk = V.GAL[G.g].wkind; let tg = G.nodes.filter(n => n.st !== 'destroyed' && n.id !== G.at && n.kind !== 'source' && n.kind !== 'secret' && n.kind !== 'haven' && (n.kind === wk || n.kind === 'planet'));
      if (tg.length === 0) tg = G.nodes.filter(n => n.st !== 'destroyed' && n.id !== G.at && n.kind !== 'source' && n.kind !== 'secret' && n.kind !== 'haven');   // no worlds of that kind left: it turns on the other locations
      if (tg.length) { const t = pick(tg.filter(n => n.kind === wk).length ? tg.filter(n => n.kind === wk) : tg); t.st = 'destroyed'; t.inf = -1; t.thr = 0; G.destroyed++; this.ev('pdestroy', t.id, t.name, V.GAL[G.g].weapon); this.galLog(t.name + ' was destroyed by the ' + V.GAL[G.g].weapon); }
    }
    this.galSpread();
  };
  P.galSpread = function () {
    const G = this.gal; if (!this.races) return; const open = this.races.map((r, i) => r.ext ? -1 : i).filter(i => i >= 0);
    for (const n of G.nodes) if (n.inf >= 0 && this.races[n.inf] && this.races[n.inf].ext) n.inf = -1;
    const inf = G.nodes.filter(n => n.inf >= 0);
    for (const n of inf) if (random() < V.SPREAD_P) { const nb = n.adj.map(j => G.nodes[j]).filter(q => q.inf < 0 && q.st !== 'destroyed' && q.kind !== 'source' && q.kind !== 'secret'); if (nb.length) { const t = pick(nb); t.inf = n.inf; this.ev('spread', t.id, t.name, this.races[n.inf].name); } }
    if (open.length && random() < 0.12) { const cand = G.nodes.filter(n => n.inf < 0 && n.st === 'kingdom' && n.kind !== 'source' && n.kind !== 'secret'); if (cand.length) { const t = pick(cand), ri = pick(open); t.inf = ri; this.races[ri].seen = 1; this.ev('infest', t.id, t.name, this.races[ri].name); } }
    this.galSuppress();
  };
  P.galSuppress = function () {   // the Kingdom always contains the neutrals: purges in its own territory + a hard cap, no matter how strong they get
    const G = this.gal, cap = max(2, floor(G.nodes.length * 0.15)); let inf = G.nodes.filter(n => n.inf >= 0), purged = 0;
    for (const n of inf) if (n.st === 'kingdom' && random() < min(0.9, 0.15 + 0.1 * inf.length)) { n.inf = -1; purged++; this.ev('suppress', n.id, n.name); }
    inf = G.nodes.filter(n => n.inf >= 0);
    while (inf.length > cap) { const here = G.nodes[G.at]; inf.sort((a, b) => hypot(b.x - here.x, b.y - here.y) - hypot(a.x - here.x, a.y - here.y)); const t = inf.shift(); t.inf = -1; purged++; this.ev('suppress', t.id, t.name); }
    if (purged) this.galLog('Kingdom purge fleets suppressed ' + purged + ' infestation' + (purged > 1 ? 's' : ''));
    return purged;
  };
  P.galJump = function () {   // through the giant wormhole: a new, harder galaxy
    const G0 = this.gal, G = this.gal = this.genGalaxy(2); G.g2n = this.mainDone; G.from = G0.g;
    if (this.races) this.races.forEach(r => { r.ext = 0; r.seen = 0; });
    this.ev('gjump', 2, V.GAL[2].name); this.galLog('Arrived in ' + V.GAL[2].name + '. ' + V.GAL[2].foe + ' rules here');
  };

  // ---------------- in-mission: superweapons, the Empress, allied warships, the Kingdom fighting the neutrals ----------------
  W('step', function (o) { o.call(this); if (this.phase === 'mission' && this.mission) this.v15Tick(); });
  W('fireEB', function (o, x, y, ang, w, tg, L, extra) {
    const n0 = this.eb.length; const r = o.call(this, x, y, ang, w, tg, L, extra); const Wp = WEAP[w] || {};
    let pw = 0; for (let i = n0; i < this.eb.length; i++) { const b = this.eb[i]; b.pw = (Wp.sd || 1) * (b.dm || 1) * (1 + 0.07 * ((L || 1) - 1)); pw = b.pw; }
    for (let i = this.events.length - 1; i >= max(0, this.events.length - 4); i--) if (this.events[i][0] === 'ef') { this.events[i][5] = r1(pw); break; }
    return r;
  });
  P.v15Tick = function () {
    const M = this.mission, s = this.ship, L = M.level, H = this.hostiles();
    // Kingdom ships fire on neutral creatures/hives near them; the damage scales with the creature so they can always suppress it
    if (this.tickN % 6 === 0) { const cre = this.enemies.filter(e => !e.dead && (e.type === V13.CRE || e.type === V13.HIVE)); if (cre.length) for (const e of this.enemies) {
      if (e.dead || e.fac === 'cre' || e.fac === 'neu' || e.type === 10 || e.warp > 0) continue; e.kc = (e.kc || rnd(0, 1)) - 0.2; if (e.kc > 0) continue;
      let tg = null, bd = 700 * 700; for (const c of cre) { const q = d2(c, e); if (q < bd) { bd = q; tg = c; } } if (!tg) continue;
      e.kc = 1.2; const dm = max(1.5, tg.mhp * 0.07); tg.hp -= dm; this.ev('kf', round(e.x), round(e.y), round(tg.x), round(tg.y), r1(min(9, 0.5 + dm / 6)));
      if (tg.hp <= 0 && !tg.dead) this.killEnemy(tg, 0); } }
    // allied warships
    for (const a of this.allies) { if (a.k !== 'aw') continue;
      let tg = null, bd = 1e12; for (const e of this.enemies) { if (e.dead || e.type === 10 || e.fac === 'neu' || e.warp > 0) continue; const q = d2(e, a); if (q < bd) { bd = q; tg = e; } }
      const tx = tg ? tg.x : s.x, ty = tg ? tg.y : s.y - 400, d = sqrt(bd) || 1, ta = atan2(ty - a.y, tx - a.x);
      const want = tg ? (tg.r || 30) + 380 : 260, sp = 150; let mx = cos(ta), my = sin(ta); if (tg && d < want) { mx = -sin(ta); my = cos(ta); }
      a.x += mx * sp * DT; a.y += my * sp * DT; a.a = ta; a.ta = ta; a.gc -= DT;
      if (tg && d < 950 && a.gc <= 0) { a.gc = 0.5; for (const o of [-6, 6]) this.addBolt(a.x + cos(ta) * 40 - sin(ta) * o, a.y + sin(ta) * 40 + cos(ta) * o, ta + rnd(-0.04, 0.04), BOLT_SPD, 1.4 + 0.12 * L, 0, 9, 1.5); }
      if (this.tickN % 30 === 0) { let near = 0; for (const e of this.enemies) if (!e.dead && e.fac !== 'neu' && e.type !== 10 && d2(e, a) < 520 * 520) near++; if (this.sw) near += 3; a.hp -= min(10, near) * 0.25 * (1 + 0.1 * L); if (a.hp <= 0) { a.dead = 1; this.ev('boom', round(a.x), round(a.y), 2, 40); } } }
    for (const e of this.enemies) { if (e.dead) continue;
      if (e.type === V.PCANNON && M.armed) {   // Worldbreaker: telegraphed giant beam
        e.pc = (e.pc == null ? 4 : e.pc) - DT;
        if (e.pc <= 2.2 && !e.ch) { e.ch = 1; e.ba = atan2(s.y - e.y, s.x - e.x); this.ev('pcch', round(e.x), round(e.y), r1(e.ba * 10) / 10, 2.2); }
        if (e.pc <= 0) { e.pc = 7; e.ch = 0; const x2 = e.x + cos(e.ba) * 5000, y2 = e.y + sin(e.ba) * 5000; this.ev('pcb', round(e.x), round(e.y), round(x2), round(y2));
          if (!s.dead && segD2(e.x, e.y, x2, y2, s.x, s.y) < 90 * 90) this.hitShip(s.x, s.y, 7 + 0.6 * L, 4, null);
          for (const a of this.allies) if (a.k === 'aw' && segD2(e.x, e.y, x2, y2, a.x, a.y) < 100 * 100) { a.hp -= a.mhp * 0.6; if (a.hp <= 0) { a.dead = 1; this.ev('boom', round(a.x), round(a.y), 2, 40); } } } }
      if (e.type === V.CRUSHER) {   // Sun Crusher: gravity crush pulses
        e.pc = (e.pc == null ? 5 : e.pc) - DT;
        if (e.pc <= 0) { e.pc = 8; this.ev('crush', round(e.x), round(e.y), 1300); const d = hypot(s.x - e.x, s.y - e.y);
          if (!s.dead && d < 1300) { this.hitShip(s.x, s.y, 3 + 0.35 * L, 2, null); s.vx += (e.x - s.x) / d * 380; s.vy += (e.y - s.y) / d * 380; } } }
      if (e.type === V.EMPRESS) {   // distinct attacks: spiral spore barrage + gravity lash
        e.sp = (e.sp == null ? 3 : e.sp) - DT; e.gl = (e.gl == null ? 6 : e.gl) - DT;
        if (e.sp <= 0) { e.sp = 5.5; const ph = random() * PI; for (let k = 0; k < 18; k++) this.fireEB(e.x, e.y, ph + k * 2 * PI / 18, 'flak', s, L); this.ev('spore', round(e.x), round(e.y)); }
        const d = hypot(s.x - e.x, s.y - e.y);
        if (e.gl <= 0 && d < 1500 && !s.dead) { e.gl = 9; s.vx += (e.x - s.x) / d * 520; s.vy += (e.y - s.y) / d * 520; this.hitShip(s.x, s.y, 1 + 0.15 * L, 1, null); this.ev('glash', round(e.x), round(e.y), round(s.x), round(s.y)); } }
    }
    // win / pacing for the new mission types
    if (M.type === 'cannonbase' || M.type === 'cannon' || M.type === 'finale2') {
      M.trickle -= DT; if (M.trickle <= 0 && H < 10) { M.trickle = M.type === 'cannon' ? 18 : 24; this.spawnWave(L, 1, 'dom'); }
      const wpn = this.enemies.find(e => (e.type === V.PCANNON || e.type === V.CRUSHER) && !e.dead), boss = M.bossId ? this.enemies.find(e => e.id === M.bossId && !e.dead) : null;
      M.stl = (wpn ? 1 : 0) + (boss ? 1 : 0);
      if (M.type === 'cannonbase' && !wpn) return this.endMission(true);
      if (M.type === 'cannon' && !wpn && !boss) return this.endMission(true);
      if (M.type === 'finale2' && !boss) return this.endMission(true);
    }
  };
  W('addClient', function (o, c, pref) { const r = o.call(this, c, pref); if (r) { this._gxJ = ''; this._gxN = ((this._gxN || 0) | 3) + 1; } return r; });   // v16: a joiner gets the map on the next snapshot
  W('snapshot', function (o) {
    const out = o.call(this);
    if (out.eb) for (let i = 0; i < out.eb.length; i++) { const b = this.eb[i]; if (b) out.eb[i][8] = r1(b.pw || 0); }
    const G = this.gal;
    this._gxN = (this._gxN || 0) + 1;
    if (G && this._gxN % (this.phase === 'mission' ? 45 : 4) === 1) {   // checked ~4x/s off-mission (every 3 s in a mission); v16: only SENT when it changed (or every ~4 s as a refresh for late joiners)
      const adj = new Set(this.galAdj(G.at).map(n => n.id)), hid = n => n.kind === 'secret' && !G.bf;
      out.gx = { g: G.g, gn: V.GAL[G.g].name, foe: V.GAL[G.g].foe, boss: V.GAL[G.g].boss, sp: V.GAL[G.g].species, wpn: V.GAL[G.g].weapon, at: G.at, src: G.src, arc: G.arc, pr: G.prompt, bf: G.bf, bd: G.bd, ds: G.destroyed, al: this.galAllies(), log: G.log.slice(-5),
        n: G.nodes.filter(n => !hid(n)).map(n => [n.id, n.name, n.kind, n.x, n.y, n.st, (n.thr ? 1 : 0) | (n.inf >= 0 ? 2 : 0) | (n.exp ? 4 : 0) | (adj.has(n.id) ? 8 : 0), n.inf, clamp(n.diff + n.heat, 0, 3)]),
        e: [].concat(...G.nodes.filter(n => !hid(n)).map(n => n.adj.filter(j => j > n.id && !hid(G.nodes[j])).map(j => [n.id, j]))) };
      const js = JSON.stringify(out.gx);
      if (js === this._gxJ && this._gxN - (this._gxT || 0) < 60) delete out.gx; else { this._gxJ = js; this._gxT = this._gxN; }
    }
    return out;
  });
  W('v13Dev', function (o, m, c) {
    if (o.call(this, m, c)) return true; const G = this.galInit();
    if (m.op === 'gal') { if (m.at != null) G.at = m.at | 0; if (m.arc) G.arc = m.arc; if (m.prompt !== undefined) G.prompt = m.prompt; if (m.bf != null) G.bf = m.bf; if (m.g === 2 && G.g !== 2) this.galJump(); if (m.armed != null) G.armed = m.armed; if (m.md != null) this.mainDone = m.md | 0; this.makeOptions(); return true; }
    if (m.op === 'galwin') { for (let i = 0; i < (m.n || 1); i++) { const adj = this.galAdj(G.at).filter(q => q.kind !== 'secret' && q.st === 'kingdom'); if (!adj.length) break; const nd = adj[floor(random() * adj.length)]; nd.st = 'free'; nd.thr = 0; G.at = nd.id; nd.exp = 1; this.galDiscover(nd); this.ev('liberate', nd.id, nd.name); this.galTurn(); } this.makeOptions(); return true; }
    if (m.op === 'galturn') { for (let i = 0; i < (m.n || 1); i++) this.galTurn(); this.makeOptions(); return true; }
    if (m.op === 'galinf') { const nd = G.nodes[m.node | 0]; this.v13Init(); nd.inf = m.race | 0; this.races[nd.inf].seen = 1; this.makeOptions(); return true; }
    return false;
  });
};
