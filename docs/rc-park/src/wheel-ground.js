import { snapshotVehicleSubstep } from './physics-substep.js';

// The pinned PlayCanvas engine uses the Bullet post-tick callback for collision events.
// Vehicle actions normally run immediately before that callback, at every fixed substep.
const stepsByWorld = new WeakMap();

function addVehicleStep(Ammo, system, step) {
    const world = system.dynamicsWorld;
    let state = stepsByWorld.get(world);
    if (!state) {
        state = { steps: new Set(), observers: new Set(), substep: 0, timeSeconds: 0 };
        stepsByWorld.set(world, state);
        world.setInternalTickCallback(Ammo.addFunction((pointer, dt) => {
            state.substep++;
            state.timeSeconds += dt;
            for (const update of state.steps) update(dt, state.observers.size ? state : null);
            system._checkForCollisions(pointer, dt);
        }, 'vif'));
    }
    state.steps.add(step);
    return () => state.steps.delete(step);
}

export function observePhysicsSubsteps(system, listener) {
    const state = stepsByWorld.get(system.dynamicsWorld);
    if (!state) throw new Error('Vehicle physics substep hook is unavailable');
    if (typeof listener !== 'function') throw new TypeError('Expected a physics substep listener');
    state.observers.add(listener);
    return () => state.observers.delete(listener);
}

// Measure support for the fixed tire envelope, then let Bullet solve the suspension and drive.
export function installTreadContact(pc, system, chassis, vehicle, config) {
    const Ammo = globalThis.Ammo;
    const world = system.dynamicsWorld;
    const origin = new Ammo.btVector3();
    const end = new Ammo.btVector3();
    const rotation = new Ammo.btQuaternion();
    const dragImpulse = new Ammo.btVector3();
    const stopImpulse = new Ammo.btVector3();
    const stopLever = new Ammo.btVector3();
    const inertia = new Ammo.btVector3();
    const half = new Ammo.btVector3(config.halfWidth, config.radius, config.radius);
    const shape = new Ammo.btCylinderShapeX(half);
    shape.setMargin(0.0001);
    const from = new Ammo.btTransform();
    const to = new Ammo.btTransform();
    from.setIdentity();
    to.setIdentity();
    const ray = new Ammo.ClosestRayResultCallback(origin, end);
    const sweep = new Ammo.ClosestConvexResultCallback(origin, end);
    for (const hit of [ray, sweep]) {
        hit.set_m_collisionFilterGroup(pc.BODYGROUP_DYNAMIC);
        hit.set_m_collisionFilterMask(pc.BODYGROUP_STATIC);
    }
    const bodyBasis = new pc.Quat();
    const inverseBodyBasis = new pc.Quat();
    const basis = new pc.Quat();
    const steeringBasis = new pc.Quat();
    const down = new pc.Vec3();
    const hardPoint = new pc.Vec3();
    const bodyPoint = new pc.Vec3();
    const axis = new pc.Vec3();
    const forward = new pc.Vec3();
    const foot = new pc.Vec3();
    const normal = new pc.Vec3();
    const planePoint = new pc.Vec3();
    const support = new pc.Vec3();
    const witness = new pc.Vec3();
    const downLocal = new pc.Vec3(0, -1, 0);
    const mounts = config.mounts.map(point => new pc.Vec3(...point));
    const wheels = mounts.map((_, i) => vehicle.getWheelInfo(i));
    const makeStop = () => ({ normal: new pc.Vec3(), lever: new pc.Vec3(), angular: new pc.Vec3(),
        targetVelocity: 0, inverseMass: 0, impulseNs: 0, active: false });
    const bumpStops = wheels.map(makeStop);
    const curbFaces = (config.curbs ?? []).map(({ barrier, axis: across, inward, halfExtents: size }) => {
        const center = barrier.getPosition();
        const along = across === 'x' ? 'z' : 'x';
        return { barrier, across, along, inward, face: center[across] + inward * size[across],
            low: center.y - size.y, high: center.y + size.y,
            start: center[along] - size[along], end: center[along] + size[along],
            stops: wheels.map(makeStop) };
    });
    const curbBodies = new Set(curbFaces.map(({ barrier }) => Ammo.getPointer(barrier.rigidbody.body)));
    const contactStops = [...bumpStops, ...curbFaces.flatMap(({ stops }) => stops)];
    const localTorque = new pc.Vec3();
    const wheelCenter = new pc.Vec3();
    const skin = 0.0008;
    let inertiaMass = 0;
    const originalSpin = new Float32Array(mounts.length);
    const probes = new Float32Array(mounts.length);
    const wheelSurfaces = Array(mounts.length).fill(null);
    let tireGrip = {};
    const rayDistance = config.rest + config.radius + 0.055;
    const sweepDistance = config.rest + 0.006;
    const treadSamples = [-0.80, -0.65, -0.50, -0.35, -0.20, -0.10, 0, 0.10, 0.20, 0.35, 0.50, 0.65, 0.80];
    const resetRay = () => {
        ray.set_m_closestHitFraction(1);
        ray.set_m_collisionObject(0);
        ray.set_m_rayFromWorld(origin);
        ray.set_m_rayToWorld(end);
    };
    const resetSweep = () => {
        sweep.set_m_closestHitFraction(1);
        sweep.set_m_hitCollisionObject(0);
        sweep.set_m_convexFromWorld(origin);
        sweep.set_m_convexToWorld(end);
    };

    function updateGrip(index) {
        const surface = wheelSurfaces[index];
        const base = surface?.tireFrictionSlip ?? config.hardstandFrictionSlip;
        const id = surface?.id ?? 'hardstand';
        wheels[index].set_m_frictionSlip(base * (Object.hasOwn(tireGrip, id) ? tireGrip[id] : 1));
    }

    function applyRollingResistance(resistanceN, dt) {
        if (resistanceN <= 0) return;
        const body = chassis.rigidbody.body;
        const velocity = body.getLinearVelocity();
        const x = velocity.x();
        const z = velocity.z();
        const speed = Math.hypot(x, z);
        if (speed <= 1e-8) return;
        // Limit the impulse to the remaining planar momentum to avoid reversing a nearly stopped car.
        const impulsePerSpeed = Math.min(resistanceN * dt / speed, chassis.rigidbody.mass);
        dragImpulse.setValue(-x * impulsePerSpeed, 0, -z * impulsePerSpeed);
        body.applyCentralImpulse(dragImpulse);
    }

    function treadSupport() {
        const alongAxis = normal.dot(axis);
        support.copy(normal).addScaled(axis, -alongAxis).normalize().mulScalar(config.radius);
        if (Math.abs(alongAxis) > 1e-6) support.addScaled(axis, config.halfWidth * Math.sign(alongAxis));
    }

    function activateStop(stop, mass, gap, dt) {
        stop.active = true;
        stop.normal.copy(normal);
        stop.lever.copy(witness).sub(bodyPoint);
        stop.angular.cross(stop.lever, normal);
        inverseBodyBasis.transformVector(stop.angular, localTorque);
        stop.inverseMass = 1 / mass + localTorque.x ** 2 / inertia.x() +
            localTorque.y ** 2 / inertia.y() + localTorque.z ** 2 / inertia.z();
        const clearance = gap + skin;
        // Allow closing motion up to the face. Correct penetration over several steps without restitution.
        stop.targetVelocity = clearance >= 0 ? -clearance / dt : Math.min(0.6, -0.28 * clearance / dt);
        stop.targetVelocity -= system.gravity.dot(normal) * dt;
    }

    function solveContactStops(dt) {
        const body = chassis.rigidbody.body;
        const mass = chassis.rigidbody.mass;
        const velocity = body.getLinearVelocity();
        const omega = body.getAngularVelocity();
        const maxClosingDistance = dt * (Math.hypot(velocity.x(), velocity.y(), velocity.z()) +
            0.4 * Math.hypot(omega.x(), omega.y(), omega.z()));
        inverseBodyBasis.copy(bodyBasis).invert();
        if (inertiaMass !== mass) {
            body.getCollisionShape().calculateLocalInertia(mass, inertia);
            inertiaMass = mass;
        }
        for (const stop of contactStops) {
            stop.active = false;
            stop.impulseNs = 0;
        }
        let activeCount = 0;
        for (let index = 0; index < wheels.length; index++) {
            const wheel = wheels[index];
            const raycast = wheel.get_m_raycastInfo();
            const length = raycast.get_m_suspensionLength();
            bodyBasis.transformVector(mounts[index], hardPoint).add(bodyPoint);
            steeringBasis.setFromAxisAngle(pc.Vec3.UP, wheel.get_m_steering() * 180 / Math.PI);
            basis.mul2(bodyBasis, steeringBasis).transformVector(pc.Vec3.RIGHT, axis);
            wheelCenter.copy(hardPoint).addScaled(down, length);
            // The curb's inner face limits lateral tread motion without loading the spring.
            for (const curb of curbFaces) {
                if (!curb.barrier.enabled) continue;
                const centerGap = (wheelCenter[curb.across] - curb.face) * curb.inward;
                if (centerGap < 0 || centerGap > config.radius + config.halfWidth + maxClosingDistance + skin) continue;
                normal.set(0, 0, 0);
                normal[curb.across] = curb.inward;
                treadSupport();
                witness.copy(wheelCenter).sub(support);
                const gap = (witness[curb.across] - curb.face) * curb.inward;
                if (gap > maxClosingDistance + skin || witness.y < curb.low - skin || witness.y > curb.high ||
                    witness[curb.along] < curb.start - skin || witness[curb.along] > curb.end + skin) continue;
                activateStop(curb.stops[index], mass, gap, dt);
                activeCount++;
            }
            if (!raycast.get_m_isInContact()) continue;
            const minLength = wheel.getSuspensionRestLength() - wheel.get_m_maxSuspensionTravelCm() / 100;
            if (length - minLength > maxClosingDistance + 0.002) continue;
            const hitNormal = raycast.get_m_contactNormalWS();
            const hitPoint = raycast.get_m_contactPointWS();
            normal.set(hitNormal.x(), hitNormal.y(), hitNormal.z());
            if (normal.y <= 0.2 || -normal.dot(down) <= 0.2) continue;
            planePoint.set(hitPoint.x(), hitPoint.y(), hitPoint.z());

            treadSupport();
            witness.copy(hardPoint).addScaled(down, minLength).sub(support);
            const gap = normal.dot(foot.copy(witness).sub(planePoint));
            if (gap > maxClosingDistance + skin) continue;
            // Reject an extrapolated contact plane at a ramp edge or step discontinuity.
            witness.addScaled(normal, -gap);
            // A short segment inside Bullet's box margin can miss even a large flat collider.
            origin.setValue(witness.x + normal.x * 0.065, witness.y + normal.y * 0.065, witness.z + normal.z * 0.065);
            end.setValue(witness.x - normal.x * 0.014, witness.y - normal.y * 0.014, witness.z - normal.z * 0.014);
            resetRay();
            world.rayTest(origin, end, ray);
            if (!ray.hasHit()) continue;
            const confirmedNormal = ray.get_m_hitNormalWorld();
            if (normal.x * confirmedNormal.x() + normal.y * confirmedNormal.y() + normal.z * confirmedNormal.z() < 0.99) continue;
            const confirmedPoint = ray.get_m_hitPointWorld();
            if (Math.abs(normal.x * (confirmedPoint.x() - witness.x) + normal.y * (confirmedPoint.y() - witness.y) +
                normal.z * (confirmedPoint.z() - witness.z)) > 0.003) continue;

            activateStop(bumpStops[index], mass, gap, dt);
            activeCount++;
        }
        if (activeCount === 0) return;

        // Accumulated, nonnegative normal impulses let multiple wheels share the same load.
        for (let pass = 0; pass < 4; pass++) {
            for (const stop of contactStops) {
                if (!stop.active) continue;
                const current = body.getLinearVelocity();
                const angular = body.getAngularVelocity();
                const normalSpeed = current.x() * stop.normal.x + current.y() * stop.normal.y + current.z() * stop.normal.z +
                    angular.x() * stop.angular.x + angular.y() * stop.angular.y + angular.z() * stop.angular.z;
                const impulseNs = Math.max(-stop.impulseNs, (stop.targetVelocity - normalSpeed) / stop.inverseMass);
                if (Math.abs(impulseNs) < 1e-8) continue;
                stop.impulseNs += impulseNs;
                stopImpulse.setValue(stop.normal.x * impulseNs, stop.normal.y * impulseNs, stop.normal.z * impulseNs);
                stopLever.setValue(stop.lever.x, stop.lever.y, stop.lever.z);
                body.applyImpulse(stopImpulse, stopLever);
            }
        }
    }

    function canSupportTread(hitNormal) {
        return hitNormal.y() > 0.2 && -(hitNormal.x() * down.x + hitNormal.y() * down.y + hitNormal.z() * down.z) > 0.2;
    }

    function isCurb(body) {
        return curbBodies.has(Ammo.getPointer(body));
    }

    function planeReach(hitNormal, hitPoint, rayDepth, minimum = -Infinity) {
        if (!canSupportTread(hitNormal)) return -Infinity;
        normal.set(hitNormal.x(), hitNormal.y(), hitNormal.z());
        planePoint.set(hitPoint.x(), hitPoint.y(), hitPoint.z());
        const incidence = -normal.dot(down);
        const alongAxis = normal.dot(axis);
        support.copy(axis).mulScalar(-alongAxis).add(normal).normalize().mulScalar(config.radius);
        if (Math.abs(alongAxis) > 1e-6) support.addScaled(axis, config.halfWidth * Math.sign(alongAxis));
        const distance = (normal.dot(witness.copy(hardPoint).sub(planePoint)) - normal.dot(support)) / incidence;
        const reach = rayDepth - distance;
        if (reach <= minimum) return minimum;
        witness.copy(hardPoint).addScaled(down, distance).sub(support);
        // A finite ramp face is a valid support only if the support point lies on it.
        const span = 0.003;
        origin.setValue(witness.x - down.x * span, witness.y - down.y * span, witness.z - down.z * span);
        end.setValue(witness.x + down.x * span, witness.y + down.y * span, witness.z + down.z * span);
        resetRay();
        world.rayTest(origin, end, ray);
        if (!ray.hasHit()) return -Infinity;
        const hit = ray.get_m_hitNormalWorld();
        if (hit.x() * normal.x + hit.y() * normal.y + hit.z() * normal.z < 0.99) return -Infinity;
        return reach;
    }

    function probe(mount, angle, wheelIndex, sampleSurface) {
        bodyBasis.transformVector(mount, hardPoint).add(bodyPoint);
        origin.setValue(hardPoint.x, hardPoint.y, hardPoint.z);
        end.setValue(hardPoint.x + down.x * rayDistance, hardPoint.y + down.y * rayDistance, hardPoint.z + down.z * rayDistance);
        resetRay();
        world.rayTest(origin, end, ray);
        if (!ray.hasHit()) {
            if (sampleSurface) wheelSurfaces[wheelIndex] = null;
            return config.radius;
        }
        if (sampleSurface) {
            const point = ray.get_m_hitPointWorld();
            wheelSurfaces[wheelIndex] = config.surfaceAt(point.x(), point.z());
        }
        const rayDepth = ray.get_m_closestHitFraction() * rayDistance;
        const centralNormal = ray.get_m_hitNormalWorld();
        const centralCurb = isCurb(ray.get_m_collisionObject());
        let slopedContact = !centralCurb && centralNormal.y() < 0.995 && canSupportTread(centralNormal);

        steeringBasis.setFromAxisAngle(pc.Vec3.UP, angle * 180 / Math.PI);
        basis.mul2(bodyBasis, steeringBasis);
        basis.transformVector(pc.Vec3.RIGHT, axis);
        rotation.setValue(basis.x, basis.y, basis.z, basis.w);
        end.setValue(hardPoint.x + down.x * sweepDistance, hardPoint.y + down.y * sweepDistance, hardPoint.z + down.z * sweepDistance);
        from.setOrigin(origin);
        to.setOrigin(end);
        from.setRotation(rotation);
        to.setRotation(rotation);
        resetSweep();
        world.convexSweepTest(shape, from, to, sweep, 0);
        const centralPlane = !centralCurb || centralNormal.y() >= 0.995
            ? planeReach(centralNormal, ray.get_m_hitPointWorld(), rayDepth) : -Infinity;
        // Touching the upright curb can stop the vehicle, but it cannot shorten the suspension ray.
        const sweptSupport = sweep.hasHit() && !isCurb(sweep.get_m_hitCollisionObject()) &&
            canSupportTread(sweep.get_m_hitNormalWorld());
        const swept = sweptSupport ? rayDepth - sweep.get_m_closestHitFraction() * sweepDistance : config.radius;
        const sweptPlane = sweptSupport ? planeReach(sweep.get_m_hitNormalWorld(), sweep.get_m_hitPointWorld(), rayDepth) : -Infinity;
        let reach = Math.max(swept, centralPlane, sweptPlane);
        forward.cross(axis, down).normalize();
        for (const along of [-0.65, 0.65]) {
            for (const across of [-0.85, 0, 0.85]) {
                foot.copy(hardPoint).addScaled(forward, along * config.radius).addScaled(axis, across * config.halfWidth);
                origin.setValue(foot.x, foot.y, foot.z);
                end.setValue(foot.x + down.x * rayDistance, foot.y + down.y * rayDistance, foot.z + down.z * rayDistance);
                resetRay();
                world.rayTest(origin, end, ray);
                if (ray.hasHit()) {
                    const hitNormal = ray.get_m_hitNormalWorld();
                    const curb = isCurb(ray.get_m_collisionObject());
                    slopedContact ||= !curb && hitNormal.y() < 0.995 && canSupportTread(hitNormal);
                    if (!curb || hitNormal.y() >= 0.995) {
                        reach = Math.max(reach, planeReach(hitNormal, ray.get_m_hitPointWorld(), rayDepth, reach));
                    }
                }
            }
        }
        if (slopedContact) {
            // Finite-face boundaries can reach the tread before the axis-side support reaches a plane.
            for (const along of treadSamples) {
                const bottom = config.radius * Math.sqrt(1 - along * along);
                for (const across of [-1, -0.5, 0, 0.5, 1]) {
                    foot.copy(hardPoint).addScaled(forward, along * config.radius)
                        .addScaled(axis, across * config.halfWidth).addScaled(down, bottom);
                    origin.setValue(foot.x, foot.y, foot.z);
                    end.setValue(foot.x + down.x * sweepDistance, foot.y + down.y * sweepDistance, foot.z + down.z * sweepDistance);
                    resetRay();
                    world.rayTest(origin, end, ray);
                    if (ray.hasHit() && !isCurb(ray.get_m_collisionObject()) && canSupportTread(ray.get_m_hitNormalWorld())) {
                        reach = Math.max(reach, rayDepth - ray.get_m_closestHitFraction() * sweepDistance);
                    }
                }
            }
        }
        return Math.max(0.02, Math.min(0.11, reach));
    }

    function tick(dt, observation) {
        const transform = chassis.rigidbody.body.getCenterOfMassTransform();
        const q = transform.getRotation();
        const p = transform.getOrigin();
        bodyBasis.set(q.x(), q.y(), q.z(), q.w());
        bodyPoint.set(p.x(), p.y(), p.z());
        bodyBasis.transformVector(downLocal, down);
        const sampleSurfaces = Boolean(config.surfaceAt?.(bodyPoint.x, bodyPoint.z));
        for (let i = 0; i < wheels.length; i++) {
            const previousSurface = wheelSurfaces[i];
            if (!sampleSurfaces) wheelSurfaces[i] = null;
            probes[i] = probe(mounts[i], wheels[i].get_m_steering(), i, sampleSurfaces);
            if (previousSurface !== wheelSurfaces[i]) updateGrip(i);
            originalSpin[i] = wheels[i].get_m_rotation();
            // In Bullet's ray action this slot is the reach to subtract along the spring axis.
            // The actual swept envelope and final rolling radius stay at the nominal size.
            wheels[i].set_m_wheelsRadius(probes[i]);
        }
        try {
            vehicle.updateVehicle(dt);
            let resistanceN = 0;
            for (let i = 0; i < wheels.length; i++) {
                const wheel = wheels[i];
                if (wheel.get_m_raycastInfo().get_m_isInContact()) {
                    resistanceN += wheelSurfaces[i]?.rollingResistanceN ?? 0;
                    const ratio = probes[i] / config.radius;
                    wheel.set_m_rotation(originalSpin[i] + (wheel.get_m_rotation() - originalSpin[i]) * ratio);
                    wheel.set_m_deltaRotation(wheel.get_m_deltaRotation() * ratio);
                }
            }
            applyRollingResistance(resistanceN / wheels.length, dt);
            solveContactStops(dt);
        } finally {
            for (const wheel of wheels) wheel.set_m_wheelsRadius(config.radius);
        }
        if (observation) {
            const { substep, timeSeconds, observers } = observation;
            const sample = snapshotVehicleSubstep(pc, system, chassis, vehicle, config, { substep, timeSeconds, dt });
            for (let index = 0; index < wheels.length; index++) {
                if (bumpStops[index].impulseNs > 0) sample.wheels[index].bumpStopImpulseNs = bumpStops[index].impulseNs;
                const sideImpulseNs = curbFaces.reduce((sum, curb) => sum + curb.stops[index].impulseNs, 0);
                if (sideImpulseNs > 0) sample.wheels[index].curbSideImpulseNs = sideImpulseNs;
            }
            for (const listener of observers) listener(sample);
        }
    }

    const detach = addVehicleStep(Ammo, system, tick);
    return {
        getWheelSurface: index => wheelSurfaces[index],
        setTireGrip(grip) {
            tireGrip = grip;
            for (let i = 0; i < wheels.length; i++) updateGrip(i);
        },
        resetSurfaces() {
            for (let i = 0; i < wheels.length; i++) {
                if (!wheelSurfaces[i]) continue;
                wheelSurfaces[i] = null;
                updateGrip(i);
            }
        },
        destroy() {
            detach();
            for (const item of [origin, end, rotation, dragImpulse, stopImpulse, stopLever, inertia, half, shape, from, to, ray, sweep]) {
                Ammo.destroy(item);
            }
        }
    };
}
