import { deltaText, saveNotice, sectorRows, splitNotice } from './result.js';
import { SS01, SAND, JUMP } from './stage.js';

const pad = value => String(value).padStart(2,'0');
function timestamp(ms) {
  return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}
export function createRallyHud(stage,{ exitUrl,start,retry,recover,toggleMenu,practice,alternate,preferences,toggleView,
  config=practice?JUMP:SS01, sectorUrl, toggleGhost }) {
  const short=config.mode==='sector', full=config.mode==='full';
  const first=config.gates[0]?.id, last=config.gates.at(-1)?.id;
  const description=practice?'按住 W 直冲跳台，落地后按 R 再来一次。':
    short?'助跑 '+config.approachM+' 米。正向过 '+first+' 开始计时，过 '+last+' 停表。短练成绩独立保存。':
    '依次穿过 '+(config.gates.length-2)+' 道旗门后冲线。离道仍计时，漏门可返回正向补过。';
  const root=document.createElement('section');
  root.id='rally-hud';
  root.dataset.mode=config.mode;
  root.setAttribute('aria-label','赛段计时');
  root.innerHTML=`
    <div class="ss-title"><b></b><span></span></div>
    <a id="ss-choose-jump">
      <svg viewBox="0 0 28 18" width="28" height="18" aria-hidden="true">
        ${full?'<path fill="currentColor" d="M0 16v-2c7 0 11-4 14-9v11zM19 11l9 3v2h-9z"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2" d="M12 5Q20 -2 27 8"/>':
          '<path fill="none" stroke="currentColor" stroke-width="3" d="M11 2 4 9l7 7M4 9h20"/>'}
      </svg>${full?JUMP.name:'返回 SS01'}
    </a>
    <a id="ss-choose-sector" hidden>
      <svg viewBox="0 0 28 18" width="28" height="18" aria-hidden="true">
        <path fill="none" stroke="currentColor" stroke-width="2.5" d="M1 3h16a6 6 0 0 1 0 12H7m4-4-4 4 4 4"/>
      </svg>练${SAND.name} · ${SAND.length} m
    </a>
    <div class="ss-watch" ${practice?'hidden':''}><time>00:00.000</time><div class="ss-line"><i></i></div></div>
    <div id="ss-record" hidden></div>
    <div id="ss-split" role="status" hidden><span></span><b></b></div>
    <div id="ss-approach" hidden></div>
    <div id="ss-ghost" hidden><kbd>B</kbd><span></span></div>
    <section id="ss-result" aria-label="冲线成绩" hidden>
      <header><span>${short?'短练用时':'本趟用时'}</span><strong></strong></header>
      <div id="ss-best" hidden><span></span><b></b></div>
      <div id="ss-entry" hidden></div>
      <div id="ss-sector-best" hidden><span></span><b></b></div>
      <table ${short?'hidden':''}>
        <thead><tr><th>路段</th><th>用时 / 秒</th><th>本段差 / 秒</th></tr></thead>
        <tbody id="ss-sectors"></tbody>
      </table>
      <div id="ss-save" role="status"></div>
      <a id="ss-practice-sector" hidden>练${SAND.name}　→</a>
      <a id="ss-back-stage" hidden>返回 SS01　→</a>
    </section>
    <button type="button" id="ss-menu" aria-label="赛段菜单" title="赛段菜单 (H)" aria-expanded="false" aria-controls="ss-drawer"><svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6H21 M3 12H21 M3 18H21"/></svg><span>H</span></button>
    <div class="ss-pace"><strong>0.0</strong> m/s</div>
    <div id="ss-cue" role="status"></div>
    <div id="ss-assist" hidden>
      <button type="button" id="ss-recover" aria-describedby="ss-recovery-note" hidden>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10a9 9 0 1 1 2 8M3 4v6h6M8 14h8l-2-4h-4z"/></svg>
        <span>扶正车辆</span><kbd>F</kbd>
      </button>
      <span role="status" id="ss-recovery-note" hidden></span>
    </div>
    <button type="button" id="ss-start"><kbd>空格</kbd><span>发车</span><i aria-hidden="true"></i></button>
    <aside id="ss-drawer" hidden>
      <header><b></b><button type="button" id="ss-close">收起　H</button></header>
      <p></p>
      <fieldset class="ss-views">
        <legend>驾驶镜头</legend>
        <label><input type="checkbox" id="ss-auto-turn">弯心偏移 <kbd>C</kbd></label>
        <label><input type="checkbox" id="ss-auto-jump">飞坡特写 <kbd>J</kbd></label>
      </fieldset>
      <fieldset class="ss-views ss-ghost-option" ${full?'':'hidden'}>
        <label><input type="checkbox" id="ss-auto-ghost">个人最佳幽灵 <kbd>B</kbd></label><span>隐藏仍显示段差</span>
      </fieldset>
      <dl><dt>油门 / 半油门</dt><dd>W / Shift + W</dd>
      <dt>转向</dt><dd>A　D</dd><dt>制动 / 倒车</dt><dd>空格 / S</dd>
      <dt>环视 / 缩放</dt><dd>左键拖动 / 滚轮</dd>
      <dt>翻车落稳后扶正</dt><dd>F / 手柄 Y</dd>
      <dt>${short?'重新练习':'重新发车'}</dt><dd>R</dd></dl>
      <a id="ss-exit">${full?'退出赛段':'返回 SS01'}　Esc</a>
    </aside>`;
  stage.append(root);
  const find=s=>root.querySelector(s);
  const drawer=find('#ss-drawer'), menu=find('#ss-menu'), button=find('#ss-start');
  const assist=find('#ss-assist'), lift=find('#ss-recover'), note=find('#ss-recovery-note');
  const shortcut=lift.querySelector('kbd');
  lift.onclick=()=>recover?.();
  const watch=find('time'), progress=find('.ss-line i'), speed=find('.ss-pace strong'), cue=find('#ss-cue');
  const key=button.querySelector('kbd'), action=button.querySelector('span');
  find('.ss-title b').textContent=config.badge;
  find('.ss-title span').textContent=config.name;
  drawer.querySelector('header b').textContent=config.name;
  drawer.querySelector('p').textContent=description;
  for(const gate of config.gates) if(gate.kind==='split') {
    const mark=document.createElement('span');
    mark.style.left=gate.s/config.length*100+'%';
    progress.parentElement.append(mark);
  }
  const link=find('#ss-exit');
  link.href=exitUrl;
  const picker=find('#ss-choose-jump');
  picker.href=alternate;
  const sectorPicker=find('#ss-choose-sector'), train=find('#ss-practice-sector'), back=find('#ss-back-stage');
  if(full && sectorUrl) {
    train.href=sectorPicker.href=sectorUrl;
    train.hidden=false;
  }
  if(short) { back.href=exitUrl;back.hidden=false; }
  const approach=find('#ss-approach'), ghost=find('#ss-ghost'), ghostToggle=find('#ss-auto-ghost');
  const entry=find('#ss-entry'), previous=find('#ss-sector-best');
  const target=find('#ss-record'), split=find('#ss-split'), card=find('#ss-result');
  const total=find('#ss-result strong'), base=find('#ss-best'), saved=find('#ss-save');
  const sectors=find('#ss-sectors'), deltaHead=find('#ss-result thead th:last-child');
  const names=config.labels;
  let shownRun=null;
  function difference(el,ms) {
    el.dataset.delta=ms===0?'even':ms<0?'ahead':'behind';
    write(el,deltaText(ms));
  }
  function showResult(race,comparison) {
    const {opponent,loading}=comparison;
    const staging=race.status==='ready' || race.status==='countdown';
    target.hidden=!staging || !(opponent || loading);
    if(!target.hidden) write(target,opponent?'个人最佳　'+timestamp(opponent.elapsedMs):'读取最佳中…');

    const notice=splitNotice(race,opponent);
    split.hidden=!notice;
    if(notice) {
      const {index,atMs,cumulative}=notice;
      write(split.firstElementChild,names[index]+' · 累计 '+timestamp(atMs));
      split.lastElementChild.hidden=cumulative===null;
      if(cumulative!==null) difference(split.lastElementChild,cumulative);
    }
    card.hidden=race.status!=='finished';
    if(card.hidden) {
      if(shownRun!==null) {
        shownRun=null;
        sectors.replaceChildren();
        write(saved,'');
      }
      return;
    }
    write(saved,saveNotice(comparison));
    // Repaint the save message after an asynchronous commit. Never replace
    // the start-of-run comparison with a newly saved opponent.
    if(shownRun===race.runId) return;
    shownRun=race.runId;
    write(total,timestamp(race.elapsedMs));
    const rows=sectorRows(race,opponent);
    const gap=rows.at(-1)?.cumulative;
    deltaHead.hidden=base.hidden=gap==null;
    if(!base.hidden) {
      write(base.firstElementChild,'发车时最佳　'+timestamp(opponent.elapsedMs));
      difference(base.lastElementChild,gap);
    }
    sectors.replaceChildren();
    for(const {index,ms,delta} of rows) {
      const row=sectors.insertRow();
      row.insertCell().textContent=names[index];
      row.insertCell().textContent=(ms/1000).toFixed(3);
      if(delta!==null) difference(row.insertCell(),delta);
    }
  }
  function showSector(race,sector={}) {
    const {status,elapsedMs}=race;
    const {entrySpeed,previousMs,bestMs}=sector;
    const ready=status==='ready';
    target.hidden=!(ready || status==='countdown') || !Number.isFinite(bestMs);
    if(!target.hidden) write(target,'短练最佳　'+timestamp(bestMs));
    approach.hidden=!(ready || (status==='running' && race.approach));
    if(!approach.hidden) write(approach,ready?first+' → '+last+' · 计时 '+config.length+' 米':
      '助跑不计时 · 正向过 '+first+' 开表');
    card.hidden=status!=='finished';
    if(card.hidden) return;
    write(total,timestamp(elapsedMs));
    entry.hidden=!Number.isFinite(entrySpeed);
    if(!entry.hidden) write(entry,'入口速度　'+entrySpeed.toFixed(2)+' m/s');
    previous.hidden=!Number.isFinite(previousMs);
    if(!previous.hidden) {
      write(previous.firstElementChild,'练习前最佳　'+timestamp(previousMs));
      difference(previous.lastElementChild,elapsedMs-previousMs);
    }
    write(saved,sector.status==='ineligible'?'本趟未计入短练最佳':
      saveNotice(sector).replace('个人最佳','短练最佳'));
  }
  function showGhost(race,comparison,state) {
    const {opponent}=comparison;
    const available=state?.available || !!opponent;
    ghost.hidden=!(race.status==='ready' || (available && ['running','countdown'].includes(race.status)));
    if(ghost.hidden) return;
    const enabled=state?.enabled ?? (preferences.ghost!==false);
    const ended=opponent && race.elapsedMs>=opponent.elapsedMs;
    write(ghost.lastElementChild,!enabled?'幽灵已隐藏':!available?'完赛后解锁幽灵':
      ended?'幽灵已冲线':'追逐个人最佳');
  }
  function showChoices() {
    picker.hidden=root.dataset.state!=='ready' || !drawer.hidden;
    sectorPicker.hidden=picker.hidden || !full || !sectorUrl;
  }
  const toggles=['turn','jump'];
  function showPreferences() {
    for (const key of toggles) find('#ss-auto-'+key).checked=preferences[key];
    ghostToggle.checked=preferences.ghost!==false;
  }
  showPreferences();
  for(const key of toggles) find('#ss-auto-'+key).onchange=()=>toggleView(key);
  ghostToggle.onchange=()=>toggleGhost?.();
  drawer.insertBefore(document.querySelector('#audio-settings'),link);
  menu.onclick=find('#ss-close').onclick=toggleMenu;
  button.onclick=()=>root.dataset.state==='ready' ? start() : retry();
  function write(el,value) { if(el.textContent!==value) el.textContent=value; }
  return {
    showPreferences,
    setMenu(open) {
      drawer.hidden=!open;
      showChoices();
      menu.setAttribute('aria-expanded',String(open));
      if(open) find('#ss-close').focus({preventScroll:true});
    },
    update(race,pose,comparison={},extras={}) {
      const {status,elapsedMs,countdown,progressM,reason,warning}=race;
      const rescue=extras.recovery;
      const offer=Boolean(rescue?.available);
      const assisted=rescue?.used && status==='running' && !practice;
      assist.hidden=!(offer || assisted);
      lift.hidden=!offer;
      if(offer) write(shortcut,extras.padConnected?'F / Y':'F');
      const hint=offer ? (rescue.noRoom?'附近无安全落点，按 R 重试':
        practice?'按 R 重新发车':'扶正后可继续，本趟不计最佳') : assisted?'已扶正 · 本趟仅练习':'';
      note.hidden=!hint;
      write(note,hint);
      if(root.dataset.state!==status) {
        root.dataset.state=status;
        showChoices();
        button.hidden=!['ready','invalid','finished'].includes(status);
        write(key,status==='ready'?'空格':'R');
        if(status!=='ready') write(action,short?'再练一次':'重新发车');
      }
      if(status==='ready') write(action,extras.padConnected?'键盘发车 · 手柄请按下再松开 A':short?'开始助跑':'发车');
      write(watch,timestamp(elapsedMs));
      if(config.length>0) progress.style.transform='scaleX('+Math.min(1,Math.max(0,progressM/config.length))+')';
      write(speed,pose.planarSpeed.toFixed(1));
      if(short) showSector(race,extras.sector??{});
      if(full) {
        showResult(race,comparison);
        showGhost(race,comparison,extras.ghost);
      }
      const missed = race.missedGate;
      const reminder = race.missedTurn ? '返回必经弯箭头' : !missed ? '' : missed===last ? '返回正向冲线' :
        /^CP\d+$/.test(missed)?'补过 '+missed.slice(2)+' 号门':'补过 '+missed;
      const text=status==='countdown'?String(countdown):status==='invalid'?reason:
        status==='running'?(!short && elapsedMs<650?'GO':warning?'返回赛道':reminder):
        status==='finished' && pose.planarSpeed>.15?'冲线 · 空格制动':'';
      write(cue,text);
      cue.toggleAttribute('data-go',text==='GO');
      cue.hidden=!text;
    }
  };
}
