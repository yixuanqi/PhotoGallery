import {convergenceStart, landfall, beaconOpens, tideAt} from './tides.js?v=0.12.0';

function ease(from,to,t) {
  const x=Math.min(1,Math.max(0,(t-from)/(to-from)));
  return x*x*(3-2*x);
}

// Follow the island clock even in practice. Daylight and rain are independent:
// the same shower can start in the twilight and finish under the stars.
export function weatherAt(elapsed) {
  const tide=tideAt(elapsed);
  const shower=tide.phase==='rising' || tide.phase==='high';
  // Start on the flood warning and dry up as the ebb begins. Using the
  // continuous water levels avoids stepped fades from the HUD countdown.
  const rain=shower ? ease(0,.44,tide.level)*ease(0,.55,tideAt(elapsed+10).level) : 0;
  const night=ease(landfall-12,beaconOpens-5,elapsed);
  const sunset=ease(convergenceStart-10,convergenceStart+14,elapsed)*(1-night);
  const lamps=ease(landfall-28,landfall+7,elapsed);
  const dark=elapsed>=landfall;
  const phase=shower ? 'rain' : dark ? 'night' : elapsed>=convergenceStart ? 'sunset' : 'sun';
  const name=shower ? (dark?'夜雨':'阵雨') : dark ? '萤火夜' : phase==='sunset' ? '夕照' : '晴昼';
  return {phase,name,rain,sunset,night,lamps};
}
