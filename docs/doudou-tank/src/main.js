import { blow, cue } from './trail.js';
import { bridgeStart, createGame, step, recover, whistle } from './simulation.js';
import { dt } from './physics.js';
import { createView } from './view.js';
import { controls } from './input.js';
import { createAudio } from './audio.js';
import { makeUI } from './ui.js';
import { readSave, writeSave } from './storage.js';

const canvas = document.querySelector('#world');
const view = createView(canvas);
const audio = createAudio();
const input = controls(action);
const ui = makeUI(action);
let mode = 'title',
  save = readSave(),
  g = bridgeStart(1);
let last = performance.now(),
  acc = 0,
  storageOK = true,
  dirty = true;
function change(state) {
  mode = state;
  input.reset();
  audio.mute(mode === 'paused' || mode === 'title');
  ui.show(mode, g.level, save);
  acc = 0;
  dirty = true;
}
function remember() {
  const level = g.won ? Math.min(3, g.level.id + 1) : g.level.id;
  save = {
    level,
    unlocked: Math.max(save?.unlocked || 1, level),
    checkpoint: g.won ? 0 : g.checkpoint,
    progress: g.won ? 0 : g.progress,
    skipped: g.won ? [] : g.skipped,
    finished: g.won && g.level.id === 3,
  };
  storageOK = writeSave(save);
}
function enter(id, checkpoint = 0, progress = 0, skipped = []) {
  g = createGame(id, audio.sound, progress, skipped);
  if (checkpoint) {
    g.checkpoint = 1;
    recover(g);
  }
  change('playing');
  remember();
  ui.caption(g.level);
  audio.sound('start');
}
function action(id, n) {
  audio.unlock();
  if (mode === 'title') {
    if (id === 'select' && n <= save?.unlocked) enter(n);
    if (id === 'start' || id === 'confirm') {
      if (!save || save.finished) enter(1);
      else enter(save.level, save.checkpoint, save.progress, save.skipped);
    }
  } else if (mode === 'finished') {
    if (id === 'next' || id === 'confirm') {
      if (g.level.id < 3) enter(g.level.id + 1);
      else cover();
    }
  } else if (mode === 'paused' || mode === 'playing') {
    if (id === 'pause' || id === 'resume' || (mode === 'paused' && id === 'confirm'))
      change(mode === 'paused' ? 'playing' : 'paused');
    else if (id === 'bubble' && mode === 'playing') blow(g);
    else if (id === 'whistle' && mode === 'playing') whistle(g);
    else if (id === 'recover') {
      recover(g);
      change('playing');
      audio.sound('return');
    } else if (id === 'retry') enter(g.level.id);
    else if (id === 'coverBtn') cover();
  }
}
function cover() {
  g = bridgeStart(1);
  change('title');
}
function background() {
  if (mode === 'playing') change('paused');
  input.reset();
  audio.mute(true);
  last = performance.now();
}
window.addEventListener('blur', background);
window.addEventListener('focus', () => audio.mute(mode === 'paused' || mode === 'title'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) background();
  else last = performance.now();
});
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  background();
  const error = document.querySelector('#error');
  error.textContent = '画面中断，正在等显卡恢复…';
  error.hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => location.reload());
window.addEventListener('resize', () => (dirty = true));

const cueText = document.createElement('p');
cueText.id = 'road-cue';
cueText.hidden = true;
document.querySelector('#controls').append(cueText);
const touch = matchMedia('(pointer:coarse)').matches;
let lastPrompt = '',
  waiting = 0;
function promptRoad(text, dt) {
  if (text !== lastPrompt || g.player.speed > 0.1) waiting = 0;
  lastPrompt = text;
  waiting += dt;
  const visible = text && waiting > 1.45 && waiting < 7 && document.getElementById('chapter').hidden;
  if (visible && cueText.textContent !== text) cueText.textContent = text;
  cueText.hidden = !visible;
}

function tick(now) {
  const elapsed = Math.max(0, Math.min(0.25, (now - last) / 1000));
  last = now;
  if (!document.hidden && (dirty || mode !== 'paused')) {
    if (mode === 'title') g.time += elapsed;
    if (mode === 'playing' || mode === 'celebrating' || mode === 'finished') {
      const axes = input.axis();
      const checkpoint = g.checkpoint,
        progress = g.progress,
        skipped = g.skipped.length,
        won = g.won;
      acc += elapsed;
      while (acc >= dt) {
        step(g, ...axes);
        acc -= dt;
      }
      audio.update(g, elapsed);
      if (
        progress !== g.progress ||
        skipped !== g.skipped.length ||
        checkpoint !== g.checkpoint ||
        won !== g.won
      )
        remember();
      if (!won && g.won) change('celebrating');
      if (mode === 'celebrating' && g.after > (g.level.id === 3 ? 3.25 : 1.65)) change('finished');
    }
    document.body.classList.toggle('crossing', g.crossing && !g.won);
    promptRoad(mode === 'playing' ? cue(g, touch) : '', elapsed);
    view.render(g, mode === 'paused' ? 0 : elapsed, mode);
    dirty = false;
  }
  requestAnimationFrame(tick);
}

// Only a copied snapshot is available to automated readers. No game commands.
if (new URLSearchParams(location.search).has('inspect')) {
  window.readGame = () =>
    structuredClone({
      ...g,
      sound: null,
      stats: view.stats(),
      mode,
      save,
      storageOK,
      axis: input.axis(),
    });
}
change('title');
requestAnimationFrame(tick);
