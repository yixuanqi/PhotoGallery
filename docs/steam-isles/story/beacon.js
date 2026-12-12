import { factions } from '../bay/expedition.js?v=0.12.0';
import { beaconRadius, captureSeconds, beamWidth } from '../bay/tides.js?v=0.12.0';

const tau = 2*Math.PI, slices = 180;

// RingGeometry maps its outer diameter to the full texture. Paint the
// golden fan once, facing east, in the same X-right / Z-down coordinates
// as the compass. The mesh clips the paint to the two scoring boundaries.
function lanternPaint() {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 512;
  const c = paper.getContext('2d'), r = beaconRadius, half = beamWidth/2;
  c.translate(256,256);
  c.scale(256/r,256/r);
  const light = c.createRadialGradient(0,0,2,0,0,r);
  light.addColorStop(0,'#fffde7eb');
  light.addColorStop(.62,'#ffe755c9');
  light.addColorStop(1,'#ffb627cd');
  c.fillStyle = light;
  c.fillRect(-r,-r,2*r,2*r);
  c.lineCap = c.lineJoin = 'round';
  function trim(outer,inner) {
    c.lineWidth = outer;
    c.strokeStyle = '#ce7415';
    c.stroke();
    c.lineWidth = inner;
    c.strokeStyle = '#fffde6';
    c.stroke();
  }
  for (const a of [-half,half]) {
    c.save();
    c.rotate(a);
    c.beginPath();
    c.moveTo(2,0);
    c.lineTo(r,0);
    trim(.35,.22);
    c.restore();
  }
  // Two forward chevrons on the leading side show the sweep direction
  // even during the five-second preview, when the beam is stationary.
  c.beginPath();
  c.arc(0,0,r-.52,-half+.08,half-.08);
  c.lineWidth = .065;
  c.strokeStyle = '#fff9bc';
  c.stroke();
  for (const a of [half-.3,half-.17]) {
    c.save();
    c.rotate(a);
    c.translate(r-.52,0);
    c.beginPath();
    c.moveTo(-.29,-.13);
    c.lineTo(0,.14);
    c.lineTo(.29,-.13);
    trim(.24,.135);
    c.restore();
  }
  c.fillStyle = '#fffde5';
  for (const [x,z,s] of [[3.23,-.7,.18],[4.06,1.09,.23],[4.85,-1.53,.26],[4.6,-1.96,.12]]) {
    c.beginPath();
    for (let i=0;i<8;i++) {
      const a = tau*i/8, arm = (i%2 ? .33 : 1)*s;
      c.lineTo(x+arm*Math.cos(a),z+arm*Math.sin(a)*1.32);
    }
    c.fill();
  }
  return new THREE.CanvasTexture(paper);
}

// Paint on the ground beneath the cars. The physical tower, its shadow
// and its collision shape stay in the static island mesh.
export function makeBeacon(play) {
  const root = new THREE.Group();
  root.name = 'lighthouse-capture';
  root.visible = false;
  play.add(root);
  function mesh(geometry,color,y,opacity=1) {
    const material = new THREE.MeshBasicMaterial({
      color,side:THREE.DoubleSide,opacity,transparent:opacity<1,depthWrite:opacity===1,
    });
    const item = new THREE.Mesh(geometry,material);
    item.position.y = y;
    root.add(item);
    return item;
  }
  function ring(inner,outer,y,color,opacity,arc=-tau) {
    const geometry = new THREE.RingGeometry(inner,outer,slices,1,tau/4,arc);
    return mesh(geometry.rotateX(-tau/4),color,y,opacity);
  }

  const r = beaconRadius;
  const wash = ring(2.08,r-.16,.034,0xffe477,.15);
  const glint = ring(2.08,r-.16,.04,0xfffcc4,.35,-.58);
  glint.renderOrder = 1;
  // After tipping the XY ring onto XZ, local -Y points south. Its middle
  // vertex faces east, so -angle about world Y follows the scoring arc.
  const fan = new THREE.RingGeometry(2.08,r,48,1,beamWidth/2,-beamWidth);
  const beam = mesh(fan.rotateX(-tau/4),0xffffff,.04,.9);
  beam.name = 'lighthouse-beam';
  beam.material.map = lanternPaint();
  beam.renderOrder = 1;
  ring(r-.17,r+.17,.045,0xfffae0,1);
  const track = ring(r-.11,r+.11,.05,0x83502e,1);
  const progress = ring(r-.105,r+.105,.056,0xffca3c,1);

  // A forked pennant on the existing roof finial can be read even when
  // several drivers cover the edge of the circle at once.
  mesh(new THREE.CylinderGeometry(.038,.047,1.18,8),0x814626,4.46);
  mesh(new THREE.SphereGeometry(.095,8,6),0xffce45,5.07);
  const flag = new THREE.Shape();
  flag.moveTo(0,0);
  flag.quadraticCurveTo(.74,.12,1.48,-.03);
  flag.lineTo(1.2,-.37);
  flag.lineTo(1.48,-.77);
  flag.quadraticCurveTo(.7,-.62,0,-.74);
  flag.closePath();
  const cloth = mesh(new THREE.ShapeGeometry(flag),0xfffae0,4.98);
  const inset = new THREE.Mesh(cloth.geometry,new THREE.MeshBasicMaterial({
    color:0xffce45,side:THREE.DoubleSide,
  }));
  inset.position.set(.066,-.078,.01);
  inset.scale.set(.865,.78,1);
  cloth.add(inset);

  return g=>{
    const b = g?.beacon;
    const preview = b?.chase && b.preview && !b.open;
    root.visible = !!(b?.open || preview);
    if (!root.visible) return;
    const owner = b.chase ? b.scorer : !b.contested && b.team;
    const color = owner ? factions[owner].color : b.contested ? '#ffac23' : '#ffe785';
    const fraction = owner ? b.scores[owner]/captureSeconds : 0;
    const pulse = Math.sin(g.time*(b.contested ? 7 : 3));
    wash.material.color.set(color);
    wash.material.opacity = b.chase ? .1+.035*pulse : (b.contested ? .24 : .13)+.055*pulse;
    glint.visible = !b.chase;
    glint.rotation.y = -g.time*1.07;
    beam.visible = !!b.chase;
    if (beam.visible) {
      beam.rotation.y = -b.angle;
      beam.material.opacity = preview ? .48+.19*Math.sin(g.time*tau) : .94+.045*pulse;
    }
    track.material.color.set(preview ? '#90af9b' : b.contested ? '#ee9e15' : '#92643e');
    progress.material.color.set(color);
    // A one-row ring stores six indices per segment, starting at north.
    progress.geometry.setDrawRange(0,6*Math.round(slices*Math.min(1,fraction)));
    cloth.visible = !preview;
    inset.material.color.set(color);
    cloth.rotation.x = -.55;
    cloth.rotation.y = .14*Math.sin(g.time*3.8);
    cloth.rotation.z = .048*Math.sin(g.time*4.3);
  };
}
