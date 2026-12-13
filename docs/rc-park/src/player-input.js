const NEUTRAL = Object.freeze({ throttle: 0, steering: 0, brake: false });
const STEERING_DEADZONE = 0.13;
const TRIGGER_DEADZONE = 0.06;

function inRange(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function outsideDeadzone(value, deadzone) {
  return Math.max(0, (value - deadzone) / (1 - deadzone));
}

function isActive({ throttle, steering, brake }) {
  return throttle !== 0 || steering !== 0 || brake;
}

function sampleStandardPad(pad) {
  // W3C standard layout: left stick axis 0, left/right rear buttons 6/7, lower face button 0.
  const stick = pad.axes?.[0];
  const reverse = pad.buttons?.[6]?.value;
  const forward = pad.buttons?.[7]?.value;
  const stop = pad.buttons?.[0]?.pressed;
  if (![stick, reverse, forward].every(Number.isFinite) || typeof stop !== 'boolean') return null;

  const left = outsideDeadzone(inRange(reverse, 0, 1), TRIGGER_DEADZONE);
  const right = outsideDeadzone(inRange(forward, 0, 1), TRIGGER_DEADZONE);
  const brake = stop || (left > 0 && right > 0);
  const magnitude = outsideDeadzone(Math.min(1, Math.abs(stick)), STEERING_DEADZONE);
  return {
    throttle: brake ? 0 : right - left,
    steering: magnitude === 0 ? 0 : -Math.sign(stick) * magnitude,
    brake
  };
}

export function createPlayerInput(view = window) {
  const document = view.document;
  let focused = document.hasFocus();
  let canReadGamepads = typeof view.navigator.getGamepads === 'function';
  let selected = null;
  let ready = false;
  let source = 'keyboard';

  function recenter() {
    ready = false;
    source = 'keyboard';
  }

  function blur() {
    focused = false;
    recenter();
  }

  function focus() {
    focused = true;
  }

  function onVisibilityChange() {
    if (document.hidden) recenter();
  }

  function onDisconnect(event) {
    if (selected && event.gamepad?.index === selected.index) recenter();
  }

  view.addEventListener('blur', blur);
  view.addEventListener('focus', focus);
  view.addEventListener('gamepaddisconnected', onDisconnect);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function findGamepad() {
    if (!canReadGamepads) return null;
    try {
      const pads = Array.from(view.navigator.getGamepads() ?? [])
        .filter(pad => pad?.connected && pad.mapping === 'standard');
      return pads.find(pad => pad.index === selected?.index && pad.id === selected?.id) ?? pads[0] ?? null;
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      // A restricted embed may block polling. Preserve keyboard without repeated permission errors.
      canReadGamepads = false;
      return null;
    }
  }

  function read(keyboardInput) {
    if (!focused || document.hidden) return NEUTRAL;

    source = 'keyboard';
    const pad = findGamepad();
    if (pad?.index !== selected?.index || pad?.id !== selected?.id) recenter();
    selected = pad;
    const input = pad && sampleStandardPad(pad);
    if (!input) {
      recenter();
      return keyboardInput;
    }

    const padActive = isActive(input);
    if (!padActive) ready = true;
    if (isActive(keyboardInput)) {
      if (padActive) recenter();
      return keyboardInput;
    }
    if (!ready || !padActive) return keyboardInput;

    source = 'gamepad';
    return input;
  }

  return {
    read,
    startPressed: () => ready && selected?.buttons?.[0]?.pressed === true,
    recoverPressed: () => selected?.buttons?.[3]?.pressed === true,
    getState: () => ({ source, connected: selected !== null, ready, id: selected?.id ?? null }),
    recenter,
    destroy() {
      view.removeEventListener('blur', blur);
      view.removeEventListener('focus', focus);
      view.removeEventListener('gamepaddisconnected', onDisconnect);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      selected = null;
      recenter();
    }
  };
}
