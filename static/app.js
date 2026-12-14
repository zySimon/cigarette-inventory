// 酒水销售管理系统 - 全模块前端核心控制器
import { BrandLogoSVG, NavIcons, KpiIcons, renderProductThumb, renderMiniSparkline } from "./illustrations.js";
import { renderSalesTrendChart, renderCategoryBars } from "./charts.js";

const NAV_ITEMS = [
  { id: "home", label: "首页", icon: NavIcons.home },
  { id: "products", label: "商品管理", icon: NavIcons.products },
  { id: "purchase", label: "进货管理", icon: NavIcons.purchase },
  { id: "sales", label: "销售管理", icon: NavIcons.sales },
  { id: "inventory", label: "库存管理", icon: NavIcons.inventory },
  { id: "profit", label: "利润统计", icon: NavIcons.profit },
  { id: "settings", label: "系统设置", icon: NavIcons.settings },
];

const state = {
  activeNav: "home",
  store: "总店",
  branches: ["总店", "城东旗舰店", "高新专卖店"],
  operator: { name: "管理员", code: "admin" },
  settings: {},
  dashboard: null,
  allProducts: [],
  trendDays: 7,

  // 首页与收银台共享购物车（首次加载预置与设计稿一致的 2 件商品：中华(软)×1 + 五粮液×1 = ¥765.00）
  cartInitialized: false,
  cart: [],
  posSearch: "",
  posCategory: "全部",
  posDiscountRate: 1.0,

  // 首页快捷进货单（首次加载预置与设计稿一致的 2 项：芙蓉王(硬)×50 + 玉溪(软)×50 = ¥4,250.00）
  purInitialized: false,
  quickPurchase: {
    supplier_name: "",
    inbound_date: "2026-12-04",
    items: [],
  },

  // 子页面局部筛选状态
  prodFilter: { search: "", category: "全部", stock_filter: "" },
  purchaseTab: "create", // create | history | suppliers
  fullPurchaseDraft: { supplier_name: "中国烟草专卖配送中心", inbound_date: "2026-12-04", remark: "", items: [] },
  salesTab: "pos", // pos | orders | held
  inventoryTab: "overview", // overview | warning | stocktake | logs
  stocktakeEdits: {},
  profitDays: 30,
};

// ==================== 工具函数 ====================
function fmtCurrency(val) {
  const n = Number(val || 0);
  return "¥ " + n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtCompactCurrency(val) {
  const n = Number(val || 0);
  return "¥" + n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toast(msg, isError = false) {
  const stack = document.getElementById("toastStack");
  const el = document.createElement("div");
  el.className = `toast-item ${isError ? "error" : ""}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 220);
  }, 2800);
}

async function apiGet(url) {
  const res = await fetch(url);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "请求失败");
  return json.data;
}

async function apiPost(url, body = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "操作失败");
  return json.data;
}

function openModal(title, bodyHtml, maxWidth = 540) {
  const backdrop = document.getElementById("modalBackdrop");
  const dialog = document.getElementById("modalDialog");
  dialog.style.maxWidth = `${maxWidth}px`;
  dialog.innerHTML = `
    <div class="modal-head">
      <h3>${escapeHtml(title)}</h3>
      <button type="button" class="modal-close" id="modalCloseBtn">×</button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
  `;
  backdrop.classList.remove("hidden");
  document.getElementById("modalCloseBtn").onclick = closeModal;
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
}

// ==================== 初始化与顶栏/侧栏渲染 ====================
async function initApp() {
  document.getElementById("brandLogoSlot").innerHTML = BrandLogoSVG;
  document.getElementById("loginLogoSlot").innerHTML = BrandLogoSVG;

  renderSidebar();
  bindShellEvents();

  await refreshCoreData();
  seedInitialWorkbenchesIfNeeded();
  renderCurrentView();
}

function formatChineseHeaderDate(dateStr) {
  // 默认展示营业日期及对应星期
  const d = dateStr ? new Date(dateStr + "T12:00:00") : new Date();
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const wk = weekdays[d.getDay()];
  return `今天是 ${y}年${m}月${day}日 ${wk}`;
}

async function refreshCoreData() {
  const [settings, dash, allProds] = await Promise.all([
    apiGet("/api/settings"),
    apiGet(`/api/dashboard?store=${encodeURIComponent(state.store)}&days=${state.trendDays}`),
    apiGet("/api/products"),
  ]);
  state.settings = settings;
  if (Array.isArray(settings.branches) && settings.branches.length) {
    state.branches = settings.branches;
  }
  state.dashboard = dash;
  state.allProducts = allProds;

  document.getElementById("greetingText").textContent = `你好，${state.operator.name}！`;
  document.getElementById("currentDateText").textContent = formatChineseHeaderDate(dash.business_date);
  document.getElementById("currentStoreLabel").textContent = state.store;
  renderStoreDropdown();
}

function seedInitialWorkbenchesIfNeeded() {
  const byName = {};
  state.allProducts.forEach((p) => {
    byName[p.name] = p;
  });

  if (!state.cartInitialized) {
    const p1 = byName["中华 (软)"];
    const p2 = byName["五粮液"];
    state.cart = [];
    if (p1 && p1.stock >= 1) {
      state.cart.push({ product_id: p1.id, name: p1.name, unit: p1.unit, sale_price: p1.sale_price, qty: 1, max_stock: p1.stock });
    }
    if (p2 && p2.stock >= 1) {
      state.cart.push({ product_id: p2.id, name: p2.name, unit: p2.unit, sale_price: p2.sale_price, qty: 1, max_stock: p2.stock });
    }
    state.cartInitialized = true;
  } else {
    // 同步最新库存上限
    state.cart = state.cart
      .map((c) => {
        const fresh = state.allProducts.find((p) => p.id === c.product_id);
        return fresh ? { ...c, sale_price: fresh.sale_price, max_stock: fresh.stock } : null;
      })
      .filter(Boolean);
  }

  if (!state.purInitialized) {
    const f1 = byName["芙蓉王 (硬)"];
    const f2 = byName["玉溪 (软)"];
    state.quickPurchase.inbound_date = state.dashboard?.business_date || "2026-12-04";
    state.quickPurchase.items = [];
    if (f1) {
      state.quickPurchase.items.push({ product_id: f1.id, name: f1.name, unit: f1.unit, cost_price: f1.cost_price, qty: 50 });
    }
    if (f2) {
      state.quickPurchase.items.push({ product_id: f2.id, name: f2.name, unit: f2.unit, cost_price: f2.cost_price, qty: 50 });
    }
    state.purInitialized = true;
  }

  if (!state.fullPurchaseDraft.items.length) {
    const w1 = state.allProducts.find((p) => p.stock <= p.min_stock);
    if (w1) {
      state.fullPurchaseDraft.items = [
        { product_id: w1.id, name: w1.name, unit: w1.unit, cost_price: w1.cost_price, qty: Math.max(10, w1.min_stock * 2) },
      ];
    }
  }
}

function renderSidebar() {
  const nav = document.getElementById("sidebarNav");
  nav.innerHTML = NAV_ITEMS.map(
    (item) => `
      <button type="button" class="nav-item ${state.activeNav === item.id ? "active" : ""}" data-nav="${item.id}">
        <span class="nav-icon">${item.icon}</span>
        <span>${item.label}</span>
      </button>
    `
  ).join("");

  nav.querySelectorAll(".nav-item").forEach((btn) => {
    btn.onclick = async () => {
      state.activeNav = btn.dataset.nav;
      renderSidebar();
      await refreshCoreData();
      renderCurrentView();
    };
  });
}

function renderStoreDropdown() {
  const dd = document.getElementById("storeDropdown");
  dd.innerHTML = state.branches
    .map((b) => `<div class="store-opt ${b === state.store ? "active" : ""}" data-store="${escapeHtml(b)}">${escapeHtml(b)}</div>`)
    .join("");
  dd.querySelectorAll(".store-opt").forEach((el) => {
    el.onclick = async () => {
      state.store = el.dataset.store;
      dd.classList.add("hidden");
      await refreshCoreData();
      renderCurrentView();
      toast(`已切换至「${state.store}」营业视图`);
    };
  });
}

function bindShellEvents() {
  document.getElementById("brandHomeBtn").onclick = async () => {
    state.activeNav = "home";
    renderSidebar();
    await refreshCoreData();
    renderCurrentView();
  };

  const storeBtn = document.getElementById("storeSwitchBtn");
  const storeDd = document.getElementById("storeDropdown");
  storeBtn.onclick = (e) => {
    e.stopPropagation();
    storeDd.classList.toggle("hidden");
  };

  const opBtn = document.getElementById("operatorSwitchBtn");
  const opDd = document.getElementById("operatorDropdown");
  opBtn.onclick = (e) => {
    e.stopPropagation();
    opDd.classList.toggle("hidden");
  };

  opDd.querySelectorAll(".op-option").forEach((opt) => {
    opt.onclick = () => {
      opDd.querySelectorAll(".op-option").forEach((o) => o.classList.remove("active"));
      opt.classList.add("active");
      state.operator = { name: opt.dataset.name, code: opt.dataset.code };
      document.getElementById("currentOperatorName").textContent = state.operator.name;
      document.getElementById("currentOperatorCode").textContent = state.operator.code;
      document.getElementById("greetingText").textContent = `你好，${state.operator.name}！`;
      opDd.classList.add("hidden");
      toast(`当前操作员已切换为：${state.operator.name}`);
    };
  });

  document.addEventListener("click", () => {
    storeDd.classList.add("hidden");
    opDd.classList.add("hidden");
    document.querySelectorAll(".row-pop-menu").forEach((m) => m.classList.add("hidden"));
  });

  document.getElementById("modalBackdrop").onclick = (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  };

  document.getElementById("logoutBtn").onclick = () => {
    document.getElementById("lockScreen").classList.remove("hidden");
  };

  document.getElementById("loginForm").onsubmit = (e) => {
    e.preventDefault();
    const [name, code] = document.getElementById("loginOperatorSelect").value.split("|");
    state.operator = { name, code };
    document.getElementById("currentOperatorName").textContent = name;
    document.getElementById("currentOperatorCode").textContent = code;
    document.getElementById("greetingText").textContent = `你好，${name}！`;
    document.getElementById("lockScreen").classList.add("hidden");
    toast(`欢迎回来，${name}！`);
  };

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

// ==================== 视图路由分发 ====================
function renderCurrentView() {
  const container = document.getElementById("viewContainer");
  switch (state.activeNav) {
    case "home":
      renderHomeDashboard(container);
      break;
    case "products":
      renderProductsModule(container);
      break;
    case "purchase":
      renderPurchaseModule(container);
      break;
    case "sales":
      renderSalesModule(container);
      break;
    case "inventory":
      renderInventoryModule(container);
      break;
    case "profit":
      renderProfitModule(container);
      break;
    case "settings":
      renderSettingsModule(container);
      break;
    default:
      renderHomeDashboard(container);
  }
}

// ==================== 1. 首页 (1:1 还原设计稿全功能工作台) ====================
function renderHomeDashboard(container) {
  const d = state.dashboard;
  if (!d) return;
  const k = d.kpis;
  const salesSign = k.sales_growth >= 0 ? "+" : "";
  const purSign = k.purchase_growth >= 0 ? "+" : "";

  const quickPosList = getFilteredPosProducts(24);
  const cartQty = state.cart.reduce((s, i) => s + i.qty, 0);
  const cartSum = state.cart.reduce((s, i) => s + i.qty * i.sale_price, 0);
  const purSum = state.quickPurchase.items.reduce((s, i) => s + i.qty * i.cost_price, 0);

  container.innerHTML = `
    <div class="dashboard-grid">
      <!-- 第一行：4 张核心指标卡 -->
      <section class="kpi-row">
        <div class="kpi-card kpi-sales">
          <div class="kpi-icon-box">${KpiIcons.cart}</div>
          <div class="kpi-info">
            <div class="kpi-label">今日销售额</div>
            <div class="kpi-value">${fmtCurrency(k.today_sales)}</div>
            <div class="kpi-sub">
              较昨日 <span class="kpi-up-badge">${salesSign}${k.sales_growth.toFixed(1)}% <span class="kpi-up-arrow">↗</span></span>
            </div>
          </div>
          <div class="kpi-spark-slot">
            ${renderMiniSparkline("#E05252", "rgba(224,82,82,0.14)", "M2 29 L18 23 L33 27 L50 13 L66 21 L80 12 L94 7")}
          </div>
        </div>

        <div class="kpi-card kpi-purchase">
          <div class="kpi-icon-box">${KpiIcons.box}</div>
          <div class="kpi-info">
            <div class="kpi-label">今日进货额</div>
            <div class="kpi-value">${fmtCurrency(k.today_purchase)}</div>
            <div class="kpi-sub">较昨日 ${purSign}${k.purchase_growth.toFixed(1)}%</div>
          </div>
          <div class="kpi-spark-slot">
            ${renderMiniSparkline("#3B82F6", "rgba(59,130,246,0.13)", "M2 30 L20 26 L36 18 L54 20 L72 18 L94 18")}
          </div>
        </div>

        <div class="kpi-card kpi-profit">
          <div class="kpi-icon-box">${KpiIcons.coins}</div>
          <div class="kpi-info">
            <div class="kpi-label">今日利润</div>
            <div class="kpi-value">${fmtCurrency(k.today_profit)}</div>
            <div class="kpi-sub">利润率 ${k.profit_margin.toFixed(1)}%</div>
          </div>
          <div class="kpi-spark-slot">
            ${renderMiniSparkline("#2E9E6B", "rgba(46,158,107,0.14)", "M2 30 L22 25 L40 26 L58 17 L76 12 L94 15")}
          </div>
        </div>

        <div class="kpi-card kpi-stock">
          <div class="kpi-icon-box">${KpiIcons.warehouse}</div>
          <div class="kpi-info">
            <div class="kpi-label">当前库存</div>
            <div class="kpi-value">${k.total_skus} 种</div>
            <div class="kpi-sub">
              <span class="kpi-warn-link" id="kpiJumpWarnBtn">库存预警 ${k.warn_skus} 种 <i class="kpi-warn-dot">!</i></span>
            </div>
          </div>
          <div class="kpi-spark-slot">
            ${renderMiniSparkline("#7C5CFC", "rgba(124,92,252,0.14)", "M2 30 L20 22 L38 25 L56 14 L74 20 L94 8")}
          </div>
        </div>
      </section>

      <!-- 第二、三行：中部非对称双栏 -->
      <section class="middle-split">
        <!-- 左栏：销售趋势 + 商品库存 -->
        <div class="mid-left-col">
          <div class="panel-card">
            <div class="panel-head">
              <div class="panel-title">
                <svg viewBox="0 0 20 20" width="17" height="17" fill="#D32020">
                  <rect x="2" y="10" width="3.5" height="8" rx="1"/>
                  <rect x="8.2" y="6" width="3.5" height="12" rx="1"/>
                  <rect x="14.4" y="3" width="3.5" height="15" rx="1"/>
                </svg>
                <span>销售趋势</span>
              </div>
              <div class="trend-controls">
                <div class="period-tabs">
                  <button type="button" class="period-tab ${state.trendDays === 7 ? "active" : ""}" data-days="7">7天</button>
                  <button type="button" class="period-tab ${state.trendDays === 30 ? "active" : ""}" data-days="30">30天</button>
                  <button type="button" class="period-tab ${state.trendDays === 90 ? "active" : ""}" data-days="90">90天</button>
                </div>
                <div class="chart-legend">
                  <span class="legend-item"><i class="dot red"></i>销售额</span>
                  <span class="legend-item"><i class="dot blue"></i>利润</span>
                </div>
              </div>
            </div>
            <div id="homeTrendChart"></div>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <div class="panel-title">
                <svg viewBox="0 0 20 20" width="17" height="17" fill="#374151">
                  <path d="M10 1.5L2.5 5.5v9L10 18.5l7.5-4v-9L10 1.5zm0 2.1l5 2.6-5 2.6-5-2.6 5-2.6z"/>
                </svg>
                <span>商品库存</span>
              </div>
              <button type="button" class="more-link" id="homeAllProductsLink">全部 ${k.total_skus} 种 &gt;</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>商品名称</th>
                  <th>类型</th>
                  <th>规格</th>
                  <th>进货价</th>
                  <th>销售价</th>
                  <th>当前库存</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${d.featured_products
                  .map((p) => {
                    const stClass = p.stock <= 3 ? "critical" : p.stock <= 5 ? "warning" : "normal";
                    return `
                      <tr>
                        <td>
                          <div class="prod-cell">
                            ${renderProductThumb(p, "sm")}
                            <span>${escapeHtml(p.name)}</span>
                          </div>
                        </td>
                        <td>${escapeHtml(p.category)}</td>
                        <td>${escapeHtml(p.spec)}</td>
                        <td>${fmtCurrency(p.cost_price)}</td>
                        <td>${fmtCurrency(p.sale_price)}</td>
                        <td><span class="stock-num ${stClass}">${p.stock} ${escapeHtml(p.unit)}</span></td>
                        <td>
                          <button type="button" class="table-act-link" data-edit-prod="${p.id}">编辑</button>
                          <span class="act-sep">|</span>
                          <div class="row-menu-wrap">
                            <button type="button" class="table-act-link" data-pop-btn="${p.id}">更多 ⌄</button>
                            <div class="row-pop-menu hidden" id="rowPop_${p.id}">
                              <button type="button" class="row-pop-item" data-quick-sell="${p.id}">加入销售开单</button>
                              <button type="button" class="row-pop-item" data-quick-restock="${p.id}">加入进货清单</button>
                              <button type="button" class="row-pop-item" data-goto-stocktake="${p.id}">库存盘点调整</button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右栏：4 快捷入口 + 库存预警 + 最近交易 -->
        <div class="mid-right-col">
          <div class="quick-actions-grid">
            <button type="button" class="qa-tile qa-red" id="qaQuickSale">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3 4h2.5l2.7 11.2a2 2 0 001.95 1.55h8.7a2 2 0 001.92-1.45L22.5 8H7.1"/><circle cx="10" cy="20" r="1.8"/><circle cx="18" cy="20" r="1.8"/></svg>
              <span>快速销售 (开单)</span>
            </button>
            <button type="button" class="qa-tile qa-blue" id="qaPurchaseIn">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3 5a2 2 0 012-2h9a2 2 0 012 2v2h2.6l2.8 3.8V16a2 2 0 01-2 2h-1a3 3 0 01-6 0H9.6a3 3 0 01-6 0H3V5z"/></svg>
              <span>进货入库</span>
            </button>
            <button type="button" class="qa-tile qa-green" id="qaViewReport">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><rect x="4" y="12" width="3.5" height="8" rx="1"/><rect x="10.2" y="6" width="3.5" height="14" rx="1"/><rect x="16.5" y="10" width="3.5" height="10" rx="1"/></svg>
              <span>查看报表</span>
            </button>
            <button type="button" class="qa-tile qa-orange" id="qaManageProd">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M19.4 13a7.7 7.7 0 000-2l2-1.5-1.9-3.3-2.35.95a7.3 7.3 0 00-1.73-1L15 3.6h-4l-.4 2.55a7.3 7.3 0 00-1.73 1L6.5 6.2 4.6 9.5l2 1.5a7.7 7.7 0 000 2l-2 1.5 1.9 3.3 2.35-.95c.53.41 1.11.75 1.73 1l.4 2.55h4l.4-2.55c.62-.25 1.2-.59 1.73-1l2.35.95 1.9-3.3-2-1.5zM13 15a3 3 0 110-6 3 3 0 010 6z"/></svg>
              <span>商品管理</span>
            </button>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <div class="panel-title">
                <svg viewBox="0 0 20 20" width="17" height="17" fill="#DC2626">
                  <path d="M10 2L1.5 17h17L10 2zm0 4.8c.55 0 1 .45 1 1v4.2a1 1 0 11-2 0V7.8c0-.55.45-1 1-1zm0 9.2a1.2 1.2 0 110-2.4 1.2 1.2 0 010 2.4z"/>
                </svg>
                <span>库存预警</span>
              </div>
              <button type="button" class="more-link" id="moreWarningsBtn">更多 &gt;</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>商品名称</th>
                  <th>当前库存</th>
                  <th>预警值</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                ${d.warnings
                  .slice(0, 4)
                  .map(
                    (w) => `
                  <tr style="cursor:pointer;" title="点击一键加入底部进货单" data-warn-restock="${w.id}">
                    <td style="font-weight:600;">${escapeHtml(w.name)}</td>
                    <td>${w.stock} ${escapeHtml(w.unit)}</td>
                    <td>${w.min_stock} ${escapeHtml(w.unit)}</td>
                    <td>
                      <span class="badge-pill ${w.alert_level === "critical" ? "badge-critical" : "badge-warning"}">${w.alert_text}</span>
                    </td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <div class="panel-title">
                <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="#DC2626" stroke-width="2">
                  <circle cx="10" cy="10" r="7.5"/>
                  <path d="M10 5.8V10l3 2" stroke-linecap="round"/>
                </svg>
                <span>最近交易</span>
              </div>
              <button type="button" class="more-link" id="moreTxBtn">更多 &gt;</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>类型</th>
                  <th>商品</th>
                  <th style="text-align:right;">金额</th>
                </tr>
              </thead>
              <tbody>
                ${d.recent_transactions
                  .map(
                    (tx) => `
                  <tr>
                    <td style="color:#4B5563;">${escapeHtml(tx.short_time)}</td>
                    <td>
                      <span class="badge-pill ${tx.tx_kind === "sale" ? "badge-tx-sale" : "badge-tx-purchase"}">${tx.tx_type}</span>
                    </td>
                    <td>${escapeHtml(tx.summary || "-")}</td>
                    <td style="text-align:right;font-weight:600;">${fmtCurrency(tx.amount)}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 第四行：底部「销售开单」+「进货管理」双联实时操作台 -->
      <section class="bottom-workbench">
        <!-- 左下：销售开单 -->
        <div class="panel-card" id="homePosAnchor">
          <div class="panel-head">
            <div class="panel-title">
              <svg viewBox="0 0 20 20" width="17" height="17" fill="#D32020">
                <path d="M2.5 3h2.2l2.3 9.5a1.5 1.5 0 001.46 1.15h7.3a1.5 1.5 0 001.44-1.08L18.8 6H5.8"/>
                <circle cx="8.2" cy="16.5" r="1.5"/><circle cx="15" cy="16.5" r="1.5"/>
              </svg>
              <span>销售开单</span>
            </div>
            <div>
              ${
                d.held_count > 0
                  ? `<button type="button" class="more-link" id="recallHeldBtn" style="color:#D32020;font-weight:600;">取单 (${d.held_count}) &gt;</button>`
                  : `<button type="button" class="more-link" id="gotoFullPosLink">全屏收银台 &gt;</button>`
              }
            </div>
          </div>

          <div class="pos-widget-body">
            <!-- 左侧选品网格 -->
            <div>
              <div class="pos-search-box">
                <span class="pos-search-icon">
                  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17.5 17.5" stroke-linecap="round"/></svg>
                </span>
                <input type="text" id="homePosSearchInput" value="${escapeHtml(state.posSearch)}" placeholder="搜索商品名称 / 条形码 (回车直扫)" />
              </div>
              <div class="pos-product-grid" id="homePosGrid">
                ${quickPosList
                  .map(
                    (p) => `
                  <div class="pos-prod-tile" data-pos-add="${p.id}" title="${escapeHtml(p.name)} | 库存: ${p.stock}${p.unit}">
                    ${renderProductThumb(p, "md")}
                    <div class="pos-prod-name">${escapeHtml(p.name)}</div>
                    <div class="pos-prod-price">${fmtCurrency(p.sale_price)}</div>
                  </div>
                `
                  )
                  .join("")}
              </div>
            </div>

            <!-- 右侧开单明细 -->
            <div class="pos-cart-panel">
              <div class="pos-cart-table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>商品</th>
                      <th>单价</th>
                      <th style="text-align:center;">数量</th>
                      <th style="text-align:right;">小计</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      state.cart.length === 0
                        ? `<tr><td colspan="5" style="text-align:center;color:#9CA3AF;padding:28px 0;">点击左侧商品或扫码加入购物清单</td></tr>`
                        : state.cart
                            .map(
                              (item, idx) => `
                        <tr>
                          <td style="font-weight:600;">${escapeHtml(item.name)}</td>
                          <td>${fmtCurrency(item.sale_price)}</td>
                          <td style="text-align:center;">
                            <div class="qty-stepper">
                              <button type="button" class="qty-btn" data-cart-dec="${idx}">-</button>
                              <span class="qty-val">${item.qty}</span>
                              <button type="button" class="qty-btn" data-cart-inc="${idx}">+</button>
                            </div>
                          </td>
                          <td style="text-align:right;font-weight:600;">${fmtCurrency(item.sale_price * item.qty)}</td>
                          <td style="text-align:right;">
                            <button type="button" class="cart-remove-btn" data-cart-del="${idx}">×</button>
                          </td>
                        </tr>
                      `
                            )
                            .join("")
                    }
                  </tbody>
                </table>
              </div>

              <div class="pos-cart-footer">
                <div class="pos-total-bar">
                  <span class="pos-total-count">合计：${cartQty} 件</span>
                  <span class="pos-total-price">${fmtCurrency(cartSum)}</span>
                </div>
                <div class="pos-btn-group">
                  <button type="button" class="btn-outline-red" id="homeCartClearBtn">清空</button>
                  <button type="button" class="btn-outline-red" id="homeCartHoldBtn">挂单</button>
                  <button type="button" class="btn-crimson" id="homeCartCheckoutBtn">结算付款</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右下：进货管理 -->
        <div class="panel-card" id="homePurchaseAnchor">
          <div class="panel-head">
            <div class="panel-title">
              <svg viewBox="0 0 20 20" width="17" height="17" fill="#D32020">
                <path d="M2 4.5A1.5 1.5 0 013.5 3h8A1.5 1.5 0 0113 4.5V6h2.2l2.3 3.2V14a1.5 1.5 0 01-1.5 1.5h-.8a2.3 2.3 0 01-4.5 0H7.8a2.3 2.3 0 01-4.5 0H2V4.5z"/>
              </svg>
              <span>进货管理</span>
            </div>
            <button type="button" class="more-link" id="addQuickPurItemBtn" style="color:#2563EB;font-weight:600;">+ 添加商品</button>
          </div>

          <div class="pur-form-row">
            <label class="inline-field">
              <span>供应商：</span>
              <select id="quickPurSupplier">
                <option value="">请输入供应商名称</option>
                ${d.suppliers
                  .map(
                    (s) =>
                      `<option value="${escapeHtml(s.name)}" ${state.quickPurchase.supplier_name === s.name ? "selected" : ""}>${escapeHtml(s.name)}</option>`
                  )
                  .join("")}
              </select>
            </label>
            <label class="inline-field">
              <span>入库日期：</span>
              <input type="date" id="quickPurDate" value="${escapeHtml(state.quickPurchase.inbound_date)}" />
            </label>
          </div>

          <div style="max-height:146px;overflow-y:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>商品</th>
                  <th>进货价</th>
                  <th>数量</th>
                  <th style="text-align:right;">金额</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${
                  state.quickPurchase.items.length === 0
                    ? `<tr><td colspan="5" style="text-align:center;color:#9CA3AF;padding:24px 0;">点击右上角「+ 添加商品」或预警商品补货</td></tr>`
                    : state.quickPurchase.items
                        .map(
                          (it, idx) => `
                    <tr>
                      <td style="font-weight:600;">${escapeHtml(it.name)}</td>
                      <td>${fmtCurrency(it.cost_price)}</td>
                      <td>
                        <input type="number" min="1" class="pur-mini-input" data-pur-qty="${idx}" value="${it.qty}" />
                        <span style="font-size:11.5px;color:#6B7280;">${escapeHtml(it.unit)}</span>
                      </td>
                      <td style="text-align:right;font-weight:600;">${fmtCurrency(it.cost_price * it.qty)}</td>
                      <td style="text-align:right;">
                        <button type="button" class="cart-remove-btn" data-pur-del="${idx}">×</button>
                      </td>
                    </tr>
                  `
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>

          <div class="pur-widget-footer">
            <div class="pur-total-text">合计：<b>${fmtCurrency(purSum)}</b></div>
            <button type="button" class="btn-crimson" id="submitQuickPurchaseBtn">提交入库</button>
          </div>
        </div>
      </section>
    </div>
  `;

  // 渲染折线图
  renderSalesTrendChart(document.getElementById("homeTrendChart"), d.trend_series);

  // 绑定首页所有交互事件
  bindHomeEvents(container);
}

function getFilteredPosProducts(limit = 24) {
  const kw = state.posSearch.trim().toLowerCase();
  let list = state.allProducts;
  if (state.posCategory && state.posCategory !== "全部") {
    list = list.filter((p) => p.category === state.posCategory);
  }
  if (kw) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(kw) ||
        p.barcode.toLowerCase().includes(kw) ||
        p.code.toLowerCase().includes(kw)
    );
  }
  return list.slice(0, limit);
}

function addProductToCart(productId, qty = 1) {
  const prod = state.allProducts.find((p) => p.id === Number(productId));
  if (!prod) return;
  if (prod.stock <= 0) {
    toast(`「${prod.name}」库存为 0，请先入库补货`, true);
    return;
  }
  const existing = state.cart.find((c) => c.product_id === prod.id);
  if (existing) {
    if (existing.qty + qty > prod.stock) {
      toast(`「${prod.name}」当前最多可售 ${prod.stock} ${prod.unit}`, true);
      return;
    }
    existing.qty += qty;
  } else {
    state.cart.push({
      product_id: prod.id,
      name: prod.name,
      unit: prod.unit,
      sale_price: prod.sale_price,
      qty: Math.min(qty, prod.stock),
      max_stock: prod.stock,
    });
  }
}

function bindHomeEvents(container) {
  // 切换趋势周期 7 / 30 / 90天
  container.querySelectorAll(".period-tab").forEach((btn) => {
    btn.onclick = async () => {
      state.trendDays = Number(btn.dataset.days);
      state.dashboard = await apiGet(`/api/dashboard?store=${encodeURIComponent(state.store)}&days=${state.trendDays}`);
      renderHomeDashboard(container);
    };
  });

  // 顶部预警跳转
  document.getElementById("kpiJumpWarnBtn").onclick = () => {
    state.activeNav = "inventory";
    state.inventoryTab = "warning";
    renderSidebar();
    renderCurrentView();
  };

  document.getElementById("homeAllProductsLink").onclick = () => {
    state.activeNav = "products";
    renderSidebar();
    renderCurrentView();
  };

  // 4 个快捷功能瓷砖
  document.getElementById("qaQuickSale").onclick = () => {
    const el = document.getElementById("homePosSearchInput");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => el?.focus(), 250);
  };
  document.getElementById("qaPurchaseIn").onclick = () => {
    state.activeNav = "purchase";
    state.purchaseTab = "create";
    renderSidebar();
    renderCurrentView();
  };
  document.getElementById("qaViewReport").onclick = () => {
    state.activeNav = "profit";
    renderSidebar();
    renderCurrentView();
  };
  document.getElementById("qaManageProd").onclick = () => {
    state.activeNav = "products";
    renderSidebar();
    renderCurrentView();
  };

  document.getElementById("moreWarningsBtn").onclick = () => {
    state.activeNav = "inventory";
    state.inventoryTab = "warning";
    renderSidebar();
    renderCurrentView();
  };

  document.getElementById("moreTxBtn").onclick = () => {
    state.activeNav = "sales";
    state.salesTab = "orders";
    renderSidebar();
    renderCurrentView();
  };

  const gotoFullPos = document.getElementById("gotoFullPosLink");
  if (gotoFullPos) {
    gotoFullPos.onclick = () => {
      state.activeNav = "sales";
      state.salesTab = "pos";
      renderSidebar();
      renderCurrentView();
    };
  }

  const recallBtn = document.getElementById("recallHeldBtn");
  if (recallBtn) {
    recallBtn.onclick = openHeldOrdersModal;
  }

  // 商品库存表操作：编辑 & 更多菜单
  container.querySelectorAll("[data-edit-prod]").forEach((btn) => {
    btn.onclick = () => {
      const p = state.allProducts.find((x) => x.id === Number(btn.dataset.editProd));
      if (p) openProductModal(p);
    };
  });

  container.querySelectorAll("[data-pop-btn]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const id = btn.dataset.popBtn;
      document.querySelectorAll(".row-pop-menu").forEach((m) => {
        if (m.id !== `rowPop_${id}`) m.classList.add("hidden");
      });
      document.getElementById(`rowPop_${id}`)?.classList.toggle("hidden");
    };
  });

  container.querySelectorAll("[data-quick-sell]").forEach((btn) => {
    btn.onclick = () => {
      addProductToCart(Number(btn.dataset.quickSell), 1);
      renderHomeDashboard(container);
      toast("已加入底部销售开单清单");
    };
  });

  container.querySelectorAll("[data-quick-restock], [data-warn-restock]").forEach((el) => {
    el.onclick = () => {
      const pid = Number(el.dataset.quickRestock || el.dataset.warnRestock);
      const prod = state.allProducts.find((p) => p.id === pid);
      if (!prod) return;
      const ex = state.quickPurchase.items.find((i) => i.product_id === pid);
      if (ex) {
        ex.qty += 10;
      } else {
        state.quickPurchase.items.push({
          product_id: prod.id,
          name: prod.name,
          unit: prod.unit,
          cost_price: prod.cost_price,
          qty: Math.max(10, prod.min_stock * 2),
        });
      }
      renderHomeDashboard(container);
      toast(`已将「${prod.name}」加入右下角进货单`);
    };
  });

  container.querySelectorAll("[data-goto-stocktake]").forEach((btn) => {
    btn.onclick = () => {
      state.activeNav = "inventory";
      state.inventoryTab = "stocktake";
      renderSidebar();
      renderCurrentView();
    };
  });

  // 底部 POS 搜索与扫码回车
  const posInput = document.getElementById("homePosSearchInput");
  posInput.oninput = () => {
    state.posSearch = posInput.value;
    const grid = document.getElementById("homePosGrid");
    const matches = getFilteredPosProducts(24);
    grid.innerHTML = matches
      .map(
        (p) => `
        <div class="pos-prod-tile" data-pos-add="${p.id}" title="${escapeHtml(p.name)} | 库存: ${p.stock}${p.unit}">
          ${renderProductThumb(p, "md")}
          <div class="pos-prod-name">${escapeHtml(p.name)}</div>
          <div class="pos-prod-price">${fmtCurrency(p.sale_price)}</div>
        </div>
      `
      )
      .join("");
    bindPosTileClicks(grid, container);
  };

  posInput.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const matches = getFilteredPosProducts(5);
      if (matches.length >= 1) {
        addProductToCart(matches[0].id, 1);
        state.posSearch = "";
        renderHomeDashboard(container);
        document.getElementById("homePosSearchInput")?.focus();
      }
    }
  };

  bindPosTileClicks(document.getElementById("homePosGrid"), container);
  bindCartControls(container, () => renderHomeDashboard(container));

  // 右下角进货管理操作
  document.getElementById("quickPurSupplier").onchange = (e) => {
    state.quickPurchase.supplier_name = e.target.value;
  };
  document.getElementById("quickPurDate").onchange = (e) => {
    state.quickPurchase.inbound_date = e.target.value;
  };

  container.querySelectorAll("[data-pur-qty]").forEach((inp) => {
    inp.onchange = () => {
      const idx = Number(inp.dataset.purQty);
      state.quickPurchase.items[idx].qty = Math.max(1, parseInt(inp.value || "1", 10));
      renderHomeDashboard(container);
    };
  });

  container.querySelectorAll("[data-pur-del]").forEach((btn) => {
    btn.onclick = () => {
      state.quickPurchase.items.splice(Number(btn.dataset.purDel), 1);
      renderHomeDashboard(container);
    };
  });

  document.getElementById("addQuickPurItemBtn").onclick = () => openQuickPurchasePickerModal(() => renderHomeDashboard(container));

  document.getElementById("submitQuickPurchaseBtn").onclick = async () => {
    if (!state.quickPurchase.items.length) {
      toast("请先添加需要入库的商品", true);
      return;
    }
    try {
      const po = await apiPost("/api/purchases/create", {
        store_name: state.store,
        operator: state.operator.name,
        supplier_name: state.quickPurchase.supplier_name || "中国烟草专卖配送中心",
        inbound_date: state.quickPurchase.inbound_date,
        items: state.quickPurchase.items,
        remark: "首页快捷进货入库",
      });
      state.quickPurchase.items = [];
      await refreshCoreData();
      renderHomeDashboard(container);
      toast(`入库成功！单号 ${po.order_no}，入库金额 ${fmtCurrency(po.total_amount)}`);
    } catch (err) {
      toast(err.message, true);
    }
  };
}

function bindPosTileClicks(gridEl, rootContainer) {
  gridEl.querySelectorAll("[data-pos-add]").forEach((tile) => {
    tile.onclick = () => {
      addProductToCart(Number(tile.dataset.posAdd), 1);
      renderCurrentView();
    };
  });
}

function bindCartControls(container, rerenderFn) {
  container.querySelectorAll("[data-cart-dec]").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.cartDec);
      if (state.cart[idx].qty > 1) {
        state.cart[idx].qty -= 1;
      } else {
        state.cart.splice(idx, 1);
      }
      rerenderFn();
    };
  });

  container.querySelectorAll("[data-cart-inc]").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.cartInc);
      const item = state.cart[idx];
      const fresh = state.allProducts.find((p) => p.id === item.product_id);
      const maxS = fresh ? fresh.stock : item.max_stock;
      if (item.qty + 1 > maxS) {
        toast(`库存上限为 ${maxS} ${item.unit}`, true);
        return;
      }
      item.qty += 1;
      rerenderFn();
    };
  });

  container.querySelectorAll("[data-cart-del]").forEach((btn) => {
    btn.onclick = () => {
      state.cart.splice(Number(btn.dataset.cartDel), 1);
      rerenderFn();
    };
  });

  const clearBtn = document.getElementById("homeCartClearBtn");
  if (clearBtn) {
    clearBtn.onclick = () => {
      state.cart = [];
      rerenderFn();
    };
  }

  const holdBtn = document.getElementById("homeCartHoldBtn");
  if (holdBtn) {
    holdBtn.onclick = async () => {
      if (!state.cart.length) {
        openHeldOrdersModal();
        return;
      }
      try {
        const held = await apiPost("/api/held-orders/hold", {
          customer_note: "前台挂单客户",
          items: state.cart,
        });
        state.cart = [];
        await refreshCoreData();
        rerenderFn();
        toast(`挂单成功 (${held.hold_no})，可随时点击「取单」恢复`);
      } catch (err) {
        toast(err.message, true);
      }
    };
  }

  const checkoutBtn = document.getElementById("homeCartCheckoutBtn");
  if (checkoutBtn) {
    checkoutBtn.onclick = () => openCheckoutModal(rerenderFn);
  }
}

// ==================== 收银结算弹窗 & 小票打印 ====================
function openCheckoutModal(onSuccess) {
  if (!state.cart.length) {
    toast("购物清单为空，请先选择商品", true);
    return;
  }
  const subtotal = state.cart.reduce((s, i) => s + i.qty * i.sale_price, 0);
  const defaultDiscount = Math.max(0, +(subtotal * (1 - state.posDiscountRate)).toFixed(2));
  const payable = Math.max(0, +(subtotal - defaultDiscount).toFixed(2));

  openModal(
    "收银结算付款",
    `
      <div style="background:#FFF5F5;border:1px solid #FECACA;border-radius:10px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <div style="font-size:12px;color:#6B7280;">应收金额（共 ${state.cart.reduce((s, i) => s + i.qty, 0)} 件）</div>
          <div id="checkoutPayableText" style="font-size:26px;font-weight:800;color:#C81E1E;">${fmtCurrency(payable)}</div>
        </div>
        <div style="text-align:right;font-size:12px;color:#4B5563;">
          原价合计：${fmtCurrency(subtotal)}
        </div>
      </div>

      <div style="font-size:12.5px;font-weight:600;color:#374151;">选择收款方式</div>
      <div class="pay-methods-grid" id="payMethodsGrid">
        <div class="pay-method-card active" data-pay="微信支付">微信支付</div>
        <div class="pay-method-card" data-pay="支付宝">支付宝</div>
        <div class="pay-method-card" data-pay="现金支付">现金支付</div>
        <div class="pay-method-card" data-pay="刷卡支付">刷卡支付</div>
      </div>

      <div class="form-grid">
        <div class="form-field">
          <label>客户称呼 / 会员备注</label>
          <input type="text" id="coCustomerInput" value="散客" />
        </div>
        <div class="form-field">
          <label>整单优惠减免 (元)</label>
          <input type="number" step="0.01" min="0" id="coDiscountInput" value="${defaultDiscount}" />
        </div>
        <div class="form-field" id="cashReceivedWrap" style="display:none;">
          <label>实收现金 (元)</label>
          <input type="number" step="0.01" id="coCashInput" value="${payable}" />
        </div>
        <div class="form-field" id="cashChangeWrap" style="display:none;">
          <label>应找零 (元)</label>
          <input type="text" id="coChangeOutput" value="¥ 0.00" readonly style="font-weight:700;color:#16A34A;background:#F0FDF4;" />
        </div>
        <div class="form-field full">
          <label>订单备注</label>
          <input type="text" id="coRemarkInput" placeholder="如：喜宴用酒、开发票、整条未拆封..." />
        </div>
      </div>

      <div class="modal-foot">
        <button type="button" class="btn-secondary" id="coCancelBtn">取消</button>
        <button type="button" class="btn-crimson" id="coConfirmBtn">确认收款并出单</button>
      </div>
    `,
    500
  );

  let selectedMethod = "微信支付";
  const discInput = document.getElementById("coDiscountInput");
  const cashInput = document.getElementById("coCashInput");
  const changeOut = document.getElementById("coChangeOutput");
  const payableEl = document.getElementById("checkoutPayableText");

  const recalc = () => {
    const disc = Math.max(0, parseFloat(discInput.value || "0"));
    const finalAmt = Math.max(0, +(subtotal - disc).toFixed(2));
    payableEl.textContent = fmtCurrency(finalAmt);
    const cash = parseFloat(cashInput.value || "0");
    const change = Math.max(0, +(cash - finalAmt).toFixed(2));
    changeOut.value = fmtCurrency(change);
    return { disc, finalAmt };
  };

  discInput.oninput = recalc;
  cashInput.oninput = recalc;

  document.querySelectorAll("#payMethodsGrid .pay-method-card").forEach((card) => {
    card.onclick = () => {
      document.querySelectorAll("#payMethodsGrid .pay-method-card").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      selectedMethod = card.dataset.pay;
      const showCash = selectedMethod === "现金支付";
      document.getElementById("cashReceivedWrap").style.display = showCash ? "flex" : "none";
      document.getElementById("cashChangeWrap").style.display = showCash ? "flex" : "none";
    };
  });

  document.getElementById("coCancelBtn").onclick = closeModal;
  document.getElementById("coConfirmBtn").onclick = async () => {
    const { disc } = recalc();
    try {
      const order = await apiPost("/api/sales/checkout", {
        store_name: state.store,
        operator: state.operator.name,
        customer_name: document.getElementById("coCustomerInput").value || "散客",
        payment_method: selectedMethod,
        discount_amount: disc,
        remark: document.getElementById("coRemarkInput").value || "",
        items: state.cart,
      });
      state.cart = [];
      state.posDiscountRate = 1.0;
      await refreshCoreData();
      onSuccess();
      openReceiptModal(order);
      toast(`收款成功！实收 ${fmtCurrency(order.total_amount)}`);
    } catch (err) {
      toast(err.message, true);
    }
  };
}

function openReceiptModal(order) {
  const receiptHtml = `
    <div style="text-align:center;font-weight:700;font-size:15px;">酒水销售管理系统 · ${escapeHtml(order.store_name)}</div>
    <div style="text-align:center;font-size:11.5px;color:#6B7280;margin-bottom:8px;">零售收银凭证</div>
    <div>单号：${escapeHtml(order.order_no)}</div>
    <div>时间：${escapeHtml(order.created_at)}</div>
    <div>收银：${escapeHtml(order.operator)} | 支付：${escapeHtml(order.payment_method)}</div>
    <hr style="border:none;border-top:1px dashed #9CA3AF;margin:8px 0;"/>
    ${(order.items || [])
      .map(
        (it) => `
      <div style="display:flex;justify-content:space-between;">
        <span>${escapeHtml(it.product_name)} ×${it.qty}${escapeHtml(it.unit)}</span>
        <span>${fmtCompactCurrency(it.subtotal)}</span>
      </div>
    `
      )
      .join("")}
    <hr style="border:none;border-top:1px dashed #9CA3AF;margin:8px 0;"/>
    ${order.discount_amount > 0 ? `<div>优惠减免：-${fmtCompactCurrency(order.discount_amount)}</div>` : ""}
    <div style="display:flex;justify-content:space-between;font-weight:800;font-size:14px;">
      <span>实收合计 (${order.total_qty}件)</span>
      <span>${fmtCompactCurrency(order.total_amount)}</span>
    </div>
    <div style="margin-top:10px;text-align:center;font-size:11px;color:#4B5563;">
      ${escapeHtml(state.settings.receipt_footer || "正宗保真 · 假一赔十 · 欢迎再次光临！")}
    </div>
  `;

  document.getElementById("printReceiptArea").innerHTML = receiptHtml;

  openModal(
    "结算完成 · 小票预览",
    `
      <div class="receipt-preview-box">${receiptHtml}</div>
      <div class="modal-foot">
        <button type="button" class="btn-secondary" id="rcpCloseBtn">完成关闭</button>
        <button type="button" class="btn-crimson" id="rcpPrintBtn">打印小票</button>
      </div>
    `,
    420
  );
  document.getElementById("rcpCloseBtn").onclick = closeModal;
  document.getElementById("rcpPrintBtn").onclick = () => window.print();
}

// ==================== 挂单取单弹窗 & 快捷进货选品弹窗 ====================
async function openHeldOrdersModal() {
  const list = await apiGet("/api/held-orders");
  openModal(
    `挂单列表 (${list.length})`,
    list.length === 0
      ? `<div style="padding:24px;text-align:center;color:#6B7280;">暂无挂单记录</div>`
      : `
      <table class="data-table">
        <thead>
          <tr><th>挂单号</th><th>时间</th><th>件数</th><th>金额</th><th>操作</th></tr>
        </thead>
        <tbody>
          ${list
            .map(
              (h) => `
            <tr>
              <td>${escapeHtml(h.hold_no)}</td>
              <td>${escapeHtml(h.created_at.slice(5, 16))}</td>
              <td>${h.total_qty} 件</td>
              <td style="font-weight:700;color:#C81E1E;">${fmtCurrency(h.total_amount)}</td>
              <td><button type="button" class="table-act-link" data-pop-hold="${h.id}">取单恢复</button></td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `,
    520
  );

  document.querySelectorAll("[data-pop-hold]").forEach((btn) => {
    btn.onclick = async () => {
      const popped = await apiPost("/api/held-orders/pop", { id: Number(btn.dataset.popHold) });
      state.cart = popped.items;
      closeModal();
      await refreshCoreData();
      renderCurrentView();
      toast(`已恢复挂单 ${popped.hold_no}`);
    };
  });
}

function openQuickPurchasePickerModal(onAdded) {
  openModal(
    "选择入库商品",
    `
      <div class="form-grid">
        <div class="form-field full">
          <label>选择商品（支持全库 128 种烟酒茶）</label>
          <select id="pickPurProdSelect">
            ${state.allProducts
              .map(
                (p) =>
                  `<option value="${p.id}">${escapeHtml(p.name)}（当前库存: ${p.stock}${escapeHtml(p.unit)} | 进货价: ¥${p.cost_price}）</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="form-field">
          <label>进货单价 (元)</label>
          <input type="number" step="0.01" id="pickPurCostInput" value="${state.allProducts[0]?.cost_price || 0}" />
        </div>
        <div class="form-field">
          <label>入库数量</label>
          <input type="number" min="1" id="pickPurQtyInput" value="20" />
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn-secondary" id="pickPurCancel">取消</button>
        <button type="button" class="btn-crimson" id="pickPurOk">加入进货清单</button>
      </div>
    `,
    480
  );

  const sel = document.getElementById("pickPurProdSelect");
  const costInp = document.getElementById("pickPurCostInput");
  sel.onchange = () => {
    const p = state.allProducts.find((x) => x.id === Number(sel.value));
    if (p) costInp.value = p.cost_price;
  };
  document.getElementById("pickPurCancel").onclick = closeModal;
  document.getElementById("pickPurOk").onclick = () => {
    const p = state.allProducts.find((x) => x.id === Number(sel.value));
    const qty = Math.max(1, parseInt(document.getElementById("pickPurQtyInput").value || "1", 10));
    const cost = Math.max(0, parseFloat(costInp.value || "0"));
    if (p) {
      const ex = state.quickPurchase.items.find((i) => i.product_id === p.id);
      if (ex) {
        ex.qty += qty;
        ex.cost_price = cost;
      } else {
        state.quickPurchase.items.push({ product_id: p.id, name: p.name, unit: p.unit, cost_price: cost, qty });
      }
    }
    closeModal();
    onAdded();
  };
}

// ==================== 新增 / 编辑商品弹窗 ====================
function openProductModal(prod = null) {
  const isEdit = !!prod;
  const p = prod || {
    name: "",
    barcode: "",
    category: "白酒",
    spec: "500ml",
    unit: "瓶",
    cost_price: 100,
    sale_price: 158,
    stock: 20,
    min_stock: 5,
    custom_image: "",
  };

  openModal(
    isEdit ? `编辑商品 · ${p.name}` : "新增烟酒商品档案",
    `
      <form id="prodEditForm" class="form-grid">
        <div class="form-field">
          <label>商品名称 *</label>
          <input type="text" id="pfName" value="${escapeHtml(p.name)}" required />
        </div>
        <div class="form-field">
          <label>商品条形码</label>
          <input type="text" id="pfBarcode" value="${escapeHtml(p.barcode)}" placeholder="留空自动生成国标码" />
        </div>
        <div class="form-field">
          <label>商品类型</label>
          <select id="pfCategory">
            ${["香烟", "白酒", "红酒洋酒", "啤酒黄酒", "茶叶礼盒"]
              .map((c) => `<option value="${c}" ${p.category === c ? "selected" : ""}>${c}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-field">
          <label>规格型号</label>
          <input type="text" id="pfSpec" value="${escapeHtml(p.spec)}" placeholder="如 84mm / 500ml / 750ml" />
        </div>
        <div class="form-field">
          <label>计量单位</label>
          <input type="text" id="pfUnit" value="${escapeHtml(p.unit)}" placeholder="条 / 瓶 / 箱 / 盒" />
        </div>
        <div class="form-field">
          <label>预警阈值</label>
          <input type="number" min="0" id="pfMinStock" value="${p.min_stock}" />
        </div>
        <div class="form-field">
          <label>进货价 (元) *</label>
          <input type="number" step="0.01" min="0" id="pfCost" value="${p.cost_price}" required />
        </div>
        <div class="form-field">
          <label>销售价 (元) *</label>
          <input type="number" step="0.01" min="0" id="pfSale" value="${p.sale_price}" required />
        </div>
        <div class="form-field">
          <label>当前库存数量</label>
          <input type="number" min="0" id="pfStock" value="${p.stock}" />
        </div>
        <div class="form-field">
          <label>上传实拍缩略图 (可选)</label>
          <input type="file" id="pfImageFile" accept="image/*" style="padding-top:5px;" />
        </div>
        <div class="modal-foot full" style="grid-column:1 / -1;">
          <button type="button" class="btn-secondary" id="pfCancelBtn">取消</button>
          <button type="submit" class="btn-crimson">保存商品档案</button>
        </div>
      </form>
    `,
    540
  );

  let uploadedBase64 = p.custom_image || "";
  document.getElementById("pfImageFile").onchange = (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      uploadedBase64 = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };

  document.getElementById("pfCancelBtn").onclick = closeModal;
  document.getElementById("prodEditForm").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await apiPost("/api/products/save", {
        id: prod?.id,
        name: document.getElementById("pfName").value,
        barcode: document.getElementById("pfBarcode").value,
        category: document.getElementById("pfCategory").value,
        spec: document.getElementById("pfSpec").value,
        unit: document.getElementById("pfUnit").value,
        min_stock: Number(document.getElementById("pfMinStock").value),
        cost_price: Number(document.getElementById("pfCost").value),
        sale_price: Number(document.getElementById("pfSale").value),
        stock: Number(document.getElementById("pfStock").value),
        custom_image: uploadedBase64,
      });
      closeModal();
      await refreshCoreData();
      renderCurrentView();
      toast(isEdit ? "商品信息已更新" : "新增商品建档成功");
    } catch (err) {
      toast(err.message, true);
    }
  };
}

// ==================== 2. 商品管理模块 ====================
async function renderProductsModule(container) {
  const { search, category, stock_filter } = state.prodFilter;
  const list = await apiGet(
    `/api/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&stock_filter=${encodeURIComponent(stock_filter)}`
  );

  const categories = ["全部", "香烟", "白酒", "红酒洋酒", "啤酒黄酒", "茶叶礼盒"];

  container.innerHTML = `
    <div class="module-page">
      <div class="module-toolbar">
        <div class="filter-group">
          <input type="text" class="search-input" id="prodModuleSearch" value="${escapeHtml(search)}" placeholder="搜索商品名称 / 条形码 / 编号..." />
          ${categories
            .map(
              (c) => `<button type="button" class="pill-btn ${category === c ? "active" : ""}" data-pcat="${c}">${c}</button>`
            )
            .join("")}
          <select id="prodStockStateSel" class="pill-btn" style="background:#FFF;">
            <option value="" ${stock_filter === "" ? "selected" : ""}>全部库存状态</option>
            <option value="warning" ${stock_filter === "warning" ? "selected" : ""}>仅看预警/不足</option>
            <option value="critical" ${stock_filter === "critical" ? "selected" : ""}>仅看严重不足</option>
            <option value="normal" ${stock_filter === "normal" ? "selected" : ""}>库存充足</option>
          </select>
        </div>
        <div class="filter-group">
          <button type="button" class="btn-secondary" id="exportProdXlsxBtn">导出 Excel 台账</button>
          <button type="button" class="btn-crimson" id="newProdModalBtn">+ 新增烟酒商品</button>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <div class="panel-title">商品与价格目录（共筛选出 ${list.length} 种）</div>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th>编号</th>
              <th>商品名称</th>
              <th>条形码</th>
              <th>类型</th>
              <th>规格</th>
              <th>进货价</th>
              <th>销售价</th>
              <th>毛利率</th>
              <th>当前库存</th>
              <th>预警值</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map(
                (p) => `
              <tr>
                <td style="color:#6B7280;">${escapeHtml(p.code)}</td>
                <td>
                  <div class="prod-cell">
                    ${renderProductThumb(p, "sm")}
                    <span>${escapeHtml(p.name)}</span>
                  </div>
                </td>
                <td style="color:#6B7280;font-size:12px;">${escapeHtml(p.barcode)}</td>
                <td>${escapeHtml(p.category)}</td>
                <td>${escapeHtml(p.spec)}</td>
                <td>${fmtCurrency(p.cost_price)}</td>
                <td style="font-weight:700;color:#C81E1E;">${fmtCurrency(p.sale_price)}</td>
                <td>${p.margin_pct}%</td>
                <td><span class="stock-num ${p.stock_state}">${p.stock} ${escapeHtml(p.unit)}</span></td>
                <td>${p.min_stock} ${escapeHtml(p.unit)}</td>
                <td>
                  <span class="badge-pill ${
                    p.stock_state === "critical" ? "badge-critical" : p.stock_state === "warning" ? "badge-warning" : "badge-normal"
                  }">
                    ${p.stock_state === "critical" ? "库存不足" : p.stock_state === "warning" ? "预警" : "充足"}
                  </span>
                </td>
                <td>
                  <button type="button" class="table-act-link" data-pm-edit="${p.id}">编辑</button>
                  <span class="act-sep">|</span>
                  <button type="button" class="table-act-link" data-pm-sell="${p.id}">开单</button>
                  <span class="act-sep">|</span>
                  <button type="button" class="table-act-link" style="color:#DC2626;" data-pm-del="${p.id}">下架</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const sInput = document.getElementById("prodModuleSearch");
  sInput.onkeydown = (e) => {
    if (e.key === "Enter") {
      state.prodFilter.search = sInput.value;
      renderProductsModule(container);
    }
  };
  sInput.onblur = () => {
    if (state.prodFilter.search !== sInput.value) {
      state.prodFilter.search = sInput.value;
      renderProductsModule(container);
    }
  };

  container.querySelectorAll("[data-pcat]").forEach((btn) => {
    btn.onclick = () => {
      state.prodFilter.category = btn.dataset.pcat;
      renderProductsModule(container);
    };
  });

  document.getElementById("prodStockStateSel").onchange = (e) => {
    state.prodFilter.stock_filter = e.target.value;
    renderProductsModule(container);
  };

  document.getElementById("newProdModalBtn").onclick = () => openProductModal(null);
  document.getElementById("exportProdXlsxBtn").onclick = () => {
    window.location.href = "/api/export/all.xlsx?type=products";
  };

  container.querySelectorAll("[data-pm-edit]").forEach((btn) => {
    btn.onclick = () => {
      const p = list.find((x) => x.id === Number(btn.dataset.pmEdit));
      if (p) openProductModal(p);
    };
  });

  container.querySelectorAll("[data-pm-sell]").forEach((btn) => {
    btn.onclick = () => {
      addProductToCart(Number(btn.dataset.pmSell), 1);
      toast("已加入收银购物车");
    };
  });

  container.querySelectorAll("[data-pm-del]").forEach((btn) => {
    btn.onclick = async () => {
      const p = list.find((x) => x.id === Number(btn.dataset.pmDel));
      if (!p || !confirm(`确定下架商品「${p.name}」吗？`)) return;
      await apiPost("/api/products/delete", { id: p.id });
      await refreshCoreData();
      renderProductsModule(container);
      toast(`已下架「${p.name}」`);
    };
  });
}

// ==================== 3. 进货管理模块 ====================
async function renderPurchaseModule(container) {
  const [orders, suppliers] = await Promise.all([apiGet("/api/purchases"), apiGet("/api/suppliers")]);
  const draftSum = state.fullPurchaseDraft.items.reduce((s, i) => s + i.qty * i.cost_price, 0);

  container.innerHTML = `
    <div class="module-page">
      <div class="module-toolbar">
        <div class="subtabs-bar">
          <button type="button" class="subtab-btn ${state.purchaseTab === "create" ? "active" : ""}" data-ptab="create">新建采购入库单</button>
          <button type="button" class="subtab-btn ${state.purchaseTab === "history" ? "active" : ""}" data-ptab="history">进货单据流水 (${orders.length})</button>
          <button type="button" class="subtab-btn ${state.purchaseTab === "suppliers" ? "active" : ""}" data-ptab="suppliers">供应商档案 (${suppliers.length})</button>
        </div>
        <div class="filter-group">
          <button type="button" class="btn-secondary" id="importWarnToPurBtn">一键导入全部预警商品</button>
          <button type="button" class="btn-secondary" onclick="window.location.href='/api/export/all.xlsx?type=purchases'">导出进货 Excel</button>
        </div>
      </div>

      ${
        state.purchaseTab === "create"
          ? `
        <div class="panel-card">
          <div class="panel-head">
            <div class="panel-title">采购入库制单工作台</div>
            <button type="button" class="btn-secondary" id="fullPurAddProdBtn">+ 选择添加入库商品</button>
          </div>
          <div class="form-grid" style="margin-bottom:14px;">
            <div class="form-field">
              <label>供货单位</label>
              <select id="fpSupplierSel">
                ${suppliers
                  .map(
                    (s) =>
                      `<option value="${escapeHtml(s.name)}" ${state.fullPurchaseDraft.supplier_name === s.name ? "selected" : ""}>${escapeHtml(s.name)}</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div class="form-field">
              <label>入库日期</label>
              <input type="date" id="fpDateInp" value="${escapeHtml(state.fullPurchaseDraft.inbound_date)}" />
            </div>
          </div>

          <table class="data-table">
            <thead>
              <tr><th>商品名称</th><th>单位</th><th>进货单价(元)</th><th>入库数量</th><th>小计金额</th><th>操作</th></tr>
            </thead>
            <tbody>
              ${
                state.fullPurchaseDraft.items.length === 0
                  ? `<tr><td colspan="6" style="text-align:center;padding:30px;color:#9CA3AF;">暂无明细，请点击「+ 选择添加入库商品」或「一键导入全部预警商品」</td></tr>`
                  : state.fullPurchaseDraft.items
                      .map(
                        (it, idx) => `
                  <tr>
                    <td style="font-weight:600;">${escapeHtml(it.name)}</td>
                    <td>${escapeHtml(it.unit)}</td>
                    <td><input type="number" step="0.01" class="pur-mini-input" style="width:86px;" data-fp-cost="${idx}" value="${it.cost_price}" /></td>
                    <td><input type="number" min="1" class="pur-mini-input" style="width:74px;" data-fp-qty="${idx}" value="${it.qty}" /></td>
                    <td style="font-weight:700;color:#C81E1E;">${fmtCurrency(it.cost_price * it.qty)}</td>
                    <td><button type="button" class="table-act-link" style="color:#DC2626;" data-fp-del="${idx}">移除</button></td>
                  </tr>
                `
                      )
                      .join("")
              }
            </tbody>
          </table>

          <div class="pur-widget-footer">
            <div class="pur-total-text">采购总金额：<b>${fmtCurrency(draftSum)}</b></div>
            <button type="button" class="btn-crimson" id="fpSubmitBtn">确认审核入库</button>
          </div>
        </div>
      `
          : state.purchaseTab === "history"
          ? `
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">历史采购入库单据</div></div>
          <table class="data-table">
            <thead>
              <tr><th>采购单号</th><th>入库日期</th><th>供应商</th><th>入库商品摘要</th><th>总件数</th><th>总金额</th><th>状态</th><th>操作</th></tr>
            </thead>
            <tbody>
              ${orders
                .map(
                  (o) => `
                <tr>
                  <td style="font-weight:600;">${escapeHtml(o.order_no)}</td>
                  <td>${escapeHtml(o.inbound_date)}</td>
                  <td>${escapeHtml(o.supplier_name)}</td>
                  <td>${escapeHtml((o.items || []).map((i) => `${i.product_name}×${i.qty}`).join("、"))}</td>
                  <td>${o.total_qty}</td>
                  <td style="font-weight:700;">${fmtCurrency(o.total_amount)}</td>
                  <td>
                    <span class="badge-pill ${o.status === "completed" ? "badge-normal" : "badge-critical"}">
                      ${o.status === "completed" ? "已入库" : "已冲正"}
                    </span>
                  </td>
                  <td>
                    ${
                      o.status === "completed"
                        ? `<button type="button" class="table-act-link" style="color:#DC2626;" data-po-rev="${o.id}">冲正退回</button>`
                        : `<span style="color:#9CA3AF;">-</span>`
                    }
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
          : `
        <div class="panel-card">
          <div class="panel-head">
            <div class="panel-title">烟酒供货商档案名录</div>
            <button type="button" class="btn-crimson" id="newSupplierBtn">+ 新增供应商</button>
          </div>
          <table class="data-table">
            <thead>
              <tr><th>供应商名称</th><th>联系人</th><th>联系电话</th><th>主营范围</th><th>地址</th><th>累计供货单数</th><th>累计供货额</th></tr>
            </thead>
            <tbody>
              ${suppliers
                .map(
                  (s) => `
                <tr>
                  <td style="font-weight:600;">${escapeHtml(s.name)}</td>
                  <td>${escapeHtml(s.contact_person)}</td>
                  <td>${escapeHtml(s.phone)}</td>
                  <td>${escapeHtml(s.category_scope)}</td>
                  <td>${escapeHtml(s.address)}</td>
                  <td>${s.order_count} 单</td>
                  <td style="font-weight:700;">${fmtCurrency(s.total_purchased)}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;

  container.querySelectorAll("[data-ptab]").forEach((btn) => {
    btn.onclick = () => {
      state.purchaseTab = btn.dataset.ptab;
      renderPurchaseModule(container);
    };
  });

  document.getElementById("importWarnToPurBtn").onclick = () => {
    const warns = state.allProducts.filter((p) => p.stock <= p.min_stock);
    state.purchaseTab = "create";
    state.fullPurchaseDraft.items = warns.map((w) => ({
      product_id: w.id,
      name: w.name,
      unit: w.unit,
      cost_price: w.cost_price,
      qty: Math.max(10, w.min_stock * 3 - w.stock),
    }));
    renderPurchaseModule(container);
    toast(`已自动导入 ${warns.length} 款低库存预警商品`);
  };

  if (state.purchaseTab === "create") {
    document.getElementById("fpSupplierSel").onchange = (e) => (state.fullPurchaseDraft.supplier_name = e.target.value);
    document.getElementById("fpDateInp").onchange = (e) => (state.fullPurchaseDraft.inbound_date = e.target.value);

    container.querySelectorAll("[data-fp-cost]").forEach((inp) => {
      inp.onchange = () => {
        state.fullPurchaseDraft.items[Number(inp.dataset.fpCost)].cost_price = Math.max(0, parseFloat(inp.value || "0"));
        renderPurchaseModule(container);
      };
    });
    container.querySelectorAll("[data-fp-qty]").forEach((inp) => {
      inp.onchange = () => {
        state.fullPurchaseDraft.items[Number(inp.dataset.fpQty)].qty = Math.max(1, parseInt(inp.value || "1", 10));
        renderPurchaseModule(container);
      };
    });
    container.querySelectorAll("[data-fp-del]").forEach((btn) => {
      btn.onclick = () => {
        state.fullPurchaseDraft.items.splice(Number(btn.dataset.fpDel), 1);
        renderPurchaseModule(container);
      };
    });

    document.getElementById("fullPurAddProdBtn").onclick = () => {
      openModal(
        "添加采购商品",
        `
          <div class="form-grid">
            <div class="form-field full">
              <label>选择商品</label>
              <select id="fpAddSel">
                ${state.allProducts.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (进货价 ¥${p.cost_price} | 库存 ${p.stock}${p.unit})</option>`).join("")}
              </select>
            </div>
            <div class="form-field">
              <label>采购数量</label>
              <input type="number" min="1" id="fpAddQty" value="20" />
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-crimson" id="fpAddOk">确定添加</button>
          </div>
        `,
        440
      );
      document.getElementById("fpAddOk").onclick = () => {
        const pid = Number(document.getElementById("fpAddSel").value);
        const qty = Math.max(1, parseInt(document.getElementById("fpAddQty").value || "1", 10));
        const p = state.allProducts.find((x) => x.id === pid);
        if (p) {
          const ex = state.fullPurchaseDraft.items.find((i) => i.product_id === pid);
          if (ex) ex.qty += qty;
          else state.fullPurchaseDraft.items.push({ product_id: p.id, name: p.name, unit: p.unit, cost_price: p.cost_price, qty });
        }
        closeModal();
        renderPurchaseModule(container);
      };
    };

    document.getElementById("fpSubmitBtn").onclick = async () => {
      if (!state.fullPurchaseDraft.items.length) return toast("请先添加采购商品", true);
      try {
        const po = await apiPost("/api/purchases/create", {
          store_name: state.store,
          operator: state.operator.name,
          ...state.fullPurchaseDraft,
        });
        state.fullPurchaseDraft.items = [];
        state.purchaseTab = "history";
        await refreshCoreData();
        renderPurchaseModule(container);
        toast(`采购入库单 ${po.order_no} 已生效，库存已增加！`);
      } catch (err) {
        toast(err.message, true);
      }
    };
  }

  container.querySelectorAll("[data-po-rev]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("确定冲正退回该笔采购单并扣回相应库存吗？")) return;
      try {
        await apiPost("/api/purchases/reverse", { order_id: Number(btn.dataset.poRev), operator: state.operator.name });
        await refreshCoreData();
        renderPurchaseModule(container);
        toast("采购单已冲正退回");
      } catch (err) {
        toast(err.message, true);
      }
    };
  });

  const newSupBtn = document.getElementById("newSupplierBtn");
  if (newSupBtn) {
    newSupBtn.onclick = () => {
      openModal(
        "新增供应商档案",
        `
          <form id="supForm" class="form-grid">
            <div class="form-field full"><label>供应商名称 *</label><input type="text" id="spName" required /></div>
            <div class="form-field"><label>联系人</label><input type="text" id="spContact" value="张经理" /></div>
            <div class="form-field"><label>联系电话</label><input type="text" id="spPhone" value="13800138000" /></div>
            <div class="form-field full"><label>主营范围</label><input type="text" id="spScope" value="名优白酒/红酒" /></div>
            <div class="form-field full"><label>仓库/办公地址</label><input type="text" id="spAddr" /></div>
            <div class="modal-foot full" style="grid-column:1/-1;">
              <button type="submit" class="btn-crimson">保存供应商</button>
            </div>
          </form>
        `,
        460
      );
      document.getElementById("supForm").onsubmit = async (e) => {
        e.preventDefault();
        await apiPost("/api/suppliers/save", {
          name: document.getElementById("spName").value,
          contact_person: document.getElementById("spContact").value,
          phone: document.getElementById("spPhone").value,
          category_scope: document.getElementById("spScope").value,
          address: document.getElementById("spAddr").value,
        });
        closeModal();
        renderPurchaseModule(container);
        toast("供应商保存成功");
      };
    };
  }
}

// ==================== 4. 销售管理模块（专业POS收银台 + 订单退货） ====================
async function renderSalesModule(container) {
  const [orders, heldList] = await Promise.all([apiGet("/api/sales"), apiGet("/api/held-orders")]);
  const posList = getFilteredPosProducts(60);
  const cartQty = state.cart.reduce((s, i) => s + i.qty, 0);
  const rawSum = state.cart.reduce((s, i) => s + i.qty * i.sale_price, 0);
  const discountedSum = +(rawSum * state.posDiscountRate).toFixed(2);

  container.innerHTML = `
    <div class="module-page">
      <div class="module-toolbar">
        <div class="subtabs-bar">
          <button type="button" class="subtab-btn ${state.salesTab === "pos" ? "active" : ""}" data-stab="pos">专业收银开单台 (POS)</button>
          <button type="button" class="subtab-btn ${state.salesTab === "orders" ? "active" : ""}" data-stab="orders">销售订单明细 (${orders.length})</button>
          <button type="button" class="subtab-btn ${state.salesTab === "held" ? "active" : ""}" data-stab="held">挂单恢复 (${heldList.length})</button>
        </div>
        <div class="filter-group">
          <button type="button" class="btn-secondary" id="simScanBtn">模拟扫码枪扫入</button>
          <button type="button" class="btn-secondary" onclick="window.location.href='/api/export/all.xlsx?type=sales'">导出销售流水 Excel</button>
        </div>
      </div>

      ${
        state.salesTab === "pos"
          ? `
        <div class="full-pos-layout">
          <div class="panel-card">
            <div class="filter-group" style="margin-bottom:12px;">
              <input type="text" class="search-input" id="fullPosSearch" value="${escapeHtml(state.posSearch)}" placeholder="扫码枪条码 / 搜索烟酒名称..." />
              ${["全部", "香烟", "白酒", "红酒洋酒", "啤酒黄酒", "茶叶礼盒"]
                .map(
                  (c) =>
                    `<button type="button" class="pill-btn ${state.posCategory === c ? "active" : ""}" data-fpos-cat="${c}">${c}</button>`
                )
                .join("")}
            </div>
            <div class="full-pos-grid" id="fullPosGrid">
              ${posList
                .map(
                  (p) => `
                <div class="pos-prod-tile" data-pos-add="${p.id}">
                  ${renderProductThumb(p, "lg")}
                  <div class="pos-prod-name">${escapeHtml(p.name)}</div>
                  <div class="pos-prod-price">${fmtCurrency(p.sale_price)}</div>
                  <div style="font-size:11px;color:${p.stock <= p.min_stock ? "#DC2626" : "#6B7280"};">余 ${p.stock} ${escapeHtml(p.unit)}</div>
                </div>
              `
                )
                .join("")}
            </div>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <div class="panel-title">当前收银台账单</div>
              <select id="vipDiscountSel" class="pill-btn" style="background:#FFF;">
                <option value="1" ${state.posDiscountRate === 1 ? "selected" : ""}>零售原价 (无折扣)</option>
                <option value="0.98" ${state.posDiscountRate === 0.98 ? "selected" : ""}>银卡会员 98折</option>
                <option value="0.95" ${state.posDiscountRate === 0.95 ? "selected" : ""}>金卡团购 95折</option>
                <option value="0.9" ${state.posDiscountRate === 0.9 ? "selected" : ""}>内部贵宾 90折</option>
              </select>
            </div>

            <div style="min-height:280px;max-height:360px;overflow-y:auto;">
              <table class="data-table">
                <thead><tr><th>商品</th><th>单价</th><th style="text-align:center;">数量</th><th style="text-align:right;">小计</th><th></th></tr></thead>
                <tbody>
                  ${
                    state.cart.length === 0
                      ? `<tr><td colspan="5" style="text-align:center;padding:60px 0;color:#9CA3AF;">请点击左侧烟酒商品加入收银篮</td></tr>`
                      : state.cart
                          .map(
                            (it, idx) => `
                      <tr>
                        <td style="font-weight:600;">${escapeHtml(it.name)}</td>
                        <td>${fmtCurrency(it.sale_price)}</td>
                        <td style="text-align:center;">
                          <div class="qty-stepper">
                            <button type="button" class="qty-btn" data-cart-dec="${idx}">-</button>
                            <span class="qty-val">${it.qty}</span>
                            <button type="button" class="qty-btn" data-cart-inc="${idx}">+</button>
                          </div>
                        </td>
                        <td style="text-align:right;font-weight:600;">${fmtCurrency(it.sale_price * it.qty)}</td>
                        <td><button type="button" class="cart-remove-btn" data-cart-del="${idx}">×</button></td>
                      </tr>
                    `
                          )
                          .join("")
                  }
                </tbody>
              </table>
            </div>

            <div class="pos-cart-footer">
              <div class="pos-total-bar">
                <span class="pos-total-count">共 ${cartQty} 件</span>
                <span class="pos-total-price">${fmtCurrency(discountedSum)}</span>
              </div>
              <div class="pos-btn-group">
                <button type="button" class="btn-outline-red" id="homeCartClearBtn">清空</button>
                <button type="button" class="btn-outline-red" id="homeCartHoldBtn">挂单</button>
                <button type="button" class="btn-crimson" id="homeCartCheckoutBtn">收款结账</button>
              </div>
            </div>
          </div>
        </div>
      `
          : state.salesTab === "orders"
          ? `
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">销售历史订单流水</div></div>
          <table class="data-table">
            <thead>
              <tr><th>销售单号</th><th>时间</th><th>客户</th><th>支付方式</th><th>商品明细</th><th>实收金额</th><th>毛利</th><th>状态</th><th>操作</th></tr>
            </thead>
            <tbody>
              ${orders
                .map(
                  (o) => `
                <tr>
                  <td style="font-weight:600;">${escapeHtml(o.order_no)}</td>
                  <td>${escapeHtml(o.created_at)}</td>
                  <td>${escapeHtml(o.customer_name)}</td>
                  <td>${escapeHtml(o.payment_method)}</td>
                  <td>${escapeHtml((o.items || []).map((i) => `${i.product_name}×${i.qty}`).join("、"))}</td>
                  <td style="font-weight:700;color:#C81E1E;">${fmtCurrency(o.total_amount)}</td>
                  <td style="color:#16A34A;font-weight:600;">${fmtCurrency(o.total_profit)}</td>
                  <td>
                    <span class="badge-pill ${o.status === "completed" ? "badge-normal" : "badge-critical"}">
                      ${o.status === "completed" ? "已完成" : "已退货"}
                    </span>
                  </td>
                  <td>
                    <button type="button" class="table-act-link" data-reprint="${o.id}">小票</button>
                    ${
                      o.status === "completed"
                        ? `<span class="act-sep">|</span><button type="button" class="table-act-link" style="color:#DC2626;" data-refund="${o.id}">退货</button>`
                        : ""
                    }
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
          : `
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">前台临时挂单池</div></div>
          ${
            heldList.length === 0
              ? `<div style="padding:36px;text-align:center;color:#9CA3AF;">当前没有挂起的未结账单</div>`
              : `<table class="data-table">
                  <thead><tr><th>挂单编号</th><th>挂单时间</th><th>件数</th><th>挂单金额</th><th>操作</th></tr></thead>
                  <tbody>
                    ${heldList
                      .map(
                        (h) => `
                      <tr>
                        <td style="font-weight:600;">${escapeHtml(h.hold_no)}</td>
                        <td>${escapeHtml(h.created_at)}</td>
                        <td>${h.total_qty} 件</td>
                        <td style="font-weight:700;color:#C81E1E;">${fmtCurrency(h.total_amount)}</td>
                        <td><button type="button" class="table-act-link" data-restore-held="${h.id}">取单至收银台</button></td>
                      </tr>
                    `
                      )
                      .join("")}
                  </tbody>
                </table>`
          }
        </div>
      `
      }
    </div>
  `;

  container.querySelectorAll("[data-stab]").forEach((btn) => {
    btn.onclick = () => {
      state.salesTab = btn.dataset.stab;
      renderSalesModule(container);
    };
  });

  document.getElementById("simScanBtn").onclick = () => {
    const avail = state.allProducts.filter((p) => p.stock > 0);
    const pick = avail[Math.floor(Math.random() * Math.min(12, avail.length))];
    if (pick) {
      addProductToCart(pick.id, 1);
      state.salesTab = "pos";
      renderSalesModule(container);
      toast(`扫码成功：${pick.barcode} → ${pick.name}`);
    }
  };

  if (state.salesTab === "pos") {
    const fSearch = document.getElementById("fullPosSearch");
    fSearch.oninput = () => {
      state.posSearch = fSearch.value;
      renderSalesModule(container);
    };
    container.querySelectorAll("[data-fpos-cat]").forEach((btn) => {
      btn.onclick = () => {
        state.posCategory = btn.dataset.fposCat;
        renderSalesModule(container);
      };
    });
    document.getElementById("vipDiscountSel").onchange = (e) => {
      state.posDiscountRate = parseFloat(e.target.value);
      renderSalesModule(container);
    };
    bindPosTileClicks(document.getElementById("fullPosGrid"), container);
    bindCartControls(container, () => renderSalesModule(container));
  }

  container.querySelectorAll("[data-reprint]").forEach((btn) => {
    btn.onclick = () => {
      const ord = orders.find((x) => x.id === Number(btn.dataset.reprint));
      if (ord) openReceiptModal(ord);
    };
  });

  container.querySelectorAll("[data-refund]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("确定办理整单退货冲正并将商品加回库存吗？")) return;
      try {
        await apiPost("/api/sales/refund", { order_id: Number(btn.dataset.refund), operator: state.operator.name });
        await refreshCoreData();
        renderSalesModule(container);
        toast("订单已退货，库存已自动回补");
      } catch (err) {
        toast(err.message, true);
      }
    };
  });

  container.querySelectorAll("[data-restore-held]").forEach((btn) => {
    btn.onclick = async () => {
      const popped = await apiPost("/api/held-orders/pop", { id: Number(btn.dataset.restoreHeld) });
      state.cart = popped.items;
      state.salesTab = "pos";
      await refreshCoreData();
      renderSalesModule(container);
      toast(`挂单 ${popped.hold_no} 已恢复`);
    };
  });
}

// ==================== 5. 库存管理模块 ====================
async function renderInventoryModule(container) {
  const logs = await apiGet("/api/stock-logs");
  const totalCost = state.allProducts.reduce((s, p) => s + p.stock * p.cost_price, 0);
  const totalRetail = state.allProducts.reduce((s, p) => s + p.stock * p.sale_price, 0);
  const warnProds = state.allProducts.filter((p) => p.stock <= p.min_stock);

  const listToShow = state.inventoryTab === "warning" ? warnProds : state.allProducts;

  container.innerHTML = `
    <div class="module-page">
      <section class="kpi-row">
        <div class="kpi-card kpi-stock">
          <div class="kpi-info"><div class="kpi-label">在库商品种类</div><div class="kpi-value">${state.allProducts.length} 种</div><div class="kpi-sub">总件数 ${state.allProducts.reduce((s, p) => s + p.stock, 0)} 件</div></div>
        </div>
        <div class="kpi-card kpi-purchase">
          <div class="kpi-info"><div class="kpi-label">库存占用总成本</div><div class="kpi-value">${fmtCurrency(totalCost)}</div><div class="kpi-sub">按最新进货价核算</div></div>
        </div>
        <div class="kpi-card kpi-profit">
          <div class="kpi-info"><div class="kpi-label">库存预计可售总值</div><div class="kpi-value">${fmtCurrency(totalRetail)}</div><div class="kpi-sub">预计潜在毛利 ${fmtCurrency(totalRetail - totalCost)}</div></div>
        </div>
        <div class="kpi-card kpi-sales">
          <div class="kpi-info"><div class="kpi-label">待补货预警品种</div><div class="kpi-value">${warnProds.length} 种</div><div class="kpi-sub">低于安全库存线</div></div>
        </div>
      </section>

      <div class="module-toolbar">
        <div class="subtabs-bar">
          <button type="button" class="subtab-btn ${state.inventoryTab === "overview" ? "active" : ""}" data-itab="overview">实时库存总览</button>
          <button type="button" class="subtab-btn ${state.inventoryTab === "warning" ? "active" : ""}" data-itab="warning">库存预警清单 (${warnProds.length})</button>
          <button type="button" class="subtab-btn ${state.inventoryTab === "stocktake" ? "active" : ""}" data-itab="stocktake">实地库存盘点</button>
          <button type="button" class="subtab-btn ${state.inventoryTab === "logs" ? "active" : ""}" data-itab="logs">出入库变动流水</button>
        </div>
        <div class="filter-group">
          ${
            state.inventoryTab === "stocktake"
              ? `<button type="button" class="btn-crimson" id="submitStocktakeBtn">提交盘点盈亏调整</button>`
              : `<button type="button" class="btn-crimson" id="oneClickRestockWarnBtn">一键生成预警采购单</button>`
          }
        </div>
      </div>

      ${
        state.inventoryTab === "logs"
          ? `
        <div class="panel-card">
          <table class="data-table">
            <thead><tr><th>变动时间</th><th>商品名称</th><th>变动类型</th><th>数量增减</th><th>结存库存</th><th>关联单号</th><th>操作员</th><th>备注</th></tr></thead>
            <tbody>
              ${logs
                .map(
                  (l) => `
                <tr>
                  <td>${escapeHtml(l.created_at)}</td>
                  <td style="font-weight:600;">${escapeHtml(l.product_name)}</td>
                  <td><span class="badge-pill ${l.delta_qty >= 0 ? "badge-normal" : "badge-warning"}">${escapeHtml(l.change_type)}</span></td>
                  <td style="font-weight:700;color:${l.delta_qty >= 0 ? "#16A34A" : "#DC2626"};">${l.delta_qty > 0 ? "+" + l.delta_qty : l.delta_qty}</td>
                  <td style="font-weight:600;">${l.after_stock}</td>
                  <td>${escapeHtml(l.ref_no)}</td>
                  <td>${escapeHtml(l.operator)}</td>
                  <td style="color:#6B7280;">${escapeHtml(l.remark)}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
          : state.inventoryTab === "stocktake"
          ? `
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">实地盘点录入（直接修改「实盘数量」自动核算盘盈/盘亏）</div></div>
          <table class="data-table">
            <thead><tr><th>商品名称</th><th>类型</th><th>账面库存</th><th>实盘数量</th><th>盈亏差异</th></tr></thead>
            <tbody>
              ${state.allProducts
                .slice(0, 40)
                .map((p) => {
                  const actual = state.stocktakeEdits[p.id] !== undefined ? state.stocktakeEdits[p.id] : p.stock;
                  const diff = actual - p.stock;
                  return `
                    <tr>
                      <td><div class="prod-cell">${renderProductThumb(p, "sm")}<span>${escapeHtml(p.name)}</span></div></td>
                      <td>${escapeHtml(p.category)}</td>
                      <td>${p.stock} ${escapeHtml(p.unit)}</td>
                      <td><input type="number" min="0" class="pur-mini-input" style="width:82px;" data-st-pid="${p.id}" value="${actual}" /> ${escapeHtml(p.unit)}</td>
                      <td style="font-weight:700;color:${diff > 0 ? "#16A34A" : diff < 0 ? "#DC2626" : "#9CA3AF"};">
                        ${diff === 0 ? "账实相符" : diff > 0 ? `盘盈 +${diff}` : `盘亏 ${diff}`}
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `
          : `
        <div class="panel-card">
          <table class="data-table">
            <thead><tr><th>商品编码</th><th>商品名称</th><th>分类</th><th>规格</th><th>当前库存</th><th>安全预警值</th><th>库存成本额</th><th>状态</th></tr></thead>
            <tbody>
              ${listToShow
                .map(
                  (p) => `
                <tr>
                  <td>${escapeHtml(p.code)}</td>
                  <td><div class="prod-cell">${renderProductThumb(p, "sm")}<span>${escapeHtml(p.name)}</span></div></td>
                  <td>${escapeHtml(p.category)}</td>
                  <td>${escapeHtml(p.spec)}</td>
                  <td><span class="stock-num ${p.stock_state}">${p.stock} ${escapeHtml(p.unit)}</span></td>
                  <td>${p.min_stock} ${escapeHtml(p.unit)}</td>
                  <td>${fmtCurrency(p.stock * p.cost_price)}</td>
                  <td>
                    <span class="badge-pill ${p.stock_state === "critical" ? "badge-critical" : p.stock_state === "warning" ? "badge-warning" : "badge-normal"}">
                      ${p.stock_state === "critical" ? "库存不足" : p.stock_state === "warning" ? "预警" : "正常"}
                    </span>
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;

  container.querySelectorAll("[data-itab]").forEach((btn) => {
    btn.onclick = () => {
      state.inventoryTab = btn.dataset.itab;
      renderInventoryModule(container);
    };
  });

  const restockBtn = document.getElementById("oneClickRestockWarnBtn");
  if (restockBtn) {
    restockBtn.onclick = () => {
      state.fullPurchaseDraft.items = warnProds.map((w) => ({
        product_id: w.id,
        name: w.name,
        unit: w.unit,
        cost_price: w.cost_price,
        qty: Math.max(10, w.min_stock * 3 - w.stock),
      }));
      state.activeNav = "purchase";
      state.purchaseTab = "create";
      renderSidebar();
      renderCurrentView();
      toast("已为您生成预警商品补货采购单");
    };
  }

  container.querySelectorAll("[data-st-pid]").forEach((inp) => {
    inp.onchange = () => {
      state.stocktakeEdits[Number(inp.dataset.stPid)] = Math.max(0, parseInt(inp.value || "0", 10));
      renderInventoryModule(container);
    };
  });

  const submitStBtn = document.getElementById("submitStocktakeBtn");
  if (submitStBtn) {
    submitStBtn.onclick = async () => {
      const adjustments = Object.entries(state.stocktakeEdits).map(([pid, actual]) => ({
        product_id: Number(pid),
        actual_stock: Number(actual),
      }));
      if (!adjustments.length) return toast("请先修改需要盘点调整的实盘数量", true);
      const res = await apiPost("/api/inventory/stocktake", {
        operator: state.operator.name,
        adjustments,
      });
      state.stocktakeEdits = {};
      await refreshCoreData();
      renderInventoryModule(container);
      toast(`盘点完成 (${res.ref_no})，共更新 ${res.changed_count} 款商品库存`);
    };
  }
}

// ==================== 6. 利润统计模块 ====================
async function renderProfitModule(container) {
  const [rep, dashForChart] = await Promise.all([
    apiGet(`/api/profit-report?days=${state.profitDays}`),
    apiGet(`/api/dashboard?store=${encodeURIComponent(state.store)}&days=${state.profitDays === 1 ? 7 : state.profitDays}`),
  ]);
  const s = rep.summary;

  container.innerHTML = `
    <div class="module-page">
      <div class="module-toolbar">
        <div class="subtabs-bar">
          ${[
            { d: 1, label: "今日实时" },
            { d: 7, label: "近 7 天" },
            { d: 30, label: "近 30 天" },
            { d: 90, label: "近 90 天" },
          ]
            .map(
              (t) => `<button type="button" class="subtab-btn ${state.profitDays === t.d ? "active" : ""}" data-pdays="${t.d}">${t.label}</button>`
            )
            .join("")}
        </div>
        <button type="button" class="btn-crimson" onclick="window.location.href='/api/export/all.xlsx?type=profit'">导出财务利润报表 (.xlsx)</button>
      </div>

      <section class="kpi-row">
        <div class="kpi-card kpi-sales">
          <div class="kpi-info"><div class="kpi-label">期间营业总收入</div><div class="kpi-value">${fmtCurrency(s.revenue)}</div><div class="kpi-sub">成交 ${s.order_count} 笔 · 客单价 ${fmtCurrency(s.avg_ticket)}</div></div>
        </div>
        <div class="kpi-card kpi-purchase">
          <div class="kpi-info"><div class="kpi-label">期间销售总成本</div><div class="kpi-value">${fmtCurrency(s.cost)}</div><div class="kpi-sub">同期采购支出 ${fmtCurrency(s.purchase_total)}</div></div>
        </div>
        <div class="kpi-card kpi-profit">
          <div class="kpi-info"><div class="kpi-label">期间毛利润总额</div><div class="kpi-value">${fmtCurrency(s.profit)}</div><div class="kpi-sub">净创利贡献</div></div>
        </div>
        <div class="kpi-card kpi-stock">
          <div class="kpi-info"><div class="kpi-label">综合销售毛利率</div><div class="kpi-value">${s.margin.toFixed(1)}%</div><div class="kpi-sub">${rep.start_date} 至 ${rep.end_date}</div></div>
        </div>
      </section>

      <div class="profit-charts-row">
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">营收与毛利走势对比</div></div>
          <div id="profitModuleTrendChart"></div>
        </div>
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">各品类毛利贡献占比</div></div>
          <div id="profitCategoryBars"></div>
        </div>
      </div>

      <div class="profit-charts-row">
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">单品毛利贡献排行榜 TOP 12</div></div>
          <table class="data-table">
            <thead><tr><th>排名</th><th>商品名称</th><th>分类</th><th>销量</th><th>销售额</th><th>贡献毛利</th></tr></thead>
            <tbody>
              ${rep.top_products
                .map(
                  (tp, i) => `
                <tr>
                  <td style="font-weight:700;color:${i < 3 ? "#C81E1E" : "#6B7280"};">#${i + 1}</td>
                  <td style="font-weight:600;">${escapeHtml(tp.product_name)}</td>
                  <td>${escapeHtml(tp.category)}</td>
                  <td>${tp.sold_qty}</td>
                  <td>${fmtCurrency(tp.revenue)}</td>
                  <td style="font-weight:700;color:#16A34A;">${fmtCurrency(tp.profit)}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">每日损益核算表</div></div>
          <div style="max-height:360px;overflow-y:auto;">
            <table class="data-table">
              <thead><tr><th>日期</th><th>单数</th><th>营业额</th><th>销售成本</th><th>毛利润</th></tr></thead>
              <tbody>
                ${rep.daily_statements
                  .map(
                    (ds) => `
                  <tr>
                    <td>${escapeHtml(ds.day)}</td>
                    <td>${ds.orders}</td>
                    <td>${fmtCurrency(ds.revenue)}</td>
                    <td>${fmtCurrency(ds.cost)}</td>
                    <td style="font-weight:700;color:#16A34A;">${fmtCurrency(ds.profit)}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  renderSalesTrendChart(document.getElementById("profitModuleTrendChart"), dashForChart.trend_series);
  renderCategoryBars(document.getElementById("profitCategoryBars"), rep.category_breakdown);

  container.querySelectorAll("[data-pdays]").forEach((btn) => {
    btn.onclick = () => {
      state.profitDays = Number(btn.dataset.pdays);
      renderProfitModule(container);
    };
  });
}

// ==================== 7. 系统设置模块 ====================
async function renderSettingsModule(container) {
  const st = await apiGet("/api/settings");
  const branchesStr = Array.isArray(st.branches) ? st.branches.join("，") : "总店，城东旗舰店，高新专卖店";

  container.innerHTML = `
    <div class="module-page">
      <div class="profit-charts-row">
        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">门店资质与收银小票参数设置</div></div>
          <form id="settingsForm" class="form-grid">
            <div class="form-field">
              <label>默认主门店名称</label>
              <input type="text" id="stStoreName" value="${escapeHtml(st.store_name || "总店")}" />
            </div>
            <div class="form-field">
              <label>门店联系电话</label>
              <input type="text" id="stPhone" value="${escapeHtml(st.store_phone || "")}" />
            </div>
            <div class="form-field">
              <label>烟草专卖零售许可证号</label>
              <input type="text" id="stTobaccoLic" value="${escapeHtml(st.tobacco_license || "")}" />
            </div>
            <div class="form-field">
              <label>食品经营许可证号</label>
              <input type="text" id="stFoodLic" value="${escapeHtml(st.food_license || "")}" />
            </div>
            <div class="form-field full">
              <label>下属连锁分店列表（用逗号分隔，顶栏可随时切换）</label>
              <input type="text" id="stBranches" value="${escapeHtml(branchesStr)}" />
            </div>
            <div class="form-field full">
              <label>门店详细地址</label>
              <input type="text" id="stAddr" value="${escapeHtml(st.store_address || "")}" />
            </div>
            <div class="form-field full">
              <label>POS 小票底部寄语</label>
              <input type="text" id="stFooter" value="${escapeHtml(st.receipt_footer || "")}" />
            </div>
            <div class="modal-foot full" style="grid-column:1/-1;">
              <button type="submit" class="btn-crimson">保存系统配置</button>
            </div>
          </form>
        </div>

        <div class="panel-card">
          <div class="panel-head"><div class="panel-title">数据备份、导出与演示环境维护</div></div>
          <div style="display:flex;flex-direction:column;gap:14px;margin-top:8px;">
            <div style="padding:14px;background:#F9FAFB;border-radius:10px;border:1px solid #E5E7EB;">
              <div style="font-weight:700;margin-bottom:4px;">导出全套经营报表 (.xlsx)</div>
              <div style="font-size:12px;color:#6B7280;margin-bottom:10px;">包含商品库存台账、销售订单流水、进货入库记录、近30日利润日报 4 张工作表。</div>
              <button type="button" class="btn-secondary" onclick="window.location.href='/api/export/all.xlsx'">立即下载全套 Excel</button>
            </div>

            <div style="padding:14px;background:#F9FAFB;border-radius:10px;border:1px solid #E5E7EB;">
              <div style="font-weight:700;margin-bottom:4px;">SQLite 数据库冷备份 (.db)</div>
              <div style="font-size:12px;color:#6B7280;margin-bottom:10px;">一键下载完整的本地持久化数据库文件，保障门店账目绝对安全。</div>
              <button type="button" class="btn-secondary" onclick="window.location.href='/api/backup.db'">下载数据库备份</button>
            </div>

            <div style="padding:14px;background:#FFF5F5;border-radius:10px;border:1px solid #FECACA;">
              <div style="font-weight:700;color:#B91C1C;margin-bottom:4px;">恢复初始演示数据</div>
              <div style="font-size:12px;color:#7F1D1D;margin-bottom:10px;">将所有商品库存、今日销售额 (¥12,860.00)、进货额与交易记录一键还原至初始演示状态。</div>
              <button type="button" class="btn-outline-red" id="resetDemoDbBtn">重置为初始演示状态</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("settingsForm").onsubmit = async (e) => {
    e.preventDefault();
    const branches = document
      .getElementById("stBranches")
      .value.split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await apiPost("/api/settings/save", {
      store_name: document.getElementById("stStoreName").value,
      store_phone: document.getElementById("stPhone").value,
      tobacco_license: document.getElementById("stTobaccoLic").value,
      food_license: document.getElementById("stFoodLic").value,
      branches: branches.length ? branches : ["总店"],
      store_address: document.getElementById("stAddr").value,
      receipt_footer: document.getElementById("stFooter").value,
    });
    await refreshCoreData();
    toast("系统设置保存成功");
  };

  document.getElementById("resetDemoDbBtn").onclick = async () => {
    if (!confirm("确定重置所有数据并恢复为初始 UX/UI 演示状态吗？")) return;
    await apiPost("/api/system/reset", {});
    state.cartInitialized = false;
    state.purInitialized = false;
    await refreshCoreData();
    seedInitialWorkbenchesIfNeeded();
    state.activeNav = "home";
    renderSidebar();
    renderCurrentView();
    toast("已恢复至初始演示状态！");
  };
}

// 启动应用
initApp().catch((err) => {
  console.error(err);
  toast("系统初始化异常: " + err.message, true);
});
