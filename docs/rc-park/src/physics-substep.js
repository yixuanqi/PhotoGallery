// Shared once per recording, not duplicated into every 120 Hz sample.
const channel = (source, unit, reason) => Object.freeze({ source, unit, ...(reason && { reason }) });
const missingTire = channel('unavailable', 'N*s', 'Ammo does not export the solved per-wheel friction impulses');
export const telemetrySchema = Object.freeze({
    version: 2, phase: 'post-vehicle', clock: 'seconds, command accepted at n, applied at n+1',
    wheelOrder: 'FL FR RL RR', world: 'Y up, metres, quaternion xyzw',
    channels: Object.freeze({
        driveRequestN: channel('request', 'N'), brakeRequestNs: channel('request', 'N*s'),
        springRawN: channel('raw', 'N'), maxSuspensionForceN: channel('raw', 'N'),
        springLimitedEstimateN: channel('estimated', 'N', 'null without contact, a finite raw reading or a known limit'),
        tireLongImpulseNs: missingTire, tireLatImpulseNs: missingTire,
        longitudinalSlipMps: channel('unavailable', 'm/s', 'No independently solved wheel angular speed'),
        longitudinalSpeedMps: channel('estimated', 'm/s', 'Signed forward motion along the static support plane'),
        lateralSlipMps: channel('estimated', 'm/s', 'Wheel-centre drift along the steered axle projected on the support plane'),
        centreSpeedMps: channel('estimated', 'm/s', 'Tangential wheel-centre speed between uninterrupted contacts'),
        loadN: channel('estimated', 'N', 'Limited spring load only, excludes bump-stop impulses'),
        supportPoint: channel('raw', 'm', 'Winning tread surface witness, distinct from the Bullet contactPoint ray'),
        supportNormal: channel('raw', 'unit vector', 'Winning tread support normal, distinct from the Bullet contactNormal ray'),
        'supportProbe.support.pointM': channel('raw', 'm', 'Best geometric support before Bullet solves contact'),
        effectiveReachM: channel('raw', 'm'), rollingResistanceShareN: channel('request', 'N'),
        'supportProbe.center.pointM': channel('raw', 'm'),
        'supportProbe.sweep.pointM': channel('raw', 'm'),
        'supportProbe.initialReachM': channel('raw', 'm'),
        'supportProbe.levelFaceY': channel('raw', 'm', 'null unless one static level box supports the footprint'),
        'supportProbe.residualsM': channel('estimated', 'm', 'signed native length minus geometric length per trial ray, before solving'),
        bumpStopImpulseWorldNs: channel('applied', 'N*s'), bumpStopPointWorldM: channel('applied', 'm'),
        curbImpulseWorldNs: channel('applied', 'N*s'), 'curbContacts.pointWorldM': channel('applied', 'm'),
        'rollingResistance.requestN': channel('request', 'N'), 'rollingResistance.pointWorldM': channel('applied', 'm'),
        'curbContacts.impulseNs': channel('applied', 'N*s'), 'curbContacts.impulseWorldNs': channel('applied', 'N*s'),
        'rollingResistance.impulseWorldNs': channel('applied', 'N*s'),
        'body.contacts.impulseNs': channel('applied', 'N*s')
    }),
    aliases: Object.freeze({ engineForceN: 'driveRequestN', brakeImpulse: 'brakeRequestNs', suspensionForce: 'springRawN' })
});

// Keep v2 immutable. In v3 the slip channels are velocities at a *single*
// wheel-material point, not interpolated wheel centre motion across frames.
export const tractionTelemetrySchema = Object.freeze({
    ...telemetrySchema, version: 3,
    axes: 'In world space, forward = projected steered +Z. Right = forward cross supportNormal. Axle points left (+X).',
    phases: 'Native integration, explicit spring, rolling, bump stops, simultaneous tire and shaft stage, curb impulses, observation',
    channels: Object.freeze({
        ...telemetrySchema.channels,
        modelVersion: channel('raw','identifier'),
        'supportProbe.faceNormal': channel('raw','unit vector','Finite mesh witness normal before resolving the cylindrical tread'),
        'supportProbe.center.normal': channel('raw','unit vector','Unmodified centre probe normal'),
        supportNormal: channel('solved','unit vector','Normal defining the traction plane at the winning witness'),
        contactNormal: channel('solved','unit vector','Bullet spring reaction direction, including finite mesh bearing correction'),
        tractionUpdates: channel('raw','substeps since reset'),
        'tractionBefore.linearVelocity': channel('raw','m/s','After spring, rolling resistance and bump stops'),
        'tractionBefore.angularVelocity': channel('raw','rad/s','After spring, rolling resistance and bump stops'),
        'tractionAfter.linearVelocity': channel('raw','m/s','After traction, before curb impulses'),
        'tractionAfter.angularVelocity': channel('raw','rad/s','After traction, before curb impulses'),
        tractionPhases: channel('solved','SI','Per-phase solver results with xyz arrays, omitted unless subdivided'),
        tractionEnergyErrorJ: channel('solved','J','Impulse-stage energy balance residual, excludes prior stages'),
        tractionIterations: channel('solved','iterations'),
        tractionProjectedError: channel('solved','max component step','Includes N*s and shaft N*m*s components'),
        tractionMode: channel('solved','state','stick, slide or air. Air includes unloaded contact.'),
        'supportProbe.coplanarMesh': channel('estimated','flag','Present when the tread is supported by the same horizontal mesh patch'),
        contactBodyId: channel('raw','entity path and same-name sibling index','null without static support identity'),
        tangentForward: channel('estimated','unit vector','null without a valid tangent plane'),
        tangentRight: channel('estimated','unit vector','null without a valid tangent plane'),
        axleWorld: channel('raw','unit vector'),
        loadN: channel('applied','N','Spring support only. Null in air, zero for unloaded contact, excludes stops.'),
        springImpulseNs: channel('applied','N*s'),
        springImpulseWorldNs: channel('applied','N*s'),
        springPointWorldM: channel('applied','m','Centre ray point, distinct from traction witness. Null when no spring impulse was applied'),
        wheelInertiaKgM2: channel('candidate','kg*m^2','Uncalibrated R7.0 spin inertia'),
        tireFrictionSlip: channel('candidate','dimensionless','Surface coefficient times selected tire multiplier used by the friction disk. Uncalibrated, null in air.'),
        wheelOmegaBeforeRadS: channel('solved','rad/s','Absolute rotor speed before traction'),
        wheelOmegaRadS: channel('solved','rad/s','Absolute rotor speed about axleWorld, positive forward'),
        wheelRelativeOmegaRadS: channel('solved','rad/s','Relative to the chassis at the end of the impulse stage'),
        driveNm: channel('applied','N*m','Per-wheel shaft torque after free-speed limit'),
        brakeNm: channel('request','N*m','Upper bound on shaft brake torque, zero under power'),
        brakeImpulseNms: channel('applied','N*m*s','Signed brake impulse on wheel'),
        tireLongImpulseNs: channel('applied','N*s'),
        tireLatImpulseNs: channel('applied','N*s'),
        tireImpulseWorldNs: channel('applied','N*s','Tire traction only, separate from spring, stops and drag'),
        tireAngularImpulseWorldNms: channel('applied','N*m*s','On chassis about COM, including reaction to shaft torque'),
        patchVelocityMps: channel('estimated','m/s','Chassis velocity at static witness before traction, null without load'),
        patchVelocityAfterMps: channel('solved','m/s','Chassis velocity at same witness after traction, null without load'),
        longitudinalSpeedMps: channel('solved','m/s','Forward projection of patchVelocityAfterMps, null without load'),
        longitudinalSlipBeforeMps: channel('estimated','m/s','Tire relative to ground before traction, null without load'),
        lateralSlipBeforeMps: channel('estimated','m/s','Tire relative to ground before traction, null without load'),
        longitudinalSlipMps: channel('solved','m/s','Tire relative to ground after traction, negative wheelspin. Null without load'),
        lateralSlipMps: channel('solved','m/s','Tire relative to ground after traction, right positive. Null without load'),
        frictionLossJ: channel('solved','J','Signed midpoint work lost in the ground tangent stage, summed over phases'),
        brakeJ: channel('solved','J','Signed work lost at the brake'),
        driveJ: channel('solved','J','Signed shaft work to rotor and chassis'),
        unavailableReason: channel('raw','reason','air, zero-load or missing-static-support')
    })
});

export function readSpring(info, inContact) {
    const raw = info.get_m_wheelsSuspensionForce();
    const limit = info.get_m_maxSuspensionForce?.();
    const springRawN = Number.isFinite(raw) ? raw : null;
    const maxSuspensionForceN = Number.isFinite(limit) && limit >= 0 ? limit : null;
    const springLimitedEstimateN = inContact && springRawN !== null && maxSuspensionForceN !== null
        ? Math.min(maxSuspensionForceN, Math.max(0, springRawN)) : null;
    return { suspensionForce: springRawN, springRawN, maxSuspensionForceN, springLimitedEstimateN };
}

const wheelNames = ['Front Left', 'Front Right', 'Rear Left', 'Rear Right'];
const degrees = 180 / Math.PI;

const vector = value => ({ x: value.x(), y: value.y(), z: value.z() });
const quaternion = value => ({ x: value.x(), y: value.y(), z: value.z(), w: value.w() });

function chassisContacts(Ammo, dispatcher, body) {
    const pointer = Ammo.getPointer(body);
    const result = [];
    for (let index = 0; index < dispatcher.getNumManifolds(); index++) {
        const manifold = dispatcher.getManifoldByIndexInternal(index);
        const isA = Ammo.getPointer(manifold.getBody0()) === pointer;
        if (!isA && Ammo.getPointer(manifold.getBody1()) !== pointer) continue;
        const other = Ammo.castObject(isA ? manifold.getBody1() : manifold.getBody0(), Ammo.btRigidBody);
        const otherName = other.entity?.name ?? null;
        for (let contactIndex = 0; contactIndex < manifold.getNumContacts(); contactIndex++) {
            const contact = manifold.getContactPoint(contactIndex);
            const normal = vector(contact.get_m_normalWorldOnB());
            if (!isA) { normal.x *= -1; normal.y *= -1; normal.z *= -1; }
            const distanceM = contact.getDistance();
            const impulseNs = contact.getAppliedImpulse();
            const actualContact = distanceM <= 0 || impulseNs > 1e-8;
            result.push({ otherName, distanceM, impulseNs, normal, actualContact,
                positionOnVehicle: vector(isA ? contact.getPositionWorldOnA() : contact.getPositionWorldOnB()),
                positionOnOther: vector(isA ? contact.getPositionWorldOnB() : contact.getPositionWorldOnA()) });
        }
    }
    return result;
}

// Reading Bullet's rendered transform immediately after updateVehicle is too early.
// Its origin still uses the previous spring length. Refreshing it here would clear
// the contact flags. Reconstruct the same mathematical pose from the solved ray.
function wheelSnapshot(pc, info, bodyBasis, config, index) {
    const ray = info.get_m_raycastInfo();
    const hardPoint = vector(ray.get_m_hardPointWS());
    const down = vector(ray.get_m_wheelDirectionWS());
    const suspensionLength = ray.get_m_suspensionLength();
    const suspensionRest = info.getSuspensionRestLength();
    const travelM = info.get_m_maxSuspensionTravelCm() / 100;
    const inContact = ray.get_m_isInContact();
    const driveRequestN = info.get_m_engineForce();
    const brakeRequestNs = info.get_m_brake();
    const steering = info.get_m_steering();
    const spin = info.get_m_rotation();
    const steeringBasis = new pc.Quat().setFromAxisAngle(pc.Vec3.UP, steering * degrees);
    const spinBasis = new pc.Quat().setFromAxisAngle(pc.Vec3.RIGHT, spin * degrees);
    // Bullet 2.82 builds the wheel basis with -X as axle and exchanges the
    // Y/Z basis vectors. This fixed basis was checked against PlayCanvas's
    // actual wheel transform under steered, spinning and rolled poses.
    const wheelFrame = new pc.Quat(0, Math.SQRT1_2, Math.SQRT1_2, 0);
    const orientation = bodyBasis.clone().mul(steeringBasis).mul(spinBasis).mul(wheelFrame).normalize();
    const axle = orientation.transformVector(pc.Vec3.RIGHT);
    return {
        name: wheelNames[index], inContact, suspensionLength, suspensionRest,
        suspensionLimit: suspensionRest - travelM, suspensionMax: suspensionRest + travelM,
        ...readSpring(info, inContact),
        stiffness: info.get_m_suspensionStiffness(),
        dampingCompression: info.get_m_wheelsDampingCompression(),
        dampingRebound: info.get_m_wheelsDampingRelaxation(),
        radiusM: config.radius, halfWidthM: config.halfWidth,
        steering, spin, driveRequestN, brakeRequestNs, engineForceN: driveRequestN, brakeImpulse: brakeRequestNs,
        tireLongImpulseNs: null, tireLatImpulseNs: null,
        hardPoint, down,
        position: { x: hardPoint.x + down.x * suspensionLength, y: hardPoint.y + down.y * suspensionLength,
            z: hardPoint.z + down.z * suspensionLength },
        quaternion: { x: orientation.x, y: orientation.y, z: orientation.z, w: orientation.w },
        axis: { x: axle.x, y: axle.y, z: axle.z },
        contactPoint: inContact ? vector(ray.get_m_contactPointWS()) : null,
        contactNormal: inContact ? vector(ray.get_m_contactNormalWS()) : null,
    };
}

export function snapshotVehicleSubstep(pc, system, chassis, vehicle, config, clock) {
    const Ammo = globalThis.Ammo;
    const body = chassis.rigidbody.body;
    const transform = body.getCenterOfMassTransform();
    const rotation = quaternion(transform.getRotation());
    const basis = new pc.Quat(rotation.x, rotation.y, rotation.z, rotation.w);
    const contacts = chassisContacts(Ammo, system.dynamicsWorld.getDispatcher(), body);
    return {
        ...clock, fixedTimeStep: system.fixedTimeStep,
        body: {
            position: vector(transform.getOrigin()), rotation,
            linearVelocity: vector(body.getLinearVelocity()), angularVelocity: vector(body.getAngularVelocity()),
            contacts, supported: contacts.some(contact => contact.actualContact && contact.normal.y > 0.05),
        },
        wheels: wheelNames.map((_, index) => wheelSnapshot(pc, vehicle.getWheelInfo(index), basis, config, index)),
    };
}
