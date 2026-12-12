const { run } = require('./browser.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const journey = require('./chapters.cjs');
const sizes = [
  [1366, 768],
  [390, 844],
  [844, 390],
  [1920, 1080],
];
run(async ({ browser, url, evidence }) => {
  const pending = sizes.filter(([w]) => process.argv.length === 2 || process.argv.includes(String(w)));
  assert.ok(pending.length > 0, 'select at least one supported viewport');
  const workers = Math.min(pending.length, Number(process.env.DOUDOU_WORKERS || 1));
  assert.ok(Number.isInteger(workers) && workers >= 1);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (pending.length) await visit(...pending.shift());
    })
  );
  async function visit(width, height) {
    const touch = width < 1000;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    });
    const errors = [],
      metrics = [],
      resources = new Set();
    page.on('pageerror', (e) => {
      console.log(e);
      errors.push(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('response', (r) => {
      if (!r.ok()) errors.push(r.status() + ' ' + r.url());
      if (!r.url().startsWith(url)) errors.push('External asset ' + r.url());
      resources.add(r.url().split('?')[0].slice(url.length));
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    const cdp = await page.context().newCDPSession(page);
    const read = () => page.evaluate(() => readGame());
    const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 18000 });
    const delay = (t) => page.waitForTimeout(t);
    const input = (id) => (touch ? page.tap('#' + id) : page.click('#' + id));
    async function photo(name) {
      const g = await read();
      const { calls, triangles, subjects, textures, geometries } = g.stats;
      console.log(
        width,
        name,
        g.mode,
        g.player.x.toFixed(2),
        g.ducks.map((d) => d.x.toFixed(2)),
        calls
      );
      metrics.push({
        name,
        level: g.level.id,
        x: g.player.x,
        z: g.player.z,
        yaw: g.player.yaw,
        progress: g.progress,
        time: g.time,
        bubble: g.bubble,
        burst: g.burst,
        gates: g.gates.map(({ open, lit, pressure }) => ({ open, lit, pressure })),
        tilt: g.tilt,
        puzzle: g.puzzle,
        ducks: g.ducks.map((d) => d.x),
        checkpoint: g.checkpoint,
        calls,
        triangles,
        subjects,
        textures,
        geometries,
      });
      await page.screenshot({ path: evidence + '/' + name + '-' + width + '.jpg', quality: 94 });
      const buttons = await page
        .locator('#controls button:visible,#stick:visible')
        .evaluateAll((elements) => elements.map((e) => e.getBoundingClientRect().toJSON()));
      for (const [x, y] of subjects) {
        assert.ok(x > 0 && x < width && y > 0 && y < height, name + ' clipped ' + [x, y]);
        for (const b of buttons)
          assert.ok(
            x < b.left || x > b.right || y < b.top || y > b.bottom,
            name + ' control overlap ' + [x, y]
          );
      }
    }
    const drive = !touch
      ? require('./keyboard.cjs')(page, read, wait, width === 1920)
      : async (key, until, arg) => {
          const [dx, dy] = {
            forward: [64, 0],
            back: [-64, 0],
            far: [0, -64],
            near: [0, 64],
            face: [64, 0],
          }[key];
          if (key === 'face') until = () => Math.abs(readGame().player.yaw) < 0.03;
          const send = (type, x, y) =>
            cdp.send('Input.dispatchTouchEvent', {
              type,
              touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
            });
          await send('touchStart', 95, height - 102);
          await send('touchMove', 95 + dx, height - 102 + dy);
          try {
            await wait(until, arg);
          } finally {
            await send('touchEnd');
          }
        };
    const pause = () => (touch ? input('pause') : page.keyboard.press('Escape'));
    const resume = () => (touch ? input('resume') : page.keyboard.press('Escape'));
    const refresh = async () => {
      await page.reload();
      await page.waitForSelector('#start');
      assert.equal(await page.innerText('#start'), '继续旅程');
      await input('start');
      await wait(() => readGame().mode === 'playing');
    };
    try {
      await page.goto(url + '?inspect');
      await page.waitForSelector('#start');
      assert.equal(await page.innerText('#start'), '开始旅程');
      assert.equal(await page.locator('nav button').count(), 0);
      const gpu = await page.evaluate(() => {
        const gl = document.querySelector('canvas').getContext('webgl2');
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      });
      const chapters = await journey({
        input,
        read,
        wait,
        delay,
        drive,
        pause,
        resume,
        refresh,
        photo,
        stop: () => wait(() => readGame().player.speed === 0),
        bubble: () => (touch ? input('bubble') : page.keyboard.press(width === 1920 ? 'j' : 'f')),
        whistle: () => (touch ? input('whistle') : page.keyboard.press('Space')),
        recover: async () => {
          if (touch) {
            await pause();
            await input('recover');
          } else await page.keyboard.press('r');
        },
        unlocked: () => page.locator('nav button').count(),
      });
      assert.deepEqual(errors, []);
      assert.ok((await read()).storageOK && resources.has('assets/three.min.js'));
      fs.writeFileSync(
        evidence + '/run-' + width + '.json',
        JSON.stringify(
          {
            browser: browser.version(),
            gpu,
            width,
            height,
            input: touch ? 'touch' : 'keyboard',
            resources: [...resources].sort(),
            errors,
            metrics,
            chapters,
            completed: chapters.length,
          },
          null,
          2
        ) + '\n'
      );
      console.log('PASS', width);
    } catch (e) {
      console.log('Failure', errors, await read().catch(() => null));
      await page.screenshot({ path: evidence + '/failure-' + width + '.jpg' });
      throw e;
    } finally {
      await page.close();
    }
  }
});
