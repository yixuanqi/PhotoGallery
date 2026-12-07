// 《山海经 · 十二境》独立定制字体与矢量字标系统 (v7.0 Editorial)
// 采用原创几何刀刻宋体矢量路径绘制主字标「山海」与各卷专属印记字框，摆脱默认系统字与模板感
(function (global) {
  "use strict";

  // 独立矢量字标「山海」（几何刀刻结构：粗竖细横 + 刻意断笔留白，100% 矢量无字体依赖）
  function renderBrandWordmarkSVG() {
    return (
      '<svg class="brand-svg" viewBox="0 0 116 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="山海经">' +
        // 「山」：三峰错落刀刻竖笔 + 底部极细承托线 + 中峰朱砂点睛
        '<path d="M18 5V28" stroke="currentColor" stroke-width="3.2" stroke-linecap="square"/>' +
        '<path d="M6 14V28H30V13" stroke="currentColor" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"/>' +
        '<path d="M18 5L22 8" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="square"/>' +
        // 「海」：三点水化作三道几何斜刻短笔 + 右部「每」字极简建筑结构
        '<path d="M44 8L48 11M42 17L47 19M43 28L49 23" stroke="currentColor" stroke-width="2.0" stroke-linecap="square"/>' +
        '<path d="M57 6L53 13" stroke="currentColor" stroke-width="2.0" stroke-linecap="square"/>' +
        '<path d="M55 10H75" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>' +
        '<path d="M56 15H72L70 28H54L56 15Z" stroke="currentColor" stroke-width="2.0" stroke-linejoin="miter"/>' +
        '<path d="M51 21.5H76" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>' +
        '<circle cx="63.5" cy="18.2" r="1.4" fill="var(--accent)"/>' +
        '<circle cx="62.5" cy="24.8" r="1.4" fill="currentColor"/>' +
        // 竖排细分隔线 + 极简「經」印文小框
        '<path d="M86 7V29" stroke="var(--rule)" stroke-width="1.2"/>' +
        '<rect x="94" y="8" width="18" height="20" stroke="var(--accent)" stroke-width="1.4"/>' +
        '<text x="103" y="22.5" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700" font-family="var(--font-display)">經</text>' +
      '</svg>'
    );
  }

  // 为每只异兽生成独立风格的「卷次矢量字标框 + 刀刻题头」
  function renderBeastTitleLockup(beast) {
    const sk = beast.skin;
    const style = sk.sealStyle || "stamp";
    let markSvg = "";

    if (style === "cut") {
      // 机甲/先锋：斜切战术编号框
      markSvg =
        '<svg class="seal-svg" viewBox="0 0 68 28" fill="none">' +
          '<polygon points="8,1 67,1 67,20 60,27 1,27 1,8" stroke="var(--accent)" stroke-width="1.5"/>' +
          '<line x1="1" y1="8" x2="8" y2="1" stroke="var(--accent)" stroke-width="1.5"/>' +
          '<rect x="6" y="6" width="4" height="16" fill="var(--accent)"/>' +
          '<text x="40" y="18.5" text-anchor="middle" fill="var(--ink)" font-size="12" font-weight="700" letter-spacing="2" font-family="var(--font-mono)">NO.' + beast.id + '</text>' +
        '</svg>';
    } else if (style === "pixel") {
      // 像素：硬边 8-bit 阶梯双框
      markSvg =
        '<svg class="seal-svg" viewBox="0 0 68 28" fill="none">' +
          '<rect x="2" y="2" width="60" height="20" stroke="var(--accent)" stroke-width="2.5"/>' +
          '<rect x="6" y="6" width="60" height="20" stroke="var(--accent2)" stroke-width="1.5" opacity="0.6"/>' +
          '<text x="32" y="16.5" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700" font-family="var(--font-mono)">VOL.' + beast.id + '</text>' +
        '</svg>';
    } else if (style === "ring") {
      // 星穹/青花：双同心圆月章
      markSvg =
        '<svg class="seal-svg is-square" viewBox="0 0 40 40" fill="none">' +
          '<circle cx="20" cy="20" r="18" stroke="var(--accent)" stroke-width="1.3"/>' +
          '<circle cx="20" cy="20" r="14" stroke="var(--accent)" stroke-width="0.8" stroke-dasharray="3 2"/>' +
          '<text x="20" y="25" text-anchor="middle" fill="var(--accent)" font-size="14" font-weight="700" font-family="var(--font-display)">' + beast.numZh + '</text>' +
        '</svg>';
    } else if (style === "poly") {
      // 折纸：锋利多面体菱章
      markSvg =
        '<svg class="seal-svg is-square" viewBox="0 0 40 40" fill="none">' +
          '<polygon points="20,2 38,20 20,38 2,20" stroke="var(--accent)" stroke-width="1.6"/>' +
          '<polygon points="20,7 33,20 20,33 7,20" fill="var(--accent)" fill-opacity="0.12"/>' +
          '<text x="20" y="24.5" text-anchor="middle" fill="var(--accent)" font-size="12.5" font-weight="700" font-family="var(--font-display)">' + beast.numZh + '</text>' +
        '</svg>';
    } else if (style === "wave") {
      // 文鳐：水波双弧印
      markSvg =
        '<svg class="seal-svg is-square" viewBox="0 0 40 40" fill="none">' +
          '<rect x="3" y="3" width="34" height="34" stroke="var(--accent)" stroke-width="1.3"/>' +
          '<path d="M5 31 Q12 26 20 31 T35 31" stroke="var(--accent)" stroke-width="1.2" fill="none"/>' +
          '<text x="20" y="23.5" text-anchor="middle" fill="var(--ink)" font-size="14" font-weight="700" font-family="var(--font-display)">' + beast.numZh + '</text>' +
        '</svg>';
    } else {
      // 东方印章阴刻/阳刻方印
      markSvg =
        '<svg class="seal-svg is-square" viewBox="0 0 38 38" fill="none">' +
          '<rect x="2" y="2" width="34" height="34" fill="var(--accent)"/>' +
          '<rect x="5" y="5" width="28" height="28" stroke="#FFFFFF" stroke-width="0.9" opacity="0.65"/>' +
          '<text x="19" y="24.5" text-anchor="middle" fill="#FFFFFF" font-size="15" font-weight="700" font-family="var(--font-display)">' + beast.numZh + '</text>' +
        '</svg>';
    }

    // 把异兽名拆分为独立字格，施以定制字距与结构装饰线，呈现独立标题字体设计感
    const chars = beast.name.split("").map((ch) => '<span class="glyph-char">' + ch + '</span>').join("");

    return (
      '<div class="title-lockup style-' + style + '">' +
        '<div class="lockup-head">' +
          markSvg +
          '<div class="lockup-meta">' +
            '<span class="lockup-region">' + beast.region + '</span>' +
            '<span class="lockup-en">' + beast.enSub + '</span>' +
          '</div>' +
        '</div>' +
        '<h2 class="beast-custom-name" aria-label="' + beast.name + '">' + chars + '</h2>' +
        '<div class="title-hairline" aria-hidden="true"><span></span><i></i></div>' +
      '</div>'
    );
  }

  global.ShanhaiTypography = {
    renderBrandWordmarkSVG: renderBrandWordmarkSVG,
    renderBeastTitleLockup: renderBeastTitleLockup
  };
})(window);
