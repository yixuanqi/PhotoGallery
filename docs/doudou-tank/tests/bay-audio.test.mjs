import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

function record(t) {
  // Keep the real synthesis. Only the Web Audio output device is a stand-in.
  const sources = [];
  const original = globalThis.AudioContext;
  t.after(() => {
    if (original) globalThis.AudioContext = original;
    else delete globalThis.AudioContext;
  });
  globalThis.AudioContext = class {
    state = 'running';
    currentTime = 0;
    createGain() {
      return { gain: { setTargetAtTime() {} }, connect() {}, disconnect() {} };
    }
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return { getChannelData: () => data, sampleRate };
    }
    createBufferSource() {
      return {
        connect() {}, disconnect() {},
        start(when, offset = 0) { this.offset = offset; sources.push(this); },
        stop(when) { this.end = when; },
      };
    }
  };
  const audio = createAudio();
  audio.unlock();
  return { audio, sources };
}

test('the three bells have distinct pitches and calling back stops only the chorus', (t) => {
  const { audio, sources } = record(t);
  for (let i = 0; i < 3; i++) audio.sound('chime', i);
  audio.sound('harmony');
  audio.sound('hush');
  audio.sound('call');
  assert.equal(sources.length, 5);
  assert.deepEqual(sources.filter((s) => s.end != null), [sources[3]]);
  assert.ok(sources[3].end < 0.03);
  for (const [i, { buffer }] of sources.entries()) {
    const samples = buffer.getChannelData(0);
    const peak = samples.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
    assert.ok(peak > 0.05 && peak < 1);
    if (i >= 3) continue;
    // Count rising zero crossings in a quiet half second after the second tap.
    const rate = buffer.sampleRate;
    let cycles = 0;
    for (let n = 0.5 * rate; n < rate; n++)
      if (samples[n] >= 0 && samples[n - 1] < 0) cycles++;
    assert.ok(Math.abs(2 * cycles - [1046, 1318, 1568][i]) < 4);
  }
});

test('a paused chorus resumes once at game time unless a whistle or retry intervenes', (t) => {
  const { audio, sources } = record(t);
  const game = { player: { speed: 0 }, puzzle: { singing: true, chorus: 8 }, time: 8.75 };
  audio.sound('harmony');
  audio.update(game);
  audio.mute(true);
  audio.mute(true); // focus lost after pausing
  audio.update(game);
  assert.equal(sources.length, 1);
  audio.mute(false);
  audio.update(game);
  audio.update(game);
  assert.deepEqual(sources.map((s) => s.offset), [0, 0.75]);
  sources[0].onended(); // completion of the old source cannot cancel the new one
  game.time = 9.5;
  audio.mute(true);
  audio.mute(false);
  audio.update(game);
  assert.equal(sources[2].offset, 1.5);
  audio.mute(true);
  audio.mute(false);
  audio.sound('hush');
  audio.update(game);
  assert.equal(sources.length, 3);
  audio.sound('harmony');
  audio.mute(true);
  audio.mute(false);
  audio.sound('start');
  audio.update({ player: game.player });
  assert.equal(sources.length, 5);
  audio.sound('harmony');
  audio.mute(true);
  audio.mute(false);
  game.time = 10.6; // visuals linger after the last audible note
  audio.update(game);
  assert.equal(sources.length, 6);
});
