const pad = value => String(value).padStart(2,'0');
function timestamp(ms) {
  return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}
export function createRallyHud(stage,{ exitUrl,start,retry,toggleMenu }) {
  const root=document.createElement('section');
  root.id='rally-hud';
  root.setAttribute('aria-label','赛段计时');
  root.innerHTML=`
    <div class="ss-title"><b>SS 01</b><span>风旗上山</span></div>
    <div class="ss-watch"><time>00:00.000</time><div class="ss-line"><i></i></div></div>
    <button type="button" id="ss-menu" aria-label="赛段菜单" title="赛段菜单 (H)" aria-expanded="false" aria-controls="ss-drawer"><svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6H21 M3 12H21 M3 18H21"/></svg><span>H</span></button>
    <div class="ss-pace"><strong>0.0</strong> m/s</div>
    <div id="ss-cue" role="status"></div>
    <button type="button" id="ss-start"><kbd>空格</kbd><span>发车</span><i aria-hidden="true"></i></button>
    <aside id="ss-drawer" hidden>
      <header><b>松溪 01</b><button type="button" id="ss-close">收起　H</button></header>
      <p>沿赛道旗依次穿过 10 道门，过山脊的方格旗冲线。</p>
      <dl><dt>油门 / 半油门</dt><dd>W / Shift + W</dd>
      <dt>转向</dt><dd>A　D</dd><dt>制动 / 倒车</dt><dd>空格 / S</dd>
      <dt>环视 / 缩放</dt><dd>左键拖动 / 滚轮</dd>
      <dt>重新发车</dt><dd>R</dd></dl>
      <a id="ss-exit">退出赛段　Esc</a>
    </aside>`;
  stage.append(root);
  const find=s=>root.querySelector(s);
  const drawer=find('#ss-drawer'), menu=find('#ss-menu'), button=find('#ss-start');
  const watch=find('time'), progress=find('.ss-line i'), speed=find('.ss-pace strong'), cue=find('#ss-cue');
  const key=find('kbd'), action=button.querySelector('span');
  const link=find('#ss-exit');
  link.href=exitUrl;
  drawer.insertBefore(document.querySelector('#audio-settings'),link);
  menu.onclick=find('#ss-close').onclick=toggleMenu;
  button.onclick=()=>root.dataset.state==='ready' ? start() : retry();
  function write(el,value) { if(el.textContent!==value) el.textContent=value; }
  return {
    setMenu(open) {
      drawer.hidden=!open;
      menu.setAttribute('aria-expanded',String(open));
      if(open) find('#ss-close').focus({preventScroll:true});
    },
    update(race,pose) {
      const {status,elapsedMs,countdown,progressM,reason,warning}=race;
      if(root.dataset.state!==status) {
        root.dataset.state=status;
        button.hidden=!['ready','invalid','finished'].includes(status);
        write(key,status==='ready'?'空格':'R');
        write(action,status==='ready'?'发车':'重新发车');
      }
      write(watch,timestamp(elapsedMs));
      progress.style.transform='scaleX('+Math.min(1,progressM/120)+')';
      write(speed,pose.planarSpeed.toFixed(1));
      const text=status==='countdown'?String(countdown):status==='invalid'?reason:
        status==='running'?(elapsedMs<650?'GO':warning?'返回赛道':''):status==='finished'?'冲线':'';
      write(cue,text);
      cue.toggleAttribute('data-go',text==='GO');
      cue.hidden=!text;
    }
  };
}
