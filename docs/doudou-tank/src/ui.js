import { levels, lastLevel } from './levels.js';

const get = (id) => document.getElementById(id);
const number = ['', '一', '二', '三', '四', '五', '六'];
const places = ['', '花田', '果园', '莲塘', '松林', '溪谷', '渡口'];
const objectives = {
  forest: '把木箱推到橡果踏板上，吹哨请松鼠放桥。',
  canal: '吹泡泡让水位上升，到绿线时吹哨锁住水位。',
  ferry: '吹哨叫小鸭上筏，吹泡泡分两趟送过河。最后开车上筏，木筏会自动出发。',
};
const endings = [
  '',
  '一只、两只、三只！',
  '都过来啦！',
  '看，前面是松林！',
  '听，溪水在唱歌！',
  '快看，渡口就在前面！',
  '豆豆号，我们到家啦！',
];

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
  function drawMap(chapters, save) {
    chapters.replaceChildren();
    if (!save || save.unlocked < 2) return;
    chapters.hidden = false;
    for (const { id, name } of Object.values(levels)) {
      const unlocked = id <= save.unlocked;
      const stop = document.createElement(unlocked ? 'button' : 'span');
      const label = '第' + number[id] + '关 · ' + name;
      stop.innerHTML = `<svg viewBox="0 0 44 34" aria-hidden="true"><use href="#scene-${id}"/></svg>`;
      stop.append(id + ' ' + places[id]);
      if (unlocked) {
        stop.title = (save.finished ? '' : '重玩') + label;
        stop.setAttribute('aria-label', stop.title);
        if (id === save.level && !save.finished) stop.setAttribute('aria-current', 'step');
        stop.onclick = () => action('select', id);
      } else {
        stop.setAttribute('aria-label', label + '，未解锁');
      }
      chapters.append(stop);
    }
  }
  function caption(level, replay) {
    const chapter = get('chapter');
    chapter.hidden = false;
    chapter.textContent = (replay ? '重玩第' : '第') + number[level.id] + '关　' + level.title;
    if (objectives[level.puzzle]) {
      const note = document.createElement('small');
      note.textContent = objectives[level.puzzle];
      chapter.append(note);
    }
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
      drawMap(chapters, save);
    }
    if (mode === 'paused') {
      get('place').textContent = level.title;
      get('objective').textContent = objectives[level.puzzle] || '';
      get('objective').hidden = !objectives[level.puzzle];
      get('resume').textContent = replay ? '继续重玩' : '继续';
      get('replay-note').hidden = !replay;
      if (replay)
        get('replay-note').textContent =
          '回封面选“继续旅程”，从第' + number[save.level] + '关的安全点出发。';
    }
    if (mode === 'finished') {
      get('ending').textContent = endings[level.id];
      get('next').textContent = replay ? '继续旅程' : level.id < lastLevel ? '下一关' : '回封面';
    }
  }
  return { show, caption };
}
