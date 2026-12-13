import { readSpring, snapshotVehicleSubstep, telemetrySchema, tractionTelemetrySchema } from './physics-substep.js';
import { createTractionContact } from './traction-contact.js';
import { createStepCapture } from './audio/capture.js';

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
            for (const update of state.steps) update(dt, state.observers.size ? state : null, state.substep, state.timeSeconds);
            system._checkForCollisions(pointer, dt);
        }, 'vif'));
    }
    state.steps.add(step);
    return () => state.steps.delete(step);
}

export function observerCount(system) {
    return stepsByWorld.get(system.dynamicsWorld)?.observers.size ?? 0;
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
    const centerWitness = new pc.Vec3();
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
    const curbStops = curbFaces.flatMap(({ stops }) => stops);
    const contactStops = [...bumpStops, ...curbStops];
    const localTorque = new pc.Vec3();
    const wheelCenter = new pc.Vec3();
    const skin = 0.0008;
    let inertiaMass = 0;
    const originalSpin = new Float32Array(mounts.length);
    const probes = new Float32Array(mounts.length);
    const probeDetails = new Array(mounts.length);
    const wheelSurfaces = Array(mounts.length).fill(null);
    // Ammo recycles each query's result buffers. Copy a winning witness immediately,
    // including geometry identity when several surfaces share one X/Z coordinate.
    const patches = mounts.map(() => ({
        point: new pc.Vec3(), normal: new pc.Vec3(), source: null, entity: null, useTreadBearing: false
    }));
    const lastCentre = mounts.map(() => new pc.Vec3());
    const continuous = mounts.map(() => false);
    const tyreMotion = { previous: lastCentre, seen: continuous };
    const emptyKinematics = () => ({
        inContact: false, surfaceId: null, loadN: null, forceSource: 'springLimitedEstimateN',
        centreSpeedMps: null, longitudinalSpeedMps: null, lateralSlipMps: null, longitudinalSlipMps: null
    });
    const kinematics = mounts.map(emptyKinematics);
    const lateral = new pc.Vec3();
    const displacement = new pc.Vec3();
    let wearSampler = null;
    let audio = null;
    let traction = null;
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
        const id = surface?.gripId ?? surface?.id ?? 'hardstand';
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
        return dragImpulse;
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
            // Rally's fixed stock chassis has contact-only shell parts. Match
            // its actual rigid body rather than the enlarged compound bounds.
            if (config.rallyInertia) inertia.setValue(...config.rallyInertia);
            else body.getCollisionShape().calculateLocalInertia(mass, inertia);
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
            const patch = patches[index];
            if (patch.entity?.treadMesh) {
                // At full bump the centre ray can still see the soil. The
                // finite stone witness, measured against the actual cylinder
                // at minimum travel, defines the unilateral stop instead.
                witness.copy(patch.point);
                normal.copy(hardPoint).addScaled(down, minLength).sub(witness);
                const across = normal.dot(axis);
                if (Math.abs(across) <= config.halfWidth + skin) {
                    normal.addScaled(axis, -across);
                    const gap = normal.length() - config.radius;
                    normal.normalize();
                    if (normal.y > .2 && -normal.dot(down) > .2 && gap <= maxClosingDistance + skin) {
                        activateStop(bumpStops[index], mass, gap, dt);
                        activeCount++;
                        continue;
                    }
                }
            }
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
        solveActiveStops(body, traction ? bumpStops : contactStops);
    }

    function solveActiveStops(body, stops) {
        // Accumulated, nonnegative normal impulses let multiple wheels share the same load.
        for (let pass = 0; pass < 4; pass++) {
            for (const stop of stops) {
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

    function saveWitness(patch, query, object, source) {
        const p = query.get_m_hitPointWorld(), n = query.get_m_hitNormalWorld();
        patch.point.set(p.x(), p.y(), p.z());
        patch.normal.set(n.x(), n.y(), n.z()).normalize();
        patch.entity = Ammo.castObject(object, Ammo.btRigidBody).entity;
        patch.source = source;
    }

    function horizontalMeshPoint(query, y) {
        // Floating-point coplanarity only. Never bridge an edge by the
        // much larger contact skin or by a material/area label.
        const n = query.get_m_hitNormalWorld();
        const eps = 8 * 2 ** -23;
        return n.y() > 0 && Math.abs(n.x()) < eps && Math.abs(n.z()) < eps &&
            Math.abs(query.get_m_hitPointWorld().y()-y) < eps * Math.max(1, Math.abs(y));
    }

    function planeReach(hitNormal, hitPoint, rayDepth, patch, source, minimum = -Infinity) {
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
        // This finite-face check is at the actual extremum of the tread.
        // A ray cast beside the axle can have hit a different triangle.
        saveWitness(patch, ray, ray.get_m_collisionObject(), source);
        return reach;
    }

    // A static, level box provides an independent geometric reference. Keep the
    // whole tire inside its finite face, including when the box has a yaw angle.
    function levelFaceY(object) {
        const body = Ammo.castObject(object, Ammo.btRigidBody);
        const collision = body.entity?.collision;
        if (collision?.type !== 'box' || !body.isStaticObject()) return null;
        const transform = body.getCenterOfMassTransform();
        const q = transform.getRotation();
        if (Math.abs(q.x()) > 1e-7 || Math.abs(q.z()) > 1e-7) return null;
        const center = transform.getOrigin();
        const point = ray.get_m_hitPointWorld();
        const dx = point.x() - center.x(), dz = point.z() - center.z();
        const c = 1 - 2 * q.y() ** 2, s = 2 * q.y() * q.w();
        const margin = config.radius + config.halfWidth;
        const half = collision.halfExtents;
        if (Math.abs(c * dx - s * dz) + margin > half.x ||
            Math.abs(s * dx + c * dz) + margin > half.z) return null;
        const top = center.y() + half.y;
        return Math.abs(point.y() - top) <= skin ? top : null;
    }

    // The initial probe and Bullet's own wheel ray have different lengths.
    // On a broad box their numerical hit-depth errors need not cancel. Recast
    // with the actual wheel before applying forces and retain the best reach.
    function refineReach(wheel, reach, planeY, details) {
        const vertical = Math.min(1, Math.abs(axis.y));
        const supportY = config.radius * Math.sqrt(1 - vertical ** 2) + config.halfWidth * vertical;
        const rest = wheel.getSuspensionRestLength();
        const minimum = rest - wheel.get_m_maxSuspensionTravelCm() / 100;
        let best = reach, bestError = Infinity;
        for (let pass = 0; pass < 3; pass++) {
            wheel.set_m_wheelsRadius(reach);
            vehicle.rayCast(wheel);
            const hit = wheel.get_m_raycastInfo();
            if (!hit.get_m_isInContact() || hit.get_m_contactNormalWS().y() < 0.995 ||
                Math.abs(hit.get_m_contactPointWS().y() - planeY) > skin) break;
            const target = (hit.get_m_hardPointWS().y() - planeY - supportY) / -hit.get_m_wheelDirectionWS().y();
            if (target <= minimum || target >= rest) break;
            const residual = hit.get_m_suspensionLength() - target;
            if (Math.abs(residual) >= skin) break;
            if (details) details.residualsM.push(residual);
            if (Math.abs(residual) < bestError) {
                bestError = Math.abs(residual);
                best = reach;
            }
            if (bestError <= 1e-6) break;
            reach = Math.fround(reach + residual);
        }
        return best;
    }

    function hitDetails(hit, object) {
        const p = hit.get_m_hitPointWorld(), n = hit.get_m_hitNormalWorld();
        return { name: Ammo.castObject(object, Ammo.btRigidBody).entity?.name ?? null,
            pointM: [p.x(), p.y(), p.z()], normal: [n.x(), n.y(), n.z()] };
    }

    // An almost side-on sweep normal cannot carry the tyre. A short portion
    // of the upward face can still fall between two rays at the shoulder.
    // Clip that local geometry to the tyre width. In the rolling plane a
    // projected edge d(z) first touches the cylinder at the minimum of
    // d(z) - sqrt(r² - z²), including its endpoints. No previous-frame hit
    // or extrapolated plane supplies load past the boundary of the mesh.
    function edgeReach(entity, rayDepth, patch, reach, sideMargin) {
        const { positions, indices, near } = entity.treadMesh;
        const { radius, halfWidth } = config;
        const point = i => {
            const j = 3 * indices[i];
            return new pc.Vec3(positions[j], positions[j + 1], positions[j + 2]).sub(hardPoint);
        };
        const local = v => new pc.Vec3(axis.dot(v), down.dot(v), forward.dot(v));
        function clip(poly, sign) {
            const out = [];
            let a = poly.at(-1);
            for (const b of poly) {
                const u = sign * a.x - halfWidth - sideMargin, v = sign * b.x - halfWidth - sideMargin;
                if ((u > 0) !== (v > 0)) out.push(new pc.Vec3().lerp(a, b, u / (u - v)));
                if (v <= 0) out.push(b);
                a = b;
            }
            return out;
        }
        for (const rock of near(hardPoint.x, hardPoint.z)) {
            const span = 1.2 * rock.radius + sweepDistance + radius + halfWidth;
            if (Math.hypot(rock.x - hardPoint.x, rock.z - hardPoint.z) > span) continue;
            for (let i = rock.firstIndex; i < rock.firstIndex + rock.indexCount; i += 3) {
                const a = point(i), b = point(i + 1), c = point(i + 2);
                normal.cross(planePoint.sub2(b, a), witness.sub2(c, a)).normalize();
                if (normal.y <= .2 || -normal.dot(down) <= .2) continue;
                const face = clip(clip([local(a), local(b), local(c)], 1), -1);
                let start = face.at(-1);
                for (const end of face) {
                    const dz = end.z - start.z, dy = end.y - start.y;
                    const tangent = dz ? -Math.sign(dz) * radius * dy / Math.hypot(dy, dz) : 0;
                    const t = dz ? pc.math.clamp((tangent - start.z) / dz, 0, 1) : Number(dy < 0);
                    foot.lerp(start, end, t);
                    start = end;
                    if (Math.abs(foot.z) >= radius) continue;
                    const distance = foot.y - Math.sqrt(radius * radius - foot.z * foot.z);
                    if (distance < 0 || distance > sweepDistance || rayDepth - distance <= reach) continue;
                    reach = rayDepth - distance;
                    patch.point.copy(hardPoint).addScaled(axis, foot.x).addScaled(down, foot.y).addScaled(forward, foot.z);
                    patch.normal.copy(normal);
                    patch.entity = entity;
                    patch.source = 'offset';
                }
            }
        }
        return reach;
    }

    // The selected triangle locates the witness, but its face normal is
    // ambiguous on a mesh edge. In the rolling plane a circular tread's
    // normal is radial. At the rim the cylinder also admits an axial
    // reaction. Use the bisector of the two generators of that normal cone
    // when the mesh pushes inward. Outside the nominal width, a skin-only
    // lip needs a predominantly axial face to engage the end cap.
    function resolveTreadNormal(patch, length) {
        const radial = wheelCenter.copy(hardPoint).addScaled(down, length).sub(patch.point);
        const across = radial.dot(axis);
        radial.addScaled(axis, -across).normalize();
        const side = Math.sign(across);
        const inward = patch.normal.dot(axis) * side;
        const atRim = Math.abs(across) >= config.halfWidth - skin;
        // Ten micrometres covers a few Float32 ulps at Songxi coordinates.
        // This classifies an existing hit only. It never enlarges the mesh.
        const onTire = Math.abs(across) <= config.halfWidth + 1e-5;
        if (atRim && inward > 0 && (onTire || inward > patch.normal.dot(radial))) {
            radial.addScaled(axis, side).normalize();
        }
        if (radial.y > 0.2 && -radial.dot(down) > 0.2) patch.normal.copy(radial);
    }

    function probe(mount, angle, wheelIndex, sampleSurface, slowPatch, details) {
        const patch = patches[wheelIndex];
        patch.source = patch.entity = null;
        patch.useTreadBearing = false;
        bodyBasis.transformVector(mount, hardPoint).add(bodyPoint);
        origin.setValue(hardPoint.x, hardPoint.y, hardPoint.z);
        end.setValue(hardPoint.x + down.x * rayDistance, hardPoint.y + down.y * rayDistance, hardPoint.z + down.z * rayDistance);
        resetRay();
        world.rayTest(origin, end, ray);
        if (!ray.hasHit()) {
            if (sampleSurface) wheelSurfaces[wheelIndex] = null;
            return config.radius;
        }
        const rayDepth = ray.get_m_closestHitFraction() * rayDistance;
        const centralNormal = ray.get_m_hitNormalWorld();
        const object = ray.get_m_collisionObject();
        saveWitness(patch, ray, object, 'center');
        const centralCurb = isCurb(object);
        const primary = patch.entity;
        const y = patch.point.y;
        let flatMesh = traction && !centralCurb && !primary?.treadMesh &&
            primary?.collision?.type === 'mesh' && horizontalMeshPoint(ray,y);
        if (details) details.center = hitDetails(ray, object);
        let planeY = slowPatch && !centralCurb && centralNormal.y() >= 0.995 && -down.y > 0.2
            ? levelFaceY(object) : null;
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
        let sweptEntity;
        if (sweep.hasHit()) {
            const sweptBody = sweep.get_m_hitCollisionObject();
            sweptEntity = Ammo.castObject(sweptBody, Ammo.btRigidBody).entity;
            if (details) details.sweep = hitDetails(sweep, sweptBody);
            if (planeY !== null && Ammo.getPointer(sweptBody) !== Ammo.getPointer(object)) planeY = null;
            // At a thin overlap the sweep can return the side of a stone.
            // Even when that side is not load bearing, the outer shoulder can
            // rest on its top while the centre ray sees flat ground underneath.
            if (sweptEntity?.tags.has('tread-rock')) {
                slopedContact = true;
                planeY = null;
            }
        }
        const centralPlane = !centralCurb || centralNormal.y() >= 0.995
            ? planeReach(centralNormal, ray.get_m_hitPointWorld(), rayDepth, patch, 'center') : -Infinity;
        // A convex sweep can return a spurious tilted normal at a seam
        // between coplanar triangles. Its witness point must lie on the
        // same plane AND its independently confirmed tread extremum must
        // be supported on the same body. Keep the full sweep elsewhere.
        if (flatMesh) {
            flatMesh = Number.isFinite(centralPlane) && patch.entity === primary && horizontalMeshPoint(ray,y) &&
                sweptEntity === primary && Math.abs(sweep.get_m_hitPointWorld().y()-y) < 8*2**-23*Math.max(1,Math.abs(y));
            if (flatMesh) centerWitness.copy(patch.point);
        }
        // Touching the upright curb can stop the vehicle, but it cannot shorten the suspension ray.
        const sweptSupport = sweep.hasHit() && !isCurb(sweep.get_m_hitCollisionObject()) &&
            canSupportTread(sweep.get_m_hitNormalWorld());
        const swept = sweptSupport ? rayDepth - sweep.get_m_closestHitFraction() * sweepDistance : config.radius;
        if (sweptSupport && swept > centralPlane) {
            saveWitness(patch, sweep, sweep.get_m_hitCollisionObject(), 'sweep');
        }
        let reach = Math.max(swept, centralPlane);
        if (sweptSupport) {
            reach = Math.max(reach, planeReach(sweep.get_m_hitNormalWorld(), sweep.get_m_hitPointWorld(),
                rayDepth, patch, 'sweep', reach));
        }
        forward.cross(axis, down).normalize();
        for (const along of [-0.65, 0.65]) {
            for (const across of [-0.85, 0, 0.85]) {
                foot.copy(hardPoint).addScaled(forward, along * config.radius).addScaled(axis, across * config.halfWidth);
                origin.setValue(foot.x, foot.y, foot.z);
                end.setValue(foot.x + down.x * rayDistance, foot.y + down.y * rayDistance, foot.z + down.z * rayDistance);
                resetRay();
                world.rayTest(origin, end, ray);
                if (flatMesh && (!ray.hasHit() || Ammo.getPointer(ray.get_m_collisionObject()) !== Ammo.getPointer(object) ||
                    !horizontalMeshPoint(ray,y))) flatMesh = false;
                if (planeY !== null && (!ray.hasHit() || Ammo.getPointer(ray.get_m_collisionObject()) !== Ammo.getPointer(object))) {
                    planeY = null;
                }
                if (ray.hasHit()) {
                    const hitNormal = ray.get_m_hitNormalWorld();
                    const curb = isCurb(ray.get_m_collisionObject());
                    slopedContact ||= !curb && hitNormal.y() < 0.995 && canSupportTread(hitNormal);
                    if (!curb || hitNormal.y() >= 0.995) {
                        reach = Math.max(reach, planeReach(hitNormal, ray.get_m_hitPointWorld(), rayDepth, patch, 'offset', reach));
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
                        const sample = rayDepth - ray.get_m_closestHitFraction() * sweepDistance;
                        if (sample > reach) {
                            reach = sample;
                            saveWitness(patch, ray, ray.get_m_collisionObject(), 'offset');
                        }
                    }
                }
            }
        }
        if (flatMesh && !slopedContact && patch.entity === primary) {
            reach = centralPlane;
            patch.point.copy(centerWitness);
            patch.normal.set(0,1,0);
            patch.source = 'center';
            if (details) details.coplanarMesh = true;
        }
        let edge = sweptEntity?.treadMesh ? sweptEntity : patch.entity;
        // At the width boundary the convex query can miss a thin lip
        // altogether. Test only locally indexed finite stone faces.
        if (traction && !edge?.treadMesh) edge = config.getRockMesh?.();
        if (edge?.treadMesh) {
            reach = edgeReach(edge, rayDepth, patch, reach, sweptSupport ? 0 : skin);
        }
        const initial = Math.fround(Math.max(0.02, Math.min(0.11, reach)));
        if (traction && patch.entity?.treadMesh) {
            if (details) details.faceNormal = [patch.normal.x, patch.normal.y, patch.normal.z];
            resolveTreadNormal(patch, rayDepth - reach);
            patch.useTreadBearing = primary === patch.entity && initial > config.radius + skin;
        }
        wheelSurfaces[wheelIndex] = patch.entity?.treadSurface ??
            (sampleSurface ? config.surfaceAt(patch.point.x, patch.point.z) : null);
        if (details) {
            details.support = {
                name: patch.entity?.name ?? null, source: patch.source,
                pointM: [patch.point.x, patch.point.y, patch.point.z],
                normal: [patch.normal.x, patch.normal.y, patch.normal.z],
                surfaceId: wheelSurfaces[wheelIndex]?.id ?? 'hardstand'
            };
            details.initialReachM = initial;
            details.levelFaceY = planeY;
        }
        return planeY === null || slopedContact ? initial : refineReach(wheels[wheelIndex], initial, planeY, details);
    }

    // A stop may be solved several times. Its final accumulator already includes
    // the signed corrections. Report the application point from the actual lever.
    function pointOf(stop) {
        return { x: bodyPoint.x + stop.lever.x, y: bodyPoint.y + stop.lever.y, z: bodyPoint.z + stop.lever.z };
    }

    function impulseOf(stop) {
        return { x: stop.normal.x * stop.impulseNs, y: stop.normal.y * stop.impulseNs, z: stop.normal.z * stop.impulseNs };
    }

    function solvedCentre(hit) {
        const top = hit.get_m_hardPointWS(), dir = hit.get_m_wheelDirectionWS();
        const length = hit.get_m_suspensionLength();
        return wheelCenter.set(top.x() + dir.x() * length, top.y() + dir.y() * length, top.z() + dir.z() * length);
    }

    // Post-solve wheel centre displacement includes suspension travel and chassis
    // rotation. Project it onto the winning static patch, not the ground buried
    // below it. Bullet's raycast spin follows road speed, so no longitudinal
    // slip or solved tire impulse can be recovered from that animation channel.
    function measureWheel(index, dt, sample = kinematics[index], history = tyreMotion, cached = null) {
        const { seen, previous } = history;
        const info = wheels[index], hit = info.get_m_raycastInfo();
        const patch = patches[index];
        sample.inContact = hit.get_m_isInContact();
        sample.surfaceId = sample.inContact ? wheelSurfaces[index]?.id ?? 'hardstand' : null;
        sample.loadN = cached ? cached.loadN : readSpring(info, sample.inContact).springLimitedEstimateN;
        sample.centreSpeedMps = sample.longitudinalSpeedMps = sample.lateralSlipMps = null;
        if (!sample.inContact || !patch.source) {
            seen[index] = false;
            return;
        }
        // A pre-existing subscriber may have measured this step already. Its
        // values can be reused, but its history must not bridge an audio gap.
        const centre = cached ? lastCentre[index] : solvedCentre(hit);
        if (seen[index] && cached?.centreSpeedMps != null) {
            sample.longitudinalSpeedMps = cached.longitudinalSpeedMps;
            sample.lateralSlipMps = cached.lateralSlipMps;
            sample.centreSpeedMps = cached.centreSpeedMps;
        } else if (seen[index]) {
            displacement.copy(centre).sub(previous[index]);
            steeringBasis.setFromAxisAngle(pc.Vec3.UP, info.get_m_steering() * 180 / Math.PI);
            basis.mul2(bodyBasis, steeringBasis).transformVector(pc.Vec3.RIGHT, lateral);
            lateral.addScaled(patch.normal, -lateral.dot(patch.normal));
            if (lateral.lengthSq() > 1e-8) {
                lateral.normalize();
                forward.cross(lateral, patch.normal);
                sample.longitudinalSpeedMps = displacement.dot(forward) / dt;
                sample.lateralSlipMps = displacement.dot(lateral) / dt;
                sample.centreSpeedMps = Math.hypot(sample.longitudinalSpeedMps, sample.lateralSlipMps);
            }
        }
        previous[index].copy(centre);
        seen[index] = true;
    }

    // The sink borrows a numeric snapshot. Keep history separate from wear,
    // even when QA or tyre recording starts or stops in the middle of a run.
    function captureAudio(target, step, simS, dt, measured) {
        const { capture, sample, previous, seen } = target;
        const frame = capture.begin(traction ? 'C' : 'A', step, simS, dt);
        if (frame.epoch !== target.epoch) seen.fill(false);
        target.epoch = frame.epoch;
        const control = config.getAudioControl?.();
        frame.commandTick = config.getCommandTick?.() ?? null;
        frame.physicsApplyTick = frame.commandTick === null ? null : frame.commandTick + 1;
        frame.throttle = control?.throttle ?? 0;
        frame.esc = control?.escState ?? 'neutral';
        frame.steerRad = wheels[0].get_m_steering();
        frame.driveRequestN = wheels[2].get_m_engineForce();
        frame.brakeRequestNs = wheels[0].get_m_brake();
        frame.bodyM[0] = bodyPoint.x;
        frame.bodyM[1] = bodyPoint.y;
        frame.bodyM[2] = bodyPoint.z;
        const v = chassis.rigidbody.body.getLinearVelocity();
        bodyBasis.transformVector(pc.Vec3.FORWARD, forward); // PlayCanvas forward is -Z, vehicle forward is +Z.
        frame.forwardMps = -(v.x() * forward.x + v.y() * forward.y + v.z() * forward.z);
        for (let i = 0; i < wheels.length; i++) {
            const ray = wheels[i].get_m_raycastInfo();
            if (!traction) measureWheel(i, dt, sample, target, measured ? kinematics[i] : null);
            const centre = !traction && seen[i] ? previous[i] : solvedCentre(ray);
            const grounded = ray.get_m_isInContact();
            const patch = grounded && patches[i].source ? patches[i] : null;
            const solved = traction ? traction.read(i) : sample;
            capture.wheel(i, centre.x, centre.y, centre.z, solved, grounded,
                wheelSurfaces[i]?.id ?? 'hardstand', patch?.point.x, patch?.point.y, patch?.point.z,
                traction ? solved.contactBodyId : patch?.entity?.name ?? null);
            const bump = bumpStops[i];
            if (bump.impulseNs > 0) capture.bump(i, bump.impulseNs, bump.lever.x, bump.lever.y, bump.lever.z);
            for (const curb of curbFaces) {
                const stop = curb.stops[i];
                if (stop.impulseNs > 0) capture.curb(i, curb.barrier.name, stop.impulseNs,
                    stop.lever.x, stop.lever.y, stop.lever.z);
            }
        }
        capture.publish();
    }

    function recordWheel(wheel, index) {
        const surface = wheel.inContact ? wheelSurfaces[index] : null;
        const patch = wheel.inContact && patches[index].source ? patches[index] : null;
        Object.assign(wheel, kinematics[index]);
        wheel.supportPoint = patch ? { x: patch.point.x, y: patch.point.y, z: patch.point.z } : null;
        wheel.supportNormal = patch ? { x: patch.normal.x, y: patch.normal.y, z: patch.normal.z } : null;
        wheel.tireFrictionSlip = wheel.inContact ? wheels[index].get_m_frictionSlip() : null;
        wheel.effectiveReachM = probes[index];
        wheel.supportProbe = probeDetails[index];
        wheel.rollingResistanceShareN = (surface?.rollingResistanceN ?? 0) / wheels.length;
        const bump = bumpStops[index];
        wheel.bumpStopImpulseWorldNs = impulseOf(bump);
        wheel.bumpStopPointWorldM = bump.impulseNs > 0 ? pointOf(bump) : null;
        if (bump.impulseNs > 0) wheel.bumpStopImpulseNs = bump.impulseNs;
        wheel.curbContacts = [];
        const total = { x: 0, y: 0, z: 0 };
        let sideImpulseNs = 0;
        for (const curb of curbFaces) {
            const stop = curb.stops[index];
            if (stop.impulseNs <= 0) continue;
            const impulseWorldNs = impulseOf(stop);
            total.x += impulseWorldNs.x;
            total.y += impulseWorldNs.y;
            total.z += impulseWorldNs.z;
            sideImpulseNs += stop.impulseNs;
            wheel.curbContacts.push({ pointWorldM: pointOf(stop), impulseWorldNs, impulseNs: stop.impulseNs });
        }
        wheel.curbImpulseWorldNs = total;
        if (sideImpulseNs > 0) wheel.curbSideImpulseNs = sideImpulseNs;
    }

    function tick(dt, observation, step, simS) {
        const transform = chassis.rigidbody.body.getCenterOfMassTransform();
        const q = transform.getRotation();
        const p = transform.getOrigin();
        bodyBasis.set(q.x(), q.y(), q.z(), q.w());
        bodyPoint.set(p.x(), p.y(), p.z());
        bodyBasis.transformVector(downLocal, down);
        // Contact patches can straddle surfaces even while the chassis center is on hardstand.
        const sampleSurfaces = typeof config.surfaceAt === 'function';
        // Use the precision path only while planar travel fits inside the
        // existing contact skin. Rolling contacts keep the swept solver.
        const velocity = chassis.rigidbody.body.getLinearVelocity();
        const slowPatch = Math.hypot(velocity.x(), velocity.z()) * dt <= skin;
        let resistanceN = 0;
        let drag;
        try {
            for (let i = 0; i < wheels.length; i++) {
                const previousSurface = wheelSurfaces[i];
                probeDetails[i] = observation ? { center: null, sweep: null, residualsM: [] } : null;
                probes[i] = probe(mounts[i], wheels[i].get_m_steering(), i, sampleSurfaces, slowPatch, probeDetails[i]);
                if (previousSurface !== wheelSurfaces[i]) updateGrip(i);
                originalSpin[i] = wheels[i].get_m_rotation();
                // This is the reach along the spring axis. Restore the nominal radius even on a failed query.
                wheels[i].set_m_wheelsRadius(probes[i]);
            }
            if (traction) traction.suspension(dt, bodyBasis, bodyPoint);
            else vehicle.updateVehicle(dt);
            for (let i = 0; i < wheels.length; i++) {
                const wheel = wheels[i];
                if (wheel.get_m_raycastInfo().get_m_isInContact()) {
                    resistanceN += wheelSurfaces[i]?.rollingResistanceN ?? 0;
                    if (traction) continue;
                    const ratio = probes[i] / config.radius;
                    wheel.set_m_rotation(originalSpin[i] + (wheel.get_m_rotation() - originalSpin[i]) * ratio);
                    wheel.set_m_deltaRotation(wheel.get_m_deltaRotation() * ratio);
                }
            }
            drag = applyRollingResistance(resistanceN / wheels.length, dt);
            solveContactStops(dt);
            traction?.traction(dt, bodyBasis, inertia);
            // Resolve a curb's separating velocity last on the experiment.
            // Otherwise static tire grip can cancel penetration recovery
            // every substep and create loss on a motionless car.
            if (traction && curbStops.some(stop => stop.active)) {
                solveActiveStops(chassis.rigidbody.body, curbStops);
            }
        } finally {
            for (const wheel of wheels) wheel.set_m_wheelsRadius(config.radius);
        }
        // Lightweight readout for tyre history. Full snapshots and contact
        // manifolds are still collected only for observers.
        const measured = observation || wearSampler || config.captureTelemetry;
        if (measured) {
            for (let i = 0; i < wheels.length; i++) {
                measureWheel(i, dt);
                if (traction) Object.assign(kinematics[i], traction.read(i));
                else wearSampler?.(i, kinematics[i], dt);
            }
        }
        if (audio) {
            try {
                captureAudio(audio, step, simS, dt, measured);
            } catch (error) {
                audio = null;
                console.warn('Detached failed audio step sink', error);
            }
        }
        if (observation) {
            const { substep, timeSeconds, observers } = observation;
            const commandTick = config.getCommandTick?.() ?? null;
            const schema = traction ? tractionTelemetrySchema : telemetrySchema;
            const sample = snapshotVehicleSubstep(pc, system, chassis, vehicle, config, {
                schemaVersion: schema.version, phase: schema.phase, ...traction?.diagnostics(),
                substep, timeSeconds, dt, commandTick, physicsApplyTick: commandTick === null ? null : commandTick + 1
            });
            sample.rollingResistance = {
                requestN: resistanceN / wheels.length,
                pointWorldM: { x: bodyPoint.x, y: bodyPoint.y, z: bodyPoint.z },
                impulseWorldNs: drag ? { x: drag.x(), y: drag.y(), z: drag.z() } : { x: 0, y: 0, z: 0 }
            };
            sample.wheels.forEach(recordWheel);
            for (const listener of observers) listener(sample);
        }
    }

    const detach = addVehicleStep(Ammo, system, tick);
    return {
        setTraction(enabled) {
            audio?.seen.fill(false);
            if (enabled && !traction) {
                traction = createTractionContact(pc, Ammo, chassis, vehicle, wheels, patches, config.radius);
            } else if (!enabled && traction) {
                traction.destroy();
                traction = null;
                for (let i=0; i<kinematics.length; i++) kinematics[i] = emptyKinematics();
                continuous.fill(false);
            }
        },
        setTractionInput: input => traction?.command(input),
        tractionState: () => traction?.snapshot() ?? { active:false },
        getWheelSurface: index => wheelSurfaces[index],
        getWheelPatch: index => patches[index].source ? patches[index] : null,
        getKinematics: index => kinematics[index],
        setAudioSink(sink) {
            audio = sink == null ? null : {
                capture: createStepCapture(sink, config.radius, curbFaces.length),
                sample: emptyKinematics(), previous: mounts.map(() => new pc.Vec3()),
                seen: mounts.map(() => false), epoch: null
            };
        },
        setWearSampler(listener) {
            if (listener != null && typeof listener !== 'function') throw new TypeError('Expected a wheel sampling callback');
            continuous.fill(false);
            wearSampler = listener ?? null;
        },
        setTireGrip(grip) {
            tireGrip = grip;
            for (let i = 0; i < wheels.length; i++) updateGrip(i);
        },
        resetSurfaces() {
            audio?.seen.fill(false);
            traction?.reset();
            continuous.fill(false);
            for (let i = 0; i < wheels.length; i++) {
                if (traction) kinematics[i] = emptyKinematics();
                patches[i].source = patches[i].entity = null;
                if (!wheelSurfaces[i]) continue;
                wheelSurfaces[i] = null;
                updateGrip(i);
            }
        },
        destroy() {
            audio = null;
            detach();
            traction?.destroy();
            for (const item of [origin, end, rotation, dragImpulse, stopImpulse, stopLever, inertia, half, shape, from, to, ray, sweep]) {
                Ammo.destroy(item);
            }
        }
    };
}
