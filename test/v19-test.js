// v19: Seatbelts are Optional — full verification of all 9 v19 requirements + screenshots
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const BASE = (process.argv[2] || 'http://localhost:8091').replace(/\/$/, '');
const SCR = process.env.V19_SCREENS || '/workspace/spaceship-game/screens';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = true;
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) ok = false; };

(async () => {
  try { fs.mkdirSync(SCR, { recursive: true }); } catch (e) {}
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required']
  });
  const errs = [];
  try {
    const p = await b.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    const send = o => p.evaluate(o => TSS.send(o), o);

    // 1. Title & Tagline
    await p.goto(BASE + '/?room=V19T' + Math.floor(Math.random() * 99999));
    await p.waitForSelector('#intro h1');
    await sleep(400);
    const titleInfo = await p.evaluate(() => ({
      docTitle: document.title,
      h1: document.querySelector('#intro h1').textContent.trim(),
      tag: document.getElementById('tagline').textContent.trim(),
      ver: window.DEFS.VERSION,
      storyTitle: window.STORY.TITLE,
      storyTag: window.STORY.TAGLINE
    }));
    check(titleInfo.docTitle === 'Seatbelts are Optional', `document.title is "${titleInfo.docTitle}"`);
    check(/SEATBELTS ARE OPTIONAL/i.test(titleInfo.h1), `intro h1 is "${titleInfo.h1}"`);
    check(titleInfo.tag === 'Ragtag space crew. Unknown Space sector. What could possibly go wrong?', `tagline matches: "${titleInfo.tag}"`);
    check(titleInfo.ver === 19, `DEFS.VERSION is ${titleInfo.ver}`);
    await p.screenshot({ path: SCR + '/v19-title.png' });

    // 5. Max 3 active player abilities in every crew skill tree + 2. Engineer Support Ability def + 4. RR_CFG -1/slot
    const defCheck = await p.evaluate(() => {
      const D = window.DEFS, counts = {};
      for (const k in D.TREES) {
        const abs = [];
        D.TREES[k].rows.forEach(r => r.forEach(n => { if (n.ab) abs.push(n.ab); }));
        counts[k] = abs;
      }
      return {
        counts,
        engSup: D.SUPPORT.engineer,
        rrSq: D.RR_CFG.sq,
        rrMax: D.RR_CFG.max,
        rrDrain40: D.RR_CFG.base * D.RR_CFG.drain[40]
      };
    });
    for (const [role, abs] of Object.entries(defCheck.counts)) {
      check(abs.length <= 3 && abs.length >= 1, `skill tree "${role}" has ${abs.length} active abilities (<=3): ${abs.join(', ')}`);
    }
    check(defCheck.engSup.cd === 24 && /75%/.test(defCheck.engSup.d) && /4s/.test(defCheck.engSup.d), `Engineer Support Ability: "${defCheck.engSup.n}" cd=${defCheck.engSup.cd}s d="${defCheck.engSup.d}"`);
    check(defCheck.rrSq === 1 && defCheck.rrMax === 40 && Math.abs(defCheck.rrDrain40 - 40) < 0.01, `Engineer power slots: sq=${defCheck.rrSq}, max=${defCheck.rrMax}, drain(40)=${defCheck.rrDrain40}`);

    // Join as Engineer (role 3) and start campaign -> Star Map
    await p.click('#prefroles [data-r="3"]');
    await p.click('#go');
    await sleep(1200);
    await send({ t: 'start' });
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'intro', { timeout: 30000 });
    await send({ t: 'ready', v: 1 });
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'map' && TSS.v15.GAL.gx, { timeout: 30000 });
    await sleep(900);
    await p.evaluate(() => ['menu', 'card', 'comm'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); }));

    // 8. Star Map Overhaul: single sector, no Galaxy layer, starting system has 3 planets, aligned icons, clear voting
    const mapInfo = await p.evaluate(() => {
      const gx = TSS.v15.GAL.gx, V = TSS.v15;
      const btns = [...document.querySelectorAll('#galbar [data-lv]')].map(b => b.dataset.lv);
      const lay = V.GV.lay;
      let maxMisalign = 0;
      if (lay) {
        for (const P of lay.places) {
          if (P.pi != null && P.q[0] !== 'station') {
            const pl = lay.pl[P.pi];
            maxMisalign = Math.max(maxMisalign, Math.hypot(P.x - pl.x, P.y - pl.y));
          }
        }
      }
      return {
        secs: gx.sec.length,
        nodes: gx.n.length,
        startPlanets: gx.sys ? gx.sys.p.length : 0,
        btns,
        maxMisalign,
        localOps: (TSS.snap.opts || []).filter(o => o.local).length,
        firstLocalId: ((TSS.snap.opts || []).find(o => o.local) || TSS.snap.opts[0] || {}).id
      };
    });
    check(mapInfo.secs === 1, `Star Map has single sector (${mapInfo.secs})`);
    check(!mapInfo.btns.includes('gal') && mapInfo.btns.includes('sys') && mapInfo.btns.includes('sec'), `Star Map levels are [${mapInfo.btns.join(', ')}] (no Galaxy layer)`);
    check(mapInfo.startPlanets === 3, `Starting system has exactly 3 planets (${mapInfo.startPlanets})`);
    check(mapInfo.localOps === 3, `Starting system offers all 3 planets to pick from (${mapInfo.localOps})`);
    check(mapInfo.maxMisalign < 0.01, `Mission icons aligned with planet centers (max delta=${mapInfo.maxMisalign.toFixed(3)}px)`);

    // Buy Engineer Support Ability + Repair Armored Bay + extra upgraded port BETWEEN missions while on map!
    await send({ t: 'dev', op: 'give', cr: 20000, cores: 5 });
    await sleep(250);
    await send({ t: 'buy', kind: 'sup', tree: 'engineer' });
    await send({ t: 'buy', kind: 'big', tree: 'repair', id: 'b_armor' });
    await send({ t: 'dev', op: 'port', r: 0, sl: 0, id: 'twin', lv: 3, u: { hp: 3 } });
    await sleep(300);

    // 5. Screenshot Skill Tree (Upgrade Panel) while on map
    await p.click('#b-up');
    await sleep(450);
    await p.screenshot({ path: SCR + '/v19-skilltree.png' });
    await p.click('#b-up');
    await sleep(250);

    // Vote on first planet and capture Star Map screenshot (before mission auto-starts)
    await p.evaluate(id => TSS.send({ t: 'vote', id }), mapInfo.firstLocalId);
    await sleep(250);
    const voteBanner = await p.evaluate(() => document.getElementById('galvote') && document.getElementById('galvote').textContent);
    check(voteBanner && /YOUR VOTE:/i.test(voteBanner), `Clear vote banner shown: "${voteBanner}"`);
    await p.screenshot({ path: SCR + '/v19-starmap-start.png' });

    // Start a mission as Engineer (or wait if vote already started it)
    await send({ t: 'dev', op: 'mission', i: 0 });
    await p.waitForFunction(() => TSS.snap && TSS.snap.ph === 'mission', { timeout: 25000 });
    await sleep(700);
    await p.evaluate(() => ['menu', 'card', 'comm'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); }));

    // 2, 3, 4. Engineer: 1% thrust, big font, 40 slots = -40 drain, Support Ability
    for (let i = 0; i < 12; i++) await p.click('#thr-');
    // Fill all 40 slots cleanly in batches (click the 10th square of each row)
    for (let row = 1; row <= 4; row++) {
      await p.click(`#rrrows .rrr:nth-child(${row}) .rrs i:nth-child(10)`);
      await sleep(180);
    }
    await sleep(350);
    const engInfo = await p.evaluate(() => {
      const sh = TSS.snap.sh;
      const pctEl = document.getElementById('thrpct'), spdEl = document.getElementById('thrspd');
      return {
        eu: sh.eu, rd: sh.rd, thr: sh.thr, spd: sh.spd,
        pctTxt: pctEl && pctEl.textContent,
        pctFont: pctEl ? parseFloat(getComputedStyle(pctEl).fontSize) : 0,
        spdFont: spdEl ? parseFloat(getComputedStyle(spdEl).fontSize) : 0
      };
    });
    check(engInfo.eu === 40 && Math.abs(engInfo.rd - 40) < 0.2, `Engineer 40 slots filled: eu=${engInfo.eu}, drain=${engInfo.rd}/s`);
    check(engInfo.pctTxt === '1%', `Engineer thrust turned down to 1% (UI shows "${engInfo.pctTxt}", server thr=${engInfo.thr})`);
    check(engInfo.pctFont >= 24 && engInfo.spdFont >= 24, `Engineer thrust (${engInfo.pctFont}px) & speed (${engInfo.spdFont}px) use large readable font`);
    await p.screenshot({ path: SCR + '/v19-engineer.png' });

    // Clear engineer slots & test Support Ability -> gives pilot 'kick' buff with 24s cd
    await p.click('#rrclear');
    await sleep(200);
    await p.evaluate(() => TSS.send({ t: 'i', ax: 0, ay: 0, f: 0, thr: 0.5, rt: -1, a: ['f'] }));
    await sleep(400);
    const supCheck = await p.evaluate(() => {
      const pilotCrew = TSS.snap.crew[0], engCrew = TSS.snap.crew[3];
      return { pilotBuffs: pilotCrew[6], engSupCd: engCrew[8][1], engSupMax: engCrew[8][2] };
    });
    check(supCheck.pilotBuffs.includes('kick') && supCheck.engSupMax === 24, `Engineer Support Ability applied kick to pilot (buffs=[${supCheck.pilotBuffs}], cdMax=${supCheck.engSupMax}s)`);

    // 6. Repairman Per-Port Actual HP (showing upgraded Repair Bay 4/4 HP & Wing Cannon 5.4/5.4 HP vs base 3/3 HP!)
    await send({ t: 'role', role: 2 });
    await sleep(500);
    await p.evaluate(() => ['menu', 'card', 'comm'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hide'); }));
    await sleep(350);
    const repInfo = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('#hlist .hr')].map(r => ({
        k: +r.dataset.t,
        name: r.querySelector('.hn').textContent,
        hpText: r.querySelector('b').textContent,
        up: r.querySelector('b').classList.contains('up')
      }));
      return { rows, scm: TSS.snap.sh.scm };
    });
    const allHpFormat = repInfo.rows.length >= 6 && repInfo.rows.every(r => /\d+(\.\d+)?\/\d+(\.\d+)? HP/.test(r.hpText));
    const distinctMax = new Set(repInfo.rows.map(r => r.hpText.split('/')[1])).size >= 2;
    check(allHpFormat, `Repairman shows actual HP per port (${repInfo.rows.map(r => r.name + '=' + r.hpText).join(', ')})`);
    check(distinctMax, `Upgraded ports visibly show higher max HP than base ports`);
    await p.screenshot({ path: SCR + '/v19-repairman.png' });

    // 7. First-encounter crew callout for a special enemy (spawn Vael Prism Skiff nearby)
    // Skip any open cutscene dialogue so first-encounter callout displays right away
    for (let i = 0; i < 6; i++) {
      const hasDlg = await p.evaluate(() => { const d = document.getElementById('dlg'); return d && !d.classList.contains('hide'); });
      if (!hasDlg) break;
      await p.click('#dlg'); await sleep(120);
    }
    await sleep(200);
    await send({ t: 'dev', op: 'spawn', type: 24, d: 600, static: 1 });
    await p.waitForFunction(() => {
      const c = document.getElementById('comm');
      return c && !c.classList.contains('hide') && /pearl/i.test(c.textContent);
    }, { timeout: 10000 });
    const calloutTxt = await p.evaluate(() => document.getElementById('comm').textContent.trim());
    check(/pearl/i.test(calloutTxt), `First-encounter special enemy callout fired: "${calloutTxt.slice(0, 110)}"`);
    await sleep(400);
    await p.screenshot({ path: SCR + '/v19-enemy-callout.png' });

    check(errs.length === 0, `Zero page errors (${errs.join('; ')})`);
  } finally {
    await b.close();
  }
  process.exit(ok ? 0 : 1);
})();
