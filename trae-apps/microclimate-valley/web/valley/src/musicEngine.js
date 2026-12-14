// musicEngine.js — v1.4 气象自适应水彩五声动态配乐引擎（零外部音源 / 纯 Web Audio 合成）
// 设计原则：留白优先、轻柔陪衬、永不吵耳；随昼夜/晴雨/极光/雪峰/孔明灯庆典丝滑切换音色与调式
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // v1.9.1 12 种气候、晨昏与四季自适应五声/九和弦调式配置（MIDI 音高，温和悦耳、无尖刺高音）
  const MOOD_SCALES = {
    // 1. 晴日草甸默认兜底（温暖明亮的 F 大调五声）
    day: {
      roots: [53, 50, 46, 48], // F3 -> Dm -> Bb2 -> C3
      melody: [65, 67, 69, 72, 74, 77, 79, 81], // F4..A5
      restMin: 2.6,
      restMax: 5.0,
      tempo: 0.42,
      instrument: 'felt',
      accentInstrument: 'harp',
    },
    // 1a. 春日晴风（轻快清澈的 G 大调五声：气声木笛与尼龙竖琴交织）
    spring_day: {
      roots: [55, 52, 48, 50], // G3 -> Em -> C3 -> D3
      melody: [67, 69, 71, 74, 76, 79, 81, 83], // G4..B5
      restMin: 2.3,
      restMax: 4.5,
      tempo: 0.39,
      instrument: 'flute',
      accentInstrument: 'harp',
    },
    // 1b. 盛夏暖阳（明朗舒展的 F 利底亚五声：温润马林巴与毛毡钢琴）
    summer_day: {
      roots: [53, 50, 46, 48], // F3 -> Dm -> Bb2 -> C3
      melody: [65, 67, 69, 71, 72, 74, 77, 79], // F4..G5 (含清亮 #4 利底亚阳光感)
      restMin: 2.4,
      restMax: 4.8,
      tempo: 0.40,
      instrument: 'marimba',
      accentInstrument: 'felt',
    },
    // 1c. 金秋暖原（怀旧温柔的 D 大九 / B 小五声：毛毡钢琴与尼龙竖琴）
    autumn_day: {
      roots: [50, 47, 43, 45], // D3 -> Bm -> G2 -> A2
      melody: [62, 64, 66, 69, 71, 74, 76, 78], // D4..F#5
      restMin: 2.9,
      restMax: 5.4,
      tempo: 0.47,
      instrument: 'felt',
      accentInstrument: 'harp',
    },
    // 1d. 银冬晴雪（晶莹静谧的 Eb 大九 / C 小五声：钢片琴与轻柔毛毡钢琴大留白）
    winter_day: {
      roots: [51, 48, 44, 46], // Eb3 -> Cm -> Ab2 -> Bb2
      melody: [63, 65, 67, 70, 72, 75, 77, 79], // Eb4..G5
      restMin: 3.3,
      restMax: 6.0,
      tempo: 0.52,
      instrument: 'celesta',
      accentInstrument: 'felt',
    },
    // 2a. 破晓晨曦（清透玫瑰粉金 A 大调五声：气声木笛轻扬起舞）
    dawn: {
      roots: [57, 54, 50, 52], // A3 -> F#m -> D3 -> E3
      melody: [69, 71, 73, 76, 78, 81, 83], // A4..B5
      restMin: 2.6,
      restMax: 4.9,
      tempo: 0.44,
      instrument: 'flute',
      accentInstrument: 'harp',
    },
    // 2b. 落日黄昏（怀旧温柔的 D 大九五声：夕阳暖金色）
    dusk: {
      roots: [50, 47, 43, 45], // D3 -> Bm -> G2 -> A2
      melody: [62, 64, 66, 69, 71, 74, 76, 78], // D4..F#5
      restMin: 3.0,
      restMax: 5.6,
      tempo: 0.50,
      instrument: 'felt',
      accentInstrument: 'harp',
    },
    // 3. 细雨云雾（清透静谧的 A 小调 / D 多利亚五声：水滴质感）
    rain: {
      roots: [45, 48, 50, 52], // A2 -> C3 -> D3 -> E3
      melody: [60, 62, 64, 67, 69, 72, 74, 76], // C4..E5
      restMin: 2.8,
      restMax: 5.4,
      tempo: 0.46,
      instrument: 'celesta',
      accentInstrument: 'felt',
    },
    // 4. 静谧星夜（柔缓摇篮曲式的 C 大九五声）
    night: {
      roots: [48, 45, 41, 43], // C3 -> Am -> F2 -> G2
      melody: [60, 62, 64, 67, 71, 72, 74, 76], // C4..E5 (含大七度 B4 梦幻色)
      restMin: 3.4,
      restMax: 6.2,
      tempo: 0.54,
      instrument: 'felt',
      accentInstrument: 'celesta',
    },
    // 5. 高寒极光（空灵静谧的 E 小九竖琴与晶莹钢片琴，大留白零嗡鸣）
    aurora: {
      roots: [52, 48, 50, 47], // E3 -> C3 -> D3 -> B2
      melody: [64, 67, 71, 74, 76, 79, 81, 83], // E4..B5
      restMin: 3.4,
      restMax: 6.4,
      tempo: 0.56,
      instrument: 'harp',
      accentInstrument: 'celesta',
    },
    // 6. 东境高寒雪峰白昼（清冽开阔的 A 大调五声竖琴）
    alpine: {
      roots: [57, 54, 50, 52], // A3 -> F#m -> D3 -> E3
      melody: [69, 71, 73, 76, 78, 81, 83], // A4..B5
      restMin: 2.8,
      restMax: 5.2,
      tempo: 0.44,
      instrument: 'harp',
      accentInstrument: 'celesta',
    },
    // 7. 星夜孔明灯终局庆典（温暖治愈的 G 大调八音盒与竖琴）
    festival: {
      roots: [55, 52, 48, 50], // G3 -> Em -> C3 -> D3
      melody: [67, 69, 71, 74, 76, 79, 81, 83], // G4..B5
      restMin: 1.5,
      restMax: 2.9,
      tempo: 0.34,
      instrument: 'musicbox',
      accentInstrument: 'harp',
    },
  };

  class WatercolorMusicEngine {
    constructor(ctx, destination) {
      this.ctx = ctx;
      this.enabled = true;
      this.mood = 'day';
      this.chordStep = 0;
      this.lastNoteIdx = 2;
      this.nextPhraseTimer = 2.0; // 进入画面 2 秒后才轻柔响起第一句，给自然环境声先铺底
      this.duckLevel = 1.0;

      // 音乐总总线：musicBus -> duckGain -> musicGain -> destination
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0.48;

      this.duckGain = ctx.createGain();
      this.duckGain.gain.value = 1.0;

      this.dryBus = ctx.createGain();
      this.dryBus.gain.value = 0.85;

      this.dryBus.connect(this.duckGain);
      this.duckGain.connect(this.musicGain);
      this.musicGain.connect(destination);

      // 水彩空灵感立体声乒乓柔和回声（低通反馈延迟，模拟木质音乐厅/山谷回响）
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.34;

      const delayL = ctx.createDelay(1.0);
      const delayR = ctx.createDelay(1.0);
      delayL.delayTime.value = 0.29;
      delayR.delayTime.value = 0.43;

      const fbL = ctx.createGain();
      const fbR = ctx.createGain();
      fbL.gain.value = 0.30;
      fbR.gain.value = 0.28;

      const dampL = ctx.createBiquadFilter();
      const dampR = ctx.createBiquadFilter();
      dampL.type = 'lowpass';
      dampR.type = 'lowpass';
      dampL.frequency.value = 2100;
      dampR.frequency.value = 1850;

      const panL = this._createPanner(-0.55);
      const panR = this._createPanner(0.55);

      this.reverbSend.connect(delayL);
      delayL.connect(dampL);
      dampL.connect(panL).connect(this.duckGain);
      dampL.connect(fbL).connect(delayR);

      delayR.connect(dampR);
      dampR.connect(panR).connect(this.duckGain);
      dampR.connect(fbR).connect(delayL);

      // v1.9.1 预生成 1.5 秒柔和气声缓冲（专供春日/破晓气声木笛极轻吹气感，零嗡鸣底噪）
      const breathLen = Math.floor(ctx.sampleRate * 1.5);
      const breathBuf = ctx.createBuffer(1, breathLen, ctx.sampleRate);
      const bd = breathBuf.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < breathLen; i++) {
        lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;
        bd[i] = lp;
      }
      this.breathBuf = breathBuf;

      // 不再使用持续发声的振荡器长音垫（避免极光期间出现令人不适的低频“嗡嗡嗡”持续底噪），
      // 极光氛围改由清透留白的钢片琴/竖琴散板乐句自然营造空灵静谧感。
    }

    _createPanner(initialPan = 0) {
      if (typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner();
        p.pan.value = clamp(initialPan, -1, 1);
        return p;
      }
      return this.ctx.createGain();
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(this.enabled ? 0.48 : 0.0001, now, 0.22);
    }

    /** v1.9.1 根据天色、晨昏、降水、极光、庆典、四季与镜头所在区域平滑判断配乐情绪与四季变奏 */
    resolveMood(state) {
      if (state.festivalActive) return 'festival';
      if ((state.auroraAlpha || 0) > 0.28) return 'aurora';
      if ((state.rain || 0) > 0.28) return 'rain';
      if ((state.nightFactor || 0) > 0.55) return 'night';
      if ((state.dawnFactor || 0) > 0.36 && (state.dawnFactor || 0) >= (state.sunsetFactor || 0)) return 'dawn';
      if ((state.duskFactor || 0) > 0.36) return 'dusk';
      if ((state.camX || 1240) > 3020 && (state.temp || 0.55) < 0.56) return 'alpine';
      if (state.season !== undefined) {
        const sIdx = Math.floor(((state.season % 4) + 4) % 4);
        if (sIdx === 0) return 'spring_day';
        if (sIdx === 1) return 'summer_day';
        if (sIdx === 2) return 'autumn_day';
        return 'winter_day';
      }
      return 'day';
    }

    update(dt, state) {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      const nextMood = this.resolveMood(state);
      if (nextMood !== this.mood) {
        this.mood = nextMood;
        // 切换氛围时留一点呼吸停顿，让新情绪温柔承接
        this.nextPhraseTimer = Math.min(this.nextPhraseTimer, 1.35);
      }

      // 雷暴闪电或山火活跃时主动轻柔闪避音量，让雷鸣与灭火成为主角
      const intenseThreat = (state.fireCount || 0) > 0 || (state.flash || 0) > 0.15;
      const targetDuck = intenseThreat ? 0.30 : 1.0;
      this.duckLevel += (targetDuck - this.duckLevel) * Math.min(1, dt * 2.5);
      this.duckGain.gain.setTargetAtTime(this.duckLevel, now, 0.18);

      // 极光期间保持纯净静谧留白，不叠加持续嗡鸣垫音

      if (!this.enabled) return;

      this.nextPhraseTimer -= dt;
      if (this.nextPhraseTimer <= 0) {
        this.scheduleNextPhrase(state);
      }
    }

    /** 调度一段 2~4 音的水彩散板乐句（含柔和低音和声 + 级进优先旋律 + 自然人声式节奏呼吸） */
    scheduleNextPhrase(state) {
      const cfg = MOOD_SCALES[this.mood] || MOOD_SCALES.day;
      const now = this.ctx.currentTime + 0.04;
      const rootMidi = cfg.roots[this.chordStep % cfg.roots.length];
      this.chordStep = (this.chordStep + 1) % cfg.roots.length;

      // 1) 柔和低音和弦衬底（65% 概率伴随极轻的根音 + 五度开放和弦，赋予画面温度与稳重感）
      if (Math.random() < 0.72) {
        const bassVel = this.mood === 'festival' ? 0.085 : 0.072;
        this.playFeltPianoNote(midiToFreq(rootMidi), now, bassVel, -0.22, 3.2);
        if (Math.random() < 0.78) {
          // 延迟 70ms 轻扫五度音，营造手弹钢琴/竖琴的温暖滚奏感
          this.playFeltPianoNote(midiToFreq(rootMidi + 7), now + 0.075, bassVel * 0.74, 0.16, 2.8);
        }
      }

      // 2) 2~4 音级进优先的水彩五声旋律动机
      const noteCount = this.mood === 'festival'
        ? 3 + (Math.random() < 0.55 ? 1 : 0)
        : 2 + Math.floor(Math.random() * 3); // 2, 3, or 4 notes

      let cursor = now + (Math.random() < 0.5 ? 0.18 : 0.32);
      const scale = cfg.melody;
      let idx = clamp(this.lastNoteIdx, 0, scale.length - 1);

      for (let n = 0; n < noteCount; n++) {
        // 偏爱 ±1 或 ±2 度的自然级进，偶尔轻盈跳进 3 度，避免机械随机乱跳
        const stepChoices = [-2, -1, -1, 1, 1, 2, 3];
        let step = stepChoices[Math.floor(Math.random() * stepChoices.length)];
        if (idx <= 1 && step < 0) step = Math.abs(step);
        if (idx >= scale.length - 2 && step > 0) step = -Math.abs(step);
        idx = clamp(idx + step, 0, scale.length - 1);

        const freq = midiToFreq(scale[idx]);
        // 乐句内部强弱起伏（起音轻 -> 中段饱满 -> 尾音渐弱收束）
        const arch = n === 0 ? 0.85 : n === noteCount - 1 ? 0.72 : 1.0;
        const vel = (0.068 + Math.random() * 0.024) * arch;
        const pan = clamp(((idx / (scale.length - 1)) - 0.5) * 0.75 + (Math.random() - 0.5) * 0.18, -0.65, 0.65);

        const useAccent = n === noteCount - 1 && Math.random() < 0.48;
        let inst = useAccent ? cfg.accentInstrument : cfg.instrument;
        // 星夜也保留细腻四季音色变奏：冬夜偶现晶莹八音盒雪音，春夜偶现柔和竖琴
        if (this.mood === 'night' && state && state.season !== undefined) {
          const sIdx = Math.floor(((state.season % 4) + 4) % 4);
          if (sIdx === 3 && useAccent) inst = 'musicbox';
          else if (sIdx === 0 && useAccent) inst = 'harp';
        }
        this._playByInstrument(inst, freq, cursor, vel, pan);

        // 尾音偶发极轻高八度星光/冰晶泛音（极光、孔明灯庆典或银冬晴雪时格外清澈动人）
        if (
          n === noteCount - 1 &&
          (this.mood === 'aurora' || this.mood === 'festival' || this.mood === 'winter_day') &&
          Math.random() < 0.5
        ) {
          this.playCelestaNote(freq * 2, cursor + 0.14, vel * 0.42, -pan * 0.7, 2.2);
        }

        // 自然散板间隔（带微小呼吸延音）
        const beatMul = n === noteCount - 2 ? 1.25 : (0.85 + Math.random() * 0.45);
        cursor += cfg.tempo * beatMul;
      }

      this.lastNoteIdx = idx;

      // 下一句前的留白时间（风越大略紧凑一丝，静夜更舒缓）
      const phraseLen = cursor - now;
      const rest = lerp(cfg.restMin, cfg.restMax, Math.random());
      this.nextPhraseTimer = phraseLen + rest;
    }

    _playByInstrument(inst, freq, time, vel, pan) {
      if (inst === 'harp') {
        this.playHarpPluck(freq, time, vel, pan, 2.2);
      } else if (inst === 'celesta') {
        this.playCelestaNote(freq, time, vel * 0.92, pan, 2.4);
      } else if (inst === 'musicbox') {
        this.playMusicBoxNote(freq, time, vel * 0.88, pan, 2.1);
      } else if (inst === 'flute') {
        this.playWoodFluteNote(freq, time, vel * 0.86, pan, 1.55);
      } else if (inst === 'marimba') {
        this.playMarimbaNote(freq, time, vel * 0.95, pan, 1.35);
      } else {
        this.playFeltPianoNote(freq, time, vel, pan, 2.5);
      }
    }

    /** 1) 温暖毛毡钢琴（Felt Piano）：柔润三角波+基频正弦+随包络收拢的暖低通 */
    playFeltPianoNote(freq, time, vel, pan, dur = 2.4) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 2, time);
      osc2.detune.setValueAtTime(2.5, time);

      const g1 = ctx.createGain(); g1.gain.value = 0.78;
      const g2 = ctx.createGain(); g2.gain.value = 0.22;

      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(Math.min(2800, freq * 5.2), time);
      filt.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.65), time + dur * 0.75);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vel, time + 0.022);
      env.gain.exponentialRampToValueAtTime(vel * 0.34, time + dur * 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const panner = this._createPanner(pan);
      osc1.connect(g1).connect(filt);
      osc2.connect(g2).connect(filt);
      filt.connect(env).connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.reverbSend);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.06);
      osc2.stop(time + dur + 0.06);
    }

    /** 2) 尼龙竖琴拨弦（Warm Harp）：清脆柔和起音 + 自然泛音收尾 */
    playHarpPluck(freq, time, vel, pan, dur = 2.1) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);

      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(Math.min(3600, freq * 6.5), time);
      filt.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.4), time + dur * 0.65);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vel * 1.05, time + 0.009);
      env.gain.exponentialRampToValueAtTime(vel * 0.25, time + 0.42);
      env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const panner = this._createPanner(pan);
      osc.connect(filt).connect(env).connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.reverbSend);

      osc.start(time);
      osc.stop(time + dur + 0.05);
    }

    /** 3) 晶莹钢片琴（Celesta）：雨滴/星夜/极光专属水彩清音 */
    playCelestaNote(freq, time, vel, pan, dur = 2.3) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 3.0, time);

      const env1 = ctx.createGain();
      env1.gain.setValueAtTime(0.0001, time);
      env1.gain.linearRampToValueAtTime(vel, time + 0.012);
      env1.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const env2 = ctx.createGain();
      env2.gain.setValueAtTime(0.0001, time);
      env2.gain.linearRampToValueAtTime(vel * 0.16, time + 0.008);
      env2.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.28);

      const panner = this._createPanner(pan);
      osc1.connect(env1).connect(panner);
      osc2.connect(env2).connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.reverbSend);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.05);
      osc2.stop(time + dur * 0.35 + 0.05);
    }

    /** 4) 温润八音盒（Music Box）：孔明灯星夜庆典专属暖甜音色 */
    playMusicBoxNote(freq, time, vel, pan, dur = 2.0) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 2.0, time);
      osc2.detune.setValueAtTime(-3.5, time);

      const env1 = ctx.createGain();
      env1.gain.setValueAtTime(0.0001, time);
      env1.gain.linearRampToValueAtTime(vel * 0.95, time + 0.006);
      env1.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const env2 = ctx.createGain();
      env2.gain.setValueAtTime(0.0001, time);
      env2.gain.linearRampToValueAtTime(vel * 0.24, time + 0.005);
      env2.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.38);

      const panner = this._createPanner(pan);
      osc1.connect(env1).connect(panner);
      osc2.connect(env2).connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.reverbSend);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.05);
      osc2.stop(time + dur * 0.42 + 0.05);
    }

    /** 5) v1.9.1 宫崎骏牧歌气声木笛（Wood Flute）：春日与破晓晨曦专属，清润带轻柔颤音与微气声 */
    playWoodFluteNote(freq, time, vel, pan, dur = 1.55) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq * 0.992, time);
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.065);
      osc2.frequency.setValueAtTime(freq * 2.0, time);

      // 延迟渐入的极柔 5.2Hz 木笛自然颤音
      vib.type = 'sine';
      vib.frequency.setValueAtTime(5.2, time);
      vibGain.gain.setValueAtTime(0.0, time);
      vibGain.gain.linearRampToValueAtTime(freq * 0.0045, time + dur * 0.42);
      vib.connect(vibGain).connect(osc1.frequency);

      const g1 = ctx.createGain(); g1.gain.value = 0.86;
      const g2 = ctx.createGain(); g2.gain.value = 0.14;

      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(Math.min(3400, freq * 3.8), time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vel, time + 0.11);
      env.gain.setValueAtTime(vel * 0.84, time + dur * 0.58);
      env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const panner = this._createPanner(pan);
      osc1.connect(g1).connect(filt);
      osc2.connect(g2).connect(filt);
      filt.connect(env).connect(panner);

      // 极克制的木笛起吹轻气声（仅在起音 160ms 轻轻一拂）
      if (this.breathBuf) {
        const bSrc = ctx.createBufferSource();
        bSrc.buffer = this.breathBuf;
        const bFlt = ctx.createBiquadFilter();
        bFlt.type = 'bandpass';
        bFlt.frequency.setValueAtTime(Math.min(4200, freq * 2.2), time);
        bFlt.Q.value = 3.4;
        const bEnv = ctx.createGain();
        bEnv.gain.setValueAtTime(0.0001, time);
        bEnv.gain.linearRampToValueAtTime(vel * 0.16, time + 0.04);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
        bSrc.connect(bFlt).connect(bEnv).connect(panner);
        bSrc.start(time, Math.random() * 0.8);
        bSrc.stop(time + 0.26);
      }

      panner.connect(this.dryBus);
      panner.connect(this.reverbSend);

      osc1.start(time);
      osc2.start(time);
      vib.start(time);
      osc1.stop(time + dur + 0.06);
      osc2.stop(time + dur + 0.06);
      vib.stop(time + dur + 0.06);
    }

    /** 6) v1.9.1 暖阳木质马林巴（Warm Marimba）：盛夏白昼专属，圆润木琴敲击质感与清亮四倍泛音瞬态 */
    playMarimbaNote(freq, time, vel, pan, dur = 1.35) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 4.0, time); // 真实木琴管共鸣 4 倍泛音

      const env1 = ctx.createGain();
      env1.gain.setValueAtTime(0.0001, time);
      env1.gain.linearRampToValueAtTime(vel * 1.05, time + 0.008);
      env1.gain.exponentialRampToValueAtTime(vel * 0.22, time + 0.32);
      env1.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const env2 = ctx.createGain();
      env2.gain.setValueAtTime(0.0001, time);
      env2.gain.linearRampToValueAtTime(vel * 0.24, time + 0.004);
      env2.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);

      const panner = this._createPanner(pan);
      osc1.connect(env1).connect(panner);
      osc2.connect(env2).connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.reverbSend);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.05);
      osc2.stop(time + 0.12);
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.WatercolorMusicEngine = WatercolorMusicEngine;
})(window);
