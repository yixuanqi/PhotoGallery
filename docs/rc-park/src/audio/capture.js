// Only numbers, strings, tuples and plain records leave this adapter. A sink
// may read a frame synchronously or copy it for later consumption.
const slots = ['FL', 'FR', 'RL', 'RR'];
const surfaces = new Set(['hardstand', 'sand', 'wet', 'mud', 'rock', 'root']);
const tuple = () => [0, 0, 0];

function write(out, x, y, z) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return out;
}

export function createStepCapture(sink, radiusM, curbCount) {
    if (typeof sink.currentEpoch !== 'function' || typeof sink.captureStep !== 'function') {
        throw new TypeError('Expected a StepSink');
    }
    const frame = {
        version: 1, bodyM: tuple(),
        wheels: slots.map(slot => ({ slot, radiusM, centreM: tuple(), curbs: [] }))
    };
    const storage = slots.map(() => ({
        patch: tuple(), bump: tuple(),
        curbs: Array.from({ length: curbCount }, () => ({ pointM: tuple() }))
    }));

    function stopPoint(out, x, y, z) {
        return write(out, frame.bodyM[0] + x, frame.bodyM[1] + y, frame.bodyM[2] + z);
    }

    return {
        begin(model, step, simS, dtS) {
            frame.epoch = sink.currentEpoch();
            frame.model = model;
            frame.step = step;
            frame.simS = simS;
            frame.dtS = dtS;
            return frame;
        },
        wheel(i, x, y, z, solved, inContact, surfaceId, px, py, pz, supportId) {
            const out = frame.wheels[i];
            const patch = inContact && px !== undefined;
            const trial = frame.model === 'C';
            write(out.centreM, x, y, z);
            out.inContact = inContact;
            out.patchM = patch ? write(storage[i].patch, px, py, pz) : null;
            out.supportId = patch ? supportId : null;
            out.surfaceId = !inContact ? null : surfaces.has(surfaceId) ? surfaceId : 'unknown';
            out.soundKey = !patch ? null : out.surfaceId === 'unknown' ? 'generic' : out.surfaceId;
            out.loadN = inContact ? solved.loadN : null;
            out.forceSource = solved.forceSource;
            out.longitudinalSpeedMps = patch ? solved.longitudinalSpeedMps : null;
            out.lateralSlipMps = patch ? solved.lateralSlipMps : null;
            out.relativeOmegaRadS = trial ? solved.wheelRelativeOmegaRadS : null;
            out.driveNm = trial ? solved.driveNm : null;
            out.brakeNm = trial ? solved.brakeNm : null;
            out.tractionMode = trial ? solved.tractionMode : null;
            out.longitudinalSlipMps = trial ? solved.longitudinalSlipMps : null;
            out.frictionLossJ = trial ? solved.frictionLossJ : null;
            if (trial) out.unavailableReason = solved.unavailableReason;
            else if ('unavailableReason' in out) delete out.unavailableReason;
            out.bumpNs = out.curbNs = 0;
            out.bumpPointM = null;
            out.curbs.length = 0;
        },
        bump(i, impulseNs, x, y, z) {
            const out = frame.wheels[i];
            out.bumpNs = impulseNs;
            out.bumpPointM = stopPoint(storage[i].bump, x, y, z);
        },
        curb(i, pairId, impulseNs, x, y, z) {
            const out = frame.wheels[i];
            const hit = storage[i].curbs[out.curbs.length];
            hit.pairId = pairId ?? null;
            hit.impulseNs = impulseNs;
            stopPoint(hit.pointM, x, y, z);
            out.curbNs += impulseNs;
            out.curbs.push(hit);
        },
        publish() { sink.captureStep(frame); }
    };
}
