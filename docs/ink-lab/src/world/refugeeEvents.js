// Phase 6 · P2: 四大流域动态流民与伤兵活世界微事件（6 处）
// 打破“全图只有官兵、不见受苦百姓”的情感断层：靠近自动浮现真实求救/低语对白，按 E 救助赠水可得草药/矿材/暗器补给并永久记入世界事实。

import { CLIFF_H } from '../terrain/continentSpec.js';
import { drawWayfarers } from '../render/wayfarers.js';

const REFUGEE_EVENT_SPECS = Object.freeze([
  {
    id: 'ref_plateau_west',
    factKey: 'helped_refugee_plateau',
    x: 10380,
    y: 9480,
    title: '孤台西口 · 避风逃难母子',
    npcName: '逃难妇人',
    pose: 'huddle',
    figures: 2,
    pleaLines: [
      '官爷饶命……啊，不是镇抚司的人？大侠行行好，分口清水吧……',
      '城里放的赈粮袋里全是红沙，当家的去南河讨公道，至今音讯全无……',
    ],
    thanksLine: '多谢恩公！这点枯苇草药您收下，若往南河去，千万小心提灯钩客！',
    reward: { material: 'reed_herb', qty: 1, text: '枯苇绒×1' },
  },
  {
    id: 'ref_south_bridge',
    factKey: 'helped_refugee_south',
    clearBonusFact: 'poi_sr_broken_bridge_cleared',
    x: 11850,
    y: 13860,
    title: '南河谷北岸 · 躲避搜捕流民',
    npcName: '避难乡民',
    pose: 'cower',
    figures: 2,
    pleaLines: [
      '嘘！桥头那些兵卒正在挨个搜苇丛……别出声！',
      '听说赤苇娘子藏在东边枯河暗渠里，专门搭救被刮掉户籍的乡亲……',
    ],
    thanksLine: '渡口清净了！恩公大恩，这几枚防身飞镖与赤硝铁请一定收下！',
    reward: { material: 'iron_nitre', qty: 1, darts: 2, text: '赤硝铁×1 · 玄铁飞镖×2' },
  },
  {
    id: 'ref_west_salt',
    factKey: 'helped_refugee_west',
    x: 5960,
    y: 9620,
    title: '西风沙口 · 弃车老盐工',
    npcName: '老盐工',
    pose: 'sit',
    figures: 1,
    pleaLines: [
      '咳咳……半车官盐里掺了红沙，车翻了官兵却只顾着烧押运单……',
      '北边山崖里头有处避风炭窟，听说劈开暗壁能直通北荒雪岭。',
    ],
    thanksLine: '多谢大侠照拂！这些风干枯苇绒您带在身上，营火煎茶管用！',
    reward: { material: 'reed_herb', qty: 2, text: '枯苇绒×2' },
  },
  {
    id: 'ref_north_steles',
    factKey: 'helped_refugee_north',
    x: 10150,
    y: 5120,
    title: '北荒残碑道 · 寻亲冻伤流民',
    npcName: '寻亲老汉',
    pose: 'warm_hands',
    figures: 2,
    hasSmallFire: true,
    pleaLines: [
      '这么大的雪……我儿的名字明明刻在西边大碑上，怎的被人拿凿子刮掉了……',
      '幸亏断碑宗的沈剑师不许官兵进雪岭屠人，不然我们早冻死在半道了。',
    ],
    thanksLine: '好心的大侠！若您去凉州总坛，定要把北碑上的流民名录公之于众啊！',
    reward: { material: 'frost_grass', qty: 2, text: '霜髓晶×2' },
  },
  {
    id: 'ref_east_granary',
    factKey: 'helped_refugee_east',
    x: 18180,
    y: 9220,
    title: '东关焦土坡 · 逃生旧粮丁',
    npcName: '负伤粮丁',
    pose: 'sit',
    figures: 1,
    pleaLines: [
      '别杀我！我只是个扛粮袋的小卒……他们点着假粮仓，把知情人都灭口了！',
      '真米和京师私印原账还锁在东营地下官仓里，严将军被蒙在鼓里！',
    ],
    thanksLine: '多谢大侠不杀还赠药！这两块赤硝铁给您淬刀，千万替弟兄们讨个公道！',
    reward: { material: 'iron_nitre', qty: 2, text: '赤硝铁×2' },
  },
  {
    id: 'ref_sw_shoal',
    factKey: 'helped_refugee_sw',
    x: 4720,
    y: 13450,
    title: '西南沙洲湾 · 逃荒老妪',
    npcName: '逃荒老妪',
    pose: 'huddle',
    figures: 1,
    pleaLines: [
      '河床干得裂了口子，往东走能去古渡口，可官兵一路设卡不许过……',
      '听说有位黑斗笠侠客从丹霞孤台下来了，不知是真是假……',
    ],
    thanksLine: '真是活菩萨！老身这壶粗茶水请恩公润喉，一路平安！',
    reward: { material: 'reed_herb', qty: 1, gourd: 1, text: '酒葫芦 +1 · 枯苇绒×1' },
  },
]);

export function createRefugeeEventsSystem({ heightCache }) {
  const events = REFUGEE_EVENT_SPECS.map((sp) => ({
    ...sp,
    terrainZ: heightCache.sampleZ(sp.x, sp.y),
    banterTimer: 1.5,
    banterIdx: 0,
    murmur: null,
    helped: false,
  }));

  function update(dt, { hero, worldFacts }) {
    if (!hero) return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev.helped && worldFacts && worldFacts.has(ev.factKey)) {
        ev.helped = true;
      }
      if (ev.murmur) {
        ev.murmur.life -= dt;
        if (ev.murmur.life <= 0) ev.murmur = null;
      }
      const d = Math.hypot(hero.x - ev.x, hero.y - ev.y);
      if (d > 480) continue;
      ev.banterTimer -= dt;
      if (ev.banterTimer <= 0) {
        ev.banterTimer = ev.helped ? 9.5 : 5.4;
        const txt = ev.helped
          ? ev.thanksLine
          : ev.pleaLines[ev.banterIdx % ev.pleaLines.length];
        ev.banterIdx += 1;
        ev.murmur = { text: txt, life: 3.6, maxLife: 3.6 };
      }
    }
  }

  function getNearestInteractable(hero, worldFacts, maxDist = 112) {
    if (!hero) return null;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.helped || (worldFacts && worldFacts.has(ev.factKey))) continue;
      const d = Math.hypot(hero.x - ev.x, hero.y - ev.y);
      if (d < bestD) { bestD = d; best = ev; }
    }
    return best;
  }

  function collectDrawables(drawQueue, { hero, viewRect, time, silhouetteOnly = false, renderMode = 'normal' }) {
    const isDomain = renderMode === 'ink_domain';
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const sy = ev.y - ev.terrainZ * CLIFF_H;
      if (ev.x < viewRect.x1 - 220 || ev.x > viewRect.x2 + 220 || sy < viewRect.y1 - 220 || sy > viewRect.y2 + 220) continue;

      const heroNear = Boolean(hero && !ev.helped && Math.hypot(hero.x - ev.x, hero.y - ev.y) < 112);

      drawQueue.push({
        y: ev.y,
        draw: (ctx) => {
          ctx.save();
          if (isDomain) { ctx.shadowColor = '#f5f1e6'; ctx.shadowBlur = 3.5; }
          ctx.translate(ev.x, sy);

          // 救助后或自带小残火：微暖火晕
          if (!silhouetteOnly && !isDomain && (ev.hasSmallFire || ev.helped)) {
            const flick = 0.88 + Math.sin(time * 7 + i) * 0.12;
            const g = ctx.createRadialGradient(0, -8, 2, 0, -8, 42 * flick);
            g.addColorStop(0, 'rgba(255, 192, 96, 0.36)');
            g.addColorStop(1, 'rgba(255, 148, 52, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(0, -8, 42 * flick, 0, Math.PI * 2); ctx.fill();
            if (ev.hasSmallFire) {
              ctx.fillStyle = '#e87228';
              ctx.beginPath();
              ctx.moveTo(-5, 2); ctx.quadraticCurveTo(0, -14 * flick, 5, 2); ctx.closePath(); ctx.fill();
            }
          }

          // 散落包袱/麻袋道具
          ctx.fillStyle = 'rgba(20, 15, 11, 0.26)';
          ctx.beginPath(); ctx.ellipse(4, 3, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
          const painted = !silhouetteOnly && !isDomain && drawWayfarers(ctx, ev.id);
          if (!painted) {
            ctx.fillStyle = (silhouetteOnly || isDomain) ? '#110f0d' : '#8b7355';
            ctx.strokeStyle = '#1b140f'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.ellipse(-20, -2, 11, 7, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

            // 绘制 1~2 名粗布蓑衣流民（手绘水墨轮廓 + 畏缩/微颤呼吸姿态）
            const figOffsets = ev.figures > 1 ? [[-10, 0, 1.0], [14, 3, 0.82]] : [[0, 0, 1.0]];
            for (let fIdx = 0; fIdx < figOffsets.length; fIdx++) {
              const [ox, oy, fsc] = figOffsets[fIdx];
              const shiver = ev.helped ? Math.sin(time * 2.2 + fIdx) * 0.8 : Math.sin(time * 6.5 + i + fIdx) * 1.1;
              ctx.save();
              ctx.translate(ox, oy);
              ctx.scale(fsc, fsc);
              // 粗布灰褐短袄与蓑衣
              ctx.fillStyle = (silhouetteOnly || isDomain) ? '#110f0d' : (fIdx === 0 ? '#5c5246' : '#6e6253');
              ctx.strokeStyle = '#1b140f'; ctx.lineWidth = 1.4;
              const bodyH = ev.pose === 'cower' ? 24 : 30;
              ctx.beginPath();
              ctx.moveTo(-11, 2);
              ctx.quadraticCurveTo(-12, -bodyH * 0.65, -7, -bodyH + shiver);
              ctx.lineTo(7, -bodyH + shiver);
              ctx.quadraticCurveTo(12, -bodyH * 0.65, 11, 2);
              ctx.closePath();
              ctx.fill(); ctx.stroke();
              // 头部与包头布巾
              ctx.fillStyle = '#201a15';
              ctx.beginPath(); ctx.arc(0, -bodyH - 5 + shiver, 5.5, 0, Math.PI * 2); ctx.fill();
              if (!silhouetteOnly && !isDomain) {
                ctx.fillStyle = '#a89678';
                ctx.beginPath(); ctx.arc(0, -bodyH - 6.5 + shiver, 5.2, Math.PI, 0); ctx.fill();
              }
              ctx.restore();
            }
          }
          // Keep the prompt above the tallest group, including the head wrap.
          if (!silhouetteOnly) {
            ctx.shadowBlur = 0;
            ctx.textAlign = 'center';
            if (heroNear) {
              ctx.font = 'bold 11.5px "Songti SC", serif';
              const pTxt = `E · 救助${ev.npcName}`;
              const pw = ctx.measureText(pTxt).width + 18;
              ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
              ctx.strokeStyle = 'rgba(232, 186, 98, 0.82)';
              ctx.lineWidth = 1.2;
              ctx.beginPath(); ctx.roundRect(-pw * 0.5, -99, pw, 22, 5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#fae6b8';
              ctx.fillText(pTxt, 0, -84);
            }
            if (ev.murmur && ev.murmur.life > 0) {
              const ma = Math.min(1, ev.murmur.life / 0.45);
              ctx.globalAlpha = ma;
              ctx.font = '11.5px "Songti SC", serif';
              const mw = ctx.measureText(ev.murmur.text).width + 18;
              const by = heroNear ? -126 : -99;
              ctx.fillStyle = 'rgba(18, 14, 10, 0.80)';
              ctx.strokeStyle = 'rgba(218, 198, 160, 0.52)';
              ctx.lineWidth = 1.0;
              ctx.beginPath(); ctx.roundRect(-mw * 0.5, by, mw, 22, 5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#f2e6cc';
              ctx.fillText(ev.murmur.text, 0, by + 15);
            }
          }
          ctx.restore();
        },
      });
    }
  }

  return {
    events,
    update,
    getNearestInteractable,
    collectDrawables,
  };
}
