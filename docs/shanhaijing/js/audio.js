// 《山海经 · 十二境》跨风格 Web Audio 零外链合成声景引擎 v5 (12 兽 × 12 风格音色)
(function (global) {
  "use strict";

  const PENTATONIC = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
  const CYBER_SCALE = [220.00, 261.63, 329.63, 392.00, 493.88, 523.25, 659.25];
  const CHIP_SCALE = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];

  class ShanhaiAudio12 {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = false;
      this.currentRegion = "map";
      this.ambientTimer = null;
      this.droneNodes = [];
      this.noiseBuf = null;
    }

    _ensureContext() {
      if (this.ctx) return true;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      // 预生成 2 秒白噪声缓存（供蒸汽、浪涌、翻纸声使用）
      const sr = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return true;
    }

    enable() {
      if (!this._ensureContext()) return false;
      if (this.ctx.state === "suspended") this.ctx.resume();
      this.enabled = true;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.36, now, 0.14);
      this.setRegion(this.currentRegion);
      return true;
    }

    disable() {
      this.enabled = false;
      this._stopAmbient();
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.0001, now, 0.12);
      }
    }

    toggle() {
      if (this.enabled) this.disable();
      else this.enable();
      return this.enabled;
    }

    _stopAmbient() {
      if (this.ambientTimer) {
        clearInterval(this.ambientTimer);
        this.ambientTimer = null;
      }
      if (this.droneNodes.length && this.ctx) {
        const now = this.ctx.currentTime;
        this.droneNodes.forEach((n) => {
          try {
            if (n.gain) n.gain.gain.setTargetAtTime(0.0001, now, 0.12);
            if (n.stop) n.stop(now + 0.35);
          } catch (e) {}
        });
      }
      this.droneNodes = [];
    }

    _tone(freq, dur, type, vol, attack, filterFreq) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);

      let outNode = osc;
      if (filterFreq) {
        const flt = this.ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(filterFreq, now);
        osc.connect(flt);
        outNode = flt;
      }

      const atk = attack || 0.015;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.14, now + atk);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      outNode.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    _noiseBurst(dur, bandFreq, q, vol) {
      if (!this.enabled || !this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(bandFreq || 900, now);
      flt.Q.setValueAtTime(q || 1.5, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(flt);
      flt.connect(gain);
      gain.connect(this.master);
      src.start(now);
      src.stop(now + dur + 0.05);
    }

    _startDrone(freqs, type, vol, cutoff) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      freqs.forEach((f) => {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(f, now);
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(cutoff || 420, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.setTargetAtTime(vol || 0.035, now, 0.45);
        osc.connect(flt);
        flt.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        this.droneNodes.push({ stop: (t) => osc.stop(t), gain: gain });
      });
    }

    setRegion(regionKey) {
      this.currentRegion = regionKey || "map";
      this._stopAmbient();
      if (!this.enabled || !this.ctx) return;

      const key = this.currentRegion;
      // 铺底低音层（轻柔不疲劳）
      if (key === "02") this._startDrone([110, 164.81], "triangle", 0.03, 520);
      else if (key === "03") this._startDrone([65.41, 98.0, 130.81], "sine", 0.04, 280);
      else if (key === "05") this._startDrone([98.0, 146.83], "sine", 0.032, 340);
      else if (key === "07") this._startDrone([55.0, 82.41], "sawtooth", 0.024, 210);
      else if (key === "12") this._startDrone([130.81, 196.0], "triangle", 0.025, 360);

      const intervalMs = (key === "08" || key === "11") ? 1350 : (key === "06" || key === "07" ? 1900 : 2400);
      this.playRegionMotif(key, 0.72);
      this.ambientTimer = setInterval(() => {
        if (!this.enabled) return;
        this.playRegionMotif(key, 0.55);
      }, intervalMs);
    }

    playRegionMotif(key, volScale) {
      if (!this.enabled || !this.ctx) return;
      const s = volScale || 1.0;

      if (key === "map" || key === "01") {
        // 狂草泼墨 / 总览：古琴泛音 + 幽谷滴水
        const f = PENTATONIC[Math.floor(Math.random() * 6)];
        this._tone(f, 1.4, "triangle", 0.11 * s, 0.012, 1200);
        setTimeout(() => this._tone(f * 2, 0.32, "sine", 0.05 * s, 0.008), 260);
      } else if (key === "02") {
        // 赛博霓虹九尾狐：清澈低通电子琶音
        const base = CYBER_SCALE[Math.floor(Math.random() * 4)];
        this._tone(base, 0.42, "sawtooth", 0.065 * s, 0.01, 1450);
        setTimeout(() => this._tone(base * 1.5, 0.36, "triangle", 0.06 * s, 0.01, 1800), 110);
        setTimeout(() => this._tone(base * 2, 0.48, "sine", 0.055 * s, 0.01), 220);
      } else if (key === "03") {
        // 黑金星穹烛龙：低频星钟与泛音
        this._tone(130.81, 1.8, "sine", 0.12 * s, 0.08);
        setTimeout(() => this._tone(392.0, 1.4, "sine", 0.065 * s, 0.06), 180);
      } else if (key === "04") {
        // 青紫工笔鸣蛇：古磐清越双响与微风余韵
        const notes = [523.25, 659.25, 783.99, 1046.5];
        const idx = Math.floor(Math.random() * 2);
        this._tone(notes[idx], 1.1, "sine", 0.08 * s, 0.01);
        setTimeout(() => this._tone(notes[idx + 2], 1.1, "sine", 0.07 * s, 0.01), 130);
      } else if (key === "05") {
        // 深海月白文鳐鱼：微浪 + 荧光珠滴
        this._noiseBurst(0.95, 420, 1.2, 0.05 * s);
        const f = PENTATONIC[4 + Math.floor(Math.random() * 4)];
        setTimeout(() => this._tone(f, 0.85, "sine", 0.075 * s, 0.01), 140);
      } else if (key === "06") {
        // 古卷赭石祎兽：山风拂林 + 清越竹萧长鸣
        this._noiseBurst(0.65, 680, 1.8, 0.04 * s);
        const f = PENTATONIC[2 + Math.floor(Math.random() * 4)];
        setTimeout(() => this._tone(f, 1.25, "triangle", 0.095 * s, 0.04, 1500), 120);
        setTimeout(() => this._tone(f * 1.5, 0.9, "sine", 0.055 * s, 0.05), 320);
      } else if (key === "07") {
        // 商周青铜机甲饕餮：重型青铜低鸣 + 机械伺服咔哒
        this._tone(98.0, 1.1, "triangle", 0.11 * s, 0.02, 480);
        setTimeout(() => this._tone(146.83, 0.12, "sawtooth", 0.055 * s, 0.005, 950), 120);
        setTimeout(() => this._noiseBurst(0.14, 1400, 3.0, 0.05 * s), 210);
      } else if (key === "08") {
        // 16-bit 像素鲲鹏：经典 Chiptune 方波短琶音
        const i0 = Math.floor(Math.random() * 4);
        this._tone(CHIP_SCALE[i0], 0.13, "square", 0.055 * s, 0.004, 2400);
        setTimeout(() => this._tone(CHIP_SCALE[i0 + 1], 0.13, "square", 0.05 * s, 0.004, 2400), 115);
        setTimeout(() => this._tone(CHIP_SCALE[i0 + 2], 0.18, "triangle", 0.07 * s, 0.004), 230);
      } else if (key === "09") {
        // 非遗皮影毕方：竹板清脆双敲 + 暖锣余韵
        this._tone(1180, 0.07, "triangle", 0.08 * s, 0.003);
        setTimeout(() => this._tone(1420, 0.07, "triangle", 0.075 * s, 0.003), 135);
        setTimeout(() => this._tone(246.94, 1.0, "sine", 0.065 * s, 0.015), 260);
      } else if (key === "10") {
        // 青花瓷白泽：清越瓷磬纯音共鸣
        const f = [783.99, 880.0, 1046.5][Math.floor(Math.random() * 3)];
        this._tone(f, 1.5, "sine", 0.08 * s, 0.006);
        this._tone(f * 2.01, 0.65, "sine", 0.03 * s, 0.005);
      } else if (key === "11") {
        // 低多边形折纸帝江：欢快木琴三音节拍
        const base = PENTATONIC[2 + Math.floor(Math.random() * 4)];
        this._tone(base, 0.22, "triangle", 0.095 * s, 0.004, 2000);
        setTimeout(() => this._tone(base * 1.25, 0.22, "triangle", 0.085 * s, 0.004, 2000), 150);
        setTimeout(() => this._tone(base * 1.5, 0.30, "sine", 0.09 * s, 0.004), 300);
      } else if (key === "12") {
        // 岩彩青金因因乎：琵琶轮指 + 编钟余韵
        const f = PENTATONIC[Math.floor(Math.random() * 5)];
        this._tone(f * 2, 0.28, "sawtooth", 0.055 * s, 0.004, 1600);
        setTimeout(() => this._tone(f * 2.5, 0.26, "sawtooth", 0.05 * s, 0.004, 1600), 90);
        setTimeout(() => this._tone(f, 1.5, "sine", 0.095 * s, 0.012), 200);
      }
    }

    playEvolve(beastId, stage) {
      if (!this.enabled || !this.ctx) return;
      const isTech = (beastId === "02" || beastId === "07" || beastId === "08");
      const wave = beastId === "08" ? "square" : (isTech ? "sawtooth" : "triangle");
      const cutoff = isTech ? 1700 : 2200;
      const scale = beastId === "08" ? CHIP_SCALE : (beastId === "02" ? CYBER_SCALE : PENTATONIC);

      if (stage === 0) {
        this._tone(scale[2], 0.38, "sine", 0.09, 0.01);
        setTimeout(() => this._tone(scale[0], 0.52, "sine", 0.09, 0.01), 110);
        return;
      }

      const count = stage === 3 ? 4 : stage + 1;
      for (let i = 0; i < count; i++) {
        const freq = scale[Math.min(scale.length - 1, i + stage)];
        setTimeout(() => {
          this._tone(freq, stage === 3 ? 0.95 : 0.48, wave, (stage === 3 ? 0.11 : 0.09), 0.008, cutoff);
        }, i * (beastId === "08" ? 75 : 105));
      }
      if (stage === 3) {
        setTimeout(() => this.playRegionMotif(beastId, 1.1), 240);
      }
    }

    playHotspot(beastId, idx) {
      if (!this.enabled || !this.ctx) return;
      const scale = beastId === "08" ? CHIP_SCALE : PENTATONIC;
      const f = scale[(3 + (idx || 0)) % scale.length];
      const wave = beastId === "08" ? "square" : (beastId === "07" || beastId === "02" ? "triangle" : "sine");
      this._tone(f, 0.42, wave, 0.11, 0.005, 2200);
      setTimeout(() => this._tone(f * 1.5, 0.55, "sine", 0.07, 0.008), 80);
    }

    playScrollTurn() {
      if (!this.enabled || !this.ctx) return;
      this._noiseBurst(0.24, 1250, 1.4, 0.075);
      this._tone(293.66, 0.18, "sine", 0.045, 0.01);
    }
  }

  global.ShanhaiAudio12 = ShanhaiAudio12;
  global.ShanhaiAudio = ShanhaiAudio12; // 兼容旧接口名
})(window);
