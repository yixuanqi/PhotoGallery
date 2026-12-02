// 《山海经 · 十二境》同骨异皮跨风格交互主控 v5
(function () {
  "use strict";

  const DATA = window.SHANHAI_DATA_12;
  if (!DATA || !DATA.beasts) return;

  const BEASTS = DATA.beasts;
  const audio = new window.ShanhaiAudio12();
  const fx = new window.ShanhaiFX12(
    document.getElementById("bg-canvas"),
    document.getElementById("fx-canvas")
  );

  const viewport = document.getElementById("scroll-viewport");
  const track = document.getElementById("scroll-track");
  const rulerStops = document.getElementById("ruler-stops");
  const rulerFill = document.getElementById("ruler-fill");
  const topSubtitle = document.getElementById("top-subtitle");
  const activeStyleText = document.getElementById("active-style-text");
  const counterText = document.getElementById("counter-text");
  const btnAudio = document.getElementById("btn-audio");
  const audioLabel = document.getElementById("audio-label");
  const toastEl = document.getElementById("toast");

  const modal = document.getElementById("hotspot-modal");
  const modalRegion = document.getElementById("modal-region");
  const modalTitle = document.getElementById("modal-title");
  const modalQuote = document.getElementById("modal-quote");
  const modalDetail = document.getElementById("modal-detail");
  const modalStepIndex = document.getElementById("modal-step-index");

  const state = {
    chapterIndex: 0, // 0=总览, 1..12=十二异兽
    stages: {},
    unlockedFinal: new Set(),
    readHotspots: new Set(),
    stageControllers: {},
    panelNodes: {},
    modalBeastId: null,
    modalHotspotIdx: 0
  };

  let toastTimer = null;
  function showToast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-show"), ms || 2400);
  }

  function updateCounter() {
    counterText.textContent = "觉醒 " + state.unlockedFinal.size + "/12 · 考据 " + state.readHotspots.size + "/48";
  }

  function applyThemeSkin(chapterIdx) {
    const root = document.documentElement;
    if (chapterIdx === 0) {
      document.body.dataset.skin = "map";
      const defaults = {
        "--bg": "#F3EDE0", "--bg-alt": "#E9E0CE", "--card-bg": "#FAF6EE", "--card-border": "#D4C8B4",
        "--ink": "#1F1E1C", "--ink-sub": "#5E5A52", "--ink-mute": "#8E877B",
        "--accent": "#2F5D62", "--accent2": "#B83B2A", "--radius": "12px", "--border-w": "1.5px"
      };
      Object.keys(defaults).forEach((k) => root.style.setProperty(k, defaults[k]));
      topSubtitle.textContent = "卷首 · 沉浸山海大观";
      activeStyleText.textContent = "卷首 · 沉浸山海";
      fx.setSkin("map", "#2F5D62", "#B83B2A");
      if (audio.enabled) audio.setRegion("map");
      return;
    }

    const b = BEASTS[chapterIdx - 1];
    const sk = b.skin;
    document.body.dataset.skin = sk.id;
    root.style.setProperty("--bg", sk.bg);
    root.style.setProperty("--bg-alt", sk.bgAlt);
    root.style.setProperty("--card-bg", sk.cardBg);
    root.style.setProperty("--card-border", sk.cardBorder);
    root.style.setProperty("--ink", sk.ink);
    root.style.setProperty("--ink-sub", sk.inkSub);
    root.style.setProperty("--ink-mute", sk.inkMute);
    root.style.setProperty("--accent", sk.accent);
    root.style.setProperty("--accent2", sk.accent2);
    root.style.setProperty("--radius", sk.radius + "px");
    root.style.setProperty("--border-w", sk.borderWidth + "px");

    topSubtitle.textContent = b.numZh + " · " + b.name + " · " + b.region;
    activeStyleText.textContent = b.styleGroup + " · " + b.styleName;
    fx.setSkin(sk.id, sk.accent, sk.accent2);
    if (audio.enabled) audio.setRegion(b.id);
  }

  function updateRuler(idx) {
    const stops = rulerStops.querySelectorAll(".ruler-stop");
    stops.forEach((el, i) => el.classList.toggle("is-active", i === idx));
    rulerFill.style.width = ((idx / BEASTS.length) * 100) + "%";
  }

  function goToChapter(idx) {
    const clamped = Math.max(0, Math.min(BEASTS.length, idx));
    if (clamped !== state.chapterIndex && audio.enabled) {
      audio.playScrollTurn();
    }
    viewport.scrollTo({ left: clamped * window.innerWidth, behavior: "smooth" });
  }

  // ==================== 1. 构建全屏沉浸式泼墨山海图（100vw×100vh 无框满铺 + 零截断） ====================
  let mapCanvasEl = null;
  let mapTargetPX = 0, mapTargetPY = 0, mapCurPX = 0, mapCurPY = 0;

  function layoutImmersiveMap() {
    if (!mapCanvasEl) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const imgW = 1624;
    const imgH = 946;
    // 略加 1.016 倍微冗余保证轻微视差晃动时四周永不露白边
    const scale = Math.max(vw / imgW, vh / imgH) * 1.016;
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const left = (vw - drawW) * 0.5;
    // 顶部保留 42% 的裁剪权重：1920x879 宽屏下主峰顶点依然稳居顶栏下方，零截断！
    const overflowY = Math.max(0, drawH - vh);
    const top = -overflowY * 0.42;

    mapCanvasEl.style.width = drawW + "px";
    mapCanvasEl.style.height = drawH + "px";
    mapCanvasEl.style.left = left + "px";
    mapCanvasEl.style.top = top + "px";
  }

  function buildMapPanel() {
    const sec = document.createElement("section");
    sec.className = "chapter-panel";
    sec.dataset.chapter = "0";

    const scene = document.createElement("div");
    scene.className = "immersive-map-scene";

    const mapCanvas = document.createElement("div");
    mapCanvas.className = "immersive-map-canvas";
    mapCanvasEl = mapCanvas;

    const img = document.createElement("img");
    img.className = "immersive-map-img";
    img.alt = "山海经泼墨山海图";
    img.src = window.SHANHAI_MAP_BG || "assets/shanhai_map_bg.jpg";
    mapCanvas.appendChild(img);

    // 柔和谷间流动云岚
    const mist = document.createElement("div");
    mist.className = "immersive-mist-layer";
    mist.innerHTML = '<div class="imm-mist m1"></div><div class="imm-mist m2"></div><div class="imm-mist m3"></div>';
    mapCanvas.appendChild(mist);

    // 12 枚双圈古墨微缩圆形 Icon（像素锁定在 mapCanvas 内部）
    const beastsLayer = document.createElement("div");
    beastsLayer.className = "map-beasts-layer";
    const spotItems = [];

    BEASTS.forEach((b, idx) => {
      const sk = b.skin;
      const artArr = (window.SHANHAI_ART_12 && window.SHANHAI_ART_12[b.id]) || null;
      const hasArt = !!(artArr && artArr[3]);

      const spot = document.createElement("button");
      spot.type = "button";
      const tipSide = b.mapXPct > 66 ? " tip-left" : "";
      spot.className = "map-beast-spot" + tipSide;
      spot.style.left = b.mapXPct + "%";
      spot.style.top = b.mapYPct + "%";
      spot.style.setProperty("--spot-accent", sk.accent);
      spot.style.setProperty("--spot-accent2", sk.accent2);
      spot.style.setProperty("--spot-card-bg", sk.cardBg);
      spot.style.setProperty("--spot-bg", sk.bg);
      spot.style.setProperty("--spot-ink", sk.ink);

      const orbInner = hasArt
        ? '<span class="map-icon-avatar-wrap"><img class="map-icon-avatar' + (b.id === "08" ? " is-pixel" : "") + '" src="' + artArr[3] + '" alt="' + b.name + '" /></span>'
        : '<span class="map-icon-char">' + b.numZh + '</span>';

      const cardThumb = hasArt
        ? '<img class="' + (b.id === "08" ? "is-pixel" : "") + '" src="' + artArr[3] + '" alt="' + b.name + '" />'
        : '<span>' + b.numZh + '</span>';

      spot.innerHTML =
        '<span class="map-icon-orb" style="animation-delay:' + ((idx * 0.27) % 2.4).toFixed(2) + 's">' + orbInner + '</span>' +
        '<span class="map-icon-caption"><span class="map-icon-num">' + b.id + '</span>' + b.name + '</span>' +
        '<div class="map-hover-card">' +
          '<div class="mhc-thumb">' + cardThumb + '</div>' +
          '<div class="mhc-body">' +
            '<div class="mhc-top"><span class="mhc-name">' + b.numZh + ' · ' + b.name + '</span><span class="mhc-group">' + b.styleGroup + '</span></div>' +
            '<div class="mhc-style">' + b.styleName + '</div>' +
            '<div class="mhc-region">' + b.region + '</div>' +
            '<div class="mhc-cta">点击展卷探秘 →</div>' +
          '</div>' +
        '</div>';

      spot.addEventListener("click", () => goToChapter(idx + 1));
      beastsLayer.appendChild(spot);
      spotItems.push({ el: spot, group: b.styleGroup });
    });

    mapCanvas.appendChild(beastsLayer);
    scene.appendChild(mapCanvas);

    // 左上角竖排小朱砂印章（飘于题款下方留白处）
    const seal = document.createElement("div");
    seal.className = "map-seal-vert";
    seal.innerHTML = "山<br>海<br>图";
    scene.appendChild(seal);

    // 右上角停靠在顶栏下方的轻透筛选浮条
    const toolbar = document.createElement("div");
    toolbar.className = "map-toolbar";
    const groups = ["全部"].concat(DATA.styleGroups);
    groups.forEach((grp, gi) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-tab" + (gi === 0 ? " is-active" : "");
      btn.textContent = grp;
      btn.addEventListener("click", () => {
        toolbar.querySelectorAll(".filter-tab").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        spotItems.forEach((item) => {
          const match = (gi === 0) || (item.group === grp);
          item.el.classList.toggle("is-dim", !match);
        });
      });
      toolbar.appendChild(btn);
    });
    scene.appendChild(toolbar);

    // 极轻的沉浸微视差（±7px，丝滑阻尼，不眩晕）
    scene.addEventListener("mousemove", (e) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      mapTargetPX = -nx * 7;
      mapTargetPY = -ny * 4;
    });
    scene.addEventListener("mouseleave", () => {
      mapTargetPX = 0;
      mapTargetPY = 0;
    });

    sec.appendChild(scene);
    track.appendChild(sec);
    layoutImmersiveMap();
  }

// ==================== 2. 构建 12 只异兽同骨异皮独立卷 ====================
  function renderBeastStage(beastId, newStage, triggerFx) {
    const b = BEASTS.find((x) => x.id === beastId);
    const ui = state.panelNodes[beastId];
    const ctrl = state.stageControllers[beastId];
    if (!b || !ui || !ctrl) return;

    const stIdx = Math.max(0, Math.min(3, newStage));
    state.stages[beastId] = stIdx;
    const st = b.stages[stIdx];

    ctrl.setStage(stIdx);
    ui.badge.textContent = st.label;
    ui.title.textContent = st.title;
    ui.desc.textContent = st.desc;
    ui.cta.textContent = st.cta;
    ui.progressFill.style.width = st.progress + "%";
    ui.progressPct.textContent = st.progress + "%";

    ui.pills.forEach((p, idx) => p.classList.toggle("is-active", stIdx === idx + 1));
    ui.hotspotsLayer.classList.toggle("is-visible", stIdx === 3);

    if (stIdx === 3 && !state.unlockedFinal.has(beastId)) {
      state.unlockedFinal.add(beastId);
      updateCounter();
    }

    if (triggerFx) {
      const rect = ui.stageBox.getBoundingClientRect();
      fx.triggerEvolveBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, b.skin.id, b.skin.accent, b.skin.accent2, stIdx === 3);
      if (audio.enabled) audio.playEvolve(beastId, stIdx);
    }
  }

  function buildBeastPanels() {
    BEASTS.forEach((b, idx) => {
      state.stages[b.id] = 0;
      const sec = document.createElement("section");
      sec.className = "chapter-panel";
      sec.dataset.chapter = String(idx + 1);

      const layout = document.createElement("div");
      layout.className = "beast-layout";

      // 左侧舞台列
      const stageCol = document.createElement("div");
      stageCol.className = "stage-column";

      const stageBox = document.createElement("div");
      stageBox.className = "beast-stage-box";
      stageBox.dataset.frame = b.skin.stageFrame;

      const backdrop = document.createElement("div");
      backdrop.className = "stage-backdrop";
      stageBox.appendChild(backdrop);

      const cv = document.createElement("canvas");
      cv.className = "stage-canvas";
      stageBox.appendChild(cv);

      // 完全体 4 处差异化热区
      const hsLayer = document.createElement("div");
      hsLayer.className = "hotspots-layer";
      b.hotspots.forEach((hs, hIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hotspot-btn" + (hs.x_pct > 64 ? " label-left" : "");
        btn.dataset.shape = b.skin.hotspotShape;
        btn.style.left = hs.x_pct + "%";
        btn.style.top = hs.y_pct + "%";
        btn.innerHTML =
          '<span class="hotspot-ring"></span>' +
          '<span class="hotspot-core"></span>' +
          '<span class="hotspot-label">' + hs.title + '</span>';
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          openHotspotModal(b.id, hIdx);
        });
        hsLayer.appendChild(btn);
      });
      stageBox.appendChild(hsLayer);

      // 点击舞台推进成长
      stageBox.addEventListener("click", () => {
        const cur = state.stages[b.id];
        if (cur < 3) renderBeastStage(b.id, cur + 1, true);
        else {
          const rect = stageBox.getBoundingClientRect();
          fx.triggerEvolveBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, b.skin.id, b.skin.accent, b.skin.accent2, false);
          if (audio.enabled) audio.playRegionMotif(b.id, 0.9);
        }
      });

      // 支持直接拖拽透明 PNG 到舞台实时替换当前阶段立绘
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/png,image/webp,image/jpeg";
      fileInput.style.display = "none";

      const handleLocalFile = (file) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const cur = state.stages[b.id];
            state.stageControllers[b.id].setCustomImage(cur, img);
            showToast("已将本地原画装载至「" + b.name + " · " + b.stages[cur].label + "」");
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      };

      fileInput.addEventListener("change", () => handleLocalFile(fileInput.files[0]));
      stageBox.addEventListener("dragover", (e) => { e.preventDefault(); });
      stageBox.addEventListener("drop", (e) => {
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handleLocalFile(e.dataTransfer.files[0]);
      });

      const dropHint = document.createElement("div");
      dropHint.className = "stage-drop-hint";
      dropHint.innerHTML = '<span>支持拖入透明 PNG 即时替换当前阶段立绘</span>';
      const uploadBtn = document.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "stage-upload-btn";
      uploadBtn.textContent = "载入本地立绘";
      uploadBtn.addEventListener("click", () => fileInput.click());
      dropHint.appendChild(uploadBtn);
      dropHint.appendChild(fileInput);

      stageCol.appendChild(stageBox);
      stageCol.appendChild(dropHint);

      // 右侧信息面板
      const panel = document.createElement("aside");
      panel.className = "info-panel";
      panel.innerHTML =
        '<div class="panel-meta">' +
          '<span class="stage-badge"></span>' +
          '<span class="region-label">' + b.region + '</span>' +
        '</div>' +
        '<div class="style-tag-row">' +
          '<span class="style-group-chip">' + b.styleGroup + '</span>' +
          '<span>' + b.styleName + '</span>' +
        '</div>' +
        '<h2 class="beast-title"></h2>' +
        '<div class="title-divider"></div>' +
        '<p class="beast-desc"></p>' +
        '<div class="progress-block">' +
          '<div class="progress-head"><span>演化进度</span><span class="progress-pct">15%</span></div>' +
          '<div class="progress-track"><div class="progress-fill"></div></div>' +
        '</div>' +
        '<div class="stage-pills">' +
          '<button type="button" class="stage-pill-btn" data-st="1">一阶 · 幼态</button>' +
          '<button type="button" class="stage-pill-btn" data-st="2">二阶 · 成长</button>' +
          '<button type="button" class="stage-pill-btn" data-st="3">三阶 · 完全体</button>' +
        '</div>' +
        '<button type="button" class="cta-btn"></button>' +
        '<div class="audio-hint-row"><span>♪ ' + b.audioHint + '</span><span>' + b.numZh + ' / 拾贰</span></div>';

      const ui = {
        stageBox: stageBox,
        hotspotsLayer: hsLayer,
        badge: panel.querySelector(".stage-badge"),
        title: panel.querySelector(".beast-title"),
        desc: panel.querySelector(".beast-desc"),
        progressFill: panel.querySelector(".progress-fill"),
        progressPct: panel.querySelector(".progress-pct"),
        pills: Array.from(panel.querySelectorAll(".stage-pill-btn")),
        cta: panel.querySelector(".cta-btn")
      };

      ui.pills.forEach((btn) => {
        btn.addEventListener("click", () => renderBeastStage(b.id, Number(btn.dataset.st), true));
      });
      ui.cta.addEventListener("click", () => {
        const next = (state.stages[b.id] + 1) % 4;
        renderBeastStage(b.id, next, true);
      });

      layout.appendChild(stageCol);
      layout.appendChild(panel);
      sec.appendChild(layout);
      track.appendChild(sec);

      state.panelNodes[b.id] = ui;
      state.stageControllers[b.id] = new window.ShanhaiStyleStage12(b, cv);
      renderBeastStage(b.id, 0, false);
    });
  }

  // ==================== 3. 底部 13 节点刻度卷轴尺 ====================
  function buildRuler() {
    const labels = [{ short: "卷首", title: "十二境总览" }].concat(
      BEASTS.map((b) => ({ short: b.numZh, title: b.numZh + " · " + b.name + "（" + b.styleName + "）" }))
    );
    labels.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ruler-stop" + (idx === 0 ? " is-active" : "");
      btn.title = item.title;
      btn.innerHTML = '<span class="ruler-dot"></span><span>' + item.short + '</span>';
      btn.addEventListener("click", () => goToChapter(idx));
      rulerStops.appendChild(btn);
    });
  }

  // ==================== 4. 部位考据浮层 ====================
  function openHotspotModal(beastId, hIdx) {
    const b = BEASTS.find((x) => x.id === beastId);
    if (!b) return;
    const hs = b.hotspots[hIdx];
    state.modalBeastId = beastId;
    state.modalHotspotIdx = hIdx;

    modalRegion.textContent = b.numZh + " · " + b.region + " · " + b.styleName;
    modalTitle.textContent = b.name + " · " + hs.title;
    modalQuote.textContent = hs.original_text;
    modalDetail.textContent = hs.detail;
    modalStepIndex.textContent = (hIdx + 1) + " / " + b.hotspots.length;

    const key = beastId + ":" + hs.id;
    if (!state.readHotspots.has(key)) {
      state.readHotspots.add(key);
      updateCounter();
      const btns = state.panelNodes[beastId].hotspotsLayer.querySelectorAll(".hotspot-btn");
      if (btns[hIdx]) btns[hIdx].classList.add("is-read");
    }

    if (audio.enabled) audio.playHotspot(beastId, hIdx);
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeHotspotModal() {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  }

  document.getElementById("modal-close").addEventListener("click", closeHotspotModal);
  document.getElementById("modal-ok").addEventListener("click", closeHotspotModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeHotspotModal(); });
  document.getElementById("modal-prev").addEventListener("click", () => {
    if (!state.modalBeastId) return;
    openHotspotModal(state.modalBeastId, (state.modalHotspotIdx + 3) % 4);
  });
  document.getElementById("modal-next").addEventListener("click", () => {
    if (!state.modalBeastId) return;
    openHotspotModal(state.modalBeastId, (state.modalHotspotIdx + 1) % 4);
  });

  // ==================== 5. 滚动监听、滚轮横翻与快捷键 ====================
  function syncActiveChapter() {
    const idx = Math.round(viewport.scrollLeft / Math.max(1, window.innerWidth));
    const clamped = Math.max(0, Math.min(BEASTS.length, idx));
    if (clamped !== state.chapterIndex) {
      state.chapterIndex = clamped;
      applyThemeSkin(clamped);
      updateRuler(clamped);
    }
    BEASTS.forEach((b, i) => {
      const ctrl = state.stageControllers[b.id];
      if (ctrl) ctrl.active = (Math.abs((i + 1) - clamped) <= 1);
    });
  }

  viewport.addEventListener("scroll", syncActiveChapter, { passive: true });
  viewport.addEventListener("wheel", (e) => {
    if (modal.classList.contains("is-open")) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      goToChapter(state.chapterIndex + (e.deltaY > 0 ? 1 : -1));
    }
  }, { passive: false });

  document.getElementById("btn-home").addEventListener("click", () => goToChapter(0));
  document.getElementById("btn-map-jump").addEventListener("click", () => goToChapter(0));

  btnAudio.addEventListener("click", () => {
    const on = audio.toggle();
    btnAudio.classList.toggle("is-on", on);
    audioLabel.textContent = on ? "音律 · 鸣" : "音律 · 启";
    if (on) {
      const key = state.chapterIndex === 0 ? "map" : BEASTS[state.chapterIndex - 1].id;
      audio.setRegion(key);
      showToast("已开启十二境专属合成音律");
    } else {
      showToast("已静音");
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("is-open")) { closeHotspotModal(); return; }
    if (modal.classList.contains("is-open")) return;
    if (e.key === "ArrowRight") goToChapter(state.chapterIndex + 1);
    else if (e.key === "ArrowLeft") goToChapter(state.chapterIndex - 1);
    else if (e.key === "Home") goToChapter(0);
    else if (e.key.toLowerCase() === "m") btnAudio.click();
  });

  window.addEventListener("resize", () => {
    fx.resize();
    layoutImmersiveMap();
    Object.values(state.stageControllers).forEach((c) => c.resize());
    viewport.scrollTo({ left: state.chapterIndex * window.innerWidth, behavior: "auto" });
  });

  // ==================== 6. 启动主循环 ====================
  buildMapPanel();
  buildBeastPanels();
  buildRuler();
  applyThemeSkin(0);
  updateRuler(0);
  syncActiveChapter();

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (mapCanvasEl && state.chapterIndex === 0) {
      const k = 1 - Math.exp(-5 * dt);
      mapCurPX += (mapTargetPX - mapCurPX) * k;
      mapCurPY += (mapTargetPY - mapCurPY) * k;
      mapCanvasEl.style.transform = "translate3d(" + mapCurPX.toFixed(2) + "px, " + mapCurPY.toFixed(2) + "px, 0)";
    }
    fx.update(dt);
    Object.values(state.stageControllers).forEach((c) => c.update(dt));
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
