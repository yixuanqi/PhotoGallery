window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  let audioCtx = null;

  function ensure() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playFootstep(surface) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;

    if (surface === 'stone') {
      // 踩上火山玄武岩石阶的清脆叩石声
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340 + Math.random() * 65, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.055);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
      return;
    }

    if (surface === 'wood') {
      // 踩上圆木桥/木阶的温润叩木声
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.075);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    const isIce = surface === 'ice';
    const isHeavy = surface === 'heavySnow';
    const dur = isIce ? 0.065 : (isHeavy ? 0.13 : 0.095);

    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const grain = Math.sin(t * (isIce ? 85 : 42)) * 0.32 + 0.68;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, isIce ? 2.4 : 1.5) * grain;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isIce
      ? 2600 + Math.random() * 450
      : (isHeavy ? 880 + Math.random() * 200 : 1380 + Math.random() * 260);
    filter.Q.value = isIce ? 2.8 : 1.4;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isHeavy ? 0.085 : 0.058, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(audioCtx.destination);
    src.start(now);
  }

  function playStickTap(resonance) {
    ensure();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const g1 = audioCtx.createGain();
    osc.type = resonance === 'ice' ? 'sine' : 'triangle';
    const baseF = resonance === 'treasure' ? 225 : (resonance === 'ice' ? 420 : 138);
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.exponentialRampToValueAtTime(resonance === 'ice' ? 180 : 54, now + 0.16);
    g1.gain.setValueAtTime(0.22, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g1).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    const freqs = resonance === 'treasure'
      ? [2380, 3140, 4120, 5260]
      : [2120, 2820];
    freqs.forEach((f, idx) => {
      const c = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      c.type = 'sine';
      const st = now + 0.02 + idx * 0.024;
      c.frequency.setValueAtTime(f + (Math.random() - 0.5) * 24, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(resonance === 'treasure' ? 0.052 : 0.028, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, st + (resonance === 'treasure' ? 0.68 : 0.30));
      c.connect(g).connect(audioCtx.destination);
      c.start(st);
      c.stop(st + 0.72);
    });
  }

  function playDogBark() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [0, 0.14].forEach((delay, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'triangle';
      const st = now + delay;
      osc.frequency.setValueAtTime(idx === 0 ? 520 : 590, st);
      osc.frequency.exponentialRampToValueAtTime(340, st + 0.09);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.065, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.095);
      osc.connect(g).connect(audioCtx.destination);
      osc.start(st);
      osc.stop(st + 0.11);
    });
  }

  // 连续三阶风雪声场（低沉暴雪风床 + 阵风呼啸哨 + 雪橇切雪刷雪声，避风处柔和低通）
  let windNodes = null;
  let lastShakeTime = 0;

  function ensureWindNodes() {
    if (!audioCtx || audioCtx.state !== 'running') return null;
    if (windNodes) return windNodes;

    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    // 通道 1：雪橇板高速切开粉雪的清脆刷雪声
    const snowFilter = audioCtx.createBiquadFilter();
    snowFilter.type = 'bandpass';
    snowFilter.frequency.value = 1350;
    snowFilter.Q.value = 1.1;
    const snowGain = audioCtx.createGain();
    snowGain.gain.value = 0.0001;

    // 通道 2：中高音呼啸山风 / 阵风风哨（随阵风起伏）
    const windFilter = audioCtx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 2.4;
    const windGain = audioCtx.createGain();
    windGain.gain.value = 0.0001;

    // 通道 3：低沉暴风雪风压底噪（营造白毛风压迫感，进避风地标后明显减弱低通）
    const lowFilter = audioCtx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 220;
    lowFilter.Q.value = 0.9;
    const lowGain = audioCtx.createGain();
    lowGain.gain.value = 0.0001;

    // 通道 4：长白冰瀑 / 乘槎河激流水声（低频瀑鸣 + 中高频白雾水花）
    const wfFilter = audioCtx.createBiquadFilter();
    wfFilter.type = 'bandpass';
    wfFilter.frequency.value = 520;
    wfFilter.Q.value = 0.65;
    const wfGain = audioCtx.createGain();
    wfGain.gain.value = 0.0001;

    src.connect(snowFilter).connect(snowGain).connect(audioCtx.destination);
    src.connect(windFilter).connect(windGain).connect(audioCtx.destination);
    src.connect(lowFilter).connect(lowGain).connect(audioCtx.destination);
    src.connect(wfFilter).connect(wfGain).connect(audioCtx.destination);
    src.start();

    windNodes = { src, snowFilter, snowGain, windFilter, windGain, lowFilter, lowGain, wfFilter, wfGain };
    return windNodes;
  }

  let curSledActive = false;
  let curSledNorm = 0;
  let curBreezeLevel = 0;
  let curBlizzard = 0;
  let curGust = 0;
  let curShelter = 0;

  function applyWindMix() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const w = ensureWindNodes();
    if (!w) return;
    const now = audioCtx.currentTime;
    const sNorm = curSledActive ? Math.max(0.15, Math.min(1.2, curSledNorm)) : 0;
    const shelterDamp = 1.0 - Math.max(0, Math.min(1, curShelter)) * 0.58;

    // 1) 雪橇切雪声
    const targetSnowGain = curSledActive ? (0.045 + sNorm * 0.095) : 0.0001;
    const targetSnowFreq = 1050 + sNorm * 1150;
    w.snowGain.gain.setTargetAtTime(targetSnowGain, now, curSledActive ? 0.06 : 0.10);
    w.snowFilter.frequency.setTargetAtTime(targetSnowFreq, now, 0.08);

    // 2) 呼啸山风 + 阵风风哨
    const breeze = Math.max(0, Math.min(1, curBreezeLevel));
    const bliz = Math.max(0, Math.min(1, curBlizzard));
    const gust = Math.max(0, Math.min(1, curGust));
    const envWind = Math.min(1.15, breeze * 0.55 + bliz * 0.65 + gust * 0.55);

    const targetWindGain = curSledActive
      ? (0.055 + sNorm * 0.115)
      : (envWind > 0.04 ? (0.003 + envWind * 0.062) * shelterDamp : 0.0001);
    const targetWindFreq = curSledActive
      ? (320 + sNorm * 340)
      : (240 + breeze * 150 + bliz * 140 + gust * 290) * (1 - curShelter * 0.25);
    w.windGain.gain.setTargetAtTime(targetWindGain, now, 0.12);
    w.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.14);

    // 3) 暴风雪低沉风压底噪
    const lowAmt = Math.min(1.0, bliz * 0.82 + gust * 0.48);
    const targetLowGain = lowAmt > 0.05 ? (0.004 + lowAmt * 0.072) * shelterDamp : 0.0001;
    const targetLowFreq = (150 + bliz * 140 + gust * 120) * (1 - curShelter * 0.35);
    w.lowGain.gain.setTargetAtTime(targetLowGain, now, 0.16);
    w.lowFilter.frequency.setTargetAtTime(targetLowFreq, now, 0.18);
  }

  function setSledGlideAudio(active, speedNorm = 0) {
    curSledActive = !!active;
    curSledNorm = speedNorm;
    applyWindMix();
  }

  function setAlpineBreeze(level) {
    curBreezeLevel = level;
    if (!curSledActive) applyWindMix();
  }

  function setWeatherAudio(blizzardNorm, gustLevel, breezeLevel, shelterRatio) {
    curBlizzard = blizzardNorm;
    curGust = gustLevel;
    curBreezeLevel = breezeLevel;
    curShelter = shelterRatio;
    applyWindMix();
  }

  // 阵风吹落松枝积雪的轻柔沙沙落雪声（带防重叠冷却）
  function playBranchSnowShake(intensity = 0.6) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    if (now - lastShakeTime < 0.75) return;
    lastShakeTime = now;

    const dur = 0.28 + Math.random() * 0.14;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.75);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;

    const flt = audioCtx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1650 + Math.random() * 450, now);
    flt.frequency.exponentialRampToValueAtTime(720, now + dur);
    flt.Q.value = 1.2;

    const gain = audioCtx.createGain();
    const vol = Math.min(0.055, 0.018 + intensity * 0.032);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(flt).connect(gain).connect(audioCtx.destination);
    src.start(now);
  }

  // 砍树劈木声（伐木斧采桦树茸）
  function playAxeChop() {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190 + Math.random() * 30, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);

    const dur = 0.09;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.8);
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const flt = audioCtx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1450; flt.Q.value = 1.6;
    const ng = audioCtx.createGain(); ng.gain.setValueAtTime(0.14, now); ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(ng).connect(audioCtx.destination);
    src.start(now);
  }

  // 鹿骨签拨土/刷雪/案板洗石轻柔沙沙声
  let lastBrushTime = 0;
  function playDigBrush(pitchScale = 1.0) {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    if (now - lastBrushTime < 0.08) return;
    lastBrushTime = now;
    const dur = 0.075;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const flt = audioCtx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = (1200 + Math.random() * 320) * pitchScale; flt.Q.value = 1.4;
    const g = audioCtx.createGain(); g.gain.setValueAtTime(0.042, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(g).connect(audioCtx.destination);
    src.start(now);
  }

  // 挖参不慎碰断细须的轻微警示弦音
  function playRootSnap() {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  // 铜钱叮当成交声
  function playCoinClink() {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [1860, 2480, 3320].forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      const st = now + idx * 0.048;
      o.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.07, st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 0.34);
      o.connect(g).connect(audioCtx.destination);
      o.start(st);
      o.stop(st + 0.36);
    });
  }

  // 饮热姜茶暖身清音
  function playTeaSip() {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      const st = now + idx * 0.07;
      o.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.06, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 0.42);
      o.connect(g).connect(audioCtx.destination);
      o.start(st);
      o.stop(st + 0.44);
    });
  }

  // 寻宝入篓五声喜悦清铃
  function playHarvestSuccess() {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'triangle';
      const st = now + idx * 0.065;
      o.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.075, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 0.45);
      o.connect(g).connect(audioCtx.destination);
      o.start(st);
      o.stop(st + 0.48);
    });
  }

  // 树冠厚雪团砸落雪地的闷响与粉雪溅散声
  function playSnowThump(strength = 0.8) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14 * strength, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);

    const dur = 0.18;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, 1.4);
    }
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const flt = audioCtx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 920;
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.08 * strength, now + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(ng).connect(audioCtx.destination);
    src.start(now);
  }


  // 冰窟水花 / 细鳞鱼出水扑腾声
  function playWaterSplash(strength = 1.0) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const dur = 0.28;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length;
      d[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI) * Math.pow(1 - u, 0.7);
    }
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const flt = audioCtx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(680, now);
    flt.frequency.exponentialRampToValueAtTime(1650, now + 0.14);
    flt.Q.value = 1.8;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14 * strength, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(g).connect(audioCtx.destination);
    src.start(now);

    const osc = audioCtx.createOscillator();
    const og = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.09);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.07 * strength, now + 0.015);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.12);
  }

  // 火折扇烟柔和气流呼呼声
  function playSmokeWhoosh(intensity = 1.0) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const dur = 0.20;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length;
      d[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI);
    }
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const flt = audioCtx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(520 + intensity * 380, now);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075 * intensity, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(g).connect(audioCtx.destination);
    src.start(now);
  }

  // 雪下老铜器清脆金属共鸣声（区分普通雪声与木声）
  function playMetalPing() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [1180, 1775, 2410].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const amp = idx === 0 ? 0.095 : (0.045 / idx);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.34 - idx * 0.06);
      osc.connect(g).connect(audioCtx.destination);
      osc.start(now); osc.stop(now + 0.36);
    });
  }

  // 撬棍卡缝杠杆掰动木质菌丝嘎吱声
  function playLeverCreak(tension = 0.6) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sawtooth';
    const baseF = 165 + tension * 95;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.linearRampToValueAtTime(baseF * 1.38, now + 0.09);
    const flt = audioCtx.createBiquadFilter();
    flt.type = 'bandpass'; flt.frequency.value = 540; flt.Q.value = 3.2;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(flt).connect(g).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.12);
  }


  // 薄冰承重脆裂声（尖锐冰裂高频咔嚓 + 冰下沉闷水腔回响）
  function playIceCrack(intensity = 0.7) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const clicks = intensity > 0.75 ? 3 : 2;
    for (let c = 0; c < clicks; c++) {
      const t0 = now + c * (0.032 + Math.random() * 0.025);
      const dur = 0.095;
      const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const u = i / d.length;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, 2.6);
      }
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const flt = audioCtx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1900 + intensity * 1400 + c * 420, t0);
      flt.Q.value = 2.8;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime((0.11 + intensity * 0.09) * (1 - c * 0.18), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(flt).connect(g).connect(audioCtx.destination);
      src.start(t0);
    }
    // 冰下空腔低频闷响
    const osc = audioCtx.createOscillator();
    const og = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + intensity * 45, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.08 * intensity, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.19);
  }


  // 冰瀑 / 乘槎河瀑布水声随距离平滑增减 (0..1)
  function setWaterfallAudio(level = 0) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const wn = ensureWindNodes();
    if (!wn || !wn.wfGain) return;
    const now = audioCtx.currentTime;
    const k = Math.max(0, Math.min(1, level));
    const targetG = k > 0.01 ? (0.0001 + k * k * 0.075) : 0.0001;
    wn.wfGain.gain.setTargetAtTime(targetG, now, 0.16);
    wn.wfFilter.frequency.setTargetAtTime(340 + k * 420, now, 0.18);
  }

  NS.Audio = {
    ensure,
    playFootstep,
    playStickTap,
    playDogBark,
    setSledGlideAudio,
    setAlpineBreeze,
    setWeatherAudio,
    playBranchSnowShake,
    playAxeChop,
    playDigBrush,
    playRootSnap,
    playCoinClink,
    playTeaSip,
    playHarvestSuccess,
    playSnowThump,
    playWaterSplash,
    playSmokeWhoosh,
    playMetalPing,
    playLeverCreak,
    playIceCrack,
    setWaterfallAudio
  };
})(window.Changbai2D);
