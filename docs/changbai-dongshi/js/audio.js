window.Changbai2D = window.Changbai2D || {};

(function (NS) {
  'use strict';

  let audioCtx = null;
  let masterGain = null;
  let mutedFlag = false;

  function getMasterOut() {
    if (!audioCtx) return null;
    if (!masterGain) {
      masterGain = audioCtx.createGain();
      masterGain.gain.value = mutedFlag ? 0.0001 : 1.0;
      masterGain.connect(audioCtx.destination);
    }
    return masterGain;
  }

  function ensure() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        getMasterOut();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function setMuted(m) {
    mutedFlag = !!m;
    if (audioCtx && masterGain) {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(mutedFlag ? 0.0001 : 1.0, now, 0.04);
    }
  }

  function isMuted() {
    return mutedFlag;
  }

  // 复用雪地/冰面随机微粒噪声生成辅助（彻底弃用生硬周期正弦调制，还原真实长白山踩雪咯吱与冰面清脆质感！）
  function playFootstep(surface) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const sr = audioCtx.sampleRate;

    // 1) 火山玄武岩石阶：干脆极短砾石轻叩（收弱低频振荡，避免“咚咚”闷鼓感）
    if (surface === 'stone') {
      const osc = audioCtx.createOscillator();
      const gOsc = audioCtx.createGain();
      osc.type = 'sine';
      const f0 = 420 + Math.random() * 75;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(195, now + 0.026);
      gOsc.gain.setValueAtTime(0.0005, now);
      gOsc.gain.linearRampToValueAtTime(0.032, now + 0.003);
      gOsc.gain.exponentialRampToValueAtTime(0.0005, now + 0.030);
      osc.connect(gOsc).connect(getMasterOut());
      osc.start(now); osc.stop(now + 0.034);

      const nLen = Math.floor(sr * 0.036);
      const buf = audioCtx.createBuffer(1, nLen, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        const u = i / nLen;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, 2.8);
      }
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 1950 + Math.random() * 450; bp.Q.value = 1.1;
      const gN = audioCtx.createGain();
      gN.gain.setValueAtTime(0.042, now);
      gN.gain.exponentialRampToValueAtTime(0.0005, now + 0.036);
      src.connect(bp).connect(gN).connect(getMasterOut());
      src.start(now);
      return;
    }

    // 2) 圆木桥 / 木栈道 / 天池观景木台 / 悬崖木梯：温润空腔木板轻叩
    if (surface === 'wood') {
      const osc = audioCtx.createOscillator();
      const g1 = audioCtx.createGain();
      osc.type = 'triangle';
      const f0 = 138 + Math.random() * 24;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.072);
      g1.gain.setValueAtTime(0.0005, now);
      g1.gain.linearRampToValueAtTime(0.088, now + 0.005);
      g1.gain.exponentialRampToValueAtTime(0.0005, now + 0.078);
      osc.connect(g1).connect(getMasterOut());
      osc.start(now); osc.stop(now + 0.085);

      const tap = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      tap.type = 'sine';
      tap.frequency.setValueAtTime(520 + Math.random() * 90, now);
      tap.frequency.exponentialRampToValueAtTime(240, now + 0.025);
      g2.gain.setValueAtTime(0.0005, now);
      g2.gain.linearRampToValueAtTime(0.032, now + 0.003);
      g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
      tap.connect(g2).connect(getMasterOut());
      tap.start(now); tap.stop(now + 0.032);
      return;
    }

    // 3) 冻湖冰面（裸冰 'ice' / 防滑冰爪 'iceCrampons'）：纯滤波物理冲击与冰晶微擦合成，彻底摒弃发怪电子正弦扫频！
    if (surface === 'ice' || surface === 'iceCrampons') {
      const hasSpikes = surface === 'iceCrampons';

      // (a) 干脆硬冰鞋底触冰瞬态（18ms 短促带通冲击噪声，零音调嗡鸣与激光扫频！）
      const tapLen = Math.floor(sr * 0.020);
      const tapBuf = audioCtx.createBuffer(1, tapLen, sr);
      const td = tapBuf.getChannelData(0);
      for (let i = 0; i < tapLen; i++) {
        const u = i / tapLen;
        const attack = Math.min(1, u / 0.08);
        td[i] = (Math.random() * 2 - 1) * attack * Math.pow(1 - u, 3.4);
      }
      const tapSrc = audioCtx.createBufferSource(); tapSrc.buffer = tapBuf;
      const tapBp = audioCtx.createBiquadFilter(); tapBp.type = 'bandpass';
      tapBp.frequency.value = (hasSpikes ? 1750 : 1280) + Math.random() * 340;
      tapBp.Q.value = 1.35;
      const gTap = audioCtx.createGain();
      gTap.gain.setValueAtTime(hasSpikes ? 0.062 : 0.056, now);
      gTap.gain.exponentialRampToValueAtTime(0.0005, now + 0.020);
      tapSrc.connect(tapBp).connect(gTap).connect(getMasterOut());
      tapSrc.start(now);

      if (hasSpikes) {
        // (b) 精铁冰爪咬入冰面的三连细碎晶脆“咔擦”声（无纯音哔声）
        [0, 0.011, 0.024].forEach((off, idx) => {
          const cLen = Math.floor(sr * 0.022);
          const buf = audioCtx.createBuffer(1, cLen, sr);
          const d = buf.getChannelData(0);
          for (let i = 0; i < cLen; i++) {
            const u = i / cLen;
            const spark = Math.random() < 0.22 ? 1.55 : 0.55;
            d[i] = (Math.random() * 2 - 1) * spark * Math.pow(1 - u, 3.0);
          }
          const src = audioCtx.createBufferSource(); src.buffer = buf;
          const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass';
          bp.frequency.value = 3400 + idx * 680 + Math.random() * 520;
          bp.Q.value = 1.6;
          const g = audioCtx.createGain();
          const pk = idx === 0 ? 0.054 : (idx === 1 ? 0.044 : 0.032);
          g.gain.setValueAtTime(pk, now + off);
          g.gain.exponentialRampToValueAtTime(0.0005, now + off + 0.022);
          src.connect(bp).connect(g).connect(getMasterOut());
          src.start(now + off);
        });
      } else {
        // (b) 裸冰面棉靴轻擦滑移的丝滑霜面细沙声（高频柔滑，无刺耳尖啸）
        const scLen = Math.floor(sr * 0.056);
        const buf = audioCtx.createBuffer(1, scLen, sr);
        const d = buf.getChannelData(0);
        for (let i = 0; i < scLen; i++) {
          const u = i / scLen;
          const env = Math.sin(Math.min(1, u / 0.20) * Math.PI * 0.5) * Math.pow(1 - u, 1.85);
          d[i] = (Math.random() * 2 - 1) * env;
        }
        const src = audioCtx.createBufferSource(); src.buffer = buf;
        const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.value = 3850 + Math.random() * 820;
        bp.Q.value = 0.95;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.028, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.060);
        src.connect(bp).connect(g).connect(getMasterOut());
        src.start(now + 0.005);
      }
      return;
    }

    // 4) 雪地脚步声（压实雪道 'crispSnow' / 干爽冬雪 'snow' / 没膝深雪 'heavySnow' / 薄雪覆冰 'iceSnow'）
    const isHeavy = surface === 'heavySnow';
    const isCrisp = surface === 'crispSnow';
    const isIceSnow = surface === 'iceSnow';
    const dur = isHeavy ? 0.155 : (isCrisp ? 0.095 : (isIceSnow ? 0.095 : 0.120));
    const nLen = Math.floor(sr * dur);

    // (a) 极轻柔压雪蓬松垫底（低增益、绝无“咚咚咚”闷鼓感！）
    const thumpBuf = audioCtx.createBuffer(1, nLen, sr);
    const td = thumpBuf.getChannelData(0);
    let lpState = 0;
    for (let i = 0; i < nLen; i++) {
      const u = i / nLen;
      const white = Math.random() * 2 - 1;
      lpState = lpState * 0.84 + white * 0.16;
      const env = Math.sin(Math.min(1, u / 0.24) * Math.PI * 0.5) * Math.pow(1 - u, isHeavy ? 1.6 : 2.3);
      td[i] = lpState * env;
    }
    const thumpSrc = audioCtx.createBufferSource(); thumpSrc.buffer = thumpBuf;
    const thumpFlt = audioCtx.createBiquadFilter(); thumpFlt.type = 'lowpass';
    thumpFlt.frequency.value = isHeavy ? 280 + Math.random() * 50 : 380 + Math.random() * 70;
    const gThump = audioCtx.createGain();
    const thumpGain = isHeavy ? 0.13 : (isCrisp ? 0.045 : 0.075);
    gThump.gain.setValueAtTime(thumpGain, now);
    gThump.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    thumpSrc.connect(thumpFlt).connect(gThump).connect(getMasterOut());
    thumpSrc.start(now);

    // (b) 干爽东北粉雪 / 压实雪道两段式随机冰晶微粒咯吱声（主角音色）
    const crunchBuf = audioCtx.createBuffer(1, nLen, sr);
    const cd = crunchBuf.getChannelData(0);
    let grainHold = 0;
    let grainDecay = 0;
    for (let i = 0; i < nLen; i++) {
      const u = i / nLen;
      const heel = Math.exp(-Math.pow((u - 0.18) / 0.14, 2)) * 0.72;
      const toe = Math.exp(-Math.pow((u - 0.58) / (isHeavy ? 0.24 : (isCrisp ? 0.16 : 0.19)), 2)) * 1.0;
      const macroEnv = Math.min(1.0, heel + toe) * Math.pow(1 - u, 0.72);
      if (Math.random() < (isHeavy ? 0.055 : (isCrisp ? 0.092 : 0.075))) {
        grainHold = (Math.random() * 2 - 1) * (0.65 + Math.random() * 0.55);
        grainDecay = isCrisp ? 0.76 : 0.82;
      } else {
        grainHold *= grainDecay;
      }
      const finePowder = (Math.random() * 2 - 1) * (isCrisp ? 0.40 : 0.34);
      cd[i] = (grainHold * 0.78 + finePowder) * macroEnv;
    }
    const crunchSrc = audioCtx.createBufferSource(); crunchSrc.buffer = crunchBuf;
    const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass';
    hp.frequency.value = isHeavy ? 640 + Math.random() * 140 : (isCrisp ? 1280 + Math.random() * 280 : 960 + Math.random() * 220);
    const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = isHeavy ? 2250 + Math.random() * 320 : (isCrisp ? 4100 + Math.random() * 620 : 3250 + Math.random() * 520);
    lp.Q.value = 0.7;
    const gCrunch = audioCtx.createGain();
    gCrunch.gain.setValueAtTime(0.001, now);
    gCrunch.gain.linearRampToValueAtTime(isHeavy ? 0.082 : (isCrisp ? 0.064 : (isIceSnow ? 0.058 : 0.072)), now + 0.012);
    gCrunch.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    crunchSrc.connect(hp).connect(lp).connect(gCrunch).connect(getMasterOut());
    crunchSrc.start(now);

    // (c) 薄雪覆冰 ('iceSnow')：薄粉雪声下叠加极轻干脆硬冰触底噪声（无电子音调）
    if (isIceSnow) {
      const iLen = Math.floor(sr * 0.016);
      const iBuf = audioCtx.createBuffer(1, iLen, sr);
      const id = iBuf.getChannelData(0);
      for (let i = 0; i < iLen; i++) {
        id[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / iLen, 3.2);
      }
      const iSrc = audioCtx.createBufferSource(); iSrc.buffer = iBuf;
      const iBp = audioCtx.createBiquadFilter(); iBp.type = 'bandpass';
      iBp.frequency.value = 1650 + Math.random() * 350; iBp.Q.value = 1.4;
      const gTap = audioCtx.createGain();
      gTap.gain.setValueAtTime(0.036, now + 0.006);
      gTap.gain.exponentialRampToValueAtTime(0.0005, now + 0.022);
      iSrc.connect(iBp).connect(gTap).connect(getMasterOut());
      iSrc.start(now + 0.006);
    }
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
    osc.connect(g1).connect(getMasterOut());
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
      c.connect(g).connect(getMasterOut());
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
      osc.connect(g).connect(getMasterOut());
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

    src.connect(snowFilter).connect(snowGain).connect(getMasterOut());
    src.connect(windFilter).connect(windGain).connect(getMasterOut());
    src.connect(lowFilter).connect(lowGain).connect(getMasterOut());
    src.connect(wfFilter).connect(wfGain).connect(getMasterOut());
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

    src.connect(flt).connect(gain).connect(getMasterOut());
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
    osc.connect(g).connect(getMasterOut());
    osc.start(now);
    osc.stop(now + 0.18);

    const dur = 0.09;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.8);
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const flt = audioCtx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1450; flt.Q.value = 1.6;
    const ng = audioCtx.createGain(); ng.gain.setValueAtTime(0.14, now); ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(ng).connect(getMasterOut());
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
    src.connect(flt).connect(g).connect(getMasterOut());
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
    osc.connect(g).connect(getMasterOut());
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
      o.connect(g).connect(getMasterOut());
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
      o.connect(g).connect(getMasterOut());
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
      o.connect(g).connect(getMasterOut());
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
    osc.connect(g).connect(getMasterOut());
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
    src.connect(flt).connect(ng).connect(getMasterOut());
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
    src.connect(flt).connect(g).connect(getMasterOut());
    src.start(now);

    const osc = audioCtx.createOscillator();
    const og = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.09);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.07 * strength, now + 0.015);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og).connect(getMasterOut());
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
    src.connect(flt).connect(g).connect(getMasterOut());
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
      osc.connect(g).connect(getMasterOut());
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
    osc.connect(flt).connect(g).connect(getMasterOut());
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
      src.connect(flt).connect(g).connect(getMasterOut());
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
    osc.connect(og).connect(getMasterOut());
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


  // 清脆长白雪雀双音鸣叫（生态指引音效）
  function playBirdChirp() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [0, 0.11].forEach((off, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const f0 = idx === 0 ? 2250 : 2580;
      osc.frequency.setValueAtTime(f0, now + off);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.32, now + off + 0.045);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.96, now + off + 0.09);
      g.gain.setValueAtTime(0.0001, now + off);
      g.gain.linearRampToValueAtTime(0.055, now + off + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.095);
      osc.connect(g).connect(getMasterOut());
      osc.start(now + off);
      osc.stop(now + off + 0.10);
    });
  }

  // 提灯暖光融冰的温润水滴轻响
  function playIceMelt(progress = 0.5) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    const baseF = 780 + progress * 480;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.exponentialRampToValueAtTime(baseF * 1.24, now + 0.075);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g).connect(getMasterOut());
    osc.start(now);
    osc.stop(now + 0.09);
  }


  // 雪夜荧光秘宝 / 铜罗盘空灵晶铃音
  function playNightChime() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    [880, 1318.5, 1760].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.0001, now + idx * 0.055);
      g.gain.linearRampToValueAtTime(0.048 / (1 + idx * 0.25), now + idx * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.36);
      osc.connect(g).connect(getMasterOut());
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.38);
    });
  }


  // 野外点篝火：干柴噼啪爆裂 + 温暖火苗呼地窜起
  function playCampfireIgnite(isRichWood = false) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const sr = audioCtx.sampleRate;
    const dur = isRichWood ? 0.42 : 0.30;
    const buf = audioCtx.createBuffer(1, Math.floor(sr * dur), sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length;
      const env = Math.sin(Math.min(1, u / 0.25) * Math.PI * 0.5) * Math.pow(1 - u, 1.35);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(isRichWood ? 920 : 680, now + dur * 0.65);
    bp.Q.value = 0.85;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isRichWood ? 0.14 : 0.10, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(bp).connect(g).connect(getMasterOut());
    src.start(now);

    [0.05, 0.14, 0.24].forEach((off, idx) => {
      const cLen = Math.floor(sr * 0.022);
      const cb = audioCtx.createBuffer(1, cLen, sr);
      const cd = cb.getChannelData(0);
      for (let i = 0; i < cLen; i++) cd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / cLen, 3.2);
      const cs = audioCtx.createBufferSource(); cs.buffer = cb;
      const hp = audioCtx.createBiquadFilter(); hp.type = 'bandpass';
      hp.frequency.value = 2100 + idx * 540 + Math.random() * 350; hp.Q.value = 1.6;
      const cg = audioCtx.createGain();
      cg.gain.setValueAtTime(0.055, now + off);
      cg.gain.exponentialRampToValueAtTime(0.0005, now + off + 0.022);
      cs.connect(hp).connect(cg).connect(getMasterOut());
      cs.start(now + off);
    });
  }

  // 烤火推演昼夜时的悠扬暖弦过渡音（去往雪夜偏清冷五声、去往清晨偏明亮暖和弦）
  function playTimeAdvanceChime(toNight = true) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const notes = toNight ? [523.25, 440.0, 392.0, 659.25] : [392.0, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const st = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.046 / (1 + idx * 0.12), st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.62);
      osc.connect(g).connect(getMasterOut());
      osc.start(st);
      osc.stop(st + 0.66);
    });
  }


  // ④ 幕火山石灯点燃清越钟磬声（第 1/2/3 盏逐阶升调！）
  function playLanternChime(litCount = 1) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const baseFreqs = [523.25, 659.25, 783.99];
    const f0 = baseFreqs[Math.max(0, Math.min(2, litCount - 1))];
    [f0, f0 * 1.5, f0 * 2.0].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      const st = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.052 / (1 + idx * 0.45), st + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.85);
      osc.connect(g).connect(getMasterOut());
      osc.start(st);
      osc.stop(st + 0.88);
    });
  }

  // ④ 幕三灯齐明 · 长白冬夜极光展开空灵天籁和弦
  function playAuroraChord() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const chord = [261.63, 329.63, 392.00, 493.88, 587.33, 783.99, 1046.50];
    chord.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const st = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, st);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.006, st + 1.4);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.036 / (1 + idx * 0.14), st + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 2.15);
      osc.connect(g).connect(getMasterOut());
      osc.start(st);
      osc.stop(st + 2.20);
    });
  }


  // 开场过场 / 推门进山清越风铃五声引音
  function playIntroChime() {
    ensure();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const notes = [392.0, 440.0, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const st = now + idx * 0.095;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.036 / (1 + idx * 0.14), st + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.92);
      osc.connect(g).connect(getMasterOut());
      osc.start(st);
      osc.stop(st + 0.96);
    });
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
    setWaterfallAudio,
    playBirdChirp,
    playIceMelt,
    playNightChime,
    playCampfireIgnite,
    playTimeAdvanceChime,
    playLanternChime,
    playAuroraChord,
    playIntroChime,
    setMuted,
    isMuted
  };
})(window.Changbai2D);
