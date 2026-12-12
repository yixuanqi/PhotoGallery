import { factions } from '../bay/expedition.js?v=0.8.0';
import { beaconRadius, captureSeconds } from '../bay/tides.js?v=0.8.0';

const tau = 2*Math.PI, slices = 180;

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
  const beam = ring(2.08,r-.16,.04,0xfffcc4,.35,-.58);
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
    root.visible = !!b?.open;
    if (!root.visible) return;
    const owner = !b.contested && b.team;
    const color = owner ? factions[owner].color : b.contested ? '#ffac23' : '#ffe785';
    const fraction = owner ? b.scores[owner]/captureSeconds : 0;
    const pulse = Math.sin(g.time*(b.contested ? 7 : 3));
    wash.material.color.set(color);
    wash.material.opacity = (b.contested ? .24 : .13)+.055*pulse;
    beam.rotation.y = -g.time*1.07;
    track.material.color.set(b.contested ? '#ee9e15' : '#92643e');
    progress.material.color.set(color);
    // A one-row ring stores six indices per segment, starting at north.
    progress.geometry.setDrawRange(0,6*Math.round(slices*Math.min(1,fraction)));
    inset.material.color.set(color);
    cloth.rotation.x = -.55;
    cloth.rotation.y = .14*Math.sin(g.time*3.8);
    cloth.rotation.z = .048*Math.sin(g.time*4.3);
  };
}
