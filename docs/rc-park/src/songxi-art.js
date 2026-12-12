// Original low-poly scenery. Bake static objects into a few material/area batches.
// A solid batch is also a single Ammo triangle mesh; foliage never becomes a wall.
import { parkRandom } from './park-landscape.js';
import { rockSurface } from './songxi-relief.js';

const TAU = Math.PI * 2;
const palette = new Map();
function linear(hex) {
  if (!palette.has(hex)) {
    const channels = [16, 8, 0].map(shift => Math.round(255 * (((hex >> shift) & 255) / 255) ** 2.2));
    palette.set(hex, [...channels, 255]);
  }
  return palette.get(hex);
}

function batch(name, { solid = false, shadows = true } = {}) {
  const positions = [], colors = [], indices = [];
  const parts = [];
  // Preserve the baking order and the collision triangles. A single object may
  // also own a range in a second batch (e.g. trunk and crown, sign and cap).
  function track(kind, detail) {
    const id = kind + '-' + parts.length;
    const start = indices.length, trim = detail?.indices.length;
    return () => {
      const part = { id, kind, start, end:indices.length };
      parts.push(part);
      if (detail && trim < detail.indices.length)
        detail.parts.push({ id, kind, start:trim, end:detail.indices.length });
      return id;
    };
  }
  function face(color, ...points) {
    const a = positions.length / 3;
    const tint = linear(color);
    for (const point of points) {
      positions.push(...point);
      colors.push(...tint);
    }
    for (let i = 2; i < points.length; i++) indices.push(a, a + i - 1, a + i);
  }
  // A sloped plank rises by 'rise' between the two ends of its local X axis.
  function box(x, y, z, w, h, d, color, yaw = 0, rise = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const point = (u, v, t) => [x + (w * u * c + d * t * s) / 2,
      y + (h * v + u * rise) / 2, z + (d * t * c - w * u * s) / 2];
    const a = point(-1, -1, -1), b = point(1, -1, -1), c0 = point(1, -1, 1), d0 = point(-1, -1, 1);
    const e = point(-1, 1, -1), f = point(1, 1, -1), g = point(1, 1, 1), k = point(-1, 1, 1);
    face(color, e, k, g, f);
    face(color, a, b, c0, d0);
    face(color, a, e, f, b);
    face(color, c0, g, k, d0);
    face(color, b, f, g, c0);
    face(color, d0, k, e, a);
  }
  // Each horizontal ring stores [height, radiusX, radiusZ, offsetX, offsetZ, bandColor].
  function lathe(x, y, z, sides, angle, color, rings, bottom = false) {
    let previous;
    for (const [height, rx, rz, dx = 0, dz = 0, tint = color] of rings) {
      const ring = [];
      for (let i = 0; i < sides; i++) {
        const a = angle + TAU * i / sides;
        ring.push([x + dx + rx * Math.cos(a), y + height, z + dz + rz * Math.sin(a)]);
      }
      if (!previous && bottom) face(color, ...ring);
      if (previous) {
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          face(tint, previous[i], ring[i], ring[j], previous[j]);
        }
      }
      previous = ring;
    }
    face(color, ...previous.reverse());
  }
  return { name, positions, indices, colors, shadows, solid, box, face, lathe, parts, track };
}

// The first ring samples the actual edge. The far banks are outside the playable fence.
function surround(mesh, heightAt, rand) {
  const perimeter = [];
  for (const [x, z, dx, dz, n] of [[-48, -36, 1, 0, 96], [48, -36, 0, 1, 72],
    [48, 36, -1, 0, 96], [-48, 36, 0, -1, 72]]) {
    for (let i = 0; i < n; i++) perimeter.push([x + dx * i, z + dz * i]);
  }
  let last;
  for (const [distance, lift, variation, tint] of [[0, -.07, 0, 0x718851], [.5, .1, .03, 0x7b9256],
    [5, 1.1, 1, 0x788e55], [14, 3.4, 2.8, 0x617b58], [21, 1.5, 1.1, 0x687d61],
    [32, 8.5, 5, 0x5c7867], [39, 3.5, 2, 0x61756e], [55, 15, 8, 0x67828b]]) {
    const ring = perimeter.map(([x, z], i) => {
      const wave = Math.sin(i * .21 + distance) * .56 + Math.cos(i * .11 - distance) * .38 + rand() * .04;
      const baseline = heightAt(x, z) * Math.max(0, 1 - distance / 12);
      return [x * (1 + distance / 48), baseline + lift + wave * variation, z * (1 + distance / 36)];
    });
    if (last) {
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        mesh.face(tint, last[i], last[j], ring[j]);
        mesh.face(tint, last[i], ring[j], ring[i]);
      }
    }
    last = ring;
  }
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12 + .07;
    const x = 56 * Math.cos(a), z = 48 * Math.sin(a), y = 9 + rand() * 6;
    for (const dx of [-1, 0, 1]) {
      const k = dx === 0 ? 1 : .59;
      mesh.lathe(x + 1.85 * dx, y, z + dx, 7, a, 0xfff9de, [[0, 1.55 * k, 1.5 * k],
        [.4 * k, 2.1 * k, 1.88 * k], [1.28 * k, .78 * k, .72 * k]], true);
    }
  }
}

const woods = [0x427867, 0x527d5b, 0x5e875d, 0x758652];
const leaves = [0x8fa157, 0xa3a554, 0xc2a055, 0x899950];
function tree(mesh, trunk, random, x, y, z, size, evergreen) {
  const finish = trunk.track('tree', mesh);
  const a = random() * TAU;
  const radius = size * .038;
  trunk.lathe(x, y, z, 6, a, 0x80583d, [[-.26, radius, radius], [size * .66, radius * .57, radius * .57]]);
  const paletteId = Math.floor(random() * 4);
  if (evergreen) {
    const color = woods[paletteId];
    for (let i = 0; i < 3; i++) {
      const w = size * (.225 - .039 * i), base = size * (.28 + .19 * i);
      mesh.lathe(x, y + base, z, 7, a + i * .35, color, [
        [-w * .09, w * .61, w * .61], [0, w, w * .92, 0, 0, 0x3a624f],
        [size * .385, w * .052, w * .05, .05, -.015]
      ], true);
    }
  } else {
    const tone = leaves[paletteId];
    for (const [offset, h, spread] of [[0, .41, .32], [1, .38, .23], [-1, .33, .205]]) {
      const w = size * spread;
      mesh.lathe(x + offset * size * .19, y + h * size, z + offset * Math.sin(a) * size * .13, 7, a, tone,
        [[0, w * .52, w * .57], [.62 * w, w, .93 * w], [1.44 * w, w * .91, w * .85, .04],
          [1.84 * w, w * .51, w * .43, .12]], true);
    }
  }
  finish();
}

function stone(mesh, x, y, z, r, rand, color) {
  const angle = rand(), cap = r * (.6 + rand() * .49);
  mesh.lathe(x, y, z, 6, angle, color, [
    [-r * .6, r * .93, r * .83], [r * .48, r, r * .77, r * .15],
    [cap, r * .68, r * .52, r * .17, r * .08]
  ]);
  return { x,z,radius:r,topX:x+r*.17,topY:y+cap,topZ:z+r*.08 };
}

function woodland(getBatch, solids, heightAt, distance, random) {
  const trunks = [];
  for (let i = 0; i < 720; i++) {
    const x = random() * 94 - 47, z = random() * 70 - 35;
    // Leave open ground around the ridge, quarry, jump lanes and operator stations.
    if (Math.hypot(x - 4, z - 12) < 13 || (x > -23 && x < -1 && z > 5 && z < 31) ||
        (x > -39 && x < -20 && z > -27 && z < 15) ||
        (Math.abs(x + 4) < 10 && z < -17) || (Math.abs(x + 7) < 3 && z > -19)) continue;
    const evergreen = x > 12 || z < -8 || random() < .45;
    if (trunks.some(([tx, tz]) => (x - tx) ** 2 + (z - tz) ** 2 < 3.5)) continue;
    if (distance(x, z) < 3.4) continue;
    trunks.push([x, z]);
    const size = (evergreen ? 2.4 : 1.9) + 2.35 * random();
    tree(getBatch(x, z), solids, random, x, heightAt(x, z), z, size, evergreen);
  }
  for (let i = 0; i < 190; i++) {
    const x = random() * 92 - 46, z = random() * 68 - 34;
    if (Math.hypot(x - 4, z - 12) < 11.5 || (x > -23 && x < -1 && z > 5 && z < 31) ||
        (Math.abs(x + 29) < 6 && z < -15 && z > -25) || distance(x, z) < 2.65) continue;
    const warm = x < -21 || (x < 15 && z > 2);
    const radius = .19 + random() * .54;
    const finish = solids.track('boulder');
    stone(solids, x, heightAt(x, z), z, radius, random, warm ? 0xaf8b69 : 0x788076);
    finish();
  }
}

// Keep the original seed and generation order. Only the stones carry load.
function verges(mesh, stoneMesh, heightAt, distance, paths, rand) {
  const rocks = [];
  const colors = [0xa2ae5f, 0xc6b86e, 0x849446, 0x779054];
  for (const path of Object.values(paths)) {
    for (let i = 1; i < path.length; i++) {
      const [x0, z0] = path[i - 1], [x1, z1] = path[i];
      const dx = x1 - x0, dz = z1 - z0, length = Math.hypot(dx, dz);
      for (let d = rand() * .22; d < length; d += .2 + rand() * .55) {
        const offset = (rand() > .5 ? 1 : -1) * (1.2 + rand() * .7);
        const x = x0 + (d * dx - offset * dz) / length, z = z0 + (d * dz + offset * dx) / length;
        if (distance(x, z) < 1.13 || Math.hypot(x - 4, z - 12) < 10.5 ||
            (x > 25 && x < 33 && z > 10 && z < 14)) continue;
        const y = heightAt(x, z);
        if (x < -22 || (z > 5 && x < 15 && rand() < .48) || rand() < .3) {
          const firstIndex = stoneMesh.indices.length;
          const data = stone(stoneMesh, x, y - .01, z, .02 + rand() * .06, rand, 0xa5927c);
          rocks.push({ id:'rock-' + String(rocks.length+1).padStart(3,'0'), ...data,
            firstIndex, indexCount:stoneMesh.indices.length-firstIndex });
          continue;
        }
        for (let k = 0; k < 7; k++) {
          const a = k * TAU / 7, u = Math.cos(a), v = Math.sin(a);
          const h = .045 + rand() * .12;
          const base = [x + u * .045, y - .021, z + v * .045];
          const tip = [x + u * .102, y + h, z + v * .102];
          const right = [x + u * .045 - v * .046, y - .02, z + v * .045 + u * .046];
          mesh.face(colors[k % 4], base, tip, right);
          mesh.face(colors[k % 4], base, right, tip);
          if (rand() < .082) mesh.box(tip[0], tip[1], tip[2], .034, .02, .034, 0xffda74);
        }
      }
    }
  }
  return rocks;
}

const cedar = 0x855738, wood = 0xae8054, lightWood = 0xd0af7d, rust = 0xb44b34, steel = 0x364943;
function workshop(solids, trim, heightAt) {
  const cx = -13.2, cz = 24.85, y = heightAt(cx, cz);
  // Four posts with a clear bay between. Open faces let the truck back in.
  for (const dx of [-1.8, 1.8]) {
    for (const dz of [-1.43, 1.43]) {
      const x = cx + dx, z = cz + dz, gy = heightAt(x, z);
      solids.box(x, (gy + y + 1.94) / 2, z, .14, y - gy + 2.34, .14, cedar);
      solids.box(x, gy + .06, z, .24, .29, .24, 0x787666);
      trim.box(x, y + 1.6, z, .166, .18, .166, steel);
    }
    trim.box(cx + dx, y + 1.99, cz, .18, .14, 3.36, wood);
    solids.box(cx + dx * .59, y + 2.35, cz, 2.16, .1, 3.6, rust, 0, -.68 * Math.sign(dx));
    for (let i = -7; i <= 7; i++) {
      trim.box(cx + dx * .59, y + 2.407, cz + i * .25, 2.16, .026, .028, 0xd86944, 0, -.68 * Math.sign(dx));
    }
  }
  trim.box(cx, y + 2.72, cz, .16, .14, 3.72, 0x863929);
  for (const side of [-1, 1]) {
    trim.box(cx, y + 1.97, cz + side * 1.45, 4, .16, .16, cedar);
    trim.box(cx, y + 2.24, cz + side * 1.45, .13, .57, .14, wood);
    for (const sign of [-1, 1]) trim.box(cx + sign * 1.46, y + 1.7, cz + side * 1.43, .69, .125, .1, wood, 0, -.57 * sign);
  }
  // Tool rack with a blue work bench, uprights, red drawer cabinet and tread stack.
  const x = cx - 1.55;
  solids.box(x, y + .73, cz, .13, 1.79, 2.9, cedar);
  for (let i = -6; i <= 6; i++) trim.box(x + .068, y + .78, cz + i * .214, .04, 1.57, .2, i % 2 ? wood : 0xb18a60);
  solids.box(x + .35, y + .72, cz, .6, .09, 2.38, steel);
  for (const dz of [-1.1, 1.1]) solids.box(x + .54, y + .32, cz + dz, .07, .82, .07, 0x426661);
  solids.box(x + .34, y + .31, cz + .58, .48, .68, .76, rust);
  for (let i = 0; i < 4; i++) trim.box(x + .59, y + .56 - i * .14, cz + .58, .025, .037, .54, 0xe4cfad);
  for (const [offset, color] of [[-.58, rust], [.6, 0x537c71]]) {
    trim.box(x + .34, y + .86, cz + offset, .26, .2, .46, color);
    trim.box(x + .34, y + .95, cz + offset, .275, .05, .48, steel);
    trim.box(x + .34, y + 1, cz + offset, .04, .06, .19, 0xc0b799);
  }
  for (const [tx, tz, n] of [[cx - 1.18, cz - 1.93, 3], [cx - .62, cz - 1.83, 2]]) {
    for (let i = 0; i < n; i++) {
      const ty = heightAt(tx, tz) + i * .16;
      solids.lathe(tx, ty, tz, 12, .16, 0x343938, [[-.01, .226, .226], [.02, .25, .25],
        [.134, .25, .25], [.16, .226, .226]]);
      trim.lathe(tx, ty + .16, tz, 12, .16, 0x232c29, [[0, .126, .126], [.007, .12, .12]]);
    }
  }
}

function stocks(solids, trim, heightAt) {
  // Lumber berth north of the driveable raised apron.
  for (const [x, z, layers] of [[-30.8, -22.66, 3], [-27, -22.66, 2]]) {
    const heights = [-1.7,0,1.7].flatMap(u => [-.65,.65].map(v => heightAt(x + u, z + v)));
    const y = Math.max(...heights), bottom = Math.min(...heights) - .05;
    solids.box(x, (y + bottom) / 2, z, 3.42, y - bottom, 1.31, 0x8d806c);
    for (let level = 0; level < layers; level++) {
      for (const sign of [-1, 1]) {
        const py = y + .075 + level * .33;
        solids.box(x + sign * 1.03, py, z, .16, .16, 1.28, cedar);
      }
      for (let k = -2; k <= 2; k++) {
        const length = 3.16 + Math.cos(k + level) * .15;
        const py = y + .242 + level * .33, pz = z + k * .216;
        solids.box(x, py, pz, length, .168, .2, level % 2 ? 0xb08761 : wood);
        trim.box(x - length / 2, py, pz, .016, .163, .196, lightWood);
        trim.box(x + length / 2, py, pz, .016, .163, .196, lightWood);
      }
    }
    for (const dx of [-.84, .84]) trim.box(x + dx, y + layers * .17, z, .05, layers * .34, 1.1, 0x476454);
  }
}

function bridge(solids, trim) {
  for (const z of [10.95, 13.05]) {
    const finish = solids.track('rail', trim);
    solids.box(29, .375, z, 6, .114, .119, 0x8e3825);
    solids.box(29, .73, z, 6.12, .08, .095, 0xd34e35);
    for (let i = 0; i <= 6; i++) {
      const x = 26 + i;
      solids.box(x, .525, z, .119, .485, .119, 0xbc3825);
      trim.box(x, .81, z, .146, .087, .146, 0x4e3a2c);
      trim.box(x, .864, z, .108, .033, .108, 0xf6c974);
      if (i < 6) trim.box(x + .5, .557, z, .94, .044, .037, 0xb4402f, 0, i % 2 ? .267 : -.267);
    }
    finish();
  }
}

function pennant(solids, trim, x, y, z, height, color) {
  const finish = solids.track('pennant', trim);
  solids.lathe(x, y, z, 7, 0, 0x614738, [[-.1, .049, .049], [height, .037, .037]]);
  trim.box(x, y + height, z, .1, .082, .1, 0xffdea0);
  const point = (u, v) => [x + u * height * .406, y + height * (.965 - .226 * v + .03 * Math.sin(u * TAU)),
    z + .125 * Math.sin(u * TAU)];
  for (let i = 0; i < 6; i++) {
    const u = i / 6, v = (i + 1) / 6;
    const a = point(u, u * .38), b = point(u, 1 - u * .38);
    const c = point(v, 1 - v * .38), d = point(v, v * .38);
    const tint = i === 1 ? 0xffedc0 : color;
    trim.face(tint, a, b, c, d);
    trim.face(tint, d, c, b, a);
  }
  finish();
}

// Each face uses the same texture atlas on both sides of the board.
// Only the support reaches the ground. Its collision stays outside the driving corridor.
function signposts(solids, trim, labels, heightAt, directionSigns) {
  function sign(id, text, x, z, yaw = 0, y0 = .81, arrow = 0) {
    if (arrow && !directionSigns) return;
    const finish = solids.track('sign', trim);
    const y = heightAt(x, z) + y0;
    if (!labels.some(label => label.x === x && label.z === z)) {
      solids.box(x, y - y0 / 2, z, .107, y0 + .4, .107, cedar, yaw);
      trim.box(x, y + .18, z, .15, .08, .15, 0xe3bd72, yaw);
    }
    solids.box(x, y, z, 1.17, .326, .13, 0x624631, yaw);
    labels.push({ id, text, x, y, z, yaw, arrow, part:finish() });
  }
  sign('A', '松棚营地', -10.91, 26.27, Math.PI / 2);
  sign('B', '三浪坡', -9, 17.14, .11, .94, -1);
  sign('D', '采石碗坑', -9, 17.14, .11, .59, 1);
  sign('C', '黄沙回头湾', -28.2, 9.53, 1.44);
  sign('D', '采石碗坑', 3.4, 1.73);
  sign('E', '红桥溪床', 25.38, 9.83, -1.25);
  sign('F', '松根石阶', 21.25, -15.21);
  sign('G', '风旗山脊', -5.5, -22.1, -1.15);
  sign('H', '旧料台', -27.81, -14.37, -.45);
  sign('C', '黄沙回头湾', -15.53, 4.5, 0, .95, -1);
  sign('D', '采石碗坑', -15.53, 4.5, 0, .59, 1);
  sign('E', '红桥溪床', 15.51, 9.71, -.62, .94, 1);
  sign('F', '松根石阶', 15.51, 9.71, -.62, .59, -1);
}

export function buildSongxiArt(heightAt, distance, paths, {directionSigns = true} = {}) {
  const random = parkRandom(42893);
  const edge = batch('Songxi horizon', { shadows: false });
  const solids = batch('Songxi solids', { solid: true });
  const trims = batch('Songxi carpentry');
  const verge = batch('Songxi roadside', { shadows: false });
  const stoneMesh = batch('Songxi roadside rocks', { solid:true, shadows:false });
  stoneMesh.surface = rockSurface;
  const groves = new Map();
  function grove(x, z) {
    const key = Math.floor((x + 48) / 24) + '-' + Math.floor((z + 36) / 18);
    if (!groves.has(key)) groves.set(key, batch('Songxi grove ' + key));
    return groves.get(key);
  }
  surround(edge, heightAt, random);
  woodland(grove, solids, heightAt, distance, random);
  const rocks = verges(verge, stoneMesh, heightAt, distance, paths, random);
  // Fixed walls, beams, roof and lumber stay opaque. Keep their separate
  // bounds so the open workshop bay remains open to the camera as well.
  const fixed = { ...solids };
  for (const method of ['box', 'lathe']) fixed[method] = (...args) => {
    const finish = solids.track('wall');
    solids[method](...args);
    finish();
  };
  workshop(fixed, trims, heightAt);
  bridge(solids, trims);
  stocks(fixed, trims, heightAt);
  const labels = [];
  signposts(solids, trims, labels, heightAt, directionSigns);
  for (const [x, z, h, color] of [[-4.4, -26.92, 3.9, 0xd33e22], [-2.44, -26.33, 3.22, 0xf2b33c],
    [-21.85, 16.14, 1.41, 0xd74b2b], [-21.85, 10.54, 1.41, 0xd74b2b],
    [-6.48, 4.9, 1.45, 0x21665a], [14.63, 9.62, 1.45, 0x21665a]]) {
    pennant(solids, trims, x, heightAt(x, z), z, h, color);
  }
  for (const [x, z, h] of [[-22.6, 11, 3.6], [-23.2, 12.26, 2.52], [-22.8, 18.03, 4],
    [-12, 3.02, 3.55], [-10.08, 3.1, 2.56], [25.45, -8.65, 3.46], [25.93, -9.17, 4.27]]) {
    tree(grove(x, z), solids, random, x, heightAt(x, z), z, h, true);
  }
  return { labels, rocks, batches: [edge, solids, trims, verge, stoneMesh, ...groves.values()] };
}


