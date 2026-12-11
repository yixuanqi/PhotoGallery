// The hub stays on the authored wheel. Rubber profiles share the dimensions of the physical tread.
const stockRubberMaterials = new Set(['Atlas', 'Warm charcoal tread block tops']);
// Atlas also contains the untouched silver hub through the authored bead seat at 35.5 mm.
const authoredBeadRadius = 0.0356;
const fullTurn = Math.PI * 2;
const sidewallSteps = 48;
const styles = {
    sand: { carcass: '#393633', lugs: '#554b3d' },
    mud: { carcass: '#333938', lugs: '#46504a' }
};

function surface(pc, device) {
    const positions = [];
    const indices = [];
    return {
        quad(a, b, c, d) {
            const i = positions.length / 3;
            positions.push(...a, ...b, ...c, ...d);
            indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
        },
        mesh() {
            const mesh = new pc.Mesh(device);
            mesh.setPositions(positions);
            mesh.setNormals(pc.calculateNormals(positions, indices));
            mesh.setIndices(indices);
            mesh.update();
            return mesh;
        }
    };
}

function createProfile(pc, device, id, { radius, halfWidth }) {
    const point = (x, r, angle) => [halfWidth * x, radius * r * Math.cos(angle), radius * r * Math.sin(angle)];
    const wall = surface(pc, device);
    const heaviestShoulder = id === 'sand' ? 0.886 : 0.855;
    const contour = [
        [-0.89, 0.608], [-0.97, 0.68], [-1, 0.73], [-0.99, 0.80], [-0.86, 0.858],
        [-0.67, heaviestShoulder], [0.67, heaviestShoulder], [0.86, 0.858], [0.99, 0.80],
        [1, 0.73], [0.97, 0.68], [0.89, 0.608]
    ];
    for (let slot = 0; slot < sidewallSteps; slot++) {
        const a = slot * fullTurn / sidewallSteps;
        const b = (slot + 1) * fullTurn / sidewallSteps;
        for (let i = 0; i < contour.length - 1; i++) {
            const [left, rLeft] = contour[i];
            const [right, rRight] = contour[i + 1];
            wall.quad(point(left, rLeft, a), point(left, rLeft, b),
                point(right, rRight, b), point(right, rRight, a));
        }
    }

    const tread = surface(pc, device);
    function lug(a, b, left, right, skew, rLeft, rRight) {
        const top = [point(left, rLeft, a), point(left, rLeft, b),
            point(right, rRight, b + skew), point(right, rRight, a + skew)];
        const foot = [point(left, 0.772, a - 0.012), point(left, 0.772, b + 0.012),
            point(right, 0.772, b + skew + 0.012), point(right, 0.772, a + skew - 0.012)];
        tread.quad(...top);
        for (let i = 0; i < top.length; i++) {
            const next = (i + 1) % top.length;
            tread.quad(top[next], top[i], foot[i], foot[next]);
        }
    }

    if (id === 'sand') {
        // Broad, shallow paddle bars meet close to the center of the tire.
        for (let n = 0; n < 13; n++) {
            const angle = n * fullTurn / 13;
            lug(angle, angle + 0.13, -0.94, -0.03, 0.125, 0.956, 1);
            lug(angle + 0.125, angle + 0.255, 0.03, 0.94, -0.125, 1, 0.956);
        }
    } else {
        // Alternating, disconnected blocks leave deeper gaps and wrap over the shoulders.
        for (let n = 0; n < 10; n++) {
            const angle = n * fullTurn / 10;
            lug(angle, angle + 0.21, -1, -0.21, 0.055, 0.921, 1);
            lug(angle + 0.295, angle + 0.505, 0.21, 1, -0.065, 1, 0.921);
            lug(angle + 0.17, angle + 0.37, -0.17, 0.17, -0.075, 1, 1);
        }
    }

    return [wall, tread].map((shape, index) => {
        const role = index === 0 ? 'carcass' : 'lugs';
        const material = new pc.StandardMaterial();
        material.name = `${id} tire ${role}`;
        material.diffuse = new pc.Color().fromString(styles[id][role]);
        material.gloss = index === 0 ? 0.28 : 0.18;
        material.update();
        return { mesh: shape.mesh(), material };
    });
}

function retainHubFace(pc, device, wheel) {
    const atlas = wheel.render.meshInstances.find(instance => instance.material.name === 'Atlas');
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    atlas.mesh.getPositions(positions);
    atlas.mesh.getNormals(normals);
    atlas.mesh.getUvs(0, uvs);
    atlas.mesh.getIndices(indices);

    const keep = new Map();
    const facePositions = [];
    const faceNormals = [];
    const faceUvs = [];
    const faceIndices = [];
    for (let cursor = 0; cursor < indices.length; cursor += 3) {
        const triangle = indices.slice(cursor, cursor + 3);
        if (triangle.some(i => Math.hypot(positions[3 * i + 1], positions[3 * i + 2]) > authoredBeadRadius)) continue;
        for (const i of triangle) {
            if (!keep.has(i)) {
                keep.set(i, keep.size);
                facePositions.push(...positions.slice(3 * i, 3 * i + 3));
                faceNormals.push(...normals.slice(3 * i, 3 * i + 3));
                faceUvs.push(...uvs.slice(2 * i, 2 * i + 2));
            }
            faceIndices.push(keep.get(i));
        }
    }
    const mesh = new pc.Mesh(device);
    mesh.setPositions(facePositions);
    mesh.setNormals(faceNormals);
    mesh.setUvs(0, faceUvs);
    mesh.setIndices(faceIndices);
    mesh.update();
    const entity = new pc.Entity('Authored rim face');
    entity.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, atlas.material, entity)] });
    wheel.addChild(entity);
    return { entity, mesh };
}

export function createTireArt(pc, app, wheelEntities, installedWheels, dimensions) {
    const stock = installedWheels.flatMap(wheel => wheel.render.meshInstances)
        .filter(mesh => stockRubberMaterials.has(mesh.material.name));
    const profiles = new Map();
    let hubFaces;
    let active = 'stock';

    return {
        update(id) {
            if (id === active) return;
            if (id !== 'stock' && !profiles.has(id)) {
                hubFaces ??= installedWheels.map(wheel => retainHubFace(pc, app.graphicsDevice, wheel));
                const parts = createProfile(pc, app.graphicsDevice, id, dimensions);
                const entities = wheelEntities.map(wheel => {
                    const rubber = new pc.Entity(`Tire profile ${id}`);
                    rubber.addComponent('render', {
                        meshInstances: parts.map(({ mesh, material }) => new pc.MeshInstance(mesh, material, rubber))
                    });
                    wheel.addChild(rubber);
                    return rubber;
                });
                profiles.set(id, { parts, entities });
            }
            for (const mesh of stock) mesh.visible = id === 'stock';
            for (const { entity } of hubFaces ?? []) entity.enabled = id !== 'stock';
            for (const [name, { entities }] of profiles) {
                for (const entity of entities) entity.enabled = name === id;
            }
            active = id;
        },
        destroy() {
            for (const { entity, mesh } of hubFaces ?? []) {
                entity.destroy();
                mesh.destroy();
            }
            for (const { entities, parts } of profiles.values()) {
                for (const entity of entities) entity.destroy();
                for (const { mesh, material } of parts) {
                    mesh.destroy();
                    material.destroy();
                }
            }
        }
    };
}
