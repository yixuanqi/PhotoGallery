// Metres, +Y up. Yaw 0 points along +Z. A gate's normal is the required travel direction.
const line = (x, z, nx, nz, halfWidth, label) => {
  const length = Math.hypot(nx, nz);
  return { x, z, nx: nx/length, nz: nz/length, halfWidth, label };
};
export const BAY = { minX: -2.75, maxX: -1.25, minZ: .51, maxZ: 1.49 };
export const STOP = { minX: 9, maxX: 11, minZ: -19, maxZ: -16 };
export const LIMIT = 1.8;
const radius = 1.38, spacing = 1.8;
const tangent = Math.acos(-radius/spacing);
const tangentYaw = Math.acos(radius/spacing);
const arc = (x,r,a,b) => Array.from({length:65},(_,i) => {
  const angle = a + (b-a)*i/64;
  return [x+r*Math.cos(angle),1+r*Math.sin(angle)];
});
const ring = [];
for (const d of [1,-1]) {
  for (let i = 0; i <= 4; i++) {
    const a = -Math.PI/2 + d * i * Math.PI/2;
    ring.push(line(1.8*Math.cos(a),1+1.8*Math.sin(a),-d*Math.sin(a),d*Math.cos(a),
      .84, (d>0?'顺时针':'逆时针') + (i ? ' · 第 ' + i + '/4 区' : ' · 通过起线')));
  }
}

export const SKILLS = Object.freeze({
  reverseBay: {
    map: 'park', title: '倒车入库', description: '前进越过横线，再让车尾先过库门。整车入框停稳半秒。',
    spawn: { x: -2, z: 1, yaw: 90 },
    camera: { position: [0,2.1,-5.3], target: [0,0,1] },
    gates: [line(1.5,1,1,0,.66,'前进穿过金色横线'),line(BAY.maxX,1,-1,0,.49,'按 S 倒车，车尾先过库门')],
    path: [[-2,1],[1.5,1]], box:BAY,
  },
  eight: {
    map: 'park', title: '双向八字', description: '从交叉点驶向第一圈，回到交叉点后反向绕第二圈。全程向前过线。',
    spawn: { x: -.7, z: 1-.7/Math.tan(tangentYaw), yaw: tangentYaw*180/Math.PI },
    camera: { position: [.78,4.2,-8.2], target: [.78,0,1] },
    centres: [[spacing,1],[-spacing,1]],
    gates: [line(0,1,1,0,1,'前进穿过中线，绕青色标记'),
      line(spacing,1+radius,1,0,.91,'青圈 · 远侧'),
      line(spacing+radius,1,0,-1,.91,'青圈 · 外侧'),
      line(spacing,1-radius,-1,0,.91,'青圈 · 近侧'),
      line(0,1,-1,0,1,'向前穿过中线，换到白圈'),
      line(-spacing,1+radius,-1,0,.91,'白圈 · 远侧'),
      line(-spacing-radius,1,0,-1,.91,'白圈 · 外侧'),
      line(-spacing,1-radius,1,0,.91,'白圈 · 近侧'),
      line(0,1,1,0,1,'前进回到中线')],
    path:[[0,1], ...arc(spacing,radius,tangent,-tangent),[0,1],
      ...arc(-spacing,radius,Math.PI-tangent,Math.PI+tangent),[0,1]],
  },
  circle: {
    map: 'park', title: '顺逆定圆', description: '顺时针、逆时针各一圈。第一圈后可离开圆环调头，重新正向过起线。',
    spawn: { x:-.6, z:-.8, yaw:90 },
    camera: { position:[0,3.2,-7.4], target:[0,0,1] },
    centres:[[0,1]], gates:ring, path:arc(0,1.8,-Math.PI/2,Math.PI*1.5)
  },
  escapePit: {
    map: 'songxi', title: '坑底脱困', description: '走西侧缓坡。可倒回重选路线，两轴稳定着地驶过坡顶。',
    spawn: { x:4,y:-.518,z:12,yaw:-90 },
    camera: { position:[.5,5,-1], target:[.5,0,12] },
    gates:[line(1,12,-1,0,1,'沿西侧缓坡驶出坑底'), line(-2,12,-1,0,1,'保持牵引，经过坡腰'),
      line(-5.35,12,-1,0,1,'整车越过坡顶线')],
    path:[[4,12],[-6.6,12]]
  },
  descent: {
    map:'songxi', title:'下坡控速', description:'风旗山脊东坡，限速 1.8 m/s。转弯前收油，入框按住空格。',
    spawn:{x:-4,y:4.282,z:-24,yaw:90},
    camera:{position:[4.4,14,-5],target:[1.5,3.4,-21.6]},
    gates:[line(-2,-24,1,0,1.1,'过线开始测速'),
      line(4,-24,1,0,1.1,'坡中保持低速'),
      line(8,-23,2,1,1.2,'弯前收油'),
      line(10,-21,1,3,1.2,'弯后对准停车框'),
      line(10,STOP.minZ,0,1,1,'保持低速驶入停车框')],
    path:[[-4,-24],[5,-24],[8,-23],[10,-21],[10,-17.5]], box:STOP
  }
});
