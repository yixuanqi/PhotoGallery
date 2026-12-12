import { match, step, play, ready, teamStats, driveSpeed } from './match.js?v=0.13.0';
import { surface, convergenceStart, beaconOpens, landfall, captureSeconds, deadline } from './tides.js?v=0.13.0';
import { nextView } from './brawl.js?v=0.13.0';
import { arenas, fields, islands, models, modes, cycle, factions, sides } from './expedition.js?v=0.13.0';
import { exitLane } from './ferry.js?v=0.13.0';
import { bestRun, saveRun } from './survival.js?v=0.13.0';
import { echoLimit, echoMinimum, cooldown, jointAttack } from './tactics.js?v=0.13.0';
import { traits } from './traits.js?v=0.13.0';
import { makeView } from './view.js?v=0.13.0';
import { createAudio } from '../src/audio.js?v=0.13.0';
import { makeFestival } from './festival.js?v=0.13.0';
import { weatherAt } from './weather.js?v=0.13.0';
import { packTypes,packInterval } from './packs.js?v=0.13.0';

const $ = s => document.querySelector(s);
const names = Object.fromEntries(sides.map(side=>[side,factions[side].name]));
const pilot = u => factions[u.team].crew[u.id%3];
const audio = createAudio({driveSpeed}), held = new Set();
const params = new URLSearchParams(location.search);
const inspect = params.has('inspect');
const skyKey='steam-isles.sky.v1';
let dynamicWeather=true;
try { dynamicWeather=localStorage.getItem(skyKey)!=='clear'; } catch {}
if (params.has('weather')) dynamicWeather=params.get('weather')!=='clear';
function skyLabel() {
  $('#sky').textContent=dynamicWeather?'动态天气':'固定晴天';
  $('[data-pick=sky]').setAttribute('aria-pressed',dynamicWeather);
  $('#sky-pref').textContent=' · B '+$('#sky').textContent;
}
// The sky follows the match clock, including the practice offset.
// Neither changing the setting nor pausing consumes a simulation step.
function updateWeather() {
  game.weather=game.beacon && dynamicWeather ? weatherAt(game.elapsed) : null;
}
function toggleSky() {
  dynamicWeather=!dynamicWeather;
  try { localStorage.setItem(skyKey,dynamicWeather?'auto':'clear'); } catch {}
  skyLabel();
  if (game?.beacon) { updateWeather(); islandHud(); }
  audio.play('switch');
}
skyLabel();
const practice=params.get('practice')==='beacon';
let bigMap=params.get('map')==='ferry' ? 'ferry' : 'isles';
let rule=params.get('rule')==='classic' ? 'classic' : 'chase';
const ruleNames={chase:'灯塔追光',classic:'经典占塔'};
let smallMap = 'bay', lastSquad = 'duck', duelTeam = 'duck', mapId = 'isles', model = 'standard', best;
let screen, mode = 'brawl', team = 'duck', game = null, selected, muted = false;
let driveSound = true;
let last, rest = 0, burst = false, tapped = null, notice = '', expires = 0;
let cast = false, orders = 0;
function chaseName() {
  const crew=game.units.filter(u=>u.team===game.team && u.hp && u.id!==game.active);
  return crew.length>1 ? '抢灯 · 追光接应' : crew.length ? '抢灯 · 追光' : '抢灯 · 暂无队友';
}
const orderName = () => game.order==='chase' ? chaseName() : game.focus?.hp && game.order==='attack' ?
  (jointAttack(game)?'合击':'集火')+names[game.focus.team].slice(0,-1)+'堡' : jointAttack(game) ? '合击敌堡' : game.order === 'defend' ? '回防己堡' :
  game.order === 'auto' ? (game.beacon?.open?'自主争塔':'自主战术') : game.forts.some(f=>f.team!==team && f.hp) ? '集火敌堡' : '追击敌车';
let view;
try { view = makeView(); }
catch (err) {
  $('#splash').textContent = '场景加载失败，请启用 WebGL 后刷新页面';
  throw err;
}
const menus = { pause:['继续比赛','重新开始','重新选队'], result:['再来一局','重新选队'] };
const modal = $('#modal');
const newSeed=()=>inspect && params.has('seed') ? Number(params.get('seed'))>>>0 : Math.floor(Math.random()*4294967296);
const festival=makeFestival({seed:newSeed,launch:start,leave:()=>change('team'),switchSound:()=>audio.play('switch')});
function invitation(page) {
  change('festival');
  festival.open(page,{team,mapId,model,rule});
}
for (const button of document.querySelectorAll('.badge')) {
  const ability=document.createElement('small');
  ability.textContent=traits[button.dataset.pick].name;
  button.append(ability);
}
const skillHint=side=>'<kbd>'+traits[side].key+'</kbd> <b>'+traits[side].name+'</b>　'+traits[side].note;
const tab = () => screen === 'play' && held.has('Tab');
const total = key => game.units.reduce((n,u)=>n+u[key],0);
const roleNames={lead:'主攻',flank:'包抄',guard:'护堡',recover:'回营',supply:'补给',runner:'抢灯',support:'接应',attack:'集火',defend:'回防'};
const roster = () => game.units.map(u => [u.hp,u.points,u.hits,u.siege,Math.ceil(u.respawn),u.duty,u.role,u.buff?.kind]).join('|') +
  game.active + '/' + game.forts.map(f=>f.hp).join('/') + '/' + orderName() +
  '/' + total('echoDamage') + '/' + (game.wave ? Math.floor(game.time) : !!game.finale);
let stamp;
function showTable() {
  if (!tab()) return;
  if (!modal.hidden && stamp === roster()) return;
  stamp = roster();
  modal.hidden = false;
  $('#modal h2').textContent = '实时战况';
  const castle = !!game.forts.length;
  const fortLine = mode==='brawl' ? game.bases.map((b,i)=>names[b.team]+' '+(b.out?'淘汰':game.finale?'决胜':game.forts[i].hp || '失守')).join(' · ') :
    castle ? '鸭堡 '+game.forts[0].hp+'　·　熊堡 '+game.forts[1].hp+
    '<br>'+orderName()+'　·　分身伤害 '+total('echoDamage') :
    game.wave ? '第 '+game.wave+' 波　·　已坚持 '+Math.floor(Math.max(0,game.time-ready))+' 秒<br>分身伤害 '+
    total('echoDamage')+'　·　最佳通过 '+best.cleared+' 波' : '';
  $('#info').innerHTML = fortLine + '<table><thead><tr><th>车手</th>'+(game.packs?'<th>分工</th><th>增益</th>':'')+'<th>耐久</th><th>命中</th><th>击退</th>'+
    (castle?'<th>攻城</th>':'')+'</tr></thead><tbody>'+
    game.units.filter(u=>u.present).map(u => '<tr class="'+u.team+(u.id===game.active?' me':'')+'"><td>'+
      (game.wave ? models[u.model].name : pilot(u))+(u.id===game.active?'（你）':
        u.team===game.team && u.hp && u.duty ? (u.duty==='runner'?' · 追光':' · 接应'):'')+'</td>'+
      (game.packs ? '<td>'+(!u.hp?'·':u.id===game.active?'手动':roleNames[u.duty||u.role]||'自主')+'</td><td>'+(packTypes[u.buff?.kind]?.name||'·')+'</td>':'')+
      '<td>'+(u.hp || (u.respawn ? Math.ceil(u.respawn)+' 秒' : '出局'))+
      '</td><td>'+u.hits+'</td><td>'+u.points+'</td>'+(castle?'<td>'+u.siege+'</td>':'')+'</tr>').join('') +
    '</tbody></table>';
  $('nav').replaceChildren();
  $('footer').textContent = '比赛继续中　松开 Tab 返回';
}

function options() {
  if (game?.cupRound==null) return menus[screen];
  if (screen==='pause') return ['继续比赛','重开本局','保留赛程并返回'];
  return [game.cupRound===2?'查看总榜与纪念章':'下局选车与积分榜','返回选队'];
}
function menu() {
  $('nav').innerHTML = options().map((item,i) =>
    '<div data-menu="'+i+'" aria-current="'+(i===selected)+'">'+item+'</div>').join('');
}
function confirmMenu(i) {
  if (screen==='pause') {
    if (i===0) return change('play');
    if (i===1) return start(game.cupRound==null ? null : game.series,game.cupRound);
  } else if (screen==='result' && i===0) {
    if (game.cupRound!=null) return invitation(game.cupRound===2?'podium':'lobby');
    return start();
  }
  change('team');
}
$('nav').addEventListener('click',event=>{
  const button=event.target.closest('[data-menu]');
  if (button && menus[screen]) confirmMenu(Number(button.dataset.menu));
});

// Retain a click that starts and ends between two fixed simulation ticks.
const reticle = $('#aim');
let pointer = null, click = null, firing = false;
function clearPointer() {
  pointer = click = null;
  firing = false;
  document.body.classList.remove('aiming');
}
function point(e) {
  if (screen !== 'play' || game.spectating || tab() || e.sourceCapabilities?.firesTouchEvents) return false;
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
  festival.hide();
  held.clear();
  burst = false;
  cast = false;
  orders = 0;
  tapped = null;
  rest = 0;
  selected = 0;
  screen = next;
  document.body.dataset.screen = next;
  if (next==='team' || next==='festival') {
    delete document.body.dataset.cup;
    game=null;
    view.reset();
  }
  $('#victor').replaceChildren();
  modal.hidden = !menus[next];
  if (next !== 'play') audio.update(0,false);
  if (next === 'team') {
    choose(team);
  }
  if (modal.hidden) return;
  const castle = mode==='castle';
  if (next === 'pause') {
    $('#modal h2').textContent = game.cupRound!=null ? '邀请赛 · 第 '+(game.cupRound+1)+' 局暂停' : '比赛暂停';
    const chase=game.beacon?.chase;
    const rules = mode==='brawl' ?
      skillHint(team)+'<hr>浅黄车道提速 22%，棕色泥地减速 32%。<br>'+
      '<b>技能包每 '+packInterval+' 秒刷新，驶过拾取，个人增益不叠加。</b><br>'+
      '绿 · 加速　黄 · 连射　红 · 强攻　蓝 · 己堡减伤<hr>'+(game.ferry ?
        '<b>浮桥每 30 秒换向。绿灯通行，黄灯预告，红灯停。</b><br>旧桥等车离开再收起。四座主桥一直可走。<br>' : '')+
      '涨潮走木桥，退潮可过浅滩。城堡尚在可修车和复活。<br>2 分钟城堡汇聚，3 分 30 秒开塔。累计 '+captureSeconds+' 秒胜。<br>'+
      (chase ? '<b>独占整圈 ×1　争圈时独占金光 ×¼</b><br>多队同在金光内暂停计分，分身不计。' :
        '独占整圈才能计分。多队进圈暂停，分身不计。')+
      '<br>5 分钟撤堡，6 分钟比较存活队的灯塔进度。<hr>'+
      '<b>Q 分身</b>　重演最近 4 秒，'+(team==='squirrel'?'保留全部威力':'威力减半')+'，冷却 '+cooldown(mode,team)+' 秒<br><b>E 指挥</b>　'+
      (game.finale ? (chase?'自主争塔 → 抢灯':'已撤堡，队友自主争塔') :
        '自主 → '+(chase && game.elapsed>=landfall ? '抢灯 → ':'')+'集火 → 回防')+
      (chase?'<br>3 分 10 秒起可选抢灯。追 · 追光　援 · 接应':'') : castle ?
      '击破敌堡，再击退剩余车辆。限时 90 秒。<br>城堡尚在时，回营可修车，出局 4 秒后复活。<br>时间到，依次比城堡耐久、车数和总车况。<hr>'+
      '<b>Q 回声分身</b>　重演最近 4 秒的走位与射击<br>分身伤害减半，冷却 12 秒。<br>'+
      '<b>E 指挥队友</b>　自主 → 集火 → 回防<br>集火时分身越过中线，队友优先合击敌堡。' :
      game.wave ? '每波击退所有对手，挑战更高波次。<br>只有一辆车，出局即结束，没有复活。<br>过关恢复至多 30 点耐久，可移动修整 3 秒。<br>留意下一波的入场标记。<hr><b>Q 回声分身</b>　重演最近 4 秒的走位与射击<br>分身伤害减半，冷却 12 秒。' :
      '击退对方三辆车即可获胜。出局后接手队友。<br>时间到，先比在场车数，再比剩余总耐久。';
    const dash=mode==='brawl' && traits[team].key==='空格' ? traits[team].name : '短冲';
    $('#info').innerHTML = rules+'<hr>W / S 前进倒车　 A / D 转向<br>移动鼠标瞄准　 按住左键连射<br>方向键八向连射　 F 朝车头射击<br>空格 '+dash+'　Tab 战况　M 声音　V 行驶声';
  } else if (mode==='brawl') {
    const reason = {draw:'同时出局',eliminated:'最后幸存',beacon:game.beacon.rate===.25?'追光制胜':'灯塔占领达成',control:'时间到 · 比较存活队灯塔进度'};
    $('#modal h2').textContent = game.winner==='draw' ? '平局' : names[game.winner]+'获胜！';
    if (game.winner!=='draw') {
      const victor=$('#victor');
      victor.className=game.winner;
      victor.innerHTML='<i>✦</i><img alt="" src="./bay/'+game.winner+'.svg"><i>✦</i>';
    }
    const {scores,lightScores,chase}=game.beacon;
    // One quarter tick short of victory must never render as 12.00.
    const credit=n=>(Math.floor(n*100+1e-8)/100).toFixed(2);
    const ranked = [...game.bases].sort((a,b)=>
      (b.out||Infinity)-(a.out||Infinity) || scores[b.team]-scores[a.team]);
    const rows = ranked.map(b=>{
      const kills = game.units.filter(u=>u.team===b.team).reduce((n,u)=>n+u.points,0);
      const status = b.out ? Math.ceil(b.out*step-ready)+' 秒出局' : b.team===game.winner ? '胜出' : '在场';
      return '<tr class="'+b.team+(b.team===team?' me':'')+'"><td>'+names[b.team]+'</td><td>'+
        status+'</td><td>'+credit(scores[b.team])+' 秒</td>'+
        (chase?'<td>'+credit(lightScores[b.team])+' 秒</td>':'')+'<td>'+kills+'</td></tr>';
    });
    $('#info').innerHTML = reason[game.reason]+'　·　用时 '+Math.ceil(game.time-ready)+' 秒'+
      '<table><tr><th>阵营</th><th>状态</th><th>灯塔总计</th>'+(chase?'<th>其中追光</th>':'')+'<th>击退</th></tr>'+rows.join('')+'</table>'+
      '你的队伍 · '+names[team]+'　'+factions[team].fort;
    if (game.cupRound!=null) {
      const {rows,total,rank}=festival.settle(game);
      const cols=rows.map(row=>'<tr class="'+row.team+(row.team===team?' me':'')+'"><td>'+row.rank+'</td><td>'+
        names[row.team]+'</td><td>'+credit(row.score)+' 秒</td><td>+'+row.points+'</td></tr>');
      $('#info').innerHTML='邀请赛 · 第 '+(game.cupRound+1)+' 局　'+reason[game.reason]+
        '<table><tr><th>名次</th><th>阵营</th><th>灯塔总计</th><th>本局积分</th></tr>'+cols.join('')+'</table>'+
        names[team]+' · 累计 '+total+' 分　总排名第 '+rank+' 名'+(festival.saved?'':'<br>进度仅保留在当前页面');
    }
  } else if (game.wave) {
    const p = game.units[game.active], record = saveRun(game);
    const improved = record && (record.cleared>best.cleared || record.kills>best.kills);
    $('#modal h2').textContent = improved ? '刷新纪录！' : '挑战结束';
    $('#info').innerHTML = '通过 '+game.cleared+' 波　·　击退 '+p.points+' 辆　·　坚持 '+Math.floor(game.time-ready)+' 秒'+
      '<br>回声分身造成 '+p.echoDamage+' 点伤害<hr>'+
      (record ? '本组合最佳　'+record.cleared+' 波 / '+record.kills+' 辆' : '本次成绩未能保存');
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
    if (castle) {
      $('#info').innerHTML += '分身出动 '+total('casts')+' 次　·　造成 '+total('echoDamage')+' 点伤害';
    }
  }
  menu();
  $('footer').textContent = '↑ ↓ 选择　 Enter 确认';
}

function choose(side) {
  const brawl = mode==='brawl';
  mapId = brawl ? bigMap : smallMap;
  team = side;
  if (brawl) lastSquad = team;
  else duelTeam = team;
  for (const badge of document.querySelectorAll('.badge')) {
    badge.setAttribute('aria-pressed',badge.dataset.pick===team);
  }
  const mapButton = $('[data-pick=map]');
  mapButton.setAttribute('aria-label',brawl?'切换灯塔规则，当前'+ruleNames[rule]:'切换地图');
  $('[data-pick=island]').setAttribute('aria-label','切换混战地图，当前'+islands[bigMap].name);
  document.body.dataset.team = team;
  document.body.dataset.mode = mode;
  document.body.dataset.map = mapId;
  const spec = models[model], map = fields[mapId];
  $('#island-name').textContent = islands[bigMap].name;
  $('#island-note').textContent = bigMap==='ferry' ? '浮桥换向 · 村道' : '丘陵掩体 · 环道';
  $('#map-name').textContent = brawl ? ruleNames[rule] : map.name;
  $('#map-note').textContent = brawl ? (practice?'开塔前 5 秒练习':rule==='chase'?'独占金光也计分':'独占整圈计分') : '地图 · '+map.note;
  $('#model-name').textContent = spec.name;
  $('#model-note').textContent = spec.note+' · 耐久 '+spec.hp;
  for (const button of document.querySelectorAll('.mode')) {
    button.setAttribute('aria-pressed',button.dataset.pick===mode);
  }
  $('.lesson').innerHTML = brawl ? skillHint(team) : mode==='survival' ? '<kbd>Q</kbd> 分身　单车一命　最佳 '+bestRun(mapId,model).cleared+' 波' :
    mode==='castle' ? '<kbd>Q</kbd> 回声分身　<kbd>E</kbd> 指挥队友' : '';
  $('#modal small').textContent = [map.name,brawl?ruleNames[rule]+(practice?'练习':''):modes[mode],spec.name].join(' · ');
  $('#choice').textContent = [map.name,modes[mode],brawl?ruleNames[rule]:'',names[team],spec.name,brawl?$('.lesson').textContent:'','按回车开始'].filter(Boolean).join('，');
  $('#scene').setAttribute('aria-label',map.name+' · '+modes[mode]);
}

function pick(action,direction=1) {
  if (action==='sky') return toggleSky();
  if (action==='start') return start();
  if (action==='cup' || action==='album') return invitation(action==='cup'?'lobby':'album');
  const old = mode;
  if (action==='mode') mode=cycle(modes,mode,direction);
  if (Object.hasOwn(modes,action)) mode=action;
  const brawl = mode==='brawl';
  if (action==='map' && !brawl) smallMap=cycle(arenas,smallMap,direction);
  if (action==='map' && brawl) rule=cycle(ruleNames,rule,direction);
  if (action==='island' && brawl) bigMap=cycle(islands,bigMap,direction);
  if (action==='model') model=cycle(models,model,direction);
  if (action==='team') action=brawl ? cycle(factions,team,direction) : team==='duck'?'bear':'duck';
  if (brawl !== (old==='brawl')) choose(brawl ? lastSquad : duelTeam);
  else choose(sides.includes(action) ? action : team);
  audio.play('switch');
}

$('#team').addEventListener('click',e=>{
  const button = e.target.closest('[data-pick]');
  if (screen!=='team' || !button) return;
  audio.unlock();
  pick(button.dataset.pick);
});

const alerts = {
  rising:'潮水上涨 · 5 秒后请走木桥', low:'浅滩重开 · 涉水减速',
  converge:'移动城堡开始向灯塔汇聚',landfall:'城堡就位 · 准备争夺灯塔',
  beacon:'灯塔开放 · 累计独占 '+captureSeconds+' 秒获胜',finale:'城堡撤离 · 停止复活',
};

function start(series=null,index) {
  const round=series?.rounds[index];
  if (round) {
    mode='brawl';
    bigMap=round.mapId;
    model=round.model;
    rule=series.rule;
    choose(series.team);
    $('#modal small').textContent='三局邀请赛 · '+islands[mapId].name+' · '+models[model].name;
  }
  game = match(team,round?.seed??newSeed(),mode,mapId,model,rule,practice && !round);
  if (round) {
    game.cupRound=index;
    game.series=series;
    document.body.dataset.cup='yes';
  }
  $('#race').hidden=!round;
  $('#race').textContent=round?'邀请赛　'+(index+1)+' / 3　'+islands[mapId].name+(festival.saved?'':' · 仅本页'):'';
  best = game.wave ? bestRun(mapId,model) : null;
  view.reset();
  expires = 0;
  game.emit = (event,u) => {
    if (game.fast && event!=='end') return;
    view.effect(event,u,game);
    if (event==='eliminated' || alerts[event]) {
      notice = event==='eliminated' ? names[u.team]+'已淘汰' :
        game.coordinated && event==='landfall' ? '城堡就位 · 按 E 切换抢灯' :
        game.coordinated && event==='beacon' ? '独占全圈 ×1　独占金光 ×¼' : alerts[event];
      expires = game.time+2.6;
      audio.play('warn');
    } else if (event==='pickup' && u.team===team && (u.owner===game.active || u.kind==='shield')) {
      const type=packTypes[u.kind];
      notice=type.name+' · '+type.tip+'　'+type.seconds+' 秒';
      expires=game.time+1.55;
      audio.play('ready');
    } else if (event==='clear') {
      audio.play('ready');
    } else if (event==='wave') {
      notice = '第 '+game.wave+' 波来袭';
      expires = game.time+1.15;
      audio.play('warn');
    } else if (event==='order') {
      notice = {auto:'队友自主行动',attack:'队友'+orderName(),defend:'队友回防己堡',chase:chaseName()}[game.order];
      expires = game.time+1.2;
      audio.play('switch');
    } else if (event==='block' && u.id===game.active) {
      audio.play('block');
    } else if (event==='echo' && u.team===team) {
      audio.play('echo');
    } else if (event==='collapse' && !game.finale) {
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
    } else if (event==='out' && (mode!=='brawl' || u.team===team)) {
      audio.play('break');
      if (game.forts.length && game.time<expires) return;
      notice = names[u.team]+'的'+pilot(u)+'出局';
      expires = game.time+1.1;
    }
    else if (event==='shoot' && u.owner === game.active && !u.echo) audio.play('shoot');
    else if (event==='boost' && u.id===game.active) audio.play(u.drift?'drift':u.guard?'guard':u.leap?'leap':'boost');
    else if (event==='hit' && u.id===game.active) audio.play('hit');
    else if (event==='end') audio.play(game.winner===team?'win':game.winner==='draw'?'ready':'down');
  };
  change('play');
  audio.play('start');
  hud();
}

function tacticsHud(u) {
  const echo = $('#echo'), order = $('#order');
  const seconds = game.tape.length*step;
  const active = game.echo, cd = game.echoCooldown;
  const name=mode==='brawl' && team==='squirrel' ? traits[team].name : '分身';
  const label = !u.hp ? (game.wave ? '出局' : '等待复活') : game.intermission ? '修整中' : active ? (active.enhanced?'强化回放':'回放')+' '+active.remaining.toFixed(1)+'s' :
    cd ? '冷却 '+Math.ceil(cd)+'s' : seconds < echoMinimum ? '记录中' : name+' '+seconds.toFixed(1)+'s';
  const fill = active ? active.remaining/active.duration : cd ? 1-cd/cooldown(mode,team) : seconds/echoLimit;
  echo.querySelector('i').style.transform = 'scaleX('+fill+')';
  echo.classList.toggle('ready',!!u.hp && !cd && seconds >= echoMinimum);
  if (echo.querySelector('b').textContent!==label) echo.querySelector('b').textContent = label;
  if (game.wave) return;
  if (order.dataset.task!==game.order) order.dataset.task = game.order;
  order.classList.toggle('joint',jointAttack(game));
  if (order.querySelector('b').textContent!==orderName()) order.querySelector('b').textContent = orderName();
}

const clockLabel = seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
const phaseNames = {low:'低潮',rising:'涨潮',high:'满潮',falling:'退潮'};
const bridgeNames=['东北 · 西南','东南 · 西北'];
function crossingHud(state) {
  const label=$('#crossings'), player=game.units[game.active];
  const exit=!game.spectating && player.hp && exitLane(state,player)>=0;
  label.classList.toggle('warning',state.warning || !!exit);
  label.querySelector('strong').textContent=exit?'旧桥 · 只出不进':bridgeNames[state.pair]+' 通行';
  label.querySelector('small').textContent=exit?'请沿桥面驶离':
    state.warning ? state.seconds+' 秒换至'+bridgeNames[1-state.pair] : '浮桥 '+state.seconds+' 秒后换向';
}
function conditions() {
  const u=game.units[game.active], type=packTypes[u.buff?.kind];
  const ward=game.forts[sides.indexOf(team)].ward;
  const ground=u.hp && u.ground;
  const road=$('#road'), perk=$('#perk'), shield=$('#ward');
  const current=ground==='trail'?'车道 +22%':ground==='mud'?'泥地 −32%':'';
  if (road.textContent!==current) {
    road.textContent=current;
    road.classList.toggle('mud',ground==='mud');
  }
  const boost=type ? type.tip+' · '+Math.ceil(u.buff.left)+'s' : '';
  if (perk.textContent!==boost) {
    perk.textContent=boost;
    if (type) perk.style.setProperty('--tint',type.color);
  }
  const guard=ward ? '护堡 · '+Math.ceil(ward)+'s' : '';
  if (shield.textContent!==guard) shield.textContent=guard;
}
function islandHud() {
  const {tide,beacon,elapsed} = game;
  conditions();
  if (game.ferry) crossingHud(game.ferry);
  const water = $('#waters'), claims = $('#claims');
  const closing = !tide.deep && tide.changes>0 && tide.changes<=5;
  water.classList.toggle('deep',!!tide.deep || closing);
  water.querySelector('b').textContent = phaseNames[tide.phase] + (tide.changes ?
    ' · '+tide.changes+' 秒后'+(tide.deep?'可涉水':'封滩') : ' · 畅通');
  const sky=game.weather?.phase??'sun';
  if (water.dataset.sky!==sky) water.dataset.sky=sky;
  water.querySelector('small').textContent = (game.weather?.name??'晴天')+' · '+(tide.deep || closing ? '请走四座木桥' :
    game.units[game.follow??game.active]?.drift ? '漂行不减速' : '浅滩减速 40%');
  const next = elapsed<convergenceStart ? convergenceStart : elapsed<landfall ? landfall : beaconOpens;
  const label = next===convergenceStart ? '城堡汇聚' : next===landfall ? '城堡抵达' : '灯塔开放';
  const who = beacon.team ? names[beacon.team]+'独占 ×1' : beacon.scorer ? names[beacon.scorer]+'追光 ×¼' :
    !beacon.contested ? '进入灯塔光圈' : !beacon.chase ? '争夺中 · 暂停计分' :
    beacon.litCount>1 ? '光束争夺中' : '争圈中 · 追金光';
  const objective=$('#objective b');
  // The tiny radar sector can be covered by drivers, especially at landfall.
  const showBeam=beacon.chase && (beacon.open || beacon.preview);
  objective.classList.toggle('sweep',showBeam);
  if (showBeam) objective.style.setProperty('--angle',beacon.angle+'rad');
  objective.textContent = beacon.open ? who+' · '+captureSeconds+' 秒胜' :
    beacon.preview ? '首束金光在'+['东','南','西','北'][Math.round(beacon.start/(Math.PI/2))]+'侧 · '+Math.ceil(beaconOpens-elapsed)+' 秒开塔' :
    clockLabel(Math.ceil(next-elapsed))+' 后'+label;
  if (!beacon.open) {
    if (claims.childElementCount) claims.replaceChildren();
    return;
  }
  if (!claims.childElementCount) claims.innerHTML=sides.map(t=>'<span class="'+t+'"></span>').join('');
  for (const [i,b] of game.bases.entries()) {
    const tag=claims.children[i];
    tag.classList.toggle('out',!!b.out);
    tag.classList.toggle('earning',beacon.scorer===b.team);
    const seconds=Math.floor((beacon.scores[b.team]+1e-8)*10)/10;
    tag.textContent=names[b.team][0]+' '+(b.out?'×':seconds.toFixed(1));
  }
}

function hud() {
  const u = game.units[game.active];
  const left = Math.ceil((game.finale ? deadline : game.duration) - (game.elapsed ?? Math.max(0,game.time-ready)));
  const time = $('time');
  const brawl = mode==='brawl';
  if (brawl) { updateWeather(); islandHud(); }
  const label = game.wave ? '第 '+game.wave+' 波' : clockLabel(Math.max(0,left));
  if (time.textContent !== label) {
    time.textContent = label;
    time.classList.toggle('late',!game.wave && left<=10);
  }
  for (const [i,fort] of game.forts.entries()) {
    const badge = $('#score .'+fort.team+' b');
    const label = game.bases[i].out ? '淘汰' : game.finale ? '决胜' :
      fort.hp ? (brawl?'':names[fort.team][0]+'堡 ')+fort.hp : '失守';
    if (badge.textContent!==label) {
      badge.textContent = label;
      badge.style.setProperty('--health',(fort.hp/fort.maxHp*100)+'%');
      badge.classList.toggle('fallen',!fort.hp || !!game.finale);
    }
  }
  for (const side of brawl ? sides : sides.slice(0,2)) {
    const pips = $('#score .'+side+' span');
    const count = teamStats(game,side).alive;
    if (game.wave) {
      const label = side===team ? '击退 '+u.points : game.intermission ? '下波 '+game.incoming.length : '剩余 '+count;
      const badge = $('#score .'+side+' b');
      if (badge.textContent!==label) badge.textContent = label;
      badge.classList.remove('fallen');
      continue;
    }
    if (Number(pips.dataset.count) === count) continue;
    pips.dataset.count = count;
    pips.innerHTML = '<i></i>'.repeat(count)+'<i class="out"></i>'.repeat(3-count);
    pips.setAttribute('aria-label',count+' 辆在场');
  }
  $('#hints').classList.toggle('quiet',game.time>9 || !!game.spectating);
  $('#order').hidden = !!game.finale && !game.coordinated;
  const watch = $('#watch');
  if (game.spectating) {
    const subject = game.units[game.follow];
    if (!watch.textContent) clearPointer();
    watch.textContent = '本队已淘汰　'+(subject ? '观战 '+names[subject.team]+' · '+pilot(subject) : '等待复活')+
      '　空格 换车　Enter '+(game.cupRound==null?'重开':game.fast?'恢复观战':'快进结算')+'　Esc 菜单';
  } else watch.textContent = '';
  const camp = game.bases.find(b => b.team===team);
  if (camp || game.wave) tacticsHud(u);
  const nearby = camp && Math.hypot(u.x-camp.x,u.z-camp.z) <= camp.r;
  const wading = brawl && surface(u.x,u.z)==='shallows';
  $('#who').textContent = models[u.model].name+(u.respawn?' · 复活中':u.shield?' · 保护中':nearby && camp.healing?' · 修复中':wading?' · 涉水中':' · 耐久');
  $('#hp').textContent = u.hp;
  $('#dash i').style.transform = 'scaleX('+(1-u.dash/models[u.model].dash)+')';
  const dash=brawl && traits[team].key==='空格' ? traits[team].name : '短冲';
  const action=u.guard?'护盾中':u.drift?'漂行中':u.leap?'腾空中':'';
  $('#dash').classList.toggle('acting',!!action && !!u.hp);
  $('#dash b').textContent = action && u.hp ? action+' '+(u.guard||u.drift||u.leap).toFixed(1)+'s' :
    u.dash ? dash+' '+u.dash.toFixed(1)+'s' : '空格 '+dash;
  const intro = game.offset ? (game.coordinated?'追光练习 · 按 E 切换抢灯':'占塔练习') :
    game.ferry?'风车渡口 · 绿灯浮桥可跨岸':brawl?'守住城堡，争夺灯塔':camp?'击破敌堡，阻止复活':game.wave?'单车一命，迎接第一波':'击退对方全队';
  const tip = !nearby || game.finale ? '' : !camp.online ? '城堡失守 · 营地停用' :
    u.hp<u.maxHp && !camp.healing ? '停火片刻即可修复' : '';
  $('#call').textContent = game.time<ready ? intro+'　'+Math.ceil(ready-game.time) :
    game.time<ready+.65 ? '出发！' : u.respawn ? '回营复活　'+Math.ceil(u.respawn)+' 秒' :
    game.intermission ? (game.repaired?'耐久 +'+game.repaired:'本波通过')+'　下波倒计时 '+Math.ceil(game.intermission) :
    game.time<expires ? notice : tip;
  showTable();
}

const keys = new Set(['Enter','NumpadEnter','KeyW','KeyS','KeyA','KeyD','KeyF','KeyM','KeyV','KeyQ','KeyE',
  'KeyZ','KeyX','KeyC','KeyT','KeyP','KeyR','KeyB','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','Escape','Tab']);
window.addEventListener('keydown',e => {
  const key = e.code;
  if (!keys.has(key) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat) return;
  audio.unlock();
  const enter = key==='Enter'||key==='NumpadEnter';
  if (key==='KeyB' && mode==='brawl') return toggleSky();
  if (key==='KeyM') {
    audio.mute(muted = !muted);
    $('#sound').classList.toggle('muted',muted);
    $('#sound span').textContent = muted?'声音关':'声音开';
    if (!muted) audio.play('switch');
    return;
  }
  if (key==='KeyV') {
    driveSound = !driveSound;
    if (!driveSound) audio.update(0,false);
    $('#drive-sound b').textContent = driveSound?'行驶声开':'行驶声关';
    if (!muted) audio.play('switch');
    return;
  }
  if (screen==='festival') return festival.keydown(key);
  if (screen==='team') {
    if (enter) start();
    else if (mode==='brawl' && key==='KeyT') invitation('lobby');
    else if (mode==='brawl' && key==='KeyP') invitation('album');
    else if (key==='KeyZ') pick('map');
    else if (key==='KeyC' && mode==='brawl') pick('island');
    else if (key==='KeyX') pick('model');
    else if (key==='ArrowUp'||key==='KeyW') pick('mode',-1);
    else if (key==='ArrowDown'||key==='KeyS') pick('mode');
    else if (key==='ArrowLeft'||key==='KeyA') pick(mode==='brawl'?'team':'duck',-1);
    else if (key==='ArrowRight'||key==='KeyD') pick(mode==='brawl'?'team':'bear');
  } else if (screen==='play') {
    if (key==='Escape') change('pause');
    else if (game.spectating && enter) {
      if (game.cupRound!=null) game.fast=!game.fast;
      else start();
    }
    else if (game.spectating && key==='Space') nextView(game);
    else {
      held.add(key);
      if (key==='Tab') clearPointer();
      if (mode!=='relay' && !tab() && game.time>=ready && !game.intermission) {
        if (key==='KeyQ') cast = true;
        if (key==='KeyE' && game.bases.length) orders++;
      }
      if (key.startsWith('Arrow') || key==='KeyF') {
        tapped = aimKeys();
        if (!firing) clearPointer();
      }
      if (['Space','ShiftLeft','ShiftRight'].includes(key)) burst = true;
    }
  } else {
    if (key==='Escape') return change(screen==='pause'?'play':'team');
    if (enter) return confirmMenu(selected);
    const n = options().length;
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
    rest += game.fast ? step*120 : dt;
    const cmd = {
      throttle:axis('KeyW','KeyS'), turn:axis('KeyD','KeyA'),
      ...(tapped || aimKeys()),
      dash:burst,echo:cast,order:orders,
    };
    while (rest + 1e-9 >= step) {
      rest -= step;
      const target = click || pointer;
      cmd.mouseAim = target && !game.spectating ? view.pointerAngle(game,target) : undefined;
      cmd.mouseFire = firing || !!click;
      click = null;
      play(game,cmd);
      cmd.dash = burst = false;
      cmd.echo = cast = false;
      cmd.order = orders = 0;
      if (tapped) { tapped = null; Object.assign(cmd,aimKeys()); }
      if (game.winner) { change('result'); break; }
    }
    audio.update(game.rolling*driveSpeed/models[game.units[game.active].model].speed,screen==='play' && driveSound);
    hud();
  }
  const aiming = screen==='play' && !held.has('KeyF') && ![...held].some(key=>key.startsWith('Arrow'));
  view.draw(game,team,mode,screen==='play'||screen==='team'?dt:0,aiming ? pointer : null,mapId,model,festival.flag);
  requestAnimationFrame(frame);
}
change('team');
if (params.get('cup')==='1') invitation('lobby');
else if (params.get('album')==='1') invitation('album');
if (inspect) {
  window.bayState = () => ({
    dynamicWeather,weather:game?.weather??null,
    packs:game?.packs?.map(p=>({...p})),packTime:game?.packTime,bounds:game?.bounds,
    mapId,model,wave:game?.wave||0,cleared:game?.cleared||0,intermission:game?.intermission||0,
    tide:game?.tide && {...game.tide},converging:!!game?.converging,elapsed:game?.elapsed,
    rule,practice:!!game?.offset,cupRound:game?.cupRound,festival:festival.info(),fast:!!game?.fast,
    ferry:game?.ferry && {...game.ferry,held:[...game.ferry.held]},
    beacon:game?.beacon && {...game.beacon,scores:{...game.beacon.scores},lightScores:{...game.beacon.lightScores}},
    spectating:!!game?.spectating,follow:game?.follow,finale:!!game?.finale,focus:game?.focus?.team,
    incoming:game?.incoming?.map(p=>({...p}))||[],cover:fields[mapId].cover.map(p=>({...p})),
    screen,team,mode,tab:tab(),muted,driveSound,time:game?.time||0,active:game?.active,rolling:game?.rolling||0,
    aimOrigin:game && view.aimOrigin(game),
    order:game?.order || 'auto',echoCooldown:game?.echoCooldown || 0,
    joint:game ? jointAttack(game) : false,
    echo:game?.echo ? {...game.echo,trail:game.echo.trail.map(p=>({...p}))} : null,
    forts:game?.forts.map(f=>({...f})) || [], bases:game?.bases.map(b=>({...b})) || [],
    reason:game?.reason, units:game?.units.map(u=>({...u})) || [], shots:game?.shots||0,
    dashes:game?.dashes||0, winner:game?.winner||null, ...view.info(game),
    orbs:game?.orbs.map(b => ({...b})) || [],
  });
}
requestAnimationFrame(frame);
