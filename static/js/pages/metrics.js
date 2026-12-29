/* metrics.js — Panel de métricas. */

// Los pocos estilos que dependen de datos viajan en data-css y se aplican por CSSOM.
new MutationObserver(() => {
  document.querySelectorAll('.mx-page [data-css]').forEach(node => {
    node.style.cssText = node.dataset.css;
    node.removeAttribute('data-css');
  });
}).observe(document.querySelector('.mx-page'), { childList: true, subtree: true });

// ============================================
// CONFIGURACIÓN DE CHART.JS
// ============================================
const chartColors = {
  primary: '#4f46e5', primaryLight: 'rgba(79, 70, 229, 0.2)',
  success: '#10b981', successLight: 'rgba(16, 185, 129, 0.2)',
  warning: '#f59e0b', warningLight: 'rgba(245, 158, 11, 0.2)',
  danger: '#ef4444',
  purple: '#8b5cf6', purpleLight: 'rgba(139, 92, 246, 0.2)',
  indigo: '#6366f1', indigoLight: 'rgba(99, 102, 241, 0.2)',
  gray: '#64748b',
  text: getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#e7eaf0',
  textMuted: getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#a8b0bf',
  border: 'rgba(255, 255, 255, 0.08)'
};

let _rawRevenue = 0;

Chart.defaults.color = chartColors.textMuted;
Chart.defaults.borderColor = chartColors.border;
Chart.defaults.font.family = 'ui-sans-serif, system-ui, -apple-system, sans-serif';

let currentPeriod = 7;
let salesChart, topProductsChart, weekdayChart, hourlyChart, comparisonChart;
let _salesOverTimeData = null;
let _topProductsData = [];
let _neverSoldData = [];
let _vendorsData = [];
let _currentChartMode = 'revenue';
let _inventoryForecastData = [];

const tablePagination = {
  vendors: { page: 1, pageSize: 5 },
  neverSold: { page: 1, pageSize: 8 },
  inventory: { page: 1, pageSize: 8 },
};

const ICONS = {
    'trending-down': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 17l-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/></svg>',
    'warning': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>',
    'success': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>',
    'info': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/></svg>'
};

// ============================================
// INICIALIZACIÓN
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  initPeriodButtons();
  initCharts();
  initChartToggle();       
  initExportButtons();     
  await loadMetricsData();
  await loadNeverSoldData(); 
});

function initPeriodButtons() {
  document.querySelectorAll('.period-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPeriod = parseInt(btn.dataset.period);
      await loadMetricsData();
    });
  });

  document.getElementById('apply-range')?.addEventListener('click', async () => {
    const from = document.getElementById('date-from').value;
    const to = document.getElementById('date-to').value;
    if (from && to) await loadMetricsData(from, to);
  });
}

function initChartToggle() {
  document.querySelectorAll('.chart-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chart-toggle').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _currentChartMode = btn.dataset.chart; 
      applySalesChartMode();
    });
  });
}

function applySalesChartMode() {
  if (!salesChart || !_salesOverTimeData) return;
  if (_currentChartMode === 'revenue') {
    salesChart.data.datasets[0].data   = _salesOverTimeData.revenue;
    salesChart.data.datasets[0].label  = 'Cobros';
    salesChart.data.datasets[0].borderColor     = chartColors.success;
    salesChart.data.datasets[0].backgroundColor = chartColors.successLight;
    salesChart.options.scales.y.ticks.callback  = (v) => formatCurrency(v, true);
  } else {
    salesChart.data.datasets[0].data   = _salesOverTimeData.count || _salesOverTimeData.sales || [];
    salesChart.data.datasets[0].label  = 'Cantidad de ventas';
    salesChart.data.datasets[0].borderColor     = chartColors.indigo;
    salesChart.data.datasets[0].backgroundColor = chartColors.indigoLight;
    salesChart.options.scales.y.ticks.callback  = (v) => formatNumber(v);
  }
  const values = salesChart.data.datasets[0].data;
  salesChart.data.datasets[1].label = _currentChartMode === 'revenue' ? 'Media móvil de cobros' : 'Media móvil de ventas';
  salesChart.data.datasets[1].data = _currentChartMode === 'revenue'
    ? (_salesOverTimeData.trendRevenue || computeTrendLine(values))
    : (_salesOverTimeData.trendCount || computeTrendLine(values));
  salesChart.update();
}

async function loadMetricsData(dateFrom = null, dateTo = null) {
  try {
    let url = `/api/metrics?period=${currentPeriod}`;
    if (dateFrom && dateTo) url = `/api/metrics?from=${dateFrom}&to=${dateTo}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Error al cargar métricas');
    const data = await response.json();

    updateKPIs(data.kpis, data.vendors);
    updateProjection(data.projection);       
    updateCharts(data);
    updateTables(data.topProducts);
    updateAlerts(data.alerts);
    updateInsights(data.insights, data);     
    updateHeatmap(data.heatmap);
    updateInventoryForecast(data.inventoryForecast);
    updateVendorsTable(data.vendors);
    updateDebtorsTable(data.debtors);
  } catch (error) {
    console.error('Error cargando métricas:', error);
    if(typeof Notify !== 'undefined') Notify.error('Error al cargar las métricas');
  }
}

async function loadNeverSoldData() {
  try {
    const response = await fetch('/api/never-sold');
    if (!response.ok) return;
    const data = await response.json();
    _neverSoldData = data.products || [];
    updateNeverSoldTable(_neverSoldData);
  } catch (error) {
    console.error('Error cargando productos nunca vendidos:', error);
  }
}

function updateKPIs(kpis, vendors = []) {
  if (!kpis) return;
  _rawRevenue = kpis.revenue || 0;
  document.getElementById('kpi-revenue').textContent    = formatCurrency(_rawRevenue);
  document.getElementById('kpi-sales').textContent      = formatNumber(kpis.totalSales || 0);
  document.getElementById('kpi-avg-ticket').textContent = formatCurrency(kpis.avgTicket || 0);
  document.getElementById('kpi-units').textContent      = formatNumber(kpis.unitsSold || 0);
  document.getElementById('kpi-debt').textContent       = formatCurrency(kpis.outstandingDebt || 0);
  document.getElementById('kpi-debtors-count').textContent = `${formatNumber(kpis.debtorsCount || 0)} cliente${(kpis.debtorsCount || 0) === 1 ? '' : 's'}`;
  updateChangeIndicator('kpi-revenue-change', kpis.revenueChange);
  updateChangeIndicator('kpi-sales-change',   kpis.salesChange);
  updateChangeIndicator('kpi-ticket-change',  kpis.ticketChange);
  updateChangeIndicator('kpi-units-change',   kpis.unitsChange);

  if (vendors && vendors.length > 0) {
    document.getElementById('kpi-top-vendor').textContent    = vendors[0].name;
    document.getElementById('kpi-vendor-revenue').textContent = formatCurrency(vendors[0].revenue);
  } else {
    document.getElementById('kpi-top-vendor').textContent    = '—';
    document.getElementById('kpi-vendor-revenue').textContent = '$0.00';
  }
}

function updateChangeIndicator(elementId, change) {
  const el = document.getElementById(elementId);
  if (!el || change === undefined) return;
  const isPositive = change > 0;
  const isNeutral  = change === 0;
  el.className = `kpi-change ${isPositive ? 'positive' : isNeutral ? 'neutral' : 'negative'}`;
  el.querySelector('.change-icon').textContent  = isPositive ? '↑' : isNeutral ? '→' : '↓';
  el.querySelector('.change-value').textContent = `${Math.abs(change).toFixed(1)}%`;
}

function updateProjection(projection) {
  const now         = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysElapsed = now.getDate();
  let revenueThisMonth, projected;

  if (projection) {
    revenueThisMonth = projection.revenueThisMonth;
    projected        = projection.projectedRevenue || (revenueThisMonth / daysElapsed) * daysInMonth;
  } else {
    revenueThisMonth = _rawRevenue;
    projected        = daysElapsed > 0 ? (_rawRevenue / daysElapsed) * daysInMonth : 0;
  }

  const progressPct = Math.min(100, (daysElapsed / daysInMonth) * 100).toFixed(1);

  document.getElementById('kpi-projection').textContent    = formatCurrency(projected);
  document.getElementById('kpi-days-elapsed').textContent  = daysElapsed;
  document.getElementById('kpi-days-total').textContent    = daysInMonth;
  document.getElementById('kpi-month-progress').style.width = progressPct + '%';

  const label = document.getElementById('kpi-projection-label');
  if (projected > revenueThisMonth) {
    label.textContent = `+${formatCurrency(projected - revenueThisMonth, true)} sobre lo actual`;
    label.style.color = 'var(--success)';
  } else {
    label.textContent = 'A este ritmo...';
    label.style.color = 'var(--text-muted)';
  }
}

// Inicialización general de gráficos
function initCharts() {
  const salesCtx = document.getElementById('salesChart')?.getContext('2d');
  if (salesCtx) {
    salesChart = new Chart(salesCtx, {
      type: 'line',
      data: { labels: [], datasets: [
          { label: 'Cobros', data: [], borderColor: chartColors.success, backgroundColor: chartColors.successLight, fill: true, tension: 0.4, pointRadius: 4 },
          { label: 'Media móvil de cobros', data: [], borderColor: '#ff6b6b', borderDash: [5, 5], borderWidth: 2, fill: false, tension: 0, pointRadius: 0, type: 'line' }
      ]},
      options: {
        responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: true, position: 'top' },
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)', padding: 12, cornerRadius: 8,
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${_currentChartMode === 'revenue' ? formatCurrency(ctx.parsed.y) : formatNumber(ctx.parsed.y) + ' ventas'}` }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { callback: (val) => formatCurrency(val, true) } }
        }
      }
    });
  }

  const topCtx = document.getElementById('topProductsChart')?.getContext('2d');
  if (topCtx) {
    topProductsChart = new Chart(topCtx, {
      type: 'bar',
      data: {
        labels: [],
        datasets: [{
          label: 'Unidades vendidas', data: [], borderRadius: 6,
          backgroundColor: [ chartColors.primary, chartColors.success, chartColors.purple, chartColors.warning, '#06b6d4', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16' ]
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: { legend: { display: false }, tooltip: { backgroundColor: 'rgba(17, 24, 39, 0.95)', padding: 12, cornerRadius: 8 } },
        scales: { x: { beginAtZero: true, grid: { display: false } }, y: { grid: { display: false } } }
      }
    });
  }

  const weekdayCtx = document.getElementById('weekdayChart')?.getContext('2d');
  if (weekdayCtx) {
    weekdayChart = new Chart(weekdayCtx, {
      type: 'bar',
      data: { labels: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], datasets: [{ label: 'Ventas', data: [0,0,0,0,0,0,0], backgroundColor: chartColors.primaryLight, borderColor: chartColors.primary, borderWidth: 2, borderRadius: 8 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }
    });
  }

  const hourlyCtx = document.getElementById('hourlyChart')?.getContext('2d');
  if (hourlyCtx) {
    hourlyChart = new Chart(hourlyCtx, {
      type: 'line',
      data: { labels: Array.from({length: 24}, (_, i) => `${i}:00`), datasets: [{ label: 'Ventas', data: new Array(24).fill(0), borderColor: chartColors.purple, backgroundColor: chartColors.purpleLight, fill: true, tension: 0.4, pointRadius: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }
    });
  }

  const compCtx = document.getElementById('comparisonChart')?.getContext('2d');
  if (compCtx) {
    comparisonChart = new Chart(compCtx, {
      type: 'bar',
      data: { labels: [], datasets: [
          { label: 'Este mes', data: [], backgroundColor: 'rgba(16, 185, 129, 0.7)', borderColor: chartColors.success, borderWidth: 1, borderRadius: 4 },
          { label: 'Mes anterior', data: [], backgroundColor: 'rgba(100, 116, 139, 0.35)', borderColor: chartColors.gray, borderWidth: 1, borderRadius: 4 }
      ]},
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: true, position: 'top', labels: { usePointStyle: true, padding: 16 } },
          tooltip: { backgroundColor: 'rgba(17, 24, 39, 0.95)', padding: 12, cornerRadius: 8, callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}` } }
        },
        scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, font: { size: 11 } } }, y: { beginAtZero: true, ticks: { callback: (v) => formatCurrency(v, true) } } }
      }
    });
  }
}

function updateCharts(data) {
  if (!data) return;
  if (salesChart && data.salesOverTime) {
    _salesOverTimeData = {
      ...data.salesOverTime,
      trendRevenue: data.trendLine?.revenue || [],
      trendCount: data.trendLine?.count || [],
    };
    salesChart.data.labels = data.salesOverTime.labels;
    applySalesChartMode(); 
  }
  if (topProductsChart && data.topProducts) {
    const top10 = data.topProducts.slice(0, 10);
    topProductsChart.data.labels = top10.map(p => truncateText(p.name, 20));
    topProductsChart.data.datasets[0].data = top10.map(p => p.units);
    topProductsChart.update();
  }
  if (weekdayChart && data.salesByWeekday) {
    weekdayChart.data.datasets[0].data = data.salesByWeekday;
    weekdayChart.update();
  }
  if (hourlyChart && data.salesByHour) {
    hourlyChart.data.datasets[0].data = data.salesByHour;
    hourlyChart.update();
  }
  if (comparisonChart && data.comparison) {
    const comp = data.comparison;
    if (comp.dailyLabels) {
      comparisonChart.data.labels = comp.dailyLabels;
      comparisonChart.data.datasets[0].data = comp.currentMonth;
      comparisonChart.data.datasets[1].data = comp.previousMonth;
    } else {
      comparisonChart.data.labels = ['Este período', 'Período anterior'];
      comparisonChart.data.datasets[0].data = [comp.current, 0];
      comparisonChart.data.datasets[1].data = [0, comp.previous];
    }
    comparisonChart.update();
  }
}

function updateTables(products) {
  _topProductsData = products || []; 
  const tbody = document.getElementById('top-products-table');
  if (!tbody || !products) return;

  const totalRevenue = products.reduce((sum, p) => sum + (p.revenue || 0), 0);
  tbody.innerHTML = products.slice(0, 10).map((product, index) => {
    const pct = totalRevenue > 0 ? ((product.revenue / totalRevenue) * 100).toFixed(1) : 0;
    return `
      <tr class="mx-s110">
        <td class="mx-s111">${index + 1}</td>
        <td class="mx-s112">
          <div class="mx-s113">${escapeHtml(product.name)}</div>
          <div class="mx-s114">${product.sku || 'Sin SKU'}</div>
        </td>
        <td class="mx-s115">${formatNumber(product.units)}</td>
        <td class="mx-s116">${formatCurrency(product.revenue)}</td>
        <td class="mx-s117">
          <div class="mx-s118">
            <div class="mx-s119">
              <div data-css="width: ${pct}%; height: 100%; background: var(--brand); border-radius: 3px;"></div>
            </div>
            <span class="mx-s120">${pct}%</span>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function updateVendorsTable(vendors) {
  _vendorsData = vendors || [];
  const tbody = document.getElementById('vendors-ranking-table');
  renderPagedTable({
    container: tbody,
    data: _vendorsData,
    state: tablePagination.vendors,
    emptyMessage: 'Sin datos de vendedores',
    renderRow: (vendor, index) => {
      const changeColor = vendor.revenueChange > 0 ? 'var(--success)' : vendor.revenueChange < 0 ? 'var(--danger)' : 'var(--text-muted)';
      const changeIcon = vendor.revenueChange > 0 ? '↑' : vendor.revenueChange < 0 ? '↓' : '→';
      return `
        <tr class="mx-s110">
          <td class="mx-s111">${index + 1}</td>
          <td class="mx-s121">${escapeHtml(vendor.name)}</td>
          <td class="mx-s115">${formatNumber(vendor.salesCount)}</td>
          <td class="mx-s116">${formatCurrency(vendor.revenue)}</td>
          <td class="mx-s115">${formatCurrency(vendor.avgTicket)}</td>
          <td data-css="padding: 0.75rem; text-align: center; color: ${changeColor}; font-weight: 600;">
            ${changeIcon} ${Math.abs(vendor.revenueChange).toFixed(1)}%
          </td>
        </tr>
      `;
    },
    paginationPrefix: 'vendors',
  });
}

function updateNeverSoldTable(products) {
  const tbody = document.getElementById('never-sold-table');
  const badge = document.getElementById('never-sold-badge');
  _neverSoldData = products || [];
  if (!tbody) return;

  badge.textContent = `${_neverSoldData.length} producto${_neverSoldData.length !== 1 ? 's' : ''}`;
  const totalCapital = _neverSoldData.reduce((sum, p) => sum + (p.stock * p.price), 0);
  document.getElementById('never-sold-total-capital').textContent = formatCurrency(totalCapital);

  renderPagedTable({
    container: tbody,
    data: _neverSoldData,
    state: tablePagination.neverSold,
    emptyMessage: '¡Todos los productos tienen al menos una venta!',
    renderRow: (p) => {
      const capital = p.stock * p.price;
      return `
        <tr class="mx-s110">
          <td class="mx-s112">
            <div class="mx-s113">${escapeHtml(p.name)}</div>
            ${p.category ? `<div class="mx-s114">${escapeHtml(p.category)}</div>` : ''}
          </td>
          <td class="mx-s122">${escapeHtml(p.sku || '—')}</td>
          <td class="mx-s123">${formatNumber(p.stock)}</td>
          <td class="mx-s115">${formatCurrency(p.price)}</td>
          <td class="mx-s124">${formatCurrency(capital)}</td>
          <td class="mx-s125">
            <a href="/product_management?id=${p.id}" class="mx-s126 btn btn-ghost">Ver</a>
          </td>
        </tr>
      `;
    },
    paginationPrefix: 'never-sold',
  });
}

function updateAlerts(alerts) {
  if (!alerts) return;
  document.getElementById('out-of-stock-count').textContent = alerts.outOfStock  || 0;
  document.getElementById('low-stock-count').textContent    = alerts.lowStock    || 0;
  document.getElementById('no-movement-count').textContent  = alerts.noMovement  || 0;
}

function updateInsights(insights, fullData) {
  if (!insights) return;
  document.getElementById('insight-best-day').textContent = insights.bestDay ? `${insights.bestDay.name} con ${formatCurrency(insights.bestDay.revenue)} cobrados` : 'Sin datos suficientes';
  document.getElementById('insight-peak-hour').textContent = insights.peakHour != null ? `${insights.peakHour}:00 - ${insights.peakHour + 1}:00 es tu hora pico` : 'Sin datos suficientes';
  document.getElementById('insight-top-product').textContent = insights.topProduct ? `"${insights.topProduct.name}" (${insights.topProduct.units} uds.)` : 'Sin datos suficientes';
  document.getElementById('insight-trend').textContent = insights.trend || 'Necesitás más datos';
  renderSmartAlerts(fullData);
}

function updateDebtorsTable(debtorsData) {
  const tbody = document.getElementById('debtors-table');
  const total = document.getElementById('debtors-total');
  const count = document.getElementById('debtors-count');
  if (!tbody || !total || !count) return;

  const summary = debtorsData?.summary || {};
  const items = debtorsData?.items || [];
  const debtorCount = summary.count || items.length || 0;
  total.textContent = formatCurrency(summary.totalDebt || 0);
  count.textContent = `${formatNumber(debtorCount)} cliente${debtorCount === 1 ? '' : 's'}`;

  if (!items.length) {
    tbody.innerHTML = `<tr class="mx-s65"><td class="mx-s127" colspan="5">No hay clientes con deuda pendiente</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((customer) => {
    const limit = customer.creditLimit ?? customer.credit_limit ?? 0;
    const balance = customer.balance || 0;
    const usage = limit > 0 ? Math.min(100, (balance / limit) * 100) : null;
    return `
      <tr class="mx-s110">
        <td class="mx-s121">${escapeHtml(customer.name)}</td>
        <td class="mx-s128">${escapeHtml(customer.phone || '—')}</td>
        <td class="mx-s115">${limit ? formatCurrency(limit) : '—'}</td>
        <td class="mx-s129">${formatCurrency(balance)}</td>
        <td class="mx-s130">${usage === null ? 'Sin límite' : `${usage.toFixed(1)}%`}</td>
      </tr>
    `;
  }).join('');
}

function renderSmartAlerts(data) {
  const container = document.getElementById('smart-alerts-container');
  if (!container) return;
  const alerts = [];

  if (data?.salesOverTime?.revenue && data.salesOverTime.revenue.length >= 7) {
    const rev = data.salesOverTime.revenue, last7 = rev.slice(-7), avg7 = last7.reduce((a, b) => a + b, 0) / last7.length;
    const last3 = rev.slice(-3), avg3 = last3.reduce((a, b) => a + b, 0) / last3.length;
    if (avg7 > 0) {
      const drop = ((avg7 - avg3) / avg7) * 100;
      if (drop >= 10) alerts.push({ type: 'warning', icon: 'trending-down', title: `Caída del ${drop.toFixed(1)}% (últimos 3 días)`, text: `Promedio diario de ${formatCurrency(avg3)} vs ${formatCurrency(avg7)} semanal.` });
    }
  }

  if (data?.salesOverTime?.revenue && data.salesOverTime.revenue.length >= 2) {
    const rev = data.salesOverTime.revenue, todayVal = rev[rev.length - 1];
    const prevAvg = rev.slice(0, -1).reduce((a, b) => a + b, 0) / (rev.length - 1);
    if (prevAvg > 0 && todayVal < prevAvg * 0.85) {
      const pctBelow = (((prevAvg - todayVal) / prevAvg) * 100).toFixed(1);
      alerts.push({ type: 'info', icon: 'info', title: `Día lento: ${pctBelow}% bajo el promedio`, text: `Llevas ${formatCurrency(todayVal)}, el promedio es ${formatCurrency(prevAvg)}.` });
    }
  }

  if (data?.projection && data.projection.projectedRevenue && data.projection.previousMonthRevenue) {
    const { projectedRevenue, previousMonthRevenue } = data.projection;
    if (projectedRevenue > previousMonthRevenue * 1.1) {
      const growth = (((projectedRevenue - previousMonthRevenue) / previousMonthRevenue) * 100).toFixed(1);
      alerts.push({ type: 'success', icon: 'success', title: `¡Mes récord! +${growth}%`, text: `Proyección de ${formatCurrency(projectedRevenue)} vs ${formatCurrency(previousMonthRevenue)} anterior.` });
    }
  }

  if (alerts.length === 0) { container.innerHTML = ''; return; }

  const colorMap = {
    warning: { bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', color: 'var(--warning)' },
    info:    { bg: 'rgba(99,102,241,0.08)',  border: 'rgba(99,102,241,0.25)',  color: '#6366f1' },
    success: { bg: 'rgba(16,185,129,0.08)',  border: 'rgba(16,185,129,0.25)', color: 'var(--success)' },
  };

  container.innerHTML = alerts.map(a => {
    const c = colorMap[a.type] || colorMap.info;
    return `<div data-css="display: flex; gap: 0.75rem; align-items: flex-start; padding: 0.75rem 1rem; background: ${c.bg}; border: 1px solid ${c.border}; border-radius: 8px; animation: fadeIn 0.3s ease;">
      <span data-css="flex-shrink: 0; display:flex; align-items:center; width:20px; height:20px; color: ${c.color};">
          ${ICONS[a.icon] || ICONS['info']}
      </span>
      <div><p data-css="margin: 0 0 0.2rem 0; font-weight: 600; font-size: 0.9rem; color: ${c.color};">${a.title}</p><p class="mx-s131">${a.text}</p></div>
    </div>`;
  }).join('');
}

function updateHeatmap(heatmapData) {
  if (!heatmapData || !heatmapData.data) return;
  const container = document.getElementById('heatmapContainer');
  const data = heatmapData.data, days = heatmapData.days, maxValue = Math.max(...data.flat(), 1);

  let html = '<div class="mx-s132"><div class="mx-s133">';
  html += `<div class="mx-s134">Ventas</div><div class="mx-s135"><div class="mx-s136"><div class="mx-s137"></div><span>Baja</span></div><div class="mx-s136"><div class="mx-s138"></div><span>Alta</span></div></div></div>`;
  html += '<div class="mx-s135"><div class="mx-s139"><div class="mx-s140"></div>';
  for (let h = 0; h < 24; h++) html += `<div class="mx-s141">${h%3===0?`${h}h`:''}</div>`;
  html += '</div>';
  for (let day = 0; day < 7; day++) {
    html += `<div class="mx-s142"><div class="mx-s143">${days[day]}</div>`;
    for (let hour = 0; hour < 24; hour++) {
      const val = data[day][hour], intensity = val / maxValue;
      html += `<div data-css="width: 20px; height: 20px; background: rgba(79, 70, 229, ${Math.max(0.08, intensity)}); border-radius: 3px; border: 1px solid var(--border);" title="${days[day]} ${hour}:00 — ${val} ventas"></div>`;
    }
    html += '</div>';
  }
  html += '</div></div>';
  container.innerHTML = html;
}

function updateInventoryForecast(forecast) {
  const tbody = document.getElementById('inventory-forecast-table');
  _inventoryForecastData = forecast || [];
  if (!tbody) return;

  renderPagedTable({
    container: tbody,
    data: _inventoryForecastData,
    state: tablePagination.inventory,
    emptyMessage: 'No hay productos con ventas en este período',
    renderRow: (item) => {
      const sc = item.status === 'danger' ? 'var(--danger)' : item.status === 'warning' ? 'var(--warning)' : 'var(--success)';
      const st = item.status === 'danger' ? '🔴 Crítico' : item.status === 'warning' ? '🟡 Bajo' : '🟢 Normal';
      return `<tr class="mx-s110">
        <td class="mx-s112"><div class="mx-s113">${escapeHtml(item.name)}</div><div class="mx-s114">${escapeHtml(item.sku)}</div></td>
        <td class="mx-s123">${formatNumber(item.currentStock)}<div class="mx-s144">/${formatNumber(item.minStock)}</div></td>
        <td class="mx-s115">${formatNumber(item.dailyAverage)} ud/día</td>
        <td data-css="padding: 0.75rem; text-align: center; font-family: monospace; font-weight: 600; color: ${sc};">${item.daysRemaining !== null ? `${item.daysRemaining} días` : 'Sin datos'}</td>
        <td class="mx-s145">${item.rotation}x</td>
        <td class="mx-s125"><span data-css="display:inline-block;padding:0.3rem 0.6rem;border-radius:4px;background:${sc}22;color:${sc};font-size:0.75rem;font-weight:600;">${st}</span></td>
      </tr>`;
    },
    paginationPrefix: 'inventory',
  });
}

function renderPagedTable({ container, data, state, emptyMessage, renderRow, paginationPrefix }) {
  const pagination = document.getElementById(`${paginationPrefix}-pagination`);
  const infoEl = document.getElementById(`${paginationPrefix}-pagination-info`);
  const pagesEl = document.getElementById(`${paginationPrefix}-pages`);

  const totalItems = Array.isArray(data) ? data.length : 0;
  const pageSize = state.pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  state.page = Math.min(state.page, totalPages);
  const start = totalItems === 0 ? 0 : (state.page - 1) * pageSize;
  const end = Math.min(start + pageSize, totalItems);

  if (!container) return;

  if (totalItems === 0) {
    container.innerHTML = `<tr class="mx-s65"><td class="mx-s66" colspan="6">${emptyMessage}</td></tr>`;
  } else {
    container.innerHTML = data.slice(start, end).map((item, index) => renderRow(item, start + index)).join('');
  }

  if (pagination && infoEl && pagesEl) {
    const show = totalItems > pageSize;
    pagination.style.display = show ? 'flex' : 'none';
    if (show) {
      infoEl.textContent = `Mostrando ${start + 1}–${end} de ${totalItems} registros`;
      Stockly.ui.pagination(pagesEl, state.page, totalPages, next => {
        state.page = next;
        renderPagedTable({ container, data, state, emptyMessage, renderRow, paginationPrefix });
      });
    }
  }
}


function initExportButtons() {
  document.getElementById('export-products')?.addEventListener('click', () => {
    if (!_topProductsData || _topProductsData.length === 0) return typeof Notify !== 'undefined' && Notify.warning('No hay datos');
    const totalRevenue = _topProductsData.reduce((s, p) => s + (p.revenue || 0), 0);
    downloadCSV([
      ['#', 'Producto', 'SKU', 'Unidades Vendidas', 'Valor vendido (ARS)', '% del Total'],
      ..._topProductsData.slice(0, 10).map((p, i) => [ i + 1, `"${(p.name || '').replace(/"/g, '""')}"`, `"${(p.sku || '').replace(/"/g, '""')}"`, p.units || 0, (p.revenue || 0).toFixed(2), totalRevenue > 0 ? (((p.revenue / totalRevenue) * 100).toFixed(2) + '%') : '0%' ])
    ], `productos_rentables_${new Date().toISOString().slice(0, 10)}.csv`);
  });

  document.getElementById('export-never-sold')?.addEventListener('click', () => {
    if (!_neverSoldData || _neverSoldData.length === 0) return typeof Notify !== 'undefined' && Notify.info('No hay datos');
    downloadCSV([
      ['Producto', 'SKU', 'Categoría', 'Stock', 'Precio Unitario (ARS)', 'Capital Inmovilizado (ARS)'],
      ..._neverSoldData.map(p => [ `"${(p.name || '').replace(/"/g, '""')}"`, `"${(p.sku || '').replace(/"/g, '""')}"`, `"${(p.category || '').replace(/"/g, '""')}"`, p.stock || 0, (p.price || 0).toFixed(2), ((p.stock || 0) * (p.price || 0)).toFixed(2) ])
    ], `productos_sin_ventas_${new Date().toISOString().slice(0, 10)}.csv`);
  });
}

function downloadCSV(rows, filename) {
  if(window.CSVExporter) {
    window.CSVExporter.exportFromArray(rows, filename).then(() => { if (typeof Notify !== 'undefined') Notify.success('CSV exportado'); }).catch(err => { if (typeof Notify !== 'undefined') Notify.error('Error: ' + err.message); });
  } else {
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI("data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n")));
    link.setAttribute("download", filename); document.body.appendChild(link); link.click(); document.body.removeChild(link);
  }
}

function computeTrendLine(values) {
  if (!values || values.length < 2) return [];
  const n = values.length, xMean = (n - 1) / 2, yMean = values.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (i - xMean) * (values[i] - yMean); den += (i - xMean) ** 2; }
  const slope = den !== 0 ? num / den : 0, intercept = yMean - slope * xMean;
  return values.map((_, i) => parseFloat((slope * i + intercept).toFixed(2)));
}

function formatCurrency(value, short = false) {
  if (short || Math.abs(value) >= 1000) {
    return '$\u00A0' + formatCompactNumber(value);
  }
  return new Intl.NumberFormat('es-AR', { 
    style: 'currency', 
    currency: 'ARS',
    maximumFractionDigits: 2
  }).format(value);
}

function formatCompactNumber(value) {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000000) return sign + trimTrailingZero(abs / 1000000) + 'M';
  if (abs >= 1000) return sign + trimTrailingZero(abs / 1000) + 'k';
  return sign + abs.toFixed(2);
}

function trimTrailingZero(num) {
  return num % 1 === 0 ? num.toFixed(0) : num.toFixed(1);
}

function formatNumber(value) {
  const useCompact = Math.abs(value) >= 1000000;
  return new Intl.NumberFormat('es-AR', {
    notation: useCompact ? "compact" : "standard",
    maximumFractionDigits: useCompact ? 1 : 0
  }).format(value);
}

function truncateText(text, maxLength) { return (!text) ? '' : text.length > maxLength ? text.substring(0, maxLength) + '...' : text; }
const styleAnim = document.createElement('style');
styleAnim.textContent = `@keyframes fadeIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }`;
document.head.appendChild(styleAnim);
