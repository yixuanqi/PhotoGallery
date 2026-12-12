import { match, step, play, ready, dashDelay, teamStats } from './match.js?v=0.3.0';
import { makeView } from './view.js?v=0.3.0';
import { createAudio } from '../src/audio.js';

const $ = s => document.querySelector(s);
const names = { duck:'鸭鸭队', bear:'熊熊队' };
const pilot = u => (u.team === 'duck' ? ['豆豆','花花','芽芽'] : ['栗栗','蜜蜜','松松'])[u.id%3];
const audio = createAudio(), held = new Set();
const params = new URLSearchParams(location.search);
const inspect = params.has('inspect');
const modeNames = {castle:'移动城堡战',relay:'经典接力赛'};
let screen, mode = 'castle', team = 'duck', game = null, selected, muted = false;
let last, rest = 0, burst = false, tapped = null, notice = '', expires = 0;
let view;
try { view = makeView(); }
catch (err) {
  $('#splash').textContent = '风铃湾加载失败，请启用 WebGL 后刷新页面';
  throw err;
}
const menus = { pause:['继续比赛','重新开始','重新选队'], result:['再来一局','重新选队'] };
const modal = $('#modal');
const tab = () => screen === 'play' && held.has('Tab');
const roster = () => game.units.map(u => [u.hp,u.points,u.hits,u.siege,Math.ceil(u.respawn)]).join('|') +
  game.active + '/' + game.forts.map(f=>f.hp).join('/');
let stamp;
function showTable() {
  if (!tab()) return;
  if (!modal.hidden && stamp === roster()) return;
  stamp = roster();
  modal.hidden = false;
  $('#modal h2').textContent = '实时战况';
  const castle = mode==='castle';
  const fortLine = castle ? '鸭堡 '+game.forts[0].hp+'　·　熊堡 '+game.forts[1].hp : '';
  $('#info').innerHTML = fortLine + '<table><thead><tr><th>车手</th><th>耐久</th><th>命中</th><th>击退</th>'+
    (castle?'<th>攻城</th>':'')+'</tr></thead><tbody>'+
    game.units.map(u => '<tr class="'+u.team+(u.id===game.active?' me':'')+'"><td>'+
      pilot(u)+(u.id===game.active?'（你）':'')+'</td><td>'+(u.hp || (u.respawn ? Math.ceil(u.respawn)+' 秒' : '出局'))+
      '</td><td>'+u.hits+'</td><td>'+u.points+'</td>'+(castle?'<td>'+u.siege+'</td>':'')+'</tr>').join('') +
    '</tbody></table>';
  $('nav').replaceChildren();
  $('footer').textContent = '比赛继续中　松开 Tab 返回';
}

function menu() {
  $('nav').innerHTML = menus[screen].map((item,i) =>
    '<div aria-current="'+(i===selected)+'">'+item+'</div>').join('');
}

// Retain a click that starts and ends between two fixed simulation ticks.
const reticle = $('#aim');
let pointer = null, click = null, firing = false;
function clearPointer() {
  pointer = click = null;
  firing = false;
  document.body.classList.remove('aiming');
}
function point(e) {
  if (screen !== 'play' || tab() || e.sourceCapabilities?.firesTouchEvents) return false;
  if (e.clientX < 0 || e.clientX >= innerWidth || e.clientY < 0 || e.clientY >= innerHeight) {
    clearPointer();
    return false;
  }
  pointer = {x:e.clientX,y:e.clientY};
  if (reticle) {
    reticle.style.transform = 'translate('+pointer.x+'px,'+pointer.y+'px)';
    document.body.classList.add('aiming');
  }
  if (!(e.buttons & 1)) firing = false;
  return true;
}
// Listen in capture phase. HUD, effects and other overlays may cover the canvas.
// Moving between surfaces isn't the same as leaving the game window.
window.addEventListener('mousemove',point,true);
window.addEventListener('mousedown',e => {
  if (e.button !== 0 || e.target.closest?.('button,a,input,select,textarea,[role="button"]')) return;
  if (!point(e)) return;
  e.preventDefault();
  click = pointer;
  firing = true;
},true);
window.addEventListener('mouseup',e => {
  if (e.button === 0) firing = false;
},true);
window.addEventListener('mouseout',e => {
  if (!e.relatedTarget) clearPointer();
},true);
window.addEventListener('pointercancel',clearPointer,true);

function change(next) {
  clearPointer();
  held.clear();
  burst = false;
  tapped = null;
  rest = 0;
  selected = 0;
  screen = next;
  document.body.dataset.screen = next;
  modal.hidden = !menus[next];
  if (next !== 'play') audio.update(0,false);
  if (next === 'team') {
    game = null;
    view.reset();
    choose(team);
  }
  if (modal.hidden) return;
  const castle = mode==='castle';
  if (next === 'pause') {
    $('#modal h2').textContent = '比赛暂停';
    const rules = castle ?
      '击破敌堡，再击退剩余车辆。限时 90 秒。<br>城堡守住时，出局 4 秒后回营复活。<br>停火回营可修车，开火会解除复活保护。<br>时间到，依次比城堡耐久、车数和总车况。' :
      '击退对方三辆车即可获胜。出局后接手队友。<br>时间到，先比在场车数，再比剩余总耐久。';
    $('#info').innerHTML = rules+'<hr>W / S 前进倒车　 A / D 转向<br>移动鼠标瞄准　 按住左键连射<br>方向键八向连射　 F 朝车头射击<br>空格短冲　 Tab 战况　 M 声音';
  } else {
    const d = teamStats(game,'duck'), b = teamStats(game,'bear');
    $('#modal h2').textContent = game.winner === 'draw' ? '双方打平' : names[game.winner]+'获胜！';
    const reasons = {eliminated:game.winner==='draw'?'双方同时出局':(game.winner==='duck'?'熊熊队':'鸭鸭队')+(castle?'城破，全员出局':'全员出局'),
      castle:'时间到 · 比城堡耐久',alive:'时间到 · 比在场车数',hp:'时间到 · 比总车况',draw:'时间到 · 双方平分'};
    const row = (side,stats,i) => '<tr class="'+side+'"><td>'+names[side]+'</td>'+
      (castle?'<td>'+game.forts[i].hp+'</td>':'')+'<td>'+stats.alive+'</td><td>'+stats.hp+'</td></tr>';
    $('#info').innerHTML = reasons[game.reason]+'　'+ Math.ceil(game.time-ready)+' 秒' +
      '<table><tr><th>队伍</th>'+(castle?'<th>城堡</th>':'')+'<th>在场</th><th>总车况</th></tr>'+
      row('duck',d,0)+row('bear',b,1)+'</table>';
  }
  menu();
  $('footer').textContent = '↑ ↓ 选择　 Enter 确认';
}

function choose(side) {
  team = side;
  document.body.dataset.team = team;
  document.body.dataset.mode = mode;
  $('#mode').textContent = modeNames[mode];
  $('#length').textContent = mode === 'castle' ? '90 秒' : '75 秒';
  $('#modal small').textContent = '风铃湾　•　'+modeNames[mode];
  $('#choice').textContent = modeNames[mode]+'，已选'+names[team]+'，按回车开始';
}

function start() {
  const seed = inspect && params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random()*4294967296);
  game = match(team,seed,mode);
  view.reset();
  expires = 0;
  game.emit = (event,u) => {
    view.effect(event,u,game);
    if (event==='collapse') {
      notice = names[u.team]+'城堡失守 · 停止复活';
      expires = game.time+2.5;
      audio.play('break');
    } else if (event==='impact') {
      if (u.team===team && u.hp===80) audio.play('warn');
    } else if (event==='revive' && u.id===game.active) {
      notice = '已回营 · 开火解除保护';
      expires = game.time+1.45;
      audio.play('ready');
    } else if (event==='relay') {
      notice = '接手了'+pilot(u)+'的车';
      expires = game.time+1.5;
      audio.play('switch');
    } else if (event==='out') {
      audio.play('break');
      if (mode==='castle' && game.time<expires) return;
      notice = names[u.team]+'的'+pilot(u)+'出局';
      expires = game.time+1.1;
    }
    else if (event==='shoot' && u.owner === game.active) audio.play('shoot');
    else if (event==='boost') audio.play('boost');
    else if (event==='hit' && u.id===game.active) audio.play('hit');
    else if (event==='end') audio.play(game.winner===team?'win':game.winner==='draw'?'ready':'down');
  };
  change('play');
  audio.play('start');
  hud();
}

function hud() {
  const u = game.units[game.active];
  const left = Math.ceil(game.duration - Math.max(0,game.time-ready));
  const time = $('time');
  const label = (left>=60?'01':'00')+':'+String(left%60).padStart(2,'0');
  if (time.textContent !== label) {
    time.textContent = label;
    time.classList.toggle('late',left<=10);
  }
  for (const fort of game.forts) {
    const badge = $('#score .'+fort.team+' b');
    const label = fort.hp ? (fort.team==='duck'?'鸭堡 ':'熊堡 ')+fort.hp : '失守';
    if (badge.textContent!==label) {
      badge.textContent = label;
      badge.style.setProperty('--health',(fort.hp/fort.maxHp*100)+'%');
      badge.classList.toggle('fallen',!fort.hp);
    }
  }
  for (const side of ['duck','bear']) {
    const pips = $('#score .'+side+' span');
    const count = teamStats(game,side).alive;
    if (Number(pips.dataset.count) === count) continue;
    pips.dataset.count = count;
    pips.innerHTML = '<i></i>'.repeat(count)+'<i class="out"></i>'.repeat(3-count);
    pips.setAttribute('aria-label',count+' 辆在场');
  }
  $('#hints').classList.toggle('quiet',game.time>9);
  const camp = game.bases.find(b => b.team===team);
  const nearby = camp && Math.hypot(u.x-camp.x,u.z-camp.z) <= camp.r;
  $('#who').textContent = pilot(u)+(u.respawn?' · 复活中':u.shield?' · 保护中':nearby && camp.healing?' · 修复中':' · 耐久');
  $('#hp').textContent = u.hp;
  $('#dash i').style.transform = 'scaleX('+(1-u.dash/dashDelay)+')';
  $('#dash b').textContent = u.dash ? '短冲 '+u.dash.toFixed(1)+'s' : '空格 短冲';
  const intro = camp?'击破敌堡，阻止复活':'击退对方全队';
  const tip = !nearby ? '' : !camp.online ? '城堡失守 · 营地停用' :
    u.hp<100 && !camp.healing ? '停火片刻即可修复' : '';
  $('#call').textContent = game.time<ready ? intro+'　'+Math.ceil(ready-game.time) :
    game.time<ready+.65 ? '出发！' : u.respawn ? '回营复活　'+Math.ceil(u.respawn)+' 秒' :
    game.time<expires ? notice : tip;
  showTable();
}

const keys = new Set(['Enter','NumpadEnter','KeyW','KeyS','KeyA','KeyD','KeyF','KeyM',
  'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','Escape','Tab']);
window.addEventListener('keydown',e => {
  const key = e.code;
  if (!keys.has(key) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat) return;
  audio.unlock();
  const enter = key==='Enter'||key==='NumpadEnter';
  if (key==='KeyM') {
    audio.mute(muted = !muted);
    $('#sound span').textContent = muted?'声音关':'声音开';
    if (!muted) audio.play('switch');
    return;
  }
  if (screen==='team') {
    if (enter) start();
    else if (['ArrowUp','ArrowDown','KeyW','KeyS'].includes(key)) {
      mode = mode==='castle' ? 'relay' : 'castle';
      choose(team);
      audio.play('switch');
    }
    else if (['ArrowLeft','KeyA','ArrowRight','KeyD'].includes(key)) {
      choose(key==='ArrowLeft'||key==='KeyA'?'duck':'bear');
      audio.play('switch');
    }
  } else if (screen==='play') {
    if (key==='Escape') change('pause');
    else {
      held.add(key);
      if (key==='Tab') clearPointer();
      if (key.startsWith('Arrow') || key==='KeyF') {
        tapped = aimKeys();
        if (!firing) clearPointer();
      }
      if (['Space','ShiftLeft','ShiftRight'].includes(key)) burst = true;
    }
  } else {
    if (key==='Escape') return change(screen==='pause'?'play':'team');
    if (enter) {
      const action = menus[screen][selected];
      if (action==='继续比赛') change('play');
      else if (action==='重新选队') change('team');
      else start();
      return;
    }
    const n = menus[screen].length;
    const direction = key==='ArrowUp'||key==='KeyW' ? -1 : key==='ArrowDown'||key==='KeyS' ? 1 : 0;
    if (direction) {
      selected = (selected+direction+n)%n;
      menu();
      audio.play('switch');
    }
  }
});
window.addEventListener('keyup',e => {
  held.delete(e.code);
  if (e.code==='Tab' && screen==='play') modal.hidden = true;
});
function blur() {
  if (screen==='play') change('pause');
}
window.addEventListener('blur',blur);
document.addEventListener('visibilitychange',() => { if (document.hidden) blur(); last = undefined; });

const axis = (plus,minus) => Number(held.has(plus))-Number(held.has(minus));
function aimKeys() {
  return {fireX:axis('ArrowRight','ArrowLeft'),fireZ:axis('ArrowDown','ArrowUp'),forward:held.has('KeyF')};
}
function frame(now) {
  const dt = last===undefined ? 0 : Math.max(0,Math.min(.1,(now-last)/1000));
  last = now;
  if (screen==='play') {
    rest += dt;
    const cmd = {
      throttle:axis('KeyW','KeyS'), turn:axis('KeyD','KeyA'),
      ...(tapped || aimKeys()),
      dash:burst,
    };
    while (rest + 1e-9 >= step) {
      rest -= step;
      const target = click || pointer;
      cmd.mouseAim = target ? view.pointerAngle(game,target) : undefined;
      cmd.mouseFire = firing || !!click;
      click = null;
      play(game,cmd);
      cmd.dash = burst = false;
      if (tapped) { tapped = null; Object.assign(cmd,aimKeys()); }
      if (game.winner) { change('result'); break; }
    }
    audio.update(game.units[game.active].speed,screen==='play');
    hud();
  }
  const aiming = screen==='play' && !held.has('KeyF') && ![...held].some(key=>key.startsWith('Arrow'));
  view.draw(game,team,mode,screen==='play'||screen==='team'?dt:0,aiming ? pointer : null);
  requestAnimationFrame(frame);
}
change('team');
if (inspect) {
  window.bayState = () => ({
    screen,team,mode,tab:tab(),muted,time:game?.time||0,active:game?.active,
    aimOrigin:game && view.aimOrigin(game),
    forts:game?.forts.map(f=>({...f})) || [], bases:game?.bases.map(b=>({...b})) || [],
    reason:game?.reason, units:game?.units.map(u=>({...u})) || [], shots:game?.shots||0,
    dashes:game?.dashes||0, winner:game?.winner||null, ...view.info(game),
    orbs:game?.orbs.map(b => ({...b})) || [],
  });
}
requestAnimationFrame(frame);
