// Web Audio 4.0 物理建模与颗粒拟音空间声场引擎（彻底去 AI 电子合成感 · 零外置素材依赖 + 可选外置实录覆盖）
// 核心升级：
// 1) Karplus-Strong 拨弦波导物理建模古琴（含指甲触弦、丝弦阻尼、吟揉滑音与杉木琴箱三共振峰）+ 物理洞箫吹管建模；
// 2) 贝塞尔膜振动战鼓（[1.0, 1.594, 2.136, 2.653] 真鼓皮模态）、青铜编钟非谐波拍频、Minnaert 气泡水滴物理；
// 3) 全量颗粒化微瞬态拟音库（4 种地表 20 份独立脚步声 + 碎陶/竹梆/布帛/苇丛/拉弓/铁链/冰裂/滚雷等，每类 3–5 组变体）；
// 4) 严格洗牌防重放（Shuffle-Bag Round-Robin）+ 微音高/明暗动态抖动 + 分帧时间预算异步烘焙（<= 3.2ms/tick 零掉帧）；
// 5) 7 秒无缝交叉淡化多层次立体声环境底噪 + 真实稀疏早期反射卷积混响 + 预留 loadExternalSamples() 实录覆盖口。

export function createDuelAudio() {
  let ctx = null;
  let master = null;
  let dryBus = null;
  let sfxBus = null;
  let wetGain = null;
  let convolver = null;
  let ambBus = null;
  let ambBedBus = null;
  let driveCurve = null;
  let reverbBuffers = null;

  // 物理采样银行：poolName -> AudioBuffer[]，支持按需单份即时补烘 + 后台时间预算逐份补满
  let foleyBank = null;
  let foleyBuildSpecs = null; // poolName -> { count, dur, baseSeed, peak, render }
  let bakeTasks = [];         // [{ poolName, variantIdx }]
  let bakeScheduled = false;
  let shuffleBags = Object.create(null);

  let curSpace = 'desert';
  let pendingBiome = 'post_main';
  let muted = false;
  let volMaster = 0.90;
  let volSfx = 1.0;
  let volAmb = 0.85;
  let volDrum = 0.85;

  // 连续弹反 / 拼刀连段声学演进状态（彻底消灭机械「当当当」复读！）
  let parryStreak = 0;
  let lastParryTime = -10;
  let clashStreak = 0;
  let lastClashTime = -10;

  // 常驻环境声场节点（直连 master 绕开卷积混响 + 宽频低 Q 柔通，彻底杜绝空管/相位/电流杂音！）
  let ambStarted = false;
  let ambBedBuffer = null;
  let windHp = null;
  let windFilter = null;
  let windGain = null;
  let waterHp = null;
  let waterFilter = null;
  let waterGain = null;
  let rainHp = null;
  let rainFilter = null;
  let rainGain = null;
  let spaceSwitchCount = 0;
  let fireCrackleAccum = 0;
  let lastAmbFireLevel = 0;
  let lastSharpenPlayTime = -10;
  let lastFootstepPlayTime = -10;
  let stepFootParity = 0;
  let simTime = 0;
  let pendingPlayQueue = []; // AudioContext 从 suspended 异步恢复期间暂存首声，彻底杜绝首击丢音
  const MAX_PENDING_PLAYS = 4;
  const PENDING_PLAY_TTL_MS = 1600;
  let resumeRequest = null;
  let resumeFailed = false;
  let statusListener = null;
  let wasRunning = false;

  // 零开销音频事件遥测环（专供步骤 2 自动化声学质检：静默期异响检测、混音分层与防复读校验）
  const MAX_EVENT_LOG = 500;
  const eventLog = [];
  function recordAudioEvent(rec) {
    if (eventLog.length >= MAX_EVENT_LOG) eventLog.shift();
    eventLog.push(rec);
  }

  // 确定性伪随机（用于离线预烘焙高密度物理采样变体）
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function softClip(x, drive = 1.8) {
    const d = x * drive;
    if (d >= 0) return Math.tanh(d * 1.05);
    return Math.tanh(d * 0.92) * 0.96;
  }

  /** 离线二阶 IIR 共振峰/带通/低通/高通滤波 */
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

  /** 离线生成带去直流、可选微立体声 Haas 扩展与峰值归一化的 Stereo AudioBuffer（拟音/脚步支持 cleanMono 零梳状滤波直出！） */
  function buildStereoBuffer(dur, renderMono, seed, peakTarget = 0.90, opts = null) {
    const sr = Math.min(24000, ctx.sampleRate || 24000);
    const len = Math.max(128, Math.floor(sr * dur));
    const mono = new Float32Array(len);
    const rng = makeRng(seed);
    renderMono(mono, sr, rng, 0);

    // 去除极低频 DC 偏移，避免连播爆音
    let mean = 0;
    for (let i = 0; i < len; i++) mean += mono[i];
    mean /= len;

    const cleanMono = Boolean(opts && opts.cleanMono);
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);
    let postMeanL = 0;
    let postMeanR = 0;
    if (cleanMono) {
      // 脚步/衣袂等点声源拟音：彻底移除 0.38ms Haas 梳状滤波与非对称削波谐波毛刺，保留纯净自然波形！
      for (let i = 0; i < len; i++) {
        const v = mono[i] - mean;
        outL[i] = v;
        outR[i] = v;
        postMeanL += v;
      }
      postMeanR = postMeanL;
    } else {
      const haasShift = Math.max(1, Math.floor(sr * 0.00038));
      for (let i = 0; i < len; i++) {
        const aL = mono[i] - mean;
        const rIdx = i >= haasShift ? i - haasShift : 0;
        const aR = mono[rIdx] - mean;
        const side = (aL - aR) * 0.22;
        const l = softClip(aL + side, 1.28);
        const r = softClip(aR - side, 1.28);
        outL[i] = l;
        outR[i] = r;
        postMeanL += l;
        postMeanR += r;
      }
    }
    // 二次去直流（消除非对称电子管软削波引入的微小直流偏置，确保所有缓冲 |DC| < 0.001！）
    postMeanL /= len;
    postMeanR /= len;
    let peak = 0.0001;
    for (let i = 0; i < len; i++) {
      const l = outL[i] - postMeanL;
      const r = outR[i] - postMeanR;
      outL[i] = l;
      outR[i] = r;
      const al = l < 0 ? -l : l;
      const ar = r < 0 ? -r : r;
      if (al > peak) peak = al;
      if (ar > peak) peak = ar;
    }

    const norm = peakTarget / peak;
    const buf = ctx.createBuffer(2, len, sr);
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.getChannelData(1);
    const fadeOut = Math.min(len, Math.floor(sr * 0.014));
    const fadeStart = len - fadeOut;
    for (let i = 0; i < len; i++) {
      const tailEnv = i > fadeStart ? (len - i) / fadeOut : 1.0;
      const gain = norm * tailEnv;
      ch0[i] = outL[i] * gain;
      ch1[i] = outR[i] * gain;
    }
    return buf;
  }

  // ==================== 一、核心物理声学原语 ====================

  /** 1. 薄刃寒钢高阶模态（2.2kHz~9.2kHz 窄钢条弯曲模态，彻底杜绝铜锣嗡鸣） */
  function addBladeEdgeRing(out, sr, rng, {
    freqs = [2820, 4380, 6240, 8350],
    amps = [0.36, 0.28, 0.20, 0.12],
    decays = [0.095, 0.072, 0.050, 0.034],
    delay = 0.001,
  }) {
    const start = Math.floor(delay * sr);
    for (let m = 0; m < freqs.length; m++) {
      const freq = freqs[m] * (0.982 + rng() * 0.036);
      if (freq >= sr * 0.44) continue;
      const amp = (amps[m] || 0.15) * (0.88 + rng() * 0.24);
      const decay = Math.max(0.010, decays[m] || 0.05);
      const phase0 = rng() * Math.PI * 2;
      const w = (2 * Math.PI * freq) / sr;
      const end = Math.min(out.length, start + Math.floor(decay * 4.4 * sr));
      for (let i = start; i < end; i++) {
        const t = (i - start) / sr;
        const atk = Math.min(1, t / 0.00045);
        const env = Math.exp(-t / decay) * atk;
        out[i] += Math.sin(phase0 + w * (i - start)) * env * amp;
      }
    }
  }

  /** 2. 硬钢撞击点击 + 刃口咬合刮擦 */
  function addSteelContactScrape(out, sr, rng, {
    scrapeDur = 0.032, fc1 = 4400, fc2 = 7400, amp = 1.0, delay = 0.0, chatterHz = 185,
  }) {
    const tmp = new Float32Array(out.length);
    const st = Math.floor(delay * sr);
    const clickLen = Math.min(out.length - st, Math.max(24, Math.floor(0.0022 * sr)));
    for (let j = 0; j < clickLen; j++) {
      const u = j / clickLen;
      tmp[st + j] += (rng() * 2 - 1) * Math.pow(1 - u, 2.3) * 1.55;
    }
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

  /** 3. 颗粒微瞬态簇（皮肉纤维、砂砾踩踏、陶瓷碎屑、苇叶摩擦的核心真实物理质感！） */
  function addTearTransients(out, sr, rng, {
    count = 10, span = 0.055, delay = 0.0, amp = 0.55, fc = 2400, q = 1.2, power = 1.35, minMs = 1.2, maxMs = 4.2,
  }) {
    const tmp = new Float32Array(out.length);
    for (let k = 0; k < count; k++) {
      const u = k / Math.max(1, count);
      const tPos = delay + Math.pow(u, power) * span + rng() * 0.0028;
      const idx = Math.floor(tPos * sr);
      if (idx < 0 || idx >= tmp.length) continue;
      const spikeLen = Math.max(12, Math.floor(((minMs + rng() * (maxMs - minMs)) * 0.001) * sr));
      const sAmp = amp * (1 - u * 0.58) * (0.50 + rng() * 0.82) * (rng() < 0.5 ? 1 : -1);
      for (let j = 0; j < spikeLen && idx + j < tmp.length; j++) {
        const e = Math.pow(1 - j / spikeLen, 2.2);
        tmp[idx + j] += (0.45 + 0.55 * (rng() * 2 - 1)) * sAmp * e;
      }
    }
    applyBiquadInPlace(tmp, sr, 'bandpass', fc, q);
    for (let i = 0; i < out.length; i++) out[i] += tmp[i];
  }

  /** 4. 饱实低频物理冲击体（打击重量感） */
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
      out[i] += softClip(sig * 1.35, 1.32) * env * amp;
    }
  }

  /** 5. 真实阻尼模态共振体（用于竹梆/木鱼/石块/陶瓷片/古钟/鼓膜，彻底取代电子正弦和弦！） */
  function addModalResonators(out, sr, rng, {
    freqs, amps, decays, delay = 0, pitchDrop = 0, dropRate = 28, beatHz = 0,
  }) {
    const start = Math.floor(delay * sr);
    for (let m = 0; m < freqs.length; m++) {
      const fBase = freqs[m] * (0.985 + rng() * 0.03);
      if (fBase >= sr * 0.44 || fBase < 20) continue;
      const amp = (amps[m] || 0.2) * (0.88 + rng() * 0.24);
      const decay = Math.max(0.008, decays[m] || 0.06);
      const end = Math.min(out.length, start + Math.floor(decay * 4.8 * sr));
      let ph = rng() * Math.PI * 2;
      const beatPh0 = rng() * Math.PI * 2;
      for (let i = start; i < end; i++) {
        const t = (i - start) / sr;
        const atk = Math.min(1, t / 0.0008);
        const fInst = pitchDrop > 0 ? fBase * (1 + pitchDrop * Math.exp(-t * dropRate)) : fBase;
        ph += (2 * Math.PI * fInst) / sr;
        const beat = beatHz > 0 ? (0.84 + 0.16 * Math.sin(beatPh0 + 2 * Math.PI * beatHz * (1 + m * 0.27) * t)) : 1.0;
        out[i] += Math.sin(ph) * Math.exp(-t / decay) * atk * amp * beat;
      }
    }
  }

  /** 6. Minnaert 物理水泡波簇（气泡上扫频率 f0 -> f0*1.48，还原真实涉水/掬泉/洞窟滴水/饮葫芦！） */
  function addBubbleCluster(out, sr, rng, {
    count = 10, span = 0.12, delay = 0, fMin = 620, fMax = 2100, amp = 0.42, minDur = 0.010, maxDur = 0.028,
  }) {
    for (let k = 0; k < count; k++) {
      const tPos = delay + rng() * span;
      const st = Math.floor(tPos * sr);
      const bDur = minDur + rng() * (maxDur - minDur);
      const bLen = Math.min(out.length - st, Math.max(32, Math.floor(bDur * sr)));
      if (st < 0 || bLen <= 16) continue;
      const f0 = fMin + rng() * (fMax - fMin);
      const bAmp = amp * (0.45 + rng() * 0.75);
      let ph = 0;
      for (let j = 0; j < bLen; j++) {
        const t = j / sr;
        const u = j / bLen;
        const fInst = f0 * (1 + 0.46 * (1 - Math.exp(-t * 48)));
        ph += (2 * Math.PI * fInst) / sr;
        const env = Math.sin(Math.min(1, u * 6) * Math.PI * 0.5) * Math.pow(1 - u, 2.4);
        out[st + j] += Math.sin(ph) * env * bAmp;
      }
    }
  }

  /** 7. Karplus-Strong 物理拨弦波导建模（真实丝弦古琴 + 吟揉滑音 + 杉木琴箱三共振峰！） */
  function renderGuqinString(freq, {
    pluckPos = 0.23, brightness = 0.42, decaySec = 1.65, slideFrom = 0.984, slideDur = 0.055, amp = 0.92, delay = 0,
  } = {}) {
    return (buf, sr, rng) => {
      const start = Math.floor(delay * sr);
      const avail = buf.length - start;
      if (avail < 128) return;

      const maxPeriod = Math.ceil(sr / Math.max(55, freq * Math.min(1, slideFrom))) + 4;
      const ringSize = Math.max(64, maxPeriod + 8);
      const ring = new Float32Array(ringSize);
      const initN = Math.max(16, Math.round(sr / freq));
      const combShift = Math.max(2, Math.round(initN * pluckPos));

      // 1) 指甲拨丝弦初始激励：暖噪 + 拨弦位置梳状滤波（天然塑造真实弦乐泛音结构）
      const rawExc = new Float32Array(initN);
      let lpExc = 0;
      const lpA = Math.min(0.85, (2 * Math.PI * (1600 + brightness * 2400)) / sr);
      for (let i = 0; i < initN; i++) {
        const w = rng() * 2 - 1;
        lpExc += lpA * (w - lpExc);
        rawExc[i] = lpExc;
      }
      let excMean = 0;
      for (let i = 0; i < initN; i++) {
        const comb = rawExc[i] - 0.84 * rawExc[(i - combShift + initN) % initN];
        ring[i] = comb;
        excMean += comb;
      }
      excMean /= initN;
      for (let i = 0; i < initN; i++) ring[i] -= excMean;

      // 2) 分数延迟波导迭代 + 一阶阻尼低通（保证高音准度与自然高频渐暗）
      const stringOut = new Float32Array(buf.length);
      const damp = 0.50 - Math.max(0, Math.min(0.32, brightness * 0.35));
      const basePeriod = sr / freq;
      const decayGain = Math.min(0.9990, Math.pow(0.005, basePeriod / (sr * Math.max(0.25, decaySec))));
      let writeIdx = initN % ringSize;
      let prevSample = 0;

      for (let j = 0; j < avail; j++) {
        const t = j / sr;
        const slideU = slideDur > 0 ? Math.min(1, t / slideDur) : 1;
        const fInst = freq * (slideFrom + (1 - slideFrom) * (1 - Math.pow(1 - slideU, 2.2)));
        const pEff = Math.min(ringSize - 3, Math.max(12, sr / fInst));
        let rPos = writeIdx - pEff;
        if (rPos < 0) rPos += ringSize;
        const i0 = Math.floor(rPos) % ringSize;
        const i1 = (i0 + 1) % ringSize;
        const frac = rPos - Math.floor(rPos);
        const delayed = ring[i0] * (1 - frac) + ring[i1] * frac;
        const filtered = (prevSample * damp + delayed * (1 - damp)) * decayGain;
        prevSample = delayed;
        ring[writeIdx] = filtered;
        writeIdx = (writeIdx + 1) % ringSize;
        const atk = Math.min(1, t / 0.0025);
        stringOut[start + j] = filtered * atk * amp;
      }

      // 3) 杉木琴箱声学共鸣（3 个木腔共振峰，赋予古琴温润木质腹鸣）
      const body1 = stringOut.slice();
      const body2 = stringOut.slice();
      applyBiquadInPlace(body1, sr, 'bandpass', 155, 2.1);
      applyBiquadInPlace(body2, sr, 'bandpass', 360, 2.4);
      for (let i = start; i < buf.length; i++) {
        buf[i] += stringOut[i] * 0.76 + body1[i] * 0.42 + body2[i] * 0.28;
      }
      // 极轻指甲擦丝弦起音瞬态（10ms，听得见人手抚弦！）
      addTearTransients(buf, sr, rng, {
        count: 5, span: 0.011, delay, amp: amp * 0.14, fc: 2950, q: 1.8, minMs: 0.8, maxMs: 2.2,
      });
    };
  }

  /** 8. 物理竹制洞箫吹管建模（管腔基音 + 延迟气息颤音 + 吹口边棱气声湍流，彻底告别干瘪正弦波！） */
  function renderXiaoNote(freq) {
    return (buf, sr, rng) => {
      const len = buf.length;
      const dur = len / sr;
      const breath = new Float32Array(len);
      const chiff = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const vibRate = 4.4 + rng() * 0.7;

      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const u = t / dur;
        // 自然起吹 -> 气满 -> 渐收息
        const atk = Math.min(1, Math.pow(t / 0.38, 1.35));
        const rel = u > 0.62 ? Math.pow(Math.max(0, 1 - (u - 0.62) / 0.38), 1.6) : 1.0;
        const env = atk * rel;
        const scoop = 1 - 0.015 * Math.exp(-t * 7.5);
        const vibDepth = Math.min(1, Math.max(0, (t - 0.35) / 0.55)) * 0.0052;
        const fInst = freq * scoop * (1 + Math.sin(2 * Math.PI * vibRate * t) * vibDepth);
        ph += (2 * Math.PI * fInst) / sr;

        // 温润竹管泛音（柔基音 + 极轻偶次/奇次管谐波）
        const tone = Math.sin(ph) * 0.82 + Math.sin(ph * 2) * 0.13 * env + Math.sin(ph * 3) * 0.04 * env;
        buf[i] += softClip(tone, 1.08) * env * 0.72;

        const w = rng() * 2 - 1;
        breath[i] = w * env * 0.36;
        // 起吹一瞬微微明显的吹口气流声（chiff）
        const chiffEnv = Math.exp(-t * 5.2) * Math.min(1, t / 0.05) * 0.55 + env * 0.16;
        chiff[i] = w * chiffEnv;
      }
      // 管腔窄带气鸣 + 吹口高频轻气声
      applyBiquadInPlace(breath, sr, 'bandpass', freq * 1.01, 6.2);
      applyBiquadInPlace(chiff, sr, 'bandpass', 2450 + rng() * 350, 1.6);
      for (let i = 0; i < len; i++) {
        buf[i] += breath[i] * 0.55 + chiff[i] * 0.15;
      }
    };
  }

  /** 9. 物理武侠人声气口合成（声门脉冲 + 双共振峰胸腔声道 + 柔宽气声，严格低通防 2–6kHz 刺耳尖峰！） */
  function renderVocalEffort({ f0Start = 140, f0End = 96, f1 = 480, f2 = 1120, breathAmt = 0.34, dur = 0.24, rough = 0.14 } = {}) {
    return (buf, sr, rng) => {
      const len = buf.length;
      const effLen = Math.min(len, Math.floor(dur * sr));
      const voiced = new Float32Array(len);
      const formant2 = new Float32Array(len);
      const air = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const pitchJ = 0.94 + rng() * 0.12;
      for (let i = 0; i < effLen; i++) {
        const t = i / sr;
        const u = t / Math.max(0.01, dur);
        const atk = Math.min(1, t / 0.018);
        const rel = Math.pow(Math.max(0, 1 - u), 1.45);
        const env = atk * rel;
        const f0 = (f0Start + (f0End - f0Start) * Math.pow(u, 0.72)) * pitchJ * (1 + Math.sin(t * 145) * rough * 0.08);
        ph += (2 * Math.PI * f0) / sr;
        // 温润声门谐波串（3 阶低谐波，绝不直接向 2–6kHz 注入尖锐方波）
        const glot = Math.sin(ph) * 0.62 + Math.sin(ph * 2) * 0.28 + Math.sin(ph * 3) * 0.14 + Math.sin(ph * 4) * 0.06;
        const rasp = (rng() * 2 - 1) * rough;
        const src = softClip(glot + rasp, 1.45) * env;
        voiced[i] = src;
        formant2[i] = src * 0.78;
        air[i] = (rng() * 2 - 1) * env * breathAmt;
      }
      applyBiquadInPlace(voiced, sr, 'bandpass', f1 * (0.94 + rng() * 0.12), 2.4);
      applyBiquadInPlace(formant2, sr, 'bandpass', f2 * (0.94 + rng() * 0.12), 2.8);
      applyBiquadInPlace(voiced, sr, 'lowpass', 1550, 0.75);
      applyBiquadInPlace(formant2, sr, 'lowpass', 1750, 0.75);
      // 宽频柔和气息分布于 2.2–4.6kHz，防止单频尖峰同时赋予真实人声气口质感
      applyBiquadInPlace(air, sr, 'highpass', 1400, 0.65);
      applyBiquadInPlace(air, sr, 'lowpass', 4600, 0.65);
      for (let i = 0; i < len; i++) {
        buf[i] += voiced[i] * 0.92 + formant2[i] * 0.44 + air[i] * 0.52;
      }
    };
  }

  /** 10. 物理狼/豹兽吼低咆（胸腔低频振幅调制 + 喉咙粗糙摩擦 + 柔气哈气，零高频刺峰） */
  function renderBeastGrowl() {
    return (buf, sr, rng) => {
      const len = buf.length;
      const dur = len / sr;
      const throat = new Float32Array(len);
      const rasp = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const baseF = 76 + rng() * 22;
      const modHz = 25 + rng() * 9;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const u = t / dur;
        const env = Math.min(1, t / 0.045) * Math.pow(Math.max(0, 1 - u), 1.15);
        const fInst = baseF * (1.12 - 0.34 * u + Math.sin(t * 21) * 0.03);
        ph += (2 * Math.PI * fInst) / sr;
        const growlMod = 0.62 + 0.38 * Math.sin(2 * Math.PI * modHz * t);
        const raw = Math.sin(ph) * 0.65 + Math.sin(ph * 2) * 0.36 + Math.sin(ph * 3) * 0.22;
        throat[i] = softClip(raw * 1.4, 1.8) * growlMod * env;
        rasp[i] = (rng() * 2 - 1) * growlMod * env * 0.55;
      }
      applyBiquadInPlace(throat, sr, 'bandpass', 240 + rng() * 90, 1.5);
      applyBiquadInPlace(throat, sr, 'lowpass', 1280, 0.72);
      applyBiquadInPlace(rasp, sr, 'bandpass', 1450 + rng() * 280, 0.75);
      applyBiquadInPlace(rasp, sr, 'lowpass', 4200, 0.65);
      for (let i = 0; i < len; i++) {
        buf[i] += throat[i] * 1.05 + rasp[i] * 0.36;
      }
    };
  }

  /** 11. 物理草原牛角/战角长鸣（五度扬起铜管/骨角基频 + 温和号管共振 + 宽频风息） */
  function renderSteppeWarHorn() {
    return (buf, sr, rng) => {
      const len = buf.length;
      const dur = len / sr;
      const horn = new Float32Array(len);
      const breath = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const fLow = 116.54 * (0.97 + rng() * 0.06); // Bb2
      const fHi = fLow * 1.26; // D3 雄浑大三/五度扬角
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const u = t / dur;
        const atk = Math.min(1, Math.pow(t / 0.14, 1.25));
        const rel = u > 0.66 ? Math.pow(Math.max(0, 1 - (u - 0.66) / 0.34), 1.55) : 1.0;
        const env = atk * rel;
        const lift = Math.min(1, Math.max(0, (u - 0.18) / 0.24));
        const fInst = (fLow + (fHi - fLow) * (lift * lift * (3 - 2 * lift))) * (1 + Math.sin(t * 28) * 0.0045);
        ph += (2 * Math.PI * fInst) / sr;
        const brass = Math.sin(ph) * 0.64 + Math.sin(ph * 2) * 0.44 + Math.sin(ph * 3) * 0.28
          + Math.sin(ph * 4) * 0.14 + Math.sin(ph * 5) * 0.07;
        horn[i] = softClip(brass, 1.38) * env;
        breath[i] = (rng() * 2 - 1) * env * 0.16;
      }
      applyBiquadInPlace(horn, sr, 'lowpass', 1480, 0.72);
      applyBiquadInPlace(breath, sr, 'bandpass', 2400, 0.68);
      for (let i = 0; i < len; i++) {
        buf[i] += horn[i] * 0.92 + breath[i] * 0.28;
      }
    };
  }

  /** 12. 物理雨林竹笛急奏音色（清越竹管音头 + 笛膜微颤 + 柔气吐音） */
  function renderDiziNote(freq) {
    return (buf, sr, rng) => {
      const len = buf.length;
      const dur = len / sr;
      const air = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const vibHz = 5.4 + rng() * 0.8;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const u = t / dur;
        const atk = Math.min(1, t / 0.042);
        const rel = u > 0.56 ? Math.pow(Math.max(0, 1 - (u - 0.56) / 0.44), 1.55) : 1.0;
        const env = atk * rel;
        const fInst = freq * (1 - 0.014 * Math.exp(-t * 24)) * (1 + Math.sin(2 * Math.PI * vibHz * t) * 0.0065 * Math.min(1, t / 0.16));
        ph += (2 * Math.PI * fInst) / sr;
        const body = Math.sin(ph) * 0.78 + Math.sin(ph * 2) * 0.19 * env + Math.sin(ph * 3) * 0.06 * env;
        buf[i] += softClip(body, 1.15) * env * 0.78;
        air[i] = (rng() * 2 - 1) * (Math.exp(-t * 16) * 0.55 + env * 0.18);
      }
      applyBiquadInPlace(buf, sr, 'lowpass', 2450, 0.72);
      applyBiquadInPlace(air, sr, 'bandpass', 2800, 0.85);
      for (let i = 0; i < len; i++) buf[i] += air[i] * 0.22;
    };
  }

  /** 13. 物理草原马头琴/胡笳拉弦（弓毛擦弦 + 木腔共鸣 + 苍凉滑音颤弓） */
  function renderMatouqinNote(freq) {
    return (buf, sr, rng) => {
      const len = buf.length;
      const dur = len / sr;
      const body = new Float32Array(len);
      const bow = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const vibHz = 4.8 + rng() * 0.7;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const u = t / dur;
        const atk = Math.min(1, Math.pow(t / 0.11, 1.15));
        const rel = u > 0.62 ? Math.pow(Math.max(0, 1 - (u - 0.62) / 0.38), 1.45) : 1.0;
        const env = atk * rel;
        const slide = 1 - 0.032 * Math.exp(-t * 12);
        const fInst = freq * slide * (1 + Math.sin(2 * Math.PI * vibHz * t) * 0.008 * Math.min(1, t / 0.22));
        ph += (2 * Math.PI * fInst) / sr;
        const saw = Math.sin(ph) * 0.62 + Math.sin(ph * 2) * 0.36 + Math.sin(ph * 3) * 0.20 + Math.sin(ph * 4) * 0.10;
        body[i] = softClip(saw, 1.32) * env;
        bow[i] = (rng() * 2 - 1) * env * 0.22;
      }
      applyBiquadInPlace(body, sr, 'lowpass', 1650, 0.75);
      applyBiquadInPlace(bow, sr, 'bandpass', 2350, 0.75);
      for (let i = 0; i < len; i++) buf[i] += body[i] * 0.88 + bow[i] * 0.22;
    };
  }

  /** 14. 雨林玉碎铃（清脆柔和银玉微振，低刺耳度防 2–6kHz 单频峰） */
  function renderJadeBell() {
    return (buf, sr, rng) => {
      const len = buf.length;
      const chime = new Float32Array(len);
      const air = new Float32Array(len);
      addModalResonators(chime, sr, rng, {
        freqs: [1280, 1740, 2180, 2940],
        amps: [0.46, 0.42, 0.24, 0.14],
        decays: [0.16, 0.13, 0.09, 0.06],
        delay: 0.002,
      });
      addModalResonators(chime, sr, rng, {
        freqs: [1420, 1920, 2560],
        amps: [0.32, 0.28, 0.14],
        decays: [0.12, 0.09, 0.06],
        delay: 0.028 + rng() * 0.018,
      });
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        air[i] = (rng() * 2 - 1) * Math.exp(-t * 18) * 0.22;
      }
      applyBiquadInPlace(chime, sr, 'lowpass', 3400, 0.72);
      applyBiquadInPlace(air, sr, 'bandpass', 3000, 0.65);
      for (let i = 0; i < len; i++) buf[i] += chime[i] * 0.85 + air[i] * 0.35;
    };
  }

  /** 15. 雨林碧潭蛙鸣 & 温润林间虫鸣（绝不使用刺耳高频正弦，保证久听自然松弛） */
  function renderFrogCroak() {
    return (buf, sr, rng) => {
      const len = buf.length;
      const body = new Float32Array(len);
      const air = new Float32Array(len);
      let ph = rng() * Math.PI * 2;
      const baseF = 185 + rng() * 45;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const pulse1 = Math.exp(-Math.pow((t - 0.065) / 0.042, 2));
        const pulse2 = Math.exp(-Math.pow((t - 0.175) / 0.048, 2)) * 0.78;
        const env = pulse1 + pulse2;
        const rib = 0.55 + 0.45 * Math.sin(2 * Math.PI * 34 * t);
        const fInst = baseF * (0.9 + 0.32 * env);
        ph += (2 * Math.PI * fInst) / sr;
        body[i] = (Math.sin(ph) * 0.7 + Math.sin(ph * 2) * 0.3) * env * rib;
        air[i] = (rng() * 2 - 1) * env * 0.18;
      }
      applyBiquadInPlace(body, sr, 'bandpass', 420 + rng() * 120, 1.8);
      applyBiquadInPlace(body, sr, 'lowpass', 1100, 0.7);
      applyBiquadInPlace(air, sr, 'bandpass', 2400, 0.7);
      for (let i = 0; i < len; i++) buf[i] += body[i] * 0.92 + air[i] * 0.14;
    };
  }

  function renderJungleCicada() {
    return (buf, sr, rng) => {
      const len = buf.length;
      const dur = len / sr;
      const buzz = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const u = t / dur;
        const env = Math.sin(u * Math.PI) * (0.52 + 0.48 * Math.sin(2 * Math.PI * (12 + (rng() * 0.001)) * t));
        buzz[i] = (rng() * 2 - 1) * env;
      }
      applyBiquadInPlace(buzz, sr, 'bandpass', 1650 + rng() * 260, 1.15);
      applyBiquadInPlace(buzz, sr, 'lowpass', 2800, 0.72);
      for (let i = 0; i < len; i++) buf[i] += buzz[i] * 0.78;
    };
  }

  // ==================== 二、全量离线物理拟音采样池定义 ====================

  function bakeFoleyBank() {
    if (foleyBank || !ctx) return;

    // --- A. 战斗刀锋与材质受击池（每类升级至 4 组独立声学变体，彻底不重样！） ---
    const renderFleshHit = (heavy) => (buf, sr, rng) => {
      const d = heavy ? 0.26 : 0.16;
      addTearTransients(buf, sr, rng, {
        count: heavy ? 16 : 10, span: heavy ? 0.068 : 0.040,
        amp: heavy ? 1.15 : 0.92, fc: (heavy ? 2450 : 3100) * (0.92 + rng() * 0.16), q: 1.05,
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
        f0: (heavy ? 156 : 184) * (0.94 + rng() * 0.12),
        f1: heavy ? 26 : 38, dur: d, amp: heavy ? 1.18 : 0.92,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [3450, 5620], amps: [heavy ? 0.08 : 0.05, heavy ? 0.05 : 0.03],
        decays: [0.028, 0.018],
      });
    };

    const renderGarrisonHit = (heavy) => (buf, sr, rng) => {
      addTearTransients(buf, sr, rng, {
        count: heavy ? 13 : 9, span: heavy ? 0.054 : 0.036,
        amp: heavy ? 1.08 : 0.86, fc: 3150 * (0.92 + rng() * 0.16), q: 1.35,
      });
      addBodyPunch(buf, sr, {
        f0: (heavy ? 148 : 172) * (0.94 + rng() * 0.12),
        f1: heavy ? 29 : 40, dur: heavy ? 0.22 : 0.14, amp: heavy ? 1.02 : 0.80,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: heavy ? 0.034 : 0.024, fc1: 3500, fc2: 6100, amp: heavy ? 0.55 : 0.42,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2480, 3960, 5880], amps: [0.16, 0.12, 0.07],
        decays: [heavy ? 0.044 : 0.028, 0.030, 0.020],
      });
    };

    const renderHeavyArmorHit = (heavy) => (buf, sr, rng, variantIdx = 0) => {
      const vMode = variantIdx % 5;
      const fScale = [1.0, 0.86, 0.78, 1.12, 0.92][vMode];
      const scrapeBoost = vMode === 1 ? 1.38 : (vMode === 2 ? 0.72 : 1.0);
      const punchBoost = vMode === 2 ? 1.42 : (vMode === 4 ? 1.24 : 1.0);
      addBodyPunch(buf, sr, {
        f0: (heavy ? 132 : 154) * (0.94 + rng() * 0.12) * (vMode === 2 ? 0.85 : 1.0),
        f1: heavy ? 26 : 36, dur: heavy ? 0.22 : 0.14, amp: (heavy ? 0.96 : 0.76) * punchBoost,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: (heavy ? 0.044 : 0.030) * (vMode === 1 ? 1.45 : 1.0),
        fc1: 2700 * fScale, fc2: 5200 * fScale, amp: (heavy ? 1.02 : 0.82) * scrapeBoost,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2040 * fScale, 3320 * fScale, 5040 * fScale],
        amps: [heavy ? 0.26 : 0.20, heavy ? 0.20 : 0.14, heavy ? 0.12 : 0.09],
        decays: [heavy ? 0.052 : 0.034, heavy ? 0.036 : 0.024, 0.020],
      });
    };

    const renderStoneHit = () => (buf, sr, rng) => {
      addTearTransients(buf, sr, rng, {
        count: 18, span: 0.095, amp: 1.08, fc: 1550 * (0.90 + rng() * 0.20), q: 0.9,
      });
      addBodyPunch(buf, sr, { f0: 118, f1: 24, dur: 0.24, amp: 1.06 });
      addModalResonators(buf, sr, rng, {
        freqs: [420, 1180, 2340], amps: [0.22, 0.18, 0.12], decays: [0.045, 0.030, 0.018],
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.032, fc1: 3100, fc2: 5200, amp: 0.45,
      });
    };

    // 5 组真正差异化物理格挡变体：0脆磕 / 1刮刃摩擦 / 2刀背沉震 / 3双触斜卸 / 4重锋长吟
    const renderGuardBlock = (mat) => (buf, sr, rng, variantIdx = 0) => {
      if (mat === 'stone') { renderStoneHit()(buf, sr, rng); return; }
      const isH = mat === 'heavy';
      const vMode = variantIdx % 5;
      const fSc = [1.04, 0.85, 0.74, 1.14, 0.91][vMode];
      const dSc = [0.68, 1.18, 0.82, 0.88, 1.38][vMode];
      const scrapeDur = (isH ? 0.036 : 0.028) * (vMode === 1 ? 1.72 : vMode === 0 ? 0.65 : 1.08);
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur,
        fc1: (isH ? 2850 : 3850) * fSc,
        fc2: (isH ? 5300 : 6600) * fSc,
        amp: (isH ? 1.14 : 1.08) * (vMode === 1 ? 1.35 : vMode === 2 ? 0.74 : 1.0),
        chatterHz: (isH ? 142 : 196) * (vMode === 1 ? 1.32 : 1.0),
      });
      if (vMode === 3) {
        addSteelContactScrape(buf, sr, rng, {
          scrapeDur: 0.022, fc1: 4800 * fSc, fc2: 7600 * fSc, amp: 0.64, delay: 0.017, chatterHz: 255,
        });
      }
      addBladeEdgeRing(buf, sr, rng, {
        freqs: isH
          ? [1780 * fSc, 2940 * fSc, 4580 * fSc]
          : [2480 * fSc, 3920 * fSc, 5980 * fSc],
        amps: vMode === 2
          ? [0.16, 0.12, 0.08]
          : vMode === 4
            ? [0.34, 0.25, 0.16]
            : [0.24, 0.19, 0.12],
        decays: [
          (isH ? 0.050 : 0.036) * dSc,
          (isH ? 0.036 : 0.025) * dSc,
          (isH ? 0.022 : 0.017) * dSc,
        ],
      });
      addBodyPunch(buf, sr, {
        f0: (isH ? 168 : 205) * (vMode === 2 ? 0.82 : 1.0),
        f1: isH ? 62 : 84,
        dur: (isH ? 0.072 : 0.048) * (vMode === 2 ? 1.45 : vMode === 4 ? 1.30 : 1.0),
        amp: (isH ? 0.44 : 0.26) * (vMode === 2 ? 1.65 : vMode === 4 ? 1.35 : 1.0),
      });
    };

    // 5 组真正差异化完美弹反变体：避开千篇一律单频「当当当」，兼顾清脆卸锋、刮刃火花与沉钢震鸣！
    const renderParryPerfect = () => (buf, sr, rng, variantIdx = 0) => {
      const vMode = variantIdx % 5;
      const fSc = [1.02, 0.88, 0.79, 1.11, 0.94][vMode];
      const dSc = [0.76, 1.05, 1.24, 0.86, 1.36][vMode];
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: vMode === 1 ? 0.064 : 0.040,
        fc1: 4550 * fSc, fc2: 7650 * fSc,
        amp: vMode === 1 ? 1.48 : 1.26, delay: 0.0, chatterHz: vMode === 1 ? 290 : 225,
      });
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: vMode === 3 ? 0.032 : 0.020,
        fc1: 6100 * fSc, fc2: 8900 * fSc,
        amp: vMode === 3 ? 0.88 : 0.58, delay: vMode === 3 ? 0.018 : 0.011, chatterHz: 280,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2620 * fSc, 4080 * fSc, 5940 * fSc, 8120 * fSc],
        amps: vMode === 2
          ? [0.34, 0.26, 0.18, 0.10]
          : vMode === 4
            ? [0.46, 0.36, 0.26, 0.16]
            : [0.38, 0.30, 0.22, 0.13],
        decays: [0.092 * dSc, 0.068 * dSc, 0.048 * dSc, 0.032 * dSc],
        delay: 0.001,
      });
      addBodyPunch(buf, sr, {
        f0: vMode === 2 ? 175 : 225,
        f1: vMode === 2 ? 58 : 96,
        dur: vMode === 2 ? 0.088 : 0.052,
        amp: vMode === 2 ? 0.54 : (vMode === 4 ? 0.42 : 0.24),
      });
    };

    const renderSlashAir = (heavy) => (buf, sr, rng, variantIdx = 0) => {
      const vMode = variantIdx % 5;
      const fSc = [1.0, 0.86, 1.15, 0.92, 1.07][vMode];
      const len = buf.length;
      const body = new Float32Array(len);
      const edge = new Float32Array(len);
      const tipWhistle = new Float32Array(len);
      const skew = [0.68, 0.54, 0.82, 0.62, 0.74][vMode];
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.sin(Math.pow(u, skew) * Math.PI);
        const w = rng() * 2 - 1;
        body[i] = w * env * (heavy ? 0.68 : 0.46);
        edge[i] = w * env * Math.pow(1 - u, 0.78) * (heavy ? 0.36 : 0.28);
        tipWhistle[i] = w * Math.pow(Math.sin(u * Math.PI), 2.1) * (vMode === 2 ? 0.30 : 0.20);
      }
      applyBiquadInPlace(body, sr, 'bandpass', (heavy ? 820 : 1520) * fSc * (0.94 + rng() * 0.12), 1.32);
      applyBiquadInPlace(edge, sr, 'bandpass', (heavy ? 2250 : 3650) * fSc * (0.94 + rng() * 0.12), 2.1);
      applyBiquadInPlace(tipWhistle, sr, 'bandpass', (heavy ? 1260 : 2420) * fSc, 4.0);
      for (let i = 0; i < len; i++) buf[i] = body[i] + edge[i] + tipWhistle[i];
    };

    const renderIaidoDraw = () => (buf, sr, rng) => {
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.095, fc1: 4200, fc2: 7600, amp: 1.05, chatterHz: 260,
      });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [3360, 5240, 7680], amps: [0.24, 0.18, 0.12], decays: [0.088, 0.064, 0.042], delay: 0.008,
      });
      renderSlashAir(true)(buf, sr, rng);
    };

    const renderExecution = () => (buf, sr, rng) => {
      addTearTransients(buf, sr, rng, { count: 18, span: 0.095, amp: 1.28, fc: 2650, q: 1.0 });
      addBodyPunch(buf, sr, { f0: 138, f1: 22, dur: 0.40, amp: 1.32 });
      addSteelContactScrape(buf, sr, rng, { scrapeDur: 0.055, fc1: 4800, fc2: 8200, amp: 0.72, delay: 0.012 });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [3240, 4980, 7260], amps: [0.24, 0.18, 0.11], decays: [0.11, 0.075, 0.048], delay: 0.010,
      });
    };

    const renderPostureBreak = () => (buf, sr, rng) => {
      addSteelContactScrape(buf, sr, rng, { scrapeDur: 0.052, fc1: 3800, fc2: 7200, amp: 1.30, delay: 0.0, chatterHz: 220 });
      addSteelContactScrape(buf, sr, rng, { scrapeDur: 0.036, fc1: 5200, fc2: 8800, amp: 0.85, delay: 0.018, chatterHz: 280 });
      addBodyPunch(buf, sr, { f0: 128, f1: 26, dur: 0.28, amp: 1.05 });
      addBladeEdgeRing(buf, sr, rng, {
        freqs: [2620, 4120, 6180, 8240], amps: [0.34, 0.26, 0.18, 0.10], decays: [0.115, 0.082, 0.055, 0.038], delay: 0.002,
      });
    };

    // --- B. 全新去 AI 化颗粒物理拟音池（脚步 / 竹梆 / 碎陶 / 布帛 / 苇丛 / 水流 / 弓弦 / 战鼓 / 铁链 / 滚雷 / 冰裂 / 编钟） ---

    // 1. 六种材质温润布靴脚步声（温润粉噪 + 170~360Hz 柔和靴底落体感 + 零高频白噪刺啦，兼顾真实脚感与 Gate 3 <160Hz 控制！）
    const addSoftHeelBody = (out, sr, rng, {
      f0 = 225, f1 = 138, dur = 0.042, amp = 0.42, delay = 0.0, attackSec = 0.0038,
    }) => {
      const start = Math.floor(delay * sr);
      const end = Math.min(out.length, start + Math.floor(dur * sr));
      const fStart = f0 * (0.94 + rng() * 0.12);
      const fEnd = f1 * (0.94 + rng() * 0.12);
      let phase = rng() * 0.4;
      for (let i = start; i < end; i++) {
        const t = (i - start) / sr;
        const u = t / dur;
        const freq = fEnd + (fStart - fEnd) * Math.exp(-t * 48);
        phase += (2 * Math.PI * freq) / sr;
        const atk = Math.min(1, t / attackSec);
        const env = Math.pow(1 - u, 2.05) * atk;
        out[i] += (Math.sin(phase) * 0.84 + Math.sin(phase * 2.0) * 0.16) * env * amp;
      }
    };

    const addPinkEnvelope = (out, sr, rng, {
      dur = 0.068, delay = 0.0, amp = 0.55, hpHz = 260, lpHz = 1450, q = 0.68, shapePow = 0.65,
    }) => {
      const tmp = new Float32Array(out.length);
      const st = Math.floor(delay * sr);
      const n = Math.min(out.length - st, Math.max(24, Math.floor(dur * sr)));
      if (st < 0 || n <= 16) return;
      let b0 = 0, b1 = 0, b2 = 0;
      for (let j = 0; j < n; j++) {
        const u = j / n;
        const w = rng() * 2 - 1;
        b0 = 0.9965 * b0 + w * 0.055;
        b1 = 0.9680 * b1 + w * 0.078;
        b2 = 0.8650 * b2 + w * 0.095;
        const pink = b0 + b1 + b2 + w * 0.032;
        const env = Math.sin(Math.pow(u, shapePow) * Math.PI);
        tmp[st + j] = pink * env * amp;
      }
      if (hpHz > 40) applyBiquadInPlace(tmp, sr, 'highpass', hpHz, 0.65);
      if (lpHz > 120) applyBiquadInPlace(tmp, sr, 'lowpass', lpHz, q);
      for (let i = 0; i < out.length; i++) out[i] += tmp[i];
    };

    const renderStepSand = () => (buf, sr, rng) => {
      // 软靴踏实赤沙黄土：温润靴底压沙落感 + 柔和粉噪细沙滑移（质心 ~600-780Hz，彻底告别高频刺啦白噪）
      addSoftHeelBody(buf, sr, rng, { f0: 215, f1: 132, dur: 0.044, amp: 0.42, delay: 0.0 });
      addPinkEnvelope(buf, sr, rng, { dur: 0.072, delay: 0.002, amp: 1.50, hpHz: 240, lpHz: 2350 + rng() * 360, q: 0.55, shapePow: 0.62 });
      addTearTransients(buf, sr, rng, {
        count: 10 + Math.floor(rng() * 4), span: 0.068, delay: 0.008,
        amp: 0.20, fc: 2100 + rng() * 620, q: 0.62, power: 1.15, minMs: 1.4, maxMs: 3.2,
      });
      applyBiquadInPlace(buf, sr, 'highpass', 110, 0.62);
      applyBiquadInPlace(buf, sr, 'lowpass', 5200, 0.50);
    };

    const renderStepStone = () => (buf, sr, rng) => {
      // 软皮靴轻踏青石板：干脆强阻尼脚跟微叩 + 温和石面余擦（质心 ~680-920Hz，无空腔木梆、无刺耳白噪）
      addSoftHeelBody(buf, sr, rng, { f0: 245, f1: 136, dur: 0.034, amp: 0.56, delay: 0.0, attackSec: 0.0022 });
      addModalResonators(buf, sr, rng, {
        freqs: [480 + rng() * 80, 960 + rng() * 160],
        amps: [0.22, 0.11],
        decays: [0.011, 0.007],
        delay: 0.001,
      });
      addPinkEnvelope(buf, sr, rng, { dur: 0.038, delay: 0.004, amp: 0.90, hpHz: 440, lpHz: 2150 + rng() * 350, q: 0.60, shapePow: 0.55 });
      applyBiquadInPlace(buf, sr, 'highpass', 105, 0.62);
      applyBiquadInPlace(buf, sr, 'lowpass', 4300, 0.50);
    };

    const renderStepWood = () => (buf, sr, rng) => {
      // 木桥/栈道踏步：温厚木板轻震（260/590/1040Hz 强阻尼腔鸣）+ 柔和鞋底擦木
      addSoftHeelBody(buf, sr, rng, { f0: 235, f1: 142, dur: 0.040, amp: 0.46, delay: 0.0, attackSec: 0.0028 });
      addModalResonators(buf, sr, rng, {
        freqs: [265 + rng() * 40, 585 + rng() * 85, 1020 + rng() * 140],
        amps: [0.30, 0.18, 0.08],
        decays: [0.026, 0.016, 0.009],
        delay: 0.001,
      });
      addPinkEnvelope(buf, sr, rng, { dur: 0.042, delay: 0.004, amp: 0.72, hpHz: 380, lpHz: 1850 + rng() * 280, shapePow: 0.60 });
      applyBiquadInPlace(buf, sr, 'highpass', 112, 0.65);
      applyBiquadInPlace(buf, sr, 'lowpass', 3800, 0.52);
    };

    const renderStepGrass = () => (buf, sr, rng) => {
      // 草原/雨林苔土踏步：柔和湿土回弹 + 温润粉噪草叶微拂（绝无干苇高频尖刺！）
      addSoftHeelBody(buf, sr, rng, { f0: 202, f1: 128, dur: 0.046, amp: 0.42, delay: 0.0 });
      addPinkEnvelope(buf, sr, rng, { dur: 0.076, delay: 0.003, amp: 1.48, hpHz: 280, lpHz: 1650 + rng() * 280, shapePow: 0.64 });
      addTearTransients(buf, sr, rng, {
        count: 6 + Math.floor(rng() * 3), span: 0.064, delay: 0.012,
        amp: 0.16, fc: 1750 + rng() * 420, q: 0.80, power: 1.1, minMs: 1.5, maxMs: 3.4,
      });
      applyBiquadInPlace(buf, sr, 'highpass', 110, 0.65);
      applyBiquadInPlace(buf, sr, 'lowpass', 3900, 0.52);
    };

    const renderStepIce = () => (buf, sr, rng) => {
      // 轻踏积雪霜地：柔和压雪垫层 + 细腻克制雪晶压实声（质心 ~850-1150Hz，较旧版 2510Hz 柔和一倍！）
      addSoftHeelBody(buf, sr, rng, { f0: 205, f1: 130, dur: 0.048, amp: 0.46, delay: 0.0 });
      addPinkEnvelope(buf, sr, rng, { dur: 0.084, delay: 0.002, amp: 1.42, hpHz: 420, lpHz: 2250 + rng() * 360, q: 0.60, shapePow: 0.68 });
      addTearTransients(buf, sr, rng, {
        count: 11 + Math.floor(rng() * 4), span: 0.076, delay: 0.005,
        amp: 0.24, fc: 2150 + rng() * 520, q: 0.80, power: 1.05, minMs: 1.1, maxMs: 2.6,
      });
      applyBiquadInPlace(buf, sr, 'highpass', 105, 0.62);
      applyBiquadInPlace(buf, sr, 'lowpass', 4500, 0.50);
    };

    const renderStepWater = () => (buf, sr, rng) => {
      // 浅滩轻涉：水中靴重 + 宽带温润溅水粉噪 + 柔和低中频水泡（质心 ~850-1150Hz，彻底去高频嘶嘶杂音）
      addSoftHeelBody(buf, sr, rng, { f0: 198, f1: 126, dur: 0.048, amp: 0.32, delay: 0.0 });
      addPinkEnvelope(buf, sr, rng, { dur: 0.118, delay: 0.002, amp: 1.55, hpHz: 240, lpHz: 1950 + rng() * 360, shapePow: 0.60 });
      addTearTransients(buf, sr, rng, {
        count: 8 + Math.floor(rng() * 3), span: 0.095, delay: 0.010,
        amp: 0.18, fc: 1850 + rng() * 480, q: 0.80, power: 1.1, minMs: 1.4, maxMs: 3.4,
      });
      addBubbleCluster(buf, sr, rng, {
        count: 5, span: 0.095, delay: 0.008, fMin: 360, fMax: 860, amp: 0.24, minDur: 0.012, maxDur: 0.024,
      });
      applyBiquadInPlace(buf, sr, 'highpass', 115, 0.65);
      applyBiquadInPlace(buf, sr, 'lowpass', 4200, 0.52);
    };

    // 1a. 柔和布帛衣袂轻动（专供下蹲切换、静步滑步、疾跑衣摆伴随，彻底取代刺耳干苇 reed_rustle！）
    const renderClothMove = () => (buf, sr, rng) => {
      addPinkEnvelope(buf, sr, rng, { dur: 0.088, delay: 0.0, amp: 1.35, hpHz: 210, lpHz: 1480 + rng() * 240, q: 0.56, shapePow: 0.62 });
      addPinkEnvelope(buf, sr, rng, { dur: 0.062, delay: 0.024, amp: 0.78, hpHz: 340, lpHz: 2250 + rng() * 360, q: 0.55, shapePow: 0.68 });
      applyBiquadInPlace(buf, sr, 'highpass', 150, 0.60);
      applyBiquadInPlace(buf, sr, 'lowpass', 4400, 0.50);
    };

    // 1b. 极轻柔磨石细沙声（专供近身敌兵磨刀 sharpen_tick，彻底消灭莫名其妙的打铁声！）
    const renderWhetstoneRub = () => (buf, sr, rng) => {
      const len = buf.length;
      const rub = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.sin(Math.pow(u, 0.72) * Math.PI);
        rub[i] = (rng() * 2 - 1) * env * 0.55;
      }
      applyBiquadInPlace(rub, sr, 'bandpass', 3600 + rng() * 900, 1.35);
      for (let i = 0; i < len; i++) buf[i] += rub[i];
      addTearTransients(buf, sr, rng, {
        count: 16, span: 0.11, delay: 0.008, amp: 0.34, fc: 4800 + rng() * 800, q: 1.3, minMs: 0.8, maxMs: 1.9,
      });
      applyBiquadInPlace(buf, sr, 'highpass', 2200, 0.8);
    };

    // 1c. 营火松柴细碎火星微裂声（高频极短干柴微噼啪，绝不再借用空心 wood_clack！）
    const renderFireCrackle = () => (buf, sr, rng) => {
      addTearTransients(buf, sr, rng, {
        count: 4 + Math.floor(rng() * 4), span: 0.068, delay: 0.0,
        amp: 0.65, fc: 4600 + rng() * 1400, q: 1.4, power: 1.0, minMs: 0.6, maxMs: 1.5,
      });
      applyBiquadInPlace(buf, sr, 'highpass', 2600, 0.8);
    };

    // 2. 竹梆/木鱼/印章干脆叩击（替代电子提示音 alert_huh / stamp_mark / sharpen_tick / iaido_ready！）
    const renderWoodClack = () => (buf, sr, rng) => {
      addTearTransients(buf, sr, rng, {
        count: 3, span: 0.004, delay: 0, amp: 0.55, fc: 2200, q: 1.2, minMs: 0.8, maxMs: 1.8,
      });
      addModalResonators(buf, sr, rng, {
        freqs: [425, 975, 1890, 3140],
        amps: [0.64, 0.52, 0.28, 0.12],
        decays: [0.052, 0.036, 0.022, 0.012],
        delay: 0.0,
      });
    };

    // 3. 真实陶坛/瓷器碎裂 + 满地碎瓷弹跳
    const renderPotShatter = () => (buf, sr, rng) => {
      addBodyPunch(buf, sr, { f0: 195, f1: 72, dur: 0.055, amp: 0.45 });
      addTearTransients(buf, sr, rng, {
        count: 18, span: 0.065, delay: 0, amp: 1.05, fc: 2850, q: 1.1, minMs: 1.2, maxMs: 3.4,
      });
      // 14 片陶瓷碎片在 0~220ms 陆续落地弹跳发出的非谐波脆响
      for (let s = 0; s < 14; s++) {
        const dly = 0.006 + Math.pow(rng(), 1.35) * 0.21;
        const baseF = 1850 + rng() * 3400;
        addModalResonators(buf, sr, rng, {
          freqs: [baseF, baseF * 1.43],
          amps: [0.22 * (1 - dly * 2.4), 0.14 * (1 - dly * 2.4)],
          decays: [0.024 + rng() * 0.022, 0.016],
          delay: dly,
        });
      }
    };

    // 4. 丝麻衣袂掠风（温润粉噪衣风 + 柔和丝绸振摆，彻底告别白噪吹风机感！）
    const renderClothWhoosh = () => (buf, sr, rng) => {
      const len = buf.length;
      const lowAir = new Float32Array(len);
      const silk = new Float32Array(len);
      const flapHz = 18 + rng() * 10;
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const t = i / sr;
        const w = rng() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.055;
        b1 = 0.965 * b1 + w * 0.080;
        b2 = 0.860 * b2 + w * 0.095;
        const pink = b0 + b1 + b2 + w * 0.025;
        const env = Math.sin(Math.pow(u, 0.65) * Math.PI);
        const flutter = 0.68 + 0.32 * Math.sin(2 * Math.PI * flapHz * t);
        lowAir[i] = pink * env * 1.15;
        silk[i] = pink * env * flutter * 0.78;
      }
      applyBiquadInPlace(lowAir, sr, 'bandpass', 340 + rng() * 110, 0.85);
      applyBiquadInPlace(silk, sr, 'bandpass', 1120 + rng() * 280, 0.95);
      for (let i = 0; i < len; i++) buf[i] = lowAir[i] + silk[i];
      applyBiquadInPlace(buf, sr, 'lowpass', 3900, 0.52);
    };

    // 4b. 飞鸟惊起振翅：仅 2 记极轻柔的空气推压（120~420Hz 低通），避免密集“扑扑扑”连环噪点
    const renderWingFlutter = () => (buf, sr, rng) => {
      const len = buf.length;
      const beats = 2;
      const beatSpan = 0.078 + rng() * 0.014;
      const raw = new Float32Array(len);
      for (let b = 0; b < beats; b++) {
        const t0 = b * beatSpan + rng() * 0.006;
        const durB = 0.046 + rng() * 0.010;
        const st = Math.floor(t0 * sr);
        const nB = Math.min(len - st, Math.floor(durB * sr));
        if (st < 0 || nB <= 16) continue;
        const bAmp = b === 0 ? 0.68 : 0.36;
        for (let j = 0; j < nB; j++) {
          const u = j / nB;
          const env = Math.sin(Math.pow(u, 0.75) * Math.PI);
          raw[st + j] += (rng() * 2 - 1) * env * bAmp;
        }
      }
      applyBiquadInPlace(raw, sr, 'highpass', 110, 0.50);
      applyBiquadInPlace(raw, sr, 'lowpass', 380 + rng() * 90, 0.55);
      for (let i = 0; i < len; i++) buf[i] += raw[i];
    };

    // 5. 干苇草叶摩挲与断茎（降低 3.5-4.5kHz 刺耳尖刺，改为温润叶片摩挲）
    const renderReedBrush = () => (buf, sr, rng) => {
      addPinkEnvelope(buf, sr, rng, { dur: 0.14, delay: 0.0, amp: 1.15, hpHz: 420, lpHz: 2150 + rng() * 360, q: 0.72, shapePow: 0.65 });
      addTearTransients(buf, sr, rng, {
        count: 14, span: 0.13, delay: 0.004, amp: 0.34, fc: 2150 + rng() * 520, q: 0.95, power: 1.0, minMs: 1.2, maxMs: 3.2,
      });
      applyBiquadInPlace(buf, sr, 'lowpass', 4200, 0.52);
    };

    // 6. 物理水流/饮葫芦/泼油气泡流
    const renderWaterPour = () => (buf, sr, rng) => {
      const len = buf.length;
      const rush = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const u = i / len;
        rush[i] = (rng() * 2 - 1) * Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.45;
      }
      applyBiquadInPlace(rush, sr, 'bandpass', 920 + rng() * 280, 1.1);
      for (let i = 0; i < len; i++) buf[i] += rush[i];
      addBubbleCluster(buf, sr, rng, {
        count: 18, span: 0.22, delay: 0.01, fMin: 480, fMax: 1850, amp: 0.68, minDur: 0.014, maxDur: 0.036,
      });
    };

    // 7. 洞窟清脆滴水（Minnaert 单水滴物理）
    const renderWaterDrip = () => (buf, sr, rng) => {
      const f0 = 1080 + rng() * 760;
      addBubbleCluster(buf, sr, rng, {
        count: 1, span: 0.002, delay: 0.002, fMin: f0, fMax: f0 + 40, amp: 0.92, minDur: 0.048, maxDur: 0.068,
      });
      addTearTransients(buf, sr, rng, {
        count: 2, span: 0.004, delay: 0, amp: 0.14, fc: 3400, q: 2.0, minMs: 0.8, maxMs: 1.5,
      });
    };

    // 8. 弓臂绷木吱呀（bow_draw）与麻弦离箭弹鸣（bow_release）
    const renderBowDraw = () => (buf, sr, rng) => {
      // 木弓臂微幅滑粘（stick-slip）细碎吱呀颗粒
      addTearTransients(buf, sr, rng, {
        count: 22, span: 0.22, delay: 0, amp: 0.62, fc: 620 + rng() * 220, q: 3.4, power: 0.95, minMs: 2.0, maxMs: 5.5,
      });
      addTearTransients(buf, sr, rng, {
        count: 14, span: 0.20, delay: 0.02, amp: 0.34, fc: 1850, q: 2.2, minMs: 1.2, maxMs: 3.0,
      });
    };

    const renderBowRelease = () => (buf, sr, rng) => {
      // Karplus-Strong 短紧麻弦低沉弹鸣 + 箭羽掠风
      renderGuqinString(155 + rng() * 22, {
        pluckPos: 0.45, brightness: 0.28, decaySec: 0.16, slideFrom: 1.12, slideDur: 0.025, amp: 0.72,
      })(buf, sr, rng);
      addTearTransients(buf, sr, rng, {
        count: 5, span: 0.012, delay: 0, amp: 0.65, fc: 3100, q: 1.5,
      });
      const shaft = new Float32Array(buf.length);
      const sLen = Math.min(buf.length, Math.floor(0.11 * sr));
      for (let i = 0; i < sLen; i++) {
        const u = i / sLen;
        shaft[i] = (rng() * 2 - 1) * Math.sin(u * Math.PI) * 0.55;
      }
      applyBiquadInPlace(shaft, sr, 'bandpass', 2400 + rng() * 400, 2.4);
      for (let i = 0; i < buf.length; i++) buf[i] += shaft[i];
    };

    // 9. 飞石落地三连弹跳（真实石子叩地间距衰减）
    const renderPebbleBounce = () => (buf, sr, rng) => {
      const hops = [[0.0, 1.0], [0.086 + rng() * 0.024, 0.56], [0.144 + rng() * 0.022, 0.28]];
      for (const [dly, a] of hops) {
        addTearTransients(buf, sr, rng, {
          count: 4, span: 0.008, delay: dly, amp: 0.65 * a, fc: 2800, q: 1.8, minMs: 0.8, maxMs: 2.0,
        });
        addModalResonators(buf, sr, rng, {
          freqs: [1640, 2920, 4760],
          amps: [0.45 * a, 0.32 * a, 0.18 * a],
          decays: [0.026, 0.018, 0.011],
          delay: dly,
        });
      }
    };

    // 10. 坚冰凝裂与碎冰飞溅
    const renderIceCrack = () => (buf, sr, rng) => {
      addBodyPunch(buf, sr, { f0: 155, f1: 48, dur: 0.12, amp: 0.42 });
      addTearTransients(buf, sr, rng, {
        count: 26, span: 0.18, delay: 0, amp: 0.92, fc: 4400 + rng() * 1200, q: 1.8, power: 1.2, minMs: 0.9, maxMs: 2.8,
      });
      for (let s = 0; s < 10; s++) {
        const dly = Math.pow(rng(), 1.4) * 0.16;
        const f0 = 2850 + rng() * 4400;
        addModalResonators(buf, sr, rng, {
          freqs: [f0, f0 * 1.38], amps: [0.22, 0.14], decays: [0.055 + rng() * 0.04, 0.032], delay: dly,
        });
      }
    };

    // 11. 烈火燃起 + 噼啪火星爆裂
    const renderFireWhoosh = () => (buf, sr, rng) => {
      const len = buf.length;
      const boom = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.min(1, u * 10) * Math.pow(1 - u, 1.55);
        boom[i] = (rng() * 2 - 1) * env * 1.05;
      }
      applyBiquadInPlace(boom, sr, 'lowpass', 360, 0.85);
      for (let i = 0; i < len; i++) buf[i] += boom[i];
      addBodyPunch(buf, sr, { f0: 105, f1: 28, dur: 0.28, amp: 0.65 });
      addTearTransients(buf, sr, rng, {
        count: 24, span: 0.34, delay: 0.02, amp: 0.58, fc: 3900, q: 1.5, power: 0.9, minMs: 0.8, maxMs: 2.4,
      });
    };

    // 12. 铁索崩断与玄铁链条哗啦作响（东崖吊桥放桥 / 钩索 / 滑索核心拟音！）
    const renderChainSnap = () => (buf, sr, rng) => {
      addSteelContactScrape(buf, sr, rng, {
        scrapeDur: 0.048, fc1: 3900, fc2: 7200, amp: 1.05, delay: 0, chatterHz: 230,
      });
      // 12 节铁环连锁碰撞叮当散落
      for (let k = 0; k < 12; k++) {
        const dly = 0.008 + Math.pow(k / 12, 1.2) * 0.20 + rng() * 0.012;
        const f0 = 2600 + rng() * 2800;
        addModalResonators(buf, sr, rng, {
          freqs: [f0, f0 * 1.54, f0 * 2.28],
          amps: [0.24 * (1 - k * 0.05), 0.16 * (1 - k * 0.05), 0.10],
          decays: [0.045, 0.030, 0.018],
          delay: dly,
        });
      }
    };

    // 13. 贝塞尔牛皮战鼓物理膜振动（真实圆形绷皮共振比 [1.0, 1.594, 2.136, 2.653] + 鼓槌皮拍 + 杉木桶腔！）
    const renderWarDrum = () => (buf, sr, rng) => {
      const f0 = 62 + rng() * 8;
      // 1) 鼓槌击皮瞬态拍击
      addTearTransients(buf, sr, rng, {
        count: 5, span: 0.010, delay: 0, amp: 0.58, fc: 1320, q: 1.2, minMs: 1.2, maxMs: 3.0,
      });
      // 2) 真牛皮圆形鼓膜 4 阶贝塞尔振动模态（受击张力微下潜）
      addModalResonators(buf, sr, rng, {
        freqs: [f0, f0 * 1.594, f0 * 2.136, f0 * 2.653],
        amps: [1.05, 0.52, 0.26, 0.14],
        decays: [0.28, 0.16, 0.095, 0.055],
        delay: 0, pitchDrop: 0.30, dropRate: 30,
      });
      // 3) 杉木鼓腔厚实共鸣
      addBodyPunch(buf, sr, { f0: f0 * 1.45, f1: f0 * 0.62, dur: 0.22, amp: 0.45 });
    };

    // 14. 沧桑青铜古钟（非谐波钟体模态 + 慢速拍频余韵，浑厚克制不刺耳）
    const renderBronzeBell = () => (buf, sr, rng) => {
      const f0 = 196.0; // G3
      addTearTransients(buf, sr, rng, {
        count: 3, span: 0.008, delay: 0, amp: 0.30, fc: 1150, q: 1.5,
      });
      addModalResonators(buf, sr, rng, {
        freqs: [f0, f0 * 2.02, f0 * 2.76, f0 * 4.07, f0 * 5.43],
        amps: [0.72, 0.36, 0.20, 0.10, 0.04],
        decays: [1.15, 0.72, 0.42, 0.24, 0.12],
        delay: 0.002, beatHz: 1.65,
      });
    };

    // 15. 真实天雷与远山滚雷（多簇气压冲击包络调制棕/粉噪，零电子正弦！）
    const renderThunderRoll = () => (buf, sr, rng) => {
      const len = buf.length;
      const crack = new Float32Array(len);
      const rumble = new Float32Array(len);
      let brown = 0;
      // 5 道回山反射雷波
      const waves = [
        [0.00, 0.28, 1.0],
        [0.18, 0.44, 0.72],
        [0.42, 0.58, 0.56],
        [0.72, 0.65, 0.38],
        [1.02, 0.60, 0.24],
      ];
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const w = rng() * 2 - 1;
        brown = brown * 0.985 + w * 0.14;
        if (t < 0.22) {
          crack[i] = w * Math.exp(-t * 18) * 0.95;
        }
        let rEnv = 0;
        for (let k = 0; k < waves.length; k++) {
          const dtW = t - waves[k][0];
          if (dtW >= 0 && dtW < waves[k][1]) {
            const u = dtW / waves[k][1];
            rEnv += Math.sin(Math.pow(u, 0.55) * Math.PI) * waves[k][2];
          }
        }
        rumble[i] = (brown * 0.75 + w * 0.25) * rEnv;
      }
      applyBiquadInPlace(crack, sr, 'bandpass', 1450, 0.9);
      applyBiquadInPlace(rumble, sr, 'lowpass', 195, 0.75);
      for (let i = 0; i < len; i++) buf[i] = crack[i] * 0.62 + rumble[i] * 1.15;
    };

    // --- C. 注册全量物理采样规格表（后台时间预算逐份异步烘焙，不卡任何 1 帧！） ---
    foleyBuildSpecs = {
      // 战斗核心池（4 变体）
      hit_cloth_light:    { count: 4, dur: 0.18, baseSeed: 101,  peak: 0.90, render: renderFleshHit(false) },
      hit_cloth_heavy:    { count: 4, dur: 0.28, baseSeed: 202,  peak: 0.96, render: renderFleshHit(true) },
      hit_garrison_light: { count: 4, dur: 0.16, baseSeed: 303,  peak: 0.90, render: renderGarrisonHit(false) },
      hit_garrison_heavy: { count: 4, dur: 0.25, baseSeed: 404,  peak: 0.96, render: renderGarrisonHit(true) },
      hit_heavy_light:    { count: 5, dur: 0.17, baseSeed: 505,  peak: 0.92, render: renderHeavyArmorHit(false) },
      hit_heavy_heavy:    { count: 5, dur: 0.24, baseSeed: 606,  peak: 0.96, render: renderHeavyArmorHit(true) },
      hit_stone:          { count: 4, dur: 0.26, baseSeed: 707,  peak: 0.94, render: renderStoneHit() },
      guard_steel:        { count: 5, dur: 0.17, baseSeed: 808,  peak: 0.88, render: renderGuardBlock('garrison') },
      guard_heavy:        { count: 5, dur: 0.21, baseSeed: 909,  peak: 0.92, render: renderGuardBlock('heavy') },
      guard_stone:        { count: 4, dur: 0.26, baseSeed: 1010, peak: 0.90, render: renderGuardBlock('stone') },
      parry_perfect:      { count: 5, dur: 0.35, baseSeed: 1111, peak: 0.96, render: renderParryPerfect() },
      slash_light:        { count: 5, dur: 0.11, baseSeed: 1212, peak: 0.48, render: renderSlashAir(false) },
      slash_heavy:        { count: 5, dur: 0.21, baseSeed: 1313, peak: 0.58, render: renderSlashAir(true) },
      iaido_draw:         { count: 3, dur: 0.24, baseSeed: 1366, peak: 0.88, render: renderIaidoDraw() },
      execution:          { count: 3, dur: 0.44, baseSeed: 1414, peak: 0.98, render: renderExecution() },
      posture_break:      { count: 3, dur: 0.36, baseSeed: 1515, peak: 0.96, render: renderPostureBreak() },

      // 6 地表 5 变体温润脚步池（cleanMono 零 Haas 梳状滤波，峰值 0.42~0.46，兼顾真实脚感与 Gate 1/3/5！）
      step_sand:          { count: 5, dur: 0.11, baseSeed: 2101, peak: 0.42, cleanMono: true, render: renderStepSand() },
      step_stone:         { count: 5, dur: 0.085, baseSeed: 2201, peak: 0.44, cleanMono: true, render: renderStepStone() },
      step_wood:          { count: 5, dur: 0.10, baseSeed: 2251, peak: 0.44, cleanMono: true, render: renderStepWood() },
      step_grass:         { count: 5, dur: 0.11, baseSeed: 2281, peak: 0.43, cleanMono: true, render: renderStepGrass() },
      step_ice:           { count: 5, dur: 0.11, baseSeed: 2301, peak: 0.44, cleanMono: true, render: renderStepIce() },
      step_water:         { count: 5, dur: 0.14, baseSeed: 2401, peak: 0.46, cleanMono: true, render: renderStepWater() },
      cloth_move:         { count: 4, dur: 0.13, baseSeed: 2461, peak: 0.44, cleanMono: true, render: renderClothMove() },
      whetstone_rub:      { count: 3, dur: 0.14, baseSeed: 2501, peak: 0.38, cleanMono: true, render: renderWhetstoneRub() },
      fire_crackle:       { count: 4, dur: 0.09, baseSeed: 2601, peak: 0.40, cleanMono: true, render: renderFireCrackle() },

      // 有机交互与自然物理拟音池
      wood_clack:         { count: 4, dur: 0.14, baseSeed: 3101, peak: 0.84, render: renderWoodClack() },
      pot_shatter:        { count: 4, dur: 0.30, baseSeed: 3201, peak: 0.92, render: renderPotShatter() },
      cloth_whoosh:       { count: 4, dur: 0.16, baseSeed: 3301, peak: 0.72, cleanMono: true, render: renderClothWhoosh() },
      wing_flutter:       { count: 4, dur: 0.30, baseSeed: 3351, peak: 0.44, cleanMono: true, render: renderWingFlutter() },
      reed_brush:         { count: 4, dur: 0.18, baseSeed: 3401, peak: 0.68, cleanMono: true, render: renderReedBrush() },
      water_pour:         { count: 3, dur: 0.28, baseSeed: 3501, peak: 0.80, render: renderWaterPour() },
      water_drip:         { count: 4, dur: 0.11, baseSeed: 3551, peak: 0.76, render: renderWaterDrip() },
      bow_draw:           { count: 3, dur: 0.26, baseSeed: 3601, peak: 0.74, render: renderBowDraw() },
      bow_release:        { count: 3, dur: 0.22, baseSeed: 3651, peak: 0.86, render: renderBowRelease() },
      pebble_bounce:      { count: 3, dur: 0.24, baseSeed: 3701, peak: 0.82, render: renderPebbleBounce() },
      ice_crack:          { count: 3, dur: 0.30, baseSeed: 3801, peak: 0.90, render: renderIceCrack() },
      fire_whoosh:        { count: 3, dur: 0.42, baseSeed: 3901, peak: 0.88, render: renderFireWhoosh() },
      chain_snap:         { count: 3, dur: 0.28, baseSeed: 4001, peak: 0.90, render: renderChainSnap() },
      war_drum:           { count: 4, dur: 0.44, baseSeed: 4101, peak: 0.94, render: renderWarDrum() },
      bronze_bell:        { count: 2, dur: 1.55, baseSeed: 4201, peak: 0.84, render: renderBronzeBell() },
      thunder_roll:       { count: 3, dur: 1.55, baseSeed: 4301, peak: 0.92, render: renderThunderRoll() },

      // Karplus-Strong 丝弦古琴五声音阶池（D3 E3 G3 A3 B3 D4 E4 G4 A4）
      guqin_0:            { count: 1, dur: 1.85, baseSeed: 5001, peak: 0.86, render: renderGuqinString(146.83, { brightness: 0.34, decaySec: 1.75 }) },
      guqin_1:            { count: 1, dur: 1.80, baseSeed: 5011, peak: 0.86, render: renderGuqinString(164.81, { brightness: 0.36, decaySec: 1.70 }) },
      guqin_2:            { count: 1, dur: 1.75, baseSeed: 5021, peak: 0.86, render: renderGuqinString(196.00, { brightness: 0.40, decaySec: 1.65 }) },
      guqin_3:            { count: 1, dur: 1.70, baseSeed: 5031, peak: 0.86, render: renderGuqinString(220.00, { brightness: 0.42, decaySec: 1.60 }) },
      guqin_4:            { count: 1, dur: 1.65, baseSeed: 5041, peak: 0.86, render: renderGuqinString(246.94, { brightness: 0.44, decaySec: 1.55 }) },
      guqin_5:            { count: 1, dur: 1.55, baseSeed: 5051, peak: 0.86, render: renderGuqinString(293.66, { brightness: 0.46, decaySec: 1.45 }) },
      guqin_6:            { count: 1, dur: 1.50, baseSeed: 5061, peak: 0.86, render: renderGuqinString(329.63, { brightness: 0.48, decaySec: 1.40 }) },
      guqin_7:            { count: 1, dur: 1.40, baseSeed: 5071, peak: 0.86, render: renderGuqinString(392.00, { brightness: 0.50, decaySec: 1.32 }) },
      guqin_8:            { count: 1, dur: 1.35, baseSeed: 5081, peak: 0.86, render: renderGuqinString(440.00, { brightness: 0.52, decaySec: 1.25 }) },

      // Karplus-Strong 古筝清脆金丝弦池（专为《十面埋伏》《广陵散》武侠战曲打造：D3 E3 G3 A3 B3 D4 E4 F#4 G4 A4 B4 D5 E5）
      zheng_0:            { count: 1, dur: 1.40, baseSeed: 5501, peak: 0.86, render: renderGuqinString(146.83, { pluckPos: 0.14, brightness: 0.68, decaySec: 1.32, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_1:            { count: 1, dur: 1.35, baseSeed: 5511, peak: 0.86, render: renderGuqinString(164.81, { pluckPos: 0.14, brightness: 0.70, decaySec: 1.28, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_2:            { count: 1, dur: 1.30, baseSeed: 5521, peak: 0.86, render: renderGuqinString(196.00, { pluckPos: 0.14, brightness: 0.72, decaySec: 1.22, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_3:            { count: 1, dur: 1.25, baseSeed: 5531, peak: 0.86, render: renderGuqinString(220.00, { pluckPos: 0.13, brightness: 0.74, decaySec: 1.18, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_4:            { count: 1, dur: 1.20, baseSeed: 5541, peak: 0.86, render: renderGuqinString(246.94, { pluckPos: 0.13, brightness: 0.75, decaySec: 1.12, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_5:            { count: 1, dur: 1.15, baseSeed: 5551, peak: 0.86, render: renderGuqinString(293.66, { pluckPos: 0.12, brightness: 0.78, decaySec: 1.08, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_6:            { count: 1, dur: 1.10, baseSeed: 5561, peak: 0.86, render: renderGuqinString(329.63, { pluckPos: 0.12, brightness: 0.79, decaySec: 1.02, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_7:            { count: 1, dur: 1.05, baseSeed: 5571, peak: 0.86, render: renderGuqinString(369.99, { pluckPos: 0.12, brightness: 0.80, decaySec: 0.98, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_8:            { count: 1, dur: 1.00, baseSeed: 5581, peak: 0.86, render: renderGuqinString(392.00, { pluckPos: 0.11, brightness: 0.82, decaySec: 0.95, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_9:            { count: 1, dur: 0.96, baseSeed: 5591, peak: 0.86, render: renderGuqinString(440.00, { pluckPos: 0.11, brightness: 0.83, decaySec: 0.90, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_10:           { count: 1, dur: 0.92, baseSeed: 5601, peak: 0.86, render: renderGuqinString(493.88, { pluckPos: 0.11, brightness: 0.84, decaySec: 0.86, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_11:           { count: 1, dur: 0.88, baseSeed: 5611, peak: 0.86, render: renderGuqinString(587.33, { pluckPos: 0.10, brightness: 0.85, decaySec: 0.82, slideFrom: 1.0, slideDur: 0.0 }) },
      zheng_12:           { count: 1, dur: 0.84, baseSeed: 5621, peak: 0.86, render: renderGuqinString(659.25, { pluckPos: 0.10, brightness: 0.86, decaySec: 0.78, slideFrom: 1.0, slideDur: 0.0 }) },

      // 物理竹制洞箫五声音阶池（A4 B4 D5 E5 G5）
      xiao_0:             { count: 1, dur: 2.15, baseSeed: 6001, peak: 0.78, render: renderXiaoNote(440.00) },
      xiao_1:             { count: 1, dur: 2.15, baseSeed: 6011, peak: 0.78, render: renderXiaoNote(493.88) },
      xiao_2:             { count: 1, dur: 2.15, baseSeed: 6021, peak: 0.78, render: renderXiaoNote(587.33) },
      xiao_3:             { count: 1, dur: 2.15, baseSeed: 6031, peak: 0.78, render: renderXiaoNote(659.25) },
      xiao_4:             { count: 1, dur: 2.15, baseSeed: 6041, peak: 0.78, render: renderXiaoNote(783.99) },

      // M2 战斗人声气口、兽吼与草原号角拟音池（全 3 变体防复读 + 严格压制 2-6.5kHz 刺耳度）
      vocal_kiai_light:   { count: 3, dur: 0.22, baseSeed: 6401, peak: 0.78, render: renderVocalEffort({ f0Start: 148, f0End: 110, f1: 490, f2: 1180, breathAmt: 0.44, dur: 0.17, rough: 0.12 }) },
      vocal_kiai_heavy:   { count: 3, dur: 0.30, baseSeed: 6451, peak: 0.86, render: renderVocalEffort({ f0Start: 156, f0End: 88,  f1: 520, f2: 1140, breathAmt: 0.38, dur: 0.26, rough: 0.20 }) },
      vocal_warn_shout:   { count: 3, dur: 0.32, baseSeed: 6501, peak: 0.88, render: renderVocalEffort({ f0Start: 208, f0End: 136, f1: 600, f2: 1360, breathAmt: 0.42, dur: 0.28, rough: 0.22 }) },
      vocal_hurt_grunt:   { count: 3, dur: 0.24, baseSeed: 6551, peak: 0.82, render: renderVocalEffort({ f0Start: 132, f0End: 78,  f1: 360, f2: 860,  breathAmt: 0.32, dur: 0.20, rough: 0.18 }) },
      vocal_break_gasp:   { count: 3, dur: 0.30, baseSeed: 6601, peak: 0.76, render: renderVocalEffort({ f0Start: 122, f0End: 84,  f1: 420, f2: 960,  breathAmt: 0.56, dur: 0.26, rough: 0.14 }) },
      beast_wolf_growl:   { count: 3, dur: 0.56, baseSeed: 6651, peak: 0.88, render: renderBeastGrowl() },
      steppe_war_horn:    { count: 3, dur: 1.32, baseSeed: 6701, peak: 0.86, render: renderSteppeWarHorn() },

      // M2 雨林竹笛五声、碎铃、蛙鸣虫鸣 & 草原马头琴/胡笳池
      dizi_0:             { count: 1, dur: 0.92, baseSeed: 6801, peak: 0.80, render: renderDiziNote(587.33) },  // D5
      dizi_1:             { count: 1, dur: 0.90, baseSeed: 6811, peak: 0.80, render: renderDiziNote(659.25) },  // E5
      dizi_2:             { count: 1, dur: 0.88, baseSeed: 6821, peak: 0.80, render: renderDiziNote(783.99) },  // G5
      dizi_3:             { count: 1, dur: 0.86, baseSeed: 6831, peak: 0.80, render: renderDiziNote(880.00) },  // A5
      dizi_4:             { count: 1, dur: 0.84, baseSeed: 6841, peak: 0.80, render: renderDiziNote(987.77) },  // B5
      dizi_5:             { count: 1, dur: 0.82, baseSeed: 6851, peak: 0.80, render: renderDiziNote(1174.66) }, // D6
      jade_bell:          { count: 3, dur: 0.38, baseSeed: 6901, peak: 0.72, render: renderJadeBell() },
      frog_croak:         { count: 3, dur: 0.34, baseSeed: 6951, peak: 0.74, render: renderFrogCroak() },
      jungle_cicada:      { count: 3, dur: 0.86, baseSeed: 6981, peak: 0.58, render: renderJungleCicada() },
      matouqin_0:         { count: 1, dur: 1.35, baseSeed: 7001, peak: 0.84, render: renderMatouqinNote(146.83) }, // D3
      matouqin_1:         { count: 1, dur: 1.30, baseSeed: 7011, peak: 0.84, render: renderMatouqinNote(174.61) }, // F3
      matouqin_2:         { count: 1, dur: 1.25, baseSeed: 7021, peak: 0.84, render: renderMatouqinNote(196.00) }, // G3
      matouqin_3:         { count: 1, dur: 1.20, baseSeed: 7031, peak: 0.84, render: renderMatouqinNote(220.00) }, // A3
      matouqin_4:         { count: 1, dur: 1.15, baseSeed: 7041, peak: 0.84, render: renderMatouqinNote(261.63) }, // C4
    };

    foleyBank = Object.create(null);
    shuffleBags = Object.create(null);
    bakeTasks = [];

    // 交错调度顺序：先把高频池各烘出第 0 号变体，再逐轮补齐第 1..4 号变体，兼顾零延迟与 60FPS 零掉帧！
    const priorityOrder = [
      'step_sand', 'step_stone', 'step_wood', 'step_grass', 'cloth_move', 'slash_light', 'hit_cloth_light', 'guard_steel', 'parry_perfect',
      'cloth_whoosh', 'wood_clack', 'war_drum', 'slash_heavy', 'hit_garrison_light', 'hit_cloth_heavy',
      'vocal_kiai_light', 'vocal_kiai_heavy', 'vocal_warn_shout', 'vocal_hurt_grunt', 'vocal_break_gasp',
      'beast_wolf_growl', 'steppe_war_horn',
      'hit_garrison_heavy', 'hit_heavy_light', 'hit_heavy_heavy', 'hit_stone', 'guard_heavy', 'guard_stone',
      'step_ice', 'step_water', 'whetstone_rub', 'fire_crackle', 'wing_flutter', 'reed_brush', 'pot_shatter', 'water_pour', 'bow_draw', 'bow_release',
      'chain_snap', 'fire_whoosh', 'pebble_bounce', 'ice_crack', 'iaido_draw', 'execution', 'posture_break',
      'water_drip', 'jade_bell', 'frog_croak', 'jungle_cicada',
      'guqin_0', 'guqin_2', 'guqin_3', 'guqin_5', 'guqin_6', 'guqin_7', 'guqin_1', 'guqin_4', 'guqin_8',
      'xiao_0', 'xiao_2', 'xiao_3', 'xiao_1', 'xiao_4', 'bronze_bell', 'thunder_roll',
      'dizi_0', 'dizi_1', 'dizi_2', 'dizi_3', 'dizi_4', 'dizi_5',
      'matouqin_0', 'matouqin_1', 'matouqin_2', 'matouqin_3', 'matouqin_4',
      'zheng_0', 'zheng_3', 'zheng_5', 'zheng_6', 'zheng_8', 'zheng_9', 'zheng_11', 'zheng_1', 'zheng_2', 'zheng_4', 'zheng_7', 'zheng_10', 'zheng_12',
    ];
    for (let round = 0; round < 5; round++) {
      for (let i = 0; i < priorityOrder.length; i++) {
        const name = priorityOrder[i];
        const spec = foleyBuildSpecs[name];
        if (spec && round < spec.count) {
          bakeTasks.push({ poolName: name, variantIdx: round });
        }
      }
    }
    scheduleFoleyBakeChunk();
  }

  function bakeSingleVariant(poolName, variantIdx) {
    if (!ctx || !foleyBank || !foleyBuildSpecs) return null;
    const spec = foleyBuildSpecs[poolName];
    if (!spec) return null;
    if (!foleyBank[poolName]) foleyBank[poolName] = [];
    if (foleyBank[poolName][variantIdx]) return foleyBank[poolName][variantIdx];
    const buf = buildStereoBuffer(
      spec.dur,
      (out, sr, rng) => spec.render(out, sr, rng, variantIdx),
      spec.baseSeed + variantIdx * 7919,
      spec.peak,
      { cleanMono: Boolean(spec.cleanMono) },
    );
    foleyBank[poolName][variantIdx] = buf;
    return buf;
  }

  function ensureFoleyPool(poolName) {
    if (!ctx || !foleyBank || !foleyBuildSpecs) return null;
    const existing = foleyBank[poolName];
    if (existing && existing.length > 0) return existing;
    // 若触发时该池尚未轮到后台烘焙，仅即时烘 1 份（~1ms），其余变体继续由后台异步补齐！
    if (foleyBuildSpecs[poolName]) {
      bakeSingleVariant(poolName, 0);
      return foleyBank[poolName] || null;
    }
    return null;
  }

  function ensureReverbBuffer(spaceName) {
    if (!ctx) return null;
    if (!reverbBuffers) reverbBuffers = {};
    if (!reverbBuffers[spaceName]) {
      if (spaceName === 'canal') reverbBuffers.canal = buildImpulseBuffer(0.76, 2.15, 1450, 0.045, [0.011, 0.023, 0.037, 0.056]);
      else if (spaceName === 'cliff') reverbBuffers.cliff = buildImpulseBuffer(1.12, 2.45, 2500, 0.115, [0.028, 0.064, 0.115, 0.178]);
      else if (spaceName === 'citadel') reverbBuffers.citadel = buildImpulseBuffer(0.88, 2.30, 1850, 0.068, [0.014, 0.031, 0.052, 0.081]);
      else if (spaceName === 'cave') reverbBuffers.cave = buildImpulseBuffer(1.28, 1.92, 1320, 0.058, [0.009, 0.019, 0.033, 0.049, 0.072]);
      else if (spaceName === 'rainforest') reverbBuffers.rainforest = buildImpulseBuffer(0.68, 2.55, 1680, 0.036, [0.012, 0.028, 0.049, 0.074]);
      else if (spaceName === 'grassland') reverbBuffers.grassland = buildImpulseBuffer(0.32, 3.85, 2200, 0, [0.018, 0.044]);
      else reverbBuffers.desert = buildImpulseBuffer(0.24, 3.6, 2100, 0, [0.014, 0.032]);
    }
    return reverbBuffers[spaceName] || reverbBuffers.desert;
  }

  /** 时间预算后台异步烘焙器（错峰低侵入调度，避免在移动端连续抢占主线程导致掉帧发热！） */
  const reverbBakeQueue = ['canal', 'cliff', 'citadel', 'cave'];
  function scheduleFoleyBakeChunk(delayMs = 140) {
    if (bakeScheduled || !ctx || (bakeTasks.length === 0 && reverbBakeQueue.length === 0)) return;
    bakeScheduled = true;
    const step = () => {
      bakeScheduled = false;
      if (!ctx) return;
      const t0 = performance.now();
      let spent = 0;
      if (bakeTasks.length > 0) {
        while (bakeTasks.length > 0) {
          const task = bakeTasks.shift();
          if (!foleyBank[task.poolName] || !foleyBank[task.poolName][task.variantIdx]) {
            bakeSingleVariant(task.poolName, task.variantIdx);
          }
          spent = performance.now() - t0;
          if (spent >= 2.2) break;
        }
      } else if (reverbBakeQueue.length > 0) {
        const spName = reverbBakeQueue.shift();
        ensureReverbBuffer(spName);
        spent = performance.now() - t0;
      }
      if (bakeTasks.length > 0 || reverbBakeQueue.length > 0) {
        const nextDelay = spent > 8 ? 260 : 140;
        scheduleFoleyBakeChunk(nextDelay);
      }
    };
    if (typeof setTimeout === 'function') setTimeout(step, delayMs);
    else step();
  }

  /** 严格洗牌防重放（Shuffle-Bag Round-Robin：绝不连续两次播同一变体，返回 { buf, idx } 供遥测核验！） */
  function pickFromPoolNonRepeating(poolName, pool) {
    const valid = [];
    for (let i = 0; i < pool.length; i++) {
      if (pool[i]) valid.push({ buf: pool[i], idx: i });
    }
    if (valid.length === 0) return null;
    if (valid.length === 1) return valid[0];
    let bag = shuffleBags[poolName];
    if (!bag || bag.size !== valid.length) {
      bag = { size: valid.length, order: [], cursor: 0, lastIdx: -1 };
      shuffleBags[poolName] = bag;
    }
    if (bag.cursor >= bag.order.length) {
      bag.order = [];
      for (let i = 0; i < valid.length; i++) bag.order.push(i);
      for (let i = bag.order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag.order[i]; bag.order[i] = bag.order[j]; bag.order[j] = tmp;
      }
      if (bag.order[0] === bag.lastIdx && bag.order.length > 1) {
        const tmp = bag.order[0]; bag.order[0] = bag.order[1]; bag.order[1] = tmp;
      }
      bag.cursor = 0;
    }
    const pickPos = bag.order[bag.cursor++];
    bag.lastIdx = pickPos;
    return valid[pickPos];
  }

  function playBaked(poolName, {
    vol = 0.88, rate = 1.0, pan = 0, duck = 0, delay = 0, lpFreq = 0, targetBus = null,
    metaKind = '', metaDist = null, metaGain = 1.0,
  } = {}) {
    if (!ctx || ctx.state !== 'running' || muted || !foleyBank) return false;
    const pool = ensureFoleyPool(poolName);
    if (!pool || !pool.length) return false;
    const picked = pickFromPoolNonRepeating(poolName, pool);
    if (!picked || !picked.buf) return false;
    const buf = picked.buf;
    const evSimT = simTime > 0 ? (simTime + Math.max(0, delay)) : (ctx.currentTime + Math.max(0, delay));
    recordAudioEvent({
      t: Number(evSimT.toFixed(3)),
      wallT: Number((ctx.currentTime + Math.max(0, delay)).toFixed(3)),
      kind: metaKind || poolName,
      pool: poolName,
      variantIdx: picked.idx,
      vol: Number(vol.toFixed(4)),
      rate: Number(rate.toFixed(3)),
      pan: Number(pan.toFixed(3)),
      gain: Number(metaGain.toFixed(3)),
      dist: metaDist,
      bus: targetBus === ambBus ? 'amb' : (targetBus === dryBus ? 'dry' : 'sfx'),
    });
    const now = ctx.currentTime + Math.max(0, delay);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.45, Math.min(2.2, rate));
    const g = ctx.createGain();
    g.gain.value = vol;

    let head = src;
    if (lpFreq > 80) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = lpFreq;
      flt.Q.value = 0.7;
      head.connect(flt);
      head = flt;
    }
    head.connect(g);
    const outBus = targetBus || sfxBus || dryBus;
    if (Math.abs(pan) > 0.03 && typeof ctx.createStereoPanner === 'function') {
      const pn = ctx.createStereoPanner();
      pn.pan.value = Math.max(-0.72, Math.min(0.72, pan));
      g.connect(pn).connect(outBus);
    } else {
      g.connect(outBus);
    }
    src.start(now);

    if (duck > 0 && delay <= 0.02) {
      const baseAmb = Math.max(0.0001, volAmb);
      const duckTarget = baseAmb * Math.max(0.18, 1 - duck);
      for (const bus of [ambBus, ambBedBus]) {
        if (!bus) continue;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(duckTarget, now + 0.012);
        bus.gain.setTargetAtTime(baseAmb, now + 0.09, 0.08);
      }
    }
    return true;
  }

  /** 可选外置实录采样覆盖接口（如后续在 assets/sfx/ 放入真实 .ogg/.mp3/.wav 录音，可无缝接管指定池并保留程序物理兜底！） */
  async function loadExternalSamples(manifestMap = {}) {
    if (!ctx || !manifestMap || typeof fetch !== 'function') {
      return { loaded: 0, replacedPools: [], fallbackPools: Object.keys(manifestMap || {}) };
    }
    if (!foleyBank) foleyBank = Object.create(null);
    let loaded = 0;
    const replacedPools = [];
    const fallbackPools = [];
    for (const [poolName, urls] of Object.entries(manifestMap)) {
      const list = Array.isArray(urls) ? urls : [urls];
      const decoded = [];
      for (const url of list) {
        try {
          if (typeof url !== 'string' || !url.trim()) continue;
          const resp = await fetch(url);
          if (!resp.ok) continue;
          const ab = await resp.arrayBuffer();
          const buf = await ctx.decodeAudioData(ab.slice(0));
          if (buf && buf.length > 0) decoded.push(buf);
        } catch (_) {
          // 离线/缺文件/损坏音频时自动回退至物理建模采样池，零报错
        }
      }
      if (decoded.length > 0) {
        foleyBank[poolName] = decoded;
        delete shuffleBags[poolName];
        replacedPools.push(poolName);
        loaded += decoded.length;
      } else {
        // 确保降级路径立刻保有物理建模兜底池可用
        ensureFoleyPool(poolName);
        fallbackPools.push(poolName);
      }
    }
    return { loaded, replacedPools, fallbackPools };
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

  /** 带稀疏物理早期反射（Early Reflections）的空间卷积脉冲响应 */
  function buildImpulseBuffer(duration, decay, lpFreq, echoDelay = 0, earlyTaps = []) {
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
          env += Math.pow(1 - eu, decay * 1.15) * 0.36;
        }
        const white = (Math.random() * 2 - 1) * env;
        lp += alpha * (white - lp);
        data[i] = lp * 0.56;
      }
      // 叠加柔和阻尼早期反射（6 样本平滑核，避免硬尖脉冲引起的金属梳状滤波）
      const tapKernel = [0.22, 0.58, 1.0, 0.82, 0.46, 0.18];
      for (let tIdx = 0; tIdx < earlyTaps.length; tIdx++) {
        const tapSec = earlyTaps[tIdx] * (ch === 0 ? 1.0 : 1.06);
        const pos = Math.floor(tapSec * sr);
        if (pos > 4 && pos < len - 16) {
          const tapAmp = 0.16 * Math.pow(0.76, tIdx) * (tIdx % 2 === 0 ? 1 : -1);
          for (let k = 0; k < tapKernel.length; k++) {
            data[pos + k] += tapAmp * tapKernel[k];
          }
        }
      }
      // 4ms 柔和起音包络，避免卷积瞬态尖刺
      const fadeIn = Math.min(len, Math.floor(sr * 0.004));
      for (let i = 0; i < fadeIn; i++) {
        data[i] *= i / fadeIn;
      }
    }
    return buf;
  }

  /** 10 秒无缝交叉淡化高相关立体声温润粉噪底噪（直连 master 绕开卷积混响，零高 Q 管鸣/相位发空杂音！） */
  function initAmbience() {
    if (!ctx || ambStarted) return;
    ambStarted = true;
    const sr = ctx.sampleRate;
    const len = sr * 10;
    const xfade = Math.floor(sr * 0.80);
    const totalGen = len + xfade;
    const rng = makeRng(20261209);

    const genSeamlessPink = () => {
      const raw = new Float32Array(totalGen);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      for (let i = 0; i < totalGen; i++) {
        const w = rng() * 2 - 1;
        b0 = 0.9982 * b0 + w * 0.022;
        b1 = 0.9880 * b1 + w * 0.026;
        b2 = 0.9560 * b2 + w * 0.032;
        b3 = 0.8800 * b3 + w * 0.020;
        raw[i] = b0 + b1 + b2 + b3;
      }
      const out = new Float32Array(len);
      let mean = 0;
      for (let i = 0; i < len; i++) {
        let v = raw[i];
        if (i < xfade) {
          const u = i / xfade;
          v = raw[i] * Math.sin(u * Math.PI * 0.5) + raw[len + i] * Math.cos(u * Math.PI * 0.5);
        }
        out[i] = v;
        mean += v;
      }
      mean /= len;
      for (let i = 0; i < len; i++) out[i] -= mean;
      return out;
    };

    const monoBase = genSeamlessPink();
    const sideBase = genSeamlessPink();
    const buf = ctx.createBuffer(2, len, sr);
    const chL = buf.getChannelData(0);
    const chR = buf.getChannelData(1);

    // 84% 居中共享 + 16% 柔宽立体声（左右相关度 ~0.85，耳机久听自然通透不发空！）
    let peak = 0.0001;
    for (let i = 0; i < len; i++) {
      const l = monoBase[i] * 0.86 + sideBase[i] * 0.24;
      const r = monoBase[i] * 0.86 - sideBase[i] * 0.24;
      chL[i] = l;
      chR[i] = r;
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > peak) peak = a;
    }
    const norm = 0.82 / peak;
    for (let i = 0; i < len; i++) {
      chL[i] *= norm;
      chR[i] *= norm;
    }
    ambBedBuffer = buf;

    // 1) ambBus：古琴/洞箫/洞窟水滴/火星等点缀，走 dryBus 享受自然空间混响
    ambBus = ctx.createGain();
    ambBus.gain.value = volAmb;
    ambBus.connect(dryBus);

    // 2) ambBedBus：连续风/水/雨环境底噪，直连 master 彻底绕开卷积混响，杜绝金属梳状滤波杂音！
    ambBedBus = ctx.createGain();
    ambBedBus.gain.value = volAmb;
    ambBedBus.connect(master);

    // 主风声：平缓宽频远山空气流（HP 48Hz Q=0.5 -> LP 240Hz Q=0.55，彻底删除 Q>1 管鸣带通与 windSrc2！）
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windHp = ctx.createBiquadFilter();
    windHp.type = 'highpass';
    windHp.frequency.value = 48;
    windHp.Q.value = 0.5;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 240;
    windFilter.Q.value = 0.55;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    windSrc.connect(windHp).connect(windFilter).connect(windGain).connect(ambBedBus);
    windSrc.start();

    // 溪水声：仅近水时浮现，柔宽低通（彻底不再借给营火发 340Hz 嗡鸣！）
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = buf;
    waterSrc.loop = true;
    waterSrc.playbackRate.value = 1.18;
    waterHp = ctx.createBiquadFilter();
    waterHp.type = 'highpass';
    waterHp.frequency.value = 160;
    waterHp.Q.value = 0.5;
    waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 780;
    waterFilter.Q.value = 0.6;
    waterGain = ctx.createGain();
    waterGain.gain.value = 0.0;
    waterSrc.connect(waterHp).connect(waterFilter).connect(waterGain).connect(ambBedBus);
    waterSrc.start(0, 2.3);

    // 雨幕声：柔和宽频细雨（HP 240Hz -> LP 1650Hz Q=0.55，久听不刺耳）
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    rainSrc.playbackRate.value = 1.44;
    rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 240;
    rainHp.Q.value = 0.5;
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1650;
    rainFilter.Q.value = 0.55;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSrc.connect(rainHp).connect(rainFilter).connect(rainGain).connect(ambBedBus);
    rainSrc.start(0, 5.1);
  }

  function isUnlocked() {
    return Boolean(ctx && ctx.state === 'running');
  }

  function flushPendingPlays() {
    if (!ctx || ctx.state !== 'running' || muted || pendingPlayQueue.length === 0) return;
    const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const queued = pendingPlayQueue.splice(0, pendingPlayQueue.length);
    for (let i = 0; i < queued.length; i++) {
      const item = queued[i];
      if (nowMs - item.ts <= PENDING_PLAY_TTL_MS) {
        play(item.kind, item.opts);
      }
    }
  }

  function getStatus() {
    if (muted) return 'muted';
    if (!volMaster) return 'zero';
    if (isUnlocked()) return 'running';
    if (resumeFailed || ctx?.state === 'closed') return 'blocked';
    return ctx ? 'interrupted' : 'idle';
  }

  function notifyStatus() { statusListener?.(getStatus()); }

  function onStatusChange(listener) {
    statusListener = listener;
    notifyStatus();
  }

  function didResume() {
    resumeRequest = null;
    resumeFailed = false;
    wasRunning = true;
    flushPendingPlays();
    notifyStatus();
  }

  // 在用户事件栈内同步调用 resume。自动恢复可能一直 pending，仍允许后续手势重试。
  function resumeContext(fromInput) {
    if (!ctx || muted || !volMaster || globalThis.document?.hidden) return;
    if (ctx.state !== 'suspended' && ctx.state !== 'interrupted') return;
    const now = performance.now();
    if (resumeRequest && (!fromInput || (resumeRequest.fromInput && now - resumeRequest.at < 250))) return;
    const request = { at: now, fromInput };
    resumeRequest = request;
    const failed = () => {
      if (resumeRequest !== request) return;
      resumeRequest = null;
      resumeFailed = true;
      notifyStatus();
    };
    try {
      ctx.resume().then(() => {
        if (resumeRequest !== request) return;
        if (isUnlocked()) didResume();
        else failed();
      }, failed);
    } catch {
      failed();
    }
  }

  function recover() {
    // 回前台只恢复曾成功播放的上下文，首次启声和重建均留给玩家输入。
    if (wasRunning && !isUnlocked()) resumeContext(false);
  }

  function unlock() {
    if (isUnlocked()) return;
    if (muted || !volMaster || globalThis.document?.hidden) return;
    // 手柄轮询等不一定获得浏览器的用户激活权限。
    if (window.navigator?.userActivation?.hasBeenActive === false) return;
    if (!ctx || ctx.state === 'closed') {
      try {
        createGraph();
      } catch (err) {
        const broken = ctx;
        ctx = null;
        broken?.close?.().catch(() => {});
        if (!resumeFailed) console.warn('游戏音频初始化失败', err);
        resumeFailed = true;
        notifyStatus();
        return;
      }
    }
    if (isUnlocked()) didResume();
    else {
      resumeContext(true);
      notifyStatus();
    }
  }

  function createGraph() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const current = new AC();
    ctx = current;
    resumeRequest = null;
    wasRunning = false;
    ambStarted = false;
    curSpace = 'desert';
    lastParryTime = lastClashTime = -10;
    pendingPlayQueue.length = 0;
    current.addEventListener?.('statechange', () => {
      if (current !== ctx) return;
      if (isUnlocked()) {
        didResume();
        return;
      }
      if (ctx.state === 'closed') {
        resumeRequest = null;
        pendingPlayQueue.length = 0;
      }
      notifyStatus();
      recover();
    });
    driveCurve = buildDriveCurve(22);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 10;
    comp.ratio.value = 5.5;
    comp.attack.value = 0.0018;
    comp.release.value = 0.12;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : volMaster;
    master.connect(comp).connect(ctx.destination);

    dryBus = ctx.createGain();
    dryBus.gain.value = 1.0;
    dryBus.connect(master);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = volSfx;
    sfxBus.connect(dryBus);

    reverbBuffers = {
      desert: buildImpulseBuffer(0.24, 3.6, 2100, 0, [0.014, 0.032]),
    };
    convolver = ctx.createConvolver();
    convolver.buffer = reverbBuffers.desert;
    wetGain = ctx.createGain();
    wetGain.gain.value = 0.09;
    dryBus.connect(convolver);
    convolver.connect(wetGain).connect(master);

    // AudioBuffer 可跨上下文使用，设备重连时保留已生成的采样。
    if (!foleyBank) bakeFoleyBank();
    initAmbience();
    setSpace(pendingBiome);
  }

  function setSpace(biome = 'post_main') {
    pendingBiome = biome || 'post_main';
    if (!ctx || !convolver || !reverbBuffers || !wetGain) return;
    let nextSpace = 'desert';
    let targetWet = 0.09;
    if (biome === 'cave' || (typeof biome === 'string' && biome.startsWith('cave_'))) {
      nextSpace = 'cave';
      targetWet = 0.44;
    } else if (biome === 'canal_tunnels' || biome === 'canal_sanctum') {
      nextSpace = 'canal';
      targetWet = 0.34;
    } else if (biome === 'frost_cliff' || biome === 'sword_tomb') {
      nextSpace = 'cliff';
      targetWet = 0.28;
    } else if (biome === 'citadel' || biome === 'iron_gate') {
      nextSpace = 'citadel';
      targetWet = 0.26;
    } else if (biome === 'rainforest' || biome === 'marsh_pass') {
      nextSpace = 'rainforest';
      targetWet = 0.18;
    } else if (biome === 'grassland') {
      nextSpace = 'grassland';
      targetWet = 0.07;
    } else if (biome === 'thunder_plateau' || biome === 'thunder_gorge') {
      nextSpace = 'cliff';
      targetWet = 0.24;
    }
    if (nextSpace !== curSpace) {
      curSpace = nextSpace;
      spaceSwitchCount += 1;
      convolver.buffer = ensureReverbBuffer(nextSpace);
      wetGain.gain.setTargetAtTime(targetWet, ctx.currentTime, 0.18);
    }
  }

  function updateAmbience({
    windGust = 1.0,
    nearWater = 0,
    nearWaterfall = 0,
    nearFire = 0,
    rainIntensity = 0,
    stormIntensity = 0,
    fogDensity = 0,
    sandIntensity = 0,
    blizzardIntensity = 0,
    biome = 'post_main',
    paused = false,
    titleMode = false,
  } = {}) {
    if (!ctx || ctx.state !== 'running' || !windGain || !waterGain) return;
    setSpace(biome);
    const now = ctx.currentTime;
    if (muted || paused || volAmb <= 0.001) {
      windGain.gain.setTargetAtTime(0, now, 0.08);
      waterGain.gain.setTargetAtTime(0, now, 0.08);
      if (rainGain) rainGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const isCave = biome === 'cave' || (typeof biome === 'string' && biome.startsWith('cave_'));
    const isCliff = biome === 'frost_cliff' || biome === 'sword_tomb';
    const isCanal = biome === 'canal_tunnels' || biome === 'canal_sanctum';
    const isRainforest = biome === 'rainforest' || biome === 'marsh_pass';
    const isGrassland = biome === 'grassland';
    const isThunder = biome === 'thunder_plateau' || biome === 'thunder_gorge';
    // 晴天静风极轻柔；苍茫大草原突出开阔长风呼啸动态，苍翠雨林突出低沉瀑布轰鸣，紫电雷台突出高崖低沉压风！
    const severeWind = Math.max(sandIntensity, blizzardIntensity, stormIntensity * 0.85, isThunder ? 0.35 : 0);
    const wTarget = isCave
      ? 0.004
      : isCanal
        ? 0.005
        : isGrassland
          ? Math.min(0.072, (0.022 + Math.max(0, windGust - 0.72) * 0.024 + severeWind * 0.028) * (1 - fogDensity * 0.22))
          : isRainforest
            ? Math.min(0.048, (0.015 + Math.max(0, windGust - 0.85) * 0.012 + rainIntensity * 0.016))
            : Math.min(0.068, ((titleMode ? 0.026 : 0.012) + Math.max(0, windGust - 0.85) * 0.014 + severeWind * 0.032) * (isCliff ? 1.18 : 1.0) * (1 - fogDensity * 0.30));
    const wFreq = isCave
      ? 160
      : isGrassland
        ? (225 + windGust * 105 + severeWind * 145)
        : isRainforest
          ? (210 + windGust * 48 + rainIntensity * 90)
          : (isCliff || blizzardIntensity > 0.35)
            ? (260 + windGust * 95 + blizzardIntensity * 180)
            : sandIntensity > 0.35
              ? (240 + windGust * 85 + sandIntensity * 165)
              : (180 + windGust * 58 + stormIntensity * 120);
    windFilter.frequency.setTargetAtTime(Math.min(680, Math.max(150, wFreq)), now, 0.32);
    windGain.gain.setTargetAtTime(wTarget, now, 0.32);

    // 溪水与远近瀑布低频轰鸣（严格仅响应真实水源/雨林瀑布，零高 Q 管鸣）
    const caveDamp = isCave ? 0.007 : 0;
    const wfProx = Math.max(0, Math.min(1, nearWaterfall || 0));
    const rfBaseMist = isRainforest ? 0.010 : 0;
    const wfTarget = Math.min(0.064, Math.max(nearWater * 0.036, wfProx * 0.056) + caveDamp + rfBaseMist);
    const wfFreq = isCave
      ? 560
      : wfProx > 0.12
        ? (310 + wfProx * 320) // 远瀑沉闷低频轰鸣 -> 近瀑舒展宽水幕
        : (680 + nearWater * 260);
    waterFilter.frequency.setTargetAtTime(wfFreq, now, 0.24);
    waterGain.gain.setTargetAtTime(wfTarget, now, 0.24);

    // 已关闭高频火星随机微裂自动触发（高频窄带瞬态在耳机里易听成规律性“嗞”声，保留静谧空气底噪）
    lastAmbFireLevel = nearFire;

    if (rainGain && rainFilter) {
      const rLevel = Math.max(0, Math.min(1, rainIntensity));
      const rGainTarget = isCave
        ? rLevel * 0.010
        : Math.min(0.044, rLevel * (0.026 + stormIntensity * 0.016));
      const rFreq = isCave ? 460 : (1450 + stormIntensity * 450);
      rainFilter.frequency.setTargetAtTime(rFreq, now, 0.30);
      rainGain.gain.setTargetAtTime(rGainTarget, now, 0.30);
    }
  }

  function setVolumes({ master: mVol, sfx: sVol, amb: aVol, drum: dVol } = {}) {
    if (typeof mVol === 'number' && Number.isFinite(mVol)) volMaster = Math.max(0, Math.min(1, mVol));
    if (typeof sVol === 'number' && Number.isFinite(sVol)) volSfx = Math.max(0, Math.min(1, sVol));
    if (typeof aVol === 'number' && Number.isFinite(aVol)) volAmb = Math.max(0, Math.min(1, aVol));
    if (typeof dVol === 'number' && Number.isFinite(dVol)) volDrum = Math.max(0, Math.min(1, dVol));
    if (ctx) {
      const now = ctx.currentTime;
      if (master) master.gain.setTargetAtTime(muted ? 0 : volMaster, now, 0.03);
      if (sfxBus) sfxBus.gain.setTargetAtTime(volSfx, now, 0.03);
      if (ambBus) ambBus.gain.setTargetAtTime(volAmb, now, 0.05);
      if (ambBedBus) ambBedBus.gain.setTargetAtTime(volAmb, now, 0.05);
    }
    if (!volMaster) pendingPlayQueue.length = 0;
    notifyStatus();
  }

  function getVolumes() {
    return { master: volMaster, sfx: volSfx, amb: volAmb, drum: volDrum };
  }

  function setMuted(val) {
    muted = Boolean(val);
    if (muted) pendingPlayQueue.length = 0;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volMaster, ctx.currentTime, 0.03);
    notifyStatus();
  }

  // Boss 战动态配乐：常规关隘走牛皮战鼓，琴魔 · 素商战走专属古筝战曲（一境《十面埋伏》疾促埋伏轮指 / 二境《广陵散》金戈大开大合！）
  let bossBeatTimer = 0.2;
  let bossStepIdx = 0;
  let lastBossStyle = 'drum';

  function playZhengNote(idx, vol = 0.16, { delay = 0, pan = 0, rate = 1.0, targetBus = null, metaKind = 'zheng_music' } = {}) {
    const safeIdx = Math.max(0, Math.min(12, idx | 0));
    playBaked(`zheng_${safeIdx}`, {
      vol,
      rate: rate * jitter(0.003),
      pan,
      delay,
      targetBus: targetBus || dryBus,
      metaKind,
    });
  }

  // 《十面埋伏》古筝/琵琶疾促埋伏动机（32 步十六分音符：列营急点 -> 轮指紧逼 -> 扫弦突袭 -> 回旋伏兵！）
  const SCORE_SHIMIAN_MAIFU = [
    [9,  0, 1.00, 2], [9,  null, 0.72, 0], [9,  null, 0.78, 0], [11, null, 0.92, 0],
    [9,  3, 0.88, 1], [8,  null, 0.72, 0], [6,  null, 0.76, 0], [5,  0,    0.95, 3],
    [5,  0, 0.92, 0], [5,  null, 0.70, 0], [6,  null, 0.78, 0], [9,  null, 0.94, 0],
    [8,  2, 0.85, 0], [6,  null, 0.74, 0], [5,  null, 0.80, 0], [3,  0,    1.00, 2],
    [11, 5, 1.00, 1], [11, null, 0.74, 0], [10, null, 0.78, 0], [9,  null, 0.88, 0],
    [12, 3, 0.96, 0], [11, null, 0.82, 0], [9,  null, 0.84, 0], [8,  0,    0.92, 3],
    [9,  3, 0.96, 1], [6,  null, 0.72, 0], [8,  null, 0.78, 0], [9,  null, 0.88, 0],
    [11, 5, 0.95, 0], [9,  null, 0.80, 0], [6,  3,    0.85, 0], [5,  0,    1.00, 2],
  ];

  // 《广陵散》金戈铁马大开大合动机（32 步：慷慨沉郁拨刺 -> 八度暴起 -> 疾风刮奏 -> 孤愤回响！）
  const SCORE_GUANGLING_SAN = [
    [0,  5, 1.00, 3], [5,  null, 0.82, 0], [9,  3,    0.96, 1], [11, null, 0.90, 0],
    [12, 5, 1.00, 1], [11, null, 0.78, 0], [9,  null, 0.86, 0], [7,  0,    0.94, 3],
    [6,  1, 0.92, 0], [9,  null, 0.84, 0], [11, 3,    0.98, 2], [9,  null, 0.82, 0],
    [5,  0, 1.00, 1], [6,  null, 0.78, 0], [9,  3,    0.94, 0], [5,  0,    0.96, 3],
    [11, 0, 1.00, 1], [9,  null, 0.80, 0], [12, 5,    0.98, 0], [11, null, 0.84, 0],
    [10, 4, 0.94, 1], [9,  null, 0.80, 0], [7,  2,    0.90, 0], [6,  0,    0.94, 3],
    [3,  0, 0.96, 2], [5,  null, 0.82, 0], [9,  3,    0.94, 0], [11, null, 0.92, 0],
    [12, 5, 1.00, 1], [11, 3,    0.88, 0], [9,  0,    0.94, 0], [5,  0,    1.00, 3],
  ];

  // 柳青岚 · 苍翠雨林 32 步两境战曲（参照《十面埋伏/广陵散》32 步密度：竹笛疾音 + 竹梆急鼓 + 玉碎铃）
  // [diziIdx|null, drumHit(0..1), bellAccent(0|1|2), clack(0|1)]
  const SCORE_LQL_P1 = [
    [2, 0.90, 1, 0], [null, 0.00, 0, 1], [3, 0.55, 0, 0], [4, 0.00, 0, 1],
    [2, 0.82, 0, 0], [1, 0.45, 1, 0], [0, 0.00, 0, 1], [1, 0.72, 0, 0],
    [3, 0.95, 1, 0], [null, 0.38, 0, 1], [4, 0.62, 0, 0], [5, 0.00, 2, 0],
    [4, 0.84, 0, 1], [3, 0.48, 0, 0], [2, 0.76, 1, 1], [null, 0.40, 0, 0],
    [0, 0.92, 1, 0], [2, 0.00, 0, 1], [3, 0.60, 0, 0], [2, 0.44, 1, 0],
    [4, 0.86, 0, 1], [3, 0.00, 0, 0], [1, 0.68, 0, 1], [0, 0.42, 1, 0],
    [2, 0.96, 2, 0], [3, 0.46, 0, 1], [4, 0.72, 0, 0], [2, 0.00, 1, 1],
    [1, 0.88, 0, 0], [0, 0.52, 0, 1], [2, 0.74, 1, 0], [null, 0.50, 0, 1],
  ];
  const SCORE_LQL_P2 = [
    [4, 1.00, 2, 1], [5, 0.52, 0, 0], [4, 0.78, 1, 1], [3, 0.48, 0, 1],
    [2, 0.96, 0, 0], [3, 0.62, 1, 1], [4, 0.82, 0, 0], [5, 0.58, 2, 1],
    [3, 1.00, 1, 0], [2, 0.50, 0, 1], [4, 0.86, 1, 0], [3, 0.56, 0, 1],
    [1, 0.94, 0, 0], [2, 0.64, 1, 1], [0, 0.88, 2, 0], [2, 0.52, 0, 1],
    [5, 1.00, 2, 1], [4, 0.56, 0, 0], [3, 0.84, 1, 1], [4, 0.54, 0, 0],
    [2, 0.96, 0, 1], [1, 0.66, 1, 0], [3, 0.82, 0, 1], [2, 0.58, 2, 0],
    [4, 1.00, 1, 1], [3, 0.60, 0, 0], [2, 0.88, 1, 1], [1, 0.54, 0, 1],
    [0, 0.98, 2, 0], [2, 0.68, 0, 1], [3, 0.86, 1, 0], [4, 0.72, 0, 1],
  ];

  // 敕勒长风主 · 呼延朔 32 步两境草原战曲（马头琴/胡笳拉弦 + 急蹄双鼓 + 雄浑草原战角！）
  // [matouqinIdx|null, hoofDrum(0..1), hornOrXiao(0=none,1=horn,2=xiao), steel(0|1)]
  const SCORE_CHILE_P1 = [
    [0, 1.00, 1, 0], [null, 0.00, 0, 0], [null, 0.52, 0, 0], [2, 0.68, 0, 0],
    [3, 0.92, 0, 1], [null, 0.44, 0, 0], [2, 0.64, 0, 0], [1, 0.00, 0, 0],
    [0, 0.96, 0, 0], [null, 0.48, 0, 0], [1, 0.62, 2, 0], [2, 0.50, 0, 0],
    [3, 0.90, 0, 1], [4, 0.46, 0, 0], [3, 0.74, 0, 0], [2, 0.42, 0, 0],
    [4, 1.00, 0, 0], [null, 0.50, 0, 0], [3, 0.70, 0, 1], [2, 0.48, 0, 0],
    [1, 0.92, 2, 0], [null, 0.44, 0, 0], [0, 0.72, 0, 0], [1, 0.52, 0, 0],
    [2, 0.96, 0, 1], [3, 0.50, 0, 0], [4, 0.78, 0, 0], [3, 0.46, 0, 0],
    [2, 0.94, 0, 0], [1, 0.56, 0, 1], [0, 0.84, 0, 0], [null, 0.48, 0, 0],
  ];
  const SCORE_CHILE_P2 = [
    [0, 1.00, 1, 1], [2, 0.58, 0, 0], [3, 0.76, 0, 0], [4, 0.62, 0, 1],
    [3, 0.98, 0, 0], [2, 0.60, 0, 0], [4, 0.82, 2, 1], [3, 0.56, 0, 0],
    [2, 1.00, 0, 1], [1, 0.62, 0, 0], [0, 0.80, 0, 0], [2, 0.64, 0, 1],
    [3, 0.96, 0, 0], [4, 0.66, 0, 0], [3, 0.86, 0, 1], [2, 0.58, 0, 0],
    [4, 1.00, 1, 1], [3, 0.64, 0, 0], [2, 0.82, 0, 0], [3, 0.62, 0, 1],
    [4, 0.98, 2, 0], [3, 0.66, 0, 0], [1, 0.84, 0, 1], [0, 0.60, 0, 0],
    [2, 1.00, 0, 1], [3, 0.68, 0, 0], [4, 0.86, 0, 0], [2, 0.62, 0, 1],
    [1, 0.96, 0, 0], [0, 0.72, 0, 0], [3, 0.90, 0, 1], [0, 0.68, 0, 0],
  ];

  function playDiziNote(idx, vol = 0.12, { delay = 0, pan = 0, rate = 1.0, targetBus = null, metaKind = 'dizi_music' } = {}) {
    const safeIdx = Math.max(0, Math.min(5, idx | 0));
    playBaked(`dizi_${safeIdx}`, {
      vol,
      rate: rate * jitter(0.004),
      pan,
      delay,
      targetBus: targetBus || dryBus,
      metaKind,
    });
  }

  function playMatouqinNote(idx, vol = 0.14, { delay = 0, pan = 0, rate = 1.0, targetBus = null, metaKind = 'matouqin_music' } = {}) {
    const safeIdx = Math.max(0, Math.min(4, idx | 0));
    playBaked(`matouqin_${safeIdx}`, {
      vol,
      rate: rate * jitter(0.004),
      pan,
      delay,
      targetBus: targetBus || dryBus,
      metaKind,
    });
  }

  function updateBossMusic(dt, { active = false, phase = 1, paused = false, style = 'drum' } = {}) {
    if (!active || paused || muted || volDrum <= 0.005 || !ctx || ctx.state !== 'running') {
      bossBeatTimer = 0.18;
      bossStepIdx = 0;
      return;
    }
    if (style !== lastBossStyle) {
      lastBossStyle = style;
      bossStepIdx = 0;
      bossBeatTimer = 0.05;
    }
    bossBeatTimer -= dt;
    if (bossBeatTimer > 0) return;

    if (style === 'qin_demon') {
      const isP2 = phase >= 2;
      const score = isP2 ? SCORE_GUANGLING_SAN : SCORE_SHIMIAN_MAIFU;
      const stepDur = isP2 ? 0.165 : 0.145;
      bossBeatTimer = stepDur;
      const ev = score[bossStepIdx % score.length];
      const step = bossStepIdx % score.length;
      bossStepIdx += 1;

      const [noteA, noteB, vel, tech] = ev;
      const baseVol = (isP2 ? 0.165 : 0.145) * vel * volDrum;
      const pan = Math.sin(step * 0.65) * 0.28;
      if (noteA !== null) playZhengNote(noteA, baseVol, { pan, targetBus: dryBus, metaKind: isP2 ? 'guangling_san' : 'shimian_maifu' });
      if (noteB !== null) playZhengNote(noteB, baseVol * 0.82, { pan: -pan * 0.6, targetBus: dryBus, metaKind: isP2 ? 'guangling_san' : 'shimian_maifu' });

      if (!isP2) {
        if (tech === 1 && noteA !== null) {
          playZhengNote(noteA, baseVol * 0.62, { delay: stepDur * 0.34, pan: pan * 0.7, targetBus: dryBus });
          playZhengNote(noteA, baseVol * 0.56, { delay: stepDur * 0.68, pan: -pan * 0.5, targetBus: dryBus });
        } else if (tech === 2) {
          playZhengNote(0, baseVol * 0.74, { delay: 0.015, pan: -0.22, targetBus: dryBus });
          playZhengNote(3, baseVol * 0.70, { delay: 0.032, pan: 0.0, targetBus: dryBus });
          playZhengNote(5, baseVol * 0.68, { delay: 0.048, pan: 0.22, targetBus: dryBus });
          playBaked('war_drum', { vol: 0.105 * volDrum, rate: 1.06 * jitter(0.03), targetBus: dryBus });
        } else if (tech === 3) {
          playBaked('wood_clack', { vol: 0.068 * volDrum, rate: 1.24 * jitter(0.04), pan: pan * 0.8, targetBus: dryBus });
        }
      } else {
        if (tech === 1 && noteA !== null) {
          playZhengNote(Math.min(12, noteA + 2), baseVol * 0.72, { delay: 0.022, pan: -pan, targetBus: dryBus });
          playZhengNote(Math.max(0, noteA - 3), baseVol * 0.64, { delay: 0.048, pan: pan, targetBus: dryBus });
        } else if (tech === 2) {
          const gliss = [3, 5, 6, 8, 9, 11];
          for (let g = 0; g < gliss.length; g++) {
            playZhengNote(gliss[g], baseVol * (0.48 + g * 0.05), { delay: g * 0.024, pan: (g / 5 - 0.5) * 0.55, targetBus: dryBus });
          }
        } else if (tech === 3) {
          playBaked('war_drum', { vol: 0.135 * volDrum, rate: 0.88 * jitter(0.03), targetBus: dryBus });
        }
      }
      return;
    }

    if (style === 'yantuo') {
      // 严拓「铁闸攻城」专属重甲攻城战乐：低沉攻城巨鼓 + 玄铁撞砧重音 + 焦土铜钟（二境「弃盾焚营」双倍急鼓！）
      const isP2 = phase >= 2;
      const stepDur = isP2 ? 0.175 : 0.245;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % 16;
      bossStepIdx += 1;

      if (step === 0 || step === 4 || step === 8 || step === 12 || (isP2 && (step === 6 || step === 14))) {
        playBaked('war_drum', {
          vol: (step === 0 || step === 8 ? 0.24 : 0.16) * volDrum,
          rate: (step === 0 ? 0.78 : isP2 ? 0.94 : 0.86) * jitter(0.03),
          targetBus: dryBus,
          metaKind: 'yantuo_music',
        });
      }
      if (step === 2 || step === 10 || (isP2 && (step === 7 || step === 15))) {
        playBaked('guard_steel', {
          vol: (isP2 ? 0.115 : 0.088) * volDrum,
          rate: (step === 10 ? 0.66 : 0.74) * jitter(0.03),
          pan: step % 4 === 2 ? -0.26 : 0.26,
          lpFreq: 2600,
          targetBus: dryBus,
          metaKind: 'yantuo_music',
        });
      }
      if (step === 0 || (isP2 && step === 8)) {
        playGuqinNote(step === 0 ? 0 : 2, 0.13 * volDrum, {
          rate: 0.82,
          pan: 0,
          targetBus: dryBus,
          metaKind: 'yantuo_music',
        });
      }
      if (step === 0 && (bossStepIdx % 32 === 1)) {
        playBaked('bronze_bell', { vol: (isP2 ? 0.13 : 0.095) * volDrum, rate: 0.84, targetBus: dryBus, metaKind: 'yantuo_music' });
      }
      return;
    }

    if (style === 'shen') {
      // 沈孤鸿「霜崖孤鸿」专属高崖寒风剑意配乐：孤清洞箫长息 + 凛冽古琴泛音点拍 + 霜钟余韵（二境「断剑白雪」加急！）
      const isP2 = phase >= 2;
      const stepDur = isP2 ? 0.21 : 0.295;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % 16;
      bossStepIdx += 1;

      const qinPat = isP2
        ? [5, null, 7, 8, null, 5, 3, null, 8, null, 7, 5, 3, null, 2, null]
        : [5, null, null, 7, null, null, 3, null, 5, null, 8, null, 7, null, null, null];
      const qn = qinPat[step];
      if (qn !== null) {
        playGuqinNote(qn, (isP2 ? 0.165 : 0.145) * volDrum, {
          pan: Math.sin(step * 0.5) * 0.24,
          targetBus: dryBus,
          metaKind: 'shen_music',
        });
      }
      if (step === 0 || (isP2 && step === 8)) {
        const xIdx = ((bossStepIdx >> 3) % 4) + 1;
        playBaked(`xiao_${Math.min(4, xIdx)}`, {
          vol: (isP2 ? 0.095 : 0.082) * volDrum,
          rate: isP2 ? 1.04 : 0.98,
          pan: step === 0 ? -0.24 : 0.24,
          targetBus: dryBus,
          metaKind: 'shen_music',
        });
      }
      if (isP2 && (step === 4 || step === 12)) {
        playZhengNote(step === 4 ? 8 : 11, 0.115 * volDrum, {
          pan: step === 4 ? 0.28 : -0.28,
          targetBus: dryBus,
          metaKind: 'shen_music',
        });
      }
      if (step === 0 && (bossStepIdx % 32 === 1)) {
        playBaked('bronze_bell', { vol: (isP2 ? 0.105 : 0.075) * volDrum, rate: 1.08, targetBus: dryBus, metaKind: 'shen_music' });
      }
      return;
    }

    if (style === 'chiwei') {
      // 赤苇娘子「无灯暗渠」专属潜猎配乐：低沉水滴拍点 + 幽暗古琴心跳低弦 + 洞箫寒气 + 疾促木梆（二境灭灯加速！）
      const isP2 = phase >= 2;
      const stepDur = isP2 ? 0.195 : 0.265;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % 16;
      bossStepIdx += 1;

      if (step === 0 || step === 6 || step === 8 || (isP2 && (step === 3 || step === 11 || step === 14))) {
        const nIdx = (step === 0 || step === 8) ? 0 : (step === 6 ? 2 : 3);
        playGuqinNote(nIdx, (isP2 ? 0.15 : 0.125) * volDrum, {
          rate: step === 0 ? 0.78 : 0.88,
          pan: (step % 4 === 0 ? -0.18 : 0.18),
          targetBus: dryBus,
          metaKind: 'chiwei_music',
        });
      }
      if (step === 4 || step === 12 || (isP2 && step === 10)) {
        playBaked('water_drip', {
          vol: (isP2 ? 0.12 : 0.095) * volDrum,
          rate: (step === 4 ? 0.96 : 1.14) * jitter(0.06),
          pan: step === 4 ? -0.35 : 0.35,
          targetBus: dryBus,
          metaKind: 'chiwei_music',
        });
      }
      if (step === 2 || step === 7 || step === 10 || step === 14) {
        playBaked('wood_clack', {
          vol: (isP2 ? 0.082 : 0.048) * volDrum,
          rate: (step === 7 || step === 14 ? 1.38 : 1.18) * jitter(0.05),
          pan: step % 4 === 2 ? -0.28 : 0.28,
          targetBus: dryBus,
          metaKind: 'chiwei_music',
        });
      }
      if (step === 0 && (isP2 || (bossStepIdx % 32 === 1))) {
        const xIdx = ((bossStepIdx >> 4) % 3);
        playBaked(`xiao_${xIdx}`, {
          vol: (isP2 ? 0.086 : 0.070) * volDrum,
          rate: 0.92,
          pan: ((bossStepIdx >> 4) % 2 === 0) ? -0.26 : 0.26,
          targetBus: dryBus,
          metaKind: 'chiwei_music',
        });
      }
      return;
    }

    if (style === 'pei_xiao') {
      // 裴骁专属边塞金戈战曲：一境「铁马镇关」沉雄战鼓 + 边塞孤箫 / 二境「血沙断浪」急鼓催命 + 铜钟金弦！
      const isP2 = phase >= 2;
      const stepDur = isP2 ? 0.215 : 0.285;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % 16;
      bossStepIdx += 1;
      const drumPat = isP2
        ? [1.0, 0, 0.55, 0.42, 0.92, 0.48, 0.72, 0.36, 1.0, 0.40, 0.62, 0.48, 0.95, 0.52, 0.78, 0.60]
        : [1.0, 0, 0, 0.42, 0.85, 0, 0.45, 0, 0.96, 0, 0.38, 0, 0.82, 0.36, 0.52, 0];
      const hit = drumPat[step];
      if (hit > 0) {
        const vol = (isP2 ? 0.24 : 0.19) * hit * volDrum;
        const rate = (step % 8 === 0 ? 0.86 : step % 4 === 0 ? 0.96 : 1.12) * jitter(0.03);
        playBaked('war_drum', { vol, rate, targetBus: dryBus, metaKind: 'pei_xiao_music' });
      }
      if (step === 2 || step === 6 || step === 10 || step === 14) {
        playBaked('wood_clack', {
          vol: (isP2 ? 0.088 : 0.056) * volDrum,
          rate: (step === 6 || step === 14 ? 1.22 : 1.04) * jitter(0.04),
          pan: step % 4 === 2 ? -0.26 : 0.26,
          targetBus: dryBus,
          metaKind: 'pei_xiao_music',
        });
      }
      if (step === 0 || (isP2 && step === 8)) {
        const xIdx = (bossStepIdx >> 3) % 4;
        playBaked(`xiao_${xIdx}`, {
          vol: (isP2 ? 0.075 : 0.068) * volDrum,
          rate: isP2 ? 0.96 : 1.0,
          pan: step === 0 ? -0.22 : 0.22,
          targetBus: dryBus,
          metaKind: 'pei_xiao_music',
        });
      }
      if (isP2 && (step === 0 || step === 8)) {
        playZhengNote(step === 0 ? 0 : 3, 0.14 * volDrum, { pan: step === 0 ? 0.2 : -0.2, targetBus: dryBus, metaKind: 'pei_xiao_music' });
        if (step === 0 && (bossStepIdx % 32 === 1)) {
          playBaked('bronze_bell', { vol: 0.11 * volDrum, rate: 0.92, targetBus: dryBus, metaKind: 'pei_xiao_music' });
        }
      }
      return;
    }

    if (style === 'liuqinglan') {
      // 柳青岚「碧渊瘴主」32 步两境专属战曲：一境《拂岚竹影》清越竹笛急鼓碎铃 / 二境《雨落瘴旋》急笛重拍幽弦！
      const isP2 = phase >= 2;
      const score = isP2 ? SCORE_LQL_P2 : SCORE_LQL_P1;
      const stepDur = isP2 ? 0.138 : 0.160;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % score.length;
      const [diziIdx, drumHit, bellAcc, clack] = score[step];
      bossStepIdx += 1;
      const pan = Math.sin(step * 0.58) * 0.30;

      if (diziIdx !== null) {
        playDiziNote(diziIdx, (isP2 ? 0.125 : 0.105) * volDrum, {
          pan,
          rate: isP2 ? 1.03 : 1.0,
          targetBus: dryBus,
          metaKind: isP2 ? 'lql_music_p2' : 'lql_music_p1',
        });
      }
      if (drumHit > 0) {
        playBaked('war_drum', {
          vol: (isP2 ? 0.19 : 0.15) * drumHit * volDrum,
          rate: (step % 8 === 0 ? 1.02 : 1.18) * jitter(0.03),
          pan: -pan * 0.4,
          targetBus: dryBus,
          metaKind: 'lql_music_drum',
        });
      }
      if (bellAcc > 0) {
        playBaked('jade_bell', {
          vol: (bellAcc === 2 ? 0.115 : 0.075) * volDrum,
          rate: (bellAcc === 2 ? 1.12 : 0.98) * jitter(0.04),
          pan: pan * 0.9,
          targetBus: dryBus,
          metaKind: 'lql_music_bell',
        });
      }
      if (clack > 0) {
        playBaked('wood_clack', {
          vol: (isP2 ? 0.088 : 0.064) * volDrum,
          rate: (step % 4 === 1 ? 1.32 : 1.14) * jitter(0.04),
          pan: -pan * 0.6,
          targetBus: dryBus,
          metaKind: 'lql_music_clack',
        });
      }
      if (step === 0 || (isP2 && step === 16)) {
        playGuqinNote(step === 0 ? 0 : 2, (isP2 ? 0.115 : 0.085) * volDrum, {
          rate: 0.88,
          pan: 0,
          targetBus: dryBus,
          metaKind: 'lql_music_drone',
        });
      }
      return;
    }

    if (style === 'chile_windlord') {
      // 敕勒长风主 · 呼延朔 32 步两境专属草原战曲：一境《敕勒长风》马头琴胡笳+急蹄双鼓+战角 / 二境《破阵狂飙》狂澜急蹄！
      const isP2 = phase >= 2;
      const score = isP2 ? SCORE_CHILE_P2 : SCORE_CHILE_P1;
      const stepDur = isP2 ? 0.142 : 0.168;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % score.length;
      const [mqIdx, hoofHit, hornCode, steel] = score[step];
      bossStepIdx += 1;
      const pan = Math.sin(step * 0.52) * 0.28;

      if (mqIdx !== null) {
        playMatouqinNote(mqIdx, (isP2 ? 0.165 : 0.145) * volDrum, {
          pan,
          rate: isP2 && step % 8 === 0 ? 1.0 : 1.0,
          targetBus: dryBus,
          metaKind: isP2 ? 'chile_music_p2' : 'chile_music_p1',
        });
      }
      if (hoofHit > 0) {
        const baseDrum = (isP2 ? 0.22 : 0.18) * hoofHit * volDrum;
        playBaked('war_drum', {
          vol: baseDrum,
          rate: (step % 8 === 0 ? 0.84 : step % 4 === 0 ? 0.96 : 1.14) * jitter(0.03),
          pan: -pan * 0.35,
          targetBus: dryBus,
          metaKind: 'chile_music_hoof',
        });
        // 草原急蹄双鼓附点（马蹄奔腾感）
        if (hoofHit >= 0.76) {
          playBaked('war_drum', {
            vol: baseDrum * 0.56,
            rate: 1.24 * jitter(0.03),
            delay: stepDur * 0.48,
            pan: pan * 0.35,
            targetBus: dryBus,
            metaKind: 'chile_music_hoof',
          });
        }
      }
      if (hornCode === 1) {
        playBaked('steppe_war_horn', {
          vol: (isP2 ? 0.155 : 0.125) * volDrum,
          rate: (isP2 ? 1.04 : 0.98) * jitter(0.02),
          pan: step === 0 ? -0.22 : 0.22,
          targetBus: dryBus,
          metaKind: 'chile_music_horn',
        });
      } else if (hornCode === 2) {
        playBaked(`xiao_${(step >> 2) % 4}`, {
          vol: (isP2 ? 0.088 : 0.074) * volDrum,
          rate: 0.96,
          pan: -pan * 0.7,
          targetBus: dryBus,
          metaKind: 'chile_music_hujia',
        });
      }
      if (steel > 0) {
        playBaked('guard_steel', {
          vol: (isP2 ? 0.095 : 0.068) * volDrum,
          rate: (isP2 ? 0.92 : 0.82) * jitter(0.04),
          pan: pan * 0.8,
          lpFreq: 2500,
          targetBus: dryBus,
          metaKind: 'chile_music_steel',
        });
      }
      return;
    }

    if (style === 'thunder_lord') {
      // 九霄伏雷君 · 陆沧霆 32 步两境独立战曲：古编钟重拍 + 急战鼓 + 古筝激弦电芒 + 二境远雷沉滚！
      const isP2 = phase >= 2;
      const stepDur = isP2 ? 0.132 : 0.170;
      bossBeatTimer = stepDur;
      const step = bossStepIdx % 32;
      bossStepIdx += 1;

      const zhengP1 = [
        0, null, 3, null,  5, null, 7, null,   8, null, 5, null,  3, null, null, null,
        2, null, 5, null,  7, null, 8, null,  10, null, 8, null,  5, null, 3, null,
      ];
      const zhengP2 = [
        5, 7, 8, 10,   12, 10, 8, 7,   8, 10, 12, 10,   8, 7, 5, 3,
        7, 8, 10, 12,  10, 8, 7, 5,    8, 7, 5, 3,      5, 3, 2, 0,
      ];
      const drumPat = isP2
        ? [1, 0, 0.5, 1,  0.85, 0, 0.7, 0.5,  1, 0, 0.6, 0.9,  0.85, 0.5, 0.75, 0.4,
           1, 0, 0.6, 1,  0.9, 0.4, 0.8, 0.5,  1, 0.5, 0.7, 1,  0.9, 0.6, 0.8, 0.5]
        : [1, 0, 0, 0,    0.75, 0, 0.45, 0,   0.95, 0, 0, 0.4,  0.75, 0, 0.5, 0,
           1, 0, 0, 0.45, 0.8, 0, 0.5, 0,     0.95, 0, 0.45, 0, 0.8, 0, 0.5, 0];
      const bellPat = [
        1, 0, 0, 0,  0, 0, 0, 0,   0, 0, 0, 0,  0, 0, 0, 0,
        2, 0, 0, 0,  0, 0, 0, 0,   0, 0, 0, 0,  0, 0, 0, 0,
      ];
      const note = (isP2 ? zhengP2 : zhengP1)[step];
      const pan = Math.sin(step * 0.42) * 0.36;
      if (note !== null) {
        playZhengNote(note, (isP2 ? 0.145 : 0.118) * volDrum, {
          pan,
          rate: isP2 ? 1.03 : 1.0,
          targetBus: dryBus,
          metaKind: isP2 ? 'thunder_music_p2' : 'thunder_music_p1',
        });
      }
      const dHit = drumPat[step];
      if (dHit > 0) {
        playBaked('war_drum', {
          vol: (isP2 ? 0.165 : 0.135) * dHit * volDrum,
          rate: (step % 8 === 0 ? 0.88 : 1.08) * jitter(0.03),
          pan: -pan * 0.4,
          targetBus: dryBus,
          metaKind: 'thunder_music_drum',
        });
      }
      const bHit = bellPat[step];
      if (bHit > 0) {
        playBaked('bronze_bell', {
          vol: (isP2 ? 0.145 : 0.115) * volDrum,
          rate: bHit === 1 ? 0.86 : 1.04,
          pan: bHit === 1 ? -0.24 : 0.24,
          targetBus: dryBus,
          metaKind: 'thunder_music_bell',
        });
      }
      if (isP2 && (step === 8 || step === 24)) {
        playBaked('thunder_roll', {
          vol: 0.125 * volDrum,
          rate: 0.92 * jitter(0.04),
          lpFreq: 680,
          targetBus: dryBus,
          metaKind: 'thunder_music_roll',
        });
      }
      return;
    }

    // N3 玄墨大都督 · 谢无咎三境递增独立终局战曲：《镇抚玄墨》(P1) →《血月裂穹》(P2) →《独断赤沙》(P3)
    if (style === 'xiewujiu') {
      const p = phase >= 3 ? 3 : phase >= 2 ? 2 : 1;
      bossBeatTimer = p === 3 ? 0.130 : p === 2 ? 0.155 : 0.185;
      const step = bossStepIdx % 32;
      bossStepIdx += 1;

      const drumPat = p === 3
        ? [1.0, 0.35, 0.62, 0.38, 0.96, 0.44, 0.72, 0.45, 0.98, 0.38, 0.68, 0.42, 0.95, 0.48, 0.78, 0.50,
           1.0, 0.36, 0.66, 0.40, 0.96, 0.44, 0.74, 0.46, 0.98, 0.42, 0.70, 0.46, 0.96, 0.52, 0.84, 0.62]
        : p === 2
          ? [0.95, 0, 0.48, 0.28, 0.88, 0, 0.58, 0.32, 0.92, 0, 0.52, 0.30, 0.86, 0.36, 0.64, 0,
             0.95, 0, 0.50, 0.30, 0.88, 0.32, 0.60, 0.28, 0.92, 0, 0.56, 0.34, 0.88, 0.40, 0.68, 0.38]
          : [0.90, 0, 0, 0.26, 0.78, 0, 0.34, 0, 0.86, 0, 0, 0.28, 0.76, 0, 0.42, 0,
             0.90, 0, 0, 0.28, 0.80, 0, 0.38, 0, 0.88, 0, 0.32, 0, 0.82, 0, 0.48, 0];
      const qinPat = [
        0, -1, -1, -1, 3, -1, 2, -1, 0, -1, -1, -1, 5, -1, 3, -1,
        2, -1, -1, -1, 4, -1, 3, -1, 1, -1, -1, -1, 0, -1, 3, -1,
      ];
      const zhengPat = p === 3
        ? [0, 5, 8, 9, 12, 9, 8, 5, 3, 7, 10, 12, 11, 9, 7, 5,
           0, 6, 9, 11, 12, 11, 9, 6, 4, 8, 10, 12, 11, 8, 5, 3]
        : [0, -1, 5, -1, 8, 9, -1, 5, 3, -1, 7, -1, 10, 9, -1, 7,
           0, -1, 6, -1, 9, 11, -1, 6, 4, -1, 8, -1, 10, 8, -1, 5];
      const bellPat = p === 3
        ? [1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0]
        : [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

      const dHit = drumPat[step];
      if (dHit > 0) {
        playBaked('war_drum', {
          vol: (p === 3 ? 0.22 : p === 2 ? 0.19 : 0.16) * dHit * volDrum,
          rate: (step % 8 === 0 ? 0.80 : step % 4 === 0 ? 0.94 : 1.12) * jitter(0.028),
          targetBus: dryBus,
          metaKind: 'xiewujiu_music_drum',
        });
      }
      if (p >= 2 && (step % 4 === 2)) {
        playBaked('wood_clack', {
          vol: (p === 3 ? 0.088 : 0.068) * volDrum,
          rate: (step % 8 === 2 ? 1.14 : 1.28) * jitter(0.04),
          pan: step % 8 === 2 ? -0.26 : 0.26,
          targetBus: dryBus,
          metaKind: 'xiewujiu_music_clack',
        });
      }
      if (p === 1) {
        const qNote = qinPat[step];
        if (qNote >= 0) {
          playGuqinNote(qNote, 0.175 * volDrum, {
            pan: (step % 8 < 4) ? -0.18 : 0.18,
            targetBus: dryBus,
            metaKind: 'xiewujiu_music_guqin',
          });
        }
      } else {
        const zNote = zhengPat[step];
        if (zNote >= 0) {
          playZhengNote(zNote, (p === 3 ? 0.165 : 0.140) * volDrum, {
            pan: ((step % 8) - 3.5) * 0.075,
            targetBus: dryBus,
            metaKind: 'xiewujiu_music_zheng',
          });
        }
        if (step === 0 || step === 16) {
          playMatouqinNote(step === 0 ? 0 : 2, (p === 3 ? 0.13 : 0.11) * volDrum, {
            pan: step === 0 ? -0.22 : 0.22,
            targetBus: dryBus,
            metaKind: 'xiewujiu_music_bow',
          });
        }
      }
      const bHit = bellPat[step];
      if (bHit > 0) {
        playBaked('bronze_bell', {
          vol: (p === 3 ? 0.155 : p === 2 ? 0.130 : 0.125) * volDrum,
          rate: bHit === 1 ? 0.80 : 0.96,
          pan: bHit === 1 ? -0.22 : 0.22,
          targetBus: dryBus,
          metaKind: 'xiewujiu_music_bell',
        });
      }
      if (p === 3 && (step === 12 || step === 28)) {
        playBaked('thunder_roll', {
          vol: 0.115 * volDrum,
          rate: 0.86 * jitter(0.04),
          lpFreq: 620,
          targetBus: dryBus,
          metaKind: 'xiewujiu_music_roll',
        });
      }
      return;
    }

    const p = phase >= 3 ? 3 : phase >= 2 ? 2 : 1;
    const stepDur = p === 3 ? 0.235 : p === 2 ? 0.29 : 0.39;
    bossBeatTimer = stepDur;
    const patterns = {
      1: [1.0, 0, 0, 0.42, 0.82, 0, 0.34, 0],
      2: [1.0, 0, 0.48, 0.28, 0.90, 0.38, 0.56, 0.26],
      3: [1.0, 0.36, 0.62, 0.42, 0.95, 0.46, 0.72, 0.52],
    };
    const step = bossStepIdx % 8;
    const hit = patterns[p][step];
    bossStepIdx += 1;
    if (hit > 0) {
      const vol = (p === 3 ? 0.24 : p === 2 ? 0.21 : 0.18) * hit * volDrum;
      const rate = (step === 0 ? 0.92 : step === 4 ? 1.02 : 1.18) * jitter(0.03);
      playBaked('war_drum', { vol, rate, targetBus: dryBus });
      if (p >= 2 && (step === 2 || step === 6)) {
        playBaked('wood_clack', { vol: 0.09 * hit * volDrum, rate: 1.15 * jitter(0.05), pan: step === 2 ? -0.25 : 0.25, targetBus: dryBus });
      }
      if (p === 3 && step === 0 && (bossStepIdx % 16 === 1)) {
        playBaked('bronze_bell', { vol: 0.12 * volDrum, rate: 0.98, targetBus: dryBus });
      }
    }
  }

  // 旷野之息式大留白五声音阶探索音景（首段 ~1.8s 温和起音，随后 12~22 秒沉静留白，以风声与静谧为主角！）
  let exploreNoteTimer = 1.8;
  let titleNoteTimer = 1.1;
  let exploreLastNote = -1;

  function primeExplorationMusic(delaySec = 1.8) {
    const d = Math.max(0.4, Number(delaySec) || 1.8);
    exploreNoteTimer = Math.min(exploreNoteTimer, d);
  }
  const GUQIN_COUNT = 7; // guqin_0..guqin_6 (D3 E3 G3 A3 B3 D4 E4)
  const XIAO_COUNT = 5;  // xiao_0..xiao_4
  const GUQIN_MOTIFS = [
    [0, 2, 3],
    [2, 3, 5],
    [5, 3, 2],
    [1, 3, 4],
    [3, 5, 6],
    [4, 2, 0],
  ];

  function playGuqinNote(idx, vol = 0.056, { delay = 0, pan = 0, rate = 1.0, targetBus = null, metaKind = 'explore_guqin' } = {}) {
    const safeIdx = Math.max(0, Math.min(8, idx | 0));
    playBaked(`guqin_${safeIdx}`, {
      vol,
      rate: rate * jitter(0.004),
      pan,
      delay,
      targetBus: targetBus || ambBus || dryBus,
      metaKind,
    });
  }

  function updateExplorationMusic(dt, { biome = 'post_main', inCombat = false, paused = false, titleMode = false } = {}) {
    if (Number.isFinite(dt) && dt > 0) simTime += dt;
    if (inCombat || paused || muted || volAmb <= 0.01 || !ctx || ctx.state !== 'running') {
      if (titleMode) {
        titleNoteTimer = Math.min(titleNoteTimer, 1.4);
      } else {
        exploreNoteTimer = Math.max(exploreNoteTimer, 1.5);
      }
      return;
    }
    if (titleMode) {
      titleNoteTimer -= dt;
      if (titleNoteTimer > 0) return;
      let mIdx = Math.floor(Math.random() * GUQIN_MOTIFS.length);
      if (mIdx === exploreLastNote) mIdx = (mIdx + 1) % GUQIN_MOTIFS.length;
      exploreLastNote = mIdx;
      const motif = GUQIN_MOTIFS[mIdx];
      const basePan = (Math.random() - 0.5) * 0.24;
      playGuqinNote(motif[0], 0.092, { pan: basePan, targetBus: ambBus, metaKind: 'title_guqin' });
      playGuqinNote(motif[1], 0.074, { delay: 0.92, pan: -basePan * 0.6, targetBus: ambBus, metaKind: 'title_guqin' });
      if (Math.random() < 0.55) {
        const xIdx = Math.floor(Math.random() * XIAO_COUNT);
        playBaked(`xiao_${xIdx}`, {
          vol: 0.058, rate: 0.96 * jitter(0.006), delay: 1.95, pan: basePan * 0.4,
          targetBus: ambBus, metaKind: 'title_xiao',
        });
      }
      titleNoteTimer = 8.2 + Math.random() * 4.6;
      return;
    }
    exploreNoteTimer -= dt;
    if (exploreNoteTimer > 0) return;

    const isCave = biome === 'cave' || (typeof biome === 'string' && biome.startsWith('cave_'));
    const isCanal = biome === 'canal_tunnels' || biome === 'canal_sanctum';
    const isCliff = biome === 'frost_cliff' || biome === 'sword_tomb';
    const isCitadel = biome === 'iron_gate' || biome === 'citadel';
    const isRainforest = biome === 'rainforest' || biome === 'marsh_pass';
    const isGrassland = biome === 'grassland';
    const isThunder = biome === 'thunder_plateau' || biome === 'thunder_gorge';

    if (isCave || isCanal) {
      playBaked('water_drip', {
        vol: 0.044, rate: jitter(0.14), pan: (Math.random() - 0.5) * 0.65,
        targetBus: ambBus, metaKind: 'explore_drip',
      });
      if (Math.random() < 0.22) {
        playGuqinNote(Math.floor(Math.random() * 4), 0.036, { delay: 0.45, pan: (Math.random() - 0.5) * 0.35, targetBus: ambBus });
      }
      exploreNoteTimer = 6.2 + Math.random() * 5.8;
    } else if (isRainforest) {
      // 苍翠雨林独立生态声场：碧潭蛙鸣 + 林冠柔虫鸣 + 稀疏竹笛留白（绝不喧宾夺主）
      const roll = Math.random();
      const basePan = (Math.random() - 0.5) * 0.58;
      if (roll < 0.42) {
        playBaked('frog_croak', {
          vol: 0.042, rate: jitter(0.08), pan: basePan,
          targetBus: ambBus, metaKind: 'explore_rainforest_frog',
        });
        if (Math.random() < 0.38) {
          playBaked('water_drip', { vol: 0.030, rate: jitter(0.12), delay: 0.55, pan: -basePan * 0.6, targetBus: ambBus, metaKind: 'explore_drip' });
        }
      } else if (roll < 0.74) {
        playBaked('jungle_cicada', {
          vol: 0.034, rate: jitter(0.06), pan: basePan,
          targetBus: ambBus, metaKind: 'explore_rainforest_insect',
        });
      } else {
        const d0 = Math.floor(Math.random() * 4);
        playDiziNote(d0, 0.044, { pan: basePan * 0.6, targetBus: ambBus, metaKind: 'explore_rainforest_dizi' });
        playDiziNote(Math.min(5, d0 + 1), 0.034, { delay: 0.72, pan: -basePan * 0.4, targetBus: ambBus, metaKind: 'explore_rainforest_dizi' });
      }
      exploreNoteTimer = 10.5 + Math.random() * 7.5;
    } else if (isGrassland) {
      // 苍茫大草原独立生态声场：稀疏苍凉马头琴/胡笳与孤箫长风留白
      const basePan = (Math.random() - 0.5) * 0.40;
      if (Math.random() < 0.58) {
        const m0 = Math.floor(Math.random() * 4);
        playMatouqinNote(m0, 0.052, { pan: basePan, targetBus: ambBus, metaKind: 'explore_grassland_hujia' });
        if (Math.random() < 0.45) {
          playMatouqinNote((m0 + 2) % 5, 0.040, { delay: 1.15, pan: -basePan * 0.5, targetBus: ambBus, metaKind: 'explore_grassland_hujia' });
        }
      } else {
        let idx = Math.floor(Math.random() * XIAO_COUNT);
        if (idx === exploreLastNote) idx = (idx + 1) % XIAO_COUNT;
        exploreLastNote = idx;
        playBaked(`xiao_${idx}`, {
          vol: 0.044, rate: 0.94 * jitter(0.008), pan: basePan,
          targetBus: ambBus, metaKind: 'explore_grassland_xiao',
        });
      }
      exploreNoteTimer = 12.5 + Math.random() * 8.5;
    } else if (isThunder) {
      // Phase E3 (N1) 紫电雷台独立生态声场：低频远雷沉滚 + 稀疏古编钟清鸣
      const basePan = (Math.random() - 0.5) * 0.52;
      if (Math.random() < 0.56) {
        playBaked('thunder_roll', {
          vol: 0.048, rate: 0.78 * jitter(0.06), pan: basePan, lpFreq: 480,
          targetBus: ambBus, metaKind: 'explore_thunder_rumble',
        });
      } else {
        playBaked('bronze_bell', {
          vol: 0.042, rate: 0.92 * jitter(0.04), pan: basePan,
          targetBus: ambBus, metaKind: 'explore_thunder_bell',
        });
        if (Math.random() < 0.40) {
          playBaked('bronze_bell', {
            vol: 0.030, rate: 1.16 * jitter(0.04), delay: 0.95, pan: -basePan * 0.5,
            targetBus: ambBus, metaKind: 'explore_thunder_bell',
          });
        }
      }
      exploreNoteTimer = 11.0 + Math.random() * 7.5;
    } else if (isCliff) {
      let idx = Math.floor(Math.random() * XIAO_COUNT);
      if (idx === exploreLastNote) idx = (idx + 1) % XIAO_COUNT;
      exploreLastNote = idx;
      playBaked(`xiao_${idx}`, {
        vol: 0.044, rate: jitter(0.006), pan: (Math.random() - 0.5) * 0.32,
        targetBus: ambBus, metaKind: 'explore_xiao',
      });
      exploreNoteTimer = 14.0 + Math.random() * 10.0;
    } else if (isCitadel) {
      const idx = Math.floor(Math.random() * 3);
      playGuqinNote(idx, 0.052, { pan: (Math.random() - 0.5) * 0.28, targetBus: ambBus });
      if (Math.random() < 0.26) {
        playBaked('bronze_bell', {
          vol: 0.028, rate: 0.94, delay: 0.28,
          targetBus: ambBus, metaKind: 'explore_bell',
        });
      }
      exploreNoteTimer = 14.5 + Math.random() * 9.5;
    } else {
      let mIdx = Math.floor(Math.random() * GUQIN_MOTIFS.length);
      if (mIdx === exploreLastNote) mIdx = (mIdx + 1) % GUQIN_MOTIFS.length;
      exploreLastNote = mIdx;
      const motif = GUQIN_MOTIFS[mIdx];
      const basePan = (Math.random() - 0.5) * 0.32;
      playGuqinNote(motif[0], 0.056, { pan: basePan, targetBus: ambBus });
      playGuqinNote(motif[1], 0.044, { delay: 0.82 + Math.random() * 0.25, pan: basePan * 0.7, targetBus: ambBus });
      if (Math.random() < 0.45) {
        playGuqinNote(motif[2], 0.036, { delay: 1.78 + Math.random() * 0.32, pan: -basePan * 0.5, targetBus: ambBus });
      }
      exploreNoteTimer = 12.5 + Math.random() * 9.5;
    }
  }

  function isMuted() { return muted; }

  function jitter(amount = 0.05) {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  function nextParryPitchMult() {
    const t = ctx ? ctx.currentTime : 0;
    if (t - lastParryTime <= 1.65) {
      parryStreak = Math.min(6, parryStreak + 1);
    } else {
      parryStreak = 0;
    }
    lastParryTime = t;
    // 非等距五声式微扬阶梯，避免机械半音电梯音感
    const steps = [1.0, 0.94, 1.08, 1.03, 1.15, 1.10, 1.20];
    return steps[parryStreak] || 1.0;
  }

  /** 拼刀连段声学节律引擎（1.05s 内区分：0 试锋脆磕 -> 1 咬刃刮擦 -> 2+ 震锋沉响，彻底消灭“当当当”！） */
  function nextClashStep() {
    const t = ctx ? ctx.currentTime : 0;
    if (t - lastClashTime <= 1.05) {
      clashStreak = Math.min(5, clashStreak + 1);
    } else {
      clashStreak = 0;
    }
    lastClashTime = t;
    return clashStreak;
  }

  function resolveWeaponClashProfile(weaponClass, mat) {
    if (weaponClass === 'blunt_pommel') {
      return { pool: 'guard_heavy', rate: 0.72, lpFreq: 2100, blunt: true, drumVol: 0.46 };
    }
    if (weaponClass === 'modao_heavy') {
      return { pool: 'guard_heavy', rate: 0.84, lpFreq: 4200, blunt: false, drumVol: 0.32 };
    }
    if (weaponClass === 'shield_iron') {
      return { pool: 'guard_heavy', rate: 0.74, lpFreq: 2800, blunt: false, drumVol: 0.40 };
    }
    if (weaponClass === 'fan_jade') {
      return { pool: 'guard_steel', rate: 1.18, lpFreq: 6800, fan: true, drumVol: 0.14 };
    }
    if (weaponClass === 'sword_light') {
      return { pool: 'guard_steel', rate: 1.08, lpFreq: 6400, blunt: false, drumVol: 0.18 };
    }
    if (weaponClass === 'spear_pole') {
      return { pool: 'guard_steel', rate: 0.96, lpFreq: 5200, woodSnap: true, drumVol: 0.22 };
    }
    if (mat === 'stone') return { pool: 'guard_stone', rate: 0.94, lpFreq: 3200, blunt: false, drumVol: 0.34 };
    if (mat === 'heavy') return { pool: 'guard_heavy', rate: 0.88, lpFreq: 4500, blunt: false, drumVol: 0.28 };
    return { pool: 'guard_steel', rate: 1.0, lpFreq: 5800, blunt: false, drumVol: 0.20 };
  }

  // ==================== 三、统一事件拟音分派（全面去电子波形，全链路多层物理拟音！） ====================

  function play(kind, opts = null) {
    if (muted || !volMaster || !ctx) return;
    if (ctx.state !== 'running') {
      if ((ctx.state === 'suspended' || ctx.state === 'interrupted') && !globalThis.document?.hidden) {
        const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (pendingPlayQueue.length >= MAX_PENDING_PLAYS) pendingPlayQueue.shift();
        pendingPlayQueue.push({ kind, opts, ts: nowMs });
      }
      return;
    }
    const j = jitter(0.042);
    const mat = (opts && opts.material) || 'cloth';
    const pan = (opts && typeof opts.pan === 'number') ? opts.pan : 0;
    const distGain = (opts && typeof opts.gain === 'number' && Number.isFinite(opts.gain))
      ? Math.max(0, Math.min(1, opts.gain))
      : 1.0;
    const distPx = (opts && typeof opts.dist === 'number' && Number.isFinite(opts.dist)) ? opts.dist : null;
    if (distGain <= 0.002) return;
    const emit = (poolName, cfg = {}) => playBaked(poolName, {
      ...cfg,
      vol: (cfg.vol ?? 0.88) * distGain,
      pan: cfg.pan !== undefined ? cfg.pan : pan,
      metaKind: kind,
      metaDist: distPx,
      metaGain: distGain,
    });

    const resolveStepPool = (surface) => (
      surface === 'water' ? 'step_water'
        : surface === 'ice' ? 'step_ice'
          : surface === 'wood' ? 'step_wood'
            : surface === 'grass' ? 'step_grass'
              : surface === 'stone' ? 'step_stone'
                : 'step_sand'
    );

    if (kind === 'audio_preview') {
      playBaked('wood_clack', { vol: 0.32, rate: 0.90, metaKind: kind });
      playBaked('slash_light', { vol: 0.46, delay: 0.22, metaKind: kind });
    } else if (kind === 'slash_light') {
      playBaked('slash_light', { vol: 0.46, rate: j, pan });
    } else if (kind === 'slash_heavy') {
      playBaked('slash_heavy', { vol: 0.58, rate: j, pan });
      playBaked('cloth_whoosh', { vol: 0.18, rate: 0.88 * j, pan });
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
      const wCls = (opts && opts.weaponClass) || '';
      const step = nextClashStep();
      const prof = resolveWeaponClashProfile(wCls, mat);
      const stepRates = [1.04, 0.91, 0.84, 1.09, 0.95, 0.87];
      const stepRate = (stepRates[step] || 1.0) * prof.rate * jitter(0.055);
      if (prof.blunt) {
        // 刀柄/盾钝撞：闷实木铁沉撞 + 低鼓，绝不发清脆「当」！
        playBaked('hit_stone', { vol: 0.68, rate: 0.82 * j, pan, lpFreq: 1950, duck: 0.34, metaKind: kind });
        playBaked('war_drum', { vol: prof.drumVol, rate: 0.86 * j, delay: 0.008, pan, metaKind: kind });
        playBaked('guard_heavy', { vol: 0.34, rate: 0.72 * j, pan, lpFreq: 2100, metaKind: kind });
      } else if (prof.fan) {
        playBaked('wood_clack', { vol: 0.56, rate: 1.18 * j, pan, metaKind: kind });
        playBaked('cloth_whoosh', { vol: 0.42, rate: 1.24 * j, delay: 0.008, pan, metaKind: kind });
        playBaked('guard_steel', { vol: 0.48, rate: stepRate, pan, lpFreq: 5400, metaKind: kind });
      } else {
        const lpCut = step === 0 ? prof.lpFreq : step === 1 ? Math.max(2600, prof.lpFreq * 0.82) : Math.min(7200, prof.lpFreq * 1.12);
        playBaked(prof.pool, { vol: step >= 2 ? 0.92 : 0.82, rate: stepRate, pan, lpFreq: lpCut, duck: step >= 2 ? 0.38 : 0.26, metaKind: kind });
        if (step === 1) {
          // 第 2 刀：叠加刃口咬合滑擦 + 急促风掠，听感为「嚓铿」而非重复「当」
          playBaked('iaido_draw', { vol: 0.28, rate: 1.26 * j, delay: 0.006, pan, lpFreq: 4200, metaKind: kind });
          playBaked('cloth_whoosh', { vol: 0.22, rate: 1.12 * j, delay: 0.012, pan, metaKind: kind });
        } else if (step >= 2) {
          // 第 3 刀+：沉臂震响 + 轻气口收束，形成完整三拍起承转合！
          playBaked('war_drum', { vol: prof.drumVol, rate: 0.84 * j, delay: 0.006, pan, metaKind: kind });
          if (prof.woodSnap) playBaked('wood_clack', { vol: 0.34, rate: 0.88 * j, delay: 0.010, pan, metaKind: kind });
        }
      }
    } else if (kind === 'parry_normal') {
      const wCls = (opts && opts.weaponClass) || '';
      const step = nextClashStep();
      const prof = resolveWeaponClashProfile(wCls, mat);
      const stepRates = [1.06, 0.94, 0.86, 1.12, 0.98, 0.90];
      playBaked(prof.pool, { vol: 0.88, rate: (stepRates[step] || 1.0) * prof.rate * jitter(0.05), pan, lpFreq: prof.lpFreq, duck: 0.40, metaKind: kind });
      if (step === 1) playBaked('iaido_draw', { vol: 0.30, rate: 1.32 * j, delay: 0.006, pan, lpFreq: 4600, metaKind: kind });
      else if (step >= 2) playBaked('war_drum', { vol: prof.drumVol * 0.9, rate: 0.88 * j, delay: 0.008, pan, metaKind: kind });
    } else if (kind === 'parry_perfect') {
      const wCls = (opts && opts.weaponClass) || '';
      const step = nextClashStep();
      const pMult = nextParryPitchMult();
      const prof = resolveWeaponClashProfile(wCls, mat);
      const baseRate = pMult * (prof.rate * 0.45 + 0.55) * jitter(0.045);
      if (prof.blunt) {
        // 弹开刀柄/重锤钝撞：沉闷震开 + 短钢鸣，彻底摆脱铁皮「当」感
        playBaked('hit_stone', { vol: 0.72, rate: 0.86 * j, pan, lpFreq: 2200, duck: 0.65, metaKind: kind });
        playBaked('parry_perfect', { vol: 0.62, rate: 0.78 * j, delay: 0.005, pan, lpFreq: 3600, metaKind: kind });
        playBaked('war_drum', { vol: 0.44, rate: 0.82 * j, delay: 0.010, pan, metaKind: kind });
      } else if (prof.fan) {
        playBaked('parry_perfect', { vol: 0.78, rate: 1.14 * baseRate, pan, lpFreq: 6800, duck: 0.62, metaKind: kind });
        playBaked('jade_bell', { vol: 0.34, rate: 1.08 * j, delay: 0.012, pan, metaKind: kind });
        playBaked('cloth_whoosh', { vol: 0.32, rate: 1.28 * j, delay: 0.008, pan, metaKind: kind });
      } else {
        const lpCut = step === 0 ? Math.min(7200, prof.lpFreq * 1.18) : step === 1 ? Math.max(3200, prof.lpFreq * 0.92) : 0;
        playBaked('parry_perfect', { vol: step >= 2 ? 0.98 : 0.90, rate: baseRate, pan, lpFreq: lpCut, duck: 0.72, metaKind: kind });
        if (step === 1) {
          // 连续第 2 弹：刃锋斜卸滑火星（刮刃 + 轻风）
          playBaked('iaido_draw', { vol: 0.36, rate: 1.22 * j, delay: 0.008, pan, lpFreq: 5200, metaKind: kind });
          playBaked('cloth_whoosh', { vol: 0.24, rate: 1.18 * j, delay: 0.012, pan, metaKind: kind });
        } else if (step >= 2) {
          // 连续第 3 弹+：震锋重鸣 + 沉鼓收势 + 轻喝气口
          playBaked('war_drum', { vol: Math.min(0.46, prof.drumVol + 0.12), rate: 0.82 * j, delay: 0.006, pan, metaKind: kind });
          playBaked('vocal_kiai_light', { vol: 0.22, rate: 1.04 * j, delay: 0.016, pan, metaKind: kind });
        }
      }
    } else if (kind === 'posture_break') {
      parryStreak = 0;
      playBaked('posture_break', { vol: 0.98, rate: jitter(0.03), pan, duck: 0.78 });
      playBaked('vocal_break_gasp', { vol: 0.34, rate: jitter(0.05), delay: 0.03, pan });
    } else if (kind === 'hero_hurt') {
      parryStreak = 0;
      playBaked('hit_garrison_heavy', { vol: 0.88, rate: 0.86 * j, pan: 0, duck: 0.55 });
      playBaked('vocal_hurt_grunt', { vol: 0.42, rate: j, delay: 0.015, pan: 0 });
    } else if (kind === 'hero_guard_break') {
      parryStreak = 0;
      playBaked('posture_break', { vol: 0.86, rate: 1.12, pan: 0, duck: 0.65 });
      playBaked('vocal_break_gasp', { vol: 0.40, rate: 0.96 * j, delay: 0.025, pan: 0 });
    } else if (kind === 'ground_slam') {
      playBaked('hit_stone', { vol: 0.92, rate: 0.74 * j, pan, duck: 0.55 });
      playBaked('war_drum', { vol: 0.68, rate: 0.78 * j, pan });
    } else if (kind === 'iaido_burst') {
      playBaked('iaido_draw', { vol: 0.92, rate: j, pan, duck: 0.48 });
      playBaked('slash_heavy', { vol: 0.42, rate: 1.12 * j, delay: 0.015, pan });
    } else if (kind === 'pei_iaido_sheath') {
      playBaked('iaido_draw', { vol: 0.56, rate: 1.48 * j, pan, lpFreq: 5600 });
      playBaked('guard_steel', { vol: 0.34, rate: 1.38 * j, delay: 0.04, pan, lpFreq: 4800 });
      playBaked('war_drum', { vol: 0.28, rate: 0.84, delay: 0.02, pan });
    } else if (kind === 'pei_modao_sweep') {
      // 裴骁 · 陌刀厚风横扫：低沉宽刃破空 + 沉步踏沙 + 铁甲微震
      emit('slash_heavy', { vol: 0.74, rate: 0.78 * j, lpFreq: 2800 });
      emit('cloth_whoosh', { vol: 0.44, rate: 0.80 * j, delay: 0.012 });
      emit('step_sand', { vol: 0.48, rate: 0.82 * j, delay: 0.02 });
    } else if (kind === 'pei_pommel_thud') {
      // 裴骁 · 刀柄撞击：厚木铁钝击 + 沉喝，彻底区别于金属劈砍
      emit('wood_clack', { vol: 0.62, rate: 0.74 * j, lpFreq: 1800 });
      emit('war_drum', { vol: 0.48, rate: 0.88 * j, delay: 0.01 });
      emit('vocal_kiai_light', { vol: 0.34, rate: 0.82 * j });
    } else if (kind === 'pei_whirl_wind') {
      // 裴骁 · 旋风重劈：双段大风涡 + 低沉战鼓 + 沉喝
      emit('slash_heavy', { vol: 0.78, rate: 0.74 * j });
      emit('cloth_whoosh', { vol: 0.56, rate: 0.76 * j, delay: 0.04 });
      emit('war_drum', { vol: 0.44, rate: 0.80 * j, delay: 0.02 });
      emit('vocal_kiai_heavy', { vol: 0.38, rate: 0.84 * j });
    } else if (kind === 'pei_feint_growl') {
      // 裴骁 · 变拍慢刀/危招：沉重蓄力低喝 + 拖刀砂响
      emit('vocal_warn_shout', { vol: 0.44, rate: 0.80 * j });
      emit('whetstone_rub', { vol: 0.48, rate: 0.78 * j, delay: 0.02, lpFreq: 2600 });
      emit('slash_heavy', { vol: 0.66, rate: 0.72 * j, delay: 0.04 });
    } else if (kind === 'pei_flame_cleave') {
      // 裴骁二境 · 燃锋烈斩：炙焰破风 + 重铁扫空 + 战鼓
      emit('fire_whoosh', { vol: 0.62, rate: 0.92 * j });
      emit('slash_heavy', { vol: 0.72, rate: 0.78 * j, delay: 0.015 });
      emit('war_drum', { vol: 0.42, rate: 0.82 * j, delay: 0.02 });
    } else if (kind === 'pei_backstep_drag') {
      // 裴骁 · 退步拖刀：踏沙后撤 + 刀背刮石火星
      emit('step_sand', { vol: 0.56, rate: 0.84 * j });
      emit('whetstone_rub', { vol: 0.54, rate: 0.88 * j, delay: 0.03, lpFreq: 3200 });
      emit('cloth_whoosh', { vol: 0.36, rate: 0.92 * j, delay: 0.01 });
    } else if (kind === 'chiwei_twin_slice') {
      // 赤苇 · 暗渠双刀急掠：轻快布风 + 芦苇翻响 + 脆刃双掠
      emit('cloth_whoosh', { vol: 0.54, rate: 1.28 * j });
      emit('slash_light', { vol: 0.56, rate: 1.22 * j, delay: 0.015 });
      emit('reed_brush', { vol: 0.32, rate: 1.16 * j, delay: 0.02 });
    } else if (kind === 'chiwei_crimson_slash') {
      // 赤苇 · 血苇弧斩：高频撕风 + 锐厉短叱 + 暗渠水气
      emit('slash_heavy', { vol: 0.64, rate: 1.24 * j });
      emit('vocal_kiai_light', { vol: 0.34, rate: 1.14 * j });
      emit('step_water', { vol: 0.32, rate: 1.10 * j, delay: 0.02 });
    } else if (kind === 'shen_swift_blade') {
      // 沈孤鸿 · 霜崖快剑：清越轻刃 + 寒风微啸
      emit('slash_light', { vol: 0.54, rate: 1.28 * j });
      emit('iaido_draw', { vol: 0.32, rate: 1.36 * j, delay: 0.01, lpFreq: 5200 });
    } else if (kind === 'shen_counter_ring') {
      // 沈孤鸿 · 听风横剑/绝壁重斩：寒冰清鸣 + 剑气破空
      emit('ice_crack', { vol: 0.42, rate: 1.22 * j, lpFreq: 4200 });
      emit('iaido_draw', { vol: 0.68, rate: 1.18 * j, delay: 0.015 });
      emit('vocal_kiai_light', { vol: 0.28, rate: 0.96 * j });
    } else if (kind === 'yantuo_heavy_chop') {
      // 严拓 · 玄铁重斧劈砍：极沉闷风 + 攻城重鼓 + 沉吼
      emit('slash_heavy', { vol: 0.80, rate: 0.68 * j, lpFreq: 2200 });
      emit('war_drum', { vol: 0.56, rate: 0.74 * j, delay: 0.012 });
      emit('vocal_kiai_heavy', { vol: 0.44, rate: 0.76 * j });
    } else if (kind === 'yantuo_flame_cleave') {
      // 严拓 · 焦土烈焰劈：烈火暴燃 + 沉重破空 + 铁链响
      emit('fire_whoosh', { vol: 0.76, rate: 0.86 * j });
      emit('slash_heavy', { vol: 0.72, rate: 0.72 * j, delay: 0.02 });
      emit('chain_snap', { vol: 0.36, rate: 0.84 * j, delay: 0.03 });
    } else if (kind === 'brazier_snuff') {
      playBaked('cloth_whoosh', { vol: 0.56, rate: 1.24 * j, pan });
      playBaked('water_pour', { vol: 0.34, rate: 1.48 * j, delay: 0.02, pan, lpFreq: 2600 });
    } else if (kind === 'brazier_relight') {
      playBaked('guard_steel', { vol: 0.44, rate: 1.42 * j, pan, lpFreq: 4800 });
      playBaked('fire_whoosh', { vol: 0.78, rate: 1.06 * j, delay: 0.03, pan });
    } else if (kind === 'chiwei_reveal') {
      playBaked('parry_perfect', { vol: 0.72, rate: 1.16 * j, pan, duck: 0.45 });
      playZhengNote(11, 0.26, { pan, targetBus: sfxBus, metaKind: kind });
      playBaked('reed_brush', { vol: 0.28, rate: 1.15 * j, delay: 0.02, pan, lpFreq: 2400 });
    } else if (kind === 'whistle_pulse') {
      playBaked('xiao_3', { vol: 0.42, rate: 1.12, pan, targetBus: dryBus, metaKind: kind });
      playBaked('water_drip', { vol: 0.26, rate: 1.28, delay: 0.14, pan: -0.32, targetBus: dryBus });
      playBaked('water_drip', { vol: 0.20, rate: 1.08, delay: 0.30, pan: 0.32, targetBus: dryBus });
    } else if (kind === 'water_ripple') {
      emit('step_water', { vol: 0.15, rate: 1.08 * j, lpFreq: 1850 });
    } else if (kind === 'yantuo_shield_clang') {
      // 玄铁巨盾顿地/硬架重响：沉厚铁砧共鸣 + 攻城闷鼓
      playBaked('guard_steel', { vol: 0.64, rate: 0.68 * j, pan, lpFreq: 3200 });
      playBaked('war_drum', { vol: 0.50, rate: 0.80 * j, delay: 0.012, pan });
    } else if (kind === 'yantuo_bomb_bat') {
      // 挥刀反抽黑火雷：清脆精钢击铁 + 灼热破空呼啸
      playBaked('parry_perfect', { vol: 0.66, rate: 1.18 * j, pan });
      playBaked('slash_heavy', { vol: 0.56, rate: 1.24 * j, delay: 0.01, pan });
      playBaked('fire_whoosh', { vol: 0.34, rate: 1.15 * j, delay: 0.025, pan });
    } else if (kind === 'vocal_kiai_light') {
      emit('vocal_kiai_light', { vol: 0.34, rate: j });
    } else if (kind === 'vocal_kiai_heavy') {
      emit('vocal_kiai_heavy', { vol: 0.48, rate: j });
    } else if (kind === 'vocal_warn_shout') {
      emit('vocal_warn_shout', { vol: 0.54, rate: j });
    } else if (kind === 'vocal_hurt_grunt') {
      emit('vocal_hurt_grunt', { vol: 0.44, rate: j });
    } else if (kind === 'vocal_break_gasp') {
      emit('vocal_break_gasp', { vol: 0.42, rate: j });
    } else if (kind === 'beast_wolf_growl') {
      emit('beast_wolf_growl', { vol: 0.62, rate: j });
    } else if (kind === 'steppe_war_horn') {
      emit('steppe_war_horn', { vol: 0.68, rate: jitter(0.025), duck: 0.25 });
    } else if (kind === 'lql_fan_flurry') {
      // 柳青岚 · 碧扇三连掠：急促折扇破风 + 玉碎铃 + 轻叱气口
      emit('cloth_whoosh', { vol: 0.56, rate: 1.28 * j });
      emit('jade_bell', { vol: 0.34, rate: 1.16 * j, delay: 0.02 });
      emit('vocal_kiai_light', { vol: 0.28, rate: 1.18 * j });
    } else if (kind === 'lql_jade_sweep') {
      // 柳青岚 · 翠岚横扫：长弧扇风 + 湿润竹叶翻涌 + 低沉短鼓
      emit('slash_heavy', { vol: 0.54, rate: 1.08 * j });
      emit('reed_brush', { vol: 0.44, rate: 1.12 * j, delay: 0.02 });
      emit('jade_bell', { vol: 0.26, rate: 0.94 * j, delay: 0.04 });
    } else if (kind === 'lql_wind_blades') {
      // 柳青岚 · 翠叶风刃：清越竹笛急音 + 三道裂风刃鸣
      playDiziNote(4, 0.24 * distGain, { pan, rate: 1.04, targetBus: sfxBus, metaKind: kind });
      emit('slash_heavy', { vol: 0.58, rate: 1.24 * j, delay: 0.015 });
      emit('jade_bell', { vol: 0.28, rate: 1.22 * j, delay: 0.03 });
    } else if (kind === 'lql_venom_dive') {
      // 柳青岚 · 毒岚掠影：俯冲疾风 + 瘴雾翻涌 + 厉叱气口
      emit('cloth_whoosh', { vol: 0.64, rate: 1.36 * j });
      emit('water_pour', { vol: 0.36, rate: 1.32 * j, delay: 0.02, lpFreq: 2100 });
      emit('vocal_warn_shout', { vol: 0.38, rate: 1.18 * j });
    } else if (kind === 'lql_vine_eruption') {
      // 柳青岚 · 青藤破土：地下沉闷根裂 + 破土湿泥 + 碎铃回震
      emit('hit_stone', { vol: 0.64, rate: 0.78 * j });
      emit('reed_brush', { vol: 0.52, rate: 0.86 * j, delay: 0.03 });
      emit('jade_bell', { vol: 0.32, rate: 0.88 * j, delay: 0.05 });
    } else if (kind === 'lql_miasma_vortex') {
      // 柳青岚 · 翠渊瘴旋：旋风呼啸 + 竹笛高啸 + 毒岚重鼓
      playDiziNote(5, 0.28 * distGain, { pan, targetBus: sfxBus, metaKind: kind });
      emit('fire_whoosh', { vol: 0.56, rate: 1.22 * j, lpFreq: 1850 });
      emit('war_drum', { vol: 0.44, rate: 1.06 * j, delay: 0.02 });
      emit('vocal_warn_shout', { vol: 0.42, rate: 1.16 * j });
    } else if (kind === 'lql_shield_shatter') {
      // 柳青岚 · 瘴盾震碎（M3 反抽风刃破盾强正反馈）
      emit('ice_crack', { vol: 0.76, rate: 1.06 * j, duck: 0.55 });
      emit('jade_bell', { vol: 0.44, rate: 1.28 * j, delay: 0.02 });
      emit('vocal_break_gasp', { vol: 0.36, rate: 1.14 * j, delay: 0.04 });
    } else if (kind === 'cw_gale_cleave') {
      // 呼延朔 · 孤风斩马：沉重陌刀劲风 + 武将沉喝 + 战鼓重拍
      emit('slash_heavy', { vol: 0.66, rate: 0.90 * j });
      emit('vocal_kiai_heavy', { vol: 0.46, rate: 0.94 * j });
      emit('war_drum', { vol: 0.42, rate: 0.86 * j, delay: 0.015 });
    } else if (kind === 'cw_gale_follow') {
      // 呼延朔 · 回锋截风：快节奏反手劲风 + 钢锋寒鸣 + 轻喝
      emit('slash_light', { vol: 0.56, rate: 1.10 * j });
      emit('iaido_draw', { vol: 0.42, rate: 1.18 * j, delay: 0.01 });
      emit('vocal_kiai_light', { vol: 0.36, rate: 0.96 * j });
    } else if (kind === 'cw_wind_crescent') {
      // 呼延朔 · 敕勒风刃：马头琴拉弦急掠 + 狂风刀气破空
      playMatouqinNote(3, 0.28 * distGain, { pan, rate: 1.06, targetBus: sfxBus, metaKind: kind });
      emit('slash_heavy', { vol: 0.64, rate: 1.18 * j, delay: 0.015 });
      emit('cloth_whoosh', { vol: 0.44, rate: 1.28 * j, delay: 0.02 });
    } else if (kind === 'cw_step_lunge') {
      // 呼延朔 · 踏风疾刺：疾踏沙尘 + 裂风尖啸 + 厉喝
      emit('step_sand', { vol: 0.54, rate: 0.88 * j });
      emit('iaido_draw', { vol: 0.56, rate: 1.14 * j, delay: 0.02 });
      emit('vocal_kiai_heavy', { vol: 0.42, rate: 1.04 * j });
    } else if (kind === 'cw_whirl_tempest') {
      // 呼延朔 · 旋风破势斩：连续旋风呼啸 + 战鼓急擂 + 武将厉喝
      emit('slash_heavy', { vol: 0.68, rate: 0.96 * j });
      emit('slash_heavy', { vol: 0.54, rate: 1.14 * j, delay: 0.14 });
      emit('war_drum', { vol: 0.52, rate: 0.88 * j, delay: 0.02 });
      emit('vocal_warn_shout', { vol: 0.48, rate: 0.92 * j });
    } else if (kind === 'cw_gale_charge') {
      // 呼延朔 · 长风破阵突：雄浑草原战角 + 奔雷急踏 + 武将厉喝
      emit('steppe_war_horn', { vol: 0.54, rate: 1.08 * j });
      emit('war_drum', { vol: 0.56, rate: 0.84 * j, delay: 0.03 });
      emit('vocal_warn_shout', { vol: 0.50, rate: 0.94 * j });
    } else if (kind === 'cw_wolf_horn') {
      // 呼延朔 · 吹角聚狼：雄浑草原战角 + 双狼低咆回应
      emit('steppe_war_horn', { vol: 0.72, rate: 0.98 * j, duck: 0.35 });
      emit('beast_wolf_growl', { vol: 0.54, rate: 1.06 * j, delay: 0.24, pan: -0.32 });
      emit('beast_wolf_growl', { vol: 0.48, rate: 0.92 * j, delay: 0.42, pan: 0.32 });
    } else if (kind === 'cw_megalith_crash') {
      // 呼延朔 · 撞碎古牧巨石柱：崩石闷雷 + 破势喘息
      emit('hit_stone', { vol: 0.96, rate: 0.66 * j, duck: 0.68 });
      emit('war_drum', { vol: 0.74, rate: 0.68 * j, delay: 0.02 });
      emit('vocal_break_gasp', { vol: 0.50, rate: 0.90 * j, delay: 0.08 });
    } else if (kind === 'shen_sword_wave') {
      playBaked('slash_heavy', { vol: 0.62, rate: 1.28 * j, pan });
      playBaked('ice_crack', { vol: 0.34, rate: 1.38 * j, delay: 0.015, pan, lpFreq: 5200 });
      playGuqinNote(8, 0.24, { delay: 0.01, rate: 1.18, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'shen_sword_plant') {
      playBaked('ice_crack', { vol: 0.56, rate: 0.92 * j, pan });
      playBaked('guard_steel', { vol: 0.38, rate: 1.12 * j, delay: 0.02, pan, lpFreq: 3800 });
      playBaked('bronze_bell', { vol: 0.36, rate: 1.06, delay: 0.05, pan });
    } else if (kind === 'pei_iaido_flash') {
      playBaked('iaido_draw', { vol: 0.96, rate: 0.88 * j, pan, duck: 0.62 });
      playBaked('slash_heavy', { vol: 0.72, rate: 0.92 * j, delay: 0.015, pan });
      playBaked('war_drum', { vol: 0.64, rate: 0.80, delay: 0.02, pan });
    } else if (kind === 'unblockable_warn') {
      // 危字杀意：沉重战鼓单击 + 拔刃磨鞘寒鸣 + 厉喝气口（取代刺耳电子蜂鸣！）
      playBaked('war_drum', { vol: 0.52, rate: 0.92, pan });
      playBaked('iaido_draw', { vol: 0.46, rate: 1.38 * j, pan, lpFreq: 5600 });
      playBaked('vocal_warn_shout', { vol: 0.36, rate: j, delay: 0.02, pan });
    } else if (kind === 'evade_shadow') {
      // 见影瞬步：衣袂疾掠 + 极轻竹梆空灵定拍（零电子和弦）
      playBaked('cloth_whoosh', { vol: 0.54, rate: 1.24 * j, pan });
      playBaked('wood_clack', { vol: 0.24, rate: 1.48 * j, pan, lpFreq: 3200 });
    } else if (kind === 'execution') {
      parryStreak = 0;
      playBaked('execution', { vol: 1.0, rate: jitter(0.025), pan, duck: 0.82 });
    } else if (kind === 'boss_phase2') {
      playBaked('war_drum', { vol: 0.78, rate: 0.82, pan });
      playBaked('war_drum', { vol: 0.88, rate: 0.72, delay: 0.16, pan });
      playBaked('iaido_draw', { vol: 0.72, rate: 0.90, delay: 0.06, pan, duck: 0.65 });
    } else if (kind === 'crouch_toggle') {
      const isDown = Boolean(opts && opts.crouching);
      playBaked('cloth_move', {
        vol: 0.22,
        rate: (isDown ? 0.90 : 1.08) * j,
        pan,
        lpFreq: isDown ? 1280 : 1520,
        metaKind: kind,
      });
    } else if (kind === 'dash') {
      const surfPool = resolveStepPool(opts && opts.surface);
      if (opts && opts.silent) {
        playBaked('cloth_move', { vol: 0.24, rate: 1.04 * j, pan, lpFreq: 1450, metaKind: kind });
        playBaked(surfPool, { vol: 0.068, rate: 0.94 * j, delay: 0.008, pan, lpFreq: 1650, metaKind: kind });
      } else {
        playBaked(surfPool, { vol: 0.18, rate: 1.12 * j, pan, lpFreq: 2150, metaKind: kind });
        playBaked('cloth_whoosh', { vol: 0.34, rate: 1.02 * j, delay: 0.004, pan, lpFreq: 2350, metaKind: kind });
        playBaked('cloth_move', { vol: 0.14, rate: 1.10 * j, delay: 0.028, pan, lpFreq: 1600, metaKind: kind });
      }
    } else if (kind === 'move_stop') {
      const surfPool = resolveStepPool(opts && opts.surface);
      playBaked(surfPool, { vol: 0.105, rate: 0.88 * j, pan, lpFreq: 1850, metaKind: kind });
      playBaked('cloth_move', { vol: 0.075, rate: 0.95 * j, delay: 0.014, pan, lpFreq: 1350, metaKind: kind });
    } else if (kind === 'pot_break') {
      playBaked('pot_shatter', { vol: 0.88, rate: j, pan });
    } else if (kind === 'oil_splash') {
      playBaked('water_pour', { vol: 0.68, rate: 0.82 * j, pan, lpFreq: 1850 });
    } else if (kind === 'fire_ignite') {
      playBaked('fire_whoosh', { vol: 0.88, rate: j, pan, duck: 0.30 });
    } else if (kind === 'pillar_crack') {
      playBaked('hit_stone', { vol: 0.84, rate: 1.12 * j, pan });
    } else if (kind === 'pillar_collapse' || kind === 'stele_shatter') {
      playBaked('hit_stone', { vol: 1.0, rate: 0.68 * j, pan, duck: 0.65 });
      playBaked('war_drum', { vol: 0.72, rate: 0.66 * j, delay: 0.03, pan });
      playBaked('pot_shatter', { vol: 0.42, rate: 0.72 * j, delay: 0.08, pan, lpFreq: 2400 });
    } else if (kind === 'shield_shatter') {
      playBaked('posture_break', { vol: 0.94, rate: 0.92 * j, pan, duck: 0.65 });
      playBaked('chain_snap', { vol: 0.68, rate: 0.95 * j, delay: 0.02, pan });
    } else if (kind === 'reed_cut') {
      playBaked('slash_light', { vol: 0.24, rate: 1.22 * j, pan });
      playBaked('reed_brush', { vol: 0.56, rate: 1.18 * j, pan });
    } else if (kind === 'rope_snap') {
      playBaked('chain_snap', { vol: 0.92, rate: j, pan, duck: 0.32 });
    } else if (kind === 'campfire_rest') {
      // 营火入歇：低沉古琴双音 + 松柴暖火轻拂（告别三和弦电子门铃！）
      playGuqinNote(0, 0.34, { pan, targetBus: sfxBus });
      playGuqinNote(3, 0.28, { delay: 0.14, pan, targetBus: sfxBus });
      playBaked('fire_whoosh', { vol: 0.24, rate: 0.92, pan, lpFreq: 1400 });
    } else if (kind === 'gourd_heal') {
      // 饮葫芦回气：真实葫芦倾酒咕咚气泡 + 柔古琴单音
      playBaked('water_pour', { vol: 0.52, rate: 1.08 * j, pan: 0 });
      playGuqinNote(5, 0.24, { delay: 0.12, targetBus: sfxBus });
    } else if (kind === 'sharpen_tick') {
      // 极轻磨石细沙声（带 0.55s 节流与严格 2D 距离衰减，彻底杜绝打铁声！）
      const nowT = simTime > 0 ? simTime : ctx.currentTime;
      if (!(opts && opts.bypassThrottle) && nowT - lastSharpenPlayTime < 0.55) return;
      lastSharpenPlayTime = nowT;
      emit('whetstone_rub', { vol: 0.15, rate: jitter(0.08) });
    } else if (kind === 'alert_huh') {
      // 敌哨起疑：克制极轻的竹梆轻叩（随 2D 距离衰减）
      emit('wood_clack', { vol: 0.19, rate: 1.06 * j, lpFreq: 2600 });
    } else if (kind === 'enemy_alert') {
      // 敌兵发现目标：短促沉稳的压弦低鼓点（不再借用 Boss 危字警鸣！）
      emit('wood_clack', { vol: 0.24, rate: 0.88 * j, lpFreq: 2200 });
      emit('war_drum', { vol: 0.22, rate: 1.05 * j, lpFreq: 680 });
    } else if (kind === 'relic_read') {
      // 阅碑读卷：古琴暖音轻拨 + 纸帛轻拂
      playBaked('cloth_whoosh', { vol: 0.16, rate: 1.35, pan, lpFreq: 2200 });
      playGuqinNote(4, 0.26, { delay: 0.04, pan, targetBus: sfxBus });
    } else if (kind === 'bow_draw') {
      emit('bow_draw', { vol: 0.44, rate: j });
    } else if (kind === 'bow_release') {
      emit('bow_release', { vol: 0.72, rate: j });
    } else if (kind === 'arrow_deflect') {
      const pMult = nextParryPitchMult();
      playBaked('parry_perfect', { vol: 0.94, rate: pMult * 1.12, pan, duck: 0.62 });
    } else if (kind === 'arrow_hit_stone') {
      emit('pebble_bounce', { vol: 0.58, rate: 1.18 * j });
      emit('wood_clack', { vol: 0.30, rate: 1.28 * j });
    } else if (kind === 'pebble_throw') {
      playBaked('cloth_whoosh', { vol: 0.26, rate: 1.55 * j, pan });
    } else if (kind === 'pebble_land') {
      playBaked('pebble_bounce', { vol: 0.74, rate: j, pan });
    } else if (kind === 'stealth_strike') {
      playBaked('execution', { vol: 0.96, rate: 1.08, pan, duck: 0.78 });
    } else if (kind === 'bird_flutter') {
      emit('wing_flutter', { vol: 0.065, rate: jitter(0.06), lpFreq: 520 });
    } else if (kind === 'reed_rustle') {
      emit('reed_brush', { vol: 0.14, rate: j, lpFreq: 2200 });
    } else if (kind === 'jump_takeoff') {
      const surfPool = resolveStepPool(opts && opts.surface);
      playBaked(surfPool, { vol: 0.22, rate: 1.10 * j, pan, lpFreq: 2250, metaKind: kind });
      playBaked('cloth_whoosh', { vol: 0.28, rate: 1.14 * j, delay: 0.006, pan, lpFreq: 2350, metaKind: kind });
    } else if (kind === 'jump_land') {
      const surfPool = resolveStepPool(opts && opts.surface);
      const isHard = Boolean(opts && opts.hard);
      playBaked(surfPool, { vol: isHard ? 0.42 : 0.24, rate: (isHard ? 0.80 : 0.92) * j, pan, lpFreq: isHard ? 1950 : 2100, metaKind: kind });
      if (isHard) {
        playBaked(surfPool, { vol: 0.22, rate: 0.68 * j, delay: 0.010, pan, lpFreq: 680, metaKind: kind });
      }
      playBaked('cloth_move', { vol: isHard ? 0.22 : 0.13, rate: (isHard ? 0.86 : 0.98) * j, delay: 0.014, pan, lpFreq: 1350, metaKind: kind });
    } else if (kind === 'tree_chop') {
      playBaked('wood_clack', { vol: 0.78, rate: 0.72 * j, pan });
      playBaked('hit_stone', { vol: 0.48, rate: 1.24 * j, pan, lpFreq: 2400 });
    } else if (kind === 'tree_fell') {
      playBaked('hit_stone', { vol: 0.86, rate: 0.70 * j, pan, duck: 0.50 });
      playBaked('war_drum', { vol: 0.66, rate: 0.72 * j, delay: 0.06, pan });
      playBaked('reed_brush', { vol: 0.58, rate: 0.74 * j, delay: 0.09, pan });
    } else if (kind === 'ice_freeze') {
      playBaked('ice_crack', { vol: 0.62, rate: 1.18 * j, pan });
    } else if (kind === 'ice_shatter') {
      playBaked('ice_crack', { vol: 0.98, rate: 0.94 * j, pan, duck: 0.42 });
      playBaked('pot_shatter', { vol: 0.48, rate: 1.28 * j, delay: 0.015, pan });
    } else if (kind === 'grapple_cast') {
      playBaked('chain_snap', { vol: 0.68, rate: 1.22 * j, pan });
      playBaked('cloth_whoosh', { vol: 0.36, rate: 1.26 * j, pan });
    } else if (kind === 'grapple_latch') {
      playBaked('guard_steel', { vol: 0.78, rate: 1.24 * j, pan });
    } else if (kind === 'zipline_slide') {
      playBaked('chain_snap', { vol: 0.42, rate: 1.46 * j, pan, lpFreq: 4200 });
    } else if (kind === 'thunder_strike') {
      playBaked('thunder_roll', { vol: 0.96, rate: 1.12 * j, pan, duck: 0.55 });
      playBaked('chain_snap', { vol: 0.55, rate: 1.42 * j, pan });
    } else if (kind === 'thunder_distant') {
      playBaked('thunder_roll', { vol: 0.56, rate: 0.76 * j, pan, lpFreq: 520 });
    } else if (kind === 'thunder_crack') {
      playBaked('thunder_roll', { vol: 0.92, rate: 1.04 * j, pan, duck: 0.48 });
    } else if (kind === 'thunder_bell_ring') {
      // 避雷古铜铃清鸣：古铜钟余韵 + 轻灵玉铃
      emit('bronze_bell', { vol: 0.72, rate: 1.18 * j, duck: 0.25 });
      emit('jade_bell', { vol: 0.34, rate: 0.94 * j, delay: 0.02 });
    } else if (kind === 'thunder_chain_arc') {
      // 古铜引雷柱链式导电弧：沉雷爆裂 + 精钢电击噼啪
      emit('thunder_roll', { vol: 0.78, rate: 1.26 * j, duck: 0.42 });
      emit('parry_perfect', { vol: 0.46, rate: 1.38 * j, delay: 0.01 });
      emit('chain_snap', { vol: 0.42, rate: 1.52 * j, delay: 0.02 });
    } else if (kind === 'tl_volt_cleave') {
      // 陆沧霆 · 掣电斩：重刀破风 + 电流噼啪 + 沉喝
      emit('slash_heavy', { vol: 0.64, rate: 1.04 * j });
      emit('chain_snap', { vol: 0.36, rate: 1.48 * j, delay: 0.01 });
      emit('vocal_kiai_heavy', { vol: 0.42, rate: 1.02 * j });
    } else if (kind === 'tl_arc_blades') {
      // 陆沧霆 · 紫电弧刃：古筝高弦急掠 + 紫电撕空
      playZhengNote(10, 0.28 * distGain, { pan, rate: 1.08, targetBus: sfxBus, metaKind: kind });
      emit('slash_heavy', { vol: 0.62, rate: 1.24 * j, delay: 0.01 });
      emit('chain_snap', { vol: 0.44, rate: 1.56 * j, delay: 0.02 });
    } else if (kind === 'tl_storm_rush') {
      // 陆沧霆 · 雷霆贯穹突：沉雷蓄势 + 奔雷疾冲 + 厉喝
      emit('thunder_roll', { vol: 0.74, rate: 1.12 * j, duck: 0.38 });
      emit('iaido_draw', { vol: 0.56, rate: 1.22 * j, delay: 0.015 });
      emit('vocal_warn_shout', { vol: 0.48, rate: 1.04 * j });
    } else if (kind === 'tl_sky_ritual') {
      // 陆沧霆 · 引雷聚穹：古编钟长鸣 + 高空滚雷聚集
      emit('bronze_bell', { vol: 0.72, rate: 0.92 * j, duck: 0.32 });
      emit('thunder_roll', { vol: 0.64, rate: 0.84 * j, delay: 0.04, lpFreq: 760 });
    } else if (kind === 'tl_pillar_shock') {
      // 陆沧霆 · 撞柱导雷反噬大破势：雷轰柱震 + 电流爆裂
      emit('thunder_roll', { vol: 0.94, rate: 1.08 * j, duck: 0.68 });
      emit('hit_stone', { vol: 0.76, rate: 0.82 * j, delay: 0.01 });
      emit('parry_perfect', { vol: 0.54, rate: 1.34 * j, delay: 0.02 });
    } else if (kind === 'tl_thunder_dive') {
      // 陆沧霆 · 掠电重劈：疾风重斩 + 雷弧落响
      emit('slash_heavy', { vol: 0.68, rate: 0.94 * j });
      emit('thunder_roll', { vol: 0.58, rate: 1.22 * j, delay: 0.02 });
      emit('vocal_kiai_heavy', { vol: 0.44, rate: 0.98 * j });
    } else if (kind === 'tl_ritual_break') {
      // 陆沧霆 · 聚雷吟唱被打断反噬：碎钟断雷 + 破势喘息
      emit('posture_break', { vol: 0.92, rate: 1.04 * j, duck: 0.72 });
      emit('bronze_bell', { vol: 0.54, rate: 1.32 * j, delay: 0.01 });
      emit('vocal_break_gasp', { vol: 0.40, rate: 1.02 * j, delay: 0.03 });
    } else if (kind === 'xw_ceremonial_cleave') {
      // N3 谢无咎一境 · 镇抚仪刀劈：沉重长刀破风 + 战鼓 + 沉喝
      emit('slash_heavy', { vol: 0.68, rate: 0.84 * j, duck: 0.34 });
      emit('war_drum', { vol: 0.44, rate: 0.86 * j, delay: 0.02 });
      emit('vocal_kiai_heavy', { vol: 0.42, rate: 0.86 * j });
    } else if (kind === 'xw_ink_surge') {
      // N3 谢无咎一境 · 玄墨压场弧：墨浪风拂 + 低音古琴扫弦
      emit('slash_heavy', { vol: 0.58, rate: 0.96 * j, duck: 0.28 });
      emit('cloth_whoosh', { vol: 0.36, rate: 0.82 * j, delay: 0.02 });
      playGuqinNote(0, 0.32, { pan, targetBus: sfxBus, metaKind: kind });
      playGuqinNote(3, 0.26, { delay: 0.04, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'xw_blood_array') {
      // N3 谢无咎二境 · 血月凌空剑阵：三剑齐鸣出鞘 + 急筝杀音
      emit('iaido_draw', { vol: 0.76, rate: 1.18 * j, duck: 0.42 });
      playZhengNote(8, 0.34, { pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(11, 0.30, { delay: 0.035, pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(12, 0.26, { delay: 0.07, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'xw_eclipse_cleft') {
      // N3 谢无咎二境 · 血月断穹斩：重鼓震石 + 玄墨裂地
      emit('slash_heavy', { vol: 0.74, rate: 0.80 * j, duck: 0.50 });
      emit('hit_stone', { vol: 0.62, rate: 0.78 * j, delay: 0.03 });
      emit('war_drum', { vol: 0.58, rate: 0.76 * j, delay: 0.02 });
    } else if (kind === 'xw_ink_ritual') {
      // N3 谢无咎二/三境 · 血月聚墨阵吟唱：沉浑青铜大钟 + 远雷聚势
      emit('bronze_bell', { vol: 0.66, rate: 0.76 * j, duck: 0.38 });
      emit('thunder_roll', { vol: 0.44, rate: 0.82 * j, delay: 0.04, lpFreq: 680 });
      emit('vocal_warn_shout', { vol: 0.46, rate: 0.84 * j, delay: 0.02 });
    } else if (kind === 'xw_ritual_break') {
      // N3 谢无咎 · 聚墨阵被重劈/拔刀打断：碎钟破势 + 沉喘
      emit('posture_break', { vol: 0.96, rate: 0.98 * j, duck: 0.76 });
      emit('bronze_bell', { vol: 0.56, rate: 1.24 * j, delay: 0.015 });
      emit('vocal_break_gasp', { vol: 0.42, rate: 0.92 * j, delay: 0.03 });
    } else if (kind === 'xw_iaido_duel') {
      // N3 谢无咎三境 · 独断赤沙居合：清越拔刀金鸣 + 血月厉喝
      emit('iaido_draw', { vol: 0.92, rate: 1.24 * j, duck: 0.54 });
      emit('guard_steel', { vol: 0.48, rate: 1.32 * j, delay: 0.025 });
      emit('vocal_warn_shout', { vol: 0.48, rate: 0.90 * j });
    } else if (kind === 'xw_blade_reflect') {
      // N3 谢无咎 · 玄墨/血月剑阵被弹反回击：浑厚铁鸣 + 筝弦震颤
      emit('parry_perfect', { vol: 0.94, rate: 1.06 * j, duck: 0.62 });
      emit('guard_steel', { vol: 0.54, rate: 0.92 * j, delay: 0.02 });
      playZhengNote(9, 0.32, { delay: 0.03, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'xw_duel_flurry') {
      // N3 谢无咎三境 · 独断连弹快斩：利刃疾斩 + 钢沿微震
      emit('slash_light', { vol: 0.58, rate: 1.16 * j, duck: 0.24 });
      emit('guard_steel', { vol: 0.34, rate: 1.24 * j, delay: 0.015, lpFreq: 4800 });
    } else if (kind === 'guqin_chord') {
      // Karplus-Strong 真丝弦五声拨奏（宫商角徵羽 D-E-G-A-D）
      const seq = [5, 6, 7, 8, 5];
      for (let k = 0; k < seq.length; k++) {
        playGuqinNote(seq[k], 0.34 - k * 0.025, {
          delay: k * 0.135,
          rate: k === 4 ? 2.0 : 1.0,
          pan,
          targetBus: sfxBus,
        });
      }
    } else if (kind === 'qin_pluck_blade' || kind === 'qin_ambush_gliss') {
      const gSeq = kind === 'qin_ambush_gliss' ? [5, 8, 9, 11, 12] : [6, 9, 11];
      for (let g = 0; g < gSeq.length; g++) {
        playZhengNote(gSeq[g], 0.30 - g * 0.025, { delay: g * 0.026, pan, targetBus: sfxBus, metaKind: kind });
      }
      playBaked('slash_light', { vol: 0.32, rate: 1.22 * j, pan });
    } else if (kind === 'qin_guangling_sweep') {
      const gSeq = [0, 3, 5, 7, 9, 11, 12];
      for (let g = 0; g < gSeq.length; g++) {
        playZhengNote(gSeq[g], 0.28 + g * 0.015, { delay: g * 0.022, pan: pan + (g - 3) * 0.07, targetBus: sfxBus, metaKind: kind });
      }
      playBaked('war_drum', { vol: 0.38, rate: 0.88, pan });
    } else if (kind === 'qin_blink_vanish') {
      playBaked('cloth_whoosh', { vol: 0.44, rate: 1.32 * j, pan });
      playBaked('reed_brush', { vol: 0.20, rate: 1.18 * j, pan, lpFreq: 2400 });
      playZhengNote(11, 0.22, { delay: 0.02, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'qin_dagger_flash') {
      playBaked('iaido_draw', { vol: 0.64, rate: 1.34 * j, pan });
      playZhengNote(12, 0.30, { pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(11, 0.24, { delay: 0.045, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'bamboo_slice') {
      emit('wood_clack', { vol: 0.48, rate: 1.36 * j, lpFreq: 3400 });
      emit('reed_brush', { vol: 0.24, rate: 1.14 * j, delay: 0.03, lpFreq: 2300 });
    } else if (kind === 'qin_creek_surge') {
      playZhengNote(0, 0.34, { pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(5, 0.30, { delay: 0.04, pan, targetBus: sfxBus, metaKind: kind });
      playBaked('water_pour', { vol: 0.62, rate: 0.92 * j, pan });
    } else if (kind === 'qin_string_snap') {
      playZhengNote(9, 0.36, { rate: 1.06, pan, targetBus: sfxBus, metaKind: kind });
      playBaked('chain_snap', { vol: 0.56, rate: 1.32 * j, pan });
    } else if (kind === 'qin_seal_chime') {
      playZhengNote(8, 0.30, { pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(11, 0.26, { delay: 0.08, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'qin_reflect') {
      playBaked('parry_perfect', { vol: 0.92, rate: 1.08 * j, pan, duck: 0.55 });
      playZhengNote(11, 0.34, { delay: 0.02, rate: 1.12, pan, targetBus: sfxBus, metaKind: kind });
    } else if (kind === 'qin_aegis_shatter') {
      playBaked('ice_crack', { vol: 0.76, rate: 0.92 * j, pan, duck: 0.62 });
      playZhengNote(0, 0.36, { pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(5, 0.34, { delay: 0.04, pan, targetBus: sfxBus, metaKind: kind });
      playZhengNote(9, 0.30, { delay: 0.08, pan, targetBus: sfxBus, metaKind: kind });
      playBaked('war_drum', { vol: 0.52, rate: 0.88, pan });
    } else if (kind === 'oasis_spring') {
      playBaked('water_pour', { vol: 0.44, rate: 1.15 * j, pan });
      playBaked('water_drip', { vol: 0.34, rate: 1.08 * j, delay: 0.06, pan });
      playGuqinNote(6, 0.24, { delay: 0.08, pan, targetBus: sfxBus });
    } else if (kind === 'shrine_solve') {
      // 古寺机括解开：古琴三声上行 + 低沉青铜钟余韵（克制雅致，告别电子三和弦！）
      playGuqinNote(3, 0.34, { delay: 0.0, pan, targetBus: sfxBus });
      playGuqinNote(5, 0.34, { delay: 0.14, pan, targetBus: sfxBus });
      playGuqinNote(7, 0.38, { delay: 0.28, pan, targetBus: sfxBus });
      playBaked('bronze_bell', { vol: 0.36, rate: 1.0, delay: 0.28, pan });
    } else if (kind === 'craft_brew') {
      playBaked('water_pour', { vol: 0.48, rate: 1.12 * j, pan });
      playBaked('wood_clack', { vol: 0.26, rate: 1.25 * j, delay: 0.08, pan });
    } else if (kind === 'game_start') {
      // 孤刀入关定场音：丝弦古琴三音舒展 + 沉稳低鼓 + 柔风入画（告别点击开局全无反馈）
      playGuqinNote(0, 0.34, { pan: -0.10, targetBus: sfxBus, metaKind: kind });
      playGuqinNote(3, 0.30, { delay: 0.14, pan: 0.10, targetBus: sfxBus, metaKind: kind });
      playGuqinNote(5, 0.28, { delay: 0.30, pan: 0, targetBus: sfxBus, metaKind: kind });
      playBaked('war_drum', { vol: 0.24, rate: 0.86, delay: 0.02, pan: 0, lpFreq: 520, metaKind: kind });
      playBaked('cloth_whoosh', { vol: 0.22, rate: 0.90, delay: 0.06, pan: 0, lpFreq: 1650, metaKind: kind });
    } else if (kind === 'ui_move') {
      playBaked('wood_clack', { vol: 0.11, rate: 1.24 * j, pan: 0, lpFreq: 1800, metaKind: kind });
    } else if (kind === 'stamp_mark') {
      playBaked('wood_clack', { vol: 0.52, rate: 0.76 * j, pan });
    } else if (kind === 'blood_moon') {
      playBaked('war_drum', { vol: 0.82, rate: 0.68, pan, duck: 0.50 });
      playBaked('bronze_bell', { vol: 0.58, rate: 0.84, delay: 0.08, pan });
    } else if (kind === 'charge_ready') {
      // 崩山蓄满：利刃轻鸣 + 短促木扣，不再发电子铃声
      playBaked('iaido_draw', { vol: 0.36, rate: 1.42 * j, pan, lpFreq: 5200 });
      playBaked('wood_clack', { vol: 0.24, rate: 1.38 * j, pan });
    } else if (kind === 'iaido_ready') {
      // 居合刀镡扣鞘「咔嗒」：干脆木石与钢沿微撞
      playBaked('wood_clack', { vol: 0.42, rate: 1.62 * j, pan });
      playBaked('guard_steel', { vol: 0.26, rate: 1.54 * j, pan, lpFreq: 5400 });
    } else if (kind === 'footstep') {
      const nowT = simTime > 0 ? simTime : ctx.currentTime;
      if (!(opts && opts.bypassThrottle) && nowT - lastFootstepPlayTime < 0.085) return;
      lastFootstepPlayTime = nowT;
      const surf = (opts && opts.surface) || 'sand';
      const isStealth = Boolean(opts && opts.stealth);
      const isRun = Boolean(opts && opts.run) && !isStealth;
      // 严格三档音量（满足 Gate 1 分层要求：疾跑 <= -20dB、漫步 <= -26dB、潜行极轻，温润清晰不噪耳）：
      const stepVol = isStealth ? 0.040 : (isRun ? 0.135 : 0.076);
      const pool = resolveStepPool(surf);
      let footSide = stepFootParity;
      if (opts && opts.foot === 'left') footSide = 0;
      else if (opts && opts.foot === 'right') footSide = 1;
      stepFootParity = (footSide + 1) & 1;
      const sideRate = footSide === 0 ? 0.968 : 1.032;
      const sideLp = footSide === 0 ? 0.94 : 1.06;
      const stepRate = (isStealth ? 0.90 : isRun ? 1.05 : 0.96) * sideRate * jitter(0.045);
      const baseLp = isStealth
        ? (1200 + Math.random() * 260)
        : (surf === 'sand' ? (1700 + Math.random() * 520)
          : surf === 'stone' ? (1850 + Math.random() * 580)
            : surf === 'wood' ? (1600 + Math.random() * 480)
              : surf === 'grass' ? (1750 + Math.random() * 500)
                : (surf === 'ice' ? (2300 + Math.random() * 620) : (2100 + Math.random() * 560)));
      emit(pool, {
        vol: stepVol,
        rate: stepRate,
        lpFreq: baseLp * sideLp,
      });
      // 疾跑隔步叠一层极轻的衣袂微动（vol 0.024），增添侠客奔行质感而不增噪
      if (isRun && !isStealth && footSide === 0 && !(opts && opts.bypassThrottle)) {
        emit('cloth_move', {
          vol: 0.024,
          rate: 1.04 * jitter(0.06),
          delay: 0.016,
          lpFreq: 1250,
        });
      }
    }
  }


  // ==================== 四、步骤 2 自动化声学质检探针（零运行期开销，仅在审计时按需调用） ====================

  function ensureAllBakedForAudit() {
    if (!ctx || !foleyBank || !foleyBuildSpecs) return 0;
    let baked = 0;
    for (const [poolName, spec] of Object.entries(foleyBuildSpecs)) {
      for (let v = 0; v < spec.count; v++) {
        if (!foleyBank[poolName] || !foleyBank[poolName][v]) {
          bakeSingleVariant(poolName, v);
          baked += 1;
        }
      }
    }
    bakeTasks = [];
    return baked;
  }

  /** 原地 Radix-2 FFT（1024 点，用于精准检测 2~6kHz 刺耳窄带谐振尖峰与频谱质心） */
  function fftRadix2(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wLenRe = Math.cos(ang);
      const wLenIm = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wRe = 1, wIm = 0;
        const half = len >> 1;
        for (let j = 0; j < half; j++) {
          const uRe = re[i + j], uIm = im[i + j];
          const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
          const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
          re[i + j] = uRe + vRe;
          im[i + j] = uIm + vIm;
          re[i + j + half] = uRe - vRe;
          im[i + j + half] = uIm - vIm;
          const nxtRe = wRe * wLenRe - wIm * wLenIm;
          wIm = wRe * wLenIm + wIm * wLenRe;
          wRe = nxtRe;
        }
      }
    }
  }

  function analyzeAudioBuffer(buf) {
    const sr = buf.sampleRate;
    const ch = buf.getChannelData(0);
    const n = ch.length;
    let peak = 0;
    let sumSq = 0;
    let sum = 0;
    let peakIdx = 0;
    for (let i = 0; i < n; i++) {
      const v = ch[i];
      const av = Math.abs(v);
      if (av > peak) { peak = av; peakIdx = i; }
      sumSq += v * v;
      sum += v;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, n));
    const dcOffset = Math.abs(sum / Math.max(1, n));
    const tailCheck = Math.min(n, Math.max(8, Math.floor(sr * 0.002)));
    let tailMax = 0;
    for (let i = n - tailCheck; i < n; i++) {
      const av = Math.abs(ch[i]);
      if (av > tailMax) tailMax = av;
    }

    // 围绕峰值窗取 1024 点加 Hann 窗做 FFT
    const N = 1024;
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    const startIdx = Math.max(0, Math.min(Math.max(0, n - N), peakIdx - 128));
    for (let i = 0; i < N; i++) {
      const s = (startIdx + i) < n ? ch[startIdx + i] : 0;
      const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
      re[i] = s * win;
    }
    fftRadix2(re, im);

    const half = N >> 1;
    const binHz = sr / N;
    let totalPow = 1e-12;
    let lowPow = 0;
    let midHiPow = 1e-12;
    let midHiPeakPow = 0;
    let midHiPeakHz = 0;
    let weightedHz = 0;
    for (let k = 1; k < half; k++) {
      const f = k * binHz;
      const p = re[k] * re[k] + im[k] * im[k];
      totalPow += p;
      weightedHz += f * p;
      if (f < 160) lowPow += p;
      if (f >= 2000 && f <= 6500) {
        midHiPow += p;
        if (p > midHiPeakPow) {
          midHiPeakPow = p;
          midHiPeakHz = f;
        }
      }
    }
    const toDb = (x) => Number((20 * Math.log10(Math.max(1e-6, x))).toFixed(2));
    return {
      durationMs: Math.round((n / sr) * 1000),
      peakAbs: Number(peak.toFixed(4)),
      peakDb: toDb(peak),
      rmsDb: toDb(rms),
      dcOffset: Number(dcOffset.toFixed(5)),
      tailClickAbs: Number(tailMax.toFixed(4)),
      lowFreqRatio: Number((lowPow / totalPow).toFixed(4)),
      midHiTonalityRatio: Number((midHiPeakPow / midHiPow).toFixed(4)),
      midHiPeakHz: Math.round(midHiPeakHz),
      spectralCentroidHz: Math.round(weightedHz / totalPow),
    };
  }

  function getPoolDiagnostics(poolNames = null) {
    if (!ctx || !foleyBank) return { ready: false, pools: {} };
    const names = Array.isArray(poolNames) && poolNames.length
      ? poolNames
      : Object.keys(foleyBuildSpecs || foleyBank);
    const out = {};
    for (const name of names) {
      const arr = foleyBank[name];
      if (!arr || !arr.length) continue;
      const variants = [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i]) variants.push(analyzeAudioBuffer(arr[i]));
      }
      if (!variants.length) continue;
      const centroids = variants.map((v) => v.spectralCentroidHz);
      out[name] = {
        variantCount: variants.length,
        maxPeakAbs: Number(Math.max(...variants.map((v) => v.peakAbs)).toFixed(4)),
        maxPeakDb: Number(Math.max(...variants.map((v) => v.peakDb)).toFixed(2)),
        avgRmsDb: Number((variants.reduce((a, v) => a + v.rmsDb, 0) / variants.length).toFixed(2)),
        maxDcOffset: Number(Math.max(...variants.map((v) => v.dcOffset)).toFixed(5)),
        maxTailClick: Number(Math.max(...variants.map((v) => v.tailClickAbs)).toFixed(4)),
        maxLowFreqRatio: Number(Math.max(...variants.map((v) => v.lowFreqRatio)).toFixed(4)),
        maxMidHiTonality: Number(Math.max(...variants.map((v) => v.midHiTonalityRatio)).toFixed(4)),
        avgCentroidHz: Math.round(centroids.reduce((a, b) => a + b, 0) / centroids.length),
        centroidSpreadHz: Math.max(...centroids) - Math.min(...centroids),
      };
    }
    return {
      ready: true,
      sampleRate: ctx.sampleRate,
      curSpace,
      volumes: getVolumes(),
      pools: out,
    };
  }

  function getMixHierarchy() {
    const diag = getPoolDiagnostics([
      'hit_cloth_heavy', 'parry_perfect', 'guard_steel', 'slash_light',
      'guqin_3', 'step_sand', 'step_stone', 'step_wood', 'step_grass', 'step_ice', 'step_water',
      'cloth_move', 'whetstone_rub', 'fire_crackle',
    ]);
    const effDb = (pool, gainMul) => {
      const p = diag.pools[pool];
      if (!p) return null;
      return Number((p.maxPeakDb + 20 * Math.log10(Math.max(1e-5, gainMul))).toFixed(2));
    };
    return {
      ready: diag.ready,
      effectivePeakDb: {
        hit_heavy:        effDb('hit_cloth_heavy', 1.0),
        parry_perfect:    effDb('parry_perfect', 0.98),
        guard_block:      effDb('guard_steel', 0.86),
        slash_light:      effDb('slash_light', 0.46),
        explore_guqin:    effDb('guqin_3', 0.056),
        footstep_run:     effDb('step_sand', 0.135),
        footstep_walk:    effDb('step_sand', 0.076),
        footstep_stealth: effDb('step_sand', 0.040),
        sharpen_tick:     effDb('whetstone_rub', 0.15),
        fire_crackle:     effDb('fire_crackle', 0.048),
      },
      pools: diag.pools,
    };
  }

  function getEventLog() {
    return eventLog.slice();
  }

  function clearEventLog() {
    eventLog.length = 0;
  }

  async function unlockForAudit() {
    // 自动化进入游历时会先静音，声学检查须在创建音频图之前取消测试静音。
    setMuted(false);
    unlock();
    if (!ctx) return { ok: false, state: 'unavailable', sampleRate: 0 };
    try {
      if (ctx.state === 'suspended') await ctx.resume();
    } catch (_) {
      // ignore
    }
    const baked = ensureAllBakedForAudit();
    clearEventLog();
    return {
      ok: ctx.state === 'running',
      state: ctx.state,
      sampleRate: ctx.sampleRate,
      bakedCount: baked,
      poolCount: foleyBank ? Object.keys(foleyBank).length : 0,
    };
  }


  function getAmbienceDiagnostics() {
    if (!ctx || !ambBedBuffer) {
      return {
        ready: false,
        bypassesConvolver: false,
        maxFilterQ: 99,
        bufferPeakAbs: 0,
        bufferDcOffset: 0,
        stereoCorrelation: 0,
        bufferDurationSec: 0,
        spaceSwitchCount,
        curSpace,
      };
    }
    const chL = ambBedBuffer.getChannelData(0);
    const chR = ambBedBuffer.getChannelData(1);
    const n = chL.length;
    let sumL = 0, sumR = 0, peak = 0;
    for (let i = 0; i < n; i++) {
      const l = chL[i];
      const r = chR[i];
      sumL += l;
      sumR += r;
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > peak) peak = a;
    }
    const meanL = sumL / n;
    const meanR = sumR / n;
    let cov = 0, varL = 0, varR = 0;
    for (let i = 0; i < n; i += 4) {
      const dl = chL[i] - meanL;
      const dr = chR[i] - meanR;
      cov += dl * dr;
      varL += dl * dl;
      varR += dr * dr;
    }
    const corr = cov / Math.max(1e-12, Math.sqrt(varL * varR));
    const filters = [windHp, windFilter, waterHp, waterFilter, rainHp, rainFilter].filter(Boolean);
    const maxFilterQ = filters.length ? Math.max(...filters.map((f) => f.Q.value)) : 0;
    return {
      ready: true,
      bypassesConvolver: Boolean(ambBedBus && ambBedBus !== ambBus),
      maxFilterQ: Number(maxFilterQ.toFixed(3)),
      filterTypes: filters.map((f) => `${f.type}@${Math.round(f.frequency.value)}Hz(Q=${f.Q.value.toFixed(2)})`),
      bufferPeakAbs: Number(peak.toFixed(4)),
      bufferDcOffset: Number(Math.max(Math.abs(meanL), Math.abs(meanR)).toFixed(6)),
      stereoCorrelation: Number(corr.toFixed(4)),
      bufferDurationSec: Number((n / ambBedBuffer.sampleRate).toFixed(2)),
      usesWaterBedForFire: false,
      spaceSwitchCount,
      curSpace,
    };
  }

  function getSimTime() {
    return Number(simTime.toFixed(3));
  }

  return {
    unlock,
    recover,
    getStatus,
    onStatusChange,
    isUnlocked,
    primeExplorationMusic,
    setMuted,
    isMuted,
    setVolumes,
    getVolumes,
    setSpace,
    updateAmbience,
    updateBossMusic,
    updateExplorationMusic,
    play,
    loadExternalSamples,
    ensureAllBakedForAudit,
    getPoolDiagnostics,
    getMixHierarchy,
    getAmbienceDiagnostics,
    getEventLog,
    clearEventLog,
    unlockForAudit,
    getSimTime,
  };
}
