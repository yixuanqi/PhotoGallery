const sides = ['FL', 'FR', 'RL', 'RR'];

function springMesh(pc, device) {
    const positions = [];
    const indices = [];
    const segments = 54;
    const tubeSides = 6;
    for (let segment = 0; segment <= segments; segment++) {
        const progress = segment / segments;
        const angle = progress * 4.5 * 2 * Math.PI;
        for (let side = 0; side < tubeSides; side++) {
            const section = side / tubeSides * 2 * Math.PI;
            const radius = 0.0058 + Math.cos(section) * 0.001;
            positions.push(Math.cos(angle) * radius, progress - 0.5 + Math.sin(section) * 0.025,
                Math.sin(angle) * radius);
            if (segment === segments) continue;
            const a = segment * tubeSides + side;
            const b = segment * tubeSides + (side + 1) % tubeSides;
            indices.push(a, b, a + tubeSides, b, b + tubeSides, a + tubeSides);
        }
    }
    const mesh = new pc.Mesh(device);
    mesh.setPositions(positions);
    mesh.setNormals(pc.calculateNormals(positions, indices));
    mesh.setIndices(indices);
    mesh.update();
    return mesh;
}

export function createRunningGear(pc, app, chassis, wheels, mounts) {
    const group = new pc.Entity('Pickup running gear');
    chassis.addChild(group);
    const material = (name, r, g, b, metalness) => {
        const finish = new pc.StandardMaterial();
        finish.name = name;
        finish.diffuse.set(r, g, b);
        finish.useMetalness = true;
        finish.metalness = metalness;
        finish.gloss = 0.48;
        finish.update();
        return finish;
    };
    const graphite = material('Graphite suspension', 0.20, 0.21, 0.22, 0.22);
    const steel = material('Satin steel fasteners', 0.46, 0.48, 0.47, 0.30);
    const bronze = material('Bronze suspension springs', 0.65, 0.42, 0.21, 0.18);
    const spring = springMesh(pc, app.graphicsDevice);
    const midpoint = new pc.Vec3();
    const direction = new pc.Vec3();
    const rotation = new pc.Quat();

    function part(name, type, finish, frame) {
        const entity = new pc.Entity(name);
        frame.addChild(entity);
        entity.addComponent('render', type === 'spring'
            ? { meshInstances: [new pc.MeshInstance(spring, finish, entity)] }
            : { type, material: finish });
        return entity;
    }

    function align(entity, start, end, width) {
        direction.sub2(end, start);
        const length = direction.length();
        // The render primitives use their local Y axis between the suspension mounts.
        rotation.setFromDirections(pc.Vec3.UP, direction.mulScalar(1 / length));
        midpoint.lerp(start, end, 0.5);
        entity.setLocalPosition(midpoint);
        entity.setLocalRotation(rotation);
        entity.setLocalScale(width, length, width);
    }

    const corners = mounts.map(([x, , z], index) => {
        const side = Math.sign(x);
        const front = index < 2;
        const frame = new pc.Entity(`${sides[index]} suspension`);
        group.addChild(frame);
        const armA = part('Leading wishbone arm', 'box', graphite, frame);
        const armB = part('Trailing wishbone arm', 'box', graphite, frame);
        const linkage = part(front ? 'Steering link' : 'Drive shaft', 'cylinder', steel, frame);
        const shock = part('Damper', 'cylinder', graphite, frame);
        const coil = part('Coil spring', 'spring', bronze, frame);
        const hub = part('Upright', 'sphere', steel, frame);
        hub.setLocalScale(0.017, 0.024, 0.020);

        const leadPivot = new pc.Vec3(side * 0.046, 0.002, z + 0.021);
        const trailPivot = new pc.Vec3(side * 0.046, 0.002, z - 0.024);
        const linkPivot = new pc.Vec3(side * (front ? 0.059 : 0.033), front ? 0.018 : 0.005,
            z - (front ? 0.029 : 0));
        const topMount = new pc.Vec3(side * 0.073, 0.062, z);
        const hubPoint = new pc.Vec3();
        const outer = new pc.Vec3();
        const springBottom = new pc.Vec3();
        const springTop = new pc.Vec3();

        return steer => {
            const wheelCenter = wheels[index].getLocalPosition();
            const angle = front ? steer : 0;
            const inward = side * 0.022;
            hubPoint.set(wheelCenter.x - inward * Math.cos(angle), wheelCenter.y,
                wheelCenter.z + inward * Math.sin(angle));
            hub.setLocalPosition(hubPoint);
            outer.set(hubPoint.x, hubPoint.y - 0.008, hubPoint.z);
            align(armA, leadPivot, outer, 0.009);
            align(armB, trailPivot, outer, 0.009);
            outer.set(hubPoint.x, hubPoint.y + (front ? 0.010 : 0), hubPoint.z - (front ? 0.006 : 0));
            align(linkage, linkPivot, outer, front ? 0.0038 : 0.007);
            outer.set(hubPoint.x - side * 0.006, hubPoint.y + 0.009, hubPoint.z);
            align(shock, outer, topMount, 0.009);
            springBottom.lerp(outer, topMount, 0.14);
            springTop.lerp(outer, topMount, 0.88);
            align(coil, springBottom, springTop, 1);
        };
    });

    return {
        update(steer) { corners.forEach(update => update(steer)); },
        destroy() {
            group.destroy();
            graphite.destroy();
            steel.destroy();
            bronze.destroy();
        }
    };
}
