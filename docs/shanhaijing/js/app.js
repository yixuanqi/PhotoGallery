// 《山海经》六异兽动态交互长卷 · 主控逻辑（横向卷轴物理惯性 + 进化交互 + 原文拆解 + 进度持久化）
(function () {
  "use strict";

  const DATA = window.SHANHAI_DATA;
  if (!DATA || !Array.isArray(DATA.beasts)) {
    console.error("[Shanhai] Missing window.SHANHAI_DATA");
    return;
  }

  const BEASTS = DATA.beasts;
  const PANEL_COUNT = BEASTS.length + 1; // 0: 山海总览图, 1..6: 六只异兽
  const STORAGE_KEY = "shanhaijing_h5_progress_v1";

  // 颜色工具：将 hex 转 rgba 字符串
  function hexToRgba(hex, alpha) {
    const h = (hex || "#2F5D62").replace("#", "");
    const r = parseInt(h.substring(0, 2), 16) || 47;
    const g = parseInt(h.substring(2, 4), 16) || 93;
    const b = parseInt(h.substring(4, 6), 16) || 98;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // 读取/保存探索进度
  function loadState() {
    const def = {
      stages: {},      // { "01": 0..3 }
      visited: {},     // { "01:horn": true }
      zhulongNight: false
    };
    BEASTS.forEach((b) => { def.stages[b.id] = 0; });
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.stages) {
          BEASTS.forEach((b) => {
            const s = Number(parsed.stages[b.id]);
            if (Number.isInteger(s) && s >= 0 && s <= 3) {
              def.stages[b.id] = s;
            }
          });
        }
        if (parsed && parsed.visited && typeof parsed.visited === "object") {
          def.visited = parsed.visited;
        }
        if (parsed && typeof parsed.zhulongNight === "boolean") {
          def.zhulongNight = parsed.zhulongNight;
        }
      }
    } catch (e) {}
    return def;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  const state = loadState();

  // DOM 引用
  const elViewport = document.getElementById("scroll-viewport");
  const elTrack = document.getElementById("scroll-track");
  const elTopSub = document.getElementById("top-subtitle");
  const elCounterText = document.getElementById("counter-text");
  const elBtnHome = document.getElementById("btn-home");
  const elBtnMapJump = document.getElementById("btn-map-jump");
  const elBtnAudio = document.getElementById("btn-audio");
  const elAudioLabel = document.getElementById("audio-label");
  const elRulerFill = document.getElementById("ruler-fill");
  const elRulerStops = document.getElementById("ruler-stops");
  const elToast = document.getElementById("toast");

  // 弹窗引用
  const elModal = document.getElementById("hotspot-modal");
  const elModalCard = document.getElementById("modal-card");
  const elModalRegion = document.getElementById("modal-region");
  const elModalTitle = document.getElementById("modal-title");
  const elModalQuote = document.getElementById("modal-quote");
  const elModalDetail = document.getElementById("modal-detail");
  const elModalPrev = document.getElementById("modal-prev");
  const elModalNext = document.getElementById("modal-next");
  const elModalStepIndex = document.getElementById("modal-step-index");
  const elModalClose = document.getElementById("modal-close");
  const elModalOk = document.getElementById("modal-ok");

  // 初始化音频与双画布引擎
  const audio = new window.ShanhaiAudio();
  const fx = new window.ShanhaiCanvasFX(
    document.getElementById("bg-canvas"),
    document.getElementById("fx-canvas")
  );

  // 横向卷轴平滑状态
  let panelWidth = window.innerWidth;
  let scrollCurrent = 0;
  let scrollTarget = 0;
  let activePanel = 0;
  let snapTimer = null;
  let toastTimer = null;

  // 拖拽状态
  let isPointerDown = false;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartScroll = 0;
  let lastDragX = 0;
  let dragVelocity = 0;
  let suppressNextClick = false;

  // 当前弹窗上下文
  let modalCtx = null; // { beastIdx, hotspotIdx }

  // 缓存每个异兽面板的快捷 DOM 节点
  const beastViews = {}; // id -> { panel, stageBox, imgs, hintPill, badge, title, desc, growthFill, growthText, pills, ctaBtn, hsTag, mapNode, mapThumb, mapState, nightBtn }

  function showToast(msg, ms) {
    elToast.textContent = msg;
    elToast.classList.add("is-show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.classList.remove("is-show");
    }, ms || 2200);
  }

  function updateAudioUI() {
    if (audio.enabled) {
      elBtnAudio.classList.add("is-on");
      elAudioLabel.textContent = "音律 · 鸣";
    } else {
      elBtnAudio.classList.remove("is-on");
      elAudioLabel.textContent = "音律 · 静";
    }
  }

  function ensureAudioUnlocked() {
    if (!audio.unlocked) {
      audio.autoUnlockIfNeeded();
      updateAudioUI();
    }
  }

  // ==================== 渲染卷首山海总览图 ====================
  function buildMapPanel() {
    const panel = document.createElement("section");
    panel.className = "scroll-panel map-panel";
    panel.dataset.panelIndex = "0";

    const inner = document.createElement("div");
    inner.className = "map-panel-inner";

    // 生成手绘风格山川等高线与六异兽虚线游历航路 SVG
    const pts = BEASTS.map((b) => [b.map_x_pct * 10, b.map_y_pct * 5.6]);
    const routeD = pts.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ") + " Z";

    const svgHTML = `
      <svg class="map-svg" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="mapGlow" cx="50%" cy="48%" r="55%">
            <stop offset="0%" stop-color="rgba(184, 59, 42, 0.045)" />
            <stop offset="100%" stop-color="rgba(184, 59, 42, 0)" />
          </radialGradient>
        </defs>
        <rect width="1000" height="560" fill="url(#mapGlow)" />
        <!-- 古籍水墨山脉与水泽等高线示意 -->
        <path d="M 40 340 Q 130 220 225 270 T 410 190 T 620 140 T 830 210 T 970 165"
              fill="none" stroke="rgba(94, 90, 82, 0.16)" stroke-width="1.6" />
        <path d="M 70 375 Q 170 285 265 320 T 465 245 T 670 195 T 890 265"
              fill="none" stroke="rgba(94, 90, 82, 0.11)" stroke-width="1.2" />
        <path d="M 180 460 Q 340 390 480 430 T 790 400 T 940 445"
              fill="none" stroke="rgba(46, 91, 112, 0.16)" stroke-width="1.4" stroke-dasharray="4 6" />
        <path d="M 240 495 Q 395 435 540 468 T 845 435"
              fill="none" stroke="rgba(46, 91, 112, 0.11)" stroke-width="1.1" stroke-dasharray="3 6" />
        <!-- 六异兽游历航路虚线 -->
        <path d="${routeD}" fill="none" stroke="rgba(142, 135, 123, 0.48)" stroke-width="1.8" stroke-dasharray="8 7" />
      </svg>
    `;
    inner.insertAdjacentHTML("beforeend", svgHTML);

    // 左侧朱砂竖印
    const seal = document.createElement("div");
    seal.className = "map-seal-vert";
    seal.textContent = "山海六兽";
    inner.appendChild(seal);

    // 六个异兽交互坐标节点
    BEASTS.forEach((b, idx) => {
      const node = document.createElement("div");
      node.className = "map-node";
      node.style.left = b.map_x_pct + "%";
      node.style.top = b.map_y_pct + "%";
      node.style.setProperty("--node-color", b.theme_color);

      const curStage = state.stages[b.id] || 0;
      const thumbSrc = b.stages[curStage].image;
      const stateText = curStage === 3 ? "完全体已觉醒" : b.stages[curStage].label;

      node.innerHTML = `
        <span class="pin-dot" aria-hidden="true"></span>
        <div class="map-node-card">
          <img class="map-node-thumb" src="${thumbSrc}" alt="${b.name}" draggable="false" />
          <div>
            <div class="map-node-title">${b.num_zh} · ${b.name}</div>
            <div class="map-node-region">${b.region}</div>
            <span class="map-node-state">${stateText}</span>
          </div>
        </div>
      `;

      if (curStage === 3) node.classList.add("is-complete");

      node.addEventListener("click", (e) => {
        if (suppressNextClick) return;
        e.stopPropagation();
        ensureAudioUnlocked();
        fx.triggerInkRipple(e.clientX, e.clientY, b.theme_color);
        goToPanel(idx + 1);
      });

      inner.appendChild(node);

      beastViews[b.id] = beastViews[b.id] || {};
      beastViews[b.id].mapNode = node;
      beastViews[b.id].mapThumb = node.querySelector(".map-node-thumb");
      beastViews[b.id].mapState = node.querySelector(".map-node-state");
    });

    // 卷首说明与右侧翻卷入口
    const banner = document.createElement("div");
    banner.className = "map-intro-banner";
    banner.innerHTML = `
      <h2>卷首 · 山川坐标导览</h2>
      <p>点击任一山川坐标进入异兽独立长卷，亦可滚动鼠标滚轮、按住拖拽或使用方向键 <kbd>←</kbd> <kbd>→</kbd> 展开全文。</p>
    `;
    inner.appendChild(banner);

    const cue = document.createElement("button");
    cue.type = "button";
    cue.className = "map-scroll-cue";
    cue.innerHTML = `<span>展卷初探 · 壹 灵蛇</span> <span>→</span>`;
    cue.addEventListener("click", (e) => {
      e.stopPropagation();
      ensureAudioUnlocked();
      goToPanel(1);
    });
    inner.appendChild(cue);

    panel.appendChild(inner);
    return panel;
  }

  // ==================== 渲染 6 只异兽长卷页 ====================
  function buildBeastPanel(b, idx) {
    const panelIndex = idx + 1;
    const panel = document.createElement("section");
    panel.className = "scroll-panel beast-panel";
    panel.dataset.panelIndex = String(panelIndex);
    panel.dataset.beastId = b.id;

    const curStage = state.stages[b.id] || 0;
    const stObj = b.stages[curStage];

    const layout = document.createElement("div");
    layout.className = "beast-layout";

    // --- 左侧：异兽微呼吸展示舞台 ---
    const stageCol = document.createElement("div");
    stageCol.className = "beast-stage-col";

    const poem = document.createElement("div");
    poem.className = "beast-vert-poem";
    poem.textContent = b.poem;
    stageCol.appendChild(poem);

    const stageBox = document.createElement("div");
    stageBox.className = "beast-stage-box";
    stageBox.dataset.stage = String(curStage);
    stageBox.dataset.breath = b.breath_type || "coil";
    stageBox.style.setProperty("--beast-aura-core", hexToRgba(b.theme_color, 0.16));
    stageBox.style.setProperty("--beast-aura-mid", hexToRgba(b.theme_color, 0.06));
    stageBox.style.setProperty("--beast-aura-ring", hexToRgba(b.theme_color, 0.25));

    const aura = document.createElement("div");
    aura.className = "beast-aura";
    stageBox.appendChild(aura);

    const gLine = document.createElement("div");
    gLine.className = "ground-line";
    stageBox.appendChild(gLine);

    const gShadow = document.createElement("div");
    gShadow.className = "ground-shadow";
    stageBox.appendChild(gShadow);

    const artWrap = document.createElement("div");
    artWrap.className = "beast-art-wrap";

    const imgs = b.stages.map((s, sIdx) => {
      const img = document.createElement("img");
      img.className = "beast-img" + (sIdx === curStage ? " is-active" : "");
      img.src = s.image;
      img.alt = `${b.name} · ${s.label}`;
      img.draggable = false;
      artWrap.appendChild(img);
      return img;
    });
    stageBox.appendChild(artWrap);

    // 完全体朱砂红部位热区光点
    const hsLayer = document.createElement("div");
    hsLayer.className = "hotspots-layer";
    const pinEls = b.hotspots.map((hs, hIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hotspot-pin" + (state.visited[`${b.id}:${hs.id}`] ? " is-visited" : "");
      btn.style.left = hs.x_pct + "%";
      btn.style.top = hs.y_pct + "%";
      btn.setAttribute("aria-label", `${b.name} ${hs.title}`);
      btn.innerHTML = `
        <span class="ring" aria-hidden="true"></span>
        <span class="core" aria-hidden="true"></span>
        <span class="hotspot-tooltip">${hs.title}</span>
      `;
      btn.addEventListener("click", (e) => {
        if (suppressNextClick) return;
        e.stopPropagation();
        ensureAudioUnlocked();
        fx.triggerInkRipple(e.clientX, e.clientY, b.theme_color);
        audio.playHotspot();
        openHotspotModal(idx, hIdx);
      });
      hsLayer.appendChild(btn);
      return btn;
    });
    stageBox.appendChild(hsLayer);

    // 烛龙专属「瞑晦视明」昼夜切换按钮
    let nightBtn = null;
    if (b.id === "03") {
      nightBtn = document.createElement("button");
      nightBtn.type = "button";
      nightBtn.className = "zhulong-toggle-btn";
      nightBtn.textContent = state.zhulongNight ? "☀ 睁目 · 视昼" : "☾ 闭目 · 瞑晦";
      nightBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        ensureAudioUnlocked();
        state.zhulongNight = !state.zhulongNight;
        saveState();
        applyZhulongNightMode();
        audio.playDayNight(state.zhulongNight);
        const rect = stageBox.getBoundingClientRect();
        fx.triggerInkRipple(rect.left + rect.width * 0.42, rect.top + rect.height * 0.25, state.zhulongNight ? "#E06844" : "#8C3B2B");
        showToast(state.zhulongNight ? "烛龙闭目 · 九阴瞑晦" : "烛龙睁目 · 万象复明");
      });
      stageBox.appendChild(nightBtn);
    }

    const hintPill = document.createElement("div");
    hintPill.className = "stage-hint-pill";
    hintPill.textContent = curStage < 3 ? "点击异兽触发成长演化" : "点击异兽身上的朱砂光点考据古籍原文";
    stageBox.appendChild(hintPill);

    // 点击左侧异兽直接推进成长阶段（完全体时轻点可再次触发水墨微光反馈）
    stageBox.addEventListener("click", (e) => {
      if (suppressNextClick) return;
      ensureAudioUnlocked();
      const s = state.stages[b.id] || 0;
      if (s < 3) {
        setBeastStage(b.id, s + 1, true);
      } else {
        fx.triggerInkRipple(e.clientX, e.clientY, b.theme_color);
        audio.playHotspot();
        showToast("已达完全体 · 点击红色光点查看原文拆解");
      }
    });

    stageCol.appendChild(stageBox);
    layout.appendChild(stageCol);

    // --- 右侧：宣纸信息面板 ---
    const infoCard = document.createElement("aside");
    infoCard.className = "info-card";
    infoCard.style.setProperty("--beast-color", b.theme_color);
    infoCard.style.setProperty("--beast-soft", hexToRgba(b.theme_color, 0.13));

    const pct = [15, 42, 72, 100][curStage];
    const visitedCount = countVisitedHotspots(b);

    infoCard.innerHTML = `
      <div class="info-card-top">
        <span class="stage-badge">${stObj.label}</span>
        <span class="region-tag">${b.num_zh} · ${b.region}</span>
      </div>
      <h2 class="beast-title">${stObj.title}</h2>
      <div class="title-divider"></div>
      <p class="beast-desc">${stObj.desc}</p>

      <div class="growth-block">
        <div class="growth-head">
          <span>陪伴成长进程</span>
          <span class="growth-pct">${pct}%</span>
        </div>
        <div class="growth-track">
          <div class="growth-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="stage-pills">
        <button type="button" class="stage-pill ${curStage === 1 ? "is-active" : ""}" data-target="1">一阶 · 幼态</button>
        <button type="button" class="stage-pill ${curStage === 2 ? "is-active" : ""}" data-target="2">二阶 · 成长</button>
        <button type="button" class="stage-pill ${curStage === 3 ? "is-active" : ""}" data-target="3">三阶 · 完全体</button>
      </div>

      <button type="button" class="cta-btn">${stObj.cta}</button>

      <div class="info-footer-meta">
        <span>氛围音律：${b.audio_hint}</span>
        <span class="hotspot-progress-tag">部位考据 ${visitedCount}/4</span>
      </div>
    `;

    // 绑定三阶段快捷胶囊
    const pillBtns = Array.from(infoCard.querySelectorAll(".stage-pill"));
    pillBtns.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        ensureAudioUnlocked();
        const target = Number(btn.dataset.target);
        setBeastStage(b.id, target, true);
      });
    });

    // 绑定主行动按钮
    const ctaBtn = infoCard.querySelector(".cta-btn");
    ctaBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      ensureAudioUnlocked();
      const s = state.stages[b.id] || 0;
      const next = (s + 1) % 4;
      setBeastStage(b.id, next, true);
    });

    layout.appendChild(infoCard);
    panel.appendChild(layout);

    // 左右章节切换箭头
    const prevArrow = document.createElement("button");
    prevArrow.type = "button";
    prevArrow.className = "side-arrow prev";
    prevArrow.title = panelIndex === 1 ? "返回山海总览图" : `上一异兽：${BEASTS[idx - 1].name}`;
    prevArrow.textContent = "←";
    prevArrow.addEventListener("click", (e) => {
      e.stopPropagation();
      ensureAudioUnlocked();
      goToPanel(panelIndex - 1);
    });
    panel.appendChild(prevArrow);

    if (panelIndex < PANEL_COUNT - 1) {
      const nextArrow = document.createElement("button");
      nextArrow.type = "button";
      nextArrow.className = "side-arrow next";
      nextArrow.title = `下一异兽：${BEASTS[idx + 1].name}`;
      nextArrow.textContent = "→";
      nextArrow.addEventListener("click", (e) => {
        e.stopPropagation();
        ensureAudioUnlocked();
        goToPanel(panelIndex + 1);
      });
      panel.appendChild(nextArrow);
    }

    beastViews[b.id] = Object.assign(beastViews[b.id] || {}, {
      panel,
      stageBox,
      imgs,
      pinEls,
      hintPill,
      nightBtn,
      badge: infoCard.querySelector(".stage-badge"),
      title: infoCard.querySelector(".beast-title"),
      desc: infoCard.querySelector(".beast-desc"),
      growthFill: infoCard.querySelector(".growth-fill"),
      growthText: infoCard.querySelector(".growth-pct"),
      pills: pillBtns,
      ctaBtn,
      hsTag: infoCard.querySelector(".hotspot-progress-tag")
    });

    return panel;
  }

  // ==================== 渲染底部刻度卷轴尺 ====================
  function buildRuler() {
    elRulerStops.innerHTML = "";
    const labels = ["山海总览"].concat(BEASTS.map((b) => `${b.num_zh}·${b.name}`));
    labels.forEach((lbl, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ruler-stop" + (idx === 0 ? " is-active" : "");
      btn.dataset.stopIndex = String(idx);
      btn.innerHTML = `<span class="stop-dot"></span><span>${lbl}</span>`;
      btn.addEventListener("click", () => {
        ensureAudioUnlocked();
        goToPanel(idx);
      });
      elRulerStops.appendChild(btn);
    });
  }

  // ==================== 异兽成长阶段切换与光效 ====================
  function countVisitedHotspots(beast) {
    let n = 0;
    beast.hotspots.forEach((hs) => {
      if (state.visited[`${beast.id}:${hs.id}`]) n++;
    });
    return n;
  }

  function updateGlobalProgress() {
    let awakened = 0;
    let totalVisited = 0;
    BEASTS.forEach((b, idx) => {
      const isComplete = (state.stages[b.id] === 3);
      if (isComplete) awakened++;
      const vCount = countVisitedHotspots(b);
      totalVisited += vCount;

      const view = beastViews[b.id];
      if (view && view.hsTag) {
        view.hsTag.textContent = `部位考据 ${vCount}/${b.hotspots.length}`;
      }
      const stop = elRulerStops.children[idx + 1];
      if (stop) {
        stop.classList.toggle("is-awakened", isComplete);
      }
    });
    elCounterText.textContent = `觉醒 ${awakened}/${BEASTS.length} · 考据 ${totalVisited}/24`;
  }

  function setBeastStage(beastId, newStage, withEffect) {
    const b = BEASTS.find((x) => x.id === beastId);
    const view = beastViews[beastId];
    if (!b || !view) return;

    const prevStage = state.stages[beastId] || 0;
    const clamped = clamp(newStage, 0, 3);
    if (prevStage === clamped && withEffect) {
      // 同一阶段轻点仅给波纹反馈
      const r = view.stageBox.getBoundingClientRect();
      fx.triggerInkRipple(r.left + r.width * 0.5, r.top + r.height * 0.52, b.theme_color);
      return;
    }

    state.stages[beastId] = clamped;
    saveState();

    const stObj = b.stages[clamped];
    const pct = [15, 42, 72, 100][clamped];

    view.stageBox.dataset.stage = String(clamped);
    view.imgs.forEach((img, idx) => {
      img.classList.remove("is-entering");
      if (idx === clamped) {
        img.classList.add("is-active");
        if (withEffect) {
          void img.offsetWidth; // 强制重排以重新触发进化弹入动画
          img.classList.add("is-entering");
        }
      } else {
        img.classList.remove("is-active");
      }
    });

    view.badge.textContent = stObj.label;
    view.title.textContent = stObj.title;
    view.desc.textContent = stObj.desc;
    view.growthFill.style.width = pct + "%";
    view.growthText.textContent = pct + "%";
    view.ctaBtn.textContent = stObj.cta;
    view.hintPill.textContent = clamped < 3
      ? "点击异兽触发下一阶段演化"
      : "完全体已觉醒 · 点击朱砂光点查看原文考据";

    view.pills.forEach((btn) => {
      btn.classList.toggle("is-active", Number(btn.dataset.target) === clamped);
    });

    // 同步更新卷首地图上的缩略图与状态
    if (view.mapThumb) view.mapThumb.src = stObj.image;
    if (view.mapState) view.mapState.textContent = clamped === 3 ? "完全体已觉醒" : stObj.label;
    if (view.mapNode) view.mapNode.classList.toggle("is-complete", clamped === 3);

    updateGlobalProgress();

    if (withEffect) {
      const rect = view.stageBox.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * (clamped === 1 ? 0.72 : clamped === 2 ? 0.58 : 0.48);
      fx.triggerEvolution(cx, cy, b.theme_color, clamped);
      audio.playEvolve(clamped);
      if (clamped === 3) {
        showToast(`${b.name} · 完全体觉醒！可点击朱砂光点考据古籍原文`, 2600);
      }
    }
  }

  // ==================== 烛龙昼夜主题联动 ====================
  function applyZhulongNightMode() {
    const onZhulong = (activePanel === 3);
    const shouldNight = onZhulong && state.zhulongNight;
    document.body.classList.toggle("zhulong-night", shouldNight);
    fx.setNightMode(shouldNight);
    const v = beastViews["03"];
    if (v && v.nightBtn) {
      v.nightBtn.textContent = state.zhulongNight ? "☀ 睁目 · 视昼" : "☾ 闭目 · 瞑晦";
    }
  }

  // ==================== 原文考据浮层 ====================
  function openHotspotModal(beastIdx, hotspotIdx) {
    const b = BEASTS[beastIdx];
    if (!b) return;
    const hIdx = (hotspotIdx + b.hotspots.length) % b.hotspots.length;
    const hs = b.hotspots[hIdx];
    modalCtx = { beastIdx, hotspotIdx: hIdx };

    // 标记该部位已考据
    const visitKey = `${b.id}:${hs.id}`;
    if (!state.visited[visitKey]) {
      state.visited[visitKey] = true;
      saveState();
      const v = beastViews[b.id];
      if (v && v.pinEls[hIdx]) {
        v.pinEls[hIdx].classList.add("is-visited");
      }
      updateGlobalProgress();
    }

    elModalCard.style.setProperty("--modal-accent", b.theme_color);
    elModalRegion.textContent = `${b.num_zh} · ${b.region}`;
    elModalTitle.textContent = `${b.name} · ${hs.title}`;
    elModalQuote.textContent = hs.original_text;
    elModalDetail.textContent = hs.detail;
    elModalStepIndex.textContent = `${hIdx + 1} / ${b.hotspots.length}`;

    elModal.classList.add("is-open");
    elModal.setAttribute("aria-hidden", "false");
  }

  function closeHotspotModal() {
    elModal.classList.remove("is-open");
    elModal.setAttribute("aria-hidden", "true");
    modalCtx = null;
  }

  elModalClose.addEventListener("click", closeHotspotModal);
  elModalOk.addEventListener("click", closeHotspotModal);
  elModal.addEventListener("click", (e) => {
    if (e.target === elModal) closeHotspotModal();
  });
  elModalPrev.addEventListener("click", () => {
    if (!modalCtx) return;
    audio.playHotspot();
    openHotspotModal(modalCtx.beastIdx, modalCtx.hotspotIdx - 1);
  });
  elModalNext.addEventListener("click", () => {
    if (!modalCtx) return;
    audio.playHotspot();
    openHotspotModal(modalCtx.beastIdx, modalCtx.hotspotIdx + 1);
  });

  // ==================== 横向卷轴导航与主题平滑联动 ====================
  function maxScroll() {
    return Math.max(0, (PANEL_COUNT - 1) * panelWidth);
  }

  function goToPanel(idx, silent) {
    const targetIdx = clamp(idx, 0, PANEL_COUNT - 1);
    scrollTarget = targetIdx * panelWidth;
    if (snapTimer) {
      clearTimeout(snapTimer);
      snapTimer = null;
    }
    if (!silent && targetIdx !== activePanel) {
      audio.playScrollTurn();
    }
    syncActivePanel(targetIdx);
  }

  function syncActivePanel(idx) {
    const prev = activePanel;
    activePanel = idx;

    // 底部刻度尺高亮
    Array.from(elRulerStops.children).forEach((el, i) => {
      el.classList.toggle("is-active", i === idx);
    });

    if (idx === 0) {
      document.documentElement.style.setProperty("--bg-tint", DATA.palette.parchment_bg);
      document.documentElement.style.setProperty("--theme", "#2F5D62");
      elTopSub.textContent = "卷首 · 山川坐标导览（滚轮、拖拽或方向键展开长卷）";
      fx.setTheme("#2F5D62", "mist");
      audio.setRegion("map");
    } else {
      const b = BEASTS[idx - 1];
      document.documentElement.style.setProperty("--bg-tint", b.bg_tint);
      document.documentElement.style.setProperty("--theme", b.theme_color);
      elTopSub.textContent = `${b.num_zh} · ${b.name} · ${b.region} · ${b.audio_hint}`;
      fx.setTheme(b.theme_color, b.particle_type);
      audio.setRegion(b.id);
    }

    if (prev !== idx || idx === 3) {
      applyZhulongNightMode();
    }
  }

  function scheduleSnap() {
    if (snapTimer) clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      const nearest = clamp(Math.round(scrollTarget / panelWidth), 0, PANEL_COUNT - 1);
      scrollTarget = nearest * panelWidth;
      syncActivePanel(nearest);
    }, 220);
  }

  // ==================== 滚轮 / 拖拽 / 键盘交互 ====================
  window.addEventListener("wheel", (e) => {
    if (elModal.classList.contains("is-open")) return;
    e.preventDefault();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    scrollTarget = clamp(scrollTarget + delta * 1.15, 0, maxScroll());
    scheduleSnap();
  }, { passive: false });

  elViewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || elModal.classList.contains("is-open")) return;
    if (e.target.closest("button, .map-node, .info-card")) return;
    isPointerDown = true;
    isDragging = false;
    dragStartX = e.clientX;
    lastDragX = e.clientX;
    dragStartScroll = scrollTarget;
    dragVelocity = 0;
    if (snapTimer) clearTimeout(snapTimer);
  });

  window.addEventListener("pointermove", (e) => {
    fx.spawnCursorDust(e.clientX, e.clientY);
    if (!isPointerDown) return;
    const dx = e.clientX - dragStartX;
    if (!isDragging && Math.abs(dx) > 7) {
      isDragging = true;
      elViewport.classList.add("is-dragging");
    }
    if (isDragging) {
      dragVelocity = lastDragX - e.clientX;
      lastDragX = e.clientX;
      scrollTarget = clamp(dragStartScroll - dx * 1.15, 0, maxScroll());
    }
  });

  function endDrag() {
    if (!isPointerDown) return;
    isPointerDown = false;
    elViewport.classList.remove("is-dragging");
    if (isDragging) {
      isDragging = false;
      suppressNextClick = true;
      setTimeout(() => { suppressNextClick = false; }, 60);

      // 惯性抛滑 + 智能吸附
      let projected = scrollTarget + dragVelocity * 10;
      const nearest = clamp(Math.round(projected / panelWidth), 0, PANEL_COUNT - 1);
      goToPanel(nearest);
    }
  }

  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  window.addEventListener("keydown", (e) => {
    if (elModal.classList.contains("is-open")) {
      if (e.key === "Escape") closeHotspotModal();
      else if (e.key === "ArrowLeft") elModalPrev.click();
      else if (e.key === "ArrowRight") elModalNext.click();
      return;
    }

    if (e.key === "ArrowRight" || e.key === "PageDown") {
      e.preventDefault();
      ensureAudioUnlocked();
      goToPanel(activePanel + 1);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      ensureAudioUnlocked();
      goToPanel(activePanel - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      goToPanel(0);
    } else if (e.key === " " && activePanel >= 1) {
      e.preventDefault();
      ensureAudioUnlocked();
      const b = BEASTS[activePanel - 1];
      const next = ((state.stages[b.id] || 0) + 1) % 4;
      setBeastStage(b.id, next, true);
    } else if (e.key === "m" || e.key === "M") {
      const on = audio.toggle();
      updateAudioUI();
      showToast(on ? "古籍氛围音律已开启" : "音律已静音");
    }
  });

  // 顶栏按钮绑定
  elBtnHome.addEventListener("click", () => {
    ensureAudioUnlocked();
    goToPanel(0);
  });
  elBtnMapJump.addEventListener("click", () => {
    ensureAudioUnlocked();
    goToPanel(0);
  });
  elBtnAudio.addEventListener("click", () => {
    const on = audio.toggle();
    updateAudioUI();
    showToast(on ? "古籍氛围音律已开启" : "音律已静音");
  });

  // 窗口自适应
  window.addEventListener("resize", () => {
    const oldRatio = panelWidth > 0 ? scrollCurrent / panelWidth : activePanel;
    panelWidth = window.innerWidth;
    scrollCurrent = oldRatio * panelWidth;
    scrollTarget = activePanel * panelWidth;
    fx.resize();
  });

  // ==================== 装配页面并启动主渲染循环 ====================
  elTrack.appendChild(buildMapPanel());
  BEASTS.forEach((b, idx) => {
    elTrack.appendChild(buildBeastPanel(b, idx));
  });
  buildRuler();
  updateGlobalProgress();
  syncActivePanel(0);
  updateAudioUI();

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    // 帧率无关的丝滑阻尼插值（适配 60Hz / 120Hz / 144Hz）
    const k = 1 - Math.exp(-10.5 * dt);
    scrollCurrent += (scrollTarget - scrollCurrent) * k;
    if (Math.abs(scrollTarget - scrollCurrent) < 0.25) {
      scrollCurrent = scrollTarget;
    }

    elTrack.style.transform = `translate3d(${(-scrollCurrent).toFixed(2)}px, 0, 0)`;

    // 同步底部卷轴进度条与实时章节主题切换
    const maxS = maxScroll();
    const pct = maxS > 0 ? (scrollCurrent / maxS) * 100 : 0;
    elRulerFill.style.width = pct.toFixed(2) + "%";

    const curIdx = clamp(Math.round(scrollCurrent / panelWidth), 0, PANEL_COUNT - 1);
    if (curIdx !== activePanel) {
      syncActivePanel(curIdx);
    }

    fx.setScroll(scrollCurrent);
    fx.update(dt);

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
