const assert = require('node:assert/strict');
const { run } = require('./browser.cjs');
run(async ({ browser, url, evidence }) => {
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [844, 390],
    [1920, 1080],
  ]) {
    const touch = width < 1000;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => {
      console.log(e);
      errors.push(e.message);
    });
    const get = () => page.evaluate(() => readGame());
    const snap = (name) =>
      page.screenshot({ path: evidence + '/' + name + '-' + width + '.jpg', quality: 92 });
    await page.goto(url + '?inspect');
    await page.waitForSelector('#start', { timeout: 6000 });
    await page.waitForTimeout(600);
    await snap('cover');
    await page.click('#start');
    await page.waitForTimeout(680);
    await snap('play');
    const s = await get();
    console.log(width, s.mode, s.player.x, s.stats.subjects);
    if (touch) {
      const c = await page.context().newCDPSession(page);
      const send = (type, x) =>
        c.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: height - 88 }] : [] });
      await send('touchStart', 80);
      await send('touchMove', 153);
      await page.waitForTimeout(1150);
      await send('touchEnd');
      await page.tap('#whistle');
    } else {
      await page.keyboard.down('d');
      await page.waitForTimeout(1080);
      await page.keyboard.up('d');
      await page.keyboard.press('Space');
    }
    const drive = await get();
    console.log('movement', drive.player.x, 'call', drive.ducks[0].call);
    assert.ok(drive.player.x > s.player.x + 1 && drive.ducks[0].call > 0.25);
    await page.click('#pause');
    await snap('pause');
    const freeze = await get();
    await page.waitForTimeout(260);
    assert.equal(freeze.time, (await get()).time);
    await page.click('#retry');
    assert.equal((await get()).player.x, s.player.x);
    await page.reload();
    await page.waitForSelector('#start');
    assert.equal(await page.innerText('#start'), '继续旅程');
    await page.keyboard.press('Enter');
    assert.equal((await get()).mode, 'playing');
    assert.deepEqual(errors, []);
    await page.close();
  }
});
