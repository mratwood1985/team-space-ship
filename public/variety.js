// v14 "variety update": the registry/manifest for sound variants, animation variants and the new music tracks.
// Shared by the browser (window.VARIETY) and Node tests (require). Pure data + deterministic generators, no DOM.
(function (root) {
  'use strict';
  const NV = 12;   // every sound and every animation key gets 12 variants (>= 10 asked for)
  const h = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  // Random pick per key with no immediate repeat (and no repeat of the last 3 when n is big enough).
  function makePicker(rand) {
    rand = rand || Math.random; const hist = {};
    return function pick(key, n) {
      n = n || NV; const H = hist[key] || (hist[key] = []), avoid = Math.min(3, n - 1);
      let v, guard = 0; do { v = Math.floor(rand() * n); } while (H.slice(-avoid).indexOf(v) >= 0 && ++guard < 50);
      H.push(v); if (H.length > 4) H.shift(); return v;
    };
  }

  // ---------------- SOUND ----------------
  // Every SFX key. Weapon sounds are split per gun type, explosions per size; every game event without its own
  // SFX function still gets a key ('ev:<code>') so the one-off tones in event handlers vary too.
  const SFX_KEYS = {
    'laser:1': 'player gun laser', 'laser:1.5': 'port cannon', 'laser:2': 'pilot nose laser', 'laser:5': 'nova/lance shot', 'laser:7': 'beam pulse', 'laser:4': 'missile launch',
    'elaser:0': 'enemy laser', 'elaser:1': 'enemy missile', 'elaser:ion': 'enemy ion cannon', rocket: 'rocket', 'boom:0': 'explosion tiny', 'boom:1': 'explosion small', 'boom:2': 'explosion medium',
    'boom:3': 'explosion large', 'boom:4': 'explosion huge', block: 'shield block', armor: 'armor ping', hit: 'hull hit', alarm: 'alarm', fixed: 'section repaired', coin: 'credit pickup', core: 'upgrade / port installed',
    flip: 'flip / toggle', bomb: 'bomb drop', ui: 'UI click', pd: 'point defense', win: 'victory stinger', lose: 'defeat stinger', wave: 'wave incoming', launch: 'dock launch', ability: 'ability', buff: 'crew buff',
    charge: 'charge-up', pip: 'engineer pip', lance: 'shield lance', stun: 'stun', ionf: 'ion fire',
    // events whose sounds are played inline (all go through the same variant engine)
    'ev:kz': 'kamikaze', 'ev:shb': 'shield break', 'ev:shu': 'shield online', 'ev:shk': 'shield shock', 'ev:esh': 'enemy shield hit', 'ev:flare': 'flare', 'ev:warp': 'warp', 'ev:pwr': 'power', 'ev:sd': 'section down',
    'ev:wsw': 'wormhole swirl', 'ev:emp': 'EMP', 'ev:spulse': 'shield pulse', 'ev:rv': 'restart vote', 'ev:rfl': 'reflect', 'ev:mboom': 'volatile blast', 'ev:pot': 'space potato', 'ev:latch': 'potato latch',
    'ev:chew': 'potato chew', 'ev:bite': 'creature bite', 'ev:grab': 'tongue grab', 'ev:tongue': 'tongue lash', 'ev:tcut': 'tongue cut', 'ev:hyper': 'hyperspace tear', 'ev:worm': 'wormhole open', 'ev:wormin': 'wormhole sucked in',
    'ev:ionw': 'ionic wave', 'ev:ionhit': 'ionic hit', 'ev:flare0': 'solar flare', 'ev:fire': 'ship on fire', 'ev:ext': 'fire extinguished', 'ev:hivek': 'hive destroyed', 'ev:exterm': 'race exterminated', 'ev:swk': 'swarm kill',
    'ev:fleetno': 'fleet vote failed', 'ev:dlg': 'dialogue blip', 'ev:comm': 'comm blip', 'ev:finn': 'Finn callout blip', 'ev:lowhull': 'low-hull alarm', 'ev:geiger': 'radiation geiger', 'ev:wind': 'nebula wind',
    'ev:pcch': 'planet cannon charge', 'ev:pcb': 'planet cannon beam', 'ev:crush': 'sun crusher pulse', 'ev:spore': 'empress spores', 'ev:glash': 'gravity lash', 'ev:liberate': 'world liberated', 'ev:nodelost': 'world lost',
    'ev:basefound': 'secret base found', 'ev:pdestroy': 'world destroyed', 'ev:pkill': 'planet shattered', 'ev:warp': 'warp jump', 'ev:empress': 'empress arrives', 'ev:cblk': 'cube block breaks off', 'ev:cdf': 'ordnance deflects off a cube', 'ev:bulw': 'bulwark shield up', 'ev:bwb': 'bulwark blocks a hit', misc: 'any other blip'
  };
  // 12 structural profiles: they change waveform, pitch envelope, filters, layers and noise, not just pitch.
  const SFX_PROFILES = [
    { n: 'original' },
    { n: 'bright', wave: { sine: 'triangle', triangle: 'square', square: 'sawtooth' }, pm: [1.18, 1.32], hp: 500 },
    { n: 'dark', wave: { sawtooth: 'triangle', square: 'triangle' }, pm: [0.72, 0.84], lp: 900, q: 2 },
    { n: 'chorus', det: 14, pm: [0.95, 1.05] },
    { n: 'sub-heavy', sub: 1, pm: [0.86, 0.94], dm: 1.15 },
    { n: 'reverse sweep', rev: 1, pm: [0.95, 1.1] },
    { n: 'wah', bp: 1, q: 7, pm: [0.9, 1.1] },
    { n: 'crunch', drive: 6, pm: [0.92, 1.0] },
    { n: 'shimmer', oct: 1, dm: 1.3, pm: [1.0, 1.08] },
    { n: 'snappy', dm: 0.6, click: 1, pm: [1.05, 1.2] },
    { n: 'vibrato', vib: [16, 34], pm: [0.95, 1.05] },
    { n: 'glass ring', wave: { sawtooth: 'sine', square: 'triangle' }, pm: [1.4, 1.6], breath: 1, oct: 1 }
  ];
  function sfxVariant(key, v) {
    const P = SFX_PROFILES[v % SFX_PROFILES.length], R = rng(h(key) * 31 + v * 977);
    const pm = P.pm ? P.pm[0] + R() * (P.pm[1] - P.pm[0]) : 1;
    return { n: P.n, v, wave: P.wave || null, pm, dm: (P.dm || 1) * (0.9 + R() * 0.2), hp: P.hp || 0, lp: P.lp ? P.lp * (0.8 + R() * 0.5) : 0, q: P.q || 1, bp: !!P.bp,
      det: P.det ? P.det * (0.7 + R() * 0.6) : 0, sub: !!P.sub, rev: !!P.rev, drive: P.drive || 0, oct: !!P.oct, click: !!P.click, vib: P.vib ? P.vib[0] + R() * (P.vib[1] - P.vib[0]) : 0, breath: !!P.breath,
      nf: 0.7 + R() * 0.8, nt: ['lowpass', 'bandpass', 'highpass'][Math.floor(R() * 3)] };
  }

  // ---------------- ANIMATION ----------------
  const PALETTES = [   // hue shift (deg), saturation mul, lightness add, accent
    { n: 'stock', hs: 0, sm: 1, la: 0, ac: '#ffffff' }, { n: 'ember', hs: -18, sm: 1.2, la: 0, ac: '#ffcf6a' }, { n: 'plasma', hs: 40, sm: 1.1, la: 0.04, ac: '#ff7af5' },
    { n: 'ice', hs: 170, sm: 0.8, la: 0.08, ac: '#c8f4ff' }, { n: 'toxic', hs: 80, sm: 1.2, la: 0, ac: '#b6ff5a' }, { n: 'solar', hs: 14, sm: 1.3, la: 0.1, ac: '#fff3a0' },
    { n: 'void', hs: 250, sm: 0.9, la: -0.04, ac: '#b08cff' }, { n: 'rose', hs: -40, sm: 1.1, la: 0.06, ac: '#ffb0d0' }, { n: 'pale', hs: 0, sm: 0.35, la: 0.15, ac: '#f0f4ff' },
    { n: 'teal', hs: 140, sm: 1.0, la: 0, ac: '#5affe0' }, { n: 'gold', hs: 25, sm: 1.4, la: -0.02, ac: '#ffd24a' }, { n: 'neon', hs: 200, sm: 1.5, la: 0.05, ac: '#5ab8ff' }
  ];
  const PATTERNS = ['scatter', 'shell', 'cone', 'spiral', 'cross', 'star', 'double band', 'fountain', 'halo', 'clumps', 'burst-and-hang', 'drift'];
  const SHAPES = ['square', 'dot', 'diamond', 'streak', 'plus', 'shard'];
  const ACCENTS = ['sparkle orbit', 'dashed ring', 'spiral arms', 'chevrons', 'hex lattice', 'lightning', 'dot halo', 'petals', 'starburst', 'ripple rings', 'triangles', 'glints'];
  const VFX_KEYS = {
    muzzle_player: 'player muzzle flash', muzzle_enemy: 'enemy muzzle flash', trail_gun: 'gun bolt trail', trail_pilot: 'pilot laser trail', trail_port: 'port cannon trail', trail_nova: 'nova/lance trail',
    trail_enemy: 'enemy bolt trail', trail_missile: 'missile smoke trail', impact: 'bullet impact', shield_hit: 'shield hit', shield_ripple: 'shield bubble ripple', shield_break: 'shield break',
    'explosion:0': 'explosion tiny', 'explosion:1': 'explosion small', 'explosion:2': 'explosion medium', 'explosion:3': 'explosion large', 'explosion:4': 'explosion huge', debris: 'debris',
    port_destroyed: 'port destroyed', engine_exhaust: 'engine exhaust', warp: 'warp jump', hyper_tear: 'hyperspace tear', wormhole: 'wormhole swirl', kamikaze_blast: 'kamikaze blast', volatile_blast: 'volatile core blast',
    creature_bite: 'creature bite', tongue: 'tongue grapple', potato: 'potato uncloak/latch', fire: 'ship fire', ion_wave: 'ionic wave', solar_flare: 'solar flare', pickup: 'pickup / credits', extinguish: 'fire extinguish',
    emp: 'EMP ring', pulse: 'shield pulse', dock: 'dock / launch', reflect: 'reflected bolt', stun: 'stun arcs', repair: 'repair sparks', point_defense: 'point defense', armor: 'armor ping', swarm_kill: 'swarm kill',
    hive: 'hive destroyed', ui_toast: 'UI toast', ui_banner: 'UI banner', ui_panel: 'UI panel open', misc: 'any other effect'
  };
  // every server event code the client reacts to maps to an animation key (unknown codes fall back to 'misc')
  const EVENT_VFX = { b: 'muzzle_player', ef: 'muzzle_enemy', x: 'impact', hit: 'impact', esh: 'shield_hit', blk: 'shield_hit', shk: 'shield_break', shb: 'shield_break', boom: 'explosion:2', ek: 'explosion:2', pk: 'port_destroyed', port_k: 'port_destroyed',
    dock: 'dock', launch: 'dock', warp: 'warp', hyper: 'hyper_tear', worm: 'wormhole', wormin: 'wormhole', wsw: 'wormhole', kz: 'kamikaze_blast', mboom: 'volatile_blast', bite: 'creature_bite', grab: 'tongue', tongue: 'tongue', tcut: 'tongue',
    pot: 'potato', latch: 'potato', unlatch: 'potato', fire: 'fire', ionw: 'ion_wave', ionhit: 'ion_wave', flare0: 'solar_flare', flare: 'solar_flare', cv: 'pickup', pick: 'pickup', ext: 'extinguish', emp: 'emp', spulse: 'pulse', rfl: 'reflect',
    stun: 'stun', sr: 'repair', hc: 'repair', pd: 'point_defense', arm: 'armor', swk: 'swarm_kill', hivek: 'hive', exterm: 'hive', sh: 'impact', lance: 'pulse' };
  function vfxVariant(key, v) {   // Latin-square style: within a key every variant has a different palette AND pattern AND accent
    const o = h(key) % NV, R = rng(h(key) * 17 + v * 131);
    return { v, pal: (v + o) % NV, pat: (v * 5 + o) % NV, shape: (v + Math.floor(o / 2)) % SHAPES.length, acc: (v * 7 + o) % NV,
      life: 0.72 + ((v * 3 + o) % NV) / NV * 0.7, speed: 0.75 + ((v * 7 + o + 3) % NV) / NV * 0.6, count: 0.75 + ((v + o + 6) % NV) / NV * 0.55, width: 0.7 + R() * 0.9, echo: (v + o) % 3 === 0 ? 1 : 0, spin: R() < 0.5 ? -1 : 1 };
  }

  // ---------------- MUSIC: 12 new procedural tracks ----------------
  // deg = scale degrees (index into scale, +7 = octave up), null = rest. drums: k kick, s snare, h hat, o open hat, c clap.
  const TRACKS = [
    { id: 'nebula-hop', n: 'Nebula Hop', style: 'bouncy space-funk', bpm: 112, root: 50, scale: [0, 2, 4, 7, 9], swing: 0.12, lead: 'square', bass: 'triangle', pad: 'sine', cut: 2200,
      prog: [0, 3, 4, 0], bassPat: [0, null, 0, 7, null, 0, 12, null, 0, null, 0, 7, null, 5, 7, null], drums: { k: 'x...x...x..x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      mel: [0, null, 2, 3, 4, null, 3, 2, 0, null, 4, null, 5, 4, 3, null], arp: 0, bells: 1, form: ['i', 'A', 'A', 'B', 'A', 'b', 'B', 'o'] },
    { id: 'orbit-lullaby', n: 'Orbit Lullaby', style: 'atmospheric ambient drift', bpm: 76, root: 45, scale: [0, 2, 3, 7, 8], swing: 0, lead: 'sine', bass: 'sine', pad: 'triangle', cut: 1400,
      prog: [0, 5, 3, 4], bassPat: [0, null, null, null, null, null, null, null, 7, null, null, null, null, null, null, null], drums: { k: 'x...............', s: '................', h: '....x.......x...' },
      mel: [4, null, null, 3, null, null, 2, null, null, null, 0, null, null, null, null, null], arp: 1, bells: 1, form: ['i', 'A', 'B', 'b', 'A', 'B', 'o'] },
    { id: 'comet-skate', n: 'Comet Skate', style: 'fast bouncy chiptune', bpm: 150, root: 52, scale: [0, 2, 4, 5, 7, 9, 11], swing: 0, lead: 'square', bass: 'square', pad: 'triangle', cut: 3200,
      prog: [0, 4, 5, 3], bassPat: [0, 0, 7, 0, 0, 7, 0, 12, 0, 0, 7, 0, 5, 5, 7, 7], drums: { k: 'x...x...x...x...', s: '....x.......x..x', h: '.x.x.x.x.x.x.x.x' },
      mel: [0, 2, 4, 7, 6, 4, 2, 4, 5, 4, 2, 0, 2, null, 4, null], arp: 1, bells: 0, form: ['A', 'A', 'B', 'B', 'b', 'A', 'B', 'o'] },
    { id: 'zero-g-lounge', n: 'Zero-G Lounge', style: 'jazzy lounge, swung', bpm: 96, root: 48, scale: [0, 2, 3, 5, 7, 9, 10], swing: 0.22, lead: 'triangle', bass: 'sine', pad: 'sine', cut: 1800,
      prog: [1, 4, 0, 5], bassPat: [0, null, 4, null, 7, null, 9, null, 10, null, 9, null, 7, null, 4, null], drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x..xx..xx..xx..x' },
      mel: [4, null, 6, 7, null, 6, 4, null, 2, null, 3, 4, null, null, null, null], arp: 0, bells: 0, form: ['i', 'A', 'B', 'A', 'b', 'B', 'o'] },
    { id: 'pulsar-parade', n: 'Pulsar Parade', style: 'marching synth-pop', bpm: 124, root: 47, scale: [0, 2, 4, 5, 7, 9, 11], swing: 0.05, lead: 'sawtooth', bass: 'sawtooth', pad: 'square', cut: 2600,
      prog: [0, 0, 3, 4], bassPat: [0, null, 0, null, 7, null, 7, null, 5, null, 5, null, 7, null, 12, null], drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', c: '............x...' },
      mel: [7, null, 7, 6, 4, null, 2, null, 4, 4, 5, 4, 2, null, 0, null], arp: 1, bells: 0, form: ['i', 'A', 'B', 'A', 'B', 'b', 'B', 'o'] },
    { id: 'starlight-bubbles', n: 'Starlight Bubbles', style: 'cute bubbly pop', bpm: 132, root: 55, scale: [0, 2, 4, 7, 9], swing: 0.08, lead: 'sine', bass: 'triangle', pad: 'triangle', cut: 3000,
      prog: [0, 2, 3, 1], bassPat: [0, null, 12, null, 0, 7, null, 12, 0, null, 12, null, 5, null, 7, null], drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: '..x...x...x...x.' },
      mel: [0, 4, 7, 4, 5, null, 4, 2, 0, 2, 4, null, 2, null, 0, null], arp: 0, bells: 1, form: ['A', 'B', 'A', 'b', 'B', 'B', 'o'] },
    { id: 'dark-matter-drift', n: 'Dark Matter Drift', style: 'deep atmospheric minor drone', bpm: 84, root: 40, scale: [0, 1, 3, 5, 7, 8, 10], swing: 0, lead: 'triangle', bass: 'sawtooth', pad: 'sawtooth', cut: 900,
      prog: [0, 5, 0, 6], bassPat: [0, null, null, 0, null, null, 0, null, null, null, 7, null, null, 5, null, null], drums: { k: 'x.........x.....', s: '........x.......', h: '..x...x...x...x.' },
      mel: [0, null, null, null, 1, null, 0, null, null, null, 6, null, 5, null, null, null], arp: 1, bells: 0, form: ['i', 'A', 'A', 'B', 'b', 'B', 'o'] },
    { id: 'asteroid-boogie', n: 'Asteroid Boogie', style: 'funky disco bounce', bpm: 118, root: 45, scale: [0, 3, 5, 7, 10], swing: 0.15, lead: 'square', bass: 'square', pad: 'triangle', cut: 2400,
      prog: [0, 0, 3, 2], bassPat: [0, 12, null, 0, 12, null, 0, 10, null, 7, null, 5, 7, null, 3, null], drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '.o.o.o.o.o.o.o.o', c: '....x.......x...' },
      mel: [2, 3, null, 2, 0, null, null, 4, 3, null, 2, 0, null, null, null, null], arp: 0, bells: 0, form: ['i', 'A', 'B', 'A', 'B', 'b', 'A', 'o'] },
    { id: 'aurora-waltz', n: 'Aurora Waltz', style: 'dreamy waltz (3/4 feel)', bpm: 102, root: 50, scale: [0, 2, 4, 5, 7, 9, 11], swing: 0, lead: 'sine', bass: 'triangle', pad: 'sine', cut: 1600, bar: 12,
      prog: [0, 5, 3, 4], bassPat: [0, null, null, null, 7, null, null, null, 12, null, null, null], drums: { k: 'x...........', s: '....x...x...', h: 'x.x.x.x.x.x.' },
      mel: [4, null, 5, 4, null, 2, 0, null, null, 2, null, null], arp: 1, bells: 1, form: ['i', 'A', 'B', 'A', 'B', 'o'] },
    { id: 'hyperdrive-hustle', n: 'Hyperdrive Hustle', style: 'driving space-rock', bpm: 160, root: 43, scale: [0, 3, 5, 6, 7, 10], swing: 0, lead: 'sawtooth', bass: 'sawtooth', pad: 'square', cut: 3400,
      prog: [0, 5, 3, 4], bassPat: [0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 5, 5, 6, 7], drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      mel: [0, null, 3, null, 4, 5, 4, 3, 0, null, null, 7, 6, 5, 4, null], arp: 0, bells: 0, form: ['A', 'A', 'B', 'b', 'B', 'A', 'o'] },
    { id: 'moonbase-morning', n: 'Moonbase Morning', style: 'gentle optimistic plucks', bpm: 108, root: 53, scale: [0, 2, 4, 7, 9], swing: 0.1, lead: 'triangle', bass: 'sine', pad: 'triangle', cut: 2000,
      prog: [0, 3, 1, 4], bassPat: [0, null, null, 7, null, null, 12, null, 0, null, null, 7, null, 5, null, null], drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
      mel: [2, null, 4, null, 7, null, 4, 5, 4, null, 2, null, 0, null, null, null], arp: 1, bells: 1, form: ['i', 'A', 'A', 'B', 'b', 'B', 'o'] },
    { id: 'quasar-bounce', n: 'Quasar Bounce', style: 'bouncy electro with wobble bass', bpm: 128, root: 46, scale: [0, 2, 3, 5, 7, 8, 10], swing: 0.06, lead: 'square', bass: 'sawtooth', pad: 'sawtooth', cut: 2800, wob: 1,
      prog: [0, 6, 5, 4], bassPat: [0, null, 0, 0, null, 0, null, 0, 0, null, 0, 0, null, 7, null, 5], drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '....x.......x...' },
      mel: [4, 4, null, 3, 2, null, 0, null, 2, 3, 4, null, 6, null, 4, null], arp: 1, bells: 0, form: ['i', 'A', 'B', 'A', 'b', 'B', 'B', 'o'] }
  ];
  const SECTION_BARS = 8;   // each form letter is 8 bars; i = intro (pad + bass), A/B = full, b = breakdown (no kick), o = outro
  const trackSteps = tr => tr.form.length * SECTION_BARS * (tr.bar || 16);

  const out = { NV, h, rng, makePicker, SFX_KEYS, SFX_PROFILES, sfxVariant, PALETTES, PATTERNS, SHAPES, ACCENTS, VFX_KEYS, EVENT_VFX, vfxVariant, TRACKS, SECTION_BARS, trackSteps,
    vfxKeyForEvent: k => EVENT_VFX[k] || (VFX_KEYS[k] ? k : 'misc'), sfxKeyForEvent: k => SFX_KEYS['ev:' + k] ? 'ev:' + k : 'misc' };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.VARIETY = out;
})(typeof window !== 'undefined' ? window : this);
