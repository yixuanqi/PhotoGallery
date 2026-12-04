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

      // v1.9.1 四季差异化自然声景连续层（盛夏远蝉柔鸣 / 金秋风吹落叶沙沙）
      this.cicadaGain = null;
      this.cicadaFilter = null;
      this.cicadaPanner = null;
      this.cicadaPhase = 0;

      this.autumnLeafGain = null;
      this.autumnLeafFilter = null;
      this.autumnLeafPanner = null;

      // 生态与水轮偶发声景调度计时器
      this._gullTimer = 4.5;
      this._birdTimer = 3.2;
      this._cricketTimer = 2.0;
      this._snowfinchTimer = 4.0;
      this._hearthTimer = 1.4;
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
        this.ensureRunning();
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

      // ---- 8b) v1.9.1 盛夏远蝉柔鸣层（极轻空灵、绝不刺耳的 3950Hz 暖阳蝉鸣薄纱，锚点林缘草坡 x=1960） ----
      const cicSrc = makeLoop(0.55);
      const cicFlt = ctx.createBiquadFilter();
      cicFlt.type = 'bandpass';
      cicFlt.frequency.value = 3950;
      cicFlt.Q.value = 6.5;
      const cicGain = ctx.createGain();
      cicGain.gain.value = 0;
      const cicPan = this._createPanner(0.15);
      cicSrc.connect(cicFlt).connect(cicGain).connect(cicPan).connect(this.ambientBus);
      this.cicadaFilter = cicFlt;
      this.cicadaGain = cicGain;
      this.cicadaPanner = cicPan;

      // ---- 8c) v1.9.1 金秋秋风干叶沙沙层（仅秋季起风时在林坡/草坡轻盈浮现，锚点 x=1880） ----
      const leafSrc = makeLoop(1.9);
      const leafFlt = ctx.createBiquadFilter();
      leafFlt.type = 'bandpass';
      leafFlt.frequency.value = 2150;
      leafFlt.Q.value = 1.7;
      const leafGain = ctx.createGain();
      leafGain.gain.value = 0;
      const leafPan = this._createPanner(0);
      leafSrc.connect(leafFlt).connect(leafGain).connect(leafPan).connect(this.ambientBus);
      this.autumnLeafFilter = leafFlt;
      this.autumnLeafGain = leafGain;
      this.autumnLeafPanner = leafPan;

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

    /** iOS / 移动端来电、控制中心或切后台后自动恢复 suspended / interrupted 音频上下文 */
    ensureRunning() {
      if (!this.initialized || !this.ctx || this.muted) return;
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().catch(() => {});
      }
    }

    /** WebView 切后台自动挂起音频，避免后台持续发声 */
    suspendForBackground() {
      if (!this.initialized || !this.ctx) return;
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }

    /** 返回前台自动恢复音频（兼容 iOS interrupted 与 suspended 状态） */
    resumeFromBackground() {
      this.ensureRunning();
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

      // 7b) v1.9.1 四季权重与昼夜海陆风滤波微调（白昼海风轻朗 / 星夜陆风略偏清冽低柔）
      const sw = this._getSeasonWeights(state.season !== undefined ? state.season : 0.55);
      const signedWind = state.wind || 0;
      if (this.windFilter) {
        const breezeTint = signedWind < -12 && nf > 0.35 ? -45 : (signedWind > 14 && nf < 0.35 ? 35 : 0);
        this.windFilter.frequency.setTargetAtTime(clamp(250 + windNorm * 620 + breezeTint, 180, 960), now, 0.22);
      }

      // 7c) v1.9.1 盛夏远蝉微鸣（晴暖白昼林缘轻柔脉动，入夜、下雨或降温自动淡出）
      const woods = this.getSpatialMix(1960, 1180);
      if (this.cicadaGain && this.cicadaFilter) {
        const summerSun = clamp(sw.summer * (1 - nf * 1.9) * (1 - rain * 2.5) * clamp((temp - 0.48) / 0.22, 0, 1), 0, 1);
        this.cicadaPhase += dt * 4.4;
        const cicWave = 0.58 + 0.42 * Math.sin(this.cicadaPhase) * Math.sin(this.cicadaPhase * 0.23 + 0.7);
        const cicVol = woods.prox * summerSun * 0.017 * cicWave;
        this.cicadaGain.gain.setTargetAtTime(cicVol, now, 0.24);
        this.cicadaFilter.frequency.setTargetAtTime(3820 + cicWave * 280, now, 0.22);
        this._setPan(this.cicadaPanner, woods.pan);
      }

      // 7d) v1.9.1 金秋秋风干叶沙沙层（秋季起风时草坡与橡树林缘轻柔沙沙作响）
      const autumnSlope = this.getSpatialMix(1820, 1280);
      if (this.autumnLeafGain && this.autumnLeafFilter) {
        const dryAutumn = clamp(sw.autumn * (1 - rain * 2.4) * clamp((windNorm - 0.08) / 0.55, 0, 1), 0, 1);
        const gustWave = 0.65 + 0.35 * Math.sin(now * 1.9 + 0.8);
        const leafVol = autumnSlope.prox * dryAutumn * 0.036 * gustWave;
        this.autumnLeafGain.gain.setTargetAtTime(leafVol, now, 0.22);
        this.autumnLeafFilter.frequency.setTargetAtTime(1850 + windNorm * 720, now, 0.22);
        this._setPan(this.autumnLeafPanner, autumnSlope.pan);
      }

      // 8) 空间化四季生态自然点缀：远海鸥鸣 / 春莺清啭与林鸟 / 夏夜虫鸣与秋夜金铃子 / 冬雪雀与暖窗壁炉噼啪
      const dawnFactor = clamp(state.dawnFactor || 0, 0, 1);
      const groundSnow = clamp(state.groundSnow || 0, 0, 1);
      this._updateWildlifeAmbience(dt, { bay, rain, nf, temp, windNorm, sw, dawnFactor, groundSnow });

      // 9) 推进动态水彩五声配乐引擎（使用局部雨量，远山降雨不会误切村落晴日配乐）
      if (this.music) {
        this.music.update(dt, Object.assign({}, state, { rain: localRain }));
      }
    }

    _getSeasonWeights(season = 0.55) {
      const s = ((season % 4) + 4) % 4;
      const dist = (c) => {
        let d = Math.abs(s - c);
        if (d > 2) d = 4 - d;
        return d;
      };
      const smooth = (d) => {
        const t = clamp((1.0 - d) / 0.75, 0, 1);
        return t * t * (3 - 2 * t);
      };
      const wSpr = smooth(dist(0.5));
      const wSum = smooth(dist(1.5));
      const wAut = smooth(dist(2.5));
      const wWin = smooth(dist(3.5));
      const sum = wSpr + wSum + wAut + wWin || 1;
      return { spring: wSpr / sum, summer: wSum / sum, autumn: wAut / sum, winter: wWin / sum };
    }

    _updateWildlifeAmbience(dt, env) {
      const sw = env.sw || { spring: 0.5, summer: 0.5, autumn: 0, winter: 0 };

      // A) 西海湾远海鸥鸣（晴朗白昼靠近海湾时偶发）
      if (env.bay.rawProx > 0.26 && env.nf < 0.45 && env.rain < 0.35) {
        this._gullTimer -= dt;
        if (this._gullTimer <= 0) {
          this._gullTimer = 8.5 + Math.random() * 9.0;
          this._playDistantSeagull(env.bay.rawProx, env.bay.pan);
        }
      }

      // B) 村落与松林清晨/白昼鸟鸣：春季升级为双声部莺燕清啭（破晓晨曦更灵动！），夏秋为温和林雀
      const forest = this.getSpatialMix(2020, 1120);
      if (forest.rawProx > 0.22 && env.nf < 0.38 && env.rain < 0.30 && env.temp > 0.33 && sw.winter < 0.55) {
        const springRate = 1.0 + sw.spring * 0.55 + (env.dawnFactor || 0) * 0.45;
        this._birdTimer -= dt * springRate;
        if (this._birdTimer <= 0) {
          this._birdTimer = 5.6 + Math.random() * 7.2;
          const randPan = clamp(forest.pan + (Math.random() - 0.5) * 0.5, -0.75, 0.75);
          if (sw.spring > 0.42 && Math.random() < 0.68) {
            this._playSpringSongbird(forest.rawProx, randPan);
          } else {
            this._playWoodlandBird(forest.rawProx, randPan);
          }
        }
      }

      // C) 星夜草坡虫鸣：夏季为仲夏蟋蟀短颤，秋季切换为清越柔甜的「秋夜金铃子/松虫」银铃颤鸣！
      const meadow = this.getSpatialMix(1620, 1280);
      if (meadow.rawProx > 0.20 && env.nf > 0.52 && env.rain < 0.22 && env.temp > 0.30 && sw.winter < 0.45) {
        this._cricketTimer -= dt;
        if (this._cricketTimer <= 0) {
          this._cricketTimer = 2.6 + Math.random() * 3.8;
          const pan = clamp(meadow.pan + (Math.random() - 0.5) * 0.65, -0.78, 0.78);
          if (sw.autumn > 0.45) {
            this._playAutumnBellCricket(meadow.rawProx * env.nf, pan);
          } else {
            this._playCricketChirp(meadow.rawProx * env.nf, pan);
          }
        }
      }

      // D) v1.9.1 冬季晴雪雪雀晶莹微鸣（林缘/村落寒冷白昼偶发）
      if ((sw.winter > 0.38 || env.groundSnow > 0.35) && forest.rawProx > 0.20 && env.nf < 0.42 && env.rain < 0.30) {
        this._snowfinchTimer -= dt;
        if (this._snowfinchTimer <= 0) {
          this._snowfinchTimer = 7.2 + Math.random() * 8.5;
          const pan = clamp(forest.pan + (Math.random() - 0.5) * 0.55, -0.76, 0.76);
          this._playWinterSnowfinch(forest.rawProx, pan);
        }
      }

      // E) v1.9.1 冬日/寒夜农舍暖窗壁炉松木轻噼啪（镜头靠近农舍 x=1220 时呈现治愈室内暖意 ASMR！）
      const hearth = this.getSpatialMix(1220, 620);
      const coldCozy = (sw.winter > 0.35 || env.temp < 0.36) && (env.nf > 0.28 || sw.winter > 0.52);
      if (coldCozy && hearth.rawProx > 0.28 && env.rain < 0.45) {
        this._hearthTimer -= dt;
        if (this._hearthTimer <= 0) {
          this._hearthTimer = 0.75 + Math.random() * 1.45;
          this._playHearthCrackle(hearth.rawProx, hearth.pan);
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

    /** v1.9.1 春季专属：双声部莺燕清啭（灵动上扬滑音 + 柔美三连颤音，明朗治愈） */
    _playSpringSongbird(prox, pan) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(prox * 0.026, 0.006, 0.032);
      const phrase = [
        { dt: 0.00, f0: 2349, f1: 2960, dur: 0.095 }, // D7 -> F#7
        { dt: 0.11, f0: 2637, f1: 3520, dur: 0.110 }, // E7 -> A7
        { dt: 0.24, f0: 3136, f1: 2960, dur: 0.075 }, // G7 -> F#7
        { dt: 0.33, f0: 2960, f1: 3520, dur: 0.125 }, // F#7 -> A7
      ];
      const shift = Math.random() < 0.5 ? 1.0 : 0.89;
      for (let i = 0; i < phrase.length; i++) {
        const n = phrase[i];
        const t0 = now + n.dt;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const p = this._createPanner(pan);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.f0 * shift, t0);
        osc.frequency.exponentialRampToValueAtTime(n.f1 * shift, t0 + n.dur * 0.85);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
        osc.connect(g).connect(p).connect(this.ambientBus);
        osc.start(t0);
        osc.stop(t0 + n.dur + 0.02);
      }
    }

    /** v1.9.1 秋夜专属：金铃子 / 松虫清越银铃颤音（极轻柔、带淡音乐盒质感） */
    _playAutumnBellCricket(intensity, pan) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(intensity * 0.014, 0.003, 0.018);
      const base = 4280 + Math.random() * 280;
      const pulses = 5 + (Math.random() < 0.45 ? 2 : 0);
      for (let i = 0; i < pulses; i++) {
        const t0 = now + i * 0.052;
        const arch = Math.sin(((i + 0.5) / pulses) * Math.PI);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const p = this._createPanner(pan);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol * (0.45 + 0.55 * arch), t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);
        osc.connect(g).connect(p).connect(this.ambientBus);
        osc.start(t0);
        osc.stop(t0 + 0.048);
      }
    }

    /** v1.9.1 冬季专属：雪雀清冽晶莹短鸣（高透纯净双点音） */
    _playWinterSnowfinch(prox, pan) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(prox * 0.022, 0.005, 0.026);
      const notes = [3136, 3520, 2794];
      const f = notes[Math.floor(Math.random() * notes.length)];
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const p = this._createPanner(pan);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * (i === 0 ? 1.0 : 1.06), t0);
        osc.frequency.exponentialRampToValueAtTime(f * 0.96, t0 + 0.055);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);
        osc.connect(g).connect(p).connect(this.ambientBus);
        osc.start(t0);
        osc.stop(t0 + 0.075);
      }
    }

    /** v1.9.1 冬日/寒夜农舍暖窗壁炉松木微噼啪（极克制温暖木柴脆裂与暖低频余烬） */
    _playHearthCrackle(prox, pan) {
      if (!this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(prox * 0.026, 0.004, 0.032);
      const snaps = 1 + (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < snaps; i++) {
        const t0 = now + i * (0.04 + Math.random() * 0.09);
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400 + Math.random() * 1400;
        bp.Q.value = 3.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.032 + Math.random() * 0.025);
        const p = this._createPanner(pan);
        src.connect(bp).connect(g).connect(p).connect(this.ambientBus);
        src.start(t0, Math.random() * 2.2);
        src.stop(t0 + 0.07);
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

    /** v1.8.3 跨区叙事：天池浮冰顺叠瀑撞击木质水轮的清脆冰木碰撞声 */
    playIceWheelHit(worldX = 2813, intensity = 0.8) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const amp = Math.max(0.35, Math.min(1.15, intensity));

      // 1) 木质水轮厚实闷响
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(128 + Math.random() * 22, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.15 * amp, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(g);
      this._routeSfx(g, worldX);
      osc.start(now);
      osc.stop(now + 0.19);

      // 2) 冰片迸裂清脆冰晶泛音
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2800 + Math.random() * 800;
        bp.Q.value = 3.0;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.12 * amp, now + 0.005);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        src.connect(bp).connect(ng);
        this._routeSfx(ng, worldX);
        src.start(now, Math.random() * 2.0);
        src.stop(now + 0.14);
      }
      const chimeFreq = 1174.66 + (Math.random() < 0.5 ? 0 : 143.84);
      const cOsc = ctx.createOscillator();
      const cg = ctx.createGain();
      cOsc.type = 'sine';
      cOsc.frequency.setValueAtTime(chimeFreq, now + 0.015);
      cg.gain.setValueAtTime(0.001, now + 0.015);
      cg.gain.linearRampToValueAtTime(0.055 * amp, now + 0.025);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      cOsc.connect(cg);
      this._routeSfx(cg, worldX);
      cOsc.start(now + 0.015);
      cOsc.stop(now + 0.36);
    }

    /** v1.8.3 跨区叙事：小溪放入宣纸纸船的轻柔落水木琴音 */
    playPaperBoatLaunch(worldX = 940) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // 轻柔水滴落入音
      const drop = ctx.createOscillator();
      const dg = ctx.createGain();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(340, now);
      drop.frequency.exponentialRampToValueAtTime(640, now + 0.075);
      dg.gain.setValueAtTime(0.001, now);
      dg.gain.linearRampToValueAtTime(0.075, now + 0.01);
      dg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      drop.connect(dg);
      this._routeSfx(dg, worldX);
      drop.start(now);
      drop.stop(now + 0.14);

      // 温暖五声双音
      const scale = [587.33, 659.25, 783.99, 880.0, 1046.5];
      const base = scale[Math.floor(Math.random() * scale.length)];
      [1, 1.5].forEach((mult, idx) => {
        const t0 = now + 0.04 + idx * 0.07;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * mult, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.068 : 0.036, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.58);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.62);
      });
    }

    /** v1.8.3 跨区叙事：仲夏蓝眼泪跃鲸蓄势深海低吟 */
    playWhaleBreachCall(worldX = 280) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(360, now);
      this._routeSfx(lp, worldX);

      [1, 1.498].forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(112 * ratio, now);
        osc.frequency.linearRampToValueAtTime(164 * ratio, now + 0.85);
        osc.frequency.exponentialRampToValueAtTime(96 * ratio, now + 2.25);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.038, now + 0.45);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
        osc.connect(g).connect(lp);
        osc.start(now);
        osc.stop(now + 2.42);
      });
    }

    /** v1.8.3 跨区叙事：蓝眼泪跃鲸重击落水巨浪与莹蓝星辉余韵 */
    playWhaleBreachSplash(worldX = 280) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1) 厚重深海浪涌冲击
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(980, now);
        lp.frequency.exponentialRampToValueAtTime(210, now + 1.35);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
        src.connect(lp).connect(g);
        this._routeSfx(g, worldX);
        src.start(now, Math.random() * 1.5);
        src.stop(now + 1.5);
      }

      // 2) 深水低频水压闷震
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(92, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.42);
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(0.16, now + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      sub.connect(sg);
      this._routeSfx(sg, worldX);
      sub.start(now);
      sub.stop(now + 0.50);

      // 3) 蓝眼泪星辉泛起的水晶琶音
      const notes = [659.25, 783.99, 987.77, 1318.51];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + 0.08 + i * 0.095;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.052, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.15);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 1.2);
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

    /** v1.7.1 划切分云：轻盈蓬松的空气撕裂与双侧软云弹开声 */
    playCloudSplit(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = 1.9;
        flt.frequency.setValueAtTime(1250, now);
        flt.frequency.exponentialRampToValueAtTime(480, now + 0.22);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.16, now + 0.022);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        src.connect(flt).connect(g);
        this._routeSfx(g, worldX);
        src.start(now, Math.random() * 1.8);
        src.stop(now + 0.26);
      }
      // 两声极轻错开的柔泡音，呼应一分为二
      const freqs = [330, 265];
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.045;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqs[i], t0);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.72, t0 + 0.11);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.075, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
        osc.connect(g);
        this._routeSfx(g, worldX !== undefined ? worldX + (i === 0 ? -90 : 90) : undefined);
        osc.start(t0);
        osc.stop(t0 + 0.16);
      }
    }

    /** v1.7.1 高空画圈低压聚云：柔和空灵的盘旋空气流动感 */
    playCycloneGather(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = 2.8;
        flt.frequency.setValueAtTime(340, now);
        flt.frequency.exponentialRampToValueAtTime(840, now + 0.55);
        flt.frequency.exponentialRampToValueAtTime(420, now + 1.25);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.25);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.32);
        src.connect(flt).connect(g);
        this._routeSfx(g, worldX);
        src.start(now, Math.random() * 1.4);
        src.stop(now + 1.38);
      }
      const notes = [440, 587.33, 659.25];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(0.036, t0 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.55);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.58);
      }
    }

    /** v1.7.1 弹跳小冰雹清脆敲击声（严格按镜头空间距离衰减，屋顶呈清脆瓦/木敲音，草地呈轻冰粒弹跳音） */
    playHailTap(worldX, isRoof = false) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const sp = this.getSpatialMix(worldX !== undefined ? worldX : this.camX, 680);
      if (sp.rawProx < 0.06) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(sp.prox * (isRoof ? 0.082 : 0.046), 0.004, 0.095);

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isRoof ? 'triangle' : 'sine';
      const baseF = isRoof ? (920 + Math.random() * 480) : (1680 + Math.random() * 720);
      osc.frequency.setValueAtTime(baseF, now);
      osc.frequency.exponentialRampToValueAtTime(baseF * (isRoof ? 0.55 : 0.78), now + 0.045);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (isRoof ? 0.065 : 0.045));

      const pan = this._createPanner(sp.pan * 0.8);
      osc.connect(g).connect(pan).connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    /** v1.7.2 避雷铜针安全导流雷电：柔和电火花瞬态 + 悠扬温暖的青铜共鸣和弦 */
    playLightningTamed(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1) 轻柔克制的导流电弧嘶响（远比野雷温柔）
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = 2.4;
        flt.frequency.setValueAtTime(1850, now);
        flt.frequency.exponentialRampToValueAtTime(520, now + 0.34);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        src.connect(flt).connect(g);
        this._routeSfx(g, worldX);
        src.start(now, Math.random() * 1.5);
        src.stop(now + 0.38);
      }

      // 2) 温暖清越的铜钟与五声泛音共鸣（D4 - A4 - D5 - F#5）
      const partials = [
        [293.66, 0.13, 2.2],
        [440.0,  0.095, 1.85],
        [587.33, 0.08, 1.55],
        [739.99, 0.055, 1.25],
      ];
      for (let i = 0; i < partials.length; i++) {
        const [freq, amp, dur] = partials[i];
        const t0 = now + 0.02 + i * 0.045;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      }
    }

    /** v1.7.2 村落首次习得避雷铜针防灾智慧时的清亮红铜叮咚三音 */
    playRodInstalled(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [587.33, 880.0, 1174.66];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.10;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(0.09, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.72);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.76);
      }
    }

    /** v1.7.3 屋檐玻璃/青瓷风铃清透叮咚声（空间距离衰减 + 极轻盈泛音） */
    playWindChime(worldX, strength = 0.6) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const sp = this.getSpatialMix(worldX !== undefined ? worldX : this.camX, 820);
      if (sp.rawProx < 0.08) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(sp.prox * strength * 0.055, 0.005, 0.072);
      // 宫崎骏夏日玻璃风铃清透高频五声音阶（E6 / F#6 / A6 / B6 / D7）
      const pool = [1318.51, 1479.98, 1760.0, 1975.53, 2349.32];
      const count = strength > 0.65 ? 3 : 2;

      for (let i = 0; i < count; i++) {
        const t0 = now + i * (0.09 + Math.random() * 0.06);
        const freq = pool[Math.floor(Math.random() * pool.length)];
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        const go = ctx.createGain();
        const pan = this._createPanner(sp.pan * 0.82);

        osc.type = 'sine';
        over.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        over.frequency.setValueAtTime(freq * 2.756, t0); // 玻璃/金属铃非整倍清脆泛音

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.007);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.92);

        go.gain.setValueAtTime(0.0001, t0);
        go.gain.linearRampToValueAtTime(vol * 0.22, t0 + 0.004);
        go.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

        osc.connect(g).connect(pan);
        over.connect(go).connect(pan);
        pan.connect(this.sfxBus);

        osc.start(t0);
        over.start(t0);
        osc.stop(t0 + 0.96);
        over.stop(t0 + 0.28);
      }
    }

    /** v1.7.3 屋檐红铜雨链水滴落入素陶蓄水缸的清灵水琴音（水琴窟质感，严格空间衰减） */
    playRainChainDrop(worldX, strength = 0.65) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const sp = this.getSpatialMix(worldX !== undefined ? worldX : this.camX, 720);
      if (sp.rawProx < 0.10) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(sp.prox * strength * 0.048, 0.004, 0.064);

      const notes = [659.25, 783.99, 880.0, 1046.5, 1174.66];
      const baseF = notes[Math.floor(Math.random() * notes.length)];

      // 1) 水滴入缸的清脆向上滑频水泡音
      const dropOsc = ctx.createOscillator();
      const dg = ctx.createGain();
      dropOsc.type = 'sine';
      dropOsc.frequency.setValueAtTime(baseF * 0.72, now);
      dropOsc.frequency.exponentialRampToValueAtTime(baseF * 1.18, now + 0.055);
      dg.gain.setValueAtTime(0.0001, now);
      dg.gain.linearRampToValueAtTime(vol, now + 0.006);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      // 2) 素陶缸内温柔的水琴共鸣尾音
      const resOsc = ctx.createOscillator();
      const rg = ctx.createGain();
      resOsc.type = 'triangle';
      resOsc.frequency.setValueAtTime(baseF, now + 0.015);
      rg.gain.setValueAtTime(0.0001, now + 0.015);
      rg.gain.linearRampToValueAtTime(vol * 0.55, now + 0.028);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

      const pan = this._createPanner(sp.pan * 0.8);
      dropOsc.connect(dg).connect(pan);
      resOsc.connect(rg).connect(pan);
      pan.connect(this.sfxBus);

      dropOsc.start(now);
      resOsc.start(now + 0.015);
      dropOsc.stop(now + 0.21);
      resOsc.stop(now + 0.56);
    }

    /** v1.7.4 轻点屋檐冰柱：清冽晶莹的冰晶钢片琴连锁叮咚声（严格空间衰减） */
    playIcicleChime(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const sp = this.getSpatialMix(worldX !== undefined ? worldX : this.camX, 820);
      if (sp.rawProx < 0.08) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(sp.prox * 0.056, 0.006, 0.072);
      // 晶透冰晶五声下行小跳音（A6 - G6 - E6 - D7）
      const notes = [1760.0, 2093.0, 2637.02, 2349.32];
      for (let i = 0; i < 3; i++) {
        const t0 = now + i * 0.068;
        const freq = notes[(i + Math.floor(Math.random() * 2)) % notes.length];
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        const go = ctx.createGain();
        const pan = this._createPanner(sp.pan * 0.8);

        osc.type = 'sine';
        over.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        over.frequency.setValueAtTime(freq * 2.41, t0); // 冰晶脆亮泛音

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);

        go.gain.setValueAtTime(0.0001, t0);
        go.gain.linearRampToValueAtTime(vol * 0.24, t0 + 0.004);
        go.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);

        osc.connect(g).connect(pan);
        over.connect(go).connect(pan);
        pan.connect(this.sfxBus);

        osc.start(t0);
        over.start(t0);
        osc.stop(t0 + 0.76);
        over.stop(t0 + 0.22);
      }
    }

    /** v1.8.2 春季蒲公英湿土抽芽开花轻盈木琴泡音 */
    playSproutPop(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [587.33, 880.0];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i] * 0.86, t0);
        osc.frequency.exponentialRampToValueAtTime(notes[i], t0 + 0.055);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.058, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      }
    }

    /** v1.8.2 春日蜂箱轻点与酿蜜暖嗡清音 */
    playBeeBuzz(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.linearRampToValueAtTime(230, now + 0.14);
      osc.frequency.linearRampToValueAtTime(185, now + 0.30);
      flt.type = 'bandpass';
      flt.frequency.value = 540;
      flt.Q.value = 3.2;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.036, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(flt).connect(g);
      this._routeSfx(g, worldX);
      osc.start(now);
      osc.stop(now + 0.36);

      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(783.99, now + 0.06);
      cg.gain.setValueAtTime(0.0001, now + 0.06);
      cg.gain.linearRampToValueAtTime(0.068, now + 0.08);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      chime.connect(cg);
      this._routeSfx(cg, worldX);
      chime.start(now + 0.06);
      chime.stop(now + 0.44);
    }

    /** v1.8.2 夏日海盐晶簇采收清透结晶音 */
    playSaltChime(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [1174.66, 1567.98, 2093.0];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.056, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.40);
      }
    }

    /** v1.8.2 秋日踢落叶堆沙沙脆响 */
    playLeafRustle(worldX) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2400, now);
      flt.frequency.exponentialRampToValueAtTime(1350, now + 0.28);
      flt.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      src.connect(flt).connect(g);
      this._routeSfx(g, worldX);
      src.start(now, Math.random() * 1.8);
      src.stop(now + 0.35);
    }

    /** v1.8.2 秋季风筝触及雷云的轻巧静电微弧音 */
    playKiteZap(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.value = 2200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        src.connect(flt).connect(g);
        this._routeSfx(g, worldX);
        src.start(now, Math.random() * 1.5);
        src.stop(now + 0.16);
      }
      const osc = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
      g2.gain.setValueAtTime(0.055, now);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(g2);
      this._routeSfx(g2, worldX);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    /** v1.8.2 冬日雪球炸开与踩雪轻柔噗响 */
    playSnowPoof(worldX) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1400, now);
      flt.frequency.exponentialRampToValueAtTime(420, now + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
      src.connect(flt).connect(g);
      this._routeSfx(g, worldX);
      src.start(now, Math.random() * 2.0);
      src.stop(now + 0.22);
    }

    /** v1.9.0 暖阳丰水温室花房：阳光玻璃竖琴柔和三音微光 */
    playGreenhouseChime(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [659.25, 880.0, 1174.66, 1318.51];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.068;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.052, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.76);
      }
    }

    /** v1.9.0 高寒暖阳雪山温泉：温润泉水咕嘟泡音与柔白水汽 */
    playOnsenBubble(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const bases = [280, 390, 510];
      for (let i = 0; i < 3; i++) {
        const t0 = now + i * (0.08 + Math.random() * 0.04);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const f0 = bases[i] + Math.random() * 40;
        osc.frequency.setValueAtTime(f0 * 0.75, t0);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.42, t0 + 0.09);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.064, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.16);
      }
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const lp = ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.value = 1100;
        lp.Q.value = 1.2;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.045, now + 0.09);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        src.connect(lp).connect(ng);
        this._routeSfx(ng, worldX);
        src.start(now, Math.random() * 1.5);
        src.stop(now + 0.46);
      }
    }

    /** v1.9.0 多风丰水木铃廊 & 垭口经幡冰铃：温润原木铃与空灵泛音 */
    playWoodenBell(worldX, isAlpineIce = false) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const sp = this.getSpatialMix(worldX !== undefined ? worldX : this.camX, 860);
      if (sp.rawProx < 0.08) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(sp.prox * 0.068, 0.006, 0.085);
      const notes = isAlpineIce ? [783.99, 1174.66, 1567.98] : [392.0, 523.25, 659.25];
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.095;
        const freq = notes[(i + Math.floor(Math.random() * 2)) % notes.length];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = isAlpineIce ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (isAlpineIce ? 1.15 : 0.48));
        const pan = this._createPanner(sp.pan * 0.8);
        osc.connect(g).connect(pan).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + (isAlpineIce ? 1.2 : 0.52));
      }
    }

    /** v1.9.2 星夜流星划过天际：空灵玻璃竖琴下行微光滑音（轻柔克制、空间定位） */
    playShootingStar(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [1975.53, 1567.98, 1318.51]; // B6 -> G6 -> E6
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        osc.frequency.exponentialRampToValueAtTime(notes[i] * 0.94, t0 + 0.32);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.036 - i * 0.006, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.44);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.48);
      }
    }

    /** v1.9.2 拾取落星星尘涟漪：清越钢片琴星愿四音上行和弦 */
    playMeteorWish(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [880.0, 1174.66, 1318.51, 1760.0]; // A5-D6-E6-A6
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.068;
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        const go = ctx.createGain();
        osc.type = 'sine';
        over.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        over.frequency.setValueAtTime(notes[i] * 2.0, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.054, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
        go.gain.setValueAtTime(0.0001, t0);
        go.gain.linearRampToValueAtTime(0.016, t0 + 0.008);
        go.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
        osc.connect(g);
        over.connect(go);
        this._routeSfx(g, worldX);
        this._routeSfx(go, worldX);
        osc.start(t0);
        over.start(t0);
        osc.stop(t0 + 0.9);
        over.stop(t0 + 0.32);
      }
    }

    /** v1.9.2 划风抖落草叶破晓晨露：晶莹清脆高频露珠轻跳簇音 */
    playDewShake(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const sp = this.getSpatialMix(worldX !== undefined ? worldX : this.camX, 860);
      if (sp.rawProx < 0.06) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = clamp(sp.prox * 0.036, 0.005, 0.048);
      const pool = [1567.98, 1760.0, 2093.0, 2349.32, 2637.02];
      for (let i = 0; i < 4; i++) {
        const t0 = now + i * (0.035 + Math.random() * 0.03);
        const f = pool[Math.floor(Math.random() * pool.length)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const pan = this._createPanner(clamp(sp.pan + (Math.random() - 0.5) * 0.3, -0.8, 0.8));
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * 0.90, t0);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, t0 + 0.045);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
        osc.connect(g).connect(pan).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 0.16);
      }
    }

    /** v1.9.2 轻点太阳雨贴地微虹：清透七彩水晶竖琴上行微光 */
    playSunshowerPrism(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [659.25, 783.99, 987.77, 1174.66, 1567.98];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.06;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.058, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.78);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(t0);
        osc.stop(t0 + 0.82);
      }
    }

    /** v1.9.3 轻点村落小橘猫：软糯轻喵 + 温暖低频呼噜声 */
    playCatPurr(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // 1) 温柔轻巧的“咪呜~”小猫声
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(510, now);
      osc.frequency.exponentialRampToValueAtTime(710, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.29);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1650;
      osc.connect(flt).connect(g);
      this._routeSfx(g, worldX);
      osc.start(now);
      osc.stop(now + 0.36);

      // 2) 随后的两声轻柔低频小呼噜（~26Hz 脉冲调制暖音）
      for (let p = 0; p < 2; p++) {
        const t0 = now + 0.32 + p * 0.34;
        const purrOsc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const pg = ctx.createGain();
        purrOsc.type = 'sine';
        purrOsc.frequency.setValueAtTime(118 + p * 8, t0);
        lfo.type = 'sine';
        lfo.frequency.value = 25;
        lfoGain.gain.value = 0.018;
        pg.gain.setValueAtTime(0.0001, t0);
        pg.gain.linearRampToValueAtTime(0.026, t0 + 0.08);
        pg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.30);
        lfo.connect(lfoGain).connect(pg.gain);
        purrOsc.connect(pg);
        this._routeSfx(pg, worldX);
        purrOsc.start(t0);
        lfo.start(t0);
        purrOsc.stop(t0 + 0.32);
        lfo.stop(t0 + 0.32);
      }
    }

    /** v1.9.3 轻点星夜西海月亮水母：空灵水下玻璃铃泛音 */
    playJellyfishBell(worldX) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const base = [783.99, 880.0, 987.77, 1046.5][Math.floor(Math.random() * 4)];
      const freqs = [base, base * 1.498];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqs[i], now + i * 0.03);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.992, now + 0.95);
        g.gain.setValueAtTime(0.0001, now + i * 0.03);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.052 : 0.024, now + i * 0.03 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
        osc.connect(g);
        this._routeSfx(g, worldX);
        osc.start(now + i * 0.03);
        osc.stop(now + 1.1);
      }
    }

    /** v1.9.3 山雨前奏：极轻柔和的远空闷雷低吟（预示山雨欲来，绝不突兀吓人） */
    playDistantRumble(worldX) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(115, now);
      flt.frequency.exponentialRampToValueAtTime(52, now + 2.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.42);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.25);
      src.connect(flt).connect(g);
      this._routeSfx(g, worldX);
      src.start(now);
      src.stop(now + 2.35);
    }

    /** v1.9.3 划风拨开东境雪峰翻山云瀑：清透山巅风雾拂散声 */
    playCloudCascadeWhoosh(worldX) {
      if (!this.initialized || !this.ctx || this.muted || !this.noiseBuf) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(980, now + 0.28);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.85);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.90);
      src.connect(bp).connect(g);
      this._routeSfx(g, worldX);
      src.start(now);
      src.stop(now + 0.95);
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

    /** v1.9.5 重播水彩开卷过程动画：轻柔山风呼吸 + 清澈风铃长音 */
    playIntroFlourish() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(340, now);
        bp.frequency.exponentialRampToValueAtTime(760, now + 0.9);
        bp.frequency.exponentialRampToValueAtTime(380, now + 2.1);
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.65);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
        src.connect(bp).connect(g).connect(this.sfxBus);
        src.start(now);
        src.stop(now + 2.25);
      }
      const notes = [392.0, 587.33, 739.99, 880.0]; // G4, D5, F#5, A5
      notes.forEach((freq, idx) => {
        const t0 = now + 0.18 + idx * 0.24;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.045, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
        osc.connect(g).connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 1.6);
      });
    }

    /** v1.9.5 从初始化菜单踏入山谷：宫崎骏式温暖 Gmaj9 竖琴琶音轻拂 */
    playMenuEnterChord() {
      if (!this.initialized || !this.ctx || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [392.0, 493.88, 587.33, 739.99, 880.0, 1174.66]; // G4-B4-D5-F#5-A5-D6
      notes.forEach((freq, idx) => {
        const t0 = now + idx * 0.075;
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        const og = ctx.createGain();
        osc.type = 'triangle';
        over.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        over.frequency.setValueAtTime(freq * 2, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.062 - idx * 0.005, t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
        og.gain.setValueAtTime(0.0001, t0);
        og.gain.linearRampToValueAtTime(0.014, t0 + 0.015);
        og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
        osc.connect(g).connect(this.sfxBus);
        over.connect(og).connect(this.sfxBus);
        osc.start(t0);
        over.start(t0);
        osc.stop(t0 + 1.42);
        over.stop(t0 + 0.78);
      });
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ValleyAudio = ValleyAudio;
})(window);
