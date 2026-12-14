import * as THREE from 'three';
import { BrewEngine, AMBIENT_PRESETS, TEAS } from '../shared/brew-v46.js';

let active = null;

// Only a single live scene owns the canvas, audio graph and key bindings.
export function mountScene(onTasting) {
  active?.dispose();
  const error = document.getElementById('scene-error');
  const retry = document.getElementById('scene-reload');
  const controller = new AbortController();
  const resources = [];
  function listen(target, type, handler, options = {}) {
    target.addEventListener(type, handler, { ...options, signal: controller.signal });
  }
  function dispose() {
    if (controller.signal.aborted) return;
    controller.abort();
    while (resources.length) {
      try { resources.pop()(); } catch (err) { console.error('茶席资源释放失败', err); }
    }
    if (active?.dispose === dispose) active = null;
  }
  function showError(message) {
    document.getElementById('scene-error-message').textContent = message;
    error.hidden = false;
  }
  active = { dispose };
  error.hidden = true;
  listen(retry, 'click', () => window.location.reload());
  try {
    createTeaRoom(onTasting, listen, resources, showError);
  } catch (err) {
    console.error('茶席初始化失败', err);
    dispose();
    // Keep only the recovery button accessible after a partial initialization.
    const again = () => window.location.reload();
    retry.addEventListener('click', again, { once: true });
    const failed = { dispose() {
      retry.removeEventListener('click', again);
      if (active === failed) active = null;
    } };
    active = failed;
    showError('请确认客户端支持 WebGL 并开启硬件加速，再重新加载茶席。');
  }
  return active;
}

function disposeScene(scene) {
  const assets = new Set();
  scene.traverse(obj => {
    if (obj.geometry) assets.add(obj.geometry);
    if (obj.shadow) assets.add(obj.shadow);
    if (!obj.material) return;
    for (const mat of [obj.material].flat()) {
      assets.add(mat);
      for (const prop of Object.values(mat)) {
        if (prop?.isTexture) assets.add(prop);
      }
      for (const uniform of Object.values(mat.uniforms ?? {})) {
        if (uniform?.value?.isTexture) assets.add(uniform.value);
      }
    }
  });
  for (const obj of assets) obj.dispose();
  scene.clear();
}

function createTeaRoom(onTasting, listen, resources, showError) {
  /* ============================================================================
     2. V4.4 ZERO-LEAK POOLED HRTF + MODAL + SPLASH + BAMBOO/BIRDSONG + INCENSE GUQIN ENGINE
     ============================================================================ */
  class TeaSoundEngine {
    constructor() {
      this.ctx = null; this.enabled = true; this.bgmEnabled = true; this.started = false;
      this.masterGain = null; this.compressor = null; this.masterTone = null;
      this.bgmBus = null; this.echoIn = null;
      this.pinkBuf = null; this.crispBuf = null; this.whiteBuf = null;
      this.kettlePanner = null; this.stovePanner = null; this.impactPanner = null;
      this.windowPanner = null; this.guqinPanner = null;
      this._fxPannerPool = []; this._fxPannerIdx = 0;
      this._birdVoicePool = []; this._birdVoiceIdx = 0;
      this.simmerGain = null; this.simmerFilter = null;
      this.boilGain = null; this.boilFilter = null;
      this.pourGain = null; this.pourFilter = null;
      this.splashGain = null; this.splashFilter = null;
      this.windLowGain = null; this.windLowFilter = null;
      this.leafRustleGain = null; this.leafRustleFilter = null;

      this._bubbleTimer = 0; this._rattleTimer = 0; this._crackleTimer = 0; this._dropletTimer = 0;
      this._birdTimer = 4.5 + Math.random() * 5.0;
      this._guqinTimer = 1.2;
      this._guqinQueue = [];
      this._prevIncenseLit = false;
      this._windClock = 0;
      this._lastGuqinIdx = 3;
      this._tmpFwd = new THREE.Vector3();
      this._tmpUp = new THREE.Vector3();
    }

    _setPannerPos(panner, pos, immediate = false) {
      if (!panner || !this.ctx || !pos) return;
      const t = this.ctx.currentTime;
      if (panner.positionX) {
        if (immediate) {
          panner.positionX.setValueAtTime(pos.x, t);
          panner.positionY.setValueAtTime(pos.y, t);
          panner.positionZ.setValueAtTime(pos.z, t);
        } else {
          panner.positionX.setTargetAtTime(pos.x, t, 0.04);
          panner.positionY.setTargetAtTime(pos.y, t, 0.04);
          panner.positionZ.setTargetAtTime(pos.z, t, 0.04);
        }
      } else if (panner.setPosition) {
        panner.setPosition(pos.x, pos.y, pos.z);
      }
    }

    _createPanner(pos, refDist = 1.8, rolloff = 0.85, targetNode = null) {
      const p = this.ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = refDist;
      p.maxDistance = 24;
      p.rolloffFactor = rolloff;
      p.coneInnerAngle = 360;
      p.coneOuterAngle = 360;
      if (pos) {
        if (p.positionX) {
          p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
        } else if (p.setPosition) {
          p.setPosition(pos.x, pos.y, pos.z);
        }
      }
      p.connect(targetNode || this.masterTone);
      return p;
    }

    // Zero-leak round-robin pooled HRTF panner for transient 3D impacts & gestures
    _destFor(worldPos) {
      if (!worldPos || !this._fxPannerPool.length) return this.masterTone;
      const p = this._fxPannerPool[this._fxPannerIdx];
      this._fxPannerIdx = (this._fxPannerIdx + 1) % this._fxPannerPool.length;
      this._setPannerPos(p, worldPos, true);
      return p;
    }

    _cleanupOnEnd(srcNode, ...extraNodes) {
      srcNode.onended = () => {
        try { srcNode.disconnect(); } catch { /* Already disconnected. */ }
        for (const n of extraNodes) { try { n.disconnect(); } catch { /* Already disconnected. */ } }
      };
    }

    updateListener(cam) {
      if (!this.started || !this.ctx || !cam) return;
      const L = this.ctx.listener;
      const t = this.ctx.currentTime;
      cam.getWorldDirection(this._tmpFwd);
      this._tmpUp.copy(cam.up).applyQuaternion(cam.quaternion).normalize();

      if (L.positionX) {
        L.positionX.setTargetAtTime(cam.position.x, t, 0.03);
        L.positionY.setTargetAtTime(cam.position.y, t, 0.03);
        L.positionZ.setTargetAtTime(cam.position.z, t, 0.03);
        L.forwardX.setTargetAtTime(this._tmpFwd.x, t, 0.03);
        L.forwardY.setTargetAtTime(this._tmpFwd.y, t, 0.03);
        L.forwardZ.setTargetAtTime(this._tmpFwd.z, t, 0.03);
        L.upX.setTargetAtTime(this._tmpUp.x, t, 0.03);
        L.upY.setTargetAtTime(this._tmpUp.y, t, 0.03);
        L.upZ.setTargetAtTime(this._tmpUp.z, t, 0.03);
      } else if (L.setPosition) {
        L.setPosition(cam.position.x, cam.position.y, cam.position.z);
        L.setOrientation(this._tmpFwd.x, this._tmpFwd.y, this._tmpFwd.z, this._tmpUp.x, this._tmpUp.y, this._tmpUp.z);
      }
    }

    init() {
      if (this.started) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.started = true;
      } catch {
        this.enabled = false;
        showToast('当前设备无法启用音频');
        return;
      }

      this.masterTone = this.ctx.createBiquadFilter();
      this.masterTone.type = 'lowpass';
      this.masterTone.frequency.value = 11800;
      this.masterTone.Q.value = 0.6;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4.0;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 1.0 : 0.0;
      this.masterTone.connect(this.compressor).connect(this.masterGain).connect(this.ctx.destination);

      // Dedicated BGM/Ambience sub-bus with smart ducking & warm timber-hall stereo echo
      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = this.bgmEnabled ? 1.0 : 0.0;
      this.bgmBus.connect(this.masterTone);

      this.echoIn = this.ctx.createGain();
      this.echoIn.gain.value = 0.34;
      const dL = this.ctx.createDelay(1.2); dL.delayTime.value = 0.34;
      const dR = this.ctx.createDelay(1.2); dR.delayTime.value = 0.49;
      const fbL = this.ctx.createGain(); fbL.gain.value = 0.34;
      const fbR = this.ctx.createGain(); fbR.gain.value = 0.30;
      const echoLP = this.ctx.createBiquadFilter(); echoLP.type = 'lowpass'; echoLP.frequency.value = 2400;
      this.echoIn.connect(dL);
      this.echoIn.connect(dR);
      dL.connect(echoLP); dR.connect(echoLP);
      echoLP.connect(fbL).connect(dR);
      echoLP.connect(fbR).connect(dL);
      echoLP.connect(this.bgmBus);

      // 3D HRTF persistent buses
      this.kettlePanner = this._createPanner({ x: -2.48, y: 0.9, z: -0.30 }, 2.2, 0.78, this.masterTone);
      this.stovePanner  = this._createPanner({ x: -2.48, y: 0.4, z: -0.30 }, 2.0, 0.85, this.masterTone);
      this.impactPanner = this._createPanner({ x: -0.62, y: 0.4, z: 0.02 }, 2.0, 0.80, this.masterTone);
      this.windowPanner = this._createPanner({ x: 0.0, y: 2.3, z: -4.2 }, 3.8, 0.55, this.bgmBus);
      this.guqinPanner  = this._createPanner({ x: 2.55, y: 1.0, z: -1.15 }, 3.2, 0.52, this.bgmBus);
      this.guqinPanner.connect(this.echoIn);

      // Pre-allocated 8-voice HRTF panner pool for one-shot spatial SFX (zero runtime PannerNode leaks!)
      for (let i = 0; i < 8; i++) {
        this._fxPannerPool.push(this._createPanner({ x: 0, y: 0.5, z: 0 }, 1.9, 0.80, this.masterTone));
      }
      // Pre-allocated 3-voice HRTF panner + lowpass pool for morning birdsong
      for (let i = 0; i < 3; i++) {
        const bp = this._createPanner({ x: 3.0, y: 2.5, z: -4.8 }, 3.6, 0.55, this.bgmBus);
        bp.connect(this.echoIn);
        const blp = this.ctx.createBiquadFilter();
        blp.type = 'lowpass'; blp.frequency.value = 4600;
        blp.connect(bp);
        this._birdVoicePool.push({ panner: bp, input: blp });
      }

      // Shared noise AudioBuffers (allocated ONCE; zero runtime createBuffer allocations!)
      const len = this.ctx.sampleRate * 3;
      this.pinkBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const pData = this.pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029; b1 = 0.985 * b1 + white * 0.032; b2 = 0.950 * b2 + white * 0.048;
        pData[i] = (b0 + b1 + b2 + white * 0.018) * 0.46;
      }

      this.crispBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const cData = this.crispBuf.getChannelData(0);
      let hpPrev = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        const hp = w - hpPrev * 0.68;
        hpPrev = w;
        const microBurst = Math.random() > 0.992 ? 1.85 : 0.62;
        cData[i] = Math.max(-1, Math.min(1, hp * 0.35 * microBurst));
      }

      const wLen = Math.floor(this.ctx.sampleRate * 1.0);
      this.whiteBuf = this.ctx.createBuffer(1, wLen, this.ctx.sampleRate);
      const wData = this.whiteBuf.getChannelData(0);
      for (let i = 0; i < wLen; i++) wData[i] = Math.random() * 2 - 1;

      // Layer A: Crab-Eye delicate simmer hiss -> kettlePanner
      const simSrc = this.ctx.createBufferSource(); simSrc.buffer = this.pinkBuf; simSrc.loop = true;
      this.simmerFilter = this.ctx.createBiquadFilter();
      this.simmerFilter.type = 'bandpass'; this.simmerFilter.frequency.value = 920; this.simmerFilter.Q.value = 1.6;
      this.simmerGain = this.ctx.createGain(); this.simmerGain.gain.value = 0.0;
      simSrc.connect(this.simmerFilter).connect(this.simmerGain).connect(this.kettlePanner);
      simSrc.start();

      // Layer B: Fish-Eye -> Rolling Boil rumble -> kettlePanner
      const boilSrc = this.ctx.createBufferSource(); boilSrc.buffer = this.pinkBuf; boilSrc.loop = true;
      this.boilFilter = this.ctx.createBiquadFilter();
      this.boilFilter.type = 'bandpass'; this.boilFilter.frequency.value = 320; this.boilFilter.Q.value = 1.25;
      this.boilGain = this.ctx.createGain(); this.boilGain.gain.value = 0.0;
      boilSrc.connect(this.boilFilter).connect(this.boilGain).connect(this.kettlePanner);
      boilSrc.start();

      // Layer C: Main parabolic water pouring stream -> impactPanner
      const pourSrc = this.ctx.createBufferSource(); pourSrc.buffer = this.pinkBuf; pourSrc.loop = true;
      this.pourFilter = this.ctx.createBiquadFilter();
      this.pourFilter.type = 'bandpass'; this.pourFilter.frequency.value = 520; this.pourFilter.Q.value = 2.0;
      this.pourGain = this.ctx.createGain(); this.pourGain.gain.value = 0.0;
      pourSrc.connect(this.pourFilter).connect(this.pourGain).connect(this.impactPanner);
      pourSrc.start();

      // Layer D: Fine sparkling splash & spray -> impactPanner
      const splSrc = this.ctx.createBufferSource(); splSrc.buffer = this.crispBuf; splSrc.loop = true;
      this.splashFilter = this.ctx.createBiquadFilter();
      this.splashFilter.type = 'bandpass'; this.splashFilter.frequency.value = 2850; this.splashFilter.Q.value = 1.15;
      this.splashGain = this.ctx.createGain(); this.splashGain.gain.value = 0.0;
      splSrc.connect(this.splashFilter).connect(this.splashGain).connect(this.impactPanner);
      splSrc.start();

      // Layer E: Outside-Window Bamboo Breeze -> windowPanner
      const windSrc = this.ctx.createBufferSource(); windSrc.buffer = this.pinkBuf; windSrc.loop = true;
      this.windLowFilter = this.ctx.createBiquadFilter();
      this.windLowFilter.type = 'bandpass'; this.windLowFilter.frequency.value = 310; this.windLowFilter.Q.value = 0.85;
      this.windLowGain = this.ctx.createGain(); this.windLowGain.gain.value = 0.0;
      windSrc.connect(this.windLowFilter).connect(this.windLowGain).connect(this.windowPanner);
      windSrc.start();

      const leafSrc = this.ctx.createBufferSource(); leafSrc.buffer = this.crispBuf; leafSrc.loop = true;
      this.leafRustleFilter = this.ctx.createBiquadFilter();
      this.leafRustleFilter.type = 'bandpass'; this.leafRustleFilter.frequency.value = 2450; this.leafRustleFilter.Q.value = 1.4;
      this.leafRustleGain = this.ctx.createGain(); this.leafRustleGain.gain.value = 0.0;
      leafSrc.connect(this.leafRustleFilter).connect(this.leafRustleGain).connect(this.windowPanner);
      leafSrc.start();
    }

    setEnabled(flag) {
      this.enabled = flag;
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(flag ? 1.0 : 0.0, this.ctx.currentTime, 0.06);
      }
    }

    setBgmEnabled(flag) {
      this.bgmEnabled = flag;
      if (!flag) this._guqinQueue.length = 0;
      if (this.ctx && this.bgmBus) {
        this.bgmBus.gain.setTargetAtTime(flag ? 1.0 : 0.0, this.ctx.currentTime, 0.14);
      }
    }

    onIncenseLit() {
      if (!this.started || !this.enabled || !this.bgmEnabled) return;
      this._guqinQueue = [
        { delay: 0.65, idx: 0, style: 'open', vel: 0.92 },
        { delay: 1.55, idx: 8, style: 'harmonic', vel: 0.78 },
      ];
      this._guqinTimer = 6.2 + Math.random() * 2.5;
      this._lastGuqinIdx = 8;
    }

    playGuqinNote(scaleIdx, style = 'open', vel = 0.85) {
      if (!this.enabled || !this.bgmEnabled || !this.ctx || !this.whiteBuf) return;
      const SCALE = [146.83, 164.81, 196.00, 220.00, 246.94, 293.66, 329.63, 392.00, 440.00, 493.88, 587.33];
      const idx = Math.max(0, Math.min(SCALE.length - 1, scaleIdx));
      const freq = SCALE[idx];
      const t = this.ctx.currentTime;

      if (style === 'harmonic') {
        const dur = 4.2 + Math.random() * 1.4;
        const partials = [
          { r: 1.0, a: 0.044 * vel, d: dur },
          { r: 2.0, a: 0.011 * vel, d: dur * 0.55 },
          { r: 3.0, a: 0.003 * vel, d: dur * 0.28 },
        ];
        for (const m of partials) {
          const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * m.r, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(m.a, t + 0.022);
          g.gain.exponentialRampToValueAtTime(0.0001, t + m.d);
          osc.connect(g).connect(this.guqinPanner);
          this._cleanupOnEnd(osc, g);
          osc.start(t); osc.stop(t + m.d + 0.05);
        }
        return;
      }

      const dur = 3.6 + Math.random() * 1.4;
      const isSlide = style === 'slide';
      const prevIdx = Math.max(0, Math.min(SCALE.length - 1, idx + (Math.random() > 0.45 ? -1 : 1)));
      const startFreq = isSlide ? SCALE[prevIdx] : freq;

      // 1. Shared white-noise buffer pluck transient (zero createBuffer!)
      const pSrc = this.ctx.createBufferSource(); pSrc.buffer = this.whiteBuf;
      const pFlt = this.ctx.createBiquadFilter(); pFlt.type = 'bandpass';
      pFlt.frequency.value = Math.min(2600, freq * 3.8); pFlt.Q.value = 2.2;
      const pGain = this.ctx.createGain();
      pGain.gain.setValueAtTime(0.022 * vel, t);
      pGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.030);
      pSrc.connect(pFlt).connect(pGain).connect(this.guqinPanner);
      this._cleanupOnEnd(pSrc, pFlt, pGain);
      pSrc.start(t, Math.random() * 0.7, 0.032);

      // 2. Warm wooden soundboard resonant body filter
      const bodyFilter = this.ctx.createBiquadFilter();
      bodyFilter.type = 'lowpass';
      bodyFilter.frequency.setValueAtTime(Math.min(3200, freq * 6.5), t);
      bodyFilter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.65), t + dur * 0.72);
      bodyFilter.Q.value = 0.9;
      bodyFilter.connect(this.guqinPanner);

      const lfo = this.ctx.createOscillator(), lfoGain = this.ctx.createGain();
      lfo.type = 'sine'; lfo.frequency.value = 4.2 + Math.random() * 0.8;
      lfoGain.gain.value = isSlide ? freq * 0.006 : freq * 0.0022;
      lfo.connect(lfoGain);
      this._cleanupOnEnd(lfo, lfoGain, bodyFilter);
      lfo.start(t); lfo.stop(t + dur + 0.06);

      const stringModes = [
        { r: 1.0, type: 'triangle', a: 0.056 * vel, d: dur },
        { r: 2.0, type: 'sine',     a: 0.020 * vel, d: dur * 0.62 },
        { r: 3.0, type: 'sine',     a: 0.008 * vel, d: dur * 0.36 },
      ];
      for (const m of stringModes) {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = m.type;
        osc.frequency.setValueAtTime(startFreq * m.r, t);
        if (isSlide) {
          osc.frequency.exponentialRampToValueAtTime(freq * m.r, t + 0.16 + Math.random() * 0.09);
        }
        if (m.r === 1.0) lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(m.a, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + m.d);
        osc.connect(g).connect(bodyFilter);
        this._cleanupOnEnd(osc, g);
        osc.start(t); osc.stop(t + m.d + 0.05);
      }
    }

    _scheduleNextGuqinPhrase() {
      const patterns = [
        () => [{ delay: 0.0, idx: 6 + Math.floor(Math.random() * 5), style: 'harmonic', vel: 0.72 }],
        () => {
          const root = Math.floor(Math.random() * 4);
          return [
            { delay: 0.0, idx: root, style: 'open', vel: 0.88 },
            { delay: 1.25 + Math.random() * 0.5, idx: Math.min(10, root + (Math.random() > 0.5 ? 5 : 3)), style: 'harmonic', vel: 0.70 },
          ];
        },
        () => {
          const a = Math.max(1, Math.min(7, this._lastGuqinIdx + (Math.random() > 0.5 ? -2 : 1)));
          const b = Math.max(0, Math.min(9, a + (Math.random() > 0.5 ? 2 : -1)));
          return [
            { delay: 0.0, idx: a, style: 'slide', vel: 0.82 },
            { delay: 1.45 + Math.random() * 0.65, idx: b, style: Math.random() > 0.5 ? 'open' : 'harmonic', vel: 0.74 },
          ];
        },
        () => {
          const base = Math.floor(Math.random() * 3);
          return [
            { delay: 0.0, idx: base, style: 'open', vel: 0.86 },
            { delay: 1.15, idx: base + 2, style: 'slide', vel: 0.76 },
            { delay: 1.55, idx: base + 5, style: 'harmonic', vel: 0.68 },
          ];
        },
      ];
      const pick = patterns[Math.floor(Math.random() * patterns.length)]();
      this._guqinQueue.push(...pick);
      this._lastGuqinIdx = pick[pick.length - 1].idx;
      this._guqinTimer = 5.0 + Math.random() * 4.5;
    }

    // Zero-leak pooled HRTF morning songbird
    playMorningBird() {
      if (!this.enabled || !this.bgmEnabled || !this.ctx || !this._birdVoicePool.length) return;
      const t = this.ctx.currentTime;
      const voice = this._birdVoicePool[this._birdVoiceIdx];
      this._birdVoiceIdx = (this._birdVoiceIdx + 1) % this._birdVoicePool.length;
      const side = Math.random() > 0.5 ? 1 : -1;
      this._setPannerPos(voice.panner, { x: side * (2.6 + Math.random() * 2.2), y: 2.3 + Math.random() * 1.4, z: -4.8 }, true);

      const callType = Math.floor(Math.random() * 3);
      const emitChirp = (offset, f0, f1, f2, dur, peak) => {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0, t + offset);
        osc.frequency.exponentialRampToValueAtTime(f1, t + offset + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(f2, t + offset + dur);
        g.gain.setValueAtTime(0.0001, t + offset);
        g.gain.linearRampToValueAtTime(peak, t + offset + dur * 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, t + offset + dur);
        osc.connect(g).connect(voice.input);
        this._cleanupOnEnd(osc, g);
        osc.start(t + offset); osc.stop(t + offset + dur + 0.04);
      };

      if (callType === 0) {
        const base = 2450 + Math.random() * 450;
        emitChirp(0.0,  base, base * 1.28, base * 1.08, 0.13, 0.022);
        emitChirp(0.20, base * 1.05, base * 1.38, base * 1.18, 0.16, 0.020);
      } else if (callType === 1) {
        const base = 2050 + Math.random() * 350;
        emitChirp(0.0,  base, base * 1.32, base * 0.96, 0.14, 0.019);
        emitChirp(0.18, base * 1.12, base * 1.44, base * 1.10, 0.12, 0.021);
        emitChirp(0.35, base * 1.20, base * 1.02, base * 1.36, 0.20, 0.017);
      } else {
        const base = 2600 + Math.random() * 500;
        emitChirp(0.0, base * 0.92, base * 1.24, base * 1.12, 0.24, 0.018);
      }
    }

    updateContinuous(dt, brewState, cam, kettlePos, stovePos, pourInfo, incenseLit = false) {
      if (!this.started || !this.ctx) return;
      this.updateListener(cam);
      this._setPannerPos(this.kettlePanner, kettlePos);
      this._setPannerPos(this.stovePanner, stovePos);

      const t = this.ctx.currentTime;
      if (!this.enabled) {
        this.simmerGain.gain.setTargetAtTime(0, t, 0.08);
        this.boilGain.gain.setTargetAtTime(0, t, 0.08);
        this.pourGain.gain.setTargetAtTime(0, t, 0.06);
        this.splashGain.gain.setTargetAtTime(0, t, 0.06);
        this.windLowGain.gain.setTargetAtTime(0, t, 0.12);
        this.leafRustleGain.gain.setTargetAtTime(0, t, 0.12);
        return;
      }

      const T = brewState.kettleTemp;
      const hasWater = brewState.kettleWaterMl > 15;
      const onHeat = brewState.kettleOnStove && brewState.stoveHeat > 0.15;
      const lidBoost = brewState.kettleLidOpen ? 1.26 : 1.0;

      const crabLevel = hasWater && T > 60 ? Math.min(1, (T - 60) / 24) * (onHeat ? 0.072 : 0.028) * lidBoost : 0;
      this.simmerGain.gain.setTargetAtTime(crabLevel, t, 0.14);
      this.simmerFilter.frequency.setTargetAtTime(680 + Math.max(0, T - 60) * 14, t, 0.14);

      const boilNorm = hasWater && T > 78 ? Math.min(1, (T - 78) / 22) : 0;
      const boilLevel = boilNorm * boilNorm * (onHeat ? 0.185 : 0.070) * lidBoost;
      this.boilGain.gain.setTargetAtTime(boilLevel, t, 0.12);
      this.boilFilter.frequency.setTargetAtTime(240 + boilNorm * 320, t, 0.12);

      if (hasWater && T > 83 && (onHeat || T > 95)) {
        this._bubbleTimer -= dt;
        if (this._bubbleTimer <= 0) {
          this._bubbleTimer = THREE.MathUtils.lerp(0.36, 0.085, Math.min(1, (T - 83) / 17)) * (0.7 + Math.random() * 0.6);
          this.playBubblePop(T);
        }
      }

      if (brewState.lidRattleIntensity > 0.15) {
        this._rattleTimer -= dt;
        if (this._rattleTimer <= 0) {
          this._rattleTimer = THREE.MathUtils.lerp(0.28, 0.095, brewState.lidRattleIntensity) * (0.7 + Math.random() * 0.6);
          this.playLidRattle(brewState.lidRattleIntensity);
        }
      }

      if (brewState.stoveLit && brewState.stoveHeat > 0.2) {
        this._crackleTimer -= dt;
        if (this._crackleTimer <= 0) {
          this._crackleTimer = 0.50 + Math.random() * 1.35;
          this.playCharcoalCrackle();
        }
      }

      const isPouring = pourInfo && pourInfo.active;
      if (isPouring) {
        this._setPannerPos(this.impactPanner, pourInfo.impactPos);
        const hit = pourInfo.hit || 'cup';
        const fillN = pourInfo.fillNorm || 0;
        const hN = pourInfo.heightNorm || 0.35;

        if (hit === 'pet') {
          this.pourGain.gain.setTargetAtTime(0.11 + hN * 0.05, t, 0.05);
          this.pourFilter.frequency.setTargetAtTime(640 + hN * 260, t, 0.06);
          this.pourFilter.Q.setTargetAtTime(1.4, t, 0.06);
          this.splashGain.gain.setTargetAtTime(0.19 + hN * 0.09, t, 0.04);
          this.splashFilter.frequency.setTargetAtTime(3250 + hN * 950, t, 0.06);
          this.splashFilter.Q.setTargetAtTime(0.95, t, 0.06);
          this._dropletTimer -= dt;
          if (this._dropletTimer <= 0) {
            this._dropletTimer = 0.048 + Math.random() * 0.075;
            this.playDropletPlink(pourInfo.impactPos, 'pet');
          }
        } else if (hit === 'tray' || hit === 'table') {
          this.pourGain.gain.setTargetAtTime(0.10 + hN * 0.04, t, 0.05);
          this.pourFilter.frequency.setTargetAtTime(520 + hN * 180, t, 0.06);
          this.pourFilter.Q.setTargetAtTime(1.2, t, 0.06);
          this.splashGain.gain.setTargetAtTime(0.15 + hN * 0.07, t, 0.04);
          this.splashFilter.frequency.setTargetAtTime(2600 + hN * 700, t, 0.06);
          this.splashFilter.Q.setTargetAtTime(1.1, t, 0.06);
          this._dropletTimer -= dt;
          if (this._dropletTimer <= 0) {
            this._dropletTimer = 0.07 + Math.random() * 0.10;
            this.playDropletPlink(pourInfo.impactPos, 'tray');
          }
        } else if (hit === 'waste') {
          this.pourGain.gain.setTargetAtTime(0.16 + hN * 0.05, t, 0.05);
          this.pourFilter.frequency.setTargetAtTime(360 + hN * 140, t, 0.06);
          this.pourFilter.Q.setTargetAtTime(2.5, t, 0.06);
          this.splashGain.gain.setTargetAtTime(0.08 + hN * 0.04, t, 0.05);
          this.splashFilter.frequency.setTargetAtTime(2150, t, 0.06);
          this.splashFilter.Q.setTargetAtTime(1.3, t, 0.06);
        } else {
          const cupBaseFreq = hit === 'tastingCup' ? 490 : 400;
          this.pourGain.gain.setTargetAtTime(0.17 + hN * 0.07, t, 0.05);
          this.pourFilter.frequency.setTargetAtTime(cupBaseFreq + fillN * 460 + hN * 155, t, 0.07);
          this.pourFilter.Q.setTargetAtTime(2.2, t, 0.07);
          this.splashGain.gain.setTargetAtTime(0.045 + hN * 0.075, t, 0.05);
          this.splashFilter.frequency.setTargetAtTime(2900 + fillN * 750, t, 0.07);
          this.splashFilter.Q.setTargetAtTime(1.35, t, 0.07);
        }
      } else {
        this.pourGain.gain.setTargetAtTime(0.0, t, 0.05);
        this.splashGain.gain.setTargetAtTime(0.0, t, 0.05);
      }

      // Smart Boil Ducking + Window Bamboo Breeze + Distant Birdsong + Incense-Triggered Guqin
      const boilActivity = Math.max(isPouring ? 0.85 : 0, boilNorm * (onHeat ? 1.0 : 0.45), brewState.lidRattleIntensity);
      const duckTarget = this.bgmEnabled ? THREE.MathUtils.lerp(1.0, 0.36, Math.min(1, boilActivity)) : 0.0;
      this.bgmBus.gain.setTargetAtTime(duckTarget, t, 0.25);

      this._windClock += dt;
      const gust = 0.5 + 0.35 * Math.sin(this._windClock * 0.27) + 0.15 * Math.sin(this._windClock * 0.65 + 1.3);
      const seasonWindScale = brewState.ambientKey === 'winter' ? 1.22 : (brewState.ambientKey === 'summer' ? 0.88 : 1.0);
      this._setPannerPos(this.windowPanner, { x: Math.sin(this._windClock * 0.19) * 2.4, y: 2.3, z: -4.2 });
      this.windLowGain.gain.setTargetAtTime(this.bgmEnabled ? (0.013 + gust * 0.015) * seasonWindScale : 0, t, 0.22);
      this.windLowFilter.frequency.setTargetAtTime(250 + gust * 190, t, 0.22);
      this.leafRustleGain.gain.setTargetAtTime(this.bgmEnabled ? (0.004 + gust * gust * 0.014) * seasonWindScale : 0, t, 0.22);
      this.leafRustleFilter.frequency.setTargetAtTime(2150 + gust * 850, t, 0.22);

      if (this.bgmEnabled) {
        this._birdTimer -= dt;
        if (this._birdTimer <= 0) {
          this._birdTimer = 10.5 + Math.random() * 12.0;
          if (boilActivity < 0.7) this.playMorningBird();
        }
      }

      if (incenseLit && !this._prevIncenseLit) {
        this.onIncenseLit();
      } else if (!incenseLit && this._prevIncenseLit) {
        this._guqinQueue.length = 0;
      }
      this._prevIncenseLit = incenseLit;

      if (incenseLit && this.bgmEnabled) {
        if (this._guqinQueue.length > 0) {
          this._guqinQueue[0].delay -= dt;
          if (this._guqinQueue[0].delay <= 0) {
            const ev = this._guqinQueue.shift();
            this.playGuqinNote(ev.idx, ev.style, ev.vel);
          }
        } else {
          this._guqinTimer -= dt;
          if (this._guqinTimer <= 0) {
            this._scheduleNextGuqinPhrase();
          }
        }
      }
    }

    playDropletPlink(worldPos, surface = 'pet') {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const startF = surface === 'pet' ? (1650 + Math.random() * 1450) : (1150 + Math.random() * 1100);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startF, t);
      osc.frequency.exponentialRampToValueAtTime(startF * (1.42 + Math.random() * 0.35), t + 0.026);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(surface === 'pet' ? 0.020 : 0.015, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
      osc.connect(g).connect(this.impactPanner);
      this._cleanupOnEnd(osc, g);
      osc.start(t); osc.stop(t + 0.042);
    }

    playBubblePop(T) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      const baseF = 240 + Math.random() * 210 + Math.max(0, T - 85) * 6;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.65, t + 0.032);
      g.gain.setValueAtTime(0.016 + Math.random() * 0.015, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.046);
      osc.connect(g).connect(this.kettlePanner);
      this._cleanupOnEnd(osc, g);
      osc.start(t); osc.stop(t + 0.052);
    }

    playLidRattle(inten) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const jitter = 0.94 + Math.random() * 0.14;
      const modes = [
        { f: 1180 * jitter, a: 0.022 * inten, d: 0.042 },
        { f: 2140 * jitter, a: 0.014 * inten, d: 0.028 },
        { f: 3420 * jitter, a: 0.007 * inten, d: 0.018 },
      ];
      for (const m of modes) {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(m.f, t);
        osc.frequency.exponentialRampToValueAtTime(m.f * 0.96, t + m.d);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(m.a, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + m.d);
        osc.connect(g).connect(this.kettlePanner);
        this._cleanupOnEnd(osc, g);
        osc.start(t); osc.stop(t + m.d + 0.008);
      }
    }

    playCharcoalCrackle() {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1400 + Math.random() * 1200, t);
      osc.frequency.exponentialRampToValueAtTime(180, t + 0.018);
      g.gain.setValueAtTime(0.011, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
      osc.connect(g).connect(this.stovePanner);
      this._cleanupOnEnd(osc, g);
      osc.start(t); osc.stop(t + 0.026);
    }

    playStrikeFlame(worldPos) {
      if (!this.enabled || !this.ctx || !this.whiteBuf) return;
      const t = this.ctx.currentTime;
      const dest = this._destFor(worldPos);
      const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
      const flt = this.ctx.createBiquadFilter(); flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1950, t); flt.frequency.exponentialRampToValueAtTime(520, t + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
      src.connect(flt).connect(g).connect(dest);
      this._cleanupOnEnd(src, flt, g);
      src.start(t, Math.random() * 0.6, 0.165);
    }

    playIgniteWhoosh(worldPos) {
      if (!this.enabled || !this.ctx || !this.whiteBuf) return;
      const t = this.ctx.currentTime;
      const dest = this._destFor(worldPos);
      const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
      const flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass';
      flt.frequency.setValueAtTime(660, t); flt.frequency.exponentialRampToValueAtTime(210, t + 0.34);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
      src.connect(flt).connect(g).connect(dest);
      this._cleanupOnEnd(src, flt, g);
      src.start(t, Math.random() * 0.5, 0.37);
    }

    playModalStrike(material = 'ceramic', worldPos = null, intensity = 1.0, pitchScale = 1.0) {
      if (!this.enabled || !this.ctx || !this.whiteBuf) return;
      const t = this.ctx.currentTime;
      const dest = this._destFor(worldPos);
      const rnd = (0.97 + Math.random() * 0.06) * pitchScale;

      const presets = {
        glass: {
          base: 1080,
          partials: [
            { r: 1.00, a: 0.036, d: 0.46 },
            { r: 2.32, a: 0.024, d: 0.31 },
            { r: 3.86, a: 0.013, d: 0.18 },
            { r: 5.42, a: 0.006, d: 0.10 },
          ],
          clickFreq: 3800, clickGain: 0.030, clickDur: 0.014,
        },
        ceramic: {
          base: 840,
          partials: [
            { r: 1.00, a: 0.042, d: 0.36 },
            { r: 2.08, a: 0.025, d: 0.22 },
            { r: 3.19, a: 0.012, d: 0.13 },
            { r: 4.65, a: 0.005, d: 0.075 },
          ],
          clickFreq: 2600, clickGain: 0.032, clickDur: 0.016,
        },
        stone: {
          base: 268,
          partials: [
            { r: 1.00, a: 0.062, d: 0.13 },
            { r: 1.62, a: 0.034, d: 0.088 },
            { r: 2.54, a: 0.018, d: 0.055 },
            { r: 3.71, a: 0.009, d: 0.032 },
          ],
          clickFreq: 980, clickGain: 0.052, clickDur: 0.022,
        },
        bamboo: {
          base: 475,
          partials: [
            { r: 1.00, a: 0.045, d: 0.095 },
            { r: 1.84, a: 0.024, d: 0.062 },
            { r: 2.95, a: 0.011, d: 0.038 },
          ],
          clickFreq: 1650, clickGain: 0.030, clickDur: 0.016,
        },
      };

      const p = presets[material] || presets.ceramic;

      const cSrc = this.ctx.createBufferSource(); cSrc.buffer = this.whiteBuf;
      const cFlt = this.ctx.createBiquadFilter(); cFlt.type = 'bandpass'; cFlt.frequency.value = p.clickFreq * rnd; cFlt.Q.value = 1.6;
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(p.clickGain * intensity, t);
      cGain.gain.exponentialRampToValueAtTime(0.0001, t + p.clickDur);
      cSrc.connect(cFlt).connect(cGain).connect(dest);
      this._cleanupOnEnd(cSrc, cFlt, cGain);
      cSrc.start(t, Math.random() * 0.7, p.clickDur + 0.005);

      for (const m of p.partials) {
        const freq = p.base * m.r * rnd;
        if (freq > 11000) continue;
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(m.a * intensity, t + 0.0025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + m.d);
        osc.connect(g).connect(dest);
        this._cleanupOnEnd(osc, g);
        osc.start(t); osc.stop(t + m.d + 0.015);
      }
    }

    playPlaceSound(material = 'ceramic', worldPos = null) {
      this.playModalStrike(material, worldPos, 1.0, 1.0);
    }

    playCeramicChime(freq = 528, worldPos = null) {
      const scale = THREE.MathUtils.clamp(freq / 528, 0.72, 1.42);
      this.playModalStrike('ceramic', worldPos, 0.78, scale * 0.78);
    }

    playLeafTap(worldPos = null) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const dest = this._destFor(worldPos);
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(720 + Math.random() * 260, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.042);
      g.gain.setValueAtTime(0.024, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
      osc.connect(g).connect(dest);
      this._cleanupOnEnd(osc, g);
      osc.start(t); osc.stop(t + 0.052);

      const glassPing = this.ctx.createOscillator(), gg = this.ctx.createGain();
      glassPing.type = 'sine';
      glassPing.frequency.setValueAtTime(1680 + Math.random() * 280, t);
      gg.gain.setValueAtTime(0.007, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      glassPing.connect(gg).connect(dest);
      this._cleanupOnEnd(glassPing, gg);
      glassPing.start(t); glassPing.stop(t + 0.10);
    }

    playPetChirp(worldPos = null) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const dest = this._destFor(worldPos);
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(810, t + 0.11);
      g.gain.setValueAtTime(0.036, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g).connect(dest);
      this._cleanupOnEnd(osc, g);
      osc.start(t); osc.stop(t + 0.26);
    }
  }

  /* ============================================================================
     3. HIGH-CRAFT PROCEDURAL TEXTURES & MICRO-BUMP MAPS (V3 ART POLISH)
     ============================================================================ */
  function createWalnutTexture() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, '#442b1c'); g.addColorStop(0.5, '#583a27'); g.addColorStop(1, '#392316');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y += 2) {
      const wave = Math.sin(y * 0.024) * 14 + Math.sin(y * 0.075) * 4;
      const alpha = 0.05 + Math.abs(Math.sin(y * 0.055 + wave * 0.03)) * 0.15;
      ctx.strokeStyle = y % 6 === 0 ? `rgba(20, 11, 5, ${alpha})` : `rgba(132, 92, 58, ${alpha * 0.72})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.006 + y * 0.015) * 8);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.8, 1.1); tex.anisotropy = 8;
    return tex;
  }

  // Woven Song Linen Tea Mat (Color + Bump Map with Key-Fret Corners & Misty Ink Wash!)
  function createLinenMatMaps() {
    const c = document.createElement('canvas'); c.width = 1400; c.height = 700;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1400, 700);
    g.addColorStop(0, '#efe7d7'); g.addColorStop(0.5, '#e7dcc8'); g.addColorStop(1, '#dfd2bb');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1400, 700);

    // Faint Song-style ink mountain watermark woven into fabric center
    ctx.fillStyle = 'rgba(116, 134, 124, 0.065)';
    ctx.beginPath();
    ctx.moveTo(120, 560); ctx.quadraticCurveTo(360, 410, 660, 495);
    ctx.quadraticCurveTo(960, 380, 1280, 535); ctx.lineTo(1280, 610); ctx.lineTo(120, 610); ctx.fill();

    // Organic slubbed linen cross-weave
    for (let x = 0; x < 1400; x += 4) {
      const a = 0.05 + (x % 12 === 0 ? 0.05 : 0);
      ctx.strokeStyle = `rgba(128, 108, 82, ${a})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 700); ctx.stroke();
    }
    for (let y = 0; y < 700; y += 4) {
      const a = 0.05 + (y % 16 === 0 ? 0.045 : 0);
      ctx.strokeStyle = `rgba(128, 108, 82, ${a})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1400, y); ctx.stroke();
    }

    // Celadon woven brocade outer band + fine gold silk thread
    ctx.strokeStyle = '#68897c'; ctx.lineWidth = 22; ctx.strokeRect(24, 24, 1352, 652);
    ctx.strokeStyle = 'rgba(190, 154, 92, 0.65)'; ctx.lineWidth = 3; ctx.strokeRect(42, 42, 1316, 616);
    ctx.strokeStyle = 'rgba(104, 137, 124, 0.45)'; ctx.lineWidth = 2; ctx.strokeRect(52, 52, 1296, 596);

    // Song geometric Hui-wen (回纹) corner embroidery ornaments
    ctx.strokeStyle = '#5c7c6f'; ctx.lineWidth = 3.2;
    const drawCorner = (ox, oy, sx, sy) => {
      ctx.save(); ctx.translate(ox, oy); ctx.scale(sx, sy);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(54, 0); ctx.lineTo(54, 16); ctx.lineTo(16, 16);
      ctx.lineTo(16, 54); ctx.lineTo(0, 54); ctx.closePath(); ctx.stroke();
      ctx.strokeRect(24, 24, 14, 14);
      ctx.restore();
    };
    drawCorner(58, 58, 1, 1); drawCorner(1342, 58, -1, 1);
    drawCorner(58, 642, 1, -1); drawCorner(1342, 642, -1, -1);

    const colorTex = new THREE.CanvasTexture(c);
    colorTex.colorSpace = THREE.SRGBColorSpace; colorTex.anisotropy = 8;

    // Matching fabric weave bump map
    const b = document.createElement('canvas'); b.width = 512; b.height = 512;
    const bctx = b.getContext('2d');
    bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 512; i += 4) {
      bctx.fillStyle = i % 8 === 0 ? '#a8a8a8' : '#646464';
      bctx.fillRect(i, 0, 2, 512); bctx.fillRect(0, i, 512, 2);
    }
    const bumpTex = new THREE.CanvasTexture(b);
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping; bumpTex.repeat.set(7, 3.5);
    return { colorTex, bumpTex };
  }

  // Fine Zisha Clay Micro-Grain Bump Map (for realistic handmade stoneware & tea pets)
  function createZishaBumpTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(512, 512);
    for (let i = 0; i < img.data.length; i += 4) {
      const base = 124 + (Math.random() - 0.5) * 42;
      const fleck = Math.random() > 0.978 ? 65 : (Math.random() < 0.018 ? -48 : 0);
      const v = Math.max(0, Math.min(255, base + fleck));
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3);
    return tex;
  }

  // Subtle Song Ru-Ware Crackle Glaze Texture (开片冰裂纹) for porcelain caddies & incense dish
  function createCrackleBumpTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#969696'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#505050'; ctx.lineWidth = 1.1;
    const pts = Array.from({ length: 46 }, () => [Math.random() * 512, Math.random() * 512]);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (d < 118) {
          ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]);
          const mx = (pts[i][0] + pts[j][0]) * 0.5 + (Math.random() - 0.5) * 14;
          const my = (pts[i][1] + pts[j][1]) * 0.5 + (Math.random() - 0.5) * 14;
          ctx.quadraticCurveTo(mx, my, pts[j][0], pts[j][1]); ctx.stroke();
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
    return tex;
  }

  // Wheel-Thrown Pottery Horizontal Striation Bump Map for Stoneware Kettle
  function createPotteryWheelBumpTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const v = Math.round(128 + Math.sin(y * 0.38) * 16 + Math.sin(y * 1.1) * 7 + (Math.random() - 0.5) * 14);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 512, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // Sculpted Hexagonal Tortoiseshell Carapace Pattern (Color + Bump) for Cute Jade Turtle Pet!
  function createTurtleShellMaps() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8c8c8'; ctx.fillRect(0, 0, 512, 512);

    // Subtle radial organic concentric growth rings + hex scute grooves
    const b = document.createElement('canvas'); b.width = 512; b.height = 512;
    const bctx = b.getContext('2d');
    bctx.fillStyle = '#909090'; bctx.fillRect(0, 0, 512, 512);

    const drawHex = (cx, cy, r) => {
      const trace = (context, rad) => {
        context.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
          if (i === 0) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.closePath();
      };
      // Color shading (slightly lighter raised center, darker carved groove)
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, '#f2eee6'); g.addColorStop(0.75, '#d6cfc4'); g.addColorStop(1, '#7c746a');
      trace(ctx, r * 0.94); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#5e554c'; ctx.lineWidth = 5; ctx.stroke();

      // Bump height (bright dome center, dark deep groove)
      const bg = bctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      bg.addColorStop(0, '#f5f5f5'); bg.addColorStop(0.76, '#b8b8b8'); bg.addColorStop(1, '#262626');
      trace(bctx, r * 0.94); bctx.fillStyle = bg; bctx.fill();
      bctx.strokeStyle = '#141414'; bctx.lineWidth = 6; bctx.stroke();
      // Fine inner growth ring
      trace(bctx, r * 0.56); bctx.strokeStyle = 'rgba(70,70,70,0.45)'; bctx.lineWidth = 2; bctx.stroke();
    };

    const R = 52;
    const dx = R * Math.sqrt(3);
    const dy = R * 1.5;
    for (let row = -1; row < 8; row++) {
      for (let col = -1; col < 8; col++) {
        const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
        const cy = row * dy;
        drawHex(cx, cy, R);
      }
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1.6, 1.2);
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping; bumpMap.repeat.set(1.6, 1.2);
    return { map, bumpMap };
  }

  function createCaddyLabelTexture(title) {
    const c = document.createElement('canvas'); c.width = 160; c.height = 280;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f6efe1'; ctx.fillRect(0, 0, 160, 280);
    ctx.strokeStyle = '#9c8364'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 144, 264);
    ctx.strokeStyle = 'rgba(156, 131, 100, 0.45)'; ctx.lineWidth = 2; ctx.strokeRect(16, 16, 128, 248);
    ctx.fillStyle = '#2d241c';
    ctx.font = 'bold 38px "Songti SC", "SimSun", "Microsoft YaHei", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    Array.from(title).forEach((ch, idx) => ctx.fillText(ch, 80, 56 + idx * 46));
    ctx.fillStyle = '#a83c2b'; ctx.fillRect(66, 232, 28, 24);
    ctx.fillStyle = '#f6efe1'; ctx.font = 'bold 14px serif'; ctx.fillText('茶', 80, 245);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createContactShadowTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    g.addColorStop(0, 'rgba(18, 12, 8, 0.64)'); g.addColorStop(0.52, 'rgba(18, 12, 8, 0.28)'); g.addColorStop(1, 'rgba(18, 12, 8, 0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  function createBackdropTexture() {
    const c = document.createElement('canvas'); c.width = 1400; c.height = 700;
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, 700);
    bg.addColorStop(0, '#f2ead9'); bg.addColorStop(0.45, '#ddd7c5'); bg.addColorStop(0.82, '#b9c6ba'); bg.addColorStop(1, '#7c705e');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1400, 700);

    const drawHill = (points, color) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, 700); ctx.lineTo(0, points[0][1]);
      for (let i = 1; i < points.length; i++) {
        const [px, py] = points[i - 1], [cx, cy] = points[i];
        ctx.quadraticCurveTo(px, py, (px + cx) * 0.5, (py + cy) * 0.5);
      }
      ctx.lineTo(1400, points[points.length - 1][1]); ctx.lineTo(1400, 700); ctx.closePath(); ctx.fill();
    };
    drawHill([[0, 390], [260, 245], [580, 335], [920, 205], [1220, 305], [1400, 275]], 'rgba(112, 138, 128, 0.30)');
    drawHill([[0, 465], [320, 360], [660, 430], [1040, 328], [1400, 405]], 'rgba(82, 108, 98, 0.28)');

    const sun = ctx.createRadialGradient(330, 165, 20, 330, 165, 510);
    sun.addColorStop(0, 'rgba(255, 250, 232, 0.90)'); sun.addColorStop(0.5, 'rgba(255, 241, 206, 0.34)'); sun.addColorStop(1, 'rgba(255, 241, 206, 0.0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, 1400, 700);

    ctx.filter = 'blur(5px)';
    ctx.strokeStyle = 'rgba(60, 86, 70, 0.34)'; ctx.lineWidth = 7;
    for (const bx of [215, 272, 1125, 1190]) {
      ctx.beginPath(); ctx.moveTo(bx, 700); ctx.quadraticCurveTo(bx + 18, 340, bx - 12, 40); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(58, 84, 66, 0.30)';
    for (const [lx, ly, ang] of [[225,220,-0.5],[250,250,0.3],[280,180,-0.35],[200,290,0.6],[1130,240,0.45],[1165,200,-0.4],[1190,275,0.25],[1100,285,-0.6]]) {
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(ang);
      ctx.beginPath(); ctx.ellipse(0, 0, 56, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.filter = 'none';
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createLeafTexture(teaId) {
    const tea = TEAS[teaId];
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const ctx = c.getContext('2d'); ctx.clearRect(0, 0, 128, 256);
    const wet = new THREE.Color(tea.leafWetHex), bud = new THREE.Color(tea.leafBudHex);
    const g = ctx.createLinearGradient(0, 20, 0, 240);
    g.addColorStop(0, '#' + bud.getHexString()); g.addColorStop(0.55, '#' + wet.getHexString()); g.addColorStop(1, '#' + wet.clone().multiplyScalar(0.65).getHexString());
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(64, 12); ctx.bezierCurveTo(104, 64, 108, 178, 64, 244); ctx.bezierCurveTo(20, 178, 24, 64, 64, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 225, 0.26)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(64, 24); ctx.lineTo(64, 232); ctx.stroke();
    ctx.lineWidth = 1.2;
    for (let y = 58; y < 200; y += 26) {
      ctx.beginPath(); ctx.moveTo(64, y); ctx.lineTo(88, y - 16); ctx.moveTo(64, y + 6); ctx.lineTo(40, y - 10); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildPMREMStudio(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const studio = new THREE.Scene(); studio.background = new THREE.Color(0x1f1914);
    const makePanel = (w, h, color, pos, lookAt) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(...pos); m.lookAt(...lookAt); studio.add(m);
    };
    makePanel(3.8, 6.0, new THREE.Color(2.55, 2.35, 1.98), [-6.0, 3.0, 3.6], [0, 0.8, 0]);
    makePanel(1.2, 5.4, new THREE.Color(2.85, 2.68, 2.28), [-2.8, 2.8, 5.2], [0, 0.8, 0]);
    makePanel(4.2, 4.6, new THREE.Color(1.08, 1.28, 1.35), [6.0, 2.8, -2.5], [0, 0.8, 0]);
    makePanel(7.0, 5.5, new THREE.Color(1.48, 1.40, 1.26), [0, 7.6, 0.5], [0, 0, 0]);
    makePanel(2.6, 5.5, new THREE.Color(0.035, 0.03, 0.025), [4.8, 1.8, 3.8], [0, 0.8, 0]);
    makePanel(2.4, 5.0, new THREE.Color(0.04, 0.035, 0.028), [-5.2, 1.6, -2.8], [0, 0.8, 0]);
    const rt = pmrem.fromScene(studio, 0.035); pmrem.dispose();
    disposeScene(studio);
    resources.push(() => rt.dispose());
    return rt.texture;
  }

  /* ============================================================================
     4. THREE.JS SCENE — POLISHED SONG TEA TABLE, WATER TRAY & SUNBEAM ATMOSPHERE
     ============================================================================ */
  const wrap = document.getElementById('canvas-wrap');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  resources.push(() => {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  wrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  resources.push(() => disposeScene(scene));
  scene.background = new THREE.Color(0x281e17);
  scene.fog = new THREE.Fog(0x3a2e24, 12.2, 28.5);
  scene.environment = buildPMREMStudio(renderer);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  camera.position.set(1.0, 3.2, 7.3);

  const hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x3f2d20, 0.82);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d4, 2.32);
  sunLight.position.set(-5.2, 7.8, 4.4);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1.0; sunLight.shadow.camera.far = 22.0;
  sunLight.shadow.camera.left = -5.6; sunLight.shadow.camera.right = 5.6;
  sunLight.shadow.camera.top = 4.8; sunLight.shadow.camera.bottom = -4.8;
  sunLight.shadow.bias = -0.0005; sunLight.shadow.radius = 3.2;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0xb4d9cf, 0.88);
  rimLight.position.set(5.4, 3.8, -3.6);
  scene.add(rimLight);

  const stoveGlowLight = new THREE.PointLight(0xff7d32, 0.0, 4.2, 1.6);
  stoveGlowLight.position.set(-2.45, 0.45, -0.30);
  scene.add(stoveGlowLight);

  const sharedUniforms = { uTime: { value: 0 }, uInkMode: { value: 0 } };
  const zishaBumpTex = createZishaBumpTexture();
  const crackleBumpTex = createCrackleBumpTexture();
  const wheelBumpTex = createPotteryWheelBumpTexture();
  const contactShadowTex = createContactShadowTexture();

  function createContactShadow(rx, rz, x, y, z, opacity = 0.62) {
    const mat = new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1;
    scene.add(m);
    return m;
  }

  // --- 4.1 Walnut Tea Desk + Embroidered Song Linen Tea Mat with Fringe Tassels ---
  const walnutTex = createWalnutTexture();
  const deskMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.52, metalness: 0.04, envMapIntensity: 0.72 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x332014, roughness: 0.54, metalness: 0.04, envMapIntensity: 0.60 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29a52, roughness: 0.25, metalness: 0.76, envMapIntensity: 1.35 });
  const woodWarmMat = new THREE.MeshStandardMaterial({ color: 0x7b5233, roughness: 0.50, metalness: 0.04, envMapIntensity: 0.68 });
  const redCordMat = new THREE.MeshStandardMaterial({ color: 0xb03224, roughness: 0.75 });

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.22, 5.5), deskMat);
  tableTop.position.set(0.0, -0.11, 0.0); tableTop.receiveShadow = true;
  scene.add(tableTop);

  const tableApron = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.34, 4.5), darkWoodMat);
  tableApron.position.set(0.0, -0.38, 0.0);
  scene.add(tableApron);
  for (const [lx, lz] of [[-5.1, -2.0], [5.1, -2.0], [-5.1, 2.0], [5.1, 2.0]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, 0.24), darkWoodMat);
    leg.position.set(lx, -1.6, lz); scene.add(leg);
  }

  const linenMaps = createLinenMatMaps();
  const teaMat = new THREE.Mesh(
    new THREE.BoxGeometry(7.1, 0.015, 3.35),
    new THREE.MeshStandardMaterial({ map: linenMaps.colorTex, bumpMap: linenMaps.bumpTex, bumpScale: 0.008, roughness: 0.88, envMapIntensity: 0.32 })
  );
  teaMat.position.set(0.10, 0.0075, 0.12); teaMat.receiveShadow = true;
  scene.add(teaMat);
  const MAT_TOP_Y = 0.015;

  // Delicate woven linen fringe tassels along left & right edges of tea runner
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.92 });
  const tasselGeo = new THREE.BoxGeometry(0.11, 0.006, 0.018);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 36; i++) {
      const t = new THREE.Mesh(tasselGeo, tasselMat);
      t.position.set(0.10 + side * 3.60, 0.004, 0.12 - 1.58 + i * (3.16 / 35));
      t.rotation.y = (Math.random() - 0.5) * 0.18;
      scene.add(t);
    }
  }

  // --- 4.2 Crafted Slatted Drainage Water Platform (乌金石 × 胡桃木攒边排水水台) ---
  const TRAY_CENTER_X = -0.05;
  const TRAY_CENTER_Z = 0.22;
  const TRAY_W = 3.58;
  const TRAY_D = 2.22;
  const TRAY_H = 0.155;
  const TRAY_TOP_Y = MAT_TOP_Y + TRAY_H;

  const trayGroup = new THREE.Group();
  trayGroup.position.set(TRAY_CENTER_X, MAT_TOP_Y, TRAY_CENTER_Z);
  scene.add(trayGroup);

  // Shimmering wet dark catch-basin water reflection below drainage slats
  const basinWaterMat = new THREE.MeshStandardMaterial({
    color: 0x16201f, roughness: 0.09, metalness: 0.18, envMapIntensity: 1.55
  });
  const basinFloor = new THREE.Mesh(new THREE.BoxGeometry(TRAY_W - 0.18, 0.032, TRAY_D - 0.18), basinWaterMat);
  basinFloor.position.y = 0.032; basinFloor.receiveShadow = true;
  trayGroup.add(basinFloor);

  // Outer walnut frame rails
  const frameThick = 0.115;
  const frameFront = new THREE.Mesh(new THREE.BoxGeometry(TRAY_W, TRAY_H, frameThick), darkWoodMat);
  frameFront.position.set(0, TRAY_H * 0.5, TRAY_D * 0.5 - frameThick * 0.5);
  frameFront.castShadow = true; frameFront.receiveShadow = true; trayGroup.add(frameFront);
  const frameBack = frameFront.clone(); frameBack.position.z = -TRAY_D * 0.5 + frameThick * 0.5; trayGroup.add(frameBack);
  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(frameThick, TRAY_H, TRAY_D - frameThick * 2), darkWoodMat);
  frameLeft.position.set(-TRAY_W * 0.5 + frameThick * 0.5, TRAY_H * 0.5, 0);
  frameLeft.castShadow = true; frameLeft.receiveShadow = true; trayGroup.add(frameLeft);
  const frameRight = frameLeft.clone(); frameRight.position.x = TRAY_W * 0.5 - frameThick * 0.5; trayGroup.add(frameRight);

  // Brass mitered corner clasps with tiny rivets
  for (const [cx, cz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.16), brassMat);
    corner.position.set(cx * (TRAY_W * 0.5 - 0.06), TRAY_H + 0.004, cz * (TRAY_D * 0.5 - 0.06));
    trayGroup.add(corner);
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 12), brassMat);
    rivet.position.set(cx * (TRAY_W * 0.5 - 0.06), TRAY_H + 0.018, cz * (TRAY_D * 0.5 - 0.06));
    trayGroup.add(rivet);
  }

  // 21 Precision Black-Slate Drainage Slats with subtle natural stone bump
  const slatMat = new THREE.MeshStandardMaterial({
    color: 0x2d2a27, bumpMap: zishaBumpTex, bumpScale: 0.006,
    roughness: 0.40, metalness: 0.07, envMapIntensity: 0.92
  });
  const slatCount = 21;
  const innerW = TRAY_W - frameThick * 2 - 0.06;
  const innerD = TRAY_D - frameThick * 2 - 0.04;
  const slatStep = innerW / slatCount;
  const slatGeo = new THREE.BoxGeometry(slatStep * 0.72, 0.028, innerD);
  for (let i = 0; i < slatCount; i++) {
    const slat = new THREE.Mesh(slatGeo, slatMat);
    slat.position.set(-innerW * 0.5 + (i + 0.5) * slatStep, TRAY_H - 0.014, 0);
    slat.castShadow = true; slat.receiveShadow = true;
    trayGroup.add(slat);
  }
  // Recessed ornate brass drain medallion
  const drainRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 10, 28), brassMat);
  drainRing.rotation.x = Math.PI / 2; drainRing.position.set(-TRAY_W * 0.36, TRAY_H + 0.002, TRAY_D * 0.34);
  trayGroup.add(drainRing);
  const drainCore = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.008, 24), new THREE.MeshStandardMaterial({ color: 0x1b1917, roughness: 0.3 }));
  drainCore.position.set(-TRAY_W * 0.36, TRAY_H - 0.001, TRAY_D * 0.34);
  trayGroup.add(drainCore);

  createContactShadow(TRAY_W * 0.54, TRAY_D * 0.56, TRAY_CENTER_X, MAT_TOP_Y + 0.002, TRAY_CENTER_Z, 0.54);

  // --- 4.3 Shoji Window, Backdrop & Soft Morning Sunbeam Dust Motes ---
  const windowGroup = new THREE.Group();
  windowGroup.position.set(0, 0, -3.7);
  scene.add(windowGroup);
  const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(22, 3.0, 0.2), new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.92, envMapIntensity: 0.25 }));
  lowerWall.position.set(0, -0.8, 0.05); windowGroup.add(lowerWall);
  const windowSill = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 0.32), darkWoodMat);
  windowSill.position.set(0, 0.72, 0.12); windowGroup.add(windowSill);
  for (const mx of [-5.4, -3.6, -1.9, 1.9, 3.6, 5.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 5.6, 0.12), darkWoodMat);
    post.position.set(mx, 3.5, 0.04); windowGroup.add(post);
  }
  for (const mx of [-4.5, -2.75, 2.75, 4.5]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 5.6, 0.06), darkWoodMat);
    bar.position.set(mx, 3.5, 0.02); windowGroup.add(bar);
  }
  for (const my of [1.45, 4.65]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(18, 0.06, 0.08), darkWoodMat);
    rail.position.set(0, my, 0.04); windowGroup.add(rail);
  }
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(20, 9.5), new THREE.MeshBasicMaterial({ map: createBackdropTexture() }));
  backdrop.position.set(0, 3.3, -4.5); scene.add(backdrop);

  // Subtle volumetric morning sunbeam shafts slanting from top-left window
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: sharedUniforms.uTime, uInkMode: sharedUniforms.uInkMode },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uInkMode; varying vec2 vUv;
      void main(){
        float edgeX = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float fadeY = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(uTime * 0.7 + vUv.x * 5.0);
        float a = edgeX * fadeY * shimmer * mix(0.065, 0.025, uInkMode);
        gl_FragColor = vec4(1.0, 0.94, 0.80, a);
      }
    `
  });
  for (const [bx, bz, bw] of [[-1.2, -1.3, 2.4], [0.6, -1.6, 2.0]]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(bw, 5.8), beamMat);
    beam.position.set(bx, 2.4, bz);
    beam.rotation.set(0.18, 0.12, -0.42);
    beam.renderOrder = 12;
    scene.add(beam);
  }

  // Gentle floating sunlit dust motes
  const moteCount = 42;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 6.5;
    motePos[i * 3 + 1] = 0.4 + Math.random() * 2.8;
    motePos[i * 3 + 2] = -1.8 + Math.random() * 3.2;
    motePhases[i] = Math.random() * Math.PI * 2;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: 0xfff5d8, size: 0.028, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  dustMotes.renderOrder = 12;
  scene.add(dustMotes);

  // Swaying Bamboo Sunlight Shadow
  const bambooShadowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: sharedUniforms.uTime, uInkMode: sharedUniforms.uInkMode },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uInkMode; varying vec2 vUv;
      float leafMask(vec2 p, vec2 c, float ang, vec2 rad) {
        vec2 d = p - c; float ca = cos(ang), sa = sin(ang);
        vec2 r = vec2(ca*d.x - sa*d.y, sa*d.x + ca*d.y) / rad;
        return smoothstep(1.0, 0.35, dot(r, r));
      }
      void main() {
        float sway = sin(uTime * 0.65 + vUv.y * 3.0) * 0.022;
        vec2 p = vUv + vec2(sway, sway * 0.4);
        float m = 0.0;
        m = max(m, leafMask(p, vec2(0.15, 0.56), 0.55, vec2(0.15, 0.025)));
        m = max(m, leafMask(p, vec2(0.23, 0.48), 0.25, vec2(0.17, 0.023)));
        m = max(m, leafMask(p, vec2(0.79, 0.42), -0.45, vec2(0.16, 0.023)));
        m = max(m, leafMask(p, vec2(0.86, 0.50), -0.18, vec2(0.14, 0.021)));
        gl_FragColor = vec4(0.08, 0.05, 0.03, m * mix(0.20, 0.13, uInkMode));
      }
    `
  });
  const bambooShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 5.2), bambooShadowMat);
  bambooShadowPlane.rotation.x = -Math.PI / 2;
  bambooShadowPlane.position.set(0.0, TRAY_TOP_Y + 0.004, 0.1);
  bambooShadowPlane.renderOrder = 2;
  scene.add(bambooShadowPlane);

  /* ============================================================================
     5. MULTI-PART TEAWARE, CELADON INCENSE BURNER & SCULPTED ZISHA TEA PETS
     ============================================================================ */

  // --- 5.1 Left Side: Red-Clay Stove + Wheel-Thrown Separated-Lid Kettle ---
  const STOVE_POS = new THREE.Vector3(-2.48, MAT_TOP_Y, -0.30);
  const stoveGroup = new THREE.Group();
  stoveGroup.position.copy(STOVE_POS);
  scene.add(stoveGroup);

  const clayRedMat = new THREE.MeshStandardMaterial({
    color: 0x914431, bumpMap: zishaBumpTex, bumpScale: 0.012,
    roughness: 0.74, metalness: 0.04, envMapIntensity: 0.55
  });
  const stovePts = [
    new THREE.Vector2(0.0, 0.05), new THREE.Vector2(0.46, 0.05), new THREE.Vector2(0.55, 0.16),
    new THREE.Vector2(0.57, 0.36), new THREE.Vector2(0.50, 0.50), new THREE.Vector2(0.43, 0.50),
    new THREE.Vector2(0.41, 0.38), new THREE.Vector2(0.0, 0.36),
  ];
  const stoveBody = new THREE.Mesh(new THREE.LatheGeometry(stovePts, 56), clayRedMat);
  stoveBody.castShadow = true; stoveBody.receiveShadow = true; stoveGroup.add(stoveBody);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 16), clayRedMat);
    foot.position.set(Math.cos(a) * 0.37, 0.045, Math.sin(a) * 0.37); stoveGroup.add(foot);
  }
  const emberMat = new THREE.MeshStandardMaterial({ color: 0x241e1b, emissive: 0xff4c12, emissiveIntensity: 0.0, roughness: 0.92 });
  const emberBed = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.32, 0.06, 32), emberMat);
  emberBed.position.y = 0.38; stoveGroup.add(emberBed);
  const ventDoorMat = new THREE.MeshStandardMaterial({ color: 0x2b1912, emissive: 0xff5a18, emissiveIntensity: 0.0, roughness: 0.85 });
  const ventDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.08), ventDoorMat);
  ventDoor.position.set(0.16, 0.23, 0.51); ventDoor.rotation.y = 0.32; stoveGroup.add(ventDoor);
  createContactShadow(0.65, 0.62, STOVE_POS.x, MAT_TOP_Y + 0.002, STOVE_POS.z, 0.65);

  // Separated-Lid Wheel-Thrown Stoneware Kettle
  const KETTLE_REST_POS = new THREE.Vector3(STOVE_POS.x, STOVE_POS.y + 0.48 + 0.45, STOVE_POS.z);
  const kettleGroup = new THREE.Group();
  const kettleBodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d48, bumpMap: wheelBumpTex, bumpScale: 0.008,
    roughness: 0.38, metalness: 0.08, envMapIntensity: 0.98
  });
  const kettleLidMat = new THREE.MeshStandardMaterial({
    color: 0x4d625c, bumpMap: wheelBumpTex, bumpScale: 0.006,
    roughness: 0.32, metalness: 0.08, envMapIntensity: 1.08
  });

  const kettleBodyPts = [
    new THREE.Vector2(0.0, -0.45), new THREE.Vector2(0.35, -0.45), new THREE.Vector2(0.55, -0.26),
    new THREE.Vector2(0.58, 0.00), new THREE.Vector2(0.47, 0.22), new THREE.Vector2(0.31, 0.29),
    new THREE.Vector2(0.31, 0.32), new THREE.Vector2(0.26, 0.32), new THREE.Vector2(0.26, 0.26),
    new THREE.Vector2(0.41, 0.18), new THREE.Vector2(0.51, 0.00), new THREE.Vector2(0.48, -0.23),
    new THREE.Vector2(0.30, -0.36), new THREE.Vector2(0.0, -0.36),
  ];
  const kettleBodyMesh = new THREE.Mesh(new THREE.LatheGeometry(kettleBodyPts, 64), kettleBodyMat);
  kettleBodyMesh.castShadow = true; kettleBodyMesh.receiveShadow = true; kettleGroup.add(kettleBodyMesh);

  function kettleInnerRadiusAtY(y) {
    if (y >= 0.18) return THREE.MathUtils.lerp(0.40, 0.252, THREE.MathUtils.clamp((y - 0.18) / 0.08, 0, 1));
    if (y >= 0.00) return THREE.MathUtils.lerp(0.495, 0.40, THREE.MathUtils.clamp(y / 0.18, 0, 1));
    if (y >= -0.23) return THREE.MathUtils.lerp(0.465, 0.495, THREE.MathUtils.clamp((y + 0.23) / 0.23, 0, 1));
    return THREE.MathUtils.lerp(0.29, 0.465, THREE.MathUtils.clamp((y + 0.36) / 0.13, 0, 1));
  }

  const kettleWaterDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.0, 36),
    new THREE.MeshStandardMaterial({ color: 0x263835, roughness: 0.06, metalness: 0.12, envMapIntensity: 1.75 })
  );
  kettleWaterDisc.rotation.x = -Math.PI / 2;
  kettleWaterDisc.position.y = 0.215;
  kettleWaterDisc.scale.set(0.34, 0.34, 1);
  kettleGroup.add(kettleWaterDisc);

  const kettleRimRing = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.012, 12, 56), brassMat);
  kettleRimRing.rotation.x = Math.PI / 2; kettleRimRing.position.y = 0.322; kettleGroup.add(kettleRimRing);

  const kettleLidGroup = new THREE.Group();
  const KETTLE_LID_CLOSED_POS = new THREE.Vector3(0, 0.328, 0);
  const KETTLE_LID_OPEN_POS = new THREE.Vector3(-0.34, 0.62, 0.18);
  kettleLidGroup.position.copy(KETTLE_LID_CLOSED_POS); kettleGroup.add(kettleLidGroup);

  const kettleLidPts = [
    new THREE.Vector2(0.0,-0.04), new THREE.Vector2(0.235,-0.04), new THREE.Vector2(0.24,0.0),
    new THREE.Vector2(0.295,0.005), new THREE.Vector2(0.285,0.045), new THREE.Vector2(0.18,0.105),
    new THREE.Vector2(0.05,0.125), new THREE.Vector2(0.0,0.125),
  ];
  const kettleLidMesh = new THREE.Mesh(new THREE.LatheGeometry(kettleLidPts, 56), kettleLidMat);
  kettleLidMesh.castShadow = true; kettleLidGroup.add(kettleLidMesh);
  const lidWasher = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.016, 28), brassMat);
  lidWasher.position.y = 0.132; kettleLidGroup.add(lidWasher);
  const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.064, 24, 18), woodWarmMat);
  lidKnob.scale.set(1.0, 0.82, 1.0); lidKnob.position.y = 0.182; lidKnob.castShadow = true; kettleLidGroup.add(lidKnob);
  const ventHole = new THREE.Mesh(new THREE.CircleGeometry(0.014, 12), new THREE.MeshBasicMaterial({ color: 0x16120f }));
  ventHole.rotation.x = -Math.PI / 2; ventHole.position.set(0.13, 0.102, 0.04); kettleLidGroup.add(ventHole);

  for (const sx of [-0.39, 0.39]) {
    const lug = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 10, 20), brassMat);
    lug.position.set(sx, 0.21, 0); kettleGroup.add(lug);
  }
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.40, 0.22, 0), new THREE.Vector3(-0.44, 0.72, 0), new THREE.Vector3(0.0, 0.90, 0),
    new THREE.Vector3(0.44, 0.72, 0), new THREE.Vector3(0.40, 0.22, 0),
  ]);
  const handleMesh = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 32, 0.028, 12, false), woodWarmMat);
  handleMesh.castShadow = true; kettleGroup.add(handleMesh);
  // Wrapped rattan grip nodes at top of arched handle
  for (let i = -2; i <= 2; i++) {
    const pt = handleCurve.getPoint(0.5 + i * 0.055);
    const wrapRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16), brassMat);
    wrapRing.position.copy(pt); wrapRing.rotation.y = Math.PI / 2; kettleGroup.add(wrapRing);
  }

  const SPOUT_TIP_LOCAL = new THREE.Vector3(1.06, 0.24, 0);
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.44, -0.15, 0), new THREE.Vector3(0.68, -0.07, 0), new THREE.Vector3(0.90, 0.12, 0), SPOUT_TIP_LOCAL.clone(),
  ]);
  const spoutTube = new THREE.TubeGeometry(spoutCurve, 32, 0.062, 20, false);
  const spPos = spoutTube.attributes.position;
  for (let i = 0; i < spPos.count; i++) {
    const t = THREE.MathUtils.clamp((spPos.getX(i) - 0.44) / 0.62, 0, 1);
    const center = spoutCurve.getPoint(t), scale = THREE.MathUtils.lerp(1.24, 0.44, t);
    spPos.setXYZ(i, center.x + (spPos.getX(i) - center.x) * scale, center.y + (spPos.getY(i) - center.y) * scale, center.z + (spPos.getZ(i) - center.z) * scale);
  }
  spoutTube.computeVertexNormals();
  const spoutMesh = new THREE.Mesh(spoutTube, kettleBodyMat); spoutMesh.castShadow = true; kettleGroup.add(spoutMesh);
  const spoutTipAnchor = new THREE.Object3D(); spoutTipAnchor.position.copy(SPOUT_TIP_LOCAL); kettleGroup.add(spoutTipAnchor);
  kettleGroup.position.copy(KETTLE_REST_POS); kettleGroup.rotation.y = -0.22;
  scene.add(kettleGroup);

  // --- 5.2 Left-Front: Dark Stoneware Waste Bowl ---
  const WASTE_POS = new THREE.Vector3(-2.40, MAT_TOP_Y, 0.85);
  const wasteGroup = new THREE.Group(); wasteGroup.position.copy(WASTE_POS); scene.add(wasteGroup);
  const wastePts = [
    new THREE.Vector2(0.0,0.0), new THREE.Vector2(0.30,0.0), new THREE.Vector2(0.44,0.14), new THREE.Vector2(0.46,0.34),
    new THREE.Vector2(0.43,0.42), new THREE.Vector2(0.39,0.42), new THREE.Vector2(0.37,0.30), new THREE.Vector2(0.26,0.10), new THREE.Vector2(0.0,0.09),
  ];
  const wasteMesh = new THREE.Mesh(
    new THREE.LatheGeometry(wastePts, 64),
    new THREE.MeshStandardMaterial({ color: 0x3b3530, bumpMap: wheelBumpTex, bumpScale: 0.008, roughness: 0.48, metalness: 0.08, envMapIntensity: 0.85 })
  );
  wasteMesh.castShadow = true; wasteMesh.receiveShadow = true; wasteGroup.add(wasteMesh);
  createContactShadow(0.48, 0.45, WASTE_POS.x, MAT_TOP_Y + 0.002, WASTE_POS.z, 0.62);

  // --- 5.3 Inside Water Tray: Slate Coaster + Main Glass Cup ---
  const CUP_X = -0.62, CUP_Z = 0.02;
  const COASTER_POS = new THREE.Vector3(CUP_X, TRAY_TOP_Y, CUP_Z);
  const coasterPts = [
    new THREE.Vector2(0.0,0.0), new THREE.Vector2(0.58,0.0), new THREE.Vector2(0.62,0.028),
    new THREE.Vector2(0.61,0.056), new THREE.Vector2(0.52,0.058), new THREE.Vector2(0.45,0.044), new THREE.Vector2(0.0,0.044),
  ];
  const coaster = new THREE.Mesh(
    new THREE.LatheGeometry(coasterPts, 72),
    new THREE.MeshStandardMaterial({ color: 0x2f3c39, bumpMap: zishaBumpTex, bumpScale: 0.005, roughness: 0.44, metalness: 0.08, envMapIntensity: 0.88 })
  );
  coaster.position.copy(COASTER_POS); coaster.castShadow = true; coaster.receiveShadow = true; scene.add(coaster);
  createContactShadow(0.66, 0.62, CUP_X, TRAY_TOP_Y + 0.002, CUP_Z, 0.56);

  const causticUniforms = {
    uTime: sharedUniforms.uTime, uInkMode: sharedUniforms.uInkMode,
    uColor: { value: new THREE.Color(0xd5e27b) }, uIntensity: { value: 0.68 }, uTurbulence: { value: 0.15 },
  };
  const causticMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: causticUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uInkMode; uniform vec3 uColor; uniform float uIntensity; uniform float uTurbulence;
      varying vec2 vUv;
      vec2 hash2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      float voronoi(vec2 x, float t){
        vec2 n=floor(x), f=fract(x); float md=8.0;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
          vec2 g=vec2(float(i),float(j)); vec2 o=0.5+0.45*sin(t+6.2831*hash2(n+g));
          vec2 r=g+o-f; md=min(md,dot(r,r));
        }
        return sqrt(max(md,0.0));
      }
      void main(){
        vec2 p=(vUv-0.5)*2.0; float mask=smoothstep(1.0,0.18,length(vec2(p.x*0.85,p.y*1.15)));
        float spd=1.1+uTurbulence*4.0;
        float v1=voronoi(vUv*5.2+vec2(uTime*0.12,-uTime*0.08), uTime*spd);
        float v2=voronoi(vUv*7.8-vec2(uTime*0.10,uTime*0.14), uTime*spd*1.2);
        float ridge=pow(clamp(1.0-abs(v1-v2)*2.4,0.0,1.0),3.0);
        float glow=(0.24+ridge*0.88)*mask*uIntensity*mix(1.0,0.40,uInkMode);
        gl_FragColor=vec4(uColor*glow, clamp(glow,0.0,0.82));
      }
    `
  });
  const causticMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.25), causticMat);
  causticMesh.rotation.x = -Math.PI / 2; causticMesh.rotation.z = -0.35;
  causticMesh.position.set(CUP_X + 0.64, TRAY_TOP_Y + 0.005, CUP_Z + 0.42); causticMesh.renderOrder = 3; scene.add(causticMesh);

  const CUP_REST_POS = new THREE.Vector3(CUP_X, TRAY_TOP_Y + 0.044, CUP_Z);
  const cupGroup = new THREE.Group(); cupGroup.position.copy(CUP_REST_POS); scene.add(cupGroup);
  const CUP_HEIGHT = 1.38, CUP_INNER_BOTTOM = 0.13, CUP_R_BOT = 0.40, CUP_R_TOP = 0.50;
  function cupRadiusAtY(y) {
    const t = THREE.MathUtils.clamp((y - CUP_INNER_BOTTOM) / (CUP_HEIGHT - CUP_INNER_BOTTOM), 0, 1);
    return THREE.MathUtils.lerp(CUP_R_BOT, CUP_R_TOP, Math.pow(t, 0.92));
  }
  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(CUP_R_BOT - 0.012, CUP_R_BOT - 0.036, 0.115, 72),
    new THREE.MeshStandardMaterial({ color: 0xdcf0ea, roughness: 0.06, metalness: 0.04, transparent: true, opacity: 0.28, depthWrite: false, envMapIntensity: 1.85 })
  );
  baseDisc.position.y = 0.062; baseDisc.renderOrder = 3; cupGroup.add(baseDisc);

  // Physical borosilicate thick base rings (unambiguous bottom perspective)
  const glassRingMat = new THREE.MeshStandardMaterial({
    color: 0xeef8f5, roughness: 0.05, metalness: 0.08, transparent: true, opacity: 0.44, depthWrite: false, envMapIntensity: 2.2
  });
  const baseBottomRing = new THREE.Mesh(new THREE.TorusGeometry(CUP_R_BOT - 0.028, 0.014, 14, 72), glassRingMat);
  baseBottomRing.rotation.x = Math.PI / 2; baseBottomRing.position.y = 0.016; baseBottomRing.renderOrder = 4; cupGroup.add(baseBottomRing);
  const baseInnerRing = new THREE.Mesh(new THREE.TorusGeometry(CUP_R_BOT - 0.016, 0.008, 12, 72), glassRingMat);
  baseInnerRing.rotation.x = Math.PI / 2; baseInnerRing.position.y = 0.122; baseInnerRing.renderOrder = 4; cupGroup.add(baseInnerRing);

  const outerPts = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, y = t * CUP_HEIGHT;
    let r = THREE.MathUtils.lerp(CUP_R_BOT - 0.025, CUP_R_TOP, Math.pow(t, 0.92));
    if (t > 0.96) r += (t - 0.96) * 0.14;
    outerPts.push(new THREE.Vector2(r, y));
  }
  const glassOuterGeo = new THREE.LatheGeometry(outerPts, 96);
  const glassShaderUniforms = { uInkMode: sharedUniforms.uInkMode, uWarmFog: { value: 0.0 } };
  const glassFrontMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: glassShaderUniforms,
    vertexShader: `varying vec3 vNormalW; varying vec3 vPosW; varying float vY; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vPosW=wp.xyz; vNormalW=normalize(mat3(modelMatrix)*normal); vY=position.y; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `
      uniform float uInkMode; uniform float uWarmFog; varying vec3 vNormalW; varying vec3 vPosW; varying float vY;
      void main(){
        vec3 N=normalize(vNormalW+vec3(1e-6)), V=normalize(cameraPosition-vPosW+vec3(1e-6));
        float ndv=clamp(dot(N,V),0.0,1.0), fresnel=pow(max(1.0-ndv,0.0001),4.0);
        float spec1=pow(max(dot(N,normalize(normalize(vec3(-0.68,0.45,0.58))+V)),0.0001),128.0);
        float spec2=pow(max(dot(N,normalize(normalize(vec3(0.75,0.32,-0.35))+V)),0.0001),56.0)*0.42;
        float rimEdge=smoothstep(1.345,1.38,vY)*0.36;
        float baseEdge=(1.0-smoothstep(0.0,0.12,vY))*0.28;
        vec3 col=vec3(0.88,0.96,0.93)*(fresnel*0.78+baseEdge*0.48)+vec3(1.0,0.99,0.95)*(spec1*1.35+rimEdge*0.85)+vec3(0.80,0.94,0.92)*spec2;
        float mist=uWarmFog*smoothstep(0.76,1.30,vY)*(1.0-smoothstep(1.30,1.38,vY))*0.13;
        col+=vec3(0.95,0.95,0.92)*mist;
        float inkEdge=smoothstep(0.42,0.85,fresnel)*uInkMode;
        col=mix(col,vec3(0.24,0.20,0.16),inkEdge*0.72);
        gl_FragColor=vec4(col, clamp(0.016+fresnel*0.58+spec1*0.85+rimEdge*0.42+baseEdge*0.26+mist+inkEdge*0.35,0.0,0.88));
      }
    `
  });
  const glassBackMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: glassShaderUniforms,
    vertexShader: glassFrontMat.vertexShader,
    fragmentShader: `
      uniform float uInkMode; varying vec3 vNormalW; varying vec3 vPosW; varying float vY;
      void main(){
        vec3 N=-normalize(vNormalW+vec3(1e-6)), V=normalize(cameraPosition-vPosW+vec3(1e-6));
        float fresnel=pow(max(1.0-clamp(dot(N,V),0.0,1.0),0.0001),3.8);
        float rimEdge=smoothstep(1.35,1.38,vY)*0.22;
        vec3 col=mix(vec3(0.76,0.88,0.85),vec3(0.32,0.28,0.24),uInkMode*0.45);
        gl_FragColor=vec4(col, clamp(0.012+fresnel*0.22+rimEdge*0.22,0.0,0.32));
      }
    `
  });
  const glassBackMesh = new THREE.Mesh(glassOuterGeo, glassBackMat); glassBackMesh.renderOrder = 2; cupGroup.add(glassBackMesh);
  const glassFrontMesh = new THREE.Mesh(glassOuterGeo, glassFrontMat); glassFrontMesh.renderOrder = 10; cupGroup.add(glassFrontMesh);

  // Crisp physical 3D glass lip torus so near/far perspective at cup mouth is 100% accurate
  const glassRimTorus = new THREE.Mesh(
    new THREE.TorusGeometry(CUP_R_TOP + 0.004, 0.012, 16, 96),
    new THREE.MeshStandardMaterial({ color: 0xf4faf7, roughness: 0.04, metalness: 0.06, transparent: true, opacity: 0.56, depthWrite: false, envMapIntensity: 2.3 })
  );
  glassRimTorus.rotation.x = Math.PI / 2; glassRimTorus.position.y = CUP_HEIGHT; glassRimTorus.renderOrder = 11;
  cupGroup.add(glassRimTorus);

  const MAX_LIQUID_H = 1.09;
  const liqGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 22, false); liqGeo.translate(0, 0.5, 0);
  const leafSourceArray = Array.from({ length: 10 }, () => new THREE.Vector4(0, 0.1, 0, 0));
  const liquidUniforms = {
    uTime: sharedUniforms.uTime, uInkMode: sharedUniforms.uInkMode,
    uFillHeight: { value: 1.0 }, uDensity: { value: 0.45 },
    uShallowRGB: { value: new THREE.Color(...TEAS.longjing.shallowRGB) },
    uDeepRGB: { value: new THREE.Color(...TEAS.longjing.deepRGB) },
    uAbsorbRGB: { value: new THREE.Vector3(...TEAS.longjing.absorbRGB) },
    uRippleAmp: { value: 0.0 }, uImpactXZ: { value: new THREE.Vector2(0, 0) },
    uTiltZ: { value: 0.0 }, uSwirlPhase: { value: 0.0 }, uFoam: { value: 0.0 }, uLeafSources: { value: leafSourceArray },
  };
  const liquidMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.FrontSide, uniforms: liquidUniforms,
    vertexShader: `
      uniform float uTime; uniform float uFillHeight; uniform float uRippleAmp; uniform vec2 uImpactXZ; uniform float uTiltZ; uniform float uSwirlPhase;
      varying vec3 vLocalPos; varying vec3 vNormalW; varying vec3 vPosW; varying float vIsTop;
      float innerRadiusAt(float y){ return mix(0.37, 0.472, pow(max(clamp(y/1.25,0.0,1.0),0.0001),0.92)); }
      void main(){
        vec3 p=position; vIsTop=smoothstep(0.96,1.0,p.y); float y=p.y*uFillHeight; float rad=innerRadiusAt(y);
        p.x*=rad; p.z*=rad; p.y=y;
        if(vIsTop>0.01){
          float distImp=length(p.xz-uImpactXZ);
          float ripple=sin(distImp*28.0-uTime*11.0)*exp(-distImp*2.2)*uRippleAmp;
          float swirlWave=sin(atan(p.z,p.x)*2.0+uSwirlPhase)*length(p.xz)*uRippleAmp*0.6;
          float tiltComp=clamp(p.x*sin(uTiltZ)*0.55,-0.14,0.18);
          p.y=clamp(p.y+(ripple+swirlWave+tiltComp)*vIsTop,0.03,1.18);
        }
        vLocalPos=p; vec4 wp=modelMatrix*vec4(p,1.0); vPosW=wp.xyz; vNormalW=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform float uInkMode; uniform float uFillHeight; uniform float uDensity;
      uniform vec3 uShallowRGB; uniform vec3 uDeepRGB; uniform vec3 uAbsorbRGB; uniform float uFoam; uniform vec4 uLeafSources[10];
      varying vec3 vLocalPos; varying vec3 vNormalW; varying vec3 vPosW; varying float vIsTop;
      void main(){
        vec3 N=normalize(vNormalW+vec3(1e-6)), V=normalize(cameraPosition-vPosW+vec3(1e-6));
        float ndv=clamp(dot(N,V),0.0,1.0);
        float bloom=0.0;
        for(int i=0;i<10;i++){ vec4 src=uLeafSources[i]; if(src.w>0.001){ vec3 d=vLocalPos-src.xyz; d.y*=0.72; bloom+=src.w*exp(-dot(d,d)*6.2); } }
        float heightGrad=1.0-smoothstep(0.0,max(uFillHeight,0.1),vLocalPos.y);
        float localConc=clamp(uDensity*(0.68+0.42*heightGrad)+bloom*0.42,0.0,1.25);
        float pathLen=mix(0.35,1.25,ndv);
        vec3 trans=exp(-uAbsorbRGB*localConc*pathLen*1.15);
        vec3 bodyCol=mix(uShallowRGB,uDeepRGB,clamp(localConc,0.0,1.0));
        vec3 col=mix(bodyCol, bodyCol*trans*1.35+uShallowRGB*0.18, 0.65);
        float sss=pow(max(dot(-V,normalize(vec3(-0.62,0.70,0.35)))*0.5+0.5,0.0001),2.4)*(1.0-localConc*0.35);
        col+=uShallowRGB*sss*0.28;
        float fres=pow(max(1.0-ndv,0.0001),3.0);
        if(vIsTop>0.5){
          float edgeR=smoothstep(0.28,0.45,length(vLocalPos.xz));
          col+=vec3(0.98,0.96,0.88)*(fres*0.38+edgeR*0.14);
          float foamRing=edgeR*uFoam*(0.55+0.45*sin(vLocalPos.x*34.0+uTime*2.0)*cos(vLocalPos.z*34.0));
          col=mix(col,vec3(0.96,0.94,0.87),clamp(foamRing,0.0,0.65));
        } else { col+=uShallowRGB*fres*0.22; }
        if(uInkMode>0.01){ float bands=floor(localConc*5.0+0.5)/5.0; col=mix(col,mix(uShallowRGB*1.05,uDeepRGB*0.95,bands),uInkMode*0.38); }
        gl_FragColor=vec4(col, clamp(0.18+localConc*0.72+fres*0.18,0.16,0.93));
      }
    `
  });
  const liquidMesh = new THREE.Mesh(liqGeo, liquidMat);
  liquidMesh.position.y = CUP_INNER_BOTTOM; liquidMesh.renderOrder = 6; cupGroup.add(liquidMesh);

  // --- 5.4 34 Curved 3D Tea Leaves ---
  function createCurvedLeafGeometry() {
    const geo = new THREE.PlaneGeometry(0.092, 0.21, 3, 7);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), t = (y + 0.105) / 0.21;
      const widthScale = Math.sin(t * Math.PI);
      const archZ = Math.sin(t * Math.PI) * 0.024 - Math.abs(x) * 0.18;
      const twist = (t - 0.5) * 0.32;
      pos.setXYZ(i, x * widthScale * Math.cos(twist), y, archZ + x * widthScale * Math.sin(twist));
    }
    geo.computeVertexNormals(); return geo;
  }
  const leafGeo = createCurvedLeafGeometry();
  const leafTexCache = { longjing: createLeafTexture('longjing'), keemun: createLeafTexture('keemun'), jasmine: createLeafTexture('jasmine') };
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexCache.longjing, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.52 });
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xf7f1dc, roughness: 0.42, side: THREE.DoubleSide });
  const leaves = [];
  const leafGroup = new THREE.Group(); leafGroup.position.y = CUP_INNER_BOTTOM; cupGroup.add(leafGroup);
  for (let i = 0; i < 34; i++) {
    const isPetal = i >= 29;
    const mesh = new THREE.Mesh(leafGeo, isPetal ? petalMat : leafMat);
    mesh.visible = false; mesh.renderOrder = 4; leafGroup.add(mesh);
    leaves.push({
      mesh, isPetal, active: false, falling: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      rot: new THREE.Euler(Math.random()*6, Math.random()*6, Math.random()*6),
      spin: new THREE.Vector3((Math.random()-0.5)*2, (Math.random()-0.5)*2, (Math.random()-0.5)*2),
      hydration: 0, buoyancyBias: Math.random(), standUp: Math.random() > 0.35, baseScale: 0.68 + Math.random()*0.42,
    });
  }
  function syncLeafAppearance(teaId) { leafMat.map = leafTexCache[teaId]; leafMat.needsUpdate = true; }
  function spawnLeafDrop(worldStartPos, teaId) {
    const slot = leaves.find(l => !l.active && (!l.isPetal || teaId === 'jasmine'));
    if (!slot) return;
    slot.active = true; slot.falling = true; slot.hydration = 0.0;
    slot.pos.copy(leafGroup.worldToLocal(worldStartPos.clone()));
    slot.vel.set((Math.random()-0.5)*0.3, -0.4-Math.random()*0.4, (Math.random()-0.5)*0.3);
    slot.mesh.visible = true; slot.mesh.position.copy(slot.pos);
  }
  function prefillDemoLeaves(teaId) {
    leaves.forEach(l => { l.active = false; l.mesh.visible = false; });
    for (let i = 0; i < 26; i++) {
      const l = leaves[i]; if (l.isPetal && teaId !== 'jasmine') continue;
      l.active = true; l.falling = false; l.hydration = 0.58 + Math.random()*0.35;
      const ang = Math.random()*Math.PI*2, rad = Math.sqrt(Math.random())*0.27;
      l.pos.set(Math.cos(ang)*rad, l.standUp ? 0.06+Math.random()*0.22 : 0.05+Math.random()*0.55, Math.sin(ang)*rad);
      l.vel.set(0,0,0); l.rot.set(l.standUp?(Math.random()-0.5)*0.45:Math.random()*2, Math.random()*6.28, (Math.random()-0.5)*0.45);
      l.mesh.visible = true;
    }
  }

  // --- 5.5 Inside Water Tray: Ding-Ware Porcelain Cup with Subtle Crackle Glaze ---
  const TASTING_SAUCER_POS = new THREE.Vector3(0.68, TRAY_TOP_Y, 0.14);
  const tastingSaucer = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.45, 0.038, 48), woodWarmMat);
  tastingSaucer.position.set(TASTING_SAUCER_POS.x, TRAY_TOP_Y + 0.019, TASTING_SAUCER_POS.z);
  tastingSaucer.castShadow = true; tastingSaucer.receiveShadow = true; scene.add(tastingSaucer);
  createContactShadow(0.54, 0.50, TASTING_SAUCER_POS.x, TRAY_TOP_Y + 0.002, TASTING_SAUCER_POS.z, 0.52);

  const TASTING_POS = new THREE.Vector3(0.68, TRAY_TOP_Y + 0.038, 0.14);
  const tastingGroup = new THREE.Group(); tastingGroup.position.copy(TASTING_POS); scene.add(tastingGroup);
  const tastingPts = [
    new THREE.Vector2(0.0,0.0), new THREE.Vector2(0.20,0.0), new THREE.Vector2(0.22,0.062),
    new THREE.Vector2(0.36,0.192), new THREE.Vector2(0.43,0.452), new THREE.Vector2(0.45,0.542),
    new THREE.Vector2(0.42,0.542), new THREE.Vector2(0.385,0.422), new THREE.Vector2(0.30,0.192),
    new THREE.Vector2(0.17,0.082), new THREE.Vector2(0.0,0.082),
  ];
  const tastingMesh = new THREE.Mesh(
    new THREE.LatheGeometry(tastingPts, 72),
    new THREE.MeshStandardMaterial({ color: 0xf7f2e8, bumpMap: crackleBumpTex, bumpScale: 0.0025, roughness: 0.17, metalness: 0.02, envMapIntensity: 1.18 })
  );
  tastingMesh.castShadow = true; tastingMesh.receiveShadow = true; tastingGroup.add(tastingMesh);
  const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.434, 0.009, 12, 64), brassMat);
  goldRim.rotation.x = Math.PI / 2; goldRim.position.y = 0.542; tastingGroup.add(goldRim);
  const tastingLiqMat = new THREE.MeshStandardMaterial({ color: 0xd5e27b, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.88, envMapIntensity: 1.4 });
  const tastingLiqMesh = new THREE.Mesh(new THREE.CircleGeometry(0.395, 48), tastingLiqMat);
  tastingLiqMesh.rotation.x = -Math.PI / 2; tastingLiqMesh.position.y = 0.102; tastingLiqMesh.visible = false; tastingGroup.add(tastingLiqMesh);
  const TASTING_LIP_LOCAL = new THREE.Vector3(0.44, 0.542, 0);

  // --- 5.6 HIGH-CRAFT SCULPTED ZISHA TEA PETS (V3 MAJOR ART UPGRADE!) ---
  const teaPets = [];
  const eyeDarkMat = new THREE.MeshStandardMaterial({ color: 0x16110e, roughness: 0.08, metalness: 0.15, envMapIntensity: 1.4 });
  const eyeHighlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const turtleShellMaps = createTurtleShellMaps();

  // 5.6A Sculpted Q-Version Zisha Fortune Pig (紫砂小福猪：红绳铜铃、软糯下垂耳、笑嘴、紫砂泥颗粒)
  function createCraftedPigTeaPet(pos) {
    const g = new THREE.Group();
    g.position.copy(pos); g.rotation.y = 0.48;
    scene.add(g);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xb97b62, bumpMap: zishaBumpTex, bumpScale: 0.011,
      roughness: 0.68, metalness: 0.04, envMapIntensity: 0.72
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: 0xd68576, bumpMap: zishaBumpTex, bumpScale: 0.007, roughness: 0.56
    });

    // Plump seated pear-shaped chibi body (smoothly sculpted belly + rounded rump)
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 36, 28), bodyMat);
    torso.scale.set(1.22, 0.86, 1.02);
    torso.position.set(-0.04, 0.21, 0); torso.castShadow = true; torso.receiveShadow = true;
    g.add(torso);

    // Chubby round head slightly tilted up (curious cute expression)
    const headGroup = new THREE.Group();
    headGroup.position.set(0.14, 0.27, 0);
    headGroup.rotation.z = 0.12;
    g.add(headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 36, 28), bodyMat);
    head.scale.set(1.04, 0.96, 1.08); head.castShadow = true; head.receiveShadow = true;
    headGroup.add(head);

    // Soft oval pig snout with sculpted nostrils
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.068, 24, 18), cheekMat);
    snout.scale.set(0.70, 0.80, 1.18); snout.position.set(0.155, -0.025, 0); snout.castShadow = true;
    headGroup.add(snout);
    for (const nz of [-0.026, 0.026]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), eyeDarkMat);
      nostril.scale.set(0.6, 1.25, 0.8); nostril.position.set(0.198, -0.020, nz);
      headGroup.add(nostril);
    }

    // Gentle curved smiling mouth arc under snout
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.145, -0.078, -0.042),
      new THREE.Vector3(0.162, -0.095, 0.0),
      new THREE.Vector3(0.145, -0.078, 0.042),
    ]);
    const smile = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 12, 0.006, 8, false), eyeDarkMat);
    headGroup.add(smile);

    // Glossy chibi eyes with dual catchlight sparkles & rosy cheeks
    for (const sz of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 16), eyeDarkMat);
      eye.position.set(0.128, 0.042, sz * 0.088); headGroup.add(eye);
      const sp1 = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), eyeHighlightMat);
      sp1.position.set(0.150, 0.053, sz * 0.082); headGroup.add(sp1);
      const sp2 = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), eyeHighlightMat);
      sp2.position.set(0.148, 0.035, sz * 0.098); headGroup.add(sp2);

      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), cheekMat);
      blush.scale.set(0.45, 0.68, 1.15); blush.position.set(0.122, -0.028, sz * 0.128);
      headGroup.add(blush);
    }

    // Soft rounded folded chibi pig ears (floppy ear pads instead of sharp cones!)
    const earRefs = [];
    for (const sz of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(0.01, 0.125, sz * 0.11);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), bodyMat);
      ear.scale.set(0.85, 0.36, 1.18);
      ear.position.set(0.025, 0.01, sz * 0.03);
      ear.rotation.set(sz * 0.58, sz * -0.25, -0.42);
      ear.castShadow = true;
      earPivot.add(ear);
      headGroup.add(earPivot);
      earRefs.push(earPivot);
    }

    // Lucky red silk neck cord + tiny brass bell hanging at chest!
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.012, 10, 32), redCordMat);
    collar.rotation.set(Math.PI / 2, 0.35, 0);
    collar.position.set(0.08, 0.20, 0);
    g.add(collar);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 16), brassMat);
    bell.position.set(0.22, 0.135, 0); bell.castShadow = true;
    g.add(bell);
    const bellRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 8, 20), brassMat);
    bellRing.position.set(0.22, 0.135, 0);
    g.add(bellRing);

    // Four cute rounded chubby paws
    for (const [fx, fz] of [[0.10, 0.115], [0.10, -0.115], [-0.15, 0.125], [-0.15, -0.125]]) {
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 14), bodyMat);
      paw.scale.set(1.08, 0.82, 0.92); paw.position.set(fx, 0.044, fz); paw.castShadow = true;
      g.add(paw);
    }

    // Cute curly spiral tail
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28, 0.21, 0), new THREE.Vector3(-0.33, 0.25, 0.03),
      new THREE.Vector3(-0.31, 0.29, -0.02), new THREE.Vector3(-0.27, 0.27, 0.02),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.013, 8, false), bodyMat);
    g.add(tail);

    createContactShadow(0.34, 0.28, pos.x, TRAY_TOP_Y + 0.002, pos.z, 0.56);

    return {
      id: 'pig', name: '红绳铃铛小福猪', group: g, headGroup, earRefs,
      basePos: pos.clone(), baseRotY: 0.48,
      hitMeshes: [torso, head, snout],
      colorMat: bodyMat, accentMat: cheekMat,
      coolColor: new THREE.Color(0xb97b62),
      hotColor: new THREE.Color(0xf27d5e),   // radiant warm coral-peach
      coolAccent: new THREE.Color(0xd68576),
      hotAccent: new THREE.Color(0xffbe8a),
      heat: 0.0, wetness: 0.0, happyPhase: 0.0,
    };
  }

  // 5.6B Sculpted Q-Version Jade Xuanwu Turtle (翠玉玄武小萌龟：真实龟甲六角浮雕、背驮黄铜古钱、双高光萌眼)
  function createCraftedTurtleTeaPet(pos) {
    const g = new THREE.Group();
    g.position.copy(pos); g.rotation.y = -2.42;
    scene.add(g);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x76543e, map: turtleShellMaps.map, bumpMap: turtleShellMaps.bumpMap, bumpScale: 0.022,
      roughness: 0.58, metalness: 0.06, envMapIntensity: 0.85
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x94765a, bumpMap: zishaBumpTex, bumpScale: 0.008, roughness: 0.56, metalness: 0.04
    });

    // Domed sculpted carapace with textured hex scutes
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.245, 42, 26, 0, Math.PI * 2, 0, Math.PI * 0.54), shellMat);
    shell.scale.set(1.14, 0.92, 0.96); shell.position.y = 0.072; shell.castShadow = true; shell.receiveShadow = true;
    g.add(shell);

    // Flared carved shell skirt rim + underside plastron
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.032, 14, 42), shellMat);
    rim.rotation.x = Math.PI / 2; rim.scale.set(1.14, 0.96, 1.0); rim.position.y = 0.076; rim.castShadow = true;
    g.add(rim);

    // Miniature ancient brass coin (开元通宝) resting proudly on the turtle's back!
    const coinGroup = new THREE.Group();
    coinGroup.position.set(-0.02, 0.298, 0);
    coinGroup.rotation.z = 0.08;
    const coinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.020, 32), brassMat);
    coinBody.castShadow = true; coinGroup.add(coinBody);
    const coinRim = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.010, 8, 32), brassMat);
    coinRim.rotation.x = Math.PI / 2; coinRim.position.y = 0.010; coinGroup.add(coinRim);
    const coinHole = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.024, 0.034), new THREE.MeshStandardMaterial({ color: 0x3b2c1d, roughness: 0.8 }));
    coinGroup.add(coinHole);
    g.add(coinGroup);

    // Cute round chibi turtle neck & smiling head
    const headGroup = new THREE.Group();
    headGroup.position.set(0.28, 0.175, 0);
    g.add(headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.12, 20), skinMat);
    neck.rotation.z = -1.05; neck.position.set(-0.07, -0.04, 0); headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 28, 22), skinMat);
    head.scale.set(1.08, 0.94, 0.96); head.castShadow = true; headGroup.add(head);

    for (const sz of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 14), eyeDarkMat);
      eye.position.set(0.082, 0.030, sz * 0.064); headGroup.add(eye);
      const sp1 = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), eyeHighlightMat);
      sp1.position.set(0.102, 0.040, sz * 0.059); headGroup.add(sp1);
      const sp2 = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), eyeHighlightMat);
      sp2.position.set(0.099, 0.024, sz * 0.072); headGroup.add(sp2);
    }
    const tSmileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.095, -0.025, -0.036), new THREE.Vector3(0.118, -0.038, 0), new THREE.Vector3(0.095, -0.025, 0.036)
    ]);
    headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tSmileCurve, 10, 0.005, 8, false), eyeDarkMat));

    // Four plump flipper feet + stubby tail
    for (const [fx, fz] of [[0.145, 0.195], [0.145, -0.195], [-0.155, 0.185], [-0.155, -0.185]]) {
      const leg = new THREE.Mesh(new THREE.SphereGeometry(0.064, 18, 14), skinMat);
      leg.scale.set(1.24, 0.72, 0.96); leg.position.set(fx, 0.046, fz); leg.castShadow = true; g.add(leg);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.095, 14), skinMat);
    tail.rotation.z = Math.PI / 2; tail.position.set(-0.30, 0.075, 0); g.add(tail);

    createContactShadow(0.35, 0.29, pos.x, TRAY_TOP_Y + 0.002, pos.z, 0.56);

    return {
      id: 'turtle', name: '驮钱翠玉小萌龟', group: g, headGroup, earRefs: [],
      basePos: pos.clone(), baseRotY: -2.42,
      hitMeshes: [shell, head, coinBody],
      colorMat: shellMat, accentMat: skinMat,
      coolColor: new THREE.Color(0x76543e),
      hotColor: new THREE.Color(0x4cb892),  // transforms into luminous jade celadon!
      coolAccent: new THREE.Color(0x94765a),
      hotAccent: new THREE.Color(0xdcb972),
      heat: 0.0, wetness: 0.0, happyPhase: 0.0,
    };
  }

  const pigPet = createCraftedPigTeaPet(new THREE.Vector3(-1.32, TRAY_TOP_Y, 0.76));
  const turtlePet = createCraftedTurtleTeaPet(new THREE.Vector3(1.18, TRAY_TOP_Y, 0.78));
  teaPets.push(pigPet, turtlePet);

  // --- 5.7 Dynamic Water Splash Droplets when Pouring on Tea Pets ---
  const splashDroplets = [];
  const dropGeo = new THREE.SphereGeometry(0.013, 8, 8);
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xf4faf8, roughness: 0.06, transparent: true, opacity: 0.78, envMapIntensity: 1.8 });
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat); m.visible = false; scene.add(m);
    splashDroplets.push({ mesh: m, active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 });
  }
  function emitSplash(origin) {
    const slot = splashDroplets.find(d => !d.active);
    if (!slot) return;
    slot.active = true; slot.life = 0.45 + Math.random() * 0.25;
    slot.pos.copy(origin);
    const ang = Math.random() * Math.PI * 2, spd = 0.35 + Math.random() * 0.55;
    slot.vel.set(Math.cos(ang) * spd, 0.8 + Math.random() * 0.7, Math.sin(ang) * spd);
    slot.mesh.position.copy(slot.pos); slot.mesh.visible = true;
  }

  // --- 5.8 Right-Rear: Walnut Stand + 3 Separated-Lid Crackle-Glaze Calligraphy Caddies ---
  const STAND_POS = new THREE.Vector3(2.44, MAT_TOP_Y, -0.58);
  const caddyStand = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.09, 0.70), darkWoodMat);
  caddyStand.position.set(STAND_POS.x, STAND_POS.y + 0.045, STAND_POS.z);
  caddyStand.castShadow = true; caddyStand.receiveShadow = true; scene.add(caddyStand);
  createContactShadow(1.10, 0.42, STAND_POS.x, MAT_TOP_Y + 0.002, STAND_POS.z, 0.55);

  const caddyBodyPts = [
    new THREE.Vector2(0.0,0.0), new THREE.Vector2(0.18,0.0), new THREE.Vector2(0.24,0.09),
    new THREE.Vector2(0.25,0.44), new THREE.Vector2(0.23,0.54), new THREE.Vector2(0.15,0.59),
    new THREE.Vector2(0.15,0.63), new THREE.Vector2(0.125,0.63), new THREE.Vector2(0.125,0.56), new THREE.Vector2(0.0,0.55),
  ];
  const caddyBodyGeo = new THREE.LatheGeometry(caddyBodyPts, 52);
  const caddyLidPts = [
    new THREE.Vector2(0.0,-0.04), new THREE.Vector2(0.12,-0.04), new THREE.Vector2(0.12,0.0),
    new THREE.Vector2(0.175,0.005), new THREE.Vector2(0.175,0.055), new THREE.Vector2(0.145,0.082), new THREE.Vector2(0.0,0.088),
  ];
  const caddyLidGeo = new THREE.LatheGeometry(caddyLidPts, 48);
  const labelArcGeo = new THREE.CylinderGeometry(0.254, 0.254, 0.30, 18, 1, true, -0.38, 0.76);

  const caddyConfigs = [
    { id: 'longjing', x: STAND_POS.x - 0.64, color: 0x76998a, name: '明前龙井' },
    { id: 'keemun',   x: STAND_POS.x,        color: 0x9c4132, name: '祁门红茶' },
    { id: 'jasmine',  x: STAND_POS.x + 0.64, color: 0xe6dfd0, name: '茉莉银针' },
  ];
  const caddyActors = {};
  const caddyHitMeshes = [];
  for (const cfg of caddyConfigs) {
    const cg = new THREE.Group(); cg.position.set(cfg.x, STAND_POS.y + 0.09, STAND_POS.z); scene.add(cg);
    const bodyMesh = new THREE.Mesh(
      caddyBodyGeo,
      new THREE.MeshStandardMaterial({ color: cfg.color, bumpMap: crackleBumpTex, bumpScale: 0.003, roughness: 0.22, metalness: 0.03, envMapIntensity: 1.08 })
    );
    bodyMesh.castShadow = true; bodyMesh.receiveShadow = true; bodyMesh.userData.teaId = cfg.id;
    cg.add(bodyMesh); caddyHitMeshes.push(bodyMesh);

    const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.009, 10, 36), brassMat);
    neckRing.rotation.x = Math.PI / 2; neckRing.position.y = 0.625; cg.add(neckRing);

    const labelMesh = new THREE.Mesh(labelArcGeo, new THREE.MeshStandardMaterial({ map: createCaddyLabelTexture(cfg.name), roughness: 0.75 }));
    labelMesh.position.y = 0.28; labelMesh.userData.teaId = cfg.id; cg.add(labelMesh); caddyHitMeshes.push(labelMesh);

    const lidG = new THREE.Group();
    const lidClosed = new THREE.Vector3(0, 0.634, 0), lidOpen = new THREE.Vector3(0.06, 0.04, 0.36);
    lidG.position.copy(lidClosed); cg.add(lidG);
    const lidMesh = new THREE.Mesh(caddyLidGeo, woodWarmMat);
    lidMesh.castShadow = true; lidMesh.userData.teaId = cfg.id; lidG.add(lidMesh); caddyHitMeshes.push(lidMesh);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), brassMat);
    bead.position.y = 0.108; lidG.add(bead);
    caddyActors[cfg.id] = { group: cg, lidGroup: lidG, lidClosed, lidOpen, open: false };
  }

  // --- 5.9 Bamboo Tea Scoop (竹茶荷/茶斗: bottom flush at local Y=0, aligned along X with pouring lip at -X) ---
  const SCOOP_REST_POS = new THREE.Vector3(2.34, MAT_TOP_Y + 0.002, 0.30);
  const scoopGroup = new THREE.Group();
  const scoopPts = [
    new THREE.Vector2(0.0, 0.00), new THREE.Vector2(0.115, 0.03), new THREE.Vector2(0.148, 0.12),
    new THREE.Vector2(0.145, 0.48), new THREE.Vector2(0.105, 0.64),
  ];
  const scoopGeo = new THREE.LatheGeometry(scoopPts, 36, -Math.PI * 0.42, Math.PI * 0.84);
  scoopGeo.rotateX(Math.PI / 2);
  scoopGeo.rotateY(-Math.PI / 2);
  scoopGeo.translate(0.320, 0.148, 0.0); // Exact local bbox: X[-0.32, +0.32], Y[0.00, 0.148], Z[-0.143, +0.143]
  const scoopMat = new THREE.MeshStandardMaterial({ color: 0xb98d58, roughness: 0.52, metalness: 0.03, side: THREE.DoubleSide });
  const scoopMesh = new THREE.Mesh(scoopGeo, scoopMat);
  scoopMesh.castShadow = true; scoopMesh.receiveShadow = true; scoopGroup.add(scoopMesh);

  // Subtle carved inner bamboo trough base + heel accent so scoop reads solid from every angle
  const scoopInnerGeo = new THREE.LatheGeometry(
    [new THREE.Vector2(0.0, 0.01), new THREE.Vector2(0.105, 0.038), new THREE.Vector2(0.136, 0.125), new THREE.Vector2(0.133, 0.47), new THREE.Vector2(0.095, 0.63)],
    32, -Math.PI * 0.41, Math.PI * 0.82
  );
  scoopInnerGeo.rotateX(Math.PI / 2);
  scoopInnerGeo.rotateY(-Math.PI / 2);
  scoopInnerGeo.translate(0.320, 0.151, 0.0);
  const scoopInnerMesh = new THREE.Mesh(scoopInnerGeo, new THREE.MeshStandardMaterial({ color: 0xd1ad79, roughness: 0.60, side: THREE.FrontSide }));
  scoopInnerMesh.receiveShadow = true; scoopGroup.add(scoopInnerMesh);

  const scoopDryLeavesMat = new THREE.MeshStandardMaterial({ color: TEAS.longjing.leafDryHex, roughness: 0.78, side: THREE.DoubleSide });
  for (let i = 0; i < 16; i++) {
    const sl = new THREE.Mesh(leafGeo, scoopDryLeavesMat);
    sl.scale.set(0.40, 0.46, 0.44);
    const lx = -0.14 + Math.random() * 0.30;
    const lz = (Math.random() - 0.5) * 0.14;
    const floorY = 0.024 + (lz * lz) / 0.28 + Math.random() * 0.020;
    sl.position.set(lx, floorY, lz);
    sl.rotation.set(Math.PI * 0.48 + (Math.random() - 0.5) * 0.35, Math.random() * 6.28, (Math.random() - 0.5) * 0.45);
    scoopGroup.add(sl);
  }
  scoopGroup.position.copy(SCOOP_REST_POS); scoopGroup.rotation.set(0, -0.28, 0); scene.add(scoopGroup);
  const scoopShadow = createContactShadow(0.36, 0.18, SCOOP_REST_POS.x, MAT_TOP_Y + 0.002, SCOOP_REST_POS.z, 0.42);

  // Bamboo Tool Holder
  const toolHolderGroup = new THREE.Group(); toolHolderGroup.position.set(3.26, MAT_TOP_Y, -0.02); scene.add(toolHolderGroup);
  const holderCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.62, 32), new THREE.MeshStandardMaterial({ color: 0x9b7949, roughness: 0.54 }));
  holderCylinder.position.y = 0.31; holderCylinder.castShadow = true; holderCylinder.receiveShadow = true; toolHolderGroup.add(holderCylinder);
  const holderRim = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.012, 10, 32), darkWoodMat);
  holderRim.rotation.x = Math.PI / 2; holderRim.position.y = 0.62; toolHolderGroup.add(holderRim);
  for (const [ox, oz, rz] of [[-0.04, 0.02, 0.12], [0.03, -0.03, -0.10], [0.01, 0.04, -0.04]]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.52, 10), woodWarmMat);
    stick.position.set(ox, 0.68, oz); stick.rotation.z = rz; stick.castShadow = true; toolHolderGroup.add(stick);
  }
  createContactShadow(0.22, 0.22, 3.26, MAT_TOP_Y + 0.002, -0.02, 0.48);

  // NEW V3: Ru-Celadon Incense Dish with Smoldering Agarwood Stick (汝瓷小香插 + 沉香线香)
  const INCENSE_POS = new THREE.Vector3(3.15, MAT_TOP_Y, 0.78);
  const incenseGroup = new THREE.Group(); incenseGroup.position.copy(INCENSE_POS); scene.add(incenseGroup);
  const celadonGlazeMat = new THREE.MeshStandardMaterial({
    color: 0x8fb0a5, bumpMap: crackleBumpTex, bumpScale: 0.003, roughness: 0.22, metalness: 0.03, envMapIntensity: 1.15
  });
  const dishPts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.12, 0.0), new THREE.Vector2(0.23, 0.04),
    new THREE.Vector2(0.25, 0.085), new THREE.Vector2(0.23, 0.09), new THREE.Vector2(0.11, 0.03), new THREE.Vector2(0.0, 0.03)
  ];
  const incenseDish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 44), celadonGlazeMat);
  incenseDish.castShadow = true; incenseDish.receiveShadow = true; incenseGroup.add(incenseDish);
  const incenseHolder = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 14), brassMat);
  incenseHolder.scale.set(1.0, 0.72, 1.0); incenseHolder.position.y = 0.052; incenseGroup.add(incenseHolder);
  const incenseStick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0x725236, roughness: 0.85 }));
  incenseStick.position.set(-0.10, 0.30, 0); incenseStick.rotation.z = 0.34; incenseGroup.add(incenseStick);
  const incenseTipAnchor = new THREE.Object3D(); incenseTipAnchor.position.set(-0.205, 0.59, 0); incenseGroup.add(incenseTipAnchor);
  const incenseEmberMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, emissive: 0xff5a1e, emissiveIntensity: 0.0, roughness: 0.9 });
  const incenseEmber = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), incenseEmberMat);
  incenseEmber.position.copy(incenseTipAnchor.position); incenseGroup.add(incenseEmber);
  createContactShadow(0.26, 0.25, INCENSE_POS.x, MAT_TOP_Y + 0.002, INCENSE_POS.z, 0.48);

  // Folded Linen Tea Cloth
  const teaCloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.024, 0.44),
    new THREE.MeshStandardMaterial({ color: 0xc9beaa, bumpMap: linenMaps.bumpTex, bumpScale: 0.005, roughness: 0.92, envMapIntensity: 0.2 })
  );
  teaCloth.position.set(2.34, MAT_TOP_Y + 0.012, 1.04); teaCloth.rotation.y = -0.06; teaCloth.receiveShadow = true;
  scene.add(teaCloth);

  // --- 5.10 Dynamic Parabolic Pouring Stream ---
  const streamMat = new THREE.MeshStandardMaterial({ color: 0xf0f6f4, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.74, envMapIntensity: 1.8 });
  const STREAM_SEGS = 24, STREAM_RADIAL = 10;
  const streamGeo = new THREE.BufferGeometry();
  const _streamVertCount = (STREAM_SEGS + 1) * (STREAM_RADIAL + 1);
  const _streamPositions = new Float32Array(_streamVertCount * 3);
  const _streamNormals = new Float32Array(_streamVertCount * 3);
  const _streamIndices = [];
  for (let i = 0; i < STREAM_SEGS; i++) {
    for (let j = 0; j < STREAM_RADIAL; j++) {
      const a = i * (STREAM_RADIAL + 1) + j;
      const b = (i + 1) * (STREAM_RADIAL + 1) + j;
      const c = (i + 1) * (STREAM_RADIAL + 1) + (j + 1);
      const d = i * (STREAM_RADIAL + 1) + (j + 1);
      _streamIndices.push(a, b, d, b, c, d);
    }
  }
  streamGeo.setIndex(_streamIndices);
  const _streamPosAttr = new THREE.BufferAttribute(_streamPositions, 3);
  _streamPosAttr.setUsage(THREE.DynamicDrawUsage);
  const _streamNormAttr = new THREE.BufferAttribute(_streamNormals, 3);
  _streamNormAttr.setUsage(THREE.DynamicDrawUsage);
  streamGeo.setAttribute('position', _streamPosAttr);
  streamGeo.setAttribute('normal', _streamNormAttr);

  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.visible = false; streamMesh.frustumCulled = false; streamMesh.renderOrder = 9;
  scene.add(streamMesh);

  const _stSpine = Array.from({ length: STREAM_SEGS + 1 }, () => new THREE.Vector3());
  const _stCumLen = new Float32Array(40);
  const _stCos = new Float32Array(STREAM_RADIAL + 1);
  const _stSin = new Float32Array(STREAM_RADIAL + 1);
  for (let j = 0; j <= STREAM_RADIAL; j++) {
    const th = (j / STREAM_RADIAL) * Math.PI * 2;
    _stCos[j] = Math.cos(th); _stSin[j] = Math.sin(th);
  }
  const _stT = new THREE.Vector3(), _stN = new THREE.Vector3(), _stB = new THREE.Vector3();
  const _stRefUp = new THREE.Vector3(0, 1, 0), _stRefAlt = new THREE.Vector3(0, 0, 1);

  function updateStreamFromPoints(points, count, radius, colorHex, opacity) {
    if (!points || count < 2) { streamMesh.visible = false; return; }
    const nPts = Math.min(count, _stCumLen.length);
    _stCumLen[0] = 0;
    for (let i = 1; i < nPts; i++) {
      _stCumLen[i] = _stCumLen[i - 1] + points[i].distanceTo(points[i - 1]);
    }
    const totalLen = _stCumLen[nPts - 1];
    if (totalLen < 1e-4) { streamMesh.visible = false; return; }

    // Arc-length resample polyline into fixed spine array (zero allocations)
    let seg = 0;
    for (let i = 0; i <= STREAM_SEGS; i++) {
      const targetDist = (i / STREAM_SEGS) * totalLen;
      while (seg < nPts - 2 && _stCumLen[seg + 1] < targetDist) seg++;
      const segLen = Math.max(1e-6, _stCumLen[seg + 1] - _stCumLen[seg]);
      const alpha = THREE.MathUtils.clamp((targetDist - _stCumLen[seg]) / segLen, 0, 1);
      _stSpine[i].lerpVectors(points[seg], points[seg + 1], alpha);
    }

    // Write tube vertices & smooth normals in-place
    let vIdx = 0;
    for (let i = 0; i <= STREAM_SEGS; i++) {
      if (i === 0) _stT.subVectors(_stSpine[1], _stSpine[0]);
      else if (i === STREAM_SEGS) _stT.subVectors(_stSpine[STREAM_SEGS], _stSpine[STREAM_SEGS - 1]);
      else _stT.subVectors(_stSpine[i + 1], _stSpine[i - 1]);
      if (_stT.lengthSq() < 1e-8) _stT.set(0, -1, 0);
      else _stT.normalize();

      const ref = Math.abs(_stT.y) > 0.92 ? _stRefAlt : _stRefUp;
      _stN.crossVectors(ref, _stT).normalize();
      _stB.crossVectors(_stT, _stN).normalize();

      const sp = _stSpine[i];
      const r = radius * (1.0 - 0.14 * (i / STREAM_SEGS));
      for (let j = 0; j <= STREAM_RADIAL; j++) {
        const c = _stCos[j], s = _stSin[j];
        const nx = _stN.x * c + _stB.x * s;
        const ny = _stN.y * c + _stB.y * s;
        const nz = _stN.z * c + _stB.z * s;
        _streamNormals[vIdx] = nx;
        _streamNormals[vIdx + 1] = ny;
        _streamNormals[vIdx + 2] = nz;
        _streamPositions[vIdx] = sp.x + nx * r;
        _streamPositions[vIdx + 1] = sp.y + ny * r;
        _streamPositions[vIdx + 2] = sp.z + nz * r;
        vIdx += 3;
      }
    }
    _streamPosAttr.needsUpdate = true;
    _streamNormAttr.needsUpdate = true;
    streamMat.color.setHex(colorHex);
    streamMat.opacity = opacity;
    streamMesh.visible = true;
  }

  // --- 5.11 Soft Rising Steam + Wispy Blue-White Agarwood Incense Smoke ---
  function createSteamSpriteTex(rgb = '255,252,245') {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, `rgba(${rgb},0.42)`); g.addColorStop(0.5, `rgba(${rgb},0.14)`); g.addColorStop(1, `rgba(${rgb},0.0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const steamTex = createSteamSpriteTex('255,252,245');
  const incenseTex = createSteamSpriteTex('216,226,238');
  const steamPuffs = [];
  for (let i = 0; i < 52; i++) {
    const kind = i < 12 ? 'cup' : (i < 24 ? 'kettle' : (i < 32 ? 'lidRim' : (i < 37 ? 'pig' : (i < 42 ? 'turtle' : 'incense'))));
    const mat = new THREE.SpriteMaterial({ map: kind === 'incense' ? incenseTex : steamTex, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(mat); sp.renderOrder = 11; scene.add(sp);
    steamPuffs.push({
      sp, kind, age: Math.random() * 3.0,
      life: kind === 'incense' ? (3.4 + Math.random() * 1.2) : (2.0 + Math.random() * 1.4),
      driftX: (Math.random() - 0.5) * 0.14, driftZ: (Math.random() - 0.5) * 0.12
    });
  }


  /* ============================================================================
     5.12 V4 NEW CRAFTED 3D PROPS: CHARCOAL LUMPS, BAMBOO-BRASS IGNITER, VINTAGE DIAL THERMOMETER
     ============================================================================ */
  // Sculpted dark charcoal lumps resting inside the red-clay stove bed
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x201b19, emissive: 0xff4b12, emissiveIntensity: 0.0, roughness: 0.94, metalness: 0.05
  });
  const charcoalGeo = new THREE.DodecahedronGeometry(0.075, 0);
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + (i % 2) * 0.3;
    const r = i === 0 ? 0.03 : 0.11 + (i % 3) * 0.06;
    const lump = new THREE.Mesh(charcoalGeo, charcoalMat);
    lump.position.set(Math.cos(ang) * r, 0.425 + (i % 2) * 0.015, Math.sin(ang) * r);
    lump.scale.set(1.1 + (i % 3) * 0.18, 0.62, 0.92 + (i % 2) * 0.22);
    lump.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    stoveGroup.add(lump);
  }

  // Rising stove ember sparks when charcoal is burning
  const stoveSparks = [];
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffa43b, transparent: true, opacity: 0.0 });
  const sparkGeo = new THREE.SphereGeometry(0.011, 6, 6);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat.clone());
    m.visible = false;
    scene.add(m);
    stoveSparks.push({ mesh: m, age: Math.random() * 1.6, life: 0.8 + Math.random() * 0.9, vx: 0, vz: 0 });
  }

  // Kettle boiling bubble glints inside open kettle water surface
  const kettleBubbles = [];
  const kBubbleMat = new THREE.MeshBasicMaterial({ color: 0xe6f2ee, transparent: true, opacity: 0.0 });
  const kBubbleGeo = new THREE.RingGeometry(0.008, 0.018, 12);
  for (let i = 0; i < 10; i++) {
    const bm = new THREE.Mesh(kBubbleGeo, kBubbleMat.clone());
    bm.rotation.x = -Math.PI / 2;
    const ang = (i / 10) * Math.PI * 2 + i * 0.5;
    const rr = 0.04 + (i % 4) * 0.045;
    bm.position.set(Math.cos(ang) * rr, 0.236, Math.sin(ang) * rr);
    kettleGroup.add(bm);
    kettleBubbles.push({ mesh: bm, phase: Math.random() * 6.28, baseR: rr });
  }

  // Dynamic contact shadows for freely movable objects
  const kettleShadow = createContactShadow(0.56, 0.54, KETTLE_REST_POS.x, MAT_TOP_Y + 0.003, KETTLE_REST_POS.z, 0.0);
  const kettleLidShadow = createContactShadow(0.28, 0.28, STOVE_POS.x, MAT_TOP_Y + 0.003, STOVE_POS.z, 0.0);
  const cupDynShadow = createContactShadow(0.46, 0.44, CUP_REST_POS.x, TRAY_TOP_Y + 0.003, CUP_REST_POS.z, 0.0);
  const tastingDynShadow = createContactShadow(0.40, 0.38, TASTING_POS.x, TRAY_TOP_Y + 0.003, TASTING_POS.z, 0.0);

  // --- 5.12A Song-Style Bamboo & Brass Fire-Tinder / Long Matchstick (竹节黄铜火折子) ---
  const IGNITER_REST_POS = new THREE.Vector3(3.26, MAT_TOP_Y + 0.032, 1.38);
  const igniterGroup = new THREE.Group();
  igniterGroup.position.copy(IGNITER_REST_POS);
  igniterGroup.rotation.set(0, -0.14, 0);
  scene.add(igniterGroup);

  const bambooLightMat = new THREE.MeshStandardMaterial({ color: 0xb99159, roughness: 0.50, metalness: 0.04, envMapIntensity: 0.72 });
  const igniterHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.52, 20), bambooLightMat);
  igniterHandle.rotation.z = Math.PI / 2;
  igniterHandle.castShadow = true;
  igniterGroup.add(igniterHandle);

  // Bamboo node rings + brass collar
  for (const nx of [-0.14, 0.04]) {
    const node = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.005, 8, 20), woodWarmMat);
    node.position.x = nx; node.rotation.y = Math.PI / 2;
    igniterGroup.add(node);
  }
  const igniterCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.030, 0.075, 20), brassMat);
  igniterCollar.rotation.z = Math.PI / 2; igniterCollar.position.x = -0.27;
  igniterGroup.add(igniterCollar);

  // Tinder stick extending from left (-X) end
  const igniterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.82 }));
  igniterStick.rotation.z = Math.PI / 2; igniterStick.position.x = -0.40;
  igniterGroup.add(igniterStick);

  const igniterTipMat = new THREE.MeshStandardMaterial({ color: 0x32221a, emissive: 0xff6218, emissiveIntensity: 0.0, roughness: 0.8 });
  const igniterTip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), igniterTipMat);
  igniterTip.position.x = -0.525;
  igniterGroup.add(igniterTip);

  const igniterFlameAnchor = new THREE.Object3D();
  igniterFlameAnchor.position.set(-0.53, 0.02, 0);
  igniterGroup.add(igniterFlameAnchor);

  // Dual-layer animated warm flame (outer amber teardrop + inner bright core)
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.88, depthWrite: false });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: 0.95, depthWrite: false });
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.135, 14), flameOuterMat);
  flameOuter.position.set(0, 0.062, 0); flameOuter.visible = false; igniterFlameAnchor.add(flameOuter);
  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.072, 12), flameInnerMat);
  flameInner.position.set(0, 0.036, 0); flameInner.visible = false; igniterFlameAnchor.add(flameInner);

  const flameLight = new THREE.PointLight(0xff8e2b, 0.0, 3.0, 1.8);
  igniterFlameAnchor.add(flameLight);
  const igniterShadow = createContactShadow(0.36, 0.09, IGNITER_REST_POS.x, MAT_TOP_Y + 0.003, IGNITER_REST_POS.z, 0.42);

  // --- 5.12B Vintage Brass & Enamel Dial Thermometer (复古黄铜指针温度计) ---
  function createThermometerDialTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    // Warm antique enamel face
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    g.addColorStop(0, '#fbf6ea'); g.addColorStop(0.85, '#eee4ce'); g.addColorStop(1, '#cbbca0');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6c5334'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(128, 128, 114, 0, Math.PI * 2); ctx.stroke();

    // Colored tea temp zone arcs (78-85 green tea, 90-98 red tea)
    const tempToAng = (deg) => (-Math.PI * 1.25) + (deg / 100) * (Math.PI * 1.5);
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(79, 133, 104, 0.42)';
    ctx.beginPath(); ctx.arc(128, 128, 92, tempToAng(78), tempToAng(86)); ctx.stroke();
    ctx.strokeStyle = 'rgba(176, 68, 44, 0.42)';
    ctx.beginPath(); ctx.arc(128, 128, 92, tempToAng(90), tempToAng(98)); ctx.stroke();

    // Tick marks 0..100
    for (let d = 0; d <= 100; d += 5) {
      const a = tempToAng(d);
      const major = d % 20 === 0;
      const r0 = major ? 80 : 88, r1 = 104;
      ctx.strokeStyle = d >= 90 ? '#9c3624' : '#3a2d22';
      ctx.lineWidth = major ? 3.5 : 1.8;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
      ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#362a20'; ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(d), 128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62);
      }
    }
    ctx.fillStyle = '#5c4a38'; ctx.font = 'bold 22px "Songti SC", serif'; ctx.textAlign = 'center';
    ctx.fillText('茶 温', 128, 174);
    ctx.font = '15px Georgia, serif'; ctx.fillText('℃', 128, 198);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const THERMO_REST_POS = new THREE.Vector3(2.46, MAT_TOP_Y + 0.046, 0.98);
  const THERMO_REST_ROT = new THREE.Euler(-Math.PI / 2, 0.0, -1.08); // dial face UP (+Y), fully resting on folded tea cloth
  const thermoGroup = new THREE.Group();
  thermoGroup.position.copy(THERMO_REST_POS);
  thermoGroup.rotation.copy(THERMO_REST_ROT);
  scene.add(thermoGroup);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d0, roughness: 0.20, metalness: 0.88, envMapIntensity: 1.5 });
  // Brass connector neck + stainless probe stem pointing down (-Y in local space)
  const thermoNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.014, 0.07, 16), brassMat);
  thermoNeck.position.y = -0.055; thermoNeck.castShadow = true; thermoGroup.add(thermoNeck);
  const thermoStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.40, 14), steelMat);
  thermoStem.position.y = -0.24; thermoStem.castShadow = true; thermoGroup.add(thermoStem);
  const thermoBulb = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.032, 12), steelMat);
  thermoBulb.rotation.x = Math.PI; thermoBulb.position.y = -0.452; thermoGroup.add(thermoBulb);
  const thermoTipAnchor = new THREE.Object3D();
  thermoTipAnchor.position.set(0, -0.44, 0);
  thermoGroup.add(thermoTipAnchor);

  // Brass dial bezel at top (+Y) with clear rim ring
  const thermoBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.044, 36), brassMat);
  thermoBezel.rotation.x = Math.PI / 2; thermoBezel.position.y = 0.08; thermoBezel.castShadow = true;
  thermoGroup.add(thermoBezel);
  const thermoRim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.011, 10, 36), brassMat);
  thermoRim.position.set(0, 0.08, 0.022);
  thermoGroup.add(thermoRim);

  const thermoDialFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.122, 36),
    new THREE.MeshStandardMaterial({ map: createThermometerDialTexture(), roughness: 0.30, metalness: 0.04 })
  );
  thermoDialFace.position.set(0, 0.08, 0.024);
  thermoGroup.add(thermoDialFace);

  const thermoNeedlePivot = new THREE.Group();
  thermoNeedlePivot.position.set(0, 0.08, 0.028);
  thermoGroup.add(thermoNeedlePivot);
  const thermoNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.009, 0.004), new THREE.MeshBasicMaterial({ color: 0xb82e1e }));
  thermoNeedle.position.x = 0.038;
  thermoNeedlePivot.add(thermoNeedle);
  const thermoCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16), brassMat);
  thermoCap.rotation.x = Math.PI / 2; thermoNeedlePivot.add(thermoCap);

  const thermoShadow = createContactShadow(0.24, 0.18, THERMO_REST_POS.x - 0.10, MAT_TOP_Y + 0.027, THERMO_REST_POS.z + 0.05, 0.36);

  /* ============================================================================
     6. V4.2 PRECISION 3D SANDBOX: EXACT-PLANE DRAG + SMART SOFT-AIM + OBSTACLE AVOIDANCE + VR HOOK
     ============================================================================ */
  const brew = new BrewEngine('longjing', 'spring');
  const sound = new TeaSoundEngine();
  resources.push(() => {
    if (sound.ctx && sound.ctx.state !== 'closed') void sound.ctx.close();
  });

  let disposing = false;
  function finishTasting() {
    if (disposing) return;
    const snapshot = brew.finishTastingPour();
    if (snapshot) onTasting(snapshot);
  }

  const CUP_LIP_LOCAL = new THREE.Vector3(CUP_R_TOP, CUP_HEIGHT, 0);

  // 6.0 Diegetic Spatial Aim Guide (subtle ground landing ring + whisper-thin vertical plumb line)
  const aimReticleGroup = new THREE.Group();
  aimReticleGroup.visible = false;
  scene.add(aimReticleGroup);

  const aimRingMat = new THREE.MeshBasicMaterial({
    color: 0xd8c398, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false
  });
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.145, 36), aimRingMat);
  aimRing.rotation.x = -Math.PI / 2; aimRing.renderOrder = 8;
  aimReticleGroup.add(aimRing);

  const aimDotMat = new THREE.MeshBasicMaterial({ color: 0xf4e6c8, transparent: true, opacity: 0.65, depthWrite: false });
  const aimDot = new THREE.Mesh(new THREE.CircleGeometry(0.032, 20), aimDotMat);
  aimDot.rotation.x = -Math.PI / 2; aimDot.position.y = 0.002; aimDot.renderOrder = 8;
  aimReticleGroup.add(aimDot);

  const plumbLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]);
  const plumbLineMat = new THREE.LineBasicMaterial({ color: 0xebdcb8, transparent: true, opacity: 0.28, depthWrite: false });
  const plumbLine = new THREE.Line(plumbLineGeo, plumbLineMat);
  plumbLine.visible = false; plumbLine.renderOrder = 8;
  scene.add(plumbLine);

  function updateAimGuide(activePointWorld, surfaceY, lockedTarget) {
    aimReticleGroup.visible = true;
    aimReticleGroup.position.set(activePointWorld.x, surfaceY + 0.008, activePointWorld.z);
    const col = lockedTarget ? 0x72c2a3 : 0xdcc79c;
    aimRingMat.color.setHex(col);
    aimDotMat.color.setHex(col);
    aimRingMat.opacity = lockedTarget ? 0.72 : 0.44;
    const scale = lockedTarget ? 1.15 : 0.92;
    aimRing.scale.set(scale, scale, 1);

    const posAttr = plumbLineGeo.attributes.position;
    posAttr.setXYZ(0, activePointWorld.x, activePointWorld.y, activePointWorld.z);
    posAttr.setXYZ(1, activePointWorld.x, surfaceY + 0.01, activePointWorld.z);
    posAttr.needsUpdate = true;
    plumbLineMat.color.setHex(col);
    plumbLineMat.opacity = lockedTarget ? 0.36 : 0.22;
    plumbLine.visible = (activePointWorld.y - surfaceY) > 0.12;
  }

  function hideAimGuide() {
    aimReticleGroup.visible = false;
    plumbLine.visible = false;
  }

  // 6.1 Support Surface Resolver with Prop-to-Prop Footprint De-Overlap (no clipping into glass cup!)
  const SupportSurfaceResolver = {
    getSurfaceHeightAt(x, z) {
      const inTray = Math.abs(x - TRAY_CENTER_X) < (TRAY_W * 0.5 - 0.14) && Math.abs(z - TRAY_CENTER_Z) < (TRAY_D * 0.5 - 0.14);
      if (inTray) return { y: TRAY_TOP_Y, surface: 'tray', material: 'stone' };
      const inCloth = Math.abs(x - 2.34) < 0.36 && Math.abs(z - 1.04) < 0.24;
      if (inCloth) return { y: MAT_TOP_Y + 0.024, surface: 'cloth', material: 'bamboo' };
      const inMat = Math.abs(x - 0.10) < 3.55 && Math.abs(z - 0.12) < 1.68;
      if (inMat) return { y: MAT_TOP_Y, surface: 'mat', material: 'bamboo' };
      return { y: 0.0, surface: 'desk', material: 'bamboo' };
    },

    deOverlapXZ(actorId, x, z) {
      const myRad = actors[actorId] ? actors[actorId].footprintRadius : 0.24;
      const obstacles = [
        { id: 'stove', x: STOVE_POS.x, z: STOVE_POS.z, r: 0.58 },
        { id: 'waste', x: WASTE_POS.x, z: WASTE_POS.z, r: 0.44 },
        { id: 'pig', x: pigPet.basePos.x, z: pigPet.basePos.z, r: 0.30 },
        { id: 'turtle', x: turtlePet.basePos.x, z: turtlePet.basePos.z, r: 0.32 },
        { id: 'caddies', x: STAND_POS.x, z: STAND_POS.z, r: 0.72 },
        { id: 'incense', x: INCENSE_POS.x, z: INCENSE_POS.z, r: 0.26 },
        { id: 'holder', x: 3.26, z: -0.02, r: 0.22 },
      ];
      for (const act of Object.values(actors)) {
        if (act.id === actorId) continue;
        if (act.id === 'kettleLid' && !brew.kettleLidOpen) continue;
        if (actorId === 'kettleLid' && act.id === 'kettle') continue;
        obstacles.push({ id: act.id, x: act.group.position.x, z: act.group.position.z, r: act.footprintRadius });
      }

      let ox = x, oz = z;
      for (let pass = 0; pass < 3; pass++) {
        for (const ob of obstacles) {
          if (actorId === 'kettle' && ob.id === 'stove') continue;
          const dx = ox - ob.x, dz = oz - ob.z;
          const dist = Math.hypot(dx, dz);
          const minDist = myRad + ob.r + 0.04;
          if (dist < minDist) {
            const ang = dist > 0.001 ? Math.atan2(dz, dx) : 0.8;
            ox = ob.x + Math.cos(ang) * minDist;
            oz = ob.z + Math.sin(ang) * minDist;
          }
        }
        ox = THREE.MathUtils.clamp(ox, -4.45, 4.45);
        oz = THREE.MathUtils.clamp(oz, -1.78, 1.92);
      }
      return { x: ox, z: oz };
    },

    resolve(actorId, worldX, worldZ) {
      let x = THREE.MathUtils.clamp(worldX, -4.45, 4.45);
      let z = THREE.MathUtils.clamp(worldZ, -1.78, 1.92);

      // 1. Kettle -> snaps cleanly onto Red-Clay Stove top
      if (actorId === 'kettle') {
        if (Math.hypot(x - STOVE_POS.x, z - STOVE_POS.z) < 0.78) {
          return { x: STOVE_POS.x, y: STOVE_POS.y + 0.48 + 0.45, z: STOVE_POS.z, surface: 'stove', material: 'stone' };
        }
      }
      // 2. Kettle Lid -> snaps cleanly back onto kettle mouth
      if (actorId === 'kettleLid') {
        if (Math.hypot(x - kettleGroup.position.x, z - kettleGroup.position.z) < 0.62) {
          return { x: kettleGroup.position.x, y: kettleGroup.position.y + 0.328, z: kettleGroup.position.z, surface: 'kettleMouth', material: 'ceramic' };
        }
      }
      // 3. Glass Cup -> snaps onto Slate Coaster
      if (actorId === 'cup') {
        if (Math.hypot(x - COASTER_POS.x, z - COASTER_POS.z) < 0.62) {
          return { x: COASTER_POS.x, y: TRAY_TOP_Y + 0.044, z: COASTER_POS.z, surface: 'coaster', material: 'glass' };
        }
      }
      // 4. Ding-Ware Tasting Cup -> snaps onto Wooden Saucer
      if (actorId === 'tastingCup') {
        if (Math.hypot(x - TASTING_SAUCER_POS.x, z - TASTING_SAUCER_POS.z) < 0.58) {
          return { x: TASTING_SAUCER_POS.x, y: TRAY_TOP_Y + 0.038, z: TASTING_SAUCER_POS.z, surface: 'saucer', material: 'ceramic' };
        }
      }

      // De-overlap from other props so nothing clips inside the glass cup or tea pets!
      const clean = this.deOverlapXZ(actorId, x, z);
      const surf = this.getSurfaceHeightAt(clean.x, clean.z);
      return { x: clean.x, y: surf.y, z: clean.z, surface: surf.surface, material: surf.material };
    }
  };

  // 6.2 Register All Freely Grabbable Sandbox Actors
  const actors = {
    kettle: {
      id: 'kettle', name: '提梁陶壶', group: kettleGroup,
      hitMeshes: [kettleBodyMesh, handleMesh, spoutMesh, kettleRimRing],
      baseOffsetY: 0.45, holdLiftY: 1.52, footprintRadius: 0.56,
      canPour: true, maxTilt: 1.02, pourThreshold: 0.22,
      restRotY: -0.22, holdRotY: 0.0, material: 'stone',
      targetPos: KETTLE_REST_POS.clone(), targetRot: new THREE.Euler(0, -0.22, 0),
      surface: 'stove', shadow: kettleShadow,
    },
    kettleLid: {
      id: 'kettleLid', name: '分体壶盖', group: kettleLidGroup,
      hitMeshes: [kettleLidMesh, lidKnob, lidWasher],
      baseOffsetY: 0.04, holdLiftY: 0.96, footprintRadius: 0.28,
      canPour: false, maxTilt: 0, pourThreshold: 9,
      restRotY: 0.0, holdRotY: 0.0, material: 'ceramic',
      targetPos: KETTLE_LID_CLOSED_POS.clone(), targetRot: new THREE.Euler(0, 0, 0),
      surface: 'kettleMouth', shadow: kettleLidShadow,
    },
    cup: {
      id: 'cup', name: '玻璃主杯', group: cupGroup,
      hitMeshes: [glassFrontMesh, glassBackMesh, baseDisc, glassRimTorus],
      baseOffsetY: 0.0, holdLiftY: 0.62, footprintRadius: 0.48,
      canPour: true, maxTilt: 1.12, pourThreshold: 0.24,
      restRotY: 0.0, holdRotY: 0.0, material: 'glass',
      targetPos: CUP_REST_POS.clone(), targetRot: new THREE.Euler(0, 0, 0),
      surface: 'coaster', shadow: cupDynShadow,
    },
    tastingCup: {
      id: 'tastingCup', name: '定窑白瓷盏', group: tastingGroup,
      hitMeshes: [tastingMesh, goldRim],
      baseOffsetY: 0.0, holdLiftY: 0.74, footprintRadius: 0.42,
      canPour: true, maxTilt: 1.10, pourThreshold: 0.26,
      restRotY: 0.0, holdRotY: 0.0, material: 'ceramic',
      targetPos: TASTING_POS.clone(), targetRot: new THREE.Euler(0, 0, 0),
      surface: 'saucer', shadow: tastingDynShadow,
    },
    scoop: {
      id: 'scoop', name: '竹茶荷', group: scoopGroup,
      hitMeshes: [scoopMesh, scoopInnerMesh],
      baseOffsetY: 0.002, holdLiftY: 1.58, footprintRadius: 0.28,
      canPour: true, maxTilt: 0.82, pourThreshold: 0.22,
      restRotY: -0.28, holdRotY: 0.0, material: 'bamboo',
      targetPos: SCOOP_REST_POS.clone(), targetRot: new THREE.Euler(0, -0.28, 0),
      surface: 'mat', shadow: scoopShadow,
    },
    igniter: {
      id: 'igniter', name: '火折子', group: igniterGroup,
      hitMeshes: [igniterHandle, igniterCollar, igniterStick, igniterTip],
      baseOffsetY: 0.032, holdLiftY: 0.72, footprintRadius: 0.22,
      canPour: false, maxTilt: 0, pourThreshold: 9,
      restRotY: -0.14, holdRotY: -0.18, material: 'bamboo',
      targetPos: IGNITER_REST_POS.clone(), targetRot: new THREE.Euler(0, -0.14, 0),
      surface: 'mat', shadow: igniterShadow,
    },
    thermometer: {
      id: 'thermometer', name: '温度计', group: thermoGroup,
      hitMeshes: [thermoBezel, thermoDialFace, thermoStem, thermoNeck],
      baseOffsetY: 0.022, holdLiftY: 1.24, footprintRadius: 0.22,
      canPour: false, maxTilt: 0, pourThreshold: 9,
      restRotY: 0.0, holdRotY: 0.0, material: 'ceramic',
      targetPos: THERMO_REST_POS.clone(), targetRot: THERMO_REST_ROT.clone(),
      surface: 'cloth', shadow: thermoShadow,
    },
  };

  const allGrabbableHitMeshes = [];
  for (const act of Object.values(actors)) {
    for (const m of act.hitMeshes) {
      m.userData.actorId = act.id;
      allGrabbableHitMeshes.push(m);
    }
  }

  // 6.3 Exact-Plane Spatial Target Solver (Eliminates 3D Parallax Fly-Away!)
  // Given current camera ray and held actor, returns exact 3D desiredPos + locked target info
  const SpatialDragSolver = {
    _plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    _hit: new THREE.Vector3(),

    rayAtY(ray, y) {
      this._plane.constant = -y;
      if (ray.intersectPlane(this._plane, this._hit)) {
        return this._hit.clone();
      }
      return null;
    },

    // Compute screen-space distance from cursor ray to a 3D world point (in NDC units)
    ndcDistToPoint(pt, ndc) {
      const p = pt.clone().project(camera);
      return Math.hypot(p.x - ndc.x, p.y - ndc.y);
    },

    solveHeldTarget(actor, ray, ndc, liftOffset, tiltAngle) {
      const cupMouthPos = new THREE.Vector3(cupGroup.position.x, cupGroup.position.y + CUP_HEIGHT, cupGroup.position.z);
      const tastingMouthPos = new THREE.Vector3(tastingGroup.position.x, tastingGroup.position.y + 0.54, tastingGroup.position.z);
      const stoveTopPos = new THREE.Vector3(STOVE_POS.x, STOVE_POS.y + 0.48, STOVE_POS.z);
      const wasteMouthPos = new THREE.Vector3(WASTE_POS.x, WASTE_POS.y + 0.36, WASTE_POS.z);
      const pigTopPos = new THREE.Vector3(pigPet.basePos.x, pigPet.basePos.y + 0.30, pigPet.basePos.z);
      const turtleTopPos = new THREE.Vector3(turtlePet.basePos.x, turtlePet.basePos.y + 0.28, turtlePet.basePos.z);
      incenseGroup.updateMatrixWorld();
      const incenseTipPos = incenseTipAnchor.getWorldPosition(new THREE.Vector3());

      // 1. KETTLE: Smart Spout-Centric Soft Aiming over Cup / Tasting Cup / Pets / Waste / Stove
      if (actor.id === 'kettle') {
        // Check stove return first when not actively pouring
        if (tiltAngle < 0.15 && this.ndcDistToPoint(stoveTopPos, ndc) < 0.16) {
          return {
            pos: new THREE.Vector3(STOVE_POS.x, STOVE_POS.y + 0.48 + 0.45 + 0.16 + liftOffset * 0.4, STOVE_POS.z),
            aimPt: new THREE.Vector3(STOVE_POS.x, STOVE_POS.y + 0.48 + 0.16, STOVE_POS.z),
            surfaceY: STOVE_POS.y + 0.48,
            lockedTarget: 'stove',
          };
        }

        // Check pourable targets using screen-space proximity (100% intuitive regardless of camera angle!)
        const targets = [
          { id: 'cup', pt: cupMouthPos, rad: 0.21, tipY: cupMouthPos.y + 0.34, allowOffsetX: true, surfY: cupMouthPos.y },
          { id: 'tastingCup', pt: tastingMouthPos, rad: 0.15, tipY: tastingMouthPos.y + 0.42, allowOffsetX: false, surfY: tastingMouthPos.y },
          { id: 'pig', pt: pigTopPos, rad: 0.14, tipY: pigTopPos.y + 0.56, allowOffsetX: false, surfY: pigTopPos.y },
          { id: 'turtle', pt: turtleTopPos, rad: 0.14, tipY: turtleTopPos.y + 0.54, allowOffsetX: false, surfY: turtleTopPos.y },
          { id: 'waste', pt: wasteMouthPos, rad: 0.15, tipY: wasteMouthPos.y + 0.48, allowOffsetX: false, surfY: wasteMouthPos.y },
        ];
        let best = null, bestD = 99;
        for (const tg of targets) {
          const d = this.ndcDistToPoint(tg.pt, ndc);
          if (d < tg.rad && d < bestD) { best = tg; bestD = d; }
        }

        const c = Math.cos(-tiltAngle), s = Math.sin(-tiltAngle);
        const spoutOffX = SPOUT_TIP_LOCAL.x * c - SPOUT_TIP_LOCAL.y * s;
        const spoutOffY = SPOUT_TIP_LOCAL.x * s + SPOUT_TIP_LOCAL.y * c;

        if (best) {
          let landX = best.pt.x, landZ = best.pt.z;
          if (best.allowOffsetX) {
            // Allow subtle wall / circle / center horizontal aiming inside the glass cup mouth!
            const planePt = this.rayAtY(ray, best.pt.y);
            if (planePt) {
              landX = best.pt.x + THREE.MathUtils.clamp(planePt.x - best.pt.x, -0.34, 0.34);
              landZ = best.pt.z + THREE.MathUtils.clamp(planePt.z - best.pt.z, -0.22, 0.22);
            }
          }
          const pourLeadX = 0.16 + Math.max(0, tiltAngle - 0.2) * 0.16;
          const desiredTipY = Math.max(best.surfY + 0.22, best.tipY + liftOffset);
          const bodyPos = new THREE.Vector3(landX - pourLeadX - spoutOffX, desiredTipY - spoutOffY, landZ);
          return {
            pos: bodyPos,
            aimPt: new THREE.Vector3(landX, desiredTipY, landZ),
            surfaceY: best.surfY,
            lockedTarget: best.id,
          };
        }

        // Free dragging anywhere on desk/tray: raycast on EXACT body hold plane (zero parallax!)
        const holdY = TRAY_TOP_Y + 0.92 + liftOffset;
        const hit = this.rayAtY(ray, holdY) || new THREE.Vector3(0, holdY, 0);
        const bx = THREE.MathUtils.clamp(hit.x, -4.3, 4.3);
        const bz = THREE.MathUtils.clamp(hit.z, -1.72, 1.88);
        // Dynamic clearance if kettle body passes near the tall glass cup
        const dCup = Math.hypot(bx - cupGroup.position.x, bz - cupGroup.position.z);
        const minY = dCup < 1.05 ? (cupMouthPos.y + 0.56) : holdY;
        const bodyPos = new THREE.Vector3(bx, Math.max(holdY, minY), bz);
        const surf = SupportSurfaceResolver.getSurfaceHeightAt(bx + spoutOffX, bz);
        return {
          pos: bodyPos,
          aimPt: new THREE.Vector3(bx + spoutOffX, bodyPos.y + spoutOffY, bz),
          surfaceY: surf.y,
          lockedTarget: null,
        };
      }

      // 2. BAMBOO TEA SCOOP: Locks tip cleanly ABOVE glass cup mouth (never behind/inside!)
      if (actor.id === 'scoop') {
        const dCupScreen = this.ndcDistToPoint(cupMouthPos, ndc);
        if (dCupScreen < 0.24) {
          const planePt = this.rayAtY(ray, cupMouthPos.y + 0.26);
          const tipX = planePt ? cupMouthPos.x + THREE.MathUtils.clamp(planePt.x - cupMouthPos.x, -0.26, 0.26) : cupMouthPos.x;
          const tipZ = planePt ? cupMouthPos.z + THREE.MathUtils.clamp(planePt.z - cupMouthPos.z, -0.22, 0.22) : cupMouthPos.z;
          const tipY = cupMouthPos.y + 0.28 + liftOffset * 0.5;
          return {
            pos: new THREE.Vector3(tipX + 0.28, tipY + 0.06, tipZ),
            aimPt: new THREE.Vector3(tipX, tipY, tipZ),
            surfaceY: cupMouthPos.y,
            lockedTarget: 'cup',
          };
        }
        const holdY = TRAY_TOP_Y + 0.62 + liftOffset;
        const hit = this.rayAtY(ray, holdY) || new THREE.Vector3(2.2, holdY, 0.3);
        const sx = THREE.MathUtils.clamp(hit.x, -4.2, 4.2);
        const sz = THREE.MathUtils.clamp(hit.z, -1.72, 1.88);
        // Automatically lift over glass cup so scoop never passes through glass walls
        const dCup = Math.hypot((sx - 0.25) - cupGroup.position.x, sz - cupGroup.position.z);
        const yFinal = dCup < 0.85 ? Math.max(holdY, cupMouthPos.y + 0.30) : holdY;
        const surf = SupportSurfaceResolver.getSurfaceHeightAt(sx, sz);
        return { pos: new THREE.Vector3(sx, yFinal, sz), aimPt: new THREE.Vector3(sx, yFinal, sz), surfaceY: surf.y, lockedTarget: null };
      }

      // 3. IGNITER: Flame tip tracks cursor directly & dips smoothly onto Stove or Incense Tip
      if (actor.id === 'igniter') {
        const dInc = this.ndcDistToPoint(incenseTipPos, ndc);
        if (dInc < 0.14) {
          return {
            pos: new THREE.Vector3(incenseTipPos.x + 0.48, incenseTipPos.y + 0.18, incenseTipPos.z),
            aimPt: incenseTipPos.clone(),
            surfaceY: incenseTipPos.y,
            lockedTarget: 'incense',
          };
        }
        const dStove = this.ndcDistToPoint(stoveTopPos, ndc);
        if (dStove < 0.17) {
          const flameGoal = new THREE.Vector3(STOVE_POS.x + 0.08, STOVE_POS.y + 0.54, STOVE_POS.z + 0.10);
          return {
            pos: new THREE.Vector3(flameGoal.x + 0.48, flameGoal.y + 0.22, flameGoal.z),
            aimPt: flameGoal,
            surfaceY: STOVE_POS.y + 0.42,
            lockedTarget: 'stove',
          };
        }
        const holdY = TRAY_TOP_Y + 0.58 + liftOffset;
        const hit = this.rayAtY(ray, holdY) || new THREE.Vector3(2.5, holdY, 1.0);
        const fx = THREE.MathUtils.clamp(hit.x, -4.2, 4.2);
        const fz = THREE.MathUtils.clamp(hit.z, -1.72, 1.88);
        const dCup = Math.hypot(fx - cupGroup.position.x, fz - cupGroup.position.z);
        const yFinal = dCup < 0.75 ? Math.max(holdY, cupMouthPos.y + 0.25) : holdY;
        const surf = SupportSurfaceResolver.getSurfaceHeightAt(fx, fz);
        return { pos: new THREE.Vector3(fx + 0.48, yFinal + 0.18, fz), aimPt: new THREE.Vector3(fx, yFinal, fz), surfaceY: surf.y, lockedTarget: null };
      }

      // 4. VINTAGE THERMOMETER: Probe dips smoothly into Open Kettle / Glass Cup / Tasting Cup!
      if (actor.id === 'thermometer') {
        const kettleMouthPos = new THREE.Vector3(kettleGroup.position.x, kettleGroup.position.y + 0.34, kettleGroup.position.z);
        const probeTargets = [
          { id: 'kettle', pt: kettleMouthPos, rad: 0.16, dipY: kettleGroup.position.y + 0.10, valid: brew.kettleLidOpen && brew.kettleWaterMl > 10 },
          { id: 'cup', pt: cupMouthPos, rad: 0.20, dipY: cupGroup.position.y + CUP_INNER_BOTTOM + 0.35, valid: brew.waterMl > 8 },
          { id: 'tastingCup', pt: tastingMouthPos, rad: 0.16, dipY: tastingGroup.position.y + 0.24, valid: brew.tastingMl > 8 },
        ];
        for (const tg of probeTargets) {
          if (tg.valid && this.ndcDistToPoint(tg.pt, ndc) < tg.rad) {
            // Place probe tip (-0.44 local Y) cleanly inside the liquid
            const tipY = tg.dipY + liftOffset * 0.4;
            return {
              pos: new THREE.Vector3(tg.pt.x, tipY + 0.44, tg.pt.z),
              aimPt: new THREE.Vector3(tg.pt.x, tipY, tg.pt.z),
              surfaceY: tg.pt.y,
              lockedTarget: tg.id,
            };
          }
        }
        const holdY = TRAY_TOP_Y + 0.96 + liftOffset;
        const hit = this.rayAtY(ray, holdY) || new THREE.Vector3(2.2, holdY, 1.0);
        const tx = THREE.MathUtils.clamp(hit.x, -4.2, 4.2);
        const tz = THREE.MathUtils.clamp(hit.z, -1.72, 1.88);
        const surf = SupportSurfaceResolver.getSurfaceHeightAt(tx, tz);
        return { pos: new THREE.Vector3(tx, holdY + 0.36, tz), aimPt: new THREE.Vector3(tx, holdY - 0.20, tz), surfaceY: surf.y, lockedTarget: null };
      }

      // 5. GLASS MAIN CUP: Soft-aim lip over Tasting Cup / Tea Pets / Waste Bowl, or snap to Coaster
      if (actor.id === 'cup') {
        const c = Math.cos(-tiltAngle), s = Math.sin(-tiltAngle);
        const lipOffX = CUP_LIP_LOCAL.x * c - CUP_LIP_LOCAL.y * s;
        const lipOffY = CUP_LIP_LOCAL.x * s + CUP_LIP_LOCAL.y * c;

        const cupTargets = [
          { id: 'tastingCup', pt: tastingMouthPos, rad: 0.17, lipY: tastingMouthPos.y + 0.36, surfY: tastingMouthPos.y },
          { id: 'pig', pt: pigTopPos, rad: 0.15, lipY: pigTopPos.y + 0.46, surfY: pigTopPos.y },
          { id: 'turtle', pt: turtleTopPos, rad: 0.15, lipY: turtleTopPos.y + 0.46, surfY: turtleTopPos.y },
          { id: 'waste', pt: wasteMouthPos, rad: 0.16, lipY: wasteMouthPos.y + 0.42, surfY: wasteMouthPos.y },
        ];
        for (const tg of cupTargets) {
          if (this.ndcDistToPoint(tg.pt, ndc) < tg.rad) {
            const leadX = 0.14 + Math.max(0, tiltAngle - 0.2) * 0.14;
            const desiredLipY = Math.max(tg.surfY + 0.20, tg.lipY + liftOffset);
            return {
              pos: new THREE.Vector3(tg.pt.x - leadX - lipOffX, Math.max(TRAY_TOP_Y + 0.15, desiredLipY - lipOffY), tg.pt.z),
              aimPt: new THREE.Vector3(tg.pt.x, desiredLipY, tg.pt.z),
              surfaceY: tg.surfY,
              lockedTarget: tg.id,
            };
          }
        }
        // Coaster return soft assist
        const coasterPos = new THREE.Vector3(COASTER_POS.x, TRAY_TOP_Y + 0.05, COASTER_POS.z);
        if (tiltAngle < 0.15 && this.ndcDistToPoint(coasterPos, ndc) < 0.14) {
          return {
            pos: new THREE.Vector3(COASTER_POS.x, TRAY_TOP_Y + 0.26, COASTER_POS.z),
            aimPt: coasterPos,
            surfaceY: TRAY_TOP_Y + 0.044,
            lockedTarget: 'coaster',
          };
        }
        const holdY = TRAY_TOP_Y + 0.45 + liftOffset;
        const hit = this.rayAtY(ray, holdY + 0.5) || new THREE.Vector3(0, holdY, 0);
        const cx = THREE.MathUtils.clamp(hit.x, -4.2, 4.2);
        const cz = THREE.MathUtils.clamp(hit.z, -1.72, 1.88);
        const surf = SupportSurfaceResolver.getSurfaceHeightAt(cx, cz);
        return { pos: new THREE.Vector3(cx, holdY, cz), aimPt: new THREE.Vector3(cx, holdY, cz), surfaceY: surf.y, lockedTarget: null };
      }

      // 6. TASTING CUP & KETTLE LID: Exact-plane cursor tracking + soft snap back to saucer/kettle
      if (actor.id === 'kettleLid') {
        const kMouth = new THREE.Vector3(kettleGroup.position.x, kettleGroup.position.y + 0.34, kettleGroup.position.z);
        if (this.ndcDistToPoint(kMouth, ndc) < 0.16) {
          return {
            pos: new THREE.Vector3(kMouth.x, kMouth.y + 0.22, kMouth.z),
            aimPt: kMouth,
            surfaceY: kMouth.y,
            lockedTarget: 'kettleMouth',
          };
        }
      }
      if (actor.id === 'tastingCup') {
        const saucerPos = new THREE.Vector3(TASTING_SAUCER_POS.x, TRAY_TOP_Y + 0.04, TASTING_SAUCER_POS.z);
        if (tiltAngle < 0.15 && this.ndcDistToPoint(saucerPos, ndc) < 0.14) {
          return {
            pos: new THREE.Vector3(saucerPos.x, TRAY_TOP_Y + 0.26, saucerPos.z),
            aimPt: saucerPos,
            surfaceY: TRAY_TOP_Y + 0.038,
            lockedTarget: 'saucer',
          };
        }
      }

      const holdY = TRAY_TOP_Y + actor.holdLiftY * 0.55 + liftOffset;
      const hit = this.rayAtY(ray, holdY) || new THREE.Vector3(0, holdY, 0);
      const fx = THREE.MathUtils.clamp(hit.x, -4.2, 4.2);
      const fz = THREE.MathUtils.clamp(hit.z, -1.72, 1.88);
      const dCup = Math.hypot(fx - cupGroup.position.x, fz - cupGroup.position.z);
      const yFinal = (actor.id !== 'cup' && dCup < 0.80) ? Math.max(holdY, cupMouthPos.y + 0.22) : holdY;
      const surf = SupportSurfaceResolver.getSurfaceHeightAt(fx, fz);
      return { pos: new THREE.Vector3(fx, yFinal, fz), aimPt: new THREE.Vector3(fx, yFinal, fz), surfaceY: surf.y, lockedTarget: null };
    }
  };

  // 6.4 VR-Ready HandController Abstraction (PC Mouse+Keyboard adapter & Pico WebXR 6-DOF hook)
  class HandController {
    constructor() {
      this.heldActor = null;
      this.desiredPos = new THREE.Vector3();
      this.aimPt = new THREE.Vector3();
      this.aimSurfaceY = TRAY_TOP_Y;
      this.lockedTarget = null;
      this.liftOffset = 0.0;        // W/S or XR hand Y delta
      this.tiltAngle = 0.0;         // Wheel / Q-E or XR wrist roll
      this.triggerPressed = false;  // Space / F or XR Trigger
      this.lateralShake = 0.0;      // For dry tea leaf shaking
      this.xrMode = false;
      this.xrPose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    }

    grab(actor) {
      if (!actor) return;
      if (this.heldActor && this.heldActor !== actor) this.release();
      this.heldActor = actor;
      this.liftOffset = 0.0;
      this.tiltAngle = actor.id === 'scoop' ? 0.12 : 0.0;
      this.lateralShake = 0.0;
      this.desiredPos.copy(actor.group.getWorldPosition(new THREE.Vector3()));

      if (actor.id === 'kettleLid' && !brew.kettleLidOpen) {
        scene.attach(kettleLidGroup);
        brew.kettleLidOpen = true;
        actor.surface = 'air';
        sound.playModalStrike('stone', kettleGroup.position, 0.72, 1.38);
      }

      if (actor.id === 'kettle') {
        brew.kettleOnStove = false;
        actor.surface = 'air';
      }

      if (actor.id === 'igniter') {
        state.igniterLit = true;
        sound.playStrikeFlame(igniterGroup.position);
      }

      actor.surface = 'air';
      wrap.classList.add('grabbing');
    }

    updateFromRay(ray, ndc) {
      if (!this.heldActor) return;
      const sol = SpatialDragSolver.solveHeldTarget(this.heldActor, ray, ndc, this.liftOffset, this.tiltAngle);
      this.desiredPos.copy(sol.pos);
      this.aimPt.copy(sol.aimPt);
      this.aimSurfaceY = sol.surfaceY;
      this.lockedTarget = sol.lockedTarget;
    }

    adjustTilt(delta) {
      if (!this.heldActor || !this.heldActor.canPour) return;
      this.tiltAngle = THREE.MathUtils.clamp(this.tiltAngle + delta, 0.0, this.heldActor.maxTilt);
    }

    adjustLift(delta) {
      if (!this.heldActor) return;
      this.liftOffset = THREE.MathUtils.clamp(this.liftOffset + delta, -0.35, 0.78);
    }

    setTrigger(pressed) {
      const prev = this.triggerPressed;
      this.triggerPressed = pressed;
      if (!this.heldActor) return;
      if (pressed && !prev) {
        if (this.heldActor.id === 'igniter') {
          state.igniterLit = !state.igniterLit;
          if (state.igniterLit) sound.playStrikeFlame(igniterGroup.position);
        } else if (this.heldActor.id === 'tastingCup' && brew.tastingMl > 8) {
          sound.playModalStrike('ceramic', tastingGroup.position, 0.78, 1.15);
          openTastingNote();
        }
      }
    }

    release() {
      const actor = this.heldActor;
      if (!actor) return;
      if (actor.id === 'cup') finishTasting();
      if (actor.id === 'kettle') brew.endWaterPour();
      this.heldActor = null;
      this.tiltAngle = 0.0;
      this.liftOffset = 0.0;
      this.triggerPressed = false;
      this.lockedTarget = null;
      wrap.classList.remove('grabbing');
      hideAimGuide();

      if (assist) {
        // Ordinary placement changes the resting pose. A brief assisted
        // pour returns the vessel to its previous rest instead.
        actor.surface = assist.surface;
        if (actor.id === 'kettle') brew.kettleOnStove = actor.surface === 'stove';
        if (actor.id === 'igniter') state.igniterLit = false;
        assist = null;
        return;
      }
      const worldPos = actor.group.getWorldPosition(new THREE.Vector3());
      const drop = SupportSurfaceResolver.resolve(actor.id, worldPos.x, worldPos.z);

      if (actor.id === 'kettleLid' && drop.surface === 'kettleMouth') {
        kettleGroup.attach(kettleLidGroup);
        actor.targetPos.copy(KETTLE_LID_CLOSED_POS);
        actor.targetRot.set(0, 0, 0);
        actor.surface = 'kettleMouth';
        brew.kettleLidOpen = false;
        sound.playModalStrike('stone', kettleGroup.position, 0.85, 1.18);
        return;
      }

      if (actor.id === 'kettle') {
        brew.kettleOnStove = (drop.surface === 'stove');
        const finalY = drop.surface === 'stove' ? drop.y : (drop.y + actor.baseOffsetY);
        actor.targetPos.set(drop.x, finalY, drop.z);
        actor.targetRot.set(0, drop.surface === 'stove' ? -0.22 : actor.group.rotation.y, 0);
        actor.surface = drop.surface;
        sound.playModalStrike('stone', actor.targetPos, 0.95, 1.0);
        return;
      }

      if (actor.id === 'igniter') {
        state.igniterLit = false;
      }

      if (actor.id === 'thermometer') {
        actor.targetPos.set(drop.x, drop.y + actor.baseOffsetY, drop.z);
        actor.targetRot.copy(THERMO_REST_ROT);
        actor.surface = drop.surface;
        sound.playModalStrike('ceramic', actor.targetPos, 0.75, 1.12);
        return;
      }

      const finalY = (drop.surface === 'coaster' || drop.surface === 'saucer') ? drop.y : (drop.y + actor.baseOffsetY);
      actor.targetPos.set(drop.x, finalY, drop.z);
      actor.targetRot.set(0, actor.restRotY, 0);
      actor.surface = drop.surface;
      const hitMat = (actor.id === 'cup' || actor.id === 'tastingCup' || actor.id === 'scoop' || actor.id === 'igniter') ? actor.material : drop.material;
      sound.playModalStrike(hitMat, actor.targetPos, 0.95, 1.0);
    }

    applyXRHandPose(xrPos, xrQuat, gripPressed, triggerPressed) {
      this.xrMode = true;
      this.xrPose.position.copy(xrPos);
      this.xrPose.quaternion.copy(xrQuat);
      this.setTrigger(triggerPressed);
      if (this.heldActor) {
        this.desiredPos.copy(xrPos);
        const euler = new THREE.Euler().setFromQuaternion(xrQuat, 'YXZ');
        this.tiltAngle = THREE.MathUtils.clamp(-euler.z, 0, this.heldActor.maxTilt);
        if (!gripPressed) this.release();
      }
    }
  }

  const hand = new HandController();
  const oneHand = document.getElementById('single-hand');
  oneHand.checked = false;
  let assist = null;
  let pickup = null;
  // Opt-in only. Keep the ordinary solver, flow, leaf drops and tasting callback.
  // A completed drop on a compatible target holds the tool for one short pour.
  function beginAssist(e) {
    const actor = hand.heldActor;
    if (!oneHand.checked || !pickup || hand.triggerPressed || hand.xrMode) return false;
    const target = { scoop: 'cup', kettle: 'cup', cup: 'tastingCup', igniter: 'stove' }[actor.id];
    if (!target || (actor.id === 'igniter' && !state.igniterLit)) return false;
    updatePointerNDC(e);
    raycaster.setFromCamera(pointerNDC, camera);
    hand.updateFromRay(raycaster.ray, pointerNDC);
    if (hand.lockedTarget !== target) return false;
    assist = { ...pickup, target, elapsed: 0, duration: actor.id === 'igniter' ? 1.1 : 2.1 };
    hand.lateralShake = 0;
    state.pendingClickActor = null;
    return true;
  }
  function stepAssist(dt) {
    if (!assist) return;
    assist.elapsed += dt;
    if (hand.lockedTarget !== assist.target || assist.elapsed >= assist.duration) {
      hand.release();
    } else if (assist.elapsed > 0.32 && hand.heldActor.id === 'scoop') {
      hand.setTrigger(true);
    }
  }


  // 6.5 Unified Parabolic Stream & 3D Collision Solver
  const PourCollisionSystem = {
    _ptsPool: Array.from({ length: 38 }, () => new THREE.Vector3()),
    _p: new THREE.Vector3(),
    _v: new THREE.Vector3(),
    _incenseTipW: new THREE.Vector3(),
    _hitPos: new THREE.Vector3(),
    _localXZ: new THREE.Vector2(),
    _res: { hit: 'table', pet: null, pos: null, pts: null, count: 0, localXZ: null },

    _pack(hit, count, pet = null) {
      this._res.hit = hit;
      this._res.pet = pet;
      this._res.pos = this._hitPos;
      this._res.pts = this._ptsPool;
      this._res.count = count;
      this._res.localXZ = this._localXZ;
      return this._res;
    },

    solve(startPos, initVel, excludeId) {
      const pts = this._ptsPool;
      const p = this._p.copy(startPos);
      const v = this._v.copy(initVel);
      pts[0].copy(p);
      let count = 1;
      const g = -9.6;
      const stepDt = 0.022;

      const cupWorld = cupGroup.position;
      const cupMouthY = cupWorld.y + CUP_HEIGHT;
      const cupLiqY = cupWorld.y + CUP_INNER_BOTTOM + Math.max(0.04, (brew.waterMl / 220) * MAX_LIQUID_H);

      const tastingWorld = tastingGroup.position;
      const tastingMouthY = tastingWorld.y + 0.542;
      const tastingLiqY = tastingWorld.y + 0.102 + (brew.tastingMl / 165) * 0.38;

      const incenseTipW = incenseTipAnchor.getWorldPosition(this._incenseTipW);

      for (let i = 0; i < 36; i++) {
        v.y += g * stepDt;
        p.addScaledVector(v, stepDt);
        pts[count++].copy(p);

        if (excludeId !== 'cup') {
          const dCup = Math.hypot(p.x - cupWorld.x, p.z - cupWorld.z);
          if (dCup < CUP_R_TOP - 0.03 && p.y <= cupMouthY && p.y >= cupWorld.y) {
            if (p.y <= cupLiqY + 0.03) {
              this._hitPos.copy(p);
              this._localXZ.set(p.x - cupWorld.x, p.z - cupWorld.z);
              return this._pack('cup', count);
            }
          }
        }

        if (excludeId !== 'tastingCup') {
          const dTast = Math.hypot(p.x - tastingWorld.x, p.z - tastingWorld.z);
          if (dTast < 0.43 && p.y <= tastingMouthY && p.y >= tastingWorld.y) {
            if (p.y <= tastingLiqY + 0.03) {
              this._hitPos.copy(p);
              return this._pack('tastingCup', count);
            }
          }
        }

        for (const pet of teaPets) {
          const petCenterY = pet.basePos.y + 0.24;
          const dPet = Math.hypot(p.x - pet.basePos.x, p.z - pet.basePos.z);
          if (dPet < 0.36 && p.y <= petCenterY + 0.18 && p.y >= pet.basePos.y) {
            this._hitPos.copy(p);
            return this._pack('pet', count, pet);
          }
        }

        const dWaste = Math.hypot(p.x - WASTE_POS.x, p.z - WASTE_POS.z);
        if (dWaste < 0.42 && p.y <= WASTE_POS.y + 0.40 && p.y >= WASTE_POS.y) {
          this._hitPos.set(p.x, WASTE_POS.y + 0.20, p.z);
          return this._pack('waste', count);
        }

        if (state.incenseLit && p.distanceTo(incenseTipW) < 0.20) {
          this._hitPos.copy(p);
          return this._pack('incense', count);
        }

        const inTray = Math.abs(p.x - TRAY_CENTER_X) < (TRAY_W * 0.5 - 0.12) && Math.abs(p.z - TRAY_CENTER_Z) < (TRAY_D * 0.5 - 0.12);
        if (inTray && p.y <= TRAY_TOP_Y + 0.01) {
          p.y = TRAY_TOP_Y + 0.01;
          pts[count - 1].copy(p);
          this._hitPos.copy(p);
          return this._pack('tray', count);
        }

        if (p.y <= MAT_TOP_Y + 0.01) {
          p.y = MAT_TOP_Y + 0.01;
          pts[count - 1].copy(p);
          this._hitPos.copy(p);
          return this._pack('table', count);
        }
      }
      this._hitPos.copy(p);
      return this._pack('table', count);
    }
  };

  /* ============================================================================
     7. INTERACTION STATE, INPUT HANDLERS & TASTING NOTE
     ============================================================================ */
  const state = {
    inkModeTarget: 0,
    orbitYaw: 0.14,
    orbitPitch: 0.42,
    orbitDist: 7.45,
    camTarget: new THREE.Vector3(0.05, 0.48, 0.08),
    isOrbiting: false,
    pointerX: 0, pointerY: 0,
    lastClientX: 0, lastClientY: 0,
    downClientX: 0, downClientY: 0, downTime: 0,
    pendingClickActor: null,
    lidWasOpenOnDown: false,
    hoveredActorId: null,
    stoveIgniteProgress: 0,
    incenseIgniteProgress: 0,
    igniterLit: false,
    incenseLit: false,
    keys: {},
    rippleEnergy: 0, swirlVel: 0, foamLevel: 0,
    splashTimer: 0, lastDropTime: 0,
    thermoReading: 22.0,
  };

  const cursorMeter = document.getElementById('cursor-meter');
  const noteOverlay = document.getElementById('note-overlay');
  const toastEl = document.getElementById('toast-banner');
  const helpCard = document.getElementById('help-card');

  let toastTimer = null;
  function showToast(msg, ms = 1650) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  function selectTeaFromCaddy(teaId) {
    const prevOpen = caddyActors[teaId].open;
    for (const k of Object.keys(caddyActors)) caddyActors[k].open = (k === teaId && !prevOpen);
    if (brew.dryGrams > 0.05 && brew.teaId !== teaId) {
      sound.playModalStrike('ceramic', caddyActors[teaId].group.position, 0.65, 0.88);
      showToast('清杯后可换茶');
      return;
    }
    brew.switchTea(teaId);
    syncLeafAppearance(teaId);
    scoopDryLeavesMat.color.setHex(TEAS[teaId].leafDryHex);
    sound.playModalStrike('ceramic', caddyActors[teaId].group.position, 0.85, 1.08);
    showToast(TEAS[teaId].name);
  }

  function toggleKettleLidQuick() {
    if (brew.kettleLidOpen) {
      kettleGroup.attach(kettleLidGroup);
      actors.kettleLid.targetPos.copy(KETTLE_LID_CLOSED_POS);
      actors.kettleLid.targetRot.set(0, 0, 0);
      actors.kettleLid.surface = 'kettleMouth';
      brew.kettleLidOpen = false;
      sound.playModalStrike('stone', kettleGroup.position, 0.85, 1.18);
    } else {
      scene.attach(kettleLidGroup);
      const sideX = kettleGroup.position.x - 0.72;
      const sideZ = kettleGroup.position.z + 0.52;
      const drop = SupportSurfaceResolver.resolve('kettleLid', sideX, sideZ);
      actors.kettleLid.targetPos.set(drop.x, drop.y + actors.kettleLid.baseOffsetY, drop.z);
      actors.kettleLid.targetRot.set(0, 0, 0);
      actors.kettleLid.surface = drop.surface;
      brew.kettleLidOpen = true;
      sound.playModalStrike('stone', kettleGroup.position, 0.72, 1.38);
    }
  }

  function resetTeaTable() {
    hand.release();
    brew.reset(brew.teaId, brew.ambientKey);
    state.igniterLit = false;
    state.incenseLit = false;
    state.stoveIgniteProgress = 0;
    state.incenseIgniteProgress = 0;
    state.thermoReading = brew.ambientTemp;

    kettleGroup.attach(kettleLidGroup);
    actors.kettle.targetPos.copy(KETTLE_REST_POS);
    actors.kettle.targetRot.set(0, -0.22, 0);
    actors.kettle.surface = 'stove';

    actors.kettleLid.targetPos.copy(KETTLE_LID_CLOSED_POS);
    actors.kettleLid.targetRot.set(0, 0, 0);
    actors.kettleLid.surface = 'kettleMouth';

    actors.cup.targetPos.copy(CUP_REST_POS);
    actors.cup.targetRot.set(0, 0, 0);
    actors.cup.surface = 'coaster';

    actors.tastingCup.targetPos.copy(TASTING_POS);
    actors.tastingCup.targetRot.set(0, 0, 0);
    actors.tastingCup.surface = 'saucer';

    actors.scoop.targetPos.copy(SCOOP_REST_POS);
    actors.scoop.targetRot.set(0, -0.28, 0);
    actors.scoop.surface = 'mat';

    actors.igniter.targetPos.copy(IGNITER_REST_POS);
    actors.igniter.targetRot.set(0, -0.14, 0);
    actors.igniter.surface = 'mat';

    actors.thermometer.targetPos.copy(THERMO_REST_POS);
    actors.thermometer.targetRot.copy(THERMO_REST_ROT);
    actors.thermometer.surface = 'cloth';

    for (const k of Object.keys(caddyActors)) caddyActors[k].open = false;
    leaves.forEach(l => { l.active = false; l.mesh.visible = false; });
    for (const pet of teaPets) { pet.heat = 0; pet.wetness = 0; pet.happyPhase = 0; }
    sound.playCeramicChime(520);
    showToast('已重整茶席');
  }

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();

  function updatePointerNDC(e) {
    const box = renderer.domElement.getBoundingClientRect();
    state.pointerX = ((e.clientX - box.left) / Math.max(1, box.width)) * 2 - 1;
    state.pointerY = -((e.clientY - box.top) / Math.max(1, box.height)) * 2 + 1;
    pointerNDC.set(state.pointerX, state.pointerY);
    cursorMeter.style.left = `${e.clientX}px`;
    cursorMeter.style.top = `${e.clientY}px`;
  }

  listen(wrap, 'contextmenu', (e) => e.preventDefault());

  listen(wrap, 'pointerdown', (e) => {
    if (!e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    if (assist) { releaseInputs(); return; }
    wrap.focus({ preventScroll: true });
    wrap.setPointerCapture(e.pointerId);
    sound.init();
    updatePointerNDC(e);
    state.lastClientX = e.clientX;
    state.lastClientY = e.clientY;
    state.downClientX = e.clientX;
    state.downClientY = e.clientY;
    state.downTime = performance.now();

    if (e.button === 2) {
      state.isOrbiting = true;
      wrap.classList.add('orbiting');
      return;
    }
    if (e.button !== 0) return;

    raycaster.setFromCamera(pointerNDC, camera);

    // 1. Freely grabbable actors
    const grabHits = raycaster.intersectObjects(allGrabbableHitMeshes, false);
    if (grabHits.length > 0) {
      const actorId = grabHits[0].object.userData.actorId;
      const actor = actors[actorId];
      pickup = oneHand.checked && ['scoop', 'kettle', 'cup', 'igniter'].includes(actor.id)
        ? { surface: actor.surface } : null;
      state.pendingClickActor = actorId;
      state.lidWasOpenOnDown = brew.kettleLidOpen;
      hand.grab(actor);
      hand.updateFromRay(raycaster.ray, pointerNDC);
      return;
    }

    // 2. Tea Caddies
    const caddyHits = raycaster.intersectObjects(caddyHitMeshes, false);
    if (caddyHits.length > 0) {
      const tid = caddyHits[0].object.userData.teaId;
      if (tid) selectTeaFromCaddy(tid);
      return;
    }

    // 3. Stove (click to extinguish if lit)
    if (raycaster.intersectObjects([ventDoor, stoveBody, emberBed], false).length > 0) {
      if (brew.stoveLit) {
        brew.stoveLit = false;
        sound.playModalStrike('stone', STOVE_POS, 0.82, 0.85);
        showToast('炭火已熄');
      }
      return;
    }

    // 4. Incense (click to extinguish if lit)
    if (raycaster.intersectObjects([incenseStick, incenseEmber, incenseDish], false).length > 0) {
      if (state.incenseLit) {
        state.incenseLit = false;
        showToast('沉香已熄');
      }
      return;
    }

    // 5. Tea Pets (friendly pat)
    for (const pet of teaPets) {
      if (raycaster.intersectObjects(pet.hitMeshes, false).length > 0) {
        pet.happyPhase = 1.0;
        sound.playPetChirp(pet.basePos);
        return;
      }
    }
  });

  listen(wrap, 'pointermove', (e) => {
    if (!e.isPrimary || assist) return;
    updatePointerNDC(e);
    const dx = e.clientX - state.lastClientX;
    const dy = e.clientY - state.lastClientY;
    state.lastClientX = e.clientX;
    state.lastClientY = e.clientY;

    if (state.isOrbiting) {
      state.orbitYaw -= dx * 0.0062;
      state.orbitPitch = THREE.MathUtils.clamp(state.orbitPitch + dy * 0.0046, 0.14, 1.08);
      return;
    }

    if (hand.heldActor) {
      raycaster.setFromCamera(pointerNDC, camera);
      hand.updateFromRay(raycaster.ray, pointerNDC);
      if (hand.heldActor.id === 'scoop') {
        hand.lateralShake = Math.min(2.5, hand.lateralShake + Math.abs(dx) * 0.025);
      }
      return;
    }

    raycaster.setFromCamera(pointerNDC, camera);
    const h = raycaster.intersectObjects(allGrabbableHitMeshes, false);
    const hid = h.length > 0 ? h[0].object.userData.actorId : null;
    state.hoveredActorId = hid;
    wrap.classList.toggle('hover-prop', !!hid);
  });

  listen(wrap, 'pointerup', (e) => {
    if (!e.isPrimary) return;
    if (e.button === 2) {
      state.isOrbiting = false;
      wrap.classList.remove('orbiting');
      return;
    }
    if (e.button === 0 && hand.heldActor) {
      const movedPx = Math.hypot(e.clientX - state.downClientX, e.clientY - state.downClientY);
      const heldMs = performance.now() - state.downTime;
      const isShortClick = movedPx < 6 && heldMs < 230;
      const clickedId = hand.heldActor.id;
      if (movedPx >= 6 && beginAssist(e)) return;

      if (isShortClick && clickedId === 'kettleLid') {
        hand.heldActor = null;
        wrap.classList.remove('grabbing');
        hideAimGuide();
        if (!state.lidWasOpenOnDown) {
          const sideX = kettleGroup.position.x - 0.72;
          const sideZ = kettleGroup.position.z + 0.52;
          const drop = SupportSurfaceResolver.resolve('kettleLid', sideX, sideZ);
          actors.kettleLid.targetPos.set(drop.x, drop.y + actors.kettleLid.baseOffsetY, drop.z);
          actors.kettleLid.targetRot.set(0, 0, 0);
          actors.kettleLid.surface = drop.surface;
          sound.playModalStrike(drop.material, actors.kettleLid.targetPos, 0.72, 1.15);
        } else {
          toggleKettleLidQuick();
        }
        state.pendingClickActor = null;
        return;
      }

      if (isShortClick && clickedId === 'tastingCup' && brew.tastingMl > 8) {
        hand.release();
        sound.playModalStrike('ceramic', tastingGroup.position, 0.78, 1.15);
        openTastingNote();
        state.pendingClickActor = null;
        return;
      }

      if (isShortClick && clickedId === 'kettle' && brew.kettleWaterMl < 40) {
        hand.release();
        brew.refillKettle(550);
        sound.playModalStrike('stone', kettleGroup.position, 0.75, 0.92);
        showToast('已补泉水');
        state.pendingClickActor = null;
        return;
      }

      hand.release();
      state.pendingClickActor = null;
    }
  });

  listen(wrap, 'wheel', (e) => {
    if (document.activeElement !== wrap || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (hand.heldActor && hand.heldActor.canPour) {
      if (assist) return;
      pickup = null;
      hand.adjustTilt(Math.sign(e.deltaY) * 0.12);
    } else if (!hand.heldActor) {
      state.orbitDist = THREE.MathUtils.clamp(state.orbitDist + e.deltaY * 0.0042, 3.8, 9.8);
    }
  }, { passive: false });

  listen(window, 'keydown', (e) => {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape' && noteOverlay.classList.contains('open')) {
      closeNote();
      return;
    }
    if (e.code === 'Escape' && helpCard.classList.contains('open')) {
      helpCard.classList.remove('open');
      document.getElementById('btn-help').classList.remove('active');
      wrap.focus({ preventScroll: true });
      return;
    }
    if (document.activeElement !== wrap || noteOverlay.classList.contains('open')) return;
    if (['ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (assist) {
      if (e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); releaseInputs(); }
      return;
    }
    if (['Space','KeyF','KeyE','KeyQ'].includes(e.code)) pickup = null;
    state.keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'KeyF') {
      e.preventDefault();
      hand.setTrigger(true);
    }
    if (e.code === 'Escape') hand.release();
    if (e.code === 'KeyR') {
      sound.init();
      const added = brew.refillKettle(550);
      if (added > 1) {
        sound.playCeramicChime(480);
        showToast('已补泉水');
      }
    }
  });

  listen(wrap, 'keyup', (e) => {
    state.keys[e.code] = false;
    if (e.code === 'Space' || e.code === 'KeyF') {
      hand.setTrigger(false);
    }
  });

  // Top HUD controls
  document.querySelectorAll('.amb-btn').forEach(btn => {
    listen(btn, 'click', (e) => {
      sound.init();
      const amb = e.currentTarget.dataset.amb;
      brew.setAmbient(amb);
      document.querySelectorAll('.amb-btn').forEach(b => b.classList.toggle('active', b === e.currentTarget));
      sound.playCeramicChime(500);
      showToast(AMBIENT_PRESETS[amb].label);
    });
  });

  listen(document.getElementById('mode-cinema'), 'click', (e) => {
    state.inkModeTarget = 0;
    e.currentTarget.classList.add('active');
    document.getElementById('mode-ink').classList.remove('active');
    document.body.classList.remove('ink-mode');
  });
  listen(document.getElementById('mode-ink'), 'click', (e) => {
    state.inkModeTarget = 1;
    e.currentTarget.classList.add('active');
    document.getElementById('mode-cinema').classList.remove('active');
    document.body.classList.add('ink-mode');
  });
  listen(document.getElementById('btn-sound'), 'click', (e) => {
    sound.init();
    sound.setEnabled(!sound.enabled);
    e.currentTarget.textContent = sound.enabled ? '🔊' : '🔇';
  });
  listen(document.getElementById('btn-bgm'), 'click', (e) => {
    sound.init();
    sound.setBgmEnabled(!sound.bgmEnabled);
    e.currentTarget.classList.toggle('active', sound.bgmEnabled);
    showToast(sound.bgmEnabled ? '竹风古琴开' : '仅保留拟音');
  });
  listen(document.getElementById('btn-reset'), 'click', () => {
    sound.init();
    resetTeaTable();
  });
  listen(document.getElementById('btn-help'), 'click', (e) => {
    const open = helpCard.classList.toggle('open');
    e.currentTarget.classList.toggle('active', open);
  });

  listen(oneHand, 'change', () => {
    helpCard.classList.remove('open');
    document.getElementById('btn-help').classList.remove('active');
    wrap.focus({ preventScroll: true });
    showToast(oneHand.checked ? '单手倾倒 · 拖到杯口松手' : '已恢复手动倾倒');
  });

  function openTastingNote() {
    const report = brew.tastingSnapshot || brew.evaluate();
    const preview = !brew.tastingSnapshot;
    noteOverlay.toggleAttribute('data-preview', preview);
    document.getElementById('note-context').textContent = preview
      ? '当前为预览。将茶汤倒入品茗杯并放下冲泡杯，即可记录这一泡。'
      : '风味及成分数值为教学模拟，仅供趋势比较。';
    document.getElementById('note-next-steep').disabled = preview || report.steepIndex !== brew.steepIndex;
    document.getElementById('note-tea-name').textContent = `${report.teaName} · 第 ${report.steepIndex} 泡`;
    const tempReveal = report.totalMl > 0 ? `${report.initTemp.toFixed(1)}℃` : '未注水';
    document.getElementById('note-meta').textContent = `节气 ${report.ambientLabel} · 投茶 ${report.grams.toFixed(1)}g · 水量 ${report.totalMl}ml · 模拟入水温度 ${tempReveal} · 浸泡 ${report.steepSec} 秒`;
    document.getElementById('note-tags').innerHTML = report.tags.map(t => `<span class="craft-tag ${t.cls}">${t.text}</span>`).join('');
    const renderBars = (list) => list.map(item => `
      <div class="bar-row"><span>${item.label}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${item.val}%;background:${item.color}"></div></div>
      <span style="text-align:right;color:var(--ink-soft)">${item.val}</span></div>`).join('');
    document.getElementById('flavor-bars').innerHTML = renderBars(report.flavors);
    document.getElementById('chem-bars').innerHTML = renderBars(report.chems);
    document.getElementById('note-diagnosis').textContent = report.diagnosis;
    document.getElementById('note-quote').textContent = report.quote;
    noteOverlay.classList.add('open');
    document.getElementById('note-close').focus({ preventScroll: true });
  }

  function closeNote() {
    noteOverlay.classList.remove('open');
    wrap.focus({ preventScroll: true });
  }

  listen(document.getElementById('btn-note'), 'click', () => { sound.init(); openTastingNote(); });
  listen(document.getElementById('note-close'), 'click', () => closeNote());
  listen(noteOverlay, 'click', (e) => { if (e.target === noteOverlay) closeNote(); });
  listen(document.getElementById('note-next-steep'), 'click', () => {
    closeNote();
    brew.startNextSteep(true);
    leaves.forEach(l => { if (l.active) { l.pos.y = 0.04 + Math.random() * 0.14; l.hydration = 1.0; } });
    showToast('续泡下一道');
  });
  listen(document.getElementById('note-new-brew'), 'click', () => {
    closeNote();
    brew.clearTea();
    leaves.forEach(l => { l.active = false; l.mesh.visible = false; });
    showToast('已清杯');
  });

  /* ============================================================================
     8. MAIN REAL-TIME PHYSICS, THERMAL BOILING, IGNITION & RENDER LOOP
     ============================================================================ */
  const clock = new THREE.Clock();
  const tmpV1 = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpV3 = new THREE.Vector3();
  const tmpV4 = new THREE.Vector3();
  const tmpV5 = new THREE.Vector3();
  const _colInkBg = new THREE.Color(0xe6decb);
  const _colInkDesk = new THREE.Color(0xd8ccb8);
  const _colEmberHot = new THREE.Color(0x9a2c10);
  const _colLiquor = new THREE.Color();
  const _colDeep = new THREE.Color();
  const _colCaustic = new THREE.Color();

  function syncDynamicShadow(shadowMesh, objPos, baseOffsetY, restSurfaceY, maxOpacity = 0.48) {
    if (!shadowMesh) return;
    const bottomY = objPos.y - baseOffsetY;
    const heightAbove = Math.max(0, bottomY - restSurfaceY);
    const fade = THREE.MathUtils.clamp(1.0 - heightAbove * 1.15, 0.0, 1.0);
    shadowMesh.position.set(objPos.x, restSurfaceY + 0.003, objPos.z);
    const spread = 1.0 + heightAbove * 0.55;
    shadowMesh.scale.set(spread, spread, 1);
    shadowMesh.material.opacity = fade * maxOpacity;
  }

  let frameId;
  function animate() {
    frameId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    sharedUniforms.uTime.value += dt;
    const now = sharedUniforms.uTime.value;

    stepAssist(dt);
    // --- 8.1 Keyboard Continuous Pour Tilt (Q/E or hold Space for pouring) & Hold Height (W/S) ---
    if (hand.heldActor) {
      if (state.keys['KeyE']) hand.adjustTilt(1.30 * dt);
      if (state.keys['KeyQ']) hand.adjustTilt(-1.40 * dt);
      if (state.keys['KeyW'] || state.keys['ArrowUp']) hand.adjustLift(0.95 * dt);
      if (state.keys['KeyS'] || state.keys['ArrowDown']) hand.adjustLift(-0.95 * dt);

      // Holding Space while holding kettle/cup smoothly tilts to pour (easy single-key pouring!)
      if ((hand.heldActor.id === 'kettle' || hand.heldActor.id === 'cup' || hand.heldActor.id === 'tastingCup') &&
          (state.keys['Space'] || (assist && assist.elapsed > 0.32))) {
        hand.tiltAngle = THREE.MathUtils.lerp(hand.tiltAngle, hand.heldActor.maxTilt * 0.68, dt * 6.5);
      }

      // Re-evaluate exact spatial drag target every frame so W/S or camera motion stays 1:1 locked
      if (!hand.xrMode) {
        raycaster.setFromCamera(pointerNDC, camera);
        hand.updateFromRay(raycaster.ray, pointerNDC);
      }
    }

    // --- 8.2 Step Thermodynamics & Tea Extraction Core ---
    brew.step(dt);

    // --- 8.3 Camera Orbit & Aesthetic Ink Transition ---
    sharedUniforms.uInkMode.value = THREE.MathUtils.lerp(sharedUniforms.uInkMode.value, state.inkModeTarget, dt * 4.5);
    const ink = sharedUniforms.uInkMode.value;
    scene.background.setHex(0x281e17).lerp(_colInkBg, ink);
    scene.fog.color.copy(scene.background);
    deskMat.color.setHex(0xffffff).lerp(_colInkDesk, ink * 0.65);

    const camX = state.camTarget.x + Math.sin(state.orbitYaw) * Math.cos(state.orbitPitch) * state.orbitDist;
    const camY = state.camTarget.y + Math.sin(state.orbitPitch) * state.orbitDist;
    const camZ = state.camTarget.z + Math.cos(state.orbitYaw) * Math.cos(state.orbitPitch) * state.orbitDist;
    camera.position.lerp(tmpV1.set(camX, camY, camZ), dt * 7.5);
    camera.lookAt(state.camTarget);

    const mp = moteGeo.attributes.position;
    for (let i = 0; i < moteCount; i++) {
      mp.setY(i, mp.getY(i) + Math.sin(now * 0.5 + motePhases[i]) * 0.0007);
      mp.setX(i, mp.getX(i) + Math.cos(now * 0.35 + motePhases[i]) * 0.0005);
    }
    mp.needsUpdate = true;

    // --- 8.4 Charcoal Stove Fire, Embers, Sparks & Incense Glow ---
    const fire = brew.stoveHeat;
    const pulse = 0.90 + Math.sin(now * 5.8) * 0.10;
    stoveGlowLight.intensity = fire * 1.95 * pulse;
    emberMat.emissiveIntensity = fire * 2.2 * pulse;
    emberMat.color.setHex(0x241e1b).lerp(_colEmberHot, fire);
    charcoalMat.emissiveIntensity = fire * 1.75 * pulse;
    ventDoorMat.emissiveIntensity = fire * 1.45 * pulse;

    for (const sp of stoveSparks) {
      if (fire < 0.25) { sp.mesh.visible = false; continue; }
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.age = 0;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 0.24;
        sp.mesh.position.set(STOVE_POS.x + Math.cos(a) * r, STOVE_POS.y + 0.46, STOVE_POS.z + Math.sin(a) * r);
        sp.vx = (Math.random() - 0.5) * 0.14;
        sp.vz = (Math.random() - 0.5) * 0.14;
      }
      const u = sp.age / sp.life;
      sp.mesh.visible = true;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.position.y += (0.35 + fire * 0.28) * dt;
      sp.mesh.material.opacity = Math.sin(u * Math.PI) * fire * 0.85;
    }

    if (state.incenseLit) {
      incenseEmberMat.emissiveIntensity = 1.65 + Math.sin(now * 4.5) * 0.35;
      incenseEmberMat.color.setHex(0x7a3418);
    } else {
      incenseEmberMat.emissiveIntensity = 0.0;
      incenseEmberMat.color.setHex(0x3a2a1e);
    }

    if (state.igniterLit) {
      flameOuter.visible = true;
      flameInner.visible = true;
      const flick = 0.88 + Math.sin(now * 26.0) * 0.12 + Math.cos(now * 39.0) * 0.06;
      flameOuter.scale.set(0.95 + Math.sin(now * 19) * 0.08, flick, 0.95 + Math.cos(now * 21) * 0.08);
      flameInner.scale.set(0.95, 0.9 + Math.sin(now * 31) * 0.12, 0.95);
      igniterTipMat.emissiveIntensity = 1.6;
      flameLight.intensity = 1.15 * flick;

      igniterGroup.updateMatrixWorld();
      const flameWorld = igniterFlameAnchor.getWorldPosition(tmpV1);

      incenseGroup.updateMatrixWorld();
      const incTipW = incenseTipAnchor.getWorldPosition(tmpV2);
      if (!state.incenseLit && flameWorld.distanceTo(incTipW) < 0.45) {
        state.incenseIgniteProgress += dt;
        if (state.incenseIgniteProgress >= 0.28) {
          state.incenseLit = true;
          state.incenseIgniteProgress = 0;
          sound.playIgniteWhoosh(incTipW);
          showToast('香起 · 琴鸣');
        }
      } else {
        state.incenseIgniteProgress = Math.max(0, state.incenseIgniteProgress - dt);
      }

      const stoveCenter = tmpV3.set(STOVE_POS.x, STOVE_POS.y + 0.48, STOVE_POS.z);
      if (!brew.stoveLit && Math.hypot(flameWorld.x - stoveCenter.x, flameWorld.z - stoveCenter.z) < 0.72 && flameWorld.y < STOVE_POS.y + 1.40) {
        state.stoveIgniteProgress += dt;
        if (state.stoveIgniteProgress >= 0.35) {
          brew.stoveLit = true;
          state.stoveIgniteProgress = 0;
          sound.playIgniteWhoosh(STOVE_POS);
          showToast('已点炭炉');
        }
      } else {
        state.stoveIgniteProgress = Math.max(0, state.stoveIgniteProgress - dt);
      }
    } else {
      flameOuter.visible = false;
      flameInner.visible = false;
      igniterTipMat.emissiveIntensity = 0.0;
      flameLight.intensity = 0.0;
    }

    // --- 8.5 Animate Caddy Lids ---
    for (const k of Object.keys(caddyActors)) {
      const ca = caddyActors[k];
      ca.lidGroup.position.lerp(ca.open ? ca.lidOpen : ca.lidClosed, dt * 8);
      ca.lidGroup.rotation.x = THREE.MathUtils.lerp(ca.lidGroup.rotation.x, ca.open ? 0.12 : 0.0, dt * 8);
    }

    // --- 8.6 Update All Freely Movable Sandbox Actors ---
    for (const actor of Object.values(actors)) {
      const isHeld = hand.heldActor === actor;

      if (actor.id === 'kettleLid' && !brew.kettleLidOpen && !isHeld) {
        const rat = brew.lidRattleIntensity;
        const liftY = rat > 0.05 ? (Math.abs(Math.sin(now * 26.0)) * 0.022 + Math.abs(Math.cos(now * 41.0)) * 0.012) * rat : 0;
        const rockZ = rat > 0.05 ? Math.sin(now * 31.0) * 0.075 * rat : 0;
        const rockX = rat > 0.05 ? Math.cos(now * 23.0) * 0.055 * rat : 0;
        kettleLidGroup.position.lerp(tmpV1.set(KETTLE_LID_CLOSED_POS.x, KETTLE_LID_CLOSED_POS.y + liftY, KETTLE_LID_CLOSED_POS.z), dt * 22);
        kettleLidGroup.rotation.set(rockX, 0, rockZ);
        kettleLidShadow.material.opacity = 0;
        continue;
      }

      if (isHeld) {
        actor.group.position.lerp(hand.desiredPos, dt * 15);

        if (actor.id === 'kettle' || actor.id === 'cup' || actor.id === 'tastingCup') {
          actor.group.rotation.x = THREE.MathUtils.lerp(actor.group.rotation.x, 0.0, dt * 11);
          actor.group.rotation.y = THREE.MathUtils.lerp(actor.group.rotation.y, actor.holdRotY, dt * 11);
          actor.group.rotation.z = THREE.MathUtils.lerp(actor.group.rotation.z, -hand.tiltAngle, dt * 12);
        } else if (actor.id === 'scoop') {
          const extraTilt = hand.triggerPressed ? 0.56 : 0.0;
          const wiggle = (hand.triggerPressed || hand.tiltAngle > 0.25) ? Math.sin(now * 24) * 0.024 : 0;
          actor.group.position.y += wiggle;
          actor.group.rotation.x = THREE.MathUtils.lerp(actor.group.rotation.x, 0.0, dt * 11);
          actor.group.rotation.y = THREE.MathUtils.lerp(actor.group.rotation.y, actor.holdRotY, dt * 11);
          actor.group.rotation.z = THREE.MathUtils.lerp(actor.group.rotation.z, Math.min(0.85, hand.tiltAngle + extraTilt), dt * 12);
        } else if (actor.id === 'igniter') {
          actor.group.rotation.x = THREE.MathUtils.lerp(actor.group.rotation.x, 0.0, dt * 11);
          actor.group.rotation.y = THREE.MathUtils.lerp(actor.group.rotation.y, -0.14, dt * 11);
          actor.group.rotation.z = THREE.MathUtils.lerp(actor.group.rotation.z, 0.36, dt * 11);
        } else if (actor.id === 'thermometer') {
          const faceCamYaw = Math.atan2(camera.position.x - actor.group.position.x, camera.position.z - actor.group.position.z);
          actor.group.rotation.x = THREE.MathUtils.lerp(actor.group.rotation.x, -0.18, dt * 11);
          actor.group.rotation.y = THREE.MathUtils.lerp(actor.group.rotation.y, faceCamYaw, dt * 11);
          actor.group.rotation.z = THREE.MathUtils.lerp(actor.group.rotation.z, 0.0, dt * 11);
        } else {
          actor.group.rotation.x = THREE.MathUtils.lerp(actor.group.rotation.x, 0.0, dt * 11);
          actor.group.rotation.z = THREE.MathUtils.lerp(actor.group.rotation.z, 0.0, dt * 11);
        }

        updateAimGuide(hand.aimPt, hand.aimSurfaceY, hand.lockedTarget);
      } else {
        actor.group.position.lerp(actor.targetPos, dt * 10);
        actor.group.rotation.x = THREE.MathUtils.lerp(actor.group.rotation.x, actor.targetRot.x, dt * 10);
        actor.group.rotation.y = THREE.MathUtils.lerp(actor.group.rotation.y, actor.targetRot.y, dt * 10);
        actor.group.rotation.z = THREE.MathUtils.lerp(actor.group.rotation.z, actor.targetRot.z, dt * 10);
      }

      if (actor.shadow) {
        const surf = SupportSurfaceResolver.getSurfaceHeightAt(actor.group.position.x, actor.group.position.z);
        if (actor.id === 'kettle' && brew.kettleOnStove && !isHeld) {
          actor.shadow.material.opacity = 0;
        } else if (actor.id === 'cup' && actor.surface === 'coaster' && !isHeld) {
          actor.shadow.material.opacity = 0;
        } else if (actor.id === 'tastingCup' && actor.surface === 'saucer' && !isHeld) {
          actor.shadow.material.opacity = 0;
        } else {
          syncDynamicShadow(actor.shadow, actor.group.position, actor.baseOffsetY, surf.y, 0.44);
        }
      }
    }

    if (!hand.heldActor) hideAimGuide();

    // Kettle internal water level & adaptive cavity radius (P0-4 carved hollow interior)
    const kFill = brew.kettleWaterMl / brew.kettleMaxMl;
    kettleWaterDisc.visible = brew.kettleWaterMl > 8;
    const kWaterY = THREE.MathUtils.lerp(-0.32, 0.215, kFill);
    const kWaterR = kettleInnerRadiusAtY(kWaterY);
    kettleWaterDisc.position.y = kWaterY;
    kettleWaterDisc.scale.set(kWaterR, kWaterR, 1);
    const kBubInten = brew.kettleWaterMl > 15 ? THREE.MathUtils.clamp((brew.kettleTemp - 72) / 28, 0, 1) : 0;
    for (const b of kettleBubbles) {
      if (kBubInten <= 0.02 || !brew.kettleLidOpen) { b.mesh.visible = false; continue; }
      b.mesh.visible = true;
      const cyc = ((now * (1.8 + kBubInten * 3.8) + b.phase) % 1.0);
      b.mesh.position.y = kWaterY + 0.006;
      const sc = 0.5 + cyc * (0.9 + kBubInten * 1.1);
      b.mesh.scale.set(sc, sc, 1);
      b.mesh.material.opacity = Math.sin(cyc * Math.PI) * kBubInten * 0.55;
    }

    // --- 8.7 Unified Parabolic Pouring & 3D Collision Settlement ---
    let isPouringWater = false;
    let pourHeightNorm = 0.35;
    let pourHitSurface = 'cup';
    let pourImpactPos = null;
    let pourFillNorm = brew.waterMl / 220;
    streamMesh.visible = false;
    cursorMeter.classList.remove('show', 'probe-live');

    const held = hand.heldActor;

    // A. Bamboo Tea Scoop leaf dropping
    if (held && held.id === 'scoop') {
      scoopGroup.updateMatrixWorld();
      const scoopTipW = scoopGroup.localToWorld(tmpV4.set(-0.32, 0.04, 0));
      const overCup = Math.hypot(scoopTipW.x - cupGroup.position.x, scoopTipW.z - cupGroup.position.z) < 0.56
        && scoopTipW.y > cupGroup.position.y + CUP_HEIGHT - 0.12;
      const activeShake = hand.triggerPressed || hand.tiltAngle > actors.scoop.pourThreshold;
      if (activeShake && overCup && brew.dryGrams < 8.0) {
        const interval = hand.lateralShake > 0.35 ? 0.068 : 0.145;
        if (now - state.lastDropTime > interval) {
          state.lastDropTime = now;
          hand.lateralShake = Math.max(0, hand.lateralShake - 0.35);
          spawnLeafDrop(scoopTipW, brew.teaId);
          brew.addTea(0.18);
          sound.playLeafTap(cupGroup.position);
        }
        cursorMeter.textContent = `${brew.dryGrams.toFixed(1)} g`;
        cursorMeter.classList.add('show');
      }
    }

    // B. Stoneware Kettle Parabolic Pouring
    let receivedWater = false;
    if (held && held.id === 'kettle') {
      const tilt = hand.tiltAngle;
      const excess = tilt - actors.kettle.pourThreshold;
      if (excess > 0 && brew.kettleWaterMl > 1.5) {
        kettleGroup.updateMatrixWorld();
        const startPos = spoutTipAnchor.getWorldPosition(tmpV4);
        const spoutDir = tmpV5.set(1, 0.08, 0).applyQuaternion(kettleGroup.quaternion).normalize();
        const speed = 0.85 + excess * 1.45;
        const initVel = spoutDir.multiplyScalar(speed);
        const res = PourCollisionSystem.solve(startPos, initVel, 'kettle');

        isPouringWater = true;
        pourHitSurface = res.hit;
        pourImpactPos = res.pos;
        pourFillNorm = res.hit === 'tastingCup' ? (brew.tastingMl / 165) : (brew.waterMl / 220);
        const flowMlPerSec = 42 + excess * 56;
        const dropH = Math.max(0.1, startPos.y - res.pos.y);
        pourHeightNorm = THREE.MathUtils.clamp((dropH - 0.25) / 1.15, 0, 1);

        updateStreamFromPoints(res.pts, res.count, THREE.MathUtils.lerp(0.024, 0.016, pourHeightNorm), 0xf2faf8, 0.75);

        if (res.hit === 'cup') {
          const absR = Math.hypot(res.localXZ.x, res.localXZ.y);
          const zone = absR > 0.20 ? 'wall' : (absR > 0.08 ? 'circle' : 'center');
          const added = brew.addWater(flowMlPerSec * dt, pourHeightNorm, zone, true);
          if (added > 0) {
            receivedWater = true;
            liquidUniforms.uImpactXZ.value.copy(res.localXZ);
            state.rippleEnergy = Math.min(1.0, state.rippleEnergy + dt * (2.4 + pourHeightNorm * 2.2));
            state.swirlVel = Math.min(5.0, state.swirlVel + dt * (zone === 'wall' ? 5.2 : 2.6 + pourHeightNorm * 2.8));
            state.foamLevel = Math.min(1.0, state.foamLevel + dt * (0.2 + pourHeightNorm * 0.85));
          }
          cursorMeter.textContent = `${Math.round(brew.waterMl)} ml`;
          cursorMeter.classList.add('show');
        } else if (res.hit === 'pet') {
          brew.consumeKettleWater(flowMlPerSec * dt);
          const pet = res.pet;
          const heatRate = THREE.MathUtils.clamp((brew.kettleTemp - 42) / 55, 0.0, 1.0);
          const prevHeat = pet.heat;
          pet.heat = Math.min(1.0, pet.heat + dt * 0.58 * heatRate);
          pet.wetness = Math.min(1.0, pet.wetness + dt * 1.15);
          pet.happyPhase = 1.0;
          state.splashTimer += dt;
          if (state.splashTimer > 0.045) { state.splashTimer = 0; emitSplash(res.pos); }
          if (prevHeat < 0.35 && pet.heat >= 0.35) { brew.petNourishCount += 1; sound.playPetChirp(pet.basePos); }
        } else if (res.hit === 'tastingCup') {
          brew.addKettleWaterToTasting(flowMlPerSec * dt);
          cursorMeter.textContent = `${Math.round(brew.tastingMl)} ml`;
          cursorMeter.classList.add('show');
        } else if (res.hit === 'incense') {
          brew.consumeKettleWater(flowMlPerSec * dt);
          state.incenseLit = false;
          showToast('沉香已熄');
        } else {
          brew.consumeKettleWater(flowMlPerSec * dt);
          state.splashTimer += dt;
          if (state.splashTimer > 0.06) { state.splashTimer = 0; emitSplash(res.pos); }
        }
      } else if (excess > 0 && brew.kettleWaterMl <= 1.5) {
        cursorMeter.textContent = '壶空 · R';
        cursorMeter.classList.add('show');
      }
    }

    if (!receivedWater) brew.endWaterPour();

    // C. Glass Main Cup Parabolic Pouring
    if (held && held.id === 'cup') {
      const tilt = hand.tiltAngle;
      const excess = tilt - actors.cup.pourThreshold;
      if (excess > 0 && brew.waterMl > 1.0) {
        cupGroup.updateMatrixWorld();
        const startPos = cupGroup.localToWorld(tmpV4.copy(CUP_LIP_LOCAL));
        const lipDir = tmpV5.set(0.92, -0.05, 0).applyQuaternion(cupGroup.quaternion).normalize();
        const initVel = lipDir.multiplyScalar(0.72 + excess * 1.15);
        const res = PourCollisionSystem.solve(startPos, initVel, 'cup');

        isPouringWater = true;
        pourHitSurface = res.hit;
        pourImpactPos = res.pos;
        pourHeightNorm = THREE.MathUtils.clamp((startPos.y - res.pos.y - 0.15) / 0.9, 0, 1);
        pourFillNorm = res.hit === 'tastingCup' ? (brew.tastingMl / 165) : 0.25;
        const flowMlPerSec = 48 + excess * 52;
        if (brew.dryGrams > 0.05) {
          _colLiquor.setRGB(...brew.tea.shallowRGB).lerp(_colDeep.setRGB(...brew.tea.deepRGB), brew.getLiquorDensity());
        } else {
          _colLiquor.setHex(0xeef6f4);
        }
        updateStreamFromPoints(res.pts, res.count, 0.019, _colLiquor.getHex(), brew.dryGrams > 0.05 ? 0.86 : 0.72);
        state.rippleEnergy = Math.min(0.8, state.rippleEnergy + dt * 1.2);

        if (res.hit === 'tastingCup') {
          brew.pourToTasting(flowMlPerSec * dt);
          cursorMeter.textContent = `${Math.round(brew.tastingMl)} ml`;
          cursorMeter.classList.add('show');
        } else if (res.hit === 'pet') {
          const dr = brew.drainCupWater(flowMlPerSec * dt);
          const pet = res.pet;
          const heatRate = THREE.MathUtils.clamp((dr.temp - 42) / 55, 0.0, 1.0);
          const prevHeat = pet.heat;
          pet.heat = Math.min(1.0, pet.heat + dt * 0.56 * heatRate);
          pet.wetness = Math.min(1.0, pet.wetness + dt * 1.2);
          pet.happyPhase = 1.0;
          state.splashTimer += dt;
          if (state.splashTimer > 0.045) { state.splashTimer = 0; emitSplash(res.pos); }
          if (prevHeat < 0.35 && pet.heat >= 0.35) { brew.petNourishCount += 1; sound.playPetChirp(pet.basePos); }
          if (dr.event === 'warmed') showToast('已温杯');
          else if (dr.event === 'rinsed') showToast('洗茶完成');
        } else {
          const dr = brew.drainCupWater(flowMlPerSec * dt);
          state.splashTimer += dt;
          if (state.splashTimer > 0.055) { state.splashTimer = 0; emitSplash(res.pos); }
          if (dr.event === 'warmed') showToast('已温杯');
          else if (dr.event === 'rinsed') showToast('洗茶完成');
          else if (dr.event === 'nextSteep') showToast('下一泡');
        }
      }
    }

    // One gesture can span hundreds of frames. Flush when the cup is upright,
    // empty, or its destination is full; releasing the cup also flushes.
    if (held?.id === 'cup' && (!isPouringWater || brew.waterMl <= 1 || brew.tastingMl >= 165)) {
      finishTasting();
    }

    // D. Ding-Ware Tasting Cup Pouring
    if (held && held.id === 'tastingCup') {
      const tilt = hand.tiltAngle;
      const excess = tilt - actors.tastingCup.pourThreshold;
      if (excess > 0 && brew.tastingMl > 1.0) {
        tastingGroup.updateMatrixWorld();
        const startPos = tastingGroup.localToWorld(tmpV4.copy(TASTING_LIP_LOCAL));
        const lipDir = tmpV5.set(0.90, -0.05, 0).applyQuaternion(tastingGroup.quaternion).normalize();
        const res = PourCollisionSystem.solve(startPos, lipDir.multiplyScalar(0.65 + excess), 'tastingCup');
        isPouringWater = true;
        pourHitSurface = res.hit;
        pourImpactPos = res.pos;
        pourHeightNorm = THREE.MathUtils.clamp((startPos.y - res.pos.y - 0.15) / 0.9, 0, 1);
        pourFillNorm = 0.2;
        const moved = brew.drainTastingCup((46 + excess * 42) * dt);
        const colHex = brew.dryGrams > 0.05 ? tastingLiqMat.color.getHex() : 0xf0f7f5;
        updateStreamFromPoints(res.pts, res.count, 0.016, colHex, 0.80);
        if (res.hit === 'pet' && moved > 0) {
          const pet = res.pet;
          const heatRate = THREE.MathUtils.clamp((brew.tastingTemp - 42) / 55, 0, 1);
          pet.heat = Math.min(1, pet.heat + dt * 0.5 * heatRate);
          pet.wetness = Math.min(1, pet.wetness + dt * 1.1);
          pet.happyPhase = 1.0;
        }
        state.splashTimer += dt;
        if (state.splashTimer > 0.055) { state.splashTimer = 0; emitSplash(res.pos); }
      }
    }

    // E. Vintage Thermometer Probe Immersion Detection (ONLY way to see live water temp!)
    thermoGroup.updateMatrixWorld();
    const probeW = thermoTipAnchor.getWorldPosition(tmpV1);
    let targetTemp = brew.ambientTemp;
    let probeLocation = null;

    if (held && held.id === 'thermometer') {
      const dKettleMouth = Math.hypot(probeW.x - kettleGroup.position.x, probeW.z - kettleGroup.position.z);
      const inKettleY = probeW.y >= kettleGroup.position.y - 0.35 && probeW.y <= kettleGroup.position.y + 0.45;
      if (brew.kettleWaterMl > 10 && brew.kettleLidOpen && dKettleMouth < 0.36 && inKettleY) {
        targetTemp = brew.kettleTemp;
        probeLocation = 'kettle';
        brew.usedThermometer = true;
      } else {
        const dCup = Math.hypot(probeW.x - cupGroup.position.x, probeW.z - cupGroup.position.z);
        const inCupY = probeW.y >= cupGroup.position.y + 0.08 && probeW.y <= cupGroup.position.y + CUP_HEIGHT + 0.08;
        if (brew.waterMl > 8 && dCup < CUP_R_TOP && inCupY) {
          targetTemp = brew.cupTemp;
          probeLocation = 'cup';
          brew.usedThermometer = true;
        } else {
          const dTast = Math.hypot(probeW.x - tastingGroup.position.x, probeW.z - tastingGroup.position.z);
          const inTastY = probeW.y >= tastingGroup.position.y + 0.05 && probeW.y <= tastingGroup.position.y + 0.58;
          if (brew.tastingMl > 8 && dTast < 0.40 && inTastY) {
            targetTemp = brew.tastingTemp;
            probeLocation = 'tastingCup';
            brew.usedThermometer = true;
          }
        }
      }

      if (probeLocation) {
        cursorMeter.textContent = `${state.thermoReading.toFixed(1)}℃`;
        cursorMeter.classList.add('show', 'probe-live');
      }
    }
    state.thermoReading += (targetTemp - state.thermoReading) * Math.min(1, dt * (probeLocation ? 7.0 : 2.2));
    const normT = THREE.MathUtils.clamp(state.thermoReading / 100, 0, 1);
    thermoNeedlePivot.rotation.z = (Math.PI * 1.25) - normT * (Math.PI * 1.5);

    // --- 8.8 Update Tea Pets ---
    for (const pet of teaPets) {
      pet.heat = Math.max(0, pet.heat - dt * 0.020);
      pet.wetness = Math.max(0, pet.wetness - dt * 0.016);
      pet.happyPhase = Math.max(0, pet.happyPhase - dt * 0.82);

      pet.colorMat.color.copy(pet.coolColor).lerp(pet.hotColor, pet.heat);
      pet.accentMat.color.copy(pet.coolAccent).lerp(pet.hotAccent, pet.heat);
      pet.colorMat.roughness = THREE.MathUtils.lerp(0.64, 0.14, pet.wetness);
      pet.colorMat.envMapIntensity = THREE.MathUtils.lerp(0.75, 1.42, pet.wetness);

      const bounce = Math.sin(now * 14.0) * pet.happyPhase * 0.030;
      const wiggle = Math.sin(now * 10.5) * pet.happyPhase * 0.14;
      pet.group.position.y = pet.basePos.y + Math.max(0, bounce);
      pet.group.rotation.y = pet.baseRotY + wiggle;
      if (pet.headGroup) pet.headGroup.rotation.x = Math.sin(now * 9.0) * pet.happyPhase * 0.14;
      if (pet.earRefs && pet.earRefs.length) {
        pet.earRefs.forEach((er, idx) => { er.rotation.z = Math.sin(now * 18.0 + idx) * pet.happyPhase * 0.24; });
      }
    }

    for (const d of splashDroplets) {
      if (!d.active) continue;
      d.life -= dt;
      d.vel.y -= 5.2 * dt;
      d.pos.addScaledVector(d.vel, dt);
      d.mesh.position.copy(d.pos);
      if (d.life <= 0 || d.pos.y < MAT_TOP_Y - 0.02) { d.active = false; d.mesh.visible = false; }
    }

    // --- 8.9 Tasting Cup Liquid, Glass Cup Liquor, 34 Leaves & Dynamic Caustics ---
    if (brew.tastingMl > 1) {
      tastingLiqMesh.visible = true;
      const frac = THREE.MathUtils.clamp(brew.tastingMl / 165, 0, 1);
      tastingLiqMesh.position.y = 0.102 + frac * 0.38;
      const sc = THREE.MathUtils.lerp(0.56, 1.0, Math.sqrt(frac));
      tastingLiqMesh.scale.set(sc, sc, 1);
      if (brew.dryGrams > 0.05) {
        tastingLiqMat.color.setRGB(...brew.tea.shallowRGB).lerp(_colDeep.setRGB(...brew.tea.deepRGB), brew.getLiquorDensity());
      } else {
        tastingLiqMat.color.setHex(0xdfe9e6);
      }
    } else {
      tastingLiqMesh.visible = false;
    }

    state.rippleEnergy = Math.max(0, state.rippleEnergy - dt * 0.95);
    state.swirlVel = Math.max(0, state.swirlVel - dt * 1.15);
    state.foamLevel = Math.max(0, state.foamLevel - dt * 0.14);

    const tea = brew.tea, fillNorm = brew.waterMl / 220, fillH = Math.max(0.001, fillNorm * MAX_LIQUID_H);
    liquidMesh.visible = brew.waterMl > 1.0;
    liquidUniforms.uFillHeight.value = fillH;
    const density = brew.getLiquorDensity();
    liquidUniforms.uDensity.value = density;
    liquidUniforms.uShallowRGB.value.setRGB(...tea.shallowRGB);
    liquidUniforms.uDeepRGB.value.setRGB(...tea.deepRGB);
    liquidUniforms.uAbsorbRGB.value.set(...tea.absorbRGB);
    liquidUniforms.uRippleAmp.value = state.rippleEnergy * 0.038;
    liquidUniforms.uTiltZ.value = -cupGroup.rotation.z;
    liquidUniforms.uSwirlPhase.value += dt * (0.8 + state.swirlVel * 2.2);
    liquidUniforms.uFoam.value = state.foamLevel;
    glassShaderUniforms.uWarmFog.value = brew.waterMl > 20 ? THREE.MathUtils.clamp((brew.cupTemp - 56) / 38, 0, 1) : 0;

    let srcIdx = 0;
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i]; if (!l.active) continue;
      const inWater = brew.waterMl > 8 && l.pos.y <= fillH;
      if (l.falling) {
        l.vel.y -= 4.8 * dt; l.pos.addScaledVector(l.vel, dt); l.rot.x += l.spin.x * dt; l.rot.y += l.spin.y * dt;
        if (inWater) { l.falling = false; l.vel.multiplyScalar(0.18); state.rippleEnergy = Math.min(0.6, state.rippleEnergy + 0.08); }
        else if (l.pos.y <= 0.04) { l.pos.y = 0.04; l.vel.set(0, 0, 0); l.falling = false; }
      } else if (inWater) {
        l.hydration = Math.min(1.0, l.hydration + 0.035 * (0.5 + THREE.MathUtils.clamp((brew.cupTemp - 50) / 45, 0, 1.2)) * dt);
        const targetY = l.isPetal
          ? Math.max(0.07, fillH - 0.07 - l.hydration * 0.14)
          : (l.hydration < 0.35 ? Math.max(0.05, fillH - 0.05 - l.hydration * 0.38) : (0.045 + (1.0 - l.hydration) * 0.38 + l.buoyancyBias * 0.18));
        l.vel.y += (targetY - l.pos.y) * 1.4 * dt;
        const r = Math.hypot(l.pos.x, l.pos.z) + 0.001;
        l.vel.x += (-l.pos.z / r) * state.swirlVel * 0.44 * dt; l.vel.z += (l.pos.x / r) * state.swirlVel * 0.44 * dt;
        if (isPouringWater && held && held.id === 'kettle') l.vel.y += (Math.sin(now * 6 + i) * 0.68 + 0.22) * (0.4 + pourHeightNorm) * dt;
        l.vel.multiplyScalar(Math.exp(-2.8 * dt)); l.pos.addScaledVector(l.vel, dt);
        if (l.standUp && l.hydration > 0.45) {
          l.rot.x = THREE.MathUtils.lerp(l.rot.x, Math.sin(now * 0.8 + i) * 0.16, dt * 1.2);
          l.rot.z = THREE.MathUtils.lerp(l.rot.z, Math.cos(now * 0.7 + i) * 0.16, dt * 1.2);
          l.rot.y += (0.12 + state.swirlVel * 0.4) * dt;
        } else { l.rot.y += (0.15 + state.swirlVel * 0.6) * dt; }
      } else if (l.pos.y > 0.045) { l.pos.y = Math.max(0.04, l.pos.y - 0.65 * dt); }
      const maxR = cupRadiusAtY(CUP_INNER_BOTTOM + l.pos.y) - 0.075;
      const curR = Math.hypot(l.pos.x, l.pos.z);
      if (curR > maxR) { l.pos.x = (l.pos.x / curR) * maxR; l.pos.z = (l.pos.z / curR) * maxR; }
      if (inWater) l.pos.y = THREE.MathUtils.clamp(l.pos.y, 0.04, Math.max(0.06, fillH - 0.04));
      const sc = l.baseScale * THREE.MathUtils.lerp(0.55, 1.04, l.hydration);
      l.mesh.position.copy(l.pos); l.mesh.rotation.copy(l.rot);
      l.mesh.scale.set(sc * THREE.MathUtils.lerp(0.58, 1.0, l.hydration), sc, sc);
      if (inWater && srcIdx < 10 && i % 3 === 0) leafSourceArray[srcIdx++].set(l.pos.x, l.pos.y, l.pos.z, l.hydration * (0.35 + density * 0.65));
    }
    while (srcIdx < 10) leafSourceArray[srcIdx++].set(0, 0, 0, 0);

    const cupSurf = SupportSurfaceResolver.getSurfaceHeightAt(cupGroup.position.x, cupGroup.position.z);
    const causticBaseY = actors.cup.surface === 'coaster' ? TRAY_TOP_Y : cupSurf.y;
    causticMesh.position.set(cupGroup.position.x + 0.64, causticBaseY + 0.005, cupGroup.position.z + 0.42);
    const cupHeightFade = THREE.MathUtils.clamp(1.0 - Math.max(0, cupGroup.position.y - causticBaseY - 0.08) * 1.4, 0, 1);
    if (brew.waterMl < 8) {
      _colCaustic.setHex(0xe8efe8);
    } else {
      _colCaustic.setRGB(...tea.shallowRGB).lerp(_colDeep.setRGB(...tea.deepRGB), density * 0.55);
    }
    causticUniforms.uColor.value.copy(_colCaustic);
    causticUniforms.uIntensity.value = (brew.waterMl > 8 ? 0.45 + fillNorm * 0.55 : 0.22) * cupHeightFade * (1 - Math.abs(cupGroup.rotation.z) * 0.85);
    causticUniforms.uTurbulence.value = state.rippleEnergy * 0.7 + state.swirlVel * 0.12;

    // --- 8.10 Sensory Steam & Incense Smoke ---
    const cupHot = brew.waterMl > 18 ? THREE.MathUtils.clamp((brew.cupTemp - 52) / 44, 0, 1) : 0;
    const kettleHot = brew.kettleWaterMl > 15 ? THREE.MathUtils.clamp((brew.kettleTemp - 50) / 50, 0, 1) : 0;
    kettleGroup.updateMatrixWorld(); incenseGroup.updateMatrixWorld();

    for (const p of steamPuffs) {
      p.age += dt;
      if (p.age >= p.life) {
        p.age = 0;
        if (p.kind === 'kettle') {
          if (brew.kettleLidOpen) {
            p.sp.position.set(kettleGroup.position.x + (Math.random() - 0.5) * 0.20, kettleGroup.position.y + 0.34, kettleGroup.position.z + (Math.random() - 0.5) * 0.20);
          } else {
            spoutTipAnchor.getWorldPosition(p.sp.position);
          }
        } else if (p.kind === 'lidRim') {
          const ang = Math.random() * Math.PI * 2;
          p.sp.position.set(kettleGroup.position.x + Math.cos(ang) * 0.25, kettleGroup.position.y + 0.34, kettleGroup.position.z + Math.sin(ang) * 0.25);
        } else if (p.kind === 'pig') {
          p.sp.position.set(pigPet.basePos.x + (Math.random() - 0.5) * 0.16, TRAY_TOP_Y + 0.36, pigPet.basePos.z + (Math.random() - 0.5) * 0.16);
        } else if (p.kind === 'turtle') {
          p.sp.position.set(turtlePet.basePos.x + (Math.random() - 0.5) * 0.16, TRAY_TOP_Y + 0.30, turtlePet.basePos.z + (Math.random() - 0.5) * 0.16);
        } else if (p.kind === 'incense') {
          incenseTipAnchor.getWorldPosition(p.sp.position);
        } else {
          p.sp.position.set(cupGroup.position.x + (Math.random() - 0.5) * 0.38, cupGroup.position.y + CUP_INNER_BOTTOM + fillH + 0.06, cupGroup.position.z + (Math.random() - 0.5) * 0.38);
        }
      }
      const t = p.age / p.life;
      let inten = 0;
      if (p.kind === 'kettle') inten = Math.pow(kettleHot, 1.3) * (brew.kettleLidOpen ? 1.45 : 1.05);
      else if (p.kind === 'lidRim') inten = brew.lidRattleIntensity * 0.95;
      else if (p.kind === 'cup') inten = cupHot;
      else if (p.kind === 'pig') inten = pigPet.heat > 0.22 ? pigPet.heat * 0.85 : 0;
      else if (p.kind === 'turtle') inten = turtlePet.heat > 0.22 ? turtlePet.heat * 0.85 : 0;
      else if (p.kind === 'incense') inten = state.incenseLit ? 0.78 : 0.0;

      if (p.kind === 'incense') {
        p.sp.position.y += dt * 0.26;
        p.sp.position.x += Math.sin(now * 1.4 + p.age * 2.4) * 0.09 * dt;
        const sc = THREE.MathUtils.lerp(0.08, 0.42, t);
        p.sp.scale.set(sc, sc, 1);
        p.sp.material.opacity = Math.sin(t * Math.PI) * inten * 0.26;
      } else {
        p.sp.position.y += dt * (0.24 + inten * 0.34);
        p.sp.position.x += (p.driftX + Math.sin(now * 1.2 + p.age * 2.0) * 0.05) * dt;
        p.sp.position.z += p.driftZ * dt;
        const sc = THREE.MathUtils.lerp(0.18, 0.78 + inten * 0.22, t);
        p.sp.scale.set(sc, sc, 1);
        p.sp.material.opacity = Math.sin(t * Math.PI) * inten * 0.24;
      }
    }

    // --- 8.11 Spatial HRTF Audio Update ---
    sound.updateContinuous(dt, brew, camera, kettleGroup.position, STOVE_POS, {
      active: isPouringWater,
      hit: pourHitSurface,
      impactPos: pourImpactPos,
      fillNorm: pourFillNorm,
      heightNorm: pourHeightNorm,
    }, state.incenseLit);

    renderer.render(scene, camera);
  }

  function resizeScene() {
    const width = Math.max(1, wrap.clientWidth);
    const height = Math.max(1, wrap.clientHeight);
    camera.aspect = width / height;
    // Preserve horizontal framing in a narrow conversation panel.
    camera.zoom = Math.min(1, camera.aspect / 1.28);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
  }
  resizeScene();
  const observer = new ResizeObserver(resizeScene);
  observer.observe(wrap);
  resources.push(() => observer.disconnect());
  listen(window, 'resize', resizeScene);
  listen(renderer.domElement, 'webglcontextlost', e => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    releaseInputs();
    if (sound.ctx?.state === 'running') void sound.ctx.suspend();
    showError('三维画面连接中断。请重新加载茶席。已同步的记录仍可读回。');
  });
  listen(window, 'blur', suspend);
  listen(window, 'focus', resume);
  listen(document, 'visibilitychange', () => document.hidden ? suspend() : resume());
  listen(wrap, 'blur', releaseInputs);
  listen(wrap, 'pointercancel', releaseInputs);
  // Pointer capture ends normally when the assisted drag is released.
  listen(wrap, 'lostpointercapture', () => { if (!assist) releaseInputs(); });

  function suspend() {
    releaseInputs();
    if (sound.ctx?.state === 'running') void sound.ctx.suspend();
  }
  function resume() {
    if (!document.hidden && sound.ctx?.state === 'suspended') void sound.ctx.resume();
  }
  function releaseInputs() {
    pickup = null;
    hand.release();
    hand.setTrigger(false);
    state.keys = {};
    state.pendingClickActor = null;
    state.isOrbiting = false;
    wrap.classList.remove('grabbing','orbiting','hover-prop');
    hideAimGuide();
  }
  resources.push(() => {
    // If a new identity replaces this scene, never flush an unfinished pour
    // into that account or leave the previous account's note in hidden DOM.
    disposing = true;
    cancelAnimationFrame(frameId);
    clearTimeout(toastTimer);
    releaseInputs();
    for (const id of ['note-meta','note-tea-name','note-tags','flavor-bars','chem-bars',
      'note-diagnosis','note-quote','note-context','toast-banner','cursor-meter']) {
      document.getElementById(id).replaceChildren();
    }
    document.body.classList.remove('ink-mode');
    for (const el of [helpCard, noteOverlay, toastEl, cursorMeter]) el.classList.remove('open', 'show');
    document.getElementById('btn-sound').textContent = '🔊';
    document.getElementById('btn-bgm').classList.add('active');
    document.getElementById('mode-cinema').classList.add('active');
    document.getElementById('mode-ink').classList.remove('active');
    document.getElementById('btn-help').classList.remove('active');
    document.querySelectorAll('.amb-btn').forEach(b => b.classList.toggle('active', b.dataset.amb === 'spring'));
  });
  animate();
}
