// Renders short WAV samples of the v14 music tracks (offline WebAudio in headless Chrome).
//   node test/render-v14-audio.js http://localhost:8091/ /workspace/spaceship-game/audio-v14 [secs]
const puppeteer = require('puppeteer-core'), fs = require('fs');
const URL = process.argv[2] || 'http://localhost:8091/', OUT = process.argv[3] || '/workspace/spaceship-game/audio-v14', SECS = +(process.argv[4] || 20);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.goto(URL + '?room=AUD' + Date.now() % 10000, { waitUntil: 'load' }); await p.waitForFunction(() => window.TSS && TSS.v14);
  const ids = await p.evaluate(() => VARIETY.TRACKS.map(t => t.id));
  for (const id of ids) { const b64 = await p.evaluate((id, s) => TSS.v14.renderTrack(id, s), id, SECS); fs.writeFileSync(`${OUT}/${id}.wav`, Buffer.from(b64, 'base64')); console.log('wrote', id); }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
