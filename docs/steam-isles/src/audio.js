// One cached mono clip per cue, including its overtones and delayed echoes.
// As in Doudou, the only loop runs while the vehicle is actually moving.
const hz = 24000, tau = 2 * Math.PI;
const lengths = {
  start: .85, shoot: .23, echo: .94, boost: .42, hit: .32, break: .59,
  ready: .89, warn: .51, switch: .18, win: 1.7, down: 1.28, roll: 1,
};

function synth(context, type) {
  const buffer = context.createBuffer(1, Math.ceil(hz * lengths[type]), hz);
  const data = buffer.getChannelData(0);
  function layer(at, duration, wave) {
    const offset = Math.round(at * hz);
    const n = Math.min(data.length - offset, Math.round(duration * hz));
    for (let i = 0; i < n; i++) {
      data[offset + i] += wave(i / hz, i / n) * Math.min(1, i / 65, (n - i) / 220);
    }
  }
  function tone(at, pitch, gain, duration, end = pitch) {
    layer(at, duration, (t, u) =>
      gain * Math.sin(tau * t * (pitch + (end - pitch) * u * .5)) * Math.exp(-4.3 * u));
  }
  function bell(at, pitch, gain, duration = .55) {
    tone(at, pitch, gain, duration);
    tone(at, pitch * 2.62, gain * .26, duration * .38);
    tone(at, pitch * 4.13, gain * .09, duration * .18);
  }
  function steam(duration, gain) {
    let filtered = 0, seed = 731;
    layer(0, duration, (_, u) => {
      seed = (seed * 16807) % 2147483647;
      filtered += .33 * (seed / 1073741824 - 1 - filtered);
      return gain * filtered * (1 - u) ** 2;
    });
  }

  switch (type) {
    case 'start':
      steam(.47, .19);
      [220, 330, 440].forEach((pitch, i) => bell(i * .135, pitch, .25));
      break;
    case 'shoot':
      tone(0, 465, .115, .14, 176);
      tone(.014, 659, .065, .21);
      break;
    case 'echo':
      [0, .18, .36].forEach((at, i) => {
        const gain = .19 * .57 ** i;
        tone(at, 330, gain, .47, 665);
        bell(at + .07, 659, gain * .75, .5);
      });
      break;
    case 'boost':
      steam(.41, .32);
      tone(0, 92, .22, .36, 250);
      break;
    case 'hit':
      steam(.13, .48);
      tone(0, 194, .46, .31, 58);
      bell(.035, 369, .13, .15);
      break;
    case 'break':
      steam(.3, .18);
      [880, 586, 294].forEach((pitch, i) => bell(i * .08, pitch, .18, .41));
      break;
    case 'ready':
      bell(0, 494, .21);
      bell(.15, 740, .21, .71);
      break;
    case 'warn':
      bell(0, 247, .29, .25);
      bell(.21, 247, .32, .3);
      break;
    case 'switch':
      bell(0, 523, .15, .095);
      bell(.06, 784, .16, .12);
      break;
    case 'win':
      [294, 440, 587, 740, 880].forEach((pitch, i) => bell(i * .155, pitch, .22, 1));
      tone(.62, 220, .17, 1);
      break;
    case 'down':
      [330, 247, 165].forEach((pitch, i) => bell(.215 * i, pitch, .2, .82));
      steam(.88, .15);
      break;
    case 'roll':
      // Integer cycles make the seam inaudible. Alternating pulses suggest tread links.
      for (let i = 0; i < data.length; i++) {
        const t = tau * i / data.length;
        const pulse = (.5 + .5 * Math.cos(8 * t)) ** 3;
        data[i] = (.23 + pulse * .5) * Math.sin(84 * t)
          + .15 * Math.sin(168 * t) + .12 * pulse * Math.sin(331 * t);
      }
  }
  return buffer;
}

export function createAudio() {
  let context, master, roll, muted = false;
  const clips = new Map(), last = new Map(), voices = new Set();

  function unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = muted ? 0 : .52;
        master.connect(context.destination);
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      // Audio may be disabled by browser policy. Driving stays available.
    }
  }

  function sourceFor(type) {
    if (!clips.has(type)) clips.set(type, synth(context, type));
    const source = context.createBufferSource();
    source.buffer = clips.get(type);
    return source;
  }

  function play(type) {
    if (!master || muted || context.state === 'closed' || voices.size >= 10) return;
    if (!Object.hasOwn(lengths, type) || type === 'roll') return;
    const now = context.currentTime;
    if (now - (last.get(type) ?? -1) < (type === 'shoot' ? .16 : .07)) return;
    last.set(type, now);
    const source = sourceFor(type);
    source.connect(master);
    voices.add(source);
    source.onended = () => { voices.delete(source); source.disconnect(); };
    source.start();
  }

  function stopRoll(now) {
    if (!roll) return;
    roll.level.setTargetAtTime(0, now, .014);
    roll.source.stop(now + .075);
    roll = null;
  }

  function mute(value) {
    muted = value;
    if (!master || context.state === 'closed') return;
    const now = context.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : .52, now, .006);
    if (muted) {
      stopRoll(now);
      for (const source of voices) source.stop(now + .03);
      last.clear();
    }
  }

  function update(speed, active) {
    if (!master || muted || context.state === 'closed') return;
    const now = context.currentTime;
    const pace = Math.min(1.4, Math.abs(speed) / 2.4);
    if (!active || !(pace > .025)) return stopRoll(now);
    if (roll && Math.abs(roll.pace - pace) < .01) return;
    const pitch = .72 + .59 * pace;
    if (!roll) {
      if (pace < .05) return;
      const source = sourceFor('roll'), gain = context.createGain();
      source.loop = true;
      source.playbackRate.value = pitch;
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(master);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start();
      roll = { source, level: gain.gain };
    }
    roll.pace = pace;
    roll.source.playbackRate.setTargetAtTime(pitch, now, .055);
    roll.level.setTargetAtTime(.095 * Math.sqrt(pace), now, .04);
  }

  return { unlock, mute, play, update };
}
