// Small contact shadows complement the park-scale directional shadow at RC scale.
export function createContactShadows(pc, app, wheelCount, { radius, halfWidth }) {
    const group = new pc.Entity('RC contact shadows');
    app.root.addChild(group);

    const image = document.createElement('canvas');
    image.width = image.height = 64;
    const context = image.getContext('2d');
    const falloff = context.createRadialGradient(32, 32, 0, 32, 32, 31);
    falloff.addColorStop(0, 'rgba(255,255,255,0.84)');
    falloff.addColorStop(0.28, 'rgba(255,255,255,0.76)');
    falloff.addColorStop(0.55, 'rgba(255,255,255,0.42)');
    falloff.addColorStop(0.83, 'rgba(255,255,255,0.08)');
    falloff.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = falloff;
    context.fillRect(0, 0, 64, 64);

    const texture = new pc.Texture(app.graphicsDevice, { name: 'Tread shadow falloff',
        addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE });
    texture.setSource(image);
    const material = new pc.StandardMaterial();
    material.useLighting = false;
    material.useFog = false;
    material.diffuse = pc.Color.BLACK;
    material.emissive = pc.Color.BLACK;
    material.blendType = pc.BLEND_NORMAL;
    material.depthWrite = false;
    material.opacityMap = texture;
    material.opacityMapChannel = 'a';
    material.opacity = 0.62;
    material.update();

    const mesh = pc.Mesh.fromGeometry(app.graphicsDevice, new pc.PlaneGeometry());
    const patches = Array.from({ length: wheelCount }, (_, index) => {
        const patch = new pc.Entity(`Tread shadow ${index + 1}`);
        patch.setLocalScale(halfWidth * 5.2, 1, radius * 2.5);
        patch.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, material)],
            castShadows: false, receiveShadows: false });
        group.addChild(patch);
        patch.enabled = false;
        return patch;
    });

    const axle = new pc.Vec3();
    const forward = new pc.Vec3();
    const onSurface = new pc.Vec3();
    const basis = new pc.Mat4();
    const rotation = new pc.Quat();
    const normalClearance = 0.0007;

    function update(index, wheel, point, normal, finitePatch = false) {
        const patch = patches[index];
        if (!point || normal.y < 0.55) {
            patch.enabled = false;
            return;
        }

        wheel.getRotation().transformVector(pc.Vec3.RIGHT, axle);
        const tilt = pc.math.clamp(normal.dot(axle), -1, 1);
        const support = radius * Math.sqrt(1 - tilt * tilt) + halfWidth * Math.abs(tilt);
        const center = wheel.getPosition();
        const height = onSurface.copy(center).sub(point).dot(normal);
        // A central ray may hit the lower surface when the tread is supported by a ramp edge.
        const strength = pc.math.clamp((0.018 - (height - support)) / 0.014, 0, 1);
        patch.enabled = strength > 0;
        if (!patch.enabled) return;

        // A rock edge can support one shoulder while the axle ray still sees
        // soil. Keep the contact patch on the mesh, not above the lower soil.
        if (finitePatch) onSurface.copy(point).addScaled(normal, normalClearance);
        else onSurface.copy(center).addScaled(normal, normalClearance - height);
        const size = finitePatch ? 0.52 : 1;
        patch.setLocalScale(halfWidth * 5.2 * size, 1, radius * 2.5 * size);
        axle.addScaled(normal, -tilt).normalize();
        forward.cross(axle, normal);
        basis.set([
            axle.x, axle.y, axle.z, 0,
            normal.x, normal.y, normal.z, 0,
            forward.x, forward.y, forward.z, 0,
            0, 0, 0, 1
        ]);
        patch.setPosition(onSurface);
        patch.setRotation(rotation.setFromMat4(basis));
        patch.render.meshInstances[0].setParameter('material_opacity', material.opacity * strength);
    }

    return {
        update,
        destroy() {
            group.destroy();
            material.destroy();
            texture.destroy();
        }
    };
}
