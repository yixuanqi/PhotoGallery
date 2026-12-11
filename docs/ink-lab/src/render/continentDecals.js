// Phase 6 · P3: 32,000 × 19,000 连续大陆地表贴花层（建筑墙脚压土/碎砖、营火炭床、车辙压痕、动态焦痕与战后演化）
// - 静态贴花启动一次性构建并写入 512×512 空间哈希，渲染期 O(1) 视口裁剪，零运行时对象分配；
// - 动态战斗贴花采用固定上限环形缓冲（最多 48 枚），22s 自然淡出，零内存增长；
// - 完整兼容 Style E「玄墨领域」（焦墨/唯一朱红 #c82b20）。

import { clamp } from '../core/math.js';
import { createSpatialHash } from '../core/spatialHash.js';
import { CLIFF_H } from '../terrain/continentSpec.js';

const MAX_DYNAMIC_DECALS = 48;

function hashD(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createContinentDecals({
  heightCache,
  props = [],
  campfires = [],
  portals = [],
  strongholds = [],
}) {
  const staticHash = createSpatialHash(512);
  const staticDecals = [];
  const dynamicDecals = [];

  function registerStatic(d) {
    staticDecals.push(d);
    const pad = Math.max(d.rx || 48, d.ry || 28) + 16;
    staticHash.insertBounds(d, d.x - pad, d.y - pad, d.x + pad, d.y + pad);
  }

  // 1. 建筑与物件墙脚压土/碎石/草痕贴花（消除“直接贴在平地上的贴纸感”！）
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || !p.type) continue;
    const z = p.terrainZ ?? heightCache.sampleZ(p.x, p.y);
    const seed = p.x * 0.13 + p.y * 0.09 + i;

    if (p.type === 'gate_tower' || p.type === 'watchtower' || p.type === 'archway' || p.type === 'tea_shed') {
      const rx = p.type === 'archway' || p.type === 'tea_shed' ? 104 : (p.type === 'gate_tower' ? 76 : 62);
      const ry = p.type === 'archway' ? 28 : 30;
      registerStatic({ kind: 'foundation_pad', x: p.x, y: p.y + 4, z, rx, ry, seed, rubble: 5 });
    } else if (p.type === 'ruined_wall') {
      const w = p.w || 140;
      registerStatic({ kind: 'wall_skirt', x: p.x, y: p.y + 4, z, rx: w * 0.58, ry: 20, seed, rubble: 4 });
    } else if (p.type === 'pillar' || p.type === 'stone_lantern') {
      const isP = p.type === 'pillar';
      registerStatic({ kind: 'stone_base', x: p.x, y: p.y + 3, z, rx: isP ? 32 : 22, ry: isP ? 14 : 10, seed, rubble: isP ? 3 : 2 });
    } else if (p.type === 'brazier_stand' || p.type === 'incense_burner') {
      registerStatic({ kind: 'char_bed', x: p.x, y: p.y + 3, z, rx: 32, ry: 14, seed, intense: p.type === 'brazier_stand' });
    } else if (p.type === 'cart_wreck' || p.type === 'wood_barricade') {
      registerStatic({ kind: 'rut_patch', x: p.x, y: p.y + 5, z, rx: p.type === 'cart_wreck' ? 62 : 48, ry: 22, seed });
    } else if (p.type === 'war_drum') {
      registerStatic({ kind: 'arena_ring', x: p.x, y: p.y + 4, z, rx: 46, ry: 19, seed });
    }
  }

  // 2. 12 处营火炭灰压土圈
  for (let i = 0; i < campfires.length; i++) {
    const c = campfires[i];
    const z = c.terrainZ ?? heightCache.sampleZ(c.x, c.y);
    registerStatic({ kind: 'char_bed', x: c.x, y: c.y + 3, z, rx: 44, ry: 20, seed: c.x * 0.17 + i, intense: true });
  }

  // 3. 室内门户踏石压土区
  for (let i = 0; i < portals.length; i++) {
    const pt = portals[i];
    const z = pt.terrainZ ?? heightCache.sampleZ(pt.x, pt.y);
    const isTemple = pt.caveId === 'cave_ruined_shrine';
    registerStatic({
      kind: 'foundation_pad',
      x: pt.x,
      y: pt.y + 6,
      z,
      rx: isTemple ? 98 : 66,
      ry: isTemple ? 32 : 24,
      seed: pt.x * 0.11 + i,
      rubble: 5,
    });
  }

  // 4. 26 处据点中心压土场域 & 肃清后焦灰残幡演化贴花
  for (let i = 0; i < strongholds.length; i++) {
    const sh = strongholds[i];
    const z = sh.anchor.terrainZ ?? heightCache.sampleZ(sh.anchor.x, sh.anchor.y);
    const isBurnt = sh.regionId === 'east_road' || sh.regionId === 'citadel';
    registerStatic({
      kind: 'stronghold_ground',
      ownerId: sh.id,
      clearFact: sh.aftermath?.clearFact || null,
      x: sh.anchor.x,
      y: sh.anchor.y,
      z,
      rx: 155,
      ry: 74,
      seed: sh.anchor.x * 0.07 + i * 13,
      isBurnt,
    });
  }

  /** 添加动态战斗地表贴花（烈焰焦痕 / 处决墨血飞溅，环形覆写零泄漏） */
  function addBattleDecal(kind, wx, wy, { angle = 0, radius = 44, maxLife = 24 } = {}) {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
    const safeR = Number.isFinite(radius) && radius > 2 ? radius : 44;
    const safeLife = Number.isFinite(maxLife) && maxLife > 1 ? maxLife : 24;
    const z = heightCache.sampleZ(wx, wy);
    const entry = {
      kind, // 'scorch' | 'ink_blood'
      x: wx,
      y: wy,
      z,
      angle: Number.isFinite(angle) ? angle : 0,
      r: safeR,
      life: safeLife,
      maxLife: safeLife,
      seed: wx * 0.19 + wy * 0.11 + dynamicDecals.length * 7,
    };
    if (dynamicDecals.length >= MAX_DYNAMIC_DECALS) {
      dynamicDecals.shift();
    }
    dynamicDecals.push(entry);
  }

  function update(dt) {
    for (let i = dynamicDecals.length - 1; i >= 0; i--) {
      dynamicDecals[i].life -= dt;
      if (dynamicDecals[i].life <= 0) {
        dynamicDecals.splice(i, 1);
      }
    }
  }

  function drawStaticDecal(ctx, d, isDomain, isCleared) {
    const sy = d.y - d.z * CLIFF_H;
    ctx.save();
    ctx.translate(d.x, sy);

    if (d.kind === 'foundation_pad' || d.kind === 'wall_skirt' || d.kind === 'stone_base') {
      // 柔和压土暗缘（让建筑根部“陷进”地表而不是浮在表面）
      if (!isDomain) {
        const g = ctx.createRadialGradient(0, 0, d.rx * 0.18, 0, 0, d.rx);
        g.addColorStop(0, 'rgba(66, 46, 30, 0.26)');
        g.addColorStop(0.65, 'rgba(84, 60, 38, 0.13)');
        g.addColorStop(1, 'rgba(84, 60, 38, 0)');
        ctx.save();
        ctx.scale(1, d.ry / Math.max(1, d.rx));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, d.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // 墙角散落碎砖/碎石与贴脚枯草
      const cnt = d.rubble || 3;
      for (let k = 0; k < cnt; k++) {
        const a = hashD(d.seed + k * 7.3) * Math.PI * 2;
        const rr = 0.55 + hashD(d.seed + k * 11.1) * 0.42;
        const px = Math.cos(a) * d.rx * rr;
        const py = Math.sin(a) * d.ry * rr;
        const sz = 2.4 + hashD(d.seed + k * 5.7) * 3.4;
        ctx.fillStyle = isDomain ? '#181512' : (k % 2 === 0 ? '#76614c' : '#58493c');
        ctx.strokeStyle = isDomain ? '#110f0d' : 'rgba(28, 18, 12, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(px, py, sz * 1.15, sz * 0.68, a, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      // 两撮墙脚细草
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.45)' : 'rgba(78, 68, 42, 0.56)';
      ctx.lineWidth = 1.05;
      for (let gIdx = 0; gIdx < 2; gIdx++) {
        const gx = (gIdx === 0 ? -1 : 1) * d.rx * (0.62 + hashD(d.seed + gIdx * 19) * 0.24);
        const gy = (hashD(d.seed + gIdx * 23) - 0.3) * d.ry * 0.6;
        ctx.beginPath();
        ctx.moveTo(gx, gy); ctx.lineTo(gx - 3.5, gy - 7.5);
        ctx.moveTo(gx + 1.5, gy); ctx.lineTo(gx + 4.0, gy - 6.5);
        ctx.stroke();
      }
    } else if (d.kind === 'char_bed') {
      if (!isDomain) {
        const g = ctx.createRadialGradient(0, 0, d.rx * 0.14, 0, 0, d.rx);
        g.addColorStop(0, d.intense ? 'rgba(28, 20, 16, 0.44)' : 'rgba(42, 32, 24, 0.32)');
        g.addColorStop(0.58, 'rgba(62, 46, 34, 0.18)');
        g.addColorStop(1, 'rgba(62, 46, 34, 0)');
        ctx.save();
        ctx.scale(1, d.ry / Math.max(1, d.rx));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, d.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // 散落炭灰细点
      ctx.fillStyle = isDomain ? 'rgba(17, 15, 13, 0.55)' : 'rgba(30, 22, 18, 0.55)';
      for (let k = 0; k < 5; k++) {
        const a = hashD(d.seed + k * 9.1) * Math.PI * 2;
        const rr = 0.45 + hashD(d.seed + k * 4.3) * 0.42;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d.rx * rr, Math.sin(a) * d.ry * rr, 1.4 + (k % 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.kind === 'rut_patch') {
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.34)' : 'rgba(82, 58, 36, 0.28)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-d.rx * 0.85, -5); ctx.quadraticCurveTo(0, -1, d.rx * 0.85, -4);
      ctx.moveTo(-d.rx * 0.78, 8); ctx.quadraticCurveTo(0, 11, d.rx * 0.80, 7);
      ctx.stroke();
    } else if (d.kind === 'arena_ring') {
      ctx.strokeStyle = isDomain ? 'rgba(17, 15, 13, 0.32)' : 'rgba(72, 52, 34, 0.24)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    } else if (d.kind === 'stronghold_ground') {
      if (!isDomain) {
        const g = ctx.createRadialGradient(0, 0, d.rx * 0.16, 0, 0, d.rx);
        if (d.isBurnt || isCleared) {
          g.addColorStop(0, 'rgba(40, 30, 24, 0.24)');
          g.addColorStop(0.60, 'rgba(64, 48, 36, 0.11)');
          g.addColorStop(1, 'rgba(64, 48, 36, 0)');
        } else {
          g.addColorStop(0, 'rgba(92, 68, 42, 0.16)');
          g.addColorStop(0.65, 'rgba(92, 68, 42, 0.07)');
          g.addColorStop(1, 'rgba(92, 68, 42, 0)');
        }
        ctx.save();
        ctx.scale(1, d.ry / Math.max(1, d.rx));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, d.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // 据点肃清后，地上留下一截折断的敌军残红布幡与焦灰战痕（战后世界演化具象细节！）
      if (isCleared) {
        ctx.save();
        ctx.rotate(hashD(d.seed) * 0.6 - 0.3);
        ctx.strokeStyle = isDomain ? '#110f0d' : '#3a2a1e';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-24, 6); ctx.lineTo(18, -4); ctx.stroke();
        ctx.fillStyle = isDomain ? '#c82b20' : 'rgba(148, 42, 32, 0.72)';
        ctx.beginPath();
        ctx.moveTo(-12, 3); ctx.lineTo(14, -3); ctx.lineTo(8, 12); ctx.lineTo(-16, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function render(ctx, { viewRect, factsProxy = null, clearedOwnerIds = null, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    // 1. O(1) 视口裁剪静态地表贴花
    const padY = Math.ceil(3.0 * CLIFF_H) + 80;
    const cands = staticHash.queryRect(viewRect.x1 - 160, viewRect.y1 - 120, viewRect.x2 + 160, viewRect.y2 + padY);
    const seen = new Set();
    for (let i = 0; i < cands.length; i++) {
      const d = cands[i];
      if (seen.has(d)) continue;
      seen.add(d);
      const sy = d.y - d.z * CLIFF_H;
      if (d.x < viewRect.x1 - 180 || d.x > viewRect.x2 + 180 || sy < viewRect.y1 - 140 || sy > viewRect.y2 + 140) continue;
      const isCleared = Boolean(
        d.kind === 'stronghold_ground'
        && ((clearedOwnerIds && clearedOwnerIds.has(d.ownerId)) || (factsProxy && d.clearFact && factsProxy[d.clearFact])),
      );
      drawStaticDecal(ctx, d, isDomain, isCleared);
    }

    // 2. 动态战斗焦痕与水墨血迹贴花
    for (let i = 0; i < dynamicDecals.length; i++) {
      const d = dynamicDecals[i];
      const sy = d.y - d.z * CLIFF_H;
      if (d.x < viewRect.x1 - 140 || d.x > viewRect.x2 + 140 || sy < viewRect.y1 - 140 || sy > viewRect.y2 + 140) continue;
      const fade = clamp(d.life / Math.min(4.5, d.maxLife * 0.35), 0, 1);

      ctx.save();
      ctx.translate(d.x, sy);
      ctx.globalAlpha = fade;
      if (d.kind === 'scorch') {
        const r = d.r;
        if (!Number.isFinite(r) || r <= 1) { ctx.restore(); continue; }
        if (!isDomain) {
          const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
          g.addColorStop(0, 'rgba(22, 16, 13, 0.56)');
          g.addColorStop(0.55, 'rgba(46, 30, 22, 0.30)');
          g.addColorStop(1, 'rgba(46, 30, 22, 0)');
          ctx.save();
          ctx.scale(1, 0.48);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else {
          ctx.strokeStyle = 'rgba(17, 15, 13, 0.52)';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(0, 0, r * 0.65, r * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
        }
      } else {
        // 处决/斩落水墨朱痕飞白（Style E 下化作极具张力的唯一朱红飞墨！）
        ctx.rotate(d.angle || 0);
        const col = isDomain ? '#c82b20' : 'rgba(32, 20, 16, 0.52)';
        const accent = isDomain ? '#c82b20' : 'rgba(138, 30, 22, 0.56)';
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.r * 0.65, d.r * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        for (let k = 0; k < 5; k++) {
          const a = (hashD(d.seed + k * 5.1) - 0.5) * 1.4;
          const dist = d.r * (0.35 + hashD(d.seed + k * 7.9) * 0.75);
          const rx = 3.2 + hashD(d.seed + k * 3.3) * 5.2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * dist, Math.sin(a) * dist * 0.48, rx, rx * 0.42, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  return {
    addBattleDecal,
    update,
    render,
    get staticCount() { return staticDecals.length; },
    get dynamicCount() { return dynamicDecals.length; },
  };
}
