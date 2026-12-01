// 《山海经》六异兽 Web Audio 独立音色合成引擎 v2（6 异兽 × 4 形态 = 24 种独立演化音效 + 程序化古殿混响）
(function (global) {
  "use strict";

  // 差异化传统五声调式（每只异兽使用独立调高与音阶色彩）
  const SCALES = {
    "01": [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33], // 灵蛇：A 羽调（幽冷深涧）
    "02": [329.63, 369.99, 440.00, 493.88, 554.37, 659.25, 739.99, 880.00], // 九尾狐：E 清商调（空灵竹林）
    "03": [146.83, 164.81, 196.00, 220.00, 246.94, 293.66, 329.63, 392.00], // 烛龙：低八度 D 徵调（浑厚威严）
    "04": [392.00, 440.00, 493.88, 587.33, 659.25, 783.99, 880.00, 987.77], // 凤凰：G 宫明朗调（华美清越）
    "05": [246.94, 293.66, 329.63, 369.99, 440.00, 493.88, 587.33, 659.25], // 鲛人：B 羽调（沧溟缥缈）
    "06": [130.81, 146.83, 164.81, 196.00, 220.00, 261.63, 293.66, 329.63]  // 玄龟：低 C 古雅宫调（沉厚如钟）
  };

  // 各章节环境音底参数
  const PROFILES = {
    map:  { freq: 340, q: 0.9, lfoRate: 0.11, lfoDepth: 85,  gain: 0.042 },
    "01": { freq: 410, q: 1.6, lfoRate: 0.14, lfoDepth: 140, gain: 0.052 },
    "02": { freq: 720, q: 0.72, lfoRate: 0.15, lfoDepth: 115, gain: 0.044 },
    "03": { freq: 130, q: 1.9, lfoRate: 0.08, lfoDepth: 55,  gain: 0.082 },
    "04": { freq: 780, q: 0.8, lfoRate: 0.16, lfoDepth: 200, gain: 0.042 },
    "05": { freq: 260, q: 1.2, lfoRate: 0.12, lfoDepth: 160, gain: 0.070 },
    "06": { freq: 185, q: 2.1, lfoRate: 0.07, lfoDepth: 60,  gain: 0.064 }
  };

  class ShanhaiAudio {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.dryBus = null;
      this.wetBus = null;
      this.convolver = null;
      this.noiseBuffer = null;
      this.bedFilter = null;
      this.bedGain = null;
      this.lfoOsc = null;
      this.lfoGain = null;
      this.enabled = false;
      this.unlocked = false;
      this.currentRegion = "map";
      this.eventTimer = null;
    }

    init() {
      if (this.ctx) return true;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(comp);
      comp.connect(ctx.destination);

      // 干声总线 + 程序化立体声山谷混响总线（赋予古籍空间余韵）
      this.dryBus = ctx.createGain();
      this.dryBus.gain.value = 0.92;
      this.dryBus.connect(this.masterGain);

      this.wetBus = ctx.createGain();
      this.wetBus.gain.value = 0.34;
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this._createReverbImpulse(ctx, 2.2, 2.6);
      this.wetBus.connect(this.convolver);
      this.convolver.connect(this.masterGain);

      // 4 秒粉红噪声缓存
      const sr = ctx.sampleRate;
      const len = sr * 4;
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
      this.noiseBuffer = buf;

      // 持续环境音底
      const bedSrc = ctx.createBufferSource();
      bedSrc.buffer = buf;
      bedSrc.loop = true;

      this.bedFilter = ctx.createBiquadFilter();
      this.bedFilter.type = "bandpass";
      this.bedFilter.frequency.value = 340;
      this.bedFilter.Q.value = 1.0;

      this.lfoOsc = ctx.createOscillator();
      this.lfoOsc.type = "sine";
      this.lfoOsc.frequency.value = 0.12;

      this.lfoGain = ctx.createGain();
      this.lfoGain.gain.value = 90;

      this.lfoOsc.connect(this.lfoGain);
      this.lfoGain.connect(this.bedFilter.frequency);

      this.bedGain = ctx.createGain();
      this.bedGain.gain.value = 0.042;

      bedSrc.connect(this.bedFilter);
      this.bedFilter.connect(this.bedGain);
      this.bedGain.connect(this.dryBus);

      bedSrc.start();
      this.lfoOsc.start();
      return true;
    }

    _createReverbImpulse(ctx, duration, decay) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * duration);
      const impulse = ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = impulse.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.pow(1 - t, decay);
          const white = (Math.random() * 2 - 1) * env;
          // 柔和低通，模拟山谷与宣纸展厅的自然衰减
          lp = lp * 0.72 + white * 0.28;
          d[i] = lp * 0.55;
        }
      }
      return impulse;
    }

    _route(node, pan, wetAmount) {
      const ctx = this.ctx;
      let out = node;
      if (typeof ctx.createStereoPanner === "function" && pan !== undefined && pan !== 0) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
        node.connect(panner);
        out = panner;
      }
      out.connect(this.dryBus);
      if (wetAmount > 0 && this.wetBus) {
        const wg = ctx.createGain();
        wg.gain.value = wetAmount;
        out.connect(wg);
        wg.connect(this.wetBus);
      }
    }

    enable() {
      if (!this.init()) return false;
      if (this.ctx.state === "suspended") this.ctx.resume();
      this.enabled = true;
      this.unlocked = true;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.9, now, 0.22);
      this.setRegion(this.currentRegion);
      this._scheduleAmbientEvent();
      return true;
    }

    disable() {
      this.enabled = false;
      if (this.eventTimer) {
        clearTimeout(this.eventTimer);
        this.eventTimer = null;
      }
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.16);
      }
    }

    toggle() {
      if (this.enabled) this.disable();
      else this.enable();
      return this.enabled;
    }

    autoUnlockIfNeeded() {
      if (!this.unlocked) this.enable();
    }

    setRegion(regionKey) {
      this.currentRegion = regionKey || "map";
      if (!this.ctx || !this.bedFilter) return;
      const p = PROFILES[this.currentRegion] || PROFILES.map;
      const now = this.ctx.currentTime;
      this.bedFilter.frequency.setTargetAtTime(p.freq, now, 0.55);
      this.bedFilter.Q.setTargetAtTime(p.q, now, 0.55);
      this.lfoOsc.frequency.setTargetAtTime(p.lfoRate, now, 0.55);
      this.lfoGain.gain.setTargetAtTime(p.lfoDepth, now, 0.55);
      this.bedGain.gain.setTargetAtTime(p.gain, now, 0.55);
    }

    _scheduleAmbientEvent() {
      if (this.eventTimer) clearTimeout(this.eventTimer);
      if (!this.enabled) return;
      const delay = 2800 + Math.random() * 3400;
      this.eventTimer = setTimeout(() => {
        if (this.enabled && document.visibilityState === "visible") {
          this.playRegionMotif(this.currentRegion, 0.6);
        }
        this._scheduleAmbientEvent();
      }, delay);
    }

    // ==================== 基础发声原语（用于组合各异兽独有声景） ====================
    _noiseBurst(t, dur, filterType, freqStart, freqEnd, q, peakGain, pan, wet) {
      if (!this.noiseBuffer) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = filterType || "bandpass";
      flt.frequency.setValueAtTime(Math.max(40, freqStart), t);
      if (freqEnd && freqEnd !== freqStart) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
      }
      flt.Q.value = q || 1.5;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.035, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(flt);
      flt.connect(g);
      this._route(g, pan || 0, wet === undefined ? 0.45 : wet);
      src.start(t, Math.random() * 1.5);
      src.stop(t + dur + 0.04);
    }

    _waterDrop(t, f0, f1, peakGain, pan) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.075);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(g);
      this._route(g, pan || 0, 0.7);
      osc.start(t);
      osc.stop(t + 0.3);
    }

    _fmTone(t, carrierF, modRatio, modIndex, dur, peakGain, pan, wet, pitchEnd) {
      const ctx = this.ctx;
      const car = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modG = ctx.createGain();
      const g = ctx.createGain();

      car.type = "sine";
      mod.type = "sine";
      car.frequency.setValueAtTime(carrierF, t);
      mod.frequency.setValueAtTime(carrierF * modRatio, t);
      if (pitchEnd) {
        car.frequency.exponentialRampToValueAtTime(pitchEnd, t + dur * 0.85);
        mod.frequency.exponentialRampToValueAtTime(pitchEnd * modRatio, t + dur * 0.85);
      }

      modG.gain.setValueAtTime(carrierF * modIndex, t);
      modG.gain.exponentialRampToValueAtTime(0.5, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      mod.connect(modG);
      modG.connect(car.frequency);
      car.connect(g);
      this._route(g, pan || 0, wet === undefined ? 0.55 : wet);

      car.start(t);
      mod.start(t);
      car.stop(t + dur + 0.05);
      mod.stop(t + dur + 0.05);
    }

    // 青丘竹风沙沙声（低 Q 柔和风掠竹叶，无尖锐哨声）
    _bambooRustle(t, dur, peakGain, pan) {
      if (!this.noiseBuffer) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 950;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1650, t);
      bp.frequency.linearRampToValueAtTime(2200, t + dur * 0.45);
      bp.frequency.linearRampToValueAtTime(1450, t + dur);
      bp.Q.value = 0.85;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + dur * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(hp);
      hp.connect(bp);
      bp.connect(g);
      this._route(g, pan || 0, 0.45);
      src.start(t, Math.random() * 1.5);
      src.stop(t + dur + 0.05);
    }

    // 古筝 / 琵琶清脆拨弦（无怪异滑音，动态低通模拟指尖拨弦余韵）
    _pluckedString(t, freq, dur, peakGain, pan, wet) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "triangle";
      osc2.type = "sawtooth";
      osc1.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq, t);

      const g2 = ctx.createGain();
      g2.gain.value = 0.22;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(Math.min(7200, freq * 6.5), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.35), t + Math.min(0.45, dur * 0.65));
      lp.Q.value = 0.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc1.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      this._route(g, pan || 0, wet === undefined ? 0.68 : wet);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + dur + 0.05);
      osc2.stop(t + dur + 0.05);
    }

    // 青玉风铃轻碰（清透纯净高音泛音，轻盈雅致）
    _jadeChime(t, freq, dur, peakGain, pan) {
      const ctx = this.ctx;
      [1, 2.756].forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * ratio, t);
        const amp = peakGain * (idx === 0 ? 1 : 0.22);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (idx === 0 ? 1 : 0.55));
        osc.connect(g);
        this._route(g, pan || 0, 0.82);
        osc.start(t);
        osc.stop(t + dur + 0.06);
      });
    }

    // 铜锣 / 编钟金属泛音（烛龙 / 玄龟）
    _bronzeGong(t, baseFreq, dur, peakGain, pan, inharmonic) {
      const ratios = inharmonic
        ? [1, 1.41, 2.09, 2.78, 3.62]
        : [1, 1.99, 2.41, 3.01, 4.18];
      ratios.forEach((r, idx) => {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(baseFreq * r, t);
        if (inharmonic && idx === 0) {
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, t + dur);
        }
        const amp = peakGain / Math.pow(idx + 1, 1.15);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(amp, t + (inharmonic ? 0.045 : 0.012));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1 - idx * 0.11));
        osc.connect(g);
        this._route(g, pan || 0, 0.78);
        osc.start(t);
        osc.stop(t + dur + 0.08);
      });
    }

    // 凤鸣鸟啼泛音扫频（凤凰）
    _birdCall(t, fStart, fPeak, fEnd, dur, peakGain, pan) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      const g = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(fStart, t);
      osc.frequency.exponentialRampToValueAtTime(fPeak, t + dur * 0.36);
      osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);

      vib.frequency.value = 18;
      vibG.gain.value = fPeak * 0.025;
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + dur * 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(g);
      this._route(g, pan || 0, 0.75);
      osc.start(t);
      vib.start(t);
      osc.stop(t + dur + 0.05);
      vib.stop(t + dur + 0.05);
    }

    // 鲛人空灵人声共振峰（元音 "oo/ah" 滤波）
    _sirenChoir(t, freq, dur, peakGain, pan) {
      const ctx = this.ctx;
      const src = ctx.createOscillator();
      src.type = "sawtooth";
      src.frequency.setValueAtTime(freq, t);

      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      vib.frequency.value = 4.8;
      vibG.gain.value = freq * 0.015;
      vib.connect(vibG);
      vibG.connect(src.frequency);

      const f1 = ctx.createBiquadFilter();
      f1.type = "bandpass";
      f1.frequency.setValueAtTime(380, t);
      f1.frequency.linearRampToValueAtTime(620, t + dur * 0.6);
      f1.Q.value = 4.5;

      const f2 = ctx.createBiquadFilter();
      f2.type = "bandpass";
      f2.frequency.setValueAtTime(920, t);
      f2.frequency.linearRampToValueAtTime(1280, t + dur * 0.6);
      f2.Q.value = 5.5;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(f1);
      src.connect(f2);
      f1.connect(g);
      f2.connect(g);
      this._route(g, pan || 0, 0.92);

      src.start(t);
      vib.start(t);
      src.stop(t + dur + 0.05);
      vib.stop(t + dur + 0.05);
    }

    // 古木判响 & 古鼓（玄龟：「其音如判木」）
    _woodCrack(t, baseFreq, peakGain, pan) {
      const ctx = this.ctx;
      // 木腔敲击共振
      [1, 2.32].forEach((mult, i) => {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(baseFreq * mult, t);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * mult * 0.72, t + 0.06);
        flt.type = "bandpass";
        flt.frequency.value = baseFreq * mult * 1.4;
        flt.Q.value = 5.0;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peakGain * (i === 0 ? 1 : 0.45), t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(flt);
        flt.connect(g);
        this._route(g, pan || 0, 0.4);
        osc.start(t);
        osc.stop(t + 0.16);
      });
      // 裂木瞬间干脆噪点
      this._noiseBurst(t, 0.045, "bandpass", 1800, 900, 2.2, peakGain * 0.65, pan, 0.25);
    }

    _warDrum(t, fStart, fEnd, dur, peakGain, pan) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(fStart, t);
      osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peakGain, t + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      this._route(g, pan || 0, 0.5);
      osc.start(t);
      osc.stop(t + dur + 0.05);
      this._noiseBurst(t, 0.09, "lowpass", 420, 120, 1.0, peakGain * 0.5, pan, 0.25);
    }

    // ==================== 核心升级：6 异兽 × 4 形态 独立演化音效 ====================
    playEvolve(beastId, stage) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const sc = SCALES[beastId] || SCALES["01"];

      // 归于剪影（stage === 0）：柔和倒流收墨声（仍保留该异兽的地域音阶尾音）
      if (stage === 0) {
        this._noiseBurst(now, 0.38, "bandpass", 1100, 260, 1.2, 0.075, 0, 0.55);
        this._pluckedString(now + 0.03, sc[4], 0.45, 0.055, -0.2, 0.65);
        this._pluckedString(now + 0.12, sc[2], 0.52, 0.05, 0.15, 0.7);
        this._pluckedString(now + 0.21, sc[0], 0.65, 0.048, 0, 0.75);
        return;
      }

      if (beastId === "01") {
        // 壹·灵蛇：幽谷水滴 + 蜕鳞沙沙声 + 冷玉编磬
        if (stage === 1) {
          this._waterDrop(now, 420, 880, 0.11, -0.25);
          this._waterDrop(now + 0.11, 560, 1180, 0.09, 0.28);
          this._noiseBurst(now + 0.04, 0.16, "highpass", 4200, 6200, 2.0, 0.055, 0, 0.3);
          this._fmTone(now + 0.15, sc[5], 2.75, 0.6, 0.55, 0.065, 0, 0.7);
        } else if (stage === 2) {
          // 连续三段蜕鳞沙沙波 + 幽潭水旋
          for (let i = 0; i < 4; i++) {
            this._noiseBurst(now + i * 0.075, 0.09, "bandpass", 2800 + i * 700, 1900, 3.5, 0.07, (i % 2 ? 0.35 : -0.35), 0.35);
          }
          this._waterDrop(now + 0.06, 310, 740, 0.12, -0.3);
          this._fmTone(now + 0.12, sc[2], 2.0, 1.1, 0.75, 0.08, -0.2, 0.75, sc[4]);
          this._fmTone(now + 0.24, sc[5], 2.75, 0.8, 0.85, 0.075, 0.25, 0.8);
        } else {
          // 完全体：深渊水旋 + 石青编磬和弦 + 嘶信尾音
          this._noiseBurst(now, 0.55, "bandpass", 260, 1850, 2.4, 0.12, 0, 0.7);
          this._warDrum(now + 0.05, 115, 52, 0.65, 0.11, 0);
          [0, 2, 4, 6].forEach((nIdx, i) => {
            this._fmTone(now + 0.08 + i * 0.07, sc[nIdx], 2.76, 0.9, 1.35, 0.075, -0.45 + i * 0.3, 0.85);
          });
          this._waterDrop(now + 0.28, 640, 1480, 0.085, 0.35);
          this._noiseBurst(now + 0.34, 0.32, "bandpass", 5400, 3400, 5.2, 0.06, -0.15, 0.4);
        }
      } else if (beastId === "02") {
        // 贰·九尾狐：青丘竹林清风 + 灵动古筝/琵琶拨弦 + 青玉风铃（彻底移除怪异滑音）
        if (stage === 1) {
          // 稚狐初生（三尾）：轻盈竹风 + 三声俏皮清脆拨弦 + 一记玉铃点缀
          this._bambooRustle(now, 0.36, 0.055, -0.15);
          [sc[2], sc[4], sc[5]].forEach((f, i) => {
            this._pluckedString(now + 0.02 + i * 0.08, f, 0.48, 0.082, -0.25 + i * 0.25, 0.62);
          });
          this._jadeChime(now + 0.24, sc[7] * 1.5, 0.75, 0.036, 0.2);
        } else if (stage === 2) {
          // 灵尾渐丰（六尾）：清风掠竹 + 六音流水拨弦 + 双音玉铃泛音
          this._bambooRustle(now, 0.55, 0.068, 0);
          [sc[1], sc[2], sc[4], sc[5], sc[6], sc[7]].forEach((f, i) => {
            this._pluckedString(now + 0.02 + i * 0.062, f, 0.68, 0.074, -0.45 + i * 0.18, 0.72);
          });
          this._jadeChime(now + 0.26, sc[5] * 2, 0.95, 0.038, -0.22);
          this._jadeChime(now + 0.38, sc[7] * 1.5, 1.1, 0.034, 0.26);
        } else {
          // 九尾呈祥（完全体）：青丘风涌 + 九尾舒展九音清商古筝流水 + 温润青玉风铃和弦
          this._bambooRustle(now, 0.85, 0.078, 0);
          const nineNotes = [
            sc[0], sc[1], sc[2], sc[4], sc[5], sc[6], sc[7], sc[5] * 2, sc[7] * 1.5
          ];
          nineNotes.forEach((f, i) => {
            const pan = -0.68 + (i / 8) * 1.36;
            this._pluckedString(now + 0.02 + i * 0.048, f, 1.15, 0.066, pan, 0.80);
          });
          this._jadeChime(now + 0.34, sc[4] * 2, 1.45, 0.042, -0.3);
          this._jadeChime(now + 0.46, sc[5] * 2, 1.55, 0.038, 0.05);
          this._jadeChime(now + 0.58, sc[7] * 1.5, 1.65, 0.034, 0.35);
        }
      } else if (beastId === "03") {
        // 叁·烛龙：地脉风雷 + 火星噼啪 + 巨型铜锣震鸣
        if (stage === 1) {
          this._warDrum(now, 96, 48, 0.45, 0.12, 0);
          for (let i = 0; i < 5; i++) {
            this._noiseBurst(now + 0.03 + i * 0.055, 0.025, "highpass", 3200, 5800, 2.5, 0.06, (Math.random() - 0.5) * 0.8, 0.2);
          }
          this._bronzeGong(now + 0.06, sc[2], 0.9, 0.06, 0, true);
        } else if (stage === 2) {
          this._noiseBurst(now, 0.58, "bandpass", 180, 920, 3.2, 0.14, 0, 0.65);
          this._warDrum(now + 0.05, 110, 42, 0.85, 0.16, 0);
          this._bronzeGong(now + 0.12, sc[0], 1.4, 0.085, -0.2, true);
          this._bronzeGong(now + 0.22, sc[3], 1.1, 0.06, 0.25, true);
        } else {
          // 完全体：烛照九阴震撼雷霆 + 巨锣洪鸣 + 烈焰怒燃
          this._warDrum(now, 128, 34, 1.25, 0.22, 0);
          this._noiseBurst(now, 0.95, "lowpass", 1600, 280, 1.4, 0.18, 0, 0.85);
          this._bronzeGong(now + 0.06, sc[0], 2.4, 0.12, -0.15, true);
          this._bronzeGong(now + 0.14, sc[4], 1.9, 0.075, 0.2, true);
          for (let i = 0; i < 7; i++) {
            this._noiseBurst(now + 0.08 + i * 0.07, 0.04, "bandpass", 2400 + i * 400, 4600, 3.0, 0.065, (Math.random() - 0.5) * 1.1, 0.35);
          }
        }
      } else if (beastId === "04") {
        // 肆·凤凰：清越鸟啼 + 振翼生风 + 暖金古瑟连珠
        if (stage === 1) {
          this._birdCall(now, 1320, 1980, 1540, 0.14, 0.075, -0.2);
          this._birdCall(now + 0.13, 1540, 2320, 1820, 0.16, 0.08, 0.2);
          this._fmTone(now + 0.16, sc[4], 2.0, 0.8, 0.55, 0.06, 0, 0.65);
        } else if (stage === 2) {
          // 三记宽阔羽翼振风 + 古瑟扫弦
          [0, 0.14, 0.28].forEach((dt, i) => {
            this._noiseBurst(now + dt, 0.17, "bandpass", 420 + i * 160, 1200, 1.3, 0.095, -0.3 + i * 0.3, 0.45);
          });
          this._birdCall(now + 0.08, 1180, 2150, 1620, 0.38, 0.085, 0);
          [0, 2, 3, 5].forEach((nIdx, i) => {
            this._fmTone(now + 0.12 + i * 0.06, sc[nIdx], 2.0, 1.3, 0.85, 0.065, -0.4 + i * 0.26, 0.75);
          });
        } else {
          // 完全体：百鸟朝凤长鸣 + 五采金瑟华彩轮指
          this._noiseBurst(now, 0.45, "bandpass", 560, 2200, 1.2, 0.1, 0, 0.6);
          this._birdCall(now + 0.03, 1080, 2480, 1760, 0.62, 0.095, -0.15);
          this._birdCall(now + 0.32, 1480, 2760, 2240, 0.55, 0.075, 0.22);
          [0, 1, 2, 3, 4, 5, 6, 7].forEach((nIdx, i) => {
            this._fmTone(now + 0.06 + i * 0.048, sc[nIdx], 2.0, 1.5, 1.35, 0.062, -0.6 + (i / 7) * 1.2, 0.88);
          });
        }
      } else if (beastId === "05") {
        // 伍·鲛人：水下气泡 + 沧海潮涌 + 鲛人空灵咏叹 + 泣泪成珠回声
        if (stage === 1) {
          for (let i = 0; i < 4; i++) {
            this._waterDrop(now + i * 0.065, 360 + i * 120, 920 + i * 180, 0.085, -0.35 + i * 0.23);
          }
          this._fmTone(now + 0.16, sc[6] * 1.5, 1.0, 0.2, 0.7, 0.055, 0.2, 0.9);
        } else if (stage === 2) {
          this._noiseBurst(now, 0.65, "lowpass", 920, 320, 1.8, 0.12, 0, 0.75);
          this._sirenChoir(now + 0.06, sc[3], 0.95, 0.09, -0.2);
          this._sirenChoir(now + 0.22, sc[5], 0.95, 0.075, 0.25);
          this._waterDrop(now + 0.26, 520, 1340, 0.08, 0.3);
        } else {
          // 完全体：沧溟浪涌 + 鲛人双声部咏叹 + 落珠回声连缀
          this._noiseBurst(now, 0.95, "bandpass", 220, 880, 1.1, 0.13, 0, 0.85);
          this._sirenChoir(now + 0.04, sc[2], 1.65, 0.095, -0.3);
          this._sirenChoir(now + 0.18, sc[5], 1.55, 0.085, 0.3);
          [sc[5] * 2, sc[6] * 2, sc[7] * 2, sc[6] * 2, sc[4] * 2].forEach((pf, i) => {
            this._fmTone(now + 0.16 + i * 0.11, pf, 2.0, 0.35, 1.15, 0.052 * (1 - i * 0.1), -0.5 + i * 0.25, 0.95);
          });
        }
      } else if (beastId === "06") {
        // 陆·玄龟：古木判响 + 沉厚古鼓 + 青铜编钟
        if (stage === 1) {
          this._woodCrack(now, 290, 0.12, -0.15);
          this._woodCrack(now + 0.12, 340, 0.095, 0.18);
          this._waterDrop(now + 0.18, 220, 480, 0.075, 0);
        } else if (stage === 2) {
          this._warDrum(now, 108, 52, 0.55, 0.15, 0);
          this._woodCrack(now + 0.06, 230, 0.14, -0.25);
          this._woodCrack(now + 0.18, 270, 0.13, 0.25);
          this._bronzeGong(now + 0.20, sc[3], 1.2, 0.075, 0, false);
        } else {
          // 完全体：双响战鼓 + 判木裂响 + 庄严编钟三和弦
          this._warDrum(now, 120, 44, 0.72, 0.19, -0.1);
          this._warDrum(now + 0.18, 104, 38, 1.05, 0.22, 0.1);
          this._woodCrack(now + 0.08, 210, 0.15, -0.3);
          this._woodCrack(now + 0.24, 255, 0.14, 0.3);
          this._bronzeGong(now + 0.16, sc[0], 2.1, 0.105, -0.2, false);
          this._bronzeGong(now + 0.28, sc[3], 1.85, 0.08, 0.25, false);
          this._noiseBurst(now + 0.36, 0.26, "bandpass", 4200, 2600, 4.5, 0.045, 0.2, 0.3);
        }
      }
    }

    // 稀疏地域微音效（也供完全体轻点互动触发）
    playRegionMotif(key, volScale) {
      if (!this.ctx || !this.enabled) return;
      const s = volScale === undefined ? 1.0 : volScale;
      const now = this.ctx.currentTime;
      const sc = SCALES[key] || SCALES["01"];

      if (key === "01") {
        this._waterDrop(now, 360 + Math.random() * 140, 920 + Math.random() * 240, 0.085 * s, (Math.random() - 0.5) * 0.6);
      } else if (key === "02") {
        // 青丘竹风轻拂 + 清脆玉铃与拨弦点缀
        const pan = (Math.random() - 0.5) * 0.5;
        const f1 = sc[Math.floor(Math.random() * 3) + 4];
        const f2 = sc[Math.floor(Math.random() * 2) + 6];
        this._bambooRustle(now, 0.42, 0.042 * s, pan);
        this._pluckedString(now + 0.02, f1, 0.62, 0.058 * s, pan, 0.72);
        this._jadeChime(now + 0.14, f2 * 1.5, 0.95, 0.032 * s, -pan);
      } else if (key === "03") {
        this._warDrum(now, 88, 38, 0.85, 0.12 * s, 0);
        this._bronzeGong(now + 0.04, sc[0], 1.1, 0.045 * s, 0, true);
      } else if (key === "04") {
        this._birdCall(now, 1380, 2240, 1680, 0.26, 0.065 * s, (Math.random() - 0.5) * 0.5);
      } else if (key === "05") {
        const f = sc[Math.floor(Math.random() * 4) + 3] * 2;
        this._fmTone(now, f, 2.0, 0.3, 0.95, 0.055 * s, (Math.random() - 0.5) * 0.6, 0.9);
      } else if (key === "06") {
        this._woodCrack(now, 230 + Math.random() * 45, 0.11 * s, (Math.random() - 0.5) * 0.4);
      } else {
        const f = sc[Math.floor(Math.random() * 5) + 2];
        this._fmTone(now, f, 2.0, 0.5, 1.0, 0.045 * s, 0, 0.75);
      }
    }

    // 部位热区点击音（按当前异兽调式发声，不再单调）
    playHotspot(beastId, hotspotIdx) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const sc = SCALES[beastId] || SCALES["01"];
      const idx = (hotspotIdx || 0) % 4;
      const f1 = sc[idx + 3] || 523.25;
      const f2 = sc[idx + 4] || f1 * 1.25;
      if (beastId === "06") {
        this._woodCrack(now, 280 + idx * 35, 0.085, 0);
        this._fmTone(now + 0.03, f1 * 2, 2.0, 0.4, 0.55, 0.06, 0.15, 0.7);
      } else if (beastId === "03") {
        this._bronzeGong(now, f1, 0.65, 0.065, 0, true);
      } else if (beastId === "02") {
        this._pluckedString(now, f1, 0.52, 0.072, -0.15, 0.7);
        this._jadeChime(now + 0.055, f2 * 1.5, 0.82, 0.038, 0.2);
      } else if (beastId === "05") {
        this._waterDrop(now, f1, f1 * 1.8, 0.07, -0.15);
        this._fmTone(now + 0.04, f2 * 2, 1.5, 0.25, 0.75, 0.055, 0.2, 0.9);
      } else {
        this._fmTone(now, f1 * 1.5, 2.0, 0.45, 0.48, 0.07, -0.15, 0.7);
        this._fmTone(now + 0.05, f2 * 1.5, 2.0, 0.35, 0.55, 0.055, 0.2, 0.75);
      }
    }

    playScrollTurn() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      this._noiseBurst(now, 0.17, "highpass", 1250, 2200, 1.2, 0.048, 0, 0.3);
    }

    playDayNight(isNight) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      this._warDrum(now, isNight ? 115 : 75, isNight ? 36 : 110, 0.9, 0.15, 0);
      this._bronzeGong(now + 0.05, isNight ? 110 : 220, 1.6, 0.095, 0, true);
    }
  }

  global.ShanhaiAudio = ShanhaiAudio;
})(window);
