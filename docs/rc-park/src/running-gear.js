const sides = ['FL', 'FR', 'RL', 'RR'];

// Keep the wire diameter constant while the space between turns changes. The
// rendered coil spans local Y = -0.5..0.5 between the two actual seat positions.
function springMesh(pc, device) {
    const mesh = new pc.Mesh(device);
    const turns = 6.5, segments = 104, facets = 8;
    const wire = 0.00132, radius = 0.0077;
    const count = (segments + 1) * facets;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const indices = [];
    for (let i = 0; i <= segments; i++) {
        const angle = i / segments * turns * 2 * Math.PI;
        for (let j = 0; j < facets; j++) {
            const theta = j / facets * 2 * Math.PI;
            const c = Math.cos(theta), s = Math.sin(theta);
            const a = i * facets + j, b = i * facets + (j + 1) % facets;
            const x = Math.cos(angle), z = Math.sin(angle);
            positions[a * 3] = x * (radius + wire * c);
            positions[a * 3 + 2] = z * (radius + wire * c);
            normals.set([x * c, s, z * c], a * 3);
            if (i < segments) indices.push(a, b, a + facets, b, b + facets, a + facets);
        }
    }
    mesh.setIndices(indices);
    // Normals are transformed by the inverse scale of the entity.
    let previous = 0;
    function fit(length) {
        if (Math.abs(previous - length) < 0.00001) return;
        previous = length;
        for (let i = 0; i <= segments; i++) {
            // Shallow end turns put the wire against both spring seats.
            const end = 12;
            const rise = Math.min(i, segments - i, end);
            const free = Math.max(0, Math.min(segments - 2 * end, i - end));
            const endPitch = 2 * wire / length;
            const center = (free / (segments - 2 * end) - .5) * (1 - 3 * endPitch)
                + Math.sign(i - segments / 2) * (1 - rise / end) * endPitch;
            for (let j = 0; j < facets; j++) {
                const index = 3 * (i * facets + j) + 1;
                const y = Math.sin(j * 2 * Math.PI / facets);
                positions[index] = center + wire * y / length;
                normals[index] = length * y;
            }
        }
        mesh.setPositions(positions);
        mesh.setNormals(normals);
        mesh.update();
    }
    fit(0.05);
    return { mesh, fit };
}

export function createRunningGear(pc, app, chassis, wheels, mounts) {
    const group = new pc.Entity('Pickup running gear');
    chassis.addChild(group);
    const materials = [];
    function material(name, hex, metalness, gloss = 0.48) {
        const finish = new pc.StandardMaterial();
        finish.name = name;
        finish.diffuse = new pc.Color().fromString(hex);
        finish.useMetalness = true;
        finish.metalness = metalness;
        finish.gloss = gloss;
        finish.update();
        materials.push(finish);
        return finish;
    }
    const graphite = material('Graphite suspension', '#343e41', 0.18);
    const steel = material('Satin steel fasteners', '#a7b4b9', 0.28);
    const rod = material('Polished piston rods', '#eaf5f5', 0.14, 0.72);
    const alloy = material('Gunmetal shock body', '#435865', 0.25);
    const brass = material('Spring collars', '#e1a251', 0.20);
    const hex = pc.Mesh.fromGeometry(app.graphicsDevice,
        new pc.CylinderGeometry({ radius: .5, height: 1, heightSegments: 1, capSegments: 6 }));
    const coils = {
        stock: material('Stock amber spring', '#ffb126', 0.05),
        soft: material('Soft turquoise spring', '#32e0c6', 0.05)
    };
    const midpoint = new pc.Vec3(), direction = new pc.Vec3(), rotation = new pc.Quat();
    function part(name, type, finish, frame) {
        const entity = new pc.Entity(name);
        frame.addChild(entity);
        entity.addComponent('render', typeof type === 'string' ? { type, material: finish }
            : { meshInstances: [new pc.MeshInstance(type, finish, entity)] });
        return entity;
    }

    function align(entity, start, end, width) {
        direction.sub2(end, start);
        const length = direction.length();
        rotation.setFromDirections(pc.Vec3.UP, direction.mulScalar(1 / length));
        entity.setLocalPosition(midpoint.lerp(start, end, 0.5));
        entity.setLocalRotation(rotation);
        entity.setLocalScale(width, length, width);
    }

    const corners = mounts.map(([x, , z], index) => {
        const side = Math.sign(x), front = index < 2;
        const frame = new pc.Entity(sides[index] + ' suspension');
        group.addChild(frame);
        const armA = part('Leading wishbone arm', 'box', graphite, frame);
        const armB = part('Trailing wishbone arm', 'box', graphite, frame);
        const linkage = part(front ? 'Steering link' : 'Drive shaft', 'cylinder', steel, frame);
        const hub = part('Upright', 'cylinder', alloy, frame);
        const washer = part('Hub bearing', 'cylinder', steel, frame);
        const nut = part('Axle hex', hex, brass, frame);
        const tip = part('Axle stub', 'cylinder', graphite, frame);
        const pin = part('Lower pivot', 'cylinder', brass, frame);
        pin.setLocalScale(.009, .019, .009);
        pin.setLocalEulerAngles(90, 0, 0);

        const leadPivot = new pc.Vec3(side * 0.056, 0.002, z + 0.024);
        const trailPivot = new pc.Vec3(side * 0.056, 0.002, z - 0.024);
        const linkPivot = new pc.Vec3(side * (front ? 0.059 : 0.033), front ? 0.018 : 0.005,
            z - (front ? 0.029 : 0));
        const topMount = new pc.Vec3(side * 0.093, 0.063, z);
        const base = new pc.Vec3(side * .056, .002, z);
        align(part('Inner wishbone pivots', 'cylinder', alloy, frame), leadPivot, trailPivot, .012);
        align(part('Shock tower', 'box', graphite, frame), base, new pc.Vec3(side * .073, .063, z), .012);
        align(part('Linkage mount', 'cylinder', graphite, frame), base, linkPivot, .009);
        const bracket = part('Shock tower bracket', 'box', graphite, frame);
        bracket.setLocalPosition(side * .080, .063, z);
        bracket.setLocalScale(.032, .011, .013);
        const upperPin = part('Upper pivot', 'cylinder', steel, frame);
        upperPin.setLocalPosition(topMount);
        upperPin.setLocalScale(.008, .020, .008);
        upperPin.setLocalEulerAngles(90, 0, 0);
        const head = part('Upper pivot bolt', hex, brass, frame);
        head.setLocalScale(.006, .021, .006);
        head.setLocalPosition(topMount);
        head.setLocalEulerAngles(90, 0, 0);

        // The sleeve has fixed dimensions. The polished rod slides through its
        // gland as the suspension moves. Neither part controls the rigidbody.
        const strut = new pc.Entity('Coilover');
        frame.addChild(strut);
        function cylinder(name, diameter, height, finish) {
            const node = part(name, 'cylinder', finish, strut);
            node.setLocalScale(diameter, height, diameter);
            return node;
        }
        const sleeve = cylinder('Damper', .0105, .023, alloy);
        const piston = cylinder('Piston rod', .0048, .02, rod);
        // Fixed witness bands slide into the larger sleeve with the rod.
        for (const height of [.014, .024, .034]) {
            cylinder('Rod witness band', .00498, .00115, graphite).setLocalPosition(0, height, 0);
        }
        const gland = cylinder('Damper seal', .0115, .003, steel);
        const collar = cylinder('Preload collar', .0195, .003, brass);
        const upper = cylinder('Upper spring seat', .020, .003, graphite);
        const lower = cylinder('Lower spring seat', .020, .003, steel);
        const foot = cylinder('Lower clevis', .009, .008, graphite);
        foot.setLocalPosition(0, .003, 0);
        lower.setLocalPosition(0, .0075, 0);
        const spring = springMesh(pc, app.graphicsDevice);
        const coil = part('Coil spring', spring.mesh, coils.stock, strut);
        const hubPoint = new pc.Vec3(), outer = new pc.Vec3(), bottom = new pc.Vec3();
        const axleEnd = new pc.Vec3(), hexEnd = new pc.Vec3();
        function update(steer) {
            const center = wheels[index].getLocalPosition();
            const angle = front ? steer : 0;
            const dx = side * Math.cos(angle), dz = -side * Math.sin(angle);
            hubPoint.set(center.x - dx * .022, center.y, center.z - dz * .022);
            outer.set(hubPoint.x - dx * .004, hubPoint.y, hubPoint.z - dz * .004);
            axleEnd.set(center.x - dx * .010, center.y, center.z - dz * .010);
            align(hub, outer, axleEnd, .025);
            outer.set(center.x - dx * .008, center.y, center.z - dz * .008);
            align(washer, axleEnd, outer, .020);
            hexEnd.set(center.x - dx * .002, center.y, center.z - dz * .002);
            align(nut, outer, hexEnd, .015);
            align(tip, hexEnd, center, .008);
            outer.set(hubPoint.x, hubPoint.y - .008, hubPoint.z);
            align(armA, leadPivot, outer, .009);
            align(armB, trailPivot, outer, .009);
            bottom.set(hubPoint.x - side * .006, outer.y + .004, outer.z);
            pin.setLocalPosition(bottom);
            outer.set(hubPoint.x, hubPoint.y + (front ? .010 : 0), hubPoint.z - (front ? .006 : 0));
            align(linkage, linkPivot, outer, front ? .004 : .007);

            const length = direction.sub2(topMount, bottom).length();
            strut.setLocalPosition(bottom);
            strut.setLocalRotation(rotation.setFromDirections(pc.Vec3.UP, direction.mulScalar(1 / length)));
            sleeve.setLocalPosition(0, length - .016, 0);
            gland.setLocalPosition(0, length - .027, 0);
            const exposed = length - .034;
            piston.setLocalPosition(0, .007 + exposed / 2, 0);
            piston.setLocalScale(.0048, exposed, .0048);
            collar.setLocalPosition(0, length - .006, 0);
            upper.setLocalPosition(0, length - .009, 0);
            const springLength = length - .0195;
            spring.fit(springLength);
            coil.setLocalPosition(0, .009 + springLength / 2, 0);
            coil.setLocalScale(1, springLength, 1);
        }
        return { frame, coil, update };
    });
    return {
        corners: corners.map(c => c.frame),
        setKit(id) {
            for (const { coil } of corners) coil.render.meshInstances[0].material = coils[id];
        },
        update(steer) { corners.forEach(corner => corner.update(steer)); },
        destroy() {
            group.destroy();
            for (const finish of materials) finish.destroy();
        }
    };
}
