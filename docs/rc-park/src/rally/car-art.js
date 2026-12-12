// Original Songxi 01 bodywork. Dimensions below are millimetres in chassis space,
// +Z forward, +X on the driver's left. No new textures or external assets.
// One flat-shaded mesh, including the glazing highlights and the race numbers.
// The existing wheels and underside are credited in assets/vehicles/QUATERNIUS_SOURCE.md (CC0).
const red = 0xf24925, vermilion = 0xff632e, oxide = 0xb72d1d;
const ink = 0x1a2230, navy = 0x203956, trim = 0x323c46, steel = 0x88989d;
const cream = 0xfff6df, ice = 0xe1eaea, amber = 0xffb532, mint = 0x5bc9b5;
const glass = 0x284352, sky = 0x476878, glint = 0x658492;
const sides = [-1, 1];
const linear = byte => Math.round(255 * (byte / 255) ** 2.2);

function panels() {
    const positions = [], indices = [], colors = [];
    // Signed major axis of the outward normal, so mirrored panels keep their winding.
    function face(axis, paint, ...points) {
        const i = Math.abs(axis) % 3, j = (i + 1) % 3;
        const [a, b, c] = points;
        const winding = (b[i] - a[i]) * (c[j] - a[j]) - (b[j] - a[j]) * (c[i] - a[i]);
        if (axis * winding < 0) points.reverse();
        const start = positions.length / 3;
        const color = [linear(paint >> 16), linear(paint >> 8 & 255), linear(paint & 255), 255];
        points.forEach(([x, y, z], n) => {
            positions.push(x * 0.001, y * 0.001, z * 0.001);
            colors.push(...color);
            if (n >= 2) indices.push(start, start + n - 1, start + n);
        });
    }
    function box(paint, x, y, z, w, h, d) {
        for (const s of sides) {
            const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2, a = z - d/2, f = z + d/2;
            const X = x + s*w/2, Y = y + s*h/2, Z = z + s*d/2;
            face(s, paint, [X,b,a], [X,t,a], [X,t,f], [X,b,f]);
            face(2*s, paint, [l,Y,a], [r,Y,a], [r,Y,f], [l,Y,f]);
            face(3*s, paint, [l,b,Z], [r,b,Z], [r,t,Z], [l,t,Z]);
        }
    }
    // Slanted, stencil-cut 01. Project into either door or onto the roof.
    function number(axis, project) {
        const p = (u,v) => project(u + 0.16*v, v);
        function bar(left, right, bottom, top) {
            face(axis, ink, p(left,bottom), p(right,bottom), p(right,top), p(left,top));
        }
        bar(-0.51,-0.31,-0.41,0.41);
        bar(-0.11,0.09,-0.41,0.41);
        for (const s of sides) {
            face(axis, ink, p(-0.51,0.41*s), p(-0.41,0.5*s), p(-0.01,0.5*s),
                p(0.09,0.41*s), p(-0.11,0.31*s), p(-0.31,0.31*s));
        }
        bar(0.31,0.52,-0.50,0.50);
        face(axis, ink, p(0.18,0.19), p(0.31,0.26), p(0.31,0.50), p(0.18,0.38));
    }
    return { positions, indices, colors, face, box, number };
}

function body({ face, box, number }) {
    // The widest section is over the wheels. Return each opening into the
    // wheel well, leaving room for full bump and ±0.40 rad of steering.
    box(ink, 0, 35, 0, 180, 66, 448);
    box(red, 0, 46, 0, 252, 84, 148);
    box(red, 0, 89, -65, 236, 8, 320);
    const belt = z => 93 - Math.max(z - 95, 0) * 0.14;
    face(2, vermilion, [-118,93,95], [118,93,95], [118,belt(230),230], [-118,belt(230),230]);
    for (const s of sides) {
        const edge = (x,y,z) => [s*x,y,z];
        face(2, vermilion, edge(118,93,-74), edge(126,88,-74), edge(126,88,74), edge(118,93,74));
        box(ink, s*125, 6, 0, 16, 12, 161);
        box(mint, s*133, 12, 1, 3, 4, 151);
        const side = (z,y) => edge(126.5,y,z);
        const bands = [[12,12],[54,13],[65,18],[70,23],[76,29],[78,31]];
        [navy, mint, navy, cream, navy].forEach((paint, i) => {
            const [back,front] = bands[i], [b,f] = bands[i+1];
            face(s, paint, side(-73,back), side(74,front), side(74,f), side(-73,b));
        });
        box(cream, s*127, 49, 7, 2, 59, 71);
        number(s, (u,v) => edge(128.6,49+v*44,7-s*u*44));
        box(trim, s*127, 78, -54, 5, 5, 21);
        for (const axle of sides) {
            // Z offset from axle, inner lip height, outer lip height, flare width.
            const profile = [
                [-71,6,7,126], [-64,37,44,151], [-49,66,73,164], [-27,80,87,168],
                [0,84,90,168], [27,80,87,168], [49,66,73,164], [64,37,44,151], [71,6,7,130]
            ];
            let previous;
            for (const [offset, y, outer, w] of profile) {
                const z = axle*(145 + offset);
                const row = [edge(90,y,z), edge(w,y,z), edge(w,outer,z),
                    edge(Math.max(126,w-13),Math.max(outer+2, belt(z)-5),z), edge(118,belt(z),z)];
                if (previous) {
                    [ink, trim, offset < 0 ? red : oxide, vermilion].forEach((paint, i) =>
                        face([-2,s,s,2][i], paint, previous[i], row[i], row[i+1], previous[i+1]));
                }
                previous = row;
            }
            // Short overhangs and the painted return at each bumper.
            const z = axle*230;
            const corner = edge(126,74,z);
            face(s, red, previous[2], edge(130,7,z), corner, previous[3]);
            face(2, vermilion, previous[3], corner, edge(118,belt(z),z), previous[4]);
            face(3*axle, red, edge(90,7,z), edge(130,7,z), corner, edge(118,belt(z),z), edge(90,belt(z),z));
            face(-2, ink, previous[0], previous[1], edge(130,7,z), edge(90,7,z));
        }
    }
    // Hood extractors and a twin offset stripe.
    const hood = (x,z) => [x, belt(z)+1.3, z];
    for (const s of sides) {
        const recess = (x,z) => [s*x, belt(z)+0.6, z];
        face(2, oxide, recess(36,122), recess(89,126), recess(84,169), recess(47,169));
        for (let j = 0; j < 3; j++) {
            const z = 128 + j*13;
            face(2, ink, hood(s*41+j*s*3,z), hood(s*84,z), hood(s*81,z+8), hood(s*44+j*s*3,z+8));
        }
    }
    for (const [x,w,paint] of [[-21,27,cream],[12,6,mint]]) {
        face(2, paint, hood(x,96), hood(x+w,96), hood(x+w,230), hood(x,230));
    }
}

function greenhouse({ face, box, number }) {
    // Window openings are inset from the A/C pillars. Hand-painted facets in
    // the glass stay legible even from the low chase camera.
    for (const s of sides) {
        const window = (y,z,extra = 0) => [s*(116-(y-93)*0.35+extra), y, z];
        face(s, red, window(93,-193), window(93,95), window(158,21), window(158,-124));
        const p = (z,y) => window(y,z,1);
        face(s, ink, p(-174,95), p(91,95), p(22,156), p(-123,156));
        const q = (z,y) => window(y,z,1.8);
        face(s, glass, q(-154,100), q(-64,100), q(-64,151), q(-116,151));
        face(s, glass, q(-54,100), q(78,100), q(20,151), q(-54,151));
        const h = (z,y) => window(y,z,2.4);
        face(s, sky, h(-130,132), h(-64,114), h(-64,151), h(-115,151));
        face(s, sky, h(-54,112), h(3,100), h(63,100), h(9,151), h(-54,151));
        face(s, glint, h(14,151), h(70,100), h(76,100), h(19,151));
        box(ink, 121*s, 101, 59, 26, 7, 10);
        box(ink, 139*s, 108, 56, 27, 16, 12);
        box(amber, 139*s, 110, 60, 28, 14, 11);
        box(steel, 139*s, 108, 49, 22, 10, 2);
        const base = s > 0 ? 95 : 193, top = s > 0 ? 21 : 124;
        const screen = (x,y,lift = 0) => [x,y,s*(base+(top-base)*(y-93)/65+lift)];
        const panel = (paint,l,b,r,t,depth) => face(3*s,paint,
            screen(-l,b,depth), screen(l,b,depth), screen(r,t,depth), screen(-r,t,depth));
        panel(red,116,93,93.25,158,0);
        panel(ink,109,94,89,157,1);
        panel(glass,103,99,84,153,2);
        face(3*s, sky, screen(-95,119,3), screen(93,126,3), screen(84,153,3), screen(-84,153,3));
        face(3*s, glint, screen(6,123,4), screen(18,124,4), screen(51,153,4), screen(39,153,4));
    }
    box(cream, 0, 161, -51.5, 187, 6, 145);
    number(2, (u,v) => [-u*96,165,-51.5+v*96]);
    for (const s of sides) box(navy, s*86, 164, -51.5, 4, 2, 143);
}

function details({ face, box, number }) {
    // Front crash bar, recessed grille, paired running lamps and tow loop.
    box(red, 0, 52, 224, 249, 44, 15);
    box(ink, 0, 20, 231, 268, 33, 22);
    box(trim, 0, 12, 235, 196, 19, 17);
    box(ink, 0, 20, 242, 141, 16, 5);
    box(ink, 0, 51, 232, 235, 33, 7);
    for (const y of [41,50,59]) box(trim, 0, y, 236, 111, 3, 2);
    box(mint, 0, 51, 237, 22, 11, 2);
    box(amber, 76, 9, 243, 9, 16, 4);
    for (const s of sides) {
        box(cream, s*83, 53, 236, 43, 19, 4);
        box(ice, s*83, 48, 238, 42, 7, 2);
        box(amber, s*113, 52, 236, 12, 21, 6);
        box(cream, s*105, 19, 242, 27, 12, 4);
    }
    // Rear hatch, tall segmented taillights, diffuser and plate.
    box(red, 0, 53, -226, 251, 80, 9);
    box(ink, 0, 19, -231, 268, 29, 23);
    box(trim, 0, 15, -240, 147, 23, 8);
    for (let x = -56; x <= 56; x += 28) box(ink, x, 14, -242, 6, 23, 6);
    box(steel, 93, 13, -242, 23, 13, 6);
    box(ink, 93, 13, -245, 18, 9, 2);
    box(oxide, 0, 54, -232, 88, 33, 4);
    box(ink, 0, 55, -234, 81, 28, 4);
    box(amber, 0, 55, -236, 69, 21, 3);
    number(-3, (u,v) => [-11-u*16,55+v*16,-238]);
    for (let i = 0; i < 3; i++) {
        const x = 3 + i*8;
        face(-3, ink, [x,48,-238], [x+6,48,-238], [x+10,62,-238], [x+4,62,-238]);
    }
    box(trim, 0, 80, -232, 49, 6, 4);
    for (const s of sides) {
        box(ink, s*109, 61, -232, 28, 63, 8);
        box(0xf8281e, s*109, 71, -237, 21, 35, 4);
        box(0xff6651, s*109, 81, -239, 19, 7, 2);
        box(amber, s*109, 46, -237, 21, 10, 4);
        box(ice, s*109, 37, -237, 21, 5, 4);
        box(ink, s*74, 111, -212, 9, 40, 14);
        box(ink, s*133, 132, -217, 5, 25, 48);
        box(mint, s*136, 137, -217, 2, 4, 41);
    }
    box(ink, 0, 130, -218, 262, 9, 38);
    face(2, trim, [-130,134,-235], [130,134,-235], [130,141,-242], [-130,141,-242]);
    box(ink, 0, 135, -239, 262, 10, 5);
}

export function createRallyShell(pc, app, chassis) {
    const data = panels();
    body(data);
    greenhouse(data);
    details(data);
    const shell = new pc.Entity('Songxi 01', app);
    const paint = new pc.StandardMaterial();
    paint.diffuse.set(1, 1, 1);
    paint.diffuseVertexColor = true;
    paint.gloss = 0.14;
    paint.update();
    const mesh = new pc.Mesh(app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(pc.calculateNormals(data.positions, data.indices));
    mesh.setColors32(new Uint8Array(data.colors));
    mesh.setIndices(data.indices);
    mesh.update();
    shell.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, paint, shell)], castShadows: true });
    chassis.addChild(shell);
    return { destroy() { shell.destroy(); paint.destroy(); } };
}
