import { GARAGE_OPTIONS } from './garage-options.js';

// Only these paint swatches from the current CC0 livery atlases are replaceable.
// The same atlases contain shared glazing, bed liner, lights and trim texels.
const paintSwatches = {
    'Hood orange': { panel: 'hood', colors: [[231, 116, 58], [239, 112, 48], [255, 125, 54], [176, 79, 43]] },
    'Bed teal': { panel: 'bed', colors: [[63, 149, 133], [66, 147, 135], [74, 165, 151], [67, 125, 107]] },
    'Roof ivory': { panel: 'roof', colors: [[237, 216, 168], [251, 226, 178], [255, 253, 199], [178, 165, 141]] }
};
const paintedDetails = {
    'Burnt orange bumper corners': ['hood', 0.76],
    'Orange front wheel arch shoulders': ['hood', 0.90],
    'Teal rear wheel arch shoulders': ['bed', 0.92],
    'Teal bed rail caps': ['bed', 0.86],
    'Warm ivory mirror housings': ['roof', 0.82]
};
const variantShades = [1, 1.04, 1.12, 0.79];

function paintTexture(pc, device, original, rule, tint, name) {
    const source = original.getSource();
    const canvas = document.createElement('canvas');
    canvas.width = original.width;
    canvas.height = original.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = image.data;
    const palette = new Map(rule.colors.map(([r, g, b], index) => [r * 65536 + g * 256 + b, variantShades[index]]));
    for (let offset = 0; offset < pixels.length; offset += 4) {
        const shade = palette.get(pixels[offset] * 65536 + pixels[offset + 1] * 256 + pixels[offset + 2]);
        if (shade !== undefined) {
            pixels[offset] = tint.r * 255 * shade;
            pixels[offset + 1] = tint.g * 255 * shade;
            pixels[offset + 2] = tint.b * 255 * shade;
        }
    }
    ctx.putImageData(image, 0, 0);
    const texture = new pc.Texture(device, { name, format: original.format, mipmaps: original.mipmaps,
        minFilter: original.minFilter, magFilter: original.magFilter, addressU: original.addressU, addressV: original.addressV });
    texture.setSource(canvas);
    return texture;
}

function createBatteryBay(pc, device, chassis) {
    const group = new pc.Entity('RC battery bay');
    chassis.addChild(group);
    const textures = [];
    const materials = [];
    function finish(name, hex, texture) {
        const material = new pc.StandardMaterial();
        material.name = name;
        material.diffuse = new pc.Color().fromString(hex);
        material.gloss = 0.26;
        if (texture) material.diffuseMap = texture;
        material.update();
        materials.push(material);
        return material;
    }

    function part(parent, name, position, size, material, type = 'box') {
        const entity = new pc.Entity(name);
        parent.addChild(entity);
        entity.setLocalPosition(...position);
        entity.setLocalScale(...size);
        entity.addComponent('render', { type, material });
        return entity;
    }

    const graphite = finish('Battery tray graphite', '#3c4143');
    const trim = finish('Battery mount hardware', '#727b7a');
    const brass = finish('Battery terminal brass', '#b98d57');
    const red = finish('Battery positive terminal', '#a54f45');
    part(group, 'Battery tray', [0, 0.082, -0.174], [0.148, 0.008, 0.146], graphite);
    for (const side of [-1, 1]) {
        part(group, 'Battery tray guide rail', [side * 0.071, 0.090, -0.174], [0.007, 0.014, 0.141], trim);
    }
    const hinge = new pc.Entity('Battery compartment hinge');
    group.addChild(hinge);
    hinge.setLocalPosition(0, 0.136, -0.099);
    const lid = part(hinge, 'Battery compartment lid', [0, 0, -0.071], [0.159, 0.008, 0.148], graphite);
    for (const side of [-1, 1]) {
        part(hinge, 'Battery lid reinforcement', [side * 0.053, 0.006, -0.074], [0.005, 0.005, 0.123], trim);
    }
    part(hinge, 'Battery lid release tab', [0, 0.006, -0.144], [0.036, 0.008, 0.012], trim);

    const cases = Object.fromEntries(Object.entries(GARAGE_OPTIONS.battery).map(([id, option]) => {
        const [width, height, depth] = option.caseSize;
        const pack = new pc.Entity(`Battery pack ${id}`);
        group.addChild(pack);
        pack.setLocalPosition(0, 0.086, -0.174);
        const cover = finish(`Battery case ${id}`, option.caseColor);
        part(pack, 'Battery case', [0, height / 2, 0], [width, height, depth], cover);
        const label = document.createElement('canvas');
        label.width = 256;
        label.height = 128;
        const ctx = label.getContext('2d');
        ctx.fillStyle = '#252c2c';
        ctx.fillRect(0, 0, label.width, label.height);
        ctx.fillStyle = '#dce0d1';
        ctx.font = 'bold 43px sans-serif';
        ctx.fillText(option.caseMark, 16, 55);
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(`${option.massKg.toFixed(2)} kg`, 16, 103);
        const decal = new pc.Texture(device, { name: `Battery label ${id}`, mipmaps: true });
        decal.setSource(label);
        textures.push(decal);
        part(pack, 'Battery manufacturer label', [0, height + 0.0008, 0.002],
            [width * 0.78, 1, depth * 0.67], finish(`Battery label ${id}`, '#ffffff', decal), 'plane')
            .setLocalEulerAngles(0, 180, 0);
        part(pack, 'Battery positive terminal', [-width * 0.30, height + 0.001, depth * 0.41],
            [0.009, 0.005, 0.011], red);
        part(pack, 'Battery negative terminal', [width * 0.30, height + 0.001, depth * 0.41],
            [0.009, 0.005, 0.011], brass);
        return [id, pack];
    }));

    return {
        update(battery, visible, open) {
            group.enabled = visible;
            hinge.setLocalEulerAngles(open ? 102 : 0, 0, 0);
            lid.tags.clear();
            lid.tags.add(open ? 'battery-cover-open' : 'battery-cover-closed');
            for (const [id, pack] of Object.entries(cases)) pack.enabled = id === battery;
        },
        destroy() {
            group.destroy();
            for (const material of materials) material.destroy();
            for (const texture of textures) texture.destroy();
        }
    };
}

export function createVehicleGarageArt(pc, app, chassis, bodyArt) {
    const body = bodyArt.findByName('Body');
    const original = (body?.render?.meshInstances ?? [])
        .map(mesh => ({ mesh, originalMaterial: mesh.material }))
        .filter(({ originalMaterial }) => paintSwatches[originalMaterial.name] || paintedDetails[originalMaterial.name]);
    const materials = new Map();
    const textures = [];
    let appliedSkin = 'stock';
    let bay;

    function editedMaterial(id, material, palette) {
        const key = `${id}/${material.name}`;
        if (materials.has(key)) return materials.get(key);
        const edited = material.clone();
        edited.name = `${material.name} / ${id} livery`;
        const rule = paintSwatches[material.name];
        if (rule && material.diffuseMap) {
            const tint = new pc.Color().fromString(palette[rule.panel]);
            edited.diffuseMap = paintTexture(pc, app.graphicsDevice, material.diffuseMap, rule, tint, edited.name);
            textures.push(edited.diffuseMap);
        } else {
            const [panel, shade] = paintedDetails[material.name] ?? [rule.panel, 1];
            const color = new pc.Color().fromString(palette[panel]);
            edited.diffuse.set(color.r * shade, color.g * shade, color.b * shade);
        }
        edited.update();
        materials.set(key, edited);
        return edited;
    }

    return {
        update({ battery, skin }, inspection, bayOpen) {
            if (skin !== appliedSkin) {
                const palette = GARAGE_OPTIONS.skin[skin].palette;
                for (const { mesh, originalMaterial } of original) {
                    mesh.material = palette ? editedMaterial(skin, originalMaterial, palette) : originalMaterial;
                }
                appliedSkin = skin;
            }
            if (!bay && (inspection || bayOpen)) bay = createBatteryBay(pc, app.graphicsDevice, chassis);
            bay?.update(battery, inspection || bayOpen, bayOpen);
        },
        destroy() {
            bay?.destroy();
            for (const { mesh, originalMaterial } of original) mesh.material = originalMaterial;
            for (const material of materials.values()) material.destroy();
            for (const texture of textures) texture.destroy();
        }
    };
}
