// climateAdaptation.js — v1.7.4 四维气候记忆与完整聚落风貌演进
// 包含：四维慢速平滑气候记忆 + 双阈值滞回防抖 + 永久防灾避雷铜针 +
//       暖阳追日向日葵花圃 / 丰水滴水铜雨链与素陶缸 / 多风屋檐风铃与草坡彩绘小风车 /
//       高寒屋檐冰柱、窗棂霜花、暖灯冰晶折射、雪峰松枝雾凇冰尘 + 全项轻点微互动
(function (global) {
  'use strict';

  const Art = global.WeatherValley.ArtKit;
  const { clamp, lerp, smoothstep, hash1 } = Art;

  // 双阈值滞回防抖门槛（> 0.54 柔和绽放/凝结，< 0.24 温柔收拢/消融，彻底杜绝临界点反复闪烁）
  const HI_THRESH = 0.54;
  const LO_THRESH = 0.24;
  const AXES = ['windy', 'wet', 'sunny', 'cold'];
  const COMBO_HI = 0.46;
  const COMBO_LO = 0.19;
  const COMBO_AXES = ['sunnyWet', 'windyWet', 'coldSunny', 'coldWindy'];

  function easeOutBack(p) {
    const t = clamp(p, 0, 1);
    const c1 = 1.45;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  class ClimateAdaptation {
    constructor(sim, village, ecology, alpine, wonders, finale) {
      this.sim = sim;
      this.village = village;
      this.ecology = ecology;
      this.alpine = alpine;
      this.wonders = wonders;
      this.finale = finale;
      this.w = sim.w;
      this.h = sim.h;

      this.greenhouseSprite = this._bakeGreenhouseSprite();
      this.reset();
    }

    reset() {
      // 1) 四维慢速平滑气候记忆 [0..1]（上升 ~22s，回落 ~38s，允许四维自由混搭共存）
      this.memory = {
        windy: 0.14,
        wet: 0.18,
        sunny: 0.24,
        cold: 0.10,
      };
      this.active = {
        windy: false,
        wet: false,
        sunny: false,
        cold: false,
      };
      this.adapt = {
        windy: 0,
        wet: 0,
        sunny: 0,
        cold: 0,
      };

      // 2) 永久文明防灾智慧：驯服雷电（扑灭过一次雷火后永久立起避雷铜针）
      this.lightningTamed = false;
      this.rodBuildProgress = 0;
      this.tamedStrikes = 0;
      this.villageLightSurge = 0;

      this._prevFireCount = 0;
      this._rewardCooldown = 0;
      this._chimeAudioCooldown = 0;
      this._rainDropAudioCooldown = 0;
      this._icicleAudioCooldown = 0;

      // 避雷导流手绘视觉特效
      this.conductionArcs = [];
      this.captureRings = [];
      this.captureSparks = [];

      // 3) v1.7.3 三大可逆气候风貌设施
      this._initSunflowers();
      this._initRainChainRuntime();
      this._initWindFeatures();

      // 4) v1.7.4 高寒适应：屋檐冰柱颤光、融冰滴水、雪峰松枝雾凇银霜冰晶
      this._initColdFeatures();

      // 5) v1.9.0 四组双轴复合气候记忆与实体（暖阳丰水温房 / 多风丰水木铃廊 / 高寒暖阳雪山温泉 / 高寒多风经幡冰铃阵）
      this.comboMemory = { sunnyWet: 0.08, windyWet: 0.08, coldSunny: 0.06, coldWindy: 0.06 };
      this.comboActive = { sunnyWet: false, windyWet: false, coldSunny: false, coldWindy: false };
      this.comboAdapt = { sunnyWet: 0, windyWet: 0, coldSunny: 0, coldWindy: 0 };
      this._initDualClimateFeatures();

      this.climateMotes = []; // 向日葵花粉、风车微光、雨链水花与冰晶霜尘
    }

    _initDualClimateFeatures() {
      const sim = this.sim;
      this.greenhouse = {
        x: 1746,
        y: 736,
        shimmer: 0,
        petals: [],
      };
      this.onsen = {
        x: 2615,
        y: 676,
        steam: [],
        ripples: [],
        steamTimer: 0.2,
        rippleTimer: 0.8,
        warmBoost: 0,
      };
      this.pavilionBellSway = 0;
      this.pavilionBellVel = 0;
      this.flagIceSway = 0;
      this.flagIceVel = 0;
      this._comboBellAudioCooldown = 0;
    }

    /** 预烘焙清透吉卜力水彩玻璃温室花房图章（暖砖矮基 + 白木拱骨 + 冰清透绿玻璃穹顶 + 室内山茶与蕨叶） */
    _bakeGreenhouseSprite() {
      const W = 112;
      const H = 96;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const cx = 56;
      const by = 78;
      const ink = 'rgba(72, 62, 54, 0.56)';

      // 贴地柔影（单位圆等比椭圆）
      ctx.save();
      ctx.translate(cx + 2, by + 2);
      ctx.scale(40, 10);
      const sg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
      sg.addColorStop(0, 'rgba(38, 72, 52, 0.30)');
      sg.addColorStop(1, 'rgba(38, 72, 52, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 1) 室内朦胧葱郁绿植与山茶红花（先画在玻璃后，制造清透玻璃层次！）
      ctx.fillStyle = 'rgba(66, 128, 72, 0.68)';
      ctx.beginPath();
      ctx.arc(cx - 14, by - 14, 11, 0, Math.PI * 2);
      ctx.arc(cx + 12, by - 16, 12, 0, Math.PI * 2);
      ctx.arc(cx - 1, by - 22, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(116, 178, 86, 0.65)';
      ctx.beginPath();
      ctx.arc(cx - 6, by - 25, 8.5, 0, Math.PI * 2);
      ctx.arc(cx + 8, by - 21, 8.0, 0, Math.PI * 2);
      ctx.fill();
      // 温室里盛放的珊瑚红与樱粉山茶花点
      const camellias = [[-13, -18, '#f07886'], [-2, -28, '#ffabc0'], [11, -22, '#f58c76'], [4, -15, '#ffd878'], [-8, -13, '#f7a4ba']];
      for (let i = 0; i < camellias.length; i++) {
        const [ox, oy, col] = camellias[i];
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cx + ox, by + oy, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) 清透水彩薄荷玻璃拱穹外壳
      const traceDome = () => {
        ctx.beginPath();
        ctx.moveTo(cx - 32, by - 8);
        ctx.lineTo(cx - 32, by - 24);
        ctx.bezierCurveTo(cx - 32, by - 44, cx - 14, by - 52, cx, by - 52);
        ctx.bezierCurveTo(cx + 14, by - 52, cx + 32, by - 44, cx + 32, by - 24);
        ctx.lineTo(cx + 32, by - 8);
        ctx.closePath();
      };
      ctx.save();
      traceDome();
      const glassGrad = ctx.createLinearGradient(cx - 32, by - 52, cx + 32, by - 8);
      glassGrad.addColorStop(0.0, 'rgba(232, 252, 250, 0.56)');
      glassGrad.addColorStop(0.45, 'rgba(182, 234, 232, 0.34)');
      glassGrad.addColorStop(1.0, 'rgba(136, 198, 206, 0.42)');
      ctx.fillStyle = glassGrad;
      ctx.fill();
      ctx.clip();

      // 两条明快斜向日光玻璃反光带
      ctx.fillStyle = 'rgba(255, 255, 250, 0.38)';
      ctx.beginPath();
      ctx.moveTo(cx - 24, by - 54); ctx.lineTo(cx - 12, by - 54);
      ctx.lineTo(cx - 28, by - 8);  ctx.lineTo(cx - 36, by - 8);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 2, by - 54);  ctx.lineTo(cx + 9, by - 54);
      ctx.lineTo(cx - 8, by - 8);   ctx.lineTo(cx - 14, by - 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 3) 白色手绘雕花木拱骨与玻璃窗格
      ctx.strokeStyle = '#fbf7ec';
      ctx.lineWidth = 1.9;
      traceDome();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(248, 245, 234, 0.88)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      // 竖向拱肋
      ctx.moveTo(cx - 16, by - 8); ctx.quadraticCurveTo(cx - 16, by - 42, cx - 7, by - 50);
      ctx.moveTo(cx + 16, by - 8); ctx.quadraticCurveTo(cx + 16, by - 42, cx + 7, by - 50);
      ctx.moveTo(cx, by - 8);      ctx.lineTo(cx, by - 52);
      // 横向檐梁
      ctx.moveTo(cx - 32, by - 25); ctx.lineTo(cx + 32, by - 25);
      ctx.moveTo(cx - 26, by - 38); ctx.lineTo(cx + 26, by - 38);
      ctx.stroke();

      // 4) 顶部小巧通风玻璃顶亭
      ctx.fillStyle = 'rgba(232, 250, 248, 0.72)';
      ctx.strokeStyle = '#fbf7ec';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(cx - 9, by - 51);
      ctx.lineTo(cx, by - 59);
      ctx.lineTo(cx + 9, by - 51);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 5) 暖红陶砖矮墙底座 + 小拱玻璃花门
      const brickGrad = ctx.createLinearGradient(cx - 33, by - 9, cx + 33, by + 2);
      brickGrad.addColorStop(0, '#d88e68');
      brickGrad.addColorStop(0.55, '#bd7250');
      brickGrad.addColorStop(1, '#94563c');
      ctx.fillStyle = brickGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.fillRect(cx - 33, by - 9, 66, 11);
      ctx.strokeRect(cx - 33, by - 9, 66, 11);

      // 中央拱门白框
      ctx.fillStyle = 'rgba(255, 244, 198, 0.52)';
      ctx.strokeStyle = '#fdf8ec';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 7, by + 2);
      ctx.lineTo(cx - 7, by - 17);
      ctx.arc(cx, by - 17, 7, Math.PI, 0);
      ctx.lineTo(cx + 7, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 外缘细暖棕收边
      ctx.strokeStyle = 'rgba(84, 72, 60, 0.42)';
      ctx.lineWidth = 0.95;
      traceDome();
      ctx.stroke();

      return { canvas: c, anchorX: cx, anchorY: by };
    }

    _initSunflowers() {
      const sim = this.sim;
      const specs = [
        // 花圃 A：石桥东侧与果蔬棚西侧间的向阳草坡（远离路灯 1044 与集棚 1148）
        { x: 1072, dy: 58, stemH: 25, headR: 8.6, scale: 0.94, seed: 1.3 },
        { x: 1087, dy: 65, stemH: 30, headR: 9.8, scale: 1.04, seed: 3.7 },
        { x: 1100, dy: 57, stemH: 22, headR: 8.0, scale: 0.88, seed: 6.1 },
        // 花圃 B：谷仓与大风车前方的开阔向阳草坪（远离篝火 1352 与路灯 1595）
        { x: 1488, dy: 88, stemH: 26, headR: 8.8, scale: 0.96, seed: 9.4 },
        { x: 1508, dy: 94, stemH: 32, headR: 10.2, scale: 1.08, seed: 12.1 },
        { x: 1528, dy: 86, stemH: 28, headR: 9.2, scale: 0.98, seed: 15.6 },
        { x: 1546, dy: 92, stemH: 23, headR: 8.2, scale: 0.90, seed: 18.2 },
      ];
      this.sunflowers = specs.map((sp) => ({
        x: sp.x,
        y: sim.getGroundY(sp.x) + sp.dy,
        stemH: sp.stemH,
        headR: sp.headR,
        scale: sp.scale,
        seed: sp.seed,
        lookX: 0,
        lookY: -0.35,
        sleep: 0,
        bounce: 0,
        bounceVel: 0,
      }));
    }

    _initRainChainRuntime() {
      this.rainChainState = {
        barn:      { fill: 0.38, sway: 0, swayVel: 0, dropTimer: 0.4, drops: [], ripples: [] },
        bakery:    { fill: 0.34, sway: 0, swayVel: 0, dropTimer: 0.6, drops: [], ripples: [] },
        watermill: { fill: 0.46, sway: 0, swayVel: 0, dropTimer: 0.5, drops: [], ripples: [] },
      };
    }

    _initWindFeatures() {
      const sim = this.sim;
      this.chimeState = {
        cottage:   { sway: 0, swayVel: 0, tagWave: 0, ringTimer: 2.2 },
        alpineHut: { sway: 0, swayVel: 0, tagWave: 1.4, ringTimer: 2.8 },
        stall:     { sway: 0, swayVel: 0, tagWave: 2.7, ringTimer: 3.1 },
      };

      const pwSpecs = [
        { x: 836,  dy: 56, stickH: 25, bladeR: 9.2,  cA: '#ea7a58', cB: '#fff6de', seed: 1.1 },
        { x: 1238, dy: 76, stickH: 29, bladeR: 10.2, cA: '#5ba4be', cB: '#f6fbff', seed: 3.4 },
        { x: 1666, dy: 72, stickH: 31, bladeR: 10.8, cA: '#efb94e', cB: '#fff9e2', seed: 5.8 },
        { x: 1852, dy: 74, stickH: 27, bladeR: 9.6,  cA: '#7bb468', cB: '#f5fbe8', seed: 8.2 },
        { x: 2635, dy: 64, stickH: 26, bladeR: 9.4,  cA: '#a688cf', cB: '#f8f2ff', seed: 10.6 },
      ];
      this.pinwheels = pwSpecs.map((sp) => ({
        x: sp.x,
        y: sim.getGroundY(sp.x) + sp.dy,
        stickH: sp.stickH,
        bladeR: sp.bladeR,
        cA: sp.cA,
        cB: sp.cB,
        seed: sp.seed,
        angle: sp.seed,
        angVel: 1.2,
        tilt: 0,
      }));
    }

    _initColdFeatures() {
      // 各建筑屋檐冰柱轻点颤动与晶光响应状态
      this.icicleShimmer = {
        cottage: 0,
        barn: 0,
        bakery: 0,
        watermill: 0,
        alpineHut: 0,
      };
      this.diamondDust = []; // 雾凇松枝随风飘落的银霜冰晶微尘
      this.icicleMeltDrips = [];
    }

    /** 供渲染与手账读取任意维度的连续适应度 [0..1] */
    getAdaptation(axis) {
      return this.adapt[axis] || 0;
    }

    /** v1.9.0 供渲染、生态与手账读取双轴复合气候适应度 [0..1] */
    getComboAdaptation(axis) {
      return (this.comboAdapt && this.comboAdapt[axis]) || 0;
    }

    /** v1.9.0 供 seasonalEcosystem 蜂箱查询：温室花房盛开时酿蜜速度提升至 1.65x */
    getGreenhouseBoost() {
      return this.comboAdapt && this.comboAdapt.sunnyWet > 0.45 ? 1.65 : 1.0;
    }

    /** v1.9.0 供 easternEcology 梅花鹿查询：雪山露天温泉是否正在氤氲开放 */
    getActiveOnsenSpot() {
      if (this.comboAdapt && this.comboAdapt.coldSunny > 0.48 && this.onsen) {
        return { x: this.onsen.x, y: this.onsen.y, strength: this.comboAdapt.coldSunny };
      }
      return null;
    }

    /** v1.9.0 供 villageLife 村民查询：多风丰水石桥风雨廊是否可避雨观雨 */
    getBridgeShelterSpot() {
      if (this.comboAdapt && this.comboAdapt.windyWet > 0.48) {
        return { x: this.sim.config.landmarks.bridgeX - 40, x2: this.sim.config.landmarks.bridgeX + 40 };
      }
      return null;
    }

    /** 供外部读取完整气候记忆与防灾智慧快照 */
    getMemorySnapshot() {
      return {
        memory: Object.assign({}, this.memory),
        active: Object.assign({}, this.active),
        adapt: Object.assign({}, this.adapt),
        comboAdapt: Object.assign({}, this.comboAdapt),
        lightningTamed: this.lightningTamed,
        tamedStrikes: this.tamedStrikes,
      };
    }

    /** v1.7.5 + v1.9.0 序列化四维 + 双轴气候记忆与永久防灾智慧（100% 向下兼容） */
    exportState() {
      return {
        memory: Object.assign({}, this.memory),
        active: Object.assign({}, this.active),
        adapt: Object.assign({}, this.adapt),
        comboMemory: Object.assign({}, this.comboMemory),
        comboActive: Object.assign({}, this.comboActive),
        comboAdapt: Object.assign({}, this.comboAdapt),
        lightningTamed: !!this.lightningTamed,
        tamedStrikes: this.tamedStrikes | 0,
      };
    }

    /** v1.7.5 + v1.9.0 静默还原持久化的气候风貌与避雷铜针 */
    importState(data) {
      if (!data || typeof data !== 'object') return;
      for (let i = 0; i < AXES.length; i++) {
        const k = AXES[i];
        if (data.memory && typeof data.memory[k] === 'number') {
          this.memory[k] = clamp(data.memory[k], 0, 1);
        }
        if (data.active && typeof data.active[k] === 'boolean') {
          this.active[k] = data.active[k];
        }
        if (data.adapt && typeof data.adapt[k] === 'number') {
          this.adapt[k] = clamp(data.adapt[k], 0, 1);
        }
      }
      for (let i = 0; i < COMBO_AXES.length; i++) {
        const ck = COMBO_AXES[i];
        if (data.comboMemory && typeof data.comboMemory[ck] === 'number') {
          this.comboMemory[ck] = clamp(data.comboMemory[ck], 0, 1);
        }
        if (data.comboActive && typeof data.comboActive[ck] === 'boolean') {
          this.comboActive[ck] = data.comboActive[ck];
        }
        if (data.comboAdapt && typeof data.comboAdapt[ck] === 'number') {
          this.comboAdapt[ck] = clamp(data.comboAdapt[ck], 0, 1);
        }
      }
      if (data.lightningTamed) {
        this.lightningTamed = true;
        this.rodBuildProgress = 1.0;
        this.tamedStrikes = Math.max(0, data.tamedStrikes | 0);
      }
    }

    /** v1.8.0 切出冬季进入春夏秋时，温柔加速屋檐冰柱与窗霜的融化退场 */
    onSeasonWarmup(strength = 0.6) {
      this.memory.cold = Math.min(this.memory.cold, lerp(0.32, 0.08, clamp(strength, 0, 1)));
      this.active.cold = false;
    }

    /** 玩家划空掀风时：累计多风记忆 + 拨动风铃小风车 + 摇落雾凇松枝上的晶亮银霜！ */
    onWindGust(wx, wy, vx, vy) {
      const spd = Math.hypot(vx, vy);
      if (spd < 35) return;

      this.memory.windy = clamp(this.memory.windy + clamp(spd / 480, 0.1, 1.0) * 0.018, 0, 1);

      if (this.adapt.windy > 0.08) {
        for (let i = 0; i < this.pinwheels.length; i++) {
          const pw = this.pinwheels[i];
          const d = Math.hypot(pw.x - wx, pw.y - pw.stickH - wy);
          if (d < 260) {
            const k = 1 - d / 260;
            pw.angVel = clamp(pw.angVel + (vx >= 0 ? 1 : -1) * clamp(spd / 42, 2, 11) * k, -26, 26);
          }
        }
        const chimes = this.getActiveWindChimes();
        for (let i = 0; i < chimes.length; i++) {
          const ch = chimes[i];
          const d = Math.hypot(ch.x - wx, ch.topY + 12 - wy);
          if (d < 220) {
            const k = 1 - d / 220;
            ch.st.swayVel = clamp(ch.st.swayVel + clamp(vx * 0.012, -3.5, 3.5) * k, -6, 6);
            if (spd > 130 && this._chimeAudioCooldown <= 0) {
              this._chimeAudioCooldown = 1.6;
              if (this.sim.audio && this.sim.audio.playWindChime) {
                this.sim.audio.playWindChime(ch.x, clamp(spd / 320, 0.3, 1.0));
              }
            }
          }
        }
      }

      // v1.9.0 划风掠过桥头风雨木铃廊或高山经幡冰铃阵 -> 摇响铃铛并扬起冰晶！
      if (this.comboAdapt.windyWet > 0.25 && Math.abs(wx - this.sim.config.landmarks.bridgeX) < 180) {
        this.pavilionBellVel = clamp(this.pavilionBellVel + clamp(vx * 0.015, -4, 4), -7, 7);
        if (spd > 125 && this._comboBellAudioCooldown <= 0 && this.sim.audio && this.sim.audio.playWoodenBell) {
          this._comboBellAudioCooldown = 1.5;
          this.sim.audio.playWoodenBell(this.sim.config.landmarks.bridgeX, false);
        }
      }
      if (this.comboAdapt.coldWindy > 0.25 && wx > 3040 && wx < 3680) {
        this.flagIceVel = clamp(this.flagIceVel + clamp(vx * 0.016, -4.5, 4.5), -8, 8);
        this._spawnDiamondDust(clamp(wx, 3110, 3610), this.sim.getGroundY(clamp(wx, 3110, 3610)) - 22, 4, vx * 0.16);
        if (spd > 115 && this._comboBellAudioCooldown <= 0 && this.sim.audio && this.sim.audio.playWoodenBell) {
          this._comboBellAudioCooldown = 1.6;
          this.sim.audio.playWoodenBell(wx, true);
        }
      }

      // 划风掠过结了雾凇的松柏林 -> 抖落成片晶莹闪烁的银霜冰晶（Diamond Dust）！
      const coldLvl = Math.max(this.adapt.cold, this.alpine && this.alpine.iceCover > 0.3 ? 0.35 : 0);
      if (coldLvl > 0.14 && wx > 1920 && wx < 3220) {
        for (let i = 0; i < this.sim.trees.length; i++) {
          const tr = this.sim.trees[i];
          if (tr.kind === 'oak') continue;
          const ty = this.sim.getGroundY(tr.x) + tr.yOffset - 56 * tr.scale;
          if (Math.hypot(tr.x - wx, ty - wy) < 180) {
            this._spawnDiamondDust(tr.x + (Math.random() - 0.5) * 32, ty + (Math.random() - 0.5) * 32, 3, vx * 0.16);
          }
        }
      }
    }

    // ==================== 锚点清单（避雷铜针 / 铜雨链 / 屋檐风铃 / 屋檐冰柱霜窗） ====================

    getActiveLightningRods() {
      if (!this.lightningTamed || this.rodBuildProgress < 0.35) return [];
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const rods = [];

      const wx = lm.windmillX;
      const wy = sim.getGroundY(wx) + 10;
      rods.push({
        id: 'windmill',
        x: wx,
        anchorY: wy,
        baseX: wx,
        baseY: wy - 81,
        tipX: wx,
        tipY: wy - 103,
        captureRadius: 210,
        wirePts: [
          { x: wx, y: wy - 82 },
          { x: wx + 13, y: wy - 70 },
          { x: wx + 17, y: wy - 36 },
          { x: wx + 22, y: wy + 1 },
        ],
      });

      if (this.village && this.village.buildProgress.bellTower >= 0.92) {
        const tx = lm.bellTowerX;
        const ty = sim.getGroundY(tx) + 6;
        rods.push({
          id: 'bellTower',
          x: tx,
          anchorY: ty,
          baseX: tx,
          baseY: ty - 128,
          tipX: tx,
          tipY: ty - 156,
          captureRadius: 240,
          wirePts: [
            { x: tx, y: ty - 128 },
            { x: tx + 11, y: ty - 95 },
            { x: tx + 14, y: ty - 58 },
            { x: tx + 17, y: ty + 1 },
          ],
        });
      }

      const hx = lm.alpineHutX;
      const hy = sim.getGroundY(hx) + 10;
      rods.push({
        id: 'alpineHut',
        x: hx,
        anchorY: hy,
        baseX: hx,
        baseY: hy - 56,
        tipX: hx,
        tipY: hy - 77,
        captureRadius: 220,
        wirePts: [
          { x: hx, y: hy - 56 },
          { x: hx - 22, y: hy - 32 },
          { x: hx - 22, y: hy + 1 },
        ],
      });

      return rods;
    }

    getActiveRainChains() {
      if (this.adapt.wet <= 0.02) return [];
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const list = [];

      // 1) 暖木谷仓左檐（避开农舍晾衣绳与谷仓右侧干草垛，100% 开阔无穿插）
      const bnx = lm.barnX;
      const bny = sim.getGroundY(bnx) + 12;
      list.push({
        id: 'barn',
        x: bnx - 28,
        topY: bny - 25,
        groundY: bny + 2,
        anchorY: bny,
        cups: 4,
        st: this.rainChainState.barn,
      });

      // 2) Lv.1 烘焙小屋左檐
      if (this.village && this.village.buildProgress.bakery >= 0.92) {
        const bx = lm.bakeryX;
        const by = sim.getGroundY(bx) + 8;
        list.push({
          id: 'bakery',
          x: bx - 32,
          topY: by - 30,
          groundY: by + 2,
          anchorY: by,
          cups: 4,
          st: this.rainChainState.bakery,
        });
      }

      // 3) 东侧叠瀑水车木坊左檐（位于墙角与左外侧松木原木垛之间的清爽空位）
      if (this.wonders) {
        const mx = this.wonders.millX;
        const my = this.wonders.millY;
        list.push({
          id: 'watermill',
          x: mx - 26,
          topY: my - 28,
          groundY: my + 2,
          anchorY: my,
          cups: 4,
          st: this.rainChainState.watermill,
        });
      }
      return list;
    }

    getActiveWindChimes() {
      if (this.adapt.windy <= 0.02) return [];
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const list = [];

      const hx = lm.cottageX;
      const hy = sim.getGroundY(hx) + 10;
      list.push({
        id: 'cottage',
        x: hx - 47,
        topY: hy - 35,
        anchorY: hy,
        bellColor: '#8ecfd0',
        tagColor: '#e46c56',
        st: this.chimeState.cottage,
      });

      const ahx = lm.alpineHutX;
      const ahy = sim.getGroundY(ahx) + 10;
      list.push({
        id: 'alpineHut',
        x: ahx - 25,
        topY: ahy - 27,
        anchorY: ahy,
        bellColor: '#a2d4e8',
        tagColor: '#f2c85c',
        st: this.chimeState.alpineHut,
      });

      if (this.village && this.village.buildProgress.stall >= 0.92) {
        const sx = lm.stallX;
        const sy = sim.getGroundY(sx) + 48;
        list.push({
          id: 'stall',
          x: sx + 21,
          topY: sy - 26,
          anchorY: sy,
          bellColor: '#f6d486',
          tagColor: '#69a8b8',
          st: this.chimeState.stall,
        });
      }
      return list;
    }

    /** v1.7.4 高寒屋檐冰柱与窗棂霜花锚点清单（精确对齐 5 座核心建筑的檐口与暖窗） */
    getActiveColdStructures() {
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const baseCold = this.adapt.cold;
      const alpineIce = this.alpine ? this.alpine.iceCover : 0;
      // 东侧高寒气象小屋海拔高，即使山谷尚在初寒也会率先垂出精致冰柱
      const alpineCold = clamp(Math.max(baseCold, alpineIce * 0.85), 0, 1);

      if (baseCold <= 0.02 && alpineCold <= 0.05) return [];

      const list = [];

      if (baseCold > 0.02) {
        // 1) 红瓦农舍（檐口弧线 + 左右暖格窗）
        const hx = lm.cottageX;
        const hy = sim.getGroundY(hx) + 10;
        list.push({
          id: 'cottage',
          cx: hx,
          anchorY: hy,
          eaveY: hy - 35.5,
          eaveHalfW: 45,
          eaveArch: -2.0,
          icicleCount: 11,
          strength: baseCold,
          windows: [
            { x: hx - 21.5, y: hy - 22, w: 12, h: 12 },
            { x: hx + 21.5, y: hy - 22, w: 12, h: 12 },
          ],
          seed: 1.7,
        });

        // 2) 暖木谷仓（屋檐冰柱 + 阁楼小圆霜窗）
        const bx = lm.barnX;
        const by = sim.getGroundY(bx) + 12;
        list.push({
          id: 'barn',
          cx: bx,
          anchorY: by,
          eaveY: by - 25.0,
          eaveHalfW: 28,
          eaveArch: 0,
          icicleCount: 7,
          strength: baseCold * 0.92,
          windows: [],
          roundWindow: { x: bx, y: by - 35, r: 3.6 },
          seed: 4.3,
        });

        // 3) Lv.1 烘焙小屋（烤炉燃起时冰柱略融变短，凸显生活温度！）
        if (this.village && this.village.buildProgress.bakery >= 0.92) {
          const bkx = lm.bakeryX;
          const bky = sim.getGroundY(bkx) + 8;
          const ovenWarm = this.ecology && this.ecology.bakeryOvenTimer > 0.5 ? 0.62 : 1.0;
          list.push({
            id: 'bakery',
            cx: bkx,
            anchorY: bky,
            eaveY: bky - 30.2,
            eaveHalfW: 32,
            eaveArch: -1.5,
            icicleCount: 8,
            strength: baseCold * ovenWarm,
            windows: [{ x: bkx + 11, y: bky - 14, w: 20, h: 12 }],
            seed: 7.9,
          });
        }
      }

      // 4) 东侧叠瀑水车木坊（近溪谷水汽充沛，高寒时冰柱晶莹饱满）
      const millCold = clamp(Math.max(baseCold, alpineIce * 0.55), 0, 1);
      if (this.wonders && millCold > 0.04) {
        const mx = this.wonders.millX;
        const my = this.wonders.millY;
        list.push({
          id: 'watermill',
          cx: mx,
          anchorY: my,
          eaveY: my - 28.2,
          eaveHalfW: 31,
          eaveArch: -1.4,
          icicleCount: 8,
          strength: millCold,
          windows: [{ x: mx - 6, y: my - 19, w: 12, h: 10 }],
          seed: 11.2,
        });
      }

      // 5) 东侧雪山气象石木小屋
      if (alpineCold > 0.05) {
        const ahx = lm.alpineHutX;
        const ahy = sim.getGroundY(ahx) + 10;
        list.push({
          id: 'alpineHut',
          cx: ahx,
          anchorY: ahy,
          eaveY: ahy - 26.8,
          eaveHalfW: 26,
          eaveArch: 0,
          icicleCount: 7,
          strength: alpineCold,
          windows: [{ x: ahx + 8.5, y: ahy - 17, w: 13, h: 10 }],
          seed: 15.8,
        });
      }

      return list;
    }

    // ==================== 避雷铜针捕获与回馈（v1.7.2） ====================

    tryCaptureLightning(startX, startY, endX) {
      const rods = this.getActiveLightningRods();
      if (rods.length === 0) return null;

      let bestRod = null;
      let bestDist = Infinity;
      for (let i = 0; i < rods.length; i++) {
        const r = rods[i];
        const dx = Math.abs(r.tipX - endX);
        if (dx <= r.captureRadius && dx < bestDist) {
          bestDist = dx;
          bestRod = r;
        }
      }
      return bestRod;
    }

    onLightningCaptured(rod) {
      if (!rod) return;
      this.tamedStrikes++;
      this.villageLightSurge = 1.0;

      if (this.conductionArcs.length < 6) {
        this.conductionArcs.push({
          pts: rod.wirePts.map((p) => ({ x: p.x, y: p.y })),
          tipX: rod.tipX,
          tipY: rod.tipY,
          life: 0.88,
          maxLife: 0.88,
        });
      }

      this.captureRings.push(
        { x: rod.tipX, y: rod.tipY, r: 6, maxR: 72, color: '#ffe694', life: 0.95, maxLife: 0.95 },
        { x: rod.tipX, y: rod.tipY, r: 4, maxR: 44, color: '#c8f0ff', life: 0.70, maxLife: 0.70 }
      );

      const groundPt = rod.wirePts[rod.wirePts.length - 1];
      if (this.sim.seasonal && this.sim.seasonal.onLightningStrike) {
        this.sim.seasonal.onLightningStrike(groundPt.x, groundPt.y);
      }
      for (let i = 0; i < 16; i++) {
        if (this.captureSparks.length >= 64) break;
        const atTop = i < 10;
        const ox = atTop ? rod.tipX : groundPt.x;
        const oy = atTop ? rod.tipY : groundPt.y - 2;
        const ang = atTop ? Math.random() * Math.PI * 2 : -Math.PI * (0.15 + Math.random() * 0.7);
        const spd = atTop ? 36 + Math.random() * 72 : 24 + Math.random() * 48;
        this.captureSparks.push({
          x: ox,
          y: oy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (atTop ? 12 : 24),
          r: 1.5 + Math.random() * 1.6,
          color: i % 3 === 0 ? '#e4f8ff' : '#ffe282',
          life: 0.45 + Math.random() * 0.45,
          maxLife: 0.90,
        });
      }

      if (rod.id === 'bellTower' && this.finale) {
        this.finale.bellExcite = 1.0;
        this.finale.spawnPulse(rod.x, rod.anchorY - 84, '#ffe892', 92, 1.2);
      }

      if (this.sim.audio && this.sim.audio.playLightningTamed) {
        this.sim.audio.playLightningTamed(rod.x);
      }

      if (this._rewardCooldown <= 0 && this.village) {
        this._rewardCooldown = 6.0;
        this.village.addProsperity(1.2, rod.tipX, rod.tipY - 12, 'sparkle');
        for (let i = 0; i < this.village.villagers.length; i++) {
          const v = this.village.villagers[i];
          if (!v.restingIndoors && Math.abs(v.x - rod.x) < 280 && (v.state === 'idle' || v.state === 'walk')) {
            v.state = 'cheer';
            v.stateTimer = 1.3;
          }
        }
      }
    }

    _unlockLightningTaming() {
      if (this.lightningTamed) return;
      this.lightningTamed = true;
      this.rodBuildProgress = 0.02;

      const lm = this.sim.config.landmarks;
      const wx = lm.windmillX;
      const wy = this.sim.getGroundY(wx) + 10 - 92;
      this.captureRings.push({ x: wx, y: wy, r: 6, maxR: 54, color: '#ffe594', life: 1.05, maxLife: 1.05 });

      const hx = lm.alpineHutX;
      const hy = this.sim.getGroundY(hx) + 10 - 66;
      this.captureRings.push({ x: hx, y: hy, r: 6, maxR: 50, color: '#ffe594', life: 1.05, maxLife: 1.05 });

      if (this.village && this.village.buildProgress.bellTower >= 0.92) {
        const tx = lm.bellTowerX;
        const ty = this.sim.getGroundY(tx) + 6 - 140;
        this.captureRings.push({ x: tx, y: ty, r: 6, maxR: 60, color: '#ffe594', life: 1.05, maxLife: 1.05 });
      }

      if (this.sim.audio && this.sim.audio.playRodInstalled) {
        this.sim.audio.playRodInstalled(wx);
      }
    }

    // ==================== v1.7.3 + v1.7.4 轻点微互动与指针悬停检测 ====================

    hitTestInteractive(wx, wy) {
      // 1) 盛开的向日葵
      if (this.adapt.sunny > 0.28) {
        for (let i = 0; i < this.sunflowers.length; i++) {
          const sf = this.sunflowers[i];
          if (Math.hypot(wx - sf.x, wy - (sf.y - sf.stemH * 0.72)) < 20) {
            return { type: 'sunflower', target: sf };
          }
        }
      }
      // 2) 草坡彩绘小风车与屋檐风铃
      if (this.adapt.windy > 0.25) {
        for (let i = 0; i < this.pinwheels.length; i++) {
          const pw = this.pinwheels[i];
          if (Math.hypot(wx - pw.x, wy - (pw.y - pw.stickH)) < 20) {
            return { type: 'pinwheel', target: pw };
          }
        }
        const chimes = this.getActiveWindChimes();
        for (let i = 0; i < chimes.length; i++) {
          const ch = chimes[i];
          if (Math.hypot(wx - ch.x, wy - (ch.topY + 13)) < 18) {
            return { type: 'chime', target: ch };
          }
        }
      }
      // 3) 屋檐红铜雨链与素陶缸
      if (this.adapt.wet > 0.25) {
        const chains = this.getActiveRainChains();
        for (let i = 0; i < chains.length; i++) {
          const rc = chains[i];
          if (Math.abs(wx - rc.x) < 16 && wy >= rc.topY - 4 && wy <= rc.groundY + 8) {
            return { type: 'rainChain', target: rc };
          }
        }
      }
      // 3b) v1.9.0 双轴复合气候风貌微互动（玻璃温室花房 / 雪山露天温泉 / 祈风木铃廊 / 垭口经幡冰铃阵）
      if (this.comboAdapt.sunnyWet > 0.35 && this.greenhouse) {
        if (Math.hypot(wx - this.greenhouse.x, wy - (this.greenhouse.y - 24)) < 38) {
          return { type: 'greenhouse', target: this.greenhouse };
        }
      }
      if (this.comboAdapt.coldSunny > 0.35 && this.onsen) {
        if (Math.hypot((wx - this.onsen.x) / 42, (wy - this.onsen.y) / 22) <= 1.0) {
          return { type: 'onsen', target: this.onsen };
        }
      }
      if (this.comboAdapt.windyWet > 0.35) {
        const bx = this.sim.config.landmarks.bridgeX;
        const by = this.sim.getGroundY(bx) + 12;
        if (
          Math.hypot(wx - (bx - 42), wy - (by - 18)) < 24 ||
          Math.hypot(wx - (bx + 42), wy - (by - 18)) < 24
        ) {
          return { type: 'windRainPavilion', x: wx, y: wy };
        }
      }
      if (this.comboAdapt.coldWindy > 0.35) {
        const yW = this.sim.getGroundY(3152) - 22;
        const yE = this.sim.getGroundY(3586) - 22;
        if (
          (Math.abs(wx - 3152) < 52 && Math.abs(wy - yW) < 26) ||
          (Math.abs(wx - 3586) < 42 && Math.abs(wy - yE) < 26)
        ) {
          return { type: 'alpineFlags', x: wx, y: wy };
        }
      }

      // 4) v1.7.4 屋檐晶莹冰柱（严锁檐口细带，避免抢占整个建筑本体的地标互动热区！）
      const coldList = this.getActiveColdStructures();
      for (let i = 0; i < coldList.length; i++) {
        const cs = coldList[i];
        if (cs.strength < 0.28) continue;
        if (Math.abs(wx - cs.cx) <= cs.eaveHalfW + 4 && wy >= cs.eaveY - 5 && wy <= cs.eaveY + 13) {
          return { type: 'icicles', target: cs };
        }
      }
      return null;
    }

    handleTap(wx, wy) {
      const hit = this.hitTestInteractive(wx, wy);
      if (!hit) return false;
      const audio = this.sim.audio;

      if (hit.type === 'sunflower') {
        const sf = hit.target;
        sf.bounceVel += (Math.random() < 0.5 ? -1 : 1) * 7.5;
        this._spawnMotes(sf.x, sf.y - sf.stemH, 6, '#ffe578');
        if (audio && audio.playWishChime) audio.playWishChime();
        return true;
      }

      if (hit.type === 'pinwheel') {
        const pw = hit.target;
        pw.angVel = (pw.angVel >= 0 ? 1 : -1) * Math.max(18, Math.abs(pw.angVel) + 12);
        this._spawnMotes(pw.x, pw.y - pw.stickH, 6, pw.cA);
        if (audio && audio.playWindChime) audio.playWindChime(pw.x, 0.72);
        return true;
      }

      if (hit.type === 'chime') {
        const ch = hit.target;
        ch.st.swayVel += (Math.random() < 0.5 ? -1 : 1) * 4.5;
        this._spawnMotes(ch.x, ch.topY + 12, 5, '#e8fbff');
        if (audio && audio.playWindChime) audio.playWindChime(ch.x, 0.92);
        return true;
      }

      if (hit.type === 'rainChain') {
        const rc = hit.target;
        rc.st.swayVel += (Math.random() < 0.5 ? -1 : 1) * 3.8;
        rc.st.drops.push({ t: 0.04, spd: 1.55 });
        rc.st.ripples.push({ r: 1.5, maxR: 7.5, life: 0.65, maxLife: 0.65 });
        this._spawnMotes(rc.x, rc.groundY - 7, 5, '#c8f2ff');
        if (audio && audio.playRainChainDrop) audio.playRainChainDrop(rc.x, 0.95);
        return true;
      }

      if (hit.type === 'greenhouse') {
        this.greenhouse.shimmer = 1.0;
        this._spawnMotes(this.greenhouse.x, this.greenhouse.y - 34, 9, '#ffb4c8');
        this._spawnMotes(this.greenhouse.x, this.greenhouse.y - 26, 5, '#ffe88e');
        if (audio && audio.playGreenhouseChime) audio.playGreenhouseChime(this.greenhouse.x);
        if (this.village) this.village.addProsperity(0.85, this.greenhouse.x, this.greenhouse.y - 54, 'heart');
        return true;
      }

      if (hit.type === 'onsen') {
        this.onsen.warmBoost = 1.0;
        this.onsen.ripples.push({ r: 4, maxR: 32, life: 1.1, maxLife: 1.1 });
        for (let k = 0; k < 5; k++) {
          if (this.onsen.steam.length < 24) {
            this.onsen.steam.push({
              x: this.onsen.x + (Math.random() - 0.5) * 44,
              y: this.onsen.y - 4,
              vx: this.sim.wind * 0.1 + (Math.random() - 0.5) * 10,
              vy: -22 - Math.random() * 16,
              r: 6 + Math.random() * 6,
              life: 1.9 + Math.random() * 0.8,
              maxLife: 2.7,
            });
          }
        }
        this._spawnMotes(this.onsen.x, this.onsen.y - 10, 6, '#e6fcff');
        if (audio && audio.playOnsenBubble) audio.playOnsenBubble(this.onsen.x);
        return true;
      }

      if (hit.type === 'windRainPavilion') {
        this.pavilionBellVel += (Math.random() < 0.5 ? -1 : 1) * 5.2;
        this._spawnMotes(hit.x, hit.y - 4, 6, '#ffe6a8');
        if (audio && audio.playWoodenBell) audio.playWoodenBell(hit.x, false);
        return true;
      }

      if (hit.type === 'alpineFlags') {
        this.flagIceVel += (Math.random() < 0.5 ? -1 : 1) * 5.5;
        this._spawnDiamondDust(hit.x, hit.y, 8, this.sim.wind * 0.14);
        if (audio && audio.playWoodenBell) audio.playWoodenBell(hit.x, true);
        return true;
      }

      if (hit.type === 'icicles') {
        const cs = hit.target;
        this.icicleShimmer[cs.id] = 1.0;
        this._spawnDiamondDust(wx, cs.eaveY + 6, 8, this.sim.wind * 0.14);
        if (audio && audio.playIcicleChime && this._icicleAudioCooldown <= 0) {
          this._icicleAudioCooldown = 0.45;
          audio.playIcicleChime(cs.cx);
        }
        return true;
      }
      return false;
    }

    _spawnMotes(x, y, count, color) {
      for (let i = 0; i < count; i++) {
        if (this.climateMotes.length >= 56) break;
        const ang = Math.random() * Math.PI * 2;
        const spd = 16 + Math.random() * 34;
        this.climateMotes.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(ang) * spd + this.sim.wind * 0.12,
          vy: Math.sin(ang) * spd - 22,
          r: 1.5 + Math.random() * 1.4,
          color,
          life: 0.75 + Math.random() * 0.45,
          maxLife: 1.2,
        });
      }
    }

    _spawnDiamondDust(x, y, count, extraVx = 0) {
      for (let i = 0; i < count; i++) {
        if (this.diamondDust.length >= 58) break;
        this.diamondDust.push({
          x: x + (Math.random() - 0.5) * 26,
          y: y + (Math.random() - 0.5) * 14,
          vx: this.sim.wind * 0.18 + extraVx + (Math.random() - 0.5) * 18,
          vy: 10 + Math.random() * 20,
          r: 1.1 + Math.random() * 1.3,
          phase: Math.random() * Math.PI * 2,
          life: 1.1 + Math.random() * 0.9,
          maxLife: 2.0,
        });
      }
    }

    // ==================== 每帧推进：气候记忆 + 滞回适应 + 四大风貌物理 ====================

    update(dt) {
      const sim = this.sim;
      this._rewardCooldown = Math.max(0, this._rewardCooldown - dt);
      this._chimeAudioCooldown = Math.max(0, this._chimeAudioCooldown - dt);
      this._rainDropAudioCooldown = Math.max(0, this._rainDropAudioCooldown - dt);
      this._icicleAudioCooldown = Math.max(0, this._icicleAudioCooldown - dt);

      // 1) 计算四维即时天气驱动信号 [0..1]
      const windAbs = Math.abs(sim.wind);
      const windyDrive = clamp(
        smoothstep(30, 118, windAbs) +
          (sim.whirlwinds && sim.whirlwinds.length > 0 ? 0.45 : 0) +
          (sim.cycloneEyes && sim.cycloneEyes.length > 0 ? 0.45 : 0),
        0,
        1
      );

      const creekLv = this.ecology ? this.ecology.creekLevel : 0.62;
      const wetDrive = clamp(
        sim.rainAudioLevel * 1.15 +
          smoothstep(0.68, 0.90, creekLv) * 0.45 +
          (sim.raindrops.length > 12 ? 0.45 : 0),
        0,
        1
      );

      const clearDay = !sim.isNight && sim.nightFactor < 0.35 && sim.rainAudioLevel < 0.18;
      const sunnyDrive = clearDay ? smoothstep(0.54, 0.74, sim.temperature) : 0;

      const sw = sim.getSeasonWeights();
      const isWinter = sw.winter > 0.45;
      const coldDrive = clamp(
        smoothstep(0.35, 0.20, sim.temperature) +
          (sim.snowflakes.length > 10 && sim.temperature < 0.35 ? 0.38 : 0) +
          (isWinter && sim.temperature < 0.36 ? 0.52 * sw.winter : 0),
        0,
        1
      );

      const drives = { windy: windyDrive, wet: wetDrive, sunny: sunnyDrive, cold: coldDrive };

      // 2) 平滑气候记忆积分 + 双阈值滞回防抖（离开冬季且气温回暖时，高寒冰柱与霜窗快速柔和融化！）
      for (let i = 0; i < AXES.length; i++) {
        const k = AXES[i];
        const target = drives[k];
        const cur = this.memory[k];
        let tau = target > cur ? 22.0 : 38.0;
        if (k === 'cold') {
          if (isWinter && target > cur) tau = 10.0;
          else if (!isWinter && sim.temperature > 0.38 && target < cur) tau = 5.5;
        }
        this.memory[k] = clamp(cur + (target - cur) * Math.min(1, dt / tau), 0, 1);

        if (!this.active[k] && this.memory[k] >= HI_THRESH) {
          this.active[k] = true;
        } else if (this.active[k] && this.memory[k] <= LO_THRESH) {
          this.active[k] = false;
        }
        // 非冬季温暖天气强制解除冰柱滞回锁，避免春夏秋仍残留满屋檐冰柱
        if (k === 'cold' && !isWinter && sim.temperature > 0.41 && this.memory.cold < 0.42) {
          this.active.cold = false;
        }

        const goalAdapt = this.active[k] ? 1.0 : 0.0;
        const speed = k === 'cold' && !this.active.cold && !isWinter ? 0.45 : (this.active[k] ? 0.38 : 0.26);
        if (this.adapt[k] < goalAdapt) {
          this.adapt[k] = Math.min(1, this.adapt[k] + speed * dt);
        } else if (this.adapt[k] > goalAdapt) {
          this.adapt[k] = Math.max(0, this.adapt[k] - speed * dt);
        }
      }

      // 3) 文明防灾记忆：一旦扑灭过雷火，永久掌握避雷铜针工艺
      if (!this.lightningTamed && this._prevFireCount > 0 && sim.activeFireCount === 0) {
        this._unlockLightningTaming();
      }
      this._prevFireCount = sim.activeFireCount;

      if (this.lightningTamed && this.rodBuildProgress < 1) {
        this.rodBuildProgress = Math.min(1, this.rodBuildProgress + dt * 1.1);
      }

      if (this.villageLightSurge > 0) {
        this.villageLightSurge = Math.max(0, this.villageLightSurge - dt * 0.31);
      }

      // 4) 更新避雷导流特效
      for (let i = this.conductionArcs.length - 1; i >= 0; i--) {
        this.conductionArcs[i].life -= dt;
        if (this.conductionArcs[i].life <= 0) this.conductionArcs.splice(i, 1);
      }
      for (let i = this.captureRings.length - 1; i >= 0; i--) {
        const r = this.captureRings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.captureRings.splice(i, 1);
          continue;
        }
        const prog = 1 - r.life / r.maxLife;
        r.r = lerp(6, r.maxR, 1 - Math.pow(1 - prog, 2.3));
      }
      for (let i = this.captureSparks.length - 1; i >= 0; i--) {
        const sp = this.captureSparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.captureSparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 175 * dt;
      }

      // 4b) v1.9.0 双轴复合气候记忆积分与滞回防抖（1+1>2 聚落风貌涌现！）
      this._comboBellAudioCooldown = Math.max(0, this._comboBellAudioCooldown - dt);
      const rainbowBoost = this.ecology && this.ecology.rainbowAlpha > 0.22 ? this.ecology.rainbowAlpha * 0.65 : 0;
      const snowPresence = Math.max(sim.groundSnow, this.alpine ? smoothstep(0.55, 0.90, this.alpine.snowpack) * 0.45 : 0);
      const comboDrives = {
        sunnyWet: clamp(
          Math.sqrt(this.memory.sunny * this.memory.wet) * 1.48 + rainbowBoost,
          0,
          1
        ),
        windyWet: clamp(
          Math.sqrt(this.memory.windy * this.memory.wet) * 1.48 +
            (sim.rainAudioLevel > 0.22 && windAbs > 52 ? 0.44 : 0),
          0,
          1
        ),
        coldSunny: clamp(
          Math.sqrt(this.memory.cold * this.memory.sunny) * 1.56 +
            ((this.memory.cold > 0.34 || snowPresence > 0.36) && clearDay ? 0.46 : 0),
          0,
          1
        ),
        coldWindy: clamp(
          Math.sqrt(this.memory.cold * this.memory.windy) * 1.52 +
            ((this.memory.cold > 0.34 || snowPresence > 0.36) && windAbs > 56 ? 0.46 : 0),
          0,
          1
        ),
      };

      for (let i = 0; i < COMBO_AXES.length; i++) {
        const ck = COMBO_AXES[i];
        const target = comboDrives[ck];
        const cur = this.comboMemory[ck];
        const tau = target > cur ? 13.5 : 46.0;
        this.comboMemory[ck] = clamp(cur + (target - cur) * Math.min(1, dt / tau), 0, 1);

        if (!this.comboActive[ck] && this.comboMemory[ck] >= COMBO_HI) {
          this.comboActive[ck] = true;
        } else if (this.comboActive[ck] && this.comboMemory[ck] <= COMBO_LO) {
          this.comboActive[ck] = false;
        }

        const goalC = this.comboActive[ck] ? 1.0 : 0.0;
        const spdC = this.comboActive[ck] ? 0.34 : 0.20;
        if (this.comboAdapt[ck] < goalC) {
          this.comboAdapt[ck] = Math.min(1, this.comboAdapt[ck] + spdC * dt);
        } else if (this.comboAdapt[ck] > goalC) {
          this.comboAdapt[ck] = Math.max(0, this.comboAdapt[ck] - spdC * dt);
        }
      }

      // 5) 更新四大基础风貌 + 四组双轴复合风貌物理
      this._updateSunflowers(dt);
      this._updateRainChains(dt);
      this._updateWindFeatures(dt);
      this._updateColdFeatures(dt);
      this._updateDualClimateFeatures(dt);

      for (let i = this.climateMotes.length - 1; i >= 0; i--) {
        const m = this.climateMotes[i];
        m.life -= dt;
        if (m.life <= 0) {
          this.climateMotes.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vy += 42 * dt;
      }
    }

    _updateSunflowers(dt) {
      if (this.adapt.sunny <= 0.01) return;
      const sim = this.sim;
      const sleepGoal = clamp(sim.nightFactor * 1.2 + sim.rainAudioLevel * 0.55, 0, 1);
      const sunX = sim.sun.x;
      const sunY = sim.sun.y;

      for (let i = 0; i < this.sunflowers.length; i++) {
        const sf = this.sunflowers[i];
        sf.sleep += (sleepGoal - sf.sleep) * Math.min(1, dt * 1.8);

        const headY = sf.y - sf.stemH;
        const dx = sunX - sf.x;
        const dy = sunY - headY;
        const dist = Math.hypot(dx, dy) || 1;
        const targetLookX = sf.sleep > 0.65 ? 0 : clamp(dx / Math.max(240, dist * 0.85), -1, 1);
        const targetLookY = sf.sleep > 0.65 ? 0.55 : clamp(dy / Math.max(260, dist), -0.95, 0.25);

        sf.lookX += (targetLookX - sf.lookX) * Math.min(1, dt * 2.8);
        sf.lookY += (targetLookY - sf.lookY) * Math.min(1, dt * 2.8);

        sf.bounceVel += (0 - sf.bounce) * 34 * dt;
        sf.bounceVel *= Math.pow(0.06, dt);
        sf.bounce = clamp(sf.bounce + sf.bounceVel * dt, -0.55, 0.55);
      }
    }

    _updateRainChains(dt) {
      if (this.adapt.wet <= 0.01) return;
      const sim = this.sim;
      const chains = this.getActiveRainChains();
      const targetSway = clamp(sim.wind * 0.0018, -0.26, 0.26);

      for (let i = 0; i < chains.length; i++) {
        const rc = chains[i];
        const st = rc.st;

        st.swayVel += (targetSway - st.sway) * 16 * dt;
        st.swayVel *= Math.pow(0.14, dt);
        st.sway = clamp(st.sway + st.swayVel * dt, -0.32, 0.32);

        const rainingHere = sim.isRainingAt(rc.x) || sim.rainAudioLevel > 0.16;
        const drippingWet = rainingHere || this.memory.wet > 0.48;

        if (rainingHere) {
          st.fill = Math.min(1, st.fill + dt * 0.12);
        } else {
          st.fill = Math.max(0.24, st.fill - dt * 0.014);
        }

        if (drippingWet) {
          st.dropTimer -= dt * (rainingHere ? 2.6 : 0.85);
          if (st.dropTimer <= 0 && st.drops.length < 7) {
            st.dropTimer = 0.55 + Math.random() * 0.55;
            st.drops.push({ t: 0, spd: 1.05 + Math.random() * 0.45 });
          }
        }

        for (let k = st.drops.length - 1; k >= 0; k--) {
          const d = st.drops[k];
          d.t += d.spd * dt;
          if (d.t >= 1.0) {
            st.drops.splice(k, 1);
            if (st.ripples.length < 4) {
              st.ripples.push({ r: 1.4, maxR: 7.4, life: 0.62, maxLife: 0.62 });
            }
            if (this._rainDropAudioCooldown <= 0 && sim.audio && sim.audio.playRainChainDrop) {
              this._rainDropAudioCooldown = rainingHere ? 0.52 : 1.15;
              sim.audio.playRainChainDrop(rc.x, rainingHere ? 0.78 : 0.45);
            }
          }
        }

        for (let k = st.ripples.length - 1; k >= 0; k--) {
          const rp = st.ripples[k];
          rp.life -= dt;
          if (rp.life <= 0) {
            st.ripples.splice(k, 1);
            continue;
          }
          rp.r = lerp(1.4, rp.maxR, 1 - rp.life / rp.maxLife);
        }
      }
    }

    _updateWindFeatures(dt) {
      if (this.adapt.windy <= 0.01) return;
      const sim = this.sim;
      const windNorm = clamp(Math.abs(sim.wind) / 180, 0, 1.3);

      const chimes = this.getActiveWindChimes();
      for (let i = 0; i < chimes.length; i++) {
        const ch = chimes[i];
        const st = ch.st;
        const targetSway = clamp(sim.wind * 0.0036 + Math.sin(sim.time * (3.2 + windNorm * 3.0) + i * 2.1) * (0.08 + windNorm * 0.16), -0.68, 0.68);
        st.swayVel += (targetSway - st.sway) * 20 * dt;
        st.swayVel *= Math.pow(0.12, dt);
        st.sway = clamp(st.sway + st.swayVel * dt, -0.78, 0.78);
        st.tagWave += dt * (4.2 + windNorm * 8.0);

        if (windNorm > 0.22) {
          st.ringTimer -= dt * (0.55 + windNorm * 1.45);
          if (st.ringTimer <= 0) {
            st.ringTimer = 3.6 + Math.random() * 4.2;
            if (this._chimeAudioCooldown <= 0 && sim.audio && sim.audio.playWindChime) {
              this._chimeAudioCooldown = 1.9;
              sim.audio.playWindChime(ch.x, clamp(0.35 + windNorm * 0.55, 0.3, 0.95));
            }
          }
        }
      }

      for (let i = 0; i < this.pinwheels.length; i++) {
        const pw = this.pinwheels[i];
        const targetVel = clamp(sim.wind * 0.088 + (sim.wind >= 0 ? 0.95 : -0.95), -22, 22);
        pw.angVel += (targetVel - pw.angVel) * Math.min(1, dt * 2.4);
        pw.angle += pw.angVel * dt;
        const targetTilt = clamp(sim.wind * 0.0009, -0.18, 0.18);
        pw.tilt += (targetTilt - pw.tilt) * Math.min(1, dt * 5.0);
      }
    }

    _updateColdFeatures(dt) {
      const sim = this.sim;
      const keys = Object.keys(this.icicleShimmer);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (this.icicleShimmer[k] > 0) {
          this.icicleShimmer[k] = Math.max(0, this.icicleShimmer[k] - dt * 1.5);
        }
      }

      // 高寒雾凇松林：微风轻拂时自然飘落细碎晶亮的银霜冰晶微光
      const alpineIce = this.alpine ? this.alpine.iceCover : 0;
      const rimeStrength = clamp(Math.max(this.adapt.cold, alpineIce * 0.65), 0, 1);
      if (rimeStrength > 0.22 && Math.random() < dt * (3.5 + Math.abs(sim.wind) * 0.03) * rimeStrength) {
        const pines = [];
        for (let i = 0; i < sim.trees.length; i++) {
          const tr = sim.trees[i];
          if (tr.kind !== 'oak' && (this.adapt.cold > 0.22 || tr.x > 2550)) {
            pines.push(tr);
          }
        }
        if (pines.length > 0) {
          const pick = pines[Math.floor(Math.random() * pines.length)];
          const py = sim.getGroundY(pick.x) + pick.yOffset - (42 + Math.random() * 52) * pick.scale;
          this._spawnDiamondDust(pick.x + (Math.random() - 0.5) * 34 * pick.scale, py, 1, 0);
        }
      }

      // 回暖时冰柱尖端滴落晶亮融水珠
      if (this.adapt.cold > 0.14 && sim.temperature > 0.44 && Math.random() < dt * 7 * this.adapt.cold && this.icicleMeltDrips.length < 24) {
        const list = this.getActiveColdStructures();
        if (list.length > 0) {
          const pick = list[Math.floor(Math.random() * list.length)];
          const ix = pick.cx + (Math.random() - 0.5) * pick.eaveHalfW * 1.8;
          this.icicleMeltDrips.push({
            x: ix,
            y: pick.eaveY + 8,
            vy: 28,
            life: 0.55,
            maxLife: 0.55,
          });
        }
      }

      for (let i = this.diamondDust.length - 1; i >= 0; i--) {
        const dd = this.diamondDust[i];
        dd.life -= dt;
        if (dd.life <= 0) {
          this.diamondDust.splice(i, 1);
          continue;
        }
        dd.x += (dd.vx + Math.sin(sim.time * 3.2 + dd.phase) * 10) * dt;
        dd.y += dd.vy * dt;
      }

      for (let i = this.icicleMeltDrips.length - 1; i >= 0; i--) {
        const d = this.icicleMeltDrips[i];
        d.life -= dt;
        d.y += d.vy * dt;
        d.vy += 210 * dt;
        if (d.life <= 0 || d.y > sim.getGroundY(d.x) + 12) {
          this.icicleMeltDrips.splice(i, 1);
        }
      }
    }

    // ==================== 手绘水彩深度队列收集（全员严密融入 slopeQueue） ====================

    /** 收集避雷铜针、追日向日葵、滴水铜雨链、屋檐风铃、草坡小风车、高寒屋檐冰柱与窗棂霜花 */
    collectRodItems(queue, ctx) {
      // 1) 避雷铜针（v1.7.2）
      if (this.lightningTamed && this.rodBuildProgress > 0.02) {
        const rods = this.getActiveLightningRods();
        for (let i = 0; i < rods.length; i++) {
          const rod = rods[i];
          queue.push({
            anchorY: rod.anchorY,
            tie: 11,
            draw: () => this._drawCopperRod(ctx, rod, this.rodBuildProgress),
          });
        }
      }

      // 2) 暖阳适应 · 追日向日葵花圃
      if (this.adapt.sunny > 0.02) {
        const grow = this.adapt.sunny;
        for (let i = 0; i < this.sunflowers.length; i++) {
          const sf = this.sunflowers[i];
          queue.push({
            anchorY: sf.y,
            tie: 14,
            draw: () => this._drawSunflower(ctx, sf, grow),
          });
        }
      }

      // 3) 丰水适应 · 屋檐滴水红铜雨链与素陶蓄水缸
      if (this.adapt.wet > 0.02) {
        const prog = this.adapt.wet;
        const chains = this.getActiveRainChains();
        for (let i = 0; i < chains.length; i++) {
          const rc = chains[i];
          queue.push({
            anchorY: rc.anchorY,
            tie: 11,
            draw: () => this._drawRainChain(ctx, rc, prog),
          });
        }
      }

      // 4) 多风适应 · 屋檐玻璃风铃 & 草坡彩绘小风车
      if (this.adapt.windy > 0.02) {
        const prog = this.adapt.windy;
        const chimes = this.getActiveWindChimes();
        for (let i = 0; i < chimes.length; i++) {
          const ch = chimes[i];
          queue.push({
            anchorY: ch.anchorY,
            tie: 11,
            draw: () => this._drawWindChime(ctx, ch, prog),
          });
        }
        for (let i = 0; i < this.pinwheels.length; i++) {
          const pw = this.pinwheels[i];
          queue.push({
            anchorY: pw.y,
            tie: 14,
            draw: () => this._drawPinwheel(ctx, pw, prog),
          });
        }
      }

      // 5) v1.7.4 高寒适应 · 窗棂冰花霜纹与屋檐晶莹冰柱（紧贴对应建筑前景，tie=11）
      const coldStructs = this.getActiveColdStructures();
      for (let i = 0; i < coldStructs.length; i++) {
        const cs = coldStructs[i];
        queue.push({
          anchorY: cs.anchorY,
          tie: 11,
          draw: () => this._drawColdStructureFrost(ctx, cs),
        });
      }

      // 6) v1.9.0 四组双轴复合气候风貌（严密按脚底 anchorY 排入统一深度队列！）
      if (this.comboAdapt.sunnyWet > 0.02 && this.greenhouse) {
        const gp = this.comboAdapt.sunnyWet;
        queue.push({
          anchorY: this.greenhouse.y,
          tie: 14,
          draw: () => this._drawGreenhouse(ctx, gp),
        });
      }
      if (this.comboAdapt.coldSunny > 0.02 && this.onsen) {
        const op = this.comboAdapt.coldSunny;
        queue.push({
          anchorY: this.onsen.y,
          tie: 9,
          draw: () => this._drawAlpineOnsen(ctx, op),
        });
      }
      if (this.comboAdapt.windyWet > 0.02) {
        const wp = this.comboAdapt.windyWet;
        const bx = this.sim.config.landmarks.bridgeX;
        const by = this.sim.getGroundY(bx) + 15;
        queue.push({
          anchorY: by,
          tie: 16,
          draw: () => this._drawWindRainPortals(ctx, wp),
        });
      }
      if (this.comboAdapt.coldWindy > 0.02) {
        const fp = this.comboAdapt.coldWindy;
        const cy = this.sim.getGroundY(this.sim.config.landmarks.cairnX) + 8;
        queue.push({
          anchorY: cy,
          tie: 12,
          draw: () => this._drawAlpineFlagGarland(ctx, fp),
        });
      }
    }

    _updateDualClimateFeatures(dt) {
      const sim = this.sim;
      // A) 玻璃温室花房微光与飘落花瓣
      if (this.greenhouse) {
        this.greenhouse.shimmer = Math.max(0, this.greenhouse.shimmer - dt * 1.4);
        if (this.comboAdapt.sunnyWet > 0.45 && Math.random() < dt * 2.2 && this.greenhouse.petals.length < 12) {
          this.greenhouse.petals.push({
            x: this.greenhouse.x + (Math.random() - 0.5) * 52,
            y: this.greenhouse.y - 38 - Math.random() * 14,
            vx: sim.wind * 0.14 + (Math.random() - 0.5) * 14,
            vy: 8 + Math.random() * 12,
            rot: Math.random() * Math.PI * 2,
            color: Math.random() < 0.5 ? '#f8a8be' : '#ffe492',
            life: 2.2,
            maxLife: 2.2,
          });
        }
        for (let i = this.greenhouse.petals.length - 1; i >= 0; i--) {
          const pt = this.greenhouse.petals[i];
          pt.life -= dt;
          if (pt.life <= 0) { this.greenhouse.petals.splice(i, 1); continue; }
          pt.x += (pt.vx + Math.sin(sim.time * 3 + i) * 8) * dt;
          pt.y += pt.vy * dt;
          pt.rot += dt * 2.4;
        }
      }

      // B) 雪山露天温泉白汽与温热涟漪
      if (this.onsen) {
        this.onsen.warmBoost = Math.max(0, this.onsen.warmBoost - dt * 0.9);
        const op = this.comboAdapt.coldSunny;
        if (op > 0.25) {
          this.onsen.steamTimer -= dt * (1.0 + op * 2.8 + this.onsen.warmBoost * 3.0);
          if (this.onsen.steamTimer <= 0 && this.onsen.steam.length < 22) {
            this.onsen.steamTimer = 0.42 + Math.random() * 0.35;
            this.onsen.steam.push({
              x: this.onsen.x + (Math.random() - 0.5) * 44,
              y: this.onsen.y - 2 + (Math.random() - 0.5) * 8,
              vx: sim.wind * 0.14 + (Math.random() - 0.5) * 8,
              vy: -16 - Math.random() * 14,
              r: 6.5 + Math.random() * 5.5,
              life: 2.2 + Math.random() * 0.9,
              maxLife: 3.1,
            });
          }
          this.onsen.rippleTimer -= dt;
          if (this.onsen.rippleTimer <= 0 && this.onsen.ripples.length < 5) {
            this.onsen.rippleTimer = 0.9 + Math.random() * 0.8;
            this.onsen.ripples.push({ r: 3, maxR: 26, life: 1.35, maxLife: 1.35 });
          }
        }
        for (let i = this.onsen.steam.length - 1; i >= 0; i--) {
          const st = this.onsen.steam[i];
          st.life -= dt;
          if (st.life <= 0) { this.onsen.steam.splice(i, 1); continue; }
          st.vx += (sim.wind * 0.16 - st.vx) * Math.min(1, dt * 1.8);
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          st.r += dt * 4.5;
        }
        for (let i = this.onsen.ripples.length - 1; i >= 0; i--) {
          const rp = this.onsen.ripples[i];
          rp.life -= dt;
          if (rp.life <= 0) { this.onsen.ripples.splice(i, 1); continue; }
          rp.r = lerp(3, rp.maxR, 1 - rp.life / rp.maxLife);
        }
      }

      // C) 风雨木铃廊 & 垭口经幡冰铃阵弹簧摆动
      const windSway = clamp(sim.wind * 0.0032, -0.58, 0.58);
      this.pavilionBellVel += (windSway - this.pavilionBellSway) * 18 * dt;
      this.pavilionBellVel *= Math.pow(0.14, dt);
      this.pavilionBellSway = clamp(this.pavilionBellSway + this.pavilionBellVel * dt, -0.75, 0.75);

      this.flagIceVel += (windSway * 1.2 - this.flagIceSway) * 16 * dt;
      this.flagIceVel *= Math.pow(0.15, dt);
      this.flagIceSway = clamp(this.flagIceSway + this.flagIceVel * dt, -0.82, 0.82);
    }

    /** v1.9.0 暖阳+丰水：玻璃温室花房与屋顶爬藤山茶 */
    _drawGreenhouse(ctx, prog) {
      const gh = this.greenhouse;
      const sp = this.greenhouseSprite;
      if (!gh || !sp) return;
      const p = clamp(prog, 0, 1);
      const spring = easeOutBack(p);
      const t = this.sim.time;

      ctx.save();
      ctx.globalAlpha = smoothstep(0.02, 0.35, p);
      ctx.translate(gh.x, gh.y);
      ctx.scale(lerp(0.78, 1.0, p), clamp(spring, 0.08, 1.08));

      ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY);

      // 动态随风轻曳的屋檐爬藤玫瑰与亮绿藤叶
      const sway = Math.sin(t * 2.2) * 1.4 + clamp(this.sim.wind * 0.012, -3, 3);
      ctx.strokeStyle = '#53944c';
      ctx.lineWidth = 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-31, -18);
      ctx.quadraticCurveTo(-24, -40, -6 + sway * 0.3, -51);
      ctx.quadraticCurveTo(14, -46, 28 + sway * 0.2, -26);
      ctx.stroke();

      const roses = [[-22, -35, '#f2829b'], [-8, -48, '#fff2b2'], [10, -45, '#f49ab0'], [24, -31, '#f8c866']];
      for (let i = 0; i < roses.length; i++) {
        const [rx, ry, col] = roses[i];
        ctx.fillStyle = '#6eb45a';
        ctx.beginPath();
        ctx.ellipse(rx - 2, ry + 2, 3.2, 1.8, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(rx + sway * 0.15, ry, 2.6 + gh.shimmer * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 飘落花瓣
      if (gh.petals.length > 0) {
        ctx.save();
        for (let i = 0; i < gh.petals.length; i++) {
          const pt = gh.petals[i];
          const a = clamp(pt.life / pt.maxLife, 0, 1) * 0.88;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, 2.5, 1.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    /** v1.9.0 高寒+暖阳：东境雪山露天温泉池（雪山汤池：苔石环池 + 竹筒泉口 + 翡翠暖水 + 袅袅热汽） */
    _drawAlpineOnsen(ctx, prog) {
      const os = this.onsen;
      if (!os) return;
      const p = clamp(prog, 0, 1);
      const a = smoothstep(0.02, 0.38, p);
      const t = this.sim.time;
      const nf = this.sim.nightFactor;

      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(os.x, os.y);
      ctx.scale(lerp(0.72, 1.0, p), lerp(0.72, 1.0, p));

      // 1) 后排半圆围合的湿润雪苔花岗岩汤池石
      const backRocks = [
        [-30, -5, 13, 7.2, -0.18], [-14, -10, 15, 7.8, -0.06],
        [4, -11, 14, 7.4, 0.08], [22, -7, 13, 7.0, 0.18], [33, -1, 10, 5.8, 0.25],
      ];
      const drawOnsenRock = (rx, ry, rw, rh, rot) => {
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rot);
        const rg = ctx.createLinearGradient(-rw, -rh, rw, rh);
        rg.addColorStop(0, '#c8d2d8');
        rg.addColorStop(0.55, '#92a2ae');
        rg.addColorStop(1, '#5e7080');
        ctx.fillStyle = rg;
        ctx.strokeStyle = 'rgba(54, 66, 78, 0.45)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 石顶积雪或清新青苔帽
        ctx.fillStyle = this.sim.groundSnow > 0.25 ? 'rgba(248, 252, 255, 0.82)' : 'rgba(116, 158, 90, 0.56)';
        ctx.beginPath();
        ctx.ellipse(-rw * 0.12, -rh * 0.42, rw * 0.58, rh * 0.34, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      for (let i = 0; i < backRocks.length; i++) {
        drawOnsenRock(backRocks[i][0], backRocks[i][1], backRocks[i][2], backRocks[i][3], backRocks[i][4]);
      }

      // 2) 清透翡翠暖泉池面（单位圆等比缩放渐变，温润通透）
      ctx.save();
      ctx.scale(33, 12);
      const wg = ctx.createRadialGradient(-0.1, -0.15, 0.05, 0, 0, 1);
      if (nf > 0.45) {
        wg.addColorStop(0.0, '#78ced4');
        wg.addColorStop(0.65, '#469eb2');
        wg.addColorStop(1.0, '#2a6c86');
      } else {
        wg.addColorStop(0.0, '#a8f0ea');
        wg.addColorStop(0.62, '#62cbd0');
        wg.addColorStop(1.0, '#3e9eb2');
      }
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 温泉水面温热同心涟漪
      for (let i = 0; i < os.ripples.length; i++) {
        const rp = os.ripples[i];
        const ra = clamp(rp.life / rp.maxLife, 0, 1) * 0.62;
        ctx.strokeStyle = `rgba(246, 255, 254, ${ra.toFixed(3)})`;
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.ellipse(2, 0, Math.min(30, rp.r), Math.min(10.5, rp.r * 0.35), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3) 右后侧手绘竹筒涌泉口（潺潺热泉水注落池中！）
      ctx.save();
      ctx.strokeStyle = '#7c9652';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(28, -17);
      ctx.lineTo(15, -10);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(238, 254, 255, 0.85)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(15, -9.5);
      ctx.quadraticCurveTo(10, -5, 9, -1 + Math.sin(t * 9) * 0.6);
      ctx.stroke();
      ctx.restore();

      // 4) 前排错落小石 + 池畔暖木小雪见灯笼
      const frontRocks = [[-26, 7, 10, 5.2, 0.14], [-8, 10, 11.5, 5.4, -0.08], [14, 9, 10.5, 5.0, 0.12]];
      for (let i = 0; i < frontRocks.length; i++) {
        drawOnsenRock(frontRocks[i][0], frontRocks[i][1], frontRocks[i][2], frontRocks[i][3], frontRocks[i][4]);
      }

      // 池左岸古朴小石灯笼（冬夜微亮暖光）
      ctx.fillStyle = '#9ca4a8';
      ctx.fillRect(-40, -9, 4, 11);
      ctx.fillStyle = nf > 0.35 || this.sim.duskFactor > 0.35 ? '#ffe896' : '#e6e0d2';
      ctx.fillRect(-41.5, -15, 7, 6);
      ctx.fillStyle = '#7e868c';
      ctx.beginPath();
      ctx.moveTo(-45, -15); ctx.lineTo(-38, -20); ctx.lineTo(-31, -15); ctx.closePath();
      ctx.fill();

      ctx.restore();

      // 5) 池面缓缓升腾的柔白温泉热汽（单位圆等比缩放柔雾）
      if (os.steam.length > 0) {
        ctx.save();
        for (let i = 0; i < os.steam.length; i++) {
          const st = os.steam[i];
          const env = Math.sin((st.life / st.maxLife) * Math.PI);
          const sa = clamp(env * a * 0.38, 0, 0.44);
          if (sa < 0.02) continue;
          ctx.save();
          ctx.translate(st.x, st.y);
          ctx.scale(st.r * 1.4, st.r * 0.95);
          const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          g.addColorStop(0, `rgba(252, 254, 255, ${sa.toFixed(3)})`);
          g.addColorStop(0.6, `rgba(242, 250, 255, ${(sa * 0.42).toFixed(3)})`);
          g.addColorStop(1, 'rgba(242, 250, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    /** v1.9.0 多风+丰水：石桥两岸祈风木铃风雨门廊 + 码头防风木铃雨帘 */
    _drawWindRainPortals(ctx, prog) {
      const p = clamp(prog, 0, 1);
      const a = smoothstep(0.02, 0.35, p);
      const spring = easeOutBack(p);
      const sim = this.sim;
      const lm = sim.config.landmarks;
      const t = sim.time;
      const sway = this.pavilionBellSway;
      const ink = 'rgba(72, 50, 34, 0.56)';

      const drawPortal = (x, y, side) => {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(x, y);
        ctx.scale(lerp(0.82, 1.0, p), clamp(spring, 0.1, 1.06));

        // 原木门柱与人字防雨小廊顶
        ctx.strokeStyle = '#6f4b2e';
        ctx.lineWidth = 3.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-10, 2); ctx.lineTo(-10, -28);
        ctx.moveTo(10, 2);  ctx.lineTo(10, -28);
        ctx.stroke();

        // 黛青与赤陶条纹防水布檐篷
        const roofG = ctx.createLinearGradient(-15, -36, 15, -24);
        roofG.addColorStop(0, '#5a8e94');
        roofG.addColorStop(0.55, '#46747c');
        roofG.addColorStop(1, '#365b64');
        ctx.fillStyle = roofG;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(-16, -25);
        ctx.lineTo(0, -36);
        ctx.lineTo(16, -25);
        ctx.quadraticCurveTo(0, -27.5, -16, -25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 檐下随风轻扬的暖杏防雨布帘短幔
        const flut = Math.sin(t * 6.5 + side) * 2.2 + sway * 6;
        ctx.fillStyle = 'rgba(232, 146, 98, 0.84)';
        ctx.beginPath();
        ctx.moveTo(-12, -25.5);
        ctx.lineTo(12, -25.5);
        ctx.lineTo(11 + flut * 0.5, -18.5);
        ctx.quadraticCurveTo(flut * 0.3, -21.5, -11 + flut * 0.5, -18.5);
        ctx.closePath();
        ctx.fill();

        // 廊下垂挂 2 枚温润原木祈风小铃
        for (let b = -1; b <= 1; b += 2) {
          ctx.save();
          ctx.translate(b * 6.5, -24);
          ctx.rotate(-sway * 0.72 + Math.sin(t * 5.2 + b + side) * 0.10);
          ctx.strokeStyle = 'rgba(84, 58, 38, 0.65)';
          ctx.lineWidth = 0.85;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 6); ctx.stroke();
          ctx.fillStyle = '#d49a56';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(-2.5, 6); ctx.lineTo(2.5, 6); ctx.lineTo(3.4, 11); ctx.lineTo(-3.4, 11); ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // 红色短册尾条
          ctx.fillStyle = '#dc684e';
          ctx.fillRect(-1.2, 11, 2.4, 5.2);
          ctx.restore();
        }
        ctx.restore();
      };

      const bx = lm.bridgeX;
      drawPortal(bx - 42, sim.getPathY(bx - 42) + 4, -1);
      drawPortal(bx + 42, sim.getPathY(bx + 42) + 4, 1);

      // 码头挂灯横梁下加挂一串小木铃短幔
      const px = lm.pierX - 50;
      const py = sim.getBaseSeaY() - 34;
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      ctx.translate(px, py);
      ctx.rotate(-sway * 0.65);
      ctx.fillStyle = '#cf8e4c';
      ctx.beginPath();
      ctx.arc(0, 6, 2.8, Math.PI, 0);
      ctx.lineTo(3.2, 9.5); ctx.lineTo(-3.2, 9.5); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#64a8b8';
      ctx.fillRect(-1.2, 9.5, 2.4, 6.2);
      ctx.restore();
    }

    /** v1.9.0 高寒+多风：垭口五彩经幡冰铃阵（两段横跨西垭口与雪山气象小屋，迎寒风猎猎作响） */
    _drawAlpineFlagGarland(ctx, prog) {
      const p = clamp(prog, 0, 1);
      const a = smoothstep(0.02, 0.35, p);
      const sim = this.sim;
      const t = sim.time;
      const windPull = clamp(Math.abs(sim.wind) / 150, 0.25, 1.35);
      const sway = this.flagIceSway;
      const flagCols = ['#df664c', '#f2ca58', '#5fa6c8', '#fbf6ea', '#6eaa68'];

      const drawSpan = (x1, x2, count, seedOff) => {
        const y1g = sim.getGroundY(x1) + 6;
        const y2g = sim.getGroundY(x2) + 6;
        const h1 = 30 * p;
        const h2 = 30 * p;
        const top1Y = y1g - h1;
        const top2Y = y2g - h2;
        const midX = (x1 + x2) * 0.5;
        const midY = (top1Y + top2Y) * 0.5 + 12 + Math.sin(t * 3.4 + seedOff) * 2.2;

        ctx.save();
        ctx.globalAlpha = a;

        // 两侧覆霜木立柱
        ctx.strokeStyle = '#624b3a';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1g); ctx.lineTo(x1, top1Y);
        ctx.moveTo(x2, y2g); ctx.lineTo(x2, top2Y);
        ctx.stroke();

        // 悬索主绳
        ctx.strokeStyle = 'rgba(232, 244, 252, 0.78)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x1, top1Y + 2);
        ctx.quadraticCurveTo(midX, midY, x2, top2Y + 2);
        ctx.stroke();

        // 彩旗与穿插的晶莹小冰铃
        for (let i = 1; i < count; i++) {
          const f = i / count;
          const u = 1 - f;
          const fx = u * u * x1 + 2 * u * f * midX + f * f * x2;
          const fy = u * u * (top1Y + 2) + 2 * u * f * midY + f * f * (top2Y + 2);
          const flutter = (sim.wind >= 0 ? 1 : -1) * (3.5 + windPull * 4.5) + Math.sin(t * (7.5 + windPull * 3) + i * 1.3 + seedOff) * 2.8;

          // 五彩小经幡
          ctx.fillStyle = flagCols[(i + seedOff) % flagCols.length];
          ctx.beginPath();
          ctx.moveTo(fx - 3.6, fy);
          ctx.lineTo(fx + 3.6, fy);
          ctx.lineTo(fx + 3.2 + flutter * 0.55, fy + 9.2);
          ctx.lineTo(fx - 3.2 + flutter * 0.55, fy + 8.6);
          ctx.closePath();
          ctx.fill();

          // 每隔 2 面彩旗挂一枚晶透冰铃
          if (i % 2 === 0) {
            ctx.save();
            ctx.translate(fx, fy + 1);
            ctx.rotate(-sway * 0.85 + Math.sin(t * 6 + i) * 0.14);
            ctx.fillStyle = '#dcf4ff';
            ctx.strokeStyle = 'rgba(116, 168, 206, 0.65)';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(0, 2); ctx.lineTo(2.4, 7); ctx.lineTo(0, 10.5); ctx.lineTo(-2.4, 7); ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
        ctx.restore();
      };

      drawSpan(3108, 3198, 7, 0);
      drawSpan(3556, 3618, 6, 3);
    }

    // ==================== 各项手绘水彩绘制细节 ====================

    /** 绘制精致手绘红铜避雷针（v1.7.2） */
    _drawCopperRod(ctx, rod, prog) {
      const p = clamp(prog, 0, 1);
      const spring = easeOutBack(p);
      const hFull = rod.baseY - rod.tipY;
      const curTipY = rod.baseY - hFull * Math.max(0.05, spring);
      const surge = this.villageLightSurge;
      const t = this.sim.time;

      ctx.save();

      if (p > 0.35 && rod.wirePts && rod.wirePts.length >= 2) {
        ctx.save();
        ctx.globalAlpha = smoothstep(0.35, 0.9, p) * 0.72;
        ctx.strokeStyle = surge > 0.1 ? '#f2ba58' : '#9c633b';
        ctx.lineWidth = 1.15;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let k = 0; k < rod.wirePts.length; k++) {
          const wp = rod.wirePts[k];
          if (k === 0) ctx.moveTo(wp.x, wp.y);
          else ctx.lineTo(wp.x, wp.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = '#623c24';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rod.baseX, rod.baseY + 1);
      ctx.lineTo(rod.tipX, curTipY + 4);
      ctx.stroke();

      ctx.strokeStyle = '#d48b4e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rod.baseX - 0.3, rod.baseY);
      ctx.lineTo(rod.tipX - 0.3, curTipY + 4);
      ctx.stroke();

      ctx.strokeStyle = '#f2c86b';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(rod.tipX, curTipY + 4);
      ctx.lineTo(rod.tipX, curTipY - 2);
      ctx.stroke();

      const collarY = lerp(rod.baseY, curTipY, 0.42);
      ctx.fillStyle = '#a8d4ce';
      ctx.strokeStyle = 'rgba(66, 78, 82, 0.55)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(rod.tipX, collarY, 3.2, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const orbY = curTipY + 5.5;
      const orbGrad = ctx.createRadialGradient(rod.tipX - 0.8, orbY - 0.8, 0.4, rod.tipX, orbY, 3.2);
      orbGrad.addColorStop(0, '#fff2bc');
      orbGrad.addColorStop(0.55, '#de914e');
      orbGrad.addColorStop(1, '#8c4c26');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(rod.tipX, orbY, 2.8, 0, Math.PI * 2);
      ctx.fill();

      const stormNear = this.sim.rainAudioLevel > 0.25 ? 0.28 : 0;
      const tipGlow = Math.max(surge * 0.85, stormNear * (0.65 + 0.35 * Math.sin(t * 7 + rod.x)));
      if (tipGlow > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const gr = 12 + surge * 18;
        const g = ctx.createRadialGradient(rod.tipX, curTipY, 1, rod.tipX, curTipY, gr);
        if (surge > 0.12) {
          g.addColorStop(0, `rgba(255, 246, 188, ${clamp(tipGlow, 0, 0.92).toFixed(3)})`);
          g.addColorStop(0.5, `rgba(255, 198, 92, ${(tipGlow * 0.42).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 198, 92, 0)');
        } else {
          g.addColorStop(0, `rgba(196, 238, 255, ${(tipGlow * 0.75).toFixed(3)})`);
          g.addColorStop(1, 'rgba(196, 238, 255, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(rod.tipX, curTipY, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    /** v1.7.3 暖阳适应：实时追日手绘水彩向日葵 */
    _drawSunflower(ctx, sf, grow) {
      const t = this.sim.time;
      const stemGrow = smoothstep(0.0, 0.78, grow);
      const bloom = smoothstep(0.28, 1.0, grow);
      if (stemGrow <= 0.02) return;

      const windBend = clamp(this.sim.wind * 0.0022, -0.32, 0.32);
      const idleWave = Math.sin(t * 2.1 + sf.seed) * 0.06;
      const sunLean = sf.lookX * 0.14 * (1 - sf.sleep * 0.8);
      const bend = windBend + idleWave + sunLean + sf.bounce;

      const hCur = sf.stemH * stemGrow * sf.scale;
      const tipX = Math.sin(bend) * hCur;
      const tipY = -Math.cos(bend) * hCur;
      const ctrlX = tipX * 0.35;
      const ctrlY = tipY * 0.55;

      ctx.save();
      ctx.translate(sf.x, sf.y);

      ctx.fillStyle = 'rgba(42, 74, 48, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, 1.8, 7.5 * stemGrow * sf.scale, 2.6 * stemGrow, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#538a46';
      ctx.lineWidth = 2.3 * sf.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(176, 218, 118, 0.55)';
      ctx.lineWidth = 0.85 * sf.scale;
      ctx.beginPath();
      ctx.moveTo(-0.6, 0);
      ctx.quadraticCurveTo(ctrlX - 0.6, ctrlY, tipX - 0.5, tipY);
      ctx.stroke();

      if (stemGrow > 0.32) {
        const lf = smoothstep(0.32, 0.9, stemGrow) * sf.scale;
        const drawLeaf = (side, frac) => {
          const lx = lerp(0, tipX, frac);
          const ly = lerp(0, tipY, frac);
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(side * (0.58 + windBend * 0.5) + bend * 0.35);
          ctx.scale(lf, lf);
          ctx.fillStyle = side < 0 ? '#68a44e' : '#589448';
          ctx.strokeStyle = 'rgba(54, 86, 42, 0.48)';
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(side * 4.5, -4.8, side * 9.5, -1.2);
          ctx.quadraticCurveTo(side * 5.2, 3.6, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        };
        drawLeaf(-1, 0.42);
        drawLeaf(1, 0.62);
      }

      if (bloom > 0.04) {
        const bScale = easeOutBack(bloom) * sf.scale;
        const r = sf.headR * bScale;
        const faceOffsetX = sf.lookX * r * 0.30 * (1 - sf.sleep);
        const faceOffsetY = lerp(sf.lookY * r * 0.16, r * 0.26, sf.sleep);
        const tiltHead = bend * 0.45 + sf.lookX * 0.22 * (1 - sf.sleep) + sf.sleep * 0.42;

        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(tiltHead);

        ctx.fillStyle = '#4e8442';
        ctx.beginPath();
        ctx.ellipse(-faceOffsetX * 0.3, 1.2, r * 0.58, r * 0.50, 0, 0, Math.PI * 2);
        ctx.fill();

        const petals = 12;
        const squintX = lerp(1.0, 0.78, Math.abs(sf.lookX) * 0.55);
        ctx.save();
        ctx.scale(squintX, lerp(1.0, 0.82, sf.sleep));

        for (let p = 0; p < petals; p++) {
          const ang = (p / petals) * Math.PI * 2 + sf.seed * 0.2;
          const px = Math.cos(ang) * r * 0.68;
          const py = Math.sin(ang) * r * 0.68;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.fillStyle = p % 2 === 0 ? '#f8c83c' : '#ffe066';
          ctx.strokeStyle = 'rgba(176, 112, 30, 0.36)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.ellipse(r * 0.22, 0, r * 0.42, r * 0.19, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        const discGrad = ctx.createRadialGradient(
          faceOffsetX * 0.55 - r * 0.12,
          faceOffsetY * 0.4 - r * 0.12,
          0.6,
          faceOffsetX * 0.55,
          faceOffsetY * 0.4,
          r * 0.54
        );
        discGrad.addColorStop(0, '#9c6230');
        discGrad.addColorStop(0.68, '#6e4220');
        discGrad.addColorStop(1, '#4d2c15');
        ctx.fillStyle = discGrad;
        ctx.beginPath();
        ctx.arc(faceOffsetX * 0.55, faceOffsetY * 0.4, r * 0.48, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 224, 118, 0.72)';
        for (let d = 0; d < 5; d++) {
          const da = d * 1.25 + sf.seed;
          ctx.beginPath();
          ctx.arc(
            faceOffsetX * 0.55 + Math.cos(da) * r * 0.25,
            faceOffsetY * 0.4 + Math.sin(da) * r * 0.25,
            0.72,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        ctx.restore();
        ctx.restore();
      }

      ctx.restore();
    }

    /** v1.7.3 丰水适应：手绘屋檐红铜花杯雨链 + 素陶蓄水缸 */
    _drawRainChain(ctx, rc, prog) {
      const p = clamp(prog, 0, 1);
      const a = smoothstep(0.02, 0.45, p);
      const grow = easeOutBack(p);
      const st = rc.st;
      const chainLen = Math.max(18, rc.groundY - 9 - rc.topY);
      const ink = 'rgba(78, 48, 30, 0.55)';

      ctx.save();
      ctx.globalAlpha = a;

      const jarY = rc.groundY;
      ctx.save();
      ctx.translate(rc.x, jarY);
      ctx.scale(lerp(0.75, 1.0, p), clamp(grow, 0.1, 1.08));

      ctx.fillStyle = 'rgba(42, 68, 52, 0.28)';
      ctx.beginPath();
      ctx.ellipse(1.5, 2.2, 10.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      const jarGrad = ctx.createLinearGradient(-8, -11, 8, 2);
      jarGrad.addColorStop(0, '#dc8d62');
      jarGrad.addColorStop(0.55, '#b86844');
      jarGrad.addColorStop(1, '#7e432c');
      ctx.fillStyle = jarGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-6.2, -10.5);
      ctx.quadraticCurveTo(-9.4, -4.5, -6.5, 1.5);
      ctx.quadraticCurveTo(0, 3.2, 6.5, 1.5);
      ctx.quadraticCurveTo(9.4, -4.5, 6.2, -10.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#925034';
      ctx.beginPath();
      ctx.ellipse(0, -10.5, 6.8, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const waterY = lerp(-9.4, -10.5, st.fill);
      ctx.fillStyle = this.sim.nightFactor > 0.45 ? '#5b92b8' : '#7ac8d4';
      ctx.beginPath();
      ctx.ellipse(0, waterY, 5.4, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < st.ripples.length; k++) {
        const rp = st.ripples[k];
        const ra = clamp(rp.life / rp.maxLife, 0, 1) * 0.85;
        ctx.strokeStyle = `rgba(242, 254, 255, ${ra.toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, waterY, Math.min(5.2, rp.r * 0.72), Math.min(1.5, rp.r * 0.22), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      const evalChainPt = (u) => {
        const bow = Math.sin(u * Math.PI) * st.sway * 14;
        return {
          x: rc.x + bow,
          y: rc.topY + u * chainLen * clamp(p * 1.15, 0.1, 1),
        };
      };

      ctx.strokeStyle = '#9c5c34';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      const pTop = evalChainPt(0);
      const pMid = evalChainPt(0.5);
      const pBot = evalChainPt(1);
      ctx.moveTo(pTop.x, pTop.y);
      ctx.quadraticCurveTo(pMid.x, pMid.y, pBot.x, pBot.y);
      ctx.stroke();

      for (let c = 0; c < rc.cups; c++) {
        const u = (c + 0.55) / (rc.cups + 0.3);
        const pt = evalChainPt(u);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(-st.sway * 0.35 * Math.cos(u * Math.PI));

        const cg = ctx.createLinearGradient(-3.5, -2.5, 3.5, 3);
        cg.addColorStop(0, '#f4ba78');
        cg.addColorStop(0.55, '#cf7d46');
        cg.addColorStop(1, '#844624');
        ctx.fillStyle = cg;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.72;
        ctx.beginPath();
        ctx.moveTo(-3.4, -2.4);
        ctx.lineTo(3.4, -2.4);
        ctx.quadraticCurveTo(2.4, 2.2, 0.8, 3.0);
        ctx.lineTo(-0.8, 3.0);
        ctx.quadraticCurveTo(-2.4, 2.2, -3.4, -2.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (let k = 0; k < st.drops.length; k++) {
        const d = st.drops[k];
        const pt = evalChainPt(clamp(d.t, 0, 1));
        ctx.fillStyle = 'rgba(222, 248, 255, 0.92)';
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 1.5, 1.45, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    /** v1.7.3 多风适应：屋檐青釉玻璃风铃 + 和纸短册 */
    _drawWindChime(ctx, ch, prog) {
      const p = clamp(prog, 0, 1);
      const a = smoothstep(0.02, 0.4, p);
      const st = ch.st;
      const sway = st.sway;

      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(ch.x, ch.topY);
      ctx.scale(lerp(0.65, 1.0, p), lerp(0.65, 1.0, p));

      ctx.rotate(-sway * 0.42);
      ctx.strokeStyle = 'rgba(92, 72, 54, 0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 5);
      ctx.stroke();

      const bg = ctx.createRadialGradient(-1.5, 7, 0.5, 0, 8.5, 5.8);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.55, ch.bellColor);
      bg.addColorStop(1, 'rgba(72, 118, 128, 0.85)');
      ctx.fillStyle = bg;
      ctx.strokeStyle = 'rgba(62, 78, 86, 0.52)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, 9.5, 4.5, Math.PI, 0);
      ctx.lineTo(4.9, 11.2);
      ctx.quadraticCurveTo(0, 12.2, -4.9, 11.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(0, 11.5);
      ctx.rotate(-sway * 0.88 + Math.sin(st.tagWave) * 0.14);
      ctx.strokeStyle = 'rgba(98, 76, 58, 0.58)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 4);
      ctx.stroke();

      ctx.fillStyle = '#fffaf0';
      ctx.strokeStyle = 'rgba(92, 68, 52, 0.42)';
      ctx.lineWidth = 0.7;
      ctx.fillRect(-2.3, 4, 4.6, 11.5);
      ctx.fillStyle = ch.tagColor;
      ctx.fillRect(-2.3, 11.2, 4.6, 4.3);
      ctx.strokeRect(-2.3, 4, 4.6, 11.5);
      ctx.restore();

      ctx.restore();
    }

    /** v1.7.3 多风适应：草坡手绘四叶水彩彩绘小风车 */
    _drawPinwheel(ctx, pw, prog) {
      const p = clamp(prog, 0, 1);
      const spring = easeOutBack(p);
      if (p <= 0.02) return;

      const hCur = pw.stickH * clamp(spring, 0.08, 1.08);
      const topX = Math.sin(pw.tilt) * hCur;
      const topY = -Math.cos(pw.tilt) * hCur;

      ctx.save();
      ctx.globalAlpha = smoothstep(0.02, 0.35, p);
      ctx.translate(pw.x, pw.y);

      ctx.fillStyle = 'rgba(38, 72, 50, 0.25)';
      ctx.beginPath();
      ctx.ellipse(1, 1.5, 5.8 * p, 2.2 * p, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#7c5838';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(topX, topY);
      ctx.stroke();

      ctx.save();
      ctx.translate(topX, topY);
      ctx.rotate(pw.angle);
      const r = pw.bladeR * clamp(smoothstep(0.15, 0.95, p), 0.1, 1);
      const ink = 'rgba(78, 58, 42, 0.45)';

      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.fillStyle = pw.cA;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.72;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.38, r, -r * 0.12);
        ctx.lineTo(r * 0.52, r * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pw.cB;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.56, -r * 0.10);
        ctx.lineTo(r * 0.52, r * 0.48);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#fff6dc';
      ctx.strokeStyle = '#6c492e';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }

    /** v1.7.4 高寒适应：建筑窗棂蕨类霜花 + 屋檐晶莹手绘冰柱（留出窗心暖光不挡灯火！） */
    _drawColdStructureFrost(ctx, cs) {
      const s = clamp(cs.strength, 0, 1);
      if (s <= 0.02) return;
      const t = this.sim.time;
      const shim = this.icicleShimmer[cs.id] || 0;
      const nf = this.sim.nightFactor;

      ctx.save();

      // A) 窗棂四角向内生长的细腻冰花霜纹（半透明水彩冰青白，留出窗心温暖琥珀炉火！）
      if (cs.windows && cs.windows.length > 0) {
        const fa = smoothstep(0.08, 0.78, s);
        if (fa > 0.02) {
          for (let i = 0; i < cs.windows.length; i++) {
            const win = cs.windows[i];
            const x0 = win.x - win.w * 0.5;
            const y0 = win.y - win.h * 0.5;
            ctx.save();
            ctx.beginPath();
            ctx.rect(x0 + 0.5, y0 + 0.5, win.w - 1, win.h - 1);
            ctx.clip();

            // 四角冰霜淡蓝白羽化角饰
            const corners = [
              [x0, y0], [x0 + win.w, y0],
              [x0, y0 + win.h], [x0 + win.w, y0 + win.h],
            ];
            for (let c = 0; c < corners.length; c++) {
              const [cx, cy] = corners[c];
              const rad = lerp(2.2, Math.min(win.w, win.h) * 0.44, fa);
              const fg = ctx.createRadialGradient(cx, cy, 0.3, cx, cy, rad);
              fg.addColorStop(0.0, `rgba(244, 252, 255, ${(fa * 0.86).toFixed(3)})`);
              fg.addColorStop(0.55, `rgba(196, 232, 252, ${(fa * 0.48).toFixed(3)})`);
              fg.addColorStop(1.0, 'rgba(196, 232, 252, 0)');
              ctx.fillStyle = fg;
              ctx.beginPath();
              ctx.arc(cx, cy, rad, 0, Math.PI * 2);
              ctx.fill();
            }

            // 精致冰花蕨叶细丝（仅在四角轻轻卷舒）
            ctx.strokeStyle = `rgba(255, 255, 255, ${(fa * 0.78).toFixed(3)})`;
            ctx.lineWidth = 0.65;
            ctx.lineCap = 'round';
            const reach = lerp(1.5, 3.6, fa);
            ctx.beginPath();
            // 左上 & 右上冰花枝
            ctx.moveTo(x0 + 0.6, y0 + 0.6); ctx.lineTo(x0 + reach, y0 + reach * 0.82);
            ctx.moveTo(x0 + win.w - 0.6, y0 + 0.6); ctx.lineTo(x0 + win.w - reach, y0 + reach * 0.82);
            // 左下 & 右下冰花枝
            ctx.moveTo(x0 + 0.6, y0 + win.h - 0.6); ctx.lineTo(x0 + reach, y0 + win.h - reach * 0.78);
            ctx.moveTo(x0 + win.w - 0.6, y0 + win.h - 0.6); ctx.lineTo(x0 + win.w - reach, y0 + win.h - reach * 0.78);
            ctx.stroke();

            ctx.restore();
          }
        }
      }

      if (cs.roundWindow) {
        const rw = cs.roundWindow;
        const fa = smoothstep(0.12, 0.82, s);
        if (fa > 0.02) {
          ctx.strokeStyle = `rgba(232, 248, 255, ${(fa * 0.76).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(rw.x, rw.y, rw.r - 0.4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // B) 屋檐下参差错落的晶莹手绘冰柱群（左暖亮冰棱 + 右淡靛青立体折光）
      const n = cs.icicleCount;
      const icAlpha = smoothstep(0.04, 0.42, s);
      if (icAlpha > 0.02) {
        ctx.globalAlpha = icAlpha;
        for (let k = 0; k < n; k++) {
          const u = n > 1 ? k / (n - 1) : 0.5; // 0..1
          const xNorm = u * 2 - 1;             // -1..+1
          const ix = cs.cx + xNorm * (cs.eaveHalfW - 3) + (hash1(cs.seed + k * 7.3) - 0.5) * 3.2;
          const archOffset = (1 - xNorm * xNorm) * cs.eaveArch;
          const iy = cs.eaveY + archOffset;

          const baseLen = 4.2 + hash1(cs.seed + k * 13.7) * 8.2;
          const len = baseLen * lerp(0.28, 1.08, s);
          const halfW = (1.1 + hash1(cs.seed + k * 5.9) * 1.1) * lerp(0.7, 1.0, s);

          const ig = ctx.createLinearGradient(ix - halfW, iy, ix + halfW, iy + len);
          ig.addColorStop(0.0, nf > 0.45 ? '#d8ecff' : '#ffffff');
          ig.addColorStop(0.55, nf > 0.45 ? '#9ec6e8' : '#cceafa');
          ig.addColorStop(1.0, nf > 0.45 ? '#7ca8d4' : '#a8dcf4');

          ctx.fillStyle = ig;
          ctx.strokeStyle = 'rgba(104, 148, 184, 0.48)';
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(ix - halfW, iy);
          ctx.lineTo(ix + halfW, iy);
          ctx.lineTo(ix + (hash1(cs.seed + k * 3.1) - 0.5) * 0.8, iy + len);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // 冰柱左侧一笔极纤细的晶亮高光棱
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(ix - halfW * 0.35, iy + 0.8);
          ctx.lineTo(ix - 0.15, iy + len * 0.72);
          ctx.stroke();

          // 轻点冰柱瞬间泛起的连锁冰晶微芒
          if (shim > 0.05) {
            const wave = Math.sin(t * 22 + k * 0.9) * 0.5 + 0.5;
            const sa = shim * wave * 0.85;
            if (sa > 0.1) {
              ctx.fillStyle = `rgba(255, 255, 255, ${sa.toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(ix, iy + len * 0.88, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      ctx.restore();
    }

    /** Layer 5（夜幕/黄昏滤镜之后）：暖灯透过霜窗折射在屋檐冰柱尖端的细碎金蓝宝石微光 */
    renderNightColdGlows(ctx) {
      const sim = this.sim;
      const surge = this.villageLightSurge;
      const warmLight = clamp(Math.max(sim.nightFactor * 0.95 + sim.duskFactor * 0.48, surge), 0, 1.1);
      if (warmLight < 0.08) return;

      const coldStructs = this.getActiveColdStructures();
      const hasGh = this.comboAdapt && this.comboAdapt.sunnyWet > 0.15 && this.greenhouse;
      const hasOnsen = this.comboAdapt && this.comboAdapt.coldSunny > 0.15 && this.onsen;
      if (coldStructs.length === 0 && !hasGh && !hasOnsen) return;

      const t = sim.time;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // v1.9.0 暖阳丰水玻璃温室花房夜灯柔光（温润玻璃拱顶折射暖琥珀灯火）
      if (hasGh) {
        const gp = this.comboAdapt.sunnyWet;
        const ga = clamp(warmLight * gp * 0.44, 0, 0.48);
        ctx.save();
        ctx.translate(this.greenhouse.x, this.greenhouse.y - 24);
        ctx.scale(48, 32);
        const gg = ctx.createRadialGradient(0, 0.1, 0.06, 0, 0, 1);
        gg.addColorStop(0.0, `rgba(255, 236, 168, ${ga.toFixed(3)})`);
        gg.addColorStop(0.55, `rgba(255, 198, 118, ${(ga * 0.45).toFixed(3)})`);
        gg.addColorStop(1.0, 'rgba(255, 198, 118, 0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // v1.9.0 高寒暖阳雪山温泉石灯笼暖光与翡翠微光池影
      if (hasOnsen) {
        const op = this.comboAdapt.coldSunny;
        const oa = clamp(warmLight * op * 0.42, 0, 0.44);
        // 池畔小石灯笼暖晕
        const lg = ctx.createRadialGradient(this.onsen.x - 38, this.onsen.y - 12, 1, this.onsen.x - 38, this.onsen.y - 12, 24);
        lg.addColorStop(0.0, `rgba(255, 236, 166, ${oa.toFixed(3)})`);
        lg.addColorStop(0.55, `rgba(255, 186, 98, ${(oa * 0.42).toFixed(3)})`);
        lg.addColorStop(1.0, 'rgba(255, 186, 98, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(this.onsen.x - 38, this.onsen.y - 12, 24, 0, Math.PI * 2);
        ctx.fill();
        // 温泉翡翠柔波反光
        ctx.save();
        ctx.translate(this.onsen.x, this.onsen.y);
        ctx.scale(38, 15);
        const og = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
        og.addColorStop(0.0, `rgba(148, 244, 240, ${(oa * 0.48).toFixed(3)})`);
        og.addColorStop(1.0, 'rgba(110, 210, 224, 0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < coldStructs.length; i++) {
        const cs = coldStructs[i];
        const s = cs.strength;
        if (s < 0.14) continue;
        const shim = this.icicleShimmer[cs.id] || 0;
        const n = cs.icicleCount;

        for (let k = 0; k < n; k++) {
          // 隔根点亮冰尖暖光折射，呈现克制优雅的星点晶芒（绝不过曝）
          if (k % 2 !== 0 && shim < 0.15) continue;
          const u = n > 1 ? k / (n - 1) : 0.5;
          const xNorm = u * 2 - 1;
          const ix = cs.cx + xNorm * (cs.eaveHalfW - 3) + (hash1(cs.seed + k * 7.3) - 0.5) * 3.2;
          const archOffset = (1 - xNorm * xNorm) * cs.eaveArch;
          const baseLen = 4.2 + hash1(cs.seed + k * 13.7) * 8.2;
          const tipY = cs.eaveY + archOffset + baseLen * lerp(0.28, 1.08, s) * 0.86;

          const tw = 0.45 + 0.55 * Math.sin(t * (2.6 + (k % 3) * 0.8) + cs.seed + k * 1.7);
          const a = clamp(warmLight * s * (0.34 + tw * 0.36 + shim * 0.45), 0, 0.88);
          if (a < 0.06) continue;

          const gr = 4.8 + tw * 2.6 + shim * 3.5;
          const g = ctx.createRadialGradient(ix, tipY, 0.3, ix, tipY, gr);
          // 室内暖灯金光经冰柱折射出的“琥珀暖芯 → 冰蓝微缘”双色宝石光晕
          g.addColorStop(0.0, `rgba(255, 246, 204, ${a.toFixed(3)})`);
          g.addColorStop(0.45, `rgba(255, 208, 128, ${(a * 0.52).toFixed(3)})`);
          g.addColorStop(0.78, `rgba(164, 224, 255, ${(a * 0.24).toFixed(3)})`);
          g.addColorStop(1.0, 'rgba(164, 224, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ix, tipY, gr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    /** Stage 3C：渲染避雷安全导流电弧、共鸣环、火花、雾凇银霜冰尘、融冰滴水与轻点微粒 */
    renderEffects(ctx) {
      if (
        this.conductionArcs.length === 0 &&
        this.captureRings.length === 0 &&
        this.captureSparks.length === 0 &&
        this.climateMotes.length === 0 &&
        this.diamondDust.length === 0 &&
        this.icicleMeltDrips.length === 0
      ) {
        return;
      }

      const t = this.sim.time;
      ctx.save();

      if (this.conductionArcs.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < this.conductionArcs.length; i++) {
          const arc = this.conductionArcs[i];
          const a = clamp(arc.life / arc.maxLife, 0, 1);
          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(arc.tipX, arc.tipY);
            for (let k = 0; k < arc.pts.length; k++) {
              const jitter = (Math.random() - 0.5) * 3.5 * a;
              ctx.lineTo(arc.pts[k].x + jitter, arc.pts[k].y);
            }
          };
          ctx.strokeStyle = `rgba(255, 206, 98, ${(a * 0.58).toFixed(3)})`;
          ctx.lineWidth = 7.0;
          trace();
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 252, 224, ${(a * 0.95).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          trace();
          ctx.stroke();
        }
        ctx.restore();
      }

      for (let i = 0; i < this.captureRings.length; i++) {
        const rg = this.captureRings[i];
        const a = clamp(rg.life / rg.maxLife, 0, 1);
        ctx.globalAlpha = a * 0.78;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 1.4 + a * 2.0;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;

      for (let i = 0; i < this.captureSparks.length; i++) {
        const sp = this.captureSparks[i];
        const a = clamp(sp.life / sp.maxLife, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < this.climateMotes.length; i++) {
        const m = this.climateMotes[i];
        const a = clamp(m.life / m.maxLife, 0, 1);
        ctx.globalAlpha = a * 0.92;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // v1.7.4 雾凇松枝随风飘落的银霜冰晶（细小闪烁十字星芒）
      for (let i = 0; i < this.diamondDust.length; i++) {
        const dd = this.diamondDust[i];
        const env = Math.sin((dd.life / dd.maxLife) * Math.PI);
        const tw = 0.45 + 0.55 * Math.sin(t * 9.5 + dd.phase);
        const a = clamp(env * tw * 0.92, 0, 0.95);
        if (a < 0.05) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#e8f9ff';
        ctx.beginPath();
        ctx.arc(dd.x, dd.y, dd.r, 0, Math.PI * 2);
        ctx.fill();
        if (tw > 0.72) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 0.75;
          const arm = dd.r * 2.2;
          ctx.beginPath();
          ctx.moveTo(dd.x - arm, dd.y); ctx.lineTo(dd.x + arm, dd.y);
          ctx.moveTo(dd.x, dd.y - arm); ctx.lineTo(dd.x, dd.y + arm);
          ctx.stroke();
        }
      }

      // 冰柱回暖滴水珠
      for (let i = 0; i < this.icicleMeltDrips.length; i++) {
        const d = this.icicleMeltDrips[i];
        const a = clamp(d.life / d.maxLife, 0, 1) * 0.86;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#dcf6ff';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 1.25, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1.0;
      ctx.restore();
    }
  }

  global.WeatherValley = global.WeatherValley || {};
  global.WeatherValley.ClimateAdaptation = ClimateAdaptation;
})(window);
