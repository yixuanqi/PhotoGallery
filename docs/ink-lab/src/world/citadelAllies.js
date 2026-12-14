// Phase 6 · P2: 结盟区域首领在凉州镇抚总坛实体化并肩参战系统
// 严格遵循叙事红线：仅当首领状态为 BOSS_STATES.SPARED_ALLIED 时实体登场，绝不虚构已死或未遇盟友；
// 战斗遵循商业 ARPG 黄金法则：盟友真实削血破势、替主角吸引与清扫外城/内殿威胁，但谢无咎最后 5% 斩杀线留给主角亲手决断！

import { clamp, lerp } from '../core/math.js';
import { CLIFF_H } from '../terrain/continentSpec.js';
import { BOSS_STATES, normalizeBossStates } from '../narrative/bossStateMachine.js';
import { moveActorOnHeightfield } from '../physics/heightMovement.js';

const ALLY_SPECS = Object.freeze([
  {
    id: 'ally_yantuo',
    bossKey: 'yantuo',
    name: '严拓',
    title: '镇关铁壁',
    weapon: 'heavy_blade',
    cloakColor: '#4c382c',
    trimColor: '#d48636',
    accentColor: '#e87830',
    stageX: 27180,
    stageY: 9560,
    sanctumX: 29180,
    sanctumY: 9490,
    speed: 225,
    reach: 128,
    dmg: 22,
    postureDmg: 34,
    cd: 1.65,
    entryLine: '严拓在此！铁闸营已撤盾，随我直捣玄墨内殿！',
    sanctumLine: '谢无咎！红沙充粮的血债，今日当众清算！',
    victoryLine: '大局已定……铁闸关今后只为百姓而开。',
  },
  {
    id: 'ally_shen',
    bossKey: 'shen',
    name: '沈孤鸿',
    title: '断碑剑宗',
    weapon: 'frost_sword',
    cloakColor: '#364652',
    trimColor: '#c8e4f4',
    accentColor: '#98d8f5',
    stageX: 27780,
    stageY: 9380,
    sanctumX: 29180,
    sanctumY: 9710,
    speed: 255,
    reach: 230,
    dmg: 18,
    postureDmg: 24,
    cd: 1.55,
    entryLine: '北崖长索已通，城头残弓交给我以霜剑压制！',
    sanctumLine: '同门旧债，今日由你我双锋了断！',
    victoryLine: '风雪既歇，断剑亦可归鞘。',
  },
  {
    id: 'ally_chiwei',
    bossKey: 'chiwei',
    name: '赤苇娘子',
    title: '暗渠影主',
    weapon: 'twin_blades',
    cloakColor: '#3a2224',
    trimColor: '#cc3b2e',
    accentColor: '#e64638',
    stageX: 27780,
    stageY: 9820,
    sanctumX: 29250,
    sanctumY: 9740,
    speed: 290,
    reach: 118,
    dmg: 20,
    postureDmg: 26,
    cd: 1.25,
    entryLine: '南渠分洪已断他火药，且看我替你剪除侧翼！',
    sanctumLine: '暗渠三百冤魂，今日讨回公道！',
    victoryLine: '水门重开，暗渠里的乡亲终于能见天日了。',
  },
  {
    id: 'ally_pei',
    bossKey: 'pei',
    name: '裴骁',
    title: '赤沙旧将',
    weapon: 'modao',
    cloakColor: '#332c26',
    trimColor: '#c89b44',
    accentColor: '#eab85a',
    stageX: 27260,
    stageY: 9720,
    sanctumX: 29250,
    sanctumY: 9460,
    speed: 232,
    reach: 138,
    dmg: 20,
    postureDmg: 28,
    cd: 1.60,
    entryLine: '裴骁领旧部来迟！我替你护住身后，只管往前杀！',
    sanctumLine: '景元九年冬的军印在此，谢无咎你休想抵赖！',
    victoryLine: '沉沙一案终于大白，裴某无愧旧袍。',
  },
]);

export function createCitadelAlliesSystem({ heightCache }) {
  const allies = ALLY_SPECS.map((sp) => ({
    ...sp,
    active: false,
    x: sp.stageX,
    y: sp.stageY,
    terrainZ: heightCache.sampleZ(sp.stageX, sp.stageY),
    facing: 0,
    faceSign: 1,
    animTime: Math.random() * 6,
    attackTimer: 0,
    attackCd: 0.6 + Math.random() * 0.6,
    attackArcAngle: 0,
    murmur: null,
    shoutedEntry: false,
    shoutedSanctum: false,
    shoutedVictory: false,
    p2Rallied: false,
    p3Rallied: false,
    afterimages: [],
  }));

  function reset() {
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      a.active = false;
      a.x = a.stageX;
      a.y = a.stageY;
      a.terrainZ = heightCache.sampleZ(a.stageX, a.stageY);
      a.attackTimer = 0;
      a.attackCd = 0.7;
      a.murmur = null;
      a.shoutedEntry = false;
      a.shoutedSanctum = false;
      a.shoutedVictory = false;
      a.p2Rallied = false;
      a.p3Rallied = false;
      a.afterimages = [];
    }
  }

  function update(dt, {
    hero,
    enemies = [],
    bossStates = null,
    worldFacts = null,
    factsProxy = null,
    onAllyStrikeEnemy = null,
    onEffect = null,
  }) {
    if (!hero || hero.x < 24800) {
      for (let i = 0; i < allies.length; i++) allies[i].active = false;
      return;
    }

    const norm = normalizeBossStates(bossStates);
    const xieBoss = enemies.find((e) => e && e.archetype === 'xiewujiu' && !e.hiddenMigrated);
    const xieAwake = Boolean(xieBoss && xieBoss.awake && xieBoss.animState !== 'dead' && !xieBoss.standDown);
    const xieDone = Boolean(
      (worldFacts && worldFacts.has('boss_xiewujiu_defeated'))
      || (xieBoss && (xieBoss.animState === 'dead' || xieBoss.standDown || xieBoss.yielded)),
    );

    let activeIndex = 0;
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      const isAllied = norm[a.bossKey] === BOSS_STATES.SPARED_ALLIED;
      if (!isAllied) {
        a.active = false;
        continue;
      }

      if (!a.active) {
        a.active = true;
        a.x = xieAwake ? a.sanctumX : a.stageX;
        a.y = xieAwake ? a.sanctumY : a.stageY;
        a.terrainZ = heightCache.sampleWalkableZ(a.x, a.y, factsProxy);
      }

      a.animTime += dt;
      a.attackTimer = Math.max(0, a.attackTimer - dt);
      a.attackCd = Math.max(0, a.attackCd - dt);
      if (a.murmur) {
        a.murmur.life -= dt;
        if (a.murmur.life <= 0) a.murmur = null;
      }
      for (let k = a.afterimages.length - 1; k >= 0; k--) {
        a.afterimages[k].life -= dt;
        if (a.afterimages[k].life <= 0) a.afterimages.splice(k, 1);
      }

      // 战吼演出（仅首次触发一次，克制不刷屏）
      if (xieDone && !a.shoutedVictory) {
        a.shoutedVictory = true;
        a.murmur = { text: a.victoryLine, life: 4.0, maxLife: 4.0 };
      } else if (xieAwake && !a.shoutedSanctum) {
        a.shoutedSanctum = true;
        if (worldFacts && typeof worldFacts.set === 'function') {
          worldFacts.set('citadel_allies_rallied', true);
        }
        // 若盟友仍在外城，直接跃至内殿外缘助阵（不穿墙不掉崖）
        if (a.x < 28550) {
          a.x = a.sanctumX;
          a.y = a.sanctumY;
          a.terrainZ = heightCache.sampleWalkableZ(a.x, a.y, factsProxy);
        }
        a.murmur = { text: a.sanctumLine, life: 3.6, maxLife: 3.6 };
      } else if (xieAwake && xieBoss && xieBoss.phase2 && !a.p2Rallied) {
        a.p2Rallied = true;
        a.attackCd = 0;
        if (xieBoss.m3Stats) xieBoss.m3Stats.allyAssists = (xieBoss.m3Stats.allyAssists || 0) + 1;
        a.murmur = { text: '血月剑阵既起，我来替你牵制侧翼！', life: 3.0, maxLife: 3.0 };
        onEffect?.({ type: 'ally_strike', x: a.x, y: a.y - 46, angle: a.facing, color: a.accentColor, heavy: true });
      } else if (xieAwake && xieBoss && xieBoss.phase3 && !a.p3Rallied) {
        a.p3Rallied = true;
        a.attackCd = 0;
        if (xieBoss.m3Stats) xieBoss.m3Stats.allyAssists = (xieBoss.m3Stats.allyAssists || 0) + 1;
        a.murmur = { text: '此乃最后一境，放手与他决断！', life: 3.0, maxLife: 3.0 };
        onEffect?.({ type: 'ally_strike', x: a.x, y: a.y - 46, angle: a.facing, color: a.accentColor, heavy: true });
      } else if (!a.shoutedEntry && Math.hypot(hero.x - a.x, hero.y - a.y) < 560) {
        a.shoutedEntry = true;
        a.murmur = { text: a.entryLine, life: 3.4, maxLife: 3.4 };
      }

      // 寻找附近可协战目标（总坛敌兵或谢无咎）
      let target = null;
      if (!xieDone) {
        let bestDist = 720;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          const en = enemies[eIdx];
          if (!en || en.hiddenMigrated || en.animState === 'dead' || en.standDown || en.yielded || en.animState === 'mercy_kneel') continue;
          if (en.x < 25200) continue;
          const dHero = Math.hypot(en.x - hero.x, en.y - hero.y);
          if (dHero > 860 && en !== xieBoss) continue;
          const dAlly = Math.hypot(en.x - a.x, en.y - a.y);
          const prio = en === xieBoss && xieAwake ? dAlly * 0.65 : dAlly;
          if (prio < bestDist) {
            bestDist = prio;
            target = en;
          }
        }
      }

      let destX = hero.x - 110 - activeIndex * 28;
      let destY = hero.y + (activeIndex % 2 === 0 ? -72 : 72);
      if (xieDone) {
        destX = a.sanctumX;
        destY = a.sanctumY;
      } else if (target) {
        const dxT = target.x - a.x;
        const dyT = target.y - a.y;
        const dT = Math.hypot(dxT, dyT) || 1;
        a.facing = Math.atan2(dyT, dxT);
        if (Math.abs(Math.cos(a.facing)) > 0.14) a.faceSign = Math.cos(a.facing) >= 0 ? 1 : -1;

        const desiredRange = a.weapon === 'frost_sword' ? 185 : 86;
        if (dT <= a.reach && a.attackCd <= 0) {
          // 发动真实协同招式！
          a.attackTimer = 0.34;
          a.attackCd = a.cd + Math.random() * 0.4;
          a.attackArcAngle = a.facing;
          if (a.weapon === 'twin_blades') {
            a.afterimages.push({ x: a.x, y: a.y, z: a.terrainZ, life: 0.28, maxLife: 0.28 });
            const blinkStep = Math.min(72, Math.max(0, dT - 54));
            moveActorOnHeightfield(a, (dxT / dT) * blinkStep, (dyT / dT) * blinkStep, {
              heightCache, facts: factsProxy, isDashing: true,
            });
          }
          onAllyStrikeEnemy?.(a, target);
          if (target === xieBoss && xieBoss && xieBoss.m3Stats) {
            xieBoss.m3Stats.allyAssists = (xieBoss.m3Stats.allyAssists || 0) + 1;
          }
          onEffect?.({
            type: 'ally_strike',
            x: target.x,
            y: target.y - 42,
            angle: a.facing,
            color: a.accentColor,
            heavy: a.weapon === 'heavy_blade' || a.weapon === 'modao',
          });
        }

        if (dT > desiredRange) {
          destX = target.x - (dxT / dT) * (desiredRange * 0.78);
          destY = target.y - (dyT / dT) * (desiredRange * 0.78);
        } else {
          destX = a.x;
          destY = a.y;
        }
      } else {
        const dxH = hero.x - a.x;
        const dyH = hero.y - a.y;
        if (Math.hypot(dxH, dyH) > 24) {
          a.facing = Math.atan2(dyH, dxH);
          if (Math.abs(Math.cos(a.facing)) > 0.14) a.faceSign = Math.cos(a.facing) >= 0 ? 1 : -1;
        }
      }

      const mdx = destX - a.x;
      const mdy = destY - a.y;
      const md = Math.hypot(mdx, mdy);
      if (md > 18 && a.attackTimer <= 0.08) {
        const step = Math.min(md, a.speed * dt);
        moveActorOnHeightfield(a, (mdx / md) * step, (mdy / md) * step, {
          heightCache, facts: factsProxy, isDashing: false,
        });
      }
      a.terrainZ = heightCache.sampleWalkableZ(a.x, a.y, factsProxy);
      activeIndex += 1;
    }
  }

  function collectDrawables(drawQueue, { viewRect, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (!a.active) continue;
      const sy = a.y - (a.terrainZ || 0) * CLIFF_H;
      if (a.x < viewRect.x1 - 240 || a.x > viewRect.x2 + 240 || sy < viewRect.y1 - 240 || sy > viewRect.y2 + 240) continue;

      drawQueue.push({
        y: a.y,
        draw: (ctx) => {
          const f = a.faceSign || 1;
          const bob = Math.sin(a.animTime * 4.2) * 1.6;
          const swinging = a.attackTimer > 0;
          const swProg = swinging ? (1 - a.attackTimer / 0.34) : 0;

          ctx.save();
          if (isDomain) {
            ctx.shadowColor = '#f5f1e6';
            ctx.shadowBlur = 4;
          }

          // 赤苇影闪残影
          if (!silhouetteOnly && !isDomain) {
            for (let k = 0; k < a.afterimages.length; k++) {
              const af = a.afterimages[k];
              const afSy = af.y - (af.z || 0) * CLIFF_H;
              ctx.save();
              ctx.globalAlpha = (af.life / af.maxLife) * 0.34;
              ctx.fillStyle = '#a82620';
              ctx.beginPath();
              ctx.ellipse(af.x, afSy - 26, 13, 24, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          ctx.translate(a.x, sy);
          // 贴地暗影 + 暖金盟友光环
          ctx.fillStyle = 'rgba(18, 13, 10, 0.34)';
          ctx.beginPath(); ctx.ellipse(0, 3, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
          if (!silhouetteOnly) {
            ctx.strokeStyle = isDomain ? '#c82b20' : a.trimColor;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.ellipse(0, 3, 25, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // 飘逸披风与侠客身躯（与主角 0.54 比例统一）
          const cloakSway = Math.sin(a.animTime * 3.6 + i) * 5;
          ctx.fillStyle = (silhouetteOnly || isDomain) ? '#110f0d' : a.cloakColor;
          ctx.strokeStyle = '#18130f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-14, 2);
          ctx.quadraticCurveTo(-18 - f * 8 + cloakSway, -24, -10, -44 + bob);
          ctx.lineTo(10, -44 + bob);
          ctx.quadraticCurveTo(16 - f * 4, -22, 13, 2);
          ctx.closePath();
          ctx.fill(); ctx.stroke();

          if (!silhouetteOnly && !isDomain) {
            // 领襟与系带
            ctx.strokeStyle = a.trimColor;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-9, -20 + bob); ctx.lineTo(9, -20 + bob);
            ctx.stroke();
          }

          // 头部与特征头冠（严拓重盔 / 沈孤鸿白发束冠 / 赤苇竹笠绯纱 / 裴骁将盔）
          ctx.fillStyle = '#18130f';
          ctx.beginPath(); ctx.arc(0, -50 + bob, 6.8, 0, Math.PI * 2); ctx.fill();
          if (a.bossKey === 'chiwei') {
            ctx.fillStyle = (silhouetteOnly || isDomain) ? '#110f0d' : '#7b5c3e';
            ctx.beginPath();
            ctx.moveTo(-21, -52 + bob); ctx.quadraticCurveTo(0, -64 + bob, 21, -52 + bob);
            ctx.quadraticCurveTo(0, -48 + bob, -21, -52 + bob);
            ctx.closePath(); ctx.fill(); ctx.stroke();
          } else if (a.bossKey === 'shen' && !silhouetteOnly && !isDomain) {
            ctx.strokeStyle = '#e8f0f6'; ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(-f * 4, -52 + bob);
            ctx.quadraticCurveTo(-f * 16, -46 + bob, -f * 22 + cloakSway * 0.5, -36 + bob);
            ctx.stroke();
          } else if ((a.bossKey === 'yantuo' || a.bossKey === 'pei') && !silhouetteOnly && !isDomain) {
            ctx.strokeStyle = a.trimColor; ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(0, -57 + bob);
            ctx.quadraticCurveTo(-f * 10, -64 + bob, -f * 18, -56 + bob);
            ctx.stroke();
          }

          // 兵器与挥斩水墨刀弧
          const baseAng = swinging ? (a.attackArcAngle - 1.1 + swProg * 2.2) : (f === 1 ? -0.35 : Math.PI + 0.35);
          const blLen = a.weapon === 'modao' ? 62 : (a.weapon === 'heavy_blade' ? 56 : 48);
          ctx.strokeStyle = (silhouetteOnly || isDomain) ? '#110f0d' : '#e6dfd2';
          ctx.lineWidth = a.weapon === 'heavy_blade' ? 4.4 : 3.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(f * 6, -32 + bob);
          ctx.lineTo(f * 6 + Math.cos(baseAng) * blLen, -32 + bob + Math.sin(baseAng) * blLen * 0.82);
          ctx.stroke();

          if (swinging && !silhouetteOnly) {
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = isDomain ? '#c82b20' : a.accentColor;
            ctx.globalAlpha = clamp(1 - swProg * 0.85, 0, 0.9);
            ctx.lineWidth = a.weapon === 'heavy_blade' ? 9 : 6;
            ctx.beginPath();
            ctx.arc(0, -28 + bob, blLen + 10, a.attackArcAngle - 1.15, a.attackArcAngle - 1.15 + swProg * 2.3);
            ctx.stroke();
            ctx.restore();
          }

          // 头顶清雅盟友名牌与战吼气泡
          if (!silhouetteOnly) {
            ctx.shadowBlur = 0;
            ctx.font = 'bold 11px "Songti SC", serif';
            ctx.textAlign = 'center';
            const tag = `盟 · ${a.name}`;
            const tw = ctx.measureText(tag).width + 14;
            ctx.fillStyle = 'rgba(20, 16, 12, 0.76)';
            ctx.strokeStyle = isDomain ? '#c82b20' : a.trimColor;
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.roundRect(-tw * 0.5, -78 + bob, tw, 18, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#f8e9c8';
            ctx.fillText(tag, 0, -65 + bob);

            if (a.murmur && a.murmur.life > 0) {
              const ma = Math.min(1, a.murmur.life / 0.45);
              ctx.globalAlpha = ma;
              ctx.font = '11.5px "Songti SC", serif';
              const mw = ctx.measureText(a.murmur.text).width + 18;
              ctx.fillStyle = 'rgba(18, 14, 10, 0.84)';
              ctx.strokeStyle = 'rgba(232, 186, 98, 0.65)';
              ctx.beginPath(); ctx.roundRect(-mw * 0.5, -104 + bob, mw, 22, 5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#fae8c0';
              ctx.fillText(a.murmur.text, 0, -89 + bob);
            }
          }
          ctx.restore();
        },
      });
    }
  }

  function getActiveAllyCount() {
    let n = 0;
    for (let i = 0; i < allies.length; i++) if (allies[i].active) n += 1;
    return n;
  }

  return {
    allies,
    reset,
    update,
    collectDrawables,
    getActiveAllyCount,
  };
}
