// 《山海经 · 十二境》12 风格程序化活态舞台 + 无缝本地 PNG 替换引擎 v5
// 支持：(1) 自动读取 assets/XX_stageY.png  (2) 直接拖拽 PNG 到舞台即时预览替换  (3) 零外部图时渲染 12 种截然不同的风格化程序立绘
(function (global) {
  "use strict";

  const STAGE_KEYS = ["silhouette", "stage1", "stage2", "stage3"];

  class ShanhaiStyleStage12 {
    constructor(beast, canvas) {
      this.beast = beast;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.stage = 0;
      this.time = 0;
      this.active = false;
      this.pulse = 0;
      this.customImages = [null, null, null, null];
      this.resize();
      this._tryLoadLocalAssets();
    }

    _tryLoadLocalAssets() {
      const embedded = (global.SHANHAI_ART_12 && global.SHANHAI_ART_12[this.beast.id]) || null;
      STAGE_KEYS.forEach((key, idx) => {
        if (embedded && embedded[idx]) {
          const eImg = new Image();
          eImg.onload = () => { if (!this.customImages[idx]) this.customImages[idx] = eImg; };
          eImg.src = embedded[idx];
        }
        const img = new Image();
        img.onload = () => { this.customImages[idx] = img; };
        img.onerror = () => {};
        img.src = "assets/" + this.beast.id + "_" + key + ".png";
      });
    }

    setCustomImage(stageIdx, img) {
      this.customImages[stageIdx] = img;
      this.pulse = 1.0;
    }

    setStage(newStage) {
      this.stage = Math.max(0, Math.min(3, newStage));
      this.pulse = 1.0;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.round((rect.width || 500) * dpr));
      const h = Math.max(200, Math.round((rect.height || 500) * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    update(dt) {
      if (!this.active) return;
      this.time += dt;
      if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt * 1.9);

      const ctx = this.ctx;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      ctx.clearRect(0, 0, cw, ch);
      ctx.save();
      ctx.scale(cw / 600, ch / 600);

      const img = this.customImages[this.stage];
      if (img) {
        this._drawCustomArtwork(ctx, img);
      } else {
        this._drawProceduralStyleArt(ctx);
      }
      ctx.restore();
    }

    _drawCustomArtwork(ctx, img) {
      const skin = this.beast.skin;
      ctx.save();
      ctx.strokeStyle = skin.cardBorder;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(80, 554);
      ctx.lineTo(520, 554);
      ctx.stroke();
      ctx.restore();

      const isPixel = (this.beast.id === "08");
      const breath = Math.sin(this.time * (isPixel ? 2.4 : 1.75));
      const scaleY = 1 + (isPixel ? breath * 0.006 : breath * 0.011) + this.pulse * 0.032;
      const scaleX = 1 - (isPixel ? breath * 0.003 : breath * 0.004) + this.pulse * 0.02;
      ctx.save();
      ctx.imageSmoothingEnabled = !isPixel;
      ctx.translate(300, 554);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-300, -554);
      ctx.drawImage(img, 0, 0, 600, 600);
      ctx.restore();
    }

    _drawProceduralStyleArt(ctx) {
      const b = this.beast;
      const s = this.stage;
      const t = this.time;
      const skin = b.skin;
      const isSil = (s === 0);
      const scale = [0.88, 0.56, 0.78, 0.98][s];
      const breath = Math.sin(t * 2.0);

      // 地面基准线
      ctx.strokeStyle = skin.cardBorder;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(90, 548);
      ctx.lineTo(510, 548);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 贴地演化容器
      ctx.save();
      ctx.translate(300, 546);
      ctx.scale(scale * (1 + this.pulse * 0.05), scale * (1 + breath * 0.014 + this.pulse * 0.05));
      ctx.translate(-300, -546);

      const id = b.id;
      if (id === "01") this._draw01InkSnake(ctx, s, t, isSil, skin);
      else if (id === "02") this._draw02CyberFox(ctx, s, t, isSil, skin);
      else if (id === "03") this._draw03CosmosDragon(ctx, s, t, isSil, skin);
      else if (id === "04") this._draw04EnamelPhoenix(ctx, s, t, isSil, skin);
      else if (id === "05") this._draw05AbyssMermaid(ctx, s, t, isSil, skin);
      else if (id === "06") this._draw06SteamTurtle(ctx, s, t, isSil, skin);
      else if (id === "07") this._draw07MechaTaotie(ctx, s, t, isSil, skin);
      else if (id === "08") this._draw08PixelKunpeng(ctx, s, t, isSil, skin);
      else if (id === "09") this._draw09ShadowBifang(ctx, s, t, isSil, skin);
      else if (id === "10") this._draw10PorcelainBaize(ctx, s, t, isSil, skin);
      else if (id === "11") this._draw11OrigamiDijiang(ctx, s, t, isSil, skin);
      else if (id === "12") this._draw12DunhuangYinglong(ctx, s, t, isSil, skin);

      ctx.restore();

      // 右下角细小风格水印提示（表明可随时拖入原画 PNG 替换）
      ctx.fillStyle = skin.inkMute;
      ctx.globalAlpha = 0.65;
      ctx.font = "12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(b.styleName + " · " + b.stages[s].label, 300, 574);
      ctx.globalAlpha = 1;
    }

    // 01 狂草泼墨灵蛇
    _draw01InkSnake(ctx, s, t, isSil, skin) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // 泼墨盘躯
      ctx.strokeStyle = isSil ? "#262522" : "#1D1B18";
      ctx.lineWidth = s >= 2 ? 34 : 24;
      ctx.beginPath();
      ctx.moveTo(435, 430);
      ctx.bezierCurveTo(440, 520, 290, 535, 250, 480);
      ctx.bezierCurveTo(190, 410, 320, 340, 265, 225);
      ctx.stroke();

      // 枯笔飞白高光
      if (!isSil) {
        ctx.strokeStyle = skin.bg;
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(415, 455);
        ctx.bezierCurveTo(360, 515, 240, 485, 268, 250);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 泼墨伞膜
      if (s >= 2 || isSil) {
        ctx.fillStyle = isSil ? "rgba(38,37,34,0.86)" : "rgba(44, 88, 92, 0.35)";
        ctx.beginPath();
        ctx.ellipse(275, 210, 96, 86, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#1D1B18";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // 蛇首与虬枝双角
      ctx.fillStyle = "#1D1B18";
      ctx.beginPath(); ctx.ellipse(246, 200, 38, 24, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isSil ? "#262522" : "#6B4F35";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(240, 180); ctx.quadraticCurveTo(222, 130, 238, 105);
      ctx.moveTo(266, 178); ctx.quadraticCurveTo(295, 132, 304, 108);
      ctx.stroke();

      // 一抹朱砂赤信（非剪影时吐信微颤）
      if (!isSil) {
        const flick = Math.sin(t * 9) * 3;
        ctx.strokeStyle = skin.accent2;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(212, 212);
        ctx.quadraticCurveTo(182, 232 + flick, 158, 246 + flick);
        ctx.stroke();
        // 炯炯竖瞳（定时眨眼）
        const blink = (t % 3.2) > 3.04;
        ctx.fillStyle = "#F4EFE4";
        ctx.beginPath(); ctx.ellipse(244, 196, 9, blink ? 1 : 5, -0.2, 0, Math.PI * 2); ctx.fill();
        if (!blink) {
          ctx.fillStyle = "#1D1B18";
          ctx.fillRect(243, 192, 2.5, 8);
        }
      }
      // 雪羽尾梢
      ctx.fillStyle = isSil ? "#262522" : "#FAF7F0";
      ctx.strokeStyle = "#1D1B18";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(435, 430);
      ctx.quadraticCurveTo(475, 400, 466, 355);
      ctx.quadraticCurveTo(426, 380, 435, 430);
      ctx.fill(); ctx.stroke();
    }

    // 02 赛博霓虹九尾狐
    _draw02CyberFox(ctx, s, t, isSil, skin) {
      const tails = isSil ? 9 : (s === 1 ? 3 : (s === 2 ? 6 : 9));
      const glitch = Math.sin(t * 14) > 0.92 ? 5 : 0;
      for (let i = 0; i < tails; i++) {
        const ang = -1.25 + (i / Math.max(1, tails - 1)) * 2.4;
        const wave = Math.sin(t * 2.4 + i * 0.7) * 12;
        ctx.strokeStyle = isSil ? "rgba(0,229,255,0.28)" : (i % 2 === 0 ? skin.accent : skin.accent2);
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(310, 420);
        ctx.quadraticCurveTo(
          320 + Math.cos(ang) * 155 + wave,
          360 + Math.sin(ang) * 155,
          330 + Math.cos(ang) * 215 + glitch,
          290 + Math.sin(ang) * 195
        );
        ctx.stroke();
      }
      // 几何狐躯与尖耳
      ctx.fillStyle = isSil ? "rgba(21,18,40,0.92)" : "#1B1638";
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(210, 535); ctx.lineTo(222, 380); ctx.lineTo(185, 290);
      ctx.lineTo(205, 225); ctx.lineTo(232, 268); ctx.lineTo(262, 225);
      ctx.lineTo(270, 292); ctx.lineTo(355, 385); ctx.lineTo(340, 535);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      if (!isSil) {
        // 霓虹光学狐瞳
        ctx.fillStyle = skin.accent;
        ctx.shadowColor = skin.accent; ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(214, 286); ctx.lineTo(234, 281); ctx.lineTo(226, 292); ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    // 03 黑金星穹烛龙
    _draw03CosmosDragon(ctx, s, t, isSil, skin) {
      // 金线天体轨道环
      ctx.strokeStyle = "rgba(229, 185, 92, 0.45)";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(300, 340, 210, 88, -0.22 + Math.sin(t * 0.5) * 0.04, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(300, 290, 145, 145, 0, 0, Math.PI * 2); ctx.stroke();

      // 黑曜石盘龙躯
      ctx.strokeStyle = isSil ? "#151722" : "#1D1F2B";
      ctx.lineWidth = 44; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(430, 440);
      ctx.bezierCurveTo(450, 530, 160, 530, 210, 440);
      ctx.bezierCurveTo(260, 360, 320, 310, 255, 215);
      ctx.stroke();
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 肃穆人面 + 恒星日冕竖目
      ctx.fillStyle = isSil ? "#151722" : "#252126";
      ctx.beginPath(); ctx.ellipse(255, 195, 42, 52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = skin.accent; ctx.lineWidth = 2; ctx.stroke();

      if (!isSil) {
        const glow = 10 + Math.sin(t * 3) * 5;
        ctx.fillStyle = skin.accent;
        ctx.shadowColor = skin.accent; ctx.shadowBlur = glow;
        ctx.beginPath(); ctx.ellipse(255, 175, 5, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        // 双目横芒
        ctx.fillStyle = "#FFF6DC";
        ctx.fillRect(232, 196, 14, 3);
        ctx.fillRect(264, 196, 14, 3);
      }
    }

    // 04 掐丝珐琅凤凰
    _draw04EnamelPhoenix(ctx, s, t, isSil, skin) {
      // 放射状掐丝彩窗羽尾
      const colors = ["#1F5E78", "#A82A2A", "#C48A23", "#2E7D6B"];
      for (let i = 0; i < (s >= 2 ? 7 : 4); i++) {
        const a = 0.25 + i * 0.22;
        ctx.save();
        ctx.translate(300, 420);
        ctx.rotate(a);
        ctx.fillStyle = isSil ? "rgba(43,30,18,0.85)" : colors[i % colors.length];
        ctx.strokeStyle = "#E5B95C";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(45, 90, 12, 165);
        ctx.quadraticCurveTo(-25, 100, 0, 0);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // 凤凰胸翼与金冠
      ctx.fillStyle = isSil ? "#2B1E12" : "#C48A23";
      ctx.strokeStyle = "#F5D98E"; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(285, 345, 72, 105, -0.3, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = isSil ? "#2B1E12" : "#A82A2A";
      ctx.beginPath(); ctx.arc(240, 210, 32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 卷草凤冠
      ctx.strokeStyle = "#E5B95C"; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(240, 178); ctx.bezierCurveTo(260, 120, 315, 115, 295, 155);
      ctx.moveTo(252, 184); ctx.bezierCurveTo(285, 138, 330, 145, 315, 180);
      ctx.stroke();
    }

    // 05 深海琉璃鲛人
    _draw05AbyssMermaid(ctx, s, t, isSil, skin) {
      // 发光水母鲛绡飘带
      ctx.strokeStyle = isSil ? "rgba(74,227,214,0.28)" : "rgba(74, 227, 214, 0.72)";
      ctx.lineWidth = 14; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(260, 260);
      ctx.bezierCurveTo(350, 220 + Math.sin(t * 2) * 14, 420, 310, 485, 275);
      ctx.stroke();

      // 琉璃流线鱼尾
      const g = ctx.createLinearGradient(200, 240, 450, 520);
      g.addColorStop(0, isSil ? "#0C2133" : "rgba(123, 168, 255, 0.78)");
      g.addColorStop(1, isSil ? "#061522" : "rgba(74, 227, 214, 0.65)");
      ctx.fillStyle = g;
      ctx.strokeStyle = skin.accent; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(225, 260);
      ctx.quadraticCurveTo(190, 470, 370, 500);
      ctx.quadraticCurveTo(465, 480, 480, 385);
      ctx.quadraticCurveTo(410, 455, 320, 430);
      ctx.quadraticCurveTo(270, 360, 275, 260);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 人首与发光珠泪
      ctx.fillStyle = isSil ? "#0C2133" : "#D6F4FF";
      ctx.beginPath(); ctx.arc(240, 170, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!isSil) {
        for (let i = 0; i < 5; i++) {
          const py = 205 + i * 24 + Math.sin(t * 2.5 + i) * 6;
          ctx.fillStyle = "#FFFFFF";
          ctx.shadowColor = skin.accent; ctx.shadowBlur = 10;
          ctx.beginPath(); ctx.arc(218 + i * 11, py, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.shadowBlur = 0;
      }
    }

    // 06 蒸汽朋克玄龟
    _draw06SteamTurtle(ctx, s, t, isSil, skin) {
      // 机械齿轮蛇尾
      ctx.strokeStyle = isSil ? "#291E14" : "#7A5228";
      ctx.lineWidth = 22; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(195, 420);
      ctx.bezierCurveTo(120, 320, 260, 240, 335, 225);
      ctx.bezierCurveTo(410, 210, 420, 145, 355, 130);
      ctx.stroke();

      // 旋转黄铜背甲齿轮
      if (!isSil) {
        ctx.save();
        ctx.translate(310, 345);
        ctx.rotate(t * 0.8);
        ctx.strokeStyle = "#C99346"; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // 铆钉暗红铜甲穹顶
      ctx.fillStyle = isSil ? "#291E14" : "#6E2C2C";
      ctx.strokeStyle = "#C99346"; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(290, 445, 140, Math.PI, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 铆钉点
      if (!isSil) {
        ctx.fillStyle = "#E5B95C";
        for (let i = 0; i < 7; i++) {
          ctx.beginPath(); ctx.arc(178 + i * 37, 434, 4, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 活塞四足与铜铸鸟首
      ctx.fillStyle = isSil ? "#291E14" : "#5B432C";
      [185, 265, 355].forEach((fx) => {
        ctx.fillRect(fx, 445, 36, 98);
        ctx.strokeRect(fx, 445, 36, 98);
      });
      ctx.beginPath(); ctx.ellipse(455, 405, 44, 30, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // 07 商周青铜重装机甲饕餮
    _draw07MechaTaotie(ctx, s, t, isSil, skin) {
      // HUD 瞄准外框
      ctx.strokeStyle = "rgba(61, 214, 184, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(130, 120, 340, 380);

      // 重型青铜肩甲与躯干
      ctx.fillStyle = isSil ? "#131D26" : "#1F3B3C";
      ctx.strokeStyle = skin.accent; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(155, 250); ctx.lineTo(215, 165); ctx.lineTo(385, 165); ctx.lineTo(445, 250);
      ctx.lineTo(415, 420); ctx.lineTo(185, 420); ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 商周饕餮纹双角
      ctx.fillStyle = isSil ? "#131D26" : "#2D5A5C";
      ctx.beginPath();
      ctx.moveTo(215, 165); ctx.lineTo(175, 95); ctx.lineTo(245, 130); ctx.closePath();
      ctx.moveTo(385, 165); ctx.lineTo(425, 95); ctx.lineTo(355, 130); ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 机械腿爪
      ctx.fillRect(195, 420, 56, 122); ctx.strokeRect(195, 420, 56, 122);
      ctx.fillRect(349, 420, 56, 122); ctx.strokeRect(349, 420, 56, 122);

      // 胸腹熔岩橙吞能反应炉 + 腋下光瞳
      if (!isSil) {
        const pulse = 8 + Math.sin(t * 4) * 5;
        ctx.fillStyle = skin.accent2;
        ctx.shadowColor = skin.accent2; ctx.shadowBlur = pulse;
        ctx.beginPath(); ctx.arc(300, 320, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = skin.accent;
        ctx.shadowColor = skin.accent;
        ctx.fillRect(190, 295, 28, 12);
        ctx.fillRect(382, 295, 28, 12);
        ctx.shadowBlur = 0;
      }
    }

    // 08 复古 16-bit 像素鲲鹏
    _draw08PixelKunpeng(ctx, s, t, isSil, skin) {
      const px = 16;
      const bob = Math.round(Math.sin(t * 3.5) * 1.5) * px * 0.5;
      const drawBlock = (gx, gy, w, h, col) => {
        ctx.fillStyle = isSil ? "#0C1024" : col;
        ctx.fillRect(140 + gx * px, 150 + gy * px + bob, w * px, h * px);
      };
      if (s === 1) {
        // 像素幼鲲小鱼
        drawBlock(6, 12, 8, 5, "#4EE2FF");
        drawBlock(14, 11, 3, 7, "#639BFF");
        drawBlock(7, 13, 2, 2, "#FFFFFF");
        drawBlock(8, 13, 1, 1, "#151932");
      } else {
        // 像素大鹏展翼
        drawBlock(1, 5, 7, 3, "#4EE2FF");
        drawBlock(0, 8, 6, 3, "#639BFF");
        drawBlock(12, 5, 7, 3, "#4EE2FF");
        drawBlock(14, 8, 6, 3, "#639BFF");
        drawBlock(7, 6, 6, 9, "#FFD94A");
        drawBlock(8, 3, 4, 3, "#FFD94A");
        drawBlock(9, 4, 1, 1, "#151932");
        drawBlock(6, 15, 8, 2, "#FF6A5B");
      }
      // 底部像素浪花
      for (let i = 0; i < 16; i++) {
        const hOff = ((i + Math.floor(t * 3)) % 2) * 8;
        ctx.fillStyle = isSil ? "rgba(99,155,255,0.22)" : "#4EE2FF";
        ctx.fillRect(100 + i * 25, 515 - hOff, 20, 12);
      }
    }

    // 09 非遗皮影毕方
    _draw09ShadowBifang(ctx, s, t, isSil, skin) {
      // 皮影操作竹杆
      ctx.strokeStyle = "rgba(36, 22, 16, 0.35)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(310, 340); ctx.lineTo(390, 546); ctx.stroke();

      // 独足鹤立
      ctx.strokeStyle = isSil ? "#241610" : "#C93722";
      ctx.lineWidth = 9; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(295, 390); ctx.lineTo(295, 542); ctx.moveTo(270, 542); ctx.lineTo(325, 542); ctx.stroke();

      // 镂空剪纸鹤躯与双翼
      ctx.fillStyle = isSil ? "#241610" : "#C93722";
      ctx.beginPath(); ctx.ellipse(305, 315, 85, 58, -0.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isSil ? "#241610" : "#2C585C";
      ctx.beginPath();
      ctx.moveTo(315, 290); ctx.quadraticCurveTo(445, 205, 455, 325); ctx.quadraticCurveTo(375, 340, 315, 290);
      ctx.fill();

      // 鹤颈与白喙
      ctx.strokeStyle = isSil ? "#241610" : "#C93722";
      ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(255, 295); ctx.quadraticCurveTo(225, 205, 250, 155); ctx.stroke();
      ctx.fillStyle = isSil ? "#241610" : "#FFF8E7";
      ctx.beginPath(); ctx.moveTo(232, 152); ctx.lineTo(175, 166); ctx.lineTo(235, 170); ctx.closePath(); ctx.fill();

      // 镂空透光关节圆孔
      if (!isSil) {
        ctx.fillStyle = "#FBF0D4";
        ctx.beginPath(); ctx.arc(295, 375, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(315, 305, 10, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 10 青花瓷白泽
    _draw10PorcelainBaize(ctx, s, t, isSil, skin) {
      // 釉白瓷身
      ctx.fillStyle = isSil ? "#CBD6E4" : "#FFFFFF";
      ctx.strokeStyle = skin.accent; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(320, 385, 118, 72, -0.05, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // 四蹄
      [235, 285, 365, 405].forEach((lx) => {
        ctx.fillRect(lx, 435, 22, 106);
        ctx.strokeRect(lx, 435, 22, 106);
      });
      // 祥瑞头首与双角
      ctx.beginPath(); ctx.arc(225, 255, 52, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(205, 205); ctx.quadraticCurveTo(185, 150, 215, 130);
      ctx.moveTo(245, 205); ctx.quadraticCurveTo(265, 150, 245, 130);
      ctx.stroke();

      if (!isSil) {
        // 钴蓝缠枝青花云纹
        ctx.strokeStyle = skin.accent; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(305, 385, 26, 0, Math.PI * 1.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(350, 380, 18, 0.5, Math.PI * 1.8); ctx.stroke();
        // 釉里红眉心印
        ctx.fillStyle = skin.accent2;
        ctx.beginPath(); ctx.ellipse(222, 232, 6, 12, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 11 低多边形折纸帝江
    _draw11OrigamiDijiang(ctx, s, t, isSil, skin) {
      const poly = (pts, col) => {
        ctx.fillStyle = isSil ? "#32363B" : col;
        ctx.beginPath();
        pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]));
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1.2; ctx.stroke();
      };
      // 四翼折纸三角
      poly([[300,260],[120,165],[175,310]], "#F0A830");
      poly([[300,260],[480,165],[425,310]], "#E05A47");
      poly([[300,320],[140,360],[210,410]], "#D44836");
      poly([[300,320],[460,360],[390,410]], "#F4BE52");
      // 浑敦多面体黄囊丹火主躯
      poly([[300,190],[215,310],[300,350]], "#E05A47");
      poly([[300,190],[385,310],[300,350]], "#F07A48");
      poly([[215,310],[300,445],[300,350]], "#C63D2D");
      poly([[385,310],[300,445],[300,350]], "#F0A830");
      // 几何六足
      [215, 248, 282, 318, 352, 385].forEach((fx, i) => {
        poly([[fx, 435], [fx - 12, 542], [fx + 12, 542]], i % 2 === 0 ? "#D44836" : "#E89B2D");
      });
    }

    // 12 敦煌泥金岩彩应龙
    _draw12DunhuangYinglong(ctx, s, t, isSil, skin) {
      // 藻井金轮背光
      ctx.strokeStyle = "rgba(184, 132, 66, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(300, 270, 155, 0, Math.PI * 2); ctx.stroke();

      // 飞天云带
      ctx.strokeStyle = isSil ? "#3D2B1D" : "#C4472D";
      ctx.lineWidth = 12; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(155, 360);
      ctx.bezierCurveTo(185, 220 + Math.sin(t * 2) * 12, 425, 210, 460, 355);
      ctx.stroke();

      // 石青泥金宽大龙翼
      ctx.fillStyle = isSil ? "#2B1E14" : "#2C756E";
      ctx.strokeStyle = "#E5B95C"; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(300, 305); ctx.quadraticCurveTo(445, 135, 480, 285); ctx.quadraticCurveTo(385, 330, 300, 305);
      ctx.fill(); ctx.stroke();

      // 岩彩盘龙躯与龙首
      ctx.strokeStyle = isSil ? "#2B1E14" : "#C4472D";
      ctx.lineWidth = 36;
      ctx.beginPath();
      ctx.moveTo(415, 485);
      ctx.bezierCurveTo(320, 545, 210, 485, 265, 350);
      ctx.bezierCurveTo(295, 285, 250, 225, 215, 210);
      ctx.stroke();
      ctx.fillStyle = isSil ? "#2B1E14" : "#E5B95C";
      ctx.beginPath(); ctx.ellipse(210, 205, 38, 25, -0.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  global.ShanhaiStyleStage12 = ShanhaiStyleStage12;
})(window);
