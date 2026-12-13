import { songxiHeightAt } from '../songxi-terrain.js';

const ink = '#102c2c', cream = '#fff6d5', gold = '#ffbf13', fire = '#fc5529';
const pole = [16, 960, 0, 0], white = [80, 960, 0, 0], yellow = [144, 960, 0, 0];

// One locally painted atlas. Rows 0/1 hold the normal and leading gate flags.
function paintAtlas(pc, app, gates) {
  if (gates.length>12) throw new RangeError('Gate flag atlas holds at most 12 gates');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  function rect(color, ...args) {
    ctx.fillStyle = color;
    ctx.fillRect(...args);
  }
  function label(text, color, x, y, size, width) {
    ctx.fillStyle = color;
    ctx.font = '900 ' + size + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, width);
  }
  function chevron(x, y, color, size) {
    ctx.beginPath();
    for (const [a,b] of [[0,-1],[.69,-1],[1.5,0],[.69,1],[0,1],[.81,0]])
      ctx.lineTo(x + size * a, y + size * b);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function checks(x, y, step, cols, rows) {
    rect(ink, x, y, step * cols, step * rows);
    for (let j = 0; j < rows; j++) for (let k = j % 2; k < cols; k += 2)
      rect(cream, x + step * k, y + step * j, step, step);
  }
  let splitNumber = 0;
  for (const [i, g] of gates.entries()) {
    if (g.kind === 'split') splitNumber++;
    for (const active of [0,1]) {
      ctx.save();
      ctx.translate(84 * i, 256 * active);
      const grid = g.kind === 'grid', split = g.kind === 'split' || g.kind === 'entry';
      if (g.kind === 'finish') {
        checks(0, 0, 28, 3, 9);
        rect(fire, 0, 240, 84, 16);
      } else if (grid) {
        rect(fire, 0, 0, 84, 256);
        checks(0, 0, 21, 4, 2);
        rect(ink, 0, 240, 84, 16);
        ctx.translate(42, 141);
        ctx.rotate(-Math.PI / 2);
        label('START', cream, 0, 2, 55, 172);
      } else {
        const tone = active ? ink : cream;
        rect(active ? gold : ink, 0, 0, 84, 256);
        rect(active ? ink : gold, 0, 0, 84, split ? 68 : 36);
        if (split) label(g.kind === 'entry' ? 'IN' : 'S'+splitNumber, active ? gold : ink, 42, 38, 54, 68);
        label(g.id.slice(-2), tone, 42, 106, 68, 70);
        ctx.translate(42, 157);
        ctx.rotate(Math.PI / 2);
        for (const x of [0, 34]) chevron(x, 0, tone, 29);
      }
      ctx.restore();
    }
  }
  rect(ink, 0, 512, 1024, 192);
  for (const x of [0,512]) {
    rect(cream, x + 7, 519, 498, 178);
    rect(gold, x + 12, 524, 488, 168);
  }
  for (const x of [47, 193, 339, 709, 855]) chevron(x, 608, ink, 78);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(564, 672);
  ctx.arc(610, 602, 46, Math.PI, 2 * Math.PI);
  ctx.lineTo(656, 632);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(613, 625);
  ctx.lineTo(699, 625);
  ctx.lineTo(656, 676);
  ctx.fill();
  rect(ink, 0, 720, 1024, 192);
  rect(gold, 0, 720, 1024, 12);
  rect(fire, 0, 900, 1024, 12);
  for (const x of [0, 814]) checks(x, 732, 42, 5, 4);
  label('FINISH', cream, 512, 826, 156, 528);
  for (const [i, color] of [ink, cream, gold].entries()) rect(color, i * 64, 928, 64, 96);
  const atlas = new pc.Texture(app.graphicsDevice, {
    name:'Rally signage', mipmaps:true, anisotropy:8, flipY:false,
    addressU:pc.ADDRESS_CLAMP_TO_EDGE, addressV:pc.ADDRESS_CLAMP_TO_EDGE
  });
  atlas.setSource(canvas);
  return atlas;
}

export function createStageMarkers(pc, app, parent, stage) {
  const atlas = paintAtlas(pc, app, stage.gates);
  const material = new pc.StandardMaterial();
  material.diffuseMap = material.emissiveMap = atlas;
  material.diffuse.set(.52, .52, .52);
  material.emissive.set(.75, .75, .75);
  material.gloss = .02;
  material.update();
  const mesh = new pc.Mesh(app.graphicsDevice);
  const positions = [], indices = [], uv = [], flags = [], blockers = [];
  function blocker(start, p, dir, offset, radius, bottom, top) {
    blockers.push({ start, end:indices.length, hidden:false, bottom, top, radius,
      x:p.x-offset*dir.dz, z:p.z+offset*dir.dx });
  }
  function quad(points, [u,v,w,h]) {
    const i = positions.length / 3;
    for (const point of points) positions.push(...point);
    indices.push(i, i+1, i+2, i, i+2, i+3);
    uv.push(u/1024, (v+h)/1024, (u+w)/1024, (v+h)/1024, (u+w)/1024, v/1024, u/1024, v/1024);
  }
  function post(p, top, r) {
    const rim = [[-r,-r],[-r,r],[r,r],[r,-r],[-r,-r]].map(([a,b]) =>
      [p.x+a, songxiHeightAt(p.x+a, p.z+b), p.z+b]);
    const cap = rim.map(([x,,z]) => [x, top, z]);
    for (let i = 0; i < 4; i++) quad([rim[i], rim[i+1], cap[i+1], cap[i]], pole);
    quad(cap.slice(0,4), yellow);
  }
  function across(p, dir, u, y) {
    return [p.x - u * dir.dz, y, p.z + u * dir.dx];
  }
  function sign(p, dir, left, right, low, high, tile) {
    const face = [across(p, dir, left, low), across(p, dir, right, low),
      across(p, dir, right, high), across(p, dir, left, high)];
    quad(face, tile);
    // Do not mirror the directions from an adjacent return lane.
    quad(face.reverse(), pole);
  }
  function paint(p, points, color) {
    quad(points.map(([u,v]) => {
      const x = p.x - u * p.dz + v * p.dx, z = p.z + u * p.dx + v * p.dz;
      return [x, songxiHeightAt(x,z) + .006, z];
    }), color);
  }
  for (const [i, gate] of stage.gates.entries()) {
    const split = gate.kind === 'split' || gate.kind === 'entry', grid = gate.kind === 'grid';
    if (gate.kind === 'finish') {
      // Keep the lintel above the moving camera. Close and stationary, the
      // matching checkered uprights still identify the finish at road level.
      const top = Math.max(...gate.edges.map(p => p.y)) + 1.41;
      for (const [side, p] of gate.edges.entries()) {
        const first = indices.length;
        post(p, top + .04, .034);
        sign(p, gate, side ? .03 : -.31, side ? .31 : -.03, p.y + .12, top - .38,
          [i * 84 + 3, 3, 78, 250]);
        blocker(first, p, gate, side ? .14 : -.14, .18, p.y, top + .04);
      }
      const front = { x:gate.x - .035 * gate.dx, z:gate.z - .035 * gate.dz };
      const first = indices.length;
      sign(front, gate, -.84, .84, top - .31, top, [3,723,1018,186]);
      blocker(first, front, gate, 0, .84, top - .31, top);
    } else {
      const height = grid || split ? .82 : .63;
      const width = grid || split ? .235 : .168;
      for (const [side, p] of gate.edges.entries()) {
        const first = indices.length;
        post(p, p.y + height + .03, .014);
        const tile = [i * 84 + 3, 3, 78, 250];
        flags.push({ id:gate.id, start:uv.length, v:tile[1], h:tile[3] });
        sign(p, gate, side ? .011 : -width, side ? width : -.011, p.y + .14, p.y + height, tile);
        blocker(first, p, gate, (side ? .5 : -.5) * width, width * .5 + .02, p.y, p.y + height + .03);
      }
    }
    if (grid || gate.kind === 'entry' || gate.kind === 'finish') {
      const step = 2 * gate.halfWidth / 16;
      for (let i = 0; i < 16; i++) {
        const u = i * step - gate.halfWidth;
        for (const v of [-step, 0]) paint(gate, [[u,v],[u+step,v],[u+step,v+step],[u,v+step]],
          (i % 2 === 0) === (v === 0) ? white : pole);
      }
    }
  }
  for (const [s, turn, hairpin] of stage.turns) {
    const first = indices.length;
    const apex = stage.at(s), dir = stage.at(s - .63);
    const x = apex.x + 1.35 * turn * apex.dz, z = apex.z - 1.35 * turn * apex.dx;
    const low = songxiHeightAt(x,z) + .18;
    for (const u of [-.32,.32]) {
      const [a,,b] = across({ x,z }, dir, u, 0);
      post({ x:a, z:b }, low + .33, .014);
    }
    sign({ x:x - .02 * dir.dx, z:z - .02 * dir.dz }, dir, -.48, .48, low, low+.36,
      [(hairpin ? 512 : 0) + (turn > 0 ? 2 : 510), 514, turn * 508, 188]);
    blocker(first, { x,z }, dir, 0, .49, low - .18, low + .36);
    // Compact ground marks carry the direction through forks and blind hairpins.
    for (const d of [-.6,.15,.9]) {
      const p = stage.at(s + d);
      for (const side of [-1,1]) {
        const u = side * .25;
        const points = [[0,.05],[u,-.15],[u,-.025],[0,.175]];
        paint(p, side > 0 ? points : points.reverse(), white);
      }
    }
  }
  mesh.setPositions(positions);
  mesh.setNormals(pc.calculateNormals(positions, indices));
  mesh.setIndices(indices);
  // A side-on look across the grid can put one flag directly over the car.
  // Mask only that sign's triangles, leaving paint and the far flag intact.
  // No physics proxy, camera movement or extra draw calls are needed.
  const visible = indices.slice();
  function updateSight(eye, car) {
    const dx = eye.x-car.x, dz = eye.z-car.z, d2 = Math.max(1e-6, dx*dx + dz*dz);
    let changed = false;
    for (const b of blockers) {
      const x = b.x-car.x, z = b.z-car.z;
      const t = Math.max(0, Math.min(1, (dx*x + dz*z) / d2));
      const u = x - t*dx, v = z - t*dz;
      // Project a 0.54 m chassis envelope onto the narrowing viewing cone.
      const radius = b.radius + .27 * (1-t);
      const y = car.y + (eye.y-car.y)*t;
      const hidden = u*u + v*v < radius*radius && y + .12*(1-t) >= b.bottom && y - .1*(1-t) <= b.top;
      if (b.hidden === hidden) continue;
      b.hidden = hidden;
      for (let i = b.start; i < b.end; i++) visible[i] = hidden ? 0 : indices[i];
      changed = true;
    }
    if (changed) {
      mesh.setIndices(visible);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
    }
  }
  let current;
  function setNext(id) {
    if (current === id) return;
    current = id;
    for (const f of flags) {
      const v = (f.v + (f.id === id ? 256 : 0)) / 1024;
      uv[f.start+1] = uv[f.start+3] = v + f.h / 1024;
      uv[f.start+5] = uv[f.start+7] = v;
    }
    mesh.setUvs(0, uv);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
  }
  setNext(stage.gates[stage.flyingStart ? 0 : 1].id);
  const node = new pc.Entity(stage.badge.replaceAll(' ','')+' course markers', app);
  node.addComponent('render', { meshInstances:[new pc.MeshInstance(mesh, material, node)], castShadows:true });
  parent.addChild(node);
  return {
    setNext, updateSight,
    destroy() {
      node.destroy();
      material.destroy();
      atlas.destroy();
    }
  };
}
