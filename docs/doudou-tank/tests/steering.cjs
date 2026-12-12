// Hold the same key for the same simulation time from each version's start.
// Only the RAF timestamp is controlled. Never move the player from the test.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { run } = require('./browser.cjs');

run(async ({ browser, url, evidence }) => {
  const report = [];
  const baseline = '2e4ddb3';
  for (const version of process.argv.includes('--compare') ? [baseline, 'current'] : ['current']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    if (version === baseline) {
      await page.route(url + '**', (route) => {
        const name = route.request().url().split('?')[0].slice(url.length) || 'index.html';
        if (name.startsWith('assets/')) return route.continue();
        const contentType = name.endsWith('.js')
          ? 'text/javascript'
          : name.endsWith('.css')
            ? 'text/css'
            : 'text/html';
        const body = execFileSync('git', ['show', baseline + ':docs/doudou-tank/' + name]);
        return route.fulfill({ contentType, body });
      });
    }
    await page.addInitScript(() => {
      const raf = requestAnimationFrame.bind(window);
      let tick, now;
      window.requestAnimationFrame = (cb) => {
        if (cb.name !== 'tick') return raf(cb);
        tick = cb;
        if (now === undefined) {
          now = performance.now();
          tick(now);
        }
      };
      window.traceDrive = () => {
        let previous = readGame(),
          maxSlip = 0,
          at = 0;
        const start = previous.player;
        for (let i = 0; i < 108; i++) {
          tick((now += 1000 / 120));
          const next = readGame(),
            p = next.player;
          const elapsed = next.time - previous.time;
          if (elapsed > 0) {
            const slip =
              Math.abs(
                (p.x - previous.player.x) * Math.sin(p.yaw) + (p.z - previous.player.z) * Math.cos(p.yaw)
              ) / elapsed;
            if (slip > maxSlip) {
              maxSlip = slip;
              at = next.time;
            }
          }
          previous = next;
        }
        const end = previous.player;
        return {
          seconds: previous.time,
          maxSlip,
          at,
          headingDegrees: (end.yaw * 180) / Math.PI,
          dx: end.x - start.x,
          dz: end.z - start.z,
        };
      };
    });
    await page.goto(url + '?inspect');
    await page.waitForSelector('#start', { timeout: 60000 }).catch((e) => {
      console.error(version, errors);
      throw e;
    });
    await page.keyboard.press('Enter');
    await page.keyboard.down('w');
    const result = await page.evaluate(() => traceDrive());
    await page.keyboard.up('w');
    await page.screenshot({ path: evidence + '/steering-' + version + '.jpg', quality: 94 });
    await page.close();
    console.log(version, result);
    assert.deepEqual(errors, []);
    assert.ok(Math.abs(result.seconds - 0.9) <= 0.009);
    if (version === baseline) assert.ok(result.headingDegrees > 89 && result.dz < -0.8);
    else {
      assert.ok(result.maxSlip < 1e-9);
      assert.ok(Math.abs(result.headingDegrees) < 0.001);
      assert.ok(result.dx > 2.8 && Math.abs(result.dz) < 1e-9);
    }
    report.push({ version, key: 'W', ...result, errors });
  }
  fs.writeFileSync(evidence + '/steering.json', JSON.stringify(report, null, 2) + '\n');
});
