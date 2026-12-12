// Route directions refer to the world. The only commands sent to Chrome
// are the same body-relative steering, throttle and reverse keys as a player.
module.exports = function driver(page, read, wait, arrows = false) {
  const code = (key) =>
    arrows ? { w: 'ArrowUp', s: 'ArrowDown', a: 'ArrowLeft', d: 'ArrowRight' }[key] : key;
  async function hold(key, until, arg) {
    await page.keyboard.down(code(key));
    try {
      await wait(until, arg);
    } finally {
      await page.keyboard.up(code(key));
    }
  }
  const turn = async (goal) => {
    for (let i = 0; i < 8; i++) {
      const p = (await read()).player;
      const delta = Math.atan2(Math.sin(goal - p.yaw), Math.cos(goal - p.yaw));
      if (Math.abs(delta) < 0.018) return;
      const direction = Math.sign(delta);
      // A late key-up can overshoot the game's straightening detent. Rather
      // than correcting by a series of frame-length taps, make enough space
      // for another deliberate turn. Keep the same final heading tolerance.
      if (i && Math.abs(delta) < 0.52) {
        await hold(direction > 0 ? 'd' : 'a', (target) => {
          const e = target - readGame().player.yaw;
          return Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) >= 0.55;
        }, goal);
        await wait(() => readGame().player.turnRate === 0);
      }
      await hold(
        direction > 0 ? 'a' : 'd',
        ([target, sign, bias]) => {
          const e = target - readGame().player.yaw;
          return sign * Math.atan2(Math.sin(e), Math.cos(e)) < bias;
        },
        [goal, direction, i ? 0.115 : Math.min(0.085, Math.abs(delta) * 0.45)]
      );
      await wait(() => {
        const p = readGame().player;
        return p.straightening == null && p.turnRate === 0;
      });
    }
    throw Error('unable to face path ' + goal + ' ' + JSON.stringify((await read()).player));
  };
  return async function drive(direction, until, arg) {
    const p = (await read()).player;
    if (direction === 'far' || direction === 'near')
      await turn(direction === 'far' ? Math.PI / 2 : -Math.PI / 2);
    else if (Math.abs(p.yaw) > 0.2) await turn(0);
    if (direction !== 'face') await hold(direction === 'back' ? 's' : 'w', until, arg);
  };
};
