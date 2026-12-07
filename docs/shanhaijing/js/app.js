// 《山海经 · 十二境》v7.0 展陈级极简交互主控
(function () {
  "use strict";

  const DATA = window.SHANHAI_DATA_12;
  const TYPO = window.ShanhaiTypography;
  if (!DATA || !DATA.beasts || !TYPO) return;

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
  const btnHome = document.getElementById("btn-home");
  const btnMapJump = document.getElementById("btn-map-jump");
  const btnAudio = document.getElementById("btn-audio");

  const modal = document.getElementById("hotspot-modal");
  const modalTitle = document.getElementById("modal-title");
  const modalQuote = document.getElementById("modal-quote");
  const modalDetail = document.getElementById("modal-detail");
  const modalStepIndex = document.getElementById("modal-step-index");

  btnHome.innerHTML = TYPO.renderBrandWordmarkSVG();

  const state = {
    chapterIndex: 0,
    stages: {},
    readHotspots: new Set(),
    stageControllers: {},
    panelNodes: {},
    modalBeastId: null,
    modalHotspotIdx: 0
  };

  function applyThemeSkin(chapterIdx) {
    const root = document.documentElement;
    btnMapJump.classList.toggle("is-hidden", chapterIdx === 0);

    if (chapterIdx === 0) {
      document.body.dataset.skin = "map";
      root.style.setProperty("--bg", "#FAF8F2");
      root.style.setProperty("--bg-alt", "#F0ECE0");
      root.style.setProperty("--ink", "#111111");
      root.style.setProperty("--ink-sub", "#444440");
      root.style.setProperty("--rule", "#D4CFC2");
      root.style.setProperty("--accent", "#D6281E");
      root.style.setProperty("--accent2", "#111111");
      fx.setSkin("map", "#D6281E");
      if (audio.enabled) audio.setRegion("map");
      return;
    }

    const b = BEASTS[chapterIdx - 1];
    const sk = b.skin;
    document.body.dataset.skin = sk.id;
    root.style.setProperty("--bg", sk.bg);
    root.style.setProperty("--bg-alt", sk.bgAlt);
    root.style.setProperty("--ink", sk.ink);
    root.style.setProperty("--ink-sub", sk.inkSub);
    root.style.setProperty("--rule", sk.rule);
    root.style.setProperty("--accent", sk.accent);
    root.style.setProperty("--accent2", sk.accent2);
    fx.setSkin(sk.id, sk.accent);
    if (audio.enabled) audio.setRegion(b.id);
  }

  function updateRuler(idx) {
    rulerStops.querySelectorAll(".ruler-stop").forEach((el, i) => {
      el.classList.toggle("is-active", i === idx);
    });
    rulerFill.style.width = ((idx / BEASTS.length) * 100) + "%";
  }

  function goToChapter(idx) {
    const clamped = Math.max(0, Math.min(BEASTS.length, idx));
    if (clamped !== state.chapterIndex && audio.enabled) audio.playScrollTurn();
    viewport.scrollTo({ left: clamped * window.innerWidth, behavior: "smooth" });
  }

  // ==================== 1. 卷首：纯净全屏泼墨山海图 ====================
  let mapCanvasEl = null;
  let mapTargetPX = 0, mapTargetPY = 0, mapCurPX = 0, mapCurPY = 0;

  function layoutImmersiveMap() {
    if (!mapCanvasEl) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const imgW = 1624, imgH = 946;
    const scale = Math.max(vw / imgW, vh / imgH) * 1.014;
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    mapCanvasEl.style.width = drawW + "px";
    mapCanvasEl.style.height = drawH + "px";
    mapCanvasEl.style.left = ((vw - drawW) * 0.5) + "px";
    mapCanvasEl.style.top = (-Math.max(0, drawH - vh) * 0.42) + "px";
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
    img.alt = "山海图";
    img.src = window.SHANHAI_MAP_BG || "assets/shanhai_map_bg.jpg";
    mapCanvas.appendChild(img);

    const beastsLayer = document.createElement("div");
    beastsLayer.className = "map-beasts-layer";

    BEASTS.forEach((b, idx) => {
      const sk = b.skin;
      const artArr = (window.SHANHAI_ART_12 && window.SHANHAI_ART_12[b.id]) || null;
      const thumbSrc = (artArr && artArr[3]) ? artArr[3] : ("assets/" + b.id + "_stage3.png");

      const spot = document.createElement("button");
      spot.type = "button";
      spot.className = "map-beast-spot" + (b.mapXPct > 66 ? " tip-left" : "");
      spot.style.left = b.mapXPct + "%";
      spot.style.top = b.mapYPct + "%";
      spot.style.setProperty("--spot-accent", sk.accent);
      spot.style.setProperty("--spot-bg", sk.bg);
      spot.style.setProperty("--spot-ink", sk.ink);

      spot.innerHTML =
        '<span class="map-icon-orb">' +
          '<span class="map-icon-avatar-wrap">' +
            '<img class="map-icon-avatar' + (b.id === "08" ? " is-pixel" : "") + '" src="' + thumbSrc + '" alt="' + b.name + '" />' +
          '</span>' +
        '</span>' +
        '<span class="map-icon-caption">' + b.name + '</span>' +
        '<div class="map-hover-card">' +
          '<div class="mhc-thumb"><img class="' + (b.id === "08" ? "is-pixel" : "") + '" src="' + thumbSrc + '" alt="' + b.name + '" /></div>' +
          '<div>' +
            '<div class="mhc-name">' + b.name + '</div>' +
            '<div class="mhc-region">' + b.region + '</div>' +
          '</div>' +
        '</div>';

      spot.addEventListener("click", () => goToChapter(idx + 1));
      beastsLayer.appendChild(spot);
    });

    mapCanvas.appendChild(beastsLayer);
    scene.appendChild(mapCanvas);

    scene.addEventListener("mousemove", (e) => {
      mapTargetPX = -(e.clientX / Math.max(1, window.innerWidth) - 0.5) * 12;
      mapTargetPY = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 7;
    });
    scene.addEventListener("mouseleave", () => { mapTargetPX = 0; mapTargetPY = 0; });

    sec.appendChild(scene);
    track.appendChild(sec);
    layoutImmersiveMap();
  }

  // ==================== 2. 十二卷无框展陈页 ====================
  const STEP_LABELS = ["启形", "渐长", "化全", "复影"];

  function renderBeastStage(beastId, newStage, triggerFx) {
    const b = BEASTS.find((x) => x.id === beastId);
    const ui = state.panelNodes[beastId];
    const ctrl = state.stageControllers[beastId];
    if (!b || !ui || !ctrl) return;

    const stIdx = Math.max(0, Math.min(3, newStage));
    state.stages[beastId] = stIdx;
    const st = b.stages[stIdx];

    ctrl.setStage(stIdx);
    ui.stageSub.textContent = st.title;
    ui.desc.textContent = st.desc;
    ui.advance.textContent = STEP_LABELS[stIdx];
    ui.tabs.forEach((btn, i) => btn.classList.toggle("is-active", i === stIdx));
    ui.hotspotsLayer.classList.toggle("is-visible", stIdx === 3);

    if (triggerFx) {
      const rect = ui.stageBox.getBoundingClientRect();
      fx.triggerEvolveBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, b.skin.id, b.skin.accent, stIdx === 3);
      if (audio.enabled) audio.playEvolve(beastId, stIdx);
    }
  }

  function buildBeastPanels() {
    BEASTS.forEach((b, idx) => {
      state.stages[b.id] = 0;
      const sec = document.createElement("section");
      // 交替左右版式，打破模板感
      const altLayout = (idx % 2 === 1);
      sec.className = "chapter-panel" + (altLayout ? " is-alt-layout" : "");
      sec.dataset.chapter = String(idx + 1);

      // 背景超大隐约卷次字印（平面海报空间感）
      const wm = document.createElement("div");
      wm.className = "chapter-watermark";
      wm.setAttribute("aria-hidden", "true");
      wm.textContent = b.numZh;
      sec.appendChild(wm);

      const grid = document.createElement("div");
      grid.className = "editorial-grid";

      // 异兽主舞台
      const stageCol = document.createElement("div");
      stageCol.className = "stage-column";
      const stageBox = document.createElement("div");
      stageBox.className = "beast-stage-box";

      const cv = document.createElement("canvas");
      cv.className = "stage-canvas";
      stageBox.appendChild(cv);

      // 完全体 4 处考据标记
      const hsLayer = document.createElement("div");
      hsLayer.className = "hotspots-layer";
      b.hotspots.forEach((hs, hIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        const dir = hs.labelDir || (hs.x_pct > 62 ? "left" : "right");
        btn.className = "hotspot-btn label-" + dir;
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

      // 点击舞台推进阶段；仍保留静默拖放本地 PNG 替换能力（无界面杂字）
      stageBox.addEventListener("click", () => {
        const cur = state.stages[b.id];
        renderBeastStage(b.id, (cur + 1) % 4, true);
      });
      stageBox.addEventListener("dragover", (e) => e.preventDefault());
      stageBox.addEventListener("drop", (e) => {
        e.preventDefault();
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const im = new Image();
          im.onload = () => state.stageControllers[b.id].setCustomImage(state.stages[b.id], im);
          im.src = reader.result;
        };
        reader.readAsDataURL(file);
      });

      stageCol.appendChild(stageBox);

      // 无框展陈文字排版列（定制 SVG 题头 + 精炼展签文案 + 四阶极简线标）
      const edCol = document.createElement("div");
      edCol.className = "editorial-column";
      edCol.innerHTML =
        TYPO.renderBeastTitleLockup(b) +
        '<div class="stage-subhead"></div>' +
        '<p class="beast-desc"></p>' +
        '<div class="stage-tabs">' +
          b.stages.map((st, si) => '<button type="button" class="stage-tab" data-st="' + si + '">' + st.label + '</button>').join("") +
        '</div>' +
        '<button type="button" class="step-advance">启形</button>';

      const ui = {
        stageBox: stageBox,
        hotspotsLayer: hsLayer,
        stageSub: edCol.querySelector(".stage-subhead"),
        desc: edCol.querySelector(".beast-desc"),
        tabs: Array.from(edCol.querySelectorAll(".stage-tab")),
        advance: edCol.querySelector(".step-advance")
      };

      ui.tabs.forEach((btn) => {
        btn.addEventListener("click", () => renderBeastStage(b.id, Number(btn.dataset.st), true));
      });
      ui.advance.addEventListener("click", () => {
        renderBeastStage(b.id, (state.stages[b.id] + 1) % 4, true);
      });

      grid.appendChild(stageCol);
      grid.appendChild(edCol);
      sec.appendChild(grid);
      track.appendChild(sec);

      state.panelNodes[b.id] = ui;
      state.stageControllers[b.id] = new window.ShanhaiStyleStage12(b, cv);
      renderBeastStage(b.id, 0, false);
    });
  }

  // ==================== 3. 底部无框极细章节标尺 ====================
  function buildRuler() {
    const items = [{ short: "山海", title: "山海图" }].concat(
      BEASTS.map((b) => ({ short: b.numZh, title: b.numZh + " · " + b.name }))
    );
    items.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ruler-stop" + (idx === 0 ? " is-active" : "");
      btn.title = item.title;
      btn.innerHTML = '<span class="ruler-tick"></span><span>' + item.short + '</span>';
      btn.addEventListener("click", () => goToChapter(idx));
      rulerStops.appendChild(btn);
    });
  }

  // ==================== 4. 展签考据浮层 ====================
  function openHotspotModal(beastId, hIdx) {
    const b = BEASTS.find((x) => x.id === beastId);
    if (!b) return;
    const hs = b.hotspots[hIdx];
    state.modalBeastId = beastId;
    state.modalHotspotIdx = hIdx;

    modalTitle.textContent = b.name + " · " + hs.title;
    modalQuote.textContent = hs.original_text;
    modalDetail.textContent = hs.detail;
    modalStepIndex.textContent = "0" + (hIdx + 1) + " / 0" + b.hotspots.length;

    const key = beastId + ":" + hs.id;
    if (!state.readHotspots.has(key)) {
      state.readHotspots.add(key);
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
  modal.addEventListener("click", (e) => { if (e.target === modal) closeHotspotModal(); });
  document.getElementById("modal-prev").addEventListener("click", () => {
    if (state.modalBeastId) openHotspotModal(state.modalBeastId, (state.modalHotspotIdx + 3) % 4);
  });
  document.getElementById("modal-next").addEventListener("click", () => {
    if (state.modalBeastId) openHotspotModal(state.modalBeastId, (state.modalHotspotIdx + 1) % 4);
  });

  // ==================== 5. 滚动与快捷键 ====================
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

  btnHome.addEventListener("click", () => goToChapter(0));
  btnMapJump.addEventListener("click", () => goToChapter(0));

  btnAudio.addEventListener("click", () => {
    const on = audio.toggle();
    btnAudio.classList.toggle("is-on", on);
    btnAudio.textContent = on ? "声 · 鸣" : "声 · 静";
    if (on) audio.setRegion(state.chapterIndex === 0 ? "map" : BEASTS[state.chapterIndex - 1].id);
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
    fx.setSkin(document.body.dataset.skin, getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
    layoutImmersiveMap();
    Object.values(state.stageControllers).forEach((c) => c.resize());
    viewport.scrollTo({ left: state.chapterIndex * window.innerWidth, behavior: "auto" });
  });

  // ==================== 6. 启动 ====================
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
