// Keep the driving view unobstructed. The drawer contains the very same live
// fields used for training, accessibility and review, never a second session.
export function createDrivingHud(stage, canvas) {
  const get = id => document.getElementById(id);
  const panel = get('training-panel');
  const menu = get('hud-menu');
  const flash = get('drive-flash');
  const goal = get('drive-goal');
  let timer;
  let zone;
  let lastCourseStatus;
  let returningToFocus = false;

  function clearFlash() {
    clearTimeout(timer);
    flash.hidden = true;
  }
  function hint(text, ms = 1900) {
    clearFlash();
    if (stage.hasAttribute('data-clean') || !panel.hidden) return;
    flash.textContent = text;
    flash.hidden = false;
    timer = setTimeout(clearFlash, ms);
  }
  function open(value, focus = false) {
    if (value) {
      stage.removeAttribute('data-clean');
      clearFlash();
      if (panel.hidden) panel.scrollTop = 0;
    }
    panel.hidden = !value;
    menu.setAttribute('aria-expanded',String(value));
    if (focus || (!value && panel.contains(document.activeElement))) canvas.focus({preventScroll:true});
  }
  function hide(value) {
    open(false,true);
    clearFlash();
    stage.toggleAttribute('data-clean', value);
  }
  function toggle() { open(panel.hidden, true); }
  menu.addEventListener('click',toggle);
  get('hud-close').addEventListener('click',()=>open(false,true));
  get('hide-drive-ui').addEventListener('click',()=>hide(true));
  // A stationary click restores the clean view. Do not treat dragging to orbit as a click.
  let pointer;
  canvas.addEventListener('pointerdown',e=>{
    pointer = [e.clientX,e.clientY];
    returningToFocus = stage.hasAttribute('data-clean') && !stage.dataset.scene;
    if (!panel.hidden) open(false,true);
  });
  canvas.addEventListener('click', e=>{
    if (returningToFocus && pointer && Math.hypot(e.clientX-pointer[0], e.clientY-pointer[1])<5) hide(false);
    returningToFocus = false;
  });

  return {
    ready() { menu.disabled = false; },
    get expanded() { return !panel.hidden; },
    close() { if (!panel.hidden) open(false); },
    reset() {
      open(false);
      clearFlash();
      goal.hidden = true;
      zone = null;
      lastCourseStatus = null;
    },
    hint,
    key(code) {
      if (code === 'KeyH') toggle();
      else if (code === 'KeyI') hide(!stage.hasAttribute('data-clean'));
      else if (code === 'Escape' && (!panel.hidden || stage.hasAttribute('data-clean'))) hide(false);
      else return false;
      return true;
    },
    update(state,place,text,result) {
      const driving = state.mode === 'explore';
      if (driving && place.id !== zone) {
        hint(place.title);
        zone = place.id;
      }
      const ended = ['invalid','complete','failed'].includes(state.status);
      const headline = ended ? result : text;
      goal.hidden = driving || state.mode === 'sandbox' || !headline;
      if (!goal.hidden && goal.textContent !== headline) goal.textContent = headline;
      if (!driving && ended && lastCourseStatus !== state.status && !stage.hasAttribute('data-clean')) {
        open(true);
        get('practice-result').scrollIntoView({ block:'nearest' });
      }
      lastCourseStatus = state.status;
    }
  };
}
