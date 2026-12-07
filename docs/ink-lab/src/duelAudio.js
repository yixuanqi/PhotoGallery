// Web Audio 3.0 零外置素材预烘焙物理拟音采样池 + 空间声场引擎
// 特性：
// - 启动解锁时一次性预烘焙 44.1kHz 立体声物理拟音 PCM 缓冲池（每种受击/弹反 3 组随机变体，0ms 延迟、战斗零 GC）
// - 级联二阶共振峰滤波 + 颗粒微瞬态裂纹簇（模拟真实皮肉撕裂/铁叶错骨）+ 12 模态锻铁非谐波金属钟鸣 + 电子管非对称软削波
// - 重击/弹反/处决瞬时环境音压低（Transient Ducking）+ 左右立体声像定位（StereoPanner）+ 四大地理空间卷积混响

export function createDuelAudio() {
  let ctx = null;
  let master = null;
  let dryBus = null;
  let wetGain = null;
  let convolver = null;
  let ambBus = null;
  let driveCurve = null;
  let reverbBuffers = null;
  let foleyBank = null;
  let curSpace = 'desert';
  let pendingBiome = 'post_main';
  let muted = false;

  // 连续弹反音高递进状态
  let parryStreak = 0;
  let lastParryTime = -10;

  // 常驻环境声场节点
  let ambStarted = false;
  let windFilter = null;
  let windGain = null;
  let waterFilter = null;
  let waterGain = null;

  // 确定性伪随机（用于离线预烘焙高密度物理采样变体）
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function softClip(x, drive = 1.8) {
    // 非对称电子管饱和：保留偶次谐波温暖厚重感，避免尖锐数码硬削波
    const d = x * drive;
    if (d >= 0) return Math.tanh(d * 1.05);
    return Math.tanh(d * 0.92) * 0.96;
  }

  /** 离线二阶 IIR 共振峰/带通/低通滤波（用于高质量预烘焙 PCM 声学塑形） */
  function applyBiquadInPlace(arr, sr, type, freq, q = 1.0) {
    const w0 = (2 * Math.PI * Math.min(sr * 0.45, Math.max(20, freq))) / sr;
    const cosW = Math.cos(w0);
    const sinW = Math.sin(w0);
    const alpha = sinW / (2 * Math.max(0.1, q));
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lowpass') {
      b0 = (1 - cosW) * 0.5; b1 = 1 - cosW; b2 = b0;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'highpass') {
      b0 = (1 + cosW) * 0.5; b1 = -(1 + cosW); b2 = b0;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else {
      // bandpass (constant 0 dB peak gain)
      b0 = alpha; b1 = 0; b2 = -alpha;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < arr.length; i++) {
      const x0 = arr[i];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x0; y2 = y1; y1 = y0;
      arr[i] = y0;
    }
  }

  /** 离线生成带微立体声 Haas 扩展与峰值归一化的 Stereo AudioBuffer */
  function buildStereoBuffer(dur, renderMono, seed, peakTarget = 0.90) {
    const sr = ctx.sampleRate;
    const len = Math.max(128, Math.floor(sr * dur));
    const monoL = new Float32Array(len);
    const monoR = new Float32Array(len);
    const rngL = makeRng(seed);
    const rngR = makeRng(seed ^ 0x9e3779b9);
    renderMono(monoL, sr, rngL, 0);
    renderMono(monoR, sr, rngR, 1);

    // 混合 82% 中置紧实能量 + 18% 立体声差异（兼顾拳拳到肉的结实感与真实空间包裹感）
    let peak = 0.0001;
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);
    const haasShift = Math.max(1, Math.floor(sr * 0.00038));
    for (let i = 0; i < len; i++) {
      const mid = (monoL[i] + monoR[i]) * 0.5;
      const side = (monoL[i] - monoR[i]) * 0.24;
      const rIdx = i >= haasShift ? i - haasShift : 0;
      const l = softClip(mid + side, 1.35);
      const r = softClip((monoL[rIdx] + monoR[rIdx]) * 0.5 - side, 1.35);
      outL[i] = l;
      outR[i] = r;
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > peak) peak = a;
    }
    const norm = peakTarget / peak;
    const buf = ctx.createBuffer(2, len, sr);
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.getChannelData(1);
    const fadeOut = Math.min(len, Math.floor(sr * 0.012));
    for (let i = 0; i < len; i++) {
      const tailEnv = i > len - fadeOut ? (len - i) / fadeOut : 1.0;
      ch0[i] = outL[i] * norm * tailEnv;
      ch1[i] = outR[i] * norm * tailEnv;
    }
    return buf;
  }

  /** 叠加真实薄刃钢鸣（仅保留 2.2kHz~9.2kHz 窄钢条弯曲模态，彻底杜绝 400~1400Hz 铜锣嗡鸣与拍频！） */
  function addBladeEdgeRing(out, sr, rng, {
    freqs = [2820, 4380, 6240, 8350],
    amps = [0.36, 0.28, 0.20, 0.12],
    decays = [0.095, 0.072, 0.050, 0.034],
    delay = 0.001,
  }) {
    const start = Math.floor(delay * sr);
    for (let m = 0; m < freqs.length; m++) {
      const freq = freqs[m] * (0.985 + rng() * 0.03);
      if (freq >= sr * 0.44) continue;
      const amp = (amps[m] || 0.15) * (0.90 + rng() * 0.20);
      const decay = Math.max(0.012, decays[m] || 0.05);
      const phase0 = rng() * Math.PI * 2;
      const w = (2 * Math.PI * freq) / sr;
      const end = Math.min(out.length, start + Math.floor(decay * 4.2 * sr));
      for (let i = start; i < end; i++) {
        const t = (i - start) / sr;
        const atk = Math.min(1, t / 0.00045);
        const env = Math.exp(-t / decay) * atk;
        out[i] += Math.sin(phase0 + w * (i - start)) * env * amp;
      }
    }
  }

  /** 叠加硬钢撞击点击 + 极短刃口咬合摩擦（高通 >2.1kHz，还原两刃相嗑一瞬的“咔/铮”脆响而非闷锣） */
  function addSteelContactScrape(out, sr, rng, {
    scrapeDur = 0.032, fc1 = 4400, fc2 = 7400, amp = 1.0, delay = 0.0, chatterHz = 185,
  }) {
    const tmp = new Float32Array(out.length);
    const st = Math.floor(delay * sr);
    // 1) 0~2ms 硬钢边缘初触点击瞬态
    const clickLen = Math.min(out.length - st, Math.max(24, Math.floor(0.0022 * sr)));
    for (let j = 0; j < clickLen; j++) {
      const u = j / clickLen;
      tmp[st + j] += (rng() * 2 - 1) * Math.pow(1 - u, 2.3) * 1.55;
    }
    // 2) 2~35ms 刀刃相错细碎咬合刮擦
    const scLen = Math.min(out.length - st, Math.max(48, Math.floor(scrapeDur * sr)));
    for (let j = 0; j < scLen; j++) {
      const t = j / sr;
      const u = j / scLen;
      const chatter = 0.55 + 0.45 * Math.pow(Math.sin(t * Math.PI * chatterHz), 2);
      tmp[st + j] += (rng() * 2 - 1) * Math.exp(-u * 3.9) * chatter * 0.72;
    }
    applyBiquadInPlace(tmp, sr, 'highpass', 2100, 0.8);
    const bp1 = tmp.slice();
    const bp2 = tmp.slice();
    applyBiquadInPlace(bp1, sr, 'bandpass', fc1, 1.5);
    applyBiquadInPlace(bp2, sr, 'bandpass', fc2, 2.2);
    for (let i = 0; i < out.length; i++) {
      out[i] += (tmp[i] * 0.34 + bp1[i] * 0.76 + bp2[i] * 0.66) * amp;
    }
  }

  /** 叠加颗粒撕裂/碎裂微瞬态簇（皮肉纤维撕裂、革甲切入、砂岩崩碎的核心真实质感） */
  function addTearTransients(out, sr, rng, {
    count = 10, span = 0.055, delay = 0.0, amp = 0.55, fc = 2400, q = 1.2,
  }) {
    const tmp = new Float32Array(out.length);
    for (let k = 0; k < count; k++) {
      const u = k / Math.max(1, count);
      const tPos = delay + Math.pow(u, 1.35) * span + rng() * 0.0025;
      const idx = Math.floor(tPos * sr);
      if (idx < 0 || idx >= tmp.length) continue;
      const spikeLen = Math.floor((0.0012 + rng() * 0.0032) * sr);
      const sAmp = amp * (1 - u * 0.62) * (0.55 + rng() * 0.75) * (rng() < 0.5 ? 1 : -1);
      for (let j = 0; j < spikeLen && idx + j < tmp.length; j++) {
        const e = Math.pow(1 - j / spikeLen, 2.2);
        tmp[idx + j] += (0.5 + 0.5 * (rng() * 2 - 1)) * sAmp * e;
      }
    }
    applyBiquadInPlace(tmp, sr, 'bandpass', fc, q);
    for (let i = 0; i < out.length; i++) out[i] += tmp[i];
  }

  /** 叠加饱实低频胸腔闷锤（真实打击的核心“重量感”来源） */
  function addBodyPunch(out, sr, { f0 = 165, f1 = 32, dur = 0.18, amp = 0.95, delay = 0 }) {
    const start = Math.floor(delay * sr);
    const end = Math.min(out.length, start + Math.floor(dur * sr));
    let phase = 0;
    for (let i = start; i < end; i++) {
      const t = (i - start) / sr;
      const u = t / dur;
      const freq = f1 + (f0 - f1) * Math.exp(-t * 30);
      phase += (2 * Math.PI * freq) / sr;
      const atk = Math.min(1, t / 0.0022);
      const env = Math.pow(1 - u, 2.25) * atk;
      const sig = Math.sin(phase) * 0.78 + Math.sin(phase * 2) * 0.22;
      out[i] += softClip(sig * 1.40, 1.35) * env * amp;
    }
  }

  /** 预烘焙全部高保真物理战斗拟音库（薄刃寒钢模型 · 零铜锣低中频嗡鸣 · 每类 3 组随机声学变体） */
  function bakeFoleyBank() {
    if (foleyBank || !ctx) return;
    const makePool = (n, dur, baseSeed, fn, peak = 0.90) => {
      const arr = [];
      for (let k = 0; k < n; k++) {
        arr.push(buildStereoBuffer(dur, (buf, sr, rng) => fn(buf, sr, rng, k), baseSeed + k * 7919, peak));
      }
      return arr;
    };

    const renderFleshHit = (heavy) => (buf, sr, rng) => {
      const d = heavy ? 0.26 : 0.16;
      addTearTransients(buf, sr, rng, {
        count: heavy ? 14 : 9, span: heavy ? 0.064 : 0.038,
        amp: heavy ? 1.15 : 0.92, fc: (heavy ? 2450 : 3100) * (0.94 + rng() * 0.12), q: 1.05,
      });
      const rip = new Float32Array(buf.length);
      const ripEnd = Math.min(buf.length, Math.floor((heavy ? 0.105 : 0.064) * sr));
      for (let i = 0; i < ripEnd; i++) {
        const u = i / ripEnd;
        const env = Math.min(1, u * 18) * Math.pow(1 - u, 1.9);
        rip[i] = (rng() * 2 - 1) * env * (heavy ? 0.72 : 0.56);
      }
      applyBiquadInPlace(rip, sr, 'bandpass', heavy ? 1150 : 1520, 0.85);
      for (let i = 0; i < buf.length; i++) buf[i] += rip[i];
      addBodyPunch(buf, sr, {
        f0: (heavy ? 156 : 184) * (0.95 + rng() * 0.10),
        f1: heavy ? 26 : 38,
        dur: d,
        amp: heavy ? 1.18 : 0.92,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [3450, 5620], amps: [heavy ? 0.08 : 0.05, heavy ? 0.05 : 0.03],
        decays: [0.028, 0.018],
      });
    };

    const renderGarrisonHit = (heavy) => (buf, sr, rng) => {
      // 戍卫扎甲：厚革闷切 + 极短铁叶咔嗒（50ms 瞬收，绝无铜锣余音）
      addTearTransients(buf, sr, rng, {
        count: heavy ? 12 : 8, span: heavy ? 0.052 : 0.034,
        amp: heavy ? 1.08 : 0.86, fc: 3150 * (0.93 + rng() * 0.14), q: 1.35,
      });
      addBodyPunch(buf, sr, {
        f0: (heavy ? 148 : 172) * (0.95 + rng() * 0.10),
        f1: heavy ? 29 : 40,
        dur: heavy ? 0.22 : 0.14,
        amp: heavy ? 1.02 : 0.80,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: heavy ? 0.034 : 0.024, fc1: 3500, fc2: 6100, amp: heavy ? 0.55 : 0.42,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2480, 3960, 5880], amps: [0.16, 0.12, 0.07],
        decays: [heavy ? 0.044 : 0.028, 0.030, 0.020],
      });
    };

    const renderHeavyArmorHit = (heavy) => (buf, sr, rng) => {
      // 重铠 / 铁甲：厚实铁板受击钝响 + 短促阻尼铁叶颤振（45~75ms 干脆止震，绝不发锣！）
      addBodyPunch(buf, sr, {
        f0: (heavy ? 136 : 158) * (0.95 + rng() * 0.10),
        f1: heavy ? 28 : 38,
        dur: heavy ? 0.20 : 0.13,
        amp: heavy ? 0.92 : 0.72,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: heavy ? 0.044 : 0.030, fc1: 2900, fc2: 5600, amp: heavy ? 1.05 : 0.85,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2180, 3520, 5340],
        amps: [heavy ? 0.28 : 0.22, heavy ? 0.22 : 0.16, heavy ? 0.14 : 0.10],
        decays: [heavy ? 0.056 : 0.036, heavy ? 0.038 : 0.026, 0.022],
      });
    };

    const renderStoneHit = () => (buf, sr, rng) => {
      addTearTransients(buf, sr, rng, {
        count: 16, span: 0.092, amp: 1.08, fc: 1550 * (0.92 + rng() * 0.16), q: 0.9,
      });
      addBodyPunch(buf, sr, { f0: 118, f1: 24, dur: 0.24, amp: 1.06 });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.032, fc1: 3100, fc2: 5200, amp: 0.45,
      });
    };

    const renderGuardBlock = (mat) => (buf, sr, rng) => {
      if (mat === 'stone') {
        renderStoneHit()(buf, sr, rng);
        return;
      }
      // 普通架刀格挡：双手紧握刀柄强阻尼——干脆短促的“咔/锵”硬铁碰撞（40~65ms 瞬收，零铜锣拖尾！）
      const isH = mat === 'heavy';
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: isH ? 0.038 : 0.028,
        fc1: isH ? 3150 : 4150,
        fc2: isH ? 5800 : 7100,
        amp: isH ? 1.18 : 1.12,
        chatterHz: isH ? 150 : 210,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: isH ? [2080, 3340, 5120] : [2720, 4260, 6480],
        amps: isH ? [0.28, 0.22, 0.14] : [0.26, 0.21, 0.13],
        decays: isH ? [0.052, 0.038, 0.024] : [0.036, 0.026, 0.018],
      });
      // 仅保留极短虎口震劲（30ms 紧实中低频，绝不下潜成低音炮/锣肚）
      addBodyPunch(buf, sr, {
        f0: isH ? 185 : 215, f1: isH ? 84 : 98,
        dur: isH ? 0.058 : 0.042,
        amp: isH ? 0.34 : 0.22,
      });
    };

    const renderParryPerfect = () => (buf, sr, rng) => {
      // 完美弹反（只狼式薄刃清铮）：双段钢锋火星咬合 + 高频纤薄寒铁清啸（2.8k~8.5kHz，~250ms 利落收束，彻底告别大锣！）
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.042, fc1: 4900, fc2: 8100, amp: 1.32, delay: 0.0, chatterHz: 240,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.022, fc1: 6400, fc2: 9400, amp: 0.68, delay: 0.011, chatterHz: 290,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2880, 4440, 6360, 8540],
        amps: [0.42, 0.34, 0.24, 0.14],
        decays: [0.098, 0.074, 0.052, 0.036],
        delay: 0.001,
      });
      addBodyPunch(buf, sr, { f0: 235, f1: 108, dur: 0.044, amp: 0.20 });
    };

    const renderSlashAir = (heavy) => (buf, sr, rng) => {
      const len = buf.length;
      const body = new Float32Array(len);
      const edge = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.sin(Math.pow(u, 0.72) * Math.PI);
        const w = rng() * 2 - 1;
        body[i] = w * env * (heavy ? 0.65 : 0.46);
        edge[i] = w * env * Math.pow(1 - u, 0.8) * (heavy ? 0.32 : 0.26);
      }
      applyBiquadInPlace(body, sr, 'bandpass', heavy ? 920 : 1680, 1.35);
      applyBiquadInPlace(edge, sr, 'bandpass', heavy ? 2400 : 3800, 2.2);
      for (let i = 0; i < len; i++) buf[i] = body[i] + edge[i];
    };

    const renderIaidoDraw = () => (buf, sr, rng) => {
      // 居合拔刀清啸：刀刃刮鞘高频疾出 + 尖锐破风（干净利落无锣声）
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.095, fc1: 4200, fc2: 7600, amp: 1.05, chatterHz: 260,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [3360, 5240, 7680],
        amps: [0.24, 0.18, 0.12],
        decays: [0.088, 0.064, 0.042],
        delay: 0.008,
      });
      renderSlashAir(true)(buf, sr, rng);
    };

    const renderExecution = () => (buf, sr, rng) => {
      // 破势处决：重刀贯入深沉顿挫 + 利落收刃寒光（彻底去掉青铜大钟拖尾！）
      addTearTransients(buf, sr, rng, { count: 18, span: 0.095, amp: 1.28, fc: 2650, q: 1.0 });
      addBodyPunch(buf, sr, { f0: 138, f1: 22, dur: 0.40, amp: 1.32 });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.055, fc1: 4800, fc2: 8200, amp: 0.72, delay: 0.012,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [3240, 4980, 7260],
        amps: [0.24, 0.18, 0.11],
        decays: [0.11, 0.075, 0.048],
        delay: 0.010,
      });
    };

    const renderPostureBreak = () => (buf, sr, rng) => {
      // 破势弹开兵器：双段崩铁脆裂 + 紧实气浪重锤 + 高频薄刃颤鸣（绝非 440Hz 寺庙大锣！）
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.052, fc1: 3800, fc2: 7200, amp: 1.30, delay: 0.0, chatterHz: 220,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.036, fc1: 5200, fc2: 8800, amp: 0.85, delay: 0.018, chatterHz: 280,
      });
      addBodyPunch(buf, sr, { f0: 128, f1: 26, dur: 0.28, amp: 1.05 });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2620, 4120, 6180, 8240],
        amps: [0.34, 0.26, 0.18, 0.10],
        decays: [0.115, 0.082, 0.055, 0.038],
        delay: 0.002,
      });
    };

    foleyBank = {
      hit_cloth_light:    makePool(3, 0.18, 101, renderFleshHit(false), 0.90),
      hit_cloth_heavy:    makePool(3, 0.28, 202, renderFleshHit(true),  0.96),
      hit_garrison_light: makePool(3, 0.16, 303, renderGarrisonHit(false), 0.90),
      hit_garrison_heavy: makePool(3, 0.25, 404, renderGarrisonHit(true),  0.96),
      hit_heavy_light:    makePool(3, 0.17, 505, renderHeavyArmorHit(false), 0.92),
      hit_heavy_heavy:    makePool(3, 0.24, 606, renderHeavyArmorHit(true),  0.96),
      hit_stone:          makePool(3, 0.26, 707, renderStoneHit(), 0.94),
      guard_steel:        makePool(3, 0.16, 808, renderGuardBlock('garrison'), 0.88),
      guard_heavy:        makePool(3, 0.19, 909, renderGuardBlock('heavy'), 0.92),
      guard_stone:        makePool(3, 0.26, 1010, renderGuardBlock('stone'), 0.90),
      parry_perfect:      makePool(3, 0.36, 1111, renderParryPerfect(), 0.96),
      slash_light:        makePool(3, 0.11, 1212, renderSlashAir(false), 0.46),
      slash_heavy:        makePool(3, 0.20, 1313, renderSlashAir(true),  0.58),
      iaido_draw:         makePool(3, 0.24, 1366, renderIaidoDraw(), 0.88),
      execution:          makePool(2, 0.46, 1414, renderExecution(), 0.98),
      posture_break:      makePool(2, 0.38, 1515, renderPostureBreak(), 0.96),
    };
  }

  function playBaked(poolName, { vol = 0.88, rate = 1.0, pan = 0, duck = 0 } = {}) {
    if (!ctx || ctx.state !== 'running' || muted || !foleyBank) return false;
    const pool = foleyBank[poolName];
    if (!pool || !pool.length) return false;
    const buf = pool[Math.floor(Math.random() * pool.length)];
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, Math.min(2.2, rate));
    const g = ctx.createGain();
    g.gain.value = vol;
    if (Math.abs(pan) > 0.03 && typeof ctx.createStereoPanner === 'function') {
      const pn = ctx.createStereoPanner();
      pn.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      src.connect(g).connect(pn).connect(dryBus);
    } else {
      src.connect(g).connect(dryBus);
    }
    src.start(now);

    if (duck > 0 && ambBus) {
      // 重击/弹反/处决瞬间短暂压低环境底噪 130ms，让打击声彻底跳出画面！
      ambBus.gain.cancelScheduledValues(now);
      ambBus.gain.setValueAtTime(ambBus.gain.value, now);
      ambBus.gain.linearRampToValueAtTime(Math.max(0.18, 1 - duck), now + 0.012);
      ambBus.gain.setTargetAtTime(1.0, now + 0.09, 0.08);
    }
    return true;
  }

  function buildDriveCurve(k = 24) {
    const n = 512;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    return curve;
  }

  function buildImpulseBuffer(duration, decay, lpFreq, echoDelay = 0) {
    const sr = ctx.sampleRate;
    const len = Math.max(256, Math.floor(sr * duration));
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      const alpha = Math.min(0.95, (2 * Math.PI * lpFreq) / sr);
      const echoSamples = Math.floor(echoDelay * sr);
      for (let i = 0; i < len; i++) {
        const u = i / len;
        let env = Math.pow(1 - u, decay);
        if (echoSamples > 0 && i > echoSamples) {
          const eu = (i - echoSamples) / Math.max(1, len - echoSamples);
          env += Math.pow(1 - eu, decay * 1.15) * 0.42;
        }
        const white = (Math.random() * 2 - 1) * env;
        lp += alpha * (white - lp);
        data[i] = lp * 0.65;
      }
    }
    return buf;
  }

  function initAmbience() {
    if (!ctx || ambStarted) return;
    ambStarted = true;
    const sr = ctx.sampleRate;
    const len = sr * 3;
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      const edge = Math.min(1, i / (sr * 0.15), (len - 1 - i) / (sr * 0.15));
      d[i] = (b0 + b1 + b2 + w * 0.018) * 1.6 * edge;
    }

    ambBus = ctx.createGain();
    ambBus.gain.value = 1.0;
    ambBus.connect(dryBus);

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    windSrc.connect(windFilter).connect(windGain).connect(ambBus);
    windSrc.start();

    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = buf;
    waterSrc.loop = true;
    waterSrc.playbackRate.value = 1.28;
    waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 820;
    waterFilter.Q.value = 2.4;
    waterGain = ctx.createGain();
    waterGain.gain.value = 0.0;
    waterSrc.connect(waterFilter).connect(waterGain).connect(ambBus);
    waterSrc.start();
  }

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    driveCurve = buildDriveCurve(22);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 10;
    comp.ratio.value = 6.0;
    comp.attack.value = 0.0015;
    comp.release.value = 0.11;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.90;
    master.connect(comp).connect(ctx.destination);

    dryBus = ctx.createGain();
    dryBus.gain.value = 1.0;
    dryBus.connect(master);

    reverbBuffers = {
      desert:  buildImpulseBuffer(0.22, 3.6, 2200, 0),
      canal:   buildImpulseBuffer(0.72, 2.2, 1450, 0.045),
      cliff:   buildImpulseBuffer(1.10, 2.5, 2600, 0.115),
      citadel: buildImpulseBuffer(0.86, 2.35, 1900, 0.068),
    };
    convolver = ctx.createConvolver();
    convolver.buffer = reverbBuffers.desert;
    wetGain = ctx.createGain();
    wetGain.gain.value = 0.08;
    dryBus.connect(convolver);
    convolver.connect(wetGain).connect(master);

    bakeFoleyBank();
    initAmbience();
    setSpace(pendingBiome);
  }

  function setSpace(biome = 'post_main') {
    pendingBiome = biome || 'post_main';
    if (!ctx || !convolver || !reverbBuffers || !wetGain) return;
    let nextSpace = 'desert';
    let targetWet = 0.08;
    if (biome === 'canal_tunnels' || biome === 'canal_sanctum') {
      nextSpace = 'canal';
      targetWet = 0.34;
    } else if (biome === 'frost_cliff' || biome === 'sword_tomb') {
      nextSpace = 'cliff';
      targetWet = 0.28;
    } else if (biome === 'citadel' || biome === 'iron_gate') {
      nextSpace = 'citadel';
      targetWet = 0.26;
    }
    if (nextSpace !== curSpace) {
      curSpace = nextSpace;
      convolver.buffer = reverbBuffers[nextSpace];
      wetGain.gain.setTargetAtTime(targetWet, ctx.currentTime, 0.18);
    }
  }

  function updateAmbience({ windGust = 1.0, nearWater = 0, nearFire = 0, biome = 'post_main', paused = false } = {}) {
    if (!ctx || ctx.state !== 'running' || !windGain || !waterGain) return;
    setSpace(biome);
    const now = ctx.currentTime;
    if (muted || paused) {
      windGain.gain.setTargetAtTime(0, now, 0.08);
      waterGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const isCliff = biome === 'frost_cliff' || biome === 'sword_tomb';
    const isCanal = biome === 'canal_tunnels' || biome === 'canal_sanctum';
    const wTarget = isCanal
      ? 0.012
      : Math.min(0.085, (0.016 + Math.max(0, windGust - 0.7) * 0.024) * (isCliff ? 1.45 : 1.0));
    const wFreq = isCliff ? (420 + windGust * 165) : (260 + windGust * 110);
    windFilter.frequency.setTargetAtTime(Math.min(1400, wFreq), now, 0.16);
    windGain.gain.setTargetAtTime(wTarget, now, 0.16);

    const wfTarget = Math.min(0.065, nearWater * 0.046 + nearFire * 0.022);
    const wfFreq = nearWater >= nearFire ? 860 : 380;
    waterFilter.frequency.setTargetAtTime(wfFreq, now, 0.18);
    waterGain.gain.setTargetAtTime(wfTarget, now, 0.18);
  }

  function setMuted(val) {
    muted = Boolean(val);
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.90, ctx.currentTime, 0.03);
  }

  function isMuted() { return muted; }

  function jitter(amount = 0.05) {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  function transientSnap(vol = 0.35, centerF = 3200, dur = 0.012, delay = 0) {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime + delay;
    const len = Math.max(32, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = centerF;
    flt.Q.value = 1.4;
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt).connect(shaper).connect(g).connect(dryBus);
    src.start(now);
  }

  function fmSteel(baseF, modRatio = 2.41, modIdx = 280, dur = 0.28, vol = 0.22, delay = 0) {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime + delay;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const outGain = ctx.createGain();
    car.type = 'sine';
    mod.type = 'sine';
    car.frequency.setValueAtTime(baseF, now);
    car.frequency.exponentialRampToValueAtTime(Math.max(80, baseF * 0.986), now + dur);
    mod.frequency.setValueAtTime(baseF * modRatio, now);
    modGain.gain.setValueAtTime(modIdx, now);
    modGain.gain.exponentialRampToValueAtTime(4, now + dur * 0.85);
    outGain.gain.setValueAtTime(vol, now);
    outGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    mod.connect(modGain).connect(car.frequency);
    car.connect(outGain).connect(dryBus);
    car.start(now);
    mod.start(now);
    car.stop(now + dur + 0.03);
    mod.stop(now + dur + 0.03);
  }

  function noiseBurst(dur, freq, q, vol, freqEnd = null, delay = 0, filterType = 'bandpass') {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime + delay;
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.55);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, now);
    if (freqEnd != null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt).connect(g).connect(dryBus);
    src.start(now);
  }

  function drumThump(vol, fStart, fEnd, dur, delay = 0, wave = 'sine') {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(dryBus);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function steelRing(baseF, dur, vol, ratios = [1.0, 1.56, 2.48], delay = 0, wave = 'triangle') {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime + delay;
    for (let idx = 0; idx < ratios.length; idx++) {
      const r = ratios[idx];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? wave : 'sine';
      osc.frequency.setValueAtTime(baseF * r, now);
      osc.frequency.exponentialRampToValueAtTime(baseF * r * 0.992, now + dur);
      const partialVol = vol / Math.pow(r, 0.85);
      g.gain.setValueAtTime(partialVol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur * (1 - idx * 0.1));
      osc.connect(g).connect(dryBus);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    }
  }

  function nextParryPitchMult() {
    const t = ctx ? ctx.currentTime : 0;
    if (t - lastParryTime <= 1.65) {
      parryStreak = Math.min(6, parryStreak + 1);
    } else {
      parryStreak = 0;
    }
    lastParryTime = t;
    return Math.pow(1.059463, parryStreak);
  }

  function play(kind, opts = null) {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const j = jitter(0.045);
    const mat = (opts && opts.material) || 'cloth';
    const pan = (opts && typeof opts.pan === 'number') ? opts.pan : 0;

    if (kind === 'slash_light') {
      playBaked('slash_light', { vol: 0.44, rate: j, pan });
    } else if (kind === 'slash_heavy') {
      playBaked('slash_heavy', { vol: 0.56, rate: j, pan });
    } else if (kind === 'hit_cut') {
      const key = mat === 'heavy' ? 'hit_heavy_light'
        : mat === 'garrison' ? 'hit_garrison_light'
        : mat === 'stone' ? 'hit_stone'
        : 'hit_cloth_light';
      playBaked(key, { vol: 0.88, rate: j, pan, duck: 0.35 });
    } else if (kind === 'hit_heavy') {
      const key = mat === 'heavy' ? 'hit_heavy_heavy'
        : mat === 'garrison' ? 'hit_garrison_heavy'
        : mat === 'stone' ? 'hit_stone'
        : 'hit_cloth_heavy';
      playBaked(key, { vol: 1.0, rate: j, pan, duck: 0.65 });
    } else if (kind === 'guard_block') {
      const key = mat === 'stone' ? 'guard_stone' : mat === 'heavy' ? 'guard_heavy' : 'guard_steel';
      playBaked(key, { vol: 0.86, rate: j, pan, duck: 0.30 });
    } else if (kind === 'parry_perfect') {
      const pMult = nextParryPitchMult();
      playBaked('parry_perfect', { vol: 0.98, rate: pMult * jitter(0.025), pan, duck: 0.72 });
    } else if (kind === 'posture_break') {
      parryStreak = 0;
      playBaked('posture_break', { vol: 0.98, rate: jitter(0.03), pan, duck: 0.78 });
    } else if (kind === 'hero_hurt') {
      parryStreak = 0;
      playBaked('hit_garrison_heavy', { vol: 0.88, rate: 0.86 * j, pan: 0, duck: 0.55 });
    } else if (kind === 'hero_guard_break') {
      parryStreak = 0;
      playBaked('posture_break', { vol: 0.85, rate: 1.15, pan: 0, duck: 0.65 });
    } else if (kind === 'ground_slam') {
      playBaked('hit_stone', { vol: 0.92, rate: 0.76 * j, pan, duck: 0.55 });
      drumThump(0.54, 88 * j, 22, 0.42);
    } else if (kind === 'iaido_burst') {
      playBaked('iaido_draw', { vol: 0.86, rate: j, pan, duck: 0.45 });
    } else if (kind === 'unblockable_warn') {
      // 危字杀意警鸣：高频利刃出鞘寒芒 + 短促战鼓点，不再发闷锣声
      transientSnap(0.26, 4600, 0.010);
      steelRing(2380, 0.24, 0.16, [1.0, 1.5], 0, 'sine');
      drumThump(0.26, 126, 52, 0.18);
    } else if (kind === 'evade_shadow') {
      steelRing(1980, 0.40, 0.18, [1.0, 1.5, 2.0]);
      drumThump(0.20, 220, 48, 0.24);
      noiseBurst(0.16, 720, 1.6, 0.14, 260);
    } else if (kind === 'execution') {
      parryStreak = 0;
      playBaked('execution', { vol: 1.0, rate: jitter(0.025), pan, duck: 0.82 });
    } else if (kind === 'boss_phase2') {
      drumThump(0.58, 98, 26, 0.34, 0);
      drumThump(0.68, 82, 20, 0.52, 0.14);
      noiseBurst(0.45, 760, 0.7, 0.26, 220, 0.08, 'lowpass');
      playBaked('iaido_draw', { vol: 0.76, rate: 0.92, pan, duck: 0.65 });
    } else if (kind === 'dash') {
      noiseBurst(0.10, 1020 * j, 1.1, 0.15, 420);
    } else if (kind === 'pot_break') {
      transientSnap(0.32, 3200 * j, 0.010);
      noiseBurst(0.14, 2500 * j, 1.1, 0.34, 720);
      steelRing(1120 * j, 0.16, 0.12, [1.0, 1.42]);
    } else if (kind === 'oil_splash') {
      noiseBurst(0.22, 740 * j, 0.7, 0.28, 220, 0, 'lowpass');
    } else if (kind === 'fire_ignite') {
      drumThump(0.48, 96, 30, 0.42);
      noiseBurst(0.52, 620, 0.65, 0.42, 160, 0, 'lowpass');
    } else if (kind === 'pillar_crack') {
      playBaked('hit_stone', { vol: 0.84, rate: 1.12 * j, pan });
    } else if (kind === 'pillar_collapse') {
      playBaked('hit_stone', { vol: 1.0, rate: 0.68 * j, pan, duck: 0.65 });
      drumThump(0.64, 76, 20, 0.60);
    } else if (kind === 'reed_cut') {
      noiseBurst(0.08, 3300 * j, 1.4, 0.16, 1400);
    } else if (kind === 'rope_snap') {
      transientSnap(0.26, 3800 * j, 0.008);
      noiseBurst(0.06, 3000 * j, 1.8, 0.24, 900);
      steelRing(1560 * j, 0.20, 0.16, [1.0, 1.3]);
    } else if (kind === 'campfire_rest') {
      steelRing(528, 0.95, 0.22, [1.0, 1.5, 2.0]);
      drumThump(0.26, 110, 46, 0.36);
    } else if (kind === 'gourd_heal') {
      steelRing(660, 0.48, 0.18, [1.0, 1.25, 1.5]);
      noiseBurst(0.14, 900, 1.2, 0.10, 420);
    } else if (kind === 'sharpen_tick') {
      noiseBurst(0.065, 3400 * j, 3.2, 0.05, 2200);
      steelRing(2150 * j, 0.08, 0.024, [1.0, 1.48]);
    } else if (kind === 'alert_huh') {
      drumThump(0.14, 155, 95, 0.12);
      steelRing(720 * j, 0.18, 0.07, [1.0, 1.25]);
    } else if (kind === 'relic_read') {
      steelRing(588, 0.72, 0.12, [1.0, 1.5, 2.0]);
      noiseBurst(0.09, 1400, 1.5, 0.05, 900);
    } else if (kind === 'bow_draw') {
      noiseBurst(0.24, 520 * j, 2.8, 0.14, 980);
      drumThump(0.10, 145 * j, 210 * j, 0.20, 0, 'triangle');
    } else if (kind === 'bow_release') {
      transientSnap(0.22, 3400 * j, 0.008);
      drumThump(0.24, 240 * j, 86, 0.13, 0, 'triangle');
      noiseBurst(0.11, 3200 * j, 1.8, 0.24, 1400);
      steelRing(920 * j, 0.14, 0.08, [1.0, 1.62]);
    } else if (kind === 'arrow_deflect') {
      const pMult = nextParryPitchMult();
      playBaked('parry_perfect', { vol: 0.94, rate: pMult * 1.12, pan, duck: 0.62 });
    } else if (kind === 'arrow_hit_stone') {
      transientSnap(0.20, 3100 * j, 0.008);
      noiseBurst(0.05, 2600 * j, 2.2, 0.22, 950);
      drumThump(0.18, 220 * j, 95, 0.09);
    } else if (kind === 'pebble_throw') {
      noiseBurst(0.06, 1650 * j, 1.4, 0.11, 880);
    } else if (kind === 'pebble_land') {
      steelRing(1380 * j, 0.06, 0.11, [1.0, 1.82]);
      noiseBurst(0.03, 2900 * j, 2.6, 0.16, 1400);
      steelRing(1540 * j, 0.045, 0.06, [1.0, 1.74], 0.095);
    } else if (kind === 'stealth_strike') {
      playBaked('execution', { vol: 0.96, rate: 1.08, pan, duck: 0.78 });
    } else if (kind === 'reed_rustle') {
      noiseBurst(0.14, 2400 * j, 1.2, 0.065, 1300);
    } else if (kind === 'jump_takeoff') {
      drumThump(0.20, 168 * j, 74, 0.11);
      noiseBurst(0.13, 920 * j, 1.1, 0.19, 2100);
    } else if (kind === 'jump_land') {
      drumThump(0.24, 128 * j, 42, 0.14);
      noiseBurst(0.08, 1350 * j, 1.4, 0.14, 480);
    } else if (kind === 'tree_chop') {
      playBaked('hit_stone', { vol: 0.78, rate: 1.25 * j, pan });
    } else if (kind === 'tree_fell') {
      playBaked('hit_stone', { vol: 0.94, rate: 0.72 * j, pan, duck: 0.50 });
      drumThump(0.58, 88 * j, 24, 0.48, 0.08);
    } else if (kind === 'ice_freeze') {
      steelRing(1880 * j, 0.42, 0.16, [1.0, 1.52, 2.36]);
      noiseBurst(0.14, 4400 * j, 2.4, 0.16, 1900);
    } else if (kind === 'ice_shatter') {
      transientSnap(0.40, 5200 * j, 0.012);
      drumThump(0.34, 142 * j, 40, 0.20);
      noiseBurst(0.12, 4800 * j, 1.3, 0.38, 1400);
      steelRing(2120 * j, 0.46, 0.24, [1.0, 1.49, 2.28, 3.05]);
    } else if (kind === 'grapple_cast') {
      transientSnap(0.28, 3900 * j, 0.009);
      fmSteel(1420 * j, 2.65, 280, 0.16, 0.16);
      noiseBurst(0.12, 2600 * j, 1.5, 0.20, 980);
    } else if (kind === 'grapple_latch') {
      playBaked('guard_steel', { vol: 0.78, rate: 1.24 * j, pan });
    } else if (kind === 'zipline_slide') {
      noiseBurst(0.18, 3100 * j, 2.8, 0.12, 2400);
      steelRing(1680 * j, 0.14, 0.06, [1.0, 1.45]);
    } else if (kind === 'thunder_strike') {
      transientSnap(0.54, 5600 * j, 0.016);
      drumThump(0.62, 112, 24, 0.46);
      noiseBurst(0.28, 1900 * j, 0.85, 0.42, 260);
      fmSteel(1380 * j, 2.84, 540, 0.34, 0.20);
    } else if (kind === 'shrine_solve') {
      steelRing(528, 0.75, 0.20, [1.0, 1.5, 2.0], 0);
      steelRing(660, 0.80, 0.20, [1.0, 1.5, 2.0], 0.14);
      steelRing(792, 1.05, 0.24, [1.0, 1.5, 2.0, 3.0], 0.28);
      drumThump(0.28, 110, 42, 0.42, 0.28);
    } else if (kind === 'craft_brew') {
      noiseBurst(0.22, 1650 * j, 1.6, 0.16, 680);
      steelRing(740 * j, 0.42, 0.16, [1.0, 1.33, 2.0], 0.06);
    } else if (kind === 'stamp_mark') {
      drumThump(0.26, 185 * j, 68, 0.11);
      noiseBurst(0.04, 1800 * j, 1.8, 0.16, 720);
    } else if (kind === 'blood_moon') {
      drumThump(0.60, 78, 22, 0.75);
      fmSteel(264, 1.98, 240, 1.15, 0.22, 0.08);
    }
  }

  return { unlock, setMuted, isMuted, setSpace, updateAmbience, play };
}
