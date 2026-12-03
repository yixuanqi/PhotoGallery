// main.js — 世界坐标天空神明手势 + 自由镜头漫游与光标缩放（左键控天气 · 右键/中键/空格拖镜头 · 滚轮缩放 · A/D漫游）
(function (global) {
  'use strict';

  const { ValleyAudio, ValleySim, ValleyCamera, VillageLife, ValleyRenderer } = global.WeatherValley;

  const canvas = document.getElementById('valleyCanvas');
  const btnAudio = document.getElementById('btnAudio');
  const iconAudioOn = document.getElementById('iconAudioOn');
  const iconAudioOff = document.getElementById('iconAudioOff');
  const btnReset = document.getElementById('btnReset');
  const btnZoomIn = document.getElementById('btnZoomIn');
  const btnZoomOut = document.getElementById('btnZoomOut');
  const btnCamReset = document.getElementById('btnCamReset');
  const gestureHint = document.getElementById('gestureHint');

  const audio = new ValleyAudio();
  const sim = new ValleySim(audio);
  const camera = new ValleyCamera(sim.w, sim.h, window.innerWidth, window.innerHeight);
  const villageLife = new VillageLife(sim);
  const renderer = new ValleyRenderer(canvas, sim, camera, villageLife);

  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    space: false,
  };

  const input = {
    down: false,
    mode: null, // 'pan' | 'sun' | 'cloud' | 'wind'
    target: null,
    offsetX: 0,
    offsetY: 0,
    lastScreenX: 0,
    lastScreenY: 0,
    lastWorldX: 0,
    lastWorldY: 0,
    downTime: 0,
    lastClickTime: 0,
    lastClickCloudId: null,
    hintHidden: false,
  };

  function hideHintOnce() {
    if (!input.hintHidden) {
      input.hintHidden = true;
      gestureHint.classList.add('faded');
    }
  }

  // 屏蔽画布右键菜单，让右键专职丝滑平移长卷
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    audio.ensureInit();
    hideHintOnce();
    canvas.setPointerCapture(e.pointerId);

    const sx = e.clientX;
    const sy = e.clientY;
    const wPos = camera.screenToWorld(sx, sy);
    const now = performance.now();

    input.down = true;
    input.lastScreenX = sx;
    input.lastScreenY = sy;
    input.lastWorldX = wPos.x;
    input.lastWorldY = wPos.y;
    input.downTime = now;

    // 右键、中键或按住空格+左键 -> 自由漫游平移镜头
    if (e.button === 2 || e.button === 1 || keys.space) {
      input.mode = 'pan';
      input.target = null;
      canvas.classList.add('panning');
      return;
    }

    canvas.classList.add('grabbing');
    const hit = sim.hitTestSky(wPos.x, wPos.y);
    if (hit && hit.type === 'cloud') {
      const c = hit.target;
      // 双击浓云 -> 落雷
      if (now - input.lastClickTime < 340 && input.lastClickCloudId === c.id) {
        sim.triggerLightning(c);
        input.lastClickTime = 0;
        input.lastClickCloudId = null;
      } else {
        input.lastClickTime = now;
        input.lastClickCloudId = c.id;
      }

      input.mode = 'cloud';
      input.target = c;
      c.grabbed = true;
      input.offsetX = c.x - wPos.x;
      input.offsetY = c.y - wPos.y;
    } else if (hit && hit.type === 'sun') {
      input.mode = 'sun';
      input.target = sim.sun;
      sim.sun.grabbed = true;
      input.offsetX = sim.sun.x - wPos.x;
      input.offsetY = sim.sun.y - wPos.y;
    } else {
      input.mode = 'wind';
      input.target = null;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!input.down) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const dsx = sx - input.lastScreenX;
    const dsy = sy - input.lastScreenY;

    if (input.mode === 'pan') {
      camera.panByScreenDelta(dsx, dsy);
      input.lastScreenX = sx;
      input.lastScreenY = sy;
      return;
    }

    const wPos = camera.screenToWorld(sx, sy);
    const dwx = wPos.x - input.lastWorldX;
    const dwy = wPos.y - input.lastWorldY;

    if (input.mode === 'sun' && input.target) {
      input.target.x = Math.max(54, Math.min(sim.w - 54, wPos.x + input.offsetX));
      input.target.y = Math.max(54, Math.min(540, wPos.y + input.offsetY));
    } else if (input.mode === 'cloud' && input.target) {
      const c = input.target;
      c.x = Math.max(44, Math.min(sim.w - 44, wPos.x + input.offsetX));
      c.y = Math.max(56, Math.min(480, wPos.y + input.offsetY));
      c.vx = dwx * 18;
      c.vy = dwy * 12;
      if (dwy > 2.4) c.squeezing = true;
    } else if (input.mode === 'wind') {
      if (Math.hypot(dwx, dwy) > 2.8) {
        sim.addWindGust(wPos.x, wPos.y, dwx * 26, dwy * 18);
      }
    }

    input.lastScreenX = sx;
    input.lastScreenY = sy;
    input.lastWorldX = wPos.x;
    input.lastWorldY = wPos.y;
  });

  function releasePointer() {
    canvas.classList.remove('grabbing', 'panning');
    if (input.mode === 'cloud' && input.target) {
      input.target.grabbed = false;
      input.target.squeezing = false;
    } else if (input.mode === 'sun' && input.target) {
      input.target.grabbed = false;
    }
    input.down = false;
    input.mode = null;
    input.target = null;
  }

  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  // 鼠标滚轮：以光标为中心丝滑缩放（0.65x 全景 ~ 1.85x 近景特写）
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      hideHintOnce();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      camera.zoomAtScreenPoint(e.clientX, e.clientY, factor);
    },
    { passive: false }
  );

  // 右上角极简镜头与系统按钮
  btnZoomIn.addEventListener('click', () => {
    camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1.22);
  });

  btnZoomOut.addEventListener('click', () => {
    camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1 / 1.22);
  });

  btnCamReset.addEventListener('click', () => {
    camera.resetView(false);
  });

  btnAudio.addEventListener('click', () => {
    audio.ensureInit();
    const m = !audio.muted;
    audio.setMuted(m);
    iconAudioOn.style.display = m ? 'none' : 'block';
    iconAudioOff.style.display = m ? 'block' : 'none';
  });

  btnReset.addEventListener('click', () => {
    sim.initWorld();
    villageLife.reset();
    camera.resetView(false);
  });

  // 键盘漫游与快捷缩放（A/D/方向键平移，Space+拖拽平移，+/-/0 缩放复位，R 重置，M 静音）
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.left = true;
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.right = true;
    else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') keys.up = true;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') keys.down = true;
    else if (e.code === 'Space') {
      e.preventDefault();
      keys.space = true;
      canvas.classList.add('space-pan');
    } else if (e.key === '+' || e.key === '=') {
      camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1.18);
    } else if (e.key === '-' || e.key === '_') {
      camera.zoomAtScreenPoint(window.innerWidth * 0.5, window.innerHeight * 0.5, 1 / 1.18);
    } else if (e.key === '0') {
      camera.resetView(false);
    } else if (e.key === 'r' || e.key === 'R') {
      sim.initWorld();
      villageLife.reset();
      camera.resetView(false);
    } else if (e.key === 'm' || e.key === 'M') {
      btnAudio.click();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.left = false;
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.right = false;
    else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') keys.up = false;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') keys.down = false;
    else if (e.code === 'Space') {
      keys.space = false;
      canvas.classList.remove('space-pan');
    }
  });

  window.addEventListener('resize', () => renderer.resize());

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // 键盘平滑漫游
    const panSpeed = 620 / Math.max(0.6, camera.zoom);
    let kx = 0;
    let ky = 0;
    if (keys.left) kx -= 1;
    if (keys.right) kx += 1;
    if (keys.up) ky -= 1;
    if (keys.down) ky += 1;
    if (kx !== 0 || ky !== 0) {
      hideHintOnce();
      camera.panByWorldDelta(kx * panSpeed * dt, ky * panSpeed * dt);
    }

    // 长按云朵 0.22s 自动像拧海绵一样挤雨
    if (input.down && input.mode === 'cloud' && input.target) {
      if (now - input.downTime > 220) {
        input.target.squeezing = true;
      }
    }

    camera.update(dt);
    sim.update(dt);
    villageLife.update(dt);
    renderer.render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})(window);
