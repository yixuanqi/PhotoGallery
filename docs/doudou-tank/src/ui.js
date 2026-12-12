const get = (id) => document.getElementById(id);
const number = ['', '一', '二', '三'];
const endings = ['', '一只、两只、三只！', '都过来啦！', '豆豆号，我们到家啦！'];

export function makeUI(action) {
  // A second finger on a touch screen may never dispatch a click while
  // the joystick holds the primary pointer. Handle presses independently.
  for (const id of ['bubble', 'whistle']) {
    get(id).addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      action(id);
    });
    get(id).addEventListener('click', (e) => {
      if (e.detail === 0) action(id); // Keyboard and assistive technology.
    });
  }
  for (const id of ['start', 'pause', 'resume', 'retry', 'recover', 'coverBtn', 'next']) {
    get(id).addEventListener('click', (e) => {
      e.currentTarget.blur();
      action(id);
    });
  }
  get('loading').hidden = true;
  let timer;
  function caption(level, replay) {
    const chapter = get('chapter');
    chapter.hidden = false;
    chapter.textContent = (replay ? '重玩第' : '第') + number[level.id] + '关　' + level.title;
    clearTimeout(timer);
    timer = setTimeout(() => (chapter.hidden = true), 3500);
  }
  function show(mode, level, { save, replay }) {
    document.body.dataset.mode = mode;
    for (const [id, state] of Object.entries({
      cover: 'title',
      controls: 'playing',
      break: 'paused',
      finish: 'finished',
    })) {
      get(id).hidden = mode !== state;
    }
    get('chapter').hidden = true;
    const chapters = get('chapters');
    chapters.hidden = true;
    if (mode === 'title') {
      get('start').textContent = !save ? '开始旅程' : save.finished ? '再走一遍' : '继续旅程';
      if (save?.unlocked > 1) {
        chapters.hidden = false;
        chapters.replaceChildren();
        for (let i = 1; i <= save.unlocked; i++) {
          const btn = document.createElement('button');
          btn.textContent = (save.finished ? '第' : '重玩第') + number[i] + '关';
          btn.onclick = () => action('select', i);
          chapters.append(btn);
        }
      }
    }
    if (mode === 'paused') {
      get('place').textContent = level.title;
      get('resume').textContent = replay ? '继续重玩' : '继续';
      get('replay-note').hidden = !replay;
      if (replay)
        get('replay-note').textContent =
          '回封面选“继续旅程”，从第' + number[save.level] + '关的安全点出发。';
    }
    if (mode === 'finished') {
      get('ending').textContent = endings[level.id];
      get('next').textContent = replay ? '继续旅程' : level.id < 3 ? '下一关' : '回封面';
    }
  }
  return { show, caption };
}
