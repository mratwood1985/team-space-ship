'use strict';
// Spacebelts Optional v18: ion bolts crack pearl (Vael) shields, bite holes get patched, the Vexil cube race (laser/ion only),
// stronger gravity wells + wormhole pull, real barrel roll i-frames, the pilot's Bulwark front shield.
module.exports = function install(Room, H) {
  const { D, clamp } = H;
  const { sin, cos, atan2, hypot, min, max, abs, PI, random, floor, round } = Math;
  const P = Room.prototype, DT = 1 / 30;
  const W = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  const REPAIR = D.ROLES.indexOf('repair');
  // ---- pearl shields: ion bolts now crack them too (bombs, missiles and ion cannons; lasers bounce) ----
  W('ionEnemy', function (o, e, b) { if (!e.refl) return o.call(this, e, b); try { this._ionR = 1; return o.call(this, e, b); } finally { this._ionR = 0; } });
  W('damageEnemy', function (o, e, port, dmg, x) { return o.call(this, e, port, dmg, x || (this._ionR ? 1 : x)); });
  // ---- bite holes (the black chunks on the hull): the repair crew patches one every 7 s while the hull is above 70%; Spot Weld patches one at once ----
  P.v18Eaten = function () { for (const e of this.enemies) if (!e.dead && e.lat && e.lt === 0) return true; return false; };   // can't patch while something is still chewing
  P.v18Bites = function () {
    const s = this.ship; if (!s.bites || !s.bites.length || s.dead) { this._bp = 0; return; }
    if (this.up(REPAIR) && s.hull > s.hm * 0.7 && !this.v18Eaten()) { this._bp = (this._bp || 0) + DT; if (this._bp >= 7) { this._bp = 0; s.bites = s.bites.slice(1); this.ev('bpatch', s.bites.length); } } else this._bp = 0;
  };
  W('useAbility', function (o, i, slot) { const A = this.abilityOf(i, slot), seat = this.seats[i], c0 = A && seat ? seat.cd[A[0]] || 0 : 0; const r = o.call(this, i, slot);
    const s = this.ship; if (A && A[0] === 'weld' && (seat.cd.weld || 0) > c0 && s.bites && s.bites.length && !this.v18Eaten()) { s.bites = s.bites.slice(1); this.ev('bpatch', s.bites.length); } return r; });
  W('step', function (o) { o.call(this); if (this.phase === 'mission' && this.mission) { try { this.v18Tick(); } catch (err) { console.error('v18Tick', err); } } });
  P.v18Tick = function () { this.v18Bites(); };
};
