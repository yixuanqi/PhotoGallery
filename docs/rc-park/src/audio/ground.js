// Wheel-patch excitations, not an engine-speed loop. Only real contacts carry
// sound. The A vehicle has no solved longitudinal slip, so use lateral slip only.
const unit = x => Math.min(1, Math.max(0, x));
const surfaces = Object.freeze({
  hardstand: [0, .22], sand: [1, 1], wet: [.65,.68], mud: [.9,.52],
  rock: [.12,.97], root: [.46,.8], generic: [.22,.38]
});

export function readGround(wheels) {
  let total=0, travel=0, shear=0, soft=0, grit=0;
  for (const w of wheels) {
    if (!w.inContact || !w.soundKey || !(w.loadN>0) || !Number.isFinite(w.loadN)) continue;
    const speed = Number.isFinite(w.longitudinalSpeedMps) ? Math.abs(w.longitudinalSpeedMps) : 0;
    const lateral = Number.isFinite(w.lateralSlipMps) ? Math.abs(w.lateralSlipMps) : 0;
    const weight = Math.min(10,w.loadN);
    const material = Object.hasOwn(surfaces, w.soundKey) ? surfaces[w.soundKey] : surfaces.generic;
    total += weight;
    travel += weight * unit((speed-.065)/3.3);
    shear += weight * unit((lateral-.035)/.23);
    soft += weight * material[0];
    grit += weight * material[1];
  }
  // Approximate static supported load of this RC model, used only for sound.
  const contact = Math.sqrt(unit(total/21.6));
  const normal = total || 1;
  return {roll:contact*(travel/normal)**.72, scrub:contact*Math.sqrt(shear/normal),
    loose:soft/normal, grit:grit/normal};
}

export function createGround(ctx, output) {
  // Dedicated noise source with a different phase and period from the motor.
  const source = ctx.createBufferSource();
  const n=Math.round(3.83*ctx.sampleRate);
  const buffer=ctx.createBuffer(1,n,ctx.sampleRate);
  const samples=buffer.getChannelData(0);
  let seed=0x534f4e47;
  for(let i=0;i<n;i++){
    seed ^= seed<<13; seed ^= seed>>>17; seed ^= seed<<5;
    samples[i]=(seed>>>0)/2147483648-1;
  }
  source.buffer=buffer;
  source.loop=true;
  const layers=[];
  function band(q, attack, release) {
    const filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    filter.type='bandpass';
    filter.Q.value=q;
    gain.gain.value=0;
    source.connect(filter);
    filter.connect(gain); gain.connect(output);
    const layer={filter,gain,last:0,hz:0};
    layers.push(layer);
    return (at,hz,amplitude)=>{
      // Compensate for different bandwidths so changing pitch alone doesn't
      // make a contact conspicuously louder.
      const value=amplitude*Math.sqrt(ctx.sampleRate/48000 * 300/hz);
      if (Math.abs(hz-layer.hz)>2) {
        filter.frequency.setTargetAtTime(hz,at,.045);
        layer.hz=hz;
      }
      if (Math.abs(value-layer.last)>.0005 || (!value && layer.last)) {
        gain.gain.setTargetAtTime(value,at,value>layer.last?attack:release);
        layer.last=value;
      }
    };
  }
  const tread=band(.83,.032,.038), grain=band(.88,.024,.044), slide=band(1.2,.018,.048);
  source.start();
  let state=null;
  return {
    get nodeCount(){return 1+layers.length*2;},
    update(step,at) {
      state=readGround(step.wheels);
      const {roll,loose,grit,scrub}=state;
      tread(at,104+108*roll-40*loose,.18*roll*(1-.21*loose));
      grain(at,390+290*roll+140*loose,.18*grit*roll);
      slide(at,980+380*scrub-450*loose,.29*scrub);
    },
    read:()=>state,
    clear(at) {
      state=null;
      for(const layer of layers) {
        layer.filter.frequency.cancelScheduledValues(at);
        layer.gain.gain.cancelScheduledValues(at);
        layer.gain.gain.setTargetAtTime(0,at,.004);
        layer.last=layer.hz=0;
      }
    },
    dispose(){
      source.stop(); source.disconnect();
      for(const {filter,gain} of layers){filter.disconnect();gain.disconnect();}
      layers.length=0;
    }
  };
}
