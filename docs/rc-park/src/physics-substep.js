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
        suspensionForce: info.get_m_wheelsSuspensionForce(),
        stiffness: info.get_m_suspensionStiffness(),
        dampingCompression: info.get_m_wheelsDampingCompression(),
        dampingRebound: info.get_m_wheelsDampingRelaxation(),
        radiusM: config.radius, halfWidthM: config.halfWidth,
        steering, spin, engineForceN: info.get_m_engineForce(), brakeImpulse: info.get_m_brake(),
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
