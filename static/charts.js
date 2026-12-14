// 酒水销售管理系统 - 交互式高分 SVG 图表引擎

function fmtMoney(n) {
  return "¥ " + Number(n || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function renderSalesTrendChart(container, series = []) {
  if (!container) return;
  if (!series.length) {
    container.innerHTML = `<div class="chart-empty">暂无趋势数据</div>`;
    return;
  }

  const width = 620;
  const height = 195;
  const padL = 42;
  const padR = 18;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxValRaw = Math.max(18000, ...series.map((d) => Math.max(d.sales || 0, d.profit || 0)));
  const maxY = Math.ceil(maxValRaw / 5000) * 5000;
  const yTicks = [0, maxY * 0.25, maxY * 0.5, maxY * 0.75, maxY];

  const xAt = (i) => (series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW);
  const yAt = (v) => padT + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;

  const salesPts = series.map((d, i) => [xAt(i), yAt(d.sales)]);
  const profitPts = series.map((d, i) => [xAt(i), yAt(d.profit)]);

  const toPath = (pts) => pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

  const gridHtml = yTicks
    .map((tv) => {
      const y = yAt(tv).toFixed(1);
      const label = tv === 0 ? "0" : `${Math.round(tv / 1000)}k`;
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#ECEEF3" stroke-width="1" />
        <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" fill="#6B7280" font-size="11">${label}</text>
      `;
    })
    .join("");

  // X轴刻度抽稀（7天全显，30天显7个，90天显7个）
  const step = series.length <= 8 ? 1 : Math.ceil((series.length - 1) / 6);
  const xLabelsHtml = series
    .map((d, i) => {
      if (i % step !== 0 && i !== series.length - 1) return "";
      const x = xAt(i).toFixed(1);
      return `
        <line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}" stroke="#F3F4F6" stroke-width="1" />
        <text x="${x}" y="${height - 7}" text-anchor="middle" fill="#6B7280" font-size="11">${d.label}</text>
      `;
    })
    .join("");

  const showDots = series.length <= 15;
  const salesDotsHtml = showDots
    ? salesPts
        .map(
          (p, i) =>
            `<circle class="chart-dot" data-idx="${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.6" fill="#D32020" stroke="#FFFFFF" stroke-width="1.4"/>`
        )
        .join("")
    : "";

  const profitDotsHtml = showDots
    ? profitPts
        .map(
          (p, i) =>
            `<circle class="chart-dot" data-idx="${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.6" fill="#2563EB" stroke="#FFFFFF" stroke-width="1.4"/>`
        )
        .join("")
    : "";

  const salesArea = `${toPath(salesPts)} L${salesPts[salesPts.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${salesPts[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  container.innerHTML = `
    <div class="svg-chart-wrap" style="position:relative;">
      <svg viewBox="0 0 ${width} ${height}" class="trend-svg" preserveAspectRatio="none">
        <defs>
          <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#D32020" stop-opacity="0.11"/>
            <stop offset="100%" stop-color="#D32020" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${gridHtml}
        ${xLabelsHtml}
        <path d="${salesArea}" fill="url(#salesGrad)"/>
        <path d="${toPath(salesPts)}" fill="none" stroke="#D32020" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${toPath(profitPts)}" fill="none" stroke="#2563EB" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <line id="trendHoverLine" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#9CA3AF" stroke-dasharray="3 3" stroke-width="1" style="opacity:0;pointer-events:none;"/>
        ${salesDotsHtml}
        ${profitDotsHtml}
        <rect id="trendHitRect" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
      </svg>
      <div id="trendTooltip" class="chart-tooltip" style="display:none;"></div>
    </div>
  `;

  const svg = container.querySelector("svg");
  const hitRect = container.querySelector("#trendHitRect");
  const hoverLine = container.querySelector("#trendHoverLine");
  const tooltip = container.querySelector("#trendTooltip");

  hitRect.addEventListener("mousemove", (ev) => {
    const rect = svg.getBoundingClientRect();
    const relX = ((ev.clientX - rect.left) / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    const idx = Math.round(ratio * (series.length - 1));
    const item = series[idx];
    if (!item) return;

    const cx = xAt(idx);
    hoverLine.setAttribute("x1", cx.toFixed(1));
    hoverLine.setAttribute("x2", cx.toFixed(1));
    hoverLine.style.opacity = "1";

    const margin = item.sales > 0 ? ((item.profit / item.sales) * 100).toFixed(1) : "0.0";
    tooltip.innerHTML = `
      <div class="tt-date">${item.date}</div>
      <div class="tt-row"><span class="dot red"></span>销售额：<b>${fmtMoney(item.sales)}</b></div>
      <div class="tt-row"><span class="dot blue"></span>毛利润：<b>${fmtMoney(item.profit)}</b></div>
      <div class="tt-row muted">毛利率：${margin}%</div>
    `;
    tooltip.style.display = "block";
    const pctLeft = (cx / width) * 100;
    tooltip.style.left = pctLeft > 68 ? `calc(${pctLeft}% - 155px)` : `calc(${pctLeft}% + 12px)`;
    tooltip.style.top = "10px";
  });

  hitRect.addEventListener("mouseleave", () => {
    hoverLine.style.opacity = "0";
    tooltip.style.display = "none";
  });
}

export function renderCategoryBars(container, categories = []) {
  if (!container) return;
  if (!categories.length) {
    container.innerHTML = `<div class="chart-empty">暂无分类统计</div>`;
    return;
  }
  const totalProfit = categories.reduce((acc, c) => acc + Math.max(0, c.profit || 0), 0) || 1;
  const colors = ["#D32020", "#2563EB", "#16A34A", "#F59E0B", "#7C3AED"];

  container.innerHTML = categories
    .map((c, idx) => {
      const pct = Math.round((Math.max(0, c.profit) / totalProfit) * 1000) / 10;
      const color = colors[idx % colors.length];
      return `
        <div class="cat-bar-item">
          <div class="cat-bar-head">
            <span class="cat-name"><i style="background:${color}"></i>${c.category}</span>
            <span class="cat-val">毛利 ${fmtMoney(c.profit)} (${pct}%)</span>
          </div>
          <div class="cat-bar-track">
            <div class="cat-bar-fill" style="width:${Math.max(4, pct)}%;background:${color};"></div>
          </div>
          <div class="cat-bar-sub">营业额 ${fmtMoney(c.revenue)} · 销量 ${c.qty} 件</div>
        </div>
      `;
    })
    .join("");
}
