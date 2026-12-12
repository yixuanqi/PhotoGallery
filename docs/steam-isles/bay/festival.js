import {islands,factions,models,cycle} from './expedition.js?v=0.13.0';
import {createCup,nextRound,recordRound,standings,loadCup,saveCup,clearCup} from './cup.js?v=0.13.0';
import {awards,loadAlbum,saveAlbum,souvenir,unlocked} from './album.js?v=0.13.0';
import {flagArt} from './cup-art.js?v=0.13.0';

const medalTypes=Object.keys(awards);
const teamIcon=id=>`<img src="./bay/${id}.svg" alt="">${factions[id].name}`;
const key=(code,label,act,cls='')=>`<button class="${cls}" data-event="${act}"><kbd>${code}</kbd> ${label}</button>`;
const back=()=>key('Esc','返回','back','return');
const mapName=id=>islands[id].name;
const rankName=(row,all)=>(all.some(other=>other!==row && other.rank===row.rank)?'并列':'')+'第 '+row.rank+' 名';
const pointsIn=(round,team)=>round.result?.rows.find(row=>row.team===team).points;
const rules={chase:'灯塔追光',classic:'经典占塔'};

function routeRibbon(cup,index) {
  return '<ol class="stages">'+cup.rounds.map(({mapId,result},i)=>{
    const label=result ? '+'+pointsIn(cup.rounds[i],cup.team)+' 分' : '第 '+(i+1)+' 局';
    return `<li class="${result?'finished':i===index?'current':''}"><span>${label}</span>${mapName(mapId)}</li>`;
  }).join('')+'</ol>';
}

function board(cup) {
  const sorted=standings(cup);
  return '<table class="cup-table"><thead><tr><th>总排名</th><th>阵营</th><th>首局</th><th>次局</th><th>末局</th><th>积分</th></tr></thead><tbody>'+
    sorted.map(row=>`<tr class="${row.team} ${row.team===cup.team?'mine':''}"><td>${rankName(row,sorted)}</td>
      <th>${teamIcon(row.team)}</th>${cup.rounds.map(r=>'<td>'+(pointsIn(r,row.team)??'·')+'</td>').join('')}<td>${row.points}</td></tr>`).join('')+
    '</tbody></table>';
}

export function makeFestival({launch,leave,switchSound,seed}) {
  const panel=document.querySelector('#festival'), label=document.querySelector('#cup-name');
  const book=loadAlbum();
  let active=loadCup(), draft, complete, page, reward, pick=0, owner, previous, saved=true, albumSaved=true;
  const updateLabel=()=>{label.textContent=active?'续赛 · 第 '+(nextRound(active)+1)+' 局':'三局邀请赛';};
  updateLabel();

  function open(section,choices) {
    previous=choices;
    owner=choices.team;
    page=section;
    if (page==='lobby') {
      draft=active || createCup(owner,choices.mapId,choices.model,choices.rule,seed());
    } else if (page==='album') {
      pick=Math.max(0,medalTypes.indexOf(book.flag));
    }
    render();
  }
  function lobby() {
    const i=nextRound(draft), round=draft.rounds[i];
    const intro=active ? '继续赛程 · 阵营和规则已锁定' : '约 15 分钟 · 每局都能换车';
    const rulesLabel=active ? rules[draft.rule] : key('Z',rules[draft.rule]+' ▸','rule');
    const teams=Object.keys(factions).map(id=>
      `<button class="${id}" data-event="${id}" aria-pressed="${id===draft.team}" ${active?'disabled':''}>${teamIcon(id)}</button>`).join('');
    return `<div class="strap">${intro}</div><h2 id="event-title">三局邀请赛</h2>
      <div class="squads">${teams}</div>
      ${routeRibbon(draft,i)}
      <div class="options">${active?'':key('C','首图 ▸','island')}${rulesLabel}
        ${key('X',models[round.model].name+' ▸','model')}</div>
      ${i ? board(draft) : '<p>每局按名次得 <b>5 / 3 / 2 / 1</b> 分，三局总分决胜。<br>存活队比灯塔进度，出局越晚排名越高。<br>同帧出局或同分并列，下一名跳号。</p>'}
      <p class="note">${!saved?'浏览器无法保存，本次进度只在当前页面有效。':active?'已保留结算成绩，从未完成局的开头继续。':'← → 选队 · 完整赛程，开赛后锁定阵营和规则'}</p>
      <div class="actions">${back()}${active?key('R','放弃赛程','discard','plain'):''}
      ${key('Enter',(active?'继续第 '+(i+1)+' 局':'开启首局')+' ▸','start','primary')}</div>`;
  }
  function finalPage() {
    const rows=standings(complete), mine=rows.find(row=>row.team===complete.team);
    const title=mine.rank===1 ? (rows[1].rank===1?'并列冠军':'邀请赛冠军') : '邀请赛 · '+rankName(mine,rows);
    return `<div class="strap">${factions[mine.team].name} · 三局完赛 · ${mine.points} 分</div>
      <h2 id="event-title">${title}</h2>${board(complete)}
      <div class="prize">${flagArt(reward,mine.team)}<div>本届纪念 · ${awards[reward].name}
      <small>${albumSaved?'成绩已收入纪念册，可随时更换车旗。':'浏览器无法保存，纪念册仅在本页有效。'}</small></div></div>
      <div class="actions">${back()}${key('P','纪念册','album')}
      ${key('Enter',book.flag===reward?'返回选队':'装备车旗','wear','primary')}</div>`;
  }
  function album() {
    const id=medalTypes[pick], wearing=book.flag===id;
    const badges=medalTypes.map((type,i)=>{
      const won=unlocked(book,type);
      return `<button data-event="badge-${i}" class="${won?'':'locked'}" aria-pressed="${pick===i}">
        ${flagArt(type,owner)}<strong>${awards[type].name}</strong>
        <small>${won?(book.flag===type?'已装备':'已获得'):awards[type].goal}</small></button>`;
    }).join('');
    const cards=book.cards.map(c=>`<li class="${c.team}"><strong>${teamIcon(c.team)}</strong>
      <span>${mapName(c.mapId)}出发</span><span>${c.points.join(' + ')} 分</span><b>第 ${c.rank} 名</b></li>`).join('');
    const best=book.played?' · 最佳第 '+book.best+' 名':'';
    return `<div class="strap">三局邀请赛 · 完赛 ${book.played} 次${best}</div>
      <h2 id="event-title">航海纪念册</h2><div class="medals">${badges}</div>
      ${cards?'<ul class="cards">'+cards+'</ul>':'<p>完成三局邀请赛，收下第一枚纪念章。<br>纪念册会保留最近三次赛程的成绩。</p>'}
      <p class="note">${albumSaved?'← → 挑选车旗 · 仅改变外观':'存储不可用，装备仅在本页有效。'}</p>
      <div class="actions">${back()}${unlocked(book,id)?key('Enter',wearing?'换回原旗':'装备'+awards[id].name,'wear','primary'):key('T','去邀请赛','invite','primary')}</div>`;
  }
  function render() {
    const html=page==='lobby'?lobby():page==='podium'?finalPage():page==='album'?album():
      `<div class="strap">${factions[active.team].name} · 已完成 ${nextRound(active)} 局</div>
      <h2 id="event-title">放弃本届邀请赛？</h2><p>放弃后，本届的积分和赛程将被清除。<br>已获得的车旗和纪念册记录会保留。</p>
      <div class="actions">${key('Esc','取消','back','primary')}${key('Enter','确认放弃','erase')}</div>`;
    panel.hidden=false;
    panel.dataset.page=page;
    panel.innerHTML=`<section>${html}</section>`;
  }
  function action(what) {
    switchSound();
    if (what==='back') {
      if (page!=='discard') return leave();
      page='lobby';
    } else if (page==='discard') {
      if (what!=='erase') return;
      saved=clearCup();
      active=null;
      updateLabel();
      return leave();
    } else if (page==='lobby') {
      const i=nextRound(draft);
      if (what==='start') {
        active=draft;
        saved=saveCup(active);
        updateLabel();
        return launch(active,i);
      }
      if (what==='model') draft.rounds[i].model=cycle(models,draft.rounds[i].model);
      else if (what==='discard' && active) page='discard';
      else if (active) return;
      else if (what==='island') draft=createCup(draft.team,cycle(islands,draft.rounds[0].mapId),draft.rounds[0].model,draft.rule,draft.seed);
      else if (what==='rule') draft.rule=cycle(rules,draft.rule);
      else if (what==='left'||what==='right') draft.team=cycle(factions,draft.team,what==='left'?-1:1);
      else if (Object.hasOwn(factions,what)) draft.team=what;
    } else if (page==='podium' && what==='album') {
      page='album'; pick=medalTypes.indexOf(reward);
    } else if (what==='wear') {
      const type=page==='podium'?reward:medalTypes[pick];
      if (!unlocked(book,type)) return;
      if (page==='podium' && book.flag===type) return leave();
      book.flag=type===book.flag?'none':type;
      albumSaved=saveAlbum(book);
      if (albumSaved) return leave();
      page='album';
    } else if (page==='album') {
      if (what==='invite') return open('lobby',previous);
      if (what==='left' || what==='right') pick=(pick+(what==='left'?2:1))%3;
      else if (what.startsWith('badge-')) pick=Number(what.slice(-1));
    }
    render();
  }
  panel.addEventListener('click',event=>{
    const button=event.target.closest('[data-event]');
    if (button && !button.disabled) action(button.dataset.event);
  });
  function keydown(code) {
    const confirm=page==='lobby'?'start':page==='discard'?'erase':
      page==='album' && !unlocked(book,medalTypes[pick])?'invite':'wear';
    const what={Escape:'back',Enter:confirm,NumpadEnter:confirm,ArrowLeft:'left',ArrowRight:'right',KeyA:'left',KeyD:'right',
      KeyX:'model',KeyC:'island',KeyZ:'rule',KeyR:'discard',KeyP:'album',KeyT:'invite'}[code];
    if (what) action(what);
  }
  function settle(game) {
    const i=game.cupRound;
    if (!active || !recordRound(active,i,game)) throw new Error('Invalid invitation result');
    const cup=active;
    if (i===2) {
      complete=cup;
      active=null;
      reward=souvenir(book,complete);
      albumSaved=saveAlbum(book);
    } else cup.rounds[i+1].model=cup.rounds[i].model;
    saved=saveCup(cup);
    updateLabel();
    const mine=standings(cup).find(row=>row.team===cup.team);
    return {rows:cup.rounds[i].result.rows,total:mine.points,rank:mine.rank};
  }
  return {open,keydown,settle,
    hide(){panel.hidden=true;},
    get flag(){return book.flag;},
    get saved(){return saved;},
    info(){return {page:panel.hidden?null:page,active,book,complete};},
  };
}
