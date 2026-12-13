/**
 * RC-sized port of the PlayCanvas Vehicle Physics engine example's vehicle.js.
 * Upstream: PlayCanvas Ltd., MIT, engine v1.34.0.
 * See vendor/THIRD_PARTY.md for the original source and the art.
 */

import { readSpring } from './physics-substep.js';
import { installTreadContact } from './wheel-ground.js';
import { createRunningGear } from './running-gear.js';
import { createContactShadows } from './contact-shadow.js';
import { DEFAULT_SETUP, GARAGE_OPTIONS, normalizeSetup } from './garage-options.js';
import { createVehicleGarageArt } from './vehicle-garage-art.js';
import { createTireArt } from './tire-art.js';
import { songxi01 } from './rally/car.js';
import { createRallyShell } from './rally/car-art.js';
import { addRallyContacts, preserveRallyInertia } from './rally/shell-collision.js';

export const carSpec = Object.freeze({
    length: 0.49,
    width: 0.34,
    wheelRadius: 0.058,
    wheelHalfTrack: 0.135,
    halfWheelbase: 0.145,
    shellScale: 0.569
});

const tuning = Object.freeze({
    mass: 2.2,
    wheelMountHeight: 0.04,
    suspensionRest: 0.057,
    suspensionTravelCm: 4,
    suspensionStiffness: 196.2,
    suspensionCompression: 7.3,
    suspensionRebound: 5.4,
    tireHalfWidth: 0.0195,
    hardstandFrictionSlip: 1.55,
    maxSteer: 0.40,
    steerRate: 3.1,
    forwardSpeed: 2.55,
    reverseSpeed: 0.95,
    motorForce: 4.9,
    reverseForce: 2.4,
    serviceBrake: 0.045
});
const coastBrake = 0.0012;

const assetUrl = (file) => new URL(`../vendor/${file}`, import.meta.url).href;
const pickupUrl = new URL('../assets/vehicles/quaternius-pickup-b.glb', import.meta.url).href;
const degrees = 180 / Math.PI;

export function loadPhysics(pc) {
    return new Promise((resolve, reject) => {
        pc.WasmModule.setConfig('Ammo', {
            glueUrl: assetUrl('ammo.wasm.js'),
            wasmUrl: assetUrl('ammo.wasm.wasm'),
            errorHandler: (error) => reject(new Error(error))
        });
        pc.WasmModule.getInstance('Ammo', (ammo) => {
            globalThis.Ammo = ammo;
            resolve(ammo);
        });
    });
}

function installArt(app, chassis, wheelEntities, model) {
    const legacy = model === 'kenney';
    const wheelNames = legacy ? ['wheel-fl', 'wheel-fr', 'wheel-bl', 'wheel-br'] :
        ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'];
    return new Promise((resolve, reject) => {
        const url = legacy ? assetUrl('kenney-vehicle-truck-rc.glb') : pickupUrl;
        app.assets.loadFromUrl(url, 'container', (error, asset) => {
            if (error) {
                reject(new Error(error));
                return;
            }

            const bodyArt = asset.resource.instantiateRenderEntity();
            const wheels = wheelNames.map(name => bodyArt.findByName(name));
            if (wheels.some(wheel => !wheel) || (!legacy && !bodyArt.findByName('Body'))) {
                bodyArt.destroy();
                reject(new Error(`Incomplete ${model} pickup model`));
                return;
            }

            bodyArt.name = legacy ? 'Kenney pickup shell' : 'Quaternius pickup shell';
            chassis.addChild(bodyArt);
            if (legacy) {
                // Kenney's front is local -Z; Bullet and the adapted pickup use +Z.
                bodyArt.setLocalEulerAngles(0, 180, 0);
                bodyArt.setLocalScale(carSpec.shellScale, 0.39, carSpec.shellScale);
                bodyArt.setLocalPosition(0, -0.054, 0);
            }

            wheels.forEach((wheelArt, index) => {
                wheelEntities[index].addChild(wheelArt);
                wheelArt.setLocalPosition(0, 0, 0);
                if (legacy) {
                    wheelArt.setLocalRotation(0, 1, 0, 0);
                    wheelArt.setLocalScale(0.55, carSpec.wheelRadius / 0.125, carSpec.wheelRadius / 0.125);
                }
            });
            resolve({ bodyArt, installedWheels: wheels });
        });
    });
}

export function createVehicle(pc, app, { x, z, yaw = 0, y: spawnHeight = 0.082 }, {
    model = 'quaternius', captureTelemetry = false, reverseMode = 'classic', surfaceAt, inputAdapter, curbs = [],
    traction = false, getRockMesh, canUseKeyboardKey = () => true, rallySpeed
} = {}) {
    const rally = rallySpeed === undefined ? null : songxi01(rallySpeed);
    if (rally) {
        model = rally.id;
        traction = false;
        reverseMode = 'classic';
    }
    const forwardSpeed = rally?.forwardSpeed ?? tuning.forwardSpeed;
    const legacy = model === 'kenney';
    const ammo = globalThis.Ammo;
    const rigidbodies = app.systems.rigidbody;
    const world = rigidbodies.dynamicsWorld;
    if (!world || !app.keyboard) {
        throw new Error('The vehicle requires a running Ammo world and a PlayCanvas Keyboard.');
    }
    rigidbodies.fixedTimeStep = 1 / 120;

    const chassis = new pc.Entity(rally?.name ?? 'RC Pickup');
    const collider = new pc.Entity('Chassis collision');
    chassis.setPosition(x, spawnHeight, z);
    chassis.setEulerAngles(0, yaw, 0);
    chassis.addComponent('collision', { type: 'compound' });
    collider.setLocalPosition(0, 0.031, 0);
    collider.addComponent('collision', { type: 'box', halfExtents: [0.125, 0.034, 0.216] });
    chassis.addChild(collider);
    if (rally) addRallyContacts(pc, chassis);
    chassis.addComponent('rigidbody', {
        type: 'dynamic',
        mass: tuning.mass,
        friction: 0.5,
        restitution: 0.12,
        linearDamping: 0.075,
        angularDamping: 0.16
    });
    app.root.addChild(chassis);
    const rallyInertia = rally ? preserveRallyInertia(ammo, chassis, collider) : null;

    const vehicleTuning = new ammo.btVehicleTuning();
    const raycaster = new ammo.btDefaultVehicleRaycaster(world);
    const vehicle = new ammo.btRaycastVehicle(vehicleTuning, chassis.rigidbody.body, raycaster);
    vehicle.setCoordinateSystem(0, 1, 2);
    chassis.rigidbody.body.setActivationState(4);

    const axle = new ammo.btVector3(-1, 0, 0);
    const direction = new ammo.btVector3(0, -1, 0);
    const mount = new ammo.btVector3(0, 0, 0);
    const wheelNames = ['Front Left', 'Front Right', 'Rear Left', 'Rear Right'];
    const mounts = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([side, axle]) => [
        side * carSpec.wheelHalfTrack, tuning.wheelMountHeight, axle * carSpec.halfWheelbase
    ]);
    const wheelEntities = mounts.map((position, index) => {
        mount.setValue(...position);
        const wheel = vehicle.addWheel(mount, direction, axle, tuning.suspensionRest,
            carSpec.wheelRadius, vehicleTuning, index < 2);
        wheel.set_m_suspensionStiffness(legacy ? 64 : tuning.suspensionStiffness);
        wheel.set_m_wheelsDampingCompression(tuning.suspensionCompression);
        wheel.set_m_wheelsDampingRelaxation(tuning.suspensionRebound);
        wheel.set_m_frictionSlip(tuning.hardstandFrictionSlip);
        wheel.set_m_rollInfluence(0.35);
        wheel.set_m_maxSuspensionTravelCm(tuning.suspensionTravelCm);
        wheel.set_m_maxSuspensionForce(25);

        const wheelEntity = new pc.Entity(wheelNames[index]);
        chassis.addChild(wheelEntity);
        return wheelEntity;
    });
    ammo.destroy(axle);
    ammo.destroy(direction);
    ammo.destroy(mount);
    let controlStep = 0;
    let treadContact;
    if (legacy) {
        world.addAction(vehicle);
    } else {
        treadContact = installTreadContact(pc, rigidbodies, chassis, vehicle, {
            rallyInertia,
            mounts, radius: carSpec.wheelRadius, rest: tuning.suspensionRest, halfWidth: tuning.tireHalfWidth,
            hardstandFrictionSlip: tuning.hardstandFrictionSlip, surfaceAt, curbs, captureTelemetry, getRockMesh,
            getCommandTick: () => control ? controlStep : null,
            getAudioControl: () => control
        });
        if (traction) treadContact.setTraction(true);
    }

    const zero = new pc.Vec3();
    const contactPoint = new pc.Vec3();
    const contactNormal = new pc.Vec3();
    const contactShadows = createContactShadows(pc, app, wheelEntities.length, {
        radius: carSpec.wheelRadius, halfWidth: tuning.tireHalfWidth
    });
    const forward = new pc.Vec3();
    const localForward = new pc.Vec3(0, 0, 1);
    const keyboard = app.keyboard;
    let steering = 0;
    let reverseInhibited = false;
    let control = null;
    let replayInput = null;
    let telemetry = null;
    let runningGear = null;
    let setup = DEFAULT_SETUP;
    let gearing = GARAGE_OPTIONS.gearing.stock;
    let garageArt;
    let rallyArt;
    let tireArt;
    let garageInspection = false;
    let batteryBayOpen = false;

    function updateGarageArt() {
        garageArt?.update(setup, garageInspection, batteryBayOpen);
        tireArt?.update(setup.tires);
        runningGear?.setKit(setup.suspension);
    }

    function setGarageInspection(active) {
        garageInspection = Boolean(active);
        if (!garageInspection) batteryBayOpen = false;
        updateGarageArt();
    }

    function setBatteryBayOpen(open) {
        batteryBayOpen = Boolean(open);
        updateGarageArt();
    }

    function projectDeckShadows(height) {
        wheelEntities.forEach((wheel, index) => {
            const point = wheel.getPosition();
            contactShadows.update(index, wheel, contactPoint.set(point.x, height, point.z), pc.Vec3.UP);
        });
    }

    const treadCenter = new pc.Vec3();
    const treadAxle = new pc.Vec3();
    function lowestTreadY(position, rotation) {
        let lowest = Infinity;
        for (const wheel of wheelEntities) {
            rotation.transformVector(wheel.getLocalPosition(), treadCenter);
            wheel.getLocalRotation().transformVector(pc.Vec3.RIGHT, treadAxle);
            rotation.transformVector(treadAxle, treadAxle);
            const tilt = Math.min(1, Math.abs(treadAxle.y));
            const reach = carSpec.wheelRadius * Math.sqrt(1 - tilt * tilt) + tuning.tireHalfWidth * tilt;
            lowest = Math.min(lowest, position.y + treadCenter.y - reach);
        }
        return lowest;
    }

    function setSetup(input) {
        if (rally) return DEFAULT_SETUP;
        setup = normalizeSetup(input);
        const suspension = GARAGE_OPTIONS.suspension[setup.suspension];
        const tire = GARAGE_OPTIONS.tires[setup.tires];
        const battery = GARAGE_OPTIONS.battery[setup.battery];
        const mass = tuning.mass + (battery.massKg - GARAGE_OPTIONS.battery.stock.massKg);
        if (chassis.rigidbody.mass !== mass) {
            chassis.rigidbody.mass = mass;
            chassis.rigidbody.body.setActivationState(4);
        }
        gearing = GARAGE_OPTIONS.gearing[setup.gearing];
        treadContact?.setTireGrip(tire.grip);
        for (let index = 0; index < wheelEntities.length; index++) {
            const wheel = vehicle.getWheelInfo(index);
            if (legacy) wheel.set_m_frictionSlip(tuning.hardstandFrictionSlip * (tire.grip.hardstand ?? 1));
            wheel.set_m_suspensionStiffness((legacy ? 64 : tuning.suspensionStiffness) * suspension.stiffnessScale);
            wheel.set_m_wheelsDampingCompression(tuning.suspensionCompression * suspension.compressionScale);
            wheel.set_m_wheelsDampingRelaxation(tuning.suspensionRebound * suspension.reboundScale);
        }
        updateGarageArt();
        return setup;
    }

    function signedSpeed() {
        chassis.getRotation().transformVector(localForward, forward);
        return chassis.rigidbody.linearVelocity.dot(forward);
    }

    function keyboardInput() {
        const pressed = (key, code) => keyboard.isPressed(key) && canUseKeyboardKey(code);
        const left = pressed(pc.KEY_A, 'KeyA') || pressed(pc.KEY_LEFT, 'ArrowLeft');
        const right = pressed(pc.KEY_D, 'KeyD') || pressed(pc.KEY_RIGHT, 'ArrowRight');
        const accelerate = pressed(pc.KEY_W, 'KeyW') || pressed(pc.KEY_UP, 'ArrowUp');
        const reverse = pressed(pc.KEY_S, 'KeyS') || pressed(pc.KEY_DOWN, 'ArrowDown');
        const forwardThrottle = keyboard.isPressed(pc.KEY_SHIFT) ? 0.5 : 1;
        return {
            throttle: accelerate === reverse ? 0 : accelerate ? forwardThrottle : -1,
            steering: Number(left) - Number(right),
            brake: pressed(pc.KEY_SPACE, 'Space') || (accelerate && reverse)
        };
    }

    // Inputs to the next vehicle update. Bullet can deliver less traction than requested.
    function writeDrive(driveRequestN, brakeRequestNs, maxSpeedMps = 0) {
        // In the split path these registers remain requests only. The adapter
        // applies one motor/brake torque per wheel at the physical substep.
        if (traction) treadContact.setTractionInput({ driveN: driveRequestN, brakeNs: brakeRequestNs,
            maxSpeedMps, throttle: control?.throttle ?? 0 });
        for (let index = 0; index < wheelEntities.length; index++) {
            vehicle.applyEngineForce(index >= 2 ? driveRequestN : 0, index);
            vehicle.setBrake(brakeRequestNs, index);
        }
    }

    function recenterInput() {
        replayInput = null;
        reverseInhibited = false;
        control = null;
        writeDrive(0, coastBrake);
    }

    function setReplayInput(input) {
        if (input === null) {
            replayInput = null;
            return;
        }
        const { throttle = 0, steering = 0, brake = false } = input;
        if (!Number.isFinite(throttle) || !Number.isFinite(steering) || typeof brake !== 'boolean') {
            throw new TypeError('Expected finite throttle and steering values and a boolean brake');
        }
        replayInput = { throttle: pc.math.clamp(throttle, -1, 1), steering: pc.math.clamp(steering, -1, 1), brake };
    }

    function readPlayerInput() {
        const keyboardControl = keyboardInput();
        return inputAdapter?.(keyboardControl) ?? keyboardControl;
    }

    function applyControl(dt) {
        if (dt <= 0) return;
        controlStep++;
        const { throttle, steering: steeringInput, brake: handbrake } = replayInput ?? readPlayerInput();
        const accelerate = throttle > 0;
        const reverse = throttle < 0;
        const target = steeringInput * tuning.maxSteer;
        const maxChange = tuning.steerRate * dt;
        steering += pc.math.clamp(target - steering, -maxChange, maxChange);
        vehicle.setSteeringValue(steering, 0);
        vehicle.setSteeringValue(steering, 1);

        const speed = signedSpeed();
        if (reverseMode === 'experiment') {
            // An uninterrupted reverse request becomes service braking while moving forward.
            if (reverse && speed > 0.08) reverseInhibited = true;
            // Re-arm only when the drive input has actually been neutral for a control tick.
            if (!accelerate && !reverse && !handbrake) reverseInhibited = false;
        }
        let force = 0;
        let maxSpeedMps = 0;
        let brake = coastBrake;
        let escState = 'neutral';
        if (handbrake || (reverse && (reverseInhibited || speed > 0.12)) || (accelerate && speed < -0.12)) {
            const brakeLevel = reverse && !handbrake ? -throttle : 1;
            // A partial reverse request blends from coasting to the full service-brake impulse.
            brake = (1 - brakeLevel) * brake + brakeLevel * tuning.serviceBrake;
            escState = reverseInhibited && !accelerate && !handbrake && speed <= 0.08 ? 'await-neutral' : 'braking';
        } else if (accelerate) {
            const noLoadSpeed = forwardSpeed * gearing.speedScale * throttle;
            // Partial input lowers the zero-traction speed and caps available force.
            // At full input this is the original force curve.
            maxSpeedMps = noLoadSpeed;
            force = tuning.motorForce * gearing.forceScale *
                (traction ? throttle : pc.math.clamp((noLoadSpeed - speed) * 1.9, 0, throttle));
            escState = 'forward';
        } else if (reverse) {
            maxSpeedMps = tuning.reverseSpeed * gearing.speedScale;
            force = throttle * (tuning.reverseForce * gearing.forceScale) *
                (traction ? 1 : pc.math.clamp((maxSpeedMps + speed) * 2.4, 0, 1));
            escState = 'reverse';
        }
        control = { throttle, steering: steeringInput, requestedSteeringRad: target, brake: handbrake,
            driveRequestN: force, brakeRequestNs: brake, brakeImpulse: brake, engineForceN: force, escState };
        writeDrive(force, brake, maxSpeedMps);
    }

    function syncWheels(dt = 0) {
        // Bullet clears m_isInContact in updateWheelTransform, so sample the last physics step first.
        const samples = captureTelemetry && dt > 0 ? [] : null;
        if (!legacy) {
            // Match the body and four visual wheels to the pose used by the same contact step.
            const transform = chassis.rigidbody.body.getCenterOfMassTransform();
            const point = transform.getOrigin();
            const rotation = transform.getRotation();
            chassis.setPosition(point.x(), point.y(), point.z());
            chassis.setRotation(rotation.x(), rotation.y(), rotation.z(), rotation.w());
        }
        wheelEntities.forEach((wheel, index) => {
            let sample;
            const info = vehicle.getWheelInfo(index);
            const raycast = info.get_m_raycastInfo();
            const inContact = dt > 0 && raycast.get_m_isInContact();
            const patch = inContact ? treadContact?.getWheelPatch(index) : null;
            if (inContact) {
                const point = raycast.get_m_contactPointWS();
                const normal = raycast.get_m_contactNormalWS();
                contactPoint.set(point.x(), point.y(), point.z());
                contactNormal.set(normal.x(), normal.y(), normal.z());
            }
            if (samples) {
                const hardPoint = raycast.get_m_hardPointWS();
                const down = raycast.get_m_wheelDirectionWS();
                const suspensionLength = raycast.get_m_suspensionLength();
                sample = {
                    name: wheelNames[index], inContact,
                    suspensionLength,
                    suspensionLimit: tuning.suspensionRest - tuning.suspensionTravelCm / 100,
                    ...readSpring(info, inContact),
                    contactPoint: inContact ? { x: contactPoint.x, y: contactPoint.y, z: contactPoint.z } : null,
                    contactNormal: inContact ? { x: contactNormal.x, y: contactNormal.y, z: contactNormal.z } : null,
                    supportPoint: patch ? { x: patch.point.x, y: patch.point.y, z: patch.point.z } : null,
                    supportNormal: patch ? { x: patch.normal.x, y: patch.normal.y, z: patch.normal.z } : null,
                    ...treadContact?.getKinematics(index),
                    physicalPosition: { x: hardPoint.x() + down.x() * suspensionLength,
                        y: hardPoint.y() + down.y() * suspensionLength, z: hardPoint.z() + down.z() * suspensionLength }
                };
                const surface = inContact ? treadContact?.getWheelSurface(index) : null;
                if (surface) {
                    sample.surface = surface.id;
                    sample.tireFrictionSlip = info.get_m_frictionSlip();
                    if (surface.rollingResistanceN) sample.rollingResistanceShareN = surface.rollingResistanceN / wheelEntities.length;
                }
            }

            vehicle.updateWheelTransform(index, legacy);
            const transform = vehicle.getWheelTransformWS(index);
            const p = transform.getOrigin();
            const q = transform.getRotation();
            wheel.setPosition(p.x(), p.y(), p.z());
            wheel.setRotation(q.x(), q.y(), q.z(), q.w());
            contactShadows.update(index, wheel, patch?.point ?? (inContact ? contactPoint : null),
                patch?.normal ?? contactNormal, patch?.entity?.tags.has('tread-rock'));
            if (samples) samples.push({ ...sample,
                position: { x: p.x(), y: p.y(), z: p.z() },
                quaternion: { x: q.x(), y: q.y(), z: q.z(), w: q.w() }
            });
        });
        runningGear?.update(steering);
        if (samples) {
            const { x, y, z } = chassis.getPosition();
            const rotation = chassis.getRotation();
            const euler = chassis.getEulerAngles();
            const left = rotation.transformVector(pc.Vec3.RIGHT);
            const up = rotation.transformVector(pc.Vec3.UP);
            const ahead = rotation.transformVector(localForward);
            telemetry = {
                // Contact is from the last solved step. Control has already been latched for the next one.
                phase: 'frame-after-command', commandTick: controlStep, physicsApplyTick: controlStep + 1,
                body: {
                    position: { x, y, z },
                    rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
                    eulerDegrees: { x: euler.x, y: euler.y, z: euler.z },
                    pitchDegrees: Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)) * degrees,
                    rollDegrees: Math.atan2(left.y, up.y) * degrees,
                    headingDegrees: Math.atan2(ahead.x, ahead.z) * degrees
                },
                wheels: samples,
                setup,
                massKg: chassis.rigidbody.mass,
                control
            };
        }
    }

    function reset({ x: spawnX = x, y: spawnY = spawnHeight, z: spawnZ = z, yaw: spawnYaw = yaw } = {}) {
        chassis.rigidbody.teleport(spawnX, spawnY, spawnZ, 0, spawnYaw, 0);
        chassis.rigidbody.linearVelocity = zero;
        chassis.rigidbody.angularVelocity = zero;
        chassis.rigidbody.body.clearForces();
        steering = 0;
        reverseInhibited = false;
        control = null;
        telemetry = null;
        vehicle.setSteeringValue(0, 0);
        vehicle.setSteeringValue(0, 1);
        treadContact?.resetSurfaces();
        wheelEntities.forEach((wheel, index) => {
            vehicle.applyEngineForce(0, index);
            vehicle.setBrake(0, index);
            vehicle.getWheelInfo(index).set_m_rotation(0);
            vehicle.getWheelInfo(index).set_m_deltaRotation(0);
        });
        vehicle.resetSuspension();
        syncWheels();
    }

    function getState() {
        const position = chassis.getPosition();
        const speed = signedSpeed();
        const velocity = chassis.rigidbody.linearVelocity;
        return {
            model,
            ...(rally && { rally }),
            reverseMode,
            setup,
            massKg: chassis.rigidbody.mass,
            batteryMassKg: GARAGE_OPTIONS.battery[setup.battery].massKg,
            batteryBayOpen,
            control,
            x: position.x,
            y: position.y,
            z: position.z,
            heading: Math.atan2(forward.x, forward.z) * 180 / Math.PI,
            speed,
            planarSpeed: Math.hypot(velocity.x, velocity.z),
            yawRate: chassis.rigidbody.angularVelocity.y,
            steering,
            nose: {
                x: position.x + forward.x * carSpec.length / 2,
                y: position.y + 0.015,
                z: position.z + forward.z * carSpec.length / 2
            },
            frontWheels: wheelEntities.slice(0, 2).map((wheel) => {
                const point = wheel.getPosition();
                return { x: point.x, y: point.y, z: point.z };
            })
        };
    }

    function destroy() {
        app.off('update', applyControl);
        app.off('update', syncWheels);
        if (legacy) world.removeAction(vehicle);
        else treadContact.destroy();
        runningGear?.destroy();
        garageArt?.destroy();
        rallyArt?.destroy();
        tireArt?.destroy();
        contactShadows.destroy();
        ammo.destroy(vehicle);
        ammo.destroy(raycaster);
        ammo.destroy(vehicleTuning);
        chassis.destroy();
    }

    app.on('update', applyControl);
    app.on('update', syncWheels);
    syncWheels();
    const ready = installArt(app, chassis, wheelEntities, model).then(({ bodyArt, installedWheels }) => {
        const chassisDetail = bodyArt.findByName('ChassisDetail');
        if (rally) {
            // The four stock wheels have already moved to the live suspension.
            if (chassisDetail) chassis.addChild(chassisDetail);
            bodyArt.destroy();
            rallyArt = createRallyShell(pc, app, chassis);
        } else if (!legacy) {
            garageArt = createVehicleGarageArt(pc, app, chassis, bodyArt);
            tireArt = createTireArt(pc, app, wheelEntities, installedWheels,
                { radius: carSpec.wheelRadius, halfWidth: tuning.tireHalfWidth });
            updateGarageArt();
        }
        if (!chassisDetail) return;
        runningGear = createRunningGear(pc, app, chassis, wheelEntities, mounts);
        runningGear.setKit(setup.suspension);
        runningGear.update(steering);
    });
    return { entity: chassis, ready, reset, getState, setReplayInput, recenterInput, setSetup, setGarageInspection, setBatteryBayOpen, projectDeckShadows, lowestTreadY,
        setWearSampler: listener => treadContact?.setWearSampler(listener),
        setAudioSink: sink => treadContact?.setAudioSink(sink),
        getTraction: () => traction ? treadContact.tractionState() : { active: false },
        getAppliedControl: () => control,
        getTelemetry: () => telemetry, destroy };
}
