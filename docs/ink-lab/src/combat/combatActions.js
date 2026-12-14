// Step 2 v2：斜 3/4 水墨武侠关键帧动作库（蓄势聚气 -> 跃步发力 -> 急刹劈落砸地 -> 顿势拔刀）
// 所有坐标均以“角色面向右 (f = +1)”的局部骨骼空间书写，运行时自动按 faceSign 镜像。

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function easeVal(t, mode = 'smooth') {
  const u = clamp(t, 0, 1);
  if (mode === 'linear') return u;
  if (mode === 'outQuad') return 1 - (1 - u) * (1 - u);
  if (mode === 'outCubic') return 1 - Math.pow(1 - u, 3);
  if (mode === 'inCubic') return u * u * u;
  if (mode === 'snap') return 1 - Math.pow(1 - u, 4);
  return u * u * (3 - 2 * u);
}

/**
 * 关键帧数据结构说明：
 * - lungeStart / lungeEnd: 冲步位移窗口（始终在劈落触地之前完成急刹，绝不滑冰穿出特效！）
 * - arcSpec: 参数化狂草刀光规格（与骨骼挥刀起止角精确对应，告别稀疏点折角）
 * - gatherEnd: 前摇聚势金墨丝窗口
 */
export const COMBAT_MOVES = {
  // 壹式 · 疾斜劈（收肩垫步 -> 急停拧腰斜劈）
  slash_1: {
    id: 'slash_1',
    label: '壹式 · 疾斜劈',
    dmg: 15, postureDmg: 15, reach: 122,
    duration: 0.36,
    lungeStart: 0.08,
    lungeEnd: 0.28,
    lungeSpeed: 425,
    activeStart: 0.16,
    activeEnd: 0.42,
    cancelAt: 0.46,
    nextCombo: 'slash_2',
    hitstop: 0.042,
    shake: 5.0,
    zoom: 0.022,
    heavy: false,
    accent: 'cinnabar',
    arcSpec: {
      startAngle: -2.25, endAngle: 0.88,
      radius: 100, scaleX: 1.06, scaleY: 0.90,
      thickness: 30, offsetX: 14, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.06, crouch: 8, twist: -0.78,
        strideNear: -18, strideFar: 16, liftNear: 0, liftFar: 2,
        handNear: { x: -12, y: -18 }, handFar: { x: 16, y: 12 },
        bladeAngle: -2.30,
      },
      {
        t: 0.16, ease: 'smooth',
        lean: -0.14, crouch: 11, twist: -0.95,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 6,
        handNear: { x: -16, y: -25 }, handFar: { x: 22, y: 10 },
        bladeAngle: -2.50,
      },
      {
        t: 0.28, ease: 'snap',
        lean: 0.28, crouch: 14, twist: 0.35,
        strideNear: -28, strideFar: 32, liftNear: 2, liftFar: 0,
        handNear: { x: 30, y: 2 }, handFar: { x: -10, y: 18 },
        bladeAngle: -0.15,
      },
      {
        t: 0.43, ease: 'outCubic',
        lean: 0.36, crouch: 16, twist: 0.88,
        strideNear: -30, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: 30 }, handFar: { x: -20, y: 22 },
        bladeAngle: 0.90,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.14, crouch: 7, twist: 0.30,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 30 }, handFar: { x: -8, y: 24 },
        bladeAngle: 1.12,
      },
    ],
  },

  // 贰式 · 反手撩斩（低位伏身蓄劲 -> 由下至上迅猛反撩）
  slash_2: {
    id: 'slash_2',
    label: '贰式 · 反手撩斩',
    dmg: 17, postureDmg: 17, reach: 126,
    duration: 0.38,
    lungeStart: 0.08,
    lungeEnd: 0.28,
    lungeSpeed: 460,
    activeStart: 0.17,
    activeEnd: 0.44,
    cancelAt: 0.48,
    nextCombo: 'slash_3',
    hitstop: 0.050,
    shake: 6.5,
    zoom: 0.030,
    heavy: false,
    accent: 'cinnabar',
    arcSpec: {
      startAngle: 1.55, endAngle: -1.20,
      radius: 102, scaleX: 1.08, scaleY: 0.92,
      thickness: 32, offsetX: 16, offsetY: 4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.32, crouch: 16, twist: 0.72,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 10, y: 34 }, handFar: { x: -16, y: 18 },
        bladeAngle: 1.55,
      },
      {
        t: 0.16, ease: 'smooth',
        lean: 0.38, crouch: 22, twist: 0.92,
        strideNear: -28, strideFar: 24, liftNear: 4, liftFar: 0,
        handNear: { x: -6, y: 36 }, handFar: { x: -22, y: 14 },
        bladeAngle: 2.15,
      },
      {
        t: 0.30, ease: 'snap',
        lean: 0.14, crouch: 10, twist: -0.15,
        strideNear: 24, strideFar: -24, liftNear: 0, liftFar: 3,
        handNear: { x: 32, y: -4 }, handFar: { x: -14, y: 20 },
        bladeAngle: -0.22,
      },
      {
        t: 0.45, ease: 'outCubic',
        lean: -0.08, crouch: 5, twist: -0.78,
        strideNear: 30, strideFar: -28, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: -28 }, handFar: { x: -20, y: 16 },
        bladeAngle: -1.15,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.02, crouch: 6, twist: -0.32,
        strideNear: 18, strideFar: -18, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: -14 }, handFar: { x: -12, y: 18 },
        bladeAngle: -1.35,
      },
    ],
  },

  // 叁式 · 断山重劈（双手高举跃步 -> 落地急刹力劈入土）
  slash_3: {
    id: 'slash_3',
    label: '叁式 · 断山斩',
    dmg: 26, postureDmg: 24, guardBreak: false, reach: 138,
    duration: 0.64,
    lungeStart: 0.08,
    lungeEnd: 0.30,
    lungeSpeed: 500,
    activeStart: 0.25,
    activeEnd: 0.46,
    cancelAt: 0.66,
    nextCombo: null,
    hitstop: 0.095,
    shake: 11.0,
    zoom: 0.055,
    heavy: false,
    groundImpactAt: 0.46,
    accent: 'gold',
    arcSpec: {
      startAngle: -2.42, endAngle: 0.56,
      radius: 112, scaleX: 1.06, scaleY: 1.04,
      thickness: 42, offsetX: 16, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.10, crouch: 10, twist: -0.55,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 4, y: -24 }, handFar: { x: 0, y: -20 },
        bladeAngle: -1.90, twoHanded: true,
      },
      {
        t: 0.28, ease: 'smooth',
        lean: -0.22, crouch: -4, twist: -0.84,
        strideNear: -26, strideFar: 28, liftNear: 5, liftFar: 18,
        handNear: { x: -12, y: -36 }, handFar: { x: -16, y: -32 },
        bladeAngle: -2.42, twoHanded: true,
      },
      {
        t: 0.38, ease: 'snap',
        lean: 0.28, crouch: 10, twist: 0.22,
        strideNear: -32, strideFar: 36, liftNear: 3, liftFar: 0,
        handNear: { x: 30, y: -6 }, handFar: { x: 24, y: -2 },
        bladeAngle: -0.22, twoHanded: true,
      },
      // 0.47 刀尖扎实切入沙地（tipY ≈ groundY）
      {
        t: 0.47, ease: 'outCubic',
        lean: 0.46, crouch: 22, twist: 0.76,
        strideNear: -36, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 25, y: 34 }, handFar: { x: 18, y: 30 },
        bladeAngle: 0.55, twoHanded: true,
      },
      {
        t: 0.72, ease: 'linear',
        lean: 0.44, crouch: 21, twist: 0.70,
        strideNear: -35, strideFar: 37, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: 33 }, handFar: { x: 17, y: 29 },
        bladeAngle: 0.55, twoHanded: true,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 2, twist: 0.08,
        strideNear: -15, strideFar: 17, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: 28 }, handFar: { x: 14, y: 22 },
        bladeAngle: 2.30, twoHanded: false,
      },
    ],
  },

  // 蓄力 · 崩山破盾斩（全面重制：沉肩聚金墨 -> 腾身跃步高举过顶 -> 急刹裂地入土 -> 墨浪冲天 -> 拔刀起势）
  heavy_cleave: {
    id: 'heavy_cleave',
    label: '蓄力 · 崩山破盾斩',
    dmg: 42, postureDmg: 48, guardBreak: true, reach: 154,
    duration: 0.88,
    gatherEnd: 0.22,     // 0.00..0.22 聚势吸气金墨丝（手按蓄力松手时可从 0.16 切入无缝爆发）
    lungeStart: 0.18,
    lungeEnd: 0.38,      // 在劈落触地前就完全刹车，确保裂地与墨浪精准压在刀尖落点！
    lungeSpeed: 540,
    activeStart: 0.33,
    activeEnd: 0.48,
    cancelAt: 0.76,
    nextCombo: null,
    hitstop: 0.13,
    shake: 18.0,
    zoom: 0.085,
    heavy: true,
    groundImpactAt: 0.46,
    accent: 'gold',
    arcSpec: {
      startAngle: -2.44, endAngle: 0.62,
      radius: 122, scaleX: 1.08, scaleY: 1.06,
      thickness: 48, offsetX: 18, offsetY: -8,
    },
    keyframes: [
      // 0.00 沉腰压肩聚势（双手持刀向后上方引劲）
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 18, twist: -0.78,
        strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: -26 }, handFar: { x: -18, y: -22 },
        bladeAngle: -2.42, twoHanded: true,
      },
      // 0.20 蓄劲极点微顿（重心压到最满，准备腾身）
      {
        t: 0.20, ease: 'smooth',
        lean: -0.24, crouch: 22, twist: -0.94,
        strideNear: -28, strideFar: 20, liftNear: 0, liftFar: 4,
        handNear: { x: -18, y: -34 }, handFar: { x: -22, y: -30 },
        bladeAngle: -2.56, twoHanded: true,
      },
      // 0.33 腾身跃步过顶（双脚微离地、长刀举至头顶最高点，剪影拉满！）
      {
        t: 0.33, ease: 'outQuad',
        lean: -0.20, crouch: -8, twist: -0.86,
        strideNear: -28, strideFar: 32, liftNear: 10, liftFar: 22,
        handNear: { x: -10, y: -38 }, handFar: { x: -14, y: -34 },
        bladeAngle: -2.35, twoHanded: true,
      },
      // 0.40 前脚踏地急刹 + 全身俯冲劈斩中段
      {
        t: 0.40, ease: 'snap',
        lean: 0.34, crouch: 12, twist: 0.32,
        strideNear: -34, strideFar: 40, liftNear: 4, liftFar: 0,
        handNear: { x: 32, y: -6 }, handFar: { x: 25, y: -2 },
        bladeAngle: -0.24, twoHanded: true,
      },
      // 0.46 崩山砸地极点！（刀尖深切入沙地，重心极低大弓步）
      {
        t: 0.46, ease: 'outCubic',
        lean: 0.50, crouch: 24, twist: 0.86,
        strideNear: -38, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 35 }, handFar: { x: 19, y: 31 },
        bladeAngle: 0.56, twoHanded: true,
      },
      // 0.72 沉稳顿势（让墨浪冲天、石屑飞溅、刀尖钉入裂口，彻底读出重量感）
      {
        t: 0.72, ease: 'linear',
        lean: 0.48, crouch: 23, twist: 0.80,
        strideNear: -37, strideFar: 41, liftNear: 0, liftFar: 0,
        handNear: { x: 25, y: 34 }, handFar: { x: 18, y: 30 },
        bladeAngle: 0.56, twoHanded: true,
      },
      // 0.86 沉力拔刀离土
      {
        t: 0.86, ease: 'outQuad',
        lean: 0.18, crouch: 10, twist: 0.28,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 8, y: 26 }, handFar: { x: 12, y: 24 },
        bladeAngle: 1.45, twoHanded: false,
      },
      // 1.00 归位立定
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 2, twist: 0.04,
        strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: -13, y: 29 }, handFar: { x: 15, y: 22 },
        bladeAngle: 2.34, twoHanded: false,
      },
    ],
  },

  // 居合 · 穿身一闪（入鞘蓄势 -> 瞬身横贯拉朱砂长痕 -> 残心顿势 -> 铿然纳刀）
  iaido_flash: {
    id: 'iaido_flash',
    label: '居合 · 穿身一闪',
    dmg: 44, postureDmg: 42, guardBreak: true, reach: 176,
    duration: 0.78,
    lungeStart: 0.05,
    lungeEnd: 0.25,
    lungeSpeed: 1380,
    activeStart: 0.08,
    activeEnd: 0.28,
    cancelAt: 0.68,
    nextCombo: null,
    hitstop: 0.10,
    shake: 14.0,
    zoom: 0.070,
    heavy: true,
    isIaido: true,
    accent: 'cinnabar',
    arcSpec: {
      startAngle: -0.35, endAngle: 2.95,
      radius: 108, scaleX: 1.24, scaleY: 0.42, // 极扁透视水平横斩月牙！
      thickness: 34, offsetX: -12, offsetY: 6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'linear',
        lean: 0.34, crouch: 20, twist: -0.55,
        strideNear: -26, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: 20, y: 22 }, handFar: { x: 8, y: 24 },
        bladeAngle: -0.14, sheathed: true, exposedSteel: 14,
      },
      {
        t: 0.16, ease: 'snap',
        lean: 0.56, crouch: 24, twist: 0.85,
        strideNear: -38, strideFar: 38, liftNear: 4, liftFar: 0,
        handNear: { x: 34, y: 14 }, handFar: { x: -24, y: 18 },
        bladeAngle: -0.06, sheathed: false,
      },
      {
        t: 0.32, ease: 'outCubic',
        lean: 0.42, crouch: 22, twist: 0.95,
        strideNear: -34, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: -28, y: 16 }, handFar: { x: 18, y: 24 },
        bladeAngle: 3.04, sheathed: false,
      },
      {
        t: 0.58, ease: 'linear',
        lean: 0.32, crouch: 18, twist: 0.72,
        strideNear: -30, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: 19 }, handFar: { x: 16, y: 25 },
        bladeAngle: 2.95, sheathed: false,
      },
      {
        t: 0.80, ease: 'smooth',
        lean: 0.14, crouch: 8, twist: 0.15,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 26 }, handFar: { x: 6, y: 28 },
        bladeAngle: -0.16, sheathed: true, exposedSteel: 4,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 2, twist: 0.0,
        strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: 28 }, handFar: { x: 14, y: 24 },
        bladeAngle: 2.32, sheathed: false,
      },
    ],
  },

  // 受击 · 仰身退步
  hurt_recoil: {
    id: 'hurt_recoil',
    label: '受击 · 仰身退步',
    duration: 0.48,
    lungeStart: 0.00,
    lungeEnd: 0.22,
    lungeSpeed: -360,
    activeStart: 0.0,
    activeEnd: 0.0,
    cancelAt: 0.78,
    nextCombo: null,
    hitstop: 0.06,
    shake: 10.0,
    zoom: 0.03,
    heavy: false,
    isHurt: true,
    accent: 'cinnabar',
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.34, crouch: 8, twist: -0.60,
        strideNear: -10, strideFar: 22, liftNear: 8, liftFar: 0,
        handNear: { x: -24, y: 12 }, handFar: { x: 24, y: 6 },
        bladeAngle: 2.65,
      },
      {
        t: 0.35, ease: 'outCubic',
        lean: -0.28, crouch: 14, twist: -0.45,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 4,
        handNear: { x: -20, y: 20 }, handFar: { x: 22, y: 14 },
        bladeAngle: 2.45,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.05, crouch: 2, twist: 0.0,
        strideNear: -13, strideFar: 15, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 29 }, handFar: { x: 16, y: 23 },
        bladeAngle: 2.36,
      },
    ],
  },

  // 饮酒回气（短暂启塞畅饮窗：可缓步走位，中段回血并可后段闪避/架刀取消，受击则打断！）
  drink_gourd: {
    id: 'drink_gourd',
    label: '饮酒回气',
    duration: 0.58,
    lungeStart: 0,
    lungeEnd: 0,
    lungeSpeed: 0,
    activeStart: 0.99,
    activeEnd: 1.0,
    cancelAt: 0.72,
    healAt: 0.56,
    nextCombo: null,
    isDrink: true,
    dmg: 0,
    postureDmg: 0,
    hitstop: 0,
    shake: 0,
    zoom: 0,
    heavy: false,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.02, crouch: 4, twist: -0.10,
        strideNear: -14, strideFar: 14, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 28 }, handFar: { x: 12, y: 18 },
        bladeAngle: 2.38,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: -0.10, crouch: 6, twist: -0.18,
        strideNear: -14, strideFar: 14, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: 30 }, handFar: { x: 10, y: -14 },
        bladeAngle: 2.48,
      },
      {
        t: 0.64, ease: 'linear',
        lean: -0.12, crouch: 6, twist: -0.14,
        strideNear: -14, strideFar: 14, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: 30 }, handFar: { x: 11, y: -16 },
        bladeAngle: 2.50,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 2, twist: 0.0,
        strideNear: -13, strideFar: 15, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 29 }, handFar: { x: 15, y: 22 },
        bladeAngle: 2.36,
      },
    ],
  },

  // 弹反派生 · 迎锋反斩（完美弹反后自动或立刻左键反击，迅捷凌厉）
  parry_riposte: {
    id: 'parry_riposte',
    label: '弹反 · 迎锋反斩',
    duration: 0.36,
    lungeStart: 0.04,
    lungeEnd: 0.22,
    lungeSpeed: 520,
    activeStart: 0.12,
    activeEnd: 0.38,
    cancelAt: 0.48,
    nextCombo: 'slash_2',
    dmg: 26,
    postureDmg: 28,
    guardBreak: true,
    hitstop: 0.085,
    shake: 11.0,
    zoom: 0.055,
    heavy: true,
    accent: 'gold',
    arcSpec: {
      startAngle: -1.85, endAngle: 0.95,
      radius: 110, scaleX: 1.12, scaleY: 0.92,
      thickness: 38, offsetX: 18, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.08, crouch: 14, twist: -0.82,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 2,
        handNear: { x: -12, y: -18 }, handFar: { x: 18, y: 12 },
        bladeAngle: -2.05,
      },
      {
        t: 0.24, ease: 'snap',
        lean: 0.36, crouch: 16, twist: 0.55,
        strideNear: -32, strideFar: 36, liftNear: 2, liftFar: 0,
        handNear: { x: 34, y: 2 }, handFar: { x: -14, y: 20 },
        bladeAngle: -0.10,
      },
      {
        t: 0.44, ease: 'outCubic',
        lean: 0.42, crouch: 18, twist: 0.92,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 28 }, handFar: { x: -22, y: 22 },
        bladeAngle: 0.88,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.10, crouch: 6, twist: 0.18,
        strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: -8, y: 28 }, handFar: { x: 14, y: 22 },
        bladeAngle: 2.20,
      },
    ],
  },

  // 破势 · 断命处决（敌架势崩碎跪地时触发：贴身透骨重斩 -> 甩血定势）
  execute_finisher: {
    id: 'execute_finisher',
    label: '破势 · 断命处决',
    duration: 0.86,
    lungeStart: 0.10,
    lungeEnd: 0.30,
    lungeSpeed: 680,
    activeStart: 0.20,
    activeEnd: 0.44,
    cancelAt: 0.82,
    nextCombo: null,
    dmg: 72,
    postureDmg: 0,
    isExecution: true,
    hitstop: 0.16,
    shake: 20.0,
    zoom: 0.10,
    heavy: true,
    accent: 'cinnabar',
    arcSpec: {
      startAngle: -2.55, endAngle: 0.85,
      radius: 126, scaleX: 1.15, scaleY: 0.96,
      thickness: 52, offsetX: 22, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.22, crouch: 16, twist: -0.92,
        strideNear: -26, strideFar: 22, liftNear: 0, liftFar: 4,
        handNear: { x: -16, y: -32 }, handFar: { x: -20, y: -28 },
        bladeAngle: -2.52, twoHanded: true,
      },
      {
        t: 0.22, ease: 'snap',
        lean: 0.42, crouch: 18, twist: 0.45,
        strideNear: -34, strideFar: 38, liftNear: 4, liftFar: 0,
        handNear: { x: 34, y: 2 }, handFar: { x: 28, y: 4 },
        bladeAngle: -0.12, twoHanded: true,
      },
      {
        t: 0.40, ease: 'outCubic',
        lean: 0.54, crouch: 26, twist: 0.95,
        strideNear: -38, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: 30 }, handFar: { x: -18, y: 20 },
        bladeAngle: 0.82, twoHanded: false,
      },
      {
        t: 0.72, ease: 'linear',
        lean: 0.46, crouch: 22, twist: 0.82,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 28 }, handFar: { x: -16, y: 20 },
        bladeAngle: 0.90, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 2, twist: 0.05,
        strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: -13, y: 29 }, handFar: { x: 15, y: 22 },
        bladeAngle: 2.34, twoHanded: false,
      },
    ],
  },

  // 潜行 · 断喉暗袭（伏身突进瞬杀未戒备敌兵，小兵一击必杀，Boss 重创开战）
  stealth_assassinate: {
    id: 'stealth_assassinate',
    label: '潜行 · 断喉暗袭',
    duration: 0.72,
    lungeStart: 0.04,
    lungeEnd: 0.24,
    lungeSpeed: 640,
    activeStart: 0.14,
    activeEnd: 0.38,
    cancelAt: 0.74,
    nextCombo: null,
    dmg: 96,
    bossDmg: 82,
    postureDmg: 68,
    isStealthKill: true,
    isExecution: true,
    reach: 156,
    hitstop: 0.15,
    shake: 18.0,
    zoom: 0.095,
    heavy: true,
    accent: 'cinnabar',
    arcSpec: {
      startAngle: -1.65, endAngle: 1.05,
      radius: 120, scaleX: 1.24, scaleY: 0.56,
      thickness: 44, offsetX: 20, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.32, crouch: 22, twist: -0.82,
        strideNear: -28, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: 12 }, handFar: { x: 20, y: 18 },
        bladeAngle: -2.18, twoHanded: false,
      },
      {
        t: 0.18, ease: 'snap',
        lean: 0.52, crouch: 24, twist: 0.58,
        strideNear: -36, strideFar: 40, liftNear: 4, liftFar: 0,
        handNear: { x: 36, y: 2 }, handFar: { x: -18, y: 18 },
        bladeAngle: -0.08, twoHanded: false,
      },
      {
        t: 0.38, ease: 'outCubic',
        lean: 0.44, crouch: 22, twist: 0.96,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 26 }, handFar: { x: -22, y: 22 },
        bladeAngle: 0.96, twoHanded: false,
      },
      {
        t: 0.68, ease: 'linear',
        lean: 0.36, crouch: 18, twist: 0.72,
        strideNear: -30, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: 22, y: 26 }, handFar: { x: -16, y: 22 },
        bladeAngle: 1.02, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 2, twist: 0.04,
        strideNear: -12, strideFar: 14, liftNear: 0, liftFar: 0,
        handNear: { x: -10, y: 40 }, handFar: { x: 9, y: 40 },
        bladeAngle: 2.24, twoHanded: false,
      },
    ],
  },

  // 天降 · 坠星劈（空中按 J 触发：凌空双手擎刀悬停聚势 -> 化作焦墨流光俯冲砸地 -> 环状震波碎冰裂岩）
  plunge_cleave: {
    id: 'plunge_cleave',
    label: '天降 · 坠星劈',
    dmg: 44, postureDmg: 58, guardBreak: true, reach: 148,
    duration: 0.72,
    gatherEnd: 0.16,
    lungeStart: 0.14,
    lungeEnd: 0.42,
    lungeSpeed: 310,
    activeStart: 0.24,
    activeEnd: 0.54,
    cancelAt: 0.74,
    nextCombo: null,
    hitstop: 0.14,
    shake: 20.0,
    zoom: 0.095,
    heavy: true,
    isPlunge: true,
    groundImpactAt: 0.45,
    accent: 'gold',
    arcSpec: {
      startAngle: -2.52, endAngle: 0.68,
      radius: 124, scaleX: 1.08, scaleY: 1.12,
      thickness: 50, offsetX: 18, offsetY: -10,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.18, crouch: -6, twist: -0.82,
        strideNear: -16, strideFar: 18, liftNear: 18, liftFar: 10,
        handNear: { x: -12, y: -38 }, handFar: { x: -16, y: -34 },
        bladeAngle: -2.48, twoHanded: true,
      },
      {
        t: 0.16, ease: 'smooth',
        lean: -0.24, crouch: -10, twist: -0.92,
        strideNear: -20, strideFar: 22, liftNear: 22, liftFar: 14,
        handNear: { x: -14, y: -42 }, handFar: { x: -18, y: -38 },
        bladeAngle: -2.58, twoHanded: true,
      },
      {
        t: 0.36, ease: 'snap',
        lean: 0.38, crouch: 8, twist: 0.36,
        strideNear: -30, strideFar: 36, liftNear: 8, liftFar: 2,
        handNear: { x: 32, y: -4 }, handFar: { x: 25, y: 0 },
        bladeAngle: -0.18, twoHanded: true,
      },
      {
        t: 0.45, ease: 'outCubic',
        lean: 0.52, crouch: 25, twist: 0.88,
        strideNear: -38, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 36 }, handFar: { x: 19, y: 32 },
        bladeAngle: 0.60, twoHanded: true,
      },
      {
        t: 0.72, ease: 'linear',
        lean: 0.48, crouch: 23, twist: 0.80,
        strideNear: -36, strideFar: 40, liftNear: 0, liftFar: 0,
        handNear: { x: 25, y: 34 }, handFar: { x: 18, y: 30 },
        bladeAngle: 0.58, twoHanded: true,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 2, twist: 0.04,
        strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: -13, y: 29 }, handFar: { x: 15, y: 22 },
        bladeAngle: 2.34, twoHanded: false,
      },
    ],
  },
};

export function sampleCombatPose(move, progress) {
  const p = clamp(progress, 0, 1);
  const kfs = move.keyframes;
  let k0 = kfs[0];
  let k1 = kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    if (p >= kfs[i].t && p <= kfs[i + 1].t) {
      k0 = kfs[i];
      k1 = kfs[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, k1.t - k0.t);
  const u = easeVal((p - k0.t) / span, k1.ease || 'smooth');

  return {
    lean: lerp(k0.lean, k1.lean, u),
    crouch: lerp(k0.crouch, k1.crouch, u),
    twist: lerp(k0.twist, k1.twist, u),
    strideNear: lerp(k0.strideNear, k1.strideNear, u),
    strideFar: lerp(k0.strideFar, k1.strideFar, u),
    liftNear: lerp(k0.liftNear, k1.liftNear, u),
    liftFar: lerp(k0.liftFar, k1.liftFar, u),
    handNear: {
      x: lerp(k0.handNear.x, k1.handNear.x, u),
      y: lerp(k0.handNear.y, k1.handNear.y, u),
    },
    handFar: {
      x: lerp(k0.handFar.x, k1.handFar.x, u),
      y: lerp(k0.handFar.y, k1.handFar.y, u),
    },
    bladeAngle: lerpAngle(k0.bladeAngle, k1.bladeAngle, u),
    twoHanded: u < 0.5 ? Boolean(k0.twoHanded) : Boolean(k1.twoHanded),
    sheathed: u < 0.5 ? Boolean(k0.sheathed) : Boolean(k1.sheathed),
    exposedSteel: lerp(k0.exposedSteel || 0, k1.exposedSteel || 0, u),
    jumpY: lerp(k0.jumpY || 0, k1.jumpY || 0, u),
    gripSpread: lerp(k0.gripSpread ?? 18, k1.gripSpread ?? 18, u),
    bowPull: lerp(k0.bowPull || 0, k1.bowPull || 0, u),
  };
}

export function sampleChargeHeavyPose(chargeTime, readyTime = 0.36) {
  const p = clamp(chargeTime / readyTime, 0, 1);
  const ready = p >= 1;
  const tremor = ready ? Math.sin(performance.now() * 0.045) * 1.4 : 0;
  return {
    lean: lerp(-0.08, -0.24, p),
    crouch: lerp(10, 22, p),
    twist: lerp(-0.55, -0.94, p),
    strideNear: lerp(-18, -28, p),
    strideFar: lerp(20, 20, p),
    liftNear: 0,
    liftFar: 0,
    handNear: { x: lerp(-6, -18, p) + tremor, y: lerp(-24, -34, p) + tremor * 0.5 },
    handFar:  { x: lerp(-10, -22, p) + tremor, y: lerp(-20, -30, p) + tremor * 0.5 },
    bladeAngle: lerp(-2.10, -2.56, p),
    twoHanded: true,
    sheathed: false,
    exposedSteel: 0,
    chargeRatio: p,
    chargeReady: ready,
  };
}


/**
 * 强敌（玄甲陌刀将 · 裴骁）关键帧刀法动作库
 * - 全部带清晰前摇识招信号、真实慢刀拖劈与红印「危」不可格挡技
 */
export const ENEMY_MOVES = {
  // =========================================================================
  // 一、镇抚司悍将 · 裴骁（玄铁重甲 · 108px 长陌刀 · 沉稳霸道 + 二阶段狂势）
  // =========================================================================

  // 0. 惊醒拔刀起势（陌刀拄地 -> 单臂震沙拔刀斜举，无伤纯演出）
  boss_awaken_draw: {
    id: 'boss_awaken_draw',
    label: '裴骁 · 拔刀镇关',
    duration: 0.78,
    lungeStart: 0.0, lungeEnd: 0.0, lungeSpeed: 0,
    activeStart: 0.0, activeEnd: 0.0,
    isTaunt: true,
    groundImpactAt: 0.34,
    heavy: false,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.04, crouch: 4, twist: -0.10,
        strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: 20, y: 12 }, handFar: { x: 16, y: 24 },
        bladeAngle: 1.54, twoHanded: true, gripSpread: 14,
      },
      {
        t: 0.32, ease: 'inCubic',
        lean: -0.12, crouch: 14, twist: -0.45,
        strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: -4 }, handFar: { x: 10, y: 10 },
        bladeAngle: 1.48, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.58, ease: 'snap',
        lean: -0.16, crouch: 6, twist: -0.70,
        strideNear: -24, strideFar: 28, liftNear: 0, liftFar: 3,
        handNear: { x: -10, y: -26 }, handFar: { x: -18, y: -20 },
        bladeAngle: -2.15, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: -0.18,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 20 }, handFar: { x: 0, y: 22 },
        bladeAngle: -0.56, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 1. 陌刀横扫（中距起手，清晰收刀前摇，适合练弹反）
  modao_sweep: {
    id: 'modao_sweep',
    label: '陌刀 · 拦腰横扫',
    duration: 0.82,
    lungeStart: 0.24, lungeEnd: 0.46, lungeSpeed: 420,
    activeStart: 0.36, activeEnd: 0.56,
    parryStart: 0.30, parryEnd: 0.54,
    glintAt: 0.28,
    dmg: 18, postureDmg: 22, reach: 148,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -2.10, endAngle: 0.65,
      radius: 132, scaleX: 1.14, scaleY: 0.72,
      thickness: 36, offsetX: 14, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.10, crouch: 10, twist: -0.78,
        strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: -12 }, handFar: { x: -24, y: -8 },
        bladeAngle: -2.25, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: -0.18, crouch: 14, twist: -0.96,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 5,
        handNear: { x: -20, y: -18 }, handFar: { x: -28, y: -14 },
        bladeAngle: -2.45, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.48, ease: 'snap',
        lean: 0.32, crouch: 16, twist: 0.50,
        strideNear: -32, strideFar: 36, liftNear: 2, liftFar: 0,
        handNear: { x: 34, y: 6 }, handFar: { x: 24, y: 10 },
        bladeAngle: -0.08, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.62, ease: 'outCubic',
        lean: 0.38, crouch: 18, twist: 0.92,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 26 }, handFar: { x: 16, y: 26 },
        bladeAngle: 0.72, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.12,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 2a. 二连起手 · 迅斜劈（接 2b 慢半拍拖刀重劈）
  modao_combo_1: {
    id: 'modao_combo_1',
    label: '陌刀 · 连斩壹合',
    duration: 0.62,
    lungeStart: 0.18, lungeEnd: 0.38, lungeSpeed: 440,
    activeStart: 0.30, activeEnd: 0.52,
    parryStart: 0.24, parryEnd: 0.50,
    glintAt: 0.22,
    chainTo: 'modao_combo_2', chainAt: 0.66,
    dmg: 15, postureDmg: 18, reach: 144,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -2.20, endAngle: 0.85,
      radius: 128, scaleX: 1.10, scaleY: 0.86,
      thickness: 34, offsetX: 16, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.08, crouch: 10, twist: -0.75,
        strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: -20 }, handFar: { x: -20, y: -16 },
        bladeAngle: -2.28, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.28, ease: 'smooth',
        lean: -0.15, crouch: 12, twist: -0.92,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 6,
        handNear: { x: -16, y: -26 }, handFar: { x: -24, y: -22 },
        bladeAngle: -2.42, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.44, ease: 'snap',
        lean: 0.34, crouch: 16, twist: 0.68,
        strideNear: -32, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: 14 }, handFar: { x: 20, y: 16 },
        bladeAngle: 0.45, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'outCubic',
        lean: 0.36, crouch: 18, twist: 0.84,
        strideNear: -32, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 22, y: 28 }, handFar: { x: 12, y: 28 },
        bladeAngle: 0.85, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 2b. 经典魂/只狼风「慢半拍拖刀重劈」
  modao_combo_2: {
    id: 'modao_combo_2',
    label: '陌刀 · 慢刀拖劈',
    duration: 1.02,
    lungeStart: 0.42, lungeEnd: 0.60, lungeSpeed: 520,
    activeStart: 0.54, activeEnd: 0.68,
    parryStart: 0.48, parryEnd: 0.66,
    glintAt: 0.46,
    groundImpactAt: 0.65,
    dmg: 26, postureDmg: 34, reach: 158,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -2.45, endAngle: 0.58,
      radius: 138, scaleX: 1.08, scaleY: 1.04,
      thickness: 46, offsetX: 18, offsetY: -8,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.24, crouch: 18, twist: 0.55,
        strideNear: -28, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: 8, y: 20 }, handFar: { x: 0, y: 20 },
        bladeAngle: 0.95, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.22, ease: 'smooth',
        lean: -0.20, crouch: 14, twist: -0.84,
        strideNear: -26, strideFar: 24, liftNear: 0, liftFar: 6,
        handNear: { x: -14, y: -36 }, handFar: { x: -22, y: -32 },
        bladeAngle: -2.45, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.50, ease: 'linear',
        lean: -0.24, crouch: 10, twist: -0.92,
        strideNear: -28, strideFar: 28, liftNear: 2, liftFar: 10,
        handNear: { x: -16, y: -40 }, handFar: { x: -24, y: -36 },
        bladeAngle: -2.55, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.60, ease: 'snap',
        lean: 0.36, crouch: 14, twist: 0.35,
        strideNear: -34, strideFar: 40, liftNear: 2, liftFar: 0,
        handNear: { x: 34, y: -2 }, handFar: { x: 24, y: 0 },
        bladeAngle: -0.12, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.66, ease: 'outCubic',
        lean: 0.50, crouch: 24, twist: 0.86,
        strideNear: -38, strideFar: 44, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: 34 }, handFar: { x: 18, y: 30 },
        bladeAngle: 0.54, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.82, ease: 'linear',
        lean: 0.46, crouch: 22, twist: 0.78,
        strideNear: -36, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 32 }, handFar: { x: 16, y: 28 },
        bladeAngle: 0.54, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.12,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 3. 格挡反斩（顺势反撩）
  modao_counter: {
    id: 'modao_counter',
    label: '陌刀 · 顺势反斩',
    duration: 0.58,
    lungeStart: 0.12, lungeEnd: 0.34, lungeSpeed: 460,
    activeStart: 0.24, activeEnd: 0.46,
    parryStart: 0.18, parryEnd: 0.44,
    glintAt: 0.16,
    dmg: 16, postureDmg: 24, reach: 142,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: 1.35, endAngle: -1.15,
      radius: 128, scaleX: 1.12, scaleY: 0.88,
      thickness: 34, offsetX: 16, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: 0.22, crouch: 14, twist: 0.65,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 6, y: 26 }, handFar: { x: -4, y: 24 },
        bladeAngle: 1.45, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.34, ease: 'snap',
        lean: 0.12, crouch: 10, twist: -0.25,
        strideNear: 24, strideFar: -24, liftNear: 0, liftFar: 2,
        handNear: { x: 34, y: -6 }, handFar: { x: 24, y: -4 },
        bladeAngle: -0.22, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.52, ease: 'outCubic',
        lean: -0.10, crouch: 6, twist: -0.80,
        strideNear: 30, strideFar: -28, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: -28 }, handFar: { x: 14, y: -24 },
        bladeAngle: -1.15, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.10,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 4. 贴身玄甲肩撞 / 刀柄撞击（惩罚贴脸贪刀，节奏与长刀完全不同）
  modao_pommel_bash: {
    id: 'modao_pommel_bash',
    label: '铁甲 · 沉肩撞锋',
    duration: 0.60,
    lungeStart: 0.16, lungeEnd: 0.38, lungeSpeed: 540,
    activeStart: 0.24, activeEnd: 0.42,
    parryStart: 0.18, parryEnd: 0.40,
    glintAt: 0.18,
    chainTo: 'modao_sweep', chainAt: 0.74,
    dmg: 13, postureDmg: 34, reach: 106,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: {
      startAngle: -0.95, endAngle: 0.55,
      radius: 76, scaleX: 1.20, scaleY: 0.70,
      thickness: 24, offsetX: 18, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.06, crouch: 16, twist: -0.45,
        strideNear: -24, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 10, y: 8 }, handFar: { x: -4, y: 18 },
        bladeAngle: -1.55, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.22, ease: 'smooth',
        lean: 0.18, crouch: 22, twist: -0.60,
        strideNear: -28, strideFar: 22, liftNear: 2, liftFar: 0,
        handNear: { x: 14, y: 6 }, handFar: { x: 0, y: 16 },
        bladeAngle: -1.65, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.36, ease: 'snap',
        lean: 0.46, crouch: 20, twist: 0.45,
        strideNear: -32, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: 4 }, handFar: { x: 18, y: 12 },
        bladeAngle: -1.35, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.05,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 5. 突进压迫 · 疾步穿锋
  modao_rush: {
    id: 'modao_rush',
    telegraph: { kind: 'line', len: 290, width: 64, offsetFwd: 12 },
    label: '陌刀 · 疾步穿锋',
    duration: 0.78,
    lungeStart: 0.20, lungeEnd: 0.44, lungeSpeed: 840,
    activeStart: 0.32, activeEnd: 0.50,
    parryStart: 0.26, parryEnd: 0.48,
    glintAt: 0.24,
    dmg: 20, postureDmg: 26, reach: 162,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -0.65, endAngle: 0.55,
      radius: 138, scaleX: 1.26, scaleY: 0.48,
      thickness: 32, offsetX: 24, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.22, crouch: 18, twist: -0.60,
        strideNear: -28, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: 14 }, handFar: { x: -26, y: 14 },
        bladeAngle: -0.08, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.26, ease: 'smooth',
        lean: 0.38, crouch: 22, twist: -0.75,
        strideNear: -32, strideFar: 28, liftNear: 4, liftFar: 0,
        handNear: { x: -18, y: 14 }, handFar: { x: -28, y: 14 },
        bladeAngle: -0.04, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.42, ease: 'snap',
        lean: 0.48, crouch: 20, twist: 0.72,
        strideNear: -38, strideFar: 42, liftNear: 2, liftFar: 0,
        handNear: { x: 38, y: 8 }, handFar: { x: 26, y: 10 },
        bladeAngle: 0.04, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.64, ease: 'outCubic',
        lean: 0.40, crouch: 18, twist: 0.60,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: 14 }, handFar: { x: 20, y: 16 },
        bladeAngle: 0.16, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.10,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 6. 二阶段狂势 · 旋风卷沙斩（低伏拧身蓄劲 -> 全身回旋大横斩）
  modao_whirl_cleave: {
    id: 'modao_whirl_cleave',
    telegraph: { kind: 'ring', radius: 158 },
    label: '狂势 · 旋风断岳',
    duration: 0.94,
    gatherEnd: 0.28,
    lungeStart: 0.26, lungeEnd: 0.56, lungeSpeed: 620,
    activeStart: 0.36, activeEnd: 0.60,
    parryStart: 0.30, parryEnd: 0.58,
    glintAt: 0.28,
    dmg: 26, postureDmg: 36, reach: 168,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -2.85, endAngle: 0.85,
      radius: 148, scaleX: 1.24, scaleY: 0.54,
      thickness: 48, offsetX: 12, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.18, crouch: 22, twist: -0.95,
        strideNear: -28, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -22, y: 12 }, handFar: { x: -30, y: 14 },
        bladeAngle: -2.85, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.30, ease: 'smooth',
        lean: 0.28, crouch: 26, twist: -1.00,
        strideNear: -32, strideFar: 26, liftNear: 4, liftFar: 0,
        handNear: { x: -24, y: 14 }, handFar: { x: -34, y: 16 },
        bladeAngle: -2.95, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.38, crouch: 18, twist: 0.95,
        strideNear: 30, strideFar: -28, liftNear: 2, liftFar: 6,
        handNear: { x: 36, y: 8 }, handFar: { x: 24, y: 10 },
        bladeAngle: 0.06, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.64, ease: 'outCubic',
        lean: 0.22, crouch: 16, twist: 0.85,
        strideNear: 34, strideFar: -32, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 24 }, handFar: { x: 6, y: 24 },
        bladeAngle: 0.88, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.12,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 7. 红印「危」· 裂地镇狱劈
  modao_unblockable: {
    id: 'modao_unblockable',
    telegraph: { kind: 'cone', radius: 174, halfAngle: 0.62, offsetFwd: 16 },
    label: '危 · 镇狱裂地劈',
    duration: 1.08,
    gatherEnd: 0.36,
    lungeStart: 0.30, lungeEnd: 0.50, lungeSpeed: 560,
    activeStart: 0.46, activeEnd: 0.60,
    parryStart: 0.0, parryEnd: 0.0,
    glintAt: 0.34,
    groundImpactAt: 0.58,
    dmg: 32, postureDmg: 50, reach: 168,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.48, endAngle: 0.60,
      radius: 146, scaleX: 1.10, scaleY: 1.08,
      thickness: 52, offsetX: 20, offsetY: -10,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 18, twist: -0.82,
        strideNear: -26, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: -28 }, handFar: { x: -24, y: -24 },
        bladeAngle: -2.40, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: -0.26, crouch: 22, twist: -0.96,
        strideNear: -30, strideFar: 22, liftNear: 0, liftFar: 6,
        handNear: { x: -20, y: -38 }, handFar: { x: -28, y: -34 },
        bladeAngle: -2.58, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.46, ease: 'outQuad',
        lean: -0.18, crouch: -10, twist: -0.84,
        strideNear: -30, strideFar: 34, liftNear: 12, liftFar: 24, jumpY: 14,
        handNear: { x: -10, y: -42 }, handFar: { x: -18, y: -38 },
        bladeAngle: -2.35, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.53, ease: 'snap',
        lean: 0.36, crouch: 14, twist: 0.35,
        strideNear: -36, strideFar: 42, liftNear: 4, liftFar: 0, jumpY: 0,
        handNear: { x: 34, y: -6 }, handFar: { x: 24, y: -2 },
        bladeAngle: -0.18, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.59, ease: 'outCubic',
        lean: 0.54, crouch: 26, twist: 0.88,
        strideNear: -40, strideFar: 46, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: 36 }, handFar: { x: 18, y: 32 },
        bladeAngle: 0.55, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.82, ease: 'linear',
        lean: 0.50, crouch: 24, twist: 0.80,
        strideNear: -38, strideFar: 44, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 34 }, handFar: { x: 16, y: 30 },
        bladeAngle: 0.55, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.12,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 8a. 裴骁重创后仰硬直
  modao_hurt: {
    id: 'modao_hurt',
    label: '受创硬直',
    duration: 0.42,
    lungeStart: 0.0, lungeEnd: 0.18, lungeSpeed: -320,
    activeStart: 0.0, activeEnd: 0.0,
    isHurt: true,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.32, crouch: 8, twist: -0.55,
        strideNear: -14, strideFar: 24, liftNear: 6, liftFar: 0,
        handNear: { x: -20, y: 10 }, handFar: { x: -28, y: 12 },
        bladeAngle: -2.20, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.38, ease: 'outCubic',
        lean: -0.24, crouch: 14, twist: -0.40,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 3,
        handNear: { x: -14, y: 16 }, handFar: { x: -22, y: 18 },
        bladeAngle: -1.85, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.08,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 8b. 裴骁重甲微顿（轻刀受击时的短促硬扛顿身）
  modao_flinch: {
    id: 'modao_flinch',
    label: '重甲受振',
    duration: 0.24,
    lungeStart: 0.0, lungeEnd: 0.14, lungeSpeed: -150,
    activeStart: 0.0, activeEnd: 0.0,
    isHurt: true,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.14, crouch: 12, twist: -0.32,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 8, y: 18 }, handFar: { x: -6, y: 20 },
        bladeAngle: -0.82, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: -0.14,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // =========================================================================
  // 二、游沙哨刀手（瘦长伏身 · 单手赤沙弯刀 · 灵动二连 + 跃空扑斩 + 灵巧后跳）
  // =========================================================================

  // 1. 单手疾步斜斩（纯单手挥刀，副手大幅反摆平衡，可接反手低撩！）
  raider_slash: {
    id: 'raider_slash',
    label: '沙匪 · 疾步斜斩',
    duration: 0.56,
    lungeStart: 0.14, lungeEnd: 0.34, lungeSpeed: 450,
    activeStart: 0.24, activeEnd: 0.44,
    parryStart: 0.18, parryEnd: 0.42,
    glintAt: 0.16,
    chainTo: 'raider_backhand', chainAt: 0.68, chainChance: 0.62,
    dmg: 11, postureDmg: 14, reach: 112,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -2.05, endAngle: 0.80,
      radius: 94, scaleX: 1.08, scaleY: 0.85,
      thickness: 24, offsetX: 14, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.06, crouch: 14, twist: -0.80,
        strideNear: -18, strideFar: 18, liftNear: 0, liftFar: 2,
        handNear: { x: -16, y: -16 }, handFar: { x: 24, y: 8 },
        bladeAngle: -2.28, twoHanded: false,
      },
      {
        t: 0.22, ease: 'smooth',
        lean: -0.06, crouch: 16, twist: -0.96,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 5,
        handNear: { x: -20, y: -24 }, handFar: { x: 28, y: 4 },
        bladeAngle: -2.52, twoHanded: false,
      },
      {
        t: 0.38, ease: 'snap',
        lean: 0.42, crouch: 18, twist: 0.82,
        strideNear: -28, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: 18 }, handFar: { x: -22, y: 16 },
        bladeAngle: 0.72, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.20, crouch: 12, twist: 0.15,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 24 }, handFar: { x: 22, y: 12 },
        bladeAngle: 2.25, twoHanded: false,
      },
    ],
  },

  // 2. 沙匪 · 低身反撩（紧接斜斩，低重心由下至上疾撩，副手后甩）
  raider_backhand: {
    id: 'raider_backhand',
    label: '沙匪 · 伏沙反撩',
    duration: 0.54,
    lungeStart: 0.14, lungeEnd: 0.34, lungeSpeed: 420,
    activeStart: 0.24, activeEnd: 0.44,
    parryStart: 0.18, parryEnd: 0.42,
    glintAt: 0.16,
    dmg: 12, postureDmg: 16, reach: 114,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: 1.45, endAngle: -1.15,
      radius: 96, scaleX: 1.10, scaleY: 0.88,
      thickness: 24, offsetX: 14, offsetY: 4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.40, crouch: 22, twist: 0.85,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 8, y: 32 }, handFar: { x: -24, y: 14 },
        bladeAngle: 1.65, twoHanded: false,
      },
      {
        t: 0.22, ease: 'smooth',
        lean: 0.46, crouch: 26, twist: 0.94,
        strideNear: -26, strideFar: 24, liftNear: 2, liftFar: 0,
        handNear: { x: -8, y: 34 }, handFar: { x: -26, y: 10 },
        bladeAngle: 2.15, twoHanded: false,
      },
      {
        t: 0.38, ease: 'snap',
        lean: 0.06, crouch: 8, twist: -0.68,
        strideNear: 28, strideFar: -24, liftNear: 0, liftFar: 3,
        handNear: { x: 28, y: -22 }, handFar: { x: -18, y: 20 },
        bladeAngle: -1.05, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.20, crouch: 12, twist: 0.10,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 24 }, handFar: { x: 22, y: 12 },
        bladeAngle: 2.25, twoHanded: false,
      },
    ],
  },

  // 3. 沙匪 · 恶狼跃空扑斩（伏地蓄跃 -> 腾空 44px 蜷腿举弯刀 -> 俯冲劈落！）
  raider_leap: {
    id: 'raider_leap',
    label: '沙匪 · 跃沙扑斩',
    duration: 0.84,
    lungeStart: 0.22, lungeEnd: 0.56, lungeSpeed: 680,
    activeStart: 0.46, activeEnd: 0.62,
    parryStart: 0.38, parryEnd: 0.58,
    glintAt: 0.36,
    groundImpactAt: 0.58,
    dmg: 16, postureDmg: 22, reach: 128,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -2.42, endAngle: 0.72,
      radius: 104, scaleX: 1.08, scaleY: 1.02,
      thickness: 30, offsetX: 16, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.34, crouch: 26, twist: -0.55,
        strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: -16, y: 18 }, handFar: { x: 22, y: 22 },
        bladeAngle: 2.25, twoHanded: false,
      },
      {
        t: 0.22, ease: 'inCubic',
        lean: 0.44, crouch: 32, twist: -0.78,
        strideNear: -26, strideFar: 20, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: -20, y: 10 }, handFar: { x: 26, y: 20 },
        bladeAngle: -2.45, twoHanded: false,
      },
      // 0.40 腾空最高点！双腿蜷收，单手弯刀高举过顶，副手前指猎物
      {
        t: 0.40, ease: 'outQuad',
        lean: -0.06, crouch: 4, twist: -0.92,
        strideNear: -18, strideFar: 26, liftNear: 24, liftFar: 16, jumpY: 44,
        handNear: { x: -14, y: -34 }, handFar: { x: 28, y: -2 },
        bladeAngle: -2.55, twoHanded: false,
      },
      // 0.56 落地俯冲重劈！
      {
        t: 0.56, ease: 'snap',
        lean: 0.52, crouch: 26, twist: 0.85,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: 30, y: 28 }, handFar: { x: -22, y: 14 },
        bladeAngle: 0.65, twoHanded: false,
      },
      {
        t: 0.78, ease: 'linear',
        lean: 0.44, crouch: 22, twist: 0.68,
        strideNear: -30, strideFar: 34, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: 24, y: 26 }, handFar: { x: -18, y: 16 },
        bladeAngle: 0.75, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.20, crouch: 12, twist: 0.08,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: -14, y: 24 }, handFar: { x: 22, y: 12 },
        bladeAngle: 2.25, twoHanded: false,
      },
    ],
  },

  // 4. 沙匪 · 灵巧后跳拉距（摆脱被压身，让轻装敌人真正“活”起来）
  raider_backstep: {
    id: 'raider_backstep',
    label: '沙匪 · 掠沙后撤',
    duration: 0.44,
    lungeStart: 0.10, lungeEnd: 0.64, lungeSpeed: -480,
    activeStart: 0.0, activeEnd: 0.0,
    isEvade: true,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.32, crouch: 22, twist: -0.25,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: -14, y: 20 }, handFar: { x: 22, y: 10 },
        bladeAngle: 2.15, twoHanded: false,
      },
      {
        t: 0.40, ease: 'outQuad',
        lean: -0.14, crouch: 10, twist: -0.35,
        strideNear: -24, strideFar: 18, liftNear: 12, liftFar: 16, jumpY: 18,
        handNear: { x: -18, y: 12 }, handFar: { x: 26, y: 6 },
        bladeAngle: 2.40, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.22, crouch: 14, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: -14, y: 24 }, handFar: { x: 22, y: 12 },
        bladeAngle: 2.25, twoHanded: false,
      },
    ],
  },

  // 5. 沙匪受创退缩（单手护胸仰退）
  raider_hurt: {
    id: 'raider_hurt',
    label: '受创硬直',
    duration: 0.38,
    lungeStart: 0.0, lungeEnd: 0.18, lungeSpeed: -360,
    activeStart: 0.0, activeEnd: 0.0,
    isHurt: true,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.36, crouch: 12, twist: -0.62,
        strideNear: -12, strideFar: 24, liftNear: 8, liftFar: 0,
        handNear: { x: -24, y: 14 }, handFar: { x: 26, y: 2 },
        bladeAngle: 2.65, twoHanded: false,
      },
      {
        t: 0.42, ease: 'outCubic',
        lean: -0.22, crouch: 18, twist: -0.35,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 3,
        handNear: { x: -18, y: 22 }, handFar: { x: 22, y: 10 },
        bladeAngle: 2.45, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.20, crouch: 12, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 24 }, handFar: { x: 22, y: 12 },
        bladeAngle: 2.25, twoHanded: false,
      },
    ],
  },

  // =========================================================================
  // 三、断驿长矛卒（挺拔军阵架势 · 146px 朱缨长矛 · 宽距双握突刺 + 扫棍 + 危贯甲冲锋）
  // =========================================================================

  // 1a. 长矛 · 试探直刺（腰际回抽蓄枪 -> 笔直刺出，70% 接二段深刺）
  spear_poke_1: {
    id: 'spear_poke_1',
    label: '长矛 · 连刺壹枪',
    duration: 0.56,
    lungeStart: 0.18, lungeEnd: 0.38, lungeSpeed: 460,
    activeStart: 0.28, activeEnd: 0.46,
    parryStart: 0.22, parryEnd: 0.44,
    glintAt: 0.20,
    chainTo: 'spear_poke_2', chainAt: 0.68, chainChance: 0.72,
    dmg: 12, postureDmg: 16, reach: 166,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -0.28, endAngle: 0.24,
      radius: 150, scaleX: 1.24, scaleY: 0.28,
      thickness: 22, offsetX: 28, offsetY: 4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.08, crouch: 10, twist: -0.52,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 16 }, handFar: { x: 18, y: 12 },
        bladeAngle: -0.05, twoHanded: true, gripSpread: 34,
      },
      {
        t: 0.24, ease: 'smooth',
        lean: 0.04, crouch: 14, twist: -0.78,
        strideNear: -28, strideFar: 26, liftNear: 0, liftFar: 3,
        handNear: { x: -24, y: 18 }, handFar: { x: 10, y: 14 },
        bladeAngle: -0.04, twoHanded: true, gripSpread: 36,
      },
      {
        t: 0.38, ease: 'snap',
        lean: 0.38, crouch: 16, twist: 0.55,
        strideNear: -32, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: 10 }, handFar: { x: 2, y: 14 },
        bladeAngle: 0.02, twoHanded: true, gripSpread: 28,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.14, crouch: 10, twist: -0.22,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 16 }, handFar: { x: -18, y: 18 },
        bladeAngle: -0.06, twoHanded: true, gripSpread: 34,
      },
    ],
  },

  // 1b. 长矛 · 扎枪深刺（大幅滑杆送枪，穿刺力强）
  spear_poke_2: {
    id: 'spear_poke_2',
    label: '长矛 · 穿心深刺',
    duration: 0.68,
    lungeStart: 0.20, lungeEnd: 0.44, lungeSpeed: 580,
    activeStart: 0.32, activeEnd: 0.52,
    parryStart: 0.26, parryEnd: 0.50,
    glintAt: 0.24,
    dmg: 16, postureDmg: 22, reach: 178,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: {
      startAngle: -0.24, endAngle: 0.22,
      radius: 162, scaleX: 1.28, scaleY: 0.24,
      thickness: 26, offsetX: 32, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.18, crouch: 14, twist: -0.45,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -10, y: 16 }, handFar: { x: 20, y: 12 },
        bladeAngle: -0.04, twoHanded: true, gripSpread: 34,
      },
      {
        t: 0.28, ease: 'smooth',
        lean: -0.04, crouch: 18, twist: -0.88,
        strideNear: -30, strideFar: 26, liftNear: 0, liftFar: 4,
        handNear: { x: -26, y: 20 }, handFar: { x: 8, y: 16 },
        bladeAngle: -0.02, twoHanded: true, gripSpread: 38,
      },
      {
        t: 0.44, ease: 'snap',
        lean: 0.48, crouch: 20, twist: 0.72,
        strideNear: -36, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 8 }, handFar: { x: 8, y: 12 },
        bladeAngle: 0.02, twoHanded: true, gripSpread: 30,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 10, twist: -0.25,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -16, y: 18 },
        bladeAngle: -0.06, twoHanded: true, gripSpread: 34,
      },
    ],
  },

  // 2. 长矛 · 盘龙横扫（近身逼退横扫）
  spear_sweep: {
    id: 'spear_sweep',
    label: '长矛 · 盘龙扫沙',
    duration: 0.74,
    lungeStart: 0.20, lungeEnd: 0.42, lungeSpeed: 320,
    activeStart: 0.32, activeEnd: 0.54,
    parryStart: 0.26, parryEnd: 0.52,
    glintAt: 0.24,
    dmg: 14, postureDmg: 20, reach: 152,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -1.95, endAngle: 0.72,
      radius: 138, scaleX: 1.18, scaleY: 0.56,
      thickness: 28, offsetX: 16, offsetY: 6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.06, crouch: 12, twist: -0.75,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: -14 }, handFar: { x: -24, y: 4 },
        bladeAngle: -2.05, twoHanded: true, gripSpread: 32,
      },
      {
        t: 0.28, ease: 'smooth',
        lean: -0.14, crouch: 16, twist: -0.92,
        strideNear: -26, strideFar: 26, liftNear: 0, liftFar: 4,
        handNear: { x: -18, y: -20 }, handFar: { x: -28, y: -2 },
        bladeAngle: -2.30, twoHanded: true, gripSpread: 34,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.34, crouch: 18, twist: 0.85,
        strideNear: -30, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: 18 }, handFar: { x: 4, y: 22 },
        bladeAngle: 0.58, twoHanded: true, gripSpread: 32,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 10, twist: -0.25,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -16, y: 18 },
        bladeAngle: -0.06, twoHanded: true, gripSpread: 34,
      },
    ],
  },

  // 3. 长矛 · 红印「危」贯甲长驱（低伏端枪蓄势 -> 疾速贯通冲刺！）
  spear_charge_unblockable: {
    id: 'spear_charge_unblockable',
    telegraph: { kind: 'line', len: 265, width: 54, offsetFwd: 12 },
    label: '危 · 贯甲长驱',
    duration: 0.96,
    gatherEnd: 0.34,
    lungeStart: 0.34, lungeEnd: 0.62, lungeSpeed: 900,
    activeStart: 0.38, activeEnd: 0.64,
    parryStart: 0.0, parryEnd: 0.0,
    glintAt: 0.32,
    dmg: 24, postureDmg: 42, reach: 182,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -0.24, endAngle: 0.24,
      radius: 170, scaleX: 1.32, scaleY: 0.26,
      thickness: 34, offsetX: 34, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.18, crouch: 18, twist: -0.68,
        strideNear: -28, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: 16 }, handFar: { x: 12, y: 14 },
        bladeAngle: -0.04, twoHanded: true, gripSpread: 36,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: 0.32, crouch: 26, twist: -0.88,
        strideNear: -34, strideFar: 26, liftNear: 0, liftFar: 4,
        handNear: { x: -26, y: 20 }, handFar: { x: 8, y: 16 },
        bladeAngle: -0.02, twoHanded: true, gripSpread: 38,
      },
      {
        t: 0.52, ease: 'snap',
        lean: 0.56, crouch: 22, twist: 0.72,
        strideNear: -40, strideFar: 44, liftNear: 4, liftFar: 0,
        handNear: { x: 40, y: 8 }, handFar: { x: 8, y: 12 },
        bladeAngle: 0.02, twoHanded: true, gripSpread: 32,
      },
      {
        t: 0.72, ease: 'outCubic',
        lean: 0.42, crouch: 18, twist: 0.45,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: 12 }, handFar: { x: -2, y: 16 },
        bladeAngle: 0.04, twoHanded: true, gripSpread: 32,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 10, twist: -0.25,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -16, y: 18 },
        bladeAngle: -0.06, twoHanded: true, gripSpread: 34,
      },
    ],
  },

  // 4. 长矛卒受创退步（枪杆仍横架身前）
  spear_hurt: {
    id: 'spear_hurt',
    label: '受创硬直',
    duration: 0.40,
    lungeStart: 0.0, lungeEnd: 0.18, lungeSpeed: -300,
    activeStart: 0.0, activeEnd: 0.0,
    isHurt: true,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.26, crouch: 8, twist: -0.42,
        strideNear: -16, strideFar: 24, liftNear: 5, liftFar: 0,
        handNear: { x: 6, y: 12 }, handFar: { x: -22, y: 20 },
        bladeAngle: -0.45, twoHanded: true, gripSpread: 34,
      },
      {
        t: 0.42, ease: 'outCubic',
        lean: -0.16, crouch: 14, twist: -0.30,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 2,
        handNear: { x: 8, y: 16 }, handFar: { x: -20, y: 20 },
        bladeAngle: -0.25, twoHanded: true, gripSpread: 34,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 10, twist: -0.25,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -16, y: 18 },
        bladeAngle: -0.06, twoHanded: true, gripSpread: 34,
      },
    ],
  },

  // =========================================================================
  // 四、断驿弓手 · 小林（角弓背箭囊 · 张弓狙射 / 火箭引油 / 灵巧后跃 / 近身挥弓）
  // =========================================================================

  // 1. 断驿弓手 · 满弓疾射（拉弦蓄力 -> 箭簇寒光闪 -> 放箭！可完美弹反反弹！）
  archer_aim_shot: {
    id: 'archer_aim_shot',
    label: '角弓 · 疾羽穿风',
    duration: 1.18,
    lungeStart: 0.0, lungeEnd: 0.0, lungeSpeed: 0,
    activeStart: 0.0, activeEnd: 0.0,
    isRanged: true,
    drawSoundAt: 0.12,
    glintAt: 0.56,
    fireAt: 0.68,
    arrowSpeed: 760,
    arrowDmg: 14,
    arrowPostureDmg: 16,
    fiery: false,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.02, crouch: 4, twist: -0.18,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: 4 }, handFar: { x: 8, y: 10 },
        bladeAngle: 0.0, twoHanded: false, bowPull: 0.10,
      },
      {
        t: 0.36, ease: 'smooth',
        lean: -0.05, crouch: 8, twist: -0.58,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: -2 }, handFar: { x: -10, y: -1 },
        bladeAngle: 0.0, twoHanded: false, bowPull: 0.88,
      },
      {
        t: 0.66, ease: 'linear',
        lean: -0.07, crouch: 9, twist: -0.68,
        strideNear: -24, strideFar: 25, liftNear: 0, liftFar: 0,
        handNear: { x: 31, y: -3 }, handFar: { x: -14, y: -2 },
        bladeAngle: 0.0, twoHanded: false, bowPull: 1.0,
      },
      {
        t: 0.74, ease: 'snap',
        lean: -0.10, crouch: 8, twist: -0.78,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 29, y: -5 }, handFar: { x: -24, y: 4 },
        bladeAngle: -0.08, twoHanded: false, bowPull: 0.0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.03, crouch: 6, twist: -0.20,
        strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 14 }, handFar: { x: -8, y: 24 },
        bladeAngle: 0.22, twoHanded: false, bowPull: 0.0,
      },
    ],
  },

  // 2. 断驿弓手 · 赤焰火箭（稍长拉弦 + 赤红星闪，掠过油坛/油池会瞬间引爆，亦可弹反！）
  archer_fire_shot: {
    id: 'archer_fire_shot',
    label: '角弓 · 赤焰火箭',
    duration: 1.34,
    lungeStart: 0.0, lungeEnd: 0.0, lungeSpeed: 0,
    activeStart: 0.0, activeEnd: 0.0,
    isRanged: true,
    gatherEnd: 0.58,
    drawSoundAt: 0.14,
    glintAt: 0.60,
    fireAt: 0.72,
    arrowSpeed: 840,
    arrowDmg: 20,
    arrowPostureDmg: 24,
    fiery: true,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.02, crouch: 6, twist: -0.22,
        strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: 2 }, handFar: { x: 6, y: 8 },
        bladeAngle: 0.0, twoHanded: false, bowPull: 0.15,
      },
      {
        t: 0.44, ease: 'smooth',
        lean: -0.08, crouch: 12, twist: -0.68,
        strideNear: -25, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: -3 }, handFar: { x: -14, y: -2 },
        bladeAngle: 0.0, twoHanded: false, bowPull: 0.94,
      },
      {
        t: 0.70, ease: 'linear',
        lean: -0.10, crouch: 13, twist: -0.76,
        strideNear: -26, strideFar: 27, liftNear: 0, liftFar: 0,
        handNear: { x: 33, y: -4 }, handFar: { x: -16, y: -2 },
        bladeAngle: 0.0, twoHanded: false, bowPull: 1.0,
      },
      {
        t: 0.78, ease: 'snap',
        lean: -0.14, crouch: 10, twist: -0.84,
        strideNear: -26, strideFar: 25, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: -7 }, handFar: { x: -26, y: 6 },
        bladeAngle: -0.12, twoHanded: false, bowPull: 0.0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.03, crouch: 6, twist: -0.20,
        strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 14 }, handFar: { x: -8, y: 24 },
        bladeAngle: 0.22, twoHanded: false, bowPull: 0.0,
      },
    ],
  },

  // 3. 弓手 · 贴身弓臂横扫（被逼近身时自保逼退）
  archer_close_sweep: {
    id: 'archer_close_sweep',
    label: '弓手 · 挥弓逼退',
    duration: 0.56,
    lungeStart: 0.14, lungeEnd: 0.34, lungeSpeed: 280,
    activeStart: 0.24, activeEnd: 0.44,
    parryStart: 0.18, parryEnd: 0.42,
    glintAt: 0.16,
    dmg: 10, postureDmg: 14, reach: 96,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -1.75, endAngle: 0.75,
      radius: 78, scaleX: 1.05, scaleY: 0.80,
      thickness: 20, offsetX: 14, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.04, crouch: 10, twist: -0.72,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -10, y: -12 }, handFar: { x: 18, y: 12 },
        bladeAngle: -1.85, twoHanded: false, bowPull: 0,
      },
      {
        t: 0.36, ease: 'snap',
        lean: 0.34, crouch: 14, twist: 0.78,
        strideNear: -24, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: 16 }, handFar: { x: -18, y: 18 },
        bladeAngle: 0.72, twoHanded: false, bowPull: 0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 6, twist: -0.20,
        strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 14 }, handFar: { x: -8, y: 24 },
        bladeAngle: 0.22, twoHanded: false, bowPull: 0,
      },
    ],
  },

  // 4. 弓手 · 轻盈后跃拉距（玩家贴脸时迅速向后跳开寻觅射界）
  archer_backstep: {
    id: 'archer_backstep',
    label: '弓手 · 腾步拉距',
    duration: 0.46,
    lungeStart: 0.08, lungeEnd: 0.66, lungeSpeed: -540,
    activeStart: 0.0, activeEnd: 0.0,
    isEvade: true,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.24, crouch: 18, twist: -0.20,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: 16, y: 12 }, handFar: { x: -10, y: 20 },
        bladeAngle: 0.15, twoHanded: false, bowPull: 0,
      },
      {
        t: 0.40, ease: 'outQuad',
        lean: -0.16, crouch: 8, twist: -0.30,
        strideNear: -24, strideFar: 16, liftNear: 14, liftFar: 18, jumpY: 22,
        handNear: { x: 22, y: 4 }, handFar: { x: -16, y: 12 },
        bladeAngle: -0.15, twoHanded: false, bowPull: 0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 8, twist: -0.20,
        strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, jumpY: 0,
        handNear: { x: 18, y: 14 }, handFar: { x: -8, y: 24 },
        bladeAngle: 0.22, twoHanded: false, bowPull: 0,
      },
    ],
  },

  // 5. 弓手受创硬直
  archer_hurt: {
    id: 'archer_hurt',
    label: '受创硬直',
    duration: 0.40,
    lungeStart: 0.0, lungeEnd: 0.18, lungeSpeed: -360,
    activeStart: 0.0, activeEnd: 0.0,
    isHurt: true,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.34, crouch: 10, twist: -0.58,
        strideNear: -12, strideFar: 24, liftNear: 6, liftFar: 0,
        handNear: { x: 22, y: -4 }, handFar: { x: -18, y: 10 },
        bladeAngle: -0.65, twoHanded: false, bowPull: 0,
      },
      {
        t: 0.44, ease: 'outCubic',
        lean: -0.18, crouch: 16, twist: -0.32,
        strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 2,
        handNear: { x: 18, y: 8 }, handFar: { x: -12, y: 18 },
        bladeAngle: -0.20, twoHanded: false, bowPull: 0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 6, twist: -0.20,
        strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 14 }, handFar: { x: -8, y: 24 },
        bladeAngle: 0.22, twoHanded: false, bowPull: 0,
      },
    ],
  },

  // === 第二幕南线 · 提灯钩客（锁链抛钩拖人入光 + 钩刃上撩 + 失灯盲挥） ===
  hook_cast: {
    id: 'hook_cast',
    label: '提灯钩客 · 锁链抛钩',
    duration: 0.86,
    lungeStart: 0.28, lungeEnd: 0.44, lungeSpeed: 90,
    activeStart: 0.36, activeEnd: 0.48,
    parryStart: 0.30, parryEnd: 0.48,
    glintAt: 0.22,
    hookAt: 0.38,
    isRanged: true,
    dmg: 10, postureDmg: 16, reach: 96,
    unblockable: false, accent: 'gold', heavy: false,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.06, crouch: 12, twist: -0.75,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: -14 }, handFar: { x: 26, y: -6 },
        bladeAngle: -2.40, twoHanded: false,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: 0.14, crouch: 15, twist: -0.92,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 2,
        handNear: { x: -28, y: -20 }, handFar: { x: 30, y: -10 },
        bladeAngle: -2.65, twoHanded: false,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.36, crouch: 17, twist: 0.78,
        strideNear: -24, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 2 }, handFar: { x: 16, y: -4 },
        bladeAngle: 0.08, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 10, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 18 }, handFar: { x: 24, y: -6 },
        bladeAngle: 0.55, twoHanded: false,
      },
    ],
  },

  hook_rip: {
    id: 'hook_rip',
    label: '提灯钩客 · 倒钩裂刃',
    duration: 0.68,
    lungeStart: 0.16, lungeEnd: 0.40, lungeSpeed: 360,
    activeStart: 0.28, activeEnd: 0.50,
    parryStart: 0.20, parryEnd: 0.48,
    glintAt: 0.18,
    dmg: 16, postureDmg: 22, reach: 122,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: 1.15, endAngle: -1.65,
      radius: 102, scaleX: 1.08, scaleY: 0.88,
      thickness: 28, offsetX: 16, offsetY: -2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.16, crouch: 18, twist: -0.70,
        strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: 26 }, handFar: { x: 24, y: -8 },
        bladeAngle: 1.65, twoHanded: false,
      },
      {
        t: 0.26, ease: 'smooth',
        lean: 0.24, crouch: 22, twist: -0.88,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 2,
        handNear: { x: -16, y: 30 }, handFar: { x: 26, y: -12 },
        bladeAngle: 1.85, twoHanded: false,
      },
      {
        t: 0.46, ease: 'snap',
        lean: -0.06, crouch: 10, twist: 0.85,
        strideNear: -18, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: -22 }, handFar: { x: 18, y: -4 },
        bladeAngle: -1.45, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 10, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 18 }, handFar: { x: 24, y: -6 },
        bladeAngle: 0.55, twoHanded: false,
      },
    ],
  },

  hook_blind_flail: {
    id: 'hook_blind_flail',
    label: '提灯钩客 · 失灯乱挥',
    duration: 0.78,
    lungeStart: 0.20, lungeEnd: 0.52, lungeSpeed: 210,
    activeStart: 0.30, activeEnd: 0.58,
    parryStart: 0.24, parryEnd: 0.56,
    glintAt: 0.20,
    dmg: 12, postureDmg: 15, reach: 112,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: {
      startAngle: -1.80, endAngle: 1.10,
      radius: 96, scaleX: 1.12, scaleY: 0.72,
      thickness: 22, offsetX: 14, offsetY: 4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.10, crouch: 14, twist: -0.85,
        strideNear: -18, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: -12 }, handFar: { x: 16, y: 6 },
        bladeAngle: -2.10, twoHanded: false,
      },
      {
        t: 0.44, ease: 'snap',
        lean: 0.32, crouch: 18, twist: 0.90,
        strideNear: -24, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: 34, y: 14 }, handFar: { x: -16, y: 14 },
        bladeAngle: 0.78, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 20 }, handFar: { x: 12, y: 16 },
        bladeAngle: 0.65, twoHanded: false,
      },
    ],
  },

  hook_hurt: {
    id: 'hook_hurt',
    label: '钩客受创',
    duration: 0.34,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.34, crouch: 14, twist: -0.58,
        strideNear: -20, strideFar: 12, liftNear: 0, liftFar: 3,
        handNear: { x: -12, y: -6 }, handFar: { x: 14, y: -12 },
        bladeAngle: -1.65, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 18 }, handFar: { x: 24, y: -6 },
        bladeAngle: 0.55, twoHanded: false,
      },
    ],
  },

  // === 第二幕南线 Boss · 赤苇娘子（熄灯隐影 + 双匕伏击 + 连影交叉斩 + 血苇旋刃） ===
  chiwei_snuff_dash: {
    id: 'chiwei_snuff_dash',
    label: '赤苇娘子 · 割焰遁影',
    duration: 0.44,
    isEvade: true,
    lungeStart: 0.08, lungeEnd: 0.72, lungeSpeed: 640,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: 0.56, crouch: 22, twist: -0.45,
        strideNear: -34, strideFar: 34, liftNear: 8, liftFar: 2,
        handNear: { x: -24, y: 16 }, handFar: { x: 26, y: 12 },
        bladeAngle: 2.72, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.24, crouch: 16, twist: 0.10,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -10, y: 18 }, handFar: { x: 20, y: 14 },
        bladeAngle: 2.20, twoHanded: false,
      },
    ],
  },

  chiwei_ambush_lunge: {
    id: 'chiwei_ambush_lunge',
    telegraph: { kind: 'ink_brush_line', len: 255, width: 48, offsetFwd: 10 },
    label: '赤苇娘子 · 暗影破苇刺',
    duration: 0.62,
    lungeStart: 0.12, lungeEnd: 0.40, lungeSpeed: 740,
    activeStart: 0.22, activeEnd: 0.46,
    parryStart: 0.14, parryEnd: 0.44,
    glintAt: 0.06,
    chainTo: 'chiwei_twin_flurry', chainAt: 0.72, chainChance: 0.65,
    dmg: 18, postureDmg: 26, reach: 132,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -1.95, endAngle: 0.85,
      radius: 108, scaleX: 1.18, scaleY: 0.78,
      thickness: 30, offsetX: 18, offsetY: -2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.34, crouch: 24, twist: -0.92,
        strideNear: -28, strideFar: 26, liftNear: 4, liftFar: 0,
        handNear: { x: -22, y: 12 }, handFar: { x: 18, y: 18 },
        bladeAngle: 2.65, twoHanded: false,
      },
      {
        t: 0.28, ease: 'snap',
        lean: 0.56, crouch: 20, twist: 0.96,
        strideNear: -34, strideFar: 40, liftNear: 4, liftFar: 0,
        handNear: { x: 38, y: 6 }, handFar: { x: -18, y: 14 },
        bladeAngle: 0.18, twoHanded: false,
      },
      {
        t: 0.56, ease: 'smooth',
        lean: 0.32, crouch: 16, twist: 0.65,
        strideNear: -26, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: 16 }, handFar: { x: -14, y: 16 },
        bladeAngle: 0.52, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },

  chiwei_twin_flurry: {
    id: 'chiwei_twin_flurry',
    label: '赤苇娘子 · 双匕交叉斩',
    duration: 0.52,
    lungeStart: 0.12, lungeEnd: 0.36, lungeSpeed: 460,
    activeStart: 0.20, activeEnd: 0.42,
    parryStart: 0.14, parryEnd: 0.40,
    glintAt: 0.12,
    chainTo: 'chiwei_backflip', chainAt: 0.74, chainChance: 0.52,
    dmg: 13, postureDmg: 18, reach: 112,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: 1.45, endAngle: -1.65,
      radius: 96, scaleX: 1.10, scaleY: 0.86,
      thickness: 24, offsetX: 16, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.14, crouch: 18, twist: 0.78,
        strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 20 }, handFar: { x: -18, y: -12 },
        bladeAngle: 1.25, twoHanded: false,
      },
      {
        t: 0.30, ease: 'snap',
        lean: 0.34, crouch: 16, twist: -0.92,
        strideNear: -26, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: -18 }, handFar: { x: 34, y: 12 },
        bladeAngle: -1.95, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },

  chiwei_crimson_arc: {
    id: 'chiwei_crimson_arc',
    telegraph: { kind: 'ink_splash_fan', radius: 175, halfAngle: 0.92, offsetFwd: 10 },
    label: '赤苇娘子 · 泼墨血苇',
    duration: 0.82,
    inkSplashAt: 0.42,
    lungeStart: 0.24, lungeEnd: 0.56, lungeSpeed: 540,
    activeStart: 0.34, activeEnd: 0.62,
    glintAt: 0.18,
    dmg: 22, postureDmg: 30, reach: 152,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.40, endAngle: 1.65,
      radius: 118, scaleX: 1.12, scaleY: 0.82,
      thickness: 34, offsetX: 14, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 22, twist: -0.95,
        strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: -18 }, handFar: { x: -14, y: 18 },
        bladeAngle: -2.55, twoHanded: false,
      },
      {
        t: 0.30, ease: 'smooth',
        lean: -0.06, crouch: 26, twist: -1.0,
        strideNear: -26, strideFar: 24, liftNear: 2, liftFar: 2,
        handNear: { x: -26, y: -22 }, handFar: { x: 24, y: -12 },
        bladeAngle: -2.75, twoHanded: false,
      },
      {
        t: 0.52, ease: 'snap',
        lean: 0.46, crouch: 18, twist: 1.0,
        strideNear: -30, strideFar: 38, liftNear: 4, liftFar: 0,
        handNear: { x: 38, y: 10 }, handFar: { x: -26, y: 14 },
        bladeAngle: 0.52, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },


  // 新水墨招式：踏水墨浪（双匕贴暗渠水面斜撩，挥出一道翻涌焦墨朱砂泼墨弧波，可精准弹反！）
  chiwei_ink_wave: {
    id: 'chiwei_ink_wave',
    telegraph: { kind: 'ink_splash_fan', radius: 145, halfAngle: 0.48, offsetFwd: 12 },
    label: '赤苇娘子 · 踏水墨浪',
    duration: 0.78,
    inkWaveAt: 0.44,
    inkSplashAt: 0.42,
    lungeStart: 0.26, lungeEnd: 0.48, lungeSpeed: 320,
    activeStart: 0.36, activeEnd: 0.54,
    parryStart: 0.30, parryEnd: 0.52,
    glintAt: 0.24,
    dmg: 16, postureDmg: 22, reach: 124,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: 1.55, endAngle: -1.75,
      radius: 112, scaleX: 1.20, scaleY: 0.72,
      thickness: 32, offsetX: 16, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.24, crouch: 26, twist: 0.86,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: 24 }, handFar: { x: -16, y: 20 },
        bladeAngle: 1.32, twoHanded: false,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: 0.34, crouch: 30, twist: 0.96,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: 28 }, handFar: { x: -18, y: 24 },
        bladeAngle: 1.48, twoHanded: false,
      },
      {
        t: 0.50, ease: 'snap',
        lean: -0.04, crouch: 14, twist: -0.92,
        strideNear: -22, strideFar: 34, liftNear: 4, liftFar: 0,
        handNear: { x: 32, y: -22 }, handFar: { x: -20, y: 8 },
        bladeAngle: -1.65, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },

  chiwei_backflip: {
    id: 'chiwei_backflip',
    label: '赤苇娘子 · 踏水退影',
    duration: 0.34,
    isEvade: true,
    lungeStart: 0.06, lungeEnd: 0.65, lungeSpeed: -560,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.34, crouch: 22, twist: -0.35,
        strideNear: -26, strideFar: 26, liftNear: 6, liftFar: 12,
        handNear: { x: 18, y: -8 }, handFar: { x: -18, y: 12 },
        bladeAngle: -0.75, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.10, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },

  chiwei_hurt: {
    id: 'chiwei_hurt',
    label: '赤苇受创',
    duration: 0.30,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.36, crouch: 14, twist: -0.62,
        strideNear: -20, strideFar: 14, liftNear: 0, liftFar: 4,
        handNear: { x: -14, y: -10 }, handFar: { x: 18, y: -8 },
        bladeAngle: -1.85, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.10, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },

  // === 第二幕北线 · 负碑力士（一阶段巨碑镇砸/推撞；碎碑后二阶段狂暴徒手连击！） ===
  monolith_slam: {
    id: 'monolith_slam',
    telegraph: { kind: 'cone', radius: 146, halfAngle: 0.78, offsetFwd: 12 },
    label: '负碑力士 · 断碑压顶',
    duration: 1.02,
    lungeStart: 0.24, lungeEnd: 0.50, lungeSpeed: 240,
    activeStart: 0.42, activeEnd: 0.64,
    groundImpactAt: 0.50,
    glintAt: 0.28,
    dmg: 24, postureDmg: 34, reach: 132,
    unblockable: true, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -2.45, endAngle: 0.42,
      radius: 112, scaleX: 1.05, scaleY: 0.96,
      thickness: 40, offsetX: 16, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.18, crouch: 14, twist: -0.60,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: -32 }, handFar: { x: 10, y: -28 },
        bladeAngle: -2.10, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.36, ease: 'smooth',
        lean: -0.26, crouch: 18, twist: -0.78,
        strideNear: -26, strideFar: 26, liftNear: 0, liftFar: 4,
        handNear: { x: -18, y: -44 }, handFar: { x: 12, y: -38 },
        bladeAngle: -2.35, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.54, ease: 'snap',
        lean: 0.48, crouch: 26, twist: 0.72,
        strideNear: -30, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 24 }, handFar: { x: 18, y: 18 },
        bladeAngle: 0.48, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 20, y: -2 }, handFar: { x: 10, y: 12 },
        bladeAngle: -1.15, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  monolith_ram: {
    id: 'monolith_ram',
    telegraph: { kind: 'line', len: 220, width: 64, offsetFwd: 10 },
    label: '负碑力士 · 推碑撞岳',
    duration: 0.80,
    lungeStart: 0.22, lungeEnd: 0.56, lungeSpeed: 420,
    activeStart: 0.30, activeEnd: 0.58,
    parryStart: 0.22, parryEnd: 0.54,
    glintAt: 0.16,
    dmg: 16, postureDmg: 28, reach: 126,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -1.35, endAngle: 1.05,
      radius: 98, scaleX: 1.15, scaleY: 0.72,
      thickness: 34, offsetX: 22, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.12, crouch: 20, twist: -0.45,
        strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 4 }, handFar: { x: 22, y: 10 },
        bladeAngle: -1.42, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.44, ease: 'snap',
        lean: 0.42, crouch: 22, twist: 0.45,
        strideNear: -32, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 36, y: 4 }, handFar: { x: 24, y: 12 },
        bladeAngle: -1.25, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 20, y: -2 }, handFar: { x: 10, y: 12 },
        bladeAngle: -1.15, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  monolith_berserk_rush: {
    id: 'monolith_berserk_rush',
    label: '负碑力士 · 碎碑狂拳',
    duration: 0.56,
    lungeStart: 0.12, lungeEnd: 0.42, lungeSpeed: 560,
    activeStart: 0.22, activeEnd: 0.46,
    parryStart: 0.16, parryEnd: 0.44,
    glintAt: 0.12,
    chainTo: 'monolith_berserk_smash', chainAt: 0.70, chainChance: 0.72,
    dmg: 15, postureDmg: 22, reach: 112,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -1.85, endAngle: 0.95,
      radius: 92, scaleX: 1.12, scaleY: 0.80,
      thickness: 26, offsetX: 18, offsetY: -2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.22, crouch: 18, twist: -0.88,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: 4 }, handFar: { x: 22, y: 12 },
        bladeAngle: -2.4, twoHanded: false,
      },
      {
        t: 0.32, ease: 'snap',
        lean: 0.48, crouch: 16, twist: 0.94,
        strideNear: -30, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 2 }, handFar: { x: -20, y: 14 },
        bladeAngle: 0.12, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.14, crouch: 14, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -12, y: 16 },
        bladeAngle: 0.45, twoHanded: false,
      },
    ],
  },

  monolith_berserk_smash: {
    id: 'monolith_berserk_smash',
    label: '负碑力士 · 裂地重锤',
    duration: 0.66,
    lungeStart: 0.16, lungeEnd: 0.44, lungeSpeed: 440,
    activeStart: 0.28, activeEnd: 0.50,
    groundImpactAt: 0.36,
    glintAt: 0.14,
    dmg: 20, postureDmg: 30, reach: 120,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.25, endAngle: 0.55,
      radius: 102, scaleX: 1.08, scaleY: 0.92,
      thickness: 32, offsetX: 16, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 12, twist: -0.75,
        strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 2,
        handNear: { x: -12, y: -32 }, handFar: { x: 8, y: -28 },
        bladeAngle: -2.2, twoHanded: false,
      },
      {
        t: 0.38, ease: 'snap',
        lean: 0.46, crouch: 24, twist: 0.82,
        strideNear: -28, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 34, y: 24 }, handFar: { x: 24, y: 22 },
        bladeAngle: 0.65, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.14, crouch: 14, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -12, y: 16 },
        bladeAngle: 0.45, twoHanded: false,
      },
    ],
  },

  monolith_hurt: {
    id: 'monolith_hurt',
    label: '力士受创',
    duration: 0.34,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.32, crouch: 16, twist: -0.52,
        strideNear: -20, strideFar: 14, liftNear: 0, liftFar: 2,
        handNear: { x: -10, y: -8 }, handFar: { x: 12, y: -6 },
        bladeAngle: -1.65, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 20, y: -2 }, handFar: { x: 10, y: 12 },
        bladeAngle: -1.15, twoHanded: false,
      },
    ],
  },

  // === 第二幕北线 Boss · 断剑客沈孤鸿（顺风剑气斩 + 极速拔剑三连 + 见切反斩 + 二阶段墨锋延刃） ===
  shen_gale_draw: {
    id: 'shen_gale_draw',
    telegraph: { kind: 'ink_brush_line', len: 330, width: 50, offsetFwd: 12 },
    label: '沈孤鸿 · 霜风拔剑气',
    duration: 0.78,
    lungeStart: 0.24, lungeEnd: 0.48, lungeSpeed: 420,
    activeStart: 0.34, activeEnd: 0.56,
    parryStart: 0.26, parryEnd: 0.54,
    glintAt: 0.20,
    waveAt: 0.38,
    dmg: 18, postureDmg: 24, reach: 132,
    unblockable: false, accent: 'frost', heavy: true,
    arcSpec: {
      startAngle: -1.90, endAngle: 1.05,
      radius: 118, scaleX: 1.24, scaleY: 0.72,
      thickness: 30, offsetX: 20, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.22, crouch: 22, twist: -0.92,
        strideNear: -26, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: 16 }, handFar: { x: -6, y: 18 },
        bladeAngle: 2.85, twoHanded: false,
      },
      {
        t: 0.30, ease: 'smooth',
        lean: 0.30, crouch: 24, twist: -0.98,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: 18 }, handFar: { x: -8, y: 18 },
        bladeAngle: 2.98, twoHanded: false,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.44, crouch: 18, twist: 0.96,
        strideNear: -32, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 40, y: -4 }, handFar: { x: -20, y: 16 },
        bladeAngle: -0.18, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  shen_swift_1: {
    id: 'shen_swift_1',
    label: '沈孤鸿 · 断雪快斩',
    duration: 0.52,
    lungeStart: 0.10, lungeEnd: 0.34, lungeSpeed: 490,
    activeStart: 0.20, activeEnd: 0.42,
    parryStart: 0.14, parryEnd: 0.40,
    glintAt: 0.12,
    chainTo: 'shen_swift_2', chainAt: 0.68, chainChance: 0.78,
    dmg: 14, postureDmg: 18, reach: 122,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -2.10, endAngle: 0.78,
      radius: 108, scaleX: 1.14, scaleY: 0.84,
      thickness: 24, offsetX: 16, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.08, crouch: 14, twist: -0.82,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: -20 }, handFar: { x: 20, y: 8 },
        bladeAngle: -2.35, twoHanded: false,
      },
      {
        t: 0.30, ease: 'snap',
        lean: 0.38, crouch: 16, twist: 0.88,
        strideNear: -26, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 34, y: 14 }, handFar: { x: -18, y: 16 },
        bladeAngle: 0.58, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  shen_swift_2: {
    id: 'shen_swift_2',
    label: '沈孤鸿 · 霜刃回撩',
    duration: 0.50,
    lungeStart: 0.10, lungeEnd: 0.34, lungeSpeed: 460,
    activeStart: 0.20, activeEnd: 0.42,
    parryStart: 0.14, parryEnd: 0.40,
    glintAt: 0.10,
    chainTo: 'shen_delayed_thrust', chainAt: 0.70, chainChance: 0.85,
    dmg: 14, postureDmg: 20, reach: 124,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: {
      startAngle: 1.35, endAngle: -1.78,
      radius: 108, scaleX: 1.14, scaleY: 0.88,
      thickness: 26, offsetX: 16, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.24, crouch: 18, twist: 0.82,
        strideNear: -24, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: 20 }, handFar: { x: -16, y: 14 },
        bladeAngle: 1.15, twoHanded: false,
      },
      {
        t: 0.30, ease: 'snap',
        lean: -0.04, crouch: 10, twist: -0.88,
        strideNear: -18, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 30, y: -24 }, handFar: { x: -14, y: 12 },
        bladeAngle: -1.62, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  shen_riposte_flash: {
    id: 'shen_riposte_flash',
    label: '沈孤鸿 · 见切断风斩',
    duration: 0.58,
    lungeStart: 0.12, lungeEnd: 0.38, lungeSpeed: 640,
    activeStart: 0.22, activeEnd: 0.44,
    parryStart: 0.14, parryEnd: 0.42,
    glintAt: 0.08,
    waveAt: 0.28,
    dmg: 20, postureDmg: 28, reach: 136,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.20, endAngle: 0.92,
      radius: 122, scaleX: 1.24, scaleY: 0.80,
      thickness: 32, offsetX: 18, offsetY: -2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.18, crouch: 22, twist: -0.94,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: 12 }, handFar: { x: 16, y: 14 },
        bladeAngle: 2.72, twoHanded: false,
      },
      {
        t: 0.30, ease: 'snap',
        lean: 0.50, crouch: 16, twist: 0.96,
        strideNear: -32, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 40, y: 4 }, handFar: { x: -22, y: 14 },
        bladeAngle: 0.15, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  shen_sky_cleave: {
    id: 'shen_sky_cleave',
    telegraph: { kind: 'ink_splash_fan', radius: 174, halfAngle: 0.72, offsetFwd: 14 },
    label: '沈孤鸿 · 断崖墨锋裂',
    duration: 0.86,
    lungeStart: 0.24, lungeEnd: 0.54, lungeSpeed: 540,
    activeStart: 0.36, activeEnd: 0.60,
    groundImpactAt: 0.44,
    glintAt: 0.18,
    waveAt: 0.44,
    dmg: 24, postureDmg: 34, reach: 142,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.55, endAngle: 0.48,
      radius: 128, scaleX: 1.14, scaleY: 0.96,
      thickness: 36, offsetX: 18, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.16, crouch: 16, twist: -0.82,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 2,
        handNear: { x: -12, y: -34 }, handFar: { x: 8, y: -26 },
        bladeAngle: -2.35, twoHanded: true, gripSpread: 14,
      },
      {
        t: 0.30, ease: 'smooth',
        lean: -0.22, crouch: 20, twist: -0.92,
        strideNear: -24, strideFar: 24, liftNear: 2, liftFar: 4,
        handNear: { x: -16, y: -42 }, handFar: { x: 10, y: -34 },
        bladeAngle: -2.52, twoHanded: true, gripSpread: 14,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.50, crouch: 22, twist: 0.92,
        strideNear: -32, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 40, y: 20 }, handFar: { x: 22, y: 16 },
        bladeAngle: 0.56, twoHanded: true, gripSpread: 14,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },


  // 新招 1：沈孤鸿「听风横剑 · 见切架势」（0.95s 宗师防反架势：正面轻斩必被见切弹开并反斩！须重劈/拔刀斩/绕背破势！）
  shen_counter_stance: {
    id: 'shen_counter_stance',
    label: '沈孤鸿 · 听风横剑',
    duration: 0.96,
    isTaunt: true,
    isCounterStance: true,
    glintAt: 0.14,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.06, crouch: 18, twist: -0.45,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: -4 }, handFar: { x: -12, y: 12 },
        bladeAngle: -0.35, twoHanded: false,
      },
      {
        t: 0.82, ease: 'smooth',
        lean: -0.08, crouch: 20, twist: -0.52,
        strideNear: -26, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 20, y: -6 }, handFar: { x: -14, y: 14 },
        bladeAngle: -0.28, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  // 新招 2：沈孤鸿「霜风三叠 · 变拍穿云刺」（前两剑快斩后刻意滞拍 0.58s 骗早按弹反 -> 第二道金闪爆发 280px 穿云直刺！）
  shen_delayed_thrust: {
    id: 'shen_delayed_thrust',
    label: '沈孤鸿 · 变拍穿云刺',
    duration: 1.04,
    hyperArmor: true,
    telegraph: { kind: 'ink_brush_line', len: 295, width: 46, offsetFwd: 10 },
    lungeStart: 0.56, lungeEnd: 0.74, lungeSpeed: 960,
    activeStart: 0.58, activeEnd: 0.76,
    parryStart: 0.52, parryEnd: 0.74,
    glintAt: 0.22,
    secondGlintAt: 0.52,
    dmg: 22, postureDmg: 30, reach: 158,
    unblockable: false, accent: 'frost', heavy: true,
    arcSpec: {
      startAngle: -0.45, endAngle: 0.55,
      radius: 138, scaleX: 1.42, scaleY: 0.44,
      thickness: 30, offsetX: 26, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 22, twist: -0.86,
        strideNear: -28, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -22, y: 10 }, handFar: { x: 12, y: 16 },
        bladeAngle: 0.02, twoHanded: false,
      },
      {
        t: 0.52, ease: 'smooth',
        lean: -0.20, crouch: 26, twist: -0.96,
        strideNear: -30, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: -26, y: 12 }, handFar: { x: 16, y: 14 },
        bladeAngle: 0.0, twoHanded: false,
      },
      {
        t: 0.68, ease: 'snap',
        lean: 0.56, crouch: 18, twist: 0.92,
        strideNear: -36, strideFar: 44, liftNear: 4, liftFar: 0,
        handNear: { x: 46, y: 2 }, handFar: { x: -22, y: 16 },
        bladeAngle: 0.04, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  // 新招 3a：沈孤鸿「孤鸿影闪 · 踏雪瞬步」（化墨瞬移至主角侧翼 215px，无缝接「横江一闪」！）
  shen_blink_sheath: {
    id: 'shen_blink_sheath',
    label: '沈孤鸿 · 孤鸿影闪',
    duration: 0.44,
    isEvade: true,
    hyperArmor: true,
    blinkFlankAt: 0.22,
    lungeStart: 0.0, lungeEnd: 0.0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    chainTo: 'shen_blink_cut', chainAt: 0.88, chainChance: 1.0,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: 0.36, crouch: 24, twist: -0.75,
        strideNear: -28, strideFar: 30, liftNear: 4, liftFar: 0,
        handNear: { x: -18, y: 20 }, handFar: { x: 10, y: 20 },
        bladeAngle: 2.86, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.30, crouch: 24, twist: -0.82,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: -22, y: 22 }, handFar: { x: 6, y: 22 },
        bladeAngle: 2.94, twoHanded: false,
      },
    ],
  },

  // 新招 3b：沈孤鸿「横江一闪」（360px 狂草飞白居合预警 -> 高速穿身横贯 + 落地延时落剑裂痕！）
  shen_blink_cut: {
    id: 'shen_blink_cut',
    label: '沈孤鸿 · 横江一闪',
    duration: 1.08,
    hyperArmor: true,
    telegraph: { kind: 'ink_brush_line', len: 360, width: 52, offsetFwd: 10 },
    sheathSoundAt: 0.12,
    glintAt: 0.38,
    iaidoFlashAt: 0.50,
    lungeStart: 0.48, lungeEnd: 0.64, lungeSpeed: 1360,
    activeStart: 0.50, activeEnd: 0.66,
    parryStart: 0.44, parryEnd: 0.64,
    hazardSpec: { at: 0.62, style: 'frost_sword', mode: 'hero_spot', radius: 74, slashLen: 210, delay: 0.55, dmg: 16, postureDmg: 22 },
    dmg: 24, postureDmg: 32, reach: 168,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -0.35, endAngle: 2.95,
      radius: 148, scaleX: 1.38, scaleY: 0.42,
      thickness: 40, offsetX: -8, offsetY: 4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.32, crouch: 24, twist: -0.82,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: -22, y: 22 }, handFar: { x: 6, y: 22 },
        bladeAngle: 2.94, twoHanded: false,
      },
      {
        t: 0.46, ease: 'smooth',
        lean: 0.44, crouch: 28, twist: -0.94,
        strideNear: -32, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: 24 }, handFar: { x: 4, y: 24 },
        bladeAngle: 3.02, twoHanded: false,
      },
      {
        t: 0.60, ease: 'snap',
        lean: 0.58, crouch: 22, twist: 0.96,
        strideNear: -38, strideFar: 44, liftNear: 4, liftFar: 0,
        handNear: { x: 42, y: 8 }, handFar: { x: -22, y: 16 },
        bladeAngle: -0.06, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  // 新招 4：沈孤鸿「万剑归冢 · 悬空剑幕」（跃退挥剑引动 4 道交错垂直寒剑幕封走位，零圆形！）
  shen_sword_rain: {
    id: 'shen_sword_rain',
    label: '沈孤鸿 · 万剑归冢',
    duration: 0.88,
    isEvade: true,
    hyperArmor: true,
    lungeStart: 0.06, lungeEnd: 0.46, lungeSpeed: -520,
    activeStart: 1, activeEnd: 1,
    glintAt: 0.28,
    hazardSpec: { at: 0.34, style: 'frost_sword', mode: 'sword_curtain', count: 4, slashLen: 205, radius: 74, delay: 0.78, dmg: 17, postureDmg: 24 },
    chainTo: 'shen_gale_draw', chainAt: 0.86, chainChance: 0.80,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.26, crouch: 22, twist: -0.55,
        strideNear: -24, strideFar: 26, liftNear: 8, liftFar: 12,
        handNear: { x: -10, y: -32 }, handFar: { x: 18, y: 10 },
        bladeAngle: -1.78, twoHanded: false,
      },
      {
        t: 0.48, ease: 'smooth',
        lean: -0.14, crouch: 16, twist: 0.35,
        strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: -28 }, handFar: { x: -14, y: 16 },
        bladeAngle: -1.15, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  // 新招 5a/5b：二境专属「断剑白雪 · 墨锋绝崖连斩」（墨锋延刃大范围双连横扫 -> 接不可格挡「断崖墨锋裂」！）
  shen_domain_flurry_1: {
    id: 'shen_domain_flurry_1',
    label: '断剑白雪 · 墨锋壹断',
    duration: 0.54,
    hyperArmor: true,
    telegraph: { kind: 'ink_splash_fan', radius: 178, halfAngle: 0.76, offsetFwd: 12 },
    lungeStart: 0.14, lungeEnd: 0.38, lungeSpeed: 580,
    activeStart: 0.22, activeEnd: 0.44,
    parryStart: 0.16, parryEnd: 0.42,
    glintAt: 0.12,
    chainTo: 'shen_domain_flurry_2', chainAt: 0.72, chainChance: 1.0,
    dmg: 17, postureDmg: 24, reach: 156,
    unblockable: false, accent: 'frost', heavy: true,
    arcSpec: {
      startAngle: -2.25, endAngle: 0.92,
      radius: 146, scaleX: 1.24, scaleY: 0.76,
      thickness: 34, offsetX: 18, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.16, crouch: 20, twist: -0.90,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: -16 }, handFar: { x: 16, y: 12 },
        bladeAngle: -2.42, twoHanded: false,
      },
      {
        t: 0.34, ease: 'snap',
        lean: 0.48, crouch: 18, twist: 0.96,
        strideNear: -32, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 42, y: 12 }, handFar: { x: -20, y: 16 },
        bladeAngle: 0.45, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.18, crouch: 14, twist: 0.40,
        strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: 16 }, handFar: { x: -14, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  shen_domain_flurry_2: {
    id: 'shen_domain_flurry_2',
    label: '断剑白雪 · 墨锋回雪',
    duration: 0.56,
    hyperArmor: true,
    lungeStart: 0.14, lungeEnd: 0.38, lungeSpeed: 540,
    activeStart: 0.22, activeEnd: 0.44,
    parryStart: 0.16, parryEnd: 0.42,
    glintAt: 0.12,
    waveAt: 0.34,
    chainTo: 'shen_sky_cleave', chainAt: 0.76, chainChance: 1.0,
    dmg: 18, postureDmg: 24, reach: 158,
    unblockable: false, accent: 'frost', heavy: true,
    arcSpec: {
      startAngle: 1.45, endAngle: -1.95,
      radius: 148, scaleX: 1.24, scaleY: 0.82,
      thickness: 36, offsetX: 18, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.24, crouch: 20, twist: 0.86,
        strideNear: -26, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: 20 }, handFar: { x: -18, y: 14 },
        bladeAngle: 1.18, twoHanded: false,
      },
      {
        t: 0.34, ease: 'snap',
        lean: -0.06, crouch: 12, twist: -0.94,
        strideNear: -22, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 34, y: -26 }, handFar: { x: -16, y: 14 },
        bladeAngle: -1.68, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  shen_hurt: {
    id: 'shen_hurt',
    label: '沈孤鸿受创',
    duration: 0.30,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.34, crouch: 12, twist: -0.58,
        strideNear: -20, strideFar: 14, liftNear: 0, liftFar: 2,
        handNear: { x: -12, y: -8 }, handFar: { x: 16, y: -6 },
        bladeAngle: -1.75, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  // === 第二幕东线 · 玄铁盾卫（举盾顶撞 + 盾隙短刺 + 受创） ===
  shield_bash: {
    id: 'shield_bash',
    telegraph: { kind: 'line', len: 215, width: 58, offsetFwd: 10 },
    label: '玄铁盾卫 · 铁盾顶撞',
    duration: 0.84,
    lungeStart: 0.22, lungeEnd: 0.56, lungeSpeed: 390,
    activeStart: 0.32, activeEnd: 0.58,
    glintAt: 0.16,
    dmg: 16, postureDmg: 30, reach: 120,
    unblockable: true, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -1.15, endAngle: 1.05,
      radius: 92, scaleX: 1.15, scaleY: 0.72,
      thickness: 32, offsetX: 22, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.10, crouch: 18, twist: -0.35,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: 12 }, handFar: { x: 24, y: 4 },
        bladeAngle: 0.85, twoHanded: false,
      },
      {
        t: 0.44, ease: 'snap',
        lean: 0.44, crouch: 20, twist: 0.35,
        strideNear: -30, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 14 }, handFar: { x: 38, y: 2 },
        bladeAngle: 0.15, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 10, y: 18 }, handFar: { x: 26, y: 6 },
        bladeAngle: 0.45, twoHanded: false,
      },
    ],
  },

  shield_thrust: {
    id: 'shield_thrust',
    label: '玄铁盾卫 · 盾隙短刺',
    duration: 0.62,
    lungeStart: 0.16, lungeEnd: 0.40, lungeSpeed: 290,
    activeStart: 0.26, activeEnd: 0.48,
    parryStart: 0.18, parryEnd: 0.46,
    glintAt: 0.14,
    dmg: 14, postureDmg: 18, reach: 118,
    unblockable: false, accent: 'cinnabar', heavy: false,
    arcSpec: {
      startAngle: -1.45, endAngle: 0.72,
      radius: 96, scaleX: 1.18, scaleY: 0.72,
      thickness: 22, offsetX: 18, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.08, crouch: 14, twist: -0.62,
        strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: 8 }, handFar: { x: 26, y: 6 },
        bladeAngle: -0.15, twoHanded: false,
      },
      {
        t: 0.36, ease: 'snap',
        lean: 0.34, crouch: 16, twist: 0.78,
        strideNear: -26, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 4 }, handFar: { x: 18, y: 10 },
        bladeAngle: 0.05, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 10, y: 18 }, handFar: { x: 26, y: 6 },
        bladeAngle: 0.45, twoHanded: false,
      },
    ],
  },

  shield_hurt: {
    id: 'shield_hurt',
    label: '盾卫受创',
    duration: 0.34,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.32, crouch: 14, twist: -0.52,
        strideNear: -20, strideFar: 14, liftNear: 0, liftFar: 2,
        handNear: { x: -12, y: -4 }, handFar: { x: 16, y: -8 },
        bladeAngle: -1.45, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 10, y: 18 }, handFar: { x: 26, y: 6 },
        bladeAngle: 0.45, twoHanded: false,
      },
    ],
  },

  // === 第二幕东线 · 火雷掷手（抛掷黑火雷 + 后跃甩雷） ===
  bomber_lob: {
    id: 'bomber_lob',
    label: '火雷掷手 · 抛掷黑火雷',
    duration: 0.82,
    isRanged: true,
    lungeStart: 0.20, lungeEnd: 0.38, lungeSpeed: 75,
    activeStart: 1, activeEnd: 1,
    glintAt: 0.24,
    bombAt: 0.44,
    bombCount: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 14, twist: -0.78,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: -22 }, handFar: { x: 18, y: 10 },
        bladeAngle: -2.20, twoHanded: false,
      },
      {
        t: 0.40, ease: 'smooth',
        lean: -0.18, crouch: 16, twist: -0.92,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 2,
        handNear: { x: -24, y: -30 }, handFar: { x: 22, y: 6 },
        bladeAngle: -2.45, twoHanded: false,
      },
      {
        t: 0.56, ease: 'snap',
        lean: 0.36, crouch: 16, twist: 0.85,
        strideNear: -24, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 36, y: -14 }, handFar: { x: -16, y: 14 },
        bladeAngle: -0.42, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.55, twoHanded: false,
      },
    ],
  },

  bomber_retreat: {
    id: 'bomber_retreat',
    label: '火雷掷手 · 退步留雷',
    duration: 0.48,
    isEvade: true,
    lungeStart: 0.08, lungeEnd: 0.68, lungeSpeed: -480,
    activeStart: 1, activeEnd: 1,
    bombAt: 0.24,
    bombCount: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.28, crouch: 20, twist: -0.40,
        strideNear: -24, strideFar: 24, liftNear: 6, liftFar: 10,
        handNear: { x: 22, y: 4 }, handFar: { x: -16, y: 12 },
        bladeAngle: 0.35, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.55, twoHanded: false,
      },
    ],
  },

  bomber_hurt: {
    id: 'bomber_hurt',
    label: '火雷手受创',
    duration: 0.32,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.34, crouch: 12, twist: -0.56,
        strideNear: -18, strideFar: 12, liftNear: 0, liftFar: 3,
        handNear: { x: -12, y: -10 }, handFar: { x: 16, y: -8 },
        bladeAngle: -1.75, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.55, twoHanded: false,
      },
    ],
  },

  // === 第二幕东线 Boss · 镇关铁壁 严拓（一阶段铁盾冲撞/齐射火雷；二阶段弃盾燃火裂地/焦土旋斩） ===
  yantuo_shield_charge: {
    id: 'yantuo_shield_charge',
    telegraph: { kind: 'ink_brush_line', len: 285, width: 62, offsetFwd: 12 },
    hyperArmor: true,
    label: '严拓 · 镇关铁壁撞',
    duration: 0.90,
    lungeStart: 0.24, lungeEnd: 0.60, lungeSpeed: 480,
    activeStart: 0.32, activeEnd: 0.62,
    glintAt: 0.16,
    dmg: 22, postureDmg: 36, reach: 136,
    unblockable: true, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -1.30, endAngle: 1.20,
      radius: 108, scaleX: 1.18, scaleY: 0.78,
      thickness: 38, offsetX: 24, offsetY: 2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.12, crouch: 22, twist: -0.45,
        strideNear: -26, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -14, y: 10 }, handFar: { x: 26, y: 2 },
        bladeAngle: 0.85, twoHanded: false,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.48, crouch: 24, twist: 0.45,
        strideNear: -34, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 12 }, handFar: { x: 42, y: 0 },
        bladeAngle: 0.12, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: 26, y: 4 },
        bladeAngle: 0.48, twoHanded: false,
      },
    ],
  },

  yantuo_bomb_barrage: {
    id: 'yantuo_bomb_barrage',
    label: '严拓 · 焦土连雷阵',
    duration: 0.96,
    isRanged: true,
    lungeStart: 0.16, lungeEnd: 0.34, lungeSpeed: -90,
    activeStart: 1, activeEnd: 1,
    glintAt: 0.22,
    bombAt: 0.46,
    bombCount: 2,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 14, twist: -0.80,
        strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: -26 }, handFar: { x: 24, y: 4 },
        bladeAngle: -2.25, twoHanded: false,
      },
      {
        t: 0.48, ease: 'snap',
        lean: 0.34, crouch: 18, twist: 0.82,
        strideNear: -26, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: -12 }, handFar: { x: 20, y: 8 },
        bladeAngle: -0.35, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: 26, y: 4 },
        bladeAngle: 0.48, twoHanded: false,
      },
    ],
  },

  yantuo_heavy_chop: {
    id: 'yantuo_heavy_chop',
    label: '严拓 · 沉铁劈斩',
    duration: 0.78,
    lungeStart: 0.18, lungeEnd: 0.46, lungeSpeed: 380,
    activeStart: 0.30, activeEnd: 0.54,
    parryStart: 0.22, parryEnd: 0.50,
    glintAt: 0.18,
    dmg: 18, postureDmg: 26, reach: 134,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -2.25, endAngle: 0.65,
      radius: 118, scaleX: 1.12, scaleY: 0.92,
      thickness: 34, offsetX: 18, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 14, twist: -0.82,
        strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: -18, y: -30 }, handFar: { x: 24, y: 6 },
        bladeAngle: -2.38, twoHanded: false,
      },
      {
        t: 0.42, ease: 'snap',
        lean: 0.44, crouch: 20, twist: 0.86,
        strideNear: -28, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 18 }, handFar: { x: 16, y: 12 },
        bladeAngle: 0.62, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: 26, y: 4 },
        bladeAngle: 0.48, twoHanded: false,
      },
    ],
  },

  yantuo_flame_cleave: {
    id: 'yantuo_flame_cleave',
    telegraph: { kind: 'ink_splash_fan', radius: 176, halfAngle: 0.78, offsetFwd: 16 },
    label: '严拓 · 焚营裂地劈',
    duration: 0.90,
    lungeStart: 0.22, lungeEnd: 0.52, lungeSpeed: 460,
    activeStart: 0.36, activeEnd: 0.62,
    groundImpactAt: 0.46,
    ignitesFire: true,
    glintAt: 0.20,
    dmg: 24, postureDmg: 36, reach: 146,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.55, endAngle: 0.52,
      radius: 132, scaleX: 1.14, scaleY: 0.96,
      thickness: 40, offsetX: 18, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.20, crouch: 14, twist: -0.82,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 2,
        handNear: { x: -16, y: -38 }, handFar: { x: 8, y: -30 },
        bladeAngle: -2.42, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.48, ease: 'snap',
        lean: 0.52, crouch: 24, twist: 0.90,
        strideNear: -32, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 40, y: 22 }, handFar: { x: 20, y: 18 },
        bladeAngle: 0.58, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.52, twoHanded: false,
      },
    ],
  },

  yantuo_inferno_whirl: {
    id: 'yantuo_inferno_whirl',
    telegraph: { kind: 'ink_splash_fan', radius: 162, halfAngle: 1.38, offsetFwd: 6 },
    label: '严拓 · 赤火狂旋斩',
    duration: 0.72,
    lungeStart: 0.14, lungeEnd: 0.48, lungeSpeed: 540,
    activeStart: 0.24, activeEnd: 0.54,
    parryStart: 0.16, parryEnd: 0.50,
    glintAt: 0.12,
    chainTo: 'yantuo_flame_cleave', chainAt: 0.72, chainChance: 0.58,
    dmg: 20, postureDmg: 28, reach: 142,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.45, endAngle: 1.80,
      radius: 128, scaleX: 1.18, scaleY: 0.80,
      thickness: 36, offsetX: 16, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.16, crouch: 20, twist: -0.96,
        strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: 8 }, handFar: { x: 18, y: 12 },
        bladeAngle: 2.65, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.40, ease: 'snap',
        lean: 0.46, crouch: 18, twist: 1.0,
        strideNear: -32, strideFar: 40, liftNear: 2, liftFar: 0,
        handNear: { x: 40, y: 8 }, handFar: { x: -20, y: 14 },
        bladeAngle: 0.22, twoHanded: true, gripSpread: 16,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.52, twoHanded: false,
      },
    ],
  },


  // 新招 1：严拓一阶段专属「铁壁固守 · 雷阵齐发」（玄铁巨盾顿地架防 1.18s，号令齐抛两枚黑火雷；反抽火雷轰盾或绕背重劈可当场震崩！）
  yantuo_bastion_brace: {
    id: 'yantuo_bastion_brace',
    label: '严拓 · 铁壁固守',
    duration: 1.18,
    isTaunt: true,
    isBastionBrace: true,
    hyperArmor: true,
    glintAt: 0.14,
    bombAt: 0.40,
    bombCount: 2,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.08, crouch: 22, twist: -0.22,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: 12 }, handFar: { x: 30, y: 4 },
        bladeAngle: 1.75, twoHanded: false,
      },
      {
        t: 0.42, ease: 'snap',
        lean: 0.14, crouch: 26, twist: 0.12,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: 24, y: -18 }, handFar: { x: 34, y: 6 },
        bladeAngle: -0.85, twoHanded: false,
      },
      {
        t: 0.85, ease: 'smooth',
        lean: 0.10, crouch: 24, twist: -0.15,
        strideNear: -26, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: -12, y: 16 }, handFar: { x: 32, y: 4 },
        bladeAngle: 1.55, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: 26, y: 4 },
        bladeAngle: 0.48, twoHanded: false,
      },
    ],
  },

  // 新招 2：严拓二阶段专属「焚沟裂岳斩」（双手高举重刀砸地，向前滚出三道连环焦土熔岩地缝并直接引燃沿途黑火油沟！）
  yantuo_trench_slam: {
    id: 'yantuo_trench_slam',
    label: '严拓 · 焚沟裂岳斩',
    duration: 1.06,
    hyperArmor: true,
    telegraph: { kind: 'ink_brush_line', len: 315, width: 58, offsetFwd: 14 },
    lungeStart: 0.24, lungeEnd: 0.48, lungeSpeed: 360,
    activeStart: 0.40, activeEnd: 0.62,
    groundImpactAt: 0.48,
    ignitesFire: true,
    glintAt: 0.20,
    hazardSpec: { at: 0.48, style: 'ember', mode: 'ember_line', count: 3, stepDist: 105, radius: 74, delay: 0.72, dmg: 20, postureDmg: 28 },
    dmg: 24, postureDmg: 36, reach: 152,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.60, endAngle: 0.56,
      radius: 136, scaleX: 1.18, scaleY: 0.94,
      thickness: 42, offsetX: 18, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.22, crouch: 12, twist: -0.82,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 4,
        handNear: { x: -16, y: -42 }, handFar: { x: 8, y: -34 },
        bladeAngle: -2.48, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.48, ease: 'snap',
        lean: 0.54, crouch: 28, twist: 0.92,
        strideNear: -34, strideFar: 44, liftNear: 0, liftFar: 0,
        handNear: { x: 42, y: 24 }, handFar: { x: 22, y: 20 },
        bladeAngle: 0.62, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.52, twoHanded: false,
      },
    ],
  },

  yantuo_hurt: {
    id: 'yantuo_hurt',
    label: '严拓受创',
    duration: 0.34,
    isHurt: true,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.32, crouch: 16, twist: -0.52,
        strideNear: -22, strideFar: 16, liftNear: 0, liftFar: 2,
        handNear: { x: -14, y: -8 }, handFar: { x: 18, y: -6 },
        bladeAngle: -1.65, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: 26, y: 4 },
        bladeAngle: 0.48, twoHanded: false,
      },
    ],
  },

  // === Step 14 深度博弈新招式：二阶段霸体转场 + 快慢刀假动作 + 折返连斩 + 延时空间陷阱 ===

  // 1. 通用 Boss 二阶段霸体转场震波（震退贴脸玩家 + 触发场地异变，绝不瞬秒！）
  boss_phase_roar: {
    id: 'boss_phase_roar',
    label: '二阶段 · 破势震场',
    duration: 0.92,
    hyperArmor: true,
    isTaunt: true,
    roarAt: 0.48,
    telegraph: { kind: 'ring', radius: 190 },
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    unblockable: false, accent: 'cinnabar', heavy: true,
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.24, crouch: 26, twist: -0.40,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.95, twoHanded: false,
      },
      {
        t: 0.46, ease: 'snap',
        lean: -0.22, crouch: 8, twist: 0.55,
        strideNear: -28, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: 28, y: -24 }, handFar: { x: -24, y: -18 },
        bladeAngle: -1.42, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 14 }, handFar: { x: -10, y: 16 },
        bladeAngle: -0.55, twoHanded: false,
      },
    ],
  },

  // 2. 裴骁 · 慢蓄拖刀假动作重劈（超长慢蓄骗早按弹反 -> 第二道金闪瞬间骤劈！）
  modao_delay_feint: {
    id: 'modao_delay_feint',
    label: '裴骁 · 拖刀慢蓄劈',
    duration: 1.32,
    hyperArmor: true,
    gatherEnd: 0.58,
    telegraph: { kind: 'cone', radius: 166, halfAngle: 0.65, offsetFwd: 14 },
    lungeStart: 0.54, lungeEnd: 0.72, lungeSpeed: 540,
    activeStart: 0.62, activeEnd: 0.76,
    parryStart: 0.54, parryEnd: 0.74,
    glintAt: 0.22,
    secondGlintAt: 0.54,
    groundImpactAt: 0.70,
    dmg: 28, postureDmg: 42, reach: 164,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: {
      startAngle: -2.42, endAngle: 0.58,
      radius: 142, scaleX: 1.12, scaleY: 1.04,
      thickness: 46, offsetX: 18, offsetY: -8,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.14, crouch: 16, twist: -0.78,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -16, y: -32 }, handFar: { x: -24, y: -24 },
        bladeAngle: -2.35, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.56, ease: 'smooth',
        lean: -0.26, crouch: 22, twist: -0.96,
        strideNear: -26, strideFar: 28, liftNear: 2, liftFar: 0,
        handNear: { x: -22, y: -40 }, handFar: { x: -30, y: -32 },
        bladeAngle: -2.58, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.70, ease: 'snap',
        lean: 0.52, crouch: 26, twist: 0.92,
        strideNear: -34, strideFar: 44, liftNear: 0, liftFar: 0,
        handNear: { x: 42, y: 24 }, handFar: { x: 26, y: 22 },
        bladeAngle: 0.56, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 8, twist: 0.08,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },


  // 4. 裴骁招牌杀招 · 「赤沙拔刀斩」（收刀入势寒星清鸣 -> 295px 朱砂预判长线 -> 穿身横贯 + 0.45s 断浪赤沙二段余震！）
  modao_iaido_flash: {
    id: 'modao_iaido_flash',
    label: '裴骁 · 赤沙拔刀斩',
    duration: 1.18,
    hyperArmor: true,
    isPeiIaido: true,
    telegraph: { kind: 'line', len: 295, width: 54, offsetFwd: 12 },
    sheathSoundAt: 0.16,
    glintAt: 0.36,
    iaidoFlashAt: 0.48,
    lungeStart: 0.46, lungeEnd: 0.64, lungeSpeed: 1280,
    activeStart: 0.48, activeEnd: 0.66,
    parryStart: 0.44, parryEnd: 0.62,
    dmg: 26, postureDmg: 34, reach: 168,
    unblockable: false, accent: 'cinnabar', heavy: true,
    hazardSpec: { at: 0.60, mode: 'line', count: 3, spacing: 86, radius: 54, delay: 0.46, dmg: 16, postureDmg: 22, style: 'ember' },
    arcSpec: {
      startAngle: -0.35, endAngle: 2.95,
      radius: 146, scaleX: 1.32, scaleY: 0.44,
      thickness: 44, offsetX: -10, offsetY: 6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.26, crouch: 18, twist: -0.58,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 22 }, handFar: { x: 6, y: 24 },
        bladeAngle: -0.18, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.44, ease: 'smooth',
        lean: 0.42, crouch: 26, twist: -0.78,
        strideNear: -30, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 26 }, handFar: { x: 2, y: 28 },
        bladeAngle: -0.10, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.56, ease: 'snap',
        lean: 0.58, crouch: 24, twist: 0.92,
        strideNear: -38, strideFar: 42, liftNear: 4, liftFar: 0,
        handNear: { x: 36, y: 12 }, handFar: { x: -20, y: 16 },
        bladeAngle: 0.06, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.72, ease: 'outCubic',
        lean: 0.44, crouch: 20, twist: 0.96,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: -26, y: 16 }, handFar: { x: 18, y: 24 },
        bladeAngle: 2.96, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.10, crouch: 8, twist: 0.08,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 20 }, handFar: { x: 0, y: 22 },
        bladeAngle: -0.56, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 5a. 裴骁二境招牌 · 「血沙双闪拔刀 · 壹」（疾速穿身第一闪，精准弹反可直接打断二段！）
  modao_iaido_chain_1: {
    id: 'modao_iaido_chain_1',
    label: '血沙双闪 · 穿身壹闪',
    duration: 0.84,
    hyperArmor: true,
    isPeiIaido: true,
    telegraph: { kind: 'line', len: 285, width: 52, offsetFwd: 12 },
    sheathSoundAt: 0.12,
    glintAt: 0.30,
    iaidoFlashAt: 0.42,
    lungeStart: 0.40, lungeEnd: 0.58, lungeSpeed: 1340,
    activeStart: 0.42, activeEnd: 0.60,
    parryStart: 0.38, parryEnd: 0.58,
    chainTo: 'modao_iaido_chain_2', chainAt: 0.72, chainChance: 1.0,
    dmg: 22, postureDmg: 28, reach: 164,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -0.35, endAngle: 2.95,
      radius: 144, scaleX: 1.32, scaleY: 0.44,
      thickness: 40, offsetX: -10, offsetY: 6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.30, crouch: 20, twist: -0.64,
        strideNear: -26, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 24 }, handFar: { x: 4, y: 26 },
        bladeAngle: -0.14, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.38, ease: 'smooth',
        lean: 0.44, crouch: 26, twist: -0.82,
        strideNear: -30, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 26 }, handFar: { x: 2, y: 28 },
        bladeAngle: -0.08, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.54, ease: 'snap',
        lean: 0.58, crouch: 24, twist: 0.94,
        strideNear: -38, strideFar: 42, liftNear: 4, liftFar: 0,
        handNear: { x: 36, y: 12 }, handFar: { x: -20, y: 16 },
        bladeAngle: 0.08, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'outCubic',
        lean: 0.36, crouch: 20, twist: 0.85,
        strideNear: -32, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: 18 }, handFar: { x: 16, y: 24 },
        bladeAngle: 2.95, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 5b. 裴骁二境招牌 · 「血沙双闪拔刀 · 贰」（回身不可格挡赤焰折返二闪 + 断浪赤沙刀气！）
  modao_iaido_chain_2: {
    id: 'modao_iaido_chain_2',
    label: '血沙双闪 · 断浪回闪',
    duration: 1.06,
    hyperArmor: true,
    isPeiIaido: true,
    telegraph: { kind: 'line', len: 310, width: 58, offsetFwd: 14 },
    sheathSoundAt: 0.14,
    glintAt: 0.36,
    iaidoFlashAt: 0.48,
    waveAt: 0.50,
    lungeStart: 0.46, lungeEnd: 0.64, lungeSpeed: 1380,
    activeStart: 0.48, activeEnd: 0.66,
    parryStart: 0.44, parryEnd: 0.62,
    dmg: 28, postureDmg: 38, reach: 172,
    unblockable: true, accent: 'cinnabar', heavy: true,
    hazardSpec: { at: 0.60, mode: 'line', count: 3, spacing: 92, radius: 58, delay: 0.42, dmg: 18, postureDmg: 24, style: 'ember' },
    arcSpec: {
      startAngle: 2.95, endAngle: -0.35,
      radius: 152, scaleX: 1.36, scaleY: 0.46,
      thickness: 46, offsetX: -8, offsetY: 6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.34, crouch: 22, twist: 0.72,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: 22 }, handFar: { x: -6, y: 24 },
        bladeAngle: 3.04, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.44, ease: 'smooth',
        lean: 0.46, crouch: 28, twist: 0.86,
        strideNear: -32, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: -22, y: 26 }, handFar: { x: -8, y: 28 },
        bladeAngle: 3.08, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.58, ease: 'snap',
        lean: 0.58, crouch: 22, twist: -0.92,
        strideNear: -38, strideFar: 42, liftNear: 4, liftFar: 0,
        handNear: { x: 38, y: 12 }, handFar: { x: -18, y: 16 },
        bladeAngle: -0.10, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.12, crouch: 8, twist: -0.10,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 20 }, handFar: { x: 0, y: 22 },
        bladeAngle: -0.56, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 3. 裴骁二阶段 · 三段折返断浪（快斩 -> 折返快撩 -> 慢蓄红光裂地连爆！）
  modao_triple_1: {
    id: 'modao_triple_1',
    label: '断浪 · 疾掠第一斩',
    duration: 0.52,
    hyperArmor: true,
    telegraph: { kind: 'line', len: 210, width: 58, offsetFwd: 10 },
    lungeStart: 0.14, lungeEnd: 0.38, lungeSpeed: 560,
    activeStart: 0.22, activeEnd: 0.42,
    parryStart: 0.16, parryEnd: 0.40,
    glintAt: 0.12,
    chainTo: 'modao_triple_2', chainAt: 0.74, chainChance: 1.0,
    dmg: 14, postureDmg: 20, reach: 142,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: {
      startAngle: -2.10, endAngle: 0.72,
      radius: 128, scaleX: 1.18, scaleY: 0.76,
      thickness: 30, offsetX: 16, offsetY: -2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.14, crouch: 18, twist: -0.85,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: -20, y: -16 }, handFar: { x: -28, y: -12 },
        bladeAngle: -2.35, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.34, ease: 'snap',
        lean: 0.44, crouch: 18, twist: 0.90,
        strideNear: -30, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 12 }, handFar: { x: 24, y: 14 },
        bladeAngle: 0.35, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.16, crouch: 14, twist: 0.40,
        strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 22, y: 16 }, handFar: { x: 10, y: 18 },
        bladeAngle: 0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  modao_triple_2: {
    id: 'modao_triple_2',
    label: '断浪 · 折返第二撩',
    duration: 0.54,
    hyperArmor: true,
    telegraph: { kind: 'line', len: 215, width: 58, offsetFwd: 10 },
    lungeStart: 0.14, lungeEnd: 0.38, lungeSpeed: 540,
    activeStart: 0.22, activeEnd: 0.42,
    parryStart: 0.16, parryEnd: 0.40,
    glintAt: 0.12,
    chainTo: 'modao_triple_3', chainAt: 0.74, chainChance: 1.0,
    dmg: 15, postureDmg: 22, reach: 146,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: {
      startAngle: 1.25, endAngle: -1.85,
      radius: 130, scaleX: 1.18, scaleY: 0.84,
      thickness: 32, offsetX: 16, offsetY: -2,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.22, crouch: 20, twist: 0.82,
        strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 22 }, handFar: { x: 14, y: 24 },
        bladeAngle: 1.10, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.34, ease: 'snap',
        lean: -0.06, crouch: 12, twist: -0.88,
        strideNear: -22, strideFar: 36, liftNear: 0, liftFar: 0,
        handNear: { x: 32, y: -24 }, handFar: { x: 18, y: -20 },
        bladeAngle: -1.62, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: -0.10, crouch: 14, twist: -0.45,
        strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
        handNear: { x: 10, y: -22 }, handFar: { x: -4, y: -18 },
        bladeAngle: -1.95, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  modao_triple_3: {
    id: 'modao_triple_3',
    label: '断浪 · 终结裂地劈',
    duration: 1.06,
    hyperArmor: true,
    telegraph: { kind: 'cone', radius: 176, halfAngle: 0.72, offsetFwd: 14 },
    lungeStart: 0.34, lungeEnd: 0.54, lungeSpeed: 580,
    activeStart: 0.48, activeEnd: 0.64,
    glintAt: 0.34,
    groundImpactAt: 0.56,
    hazardSpec: { at: 0.56, style: 'cleft', count: 2, spacing: 112, radius: 74, delay: 0.85, dmg: 20, postureDmg: 28 },
    dmg: 26, postureDmg: 42, reach: 168,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.48, endAngle: 0.60,
      radius: 148, scaleX: 1.12, scaleY: 1.06,
      thickness: 50, offsetX: 20, offsetY: -10,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.18, crouch: 14, twist: -0.82,
        strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 2,
        handNear: { x: -16, y: -36 }, handFar: { x: -24, y: -28 },
        bladeAngle: -2.42, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.44, ease: 'smooth',
        lean: -0.24, crouch: 20, twist: -0.94,
        strideNear: -26, strideFar: 26, liftNear: 2, liftFar: 4,
        handNear: { x: -20, y: -42 }, handFar: { x: -28, y: -34 },
        bladeAngle: -2.58, twoHanded: true, gripSpread: 20,
      },
      {
        t: 0.58, ease: 'snap',
        lean: 0.54, crouch: 26, twist: 0.94,
        strideNear: -34, strideFar: 44, liftNear: 0, liftFar: 0,
        handNear: { x: 42, y: 24 }, handFar: { x: 26, y: 22 },
        bladeAngle: 0.58, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 6, twist: 0.10,
        strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 22 }, handFar: { x: -2, y: 22 },
        bladeAngle: -0.55, twoHanded: true, gripSpread: 18,
      },
    ],
  },

  // 4. 赤苇娘子 · 影分身十字绞杀（后撤布设双延时赤苇地刺，再伺机折返突刺！）
  chiwei_phantom_cross: {
    id: 'chiwei_phantom_cross',
    label: '赤苇娘子 · 十字苇影刺',
    duration: 0.56,
    isEvade: true,
    hyperArmor: true,
    lungeStart: 0.08, lungeEnd: 0.60, lungeSpeed: -540,
    activeStart: 1, activeEnd: 1,
    hazardSpec: { at: 0.24, style: 'reed_trap', mode: 'hero_spot', radius: 86, slashLen: 240, delay: 0.88, dmg: 18, postureDmg: 24 },
    chainTo: 'chiwei_ambush_lunge', chainAt: 0.86, chainChance: 0.85,
    dmg: 0, postureDmg: 0, reach: 0,
    keyframes: [
      {
        t: 0.00, ease: 'snap',
        lean: -0.32, crouch: 22, twist: -0.45,
        strideNear: -26, strideFar: 26, liftNear: 6, liftFar: 12,
        handNear: { x: 22, y: -10 }, handFar: { x: -20, y: 14 },
        bladeAngle: -0.78, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.14, crouch: 14, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 14, y: 18 }, handFar: { x: -12, y: 18 },
        bladeAngle: 2.15, twoHanded: false,
      },
    ],
  },

  // 5. 沈孤鸿 · 霜风三叠剑气（慢蓄顿拍骗弹反 -> 顺风斩出双发扇形霜风剑气 + 延时剑印！）
  shen_wind_triad: {
    id: 'shen_wind_triad',
    label: '沈孤鸿 · 霜风三叠剑',
    duration: 1.12,
    hyperArmor: true,
    telegraph: { kind: 'ink_splash_fan', radius: 220, halfAngle: 0.62, offsetFwd: 14 },
    lungeStart: 0.44, lungeEnd: 0.66, lungeSpeed: 460,
    activeStart: 0.52, activeEnd: 0.70,
    parryStart: 0.44, parryEnd: 0.68,
    glintAt: 0.18,
    secondGlintAt: 0.44,
    waveAt: 0.56,
    waveSpread: true,
    hazardSpec: { at: 0.56, style: 'frost_sword', mode: 'hero_spot', radius: 78, slashLen: 196, delay: 0.82, dmg: 18, postureDmg: 26 },
    dmg: 20, postureDmg: 28, reach: 138,
    unblockable: false, accent: 'frost', heavy: true,
    arcSpec: {
      startAngle: -2.15, endAngle: 1.10,
      radius: 126, scaleX: 1.24, scaleY: 0.78,
      thickness: 32, offsetX: 18, offsetY: -4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.20, crouch: 22, twist: -0.94,
        strideNear: -26, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: -22, y: 16 }, handFar: { x: -6, y: 18 },
        bladeAngle: 2.88, twoHanded: false,
      },
      {
        t: 0.46, ease: 'smooth',
        lean: 0.28, crouch: 26, twist: -1.0,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: -26, y: 18 }, handFar: { x: -8, y: 18 },
        bladeAngle: 3.02, twoHanded: false,
      },
      {
        t: 0.60, ease: 'snap',
        lean: 0.48, crouch: 18, twist: 0.96,
        strideNear: -32, strideFar: 42, liftNear: 0, liftFar: 0,
        handNear: { x: 42, y: -6 }, handFar: { x: -22, y: 14 },
        bladeAngle: -0.15, twoHanded: false,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.06, crouch: 10, twist: 0.0,
        strideNear: -16, strideFar: 20, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 16 }, handFar: { x: -12, y: 18 },
        bladeAngle: 0.72, twoHanded: false,
      },
    ],
  },

  // 6. 严拓二阶段 · 焦土震环连爆（重踏震地 + 外圈三发延时焦土爆炎，逼迫玩家轻功内切贴身反打！）
  yantuo_quake_ring: {
    id: 'yantuo_quake_ring',
    label: '严拓 · 焦土连环爆',
    duration: 1.02,
    hyperArmor: true,
    telegraph: { kind: 'ink_fissure_cross', radius: 174 },
    lungeStart: 0.24, lungeEnd: 0.48, lungeSpeed: 220,
    activeStart: 0.40, activeEnd: 0.60,
    glintAt: 0.22,
    groundImpactAt: 0.46,
    ignitesFire: true,
    hazardSpec: { at: 0.46, style: 'ember', mode: 'ring_around', count: 3, ringDist: 165, radius: 78, delay: 0.95, dmg: 20, postureDmg: 28 },
    dmg: 22, postureDmg: 34, reach: 158,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.65, endAngle: 1.85,
      radius: 138, scaleX: 1.18, scaleY: 0.84,
      thickness: 38, offsetX: 14, offsetY: 0,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.22, crouch: 12, twist: -0.75,
        strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 6,
        handNear: { x: -14, y: -38 }, handFar: { x: 10, y: -32 },
        bladeAngle: -2.42, twoHanded: true, gripSpread: 18,
      },
      {
        t: 0.46, ease: 'snap',
        lean: 0.48, crouch: 28, twist: 0.88,
        strideNear: -32, strideFar: 40, liftNear: 0, liftFar: 0,
        handNear: { x: 38, y: 24 }, handFar: { x: 20, y: 20 },
        bladeAngle: 0.62, twoHanded: true, gripSpread: 18,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.08, crouch: 12, twist: 0.0,
        strideNear: -18, strideFar: 22, liftNear: 0, liftFar: 0,
        handNear: { x: 18, y: 16 }, handFar: { x: -10, y: 16 },
        bladeAngle: 0.52, twoHanded: false,
      },
    ],
  },

  // 7. 谢无咎二/三阶段专属 · 血月断狱斩（双闪蓄势 -> 大弧血墨满月横扫 + 双发血月剑气，可精准弹反！）
  xiewujiu_blood_eclipse: {
    id: 'xiewujiu_blood_eclipse',
    label: '谢无咎 · 血月断狱斩',
    duration: 1.08,
    hyperArmor: true,
    telegraph: { kind: 'cone', radius: 240, halfAngle: 0.72, offsetFwd: 16 },
    lungeStart: 0.42, lungeEnd: 0.64, lungeSpeed: 540,
    activeStart: 0.48, activeEnd: 0.68,
    parryStart: 0.42, parryEnd: 0.66,
    glintAt: 0.16,
    secondGlintAt: 0.40,
    waveAt: 0.54,
    waveSpread: true,
    dmg: 24, postureDmg: 34, reach: 178,
    unblockable: false, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -2.55, endAngle: 1.55,
      radius: 146, scaleX: 1.24, scaleY: 0.80,
      thickness: 40, offsetX: 18, offsetY: -6,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: -0.10, crouch: 16, twist: -0.92,
        strideNear: -24, strideFar: 28, liftNear: 0, liftFar: 0,
        handNear: { x: -24, y: -12 }, handFar: { x: -12, y: 12 },
        bladeAngle: -2.62, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.42, ease: 'smooth',
        lean: -0.18, crouch: 22, twist: -1.04,
        strideNear: -28, strideFar: 32, liftNear: 0, liftFar: 0,
        handNear: { x: -28, y: -18 }, handFar: { x: -16, y: 14 },
        bladeAngle: -2.78, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.58, ease: 'snap',
        lean: 0.50, crouch: 20, twist: 0.98,
        strideNear: -34, strideFar: 44, liftNear: 4, liftFar: 0,
        handNear: { x: 44, y: 4 }, handFar: { x: 20, y: 16 },
        bladeAngle: 0.25, twoHanded: true, gripSpread: 16,
      },
      {
        t: 0.78, ease: 'outCubic',
        lean: 0.34, crouch: 16, twist: 0.86,
        strideNear: -30, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: 26, y: 26 }, handFar: { x: -10, y: 22 },
        bladeAngle: 1.48, twoHanded: false, gripSpread: 0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 8, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 22 }, handFar: { x: -10, y: 28 },
        bladeAngle: 1.24, twoHanded: false, gripSpread: 0,
      },
    ],
  },

  // 8. 谢无咎三阶段专属 · 玄墨绝杀闪（不可格挡「危」穿身横斩 + 延时玄墨地裂，须轻功见影破招！）
  xiewujiu_xuanmo_cross: {
    id: 'xiewujiu_xuanmo_cross',
    label: '谢无咎 · 玄墨绝杀闪',
    duration: 0.96,
    hyperArmor: true,
    telegraph: { kind: 'line', length: 290, width: 64 },
    lungeStart: 0.36, lungeEnd: 0.56, lungeSpeed: 1040,
    activeStart: 0.38, activeEnd: 0.58,
    glintAt: 0.20,
    hazardSpec: { at: 0.52, style: 'cleft', mode: 'hero_spot', radius: 82, delay: 0.74, dmg: 22, postureDmg: 30 },
    dmg: 26, postureDmg: 36, reach: 174,
    unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: {
      startAngle: -0.55, endAngle: 2.85,
      radius: 132, scaleX: 1.32, scaleY: 0.52,
      thickness: 38, offsetX: -10, offsetY: 4,
    },
    keyframes: [
      {
        t: 0.00, ease: 'outQuad',
        lean: 0.28, crouch: 24, twist: -0.86,
        strideNear: -28, strideFar: 30, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 24 }, handFar: { x: 4, y: 26 },
        bladeAngle: 2.85, twoHanded: false, gripSpread: 0,
      },
      {
        t: 0.34, ease: 'smooth',
        lean: 0.38, crouch: 28, twist: -0.96,
        strideNear: -32, strideFar: 34, liftNear: 0, liftFar: 0,
        handNear: { x: 12, y: 26 }, handFar: { x: 2, y: 28 },
        bladeAngle: 3.00, twoHanded: false, gripSpread: 0,
      },
      {
        t: 0.50, ease: 'snap',
        lean: 0.58, crouch: 24, twist: 0.92,
        strideNear: -40, strideFar: 44, liftNear: 4, liftFar: 0,
        handNear: { x: 42, y: 12 }, handFar: { x: -24, y: 18 },
        bladeAngle: -0.08, twoHanded: false, gripSpread: 0,
      },
      {
        t: 0.72, ease: 'outCubic',
        lean: 0.42, crouch: 20, twist: 0.96,
        strideNear: -34, strideFar: 38, liftNear: 0, liftFar: 0,
        handNear: { x: -26, y: 18 }, handFar: { x: 18, y: 24 },
        bladeAngle: 2.98, twoHanded: false, gripSpread: 0,
      },
      {
        t: 1.00, ease: 'smooth',
        lean: 0.04, crouch: 8, twist: 0.0,
        strideNear: -14, strideFar: 18, liftNear: 0, liftFar: 0,
        handNear: { x: 16, y: 22 }, handFar: { x: -10, y: 28 },
        bladeAngle: 1.24, twoHanded: false, gripSpread: 0,
      },
    ],
  },

  // ==================== Phase E1 · 苍翠雨林专属招式（苍藤毒卫 + 碧渊瘴主 · 柳青岚） ====================
  vg_curved_slash: {
    id: 'vg_curved_slash',
    label: '苍藤毒卫 · 弯刃弧掠',
    duration: 0.68,
    lungeStart: 0.22, lungeEnd: 0.44, lungeSpeed: 310,
    activeStart: 0.32, activeEnd: 0.50,
    parryStart: 0.24, parryEnd: 0.48,
    glintAt: 0.22,
    dmg: 14, postureDmg: 18, reach: 112,
    unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -1.65, endAngle: 1.05, radius: 92, scaleX: 1.10, scaleY: 0.82, thickness: 22, offsetX: 16, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 12, twist: -0.72, strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -16, y: -6 }, handFar: { x: 18, y: 12 }, bladeAngle: -2.05, twoHanded: false },
      { t: 0.30, ease: 'snap',    lean: 0.22,  crouch: 14, twist: 0.56,  strideNear: 26,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 34, y: 8 },   handFar: { x: -12, y: 18 }, bladeAngle: 0.48, twoHanded: false },
      { t: 0.54, ease: 'smooth',  lean: 0.14,  crouch: 11, twist: 0.40,  strideNear: 22,  strideFar: -14, liftNear: 0, liftFar: 0, handNear: { x: 24, y: 20 },  handFar: { x: -10, y: 22 }, bladeAngle: 1.25, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.06,  crouch: 9,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 12, y: 24 },  handFar: { x: 8, y: 20 },   bladeAngle: 1.85, twoHanded: false },
    ],
  },
  vg_vine_lunge: {
    id: 'vg_vine_lunge',
    label: '苍藤毒卫 · 藤步疾刺',
    duration: 0.82,
    lungeStart: 0.26, lungeEnd: 0.54, lungeSpeed: 540,
    activeStart: 0.36, activeEnd: 0.56,
    parryStart: 0.28, parryEnd: 0.54,
    glintAt: 0.24,
    dmg: 17, postureDmg: 22, reach: 132,
    unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -0.75, endAngle: 0.65, radius: 116, scaleX: 1.24, scaleY: 0.68, thickness: 20, offsetX: 22, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.14, crouch: 18, twist: -0.82, strideNear: -28, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -22, y: 8 },  handFar: { x: 16, y: 10 }, bladeAngle: -0.25, twoHanded: false },
      { t: 0.36, ease: 'snap',    lean: 0.34,  crouch: 16, twist: 0.44,  strideNear: 34,  strideFar: -24, liftNear: 0, liftFar: 0, handNear: { x: 42, y: 4 },   handFar: { x: -18, y: 16 }, bladeAngle: 0.08, twoHanded: false },
      { t: 0.62, ease: 'smooth',  lean: 0.18,  crouch: 12, twist: 0.22,  strideNear: 24,  strideFar: -16, liftNear: 0, liftFar: 0, handNear: { x: 28, y: 14 },  handFar: { x: -12, y: 20 }, bladeAngle: 0.65, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.06,  crouch: 9,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 12, y: 24 },  handFar: { x: 8, y: 20 },   bladeAngle: 1.85, twoHanded: false },
    ],
  },
  vg_hurt: {
    id: 'vg_hurt',
    label: '受创',
    duration: 0.34,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.24, crouch: 8, twist: -0.45, strideNear: -14, strideFar: 12, liftNear: 0, liftFar: 0, handNear: { x: -14, y: 18 }, handFar: { x: 14, y: 10 }, bladeAngle: -1.3, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.05,  crouch: 9, twist: -0.12, strideNear: -12, strideFar: 14, liftNear: 0, liftFar: 0, handNear: { x: 12, y: 24 },  handFar: { x: 8, y: 20 },  bladeAngle: 1.85, twoHanded: false },
    ],
  },
  lql_fan_flurry: {
    id: 'lql_fan_flurry',
    label: '柳青岚 · 碧扇三连掠',
    duration: 1.18,
    lungeStart: 0.16, lungeEnd: 0.72, lungeSpeed: 340,
    activeStart: 0.24, activeEnd: 0.78,
    parryStart: 0.18, parryEnd: 0.76,
    glintAt: 0.16,
    dmg: 15, postureDmg: 20, reach: 128,
    unblockable: false, accent: 'emerald', heavy: false,
    chainTo: 'lql_jade_sweep', chainAt: 0.82, chainChance: 0.48,
    arcSpec: { startAngle: -2.05, endAngle: 1.35, radius: 108, scaleX: 1.14, scaleY: 0.84, thickness: 26, offsetX: 16, offsetY: -4 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.08, crouch: 10, twist: -0.80, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: -18, y: -10 }, handFar: { x: 22, y: 8 },  bladeAngle: -2.25, twoHanded: false },
      { t: 0.28, ease: 'snap',    lean: 0.22,  crouch: 12, twist: 0.68,  strideNear: 24,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 36, y: 4 },    handFar: { x: -14, y: 12 }, bladeAngle: 0.45, twoHanded: false },
      { t: 0.56, ease: 'snap',    lean: 0.18,  crouch: 14, twist: -0.72, strideNear: -18, strideFar: 24,  liftNear: 0, liftFar: 0, handNear: { x: -14, y: -4 },  handFar: { x: 32, y: 2 },  bladeAngle: -1.85, twoHanded: false },
      { t: 0.76, ease: 'snap',    lean: 0.26,  crouch: 11, twist: 0.78,  strideNear: 28,  strideFar: -20, liftNear: 0, liftFar: 0, handNear: { x: 40, y: 6 },    handFar: { x: -16, y: 16 }, bladeAngle: 0.72, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 7,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },   handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },
  lql_jade_sweep: {
    id: 'lql_jade_sweep',
    label: '柳青岚 · 翠风回扇斩',
    duration: 0.92,
    lungeStart: 0.28, lungeEnd: 0.56, lungeSpeed: 420,
    activeStart: 0.40, activeEnd: 0.62,
    parryStart: 0.32, parryEnd: 0.60,
    glintAt: 0.28,
    dmg: 22, postureDmg: 28, reach: 146,
    unblockable: false, accent: 'emerald', heavy: true,
    arcSpec: { startAngle: -2.25, endAngle: 1.25, radius: 126, scaleX: 1.22, scaleY: 0.86, thickness: 32, offsetX: 18, offsetY: -2 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.14, crouch: 14, twist: -0.92, strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -24, y: -14 }, handFar: { x: 18, y: 10 }, bladeAngle: -2.45, twoHanded: false },
      { t: 0.42, ease: 'snap',    lean: 0.28,  crouch: 13, twist: 0.84,  strideNear: 32,  strideFar: -22, liftNear: 0, liftFar: 0, handNear: { x: 44, y: 8 },    handFar: { x: -18, y: 16 }, bladeAngle: 0.92, twoHanded: false },
      { t: 0.68, ease: 'smooth',  lean: 0.16,  crouch: 10, twist: 0.42,  strideNear: 22,  strideFar: -14, liftNear: 0, liftFar: 0, handNear: { x: 26, y: 18 },   handFar: { x: -12, y: 20 }, bladeAngle: 1.55, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 7,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },   handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },
  lql_venom_dive: {
    id: 'lql_venom_dive',
    label: '柳青岚 · 青影折扇扑',
    duration: 0.96,
    lungeStart: 0.26, lungeEnd: 0.60, lungeSpeed: 640,
    activeStart: 0.42, activeEnd: 0.64,
    parryStart: 0.34, parryEnd: 0.62,
    glintAt: 0.26,
    dmg: 24, postureDmg: 30, reach: 152,
    unblockable: false, accent: 'emerald', heavy: true,
    arcSpec: { startAngle: -1.15, endAngle: 0.95, radius: 132, scaleX: 1.28, scaleY: 0.72, thickness: 28, offsetX: 24, offsetY: -4 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.20, crouch: 22, twist: -0.88, strideNear: -28, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -24, y: 4 },   handFar: { x: 20, y: -6 },  bladeAngle: -0.45, twoHanded: false },
      { t: 0.44, ease: 'snap',    lean: 0.38,  crouch: 16, twist: 0.52,  strideNear: 38,  strideFar: -28, liftNear: 6, liftFar: 4, handNear: { x: 48, y: 2 },    handFar: { x: -20, y: 14 }, bladeAngle: 0.12, twoHanded: false },
      { t: 0.72, ease: 'smooth',  lean: 0.16,  crouch: 10, twist: 0.24,  strideNear: 20,  strideFar: -14, liftNear: 0, liftFar: 0, handNear: { x: 24, y: 16 },   handFar: { x: -10, y: 18 }, bladeAngle: 1.25, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 7,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },   handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },
  lql_miasma_vortex: {
    id: 'lql_miasma_vortex',
    label: '柳青岚 · 翠渊瘴旋',
    duration: 1.12,
    lungeStart: 0.34, lungeEnd: 0.62, lungeSpeed: 240,
    activeStart: 0.46, activeEnd: 0.74,
    parryStart: 0.38, parryEnd: 0.72,
    glintAt: 0.32,
    dmg: 26, postureDmg: 34, reach: 168,
    unblockable: false, accent: 'emerald', heavy: true,
    isMiasmaVortex: true,
    arcSpec: { startAngle: -2.85, endAngle: 2.85, radius: 142, scaleX: 1.12, scaleY: 0.82, thickness: 36, offsetX: 4, offsetY: -6 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.10, crouch: 16, twist: -0.95, strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: -22, y: -16 }, handFar: { x: 24, y: -12 }, bladeAngle: -2.6, twoHanded: false },
      { t: 0.48, ease: 'snap',    lean: 0.14,  crouch: 10, twist: 0.95,  strideNear: 26,  strideFar: -22, liftNear: 0, liftFar: 0, handNear: { x: 42, y: -4 },   handFar: { x: -34, y: -2 }, bladeAngle: 0.65, twoHanded: false },
      { t: 0.74, ease: 'snap',    lean: 0.08,  crouch: 12, twist: -0.75, strideNear: -16, strideFar: 18,  liftNear: 0, liftFar: 0, handNear: { x: -24, y: 12 },  handFar: { x: 32, y: 10 },  bladeAngle: -1.85, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 7,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },   handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },
  lql_hurt: {
    id: 'lql_hurt',
    label: '受创',
    duration: 0.34,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0,
    unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.22, crouch: 8, twist: -0.42, strideNear: -12, strideFar: 12, liftNear: 0, liftFar: 0, handNear: { x: -14, y: 16 }, handFar: { x: 14, y: 10 }, bladeAngle: -1.35, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.04,  crouch: 7, twist: -0.14, strideNear: -12, strideFar: 14, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },  handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },

  // ==================== Phase E1-R2 · 4 类雨林原生兵种 + 柳青岚天坑联动招式 ====================
  ds_dart_shot: {
    id: 'ds_dart_shot', label: '潜蕨吹箭手 · 翠毒三连点吹', duration: 1.24, isRanged: true, fireTimes: [0.38, 0.58, 0.78], venomDart: true, arrowSpeed: 690, arrowDmg: 7, arrowPostureDmg: 10,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, glintAt: 0.26, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'emerald', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.24, crouch: 28, twist: -0.32, strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 26, y: -4 }, handFar: { x: 16, y: -2 }, bladeAngle: 0.0, twoHanded: false },
      { t: 0.38, ease: 'snap',    lean: 0.28, crouch: 30, twist: -0.22, strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: 30, y: -6 }, handFar: { x: 18, y: -4 }, bladeAngle: -0.04, twoHanded: false },
      { t: 0.58, ease: 'snap',    lean: 0.26, crouch: 29, twist: -0.20, strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: 30, y: -5 }, handFar: { x: 18, y: -3 }, bladeAngle: 0.02, twoHanded: false },
      { t: 0.78, ease: 'snap',    lean: 0.24, crouch: 28, twist: -0.18, strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 28, y: -6 }, handFar: { x: 16, y: -4 }, bladeAngle: -0.05, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.22, crouch: 26, twist: -0.15, strideNear: -18, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 10 }, handFar: { x: 10, y: 12 }, bladeAngle: 0.20, twoHanded: false },
    ],
  },
  ds_fern_retreat: {
    id: 'ds_fern_retreat', label: '潜蕨吹箭手 · 苔雾踏蕨后翻', duration: 0.48, smokeBurstAt: 0.12, lungeStart: 0.08, lungeEnd: 0.58, lungeSpeed: -460, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'emerald', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: 0.24, crouch: 18, twist: -0.25, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 6 }, handFar: { x: -10, y: 12 }, bladeAngle: 0.4, twoHanded: false },
      { t: 0.45, ease: 'smooth', lean: -0.14, crouch: 10, twist: -0.15, strideNear: -24, strideFar: 22, liftNear: 8, liftFar: 6, handNear: { x: 14, y: 10 }, handFar: { x: -12, y: 16 }, bladeAngle: 0.2, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.12, crouch: 18, twist: -0.15, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.25, twoHanded: false },
    ],
  },
  ds_bamboo_jab: {
    id: 'ds_bamboo_jab', label: '潜蕨吹箭手 · 竹匕急刺', duration: 0.56, lungeStart: 0.18, lungeEnd: 0.40, lungeSpeed: 280, activeStart: 0.26, activeEnd: 0.46, parryStart: 0.20, parryEnd: 0.44, glintAt: 0.18, dmg: 10, postureDmg: 14, reach: 96, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -0.95, endAngle: 0.75, radius: 82, scaleX: 1.12, scaleY: 0.72, thickness: 18, offsetX: 18, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 18, twist: -0.68, strideNear: -18, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: -12, y: 6 }, handFar: { x: 14, y: 12 }, bladeAngle: -0.3, twoHanded: false },
      { t: 0.30, ease: 'snap',    lean: 0.28,  crouch: 16, twist: 0.42,  strideNear: 24,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 34, y: 2 },  handFar: { x: -12, y: 16 }, bladeAngle: 0.06, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.12,  crouch: 18, twist: -0.15, strideNear: -14, strideFar: 16,  liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 }, handFar: { x: 8, y: 14 },  bladeAngle: 0.25, twoHanded: false },
    ],
  },
  ds_hurt: {
    id: 'ds_hurt', label: '受创', duration: 0.34, lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.24, crouch: 12, twist: -0.42, strideNear: -14, strideFar: 12, liftNear: 0, liftFar: 0, handNear: { x: -12, y: 16 }, handFar: { x: 14, y: 10 }, bladeAngle: -1.1, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.12,  crouch: 18, twist: -0.15, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 },  handFar: { x: 8, y: 14 },  bladeAngle: 0.25, twoHanded: false },
    ],
  },
  vh_curved_combo: {
    id: 'vh_curved_combo', label: '苍藤猎手 · 双弯二连掠', duration: 0.92, lungeStart: 0.16, lungeEnd: 0.66, lungeSpeed: 360, activeStart: 0.24, activeEnd: 0.70, parryStart: 0.18, parryEnd: 0.68, glintAt: 0.16, dmg: 14, postureDmg: 18, reach: 118, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -1.85, endAngle: 1.15, radius: 98, scaleX: 1.14, scaleY: 0.80, thickness: 22, offsetX: 18, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 14, twist: -0.78, strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -16, y: -6 }, handFar: { x: 20, y: 10 }, bladeAngle: -2.05, twoHanded: false },
      { t: 0.28, ease: 'snap',    lean: 0.24,  crouch: 14, twist: 0.62,  strideNear: 26,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 36, y: 6 },   handFar: { x: -14, y: 16 }, bladeAngle: 0.45, twoHanded: false },
      { t: 0.56, ease: 'snap',    lean: 0.22,  crouch: 16, twist: -0.68, strideNear: -18, strideFar: 24,  liftNear: 0, liftFar: 0, handNear: { x: -14, y: 2 },  handFar: { x: 34, y: 4 },  bladeAngle: -1.75, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.08,  crouch: 10, twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 14, y: 22 },  handFar: { x: 8, y: 18 },  bladeAngle: 1.85, twoHanded: false },
    ],
  },
  vh_water_lunge: {
    id: 'vh_water_lunge', label: '苍藤猎手 · 踏水疾刺', duration: 0.78, lungeStart: 0.22, lungeEnd: 0.52, lungeSpeed: 580, activeStart: 0.34, activeEnd: 0.56, parryStart: 0.26, parryEnd: 0.54, glintAt: 0.22, dmg: 17, postureDmg: 22, reach: 136, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -0.80, endAngle: 0.70, radius: 118, scaleX: 1.26, scaleY: 0.68, thickness: 20, offsetX: 24, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.14, crouch: 20, twist: -0.84, strideNear: -28, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -22, y: 6 }, handFar: { x: 18, y: 10 }, bladeAngle: -0.25, twoHanded: false },
      { t: 0.36, ease: 'snap',    lean: 0.36,  crouch: 16, twist: 0.46,  strideNear: 36,  strideFar: -24, liftNear: 0, liftFar: 0, handNear: { x: 44, y: 4 },  handFar: { x: -18, y: 16 }, bladeAngle: 0.08, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.08,  crouch: 10, twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 14, y: 22 }, handFar: { x: 8, y: 18 },   bladeAngle: 1.85, twoHanded: false },
    ],
  },
  vh_sidestep_cut: {
    id: 'vh_sidestep_cut', label: '苍藤猎手 · 绕侧剪斩', duration: 0.64, lungeStart: 0.16, lungeEnd: 0.42, lungeSpeed: 360, activeStart: 0.28, activeEnd: 0.48, parryStart: 0.20, parryEnd: 0.46, glintAt: 0.18, dmg: 15, postureDmg: 19, reach: 116, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -1.55, endAngle: 1.05, radius: 98, scaleX: 1.14, scaleY: 0.80, thickness: 22, offsetX: 16, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.18, crouch: 20, twist: -0.78, strideNear: -22, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: -14, y: -4 }, handFar: { x: 16, y: 14 }, bladeAngle: -1.9, twoHanded: false },
      { t: 0.32, ease: 'snap',    lean: 0.28, crouch: 16, twist: 0.64,  strideNear: 28,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 36, y: 8 },   handFar: { x: -12, y: 18 }, bladeAngle: 0.52, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.14, crouch: 14, twist: -0.14, strideNear: -14, strideFar: 16,  liftNear: 0, liftFar: 0, handNear: { x: 14, y: 20 },  handFar: { x: 8, y: 16 },   bladeAngle: 1.85, twoHanded: false },
    ],
  },
  vh_vine_whip: {
    id: 'vh_vine_whip', label: '苍藤猎手 · 甩藤缠足', duration: 0.84, isVineWhip: true, inflictsVineSnare: true,
    lungeStart: 0.18, lungeEnd: 0.38, lungeSpeed: 210, activeStart: 0.32, activeEnd: 0.54, parryStart: 0.24, parryEnd: 0.52, glintAt: 0.20,
    dmg: 12, postureDmg: 16, reach: 195, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -0.68, endAngle: 0.62, radius: 175, scaleX: 1.24, scaleY: 0.54, thickness: 16, offsetX: 30, offsetY: 4 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 18, twist: -0.86, strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -24, y: -6 }, handFar: { x: 18, y: 10 }, bladeAngle: -2.2, twoHanded: false },
      { t: 0.34, ease: 'snap',    lean: 0.30,  crouch: 16, twist: 0.68,  strideNear: 24,  strideFar: -16, liftNear: 0, liftFar: 0, handNear: { x: 42, y: 4 },   handFar: { x: -16, y: 14 }, bladeAngle: 0.12, twoHanded: false },
      { t: 0.62, ease: 'smooth',  lean: 0.22,  crouch: 16, twist: 0.30,  strideNear: 18,  strideFar: -14, liftNear: 0, liftFar: 0, handNear: { x: 30, y: 8 },   handFar: { x: -10, y: 16 }, bladeAngle: 0.45, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.14,  crouch: 14, twist: -0.14, strideNear: -14, strideFar: 16,  liftNear: 0, liftFar: 0, handNear: { x: 14, y: 20 },  handFar: { x: 8, y: 16 },  bladeAngle: 1.85, twoHanded: false },
    ],
  },
  mb_root_slam: {
    id: 'mb_root_slam', label: '菌甲重卫 · 重斧裂根破土', duration: 1.20, lungeStart: 0.34, lungeEnd: 0.58, lungeSpeed: 280, activeStart: 0.48, activeEnd: 0.68, parryStart: 0.38, parryEnd: 0.66, glintAt: 0.32, dmg: 26, postureDmg: 36, reach: 144, unblockable: false, accent: 'emerald', heavy: true, hyperArmor: true,
    hazardSpec: { mode: 'vine_trail', at: 0.50, radius: 64, delay: 0.44, dmg: 16, postureDmg: 24, style: 'vine', count: 2, stepDist: 105 },
    arcSpec: { startAngle: -2.15, endAngle: 0.65, radius: 128, scaleX: 1.10, scaleY: 0.88, thickness: 34, offsetX: 18, offsetY: -6 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.18, crouch: 6,  twist: -0.62, strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -14, y: -32 }, handFar: { x: -8, y: -26 }, bladeAngle: -2.35, twoHanded: true },
      { t: 0.48, ease: 'snap',    lean: 0.32,  crouch: 22, twist: 0.48,  strideNear: 28,  strideFar: -22, liftNear: 0, liftFar: 0, handNear: { x: 38, y: 24 },   handFar: { x: 26, y: 22 },  bladeAngle: 0.72, twoHanded: true },
      { t: 0.78, ease: 'smooth',  lean: 0.20,  crouch: 18, twist: 0.28,  strideNear: 22,  strideFar: -16, liftNear: 0, liftFar: 0, handNear: { x: 30, y: 26 },   handFar: { x: 20, y: 24 },  bladeAngle: 0.85, twoHanded: true },
      { t: 1.00, ease: 'smooth',  lean: 0.06,  crouch: 10, twist: -0.10, strideNear: -14, strideFar: 16,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 18 },   handFar: { x: 8, y: 24 },   bladeAngle: -0.85, twoHanded: true },
    ],
  },
  mb_moss_sweep: {
    id: 'mb_moss_sweep', label: '菌甲重卫 · 横斧裂苔', duration: 0.98, lungeStart: 0.28, lungeEnd: 0.56, lungeSpeed: 300, activeStart: 0.42, activeEnd: 0.64, parryStart: 0.32, parryEnd: 0.62, glintAt: 0.28, dmg: 22, postureDmg: 30, reach: 142, unblockable: false, accent: 'emerald', heavy: true, hyperArmor: true,
    arcSpec: { startAngle: -1.95, endAngle: 1.25, radius: 126, scaleX: 1.18, scaleY: 0.84, thickness: 30, offsetX: 18, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.10, crouch: 12, twist: -0.88, strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -24, y: 2 }, handFar: { x: -12, y: 10 }, bladeAngle: -2.45, twoHanded: true },
      { t: 0.44, ease: 'snap',    lean: 0.22,  crouch: 14, twist: 0.82,  strideNear: 30,  strideFar: -20, liftNear: 0, liftFar: 0, handNear: { x: 42, y: 10 }, handFar: { x: 24, y: 14 },  bladeAngle: 0.88, twoHanded: true },
      { t: 1.00, ease: 'smooth',  lean: 0.06,  crouch: 10, twist: -0.10, strideNear: -14, strideFar: 16,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 18 }, handFar: { x: 8, y: 24 },   bladeAngle: -0.85, twoHanded: true },
    ],
  },
  mb_charge_crush: {
    id: 'mb_charge_crush', label: '菌甲重卫 · 蛮藤冲撞', duration: 1.08, lungeStart: 0.32, lungeEnd: 0.68, lungeSpeed: 510, activeStart: 0.38, activeEnd: 0.68, parryStart: 1, parryEnd: 1, glintAt: 0.24, dmg: 28, postureDmg: 40, reach: 124, unblockable: true, accent: 'cinnabar', heavy: true, hyperArmor: true,
    arcSpec: { startAngle: -1.05, endAngle: 1.05, radius: 106, scaleX: 1.15, scaleY: 0.78, thickness: 28, offsetX: 20, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.16, crouch: 18, twist: -0.45, strideNear: -26, strideFar: 24, liftNear: 0, liftFar: 0, handNear: { x: 14, y: 14 }, handFar: { x: 8, y: 20 },  bladeAngle: -1.2, twoHanded: true },
      { t: 0.44, ease: 'snap',    lean: 0.38,  crouch: 20, twist: 0.22,  strideNear: 36,  strideFar: -24, liftNear: 0, liftFar: 0, handNear: { x: 32, y: 10 }, handFar: { x: 22, y: 16 }, bladeAngle: -0.4, twoHanded: true },
      { t: 1.00, ease: 'smooth',  lean: 0.06,  crouch: 10, twist: -0.10, strideNear: -14, strideFar: 16,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 18 }, handFar: { x: 8, y: 24 },  bladeAngle: -0.85, twoHanded: true },
    ],
  },
  mb_hurt: {
    id: 'mb_hurt', label: '受创', duration: 0.38, lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.20, crouch: 8,  twist: -0.35, strideNear: -14, strideFar: 14, liftNear: 0, liftFar: 0, handNear: { x: 10, y: 14 }, handFar: { x: 4, y: 18 }, bladeAngle: -1.1, twoHanded: true },
      { t: 1.00, ease: 'smooth', lean: 0.06,  crouch: 10, twist: -0.10, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 18 }, handFar: { x: 8, y: 24 }, bladeAngle: -0.85, twoHanded: true },
    ],
  },
  mt_venom_spit: {
    id: 'mt_venom_spit', label: '泽沼巨蟾 · 抛物毒潭痰弹', duration: 1.02, isRanged: true, venomLobAt: 0.48, arrowDmg: 14, arrowPostureDmg: 18,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, glintAt: 0.34, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'emerald', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.10, crouch: 26, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 10 }, handFar: { x: -12, y: 10 }, bladeAngle: 0, twoHanded: false },
      { t: 0.50, ease: 'snap',    lean: 0.24,  crouch: 18, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 26, y: 4 },  handFar: { x: -10, y: 8 },  bladeAngle: 0, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 24, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 12 }, handFar: { x: -12, y: 12 }, bladeAngle: 0, twoHanded: false },
    ],
  },
  mt_leap_crush: {
    id: 'mt_leap_crush', label: '泽沼巨蟾 · 腾跃重压', duration: 1.06, lungeStart: 0.26, lungeEnd: 0.64, lungeSpeed: 520, activeStart: 0.52, activeEnd: 0.72, parryStart: 1, parryEnd: 1, glintAt: 0.22, dmg: 24, postureDmg: 32, reach: 120, unblockable: true, accent: 'cinnabar', heavy: true,
    arcSpec: { startAngle: -2.4, endAngle: 2.4, radius: 104, scaleX: 1.10, scaleY: 0.75, thickness: 26, offsetX: 8, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.16, crouch: 34, twist: 0, strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: 14, y: 18 }, handFar: { x: -14, y: 18 }, bladeAngle: 0, twoHanded: false },
      { t: 0.42, ease: 'outQuad', lean: -0.18, crouch: 4, twist: 0, strideNear: -28, strideFar: 26, liftNear: 28, liftFar: 28, handNear: { x: 26, y: -12 }, handFar: { x: -18, y: -12 }, bladeAngle: 0, twoHanded: false },
      { t: 0.66, ease: 'snap',    lean: 0.24, crouch: 32, twist: 0, strideNear: 18,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 22, y: 20 },  handFar: { x: -16, y: 20 },  bladeAngle: 0, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04, crouch: 24, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 12 },  handFar: { x: -12, y: 12 },  bladeAngle: 0, twoHanded: false },
    ],
  },
  mt_tongue_lash: {
    id: 'mt_tongue_lash', label: '泽沼巨蟾 · 迅舌抽击', duration: 0.72, isTongueLash: true, lungeStart: 0.18, lungeEnd: 0.36, lungeSpeed: 220, activeStart: 0.26, activeEnd: 0.48, parryStart: 0.20, parryEnd: 0.46, glintAt: 0.18, dmg: 14, postureDmg: 18, reach: 168, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -0.55, endAngle: 0.55, radius: 138, scaleX: 1.32, scaleY: 0.52, thickness: 18, offsetX: 28, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.08, crouch: 26, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 12 }, handFar: { x: -12, y: 12 }, bladeAngle: 0, twoHanded: false },
      { t: 0.32, ease: 'snap',    lean: 0.28,  crouch: 20, twist: 0, strideNear: 12,  strideFar: -12, liftNear: 0, liftFar: 0, handNear: { x: 34, y: 4 },  handFar: { x: -14, y: 12 }, bladeAngle: 0, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 24, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 12 }, handFar: { x: -12, y: 12 }, bladeAngle: 0, twoHanded: false },
    ],
  },
  mt_hurt: {
    id: 'mt_hurt', label: '受创', duration: 0.34, lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.22, crouch: 20, twist: 0, strideNear: -14, strideFar: 14, liftNear: 0, liftFar: 0, handNear: { x: 10, y: 16 }, handFar: { x: -10, y: 16 }, bladeAngle: 0, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.04,  crouch: 24, twist: 0, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 12 }, handFar: { x: -12, y: 12 }, bladeAngle: 0, twoHanded: false },
    ],
  },
  lql_wind_blades: {
    id: 'lql_wind_blades', label: '柳青岚 · 翠叶风刃', duration: 0.94, windBladesAt: 0.44, windBladeStyle: 'lql_jade', lungeStart: 0.24, lungeEnd: 0.48, lungeSpeed: 180, activeStart: 0.40, activeEnd: 0.58, parryStart: 0.34, parryEnd: 0.56, glintAt: 0.28, dmg: 16, postureDmg: 22, reach: 125, unblockable: false, accent: 'emerald', heavy: false,
    arcSpec: { startAngle: -1.75, endAngle: 1.25, radius: 112, scaleX: 1.18, scaleY: 0.82, thickness: 24, offsetX: 16, offsetY: -4 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.10, crouch: 10, twist: -0.84, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: -20, y: -12 }, handFar: { x: 22, y: 6 },  bladeAngle: -2.2, twoHanded: false },
      { t: 0.44, ease: 'snap',    lean: 0.22,  crouch: 12, twist: 0.78,  strideNear: 26,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 42, y: 4 },    handFar: { x: -16, y: 14 }, bladeAngle: 0.48, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 7,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },   handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },
  lql_vine_eruption: {
    id: 'lql_vine_eruption', label: '柳青岚 · 青藤破土', duration: 1.06, lungeStart: 0.16, lungeEnd: 0.38, lungeSpeed: -160, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, glintAt: 0.26, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'emerald', heavy: true,
    hazardSpec: { mode: 'vine_trail', at: 0.42, radius: 74, delay: 0.58, dmg: 18, postureDmg: 24, style: 'vine', count: 3, stepDist: 108 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.12, crouch: 12, twist: -0.65, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: -18 }, handFar: { x: -14, y: 8 }, bladeAngle: -1.45, twoHanded: false },
      { t: 0.42, ease: 'snap',    lean: 0.18,  crouch: 18, twist: 0.45,  strideNear: 18,  strideFar: -16, liftNear: 0, liftFar: 0, handNear: { x: 32, y: 20 },  handFar: { x: -12, y: 12 }, bladeAngle: 1.15, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.04,  crouch: 7,  twist: -0.14, strideNear: -12, strideFar: 14,  liftNear: 0, liftFar: 0, handNear: { x: 16, y: 16 },  handFar: { x: -10, y: 20 }, bladeAngle: 1.95, twoHanded: false },
    ],
  },
  // ==================== Phase E2-R1 · 苍茫大草原原生招式（苍原猎狼 + 牧野风斥候） ====================
  sw_pounce_bite: {
    id: 'sw_pounce_bite', label: '苍原猎狼 · 弧步飞扑', duration: 0.78, lungeStart: 0.24, lungeEnd: 0.56, lungeSpeed: 540, activeStart: 0.34, activeEnd: 0.58, parryStart: 0.26, parryEnd: 0.56, glintAt: 0.20, dmg: 15, postureDmg: 20, reach: 132, unblockable: false, accent: 'ink', heavy: false,
    arcSpec: { startAngle: -0.92, endAngle: 0.76, radius: 108, scaleX: 1.18, scaleY: 0.68, thickness: 18, offsetX: 20, offsetY: -4 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.16, crouch: 28, twist: -0.25, strideNear: -20, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 14, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.2, twoHanded: false },
      { t: 0.44, ease: 'snap',    lean: 0.32, crouch: 12, twist: 0.25,  strideNear: 28,  strideFar: -22, liftNear: 12, liftFar: 10, handNear: { x: 34, y: 2 }, handFar: { x: 24, y: 6 }, bladeAngle: 0.0, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.14, crouch: 24, twist: 0.0,   strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 14 }, handFar: { x: 10, y: 16 }, bladeAngle: 0.3, twoHanded: false },
    ],
  },
  sw_flank_snap: {
    id: 'sw_flank_snap', label: '苍原猎狼 · 侧跃撕咬', duration: 0.58, lungeStart: 0.18, lungeEnd: 0.42, lungeSpeed: 380, activeStart: 0.26, activeEnd: 0.46, parryStart: 0.20, parryEnd: 0.44, glintAt: 0.16, dmg: 12, postureDmg: 16, reach: 108, unblockable: false, accent: 'ink', heavy: false,
    arcSpec: { startAngle: -1.10, endAngle: 0.85, radius: 88, scaleX: 1.10, scaleY: 0.72, thickness: 16, offsetX: 16, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.14, crouch: 26, twist: -0.35, strideNear: -18, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 14, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.2, twoHanded: false },
      { t: 0.34, ease: 'snap',    lean: 0.28, crouch: 18, twist: 0.40,  strideNear: 22,  strideFar: -16, liftNear: 6, liftFar: 4, handNear: { x: 30, y: 6 }, handFar: { x: 18, y: 10 }, bladeAngle: 0.0, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.14, crouch: 24, twist: 0.0,   strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 14 }, handFar: { x: 10, y: 16 }, bladeAngle: 0.3, twoHanded: false },
    ],
  },
  sw_hurt: {
    id: 'sw_hurt', label: '受创', duration: 0.36, lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.22, crouch: 22, twist: -0.35, strideNear: -14, strideFar: 14, liftNear: 0, liftFar: 0, handNear: { x: -8, y: 16 }, handFar: { x: 10, y: 12 }, bladeAngle: -0.4, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.14,  crouch: 24, twist: 0.0,   strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 14 }, handFar: { x: 10, y: 16 }, bladeAngle: 0.3, twoHanded: false },
    ],
  },
  ss_wind_shot: {
    id: 'ss_wind_shot', label: '牧野风斥候 · 顺风疾矢', duration: 0.96, isRanged: true, fireAt: 0.54, arrowSpeed: 820, arrowDmg: 12, arrowPostureDmg: 15,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, glintAt: 0.36, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'gold', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.10, crouch: 18, twist: -0.45, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 24, y: -6 }, handFar: { x: -4, y: -4 }, bladeAngle: 0.0, twoHanded: false, bowPull: 0.25 },
      { t: 0.50, ease: 'linear',  lean: 0.14, crouch: 20, twist: -0.58, strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: 28, y: -8 }, handFar: { x: -12, y: -6 }, bladeAngle: 0.0, twoHanded: false, bowPull: 1.0 },
      { t: 0.64, ease: 'snap',    lean: 0.06, crouch: 16, twist: -0.22, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 22, y: -6 }, handFar: { x: -6, y: -2 }, bladeAngle: -0.06, twoHanded: false, bowPull: 0.0 },
      { t: 1.00, ease: 'smooth',  lean: 0.08, crouch: 14, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.22, twoHanded: false, bowPull: 0.0 },
    ],
  },
  ss_step_retreat: {
    id: 'ss_step_retreat', label: '牧野风斥候 · 踏草滑撤', duration: 0.44, lungeStart: 0.08, lungeEnd: 0.56, lungeSpeed: -480, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'gold', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.16,  crouch: 22, twist: -0.20, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 8 }, handFar: { x: -8, y: 12 }, bladeAngle: 0.15, twoHanded: false },
      { t: 0.36, ease: 'snap',    lean: -0.14, crouch: 16, twist: 0.18,  strideNear: 18,  strideFar: -22, liftNear: 10, liftFar: 8, handNear: { x: 22, y: 0 }, handFar: { x: -12, y: 10 }, bladeAngle: -0.10, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.08,  crouch: 14, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.22, twoHanded: false },
    ],
  },
  ss_dagger_slash: {
    id: 'ss_dagger_slash', label: '牧野风斥候 · 骨匕贴切', duration: 0.54, lungeStart: 0.16, lungeEnd: 0.38, lungeSpeed: 280, activeStart: 0.26, activeEnd: 0.44, parryStart: 0.20, parryEnd: 0.42, glintAt: 0.16, dmg: 11, postureDmg: 14, reach: 96, unblockable: false, accent: 'gold', heavy: false,
    arcSpec: { startAngle: -1.40, endAngle: 0.90, radius: 84, scaleX: 1.10, scaleY: 0.78, thickness: 18, offsetX: 14, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.10, crouch: 18, twist: -0.65, strideNear: -18, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: -12, y: 0 }, handFar: { x: 14, y: 12 }, bladeAngle: -1.65, twoHanded: false },
      { t: 0.32, ease: 'snap',    lean: 0.24, crouch: 14, twist: 0.54,  strideNear: 22,  strideFar: -16, liftNear: 0, liftFar: 0, handNear: { x: 30, y: 8 },  handFar: { x: -10, y: 16 }, bladeAngle: 0.46, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.08, crouch: 14, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.22, twoHanded: false },
    ],
  },
  ss_hurt: {
    id: 'ss_hurt', label: '受创', duration: 0.34, lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1, dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.22, crouch: 12, twist: -0.40, strideNear: -14, strideFar: 12, liftNear: 0, liftFar: 0, handNear: { x: -12, y: 16 }, handFar: { x: 12, y: 10 }, bladeAngle: -0.8, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.08,  crouch: 14, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 12 }, handFar: { x: 8, y: 14 }, bladeAngle: 0.22, twoHanded: false },
    ],
  },
  // --- Phase E2-R2 弯河芦苇渡 · 第 3 类草原原生零斗笠兵种「套索牧猎 (lasso_hunter)」 ---
  lh_lasso_cast: {
    id: 'lh_lasso_cast', label: '套索牧猎 · 疾甩牛筋索', duration: 0.88,
    lungeStart: 0.26, lungeEnd: 0.44, lungeSpeed: 110,
    activeStart: 0.36, activeEnd: 0.48, parryStart: 0.28, parryEnd: 0.48,
    glintAt: 0.22, hookAt: 0.38, isRanged: true,
    dmg: 11, postureDmg: 18, reach: 102, unblockable: false, accent: 'gold', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 12, twist: -0.78, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: -22, y: -14 }, handFar: { x: 24, y: -6 }, bladeAngle: -2.25, twoHanded: false },
      { t: 0.34, ease: 'smooth',  lean: 0.14,  crouch: 15, twist: -0.92, strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 2, handNear: { x: -26, y: -18 }, handFar: { x: 28, y: -8 }, bladeAngle: -2.55, twoHanded: false },
      { t: 0.46, ease: 'snap',    lean: 0.34,  crouch: 16, twist: 0.76,  strideNear: -20, strideFar: 30, liftNear: 0, liftFar: 0, handNear: { x: 38, y: 2 },   handFar: { x: 14, y: -2 }, bladeAngle: 0.08, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.08,  crouch: 10, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 14 },  handFar: { x: 8, y: 16 },  bladeAngle: 1.35, twoHanded: false },
    ],
  },
  lh_curved_cut: {
    id: 'lh_curved_cut', label: '套索牧猎 · 牧弯回斩', duration: 0.64,
    lungeStart: 0.18, lungeEnd: 0.44, lungeSpeed: 330,
    activeStart: 0.28, activeEnd: 0.48, parryStart: 0.22, parryEnd: 0.46,
    glintAt: 0.18, dmg: 14, postureDmg: 18, reach: 112, unblockable: false, accent: 'gold', heavy: false,
    arcSpec: { startAngle: -1.60, endAngle: 1.05, radius: 92, scaleX: 1.12, scaleY: 0.80, thickness: 20, offsetX: 16, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 14, twist: -0.74, strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -16, y: -6 }, handFar: { x: 18, y: 10 }, bladeAngle: -2.05, twoHanded: false },
      { t: 0.32, ease: 'snap',    lean: 0.24,  crouch: 14, twist: 0.58,  strideNear: 26,  strideFar: -18, liftNear: 0, liftFar: 0, handNear: { x: 34, y: 8 },  handFar: { x: -12, y: 16 }, bladeAngle: 0.52, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.08,  crouch: 10, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 14 },  handFar: { x: 8, y: 16 },  bladeAngle: 1.35, twoHanded: false },
    ],
  },
  lh_hurt: {
    id: 'lh_hurt', label: '受创', duration: 0.34,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.24, crouch: 10, twist: -0.44, strideNear: -14, strideFar: 12, liftNear: 0, liftFar: 0, handNear: { x: -14, y: 16 }, handFar: { x: 12, y: 10 }, bladeAngle: -1.1, twoHanded: false },
      { t: 1.00, ease: 'smooth', lean: 0.08,  crouch: 10, twist: -0.14, strideNear: -14, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: 16, y: 14 },  handFar: { x: 8, y: 16 },  bladeAngle: 1.35, twoHanded: false },
    ],
  },
  // --- Phase E2-R3 残旗古牧垒 · 第 4 类草原零斗笠重装「夯锤重牧 (steppe_mauler)」 ---
  sm_maul_slam: {
    id: 'sm_maul_slam', label: '夯锤重牧 · 牧锤重夯', duration: 1.12,
    lungeStart: 0.30, lungeEnd: 0.56, lungeSpeed: 290,
    activeStart: 0.48, activeEnd: 0.68, parryStart: 0.38, parryEnd: 0.66,
    glintAt: 0.28, dmg: 24, postureDmg: 34, reach: 146,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: { startAngle: -2.25, endAngle: 0.95, radius: 124, scaleX: 1.18, scaleY: 0.84, thickness: 30, offsetX: 20, offsetY: 2 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.14, crouch: 18, twist: -0.68, strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -16, y: -32 }, handFar: { x: -4, y: -26 }, bladeAngle: -2.55, twoHanded: true, gripSpread: 22 },
      { t: 0.54, ease: 'snap',    lean: 0.34,  crouch: 26, twist: 0.48,  strideNear: 28,  strideFar: -22, liftNear: 0, liftFar: 0, handNear: { x: 40, y: 18 },   handFar: { x: 24, y: 22 },  bladeAngle: 0.72,  twoHanded: true, gripSpread: 22 },
      { t: 1.00, ease: 'smooth',  lean: 0.14,  crouch: 16, twist: -0.18, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 12 },   handFar: { x: 8, y: 18 },   bladeAngle: 1.15,  twoHanded: true, gripSpread: 22 },
    ],
  },
  sm_maul_sweep: {
    id: 'sm_maul_sweep', label: '夯锤重牧 · 旋身横抡', duration: 0.94,
    lungeStart: 0.24, lungeEnd: 0.54, lungeSpeed: 310,
    activeStart: 0.40, activeEnd: 0.64, parryStart: 0.32, parryEnd: 0.62,
    glintAt: 0.24, dmg: 19, postureDmg: 26, reach: 140,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: { startAngle: -1.85, endAngle: 1.25, radius: 118, scaleX: 1.22, scaleY: 0.72, thickness: 26, offsetX: 18, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 18, twist: -0.88, strideNear: -24, strideFar: 24, liftNear: 0, liftFar: 0, handNear: { x: -24, y: 4 },  handFar: { x: -10, y: 12 }, bladeAngle: -2.42, twoHanded: true, gripSpread: 22 },
      { t: 0.48, ease: 'snap',    lean: 0.24,  crouch: 20, twist: 0.86,  strideNear: 26,  strideFar: -22, liftNear: 0, liftFar: 0, handNear: { x: 42, y: 6 },   handFar: { x: 24, y: 14 },  bladeAngle: 0.82,  twoHanded: true, gripSpread: 22 },
      { t: 1.00, ease: 'smooth',  lean: 0.14,  crouch: 16, twist: -0.18, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 12 },  handFar: { x: 8, y: 18 },   bladeAngle: 1.15,  twoHanded: true, gripSpread: 22 },
    ],
  },
  sm_charge_ram: {
    id: 'sm_charge_ram', label: '夯锤重牧 · 铁肩猛撞', duration: 1.02,
    lungeStart: 0.24, lungeEnd: 0.64, lungeSpeed: 490,
    activeStart: 0.36, activeEnd: 0.68, parryStart: 0.30, parryEnd: 0.66,
    glintAt: 0.20, dmg: 22, postureDmg: 32, reach: 136,
    unblockable: true, accent: 'gold', heavy: true,
    arcSpec: { startAngle: -0.85, endAngle: 0.75, radius: 112, scaleX: 1.24, scaleY: 0.74, thickness: 26, offsetX: 22, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.22, crouch: 26, twist: -0.45, strideNear: -28, strideFar: 28, liftNear: 0, liftFar: 0, handNear: { x: -12, y: 8 },  handFar: { x: 8, y: 14 },  bladeAngle: -1.45, twoHanded: true, gripSpread: 22 },
      { t: 0.48, ease: 'snap',    lean: 0.40, crouch: 22, twist: 0.36,  strideNear: 34,  strideFar: -26, liftNear: 0, liftFar: 0, handNear: { x: 38, y: 10 }, handFar: { x: 20, y: 16 }, bladeAngle: 0.18,  twoHanded: true, gripSpread: 22 },
      { t: 1.00, ease: 'smooth',  lean: 0.14, crouch: 16, twist: -0.18, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 12 }, handFar: { x: 8, y: 18 },  bladeAngle: 1.15,  twoHanded: true, gripSpread: 22 },
    ],
  },
  sm_hurt: {
    id: 'sm_hurt', label: '受创', duration: 0.36,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.18, crouch: 14, twist: -0.35, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: -10, y: 16 }, handFar: { x: 10, y: 14 }, bladeAngle: -0.8, twoHanded: true, gripSpread: 22 },
      { t: 1.00, ease: 'smooth', lean: 0.14,  crouch: 16, twist: -0.18, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 12 },  handFar: { x: 8, y: 18 },  bladeAngle: 1.15, twoHanded: true, gripSpread: 22 },
    ],
  },
  // ==================== Phase E2-R4 苍茫大草原领主「敕勒长风主 · 呼延朔 (chile_windlord)」 ====================
  cw_gale_cleave: {
    id: 'cw_gale_cleave', label: '敕勒长风主 · 孤风斩马', duration: 0.92,
    lungeStart: 0.22, lungeEnd: 0.50, lungeSpeed: 360,
    activeStart: 0.36, activeEnd: 0.56, parryStart: 0.28, parryEnd: 0.54,
    glintAt: 0.20, dmg: 19, postureDmg: 26, reach: 152,
    unblockable: false, accent: 'gold', heavy: true,
    chainTo: 'cw_gale_follow', chainAt: 0.68,
    arcSpec: { startAngle: -2.05, endAngle: 1.05, radius: 132, scaleX: 1.22, scaleY: 0.80, thickness: 28, offsetX: 20, offsetY: -2 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.10, crouch: 14, twist: -0.82, strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -20, y: -24 }, handFar: { x: -6, y: -18 }, bladeAngle: -2.45, twoHanded: true, gripSpread: 24 },
      { t: 0.44, ease: 'snap',    lean: 0.28,  crouch: 18, twist: 0.72,  strideNear: 30,  strideFar: -22, liftNear: 0, liftFar: 0, handNear: { x: 44, y: 12 },   handFar: { x: 26, y: 18 },  bladeAngle: 0.58,  twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth',  lean: 0.10,  crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },   handFar: { x: 6, y: 20 },   bladeAngle: 1.25,  twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_gale_follow: {
    id: 'cw_gale_follow', label: '敕勒长风主 · 回锋截风', duration: 0.78,
    lungeStart: 0.16, lungeEnd: 0.44, lungeSpeed: 390,
    activeStart: 0.28, activeEnd: 0.50, parryStart: 0.22, parryEnd: 0.48,
    glintAt: 0.16, dmg: 21, postureDmg: 28, reach: 150,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: { startAngle: 1.35, endAngle: -1.65, radius: 130, scaleX: 1.22, scaleY: 0.78, thickness: 28, offsetX: 20, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.16,  crouch: 16, twist: 0.76,  strideNear: 24,  strideFar: -20, liftNear: 0, liftFar: 0, handNear: { x: 34, y: 16 },   handFar: { x: 18, y: 22 },  bladeAngle: 0.92,  twoHanded: true, gripSpread: 24 },
      { t: 0.36, ease: 'snap',    lean: -0.06, crouch: 12, twist: -0.82, strideNear: -20, strideFar: 28,  liftNear: 0, liftFar: 0, handNear: { x: -16, y: -16 }, handFar: { x: 4, y: -8 },   bladeAngle: -2.15, twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth',  lean: 0.10,  crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18,  liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },   handFar: { x: 6, y: 20 },   bladeAngle: 1.25,  twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_wind_crescent: {
    id: 'cw_wind_crescent', label: '敕勒长风主 · 墨金贯风刃', duration: 0.94,
    windBladesAt: 0.44, windBladeStyle: 'chile_gold', lungeStart: 0.22, lungeEnd: 0.46, lungeSpeed: 220,
    activeStart: 0.38, activeEnd: 0.56, parryStart: 0.32, parryEnd: 0.54,
    glintAt: 0.26, dmg: 18, postureDmg: 24, reach: 138,
    unblockable: false, accent: 'gold', heavy: false,
    arcSpec: { startAngle: -1.85, endAngle: 1.20, radius: 124, scaleX: 1.20, scaleY: 0.80, thickness: 24, offsetX: 18, offsetY: -4 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.10, crouch: 12, twist: -0.88, strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: -22, y: -10 }, handFar: { x: -8, y: -4 }, bladeAngle: -2.30, twoHanded: true, gripSpread: 24 },
      { t: 0.44, ease: 'snap',    lean: 0.24,  crouch: 14, twist: 0.84,  strideNear: 28,  strideFar: -20, liftNear: 0, liftFar: 0, handNear: { x: 46, y: 4 },    handFar: { x: 28, y: 10 }, bladeAngle: 0.42, twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth',  lean: 0.10,  crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },   handFar: { x: 6, y: 20 },  bladeAngle: 1.25, twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_step_lunge: {
    id: 'cw_step_lunge', label: '敕勒长风主 · 踏风疾刺', duration: 0.84,
    lungeStart: 0.22, lungeEnd: 0.54, lungeSpeed: 540,
    activeStart: 0.34, activeEnd: 0.56, parryStart: 0.26, parryEnd: 0.54,
    glintAt: 0.18, dmg: 20, postureDmg: 26, reach: 158,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: { startAngle: -0.55, endAngle: 0.55, radius: 136, scaleX: 1.28, scaleY: 0.62, thickness: 24, offsetX: 28, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.14, crouch: 22, twist: -0.62, strideNear: -26, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -16, y: 4 },  handFar: { x: 4, y: 8 },  bladeAngle: -0.18, twoHanded: true, gripSpread: 24 },
      { t: 0.42, ease: 'snap',    lean: 0.36, crouch: 18, twist: 0.38,  strideNear: 34,  strideFar: -24, liftNear: 0, liftFar: 0, handNear: { x: 48, y: 2 },   handFar: { x: 30, y: 6 }, bladeAngle: 0.04,  twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth',  lean: 0.10, crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },  handFar: { x: 6, y: 20 }, bladeAngle: 1.25,  twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_whirl_tempest: {
    id: 'cw_whirl_tempest', label: '敕勒长风主 · 旋风破势斩', duration: 1.06,
    lungeStart: 0.24, lungeEnd: 0.62, lungeSpeed: 380,
    activeStart: 0.38, activeEnd: 0.66, parryStart: 0.30, parryEnd: 0.64,
    glintAt: 0.22, dmg: 25, postureDmg: 36, reach: 158,
    unblockable: false, accent: 'gold', heavy: true,
    arcSpec: { startAngle: -2.55, endAngle: 2.35, radius: 142, scaleX: 1.18, scaleY: 0.78, thickness: 32, offsetX: 14, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.08, crouch: 20, twist: -0.96, strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0, handNear: { x: -24, y: -4 }, handFar: { x: -10, y: 4 }, bladeAngle: -2.65, twoHanded: true, gripSpread: 24 },
      { t: 0.48, ease: 'snap',    lean: 0.26,  crouch: 16, twist: 0.94,  strideNear: 30,  strideFar: -24, liftNear: 0, liftFar: 0, handNear: { x: 46, y: 4 },   handFar: { x: 28, y: 10 }, bladeAngle: 0.85, twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth',  lean: 0.10,  crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },  handFar: { x: 6, y: 20 },  bladeAngle: 1.25, twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_gale_charge: {
    id: 'cw_gale_charge', label: '敕勒长风主 · 长风破阵突', duration: 1.24,
    lungeStart: 0.32, lungeEnd: 0.74, lungeSpeed: 690,
    activeStart: 0.36, activeEnd: 0.74, parryStart: 0.32, parryEnd: 0.72,
    glintAt: 0.18, dmg: 28, postureDmg: 40, reach: 156,
    unblockable: true, limitParryable: true, windRailTelegraph: true, accent: 'gold', heavy: true,
    arcSpec: { startAngle: -0.78, endAngle: 0.78, radius: 144, scaleX: 1.32, scaleY: 0.70, thickness: 30, offsetX: 30, offsetY: 0 },
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: 0.22, crouch: 26, twist: -0.52, strideNear: -30, strideFar: 28, liftNear: 0, liftFar: 0, handNear: { x: -18, y: 6 },  handFar: { x: 2, y: 10 }, bladeAngle: -0.25, twoHanded: true, gripSpread: 24 },
      { t: 0.30, ease: 'outQuad', lean: 0.28, crouch: 30, twist: -0.60, strideNear: -32, strideFar: 30, liftNear: 0, liftFar: 0, handNear: { x: -22, y: 8 },  handFar: { x: 0, y: 12 }, bladeAngle: -0.28, twoHanded: true, gripSpread: 24 },
      { t: 0.52, ease: 'snap',    lean: 0.44, crouch: 22, twist: 0.34,  strideNear: 38,  strideFar: -28, liftNear: 0, liftFar: 0, handNear: { x: 50, y: 4 },   handFar: { x: 32, y: 8 }, bladeAngle: 0.06,  twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth',  lean: 0.10, crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },  handFar: { x: 6, y: 20 }, bladeAngle: 1.25,  twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_wolf_horn_call: {
    id: 'cw_wolf_horn_call', label: '敕勒长风主 · 吹角聚狼', duration: 1.65,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0,
    activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1,
    glintAt: 0.14, hornSummonAt: 0.80, isHornCall: true, canInterruptHeavy: true, hyperArmor: true,
    dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'gold', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'outQuad', lean: -0.06, crouch: 16, twist: -0.28, strideNear: -18, strideFar: 20, liftNear: 0, liftFar: 0, handNear: { x: 18, y: 16 },  handFar: { x: 14, y: -14 }, bladeAngle: 1.48, twoHanded: false },
      { t: 0.24, ease: 'outQuad', lean: -0.18, crouch: 10, twist: -0.14, strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: 24, y: 22 },  handFar: { x: 10, y: -28 }, bladeAngle: 1.56, twoHanded: false },
      { t: 0.78, ease: 'smooth',  lean: -0.24, crouch: 8,  twist: -0.10, strideNear: -22, strideFar: 22, liftNear: 0, liftFar: 0, handNear: { x: 26, y: 24 },  handFar: { x: 12, y: -32 }, bladeAngle: 1.58, twoHanded: false },
      { t: 1.00, ease: 'smooth',  lean: 0.10,  crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },  handFar: { x: 6, y: 20 },  bladeAngle: 1.25, twoHanded: true, gripSpread: 24 },
    ],
  },
  cw_hurt: {
    id: 'cw_hurt', label: '受创', duration: 0.34,
    lungeStart: 0, lungeEnd: 0, lungeSpeed: 0, activeStart: 1, activeEnd: 1, parryStart: 1, parryEnd: 1,
    dmg: 0, postureDmg: 0, reach: 0, unblockable: false, accent: 'ink', heavy: false,
    keyframes: [
      { t: 0.00, ease: 'snap',   lean: -0.20, crouch: 12, twist: -0.38, strideNear: -16, strideFar: 16, liftNear: 0, liftFar: 0, handNear: { x: -12, y: 16 }, handFar: { x: 10, y: 14 }, bladeAngle: -0.9, twoHanded: true, gripSpread: 24 },
      { t: 1.00, ease: 'smooth', lean: 0.10,  crouch: 12, twist: -0.16, strideNear: -16, strideFar: 18, liftNear: 0, liftFar: 0, handNear: { x: 20, y: 14 },  handFar: { x: 6, y: 20 },  bladeAngle: 1.25, twoHanded: true, gripSpread: 24 },
    ],
  }
};

/** 主角架刀/弹反静态姿态（横刀立于胸前斜护，完美弹反窗微带前压劲力） */
export function sampleHeroGuardPose(perfectActive = false) {
  return {
    lean: perfectActive ? 0.18 : 0.12,
    crouch: perfectActive ? 14 : 11,
    twist: perfectActive ? -0.35 : -0.22,
    strideNear: -20,
    strideFar: 24,
    liftNear: 0,
    liftFar: 0,
    handNear: { x: 22, y: 4 },
    handFar:  { x: 14, y: 14 },
    bladeAngle: -1.18,
    twoHanded: false,
    sheathed: false,
    exposedSteel: 0,
  };
}

/** 敌兵架刀/格挡姿态（按兵种完全区分：哨刀手单手斜架 / 长矛卒双握斜拦 / 裴骁重陌刀横护） */
export function sampleEnemyGuardPose(archetype = 'general') {
  if (archetype === 'shieldman' || archetype === 'yantuo') {
    return {
      lean: 0.10, crouch: 18, twist: -0.25,
      strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
      handNear: { x: 16, y: 8 }, handFar: { x: 30, y: 2 },
      bladeAngle: -1.25, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'bomber') {
    return {
      lean: 0.12, crouch: 16, twist: -0.35,
      strideNear: -20, strideFar: 22, liftNear: 0, liftFar: 0,
      handNear: { x: 18, y: 4 }, handFar: { x: -12, y: 14 },
      bladeAngle: -0.85, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'monolith') {
    return {
      lean: 0.08, crouch: 18, twist: -0.25,
      strideNear: -24, strideFar: 26, liftNear: 0, liftFar: 0,
      handNear: { x: 24, y: 2 }, handFar: { x: 14, y: 12 },
      bladeAngle: -1.48, twoHanded: true, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 18, bowPull: 0,
    };
  }
  if (archetype === 'shen') {
    return {
      lean: 0.14, crouch: 16, twist: -0.42,
      strideNear: -22, strideFar: 26, liftNear: 0, liftFar: 0,
      handNear: { x: 24, y: -4 }, handFar: { x: 10, y: 12 },
      bladeAngle: -1.25, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'chiwei') {
    return {
      lean: 0.14, crouch: 18, twist: -0.32,
      strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
      handNear: { x: 20, y: -2 }, handFar: { x: 12, y: 14 },
      bladeAngle: -1.35, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'hookman') {
    return {
      lean: 0.10, crouch: 15, twist: -0.40,
      strideNear: -22, strideFar: 24, liftNear: 0, liftFar: 0,
      handNear: { x: 20, y: 2 }, handFar: { x: 24, y: -8 },
      bladeAngle: -1.10, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'archer') {
    return {
      lean: 0.12, crouch: 16, twist: -0.38,
      strideNear: -20, strideFar: 24, liftNear: 0, liftFar: 0,
      handNear: { x: 22, y: 2 }, handFar: { x: -10, y: 18 },
      bladeAngle: -0.45, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'raider') {
    return {
      lean: 0.16, crouch: 18, twist: -0.42,
      strideNear: -22, strideFar: 26, liftNear: 0, liftFar: 0,
      handNear: { x: 22, y: 2 }, handFar: { x: -16, y: 18 },
      bladeAngle: -1.28, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0,
    };
  }
  if (archetype === 'spearman') {
    return {
      lean: 0.06, crouch: 14, twist: -0.35,
      strideNear: -24, strideFar: 28, liftNear: 0, liftFar: 0,
      handNear: { x: 22, y: -4 }, handFar: { x: -4, y: 22 },
      bladeAngle: -0.82, twoHanded: true, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 34,
    };
  }
  return {
    lean: 0.12, crouch: 14, twist: -0.30,
    strideNear: -22, strideFar: 26, liftNear: 0, liftFar: 0,
    handNear: { x: 20, y: 2 }, handFar: { x: 10, y: 16 },
    bladeAngle: -1.08, twoHanded: true, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 18,
  };
}

/** 敌兵架势崩碎跪地态（按兵种差异化：哨刀手伏地喘息 / 长矛卒拄枪半跪 / 裴骁单膝拄陌刀） */
export function sampleEnemyStaggerPose(t, archetype = 'general') {
  const heave = Math.sin(t * 7.2) * 1.8;
  if (archetype === 'archer') {
    return {
      lean: 0.48, crouch: 34 + heave * 0.4, twist: -0.22,
      strideNear: -24, strideFar: 22, liftNear: 0, liftFar: 0,
      handNear: { x: 20, y: 28 + heave }, handFar: { x: -12, y: 26 + heave },
      bladeAngle: 0.82, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0, bowPull: 0,
    };
  }
  if (archetype === 'raider') {
    return {
      lean: 0.56, crouch: 34 + heave * 0.4, twist: -0.25,
      strideNear: -26, strideFar: 24, liftNear: 0, liftFar: 0,
      handNear: { x: -10, y: 28 + heave }, handFar: { x: 26, y: 24 + heave },
      bladeAngle: 1.35, twoHanded: false, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 0,
    };
  }
  if (archetype === 'spearman') {
    return {
      lean: 0.36, crouch: 32 + heave * 0.4, twist: 0.12,
      strideNear: -28, strideFar: 28, liftNear: 0, liftFar: 0,
      handNear: { x: 20, y: 12 + heave }, handFar: { x: 18, y: 34 + heave },
      bladeAngle: 1.48, twoHanded: true, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 26,
    };
  }
  return {
    lean: 0.44, crouch: 36 + heave * 0.4, twist: 0.18,
    strideNear: -30, strideFar: 26, liftNear: 0, liftFar: 0,
    handNear: { x: 24, y: 24 + heave }, handFar: { x: 14, y: 28 + heave },
    bladeAngle: 0.78, twoHanded: true, sheathed: false, exposedSteel: 0, jumpY: 0, gripSpread: 18,
  };
}
