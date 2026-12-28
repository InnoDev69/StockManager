/**
 * sales.js — Historial de ventas.
 * Filtros en cliente, paginación, detalle modal, impresión de ticket y CSV.
 */
(function () {
  'use strict';

  const http = Stockly.core.http;
  const validator = Stockly.core.validator;
  const format = Stockly.core.format;
  const toast = Stockly.ui.toast;
  const openModal = Stockly.ui.modal;

  function $(id) { return document.getElementById(id); }

  /* ── Pagination renderer ─────────────────────────────── */
  function renderPagination(container, current, total, onPage) {
    if (total <= 1) { container.innerHTML = ''; return; }

    let pages = [];
    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);
      if (current > 3) pages.push('...');
      for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
      if (current < total - 2) pages.push('...');
      pages.push(total);
    }

    let html = '<button class="pg-btn" ' + (current === 1 ? 'disabled' : 'data-pg="' + (current - 1) + '"') + ' title="Anterior">' +
      '<svg class="pg-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7"/></svg>' +
      '</button>';

    pages.forEach(p => {
      if (p === '...') {
        html += '<span class="pg-ellipsis">…</span>';
      } else {
        html += '<button class="pg-btn' + (p === current ? ' active' : '') + '" data-pg="' + p + '">' + p + '</button>';
      }
    });

    html += '<button class="pg-btn" ' + (current === total ? 'disabled' : 'data-pg="' + (current + 1) + '"') + ' title="Siguiente">' +
      '<svg class="pg-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/></svg>' +
      '</button>';

    container.innerHTML = html;
    container.onclick = function (e) {
      const btn = e.target.closest('.pg-btn[data-pg]');
      if (!btn || btn.disabled) return;
      const pg = parseInt(btn.dataset.pg);
      if (pg >= 1 && pg <= total) onPage(pg);
    };
  }

  /* ── Detail modal ────────────────────────────────────── */
  let detailProducts = [];
  let detailPage = 1;
  let detailPageSize = 5;
  let activeSaleModal = null;

  function renderDetailTable() {
    const tbody = $('detailTableBody');
    const infoEl = $('detail-page-info');
    const counterEl = $('detail-page-counter');
    const paginEl = $('detail-pagination');
    const buttonsEl = $('detail-page-buttons');

    const total = detailProducts.length;
    const totalPages = Math.ceil(total / detailPageSize) || 1;
    if (detailPage > totalPages) detailPage = totalPages;
    if (detailPage < 1) detailPage = 1;

    const start = (detailPage - 1) * detailPageSize;
    const end = Math.min(start + detailPageSize, total);
    const slice = detailProducts.slice(start, end);

    infoEl.textContent = total > detailPageSize ? (start + 1) + '–' + end + ' de ' + total : total + ' productos';
    counterEl.textContent = 'Pág. ' + detailPage + ' / ' + totalPages;

    tbody.innerHTML = '';
    slice.forEach(function (p) {
      const subtotal = (Number(p.quantity) * Number(p.price)).toFixed(2);
      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + format.escapeHtml(p.name) + '</td>' +
        '<td class="sh-td--num">' + format.formatQuantity(p.quantity, p.sale_unit) + '</td>' +
        '<td class="sh-td--num">' + format.formatPrice(p.price, p.sale_unit) + '</td>' +
        '<td class="sh-td--num sh-td--total">$' + subtotal + '</td>';
      tbody.appendChild(tr);
    });

    paginEl.classList.toggle('hidden', totalPages <= 1);
    if (totalPages > 1) renderPagination(buttonsEl, detailPage, totalPages, function (pg) { detailPage = pg; renderDetailTable(); });
  }

  function restoreSaleModalNodes() {
    const staging = $('saleModalStaging');
    if (!staging) return;
    const titleNode = $('saleModalTitle');
    const bodyNode = $('saleModalBody');
    const footerNode = $('saleModalFooter');
    if (titleNode) staging.appendChild(titleNode);
    if (bodyNode) staging.appendChild(bodyNode);
    if (footerNode) staging.appendChild(footerNode);
  }

  function openSaleModal() {
    if (activeSaleModal) return;
    const titleNode = $('saleModalTitle');
    const bodyNode = $('saleModalBody');
    const footerNode = $('saleModalFooter');

    activeSaleModal = openModal({
      id: 'saleModal',
      className: 'sh-modal',
      title: titleNode,
      content: bodyNode,
      footer: footerNode,
      onClose: function () {
        activeSaleModal = null;
        restoreSaleModalNodes();
      }
    });
  }

  /* ── Clock ───────────────────────────────────────────── */
  function updateClock() {
    const now = new Date();
    const el = $('current-time');
    if (el) el.textContent = now.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + ' — ' +
      now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  updateClock();
  setInterval(updateClock, 1000);

  /* ── Filtros y paginación (en el navegador) ──────────── */
  const rows = Array.from(document.querySelectorAll('#salesTableBody .sale-row'));
  let filtered = rows;
  let page = 1;

  const isoDay = date => date.toLocaleDateString('sv-SE'); // AAAA-MM-DD local

  function rangeDates(range) {
    const now = new Date();
    if (range === 'all') return ['', ''];
    const from = new Date(now);
    if (range === 'week') from.setDate(now.getDate() - 6);
    if (range === 'month') from.setDate(1);
    return [isoDay(from), isoDay(now)];
  }

  function inDates(row, from, to) {
    const day = row.dataset.date.slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  }

  function render() {
    const size = Number($('sales-page-size').value);
    const total = filtered.length;
    const pages = Math.ceil(total / size) || 1;
    page = Math.min(page, pages);
    const start = (page - 1) * size;
    const visible = new Set(filtered.slice(start, start + size));
    rows.forEach(row => row.classList.toggle('hidden', !visible.has(row)));

    $('empty-sales-row').classList.toggle('hidden', total > 0);
    $('sales-page-info').classList.toggle('hidden', total === 0);
    $('sales-pagesize-wrap').classList.toggle('hidden', total === 0);
    $('sales-from').textContent = start + 1;
    $('sales-to').textContent = Math.min(start + size, total);
    $('sales-total').textContent = total;
    $('sales-pagination').classList.toggle('hidden', pages <= 1);
    renderPagination($('sales-page-buttons'), page, pages, function (next) { page = next; render(); });
  }

  function applyFilters() {
    const from = $('dateFrom').value;
    const to = $('dateTo').value;
    const range = validator.validateDateRange(from, to);
    if (range.error) {
      toast.warning(range.error);
      return;
    }
    const product = $('productFilter').value.trim().toLowerCase();
    const vendor = $('vendedorFilter').value.trim().toLowerCase();
    filtered = rows.filter(row => inDates(row, from, to) &&
      row.dataset.products.toLowerCase().includes(product) &&
      row.dataset.vendor.toLowerCase().includes(vendor));

    const sum = key => filtered.reduce((acc, row) => acc + (Number(row.dataset[key]) || 0), 0);
    $('totalSales').textContent = '$' + sum('total').toFixed(2);
    $('totalTransactions').textContent = filtered.length;
    $('totalProducts').textContent = Math.round(sum('qty') * 1000) / 1000;

    // El período activo es el que coincide con las fechas elegidas
    document.querySelectorAll('.sx-chip').forEach(chip => {
      const [a, b] = rangeDates(chip.dataset.range);
      chip.setAttribute('aria-pressed', String(a === from && b === to));
    });
    page = 1;
    render();
  }

  document.querySelectorAll('.sx-chip').forEach(chip => {
    const [from, to] = rangeDates(chip.dataset.range);
    chip.querySelector('b').textContent = rows.filter(row => inDates(row, from, to)).length;
    chip.addEventListener('click', () => {
      [$('dateFrom').value, $('dateTo').value] = rangeDates(chip.dataset.range);
      applyFilters();
    });
  });

  $('filterForm').addEventListener('submit', e => { e.preventDefault(); applyFilters(); });
  ['productFilter', 'vendedorFilter'].forEach(id => $(id).addEventListener('input', applyFilters));
  ['dateFrom', 'dateTo'].forEach(id => $(id).addEventListener('change', applyFilters));
  $('sales-page-size').addEventListener('change', () => { page = 1; render(); });
  $('salesTableBody').addEventListener('click', e => {
    if (e.target.closest('a, button')) return;
    const row = e.target.closest('.sale-row');
    if (row) window.viewSaleDetail(Number(row.dataset.id));
  });

  window.clearFilters = function () {
    $('filterForm').reset();
    applyFilters();
  };

  applyFilters();

  /* ── View detail ─────────────────────────────────────── */
  window.viewSaleDetail = async function (saleId) {
    try {
      const data = await http.get('/api/sales/' + saleId);

      $('modalSaleId').textContent = '#' + data.id;
      $('detailDate').textContent = format.formatDate(data.date);
      $('detailId').textContent = data.id;
      $('detailTotal').textContent = '$' + Number(data.total).toFixed(2);
      $('detailVendedor').textContent = data.vendedor || '—';
      $('detailPayment').textContent = data.payment_method || 'Efectivo';

      detailProducts = data.products || [];
      detailPage = 1;
      detailPageSize = parseInt($('detail-page-size').value) || 5;

      renderDetailTable();
      openSaleModal();
    } catch (err) {
      console.error(err);
      toast.error('Error al cargar el detalle de la venta');
    }
  };

  $('detail-page-size').addEventListener('change', function () {
    detailPageSize = parseInt(this.value);
    detailPage = 1;
    renderDetailTable();
  });

  window.closeSaleModal = function () {
    if (activeSaleModal) activeSaleModal.close();
  };

  /* ── Print Sale ──────────────────────────────────────── */
  window.printSale = function () {
    const originalPageSize = detailPageSize;
    const originalPage = detailPage;

    detailPageSize = detailProducts.length > 0 ? detailProducts.length : 1;
    detailPage = 1;
    renderDetailTable();

    setTimeout(() => {
      window.print();

      detailPageSize = originalPageSize;
      detailPage = originalPage;
      renderDetailTable();
    }, 150);
  };

  /* ── CSV export: todas las ventas filtradas ──────────── */
  window.exportToCSV = async function () {
    const table = document.createElement('table');
    const addRow = values => {
      const tr = table.insertRow();
      values.forEach(value => { tr.insertCell().innerText = value; });
    };
    addRow(['ID', 'Fecha', 'Productos', 'Cantidad', 'Total', 'Vendedor', 'Pago']);
    filtered.forEach(row => addRow([row.dataset.id, row.dataset.date, row.dataset.products,
      row.dataset.quantityLabel, row.dataset.total, row.dataset.vendor, row.dataset.payment]));

    try {
      await window.CSVExporter.exportFromHTMLTable(table, 'ventas_' + isoDay(new Date()) + '.csv', 0);
      toast.success('CSV exportado correctamente');
    } catch (err) {
      console.error('Error al exportar CSV:', err);
      if (err.name !== 'AbortError') toast.error('Error al exportar: ' + err.message);
    }
  };

  /* ── Data-action delegation ──────────────────────────── */
  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'export-csv') {
      e.preventDefault();
      window.exportToCSV();
    } else if (action === 'clear-filters') {
      e.preventDefault();
      window.clearFilters();
    } else if (action === 'view-sale-detail') {
      e.preventDefault();
      window.viewSaleDetail(parseInt(el.dataset.saleId, 10));
    } else if (action === 'close-sale-modal') {
      e.preventDefault();
      window.closeSaleModal();
    } else if (action === 'print-sale') {
      e.preventDefault();
      window.printSale();
    }
  });
})();
