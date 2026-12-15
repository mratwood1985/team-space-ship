// prints the voiced line manifest [{id, voice, text}] from story.js / defs.js (the client uses the same ids: see voiceId helpers in game.js)
const S = require('../public/story.js'), D = require('../public/defs.js');
const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const L = [];
// v8: the repair crew no longer announces destroyed ports by voice (a text feed on the left of the screen does that); the pilot explains each hazard zone type once
for (const k of ['rad', 'cold', 'well']) L.push({ id: 'pz_' + k, who: 'skids', text: S.ZONE_LINES[k] });
S.FINN_VAR.half.forEach((t, i) => L.push({ id: 'finn_half_' + i, who: 'finn', text: t }));   // v9 variants
S.FINN_VAR.low.forEach((t, i) => L.push({ id: 'finn_low_' + i, who: 'finn', text: t }));
L.push({ id: 'mort_thr', who: 'mort', text: S.THR_TIP });
S.TAUNTS.forEach((t, i) => L.push({ id: 'vt' + i, who: 'szarkath', text: t }));
S.SENDS.forEach((t, i) => L.push({ id: 'vs' + i, who: 'szarkath', text: t }));
for (const k of ['open', 'p2', 'p3', 'kill']) L.push({ id: 'vb_' + k, who: 'szarkath', text: S.BOSS_LINES[k] });
const dots = t => t.replace(/\.\.\./g, '... ');
for (const who of ['kraal', 'durmok', 'grakk', 'sskarra']) { L.push({ id: 'ci_' + who, who, text: S.CMD_INTRO[S.CMD_INTRO_BY[who]] }); L.push({ id: 'cd_' + who, who, text: dots(S.CMD_DEATH[S.CMD_DEATH_BY[who]]) }); }
S.CMD_INTRO.forEach((t, i) => L.push({ id: 'ci_lt' + i, who: 'lt', text: t })); S.CMD_DEATH.forEach((t, i) => L.push({ id: 'cd_lt' + i, who: 'lt', text: dots(t) }));
for (const [id, who, text] of S.csLines()) L.push({ id, who, text: dots(text) });   // v18: every cutscene line (long ones too)
S.CAT_COMMS.forEach((c, i) => L.push({ id: 'cat' + i, who: c[0], text: c[1] }));
S.CARE_VAR.forEach((t, i) => L.push({ id: 'cat_care_' + i, who: 'tavi', text: t }));
for (const k in S.CALLOUTS || {}) L.push({ id: 'co_' + k, who: S.CALLOUTS[k][0], text: S.CALLOUTS[k][1] });   // v18
for (const w in S.BARKS || {}) for (const k in S.BARKS[w]) S.BARKS[w][k].forEach((t, i) => L.push({ id: `bk_${w}_${k}_${i}`, who: w, text: t }));   // v18
for (const st in S.PROG || {}) for (const w in S.PROG[st]) L.push({ id: `pg_${st}_${w}`, who: w, text: S.PROG[st][w] });
console.log(JSON.stringify(L));
