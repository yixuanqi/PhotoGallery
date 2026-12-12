const pad = value => String(value).padStart(2,'0');
function timestamp(ms) {
  return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}
export function createRallyHud(stage,{ exitUrl,start,retry,toggleMenu,practice,alternate,preferences,toggleView }) {
  const root=document.createElement('section');
  root.id='rally-hud';
  root.setAttribute('aria-label','赛段计时');
  root.innerHTML=`
    <div class="ss-title"><b>${practice?'FREE':'SS 01'}</b><span>${practice?'三浪飞坡':'风旗上山'}</span></div>
    <a id="ss-choose-jump">
      <svg viewBox="0 0 28 18" width="28" height="18" aria-hidden="true">
        <path fill="currentColor" d="M0 16v-2c7 0 11-4 14-9v11zM19 11l9 3v2h-9z"/>
        <path fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2" d="M12 5Q20 -2 27 8"/>
      </svg>${practice?'返回 SS01':'三浪飞坡'}
    </a>
    <div class="ss-watch" ${practice?'hidden':''}><time>00:00.000</time><div class="ss-line"><i></i></div></div>
    <button type="button" id="ss-menu" aria-label="赛段菜单" title="赛段菜单 (H)" aria-expanded="false" aria-controls="ss-drawer"><svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6H21 M3 12H21 M3 18H21"/></svg><span>H</span></button>
    <div class="ss-pace"><strong>0.0</strong> m/s</div>
    <div id="ss-cue" role="status"></div>
    <button type="button" id="ss-start"><kbd>空格</kbd><span>发车</span><i aria-hidden="true"></i></button>
    <aside id="ss-drawer" hidden>
      <header><b>${practice?'三浪飞坡':'松溪 01'}</b><button type="button" id="ss-close">收起　H</button></header>
      <p>${practice?'按住 W 直冲跳台，落地后按 R 再来一次。':'依次穿过 10 道旗门后冲线。离道仍计时，漏门可返回正向补过。'}</p>
      <fieldset class="ss-views">
        <legend>驾驶镜头</legend>
        <label><input type="checkbox" id="ss-auto-turn">弯心偏移 <kbd>C</kbd></label>
        <label><input type="checkbox" id="ss-auto-jump">飞坡特写 <kbd>J</kbd></label>
      </fieldset>
      <dl><dt>油门 / 半油门</dt><dd>W / Shift + W</dd>
      <dt>转向</dt><dd>A　D</dd><dt>制动 / 倒车</dt><dd>空格 / S</dd>
      <dt>环视 / 缩放</dt><dd>左键拖动 / 滚轮</dd>
      <dt>重新发车</dt><dd>R</dd></dl>
      <a id="ss-exit">${practice?'返回 SS01':'退出赛段'}　Esc</a>
    </aside>`;
  stage.append(root);
  const find=s=>root.querySelector(s);
  const drawer=find('#ss-drawer'), menu=find('#ss-menu'), button=find('#ss-start');
  const watch=find('time'), progress=find('.ss-line i'), speed=find('.ss-pace strong'), cue=find('#ss-cue');
  const key=find('kbd'), action=button.querySelector('span');
  const link=find('#ss-exit');
  link.href=exitUrl;
  const picker=find('#ss-choose-jump');
  picker.href=alternate;
  const toggles=['turn','jump'];
  function showPreferences() {
    for (const key of toggles) find('#ss-auto-'+key).checked=preferences[key];
  }
  showPreferences();
  for(const key of toggles) find('#ss-auto-'+key).onchange=()=>toggleView(key);
  drawer.insertBefore(document.querySelector('#audio-settings'),link);
  menu.onclick=find('#ss-close').onclick=toggleMenu;
  button.onclick=()=>root.dataset.state==='ready' ? start() : retry();
  function write(el,value) { if(el.textContent!==value) el.textContent=value; }
  return {
    showPreferences,
    setMenu(open) {
      picker.hidden=open || root.dataset.state!=='ready';
      drawer.hidden=!open;
      menu.setAttribute('aria-expanded',String(open));
      if(open) find('#ss-close').focus({preventScroll:true});
    },
    update(race,pose) {
      const {status,elapsedMs,countdown,progressM,reason,warning}=race;
      if(root.dataset.state!==status) {
        root.dataset.state=status;
        picker.hidden=status!=='ready' || !drawer.hidden;
        button.hidden=!['ready','invalid','finished'].includes(status);
        write(key,status==='ready'?'空格':'R');
        write(action,status==='ready'?'发车':'重新发车');
      }
      write(watch,timestamp(elapsedMs));
      progress.style.transform='scaleX('+Math.min(1,progressM/120)+')';
      write(speed,pose.planarSpeed.toFixed(1));
      const missed = race.missedGate;
      const reminder = race.missedTurn ? '返回发卡弯箭头' : !missed ? '' : missed==='FIN' ? '返回正向冲线' : '补过 '+missed.slice(2)+' 号门';
      const text=status==='countdown'?String(countdown):status==='invalid'?reason:
        status==='running'?(elapsedMs<650?'GO':warning?'返回赛道':reminder):status==='finished'?'冲线':'';
      write(cue,text);
      cue.toggleAttribute('data-go',text==='GO');
      cue.hidden=!text;
    }
  };
}
