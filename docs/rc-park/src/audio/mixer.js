import { gainOf } from './config.js';
import { createPowertrain } from './powertrain.js';

// The application owns the context. Only our master connects to its destination.
export function createMixer(ctx) {
  const nodes = [];
  function bus(name, output, initial) {
    const node = ctx.createGain();
    node.rcAudioBus = name;
    node.gain.value = initial;
    nodes.push(node);
    node.connect(output);
    return node;
  }
  function disconnect() {
    for (const node of nodes) node.disconnect();
  }
  function fade(node, gain, time) {
    node.gain.cancelScheduledValues(time);
    node.gain.setTargetAtTime(gain, time, 0.007);
  }
  try {
    const master = bus('master',ctx.destination,0);
    const guard = ctx.createDynamicsCompressor();
    nodes.push(guard);
    guard.threshold.value = -4;
    guard.knee.value = 2;
    guard.ratio.value = 16;
    guard.attack.value = 0.002;
    guard.release.value = 0.1;
    guard.connect(master);
    const group = bus('mechanical',guard,0);
    const outputs = {};
    for (const id of ['motor','gear','servo','brake']) outputs[id] = bus(id,group,1);
    const powertrain = createPowertrain(ctx,outputs);
    return {
      powertrain,
      nodeCount:nodes.length + powertrain.nodeCount,
      apply(mix, silent) {
        const now = ctx.currentTime;
        fade(master, gainOf(mix.master), now);
        fade(group, silent ? 0 : gainOf(mix.buses.mechanical), now);
      },
      dispose() {
        powertrain.dispose();
        disconnect();
      }
    };
  } catch (error) {
    disconnect();
    throw error;
  }
}
