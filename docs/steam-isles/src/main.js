import { newTrial, step, retry, dt, plateDown, echoBlock, overlapReady } from './sim.js';
import { readRecord, finish } from './storage.js';
import { createAudio } from './audio.js';
import { makeView } from './view.js';
import { bindInputs } from './input.js';

const $=id=>document.getElementById(id);
function text(id,value) {
  if($(id).textContent!==value)$(id).textContent=value;
}
function clock(time) {
  return String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time%60)).padStart(2,'0');
}

function main(){
  const audio=createAudio();
  const view=makeView($('scene'),$('effects'));
  let screen='cover',muted=false,previous,lag=0,time=0,hideAt=0;
  let g=newTrial(emit);
  const inputs=bindInputs($('scene'),()=>screen==='play',togglePause,view.aim);
  const pressure=[...document.querySelectorAll('.steam i')];
  const titles=['启动引桥','清理发条机','打开双板锁','司潮者 · 长鸣'];
  const touch=()=>document.body.classList.contains('is-touch');
  function notify(message){
    text('message',message);hideAt=g.ticks+230;
  }
  function emit(type,p){
    view.emit(type,p);
    if(type==='switch')notify(g.mode==='stay'?'驻留 · 原地留影 4 秒':'巡行 · 重现过去 3 秒');
    if(type==='busy')notify('回声散去后可以切换');
    if(type==='blocked')notify(echoBlock(g));
    if(type==='ready')notify(['引桥通电','发条机已停转','双板已开启','风铃已消音'][g.stage]);
    if(type==='chime')notify('消音板亮起');
    if(type==='stun')notify('失衡 · 共鸣增强');
    if(['start','shoot','echo','boost','hit','break','ready','warn','switch','win','down'].includes(type))audio.play(type);
  }
  function setScreen(next) {
    screen=next;document.body.dataset.screen=next;
    inputs.reset();lag=0;
    audio.update(0,false);
    const guide=next==='guide',pause=next==='pause',won=next==='won';
    const best=readRecord();
    text('best',best?'试车纪录　'+clock(best):'');
    $('manual').hidden=!(guide||pause);
    $('resume').hidden=!(guide||pause);
    $('again').hidden=!(won||next==='down');
    $('retry').hidden=!pause;
    $('restart').hidden=!pause;
    $('home').hidden=guide;
    text('resume',guide?'返回':'继续试车');
    text('again',won?'再次挑战':'重试本段');
    text('panelTitle',guide?'驾驶手册':pause?'试车暂停':won?'试车合格':'邮差号停机');
    let report='';
    if(won) {
      const saved=finish(g.ticks*dt);
      report='铜哨港的汽笛再次响起。你拿到了公会的第一枚试车印章。\n\n用时 '+clock(g.ticks*dt)+'　回声 '+g.casts+' 次　重试 '+g.retries+' 次\n'+
        (!saved?'当前浏览器无法保存纪录。':!best||g.ticks*dt<best?'刷新个人纪录':'最佳用时 '+clock(best));
    }
    if(next==='down')report='试车进度已保留。留意地面预告，驶出危险区域后再回头。';
    text('report',report);
    if(next!=='play')text('message','');
    if(guide||pause)$('resume').focus();
    else if(won||next==='down')$('again').focus();
    else document.activeElement?.blur();
  }
  function togglePause(){
    if(screen==='guide')setScreen('cover');
    else if(screen==='play')setScreen('pause');
    else if(screen==='pause')setScreen('play');
  }
  function begin(repeat=false){
    audio.unlock();
    if(repeat)retry(g);else g=newTrial(emit);
    view.reset();setScreen('play');audio.play('start');
  }
  $('start').onclick=$('restart').onclick=()=>begin();
  $('again').onclick=()=>begin(screen==='down');
  $('retry').onclick=()=>begin(true);
  $('pause').onclick=$('resume').onclick=togglePause;
  $('guide').onclick=()=>setScreen('guide');
  $('home').onclick=()=>{g=newTrial(emit);view.reset();setScreen('cover');};
  $('sound').onclick=()=>{
    audio.unlock();muted=!muted;audio.mute(muted);
    $('sound').setAttribute('aria-pressed',String(!muted));
    $('sound').setAttribute('aria-label',muted?'打开声音':'关闭声音');
  };
  const freeze=()=>{if(screen==='play')setScreen('pause');previous=undefined;};
  addEventListener('blur',freeze);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)freeze();});
  $('scene').addEventListener('webglcontextlost',e=>{
    e.preventDefault();freeze();
    text('report','画面中断，等待图形设备恢复。');
  });
  $('scene').addEventListener('webglcontextrestored',()=>text('report','画面已恢复。'));
  function hud(){
    const {p,stage,ghost}=g;
    text('hp',String(p.hp));
    $('healthBar').style.width=p.hp+'%';
    $('healthBar').style.background=p.hp<=30?'#f68353':'';
    pressure.forEach((v,i)=>v.classList.toggle('on',i<p.pressure));
    text('timer',clock(g.ticks*dt));
    text('chapter','0'+(stage+1)+' / 04');
    text('goal',titles[stage]);
    const stay=g.mode==='stay',mobile=touch();
    const fire=mobile?'按住右杆':'按住 F';
    const cast=mobile?'点驻留':'按 Q';
    let hint='';
    if(stage===0){
      hint=g.held?'保持压住 B 板　'+(g.held*dt).toFixed(1)+' / 2 秒':
        (mobile?'上推左杆':'按 W 前进')+'，在 B 板停 2 秒';
    }else if(stage===1)hint=fire+' 连续施法，避开地面预警';
    else if(stage===2){
      if(g.held)hint='保持双板同时受压 0.5 秒';
      else if(ghost)hint='开到另一块板并停住';
      else if(stay)hint=plateDown(g,g.plates[0])?cast+' 留影，再开到 B 板':'开到 A 板，'+cast+' 留下回声';
      else hint=overlapReady(g)?(mobile?'点巡行':'按 Q')+' 重现轨迹，保持停车':'在 A 停 3 秒，开到 B 再放巡行';
    }else if(g.lit)hint='压住消音板 2 秒可取消波纹';
    else if(g.zones.some(w=>w.type==='mist'&&w.left>0))hint=stay?'驶离紫圈，或用驻留回声吸雾':'驶离紫圈，巡行可增加失衡';
    else hint=fire+' 施法，驶出条纹区';
    text('hint',hint);
    if(g.ticks>=hideAt)text('message','');
    text('echoName',stay?'驻留':'巡行');
    text('charge',ghost?((ghost.life-ghost.age)*dt).toFixed(1)+'s':p.pressure<2?'蓄压':echoBlock(g));
    $('boost').disabled=!!p.cool||!p.pressure;
    $('swap').disabled=!!ghost;
  }
  function frame(ms){
    const elapsed=previous==null?0:Math.min(.1,Math.max(0,(ms-previous)/1000));
    previous=ms;
    const cover=screen==='cover'||screen==='guide';
    if(screen==='play'){
      lag+=elapsed;
      while(lag+1e-10>=dt && !g.outcome){
        step(g,inputs.read(g.p));lag-=dt;
      }
      hud();
      if(g.outcome)setScreen(g.outcome);
    }
    if(cover||screen==='play')time+=elapsed;
    view.update(g,time,elapsed,cover);
    audio.update(g.p.rolling,screen==='play');
    requestAnimationFrame(frame);
  }
  setScreen('cover');
  if(new URLSearchParams(location.search).has('inspect')){
    window.trialState=()=>({screen,stage:g.stage,mode:g.mode,outcome:g.outcome,ticks:g.ticks,p:{...g.p},
      ghost:!!g.ghost,foes:g.foes.length,...view.stats()});
  }
  requestAnimationFrame(frame);
}

try { main(); } catch(error){
  console.error(error);
  document.body.dataset.screen='loading';
  text('splash','铜哨港暂时无法启动。请检查浏览器是否支持 WebGL，并刷新重试。');
}
