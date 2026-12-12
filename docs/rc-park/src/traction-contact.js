// R7.1 experiment only. This adapter owns every tire impulse and spin update.
// A ray/shape query alone must never spin a wheel. No updateVehicle or
// updateFriction is called on this path. Geometry is frozen for one impulse
// stage; precession between steering angles is not modelled.
import { solveTraction } from './traction-solver.js';

export const tractionModelVersion = 'four-wheel-impulse-1.1';
const spinInertia = 0.00018; // kg m², R7.0 test hypothesis, not calibrated
const xyz = v => [v.x, v.y, v.z];
const native = v => [v.x(), v.y(), v.z()];
const vector = ([x, y, z]) => ({ x, y, z });
const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const at = ({ linear:[u,v,w], angular:[p,q,r] }, [x,y,z]) => [
    u + q*z - r*y, v + r*x - p*z, w + p*y - q*x
];

function contactId(entity, cache) {
    if (!entity) return null;
    if (!cache.has(entity)) {
        const path = [];
        for (let node=entity; node; node=node.parent) {
            const peers = node.parent?.children.filter(c => c.name===node.name);
            const index = peers?.length > 1 ? '[' + peers.indexOf(node) + ']' : '';
            path.unshift(encodeURIComponent(node.name) + index);
        }
        cache.set(entity,path.join('/'));
    }
    return cache.get(entity);
}

function slipBefore(w, state, velocity) {
    const [x,y,z] = w.axle, [a,b,c] = w.radial;
    const spin = w.omega - dot(w.axle,state.angular);
    return [velocity[0]+spin*(y*c-z*b), velocity[1]+spin*(z*a-x*c), velocity[2]+spin*(x*b-y*a)];
}

function inverseInertia(pc, rotation, local) {
    // Bullet derives a diagonal local inertia from this chassis's compound
    // collision shape. Rotate its inverse into world space at the current tick.
    const [x,y,z] = [pc.Vec3.RIGHT, pc.Vec3.UP, pc.Vec3.FORWARD].map(v => xyz(rotation.transformVector(v)));
    const m = [];
    for (let i=0; i<3; i++) for (let j=0; j<3; j++) {
        m.push(x[i]*x[j]/local.x() + y[i]*y[j]/local.y() + z[i]*z[j]/local.z());
    }
    return m;
}

function motorTorque(input, omega, radius, dt) {
    const { driveN, maxSpeedMps, throttle } = input;
    if (!driveN || !maxSpeedMps) return 0;
    const sign = Math.sign(driveN);
    const remaining = Math.max(0, maxSpeedMps - sign*radius*omega);
    // Preserve the ESC force curve but refer it to each rear shaft. Bound
    // the *motor impulse* by the distance to free speed in a single tick.
    // An external force can still overdrive a coasting wheel.
    const taper = sign>0 ? 1.9/Math.abs(throttle ?? 1) : 2.4;
    return sign * Math.min(Math.abs(driveN)*radius*Math.min(1, remaining*taper),
        remaining*spinInertia/(radius*dt));
}

export function createTractionContact(pc, Ammo, chassis, vehicle, wheels, patches, radius) {
    const impulse = new Ammo.btVector3();
    const lever = new Ammo.btVector3();
    const steering = new pc.Quat(), basis = new pc.Quat();
    const axle = new pc.Vec3(), forward = new pc.Vec3(), right = new pc.Vec3();
    const omega = new Float64Array(wheels.length), angle = new Float64Array(wheels.length);
    const identities = new WeakMap();
    let input, updates, geometry, results, diagnostics;

    function reset() {
        omega.fill(0);
        angle.fill(0);
        input = { driveN:0, brakeNs:0, maxSpeedMps:0, throttle:0 };
        updates = 0;
        geometry = results = diagnostics = null;
    }
    reset();

    function suspension(dt, bodyBasis, bodyPoint) {
        const body = chassis.rigidbody.body;
        for (const [i,w] of wheels.entries()) {
            vehicle.updateWheelTransform(i, false);
            vehicle.rayCast(w);
            const patch = patches[i];
            if (patch.useTreadBearing) {
                const ray = w.get_m_raycastInfo();
                if (!ray.get_m_isInContact()) continue;
                // A centre ray below the supported tread can still hit a
                // steep side of the same mesh. Keep its damper rate and
                // centred spring arm, but resolve the spring's incidence
                // and applied reaction in the same frame as traction.
                const n = patch.normal, dir = ray.get_m_wheelDirectionWS();
                const incidence = -(n.x*dir.x() + n.y*dir.y() + n.z*dir.z());
                if (incidence > 0.2) {
                    w.set_m_clippedInvContactDotSuspension(1 / incidence);
                    ray.get_m_contactNormalWS().setValue(n.x, n.y, n.z);
                }
            }
        }
        vehicle.updateSuspension(dt); // calculates spring forces, applies no impulse
        geometry = wheels.map((wheel,i) => {
            const ray = wheel.get_m_raycastInfo(), patch = patches[i];
            const grounded = ray.get_m_isInContact();
            const available = grounded && !!patch.source;
            const p = available ? xyz(patch.point) : null;
            const arm = p && sub(p,xyz(bodyPoint));
            steering.setFromAxisAngle(pc.Vec3.UP,wheel.get_m_steering()*180/Math.PI);
            basis.mul2(bodyBasis,steering);
            basis.transformVector(pc.Vec3.RIGHT,axle).normalize();
            basis.transformVector(pc.Vec3.FORWARD,forward).mulScalar(-1); // vehicle's +Z
            const spring = [0,0,0];
            const state = {
                omega:omega[i], inertiaKgM2:spinInertia, radiusM:radius, axle:xyz(axle),
                grounded, loadN:0, mu:wheel.get_m_frictionSlip(), spring, arm, p,
                contactBodyId: available ? contactId(patch.entity,identities) : null,
                unavailableReason: grounded ? 'missing-static-support' : 'air'
            };
            if (!available) return state;
            // Preserve the centred spring arm. The suspension damper
            // is computed at this ray, including its incidence correction.
            // Applying it instead at a flickering left/right extremum of
            // a level cylindrical tread creates a spurious rocking moment.
            state.loadN = Math.min(wheel.get_m_maxSuspensionForce(),Math.max(0,wheel.get_m_wheelsSuspensionForce()));
            if (state.loadN) {
                const normal = native(ray.get_m_contactNormalWS());
                state.springPoint = native(ray.get_m_contactPointWS());
                const amount = state.loadN*dt;
                impulse.setValue(...normal.map(x => x*amount));
                lever.setValue(...sub(state.springPoint,xyz(bodyPoint)));
                body.applyImpulse(impulse,lever);
                state.spring = native(impulse);
            }
            // Keep traction on the finite tread witness, including any
            // shoulder stone, not on the ground below the centre ray.
            const n = patch.normal;
            forward.addScaled(n,-forward.dot(n));
            // Even when the projected forward vanishes at an extreme
            // attitude, the orthogonal wheel axle still defines a tangent.
            if (forward.lengthSq() < 1e-12) forward.cross(axle,n);
            forward.normalize();
            right.cross(forward,n).normalize();
            state.forward = xyz(forward);
            state.right = xyz(right);
            const top = native(ray.get_m_hardPointWS()), direction = native(ray.get_m_wheelDirectionWS());
            const center = top.map((x,k) => x + direction[k]*ray.get_m_suspensionLength());
            state.radial = sub(p,center); // never use the temporary ray radius
            state.unavailableReason = state.loadN ? null : 'zero-load';
            return state;
        });
    }

    function traction(dt,bodyBasis,inertia) {
        const body = chassis.rigidbody.body;
        // Read BOTH velocities after normal, rolling and bump impulses.
        // Do not reconstruct them from two frames or from render rotation.
        const state = {
            dt, massKg:chassis.rigidbody.mass, invInertia:inverseInertia(pc,bodyBasis,inertia),
            linear:native(body.getLinearVelocity()), angular:native(body.getAngularVelocity()), wheels:geometry
        };
        for (const [i,w] of geometry.entries()) {
            w.driveNm = i<2 ? 0 : motorTorque(input,w.omega-dot(state.angular,w.axle),radius,dt);
            // The existing ESC writes a coast request even while motoring.
            // Apply it only in neutral/brake, never as a second source of drag.
            w.brakeNm = input.driveN ? 0 : input.brakeNs*radius/dt;
        }
        const out = solveTraction(state);
        impulse.setValue(...out.impulse);
        body.applyCentralImpulse(impulse);
        impulse.setValue(...out.angularImpulse);
        body.applyTorqueImpulse(impulse);
        updates++;
        results = out.wheels.map((r,i) => {
            const w = geometry[i], delta = r.relativeOmega*dt;
            omega[i] = r.omega;
            angle[i] += delta;
            wheels[i].set_m_rotation(angle[i]);
            wheels[i].set_m_deltaRotation(delta);
            const pre = w.loadN ? at(state,w.arm) : null;
            const post = w.loadN ? at(out,w.arm) : null;
            const before = pre && slipBefore(w,state,pre);
            return {
                wheelOmegaBeforeRadS:w.omega, longitudinalSlipBeforeMps:before && dot(before,w.forward),
                lateralSlipBeforeMps:before && dot(before,w.right),
                wheelOmegaRadS:r.omega, wheelRelativeOmegaRadS:r.relativeOmega, wheelInertiaKgM2:spinInertia,
                axleWorld:vector(w.axle), tractionMode:r.mode, contactBodyId:w.contactBodyId,
                tireFrictionSlip:w.grounded ? w.mu : null,
                unavailableReason:w.unavailableReason, tangentForward:w.forward ? vector(w.forward) : null,
                tangentRight:w.right ? vector(w.right) : null, loadN:w.grounded ? w.loadN : null, forceSource:'springImpulseNs/dt',
                springImpulseNs:w.loadN*dt, springImpulseWorldNs:vector(w.spring),
                springPointWorldM:w.loadN ? vector(w.springPoint) : null,
                patchVelocityMps:pre && vector(pre), patchVelocityAfterMps:post && vector(post),
                longitudinalSpeedMps:post && dot(post,w.forward),
                longitudinalSlipMps:r.slipX, lateralSlipMps:r.slipY,
                driveNm:w.driveNm, brakeNm:w.brakeNm, brakeImpulseNms:r.brakeImpulseNms,
                tireLongImpulseNs:r.jx, tireLatImpulseNs:r.jy,
                tireImpulseWorldNs:vector(r.impulse), tireAngularImpulseWorldNms:vector(r.angularImpulse),
                frictionLossJ:r.lossJ, driveJ:r.driveJ, brakeJ:r.brakeJ
            };
        });
        diagnostics = {
            modelVersion:tractionModelVersion, tractionUpdates:updates,
            tractionBefore:{ linearVelocity:vector(state.linear), angularVelocity:vector(state.angular) },
            tractionAfter:{ linearVelocity:vector(native(body.getLinearVelocity())), angularVelocity:vector(native(body.getAngularVelocity())) },
            tractionEnergyErrorJ:out.energyErrorJ, tractionIterations:out.iterations,
            tractionProjectedError:out.projectedError, tractionPhases:out.phases
        };
    }

    return {
        reset, suspension, traction,
        command(value) { input = { ...value }; },
        read(i) { return results?.[i]; },
        diagnostics() { return diagnostics; },
        snapshot() {
            return {active:true,modelVersion:tractionModelVersion,updates,
                wheels:results?.map(w => ({ ...w })) ?? wheels.map(() => ({wheelOmegaRadS:0,wheelRelativeOmegaRadS:0}))};
        },
        destroy() { Ammo.destroy(impulse); Ammo.destroy(lever); }
    };
}
