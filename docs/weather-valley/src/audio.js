// audio.js — v1.4 横版微气候山谷空间声景与动态配乐总线（零外部资源 / 镜头空间立体声混音 / 全程序化 Web Audio）
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  class ValleyAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.compressor = null;
      this.ambientBus = null;
      this.sfxBus = null;
      this.music = null;

      this.muted = false;
      this.musicEnabled = true;
      this.initialized = false;

      // 相机空间上下文（供单次音效和连续声景自动立体声定位）
      this.camX = 1240;
      this.camZoom = 1.0;

      // 连续空间声景节点句柄
      this.noiseBuf = null;
      this.windGain = null;
      this.windFilter = null;
      this.rainGain = null;
      this.rainLP = null;
      this.rainPanner = null;
      this.fireGain = null;
      this.firePanner = null;

      // 区域立体声声景节点（西海岸浪涛 / 村口小溪 / 风车帆响 / 东境叠瀑 / 高寒山风）
      this.surfGain = null;
      this.surfFilter = null;
      this.surfPanner = null;
      this.surfPhase = 0;

      this.creekGain = null;
      this.creekSparkGain = null;
      this.creekFilter = null;
      this.creekPanner = null;

      this.windmillGain = null;
      this.windmillPanner = null;

      this.cascadeBodyGain = null;
      this.cascadeSprayGain = null;
      this.cascadePanner = null;

      this.alpineWindGain = null;
      this.alpineWindFilter = null;
      this.alpineWindPanner = null;

      // 生态与水轮偶发声景调度计时器
      this._gullTimer = 4.5;
      this._birdTimer = 3.2;
      this._cricketTimer = 2.0;
      this._lastWheelQuarter = 0;
    }

    _createPanner(initialPan = 0) {
      if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner();
        p.pan.value = clamp(initialPan, -1, 1);
        return p;
      }
      const g = this.ctx.createGain();
      g._noopPan = true;
      return g;
    }

    _setPan(node, panVal, timeConstant = 0.16) {
      if (!node || !this.ctx) return;
      if (node.pan && typeof node.pan.setTargetAtTime === 'function') {
        node.pan.setTargetAtTime(clamp(panVal, -0.82, 0.82), this.ctx.currentTime, timeConstant);
      }
    }

    /** 计算任意世界坐标 X 相对于当前镜头中心的空间临近度 [0..1] 与柔和立体声像 [-0.75..+0.75] */
    getSpatialMix(anchorX, falloffRadius) {
      const dx = anchorX - this.camX;
      const dist = Math.abs(dx);
      const norm = clamp(1 - dist / falloffRadius, 0, 1);
      // 平滑余弦衰减，漫游镜头时区域过渡如丝般顺滑
      const prox = norm * norm * (3 - 2 * norm);
      // 镜头拉近时，视野内的近景水声自然略微凸显
      const zoomBoost = lerp(0.84, 1.24, clamp((this.camZoom - 0.65) / 1.15, 0, 1));
      const pan = clamp(dx / (falloffRadius * 0.72), -0.75, 0.75);
      return { prox: clamp(prox * zoomBoost, 0, 1.25), rawProx: prox, pan };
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

      // 柔和母带压缩限幅器：保证雷声+瀑布+海浪+配乐叠加时始终温润不破音
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4.0;
      comp.attack.value = 0.008;
      comp.release.value = 0.22;
      comp.connect(ctx.destination);
      this.compressor = comp;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.36;
      master.connect(comp);
      this.master = master;

      this.ambientBus = ctx.createGain();
      this.ambientBus.gain.value = 0.92;
      this.ambientBus.connect(master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 1.0;
      this.sfxBus.connect(master);

      // 3 秒柔化粉红噪点循环缓冲（长度更长，消除短循环周期感）
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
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
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      this.noiseBuf = buf;

      const makeLoop = (offsetSec = 0) => {
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.loop = true;
        s.start(0, offsetSec % 2.9);
        return s;
      };

      // ---- 1) 全局山谷柔风 ----
      const wSrc = makeLoop(0.1);
      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 320;
      wFilter.Q.value = 1.6;
      const wGain = ctx.createGain();
      wGain.gain.value = 0.018;
      wSrc.connect(wFilter).connect(wGain).connect(this.ambientBus);
      this.windFilter = wFilter;
      this.windGain = wGain;

      // ---- 2) 温润水彩细雨（带通暖化，告别刺耳白噪） ----
      const rSrc = makeLoop(0.7);
      const rHP = ctx.createBiquadFilter();
      rHP.type = 'highpass';
      rHP.frequency.value = 1150;
      const rLP = ctx.createBiquadFilter();
      rLP.type = 'lowpass';
      rLP.frequency.value = 4600;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      const rPan = this._createPanner(0);
      rSrc.connect(rHP).connect(rLP).connect(rGain).connect(rPan).connect(this.ambientBus);
      this.rainLP = rLP;
      this.rainGain = rGain;
      this.rainPanner = rPan;

      // ---- 3) 森林山火噼啪底噪（空间定位至火源） ----
      const fSrc = makeLoop(1.3);
      const fFilter = ctx.createBiquadFilter();
      fFilter.type = 'bandpass';
      fFilter.frequency.value = 920;
      fFilter.Q.value = 0.9;
      const fGain = ctx.createGain();
      fGain.gain.value = 0;
      const fPan = this._createPanner(0);
      fSrc.connect(fFilter).connect(fGain).connect(fPan).connect(this.ambientBus);
      this.fireGain = fGain;
      this.firePanner = fPan;

      // ---- 4) 西海岸呼吸浪涛声（锚点 x=340，随潮汐浪涌呼吸起伏） ----
      const surfSrc = makeLoop(0.4);
      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 420;
      surfFilter.Q.value = 0.7;
      const surfGain = ctx.createGain();
      surfGain.gain.value = 0;
      const surfPan = this._createPanner(-0.5);
      surfSrc.connect(surfFilter).connect(surfGain).connect(surfPan).connect(this.ambientBus);
      this.surfFilter = surfFilter;
      this.surfGain = surfGain;
      this.surfPanner = surfPan;

      // ---- 5) 村口石桥潺潺小溪（锚点 x=940，双频段轻盈水花波纹） ----
      const crSrc = makeLoop(1.1);
      const crFilter = ctx.createBiquadFilter();
      crFilter.type = 'bandpass';
      crFilter.frequency.value = 1380;
      crFilter.Q.value = 1.5;
      const crGain = ctx.createGain();
      crGain.gain.value = 0;

      const crSpSrc = makeLoop(2.1);
      const crSpFilter = ctx.createBiquadFilter();
      crSpFilter.type = 'bandpass';
      crSpFilter.frequency.value = 2850;
      crSpFilter.Q.value = 2.2;
      const crSpGain = ctx.createGain();
      crSpGain.gain.value = 0;

      const crPan = this._createPanner(0);
      crSrc.connect(crFilter).connect(crGain).connect(crPan);
      crSpSrc.connect(crSpFilter).connect(crSpGain).connect(crPan);
      crPan.connect(this.ambientBus);
      this.creekFilter = crFilter;
      this.creekGain = crGain;
      this.creekSparkGain = crSpGain;
      this.creekPanner = crPan;

      // ---- 6) 大风车帆布轻响（锚点 x=1715，随风轮转动节律微响） ----
      const wmSrc = makeLoop(1.8);
      const wmFilter = ctx.createBiquadFilter();
      wmFilter.type = 'bandpass';
      wmFilter.frequency.value = 240;
      wmFilter.Q.value = 2.4;
      const wmGain = ctx.createGain();
      wmGain.gain.value = 0;
      const wmPan = this._createPanner(0);
      wmSrc.connect(wmFilter).connect(wmGain).connect(wmPan).connect(this.ambientBus);
      this.windmillGain = wmGain;
      this.windmillPanner = wmPan;

      // ---- 7) 东境双叠瀑与跌水潭水声（锚点 x=3040，厚实水帘体 + 晶莹水雾层） ----
      const casBodySrc = makeLoop(0.9);
      const casBodyFlt = ctx.createBiquadFilter();
      casBodyFlt.type = 'bandpass';
      casBodyFlt.frequency.value = 490;
      casBodyFlt.Q.value = 0.85;
      const casBodyGain = ctx.createGain();
      casBodyGain.gain.value = 0;

      const casSpraySrc = makeLoop(2.4);
      const casSprayFlt = ctx.createBiquadFilter();
      casSprayFlt.type = 'bandpass';
      casSprayFlt.frequency.value = 2650;
      casSprayFlt.Q.value = 1.1;
      const casSprayGain = ctx.createGain();
      casSprayGain.gain.value = 0;

      const casPan = this._createPanner(0.5);
      casBodySrc.connect(casBodyFlt).connect(casBodyGain).connect(casPan);
      casSpraySrc.connect(casSprayFlt).connect(casSprayGain).connect(casPan);
      casPan.connect(this.ambientBus);
      this.cascadeBodyGain = casBodyGain;
      this.cascadeSprayGain = casSprayGain;
      this.cascadePanner = casPan;

      // ---- 8) 东侧高寒雪峰清冽脊风（锚点 x=3820） ----
      const alpSrc = makeLoop(1.5);
      const alpFilter = ctx.createBiquadFilter();
      alpFilter.type = 'bandpass';
      alpFilter.frequency.value = 680;
      alpFilter.Q.value = 1.4;
      const alpGain = ctx.createGain();
      alpGain.gain.value = 0;
      const alpPan = this._createPanner(0.5);
      alpSrc.connect(alpFilter).connect(alpGain).connect(alpPan).connect(this.ambientBus);
      this.alpineWindFilter = alpFilter;
      this.alpineWindGain = alpGain;
      this.alpineWindPanner = alpPan;

      // ---- 9) 动态水彩五声配乐引擎 ----
      if (global.WeatherValley && global.WeatherValley.WatercolorMusicEngine) {
        this.music = new global.WeatherValley.WatercolorMusicEngine(ctx, master);
        this.music.setEnabled(this.musicEnabled);
      }

      this.initialized = true;
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.06);
      }
    }

    setMusicEnabled(enabled) {
      this.musicEnabled = !!enabled;
      if (this.music) {
        this.music.setEnabled(this.musicEnabled);
      }
    }

    /** 兼容旧调用接口（由 valleySim.js 调用，保持零破坏） */
    update(windStrength, rainStrength, fireCount, nightFactor = 0) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const w = Math.min(1, Math.abs(windStrength) / 260);
      this.windFilter.frequency.setTargetAtTime(250 + w * 620, now, 0.14);
      this.windGain.gain.setTargetAtTime(0.014 + w * 0.12, now, 0.14);

      // 雨声与山火声统一由 updateScene() 按镜头空间距离紧致混音，避免全图串音
      const f = Math.min(1, fireCount / 4);
      this.fireGain.gain.setTargetAtTime(f * 0.14, now, 0.18);
    }

    /** v1.4 核心：每帧根据镜头焦点、缩放倍率与全谷生态实时混合立体声空间声景与动态配乐 */
    updateScene(dt, state) {
      this.camX = state.camX !== undefined ? state.camX : this.camX;
      this.camZoom = state.zoom !== undefined ? state.zoom : this.camZoom;

      if (!this.initialized || !this.ctx) return;
      if (this.muted) return;

      const now = this.ctx.currentTime;
      const windNorm = clamp(Math.abs(state.wind || 0) / 240, 0, 1);
      const localRain = clamp(state.localRain !== undefined ? state.localRain : (state.rain || 0), 0, 1);
      const rainCloseness = clamp(state.rainCloseness !== undefined ? state.rainCloseness : localRain, 0, 1);
      const rainPan = clamp(state.rainPan || 0, -0.80, 0.80);
      const rain = localRain;
      const nf = clamp(state.nightFactor || 0, 0, 1);
      const temp = state.temp !== undefined ? state.temp : 0.56;

      // 0) 紧致局部立体声细雨（仅响应镜头近旁液态降雨，远雨自动柔和低通滤波 + 立体声偏移 + 迅速归零）
      this.rainGain.gain.setTargetAtTime(localRain * 0.19, now, 0.15);
      if (this.rainLP) {
        // 近处清脆通透（~4600Hz），略远柔和暖暗（~1600Hz），听感空间纵深立现
        const lpFreq = lerp(1600, 4800, clamp(rainCloseness * 0.72 + localRain * 0.28, 0, 1));
        this.rainLP.frequency.setTargetAtTime(lpFreq, now, 0.18);
      }
      this._setPan(this.rainPanner, rainPan, 0.14);

      // 1) 西海岸海湾浪涛（慢速 7.8s 潮浪呼吸 + 立体声像随镜头平滑左移/右移）
      const bay = this.getSpatialMix(340, 1180);
      this.surfPhase += dt * (0.78 + windNorm * 0.35);
      const waveBreath = 0.52 + 0.48 * Math.sin(this.surfPhase);
      const surfVol = bay.prox * (0.045 + windNorm * 0.055) * waveBreath;
      this.surfGain.gain.setTargetAtTime(surfVol, now, 0.18);
      this.surfFilter.frequency.setTargetAtTime(280 + waveBreath * 280 + windNorm * 220, now, 0.18);
      this._setPan(this.surfPanner, bay.pan);

      // 2) 村口小溪潺潺水声（随 creekLevel 动态涨落，旱时细流、雨后丰沛清脆）
      const creek = this.getSpatialMix(940, 880);
      const cLevel = clamp(state.creekLevel !== undefined ? state.creekLevel : 0.62, 0.1, 1);
      const ripple = 0.84 + 0.16 * Math.sin(now * 2.1);
      const creekVol = creek.prox * cLevel * 0.058 * ripple;
      const sparkVol = creek.prox * Math.max(0, cLevel - 0.22) * 0.028 * (0.75 + 0.25 * Math.sin(now * 3.7));
      this.creekGain.gain.setTargetAtTime(creekVol, now, 0.16);
      this.creekSparkGain.gain.setTargetAtTime(sparkVol, now, 0.16);
      this.creekFilter.frequency.setTargetAtTime(1150 + cLevel * 580, now, 0.2);
      this._setPan(this.creekPanner, creek.pan);

      // 3) 大风车帆布周期轻响（仅当镜头靠近风车且风力推动叶片旋转时微弱浮现）
      const mill = this.getSpatialMix(1715, 620);
      const bladePulse = Math.pow(Math.abs(Math.sin((state.windmillAngle || 0) * 2)), 2.2);
      const millVol = mill.prox * (0.008 + windNorm * 0.042) * bladePulse;
      this.windmillGain.gain.setTargetAtTime(millVol, now, 0.08);
      this._setPan(this.windmillPanner, mill.pan);

      // 4) 东境双叠瀑与跌水潭水声（锚点 x=3040，随天池下泄流量 watershedFlow 实时变化）
      const cas = this.getSpatialMix(3040, 1060);
      const wFlow = clamp(state.watershedFlow !== undefined ? state.watershedFlow : 0.45, 0.05, 1);
      const casBodyVol = cas.prox * (0.025 + wFlow * 0.095);
      const casSprayVol = cas.prox * (0.008 + wFlow * 0.042);
      this.cascadeBodyGain.gain.setTargetAtTime(casBodyVol, now, 0.16);
      this.cascadeSprayGain.gain.setTargetAtTime(casSprayVol, now, 0.16);
      this._setPan(this.cascadePanner, cas.pan);

      // 5) 东侧叠瀑水车木轮节律水舀轻声（镜头凑近 x=2813 时随木轮每转 90° 响起温柔木水声）
      const wm = this.getSpatialMix(2813, 540);
      const quarter = Math.floor((state.wheelAngle || 0) / (Math.PI * 0.5));
      if (quarter !== this._lastWheelQuarter) {
        this._lastWheelQuarter = quarter;
        if (wm.rawProx > 0.22 && wFlow > 0.16) {
          this._playWaterwheelScoop(wm.prox * wFlow, wm.pan);
        }
      }

      // 6) 东侧高寒雪峰清冽山风（锚点 x=3820）
      const alp = this.getSpatialMix(3820, 1080);
      const alpVol = alp.prox * (0.018 + windNorm * 0.068);
      this.alpineWindGain.gain.setTargetAtTime(alpVol, now, 0.2);
      this.alpineWindFilter.frequency.setTargetAtTime(640 + windNorm * 480, now, 0.2);
      this._setPan(this.alpineWindPanner, alp.pan);

      // 7) 山火声像定位
      if ((state.fireCount || 0) > 0 && state.fireAvgX !== undefined) {
        const fireSpatial = this.getSpatialMix(state.fireAvgX, 1400);
        this._setPan(this.firePanner, fireSpatial.pan);
      }

      // 8) 空间化生态自然点缀：远海鸥鸣 / 日间林鸟 / 仲夏夜虫鸣
      this._updateWildlifeAmbience(dt, { bay, rain, nf, temp, windNorm });

      // 9) 推进动态水彩五声配乐引擎（使用局部雨量，远山降雨不会误切村落晴日配乐）
      if (this.music) {
        this.music.update(dt, Object.assign({}, state, { rain: localRain }));
      }
    }

    _updateWildlifeAmbience(dt, env) {
      // A) 西海湾远海鸥鸣（晴朗白昼靠近海湾时偶发）
      if (env.bay.rawProx > 0.26 && env.nf < 0.45 && env.rain < 0.35) {
        this._gullTimer -= dt;
        if (this._gullTimer <= 0) {
          this._gullTimer = 8.5 + Math.random() * 9.0;
          this._playDistantSeagull(env.bay.rawProx, env.bay.pan);
        }
      }

      // B) 村落与松林清晨/白昼鸟鸣（x=1100..2750，晴暖无暴雨）
      const forest = this.getSpatialMix(2020, 1120);
      if (forest.rawProx > 0.22 && env.nf < 0.35 && env.rain < 0.30 && env.temp > 0.33) {
        this._birdTimer -= dt;
        if (this._birdTimer <= 0) {
          this._birdTimer = 6.0 + Math.random() * 7.5;
          const randPan = clamp(forest.pan + (Math.random() - 0.5) * 0.5, -0.75, 0.75);
          this._playWoodlandBird(forest.rawProx, randPan);
        }
      }

      // C) 仲夏星夜草坡柔缓虫鸣（温和短颤音簇，取代单调长蜂鸣，雪夜与高寒山顶自动静默）
      const meadow = this.getSpatialMix(1620, 1280);
      if (meadow.rawProx > 0.20 && env.nf > 0.52 && env.rain < 0.22 && env.temp > 0.30) {
        this._cricketTimer -= dt;
        if (this._cricketTimer <= 0) {
          this._cricketTimer = 2.6 + Math.random() * 3.8;
          const pan = clamp(meadow.pan + (Math.random() - 0.5) * 0.65, -0.78, 0.78);
          this._playCricketChirp(meadow.rawProx * env.nf, pan);
        }
      }
    }

    /** 极其克制的木水车舀水轻响（近距离观察水车时的 ASMR 级细节） */
    _playWaterwheelScoop(intensity, pan) {
      if (!this.ctx || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(intensity * 0.036, 0.004, 0.048);

      // 一点点温润木轴轻敲 + 短促水花
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.06);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol * 0.8, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1600 + Math.random() * 450;
      flt.Q.value = 1.6;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(vol * 1.1, now + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      const p = this._createPanner(pan);
      osc.connect(g).connect(p);
      src.connect(flt).connect(sg).connect(p);
      p.connect(this.ambientBus);

      osc.start(now);
      osc.stop(now + 0.09);
      src.start(now, Math.random() * 2.2);
      src.stop(now + 0.16);
    }

    /** 远海海鸥清淡鸣叫（2 声柔和滑音） */
    _playDistantSeagull(prox, pan) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(prox * 0.032, 0.008, 0.036);
      const calls = Math.random() < 0.55 ? 2 : 1;

      for (let i = 0; i < calls; i++) {
        const t0 = now + i * 0.36;
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        const p = this._createPanner(pan);

        const base = 1380 + Math.random() * 220;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(base * 0.92, t0);
        osc.frequency.exponentialRampToValueAtTime(base * 1.18, t0 + 0.09);
        osc.frequency.exponentialRampToValueAtTime(base * 0.78, t0 + 0.28);

        flt.type = 'bandpass';
        flt.frequency.value = base;
        flt.Q.value = 2.8;

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.30);

        osc.connect(flt).connect(g).connect(p).connect(this.ambientBus);
        osc.start(t0);
        osc.stop(t0 + 0.32);
      }
    }

    /** 林间清脆柔和双音雀鸣 */
    _playWoodlandBird(prox, pan) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(prox * 0.028, 0.006, 0.032);
      const motif = [2093, 2349, 2637, 3136]; // C7-D7-E7-G7 极轻柔和林鸟
      const count = 2 + (Math.random() < 0.35 ? 1 : 0);

      for (let i = 0; i < count; i++) {
        const t0 = now + i * (0.11 + Math.random() * 0.05);
        const f0 = motif[Math.floor(Math.random() * motif.length)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const p = this._createPanner(pan);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0 * 0.94, t0);
        osc.frequency.exponentialRampToValueAtTime(f0 * (i % 2 === 0 ? 1.08 : 0.98), t0 + 0.065);

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);

        osc.connect(g).connect(p).connect(this.ambientBus);
        osc.start(t0);
        osc.stop(t0 + 0.11);
      }
    }

    /** 仲夏夜温柔虫鸣（3 声极轻柔和短颤脉冲，绝不刺耳） */
    _playCricketChirp(intensity, pan) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(intensity * 0.018, 0.004, 0.022);
      const pitch = 3650 + Math.random() * 420;

      for (let i = 0; i < 3; i++) {
        const t0 = now + i * 0.065;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const p = this._createPanner(pan);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch, t0);

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.044);

        osc.connect(g).connect(p).connect(this.ambientBus);
        osc.start(t0);
        osc.stop(t0 + 0.05);
      }
    }

    // ==================== 交互与地标单次音效（支持可选空间声像） ====================

    _routeSfx(node, worldX) {
      if (worldX !== undefined) {
        const sp = this.getSpatialMix(worldX, 1800);
        const p = this._createPanner(sp.pan * 0.78);
        node.connect(p).connect(this.sfxBus);
      } else {
        node.connect(this.sfxBus);
      }
    }

    /** 两朵云融合成大积雨云时的“噗”声 */
    playCloudMerge(worldX) {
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
      osc.connect(gain);
      this._routeSfx(gain, worldX);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    /** 双击浓云劈雷：瞬态脆裂 + 深沉雷鸣 */
    playThunder(worldX) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuf;
      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'highpass';
      cFilter.frequency.value = 900;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.42, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      crack.connect(cFilter).connect(cGain);
      this._routeSfx(cGain, worldX);
      crack.start(now);
      crack.stop(now + 0.3);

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
      rumble.connect(rFilter).connect(rGain);
      this._routeSfx(rGain, worldX);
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

      src.connect(filter).connect(gain).connect(this.sfxBus);
      src.start(now);
      src.stop(now + 0.52);
    }

    /** 收获完成或满足村民心愿时的清脆五声音阶风铃声 */
    playWishChime() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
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
        osc.connect(gain).connect(this.sfxBus);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + 0.45);
      }
    }

    /** 村落扩建升级时的温暖吉卜力竖琴/钢片琴四音琶音 */
    playUpgradeFanfare() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < chord.length; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(chord[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
        osc.connect(gain).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 0.88);
      }
    }

    /** 雨后双彩虹浮现时的空灵水彩竖琴泛音 */
    playRainbowChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [587.33, 739.99, 880.0, 1174.66, 1318.5];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.095;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.085, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.15);
        osc.connect(gain).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 1.2);
      }
    }

    /** 商船进港靠岸时的温柔远海木笛/汽笛双音 */
    playShipHorn() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const freqs = [220.0, 277.18];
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
        osc.connect(filter).connect(gain);
        this._routeSfx(gain, 520);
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
        ? [659.25, 587.33, 493.88, 392.0]
        : [392.0, 493.88, 587.33, 783.99];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.11, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
        osc.connect(gain).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 1.15);
      }
    }

    /** 解锁手账奇观水彩邮票时的轻柔盖章感 + 温暖三音木琴泛音 */
    playStampUnlock() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(165, now);
      thud.frequency.exponentialRampToValueAtTime(72, now + 0.09);
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      thud.connect(tGain).connect(this.sfxBus);
      thud.start(now);
      thud.stop(now + 0.12);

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
        osc.connect(gain).connect(this.sfxBus);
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
      osc.connect(gain);
      this._routeSfx(gain, 3632);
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
        osc.connect(gain);
        this._routeSfx(gain, 1780);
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
        osc.connect(gain);
        this._routeSfx(gain, 3632);
        osc.start(t0);
        osc.stop(t0 + 0.75);
      }
    }

    /** 高寒星夜极光浮现时的清透风铃竖琴微光琶音（短促晶莹起音 + 轻柔立体声散落，彻底告别闷响与嗡鸣） */
    playAuroraChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // 高音区清透大九五声微光（D5 - F#5 - A5 - B5 - E6），像星光与风铃拂过雪峰
      const notes = [587.33, 739.99, 880.0, 987.77, 1318.51];
      const pans = [-0.45, -0.20, 0.05, 0.28, 0.50];

      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.13;
        const freq = notes[i];

        // 柔和竖琴/钢片琴基音 + 极轻二倍清亮泛音（快速衰减，绝无沉闷嗡声）
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t0);
        osc2.frequency.setValueAtTime(freq * 2.0, t0);

        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(Math.min(4200, freq * 4.5), t0);
        filt.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 1.6), t0 + 0.9);

        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(0.0001, t0);
        g1.gain.linearRampToValueAtTime(0.052, t0 + 0.014);
        g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);

        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.0001, t0);
        g2.gain.linearRampToValueAtTime(0.014, t0 + 0.010);
        g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);

        const pan = this._createPanner(pans[i]);
        osc1.connect(g1).connect(filt);
        osc2.connect(g2).connect(filt);
        filt.connect(pan).connect(this.sfxBus);

        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(t0 + 1.42);
        osc2.stop(t0 + 0.44);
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
        osc.connect(gain);
        this._routeSfx(gain, 1895);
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
        osc.connect(gain);
        this._routeSfx(gain, 2790);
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
        osc.connect(gain);
        this._routeSfx(gain, 3190);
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
          src.connect(flt).connect(g);
          this._routeSfx(g, 1220);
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
      osc.connect(g2);
      this._routeSfx(g2, 1220);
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
        osc.connect(gain);
        this._routeSfx(gain, 540);
        osc.start(t0);
        osc.stop(t0 + 0.20);
      }
    }

    /** 星夜孔明灯终局庆典：温暖治愈的星夜八音盒五声上行和弦 */
    playLanternFestivalChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [392.0, 493.88, 587.33, 739.99, 880.0, 1174.66];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.13;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.095, t0 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.85);
        osc.connect(gain).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 1.95);
      }
    }

    /** v1.5 高山天池冰面解冻清脆裂响（冰晶脆裂 + 深水春汛回声） */
    playIceCrack(worldX = 3410) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        for (let k = 0; k < 3; k++) {
          const t0 = now + k * 0.085;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuf;
          const flt = ctx.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.value = 2600 + k * 550;
          flt.Q.value = 3.2;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(0.18 - k * 0.03, t0 + 0.006);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
          src.connect(flt).connect(g);
          this._routeSfx(g, worldX);
          src.start(t0, Math.random() * 2.0);
          src.stop(t0 + 0.13);
        }
      }
      const notes = [1046.5, 1318.5, 1567.98];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + 0.04 + i * 0.075;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.085, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.58);
      }
    }

    /** v1.6 西海座头鲸喷气水柱与温柔远海鲸鸣 */
    playWhaleSpout(worldX = 280) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1) 柔和长气柱喷雾声
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(620, now);
        flt.frequency.exponentialRampToValueAtTime(1450, now + 0.35);
        flt.frequency.exponentialRampToValueAtTime(520, now + 0.95);
        flt.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
        src.connect(flt).connect(g);
        this._routeSfx(g, worldX);
        src.start(now, Math.random() * 1.5);
        src.stop(now + 1.1);
      }

      // 2) 空灵温柔的低频远海鲸鸣滑音
      const osc = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.72);
      osc.frequency.exponentialRampToValueAtTime(148, now + 1.65);
      g2.gain.setValueAtTime(0.001, now + 0.18);
      g2.gain.linearRampToValueAtTime(0.075, now + 0.45);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 1.72);
      osc.connect(g2);
      this._routeSfx(g2, worldX);
      osc.start(now + 0.18);
      osc.stop(now + 1.78);
    }

    /** v1.6 快速交叉划风卷起小微旋风时的轻盈螺旋风笛感呼啸 */
    playWhirlwind(worldX) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = 4.2;
      flt.frequency.setValueAtTime(420, now);
      flt.frequency.exponentialRampToValueAtTime(1180, now + 0.45);
      flt.frequency.exponentialRampToValueAtTime(520, now + 1.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      src.connect(flt).connect(g);
      this._routeSfx(g, worldX);
      src.start(now, Math.random() * 1.2);
      src.stop(now + 1.30);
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
        src.connect(flt).connect(g).connect(this.sfxBus);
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
      osc.connect(gain).connect(this.sfxBus);
      osc.start(now + 0.08);
      osc.stop(now + 0.48);
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyAudio = ValleyAudio;
})(window);
