const assert = require('node:assert/strict');

module.exports = async function river(api, id) {
  const { drive, wait, whistle, bubble, read, stop, photo, refresh } = api;
  const phase = (name) => wait((s) => readGame().puzzle.phase === s, name);
  const approach = async () => {
    await drive('forward', () => {
      const { level, player, puzzle } = readGame();
      return level.id === 4 ? puzzle.box === -7.1 : player.x >= -level.edge - 2.53;
    });
    await stop();
  };
  await approach();
  assert.equal((await read()).checkpoint, 0);
  if (id === 4) {
    await photo?.('acorn');
    await whistle();
    await wait(() => readGame().checkpoint === 1);
    assert.equal((await read()).puzzle.open, 1);
    await photo?.('forest');
  }
  if (id === 5) {
    await photo?.('sluice');
    await bubble();
    await wait(() => !readGame().bubble && !readGame().cooldown);
    await whistle();
    assert.ok(!(await read()).puzzle.locked);
    await bubble();
    await wait(() => readGame().puzzle.level > 0.14);
    await photo?.('green');
    await whistle();
    await wait(() => readGame().checkpoint === 1);
    if (refresh) {
      await refresh();
      assert.equal((await read()).puzzle.level, 0);
    }
  }
  if (id === 6) {
    for (const [index, delivered] of [2, 3].entries()) {
      await whistle();
      await phase('ready');
      await photo?.(index ? 'solo' : 'pair');
      await bubble();
      await wait(() => readGame().puzzle.raft >= -0.8);
      if (!index) await photo?.('raft');
      await phase(index ? 'drive' : 'wait');
      const g = await read();
      assert.equal(g.puzzle.delivered, delivered);
      assert.equal(g.save.checkpoint, index + 1);
      assert.ok(g.ducks.slice(0, delivered).every((d) => d.stage === 5));
      if (refresh && index === 0) {
        await refresh();
        assert.equal((await read()).puzzle.delivered, 2);
        await approach();
      }
    }
    await drive('forward', () => readGame().puzzle.phase === 'sailing');
    await wait(() => readGame().puzzle.raft > -1);
    await photo?.('sailing');
    await phase('landed');
  }
  await drive('forward', () => readGame().player.x >= readGame().level.edge + 2.52);
  await wait(() => readGame().won);
};
