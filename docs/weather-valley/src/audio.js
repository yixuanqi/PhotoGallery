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
      this.nightGain = null;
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

      // 4) 柔和夏夜虫鸣氛围（高通窄带微颤音，夜晚晴朗时轻柔浮现）
      const nOsc = ctx.createOscillator();
      const nLfo = ctx.createOscillator();
      const nLfoGain = ctx.createGain();
      const nGain = ctx.createGain();
      nOsc.type = 'sine';
      nOsc.frequency.value = 3920;
      nLfo.type = 'sine';
      nLfo.frequency.value = 5.2;
      nLfoGain.gain.value = 0.008;
      nGain.gain.value = 0;
      nLfo.connect(nLfoGain).connect(nGain.gain);
      nOsc.connect(nGain).connect(master);
      nOsc.start();
      nLfo.start();
      this.nightGain = nGain;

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

    /** 雨后双彩虹浮现时的空灵水彩竖琴泛音 */
    playRainbowChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [587.33, 739.99, 880.0, 1174.66, 1318.5]; // D5-F#5-A5-D6-E6 晴朗大九和弦
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.095;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.085, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.15);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 1.2);
      }
    }

    /** 商船进港靠岸时的温柔远海木笛/汽笛双音 */
    playShipHorn() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const freqs = [220.0, 277.18]; // A3 + C#4 温暖低频和声
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freqs[i], now);
        osc.frequency.linearRampToValueAtTime(freqs[i] * 0.985, now + 0.9);
        filter.type = 'lowpass';
        filter.frequency.value = 540;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        osc.connect(filter).connect(gain).connect(this.master);
        osc.start(now);
        osc.stop(now + 1.0);
      }
    }

    /** 日落入夜或月落破晓时的柔和星辰竖琴琶音 */
    playDayNightShift(toNight) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = toNight
        ? [659.25, 587.33, 493.88, 392.0]   // 入夜：宁静下行微光和弦
        : [392.0, 493.88, 587.33, 783.99];  // 破晓：明亮上行晨曦和弦
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.11, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 1.15);
      }
    }

    /** 解锁手账奇观水彩邮票时的轻柔盖章感 + 温暖三音木琴泛音 */
    playStampUnlock() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // 极轻的纸面落章低音“咚”
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(165, now);
      thud.frequency.exponentialRampToValueAtTime(72, now + 0.09);
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      thud.connect(tGain).connect(this.master);
      thud.start(now);
      thud.stop(now + 0.12);

      // 温暖清透的五声和弦泛音 (G5 - B5 - D6)
      const notes = [783.99, 987.77, 1174.66];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + 0.05 + i * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.11, t0 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 0.68);
      }
    }

    /** 探空气球放飞时的轻盈气泡音 + 柔和木琴单音 */
    playBalloonRelease() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    /** 风行滑翔翼起飞时的轻快迎风哨鸣 */
    playGliderLaunch() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [440.0, 554.37, 659.25];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.075, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      }
    }

    /** 滑翔信使顺利抵达雪山观测小屋时的清脆欢快四音五声和弦 */
    playGliderDeliver() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [587.33, 739.99, 880.0, 1174.66];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.13, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.72);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 0.75);
      }
    }

    /** 高寒星夜极光浮现时的空灵水晶五声泛音长和弦 */
    playAuroraChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1318.51]; // Cmaj9 空灵晶透和弦
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.065, t0 + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 2.2);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 2.3);
      }
    }

    /** 轻点山坡钟楼：浑厚悠扬的古铜钟声（基频 + 非整倍泛音） */
    playBellToll() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const partials = [
        [293.66, 0.17, 2.3],
        [587.33, 0.09, 1.7],
        [704.0,  0.055, 1.3],
        [1174.66, 0.035, 0.9],
      ];
      for (let i = 0; i < partials.length; i++) {
        const [freq, amp, dur] = partials[i];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(amp, now + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain).connect(this.master);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      }
    }

    /** 轻点叠瀑水车木坊：清脆温润的木槌与水滴双音 */
    playWatermillChime() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [440.0, 659.25];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t0);
        osc.frequency.exponentialRampToValueAtTime(notes[i] * 1.06, t0 + 0.06);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.12, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 0.42);
      }
    }

    /** 轻点垭口玛尼石堆风幡：空灵清澈的高山铜钵清音 */
    playCairnChime() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const freqs = [528.0, 1056.0, 1584.0];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqs[i], now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.085 / (i + 1), now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
        osc.connect(gain).connect(this.master);
        osc.start(now);
        osc.stop(now + 1.9);
      }
    }

    /** 轻点红瓦农舍惊起白鸽：轻盈拍翅气流 + 雀鸣 */
    playDoveFlutter() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        for (let f = 0; f < 3; f++) {
          const t0 = now + f * 0.075;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuf;
          const flt = ctx.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.value = 1100 + f * 180;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(0.08, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);
          src.connect(flt).connect(g).connect(this.master);
          src.start(t0);
          src.stop(t0 + 0.09);
        }
      }
      const osc = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      g2.gain.setValueAtTime(0.001, now + 0.05);
      g2.gain.linearRampToValueAtTime(0.07, now + 0.07);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g2).connect(this.master);
      osc.start(now + 0.05);
      osc.stop(now + 0.26);
    }

    /** 轻点码头飞鱼跃水：晶亮水滴弹跳音 */
    playSplashJump() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [360, 540];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        osc.frequency.exponentialRampToValueAtTime(notes[i] * 1.9, t0 + 0.10);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.11, t0 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 0.20);
      }
    }

    /** 星夜孔明灯终局庆典：温暖治愈的星夜八音盒五声上行和弦 */
    playLanternFestivalChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [392.0, 493.88, 587.33, 739.99, 880.0, 1174.66]; // Gmaj9 温暖星夜庆典琶音
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.13;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.095, t0 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.85);
        osc.connect(gain).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + 1.95);
      }
    }

    /** 拍摄导出水彩明信片：清脆胶片快门声 + 柔和成片提示音 */
    playPostcardShutter() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.value = 1800;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(flt).connect(g).connect(this.master);
        src.start(now);
        src.stop(now + 0.065);
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(987.77, now + 0.08);
      gain.gain.setValueAtTime(0.001, now + 0.08);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.10);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain).connect(this.master);
      osc.start(now + 0.08);
      osc.stop(now + 0.48);
    }

    update(windStrength, rainStrength, fireCount, nightFactor = 0) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const w = Math.min(1, Math.abs(windStrength) / 260);
      this.windFilter.frequency.setTargetAtTime(260 + w * 680, now, 0.12);
      this.windGain.gain.setTargetAtTime(0.018 + w * 0.14, now, 0.12);

      const r = Math.min(1, rainStrength);
      this.rainGain.gain.setTargetAtTime(r * 0.22, now, 0.12);

      const f = Math.min(1, fireCount / 4);
      this.fireGain.gain.setTargetAtTime(f * 0.15, now, 0.18);

      if (this.nightGain) {
        const nightQuiet = Math.max(0, nightFactor * (1 - r * 1.4)) * 0.014;
        this.nightGain.gain.setTargetAtTime(nightQuiet, now, 0.35);
      }
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyAudio = ValleyAudio;
})(window);
