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

  /* ── Sales list pagination ───────────────────────────── */
  (function initSalesPagination() {
    const rows = Array.from(document.querySelectorAll('.sale-row'));
    const total = rows.length;
    if (total === 0) return;

    let page = 1;
    let pageSize = 10;

    const paginationEl = $('sales-pagination');
    const pageInfoEl = $('sales-page-info');
    const psWrapEl = $('sales-pagesize-wrap');
    const fromEl = $('sales-from');
    const toEl = $('sales-to');
    const totalEl = $('sales-total');
    const buttonsEl = $('sales-page-buttons');
    const pageSizeSel = $('sales-page-size');

    function render() {
      const totalPages = Math.ceil(total / pageSize) || 1;
      if (page > totalPages) page = totalPages;

      const start = (page - 1) * pageSize;
      const end = Math.min(start + pageSize, total);

      rows.forEach((row, i) => {
        row.classList.toggle('hidden', !(i >= start && i < end));
      });

      fromEl.textContent = start + 1;
      toEl.textContent = end;
      totalEl.textContent = total;
      pageInfoEl.classList.remove('hidden');
      psWrapEl.classList.remove('hidden');

      const showPag = totalPages > 1;
      paginationEl.classList.toggle('hidden', !showPag);
      if (showPag) renderPagination(buttonsEl, page, totalPages, function (pg) { page = pg; render(); });
    }

    pageSizeSel.addEventListener('change', function () { pageSize = parseInt(this.value); page = 1; render(); });
    render();
  })();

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

  /* ── Default dates ───────────────────────────────────── */
  const today = new Date();
  const thirtyAgo = new Date(today);
  thirtyAgo.setDate(today.getDate() - 30);
  $('dateTo').valueAsDate = today;
  $('dateFrom').valueAsDate = thirtyAgo;

  /* ── Filter form ─────────────────────────────────────── */
  function applyClientFilters() {
    const dateFrom = $('dateFrom').value;
    const dateTo = $('dateTo').value;
    const productFilter = $('productFilter').value.toLowerCase();
    const vendedorFilter = $('vendedorFilter').value.toLowerCase();

    const rows = document.querySelectorAll('#salesTableBody .sale-row');
    let visibleCount = 0;
    let totalSales = 0, totalProducts = 0;

    rows.forEach(row => {
      const saleDate = (row.dataset.date || '').slice(0, 10);
      const products = row.cells[2].textContent.toLowerCase();
      const vendedor = row.cells[5].textContent.toLowerCase();
      const total = parseFloat((row.cells[4].textContent || '').replace(/[$,]/g, '')) || 0;
      const quantity = parseFloat(row.dataset.qty) || 0;

      let show = true;

      if (dateFrom && saleDate < dateFrom) show = false;
      if (dateTo && saleDate > dateTo) show = false;
      if (productFilter && !products.includes(productFilter)) show = false;
      if (vendedorFilter && !vendedor.includes(vendedorFilter)) show = false;

      row.classList.toggle('hidden', !show);

      if (show) {
        visibleCount++;
        totalSales += total;
        totalProducts += quantity;
      }
    });

    // Update stats
    $('totalSales').textContent = '$' + totalSales.toFixed(2);
    $('totalTransactions').textContent = visibleCount;
    $('totalProducts').textContent = totalProducts;

    // Show/hide empty state
    const emptyRow = $('empty-sales-row');
    if (emptyRow) emptyRow.classList.toggle('hidden', visibleCount !== 0);

    // Re-init pagination with visible rows
    initSalesPaginationAfterFilter();
  }

  function initSalesPaginationAfterFilter() {
    const rows = Array.from(document.querySelectorAll('.sale-row'));
    const visibleRows = rows.filter(r => !r.classList.contains('hidden'));
    const total = visibleRows.length;

    const paginationEl = $('sales-pagination');
    const pageInfoEl = $('sales-page-info');
    const psWrapEl = $('sales-pagesize-wrap');
    const fromEl = $('sales-from');
    const toEl = $('sales-to');
    const totalEl = $('sales-total');
    const buttonsEl = $('sales-page-buttons');
    const pageSizeSel = $('sales-page-size');

    let page = 1;
    let pageSize = 10;

    function renderFilterPagination() {
      const totalPages = Math.ceil(total / pageSize) || 1;
      if (page > totalPages) page = totalPages;

      const start = (page - 1) * pageSize;
      const end = Math.min(start + pageSize, total);

      rows.forEach(row => {
        const idx = visibleRows.indexOf(row);
        row.classList.toggle('hidden', !(idx >= start && idx < end));
      });

      fromEl.textContent = total > 0 ? start + 1 : 0;
      toEl.textContent = end;
      totalEl.textContent = total;
      pageInfoEl.classList.toggle('hidden', total <= 0);
      psWrapEl.classList.toggle('hidden', total <= 0);

      const showPag = totalPages > 1;
      paginationEl.classList.toggle('hidden', !showPag);
      if (showPag) renderPagination(buttonsEl, page, totalPages, function (pg) { page = pg; renderFilterPagination(); });
    }

    pageSizeSel.onchange = null;
    pageSizeSel.addEventListener('change', function () { pageSize = parseInt(this.value); page = 1; renderFilterPagination(); });
    renderFilterPagination();
  }

  $('filterForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const dateFrom = $('dateFrom').value;
    const dateTo = $('dateTo').value;
    const range = validator.validateDateRange(dateFrom, dateTo);
    if (range.error) {
      toast.warning(range.error);
      return;
    }
    applyClientFilters();
  });

  window.clearFilters = function () {
    $('filterForm').reset();
    const t = new Date(), tda = new Date(t);
    tda.setDate(t.getDate() - 30);
    $('dateTo').valueAsDate = t;
    $('dateFrom').valueAsDate = tda;

    // Show all rows and recalculate stats
    document.querySelectorAll('#salesTableBody .sale-row').forEach(row => {
      row.classList.remove('hidden');
    });

    // Reinitialize pagination
    const rows = Array.from(document.querySelectorAll('.sale-row'));
    const total = rows.length;
    let totalSales = 0, totalProducts = 0;
    rows.forEach(row => {
      totalSales += parseFloat((row.cells[4].textContent || '').replace(/[$,]/g, '')) || 0;
      totalProducts += parseFloat(row.dataset.qty) || 0;
    });
    $('totalSales').textContent = '$' + totalSales.toFixed(2);
    $('totalTransactions').textContent = total;
    $('totalProducts').textContent = totalProducts;

    // Reset pagination
    location.reload();
  };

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

  /* ── CSV export ──────────────────────────────────────── */
  window.exportToCSV = async function () {
    try {
      const table = document.querySelector('.sh-table:not(.sh-table--modal)');
      if (!table) {
        toast.error('No se encontró tabla para exportar');
        return;
      }

      const filename = 'ventas_' + new Date().toISOString().split('T')[0] + '.csv';

      await window.CSVExporter.exportFromHTMLTable(table, filename, 1);
      toast.success('CSV exportado correctamente');
    } catch (err) {
      console.error('Error al exportar CSV:', err);
      if (err.name !== 'AbortError') {
        toast.error('Error al exportar: ' + err.message);
      }
    }
  };

  /* ── Stats ───────────────────────────────────────────── */
  (function calculateStats() {
    const rows = document.querySelectorAll('#salesTableBody .sale-row');
    if (!rows.length) return;
    let totalSales = 0, totalProducts = 0;
    rows.forEach(row => {
      totalSales += parseFloat((row.cells[4].textContent || '').replace(/[$,]/g, '')) || 0;
      totalProducts += parseFloat(row.dataset.qty) || 0;
    });
    $('totalSales').textContent = '$' + totalSales.toFixed(2);
    $('totalTransactions').textContent = rows.length;
    $('totalProducts').textContent = totalProducts;
  })();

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
