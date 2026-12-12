import { match, step, play, ready, duration, dashDelay, teamStats } from './match.js?v=0.2.2';
import { makeView } from './view.js?v=0.2.2';
import { createAudio } from '../src/audio.js';

const $ = s => document.querySelector(s);
const names = { duck:'鸭鸭队', bear:'熊熊队' };
const pilot = u => (u.team === 'duck' ? ['豆豆','花花','芽芽'] : ['栗栗','蜜蜜','松松'])[u.id%3];
const audio = createAudio(), held = new Set();
let screen, team = 'duck', game = null, selected, muted = false;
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
const roster = () => game.units.map(u => [u.id,u.hp,u.points,u.hits]).join('|') + game.active;
let stamp;
function showTable() {
  if (!tab()) return;
  if (!modal.hidden && stamp === roster()) return;
  stamp = roster();
  modal.hidden = false;
  $('#modal h2').textContent = '实时战况';
  $('#info').innerHTML = '<table><thead><tr><th>车手</th><th>耐久</th><th>命中</th><th>击退</th></tr></thead><tbody>' +
    game.units.map(u => '<tr class="'+u.team+(u.id===game.active?' me':'')+'"><td>'+
      pilot(u)+(u.id===game.active?'（你）':'')+'</td><td>'+(u.hp || '出局')+'</td><td>'+u.hits+'</td><td>'+u.points+'</td></tr>').join('') +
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
  if (next === 'pause') {
    $('#modal h2').textContent = '比赛暂停';
    $('#info').innerHTML = '击退对方三辆车即可获胜。出局后接手队友。<br>时间到，先比在场车数，再比剩余总耐久。<br><br>W / S 前进倒车　 A / D 转向<br>移动鼠标瞄准　 按住左键连射<br>方向键八向连射　 F 朝车头射击<br>空格短冲　 Tab 战况　 M 声音';
  } else {
    const d = teamStats(game,'duck'), b = teamStats(game,'bear');
    $('#modal h2').textContent = game.winner === 'draw' ? '双方打平' : names[game.winner]+'获胜！';
    const reason = !d.alive || !b.alive ? (!d.alive && !b.alive ? '同时出局' : (!b.alive ? '熊熊队' : '鸭鸭队')+'全部出局') : d.alive===b.alive ? '时间到 · 比总耐久' : '时间到 · 比在场车数';
    $('#info').innerHTML = reason+'　用时 '+ Math.ceil(game.time-ready)+' 秒' +
      '<table><tr><th>队伍</th><th>在场</th><th>总耐久</th></tr>'+
      '<tr class="duck"><td>鸭鸭队</td><td>'+d.alive+'</td><td>'+d.hp+'</td></tr>'+
      '<tr class="bear"><td>熊熊队</td><td>'+b.alive+'</td><td>'+b.hp+'</td></tr></table>';
  }
  menu();
  $('footer').textContent = '↑ ↓ 选择　 Enter 确认';
}

function choose(side) {
  team = side;
  document.body.dataset.team = team;
  $('#choice').textContent = '已选'+names[team]+'，按回车开始';
}

function start() {
  game = match(team, Math.floor(Math.random()*4294967296));
  view.reset();
  expires = 0;
  game.emit = (event,u) => {
    view.effect(event,u,game);
    if (event==='relay') {
      notice = '接手了'+pilot(u)+'的车';
      expires = game.time+1.5;
      audio.play('switch');
    } else if (event==='out') {
      audio.play('break');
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
  const left = Math.ceil(duration - Math.max(0,game.time-ready));
  const time = $('time');
  const label = (left>=60?'01':'00')+':'+String(left%60).padStart(2,'0');
  if (time.textContent !== label) {
    time.textContent = label;
    time.classList.toggle('late',left<=10);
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
  $('#who').textContent = pilot(u)+' · 耐久';
  $('#hp').textContent = u.hp;
  $('#dash i').style.transform = 'scaleX('+(1-u.dash/dashDelay)+')';
  $('#dash b').textContent = u.dash ? '短冲 '+u.dash.toFixed(1)+'s' : '空格 短冲';
  $('#call').textContent = game.time<ready ? '击退对方全队　'+Math.ceil(ready-game.time) :
    game.time<ready+.65 ? '出发！' : game.time<expires ? notice : '';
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
  view.draw(game,team,screen==='play'||screen==='team'?dt:0);
  requestAnimationFrame(frame);
}
change('team');
if (new URLSearchParams(location.search).has('inspect')) {
  window.bayState = () => ({
    screen,team,tab:tab(),muted,time:game?.time||0,active:game?.active,
    aimOrigin:game && view.aimOrigin(game),
    units:game?.units.map(u=>({...u})) || [], shots:game?.shots||0,
    dashes:game?.dashes||0, winner:game?.winner||null, ...view.info(game),
    orbs:game?.orbs.map(b => ({...b})) || [],
  });
}
requestAnimationFrame(frame);
