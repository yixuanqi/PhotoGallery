// Paint short, reusable mono samples in memory. Even a whistle with three
// answers uses a single source, and nothing loops while the player is idle.
const rate = 24000;
const tau = Math.PI * 2;

function sample(context, event, index) {
  const lengths = {
    start: 0.66,
    return: 0.49,
    call: 1.02,
    wood: 0.64,
    bubble: 0.33,
    pop: 0.29,
    open: 0.84,
    grass: 0.16,
    step: 0.56,
    safe: 0.45,
    win: index === 3 ? 0.37 : 1.24,
    lift: 2.27,
  };
  const clip = context.createBuffer(1, Math.ceil(rate * lengths[event]), rate);
  const pcm = clip.getChannelData(0);

  function layer(at, duration, waveform) {
    const offset = Math.round(at * rate);
    const count = Math.min(pcm.length - offset, Math.round(duration * rate));
    for (let j = 0; j < count; j++) {
      const t = j / rate;
      pcm[offset + j] += waveform(t, j / count) * Math.min(1, t * 360, (count - j) / 200);
    }
  }

  // A soft mallet and the quickly damped upper partial of a wooden bar.
  function bar(at, frequency, gain, duration = 0.4) {
    layer(at, duration, (t, u) => {
      const a = tau * t * frequency;
      const strike = Math.sin(a * 3.06) * 0.23 * Math.exp(-25 * u);
      return gain * (Math.sin(a) * Math.exp(-5 * u) + strike);
    });
  }

  function chirp(at, hz, duration, gain, reed = false) {
    let phase = 0;
    layer(at, duration, (t, u) => {
      const pitch = reed
        ? 1 + 0.14 * Math.sin(tau * u) - 0.22 * u
        : 1 + 0.19 * u + 0.012 * Math.sin(95 * t);
      phase += (tau * hz * pitch) / rate;
      const voice = Math.sin(phase) + (reed ? 0.36 : 0.06) * Math.sin(phase * 2);
      return gain * Math.sin(Math.PI * u) * voice;
    });
  }

  function brush(at, duration, gain) {
    let seed = 5127 + index;
    let low = 0,
      high = 0;
    layer(at, duration, (t, u) => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      low += 0.36 * (seed / 2147483648 - 1 - low);
      high += 0.085 * (low - high);
      return (low - high) * Math.exp(-4 * u) * gain;
    });
  }

  switch (event) {
    case 'bubble':
      brush(0, 0.13, 0.07);
      layer(0, 0.29, (t, u) => 0.18 * Math.sin(tau * t * (252 + 247 * u)) * Math.sin(Math.PI * u));
      chirp(0.065, 624, 0.16, 0.06);
      break;
    case 'pop':
      brush(0, 0.065, 0.15);
      layer(0, 0.088, (t, u) => 0.27 * Math.sin(tau * t * (850 - 356 * u)) * Math.exp(-4 * u));
      bar(0.05, 1046, 0.085, 0.21);
      break;
    case 'open':
      bar(0, 196, 0.23, 0.34);
      [523, 659, 784, 1046].forEach((hz, i) => bar(i * 0.102, hz, 0.13, 0.52));
      break;
    case 'grass':
      brush(0, 0.15, 0.14);
      bar(0.012, 114 + index * 9, 0.038, 0.11);
      bar(0.04, 330 + index * 11, 0.013, 0.065);
      break;
    case 'start':
      bar(0, 392, 0.24);
      bar(0.12, 587, 0.24, 0.54);
      break;
    case 'return':
      bar(0, 523, 0.2, 0.29);
      bar(0.11, 392, 0.18, 0.37);
      break;
    case 'wood':
      brush(0, 0.18, 0.29);
      bar(0, 124, 0.41, 0.48);
      bar(0.014, 304, 0.23, 0.28);
      bar(0.105, 180, 0.13, 0.52);
      break;
    case 'call':
      chirp(0, 657, 0.15, 0.16);
      chirp(0.132, 785, 0.18, 0.15);
      [584, 691, 516].forEach((hz, i) => chirp(0.38 + i * 0.2, hz, 0.145 + i * 0.02, 0.122, true));
      break;
    case 'step':
      // Two little feet on the roof, followed by a different note per duck.
      brush(0, 0.08, 0.23);
      bar(0, 237, 0.18, 0.16);
      bar(0.13, 276, 0.16, 0.13);
      bar(0.14, [523, 659, 784][index], 0.19);
      break;
    case 'safe':
      bar(0, [587, 659, 880][index], 0.15);
      chirp(0.06, [444, 540, 630][index], 0.132, 0.088, true);
      break;
    case 'win':
      if (index === 3) {
        bar(0.08, 392, 0.27, 0.27);
      } else {
        const notes = index === 2 ? [392, 494, 587, 784] : [330, 392, 494, 659];
        notes.forEach((hz, i) => bar(0.16 + 0.14 * i, hz, 0.21, 0.66));
      }
      break;
    case 'lift':
      // The three callers return the whistle as the platform rises.
      bar(0, 132, 0.3, 0.48);
      [516, 584, 691].forEach((hz, i) => chirp(0.065 + i * 0.155, hz, 0.145, 0.105, true));
      [330, 392, 523, 659, 784].forEach((hz, i) => bar(0.43 + i * 0.23, hz, 0.22, 0.85));
      bar(1.78, 196, 0.26, 0.49);
      bar(1.79, 523, 0.14, 0.48);
      break;
  }
  return clip;
}

export function createAudio() {
  const samples = new Map(),
    active = new Set(),
    last = new Map();
  let context,
    bus,
    muted = false,
    travel = 0,
    tread = 0;

  function unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        bus = context.createGain();
        bus.gain.value = muted ? 0 : 0.54;
        bus.connect(context.destination);
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      /* A browser may prohibit sound. Play can continue silently. */
    }
  }

  function sound(event, index = 0) {
    if (!bus || muted || active.size >= 12 || context.state === 'closed') return;
    const key = event + index;
    const now = context.currentTime;
    const cooldown = event === 'call' ? 0.75 : event === 'wood' ? 0.35 : 0.09;
    if (now - (last.get(key) ?? -1) < cooldown) return;
    last.set(key, now);
    if (!samples.has(key)) samples.set(key, sample(context, event, index));
    const source = context.createBufferSource();
    source.buffer = samples.get(key);
    source.connect(bus);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
    };
    active.add(source);
    source.start();
  }

  function mute(value) {
    muted = value;
    if (!bus) return;
    const now = context.currentTime;
    bus.gain.setTargetAtTime(value ? 0 : 0.54, now, 0.008);
    if (value) {
      for (const source of active) source.stop(now + 0.04);
      last.clear();
      travel = 0;
    }
  }

  function update(g, dt) {
    if (!bus || muted || g.player.speed < 0.15) return;
    travel += g.player.speed * dt;
    if (travel >= 0.48) {
      travel %= 0.48;
      sound('grass', tread++ % 4);
    }
  }

  return { unlock, sound, mute, update };
}
