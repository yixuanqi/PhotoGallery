/* global requestAnimationFrame */
// Optional Playwright gesture regression. Requires a fresh, unrotated default scene.
// Import with: const { exerciseScene } = await import('./exercise-scene.mjs')
// Pass a Playwright Page loaded with the built application. This uses only public
// UI controls. It does NOT provide OAuth, call an API, or seed any cup state.
// On an authenticated app, pouring writes a tasting: use only an authorized
// private test session, or a standalone offline preview for local verification.
import assert from 'node:assert/strict';

export async function exerciseScene(page, { opens = 3, log = console.log, capture = async () => {} } = {}) {
  const started = Date.now();
  await page.setViewportSize({ width: 640, height: 400 });
  await page.waitForSelector('#canvas-wrap canvas', { state: 'visible', timeout: 60000 });
  const frames = count => page.evaluate(async n => {
    // BrewEngine caps each simulation delta at 0.05 s. Do not replace frame
    // waits by wall-clock sleeps, especially under CPU software rendering.
    const start = performance.now();
    let i = 0;
    while (i < n || performance.now() - start < n * 50) {
      await new Promise(requestAnimationFrame);
      i++;
    }
  }, count);
  async function hold(name, point, target, count, unit) {
    await page.mouse.move(...point);
    await page.mouse.down();
    try {
      assert(await page.locator('#canvas-wrap').evaluate(el => el.classList.contains('grabbing')), 'Missed ' + name);
      await page.mouse.move(...target);
      await frames(4);
      await page.keyboard.down('Space');
      await frames(count);
      if (name === 'kettle') await capture('pour');
      const reading = await page.locator('#cursor-meter').evaluate(el => ({
        text: el.textContent, visible: el.classList.contains('show')
      }));
      log(name, reading);
      assert(reading.visible && reading.text.endsWith(unit) && parseFloat(reading.text) > 0, 'No flow from ' + name);
      return reading.text;
    } finally {
      await page.keyboard.up('Space');
      await page.mouse.up();
      await frames(3);
    }
  }
  await frames(8);
  const tea = await hold('scoop', [484,242], [272,121], 17, 'g');
  const water = await hold('kettle', [159,153], [272,121], 19, 'ml');
  const tasting = await hold('brew cup', [274,174], [364,187], 17, 'ml');
  let note;
  for (let i = 0; i < opens; i++) {
    await page.locator('#btn-note').click({ timeout: 30000 });
    const current = await page.locator('#note-overlay.open').evaluate(el => ({
      preview: el.hasAttribute('data-preview'),
      title: el.querySelector('#note-tea-name').textContent,
      meta: el.querySelector('#note-meta').textContent,
      scores: [...el.querySelectorAll('#flavor-bars .bar-row')].map(row => [row.firstElementChild.textContent, Number(row.lastElementChild.textContent)])
    }));
    assert.equal(current.preview, false);
    assert.equal(current.scores.length, 6);
    // The meter samples a moving stream. The final transfer may add water
    // between reading the meter and releasing the mouse, especially on CPU.
    // The caller checks the final note against the persisted snapshot exactly.
    assert(Number(current.meta.match(/投茶 ([0-9.]+)g/)[1]) >= parseFloat(tea));
    assert(Number(current.meta.match(/水量 (\d+)ml/)[1]) >= parseFloat(water));
    if (note) assert.deepEqual(current, note, 'Reopening the note changed the tasting');
    note = current;
    await page.keyboard.press('Escape');
  }
  const result = { tea, water, tasting, note, elapsedMs: Date.now() - started };
  log(result);
  return result;
}
