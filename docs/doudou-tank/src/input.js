const directions = new Map([
  ['KeyW', [1, 0]],
  ['KeyS', [-1, 0]],
  ['KeyA', [0, -1]],
  ['KeyD', [0, 1]],
  ['ArrowUp', [1, 0]],
  ['ArrowDown', [-1, 0]],
  ['ArrowLeft', [0, -1]],
  ['ArrowRight', [0, 1]],
]);

export function controls(action) {
  const keys = new Set();
  const steer = document.querySelector('#steer');
  const stick = document.querySelector('#stick');
  let pointer = null,
    ox = 0,
    oz = 0,
    horizontal = 0,
    vertical = 0;
  function releaseStick() {
    pointer = null;
    horizontal = vertical = 0;
    stick.classList.remove('moving');
    stick.removeAttribute('style');
    stick.firstElementChild.removeAttribute('style');
  }
  function reset() {
    // A rotation or focus change can interrupt the drag before pointerup.
    if (pointer !== null && steer.hasPointerCapture(pointer)) steer.releasePointerCapture(pointer);
    releaseStick();
    keys.clear();
  }
  function axis() {
    if (!keys.size) return [horizontal, vertical, false];
    let throttle = 0,
      turn = 0;
    for (const key of keys) {
      const [a, b] = directions.get(key);
      throttle += a;
      turn += b;
    }
    return [Math.sign(throttle), Math.sign(turn), true];
  }
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (directions.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      return;
    }
    if (e.target.closest?.('button') && ['Enter', 'Space'].includes(e.code)) return;
    const command = {
      KeyF: 'bubble',
      KeyJ: 'bubble',
      Space: 'whistle',
      Escape: 'pause',
      KeyR: 'recover',
      Enter: 'confirm',
    }[e.code];
    if (!command) return;
    e.preventDefault();
    if (!e.repeat) action(command);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  steer.addEventListener('pointerdown', (e) => {
    if (pointer !== null || e.button !== 0) return;
    steer.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    ox = e.clientX;
    oz = e.clientY;
    stick.classList.add('moving');
    stick.style.left = Math.max(0, ox - 51) + 'px';
    stick.style.top = Math.max(0, Math.min(innerHeight - 102, oz - 51)) + 'px';
    stick.style.bottom = 'auto';
  });
  steer.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    const dx = e.clientX - ox,
      dz = e.clientY - oz;
    const r = Math.hypot(dx, dz);
    const scale = Math.min(1, Math.max(0, (r - 7) / 33)) / Math.max(1, r);
    horizontal = Math.abs(dx) < Math.abs(dz) * 0.21 ? 0 : scale * dx;
    vertical = Math.abs(dz) < Math.abs(dx) * 0.21 ? 0 : scale * dz;
    stick.firstElementChild.style.transform =
      'translate(' + horizontal * 31 + 'px,' + vertical * 31 + 'px)';
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    steer.addEventListener(type, (e) => {
      if (e.pointerId === pointer) releaseStick();
    });
  }
  window.addEventListener('resize', reset);
  window.addEventListener('blur', reset);
  return { axis, reset };
}
