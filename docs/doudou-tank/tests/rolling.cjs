// Render a repeatable drive through the game's Web Audio graph in Chrome.
// A controlled clock avoids microphone input, output-device changes and wall-clock jitter.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const rate = 24000;

function wave(samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
  return data;
}

async function drive({ rate, path }) {
  const { createAudio } = await import(path);
  const block = 384; // Three Web Audio render quanta, 16 ms at 24 kHz.
  const frames = 480;
  const context = new OfflineAudioContext(1, block * frames, rate);
  window.AudioContext = class {
    constructor() {
      return context;
    }
  };
  const audio = createAudio();
  audio.unlock();
  const stops = Array.from({ length: frames - 1 }, (_, i) => context.suspend(((i + 1) * block) / rate));
  const rendering = context.startRendering();
  for (let k = 1; k < frames; k++) {
    await stops[k - 1];
    let speed = 0;
    if (k >= 16 && k < 68) speed = 1.1;
    if (k >= 68 && k < 96) speed = 1.1 + 3.3 * ((k - 68) / 28);
    if (k >= 96 && k < 280) speed = 4.4;
    if (k >= 322 && k < 367) speed = 2.4;
    if (k === 216) audio.mute(true);
    if (k === 248) audio.mute(false);
    audio.update({ player: { speed, turnRate: k >= 399 && k < 448 ? 2.3 : 0 } }, block / rate);
    await context.resume();
  }
  const rendered = await rendering;
  return Array.from(rendered.getChannelData(0));
}

function measure(samples) {
  const slice = (start, end) => samples.slice(start * rate, end * rate);
  const peak = (a) => a.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
  const rms = (a) => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);
  const steady = slice(1.75, 3.35);
  const blocks = Array.from({ length: 80 }, (_, i) => rms(steady.slice(480 * i, 480 * (i + 1))));
  const avg = rms(steady);
  const variation = Math.sqrt(blocks.reduce((a, v) => a + (v - avg) ** 2, 0) / blocks.length) / avg;
  return {
    peak: peak(samples),
    slowRms: rms(slice(0.6, 1)),
    cruiseRms: avg,
    cruiseVariation: variation,
    pausedPeak: peak(slice(3.62, 3.93)),
    resumedRms: rms(slice(4.14, 4.4)),
    stoppedPeak: peak(slice(4.7, 5.08)),
    restartRms: rms(slice(5.32, 5.77)),
    turnRms: rms(slice(6.56, 7.1)),
    endPeak: peak(slice(7.42, 7.66)),
  };
}

// The second check uses the live game. Observe source lifetimes without
// diverting the graph, writing player state or altering the device volume.
async function play(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.treads = { starts: 0, ends: 0, shots: [] };
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) {
        treads.starts++;
        this.addEventListener('ended', () => treads.ends++, { once: true });
      } else treads.shots.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  await page.goto(url + '?inspect');
  await page.click('#start');
  const wait = (fn) => page.waitForFunction(fn, undefined, { timeout: 10000 });
  for (const key of ['w', 's', 'a']) {
    await page.keyboard.down(key);
    if (key === 'w') await wait(() => readGame().player.travel > 0.3);
    if (key === 's') await wait(() => readGame().player.travel < -0.3);
    if (key === 'a') await wait(() => Math.abs(readGame().player.turnRate) > 0.3);
    await wait(() => treads.starts > treads.ends);
    if (key === 'w') await page.keyboard.press('Escape');
    await page.keyboard.up(key);
    await wait(() => treads.starts === treads.ends);
    if (key === 'w') {
      assert.equal(await page.evaluate(() => readGame().mode), 'paused');
      await page.keyboard.press('Escape');
      await wait(() => readGame().mode === 'playing');
    }
  }
  await page.keyboard.press('Space');
  await wait(() => treads.shots.includes(1.02));
  const live = await page.evaluate(() => treads);
  await page.close();
  assert.equal(live.starts, live.ends);
  assert.ok(live.starts >= 3);
  assert.deepEqual(errors, []);
  return { ...live, errors };
}

run(async ({ browser, url, evidence }) => {
  const page = await browser.newPage();
  await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(url);
  const report = { browser: browser.version(), rate };
  if (process.argv.includes('--compare')) {
    const body = execFileSync('git', ['show', '2e4ddb3:docs/doudou-tank/src/audio.js']);
    await page.route(url + 'old.js', (route) => route.fulfill({ contentType: 'text/javascript', body }));
    const old = await page.evaluate(drive, { rate, path: './old.js' });
    report.before = measure(old);
    fs.writeFileSync(evidence + '/rolling-before.wav', wave(old));
  }
  const current = await page.evaluate(drive, { rate, path: './src/audio.js' });
  await page.close();
  report.current = measure(current);
  report.live = await play(browser, url);
  fs.writeFileSync(evidence + '/rolling-after.wav', wave(current));
  fs.writeFileSync(evidence + '/rolling.json', JSON.stringify(report, null, 2) + '\n');
  console.log(report);
  const m = report.current;
  assert.ok(m.peak < 0.03 && m.cruiseRms > 0.001 && m.cruiseRms < 0.006);
  assert.ok(m.slowRms > 0 && m.slowRms < m.cruiseRms);
  assert.ok(m.cruiseVariation < 0.35);
  assert.ok(m.resumedRms > 0.001 && m.restartRms > 0.001 && m.turnRms > 0);
  assert.equal(m.pausedPeak + m.stoppedPeak + m.endPeak, 0);
  if (report.before) {
    assert.ok(m.peak < report.before.peak);
    assert.ok(m.cruiseVariation < report.before.cruiseVariation);
  }
});
