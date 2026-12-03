// audio.js — 横版微气候山谷程序化 Web Audio 音效引擎（零外部资源）
(function (global) {
  'use strict';

  class ValleyAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.initialized = false;

      this.windGain = null;
      this.windFilter = null;
      this.rainGain = null;
      this.fireGain = null;
      this.noiseBuf = null;
    }

    ensureInit() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.34;
      master.connect(ctx.destination);
      this.master = master;

      // 2秒柔化粉红噪点缓冲
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.055 * w) / 1.055;
        data[i] = last * 2.4;
      }
      this.noiseBuf = buf;

      const makeLoop = () => {
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.loop = true;
        s.start();
        return s;
      };

      // 1) 山谷风声
      const wSrc = makeLoop();
      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 340;
      wFilter.Q.value = 1.8;
      const wGain = ctx.createGain();
      wGain.gain.value = 0.02;
      wSrc.connect(wFilter).connect(wGain).connect(master);
      this.windFilter = wFilter;
      this.windGain = wGain;

      // 2) 雨声
      const rSrc = makeLoop();
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'highpass';
      rFilter.frequency.value = 1650;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      rSrc.connect(rFilter).connect(rGain).connect(master);
      this.rainGain = rGain;

      // 3) 山火噼啪底噪
      const fSrc = makeLoop();
      const fFilter = ctx.createBiquadFilter();
      fFilter.type = 'bandpass';
      fFilter.frequency.value = 920;
      fFilter.Q.value = 0.9;
      const fGain = ctx.createGain();
      fGain.gain.value = 0;
      fSrc.connect(fFilter).connect(fGain).connect(master);
      this.fireGain = fGain;

      this.initialized = true;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.05);
      }
    }

    /** 两朵云融合成大积雨云时的“噗”声 */
    playCloudMerge() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    /** 双击浓云劈雷：瞬态脆裂 + 深沉雷鸣 */
    playThunder() {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1) 闪电瞬态脆裂
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuf;
      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'highpass';
      cFilter.frequency.value = 900;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.42, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      crack.connect(cFilter).connect(cGain).connect(this.master);
      crack.start(now);
      crack.stop(now + 0.3);

      // 2) 轰隆低频余雷
      const rumble = ctx.createBufferSource();
      rumble.buffer = this.noiseBuf;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'lowpass';
      rFilter.frequency.setValueAtTime(220, now);
      rFilter.frequency.exponentialRampToValueAtTime(65, now + 1.45);
      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime(0.001, now);
      rGain.gain.linearRampToValueAtTime(0.55, now + 0.08);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      rumble.connect(rFilter).connect(rGain).connect(this.master);
      rumble.start(now);
      rumble.stop(now + 1.6);
    }

    /** 划空掀风呼啸 */
    playWindSwipe(speedNorm) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(320 + speedNorm * 420, now);
      filter.frequency.exponentialRampToValueAtTime(980 + speedNorm * 500, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.48);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16 + speedNorm * 0.16, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

      src.connect(filter).connect(gain).connect(this.master);
      src.start(now);
      src.stop(now + 0.52);
    }

    /** 收获完成或满足村民心愿时的清脆五声音阶风铃声 */
    playWishChime() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 柔和挑2音
      const startIdx = Math.random() < 0.5 ? 0 : 1;
      for (let i = 0; i < 2; i++) {
        const freq = notes[startIdx + i];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.085);
        gain.gain.setValueAtTime(0.001, now + i * 0.085);
        gain.gain.linearRampToValueAtTime(0.11, now + i * 0.085 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.42);
        osc.connect(gain).connect(this.master);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + 0.45);
      }
    }

    /** 村落扩建升级时的温暖吉卜力竖琴/钢片琴四音琶音 */
    playUpgradeFanfare() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
      for (let i = 0; i < chord.length; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(chord[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 0.88);
      }
    }

    update(windStrength, rainStrength, fireCount) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const w = Math.min(1, Math.abs(windStrength) / 260);
      this.windFilter.frequency.setTargetAtTime(260 + w * 680, now, 0.12);
      this.windGain.gain.setTargetAtTime(0.018 + w * 0.14, now, 0.12);

      const r = Math.min(1, rainStrength);
      this.rainGain.gain.setTargetAtTime(r * 0.22, now, 0.12);

      const f = Math.min(1, fireCount / 4);
      this.fireGain.gain.setTargetAtTime(f * 0.15, now, 0.18);
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyAudio = ValleyAudio;
})(window);
