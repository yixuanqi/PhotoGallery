import { bollards, seat } from '../drive.js';

// One scuffed transfer for the whole dock. The canvas Y axis corresponds
// to world +Z, so engraved fittings share the same origins as the props.
export function installInlay(scene) {
  const sheet = document.createElement('canvas');
  sheet.width = 1920;
  sheet.height = 1280;
  const c = sheet.getContext('2d');
  c.setTransform(64, 0, 0, 64, 960, 640);
  const tau = Math.PI * 2;
  const green = '#123e40', dark = '#3d3227', bronze = '#825632', bone = '#fff1bf';

  function stroke(color, alpha, width, ticks = []) {
    c.setLineDash(ticks);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.globalAlpha = alpha;
    c.stroke();
  }
  function line(points, ...style) {
    c.beginPath();
    for (const [x, z] of points) c.lineTo(x, z);
    stroke(...style);
  }
  function arc(r, ...style) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    stroke(...style);
  }
  function block(x, z, w, h, color, alpha) {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, z, w, h);
  }

  // Twin rails and faded direction stencils. Leave the centre clear at
  // each pressure plate, including the silencer on the west of the dial.
  for (const s of [-1, 1]) {
    block(-14.5, 1.1 * s, 18.64, s * 0.285, green, 0.17);
    line([[-14.5, s*1.095], [4.14, s*1.095]], green, 0.42, 0.042);
    line([[-14.5, s*1.39], [4.14, s*1.39]], bronze, 0.48, 0.052);
    line([[-14.5, s*1.241], [4.14, s*1.241]], bone, 0.58, 0.064, [0.42, 0.23]);
    for (const x of [-10, -6, 1, 4]) {
      for (const d of [-1, 1]) {
        const a = x + 0.83 * d;
        line([[a-0.29*d, s*0.85], [a, s*0.85], [a, s*0.54]], green, 0.38, 0.074);
        block(a-0.055, s*1.1, 0.11, s*0.28, bronze, 0.69);
      }
    }
    for (const x of [-13, -8, -3.45, 2.5]) {
      for (const offset of [-0.145, 0.145]) {
        const a = x + offset;
        line([[a-0.125, s*0.31], [a+0.109, 0]], bone, 0.55, 0.118);
      }
    }
    // Engraved perimeter and rows of small registration marks.
    line([[-14.3, s*1.68], [-14.3,s*8.63], [-13.68,s*9.25],
      [13.68,s*9.25], [14.3,s*8.63], [14.3,s*1.68]], green, 0.31, 0.085);
    line([[-13.65,s*9.04],[13.65,s*9.04]], bone, 0.44, 0.115, [0.33,0.19]);
  }

  for (const { x, z, r } of bollards) {
    c.save();
    c.translate(x, z);
    const side = Math.sign(z);
    const length = 9.23 - Math.abs(z);
    block(-0.15, 0.84 * side, 0.3, side*(length-0.84), bronze, 0.19);
    for (const d of [-1, 1]) {
      line([[0.15*d,0.84*side],[0.15*d,length*side]], green, 0.38, 0.04);
    }
    arc(r+0.087, dark, 0.5, 0.18);
    arc(r+0.142, bone, 0.55, 0.038);
    arc(r+0.247, green, 0.38, 0.046);
    arc(r+0.324, bone, 0.63, 0.079, [0.24, tau*(r+0.324)/12-0.24]);
    for (let i=0;i<8;i++) {
      c.rotate(tau/8);
      block(-0.043, r+0.054, 0.086, 0.086, dark, 0.62);
    }
    c.restore();
  }

  // Concentric marks of an old tide clock. The dial is broken at the
  // approach, keeping both the last switch and the silencer legible.
  c.save();
  c.translate(seat.x, seat.z);
  arc(1.55, green, 0.25, 0.57);
  arc(1.875, dark, 0.51, 0.051);
  arc(1.81, bone, 0.54, 0.033);
  arc(1.58, green, 0.39, 0.15, [0.13,tau*1.58/32-0.13]);
  const gap = 0.33;
  for (const [r,w,color,alpha] of [[4.18,0.41,green,0.2], [3.96,0.06,dark,0.52],
    [4.37,0.072,green,0.46], [4.29,0.033,bone,0.53], [3.67,0.043,bronze,0.45]]) {
    c.beginPath();
    c.arc(0, 0, r, -Math.PI+gap, Math.PI-gap);
    stroke(color,alpha,w);
  }
  for (let i=0;i<96;i++) {
    c.rotate(tau/96);
    if (i >= 18 && i <= 28) continue;
    const major = (i+1)%8 === 0;
    block(major?-0.06:-0.021, 4.025, major?0.12:0.042, major?0.238:0.115, major?dark:bone, 0.58);
    if ((i+1)%3 === 0) block(-0.095,4.397,0.19,0.125,green,0.33);
    if (major) {
      line([[-0.132,3.63],[0,3.28],[0.132,3.63]], green, 0.32, 0.065);
      line([[0,2.02],[0,3.12]], bronze, 0.34, 0.045);
    }
  }
  c.restore();

  // Wear follows the grain. Keep it deterministic across reloads.
  let seed = 103;
  const rand = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
  c.globalCompositeOperation = 'destination-out';
  for (let i=0;i<28000;i++)
    block(rand()*30-15, rand()*20-10, 0.015+rand()**4*0.28, 0.01+rand()*0.042, dark, 0.25+rand()*0.72);

  const texture = new THREE.CanvasTexture(sheet);
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30,20), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false,
  }));
  mesh.name = 'harbor-inlay';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = -2;
  scene.add(mesh);
  return mesh;
}
