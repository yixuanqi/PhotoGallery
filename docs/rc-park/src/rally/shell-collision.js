// Songxi 01 shell contact surfaces, in chassis-local millimetres (see car-art.js).
// These are collision features of the same car, not additional dynamic bodies.
// Keep the original underbody and wheel clearance. In particular a full-width
// box extending from the roof to the floor would interfere with the suspension.
export function addRallyContacts(pc, chassis) {
    function box(name, x, y, z, hx, hy, hz) {
        const node = new pc.Entity(name);
        node.setLocalPosition(x / 1000, y / 1000, z / 1000);
        node.addComponent('collision', { type: 'box', halfExtents: [hx / 1000, hy / 1000, hz / 1000] });
        chassis.addChild(node);
    }
    box('Cabin contact', 0, 115, -51.5, 93.5, 50, 72.5);
    box('Rear wing contact', 0, 129, -218, 137, 15.5, 26);
    box('Front arch contact', 0, 79, 145, 168, 14, 28);
    box('Rear arch contact', 0, 79, -145, 168, 14, 28);
    box('Mirror belt contact', 0, 104, 56, 153, 12, 9);
    // The high grille lip protects nose-down landings. Leave the approach
    // and departure angles at the bottom of the chassis unchanged.
    box('Grille contact', 0, 61, 221, 126, 13, 23);
}

// Bullet normally derives inertia from the compound's outer AABB. Restoring
// the M3 mass distribution here keeps this contact-only change from altering
// the pitch, roll and suspension impulses on ordinary driving lines.
export function preserveRallyInertia(Ammo, chassis, collider) {
    const {body, mass} = chassis.rigidbody;
    const base = new Ammo.btCompoundShape();
    const pose = new Ammo.btTransform();
    const p = collider.getLocalPosition();
    const offset = new Ammo.btVector3(p.x, p.y, p.z);
    const moments = new Ammo.btVector3();
    try {
        pose.setIdentity();
        pose.setOrigin(offset);
        // Borrow the existing child shape. PlayCanvas retains ownership.
        base.addChildShape(pose, collider.collision.shape);
        base.calculateLocalInertia(mass, moments);
        body.setMassProps(mass, moments);
        body.updateInertiaTensor();
        return [moments.x(), moments.y(), moments.z()];
    } finally {
        for (const buffer of [base, pose, offset, moments]) Ammo.destroy(buffer);
    }
}
