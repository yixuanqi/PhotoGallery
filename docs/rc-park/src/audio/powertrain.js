// SND-02. Frequencies, envelope times and reference loads are sound-design
// parameters for the stock pickup, not measured RPM, gear ratios or physics.
const unit = x => Math.min(1, Math.max(0, x));

// A private source keeps the noise phase reproducible without touching the
// scene RNG. Only filtered noise reaches the outputs.
function excitation(ctx) {
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, Math.round(2.71 * ctx.sampleRate), ctx.sampleRate);
    const samples = source.buffer.getChannelData(0);
    let seed = 0x52433732;
    for (let i = 0; i < samples.length; ++i) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        samples[i] = (seed >>> 0) / 2147483648 - 1;
    }
    source.loop = true;
    return source;
}

/** Four mono stems. atS is an absolute audio time supplied by the scheduler. */
export function createPowertrain(ctx, outputs) {
    const sources = [excitation(ctx)];
    const nodes = [];
    const params = new Map();
    function gain(target, level = 0) {
        const g = ctx.createGain();
        g.gain.value = level;
        g.connect(target);
        nodes.push(g);
        return g;
    }
    function filter(target, type, hz, q) {
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = hz;
        f.Q.value = q;
        sources[0].connect(f);
        f.connect(target);
        nodes.push(f);
        return f;
    }

    // Slow, irregular common pitch fluctuations keep the steady-speed whine
    // from sounding like a test tone. No oscillator is retriggered per step.
    const flutter = ctx.createGain();
    flutter.gain.value = 540 * Math.sqrt(ctx.sampleRate / 48000);
    nodes.push(flutter);
    filter(flutter, 'lowpass', 28, -3);
    function voice(output, harmonics, resonance, q, attack, release, inertia = attack) {
        const level = gain(output);
        const tone = gain(level);
        const grain = gain(level);
        const band = filter(grain, 'bandpass', 800, q);
        const rotor = ctx.createOscillator();
        rotor.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length + 1),
            Float32Array.from([0, ...harmonics])));
        flutter.connect(rotor.detune);
        rotor.connect(tone);
        sources.push(rotor);
        return (at, hz, amount, dry, rough) => {
            const centre = Math.min(hz * resonance, ctx.sampleRate * 0.4);
            // A constant-Q band admits more noise at higher pitch. Compensate
            // for its changing bandwidth and for the device sample rate.
            const makeup = Math.sqrt(ctx.sampleRate / (48 * centre));
            if (!params.has(rotor.frequency)) {
                rotor.frequency.setValueAtTime(hz, at);
                band.frequency.setValueAtTime(centre, at);
                params.set(rotor.frequency, hz);
                params.set(band.frequency, centre);
            } else {
                target(rotor.frequency, hz, at, inertia);
                target(band.frequency, centre, at, inertia);
            }
            target(tone.gain, dry, at, attack);
            target(grain.gain, rough * makeup, at, attack);
            const last = params.get(level.gain);
            target(level.gain, amount, at, last === undefined ? 0.004 : amount > last ? attack : release);
        };
    }
    function target(param, value, at, tau) {
        const last = params.get(param);
        if (value === last || (value > 0 && Math.abs(value - last) < 0.0001)) return;
        param.setTargetAtTime(value, at, tau);
        params.set(param, value);
    }

    const motor = voice(outputs.motor, [1, 0.46, 0.21, 0.08, 0.04, 0.02], 1.64, 1.9, 0.039, 0.069, 0.037);
    const gear = voice(outputs.gear, [1, 0.18, 0.06], 1.06, 3.1, 0.028, 0.058, 0.029);
    const servo = voice(outputs.servo, [1, 0.45, 0.19, 0.06], 1.54, 2.1, 0.012, 0.024, 0.019);
    const brake = voice(outputs.brake, [1, 0.19, 0.09, 0.04], 1.48, 1.4, 0.029, 0.034);
    const start = ctx.currentTime;
    for (const source of sources) source.start(start);

    let previous = null;
    let state = null;
    let loadEdge = 0;
    let disposed = false;

    function update(step, atS) {
        if (disposed) return;
        const { model, esc, forwardMps, steerRad, dtS, wheels } = step;
        const [, , left, right] = wheels;
        const speed = Math.abs(forwardMps);
        const driving = esc === 'forward' || esc === 'reverse';
        const solved = model === 'C';
        const coupled = solved || left.inContact || right.inContact;
        const shaftProxyRadS = solved
            ? (Math.abs(left.relativeOmegaRadS) + Math.abs(right.relativeOmegaRadS)) / 2
            : speed / left.radiusM;
        const load01 = !driving || !coupled ? 0 : solved
            ? unit((Math.abs(left.driveNm) + Math.abs(right.driveNm)) / (2 * 0.2842))
            : unit(Math.abs(step.driveRequestN) / 4.9);
        const continuous = previous && previous.epoch === step.epoch && previous.model === model &&
            previous.step + 1 === step.step;
        const steerRateRadS = continuous ? Math.abs(steerRad - previous.steerRad) / dtS : 0;
        const decel = continuous ? Math.max(0, (previous.speed - speed) / dtS) : 0;
        // A held brake can oscillate around zero even after stopping. Gate
        // that audible floor only in the mix, leaving powered crawl untouched.
        const stopFloorMps = 0.055;
        const brake01 = esc === 'braking'
            ? unit(step.brakeRequestNs / 0.045) * unit(decel / 2) * unit((speed - stopFloorMps) / 0.165) : 0;
        // Changes in drive torque briefly excite the meshing noise. They never
        // set the carrier pitch. Model A has no credible wheel speed in flight.
        loadEdge = continuous
            ? Math.max(loadEdge * Math.exp(-dtS / 0.065), Math.abs(load01 - previous.load01)) : 0;
        previous = { epoch: step.epoch, step: step.step, model, speed, steerRad, load01 };
        const spin = coupled ? Math.min(75, shaftProxyRadS) : 0;
        const holding = esc === 'braking' || esc === 'await-neutral';
        const rollGate = holding ? unit((Math.max(speed, spin * left.radiusM) - stopFloorMps) / 0.04) : 1;
        const moving = rollGate * unit((spin - 0.45) / 3.2);
        const speed01 = unit(spin / 44);
        const steer01 = unit((steerRateRadS - 0.025) / 3);
        const motorHz = 76 + 4.6 * spin;
        const gearHz = 173 + 11.1 * spin;
        // The small servo spins up from rest and briefly winds down under
        // the release envelope. Its amplitude only follows actual rack travel.
        const servoHz = 195 + 235 * steer01;
        const brakeHz = 106 + 88 * Math.min(speed, 4);
        // At cruise, torque can approach zero even under power. ESC state
        // distinguishes a driven rotor from a coasting shaft at the same speed.
        const powered = driving && coupled;
        const levels = {
            motor: moving * (powered ? 0.38 + 0.25 * speed01 : 0.12) + 0.35 * load01,
            gear: moving * (powered ? 0.46 + 0.22 * speed01 + 0.20 * load01 : 0.36),
            servo: Math.sqrt(steer01),
            brake: Math.sqrt(brake01)
        };
        motor(atS, motorHz, levels.motor, 0.071, 0.24 + 0.16 * load01);
        gear(atS, gearHz, levels.gear, 0.019, 0.21 + 0.14 * loadEdge);
        servo(atS, servoHz, levels.servo, 0.026, 0.29);
        brake(atS, brakeHz, levels.brake, 0.042, 0.32);
        state = { model, step: step.step, speedProxyMps: spin * left.radiusM, shaftProxyRadS, load01,
            steerRateRadS, brake01, motorHz, gearHz, servoHz, brakeHz, levels };
    }

    function clear(atS = ctx.currentTime) {
        if (disposed) return;
        for (const param of params.keys()) param.cancelScheduledValues(atS);
        params.clear();
        previous = null;
        state = null;
        loadEdge = 0;
        for (const node of nodes) {
            if (node.gain && node !== flutter) node.gain.setTargetAtTime(0, atS, 0.004);
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        for (const source of sources) {
            source.stop();
            source.disconnect();
        }
        for (const node of nodes) node.disconnect();
        params.clear();
    }

    return { update, clear, dispose, read: () => state,
        get nodeCount() { return disposed ? 0 : nodes.length + sources.length; }
    };
}
