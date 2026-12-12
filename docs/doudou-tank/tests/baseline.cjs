const { run } = require('./browser.cjs');
const fs = require('node:fs');
const path = require('node:path');
run(async ({ browser, url, evidence }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => {
    if (!errors.includes(e.message)) errors.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text());
  });
  await page.route('https://cdnjs.cloudflare.com/**/three.min.js', (route) =>
    route.fulfill({
      path: path.resolve(__dirname, '../assets/three.min.js'),
      contentType: 'text/javascript',
    })
  );
  await page.goto(url + (fs.existsSync('lab.html') ? 'lab.html' : ''));
  await page.waitForFunction('renderer.info.render.frame > 10', null, { timeout: 25000 });
  const stats = await page.evaluate(() => {
    const gl = renderer.getContext();
    return {
      gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      startTorque: physParams.torqueFactor,
    };
  });
  console.log(stats);
  await page.screenshot({ path: evidence + '/before-desktop.jpg', quality: 92 });
  await page.locator('a').click();
  stats.resetTorque = await page.evaluate('physParams.torqueFactor');
  await page.keyboard.press('3');
  await page.locator('#cam-btn-orbit').click();
  await page.locator('#toggle-vectors-btn').click();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: evidence + '/before-windmill.jpg', quality: 92 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: evidence + '/before-mobile.jpg', quality: 92 });
  stats.overlap = await page.evaluate(
    () =>
      document.querySelector('.left-dock').getBoundingClientRect().right -
      document.querySelector('.right-dock').getBoundingClientRect().left
  );
  // Replay the original controller at 60 Hz without waiting for rendering.
  stats.runs = await page.evaluate(() => {
    physParams.torqueFactor = 1.2;
    return [1, 2, 3, 4].map((id) => {
      selectScenario(id);
      const p = tankPhysics,
        trace = [];
      let frame = 0;
      try {
        for (; frame < 1200; frame++) {
          if (frame % 120 === 0) trace.push(+p.pos.x.toFixed(3));
          if (p.pos.x > 21.5) break;
          const zErr = SCENARIOS[id].z - p.pos.z;
          const yawErr = new THREE.Vector3(1, 0, 0).applyQuaternion(p.quat).z;
          const steer = Math.max(-0.45, Math.min(0.45, yawErr * 1.8 - zErr * 0.22));
          for (let s = 0; s < 8; s++) stepTankPhysics(1 / 480, 0.68, steer);
        }
        return { id, trace, frame, x: p.pos.x };
      } catch (e) {
        return { id, trace, frame, error: e.message };
      }
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.keyboard.down('w');
  await page.keyboard.press('4');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  stats.errors = [...errors];
  await page.reload();
  await page.locator('#auto-drive-btn').click();
  await page.keyboard.press('3');
  await page.locator('#cam-btn-side').click();
  await page.locator('#toggle-vectors-btn').click();
  await page.mouse.move(950, 560);
  await page.mouse.wheel(0, 1800);
  await page.addStyleTag({ content: 'nav,aside,footer{display:none!important}' });
  await page.waitForTimeout(1250);
  await page.screenshot({ path: evidence + '/before-art.jpg', quality: 93 });
  console.log(JSON.stringify(stats));
  fs.writeFileSync(
    evidence + '/baseline.json',
    JSON.stringify({ browser: browser.version(), ...stats }, null, 2) + '\n'
  );
});
