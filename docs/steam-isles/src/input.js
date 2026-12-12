export function bindInputs(canvas, active, pause, aim) {
  const keys=new Set();
  const sticks=[{},{}];
  let click=null, queued={};
  const actions={KeyQ:'echo',KeyE:'swap',Space:'boost'};
  const actionKeys=new Set([...Object.keys(actions),'KeyW','KeyA','KeyS','KeyD','KeyF','ArrowUp','ArrowDown','ArrowRight','ArrowLeft']);
  const touch=()=>document.body.classList.add('is-touch');
  if(matchMedia('(pointer: coarse)').matches)touch();
  addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touch();else if(e.pointerType==='mouse')document.body.classList.remove('is-touch');},true);
  addEventListener('keydown',e=>{
    if (e.code==='Escape' && !e.repeat) {pause();return;}
    if(!active()||!actionKeys.has(e.code)||e.altKey||e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    document.body.classList.remove('is-touch');
    keys.add(e.code);
    if(actions[e.code]&&!e.repeat)queued[actions[e.code]]=true;
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
    if(!active())return;
    if(e.button===2){queued.echo=true;return;}
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    click={id:e.pointerId,x:e.clientX,y:e.clientY};queued.tap=click;
  });
  canvas.addEventListener('pointermove',e=>{
    if(click?.id===e.pointerId){click.x=e.clientX;click.y=e.clientY;}
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(name,e=>{if(click?.id===e.pointerId)click=null;});
  }
  for(const a of ['boost','swap','echo']){
    document.getElementById(a).onclick=()=>{if(active())queued[a]=true;};
  }
  function release(stick){
    stick.id=null;stick.x=0;stick.y=0;stick.cap.style.transform='';
  }
  for(const [i,id] of ['leftStick','rightStick'].entries()){
    const el=document.getElementById(id), s=sticks[i];
    s.cap=el.querySelector('b');release(s);
    const move=e=>{
      if(e.pointerId!==s.id)return;
      const box=el.getBoundingClientRect();
      const dx=e.clientX-box.x-box.width/2,dy=e.clientY-box.y-box.height/2;
      const r=box.width*.32, d=Math.max(r,Math.hypot(dx,dy));
      s.x=dx/d;s.y=dy/d;
      s.cap.style.transform='translate('+s.x*r+'px,'+s.y*r+'px)';
    };
    el.onpointerdown=e=>{
      if(s.id!==null || !active())return;
      el.setPointerCapture(e.pointerId);s.id=e.pointerId;move(e);
      if(i)queued.fire=true;
    };
    el.onpointermove=move;
    el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{
      if(s.id===e.pointerId)release(s);
    };
  }
  const down=(a,b)=>Number(keys.has(a)||keys.has(b));
  const dead=v=>Math.abs(v)<.18?0:Math.sign(v)*(Math.abs(v)-.18)/.82;
  function read(p){
    const cmd=queued;queued={};
    const [left,right]=sticks;
    cmd.drive=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')||-dead(left.y);
    cmd.turn=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')||dead(left.x);
    const pointer=click||cmd.tap;
    cmd.fire=!!(pointer||keys.has('KeyF')||right.id!==null||cmd.fire);
    if(pointer)cmd.aim=aim(pointer.x,pointer.y,p);
    else if(Math.hypot(right.x,right.y)>.25)cmd.aim=Math.atan2(right.y/.8,right.x);
    return cmd;
  }
  return {read,reset(){queued={};click=null;keys.clear();sticks.forEach(release);}};
}
