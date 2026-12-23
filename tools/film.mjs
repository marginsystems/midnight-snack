// Films the game: node tools/film.mjs out.mp4 [1920x1080] [supersampling]
// Every picture is one step of exactly 1/60 s, however long it takes to draw, so a busy computer drops none.
// Needs `npm run dev`, Chrome with a graphics card, and ffmpeg. SHOT=run films a single shot without sound.
// CHROME=/path/to/a/browser takes that one, so that nothing happens to the film when the everyday Chrome is restarted.
import {chromium} from 'playwright-core'
import {spawn, execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
const [out = 'media/film.mp4', size = '1920x1080', over = '1'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), base = process.env.URL || 'http://localhost:5231/'
const browser = await chromium.launch({...process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}, headless: true, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']})
const page = await (await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: Number(over)})).newPage(); page.on('pageerror', e => console.log('ERROR', e.stack || e.message))
await page.goto(base + '?film', {waitUntil: 'commit'}); await page.waitForFunction(() => window.ready && window.sharp, null, {timeout: 300000, polling: 200})
const info = await page.evaluate(async ([w, h, shot]) => {
  window.__manual = true; await Promise.all(['800 100px Fraunces', 'italic 600 100px Fraunces', '500 40px Barlow'].map(f => document.fonts.load(f, 'Midnight Snack')))
  const n = shot ? film.SHOTS.findIndex(s => s.name === shot) : 0; film.start(n, !!shot); const world = document.querySelector('#world'), c = document.createElement('canvas'), x = c.getContext('2d', {alpha: false}); c.width = w; c.height = h; x.imageSmoothingQuality = 'high'
  // One picture, with the title written over the end.
  window.picture = () => {
    x.shadowColor = 'transparent'; x.drawImage(world, 0, 0, w, h); const k = film.title * (1 - film.fade)
    if (k > 0) { const u = h / 1080, y = (1 - k) ** 2 * 26 * u; x.globalAlpha = k; x.textAlign = 'center'; x.shadowColor = '#000c'; x.shadowBlur = 40 * u; x.fillStyle = '#eef3f7'; x.font = `800 ${148 * u}px Fraunces`; x.letterSpacing = -6 * u + 'px'; const a = x.measureText('Midnight ').width; x.font = `italic 600 ${148 * u}px Fraunces`; const b = x.measureText('Snack').width, left = (w - a - b) / 2; x.textAlign = 'left'
      x.fillStyle = '#eef3f7'; x.font = `800 ${148 * u}px Fraunces`; x.fillText('Midnight', left, 438 * u + y); x.fillStyle = '#ffc46b'; x.font = `italic 600 ${148 * u}px Fraunces`; x.fillText('Snack', left + a, 438 * u + y); x.textAlign = 'center'; x.letterSpacing = '0px'; x.fillStyle = '#eef3f7'; x.font = `500 ${40 * u}px Barlow`; x.fillText('Play it free in your browser', w / 2, 516 * u + y); x.globalAlpha = 1 }
    return new Promise(r => c.toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(b) }, 'image/jpeg', .97))
  }
  window.reel = async n => { const list = []; while (list.length < n && !film.done) { tick(1 / 60); if (film.live) list.push(await picture()) } return list }
  return {seconds: film.seconds, size: [world.width, world.height]}
}, [w, h, process.env.SHOT || ''])
console.log(info.size.join('x'), info.seconds.toFixed(2) + ' s')
const silent = out.replace(/\.mp4$/, '') + '.silent.mp4', ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '13', '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', silent], {stdio: ['pipe', 'inherit', 'inherit']})
let n = 0; const start = Date.now()
for (;;) { const list = await page.evaluate(() => reel(12)); for (const f of list) if (!ff.stdin.write(Buffer.from(f, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); n += list.length; if (n % 120 < 12) console.log(n, 'pictures', Math.round((Date.now() - start) / Math.max(1, n)) + ' ms each'); if (list.length < 12) break }
ff.stdin.end(); await new Promise(r => ff.on('close', r))
if (process.env.SHOT) { console.log(silent); await browser.close(); process.exit() }
const wav = await page.evaluate(async seconds => {
  const b = await audio.develop(seconds), l = b.getChannelData(0), r = b.numberOfChannels > 1 ? b.getChannelData(1) : l, d = new DataView(new ArrayBuffer(44 + l.length * 4)), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt()))
  s(0, 'RIFF'); d.setUint32(4, 36 + l.length * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, b.sampleRate, true); d.setUint32(28, b.sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, l.length * 4, true)
  for (let i = 0; i < l.length; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true) }
  return new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(new Blob([d])) })
}, n / 60)
const sound = out.replace(/\.mp4$/, '') + '.wav'; writeFileSync(sound, Buffer.from(wav, 'base64')); await browser.close()
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', silent, '-i', sound, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], {stdio: 'inherit'}); console.log(out)
