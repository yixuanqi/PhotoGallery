// 《山海经》六异兽 Web Audio 氛围与交互音效合成引擎（零外部音频依赖）
(function (global) {
  "use strict";

  // 中国传统五声音阶频率表（D 宫调：D E F# A B）
  const PENTA = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

  // 各章节环境音底参数
  const PROFILES = {
    map:  { freq: 340, q: 0.9, lfoRate: 0.11, lfoDepth: 85,  gain: 0.045 },
    "01": { freq: 420, q: 1.5, lfoRate: 0.14, lfoDepth: 130, gain: 0.055 }, // 灵蛇：幽谷水雾
    "02": { freq: 620, q: 1.2, lfoRate: 0.18, lfoDepth: 210, gain: 0.055 }, // 九尾狐：青丘竹林风
    "03": { freq: 145, q: 1.8, lfoRate: 0.09, lfoDepth: 55,  gain: 0.080 }, // 烛龙：钟山低沉风雷
    "04": { freq: 760, q: 0.8, lfoRate: 0.16, lfoDepth: 190, gain: 0.045 }, // 凤凰：丹穴暖风
    "05": { freq: 280, q: 1.1, lfoRate: 0.13, lfoDepth: 150, gain: 0.072 }, // 鲛人：沧海潮汐
    "06": { freq: 195, q: 2.0, lfoRate: 0.08, lfoDepth: 65,  gain: 0.068 }  // 玄龟：怪水幽潭
  };

  class ShanhaiAudio {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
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

      // 主输出总线（温和限幅防削波）
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(comp);
      comp.connect(ctx.destination);

      // 生成 4 秒粉红噪声缓存（风声 / 水流 / 纸卷沙沙声基础素材）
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

      // 持续环境音底（滤波噪声 + 慢速呼吸 LFO）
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
      this.bedGain.gain.value = 0.045;

      bedSrc.connect(this.bedFilter);
      this.bedFilter.connect(this.bedGain);
      this.bedGain.connect(this.masterGain);

      bedSrc.start();
      this.lfoOsc.start();
      return true;
    }

    enable() {
      if (!this.init()) return false;
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      this.enabled = true;
      this.unlocked = true;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.85, now, 0.25);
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
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
      }
    }

    toggle() {
      if (this.enabled) {
        this.disable();
      } else {
        this.enable();
      }
      return this.enabled;
    }

    // 首次任意点击静默唤醒音频（若用户未主动关闭）
    autoUnlockIfNeeded() {
      if (!this.unlocked) {
        this.enable();
      }
    }

    setRegion(regionKey) {
      this.currentRegion = regionKey || "map";
      if (!this.ctx || !this.bedFilter) return;
      const p = PROFILES[this.currentRegion] || PROFILES.map;
      const now = this.ctx.currentTime;
      this.bedFilter.frequency.setTargetAtTime(p.freq, now, 0.6);
      this.bedFilter.Q.setTargetAtTime(p.q, now, 0.6);
      this.lfoOsc.frequency.setTargetAtTime(p.lfoRate, now, 0.6);
      this.lfoGain.gain.setTargetAtTime(p.lfoDepth, now, 0.6);
      this.bedGain.gain.setTargetAtTime(p.gain, now, 0.6);
    }

    _scheduleAmbientEvent() {
      if (this.eventTimer) clearTimeout(this.eventTimer);
      if (!this.enabled) return;
      const delay = 2600 + Math.random() * 3400;
      this.eventTimer = setTimeout(() => {
        if (this.enabled && document.visibilityState === "visible") {
          this._playRegionMotif(this.currentRegion);
        }
        this._scheduleAmbientEvent();
      }, delay);
    }

    // 各异兽地域氛围微音效（稀疏、低音量、不刺耳）
    _playRegionMotif(key) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;

      if (key === "01") {
        // 灵蛇：幽谷水滴
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const base = PENTA[Math.floor(Math.random() * 5) + 3];
        osc.type = "sine";
        osc.frequency.setValueAtTime(base * 0.72, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.085);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.38);
      } else if (key === "02") {
        // 九尾狐：空灵山谷清啼泛音
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const f = PENTA[Math.floor(Math.random() * 4) + 4];
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.06, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.55);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.032, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.8);
      } else if (key === "03") {
        // 烛龙：低沉风雷余韵
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(68, now);
        osc.frequency.exponentialRampToValueAtTime(44, now + 1.3);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 1.5);
      } else if (key === "04") {
        // 凤凰：清越五声鸟鸣
        const f0 = PENTA[Math.floor(Math.random() * 3) + 5] * 1.5;
        [0, 0.14].forEach((offset, i) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f0 * (i === 0 ? 1 : 1.18), now + offset);
          osc.frequency.exponentialRampToValueAtTime(f0 * (i === 0 ? 1.24 : 0.94), now + offset + 0.11);
          g.gain.setValueAtTime(0.0001, now + offset);
          g.gain.linearRampToValueAtTime(0.032, now + offset + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.22);
        });
      } else if (key === "05") {
        // 鲛人：水下空灵珠响
        const f = PENTA[Math.floor(Math.random() * 5) + 3];
        [1, 2.01].forEach((mult, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f * mult, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.036 : 0.015, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(now);
          osc.stop(now + 1.15);
        });
      } else if (key === "06") {
        // 玄龟：古木判响（短促空灵木质共振）
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(210 + Math.random() * 35, now);
        osc.frequency.exponentialRampToValueAtTime(145, now + 0.07);
        flt.type = "bandpass";
        flt.frequency.value = 380;
        flt.Q.value = 4.2;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.22);
      } else {
        // 卷首：极轻古琴远泛音
        const f = PENTA[Math.floor(Math.random() * 5)];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.025, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 1.25);
      }
    }

    // 交互音效：墨韵演化 / 成长升阶
    playEvolve(stage) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;

      // 1. 轻柔水墨拂动噪声扫频
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const flt = this.ctx.createBiquadFilter();
        flt.type = "bandpass";
        flt.frequency.setValueAtTime(320, now);
        flt.frequency.exponentialRampToValueAtTime(1350, now + 0.32);
        flt.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        src.connect(flt);
        flt.connect(g);
        g.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.48);
      }

      // 2. 五声音阶古筝拨弦上行琶音
      const notes = stage === 0
        ? [PENTA[4], PENTA[2], PENTA[0]]
        : stage === 1
          ? [PENTA[0], PENTA[2], PENTA[4]]
          : stage === 2
            ? [PENTA[1], PENTA[3], PENTA[5], PENTA[6]]
            : [PENTA[0], PENTA[2], PENTA[4], PENTA[5], PENTA[7], PENTA[8]];

      notes.forEach((freq, idx) => {
        const t = now + idx * 0.062;
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const g = this.ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        overtone.type = "sine";
        overtone.frequency.setValueAtTime(freq * 2, t);

        const og = this.ctx.createGain();
        og.gain.value = 0.25;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(stage === 3 ? 0.095 : 0.075, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (stage === 3 ? 1.25 : 0.72));

        osc.connect(g);
        overtone.connect(og);
        og.connect(g);
        g.connect(this.masterGain);

        osc.start(t);
        overtone.start(t);
        osc.stop(t + 1.3);
        overtone.stop(t + 1.3);
      });

      // 3. 完全体觉醒时追加一记温润古钟泛音
      if (stage === 3) {
        const bellT = now + 0.16;
        [293.66, 587.33, 882.4].forEach((bf, i) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(bf, bellT);
          g.gain.setValueAtTime(0.0001, bellT);
          g.gain.linearRampToValueAtTime(i === 0 ? 0.08 : 0.03, bellT + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, bellT + 2.1);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(bellT);
          osc.stop(bellT + 2.15);
        });
      }
    }

    // 交互音效：点击朱砂部位热区（玉磬清音）
    playHotspot() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      [659.25, 987.77].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + idx * 0.045);
        g.gain.setValueAtTime(0.0001, now + idx * 0.045);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.08 : 0.045, now + idx * 0.045 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.58);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 0.62);
      });
    }

    // 交互音效：翻卷 / 切换章节（宣纸微响）
    playScrollTurn() {
      if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "highpass";
      flt.frequency.value = 1100;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.18);
    }

    // 烛龙昼夜切换音
    playDayNight(isNight) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(isNight ? 329.63 : 146.83, now);
      osc.frequency.exponentialRampToValueAtTime(isNight ? 110 : 440, now + 0.55);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.9);
    }
  }

  global.ShanhaiAudio = ShanhaiAudio;
})(window);
