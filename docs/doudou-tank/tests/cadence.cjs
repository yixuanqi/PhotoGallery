// Only the animation clock is replaced. Chrome still renders every frame,
// and all level changes and driving use Playwright's real input events.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const route = require('./route.cjs');
run(async ({ browser, url, evidence }) => {
  const results = [];
  const rates = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [30, 60, 120];
  for (const fps of rates) {
    assert.ok([20, 30, 60, 120].includes(fps));
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript((rate) => {
      const native = requestAnimationFrame.bind(window);
      let now;
      window.requestAnimationFrame = (fn) => {
        if (fn.name !== 'tick') return native(fn);
        return native((real) => {
          now = now === undefined ? real : now + 1000 / rate;
          fn(now);
        });
      };
    }, fps);
    await page.goto(url + '?inspect');
    const wait = (fn, arg) =>
      page.waitForFunction(fn, arg, { timeout: 45000 }).catch(async (e) => {
        console.error(errors, await get());
        throw e;
      });
    const get = () => page.evaluate(() => readGame());
    const drive = async (key, cond, arg) => {
      await page.keyboard.down(key);
      try {
        await wait(cond, arg);
      } finally {
        await page.keyboard.up(key);
      }
    };
    const whistle = () => page.keyboard.press('Space');
    const api = {
      read: get,
      wait,
      drive,
      whistle,
      bubble: () => page.keyboard.press('f'),
      stop: () => wait(() => readGame().player.speed === 0),
    };
    await page.waitForSelector('#start');
    await wait(() => readGame().stats.frame > 2);
    const chapters = [];
    for (const level of [1, 2, 3]) {
      await page.keyboard.press('Enter');
      await wait((l) => readGame().mode === 'playing' && readGame().level.id === l, level);
      const approachTime = await route(api);
      if (level === 1) await drive('d', () => readGame().player.x > -0.54);
      if (level === 2) {
        await drive('d', () => readGame().player.x > -5.1);
        await wait(() => readGame().checkpoint === 1);
        await drive('d', () => readGame().player.x > 4);
      }
      if (level === 3) {
        await drive('w', () => readGame().player.z <= -3.8);
        await drive('d', () => readGame().docked);
        await whistle();
      }
      await wait(() => readGame().mode === 'finished');
      const g = await get();
      assert.ok(g.won && g.ducks.every((d) => d.stage === 5 && d.speed === 0));
      const summary = {
        level,
        approachTime,
        winTime: g.time - g.after,
        time: g.time,
        progress: g.progress,
        ducks: g.ducks.map((d) => d.x),
        unlocked: g.save.unlocked,
        checkpoint: g.checkpoint,
      };
      chapters.push(summary);
      console.log(fps, level, g.time, g.stats.frame);
    }
    const final = await get();
    assert.ok(final.save.finished);
    assert.deepEqual(errors, []);
    results.push({ fps, chapters, frames: final.stats.frame, errors });
    await page.close();
  }
  for (const run of results)
    for (const [i, chapter] of run.chapters.entries()) {
      assert.deepEqual(chapter.ducks, results[0].chapters[i].ducks);
      assert.equal(chapter.unlocked, results[0].chapters[i].unlocked);
      assert.equal(chapter.progress, results[0].chapters[i].progress);
    }
  fs.writeFileSync(evidence + '/cadence.json', JSON.stringify(results, null, 2) + '\n');
});
