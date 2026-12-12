// Replay from a v1 ending, using the actual cover and keyboard controls.
// For comparison, supply the archived collision module as the sole argument.
const { run } = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

run(async ({ browser, url, evidence }) => {
  const previous = process.argv[2];
  const dir = evidence + '/edges';
  const label = previous ? 'before' : 'after';
  fs.mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 608 } });
  const errors = [], samples = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (previous) await page.route(url + 'src/trail.js', (route) =>
    route.fulfill({ path: previous, contentType: 'text/javascript' }));
  await page.addInitScript(() => {
    const key = 'doudou.journey.v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      level: 3, unlocked: 3, checkpoint: 0, progress: 0, skipped: [], finished: true,
    }));
    const raf = requestAnimationFrame.bind(window);
    let tick, clock;
    window.requestAnimationFrame = (cb) => {
      if (cb.name !== 'tick') return raf(cb);
      tick = cb;
      if (clock === undefined) tick(clock = performance.now());
    };
    window.advance = (n) => {
      while (n > 0) {
        const count = Math.min(n, 10);
        tick(clock += 1000 * count / 120);
        n -= count;
      }
    };
  });
  const advance = (n) => page.evaluate((n) => advance(n), n);
  const read = () => page.evaluate(() => readGame());
  async function hold(key, ticks) {
    await page.keyboard.down(key);
    await advance(ticks);
    await page.keyboard.up(key);
    await advance(60);
  }
  async function sample(name) {
    const { player: { x, z, speed }, gates, progress, puzzle, save } = await read();
    assert.equal(gates[0].open, 0);
    samples.push({ name, x, z, speed, progress, friend: puzzle.friend, save });
    await page.screenshot({ path: dir + '/' + label + '-' + name + '.jpg', quality: 92 });
  }
  await page.goto(url + '?inspect');
  await page.waitForSelector('#start');
  assert.equal(await page.locator('#chapters button').count(), 4);
  await page.click('#start');
  assert.equal((await read()).level.id, 4);
  await hold('a', 70);
  await hold('w', 214);
  await hold('d', 70);
  await page.waitForSelector('#chapter', { state: 'hidden' });
  await page.keyboard.down('w');
  await advance(260);
  await sample('alongside');
  await advance(220);
  await page.keyboard.up('w');
  await advance(60);
  await sample('past');
  await page.reload();
  await page.click('#start');
  const { save } = await read();
  console.log(label, samples, errors);
  fs.writeFileSync(dir + '/' + label + '.json', JSON.stringify({ samples, errors, save }, null, 2) + '\n');
  assert.deepEqual(errors, []);
  assert.equal(save.progress, previous ? 0 : 1);
  assert.deepEqual(save.skipped, previous ? [] : [0]);
  assert.equal(save.level, 4);
});
