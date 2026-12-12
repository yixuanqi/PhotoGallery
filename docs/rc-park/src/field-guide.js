import { SONGXI_PATHS, SONGXI_ZONES, songxiHeightAt } from './songxi-terrain.js';

let base;
function relief() {
  const sheet = document.createElement('canvas');
  sheet.width=960;
  sheet.height=720;
  const ctx = sheet.getContext('2d');
  // Derive tint and contour lines from the same triangles that carry the car.
  for (let row=0;row<360;row++) for (let col=0;col<480;col++) {
    const x=col*.2-48, z=row*.2-36;
    const y=songxiHeightAt(x,z), left=songxiHeightAt(x-.2,z-.2);
    const contour = Math.floor(y*2) !== Math.floor(left*2);
    const tint = Math.min(8,Math.max(-8,(left-y)*30));
    ctx.fillStyle = y<-.08 ? '#b98560' : x < -25 && z > -3 ? '#dcb578'
      : 'hsl('+(78+Math.min(35,y*10))+' 26% '+(62+Math.min(12,y*3)+tint)+'%)';
    ctx.fillRect(col*2,row*2,2,2);
    if (contour) { ctx.fillStyle='#2d442e38'; ctx.fillRect(col*2,row*2,2,2); }
  }
  ctx.lineCap=ctx.lineJoin='round';
  for (const [id,points] of Object.entries(SONGXI_PATHS)) {
    const main = /^[A-H]{2}$/.test(id);
    ctx.beginPath();
    for (const [x,z] of points) ctx.lineTo(480+x*10,360+z*10);
    ctx.strokeStyle='#554d3777'; ctx.lineWidth=main?21:12; ctx.stroke();
    ctx.strokeStyle=main?'#fff0cd':'#e7bc80'; ctx.lineWidth=main?17:9; ctx.stroke();
    ctx.strokeStyle=main?'#516138':'#934829'; ctx.lineWidth=2; ctx.setLineDash([6,5]); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle='#243735';ctx.font='bold 20px system-ui';
  ctx.fillText('↑ 北',24,38);
  ctx.fillRect(24,678,100,4);ctx.fillText('10 m',24,707);
  return sheet;
}

export function drawGuide(canvas, outing, skill) {
  const pen=canvas.getContext('2d');
  base ??= relief();
  pen.drawImage(base,0,0);
  pen.textBaseline='middle';
  for (const {id,title,x,z} of Object.values(SONGXI_ZONES)) {
    const u=480+x*10,v=360+z*10;
    const selected = skill ? id===(skill.map==='songxi' && skill.spawn.x===4?'D':'G') : outing.area===id;
    pen.fillStyle=selected?'#a24621':'#173e36';
    pen.beginPath(); pen.arc(u,v,15,0,Math.PI*2);pen.fill();
    pen.strokeStyle='#fff7e0';pen.lineWidth=2;pen.stroke();
    pen.fillStyle='#fff7e0';pen.font='bold 19px system-ui';pen.textAlign='center';pen.fillText(id,u,v);
    pen.font='bold 21px "Microsoft YaHei",sans-serif';
    const w=pen.measureText(title).width+18;
    const labelY=v+(id==='C'||id==='A'?35:-35);
    pen.fillRect(u-w/2,labelY-15,w,30);
    pen.fillStyle='#1b4036';pen.fillText(title,u,labelY+1);
  }
  if (skill) {
    pen.strokeStyle='#c63d1f';pen.lineWidth=5;pen.beginPath();
    for (const [x,z] of skill.path || []) pen.lineTo(480+x*10,360+z*10);
    pen.stroke();
  }
  const p=skill?.spawn ?? outing.pose;
  if (!skill && outing.station) {
    const [x,,z]=outing.station;
    pen.strokeStyle='#244b62'; pen.lineWidth=3;
    pen.beginPath(); pen.moveTo(480+x*10,360+z*10); pen.lineTo(480+p.x*10,360+p.z*10); pen.stroke();
    pen.beginPath(); pen.arc(480+x*10,360+z*10,8,0,Math.PI*2);
    pen.fillStyle='#f5f2ce';pen.fill();pen.stroke();
  }
  pen.save();
  pen.translate(480+p.x*10,360+p.z*10);
  pen.rotate(-p.yaw*Math.PI/180);
  pen.fillStyle='#fc702b'; pen.lineWidth=3;pen.strokeStyle='#fff9dd';
  pen.beginPath();pen.moveTo(0,18);pen.lineTo(-11,-10);pen.lineTo(0,-5);pen.lineTo(11,-10);pen.closePath();pen.fill();pen.stroke();pen.restore();
}
