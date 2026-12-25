import { timerExpired } from '../core/combatClock.js';
import { updatePaintFacing, resolvePaintPose } from '../render/rigPose.js';
import { heroSuitReady, paintArm, paintBoot, paintCoat, paintHand, paintHead, paintHem, paintLeg } from '../render/martialPaint.js';
import { paintEdge, paintSteel, steelReady } from '../render/inkArsenal.js';
import { drawCalligraphicRibbon, drawCalligraphicSlashArc, drawCastInkShadow, drawGatherQiWisps, drawInkSilhouetteSheet, INK } from '../render/brushEngine.js';
import { clamp, COMBAT_MOVES, lerp, sampleChargeHeavyPose, sampleCombatPose, sampleHeroGuardPose } from './combatActions.js';
import { getHeroAttireSpec } from './heroBuild.js';
import {
  getActorAirZ,
  getActorTerrainZ,
  isCombatHeightCompatible,
  LEGACY_ELEV_UNIT_PX,
  setActorAirZ,
  setActorTerrainZ,
  syncActorHeightMirrors,
} from '../physics/elevation.js';

const BLADE_LEN = 78;     // 绝对锁定的长横刀身长（任何出鞘动作不得缩水！）
const SCABBARD_LEN = 80;  // 绝对锁定的刀鞘总长（略长于刀身）
const HILT_LEN = 20;      // 刀柄长度
const CHARGE_START = 0.16;
const CHARGE_READY = 0.36;

// 真实武侠奔跑 / 漫步足部轨迹关键帧（面向右 f=+1）：[相位u, 前后跨距x, 抬脚高度lift, 脚掌仰俯角bootPitch]
// 正 bootPitch = 脚跟先抬、脚掌顺势后压（蹬离/摆腿自然下垂），0 = 脚底平贴地面，彻底消除翘脚尖僵硬感！
const RUN_GAIT_KEYS = [
  [0.00,  28.5,  0.0, -0.04], // 前脚掌顺势踏实落点（不再夸张翘尖）
  [0.10,  15.0,  0.0,  0.00], // 脚底平贴承重缓冲
  [0.26,  -3.5,  0.0,  0.00], // 中期支撑（膝盖自然微屈蓄劲）
  [0.42, -29.5,  2.0,  0.34], // 后脚跟抬起、前掌蹬伸发力
  [0.56, -30.5, 18.0,  0.52], // 蹬离后撩小腿、脚尖自然舒展
  [0.72,  -7.5, 15.5,  0.22], // 提膝前摆过胯、脚踝放松
  [0.86,  19.5,  7.0,  0.04], // 展腿前探准备落足
  [1.00,  28.5,  0.0, -0.04],
];

// 舒展自然的侠客漫步轨迹（足底平踏、换步清晰提膝弯踝、蹬离柔顺压掌，彻底告别僵直木棍与翘脚尖！）
const WALK_GAIT_KEYS = [
  [0.00,  16.5,  0.0, -0.02], // 前脚从容落定
  [0.14,   8.2,  0.0,  0.00], // 脚底平贴承重
  [0.34,  -3.2,  0.0,  0.00], // 过中点稳健支撑
  [0.50, -15.8,  1.2,  0.24], // 后脚跟微抬、脚掌蹬离滚动
  [0.66, -11.0,  9.2,  0.30], // 清晰离地屈膝前带、脚踝放松微垂
  [0.82,   4.5,  6.8,  0.10], // 前摆展小腿、脚底逐步回平
  [0.94,  14.2,  1.6,  0.00], // 即将踏地放平
  [1.00,  16.5,  0.0, -0.02],
];

export function sampleGaitFoot(keys, phaseU) {
  const u = ((phaseU % 1) + 1) % 1;
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i], k1 = keys[i + 1];
    if (u >= k0[0] && u <= k1[0]) {
      const t = (u - k0[0]) / Math.max(0.0001, k1[0] - k0[0]);
      const s = t * t * (3 - 2 * t);
      return {
        x: lerp(k0[1], k1[1], s),
        lift: lerp(k0[2], k1[2], s),
        pitch: lerp(k0[3], k1[3], s),
      };
    }
  }
  return { x: keys[0][1], lift: keys[0][2], pitch: keys[0][3] };
}



/** 解析 2-Bone 逆向运动学 */
export function solve2BoneIK(ax, ay, tx, ty, L1, L2, bendSign = 1) {
  const dx = tx - ax;
  const dy = ty - ay;
  const rawDist = Math.hypot(dx, dy) || 0.001;
  const maxReach = (L1 + L2) * 0.996;
  const minReach = Math.abs(L1 - L2) + 1.0;
  const dist = clamp(rawDist, minReach, maxReach);
  const baseAng = Math.atan2(dy, dx);
  const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const a1 = baseAng + bendSign * Math.acos(cosA);
  return {
    jx: ax + Math.cos(a1) * L1,
    jy: ay + Math.sin(a1) * L1,
    ex: ax + (dx / rawDist) * dist,
    ey: ay + (dy / rawDist) * dist,
  };
}

function makeChain(x, y, count, segLen) {
  const nodes = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: x - i * segLen * 0.35, y: y + i * segLen, ox: x - i * segLen * 0.35, oy: y + i * segLen });
  }
  return { nodes, segLen };
}

function stepChain(chain, pinX, pinY, groundY, windX, windY, dt, {
  gravity = 560, damping = 0.915, stiffness = 5, phaseShift = 0,
  segScale = 1.0, minYBelowPin = null, maxY = null,
} = {}) {
  const { nodes } = chain;
  const effSeg = chain.segLen * segScale;
  const floorY = maxY != null ? Math.min(groundY - 3, maxY) : (groundY - 3);
  const dtSq = dt * dt;
  const nowSec = performance.now() * 0.001;
  // 传送/进出室内防衣摆拉丝保护：若挂点瞬移 > 160 px，立即重置整条布链至新坐标（零残余惯性）
  if (Math.hypot(pinX - nodes[0].x, pinY - nodes[0].y) > 160) {
    for (let i = 0; i < nodes.length; i++) {
      const nx = pinX - i * effSeg * 0.22;
      const ny = Math.min(floorY, pinY + i * effSeg * 0.88);
      nodes[i].x = nx;
      nodes[i].y = ny;
      nodes[i].ox = nx;
      nodes[i].oy = ny;
    }
    return;
  }
  nodes[0].x = pinX;
  nodes[0].y = pinY;
  nodes[0].ox = pinX;
  nodes[0].oy = pinY;

  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i];
    const vx = (p.x - p.ox) * damping;
    const vy = (p.y - p.oy) * damping;
    p.ox = p.x;
    p.oy = p.y;
    const fScale = i === 1 ? 0.25 : i === 2 ? 0.55 : 1.0;
    const flutter = Math.sin(nowSec * 5.2 + i * 1.05 + phaseShift) * (18 + i * 10) * fScale;
    p.x += vx + (windX + flutter * 0.40) * dtSq;
    p.y += vy + (gravity + windY + Math.cos(nowSec * 4.0 + i + phaseShift) * 16 * fScale) * dtSq;
  }

  for (let iter = 0; iter < stiffness; iter++) {
    nodes[0].x = pinX;
    nodes[0].y = pinY;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - effSeg) / d;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.30;
        a.y += dy * diff * 0.30;
        b.x -= dx * diff * 0.70;
        b.y -= dy * diff * 0.70;
      }
      if (minYBelowPin != null) {
        const minY = pinY + i * minYBelowPin;
        if (b.y < minY) {
          b.y = minY;
          b.oy = lerp(b.oy, b.y, 0.5);
        }
      }
      if (b.y > floorY) b.y = floorY;
    }
  }
}

/** 在高度 y 处采样单条腿骨骼中心 X（用于衣摆防穿模碰撞约束） */
function legCenterXAtY(hip, knee, foot, y) {
  if (y <= hip.y) return hip.x;
  if (y <= knee.y) {
    const t = clamp((y - hip.y) / Math.max(1, knee.y - hip.y), 0, 1);
    return lerp(hip.x, knee.x, t);
  }
  const t = clamp((y - knee.y) / Math.max(1, foot.y - knee.y), 0, 1);
  return lerp(knee.x, foot.x, t);
}

/** 衣摆与大腿实时防穿模约束：前襟顺贴前腿外侧飘垂、绝不倒穿进大腿；后摆始终顺流于后腿之后 */
function constrainSkirtToLegs(chain, j, f, isFront, groundY, verticalBlend = 0) {
  const { nodes, segLen } = chain;
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 1; i < nodes.length; i++) {
      const p = nodes[i];
      if (verticalBlend > 0.45) {
        // 正/背面视角的衣摆自然垂于双腿之间与胯下，不再被强推到侧面
        const maxDrift = 14 + i * 2.2;
        if (Math.abs(p.x - j.pelvis.x) > maxDrift) {
          p.x = j.pelvis.x + Math.sign(p.x - j.pelvis.x) * maxDrift;
          p.ox = lerp(p.ox, p.x, 0.65);
        }
      } else {
        const nearX = legCenterXAtY(j.hipNear, j.kneeNear, j.footNear, p.y);
        const farX  = legCenterXAtY(j.hipFar,  j.kneeFar,  j.footFar,  p.y);
        if (isFront) {
          const frontLegX = f === 1 ? Math.max(nearX, farX) : Math.min(nearX, farX);
          const minFrontX = frontLegX - f * 0.5;
          if ((p.x - minFrontX) * f < 0) {
            p.x = minFrontX;
            p.ox = lerp(p.ox, p.x, 0.75);
          }
          const maxFrontX = frontLegX + f * (11 + i * 2.5);
          if ((p.x - maxFrontX) * f > 0) {
            p.x = maxFrontX;
          }
        } else {
          const rearLegX = f === 1 ? Math.min(nearX, farX) : Math.max(nearX, farX);
          const maxRearX = rearLegX - f * 3.5;
          if ((p.x - maxRearX) * f > 0) {
            p.x = maxRearX;
            p.ox = lerp(p.ox, p.x, 0.75);
          }
        }
      }
      if (p.y > groundY - 4) p.y = groundY - 4;
    }
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - segLen) / d;
      b.x -= dx * diff;
      b.y -= dy * diff;
      if (b.y > groundY - 4) b.y = groundY - 4;
    }
  }
}

/** 披风三链防交叉/防拧断约束：正/背与斜向采用固定世界水平分离轴（零 180° 翻转奇点），侧面自然垂坠绝不抖动！ */
function enforceCloakCoherence(topChain, midChain, botChain, verticalBlend) {
  const vStrength = clamp((verticalBlend - 0.18) / 0.30, 0, 1);
  const n = Math.min(topChain.nodes.length, midChain.nodes.length, botChain.nodes.length);

  for (let i = 1; i < n; i++) {
    const a = topChain.nodes[i];
    const m = midChain.nodes[i];
    const b = botChain.nodes[i];

    if (vStrength > 0.001) {
      // 正/背面及斜向：严格沿世界水平 X 轴维持右肩(top)与左肩(bot)连续幅宽，绝不因切线过零发生 180° 翻转
      m.x = lerp(m.x, (a.x + b.x) * 0.5, 0.42 * vStrength);
      m.y = lerp(m.y, (a.y + b.y) * 0.5, 0.42 * vStrength);
      m.ox = lerp(m.ox, m.x, 0.50 * vStrength);
      m.oy = lerp(m.oy, m.y, 0.50 * vStrength);

      const dx = a.x - b.x;
      const minWidth = 18 + i * 2.2;
      const maxWidth = 34 + i * 3.8;
      if (dx < minWidth) {
        const push = (minWidth - dx) * 0.5 * vStrength;
        a.x += push;
        b.x -= push;
        a.ox = lerp(a.ox, a.x, 0.85 * vStrength);
        b.ox = lerp(b.ox, b.x, 0.85 * vStrength);
      } else if (dx > maxWidth) {
        const pull = (dx - maxWidth) * 0.35 * vStrength;
        a.x -= pull;
        b.x += pull;
        a.ox = lerp(a.ox, a.x, 0.65 * vStrength);
        b.ox = lerp(b.ox, b.x, 0.65 * vStrength);
      }

      m.x = lerp(m.x, (a.x + b.x) * 0.5, 0.35 * vStrength);
      m.y = lerp(m.y, (a.y + b.y) * 0.5, 0.35 * vStrength);
    } else {
      // 纯侧面态：仅轻柔拉齐中脊，保留三链自然重力差与风力差形成的顺滑水墨飘带，杜绝肩部乱甩！
      m.x = lerp(m.x, (a.x + b.x) * 0.5, 0.16);
      m.y = lerp(m.y, (a.y + b.y) * 0.5, 0.16);
    }
  }
}

export function createSwordsmanRig(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 0.22,
    faceSign: 1,
    depthFacing: 0.22,
    elevation: 0,
    terrainZ: 0,
    airZ: 0,
    elevVisual: 0,
    z: 0,
    vz: 0,
    groundZ: 0,
    jumpPeakZ: 0,
    airborne: false,
    frostBladeTimer: 0,
    lastSafeX: x,
    lastSafeY: y,
    lastSafeElev: 0,
    chasmFallTimer: 0,
    onIce: false,
    inWater: false,
    animState: 'idle', // idle | walk | run | dash | draw_stance | charge_heavy | slash_1 | slash_2 | slash_3 | heavy_cleave | iaido_flash | hurt_recoil | dead
    animTime: 0,
    deathT: 0,
    dashTimer: 0,
    dashDuration: 0.16,
    dashAngle: 0,
    dashStartX: x,
    dashStartY: y,
    blinkTraces: [],
    skills: {
      echoIaido: false,
      doubleBlink: false,
      parryEmber: false,
      ironBreaker: false,
      whetstone: false,
    },
    // 初始台地渐进解锁核心身法（默认全关，随赤沙断驿试炼与击败裴骁依次领悟！）
    abilities: {
      dash: false,
      heavyCharge: false,
      iaido: false,
      shadowBlink: false,
    },
    shadowBlinkCd: 0,
    shadowBlinkEmpowerTimer: 0,
    weaponTier: 0,
    weaponName: '锈铁横刀',
    weaponDmgMult: 0.90,
    weaponPostureMult: 0.92,
    leanAngle: 0,
    crouchBlend: 0,
    crouching: false,
    crouchStanceBlend: 0,
    isStealthSlide: false,
    drawBlend: 0,
    torsoTwist: 0,
    inStealthCover: false,
    inCoverShadow: false,
    stealthBlend: 0,
    throwAnimTimer: 0,
    // Step 3 博弈命架参数
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    staminaRegenDelay: 0,
    coldExposure: 0,
    ziplineRide: null,
    rappelRide: null,
    plungeLeap: null,
    buildVisuals: null,
    inscriptions: null,
    posture: 0,
    maxPosture: 100,
    postureRegenDelay: 0,
    iframes: 0,
    evadeRewarded: false,
    hitFlash: 0,
    // Step 2 & 3 动作与连招/弹反状态
    combat: {
      activeMove: null,
      elapsed: 0,
      bufferedNext: false,
      lungeTriggered: false,
      activeTriggered: false,
      impactTriggered: false,
      didHitEnemy: false,
      hitTargets: new Set(),
      hitPillars: new Set(),
      attackHold: 0,
      charging: false,
      chargeTime: 0,
      chargeReady: false,
      chargeReadySignaled: false,
      wasDrawHeld: false,
      drawHold: 0,
      drawReady: false,
      iaidoCooldown: 0,
      dashCooldown: 0,
      drinkHealed: false,
      guardHeld: false,
      parryWindow: 0,
      riposteWindow: 0,
      emberTimer: 0,
      doubleBlinkWindow: 0,
      doubleBlinkUsed: false,
      echoSlashPending: null,
      iaidoStartX: x,
      iaidoStartY: y,
      comboResetTimer: 0,
      nextComboId: 'slash_1',
      impactBlastTimer: 0,
      plungeDropStartZ: 0,
      fullFrostCharged: false,
    },
    joints: {},
    afterimages: [],
    slashArcs: [],        // 参数化狂草刀光月牙列表
    iaidoBeams: [],       // { x1, y1, x2, y2, life, maxLife }
    activeArc: null,
    // 物理布料链（完整保留 v2.1）
    cloakTop: makeChain(x, y - 96, 7, 14.5),
    cloakMid: makeChain(x, y - 94, 7, 16.0),
    cloakBot: makeChain(x, y - 90, 7, 15.0),
    scarf:    makeChain(x, y - 98, 6, 11.5),
    skirtRear: makeChain(x, y - 62, 5, 10.8),
    skirtFront: makeChain(x, y - 62, 5, 8.6),
    sash:     makeChain(x, y - 62, 6, 10.2),
    tassel:   makeChain(x, y - 58, 5, 7.6),
  };
}

function projectRay(ox, oy, angle, len) {
  return { x: ox + Math.cos(angle) * len, y: oy + Math.sin(angle) * len };
}

/** 将局部面向右角度按 faceSign 镜像到世界角度 */
function mirrorAngle(localAng, f) {
  return f === 1 ? localAng : Math.PI - localAng;
}

/** 外部或连招系统主动触发某一武学招式 */
export function startCombatAction(rig, moveId, { onEffect = null, startProgress = 0 } = {}) {
  const move = COMBAT_MOVES[moveId];
  if (!move) return;
  const c = rig.combat;
  c.activeMove = move;
  c.elapsed = clamp(startProgress, 0, 0.5) * move.duration;
  c.bufferedNext = false;
  c.lungeTriggered = false;
  c.activeTriggered = false;
  c.impactTriggered = false;
  c.didHitEnemy = false;
  c.hitTargets = new Set();
  c.hitPillars = new Set();
  c.charging = false;
  c.parryWindow = 0;
  if (move.isExecution) rig.iframes = Math.max(rig.iframes, move.duration);
  c.chargeTime = 0;
  c.chargeReady = false;
  c.chargeReadySignaled = false;
  c.drawHold = 0;
  c.drawReady = false;
  c.drinkHealed = false;
  c.iaidoStartX = rig.x;
  c.iaidoStartY = rig.y;
  rig.animState = move.id;
  rig.activeArc = null;

  if (move.isHurt) {
    rig.vx = -rig.faceSign * 340;
    onEffect?.({ type: 'hurt', x: rig.x, y: rig.y - 68, hitstop: move.hitstop, shake: move.shake, zoom: move.zoom });
  }
}

/** 主角气血归零进入倒地阵亡态（不再弹回 idle 站立） */
export function triggerHeroDeath(rig, { knockX = 0 } = {}) {
  if (!rig || rig.animState === 'dead') return;
  const c = rig.combat;
  rig.animState = 'dead';
  rig.deathT = 0;
  rig.dashTimer = 0;
  rig.ziplineRide = null;
  rig.rappelRide = null;
  rig.iframes = 0;
  rig.vx = knockX || (-rig.faceSign * 195);
  rig.vy = 0;
  rig.activeArc = null;
  c.activeMove = null;
  c.bufferedNext = false;
  c.charging = false;
  c.chargeTime = 0;
  c.chargeReady = false;
  c.guardHeld = false;
  c.parryWindow = 0;
  c.riposteWindow = 0;
}

export function updateSwordsmanRig(rig, dt, {
  moveX = 0,
  moveY = 0,
  wantRun = true,
  wantCrouch = false,
  wantDraw = false,
  guardPressed = false,
  guardHeld = false,
  attackPressed = false,
  attackHeld = false,
  attackReleased = false,
  triggerDash = false,
  triggerJump = false,
  triggerHurt = false,
  forcedPose = null,
  windStrength = 1.0,
  bounds = { x1: 120, x2: 1160, y1: 240, y2: 640 },
  terrainPhysics = null,
  combatTargets = null,
  lockedTarget = null,
  inCombatNow = false,
  onEffect = null,
} = {}) {
  const mLen = Math.hypot(moveX, moveY);
  const nx = mLen > 0.01 ? moveX / mLen : 0;
  const ny = mLen > 0.01 ? moveY / mLen : 0;
  const c = rig.combat;

  rig.iframes = Math.max(0, rig.iframes - dt);
  rig.hitFlash = Math.max(0, rig.hitFlash - dt);
  rig.frostBladeTimer = Math.max(0, (rig.frostBladeTimer || 0) - dt);
  const terrainZ = getActorTerrainZ(rig, LEGACY_ELEV_UNIT_PX);
  const groundZ = terrainZ * LEGACY_ELEV_UNIT_PX;
  rig.terrainZ = terrainZ;
  rig.groundZ = groundZ;
  if (rig.airZ == null) rig.airZ = Math.max(0, (rig.z ?? groundZ) - groundZ);
  syncActorHeightMirrors(rig, LEGACY_ELEV_UNIT_PX);
  if (rig.vz == null) rig.vz = 0;
  if (rig.chasmFallTimer > 0) rig.chasmFallTimer = Math.max(0, rig.chasmFallTimer - dt);
  rig.throwAnimTimer = Math.max(0, (rig.throwAnimTimer || 0) - dt);
  // 按 Z 键一键切换下蹲静步（再按 Z、疾跑、出刀或暗袭自动起身；受击/空中/出招期间自动暂退蹲姿）
  const prevCrouching = Boolean(rig.crouching);
  const canCrouchNow = !forcedPose && !rig.airborne && !triggerHurt
    && !c.activeMove && !c.charging && rig.animState !== 'draw_stance' && rig.animState !== 'dead'
    && !(wantRun && mLen > 0.01 && rig.dashTimer <= 0);
  rig.crouching = Boolean(wantCrouch && canCrouchNow);
  if (rig.crouching !== prevCrouching && !forcedPose && rig.dashTimer <= 0) {
    onEffect?.({ type: 'crouch_toggle', crouching: rig.crouching, x: rig.x, y: rig.y });
  }
  const crouchActive = Boolean(rig.crouching && !c.activeMove && !c.charging && rig.animState !== 'draw_stance' && rig.animState !== 'dead');
  rig.crouchStanceBlend = lerp(rig.crouchStanceBlend || 0, crouchActive ? 1 : 0, Math.min(1, dt * 13));
  const wantStealthVisual = Boolean(
    (crouchActive || rig.inStealthCover || rig.inCoverShadow)
    && !c.activeMove && !c.charging && rig.animState !== 'run'
    && (rig.animState !== 'dash' || rig.isStealthSlide),
  );
  rig.stealthBlend = lerp(rig.stealthBlend || 0, wantStealthVisual ? 1 : 0, Math.min(1, dt * 10));
  if (rig.postureRegenDelay > 0) rig.postureRegenDelay = Math.max(0, rig.postureRegenDelay - dt);
  else if (rig.posture > 0) rig.posture = Math.max(0, rig.posture - 18 * dt);

  if (rig.maxStamina == null) rig.maxStamina = 100;
  if (rig.stamina == null) rig.stamina = rig.maxStamina;
  if (rig.staminaRegenDelay > 0) {
    rig.staminaRegenDelay = Math.max(0, rig.staminaRegenDelay - dt);
  } else if (rig.animState !== 'run' && !c.charging && rig.dashTimer <= 0) {
    const insc = rig.inscriptions || {};
    const blinkMult = insc.blinkClasp ? 1.25 : 1.0;
    const teaMult = insc.calmTea ? 1.45 : 1.0;
    const coldMult = (rig.coldExposure || 0) > 0.25 && !insc.calmTea ? 0.58 : 1.0;
    rig.stamina = Math.min(rig.maxStamina, rig.stamina + 34 * blinkMult * teaMult * coldMult * dt);
  }

  c.parryWindow = Math.max(0, c.parryWindow - dt);
  c.riposteWindow = Math.max(0, c.riposteWindow - dt);
  c.dashCooldown = Math.max(0, (c.dashCooldown || 0) - dt);
  c.iaidoCooldown = Math.max(0, (c.iaidoCooldown || 0) - dt);
  if (c.emberTimer > 0) c.emberTimer = Math.max(0, c.emberTimer - dt);
  if (c.doubleBlinkWindow > 0) {
    c.doubleBlinkWindow = Math.max(0, c.doubleBlinkWindow - dt);
    if (c.doubleBlinkWindow <= 0) c.doubleBlinkUsed = false;
  }
  // 残锋 · 滞墨双闪：居合一闪穿身线延时引爆二段朱砂余斩！
  if (c.echoSlashPending) {
    c.echoSlashPending.delay -= dt;
    if (c.echoSlashPending.delay <= 0) {
      const ep = c.echoSlashPending;
      c.echoSlashPending = null;
      rig.iaidoBeams.push({
        x1: ep.x1, y1: ep.y1 - 8,
        x2: ep.x2, y2: ep.y2 - 8,
        life: 0.42, maxLife: 0.42,
      });
      onEffect?.({
        type: 'iaido_echo_detonate',
        x1: ep.x1, y1: ep.y1 + 52,
        x2: ep.x2, y2: ep.y2 + 52,
        x: (ep.x1 + ep.x2) * 0.5,
        y: (ep.y1 + ep.y2) * 0.5,
        faceSign: rig.faceSign,
        angle: ep.angle,
        hitstop: 0.045,
        shake: 11,
        zoom: 0.04,
      });
    }
  }
  if (c.comboResetTimer > 0) {
    c.comboResetTimer = Math.max(0, c.comboResetTimer - dt);
    if (c.comboResetTimer === 0) c.nextComboId = 'slash_1';
  }

  // 阵亡倒地态：平滑倒伏并留在原地，绝不切回 idle 站起
  if (rig.animState === 'dead') {
    rig.deathT = Math.min(1, (rig.deathT || 0) + dt * 2.25);
    rig.vx *= Math.pow(0.015, dt);
    rig.vy *= Math.pow(0.015, dt);
    rig.x = clamp(rig.x + rig.vx * dt, bounds.x1, bounds.x2);
    rig.y = clamp(rig.y + rig.vy * dt, bounds.y1, bounds.y2);
    rig.activeArc = null;
    for (let i = rig.slashArcs.length - 1; i >= 0; i--) {
      rig.slashArcs[i].life -= dt;
      if (rig.slashArcs[i].life <= 0) rig.slashArcs.splice(i, 1);
    }
    for (let i = rig.iaidoBeams.length - 1; i >= 0; i--) {
      rig.iaidoBeams[i].life -= dt;
      if (rig.iaidoBeams[i].life <= 0) rig.iaidoBeams.splice(i, 1);
    }
    for (let i = rig.afterimages.length - 1; i >= 0; i--) {
      rig.afterimages[i].life -= dt;
      if (rig.afterimages[i].life <= 0) rig.afterimages.splice(i, 1);
    }
    return;
  }

  // --- 1. 动作输入与战斗状态机 ---
  if (!forcedPose) {
    if (triggerHurt) {
      startCombatAction(rig, 'hurt_recoil', { onEffect });
    }

    // --- 0.5 动态挂索滑行 (ziplineRide / 后续接入定点降索 rappelRide) ---
    if (rig.ziplineRide) {
      const zr = rig.ziplineRide;
      const zip = zr.zip;
      const totalLen = Math.max(1, Math.hypot(zip.x2 - zip.x1, zip.y2 - zip.y1));
      zr.u += (zr.dir * (zr.speed || 680) * dt) / totalLen;
      rig.facing = Math.atan2((zip.y2 - zip.y1) * zr.dir, (zip.x2 - zip.x1) * zr.dir);
      rig.depthFacing = Math.sin(rig.facing);
      if (Math.abs(Math.cos(rig.facing)) > 0.12) rig.faceSign = Math.cos(rig.facing) >= 0 ? 1 : -1;
      const cu = clamp(zr.u, 0, 1);
      rig.x = lerp(zip.x1, zip.x2, cu);
      rig.y = lerp(zip.y1, zip.y2, cu);
      const cableZ = lerp(zip.z1 ?? 54, zip.z2 ?? 54, cu) - Math.sin(cu * Math.PI) * 10;
      setActorAirZ(rig, Math.max(22, cableZ - groundZ), LEGACY_ELEV_UNIT_PX);
      rig.vz = 0;
      rig.airborne = true;
      rig.jumpPeakZ = Math.max(rig.jumpPeakZ || rig.z, rig.z);
      rig.animState = 'jump';
      zr.slideSoundCd = (zr.slideSoundCd || 0) - dt;
      if (zr.slideSoundCd <= 0) {
        zr.slideSoundCd = 0.22;
        onEffect?.({ type: 'zipline_tick', x: rig.x, y: rig.y - rig.z - 52 });
      }
      if (Math.floor(performance.now() * 0.06) % 3 === 0) pushAfterimage(rig, { life: 0.18 });
      if (attackPressed) {
        rig.ziplineRide = null;
        c.plungeDropStartZ = rig.z + 24;
        startCombatAction(rig, 'plunge_cleave', { onEffect });
      } else if (triggerJump) {
        rig.ziplineRide = null;
        rig.vz = 340;
        rig.vx = Math.cos(rig.facing) * 320;
        rig.vy = Math.sin(rig.facing) * 260;
        onEffect?.({ type: 'jump_takeoff', x: rig.x, y: rig.y - rig.z });
      } else if ((zr.dir > 0 && zr.u >= 1) || (zr.dir < 0 && zr.u <= 0)) {
        const destElev = zr.dir > 0 ? (zip.elev2 || 0) : (zip.elev1 || 0);
        rig.ziplineRide = null;
        rig.airZ = 0;
        setActorTerrainZ(rig, destElev, LEGACY_ELEV_UNIT_PX);
        rig.vz = 0;
        rig.airborne = false;
        rig.vx = 0;
        rig.vy = 0;
        rig.animState = 'idle';
        onEffect?.({ type: 'jump_land', x: rig.x, y: rig.y - rig.groundZ, hard: false });
      }
      rig.elevVisual = rig.z;
    } else {

    // P0 商业级 3/4 俯视角目标锁定 + 软吸附 + 弹反自动对准！
    const isValidLockTarget = (en, maxRange = 340) => {
      if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.animState === 'mercy_kneel') return false;
      if (!isCombatHeightCompatible(en, rig, { maxTerrainZDiff: 0.55, maxTotalPxDiff: 28 })) return false;
      const d = Math.hypot(en.x - rig.x, (en.y - rig.y) * 1.12);
      return d >= 8 && d <= maxRange;
    };
    const findSoftTarget = (baseAng) => {
      if (isValidLockTarget(lockedTarget, 340)) return lockedTarget;
      if (!combatTargets || !combatTargets.length) return null;
      const fx = Math.cos(baseAng);
      const fy = Math.sin(baseAng);
      const noDirInput = mLen <= 0.01;
      let best = null;
      let bestScore = -1e9;
      for (const en of combatTargets) {
        if (!isValidLockTarget(en, 230)) continue;
        const dx = en.x - rig.x;
        const dy = en.y - rig.y;
        const dist = Math.hypot(dx, dy * 1.12);
        const dot = (dx * fx + dy * fy) / Math.max(1, Math.hypot(dx, dy));
        // 按方向键时在前方 ±68° 扇区柔顺吸附；不按方向键原地挥刀时自动吸附 170px 内最近威胁敌兵！
        if (!noDirInput && dot < 0.37) continue;
        if (noDirInput && dist > 170 && dot < 0.37) continue;
        const attackingBonus = (en.combat && en.combat.activeMove) ? 42 : 0;
        const combatBonus = en.alertState === 'combat' ? 28 : 0;
        const score = dot * 150 - dist * 0.52 + attackingBonus + combatBonus;
        if (score > bestScore) { bestScore = score; best = en; }
      }
      return best;
    };
    const aimForStrike = () => {
      let baseAng = mLen > 0.01 ? Math.atan2(ny, nx) : rig.facing;
      const tgt = findSoftTarget(baseAng);
      if (tgt) {
        baseAng = Math.atan2(tgt.y - rig.y, tgt.x - rig.x);
        c.softTarget = tgt;
      } else {
        c.softTarget = null;
      }
      rig.facing = baseAng;
      rig.depthFacing = Math.sin(baseAng);
      if (Math.abs(Math.cos(baseAng)) > 0.14) rig.faceSign = Math.cos(baseAng) >= 0 ? 1 : -1;
    };
    // 完美弹反瞬间朝向自吸：自动迎向 245px 内正在出刀的来袭敌兵（或当前锁定目标），杜绝斜角偏几度吃刀！
    const aimForParry = () => {
      let bestThreat = null;
      let bestDist = 245;
      if (combatTargets && combatTargets.length) {
        for (const en of combatTargets) {
          if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown) continue;
          if (!isCombatHeightCompatible(en, rig, { maxTerrainZDiff: 0.55, maxTotalPxDiff: 28 })) continue;
          const mv = en.combat && en.combat.activeMove;
          if (!mv || mv.isHurt || mv.isEvade) continue;
          const d = Math.hypot(en.x - rig.x, (en.y - rig.y) * 1.12);
          if (d < bestDist) { bestDist = d; bestThreat = en; }
        }
      }
      const tgt = bestThreat || (isValidLockTarget(lockedTarget, 340) ? lockedTarget : null);
      if (tgt) {
        const ang = Math.atan2(tgt.y - rig.y, tgt.x - rig.x);
        rig.facing = ang;
        rig.depthFacing = Math.sin(ang);
        if (Math.abs(Math.cos(ang)) > 0.14) rig.faceSign = Math.cos(ang) >= 0 ? 1 : -1;
      }
    };

    const ab = rig.abilities || { dash: true, heavyCharge: true, iaido: true };
    const allowDash = ab.dash !== false;
    const allowHeavyCharge = ab.heavyCharge !== false;
    const allowIaido = ab.iaido !== false;

    // 8 帧（0.15s）全操作输入缓冲：出招收势前微早按下闪避、弹反或攻击绝不吞键！
    if (triggerDash && allowDash) c.dashBuffer = 0.15;
    else if ((c.dashBuffer || 0) > 0) c.dashBuffer = Math.max(0, c.dashBuffer - dt);
    if (guardPressed) c.guardBuffer = 0.15;
    else if ((c.guardBuffer || 0) > 0) c.guardBuffer = Math.max(0, c.guardBuffer - dt);
    if (attackPressed) c.attackBuffer = 0.15;
    else if ((c.attackBuffer || 0) > 0) c.attackBuffer = Math.max(0, c.attackBuffer - dt);

    const effDashTrig = Boolean(allowDash && (triggerDash || (c.dashBuffer || 0) > 0));
    const effGuardTrig = Boolean(guardPressed || (c.guardBuffer || 0) > 0);
    const effAttackTrig = Boolean(attackPressed || (c.attackBuffer || 0) > 0);

    // 命中确认取消（Hit-Confirm Cancel）：刀锋一旦斩中敌身，即可在有效帧尾瞬间衔接弹反、闪避或下段连斩！
    const curMove = c.activeMove;
    const curProg = curMove ? c.elapsed / curMove.duration : 1;
    const hitConfirmed = Boolean(curMove && c.hitTargets && c.hitTargets.size > 0);
    const effCancelAt = curMove
      ? (hitConfirmed ? Math.min(curMove.cancelAt, Math.max(curMove.activeStart + 0.06, curMove.activeEnd * 0.92)) : curMove.cancelAt)
      : 0;
    const canDashCancel = !curMove || curProg >= effCancelAt;
    const airHPre = Math.max(0, (rig.z || 0) - groundZ);

    // V / I 键真 Z 轴纵身跃起（可跃上高台、翻越矮垣与窄涧，空中按 J 派生天降「坠星劈」！）
    if (false && triggerJump && !rig.airborne && airHPre <= 2.5 && canDashCancel && rig.dashTimer <= 0 && (!curMove || !curMove.isExecution)) {
      c.activeMove = null;
      c.charging = false;
      c.guardHeld = false;
      c.parryWindow = 0;
      rig.activeArc = null;
      rig.vz = 465;
      rig.z = groundZ + 2.5;
      rig.airborne = true;
      rig.jumpPeakZ = rig.z;
      if (mLen > 0.01) {
        const jSpd = wantRun ? 356 : 228;
        rig.vx = nx * jSpd;
        rig.vy = ny * jSpd * 0.82;
        rig.facing = Math.atan2(ny, nx);
        rig.depthFacing = ny;
        if (Math.abs(nx) > 0.12) rig.faceSign = nx > 0 ? 1 : -1;
      }
      rig.animState = 'jump';
      onEffect?.({
        type: 'jump_takeoff',
        x: rig.x,
        y: rig.y - groundZ,
        inWater: Boolean(terrainPhysics && terrainPhysics.inWater),
        onIce: Boolean(terrainPhysics && terrainPhysics.onIce),
        onBridge: Boolean(terrainPhysics && terrainPhysics.onBridge),
        deckSurface: terrainPhysics ? (terrainPhysics.deckSurface || null) : null,
        basinId: terrainPhysics ? (terrainPhysics.basinId || null) : null,
      });
      pushAfterimage(rig, { life: 0.22 });
    }

    // 完美弹反（L / F 按下即开 0.24s 弹反窗；起手未挥出、饮酒后段或命中确认后均可瞬断架刀，手感极度跟手！）
    const canGuardCancel = !curMove || curProg >= effCancelAt || curProg < curMove.activeStart || Boolean(curMove.isDrink);
    const effParryWin = (rig.skills && rig.skills.parryEmber) ? 0.30 : 0.24;
    if (effGuardTrig && canGuardCancel && rig.dashTimer <= 0) {
      c.guardBuffer = 0;
      c.activeMove = null;
      c.charging = false;
      c.drawHold = 0;
      c.drawReady = false;
      rig.activeArc = null;
      aimForParry();
      c.parryWindow = effParryWin;
      c.guardHeld = true;
      rig.animState = 'guard';
    }
    c.guardHeld = Boolean(guardHeld && !c.activeMove && !c.charging && rig.dashTimer <= 0);

    // 残锋 · 踏墨二段掠：允许在首次瞬移后段或 0.45s 内再按 Space 二次折向掠影！
    // 平衡校正：无敌帧严格贴合瞬移本体时长，普通瞬移设 0.34s 收势间隔，彻底杜绝连按 Space 无限无敌！
    const canDoubleBlinkNow = Boolean(
      rig.skills && rig.skills.doubleBlink && !c.doubleBlinkUsed
      && ((rig.dashTimer > 0 && rig.dashTimer <= 0.065) || (rig.dashTimer <= 0 && c.doubleBlinkWindow > 0))
    );
    const canNormalDash = rig.dashTimer <= 0 && (c.dashCooldown || 0) <= 0;
    const canDashCancelDrink = canDashCancel || Boolean(curMove && curMove.isDrink);
    if (effDashTrig && canDashCancelDrink && (canNormalDash || canDoubleBlinkNow)) {
      c.dashBuffer = 0;
      const isSecondBlink = canDoubleBlinkNow && (rig.dashTimer > 0 || c.doubleBlinkWindow > 0);
      const silentSlide = Boolean(rig.crouching && !isSecondBlink);
      rig.isStealthSlide = silentSlide;
      if (!silentSlide) rig.crouching = false;
      c.activeMove = null;
      c.charging = false;
      c.drawHold = 0;
      c.drawReady = false;
      c.guardHeld = false;
      c.parryWindow = 0;
      rig.activeArc = null;
      rig.dashDuration = silentSlide ? 0.15 : (isSecondBlink ? 0.14 : 0.16);
      rig.dashTimer = rig.dashDuration;
      rig.iframes = silentSlide ? 0.12 : (isSecondBlink ? 0.14 : 0.16);
      rig.evadeRewarded = false;
      const blinkCdMul = (rig.inscriptions && rig.inscriptions.blinkClasp) ? 0.78 : 1.0;
      if (isSecondBlink) {
        c.doubleBlinkUsed = true;
        c.doubleBlinkWindow = 0;
        c.dashCooldown = 0.46 * blinkCdMul;
      } else {
        c.dashCooldown = 0.34 * blinkCdMul;
        if (rig.skills && rig.skills.doubleBlink) {
          c.doubleBlinkUsed = false;
          c.doubleBlinkWindow = 0.46;
        }
      }
      rig.dashAngle = mLen > 0.01 ? Math.atan2(ny, nx) : rig.facing;
      rig.dashStartX = rig.x;
      rig.dashStartY = rig.y;
      if (mLen > 0.01) {
        rig.facing = rig.dashAngle;
        rig.depthFacing = ny;
        if (Math.abs(nx) > 0.12) rig.faceSign = nx > 0 ? 1 : -1;
      }
      rig.animState = 'dash';
      rig.animTime = 0;
      onEffect?.({
        type: 'dash',
        x: rig.x,
        y: rig.y,
        angle: rig.dashAngle,
        doubleBlink: isSecondBlink,
        silent: silentSlide,
        inWater: Boolean(terrainPhysics && terrainPhysics.inWater),
        onIce: Boolean(terrainPhysics && terrainPhysics.onIce),
        onBridge: Boolean(terrainPhysics && terrainPhysics.onBridge),
        deckSurface: terrainPhysics ? (terrainPhysics.deckSurface || null) : null,
        basinId: terrainPhysics ? (terrainPhysics.basinId || null) : null,
      });
      // 基础 Space 垫步侧闪保持扎实武侠身法（不化虚影、不拉瞬移墨带；华丽墨影瞬移专属琴魔传承「逐影瞬移」！）
      if (isSecondBlink) {
        pushAfterimage(rig, { isDeparture: false, life: 0.16 });
      }
    }

    // K 键松开：需入鞘蓄势满 0.24s（鞘锁清鸣闪光）后松开方能爆发「穿身一闪」，并附 1.1s 纳刀冷却，杜绝单帧连点刷居合！
    const IAIDO_READY_TIME = 0.24;
    if (allowIaido && c.wasDrawHeld && !wantDraw && rig.animState === 'draw_stance' && !c.activeMove) {
      if (c.drawReady) {
        aimForStrike();
        startCombatAction(rig, 'iaido_flash', { onEffect });
        c.iaidoCooldown = 1.10;
        if (rig.inscriptions && rig.inscriptions.iaidoClasp) {
          rig.iframes = Math.max(rig.iframes, 0.34);
        }
        c.iaidoStartX = rig.x;
        c.iaidoStartY = rig.y - 58;
      } else {
        rig.animState = 'idle';
      }
      c.drawHold = 0;
      c.drawReady = false;
    }
    if (!wantDraw || rig.animState !== 'draw_stance') {
      c.drawHold = 0;
      c.drawReady = false;
    }
    c.wasDrawHeld = wantDraw;

    // J 键连段 / 长按蓄力崩山斩 / 空中坠星跳劈
    if (attackHeld) c.attackHold += dt;
    else c.attackHold = 0;

    const airHNow = Math.max(0, (rig.z || 0) - groundZ);
    if (attackPressed && airHNow >= 16 && (!c.activeMove || !c.activeMove.isPlunge)) {
      if (mLen > 0.01) {
        rig.facing = Math.atan2(ny, nx);
        rig.depthFacing = ny;
        if (Math.abs(nx) > 0.12) rig.faceSign = nx > 0 ? 1 : -1;
      }
      rig.dashTimer = 0;
      c.guardHeld = false;
      c.plungeDropStartZ = Math.max(rig.jumpPeakZ || rig.z, rig.z);
      startCombatAction(rig, 'plunge_cleave', { onEffect });
    }

    if (c.activeMove || rig.dashTimer > 0 || c.guardHeld) {
      rig.windstrideHold = 0;
      rig.windstrideBlend = 0;
    }
    if (c.activeMove) {
      const move = c.activeMove;
      if (effAttackTrig && move.nextCombo && curProg >= 0.14) {
        c.bufferedNext = true;
        c.attackBuffer = 0;
      }
      c.elapsed += dt;
      // 空中坠星劈：高崖跃下尚未触地前锁在俯冲帧，触地瞬间无缝切入裂地顿势！
      if (move.isPlunge && ((rig.plungeLeap && !rig.plungeLeap.impacted) || (!rig.plungeLeap && (rig.z || 0) > groundZ + 1.5)) && c.elapsed > move.duration * 0.41) {
        c.elapsed = move.duration * 0.41;
      }
      const p = c.elapsed / move.duration;

      // 1) 独立的踏步/跃步冲刺窗口（在劈落触地之前彻底急刹，杜绝滑冰把特效甩在身后！）
      const lStart = move.lungeStart ?? move.activeStart;
      const lEnd   = move.lungeEnd ?? move.activeEnd;
      // 饮酒回气特殊节拍：允许缓慢移步，中段 healAt 完成回血并消耗葫芦，受击前可闪避取消！
      if (move.isDrink) {
        rig.vx = lerp(rig.vx, nx * 92, Math.min(1, dt * 10));
        rig.vy = lerp(rig.vy, ny * 68, Math.min(1, dt * 10));
        if (!c.drinkHealed && p >= (move.healAt || 0.56)) {
          c.drinkHealed = true;
          onEffect?.({ type: 'drink_gourd_complete', x: rig.x, y: rig.y - 42 });
        }
      } else if (p >= lStart && p <= lEnd) {
        const lu = clamp((p - lStart) / Math.max(0.01, lEnd - lStart), 0, 1);
        const speedCurve = move.isIaido ? (1.15 - lu * 0.35) : Math.sin(lu * Math.PI * 0.85 + 0.15);
        if (!c.lungeTriggered) {
          c.lungeTriggered = true;
          if (move.isIaido) {
            c.iaidoStartX = rig.x;
            c.iaidoStartY = rig.y - 62;
          }
        }
        const lungeDirX = Math.cos(rig.facing);
        const lungeDirY = Math.sin(rig.facing);
        // 防穿模贴脸刹停：若正前方 58px 内已有锁定敌兵（非穿身居合），收束前冲惯性稳停在最佳劈砍甜点距离！
        let lungeBrake = 1.0;
        if (!move.isIaido && c.softTarget && c.softTarget.animState !== 'dead') {
          const td = Math.hypot(c.softTarget.x - rig.x, (c.softTarget.y - rig.y) * 1.12);
          if (td < 58) lungeBrake = 0.22;
          else if (td < 84) lungeBrake = lerp(0.28, 1.0, (td - 58) / 26);
        }
        rig.vx = lungeDirX * move.lungeSpeed * speedCurve * lungeBrake;
        rig.vy = lungeDirY * move.lungeSpeed * speedCurve * 0.78 * lungeBrake + ny * (move.isIaido ? 45 : 40);
        if (move.isIaido || move.heavy) {
          if (Math.floor(c.elapsed * 60) % 2 === 0) pushAfterimage(rig);
        }
      } else {
        // 落地即刻狠刹，重心钉死地面
        rig.vx *= Math.pow(0.0005, dt);
        rig.vy *= Math.pow(0.0005, dt);
      }

      // 2) 挥刀爆发反馈（轻斩/居合起爆；重劈把主顿帧留给真正的砸地触地帧！）
      if (p >= move.activeStart && p <= move.activeEnd) {
        if (!c.activeTriggered) {
          c.activeTriggered = true;
          onEffect?.({
            type: move.isIaido ? 'iaido_burst' : move.heavy ? 'slash_heavy_whoosh' : 'slash_light',
            x: rig.x + Math.cos(rig.facing) * 62,
            y: rig.y - 62 + Math.sin(rig.facing) * 32,
            faceSign: rig.faceSign,
            angle: rig.facing,
            hitstop: move.groundImpactAt ? 0 : move.hitstop,
            shake: move.groundImpactAt ? move.shake * 0.25 : move.shake,
            zoom: move.groundImpactAt ? move.zoom * 0.35 : move.zoom,
          });
        }
      }

      // 居合一闪全向 2D 穿身线落笔（若已悟「滞墨双闪」，0.30s 后原路径引爆二段朱砂余斩！）
      if (move.isIaido && c.activeTriggered && p > move.activeEnd && !c.impactTriggered) {
        c.impactTriggered = true;
        const iDirX = Math.cos(rig.facing);
        const iDirY = Math.sin(rig.facing);
        const bx1 = c.iaidoStartX - iDirX * 14;
        const by1 = c.iaidoStartY - iDirY * 10;
        const bx2 = rig.x + iDirX * 42;
        const by2 = rig.y - 56 + iDirY * 28;
        rig.iaidoBeams.push({
          x1: bx1, y1: by1,
          x2: bx2, y2: by2,
          life: 0.56,
          maxLife: 0.56,
        });
        if (rig.skills && rig.skills.echoIaido) {
          c.echoSlashPending = {
            x1: bx1, y1: by1, x2: bx2, y2: by2,
            angle: rig.facing,
            delay: 0.30,
          };
        }
      }

      // 缓冲连段切换、长按无缝转崩山蓄力、或结束动作
      const comboCancelAt = hitConfirmed ? Math.min(move.cancelAt, Math.max(move.activeEnd * 0.90, 0.36)) : move.cancelAt;
      if (c.bufferedNext && move.nextCombo && p >= comboCancelAt) {
        aimForStrike();
        startCombatAction(rig, move.nextCombo, { onEffect });
      } else if (allowHeavyCharge && !c.bufferedNext && attackHeld && c.attackHold >= 0.18 && (move.id === 'slash_1' || move.id === 'slash_2') && p >= Math.min(comboCancelAt, 0.42)) {
        // 长按 J 不断手：从轻斩收势直接无缝转入崩山蓄力（承接已按住时间，极大缩短无谓等待！）
        c.activeMove = null;
        rig.activeArc = null;
        c.charging = true;
        c.chargeTime = 0.16;
        c.chargeReady = false;
        c.chargeReadySignaled = false;
        rig.animState = 'charge_heavy';
      } else if (timerExpired(c.elapsed, move.duration)) {
        c.nextComboId = move.nextCombo || 'slash_1';
        c.comboResetTimer = move.nextCombo ? 0.55 : 0;
        c.activeMove = null;
        rig.activeArc = null;
        rig.animState = 'idle';
      }
    } else if (c.charging) {
      const effChargeReady = (rig.skills && rig.skills.ironBreaker) ? (CHARGE_READY * 0.74) : CHARGE_READY;
      c.chargeTime += dt;
      // 蓄力不再扣内息，专注地面立回与蓄力时机
      c.chargeReady = c.chargeTime >= effChargeReady;
      if (c.chargeReady && !c.chargeReadySignaled) {
        c.chargeReadySignaled = true;
        onEffect?.({ type: 'charge_ready', x: rig.x, y: rig.y - 64 });
      }
      rig.animState = 'charge_heavy';
      rig.vx = lerp(rig.vx, nx * 82, Math.min(1, dt * 10));
      rig.vy = lerp(rig.vy, ny * 50, Math.min(1, dt * 10));
      if (!attackHeld || attackReleased || c.chargeTime >= 1.35) {
        aimForStrike();
        if (c.chargeReady) {
          c.fullFrostCharged = c.chargeTime >= 0.46;
          // 满蓄崩山斩专注架势博弈
          startCombatAction(rig, 'heavy_cleave', { onEffect, startProgress: 0.16 });
        } else {
          c.fullFrostCharged = false;
          startCombatAction(rig, c.nextComboId, { onEffect });
        }
      }
    } else if (rig.dashTimer > 0) {
      const dur = rig.dashDuration || 0.16;
      rig.dashTimer = Math.max(0, rig.dashTimer - dt);
      const u = clamp(1 - rig.dashTimer / dur, 0, 1);
      // 扎实武侠垫步曲线：蹬地疾步侧闪、落脚稳刹收势（与琴魔「逐影瞬移」彻底区隔！）
      const burstCurve = u < 0.78
        ? (1.16 * Math.sin((u / 0.78) * Math.PI * 0.85 + 0.15))
        : (0.26 * (1 - (u - 0.78) / 0.22));
      const dashAttire = rig.attireSpec || getHeroAttireSpec(rig.attireId);
      const dashMult = (dashAttire && dashAttire.dashSpeedMult) ? dashAttire.dashSpeedMult : 1.0;
      const spd = (rig.isStealthSlide ? 640 : 880) * dashMult * burstCurve;
      rig.vx = Math.cos(rig.dashAngle) * spd;
      rig.vy = Math.sin(rig.dashAngle) * spd * 0.84;
      const curTrace = rig.blinkTraces[rig.blinkTraces.length - 1];
      if (curTrace && curTrace.active) {
        curTrace.x2 = rig.x;
        curTrace.y2 = rig.y;
        curTrace.life = curTrace.maxLife;
      }
      if (effAttackTrig) {
        c.attackBuffer = 0;
        rig.dashTimer = 0;
        rig.crouching = false;
        rig.isStealthSlide = false;
        if (curTrace) curTrace.active = false;
        aimForStrike();
        startCombatAction(rig, 'slash_1', { onEffect });
      } else if (rig.dashTimer <= 0) {
        if (curTrace) curTrace.active = false;
        rig.isStealthSlide = false;
        rig.vx *= 0.25;
        rig.vy *= 0.25;
        rig.animState = mLen > 0.01 ? (wantRun && !rig.crouching ? 'run' : 'walk') : 'idle';
      }
    } else if (effAttackTrig) {
      c.attackBuffer = 0;
      rig.crouching = false;
      aimForStrike();
      c.guardHeld = false;
      if (c.riposteWindow > 0) {
        c.riposteWindow = 0;
        startCombatAction(rig, 'parry_riposte', { onEffect });
      } else {
        startCombatAction(rig, c.nextComboId, { onEffect });
      }
    } else if (c.guardHeld || c.parryWindow > 0) {
      rig.animState = 'guard';
      rig.vx = lerp(rig.vx, nx * 85, Math.min(1, dt * 12));
      rig.vy = lerp(rig.vy, ny * 52, Math.min(1, dt * 12));
    } else if (allowHeavyCharge && attackHeld && c.attackHold >= 0.14) {
      c.charging = true;
      c.chargeTime = 0.10;
      c.chargeReady = false;
      c.chargeReadySignaled = false;
      rig.animState = 'charge_heavy';
    } else if (allowIaido && wantDraw && (c.iaidoCooldown || 0) <= 0) {
      rig.crouching = false;
      rig.animState = 'draw_stance';
      c.drawHold = (c.drawHold || 0) + dt;
      if (c.drawHold >= IAIDO_READY_TIME && !c.drawReady) {
        c.drawReady = true;
        onEffect?.({ type: 'iaido_ready', x: rig.x, y: rig.y - 54 });
      }
      rig.vx *= Math.pow(0.06, dt);
      rig.vy *= Math.pow(0.06, dt);
    } else if (mLen > 0.01) {
      // WASD 默认稳健侠客游历步速(185)；按住 Shift 消耗内息加速疾跑(348)；影雾扣在苇丛/暗渠提速且免涉水减速！
      const isAir = rig.airborne || (rig.z || 0) > groundZ + 2;
      const canSprint = Boolean(wantRun);
      if (canSprint) rig.crouching = false;
      const insc = rig.inscriptions || {};
      let speedMult = isAir ? 1.04 : ((terrainPhysics && terrainPhysics.speedMult) || 1.0);
      const attireSp = rig.attireSpec || getHeroAttireSpec(rig.attireId);
      if (attireSp && attireSp.noWaterDrag && terrainPhysics && terrainPhysics.inWater) {
        // 蛟龙鳞甲：涉水全免阻滞，如履平地！
        speedMult = Math.max(speedMult, 1.08);
      }
      if (insc.mistClasp) {
        if (terrainPhysics && terrainPhysics.inWater) speedMult = Math.max(speedMult, 1.0);
        if (rig.inStealthCover || (terrainPhysics && terrainPhysics.inDarkZone)) speedMult *= 1.26;
      }
      if ((rig.vineSnareTimer || 0) > 0) {
        rig.vineSnareTimer = Math.max(0, rig.vineSnareTimer - dt);
        speedMult *= 0.64;
      }
      // 霜骨绝壁 / 苍茫草原西风带 & 动态强风力学（零滑步）：逆风受阻、顺风提速；穿「逐风牧野装」免逆风且顺风疾驰翻倍！
      if (terrainPhysics && terrainPhysics.galeStrength > 0.05) {
        const gs = terrainPhysics.galeStrength;
        const gDirX = terrainPhysics.galeDirX ?? -1;
        const gDirY = terrainPhysics.galeDirY ?? 0;
        const align = nx * gDirX + ny * gDirY; // +1 顺风，-1 逆风
        const hasGaleMastery = Boolean(rig.skills && rig.skills.galeBlade);
        const hasWindAttire = Boolean(attireSp && attireSp.windMastery);
        if (align < -0.15) {
          const headPenalty = hasWindAttire ? 0.0 : (hasGaleMastery ? 0.14 : 0.42);
          speedMult *= (1 - headPenalty * gs * Math.min(1, -align));
        } else if (align > 0.15) {
          const tailBonus = hasWindAttire ? 0.34 : 0.18;
          speedMult *= (1 + tailBonus * gs * Math.min(1, align));
        }
      }
      // P2 脱战「踏风疾行」：非战斗状态持续疾跑满 1.35s（着逐风牧野装仅需 ~0.73s！）平滑提速，大地图跑图酣畅！
      if (canSprint && !inCombatNow && !isAir && !rig.crouching) {
        const wsRamp = (attireSp && attireSp.windStrideRampMult) ? attireSp.windStrideRampMult : 1.0;
        rig.windstrideHold = (rig.windstrideHold || 0) + dt * wsRamp;
        const targetWs = rig.windstrideHold >= 1.35 ? 1.0 : 0.0;
        rig.windstrideBlend = lerp(rig.windstrideBlend || 0, targetWs, Math.min(1, dt * 4.5));
        if ((rig.windstrideBlend || 0) > 0.55 && Math.floor(rig.animTime * 16) !== rig._lastWsAfterT) {
          rig._lastWsAfterT = Math.floor(rig.animTime * 16);
          pushAfterimage(rig, { life: 0.16 });
        }
      } else {
        rig.windstrideHold = 0;
        rig.windstrideBlend = lerp(rig.windstrideBlend || 0, 0, Math.min(1, dt * 8.0));
      }
      const wsBonus = (rig.windstrideBlend || 0) * 162; // 348 -> 510 px/s (+46%)
      const moveFriction = isAir ? 8.5 : ((terrainPhysics && terrainPhysics.accel) || 14);
      const baseMoveSpd = canSprint ? (348 + wsBonus) : (isAir ? 215 : (rig.crouching ? 112 : 185));
      const spd = baseMoveSpd * speedMult;
      rig.vx = lerp(rig.vx, nx * spd, Math.min(1, dt * moveFriction));
      rig.vy = lerp(rig.vy, ny * spd * 0.80, Math.min(1, dt * moveFriction));
      rig.animState = isAir ? 'jump' : (canSprint ? 'run' : 'walk');
    } else {
      rig.windstrideHold = 0;
      rig.windstrideBlend = lerp(rig.windstrideBlend || 0, 0, Math.min(1, dt * 8.0));
      const isAir = rig.airborne || (rig.z || 0) > groundZ + 2;
      const stopFriction = isAir ? 3.5 : ((terrainPhysics && terrainPhysics.decel) || 14);
      rig.vx = lerp(rig.vx, 0, Math.min(1, dt * stopFriction));
      rig.vy = lerp(rig.vy, 0, Math.min(1, dt * stopFriction));
      rig.animState = isAir ? 'jump' : 'idle';
    }

    // 显式锁定立回朝向：非疾跑、非瞬移、非出招状态下自动面朝锁定目标，实现商业动作级环步绕打！
    if (lockedTarget && !c.activeMove && rig.dashTimer <= 0 && rig.animState !== 'run' && isValidLockTarget(lockedTarget, 620)) {
      const lockAng = Math.atan2(lockedTarget.y - rig.y, lockedTarget.x - rig.x);
      rig.facing = lockAng;
      rig.depthFacing = Math.sin(lockAng);
      if (Math.abs(Math.cos(lockAng)) > 0.14) rig.faceSign = Math.cos(lockAng) >= 0 ? 1 : -1;
    }

    // --- 真 Z 轴高度积分（airZ 独立于 terrainZ 积分，统一回写 z = terrainZ * UNIT + airZ） ---
    if (rig.plungeLeap) {
      // 高台天降暗杀抛物线由 frameLoop 连续插值驱动，此处不覆写 airZ
    } else if (c.activeMove && c.activeMove.isPlunge) {
      const pPlunge = c.elapsed / c.activeMove.duration;
      if (pPlunge < 0.15) {
        rig.vz = 52;
        setActorAirZ(rig, getActorAirZ(rig) + rig.vz * dt, LEGACY_ELEV_UNIT_PX);
        rig.jumpPeakZ = Math.max(rig.jumpPeakZ || rig.z, rig.z);
        rig.airborne = true;
      } else if (getActorAirZ(rig) > 1.0) {
        rig.vz = -1240;
        setActorAirZ(rig, Math.max(0, getActorAirZ(rig) + rig.vz * dt), LEGACY_ELEV_UNIT_PX);
        rig.airborne = true;
        if (Math.floor(c.elapsed * 60) % 2 === 0) pushAfterimage(rig, { life: 0.24 });
        if (rig.airZ <= 0.5) {
          setActorAirZ(rig, 0, LEGACY_ELEV_UNIT_PX);
          rig.vz = 0;
          rig.airborne = false;
          c.elapsed = Math.max(c.elapsed, c.activeMove.duration * 0.45);
        }
      } else {
        setActorAirZ(rig, 0, LEGACY_ELEV_UNIT_PX);
        rig.vz = 0;
        rig.airborne = false;
      }
    } else if (rig.airborne || getActorAirZ(rig) > 0.5 || (rig.vz || 0) > 1) {
      rig.airborne = true;
      if (rig.dashTimer > 0) {
        // 空中墨影掠跃：瞬移期间暂缓下坠，凌空横渡宽阔断崖！
        rig.vz = Math.max(rig.vz || 0, -16);
      } else {
        rig.vz = (rig.vz || 0) - 1280 * dt;
      }
      const nextAirZ = getActorAirZ(rig) + rig.vz * dt;
      setActorAirZ(rig, Math.max(0, nextAirZ), LEGACY_ELEV_UNIT_PX);
      rig.jumpPeakZ = Math.max(rig.jumpPeakZ || rig.z, rig.z);
      if (nextAirZ <= 0 && rig.vz <= 0) {
        const dropH = (rig.jumpPeakZ || groundZ) - groundZ;
        setActorAirZ(rig, 0, LEGACY_ELEV_UNIT_PX);
        rig.vz = 0;
        rig.airborne = false;
        rig.jumpPeakZ = groundZ;
        if (rig.animState === 'jump') {
          rig.animState = mLen > 0.01 ? (wantRun ? 'run' : 'walk') : 'idle';
        }
        if (dropH > 14) {
          onEffect?.({
            type: 'jump_land',
            x: rig.x,
            y: rig.y - groundZ,
            hard: dropH > 54,
            inWater: Boolean(terrainPhysics && terrainPhysics.inWater),
            onIce: Boolean(terrainPhysics && terrainPhysics.onIce),
            onBridge: Boolean(terrainPhysics && terrainPhysics.onBridge),
            deckSurface: terrainPhysics ? (terrainPhysics.deckSurface || null) : null,
            basinId: terrainPhysics ? (terrainPhysics.basinId || null) : null,
          });
        }
      }
    } else {
      setActorAirZ(rig, 0, LEGACY_ELEV_UNIT_PX);
      rig.vz = 0;
      rig.airborne = false;
      rig.jumpPeakZ = groundZ;
    }
    rig.elevVisual = rig.z;
    } // end non-zipline branch

    const prevX = rig.x;
    const prevY = rig.y;
    const nextX = rig.x + rig.vx * dt;
    const nextY = rig.y + rig.vy * dt;
    rig.x = clamp(nextX, bounds.x1, bounds.x2);
    rig.y = clamp(nextY, bounds.y1, bounds.y2);
    if (rig.x !== nextX) rig.vx = 0;
    if (rig.y !== nextY) rig.vy = 0;
    if ((rig.animState === 'run' || rig.animState === 'walk') && dt > 0.0001) {
      const actualSpd = Math.hypot(rig.x - prevX, rig.y - prevY) / dt;
      if (actualSpd < 18) {
        rig.animState = 'idle';
      }
    }
  } else {
    // 定姿展示模式（idle / walk / run / dash / draw_stance）
    c.activeMove = null;
    c.charging = false;
    rig.activeArc = null;
    rig.animState = forcedPose;
    rig.vx = forcedPose === 'run' ? rig.faceSign * 280
      : forcedPose === 'walk' ? rig.faceSign * 115
      : forcedPose === 'dash' ? rig.faceSign * 580 : 0;
    rig.vy = 0;
    if (forcedPose === 'dash' && Math.floor(rig.animTime * 60) % 4 === 0) pushAfterimage(rig);
  }

  // 纯键盘 3/4 俯视角八向朝向控制：松手稳稳保留上/下/斜向朝向（不再自动扭回横板侧身！）
  if (!forcedPose && !c.activeMove) {
    if (mLen > 0.01) {
      const targetAng = Math.atan2(ny, nx);
      let diff = targetAng - rig.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.facing += diff * Math.min(1, dt * 18);
      if (Math.abs(nx) > 0.12) rig.faceSign = nx > 0 ? 1 : -1;
      rig.depthFacing = lerp(rig.depthFacing, ny, Math.min(1, dt * 13));
    } else {
      // 停步时保持最后朝向，仅在几乎纯横向时温和收敛到稳定角度
      const keepDepth = Math.abs(rig.depthFacing) > 0.35 ? rig.depthFacing : lerp(rig.depthFacing, 0.12, Math.min(1, dt * 4));
      rig.depthFacing = keepDepth;
    }
  }

  const rate = rig.animState === 'run' ? 11.0
    : rig.animState === 'walk' ? (rig.crouching ? 5.2 : 7.2)
    : rig.animState === 'dash' ? 14.0 : 2.1;
  rig.animTime += dt * rate;
  const ph = rig.animTime;
  const gaitU = (ph / (Math.PI * 2));
  const f = rig.faceSign;

  // 步态接地脚步声节拍（对齐足底平贴落点相位 u≈0.04/0.54 + 左右脚交替 + 疾跑急停轻刹 + 完整地形材质透传！）
  if (rig._stopSoundCd > 0) rig._stopSoundCd = Math.max(0, rig._stopSoundCd - dt);
  const groundedNow = !rig.airborne && (rig.z || 0) <= groundZ + 2;
  if (!forcedPose && !c.activeMove && rig.animState === 'run' && groundedNow && !rig.crouching) {
    rig._runHoldTime = (rig._runHoldTime || 0) + dt;
  } else {
    if (!forcedPose && !c.activeMove && rig.animState === 'idle' && groundedNow && (rig._runHoldTime || 0) >= 0.28 && (rig._stopSoundCd || 0) <= 0) {
      rig._stopSoundCd = 0.45;
      onEffect?.({
        type: 'move_stop',
        x: rig.x,
        y: rig.y,
        inWater: Boolean(terrainPhysics && terrainPhysics.inWater),
        onIce: Boolean(terrainPhysics && terrainPhysics.onIce),
        onBridge: Boolean(terrainPhysics && terrainPhysics.onBridge),
        deckSurface: terrainPhysics ? (terrainPhysics.deckSurface || null) : null,
        basinId: terrainPhysics ? (terrainPhysics.basinId || null) : null,
      });
    }
    rig._runHoldTime = 0;
  }
  const stepPhaseIdx = Math.floor((gaitU - 0.04) * 2);
  if (!forcedPose && !c.activeMove && (rig.animState === 'walk' || rig.animState === 'run') && groundedNow) {
    if (stepPhaseIdx !== rig._lastStepIdx) {
      rig._lastStepIdx = stepPhaseIdx;
      onEffect?.({
        type: 'footstep',
        x: rig.x,
        y: rig.y,
        run: rig.animState === 'run' && !rig.crouching,
        stealth: Boolean(rig.crouching),
        foot: (stepPhaseIdx & 1) === 0 ? 'left' : 'right',
        inWater: Boolean(terrainPhysics && terrainPhysics.inWater),
        onIce: Boolean(terrainPhysics && terrainPhysics.onIce),
        onBridge: Boolean(terrainPhysics && terrainPhysics.onBridge),
        deckSurface: terrainPhysics ? (terrainPhysics.deckSurface || null) : null,
        basinId: terrainPhysics ? (terrainPhysics.basinId || null) : null,
      });
    }
  } else {
    rig._lastStepIdx = stepPhaseIdx;
  }

  // --- 2. 采样当前帧骨骼姿态（战斗关键帧 or 基础身法） ---
  const combatPose = c.activeMove
    ? sampleCombatPose(c.activeMove, c.elapsed / c.activeMove.duration)
    : c.charging
      ? sampleChargeHeavyPose(c.chargeTime, CHARGE_READY)
      : (rig.animState === 'guard' ? sampleHeroGuardPose(c.parryWindow > 0) : null);

  if (combatPose) {
    rig.leanAngle = combatPose.lean;
    rig.crouchBlend = combatPose.crouch;
    rig.torsoTwist = combatPose.twist;
    rig.drawBlend = combatPose.sheathed ? 1 : 0;
  } else {
    const cBlend = rig.crouchStanceBlend || 0;
    const targetLean = rig.animState === 'dash' ? (rig.isStealthSlide ? 0.48 : 0.54)
      : rig.animState === 'jump' ? (rig.vz > 40 ? 0.24 : 0.16)
      : rig.animState === 'run' ? 0.30
      : rig.animState === 'draw_stance' ? 0.25
      : rig.animState === 'walk' ? (0.035 + cBlend * 0.28)
      : (0.02 + cBlend * 0.24);
    const galeBrace = (terrainPhysics && terrainPhysics.galeStrength > 0.28 && !(rig.skills && rig.skills.galeBlade))
      ? terrainPhysics.galeStrength : 0;
    const targetCrouch = rig.animState === 'dash' ? (rig.isStealthSlide ? 21.5 : 13.5)
      : rig.animState === 'jump' ? (rig.vz > 40 ? 6.0 : 3.0)
      : rig.animState === 'draw_stance' ? 15
      : rig.animState === 'run' ? (4.8 + galeBrace * 3.5)
      : rig.animState === 'walk' ? (cBlend * 18.5 + galeBrace * 1.4)
      : (cBlend * 18.0 + galeBrace * 1.8);
    let targetTwist = 0;
    if (rig.animState === 'run' || rig.animState === 'walk') {
      const gKeys = rig.animState === 'run' ? RUN_GAIT_KEYS : WALK_GAIT_KEYS;
      const gnTmp = sampleGaitFoot(gKeys, gaitU);
      const gfTmp = sampleGaitFoot(gKeys, gaitU + 0.5);
      const norm = rig.animState === 'run' ? 58 : 36;
      const sbTmp = clamp((gnTmp.x - gfTmp.x) / norm, -1, 1);
      // 真实肩髋对抗：近侧脚在前(sbTmp>0)时，远侧肩前送、近侧肩后收(torsoTwist<0)
      targetTwist = -sbTmp * (rig.animState === 'run' ? 0.24 : 0.14);
    }
    rig.leanAngle = lerp(rig.leanAngle, targetLean, Math.min(1, dt * 14));
    rig.crouchBlend = lerp(rig.crouchBlend, targetCrouch, Math.min(1, dt * 14));
    rig.torsoTwist = lerp(rig.torsoTwist, targetTwist, Math.min(1, dt * 14));
    rig.drawBlend = lerp(rig.drawBlend, rig.animState === 'draw_stance' ? 1 : 0, Math.min(1, dt * 14));
  }

  // === 7.5 头身修长侠客骨架（带真实步态起伏与拧腰送肩） ===
  const gx = rig.x;
  const gy = rig.y;
  // 真实跑步重心起伏：单脚支撑过中点最低、蹬离腾空最高，彻底告别反向蛙跳感
  const crouchDamp = 1 - (rig.crouchStanceBlend || 0) * 0.65;
  const bounce = combatPose ? 0
    : rig.animState === 'run' ? (0.5 + 0.5 * Math.sin((gaitU - 0.345) * Math.PI * 4)) * 4.8
    : rig.animState === 'walk' ? (0.5 + 0.5 * Math.sin((gaitU - 0.25) * Math.PI * 4)) * 2.2 * crouchDamp
    : Math.sin(ph) * 1.4 * crouchDamp;

  // 3/4 俯视角全向朝向融合权重：保留一丝 3/4 侠客微侧身韵味，杜绝正南/正北变成僵硬对称木偶！
  const rawBackBlend = clamp((-rig.depthFacing - 0.32) / 0.54, 0, 1);
  const rawFrontBlend = clamp((rig.depthFacing - 0.36) / 0.54, 0, 1);
  const backBlend = rawBackBlend * 0.90;
  const frontBlend = rawFrontBlend * 0.88;
  const verticalBlend = Math.max(backBlend, frontBlend);
  const sideFactor = 1 - verticalBlend * 0.74;
  const vDirSign = backBlend >= frontBlend ? -1 : 1; // -1 朝北(背影), +1 朝南(正面)
  const dir2DX = Math.cos(rig.facing);
  const dir2DY = Math.sin(rig.facing);

  // 真实步态相位（基于 RUN_GAIT_KEYS / WALK_GAIT_KEYS，彻底废除机械正弦摇摆！）
  const isLocomoting = !combatPose && (rig.animState === 'run' || rig.animState === 'walk');
  const gaitKeys = rig.animState === 'run' ? RUN_GAIT_KEYS : WALK_GAIT_KEYS;
  const gNearSample = isLocomoting ? sampleGaitFoot(gaitKeys, gaitU) : { x: -10, lift: 0, pitch: 0 };
  const gFarSample  = isLocomoting ? sampleGaitFoot(gaitKeys, gaitU + 0.5) : { x: 10, lift: 0, pitch: 0 };
  const strideNorm  = rig.animState === 'run' ? 58 : 36;
  const gaitCycleBias = isLocomoting ? clamp((gNearSample.x - gFarSample.x) / strideNorm, -1, 1) : 0;

  // 纵向步伐重心在左右支撑脚之间自然沉稳过渡，打破平行细棍平移感
  const walkSwayX = isLocomoting ? (-f * gaitCycleBias * verticalBlend * (rig.animState === 'run' ? 2.4 : 1.4)) : 0;
  const idleSway = (!combatPose && rig.animState === 'idle') ? Math.sin(ph * 0.45) * 1.1 : 0;
  const dashLift = rig.animState === 'dash' ? 5.5 : 0;
  const pelvisX = gx + f * (rig.animState === 'dash' ? 10 : rig.animState === 'run' ? 3 : rig.animState === 'draw_stance' ? -3 : combatPose ? combatPose.lean * 12 : 0) * sideFactor + idleSway + walkSwayX;
  const cStanceNow = rig.crouchStanceBlend || 0;
  const idleLift = (!combatPose && rig.animState === 'idle') ? (0.4 * (1 - cStanceNow))
    : (!combatPose && rig.animState === 'walk') ? (-2.2 * (1 - cStanceNow))
    : (!combatPose && rig.animState === 'run') ? (-3.2 * (1 - cStanceNow))
    : 0;
  // 压缩深蹲塌胯幅度（保留沉重心而不压垮双腿成青蛙折角！）
  const effHeroCrouch = rig.crouchBlend > 10 ? (10 + (rig.crouchBlend - 10) * 0.48) : rig.crouchBlend;
  const pelvisY = gy - 65 - idleLift - dashLift + effHeroCrouch - bounce;

  const lean = rig.leanAngle * f * sideFactor;
  const depthLeanDrop = verticalBlend * rig.leanAngle * (backBlend > 0.3 ? 11 : 7);
  const waistX = pelvisX + Math.sin(lean * 0.85) * 15;
  const waistY = pelvisY - Math.cos(lean * 0.85) * 15 + depthLeanDrop * 0.35;
  const chestX = pelvisX + Math.sin(lean) * 38;
  const chestY = pelvisY - Math.cos(lean) * 38 + depthLeanDrop;
  const neckX  = chestX + Math.sin(lean * 0.65) * 9.5;
  const neckY  = chestY - Math.cos(lean * 0.65) * 9.5 + depthLeanDrop * 0.15;
  const headX  = neckX + f * (2.5 + rig.drawBlend * 4 + (combatPose ? combatPose.lean * 6 : 0)) * (1 - verticalBlend);
  const headY  = neckY - 12.5 + rig.drawBlend * 1.5 + backBlend * 3.2;

  // 沉稳武者肩胯比例：正/背面适当打开立姿宽幅，步伐伴随自然肩部微倾与拧腰
  const hipHalf = lerp(4.6, 8.4, verticalBlend);
  const shHalf  = lerp(10.8, 14.4, verticalBlend);
  const twistOffset = rig.torsoTwist * 11.5 * (1 - verticalBlend * 0.65);
  const shWalkDip = isLocomoting ? gaitCycleBias * verticalBlend * (rig.animState === 'run' ? 2.1 : 1.1) : 0;

  const hipNear = { x: pelvisX - f * hipHalf, y: pelvisY + 1.8 * (1 - verticalBlend) };
  const hipFar  = { x: pelvisX + f * hipHalf, y: pelvisY - 1.5 * (1 - verticalBlend) };
  const shNear  = { x: chestX - f * (shHalf - twistOffset), y: chestY + 2.5 * (1 - verticalBlend) + shWalkDip };
  const shFar   = { x: chestX + f * (shHalf - twistOffset), y: chestY - 2.0 * (1 - verticalBlend) - shWalkDip };

  // 双脚真实步态轨迹：纵向复用 RUN_GAIT_KEYS/WALK_GAIT_KEYS 踏地支撑+迅速摆腿，彻底告别原地跳舞感！
  let footNearX, footNearY, footFarX, footFarY;
  let bootPitchNear = 0, bootPitchFar = 0;
  let strideBias = 0;
  let legNearLift = 0, legFarLift = 0;
  let legNearAhead = 0, legFarAhead = 0; // 正值 = 该腿位于前进方向前方，负值 = 蹬离在后

  if (combatPose) {
    const sNearX = gx + f * combatPose.strideNear;
    const sNearY = gy + 2.5 - combatPose.liftNear;
    const sFarX  = gx + f * combatPose.strideFar;
    const sFarY  = gy - 2.5 - combatPose.liftFar;
    // 纵向挥刀/居合弓步：双脚沿南北方向前后错开，而非横板大劈叉
    const vNearX = gx - f * 8.2;
    const vNearY = gy - vDirSign * clamp(Math.abs(combatPose.strideNear) * 0.45, 6, 15) - combatPose.liftNear * 0.6;
    const vFarX  = gx + f * 8.2;
    const vFarY  = gy + vDirSign * clamp(Math.abs(combatPose.strideFar) * 0.48, 7, 16) - combatPose.liftFar * 0.6;
    footNearX = lerp(sNearX, vNearX, verticalBlend);
    footNearY = lerp(sNearY, vNearY, verticalBlend);
    footFarX  = lerp(sFarX,  vFarX,  verticalBlend);
    footFarY  = lerp(sFarY,  vFarY,  verticalBlend);
    bootPitchNear = (combatPose.liftNear > 2 ? 0.25 : 0) * (1 - verticalBlend);
    bootPitchFar  = (combatPose.liftFar > 2 ? 0.25 : 0) * (1 - verticalBlend);
  } else if (isLocomoting) {
    const isRun = rig.animState === 'run';
    const cStride = lerp(1.0, 0.74, rig.crouchStanceBlend || 0);
    const sideNearX = gx + f * gNearSample.x * cStride;
    const sideFarX  = gx + f * gFarSample.x * cStride;
    const sideNearY = gy + 2.4 - gNearSample.lift * cStride;
    const sideFarY  = gy - 2.4 - gFarSample.lift * cStride;

    // 3/4 纵向真实踏步：自然肩宽站距 + 前后纵深跨步 + 明显提膝落足，告别两条平行竖棍！
    const vStanceX = isRun ? 9.6 : 9.0;
    const strideYScale = isRun ? 0.68 : 0.56;
    const liftYScale   = isRun ? 0.98 : 0.80;
    const vertNearX = gx - f * (vStanceX - gNearSample.lift * 0.08);
    const vertFarX  = gx + f * (vStanceX - gFarSample.lift * 0.08);
    const vertNearY = gy + vDirSign * (gNearSample.x * strideYScale) - gNearSample.lift * liftYScale;
    const vertFarY  = gy + vDirSign * (gFarSample.x  * strideYScale) - gFarSample.lift  * liftYScale;

    footNearX = lerp(sideNearX, vertNearX, verticalBlend);
    footFarX  = lerp(sideFarX,  vertFarX,  verticalBlend);
    footNearY = lerp(sideNearY, vertNearY, verticalBlend);
    footFarY  = lerp(sideFarY,  vertFarY,  verticalBlend);

    // 脚底贴地支撑期 (lift < 0.7) 自动吸附放平，绝不出现翘脚尖；离地蹬摆期柔和随踝转动
    const nearGroundFlat = gNearSample.lift < 0.7 ? clamp(gNearSample.pitch, -0.02, 0.24) : gNearSample.pitch;
    const farGroundFlat  = gFarSample.lift  < 0.7 ? clamp(gFarSample.pitch,  -0.02, 0.24) : gFarSample.pitch;
    bootPitchNear = nearGroundFlat * (1 - verticalBlend * 0.85);
    bootPitchFar  = farGroundFlat  * (1 - verticalBlend * 0.85);
    strideBias    = gaitCycleBias;
    legNearLift   = gNearSample.lift;
    legFarLift    = gFarSample.lift;
    legNearAhead  = clamp(gNearSample.x / (isRun ? 30 : 18), -1, 1);
    legFarAhead   = clamp(gFarSample.x  / (isRun ? 30 : 18), -1, 1);
  } else if (rig.animState === 'dash') {
    // 墨影瞬移轻功身法：起手腾掠收腿化墨，落点干脆分步稳落（上下左右全向无僵直卡帧！）
    const dur = rig.dashDuration || 0.16;
    const dashU = rig.dashTimer > 0 ? clamp(1 - rig.dashTimer / dur, 0, 1) : 0.45;
    const vanishPhase = Math.sin(clamp(dashU / 0.78, 0, 1) * Math.PI); // 0 -> 1(瞬移峰值) -> 0(落定)
    const landPhase = clamp((dashU - 0.58) / 0.42, 0, 1);

    const sideNearX = gx - f * lerp(42, 16, landPhase);
    const sideNearY = gy - 8 * vanishPhase + 2 * landPhase;
    const sideFarX  = gx + f * lerp(38, 18, landPhase);
    const sideFarY  = gy - 4 * vanishPhase - 1 * landPhase;

    // 纵向瞬移：中段轻盈收脚离地掠影，落点顺势双脚稳踏落地缓冲，彻底消除脚卡死在某一帧！
    const vStanceX = lerp(5.8, 7.6, landPhase);
    const vertNearX = gx - f * vStanceX;
    const vertNearY = gy - vDirSign * lerp(10, 4, landPhase) - 13 * vanishPhase;
    const vertFarX  = gx + f * vStanceX;
    const vertFarY  = gy + vDirSign * lerp(10, 4, landPhase) - 6 * vanishPhase;

    footNearX = lerp(sideNearX, vertNearX, verticalBlend);
    footNearY = lerp(sideNearY, vertNearY, verticalBlend);
    footFarX  = lerp(sideFarX,  vertFarX,  verticalBlend);
    footFarY  = lerp(sideFarY,  vertFarY,  verticalBlend);
    bootPitchNear = (0.55 * vanishPhase) * (1 - verticalBlend);
    bootPitchFar  = (-0.16 * vanishPhase) * (1 - verticalBlend);
    legNearLift = 14 * vanishPhase;
    legFarLift  = 7 * vanishPhase;
    legNearAhead = -1;
    legFarAhead  = 1;
  } else if (rig.animState === 'draw_stance') {
    footNearX = lerp(gx - f * 24, gx - f * 8.5, verticalBlend);
    footNearY = lerp(gy + 3.0, gy - vDirSign * 14, verticalBlend);
    footFarX  = lerp(gx + f * 27, gx + f * 8.5, verticalBlend);
    footFarY  = lerp(gy - 2.5, gy + vDirSign * 15, verticalBlend);
  } else if (rig.animState === 'jump' || rig.airborne) {
    // 凌空飞纵侠客身法：腾起时前膝高提、后足轻点；落势时双腿微收蓄劲待劈！
    const rising = (rig.vz || 0) > 45;
    const nLift = rising ? 20 : 12;
    const fLift = rising ? 9 : 16;
    const sideNearX = gx + f * (rising ? 16 : -12);
    const sideNearY = gy + 2.0 - nLift;
    const sideFarX  = gx + f * (rising ? -18 : 16);
    const sideFarY  = gy - 2.0 - fLift;
    const vertNearX = gx - f * 7.2;
    const vertNearY = gy + vDirSign * (rising ? 8 : -6) - nLift * 0.85;
    const vertFarX  = gx + f * 7.2;
    const vertFarY  = gy - vDirSign * (rising ? 8 : -6) - fLift * 0.85;
    footNearX = lerp(sideNearX, vertNearX, verticalBlend);
    footNearY = lerp(sideNearY, vertNearY, verticalBlend);
    footFarX  = lerp(sideFarX,  vertFarX,  verticalBlend);
    footFarY  = lerp(sideFarY,  vertFarY,  verticalBlend);
    bootPitchNear = (rising ? 0.32 : 0.14) * (1 - verticalBlend);
    bootPitchFar  = (rising ? 0.42 : -0.08) * (1 - verticalBlend);
    legNearLift = nLift;
    legFarLift  = fLift;
  } else {
    // 停步待机：直立微错丁字步；下蹲静伏时步幅微开压低重心，蓄势随时扑杀！
    const cSpread = (rig.crouchStanceBlend || 0) * 6.5;
    footNearX = lerp(gx - f * (10.5 + cSpread), gx - f * (9.8 + cSpread * 0.25), verticalBlend);
    footNearY = lerp(gy + 2.5, gy + vDirSign * (4.6 + cSpread * 0.4), verticalBlend);
    footFarX  = lerp(gx + f * (11.5 + cSpread), gx + f * (9.6 + cSpread * 0.25), verticalBlend);
    footFarY  = lerp(gy - 2.5, gy - vDirSign * (4.2 + cSpread * 0.4), verticalBlend);
  }

  // 真实武者步法 IK 校正：后脚弓步蹬直支撑（抑制后腿反折成夸张「<」），前膝稳落脚掌上方不过伸！
  const stabilizeMartialLeg = (hip, fx, fy, raw, facingSign) => {
    const dx = fx - hip.x;
    const isRearBrace = dx * facingSign < -4;
    const midX = lerp(hip.x, fx, 0.50);
    const midY = lerp(hip.y, fy, 0.49);
    let jx = raw.jx;
    let jy = raw.jy;
    if (isRearBrace) {
      // 后撑腿：柔顺拉直 58%，仅保留自然微屈蹬地发力感，彻底告别双腿平行折成「< <」
      jx = lerp(jx, midX + facingSign * 3.2, 0.58);
      jy = lerp(jy, midY, 0.42);
    } else {
      // 前踏腿：膝盖最多微探过脚掌前端 6px，保持沉稳武侠弓步轮廓
      const maxKneeFwd = fx + facingSign * 6.5;
      if ((jx - maxKneeFwd) * facingSign > 0) {
        jx = lerp(jx, maxKneeFwd, 0.65);
      }
    }
    return { jx, jy, ex: raw.ex, ey: raw.ey };
  };
  const legNearRaw = stabilizeMartialLeg(hipNear, footNearX, footNearY, solve2BoneIK(hipNear.x, hipNear.y, footNearX, footNearY, 32.5, 31.5, -f), f);
  const legFarRaw  = stabilizeMartialLeg(hipFar,  footFarX,  footFarY,  solve2BoneIK(hipFar.x,  hipFar.y,  footFarX,  footFarY,  32.5, 31.5, -f), f);
  // 纵向视角膝盖透视：直立漫步时膝盖轻柔舒展，仅疾跑/蹲伏/跳跃时明显前屈发力！
  const isPoisedWalk = !combatPose && rig.animState === 'walk' && (rig.crouchStanceBlend || 0) < 0.2;
  const kneePopSign = backBlend >= frontBlend ? -1 : 1;
  const kneeOutBase = isPoisedWalk ? 1.1 : 2.4;
  const kneePopBase = isPoisedWalk ? 1.2 : 3.2;
  const kneeLiftMul = isPoisedWalk ? 0.28 : 0.52;
  const vKneeNearX = lerp(hipNear.x, footNearX, 0.5) - f * (kneeOutBase + legNearLift * 0.12);
  const vKneeNearY = lerp(hipNear.y, footNearY, 0.48) + kneePopSign * (kneePopBase + legNearLift * kneeLiftMul);
  const vKneeFarX  = lerp(hipFar.x,  footFarX,  0.5) + f * (kneeOutBase + legFarLift * 0.12);
  const vKneeFarY  = lerp(hipFar.y,  footFarY,  0.48) + kneePopSign * (kneePopBase + legFarLift * kneeLiftMul);
  const legNear = {
    jx: lerp(legNearRaw.jx, vKneeNearX, verticalBlend * 0.90),
    jy: lerp(legNearRaw.jy, vKneeNearY, verticalBlend * 0.90),
    ex: legNearRaw.ex,
    ey: legNearRaw.ey,
  };
  const legFar = {
    jx: lerp(legFarRaw.jx, vKneeFarX, verticalBlend * 0.90),
    jy: lerp(legFarRaw.jy, vKneeFarY, verticalBlend * 0.90),
    ex: legFarRaw.ex,
    ey: legFarRaw.ey,
  };

  // === 双手与绝对锁长兵器系统 ===
  let handNearTarget, handFarTarget;
  let weapon = null;

  const compute2DSheathedPose = (exposedLen, tremorAmt = 0) => {
    const sideAng = f === 1 ? -0.14 : Math.PI + 0.14;
    const vertAng = Math.atan2(dir2DY * 0.78, dir2DX * 0.85 + f * 0.18);
    let angDiff = vertAng - sideAng;
    while (angDiff > Math.PI) angDiff -= Math.PI * 2;
    while (angDiff < -Math.PI) angDiff += Math.PI * 2;
    const scabbardAng = sideAng + angDiff * verticalBlend;

    const mouthX = lerp(pelvisX + f * 16, pelvisX + dir2DX * 10 - f * 6, verticalBlend);
    const mouthY = lerp(pelvisY - 5, pelvisY - 2 + dir2DY * 10, verticalBlend);
    const effScabLen = SCABBARD_LEN * lerp(1.0, 0.72, verticalBlend);
    const scabbardTail = projectRay(mouthX, mouthY, scabbardAng + Math.PI, effScabLen);
    const effExposed = exposedLen * lerp(1.0, 0.80, verticalBlend);
    const guardPos = projectRay(mouthX, mouthY, scabbardAng, effExposed);
    const hiltGrip = projectRay(guardPos.x, guardPos.y, scabbardAng, 11);
    const hiltEnd  = projectRay(guardPos.x, guardPos.y, scabbardAng, HILT_LEN);

    handFarTarget  = { x: mouthX - Math.cos(scabbardAng) * 2, y: mouthY - Math.sin(scabbardAng) * 2 + 1 };
    handNearTarget = { x: hiltGrip.x + tremorAmt, y: hiltGrip.y + tremorAmt * 0.4 };
    return {
      sheathed: true,
      angle: scabbardAng,
      scabbardMouth: { x: mouthX, y: mouthY },
      scabbardTail,
      guardPos,
      hiltEnd,
      tasselAnchor: hiltEnd,
    };
  };

  if (combatPose && combatPose.sheathed) {
    weapon = compute2DSheathedPose(Math.max(1, combatPose.exposedSteel || 10), 0);
  } else if (combatPose) {
    const sideBladeAng = mirrorAngle(combatPose.bladeAngle, f);
    let bladeAng = sideBladeAng;
    let sideHandNear = {
      x: chestX + f * combatPose.handNear.x,
      y: chestY + combatPose.handNear.y,
    };
    let sideHandFar = combatPose.twoHanded
      ? projectRay(sideHandNear.x, sideHandNear.y, sideBladeAng + Math.PI, 12)
      : { x: chestX + f * combatPose.handFar.x, y: chestY + combatPose.handFar.y };

    if (verticalBlend > 0.05) {
      // 将招式手位与刀刃角顺 2D 朝向投影：朝北/朝南挥刀与居合收招均指向真实斩击方向！
      const localFwd = combatPose.handNear.x;
      const localLat = combatPose.handNear.y;
      const perpX = -dir2DY * f;
      const perpY =  dir2DX * f;
      const vHandNear = {
        x: chestX + dir2DX * localFwd * 0.72 + perpX * (localLat * 0.52 + 8),
        y: chestY + 12 + dir2DY * localFwd * 0.62 + perpY * localLat * 0.35,
      };
      const vBladeAng = Math.atan2(
        dir2DY * Math.cos(combatPose.bladeAngle) + Math.sin(combatPose.bladeAngle) * 0.55 * vDirSign,
        dir2DX * Math.cos(combatPose.bladeAngle) - f * Math.sin(combatPose.bladeAngle) * 0.82,
      );
      let bDiff = vBladeAng - sideBladeAng;
      while (bDiff > Math.PI) bDiff -= Math.PI * 2;
      while (bDiff < -Math.PI) bDiff += Math.PI * 2;
      bladeAng = sideBladeAng + bDiff * verticalBlend;

      handNearTarget = {
        x: lerp(sideHandNear.x, vHandNear.x, verticalBlend),
        y: lerp(sideHandNear.y, vHandNear.y, verticalBlend),
      };
      // 朝上/朝下单手挥斩时，副手随躯干拧转自然反向张开平衡重心，告别僵直贴腰！
      const vOffBalX = shFar.x + f * (9 - combatPose.twist * 10);
      const vOffBalY = chestY + 22 - Math.abs(combatPose.twist) * 6;
      handFarTarget = combatPose.twoHanded
        ? projectRay(handNearTarget.x, handNearTarget.y, bladeAng + Math.PI, 12)
        : {
          x: lerp(sideHandFar.x, vOffBalX, verticalBlend),
          y: lerp(sideHandFar.y, vOffBalY, verticalBlend),
        };
    } else {
      handNearTarget = sideHandNear;
      handFarTarget = sideHandFar;
    }

    const sideScabAng = f === 1 ? (Math.PI - 0.16) : 0.16;
    const vertScabAng = rig.facing + Math.PI + f * 0.35;
    let sDiff = vertScabAng - sideScabAng;
    while (sDiff > Math.PI) sDiff -= Math.PI * 2;
    while (sDiff < -Math.PI) sDiff += Math.PI * 2;
    const scabbardAng = sideScabAng + sDiff * verticalBlend;
    const scabbardMouth = { x: pelvisX + f * lerp(3, -5, verticalBlend), y: pelvisY + 1 };
    const effScabLen = SCABBARD_LEN * lerp(1.0, 0.72, verticalBlend);
    const scabbardTail = projectRay(scabbardMouth.x, scabbardMouth.y, scabbardAng, effScabLen);
    const effBladeScale = lerp(1.0, 0.84, verticalBlend);
    weapon = {
      sheathed: false,
      angle: bladeAng,
      bladeScale: effBladeScale,
      gripPos: handNearTarget,
      bladeTip: projectRay(handNearTarget.x, handNearTarget.y, bladeAng, BLADE_LEN * effBladeScale),
      hiltEnd: projectRay(handNearTarget.x, handNearTarget.y, bladeAng + Math.PI, HILT_LEN),
      scabbardMouth,
      scabbardTail,
      scabbardAng,
      tasselAnchor: projectRay(handNearTarget.x, handNearTarget.y, bladeAng + Math.PI, HILT_LEN),
    };
  } else if (rig.animState === 'draw_stance') {
    const tremor = Math.sin(ph * 22) * 0.9;
    weapon = compute2DSheathedPose(13 + Math.sin(ph * 4) * 1.5, tremor);
  } else {
    let bladeAng, scabbardAng;
    if (rig.animState === 'dash') {
      handNearTarget = { x: chestX - f * 24, y: chestY + 20 };
      handFarTarget  = { x: chestX + f * 26, y: chestY + 13 };
      bladeAng = f === 1 ? (Math.PI - 0.12) : 0.12;
      scabbardAng = f === 1 ? (Math.PI + 0.18) : -0.18;
    } else if (rig.ziplineRide) {
      // 挂索滑行：远手高举搭扣悬索，近手持刀蓄势待劈！
      handNearTarget = { x: chestX - f * 18, y: chestY + 20 };
      handFarTarget  = { x: chestX + f * 6,  y: chestY - 36 };
      bladeAng = f === 1 ? (Math.PI - 0.30) : 0.30;
      scabbardAng = f === 1 ? (Math.PI + 0.08) : -0.08;
    } else if (rig.animState === 'jump' || rig.airborne) {
      handNearTarget = { x: chestX - f * 16, y: chestY + 18 };
      handFarTarget  = { x: chestX + f * 22, y: chestY + 8 };
      bladeAng = f === 1 ? (Math.PI - 0.36) : 0.36;
      scabbardAng = f === 1 ? (Math.PI + 0.10) : -0.10;
    } else if (rig.animState === 'run') {
      // 严格异手异脚（直接由腿部 strideBias 驱动）：
      // strideBias = +1（近腿前/远腿后）=> 远手前摆上提(+27, +16)、近侧持刀手后拉(-25, +34)
      // strideBias = -1（远腿前/近腿后）=> 远手后摆过腰(-17, +27)、近侧持刀手微前带(-7, +34)
      const farLocalX = 5.0 + strideBias * 22.0;
      const farLocalY = 33.5 - Math.max(0, strideBias) * 17.5 - Math.max(0, -strideBias) * 6.5;
      const nearLocalX = -16.0 - strideBias * 9.0;
      const nearLocalY = 35.0 - Math.abs(strideBias) * 1.5;
      handNearTarget = { x: chestX + f * nearLocalX, y: chestY + nearLocalY };
      handFarTarget  = { x: chestX + f * farLocalX,  y: chestY + farLocalY };
      bladeAng = f === 1 ? (Math.PI - 0.28 + strideBias * 0.08) : (0.28 - strideBias * 0.08);
      scabbardAng = f === 1 ? (Math.PI + 0.05) : -0.05;
    } else if (rig.animState === 'walk') {
      const cb = rig.crouchStanceBlend || 0;
      // 漫步自然垂臂轻摆；下蹲静步时收刀贴腰后压、前手微探保持平衡！
      const farLocalX = lerp(6.5 + strideBias * 13.0, 18.0 + strideBias * 5.0, cb);
      const farLocalY = lerp(40.5 - Math.abs(strideBias) * 2.8, 25.0 - Math.abs(strideBias) * 1.5, cb);
      const nearLocalX = lerp(-10.5 - strideBias * 5.0, -18.5 - strideBias * 2.5, cb);
      const nearLocalY = lerp(42.0 - Math.abs(strideBias) * 1.2, 26.5, cb);
      handNearTarget = { x: chestX + f * nearLocalX, y: chestY + nearLocalY };
      handFarTarget  = { x: chestX + f * farLocalX,  y: chestY + farLocalY };
      const standBlade = f === 1 ? (Math.PI - 0.80 + strideBias * 0.05) : (0.80 - strideBias * 0.05);
      const crouchBlade = f === 1 ? (Math.PI - 0.14 + strideBias * 0.03) : (0.14 - strideBias * 0.03);
      bladeAng = lerp(standBlade, crouchBlade, cb);
      scabbardAng = f === 1 ? lerp(Math.PI - 0.24, Math.PI + 0.06, cb) : lerp(0.24, -0.06, cb);
    } else {
      const cb = rig.crouchStanceBlend || 0;
      // 站立待机：双臂自然舒展；下蹲伏低时贴腰横收长刀、前手轻护胸前蓄势！
      const breath = Math.sin(ph) * 1.1;
      const gentle = Math.sin(ph * 0.55) * 1.6;
      handNearTarget = {
        x: chestX + f * lerp(-9.5, -18.0, cb) + gentle * 0.25,
        y: chestY + lerp(43.2, 27.0, cb) + breath * 0.65,
      };
      handFarTarget = {
        x: chestX + f * lerp(8.2, 17.5, cb) + gentle * 0.35,
        y: chestY + lerp(42.0, 25.5, cb) + breath * 0.50,
      };
      const standBlade = f === 1 ? (Math.PI - 0.90 + Math.sin(ph * 0.7) * 0.02) : (0.90 - Math.sin(ph * 0.7) * 0.02);
      const crouchBlade = f === 1 ? (Math.PI - 0.12) : 0.12;
      bladeAng = lerp(standBlade, crouchBlade, cb);
      scabbardAng = f === 1 ? lerp(Math.PI - 0.28, Math.PI + 0.08, cb) : lerp(0.28, -0.08, cb);
    }

    // 朝上/朝下时，贴身沉稳摆臂：背面视角空手自然收拢于披风肩缘内侧做轻微纵深前收，杜绝上下机械抽动！
    if (verticalBlend > 0.01) {
      const isRun = rig.animState === 'run';
      const isWalk = rig.animState === 'walk';
      const isDash = rig.animState === 'dash';
      const isBack = backBlend >= frontBlend;

      // 正/背面舒展侠客持刀与摆臂：双肘微离肋侧自然带弧度，行进时反向前后摆动，绝不紧贴身侧罚站！
      const breathArm = (!isRun && !isWalk && !isDash) ? Math.sin(ph) * 1.1 : 0;
      const farAmpY  = isBack ? (isRun ? 7.5 : isWalk ? 4.2 : 0) : (isRun ? 9.5 : isWalk ? 5.4 : 0);
      const nearAmpY = isBack ? (isRun ? 5.2 : isWalk ? 2.8 : 0) : (isRun ? 6.4 : isWalk ? 3.4 : 0);
      const farSwingX  = gaitCycleBias * (isRun ? 3.8 : isWalk ? 2.0 : 0);
      const nearSwingX = gaitCycleBias * (isRun ? 2.6 : isWalk ? 1.4 : 0);

      const vHandNear = {
        x: shNear.x - f * (isDash ? 8.5 : isRun ? 7.8 : 6.4) - f * nearSwingX,
        y: chestY + (isDash ? 30 : isRun ? 35.5 : 39.2) + gaitCycleBias * nearAmpY + breathArm,
      };
      const vHandFar = {
        x: shFar.x + f * (isDash ? 6.5 : isRun ? 6.2 : 5.4) + f * farSwingX,
        y: chestY + (isDash ? 29 : isRun ? 34.5 : 38.8) - gaitCycleBias * farAmpY + breathArm * 0.7,
      };
      handNearTarget = {
        x: lerp(handNearTarget.x, vHandNear.x, verticalBlend),
        y: lerp(handNearTarget.y, vHandNear.y, verticalBlend),
      };
      handFarTarget = {
        x: lerp(handFarTarget.x, vHandFar.x, verticalBlend),
        y: lerp(handFarTarget.y, vHandFar.y, verticalBlend),
      };
      // 长刀斜垂于持刀手外侧后方、刀鞘稳藏于对侧腰后，彻底避免刀身与刀鞘在腿前交叉打架！
      const bladeBob = gaitCycleBias * (isRun ? 0.11 : isWalk ? 0.05 : 0.015);
      const vBladeAng = isBack
        ? (f === 1 ? (Math.PI * 0.70 + bladeBob) : (Math.PI * 0.30 - bladeBob))
        : (f === 1 ? (Math.PI * 0.76 + bladeBob) : (Math.PI * 0.24 - bladeBob));
      const vScabAng = isBack
        ? (f === 1 ? (Math.PI * 0.22) : (Math.PI * 0.78))
        : (f === 1 ? (Math.PI * 0.24) : (Math.PI * 0.76));
      let bDiff = vBladeAng - bladeAng;
      while (bDiff > Math.PI) bDiff -= Math.PI * 2;
      while (bDiff < -Math.PI) bDiff += Math.PI * 2;
      bladeAng += bDiff * verticalBlend;

      let sDiff = vScabAng - scabbardAng;
      while (sDiff > Math.PI) sDiff -= Math.PI * 2;
      while (sDiff < -Math.PI) sDiff += Math.PI * 2;
      scabbardAng += sDiff * verticalBlend;
    }

    const scabbardMouth = {
      x: lerp(pelvisX + f * 3, pelvisX + f * 6.5, verticalBlend),
      y: pelvisY + 1 + backBlend * 2,
    };
    const effScabLen = SCABBARD_LEN * lerp(1.0, 0.72, verticalBlend);
    const scabbardTail = projectRay(scabbardMouth.x, scabbardMouth.y, scabbardAng, effScabLen);
    const effBladeLen = BLADE_LEN * lerp(1.0, 0.78, verticalBlend);
    weapon = {
      sheathed: false,
      angle: bladeAng,
      bladeScale: lerp(1.0, 0.78, verticalBlend),
      gripPos: handNearTarget,
      bladeTip: projectRay(handNearTarget.x, handNearTarget.y, bladeAng, effBladeLen),
      hiltEnd: projectRay(handNearTarget.x, handNearTarget.y, bladeAng + Math.PI, HILT_LEN),
      scabbardMouth,
      scabbardTail,
      scabbardAng,
      tasselAnchor: projectRay(handNearTarget.x, handNearTarget.y, bladeAng + Math.PI, HILT_LEN),
    };
  }

  if (rig.throwAnimTimer > 0 && !combatPose && !weapon.sheathed) {
    const tu = 1 - rig.throwAnimTimer / 0.24;
    const flick = Math.sin(tu * Math.PI);
    handFarTarget = {
      x: lerp(handFarTarget.x, chestX + f * 30, flick),
      y: lerp(handFarTarget.y, chestY - 2, flick),
    };
  }
  const armNearRaw = solve2BoneIK(shNear.x, shNear.y, handNearTarget.x, handNearTarget.y, 24, 24, f);
  const armFarRaw  = solve2BoneIK(shFar.x,  shFar.y,  handFarTarget.x,  handFarTarget.y,  24, 24, f);
  // 正/背面保留舒展外弓武者臂肘弧度（不再拉成两条笔直僵硬垂棍！）
  const elbowBow = combatPose ? 5.6 : (rig.animState === 'run' ? 5.4 : 3.8);
  const elbowDrop = combatPose ? -2.0 : 1.8;
  const armNear = {
    jx: lerp(armNearRaw.jx, lerp(shNear.x, handNearTarget.x, 0.48) - f * elbowBow, verticalBlend * 0.86),
    jy: lerp(armNearRaw.jy, lerp(shNear.y, handNearTarget.y, 0.48) + elbowDrop, verticalBlend * 0.86),
    ex: armNearRaw.ex,
    ey: armNearRaw.ey,
  };
  const armFar = {
    jx: lerp(armFarRaw.jx, lerp(shFar.x, handFarTarget.x, 0.48) + f * elbowBow, verticalBlend * 0.86),
    jy: lerp(armFarRaw.jy, lerp(shFar.y, handFarTarget.y, 0.48) + elbowDrop, verticalBlend * 0.86),
    ex: armFarRaw.ex,
    ey: armFarRaw.ey,
  };

  if (!weapon.sheathed) {
    const effBladeLen = BLADE_LEN * (weapon.bladeScale || 1.0);
    weapon.gripPos = { x: armNear.ex, y: armNear.ey };
    weapon.bladeTip = projectRay(armNear.ex, armNear.ey, weapon.angle, effBladeLen);
    weapon.hiltEnd  = projectRay(armNear.ex, armNear.ey, weapon.angle + Math.PI, HILT_LEN);
    weapon.tasselAnchor = weapon.hiltEnd;
    if (combatPose && combatPose.twoHanded) {
      const farOnHilt = projectRay(armNear.ex, armNear.ey, weapon.angle + Math.PI, 12);
      const armFar2 = solve2BoneIK(shFar.x, shFar.y, farOnHilt.x, farOnHilt.y, 24, 24, f);
      armFar.jx = armFar2.jx; armFar.jy = armFar2.jy;
      armFar.ex = armFar2.ex; armFar.ey = armFar2.ey;
    }
  }

  updatePaintFacing(rig, dt);
  rig.joints = {
    ground: { x: gx, y: gy },
    pelvis: { x: pelvisX, y: pelvisY },
    waist:  { x: waistX, y: waistY },
    chest:  { x: chestX, y: chestY },
    neck:   { x: neckX, y: neckY },
    head:   { x: headX, y: headY },
    hipNear, hipFar, shNear, shFar,
    kneeNear: { x: legNear.jx, y: legNear.jy },
    footNear: { x: legNear.ex, y: legNear.ey },
    kneeFar:  { x: legFar.jx,  y: legFar.jy },
    footFar:  { x: legFar.ex,  y: legFar.ey },
    bootPitchNear,
    bootPitchFar,
    elbowNear: { x: armNear.jx, y: armNear.jy },
    handNear:  { x: armNear.ex, y: armNear.ey },
    elbowFar:  { x: armFar.jx,  y: armFar.jy },
    handFar:   { x: armFar.ex,  y: armFar.ey },
    backBlend,
    frontBlend,
    verticalBlend,
    gaitCycleBias,
    legNearLift,
    legFarLift,
    legNearAhead,
    legFarAhead,
    weapon,
  };

  // --- 3. 精准刀尖砸地触发 + 参数化平滑狂草刀光月牙 ---
  if (c.impactBlastTimer > 0) c.impactBlastTimer = Math.max(0, c.impactBlastTimer - dt);

  if (c.activeMove && c.activeMove.groundImpactAt && !c.impactTriggered) {
    const pNow = c.elapsed / c.activeMove.duration;
    if (pNow >= c.activeMove.groundImpactAt) {
      c.impactTriggered = true;
      c.impactBlastTimer = 0.28;
      // 3/4 全向触地锚点：横向贴刀尖，朝北/朝南/斜向顺 2D 斩击向量落于身前地面！
      const fCos = Math.cos(rig.facing);
      const fSin = Math.sin(rig.facing);
      const vWeight = clamp((Math.abs(fSin) - 0.22) / 0.55, 0, 1);
      const sideHitX = weapon.bladeTip ? weapon.bladeTip.x : (rig.x + f * 98);
      const reach2D = (c.activeMove.id === 'heavy_cleave' || c.activeMove.isPlunge) ? 88 : 74;
      const hitX = lerp(sideHitX, rig.x + fCos * reach2D, vWeight);
      const hitY = rig.y + 2 + fSin * reach2D * 0.76 * vWeight;
      const dropDist = c.activeMove.isPlunge ? Math.max(24, (c.plungeDropStartZ || groundZ + 32) - groundZ) : 0;
      const isHeavySlam = c.activeMove.id === 'heavy_cleave' || Boolean(c.activeMove.isPlunge);
      onEffect?.({
        type: 'ground_slam',
        x: hitX,
        y: hitY,
        faceSign: f,
        angle: rig.facing,
        moveId: c.activeMove.id,
        heavy: isHeavySlam,
        isPlunge: Boolean(c.activeMove.isPlunge),
        dropDist,
        fullFrostCharged: Boolean(c.fullFrostCharged),
        hitstop: c.activeMove.hitstop,
        shake: c.activeMove.shake,
        zoom: c.activeMove.zoom,
      });
      c.fullFrostCharged = false;
    }
  }

  if (c.activeMove && c.activeMove.arcSpec && !c.activeMove.isHurt) {
    const mv = c.activeMove;
    const p = c.elapsed / mv.duration;
    if (p >= mv.activeStart && p <= mv.activeEnd + 0.04) {
      const sp = mv.arcSpec;
      const sweepU = clamp((p - mv.activeStart) / Math.max(0.01, mv.activeEnd - mv.activeStart), 0, 1);
      const headT = 1 - Math.pow(1 - sweepU, 2.6);
      const tailT = Math.max(0, Math.pow(sweepU, 2.2) * 0.42);
      const fCos = Math.cos(rig.facing);
      const fSin = Math.sin(rig.facing);
      const is2DArc = Math.abs(fSin) >= 0.35;
      const anchorX = is2DArc ? (chestX + fCos * Math.max(12, sp.offsetX)) : (chestX + f * sp.offsetX);
      const anchorY = is2DArc ? (chestY + 12 + fSin * 20) : (chestY + sp.offsetY);
      if (!rig.activeArc) {
        let sAng, eAng, arcRot = 0, arcTiltY = 1.0, arcScaleX = sp.scaleX, arcScaleY = sp.scaleY;
        if (is2DArc) {
          // 朝北/朝南/斜向挥刀：改为顺 2D 斩击朝向旋转的 3/4 透视广角横月牙，与 2D 命中扇区 1:1 契合！
          const sweepDir = (sp.endAngle >= sp.startAngle ? 1 : -1) * f;
          const halfSweep = mv.heavy ? 1.52 : 1.32;
          sAng = -sweepDir * halfSweep;
          eAng =  sweepDir * halfSweep;
          arcRot = rig.facing;
          arcTiltY = 0.72;
          arcScaleX = 1.06;
          arcScaleY = 0.96;
        } else {
          // 左右横斩保留经典纵深竖劈月牙
          sAng = f === 1 ? sp.startAngle : (Math.PI - sp.startAngle);
          eAng = f === 1 ? sp.endAngle   : (Math.PI - sp.endAngle);
        }
        rig.activeArc = {
          cx: anchorX, cy: anchorY,
          radius: sp.radius,
          scaleX: arcScaleX, scaleY: arcScaleY,
          startAngle: sAng, endAngle: eAng,
          rotation: arcRot, tiltY: arcTiltY,
          headT, tailT,
          thickness: sp.thickness,
          accent: mv.accent === 'gold' ? INK.GOLD : INK.CINNABAR,
          heavy: Boolean(mv.heavy),
          life: mv.heavy ? 0.30 : 0.21,
          maxLife: mv.heavy ? 0.30 : 0.21,
          seed: Math.round(performance.now() * 0.1) % 97,
        };
        rig.slashArcs.push(rig.activeArc);
      } else {
        rig.activeArc.cx = lerp(rig.activeArc.cx, anchorX, 0.72);
        rig.activeArc.cy = lerp(rig.activeArc.cy, anchorY, 0.72);
        rig.activeArc.headT = Math.max(rig.activeArc.headT, headT);
        rig.activeArc.tailT = Math.max(rig.activeArc.tailT, tailT);
      }
    } else {
      rig.activeArc = null;
    }
  } else {
    rig.activeArc = null;
  }

  for (let i = rig.slashArcs.length - 1; i >= 0; i--) {
    const ar = rig.slashArcs[i];
    if (ar !== rig.activeArc) {
      ar.life -= dt;
      const fadeU = 1 - clamp(ar.life / ar.maxLife, 0, 1);
      ar.tailT = Math.min(ar.headT - 0.04, Math.max(ar.tailT, fadeU * 0.78));
    }
    if (ar.life <= 0) rig.slashArcs.splice(i, 1);
  }
  for (let i = rig.iaidoBeams.length - 1; i >= 0; i--) {
    rig.iaidoBeams[i].life -= dt;
    if (rig.iaidoBeams[i].life <= 0) rig.iaidoBeams.splice(i, 1);
  }

  // --- 4. 多链条 Verlet 物理衣袂 + 防穿模约束（待机沉稳微拂、疾跑迎风舒展、斜跑绝不断片） ---
  const isIdleCloth = !c.activeMove && rig.animState === 'idle';
  const gust = ((isIdleCloth ? 165 : 240) + Math.sin(performance.now() * 0.0022) * (isIdleCloth ? 45 : 85)) * windStrength;
  const slashWhip = c.activeMove ? -f * (rig.torsoTwist * 300) : 0;
  const blastUp = c.impactBlastTimer > 0 ? (c.impactBlastTimer / 0.28) : 0;
  const sideWindScale = 1 - verticalBlend * 0.80;
  const windX = -rig.vx * 1.85
    - f * gust * (isIdleCloth ? 0.48 : 0.56) * sideWindScale
    - gust * (isIdleCloth ? 0.16 : 0.36) * (1 - verticalBlend * 0.55)
    + slashWhip - f * blastUp * 560;
  // 关键修复：纵向移动时风力作用在景深而非向上掀翻布料！限制上吹力，同时叠加跳跃/俯冲垂直气流
  const airWindZ = clamp(-(rig.vz || 0) * 0.42, -220, 210);
  const rawWindY = -rig.vy * (verticalBlend > 0.3 ? 0.30 : 0.85) + airWindZ - (rig.animState === 'run' || rig.animState === 'dash' || c.activeMove ? (105 * (1 - verticalBlend * 0.65)) : 10) - blastUp * 620;
  const windY = blastUp > 0.05 ? rawWindY : Math.max(-180, rawWindY);

  // 背面视角适当收短大氅垂长（止于大腿中下段），清晰露出双小腿迈步；正/背面按世界左右肩固定锚点，杜绝交叉拧断！
  const cloakSegScale = lerp(1.0, backBlend > 0.4 ? 0.62 : 0.70, verticalBlend);
  const cloakFloorY = verticalBlend > 0.4 ? (gy - (backBlend > 0.4 ? 30 : 22)) : (gy - 3);
  const cloakMinDrop = verticalBlend > 0.25 ? 4.4 : null;

  // 世界空间右肩/中颈/左肩：正背面时自然覆盖双肩向后微垂，避免待机被横风吹成一块僵硬铁旗！
  const worldRightSh = shNear.x >= shFar.x ? shNear : shFar;
  const worldLeftSh  = shNear.x <  shFar.x ? shNear : shFar;
  const cTopPinX = lerp(shFar.x - f * 2,  worldRightSh.x + 1.0, verticalBlend);
  const cTopPinY = lerp(shFar.y + 1,      worldRightSh.y + 1,   verticalBlend);
  const cMidPinX = lerp(neckX - f * 6,    neckX,                verticalBlend);
  const cMidPinY = lerp(neckY + 7,        chestY + 2,           verticalBlend);
  const cBotPinX = lerp(shNear.x - f * 5, worldLeftSh.x - 1.0,  verticalBlend);
  const cBotPinY = lerp(shNear.y + 4,     worldLeftSh.y + 1,    verticalBlend);

  const vertWindAtten = lerp(1.0, isIdleCloth ? 0.18 : 0.38, verticalBlend);
  const cloakWindX = clamp(windX * vertWindAtten, -280, 280);
  const cloakDamp  = isIdleCloth ? 0.87 : 0.905;
  const wTop = lerp(1.14, 0.96, verticalBlend);
  const wMid = lerp(1.04, 0.92, verticalBlend);
  const wBot = lerp(0.88, 0.96, verticalBlend);
  const gTop = lerp(490, 960, verticalBlend);
  const gMid = lerp(530, 980, verticalBlend);
  const gBot = lerp(575, 960, verticalBlend);
  const flareOut = verticalBlend * (isIdleCloth ? 44 : 62);

  stepChain(rig.cloakTop, cTopPinX, cTopPinY, gy, cloakWindX * wTop + flareOut, windY + lerp(-22, 6, verticalBlend),  dt, { gravity: gTop, damping: cloakDamp, phaseShift: 0.0, segScale: cloakSegScale, minYBelowPin: cloakMinDrop, maxY: cloakFloorY });
  stepChain(rig.cloakMid, cMidPinX, cMidPinY, gy, cloakWindX * wMid,            windY + lerp(-4, 14, verticalBlend),  dt, { gravity: gMid, damping: cloakDamp, phaseShift: 0.5, segScale: cloakSegScale, minYBelowPin: cloakMinDrop, maxY: cloakFloorY });
  stepChain(rig.cloakBot, cBotPinX, cBotPinY, gy, cloakWindX * wBot - flareOut, windY + lerp(20, 14, verticalBlend),  dt, { gravity: gBot, damping: cloakDamp, phaseShift: 1.0, segScale: cloakSegScale, minYBelowPin: cloakMinDrop, maxY: cloakFloorY });
  enforceCloakCoherence(rig.cloakTop, rig.cloakMid, rig.cloakBot, verticalBlend);

  stepChain(rig.scarf,      lerp(neckX - f * 4, neckX, verticalBlend), neckY + 3, gy, cloakWindX * 1.02, Math.max(-110, windY), dt, { gravity: 460 + verticalBlend * 200, phaseShift: 0.7, segScale: lerp(1.0, 0.66, verticalBlend), minYBelowPin: verticalBlend > 0.25 ? 3.5 : null, maxY: cloakFloorY });
  stepChain(rig.skirtRear,  lerp(pelvisX - f * 7.5, pelvisX, verticalBlend), pelvisY + 2, gy, windX * 0.65, Math.max(-80, windY + 45), dt, { gravity: 720, phaseShift: 1.8, segScale: lerp(1.0, 0.78, verticalBlend), minYBelowPin: verticalBlend > 0.25 ? 3.5 : null });
  stepChain(rig.skirtFront, lerp(pelvisX + f * 5.2, pelvisX, verticalBlend), pelvisY + 2, gy, windX * 0.25 + rig.vx * 0.15, Math.max(-80, windY + 55), dt, { gravity: 780, phaseShift: 2.6, segScale: lerp(1.0, 0.76, verticalBlend), minYBelowPin: verticalBlend > 0.25 ? 3.5 : null });
  constrainSkirtToLegs(rig.skirtFront, rig.joints, f, true, gy, verticalBlend);
  constrainSkirtToLegs(rig.skirtRear,  rig.joints, f, false, gy, verticalBlend);
  stepChain(rig.sash,   lerp(pelvisX - f * 5, pelvisX - f * 3, verticalBlend), pelvisY + 3, gy, windX * 0.85, Math.max(-70, windY + 20), dt, { gravity: 640 + verticalBlend * 200, phaseShift: 3.1, segScale: lerp(1.0, 0.74, verticalBlend), minYBelowPin: verticalBlend > 0.25 ? 3.8 : null });
  stepChain(rig.tassel, weapon.tasselAnchor.x, weapon.tasselAnchor.y, gy, windX * 1.00, Math.max(-90, windY), dt, { gravity: 500, phaseShift: 4.0 });

  for (let i = rig.afterimages.length - 1; i >= 0; i--) {
    rig.afterimages[i].life -= dt;
    if (rig.afterimages[i].life <= 0) rig.afterimages.splice(i, 1);
  }
  for (let i = rig.blinkTraces.length - 1; i >= 0; i--) {
    const tr = rig.blinkTraces[i];
    if (!tr.active) tr.life -= dt;
    if (tr.life <= 0) rig.blinkTraces.splice(i, 1);
  }
}

function pushAfterimage(rig, { life = 0.26, isDeparture = false } = {}) {
  if (!rig.joints.head) return;
  if (rig.afterimages.length > 10) rig.afterimages.shift();
  rig.afterimages.push({
    life,
    maxLife: life,
    isDeparture,
    z: rig.z ?? rig.elevVisual ?? 0,
    faceSign: rig.faceSign,
    joints: structuredClone(rig.joints),
    cloakTop: rig.cloakTop.nodes.map((n) => ({ x: n.x, y: n.y })),
    cloakBot: rig.cloakBot.nodes.map((n) => ({ x: n.x, y: n.y })),
  });
}

function drawMartialLeg(ctx, hip, knee, foot, f, {
  fillLeg, fillBoot, bootPitch = 0, silhouetteOnly, backBlend = 0, frontBlend = 0, lift = 0,
}) {
  const vBlend = Math.max(backBlend, frontBlend);
  const legWScale = lerp(1.0, 0.80, vBlend);
  const legAlpha = (fillLeg === INK.LIGHT || fillLeg === INK.HEAVY) && !silhouetteOnly ? 0.88 : 0.98;

  // 连续一体工笔武裤 + 束胫绑腿（胯 -> 膝 -> 踝一体平滑收束，彻底消除膝盖圆球拼接感！）
  const thighW = 15.6 * legWScale;
  const kneeW  = 11.4 * legWScale;
  const ankleW = 6.8  * legWScale;
  const segPts = [hip, knee, foot];
  const halfWs = [thighW * 0.5, kneeW * 0.5, ankleW * 0.5];
  const leftP = [], rightP = [];
  for (let i = 0; i < 3; i++) {
    const p0 = segPts[Math.max(0, i - 1)];
    const p1 = segPts[Math.min(2, i + 1)];
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    leftP.push({ x: segPts[i].x + nx * halfWs[i], y: segPts[i].y + ny * halfWs[i] });
    rightP.push({ x: segPts[i].x - nx * halfWs[i], y: segPts[i].y - ny * halfWs[i] });
  }
  const thighFill = silhouetteOnly ? INK.CHAR : (fillLeg === INK.DARK ? '#2b323a' : '#3a424a');
  const shinFill  = silhouetteOnly ? INK.CHAR : (fillLeg === INK.DARK ? '#1c2026' : '#262b30');
  ctx.save();
  ctx.globalAlpha *= legAlpha;
  ctx.fillStyle = thighFill;
  ctx.beginPath();
  ctx.moveTo(leftP[0].x, leftP[0].y);
  ctx.quadraticCurveTo(lerp(leftP[0].x, leftP[1].x, 0.52) + f * 1.6 * (1 - vBlend), lerp(leftP[0].y, leftP[1].y, 0.52), leftP[1].x, leftP[1].y);
  ctx.lineTo(rightP[1].x, rightP[1].y);
  ctx.quadraticCurveTo(lerp(rightP[1].x, rightP[0].x, 0.48) - f * 1.2 * (1 - vBlend), lerp(rightP[1].y, rightP[0].y, 0.48), rightP[0].x, rightP[0].y);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.strokeStyle = '#14171a';
    ctx.lineWidth = 1.35;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.fillStyle = shinFill;
  ctx.beginPath();
  ctx.moveTo(leftP[1].x, leftP[1].y);
  ctx.lineTo(leftP[2].x, leftP[2].y);
  ctx.lineTo(rightP[2].x, rightP[2].y);
  ctx.lineTo(rightP[1].x, rightP[1].y);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.strokeStyle = '#14171a';
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
  ctx.restore();
  if (!silhouetteOnly) {
    const sx = foot.x - knee.x, sy = foot.y - knee.y;
    const sLen = Math.hypot(sx, sy) || 1;
    const nx = -sy / sLen, ny = sx / sLen;
    ctx.save();
    ctx.strokeStyle = 'rgba(236, 225, 201, 0.22)';
    ctx.lineWidth = 1.0;
    for (const u of [0.34, 0.56, 0.76]) {
      const mx = lerp(knee.x, foot.x, u), my = lerp(knee.y, foot.y, u);
      const half = (3.6 - u * 1.0) * legWScale;
      ctx.beginPath();
      ctx.moveTo(mx - nx * half, my - ny * half);
      ctx.lineTo(mx + nx * half, my + ny * half);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!silhouetteOnly) paintLeg(ctx, hip, knee, foot, f, legWScale, false, fillLeg === INK.DARK);
  // 3/4 透视方向快靴：侧面尖靴 / 背面蹬地微露鞋底 / 正面修长前探靴尖（告别圆球脚！）
  ctx.save();
  ctx.translate(foot.x, foot.y);
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : fillBoot;
  if (vBlend > 0.45) {
    const liftRatio = clamp(lift / 16, 0, 1);
    if (backBlend >= frontBlend) {
      // 背面视角：修长靴跟，抬脚蹬离时清晰显露斜抬鞋底，步行节奏一目了然！
      const soleLen = 4.6 + liftRatio * 4.2;
      ctx.beginPath();
      ctx.moveTo(-3.6, -2.6);
      ctx.lineTo(3.6, -2.6);
      ctx.quadraticCurveTo(4.0, soleLen * 0.45, 2.8, soleLen);
      ctx.quadraticCurveTo(0, soleLen + 1.4, -2.8, soleLen);
      ctx.quadraticCurveTo(-4.0, soleLen * 0.45, -3.6, -2.6);
      ctx.closePath();
      ctx.fill();
      if (!silhouetteOnly && liftRatio > 0.12) {
        ctx.fillStyle = `rgba(214, 198, 168, ${(0.22 + liftRatio * 0.24).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, soleLen * 0.46, 2.5, Math.max(1.4, soleLen * 0.36), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 正面视角：修长微尖向前探出的快靴（迈步落地时舒展，抬脚时透视略收）
      const toeLen = 7.8 - liftRatio * 2.4;
      ctx.beginPath();
      ctx.moveTo(-3.8, -2.2);
      ctx.lineTo(3.8, -2.2);
      ctx.quadraticCurveTo(4.4, toeLen * 0.55, 1.8, toeLen);
      ctx.quadraticCurveTo(0, toeLen + 1.4, -1.8, toeLen);
      ctx.quadraticCurveTo(-4.4, toeLen * 0.55, -3.8, -2.2);
      ctx.closePath();
      ctx.fill();
    }
    if (!silhouetteOnly) {
      ctx.strokeStyle = '#6f5949';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-3.3, -2.5);
      ctx.quadraticCurveTo(-.6, .5, 3.3, -1.8);
      ctx.moveTo(-2.8, .5);
      ctx.quadraticCurveTo(0, 2.5, 2.8, .5);
      ctx.stroke();
    }
  } else {
    // 贴地平底武侠软靴：平直靴底稳贴地面、圆润微收靴头（落点在靴底齐平线上，彻底根除翘脚尖！）
    // 踝关节枢轴偏后，后脚蹬地抬跟时自然弯折前掌而非整脚翘尖
    const liftRatio = clamp(lift / 14, 0, 1);
    const effPitch = lift < 0.7 ? clamp(bootPitch, 0, 0.22) : clamp(bootPitch, -0.06, 0.48);
    const pivotX = lift < 0.7 && effPitch > 0.04 ? f * 4.2 : 0;
    const pivotY = lift < 0.7 && effPitch > 0.04 ? 2.4 : 0;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(f * effPitch);
    ctx.translate(-pivotX, -pivotY);
    ctx.beginPath();
    ctx.moveTo(-f * 4.8, -2.6);                             // 脚踝后沿
    ctx.lineTo(f * 2.6, -2.8);                              // 脚踝前折
    ctx.quadraticCurveTo(f * 8.2, -1.2, f * 11.4, 1.0);     // 脚背顺滑下收至鞋头（绝不上翘！）
    ctx.quadraticCurveTo(f * 12.2, 2.8, f * 9.8, 2.9);      // 圆润贴地前掌
    ctx.lineTo(-f * 3.6, 2.9);                              // 平直稳实靴底
    ctx.quadraticCurveTo(-f * 5.4, 2.7, -f * 4.8, -2.6);    // 扎实靴跟
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) paintBoot(ctx, f, 1, false);
    // 离地摆腿时补一笔极淡鞋底灰沿，增强双足前后迈步的动态辨识度
    if (!silhouetteOnly && liftRatio > 0.18) {
      ctx.strokeStyle = `rgba(216, 202, 174, ${(0.18 + liftRatio * 0.20).toFixed(2)})`;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-f * 3.4, 2.6);
      ctx.lineTo(f * 9.2, 2.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMartialArm(ctx, shoulder, elbow, hand, f, { fillSleeve, fillBracer, silhouetteOnly, verticalBlend = 0, isNear, painted }) {
  // 主角工笔侠客武袖 + 束腕护臂（连续一体多边形 + 垂坠袖腹 + 焦墨衣纹描线，零手肘圆球拼接！）
  const armW = lerp(1.0, painted ? 0.91 : 0.76, verticalBlend);
  const dx = elbow.x - shoulder.x;
  const dy = elbow.y - shoulder.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;
  const topW = 7.4 * armW;
  const cuffW = 9.8 * armW;
  const sideBias = 1 - verticalBlend * 0.65;
  const bellyX = lerp(shoulder.x, elbow.x, 0.54) - f * 2.2 * sideBias;
  const bellyY = lerp(shoulder.y, elbow.y, 0.54) + 8.4 * sideBias;
  const cuffAnchorX = lerp(elbow.x, hand.x, 0.34);
  const cuffAnchorY = lerp(elbow.y, hand.y, 0.34);
  const cuffTop = { x: cuffAnchorX + nx * cuffW * 0.48, y: cuffAnchorY + ny * cuffW * 0.48 };
  const cuffBot = { x: cuffAnchorX - nx * cuffW * 0.52, y: cuffAnchorY - ny * cuffW * 0.52 + 3.4 * sideBias };

  ctx.save();
  if (silhouetteOnly) {
    ctx.fillStyle = INK.CHAR;
  } else {
    const sg = ctx.createLinearGradient(shoulder.x, shoulder.y - 5, bellyX, bellyY + 6);
    sg.addColorStop(0, painted ? (isNear ? '#343d48' : '#46505c') : fillSleeve);
    sg.addColorStop(0.65, fillSleeve);
    sg.addColorStop(1, '#161a1f');
    ctx.fillStyle = sg;
  }
  ctx.beginPath();
  ctx.moveTo(shoulder.x + nx * topW, shoulder.y + ny * topW);
  ctx.quadraticCurveTo(elbow.x + nx * (topW * 0.86), elbow.y + ny * (topW * 0.86), cuffTop.x, cuffTop.y);
  ctx.lineTo(cuffBot.x, cuffBot.y);
  ctx.quadraticCurveTo(bellyX, bellyY, shoulder.x - nx * topW, shoulder.y - ny * topW);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.strokeStyle = '#121518';
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(222, 214, 196, 0.42)';
    ctx.lineWidth = 1.8 * armW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cuffTop.x, cuffTop.y);
    ctx.lineTo(cuffBot.x, cuffBot.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(204, 216, 228, 0.16)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y + 1.5);
    ctx.quadraticCurveTo(lerp(bellyX, elbow.x, 0.5), bellyY - 2.0, cuffAnchorX, cuffAnchorY);
    ctx.stroke();
  }

  const fx = hand.x - cuffAnchorX, fy = hand.y - cuffAnchorY;
  const fd = Math.hypot(fx, fy) || 1;
  const fnx = -fy / fd, fny = fx / fd;
  const bw0 = 4.4 * armW;
  const bw1 = 3.0 * armW;
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : fillBracer;
  ctx.beginPath();
  ctx.moveTo(cuffAnchorX + fnx * bw0, cuffAnchorY + fny * bw0);
  ctx.lineTo(hand.x + fnx * bw1, hand.y + fny * bw1);
  ctx.lineTo(hand.x - fnx * bw1, hand.y - fny * bw1);
  ctx.lineTo(cuffAnchorX - fnx * bw0, cuffAnchorY - fny * bw0);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) {
    ctx.strokeStyle = '#111417';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const bx = lerp(cuffAnchorX, hand.x, 0.55), by = lerp(cuffAnchorY, hand.y, 0.55);
    ctx.strokeStyle = 'rgba(202, 168, 118, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bx + fnx * 3.4 * armW, by + fny * 3.4 * armW);
    ctx.lineTo(bx - fnx * 3.4 * armW, by - fny * 3.4 * armW);
    ctx.stroke();
  }

  if (painted) paintArm(ctx, shoulder, elbow, hand, f, armW, 'hero', isNear);
  if (!silhouetteOnly) {
    paintHand(ctx, elbow, hand, f, 1, false, isNear);
  } else {
    ctx.beginPath();
    ctx.ellipse(hand.x, hand.y, 3.8, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMartialTorso(ctx, j, f, silhouetteOnly, hitFlash = 0, attirePal = null) {
  const backBlend = j.backBlend || 0;
  const frontBlend = j.frontBlend || 0;
  const vBlend = j.verticalBlend || 0;
  const waistW = lerp(9.0, 9.8, vBlend);
  const hipW   = lerp(10.8, 10.6, vBlend);

  const shL = { x: j.shFar.x + f * lerp(4.5, 2.5, vBlend), y: j.shFar.y - 2 };
  const shR = { x: j.shNear.x - f * lerp(5.0, 2.5, vBlend), y: j.shNear.y - 1 };
  const wL  = { x: j.waist.x + f * waistW, y: j.waist.y };
  const wR  = { x: j.waist.x - f * waistW, y: j.waist.y + 1 * (1 - vBlend) };
  const hL  = { x: j.pelvis.x + f * hipW, y: j.pelvis.y + 5 };
  const hR  = { x: j.pelvis.x - f * hipW, y: j.pelvis.y + 5 };

  const coatG = ctx.createLinearGradient(0, shL.y, 0, hL.y);
  if (silhouetteOnly) {
    coatG.addColorStop(0, INK.CHAR); coatG.addColorStop(1, INK.CHAR);
  } else if (hitFlash > 0) {
    coatG.addColorStop(0, '#8e3628'); coatG.addColorStop(1, '#3a1a16');
  } else {
    const p = attirePal || getHeroAttireSpec().palette;
    coatG.addColorStop(0, backBlend > 0.5 ? p.torsoTopBack : p.torsoTop);
    coatG.addColorStop(0.60, p.torsoMid);
    coatG.addColorStop(1, p.torsoBot);
  }
  ctx.save();
  ctx.fillStyle = coatG;
  ctx.strokeStyle = '#111417';
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(shL.x, shL.y);
  ctx.quadraticCurveTo(wL.x, wL.y, hL.x, hL.y);
  ctx.lineTo(hR.x, hR.y);
  ctx.quadraticCurveTo(wR.x, wR.y, shR.x, shR.y);
  ctx.closePath();
  ctx.fill();
  if (!silhouetteOnly) ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.moveTo(j.neck.x - 8.5, j.neck.y - 5);
  ctx.lineTo(j.neck.x + 8.5, j.neck.y - 5);
  ctx.lineTo(j.chest.x + lerp(11, 15, vBlend), j.chest.y + 4);
  ctx.lineTo(j.chest.x - lerp(11, 15, vBlend), j.chest.y + 4);
  ctx.closePath();
  ctx.fill();

  if (!silhouetteOnly) {
    const p = attirePal || getHeroAttireSpec().palette;
    const lapelCol = p.lapel || INK.PAPER;
    if (p.chestStyle === 'frost_jade' && backBlend <= 0.45) {
      // 冰晶霜甲：胸前冷青玉菱鳞甲叶 + 素银胸扣（工笔线条清晰锐利）
      ctx.save();
      ctx.strokeStyle = 'rgba(22, 42, 52, 0.72)';
      ctx.fillStyle = 'rgba(222, 244, 250, 0.84)';
      ctx.lineWidth = 1.1;
      const cx = j.chest.x + f * (frontBlend > 0.45 ? 0 : 2.5);
      const cy = j.chest.y + 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6.5);
      ctx.lineTo(cx + 6.2, cy);
      ctx.lineTo(cx, cy + 7.5);
      ctx.lineTo(cx - 6.2, cy);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(126, 224, 246, 0.82)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(cx - 8.5, cy + 5); ctx.lineTo(cx, cy + 10.5); ctx.lineTo(cx + 8.5, cy + 5);
      ctx.stroke();
      ctx.restore();
    } else if (p.chestStyle === 'dragon_scale' && backBlend <= 0.45) {
      // 蛟龙鳞甲：胸腹叠绘三道玄青水墨龙鳞弧纹 + 青碧玉边
      ctx.save();
      ctx.strokeStyle = 'rgba(91, 210, 186, 0.76)';
      ctx.lineWidth = 1.15;
      const cx = j.chest.x + f * (frontBlend > 0.45 ? 0 : 2.0);
      for (let row = 0; row < 3; row++) {
        const ry = j.chest.y + 2 + row * 5.2;
        for (let col = -1; col <= 1; col++) {
          ctx.beginPath();
          ctx.arc(cx + col * 5.2, ry, 2.8, 0.15, Math.PI - 0.15);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    if (attirePal && heroSuitReady(j)) {
      // The textured coat already contains its lapels. Keep the old paths
      // solely for loading or drawing without the atlas.
      if (attirePal.chestStyle !== 'none') ctx.globalAlpha *= .48;
      paintCoat(ctx, j, 'hero', f, 1, hitFlash);
    } else if (backBlend > 0.45) {
      // 背面视角：暗墨脊缝与后领缘（绝对不露胸前白色斜襟！）
      ctx.strokeStyle = 'rgba(232, 222, 200, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(j.neck.x, j.neck.y + 2);
      ctx.lineTo(j.waist.x, j.waist.y + 1);
      ctx.stroke();
    } else if (frontBlend > 0.45) {
      // 正面视角：交领右衽白领襟（对称 Y 字武人交领）
      drawCalligraphicRibbon(ctx, [
        { x: j.neck.x - 5.5, y: j.neck.y - 2 },
        { x: j.chest.x + 1.0, y: j.chest.y + 10 },
        { x: j.waist.x + 3.5, y: j.waist.y + 2 },
      ], { wStart: 2.0, wMid: 3.0, wEnd: 0.8, fillStyle: lapelCol, alpha: 0.78, wobble: 0.08 });
      drawCalligraphicRibbon(ctx, [
        { x: j.neck.x + 5.5, y: j.neck.y - 2 },
        { x: j.chest.x + 0.5, y: j.chest.y + 8 },
      ], { wStart: 1.8, wMid: 2.2, wEnd: 0.7, fillStyle: lapelCol, alpha: 0.62, wobble: 0.08 });
    } else {
      drawCalligraphicRibbon(ctx, [
        { x: j.neck.x + f * 5.5, y: j.neck.y - 3 },
        { x: j.chest.x + f * 4.5, y: j.chest.y + 9 },
        { x: j.waist.x - f * 2.5, y: j.waist.y + 2 },
      ], { wStart: 2.2, wMid: 3.4, wEnd: 0.8, fillStyle: lapelCol, alpha: 0.78, wobble: 0.1 });
    }
  }
  ctx.restore();
}

function drawSplitSkirt(ctx, rig, f, isFront, silhouetteOnly, j) {
  const chain = isFront ? rig.skirtFront.nodes : rig.skirtRear.nodes;
  const frontEdge = [];
  const backEdge = [];
  const n = chain.length;

  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    if (i === 0) {
      const vb = j.verticalBlend || 0;
      if (vb > 0.45) {
        frontEdge.push({ x: j.pelvis.x + f * 12.2, y: j.pelvis.y + 1.5 });
        backEdge.push({ x: j.pelvis.x - f * 12.2,  y: j.pelvis.y + 1.5 });
      } else if (isFront) {
        frontEdge.push({ x: j.pelvis.x + f * 10.2, y: j.pelvis.y + 1.0 });
        backEdge.push({ x: j.pelvis.x - f * 1.2,  y: j.pelvis.y + 2.0 });
      } else {
        frontEdge.push({ x: j.pelvis.x - f * 1.0,  y: j.pelvis.y + 2.0 });
        backEdge.push({ x: j.pelvis.x - f * 11.2, y: j.pelvis.y + 1.0 });
      }
      continue;
    }
    const prev = chain[Math.max(0, i - 1)];
    const next = chain[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x, ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    let nx = ty / tLen, ny = -tx / tLen;
    if (nx * f < 0) { nx = -nx; ny = -ny; }

    const wFront = isFront ? (5.2 + Math.sin(u * Math.PI) * 1.4 - u * 1.2) : (4.2 + u * 2.2);
    const wBack  = isFront ? (5.4 + u * 1.2) : (6.8 + u * 5.8);
    frontEdge.push({ x: chain[i].x + nx * wFront, y: chain[i].y + ny * wFront });
    backEdge.push({ x: chain[i].x - nx * wBack,  y: chain[i].y - ny * wBack });
  }

  const ap = (rig.attireSpec || getHeroAttireSpec(rig.attireId)).palette;
  drawInkSilhouetteSheet(ctx, frontEdge, backEdge, {
    fillTop: isFront ? ap.skirtFrontTop : ap.skirtRearTop,
    fillBot: isFront ? ap.skirtFrontBot : ap.skirtRearBot,
    alpha: silhouetteOnly ? 1 : (isFront ? 0.96 : 0.90),
    rimLight: isFront,
    folds: isFront ? [{ bias: 0.36, dark: false }] : [{ bias: 0.50, dark: true }],
    hemNotch: !isFront,
    silhouetteOnly,
  });
}

function drawScabbard(ctx, w, silhouetteOnly, trimColor = null) {
  drawCalligraphicRibbon(ctx, [w.scabbardMouth, w.scabbardTail], {
    wStart: 6.4, wMid: 5.8, wEnd: 4.4, fillStyle: INK.CHAR, wobble: 0.1, capStart: false, capEnd: true,
  });
  if (!silhouetteOnly) {
    const ang = Math.atan2(w.scabbardTail.y - w.scabbardMouth.y, w.scabbardTail.x - w.scabbardMouth.x);
    ctx.save();
    ctx.translate(w.scabbardMouth.x, w.scabbardMouth.y);
    ctx.rotate(ang);
    ctx.fillStyle = trimColor || INK.GOLD;
    ctx.fillRect(-1.5, -3.6, 5.5, 7.2);
    const length = Math.hypot(w.scabbardTail.y - w.scabbardMouth.y, w.scabbardTail.x - w.scabbardMouth.x);
    ctx.fillRect(9, -3, 1.5, 6);
    ctx.fillRect(length - 7, -2.4, 1.5, 4.8);
    ctx.fillRect(length - 4, -2.4, 4, 4.8);
    ctx.fillStyle = '#784632';
    ctx.fillRect(5, -1.7, length - 12, 1.2);
    ctx.restore();
  }
}

function drawWeaponBlade(ctx, w, f, { silhouetteOnly, chargeReady = false, frostActive = false, fireActive = false, bladeTint = null, edgeTint = null } = {}) {
  ctx.save();
  if (w.sheathed) {
    const ang = w.angle;
    const exposedLen = Math.hypot(w.guardPos.x - w.scabbardMouth.x, w.guardPos.y - w.scabbardMouth.y);
    ctx.translate(w.scabbardMouth.x, w.scabbardMouth.y);
    ctx.rotate(ang);

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : INK.STEEL_EDGE;
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-1, -2.5, exposedLen + 2, 5.0);
    ctx.strokeRect(-1, -2.5, exposedLen + 2, 5.0);

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : INK.GOLD;
    ctx.fillRect(exposedLen - 1.5, -7.2, 3.6, 14.4);
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 1.0;
    ctx.strokeRect(exposedLen - 1.5, -7.2, 3.6, 14.4);

    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.roundRect(exposedLen + 2, -2.6, HILT_LEN, 5.2, 2);
    ctx.fill();

    if (!silhouetteOnly) {
      const p = 0.55 + Math.sin(performance.now() * 0.015) * 0.45;
      ctx.strokeStyle = `rgba(255, 250, 224, ${(0.85 * p).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(exposedLen * 0.45 - 12 * p, 0); ctx.lineTo(exposedLen * 0.45 + 12 * p, 0);
      ctx.moveTo(exposedLen * 0.45, -9 * p);     ctx.lineTo(exposedLen * 0.45, 9 * p);
      ctx.stroke();
    }
  } else {
    ctx.translate(w.gripPos.x, w.gripPos.y);
    ctx.rotate(w.angle);

    const bLen = BLADE_LEN * (w.bladeScale || 1.0);
    if (!silhouetteOnly && steelReady()) {
      paintSteel(ctx, 'wanderer', bLen, HILT_LEN, f);
      const hot = fireActive ? '#ed4919' : frostActive ? '#64ceee' : chargeReady ? '#efb43b' : null;
      paintEdge(ctx, bLen, f, hot ? '#fff9d2' : edgeTint || bladeTint || INK.STEEL_EDGE, hot, 7.1);
      ctx.restore();
      return;
    }
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.roundRect(-HILT_LEN, -2.5, HILT_LEN + 2, 5.0, 2);
    ctx.fill();

    ctx.fillStyle = silhouetteOnly ? INK.CHAR : INK.GOLD;
    ctx.fillRect(1, -6.8, 3.4, 13.6);

    const curve = f * -2.4;
    ctx.fillStyle = silhouetteOnly
      ? INK.CHAR
      : fireActive
        ? '#ffd9b0'
        : frostActive
          ? '#dff8ff'
          : chargeReady
            ? '#fff2be'
            : (bladeTint || INK.STEEL);
    ctx.beginPath();
    ctx.moveTo(4, -2.4);
    ctx.quadraticCurveTo(bLen * 0.56, -3.2 + curve, bLen, -0.8 + curve * 0.7);
    ctx.lineTo(bLen - 9, 2.6 + curve * 0.7);
    ctx.quadraticCurveTo(bLen * 0.52, 2.3 + curve, 4, 2.3);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = !silhouetteOnly
      ? (fireActive ? '#d93e1a' : frostActive ? '#63c5da' : chargeReady ? '#c47b1e' : INK.CHAR)
      : INK.CHAR;
    ctx.lineWidth = (chargeReady || frostActive || fireActive) ? 2.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(4, -2.4);
    ctx.quadraticCurveTo(bLen * 0.56, -3.2 + curve, bLen, -0.8 + curve * 0.7);
    ctx.stroke();

    if (!silhouetteOnly) {
      ctx.strokeStyle = fireActive ? '#fff2c6' : frostActive ? '#ffffff' : (edgeTint || INK.STEEL_EDGE);
      ctx.lineWidth = (frostActive || fireActive) ? 1.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(6, 1.9);
      ctx.quadraticCurveTo(bLen * 0.52, 1.9 + curve, bLen - 8, 2.2 + curve * 0.7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBambooHatAndHead(ctx, j, rig, silhouetteOnly) {
  const f = j.paintSign || rig.faceSign;
  const backBlend = j.backBlend || 0;
  const frontBlend = j.frontBlend || 0;
  const vBlend = j.verticalBlend || 0;
  const sway = (j.gaitCycleBias || 0) * vBlend * 0.014;
  const tilt = f * (0.11 + rig.leanAngle * 0.42 + rig.drawBlend * 0.14 + (rig.crouchStanceBlend || 0) * 0.14) * (1 - vBlend) + sway;
  if (!silhouetteOnly && paintHead(ctx, j, 'hero', f, 1, tilt,
      (rig.attireSpec || getHeroAttireSpec(rig.attireId)).palette)) return;

  ctx.save();
  ctx.translate(j.head.x, j.head.y);

  // 头部与发带：背面视角下斗笠直接遮盖后脑，发带改为垂于后颈两侧
  if (backBlend < 0.72) {
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.ellipse(f * 1.5 * (1 - vBlend), 2.5 + frontBlend * 1.5, 8.2, 9.2, f * 0.12 * (1 - vBlend), 0, Math.PI * 2);
    ctx.fill();
  }

  if (backBlend > 0.45) {
    // 背面垂于笠檐下的双缕发带/系带
    const sw = Math.sin(rig.animTime * 0.8) * 2.4;
    drawCalligraphicRibbon(ctx, [
      { x: -4.5, y: 2 }, { x: -6.5 + sw * 0.6, y: 11 }, { x: -8.0 + sw, y: 19 },
    ], { wStart: 3.4, wMid: 2.2, wEnd: 0.4, fillStyle: INK.CHAR, wobble: 0.22 });
    drawCalligraphicRibbon(ctx, [
      { x: 4.5, y: 2 }, { x: 6.0 + sw * 0.5, y: 10 }, { x: 7.5 + sw * 0.9, y: 17 },
    ], { wStart: 3.0, wMid: 2.0, wEnd: 0.4, fillStyle: INK.CHAR, wobble: 0.22 });
  } else if (frontBlend < 0.45) {
    drawCalligraphicRibbon(ctx, [
      { x: -f * 5, y: 1 }, { x: -f * 14, y: 7 }, { x: -f * 22, y: 11 },
    ], { wStart: 4.5, wMid: 3.0, wEnd: 0.4, fillStyle: INK.CHAR, wobble: 0.25 });
  }

  ctx.rotate(tilt);

  // 3/4 俯视斗笠：朝上走时笠檐圆润展开、笠顶下移、俯视竹篾放射纹毕现！
  const hatRx = lerp(34.5, 33.0, vBlend);
  const brimRy = lerp(8.2, backBlend >= frontBlend ? 17.8 : 12.2, vBlend);
  const brimCy = lerp(-4.0, backBlend >= frontBlend ? -4.5 : -2.2, vBlend);
  const apexY = lerp(-24.5, backBlend >= frontBlend ? -12.5 : -21.0, vBlend);

  if (backBlend > 0.45) {
    // 背面俯视圆顶斗笠主体
    const domeGrad = ctx.createRadialGradient(-8, apexY - 3, 2, 0, brimCy, hatRx);
    if (silhouetteOnly) {
      domeGrad.addColorStop(0, INK.CHAR); domeGrad.addColorStop(1, INK.CHAR);
    } else {
      const hp = (rig.attireSpec || getHeroAttireSpec(rig.attireId)).palette;
      domeGrad.addColorStop(0, hp.hatTop);
      domeGrad.addColorStop(0.45, hp.hatMid);
      domeGrad.addColorStop(0.82, hp.hatBot);
      domeGrad.addColorStop(1, '#110d0a');
    }
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.ellipse(0, brimCy, hatRx, brimRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 上沿锥顶弧线让斗笠仍带挺拔尖顶质感
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.moveTo(-hatRx + 1, brimCy - 1);
    ctx.quadraticCurveTo(-14, apexY - 3, 0, apexY - 6);
    ctx.quadraticCurveTo(14, apexY - 3, hatRx - 1, brimCy - 1);
    ctx.closePath();
    ctx.fill();

    // 浓墨外檐轮廓
    ctx.strokeStyle = INK.CHAR;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, brimCy, hatRx, brimRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (!silhouetteOnly) {
      // 360° 放射状竹篾纹（强俯视背影锚点！）
      ctx.strokeStyle = 'rgba(236, 215, 174, 0.5)';
      ctx.lineWidth = 0.95;
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const ex = Math.cos(a) * (hatRx - 2.5);
        const ey = brimCy + Math.sin(a) * (brimRy - 2.0);
        ctx.beginPath();
        ctx.moveTo(0, apexY - 3);
        ctx.quadraticCurveTo(ex * 0.48, lerp(apexY - 3, ey, 0.45) - 1.5, ex, ey);
        ctx.stroke();
      }
      // 左侧天光高光弧
      ctx.strokeStyle = 'rgba(246, 236, 212, 0.34)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.ellipse(0, brimCy, hatRx - 1.5, brimRy - 1.5, 0, Math.PI * 0.95, Math.PI * 1.58);
      ctx.stroke();

      const hp2 = (rig.attireSpec || getHeroAttireSpec(rig.attireId)).palette;
      if (hp2.hatRimTint) {
        ctx.strokeStyle = hp2.hatRimTint;
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.ellipse(0, brimCy, hatRx - 0.8, brimRy - 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = hp2.hatBead || INK.CINNABAR;
      ctx.beginPath();
      ctx.ellipse(0, apexY - 3.2, 3.8, 3.0, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 侧面 / 正面斗笠（正面时压低前檐，遮眉带侠客压迫感）
    ctx.fillStyle = INK.CHAR;
    ctx.beginPath();
    ctx.ellipse(0, brimCy, hatRx, brimRy, 0, 0, Math.PI * 2);
    ctx.fill();

    const hatGrad = ctx.createLinearGradient(-26, apexY, 24, brimCy + 2);
    if (silhouetteOnly) {
      hatGrad.addColorStop(0, INK.CHAR); hatGrad.addColorStop(1, INK.CHAR);
    } else {
      const hpF = (rig.attireSpec || getHeroAttireSpec(rig.attireId)).palette;
      hatGrad.addColorStop(0, hpF.hatTop); hatGrad.addColorStop(0.42, hpF.hatMid);
      hatGrad.addColorStop(0.78, hpF.hatBot); hatGrad.addColorStop(1, '#120e0b');
    }
    ctx.fillStyle = hatGrad;
    ctx.beginPath();
    ctx.moveTo(-hatRx - 0.5, brimCy + 0.5);
    ctx.quadraticCurveTo(-13, lerp(brimCy, apexY, 0.42), 0, apexY);
    ctx.quadraticCurveTo(13, lerp(brimCy, apexY, 0.42), hatRx + 0.5, brimCy + 0.5);
    ctx.quadraticCurveTo(0, brimCy + lerp(7.3, 12.0, frontBlend), -hatRx - 0.5, brimCy + 0.5);
    ctx.closePath();
    ctx.fill();

    drawCalligraphicRibbon(ctx, [
      { x: -hatRx - 1, y: brimCy + 0.5 }, { x: -16, y: lerp(brimCy, apexY, 0.45) }, { x: 0, y: apexY }, { x: 16, y: lerp(brimCy, apexY, 0.45) }, { x: hatRx + 1, y: brimCy + 0.5 },
    ], { wStart: 1.8, wMid: 2.8, wEnd: 1.8, fillStyle: INK.CHAR, wobble: 0.2 });

    if (!silhouetteOnly) {
      ctx.strokeStyle = 'rgba(236, 215, 174, 0.28)';
      ctx.lineWidth = 0.95;
      for (const bx of [-22, -11, 0, 11, 22]) {
        ctx.beginPath(); ctx.moveTo(0, apexY + 1); ctx.quadraticCurveTo(bx * 0.45, lerp(brimCy, apexY, 0.38), bx, brimCy + 1 + frontBlend * 3.5); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(246, 236, 212, 0.36)';
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(-hatRx + 0.5, brimCy + 0.2); ctx.quadraticCurveTo(-13, lerp(brimCy, apexY, 0.42), -1, apexY + 0.5); ctx.stroke();
      const hpF2 = (rig.attireSpec || getHeroAttireSpec(rig.attireId)).palette;
      if (hpF2.hatRimTint) {
        ctx.strokeStyle = hpF2.hatRimTint;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-hatRx + 1.0, brimCy + 0.5);
        ctx.quadraticCurveTo(0, brimCy + lerp(7.1, 11.6, frontBlend), hatRx - 1.0, brimCy + 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = hpF2.hatBead || INK.CINNABAR;
      ctx.beginPath(); ctx.ellipse(0, apexY - 0.2, 3.5, 2.7, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawHeroCollapseAndFallen(ctx, bank, rig, silhouetteOnly) {
  const f = rig.faceSign || 1;
  const gx = rig.x;
  const gy = rig.y;
  const t = clamp(rig.deathT || 0, 0, 1);
  const ease = 1 - Math.pow(1 - t, 3);

  ctx.save();
  if (!silhouetteOnly) {
    ctx.globalAlpha = 0.64;
    ctx.drawImage(bank.groundShadow, gx - (48 + ease * 18), gy - 14, 96 + ease * 36, 28);
    ctx.globalAlpha = 1;
  }

  const bodyRise = (1 - ease) * 38;
  const bodySpan = 18 + ease * 28;

  // 倒地身躯与大氅墨影（朝后仰伏）
  drawCalligraphicRibbon(ctx, [
    { x: gx + f * bodySpan * 0.85, y: gy - 4 },
    { x: gx + f * bodySpan * 0.12, y: gy - 12 - bodyRise * 0.65 },
    { x: gx - f * bodySpan * 0.72, y: gy - 7 - bodyRise },
  ], { wStart: 12, wMid: 17, wEnd: 9.5, fillStyle: silhouetteOnly ? INK.CHAR : INK.DARK, wobble: 0.28 });

  if (!silhouetteOnly) {
    drawCalligraphicRibbon(ctx, [
      { x: gx + f * (bodySpan * 0.9), y: gy - 2 },
      { x: gx + f * (bodySpan * 0.15), y: gy - 9 - bodyRise * 0.45 },
      { x: gx - f * (bodySpan * 0.45), y: gy - 4 - bodyRise * 0.5 },
    ], { wStart: 7, wMid: 12, wEnd: 4, fillStyle: INK.HEAVY, wobble: 0.25 });
    // 朱砂腰绳点缀
    drawCalligraphicRibbon(ctx, [
      { x: gx + f * 6, y: gy - 7 - bodyRise * 0.45 },
      { x: gx - f * 8, y: gy - 5 - bodyRise * 0.42 },
    ], { wStart: 3.0, wMid: 3.6, wEnd: 1.4, fillStyle: INK.CINNABAR, wobble: 0.15 });
  }

  // 脱手斜落沙地的长横刀与黑鞘
  const bladeX0 = gx + f * 8;
  const bladeY0 = gy + 2 - bodyRise * 0.25;
  drawCalligraphicRibbon(ctx, [
    { x: bladeX0, y: bladeY0 },
    { x: bladeX0 + f * 64, y: gy + 7 },
  ], { wStart: 3.4, wMid: 3.8, wEnd: 1.2, fillStyle: silhouetteOnly ? INK.CHAR : INK.STEEL });
  if (!silhouetteOnly) {
    ctx.fillStyle = INK.GOLD;
    ctx.fillRect(bladeX0 - 2, bladeY0 - 4, 4, 8);
  }

  // 头部与滚落在一旁倾斜的斗笠
  ctx.fillStyle = INK.CHAR;
  ctx.beginPath();
  ctx.ellipse(gx - f * (bodySpan * 0.78), gy - 9 - bodyRise, 8.2, 7.2, -f * 0.25, 0, Math.PI * 2);
  ctx.fill();

  const hatX = gx - f * (bodySpan * 0.92 + ease * 18);
  const hatY = gy - 4 - bodyRise * 0.85;
  ctx.save();
  ctx.translate(hatX, hatY);
  ctx.rotate(-f * (0.28 + ease * 0.22));
  ctx.fillStyle = silhouetteOnly ? INK.CHAR : '#3a2c1f';
  ctx.strokeStyle = INK.CHAR;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-27, 2);
  ctx.quadraticCurveTo(-10, -5, 0, -16);
  ctx.quadraticCurveTo(10, -5, 27, 2);
  ctx.quadraticCurveTo(0, 7, -27, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!silhouetteOnly) {
    ctx.fillStyle = INK.CINNABAR;
    ctx.beginPath();
    ctx.ellipse(0, -16.5, 2.8, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

export function drawSwordsmanInk(ctx, bank, rig, { showSkeleton = false, silhouetteOnly = false, renderMode = 'normal', timeId = 'dusk', actorScale = 0.62 } = {}) {
  const isInkDomain = renderMode === 'ink_domain';
  const bodySil = silhouetteOnly || isInkDomain;
  const j = resolvePaintPose(rig);
  if (!j || !j.head) return;
  const elevLift = rig.z ?? rig.elevVisual ?? 0;
  const groundLift = rig.groundZ ?? ((rig.elevation || 0) * 112);
  const airHeight = Math.max(0, elevLift - groundLift);
  ctx.save();
  if (actorScale !== 1) {
    const feetY = rig.y - groundLift;
    ctx.translate(rig.x, feetY);
    ctx.scale(actorScale, actorScale);
    ctx.translate(-rig.x, -feetY);
  }
  if (rig.animState === 'dead') {
    if (Math.abs(groundLift) > 0.1) ctx.translate(0, -groundLift);
    if (!silhouetteOnly) {
      drawCastInkShadow(ctx, rig.x, rig.y, { height: 22, radiusX: 46, radiusY: 12, timeId, shape: 'low', alphaScale: 0.85 });
    }
    drawHeroCollapseAndFallen(ctx, bank, rig, silhouetteOnly);
    ctx.restore();
    return;
  }
  const f = rig.faceSign;

  // 1. 地面投影始终锚定在脚下真实支撑地表 (-groundLift)；凌空滑索时不画崖壁假影！
  if (!silhouetteOnly && !rig.rappelRide) {
    const midX = (j.footNear.x + j.footFar.x) * 0.5;
    const span = Math.abs(j.footNear.x - j.footFar.x);
    const shScale = clamp(1 - airHeight / 195, 0.48, 1.0);
    const shAlpha = clamp(1 - airHeight / 175, 0.30, 1.0);
    ctx.save();
    if (Math.abs(groundLift) > 0.1) ctx.translate(0, -groundLift);
    drawCastInkShadow(ctx, midX, rig.y + 1, {
      height: 92 * shScale,
      radiusX: (24 + span * 0.28) * shScale,
      radiusY: 9.5 * shScale,
      timeId,
      shape: 'human',
      alphaScale: shAlpha,
    });
    if (rig.stealthBlend > 0.05 && airHeight < 12 && Number.isFinite(rig.x) && Number.isFinite(rig.y)) {
      const sg = ctx.createRadialGradient(rig.x, rig.y - 24, 6, rig.x, rig.y - 24, 58);
      sg.addColorStop(0, `rgba(18, 16, 14, ${(rig.stealthBlend * 0.34).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(18, 16, 14, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(rig.x, rig.y - 12, 56, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 0.5 轻功 / 跳跃 / 坠星劈空间水墨残影（每个残影各自保留生成瞬间的独立空中高度 af.z！）
  if (!silhouetteOnly) {
    for (const af of rig.afterimages) {
      const r = clamp(af.life / af.maxLife, 0, 1);
      const afLift = af.z ?? elevLift;
      ctx.save();
      if (Math.abs(afLift) > 0.1) ctx.translate(0, -afLift);
      ctx.globalAlpha = r * (af.isDeparture ? 0.42 : 0.24);
      drawInkSilhouetteSheet(ctx, af.cloakTop, af.cloakBot, {
        fillTop: af.isDeparture ? INK.DARK : INK.LIGHT,
        fillBot: INK.CLEAR, rimLight: false, hemNotch: true, silhouetteOnly: false,
      });
      drawCalligraphicRibbon(ctx, [af.joints.pelvis, af.joints.chest, af.joints.head], {
        wStart: 11, wMid: 14, wEnd: 7, fillStyle: af.isDeparture ? INK.HEAVY : INK.LIGHT, dryStreaks: 1,
      });
      if (af.joints.head) {
        ctx.fillStyle = af.isDeparture ? INK.DARK : INK.HEAVY;
        ctx.beginPath();
        ctx.ellipse(af.joints.head.x, af.joints.head.y - 4, 28, (af.joints.backBlend > 0.45 ? 14 : 7), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 角色本体与刀光随真 Z 轴腾空抬升
  if (Math.abs(elevLift) > 0.1) ctx.translate(0, -elevLift);

  // 0. 居合穿身朱砂长痕（横贯残影）
  for (const bm of rig.iaidoBeams) {
    const r = Math.max(0, bm.life / bm.maxLife);
    drawCalligraphicRibbon(ctx, [{ x: bm.x1, y: bm.y1 }, { x: bm.x2, y: bm.y2 }], {
      wStart: 2, wMid: 18 * r, wEnd: 1.5, fillStyle: INK.CHAR, alpha: r * 0.85, dryStreaks: silhouetteOnly ? 0 : 1,
    });
    if (!silhouetteOnly) {
      drawCalligraphicRibbon(ctx, [{ x: bm.x1, y: bm.y1 }, { x: bm.x2, y: bm.y2 }], {
        wStart: 1, wMid: 7.5 * r, wEnd: 0.8, fillStyle: INK.CINNABAR_HI || '#c82b20', alpha: r,
      });
      drawCalligraphicRibbon(ctx, [{ x: bm.x1, y: bm.y1 }, { x: bm.x2, y: bm.y2 }], {
        wStart: 0.5, wMid: 2.2 * r, wEnd: 0.4, fillStyle: INK.PAPER_BRIGHT, alpha: r,
      });
    }
  }

  // 0.45 轻功瞬移「墨影缩地」贯穿墨痕 + 起止点烟墨波纹（八向皆具瞬移掠影爽感！）
  if (rig.blinkTraces && rig.blinkTraces.length > 0) {
    for (const tr of rig.blinkTraces) {
      const r = clamp(tr.life / tr.maxLife, 0, 1);
      const dist = Math.hypot(tr.x2 - tr.x1, tr.y2 - tr.y1);
      if (dist < 6) continue;
      const nx = -(tr.y2 - tr.y1) / dist;
      const ny =  (tr.x2 - tr.x1) / dist;
      const midX = (tr.x1 + tr.x2) * 0.5;
      const midY = (tr.y1 + tr.y2) * 0.5;

      // 三道平行飞白主墨带（躯干/肩/腰三层高度拖出缩地瞬影）
      for (const [hOff, lat, wPeak, aMul] of [
        [-72,  0,   14, 0.55],
        [-54,  8,   11, 0.44],
        [-38, -8,   10, 0.40],
      ]) {
        drawCalligraphicRibbon(ctx, [
          { x: tr.x1 + nx * lat * 0.5, y: tr.y1 + hOff + ny * lat * 0.5 },
          { x: midX  + nx * lat,       y: midY  + hOff + ny * lat },
          { x: tr.x2 + nx * lat * 0.3, y: tr.y2 + hOff + ny * lat * 0.3 },
        ], {
          wStart: 1.5, wMid: wPeak * r, wEnd: 1.2,
          fillStyle: INK.CHAR, alpha: r * aMul, wobble: 0.22, dryStreaks: silhouetteOnly ? 0 : 1,
        });
      }
      // 一缕朱砂红腰带残丝穿墨而过
      if (!silhouetteOnly) {
        drawCalligraphicRibbon(ctx, [
          { x: tr.x1, y: tr.y1 - 56 },
          { x: midX - nx * 4, y: midY - 58 - ny * 4 },
          { x: tr.x2, y: tr.y2 - 56 },
        ], { wStart: 0.8, wMid: 3.6 * r, wEnd: 0.6, fillStyle: INK.CINNABAR, alpha: r * 0.72, wobble: 0.14 });

        // 起点消散墨圈
        ctx.save();
        ctx.strokeStyle = `rgba(28, 22, 18, ${(r * 0.38).toFixed(3)})`;
        ctx.lineWidth = 2.0 * r;
        ctx.beginPath();
        ctx.ellipse(tr.x1, tr.y1 - 2, 16 + (1 - r) * 26, 7 + (1 - r) * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

      // 0.5 与 1. 已前置到独立高度层绘制，此处无缝衔接蓄力聚势金墨丝

  // 1.5 蓄力 / 崩山 / 居合入鞘聚势向心金墨丝（无死板进度圆圈）
  const inGatherBeat = Boolean(
    rig.combat.activeMove
    && rig.combat.activeMove.gatherEnd
    && (rig.combat.elapsed / rig.combat.activeMove.duration) <= rig.combat.activeMove.gatherEnd,
  );
  const inDrawGather = rig.animState === 'draw_stance' && (rig.combat.drawHold || 0) > 0.02;
  if (rig.combat.charging || inGatherBeat || inDrawGather) {
    const ratio = rig.combat.charging
      ? clamp(rig.combat.chargeTime / CHARGE_READY, 0, 1)
      : inDrawGather
        ? clamp((rig.combat.drawHold || 0) / 0.24, 0, 1)
        : clamp((rig.combat.elapsed / rig.combat.activeMove.duration) / rig.combat.activeMove.gatherEnd, 0, 1);
    const ready = rig.combat.charging ? rig.combat.chargeReady : inDrawGather ? Boolean(rig.combat.drawReady) : ratio > 0.72;
    const focusX = j.weapon.gripPos ? j.weapon.gripPos.x : j.chest.x;
    const focusY = j.weapon.gripPos ? j.weapon.gripPos.y : j.chest.y;
    drawGatherQiWisps(ctx, focusX, focusY, ratio, ready, performance.now() * 0.001, silhouetteOnly);
    if (inDrawGather && ready && !silhouetteOnly) {
      const pulse = 0.78 + 0.22 * Math.sin(performance.now() * 0.028);
      const starR = 16 * pulse;
      ctx.save();
      ctx.translate(focusX, focusY);
      ctx.strokeStyle = 'rgba(255, 240, 168, 0.96)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-starR, 0); ctx.lineTo(starR, 0);
      ctx.moveTo(0, -starR * 0.85); ctx.lineTo(0, starR * 0.85);
      ctx.stroke();
      ctx.fillStyle = '#fff9df';
      ctx.beginPath(); ctx.arc(0, 0, 3.6 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  const backBlend = j.backBlend || 0;
  const frontBlend = j.frontBlend || 0;
  const vBlend = j.verticalBlend || 0;
  const chargeGlow = rig.combat.chargeReady || rig.combat.drawReady || rig.combat.riposteWindow > 0 || (rig.combat.emberTimer > 0) || (rig.combat.activeMove && rig.combat.activeMove.id === 'heavy_cleave' && (rig.combat.elapsed / rig.combat.activeMove.duration) < 0.56);
  // 纵向步态景深明暗：离镜头较远的一条腿微降对比(INK.HEAVY)，离镜头较近的一条腿沉稳浓墨(INK.DARK)，跨步层次一目了然！
  const farLegReceded = backBlend > 0.5 ? (j.footFar.y < j.footNear.y - 2)
    : frontBlend > 0.5 ? (j.footFar.y < j.footNear.y - 2) : true;
  const nearLegReceded = (backBlend > 0.5 || frontBlend > 0.5) && (j.footNear.y < j.footFar.y - 2);
  const legOptsFar = {
    fillLeg: silhouetteOnly ? INK.CHAR : (farLegReceded ? (vBlend > 0.5 ? INK.HEAVY : INK.LIGHT) : INK.DARK),
    fillBoot: farLegReceded ? INK.HEAVY : INK.CHAR,
    bootPitch: j.bootPitchFar || 0,
    silhouetteOnly,
    backBlend,
    frontBlend,
    lift: j.legFarLift || 0,
  };
  const legOptsNear = {
    fillLeg: silhouetteOnly ? INK.CHAR : (nearLegReceded ? INK.HEAVY : INK.DARK),
    fillBoot: nearLegReceded ? INK.HEAVY : INK.CHAR,
    bootPitch: j.bootPitchNear || 0,
    silhouetteOnly,
    backBlend,
    frontBlend,
    lift: j.legNearLift || 0,
  };
  const attireSpec = rig.attireSpec || getHeroAttireSpec(rig.attireId);
  const ap = attireSpec.palette;
  const painted = !silhouetteOnly && heroSuitReady(j);
  const beltW = lerp(11.2, 11.4, vBlend);
  const drawBeltAndSash = () => {
    if (painted) {
      paintHem(ctx, j, 'hero', f, 1, rig.skirtRear.nodes.at(-1));
    }
    drawCalligraphicRibbon(ctx, [
      { x: j.pelvis.x - f * beltW, y: j.pelvis.y - 3.2 },
      { x: j.pelvis.x,             y: j.pelvis.y - 1.5 },
      { x: j.pelvis.x + f * beltW, y: j.pelvis.y - 3.2 },
    ], { wStart: 7.5, wMid: 9.2, wEnd: 7.4, fillStyle: silhouetteOnly ? INK.CHAR : ap.belt, wobble: 0.15 });
    if (!silhouetteOnly) {
      drawCalligraphicRibbon(ctx, [
        { x: j.pelvis.x - f * (beltW - 0.8), y: j.pelvis.y - 1.4 },
        { x: j.pelvis.x,                     y: j.pelvis.y + 0.5 },
        { x: j.pelvis.x + f * (beltW - 0.8), y: j.pelvis.y - 1.8 },
      ], { wStart: 3.6, wMid: 4.4, wEnd: 3.2, fillStyle: ap.sash, wobble: 0.1 });
      drawCalligraphicRibbon(ctx, rig.sash.nodes, {
        wStart: 5.5, wMid: 4.3, wEnd: 0.7, fillStyle: ap.sash, wobble: 0.15, dryStreaks: 1,
      });
    }
  };
  const drawAttireShoulderPlates = () => {
    if (silhouetteOnly || ap.shoulderStyle === 'none') return;
    const isFrost = ap.shoulderStyle === 'frost_jade';
    const isDragon = ap.shoulderStyle === 'dragon_scale';
    const isSteppe = ap.shoulderStyle === 'steppe_pelt';
    if (!isFrost && !isDragon && !isSteppe) return;
    ctx.save();
    for (const [sh, sign, elbow] of [[j.shFar, 1, j.elbowFar], [j.shNear, -1, j.elbowNear]]) {
      ctx.save();
      ctx.translate(sh.x, sh.y - 1);
      const bend = (sh.x - elbow.x) / Math.max(1, Math.hypot(sh.x - elbow.x, sh.y - elbow.y));
      ctx.rotate(f * sign * .13 + bend * .46);
      if (isFrost) {
        ctx.fillStyle = '#cbe4ee';
        ctx.strokeStyle = '#1b2e38';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(-9, -2);
        ctx.quadraticCurveTo(0, -6.5, 9.5, -1);
        ctx.lineTo(7.5, 5.2);
        ctx.quadraticCurveTo(0, 7.2, -7.5, 4.5);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#eefaff';
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.moveTo(-6, -1); ctx.quadraticCurveTo(0, -3.5, 6.5, 0); ctx.stroke();
      } else if (isDragon) {
        ctx.fillStyle = '#1a4246';
        ctx.strokeStyle = '#0e1f22';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.2, 5.4, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#5bd2ba';
        ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.arc(0, 0.5, 6.2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      } else if (isSteppe) {
        // 逐风牧野装 · 浅赭毛毡苇编披肩 + 金丝滚边
        ctx.fillStyle = '#c4a87a';
        ctx.strokeStyle = '#382a1c';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-10.5, -1.5);
        ctx.quadraticCurveTo(0, -6.2, 10.5, -1.0);
        ctx.lineTo(8.5, 6.2);
        ctx.quadraticCurveTo(0, 8.2, -8.5, 5.5);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#e8c474';
        ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.moveTo(-7.5, 3.6); ctx.quadraticCurveTo(0, 5.6, 7.5, 4.0); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  };
  const bv = rig.buildVisuals || {};
  const frostActive = Boolean((rig.frostBladeTimer || 0) > 0 || (rig.skills && rig.skills.galeBlade && rig.combat.charging));
  const fireActive = Boolean(bv.fireBlade || rig.combat.emberTimer > 0);
  const drawBladeAndTassel = () => {
    drawWeaponBlade(ctx, j.weapon, f, {
      silhouetteOnly,
      chargeReady: chargeGlow,
      frostActive,
      fireActive,
      bladeTint: bv.bladeTint,
      edgeTint: bv.edgeTint,
    });
    if (!silhouetteOnly) {
      drawCalligraphicRibbon(ctx, rig.tassel.nodes, {
        wStart: 2.8, wMid: 2.2, wEnd: 0.5, fillStyle: bv.tasselColor || INK.CINNABAR, wobble: 0.12,
      });
    }
  };
  const drawCloakUnifiedSheet = (isBack = false) => {
    drawInkSilhouetteSheet(ctx, rig.cloakTop.nodes, rig.cloakBot.nodes, {
      fillTop: bodySil ? '#110f0d' : (isBack ? ap.cloakFrontTop : ap.cloakBackTop),
      fillBot: bodySil ? '#110f0d' : (isBack ? ap.cloakFrontBot : ap.cloakBackBot),
      alpha: bodySil ? 1 : (isBack ? 0.97 : 0.94),
      rimLight: isBack && !bodySil,
      folds: isBack
        ? [{ bias: 0.32, dark: false }, { bias: 0.64, dark: true }]
        : [{ bias: 0.48, dark: true }],
      hemNotch: true,
      silhouetteOnly: bodySil,
    });
    if (isBack && painted && !bodySil) {
      // Fold the upper edge into the collar instead of cutting a straight
      // line across both sleeves. Use the cloth pins, including gait sway.
      const left = rig.cloakBot.nodes, right = rig.cloakTop.nodes;
      const l = left[0], r = right[0];
      ctx.save();
      ctx.fillStyle = ap.cloakFrontTop;
      ctx.strokeStyle = '#15151b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y + 1);
      ctx.quadraticCurveTo(l.x, j.neck.y + 2, j.neck.x, j.neck.y);
      ctx.quadraticCurveTo(r.x, j.neck.y + 2, r.x, r.y + 1);
      ctx.quadraticCurveTo(j.chest.x, j.chest.y + 11, l.x, l.y + 1);
      ctx.fill(); ctx.stroke();
      for (let k = 1; k < 6; k++) {
        const u = k / 6;
        ctx.beginPath();
        ctx.moveTo(lerp(l.x, r.x, u * .7 + .15), j.neck.y + 5);
        for (let i = 1; i < left.length; i++) {
          ctx.lineTo(lerp(left[i].x, right[i].x, u), lerp(left[i].y, right[i].y, u));
        }
        ctx.strokeStyle = k % 2 ? 'rgba(148,144,139,.21)' : 'rgba(12,12,17,.45)';
        ctx.lineWidth = k % 2 ? .85 : 2.2;
        ctx.stroke();
      }
      ctx.restore();
    }
  };
  const drawCloakBackSheet = () => {
    drawInkSilhouetteSheet(ctx, rig.cloakTop.nodes, rig.cloakMid.nodes, {
      fillTop: bodySil ? '#110f0d' : ap.cloakBackTop, fillBot: bodySil ? '#110f0d' : ap.cloakBackBot, alpha: bodySil ? 1 : 0.94,
      rimLight: false, folds: [{ bias: 0.45, dark: true }], hemNotch: true, silhouetteOnly: bodySil,
    });
  };
  const drawCloakFrontSheet = () => {
    drawInkSilhouetteSheet(ctx, rig.cloakMid.nodes, rig.cloakBot.nodes, {
      fillTop: bodySil ? '#110f0d' : ap.cloakFrontTop, fillBot: bodySil ? '#110f0d' : ap.cloakFrontBot, alpha: bodySil ? 1 : 0.97,
      rimLight: !bodySil, folds: [{ bias: 0.32, dark: false }, { bias: 0.66, dark: true }], hemNotch: true, silhouetteOnly: bodySil,
    });
  };
  const drawScarfRibbon = () => {
    drawCalligraphicRibbon(ctx, rig.scarf.nodes, {
      wStart: 8.2, wMid: 6.0, wEnd: 0.9, fillStyle: silhouetteOnly ? INK.CHAR : ap.scarf,
      wobble: 0.22, dryStreaks: silhouetteOnly ? 0 : 1,
    });
    // Scarf knot stays on the collar as the free end follows the cloth chain.
    if (!bodySil && !painted && ap.shoulderStyle === 'none') {
      ctx.save();
      ctx.translate(j.neck.x, j.neck.y);
      ctx.scale(f, 1);
      ctx.fillStyle = ap.scarf;
      ctx.beginPath();
      ctx.moveTo(-12, -3); ctx.lineTo(9, -1); ctx.lineTo(6, 6);
      ctx.quadraticCurveTo(-6, 3, -13, 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ee9659'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(4, 1); ctx.stroke();
      ctx.restore();
    }
  };

  // 基础 Space 垫步保持实体武侠身形（不半透虚化），将化墨消散彻底留给琴魔传承「逐影瞬移」！
  const blinkBodyAlpha = 1.0;
  const concealed = Boolean(rig.crouching && (rig.inStealthCover || rig.inCoverShadow));
  if (!silhouetteOnly && (rig.crouchStanceBlend || 0) > 0.25) {
    // 脚下极克制的静步水墨敛息细环（隐匿于苇丛/墙影时转作淡青墨晕，一眼读出潜行状态）
    ctx.save();
    const cbVis = rig.crouchStanceBlend || 0;
    ctx.strokeStyle = concealed
      ? `rgba(118, 178, 172, ${(0.42 * cbVis).toFixed(3)})`
      : `rgba(42, 36, 30, ${(0.28 * cbVis).toFixed(3)})`;
    ctx.lineWidth = concealed ? 1.8 : 1.3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(rig.x, rig.y + 1, 24, 9.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const concealAlpha = (!bodySil && concealed) ? 0.74 : 1.0;
  ctx.save();
  ctx.globalAlpha *= blinkBodyAlpha * concealAlpha;
  // 玄墨剑境保持主角工笔玄青劲装、白领与朱砂腰带的锐利层次（取消模糊白边光晕！）

  if (backBlend > 0.5) {
    // === 背面层级反转（朝上走）：刀与双臂压在身后，后背、后衣摆、大氅与俯视圆斗笠层层覆于最前！ ===
    drawBladeAndTassel();
    drawMartialArm(ctx, j.shFar, j.elbowFar, j.handFar, f, {
      fillSleeve: ap.sleeveFar, fillBracer: ap.bracerFar, silhouetteOnly, verticalBlend: vBlend, isNear: false, painted,
    });
    drawMartialArm(ctx, j.shNear, j.elbowNear, j.handNear, f, {
      fillSleeve: ap.sleeveNear, fillBracer: ap.bracerNear, silhouetteOnly, verticalBlend: vBlend, isNear: true, painted,
    });
    // 双腿按脚底 Y 从远到近排层（抬起迈前的脚在后、踩地蹬后的脚在前）
    if (j.footFar.y <= j.footNear.y) {
      drawMartialLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, legOptsFar);
      drawMartialLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, legOptsNear);
    } else {
      drawMartialLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, legOptsNear);
      drawMartialLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, legOptsFar);
    }
    drawMartialTorso(ctx, j, f, silhouetteOnly, rig.hitFlash, ap);
    drawSplitSkirt(ctx, rig, f, false, silhouetteOnly, j);
    drawScabbard(ctx, j.weapon, silhouetteOnly, bv.scabbardTrim);
    drawBeltAndSash();
    drawCloakUnifiedSheet(true);
    drawAttireShoulderPlates();
    drawScarfRibbon();
    drawBambooHatAndHead(ctx, j, rig, silhouetteOnly);
  } else if (frontBlend > 0.5) {
    // === 正面层级（朝下走）：整幅连续大氅与刀鞘退至身后，正面交领、双腿与压檐斗笠居前 ===
    drawCloakUnifiedSheet(false);
    drawScarfRibbon();
    drawScabbard(ctx, j.weapon, silhouetteOnly, bv.scabbardTrim);
    drawSplitSkirt(ctx, rig, f, false, silhouetteOnly, j);
    if (j.footFar.y <= j.footNear.y) {
      drawMartialLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, legOptsFar);
      drawMartialLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, legOptsNear);
    } else {
      drawMartialLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, legOptsNear);
      drawMartialLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, legOptsFar);
    }
    drawMartialTorso(ctx, j, f, silhouetteOnly, rig.hitFlash, ap);
    drawSplitSkirt(ctx, rig, f, true, silhouetteOnly, j);
    drawBeltAndSash();
    drawMartialArm(ctx, j.shFar, j.elbowFar, j.handFar, f, {
      fillSleeve: ap.sleeveFar, fillBracer: ap.bracerFar, silhouetteOnly, verticalBlend: vBlend, isNear: false, painted,
    });
    drawBladeAndTassel();
    drawMartialArm(ctx, j.shNear, j.elbowNear, j.handNear, f, {
      fillSleeve: ap.sleeveNear, fillBracer: ap.bracerNear, silhouetteOnly, verticalBlend: vBlend, isNear: true, painted,
    });
    drawAttireShoulderPlates();
    drawBambooHatAndHead(ctx, j, rig, silhouetteOnly);
  } else {
    // === 经典 3/4 侧身层级 ===
    drawCloakBackSheet();
    drawSplitSkirt(ctx, rig, f, false, silhouetteOnly, j);
    drawMartialLeg(ctx, j.hipFar, j.kneeFar, j.footFar, f, legOptsFar);
    drawScabbard(ctx, j.weapon, silhouetteOnly, bv.scabbardTrim);
    const farArm = () => {
      drawMartialArm(ctx, j.shFar, j.elbowFar, j.handFar, f, {
        fillSleeve: ap.sleeveFar, fillBracer: ap.bracerFar, silhouetteOnly, verticalBlend: vBlend, isNear: false, painted,
      });
    };
    if (!j.farForward) farArm();
    drawMartialTorso(ctx, j, f, silhouetteOnly, rig.hitFlash, ap);
    drawMartialLeg(ctx, j.hipNear, j.kneeNear, j.footNear, f, legOptsNear);
    drawSplitSkirt(ctx, rig, f, true, silhouetteOnly, j);
    drawBeltAndSash();
    drawCloakFrontSheet();
    drawScarfRibbon();
    if (j.farForward) farArm();
    drawBladeAndTassel();
    drawMartialArm(ctx, j.shNear, j.elbowNear, j.handNear, f, {
      fillSleeve: ap.sleeveNear, fillBracer: ap.bracerNear, silhouetteOnly, verticalBlend: vBlend, isNear: true, painted,
    });
    drawAttireShoulderPlates();
    drawBambooHatAndHead(ctx, j, rig, silhouetteOnly);
  }
  ctx.restore();

  // 15.2 地域宝衣极克制周身自然气韵（冰晶霜甲淡寒微尘 / 蛟龙鳞甲涉水青碧水波）
  if (!silhouetteOnly && !isInkDomain && ap.auraStyle !== 'none') {
    const tA = performance.now() * 0.0022;
    ctx.save();
    if (ap.auraStyle === 'frost_mist') {
      for (let k = 0; k < 4; k++) {
        const ph = (tA * 0.45 + k * 0.27) % 1;
        const env = Math.sin(ph * Math.PI);
        const fx = j.chest.x + Math.sin(tA * 2.2 + k * 2.1) * 18 - f * ph * 10;
        const fy = j.pelvis.y + 4 - ph * 46;
        ctx.fillStyle = `rgba(214, 246, 255, ${(env * 0.56).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(fx, fy, 1.7 + (k % 2) * 0.8, 0, Math.PI * 2); ctx.fill();
      }
    } else if (ap.auraStyle === 'water_ripple' && rig.inWater) {
      const rp = (tA * 0.85) % 1;
      ctx.strokeStyle = `rgba(92, 214, 192, ${((1 - rp) * 0.58).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(rig.x, rig.y + 1, 14 + rp * 26, (14 + rp * 26) * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ap.auraStyle === 'steppe_wind' && (rig.animState === 'run' || rig.animState === 'walk' || rig.animState === 'dash')) {
      // 逐风牧野装 · 行步/疾跑时足边飘拂极淡浅金风丝
      const spdFactor = rig.animState === 'run' || rig.animState === 'dash' ? 1.0 : 0.45;
      for (let k = 0; k < 2; k++) {
        const ph = (tA * 1.15 + k * 0.5) % 1;
        const env = Math.sin(ph * Math.PI) * spdFactor;
        const wx0 = rig.x - f * (10 + ph * 28);
        const wy0 = rig.y - 16 - k * 14 + Math.sin(tA * 4 + k * 2) * 3;
        ctx.strokeStyle = `rgba(232, 206, 142, ${(env * 0.52).toFixed(3)})`;
        ctx.lineWidth = 1.35;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(wx0, wy0);
        ctx.quadraticCurveTo(wx0 - f * 12, wy0 - 3, wx0 - f * 24, wy0 + 1);
        ctx.stroke();
      }
    } else if (ap.auraStyle === 'thunder_arc' || (rig.thunderBladeTimer || 0) > 0) {
      // 辟雷玄羽衣 / 雷刃附魔：周身极克制苍紫微电丝（零刺眼花哨）
      const activeBlade = (rig.thunderBladeTimer || 0) > 0;
      const arcCnt = activeBlade ? 3 : 2;
      for (let k = 0; k < arcCnt; k++) {
        const ph = (tA * 1.45 + k * 0.37) % 1;
        const env = Math.sin(ph * Math.PI);
        const ax = j.chest.x + Math.sin(tA * 3.4 + k * 2.5) * (activeBlade ? 24 : 18);
        const ay = j.pelvis.y - ph * 44;
        ctx.strokeStyle = activeBlade
          ? `rgba(216, 196, 255, ${(env * 0.82).toFixed(3)})`
          : `rgba(176, 148, 246, ${(env * 0.46).toFixed(3)})`;
        ctx.lineWidth = activeBlade ? 1.8 : 1.25;
        ctx.beginPath();
        ctx.moveTo(ax - 4, ay + 5);
        ctx.lineTo(ax + 3, ay);
        ctx.lineTo(ax - 2, ay - 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 15.5 主角架刀 / 完美弹反护弧 & 弹反反击金芒提示
  if (!silhouetteOnly) {
    if (rig.animState === 'guard') {
      const isPerf = rig.combat.parryWindow > 0;
      const ga = typeof rig.facing === 'number' ? rig.facing : (f === 1 ? 0 : Math.PI);
      const rArc = isPerf ? 40 : 36;
      ctx.save();
      ctx.translate(j.chest.x + Math.cos(ga) * 10, j.chest.y + 4 + Math.sin(ga) * 8);
      ctx.scale(1.0, 1.0 - 0.22 * Math.abs(Math.sin(ga)));
      ctx.strokeStyle = isPerf ? 'rgba(255, 240, 176, 0.92)' : 'rgba(228, 238, 246, 0.65)';
      ctx.lineWidth = isPerf ? 3.6 : 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, rArc, ga - 0.92, ga + 0.92);
      ctx.stroke();
      ctx.restore();
    } else if (rig.combat.riposteWindow > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(244, 205, 104, ${Math.min(1, rig.combat.riposteWindow * 1.6).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(j.chest.x, j.chest.y, 38 + Math.sin(performance.now() * 0.03) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 16. 参数化狂草刀光月牙（顺滑 36 段曲线 + 飞白破丝，1:1 环绕刀锋）
  for (const ar of rig.slashArcs) {
    const a = clamp(ar.life / ar.maxLife, 0, 1);
    drawCalligraphicSlashArc(ctx, {
      cx: ar.cx, cy: ar.cy,
      radius: ar.radius,
      scaleX: ar.scaleX, scaleY: ar.scaleY,
      startAngle: ar.startAngle, endAngle: ar.endAngle,
      rotation: ar.rotation || 0,
      tiltY: ar.tiltY ?? 1.0,
      headT: ar.headT, tailT: ar.tailT,
      thickness: ar.thickness,
      alpha: a,
      accentColor: ar.accent,
      wash: frostActive && !fireActive ? 'frost' : null,
      heavy: ar.heavy,
      silhouetteOnly,
      seed: ar.seed,
    });
  }

  if (showSkeleton) drawSkeletonOverlay(ctx, j, rig);
  ctx.restore();
}

function drawSkeletonOverlay(ctx, j, rig) {
  ctx.save();
  ctx.strokeStyle = 'rgba(205, 48, 36, 0.85)';
  ctx.lineWidth = 1.5;
  const bones = [
    [j.pelvis, j.waist], [j.waist, j.chest], [j.chest, j.neck], [j.neck, j.head],
    [j.hipFar, j.kneeFar], [j.kneeFar, j.footFar],
    [j.hipNear, j.kneeNear], [j.kneeNear, j.footNear],
    [j.shFar, j.elbowFar], [j.elbowFar, j.handFar],
    [j.shNear, j.elbowNear], [j.elbowNear, j.handNear],
    [j.weapon.scabbardMouth, j.weapon.scabbardTail],
  ];
  if (!j.weapon.sheathed) bones.push([j.weapon.gripPos, j.weapon.bladeTip]);
  for (const [a, b] of bones) {
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.fillStyle = '#ffe599';
  for (const key of ['pelvis', 'chest', 'head', 'kneeNear', 'footNear', 'kneeFar', 'footFar', 'elbowNear', 'handNear', 'elbowFar', 'handFar']) {
    const p = j[key];
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(54, 148, 138, 0.68)';
  ctx.setLineDash([4, 3]);
  for (const ch of [rig.cloakTop, rig.cloakMid, rig.cloakBot, rig.skirtRear, rig.skirtFront, rig.scarf, rig.sash]) {
    ctx.beginPath();
    ch.nodes.forEach((n, idx) => (idx === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y)));
    ctx.stroke();
  }
  ctx.restore();
}
