import { add, batch, color, group, mat as M } from './kit.js';
import { bayHeight } from './bay.js';

const paints = [color(0xe94e38), color(0xf473a4), color(0x23a892)];
const gold = color(0xffb736);
const cream = color(0xfff5cc);
const porcelain = color(0xffffff);
porcelain.vertexColors = true;
const halfPi = Math.PI / 2;

// The flared lip, a hollow interior and a rolled rim catch the sun on different
// parts of the swing. All three colours share this bell profile.
const cup = new THREE.LatheGeometry([
  [0.01, -0.57], [0.39, -0.73], [0.62, -1.37], [0.71, -1.37], [0.72, -1.29],
  [0.59, -1.14], [0.56, -0.82], [0.49, -0.62], [0.32, -0.45], [0.13, -0.38], [0, -0.38],
].map(([r, y]) => new THREE.Vector2(r, y)), 24);
const rim = new THREE.TorusGeometry(1, 0.06, 6, 24);
const hoop = new THREE.TorusGeometry(1, 0.18, 6, 16);

// Keep each moving enamel ornament to one draw, including its painted details.
function enamel(root) {
  const positions = [], normals = [], colors = [], indices = [];
  for (const part of root.children) {
    part.updateMatrix();
    const geo = part.geometry.clone().applyMatrix4(part.matrix);
    const start = positions.length / 3;
    positions.push(...geo.attributes.position.array);
    normals.push(...geo.attributes.normal.array);
    for (const j of geo.index.array) indices.push(start + j);
    const { r, g, b } = part.material.color;
    for (let j = 0; j < geo.attributes.position.count; j++) colors.push(r, g, b);
    geo.dispose();
  }
  root.clear();
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  for (const [name, data] of Object.entries({ position: positions, normal: normals, color: colors }))
    geo.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
  return add(root, geo, porcelain, 0, 0, 0, 1, 1, 1);
}

function bell(arm, paint, i) {
  const body = group(arm);
  add(body, 'post', M.brown, 0, -0.14, 0, 0.032, 0.28, 0.032);
  add(body, hoop, gold, 0, -0.26, 0, 0.145, 0.145, 0.145);
  add(body, cup, paint, 0, 0, 0, 1, 1, 1);
  add(body, rim, gold, 0, -1.343, 0, 0.718, 0.718, 0.78, 0, halfPi);
  add(body, rim, cream, 0, -1.193, 0, 0.64, 0.64, 0.43, 0, halfPi);
  add(body, 'oval', cream, -0.31, -0.64, 0.336, 0.064, 0.15, 0.077, -0.54);
  add(body, 'bud', cream, 0.36, -0.87, 0.438, 0.05, 0.05, 0.05);
  // A scarf knot, blossom and sprout echo the ducklings' accessories.
  if (i === 0) {
    for (const s of [-1, 1])
      add(body, 'oval', cream, s * 0.13, -0.909, 0.547, 0.141, 0.101, 0.064, s * 0.28);
  } else if (i === 1) {
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * 0.4;
      add(body, 'bud', cream, 0.143 * Math.sin(a), -0.9 + 0.143 * Math.cos(a), 0.54, 0.1, 0.105, 0.078, -a);
    }
  } else {
    for (const s of [-1, 1])
      add(body, 'oval', cream, s * 0.133, -0.867, 0.544, 0.173, 0.082, 0.085, s * 0.62);
  }
  add(body, 'bud', gold, 0, -0.941, 0.615, 0.085, 0.085, 0.064);
  enamel(body);

  // Hang the paper strip from a second pivot, free to lag behind the cup.
  const sail = group(body, 0, -1.34, 0);
  add(sail, 'post', M.brown, 0, -0.31, 0, 0.026, 0.62, 0.026);
  add(sail, 'oval', gold, 0, -0.128, 0, 0.164, 0.164, 0.164);
  add(sail, 'box', paint, 0, -0.928, 0, 0.374, 0.81, 0.043);
  add(sail, 'box', cream, 0, -1.205, 0, 0.38, 0.071, 0.055);
  add(sail, 'box', cream, 0, -0.81, 0, 0.159, 0.159, 0.052, Math.PI / 4);
  enamel(sail);

  const side = group(arm);
  for (const s of [-1, 1]) {
    const x = s * 1.183, top = s * 0.173 - 0.39;
    add(side, 'post', M.brown, x, (top - 0.2) / 2, 0, 0.02, 0.2 - top, 0.02);
    add(side, cup, gold, x, top, 0, 0.4, 0.4, 0.4);
    add(side, rim, cream, x, top - 0.54, 0, 0.29, 0.29, 0.31, 0, halfPi);
    add(side, 'bud', paint, x, top - 0.635, 0, 0.11, 0.133, 0.11);
  }
  enamel(side);
  return { body, sail, side };
}

function note(root, paint) {
  const song = group(root);
  for (const [ink, z, extra] of [[cream, 0, 0.047], [paint, 0.055, 0]]) {
    add(song, 'oval', ink, -0.09, -0.185, z, 0.172 + extra, 0.112 + extra, 0.042, 0.35);
    add(song, 'box', ink, 0.041, 0.028, z, 0.076 + extra * 2, 0.468 + extra * 2, 0.048);
    add(song, 'oval', ink, 0.161, 0.193, z, 0.166 + extra, 0.064 + extra, 0.046, -0.57);
  }
  const mesh = enamel(song);
  mesh.castShadow = mesh.receiveShadow = false;
  song.rotation.x = -0.46;
  return song;
}

function frame(poles, x, y, paint) {
  const z = -15.9;
  add(poles, 'post', M.stairStone, x, y + 0.16, z, 0.42, 0.4, 0.42);
  add(poles, 'post', M.woodWarm, x, y + 3.15, z, 0.16, 6.3, 0.16);
  for (const h of [0.48, 1.2, 5.9, 6.27]) {
    add(poles, 'post', M.hullCream, x, y + h, z, 0.191, 0.115, 0.191);
  }
  add(poles, 'oval', paint, x, y + 6.43, z, 0.217, 0.213, 0.217);
  add(poles, 'box', M.boards, x, y + 5.09, z + 1.08, 0.187, 0.178, 3.07, 0, -Math.PI / 4);
  add(poles, 'box', M.woodWarm, x, y + 6.2, -13.04, 0.194, 0.213, 6.36);
  add(poles, 'post', M.brown, x, y + 6.176, -10.3, 0.123, 2.78, 0.123, halfPi);
  for (const s of [-1, 1]) {
    add(poles, 'oval', M.accentYellow, x + s * 1.41, y + 6.176, -10.3, 0.151, 0.16, 0.16);
  }
}

// A twinkling gold crest stays on the beam after discovery. Short bursts
// of petals and a rising note make each strike legible even with sound off.
function flourish(arm, paint) {
  const crest = group(arm, 0, 0.16, 0.22);
  for (let i = 0; i < 4; i++)
    add(crest, 'bud', gold, 0, 0, 0, 0.121, i % 2 ? 0.303 : 0.467, 0.101, i * Math.PI / 4);
  add(crest, 'oval', cream, 0, 0, 0.087, 0.154, 0.154, 0.075);
  enamel(crest);
  const song = note(arm, paint);
  const petals = group(arm, 0, -1, 0);
  for (let j = 0; j < 14; j++) {
    const a = j * Math.PI / 7;
    const r = 0.73 + (j % 3) * 0.173;
    add(petals, 'bud', [cream, paint, gold][j % 3],
      r * Math.cos(a), r * Math.sin(a), 0.28 * Math.sin(j * 3), 0.058, 0.11, 0.05, a);
  }
  enamel(petals).castShadow = false;
  return (age) => {
    crest.visible = age >= 0;
    petals.visible = song.visible = age >= 0 && age < 1.45;
    const t = Math.min(1, age / 1.45);
    crest.scale.setScalar(1 + 0.25 * Math.sin(Math.PI * t));
    if (!petals.visible) return;
    petals.position.y = -1 + t * (1.6 - 2 * t);
    petals.rotation.z = t;
    petals.scale.setScalar(0.86 + 1.35 * Math.sin(Math.PI * t ** 0.7));
    song.position.set(0.78 + 0.54 * t, -1.54 + 2.64 * t, 0.75);
    song.scale.setScalar(1.89 * Math.sin(Math.PI * t));
  };
}

export function bayBells(root, level) {
  const poles = group(root);
  const chimes = level.bells.map((x, i) => {
    const y = bayHeight(x, -15.9);
    const paint = paints[i];
    frame(poles, x, y, paint);
    const arm = group(root, x, y + 6.07, -10.3);
    const { body, sail, side } = bell(arm, paint, i);
    body.name = 'wind-chime-' + i;
    const sparkle = flourish(arm, paint);
    const reply = note(root, paint);
    return (g) => {
      const t = g.time, hit = g.puzzle.rings[i];
      const age = hit >= 0 ? t - hit : -1;
      const gust = age >= 0 ? Math.exp(-age * 1.93) : 0;
      const wind = Math.sin(2.63 * t + i);
      body.rotation.z = 0.054 * wind + gust * 0.302 * Math.sin(age * 12);
      side.rotation.z = 0.021 * wind + gust * 0.171 * Math.sin(age * 16);
      sail.rotation.z = 0.195 * Math.sin(3.13 * t + i) + gust * 0.48 * Math.sin(age * 14);
      sail.rotation.y = 0.33 * wind;
      sparkle(age);
      const duck = g.ducks[i];
      reply.visible = duck.sing > 0;
      if (reply.visible) {
        const beat = Math.sin(t * 9 - i);
        reply.position.set(duck.x + 0.09 * beat, duck.y + 1.61 + 0.13 * beat, duck.z);
        reply.rotation.z = beat * 0.18;
        reply.scale.setScalar(duck.sing * 1.22);
      }
    };
  });
  batch(poles);
  return (g) => chimes.forEach((animate) => animate(g));
}
