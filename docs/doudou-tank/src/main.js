import { blow, cue } from './trail.js';
import { bridgeStart, createGame, step, recover, whistle } from './simulation.js';
import { dt } from './physics.js';
import { createView } from './view.js';
import { controls } from './input.js';
import { createAudio } from './audio.js';
import { makeUI } from './ui.js';
import { createJourney } from './storage.js';
import { lastLevel } from './levels.js';

const canvas = document.querySelector('#world');
const view = createView(canvas);
const audio = createAudio();
const input = controls(action);
const ui = makeUI(action);
const journey = createJourney();
let mode = 'title',
  g = bridgeStart(1);
let last = performance.now(),
  acc = 0,
  dirty = true;
function change(state) {
  mode = state;
  input.reset();
  audio.mute(mode === 'paused' || mode === 'title');
  ui.show(mode, g.level, journey, g.puzzle);
  acc = 0;
  dirty = true;
}
function continueJourney() {
  journey.leaveReplay();
  const { save } = journey;
  if (!save || save.finished) enter(1);
  else enter(save.level, save.checkpoint, save.progress, save.skipped);
}
function enter(id, checkpoint = 0, progress = 0, skipped = []) {
  g = createGame(id, audio.sound, progress, skipped);
  if (checkpoint) {
    g.checkpoint = checkpoint;
    recover(g);
  }
  change('playing');
  journey.remember(g);
  ui.caption(g.level, journey.replay);
  audio.sound('start');
}
function visitBay() {
  const url = new URL(location.href);
  if (!url.searchParams.has('bay')) {
    url.searchParams.set('bay', '');
    history.replaceState(null, '', url);
  }
  enter('bay');
}
function action(id, n) {
  audio.unlock();
  if (mode === 'title') {
    if (id === 'bay') visitBay();
    if (id === 'select' && journey.select(n)) enter(n);
    if (id === 'start' || id === 'confirm') continueJourney();
  } else if (mode === 'finished') {
    if (id === 'bay-again' && g.level.id === 'bay') visitBay();
    if (id === 'next' || id === 'confirm') {
      if (g.level.id === 'bay') cover();
      else if (journey.replay) continueJourney();
      else if (g.level.id < lastLevel) enter(g.level.id + 1);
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
  if (g.level.id === 'bay') {
    const url = new URL(location.href);
    url.searchParams.delete('bay');
    history.replaceState(null, '', url);
  }
  journey.leaveReplay();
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
  const crossing = g.level.id === 'bay' ? g.puzzle.singing : g.onBridge && g.puzzle;
  const visible = text && (crossing || (waiting > 1.45 && waiting < 7)) &&
    document.getElementById('chapter').hidden;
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
      if (g.level.id === 'bay' && mode === 'playing') ui.chimes(g.puzzle);
      if (
        progress !== g.progress ||
        skipped !== g.skipped.length ||
        checkpoint !== g.checkpoint ||
        won !== g.won
      )
        journey.remember(g);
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
      save: journey.save,
      storageOK: journey.storageOK,
      replay: journey.replay,
      axis: input.axis(),
    });
}
if (new URLSearchParams(location.search).has('bay')) {
  // A shared link skips the start button. Unlock Web Audio on the first
  // driving gesture, including a key or a drag that invokes no menu action.
  window.addEventListener('keydown', audio.unlock, { once: true });
  window.addEventListener('pointerdown', audio.unlock, { once: true });
  visitBay();
} else change('title');
requestAnimationFrame(tick);
