/* Dashboard: KPIs, lista de inventario con paginación server-side y filtros.
 * Todo el estado de inventario (estado, vencimiento, stock) lo decide el servidor;
 * el cliente solo muestra los campos que recibe, con texto seguro (textContent). */
(function () {
  'use strict';

  var http = Stockly.core.http;
  var format = Stockly.core.format;
  var debounce = Stockly.core.debounce;

  var SEARCH_DEBOUNCE_MS = 400;
  var DEFAULT_LIMIT = 12;

  var els = {
    search: document.getElementById('search'),
    viewMode: document.getElementById('view-mode'),
    list: document.getElementById('productsList'),
    loading: document.getElementById('loadingMessage'),
    error: document.getElementById('errorMessage'),
    retry: document.getElementById('retry-products'),
    empty: document.getElementById('emptyMessage'),
    infoTop: document.getElementById('prod-info-top'),
    from: document.getElementById('prod-from'),
    to: document.getElementById('prod-to'),
    total: document.getElementById('prod-total'),
    countDisplay: document.getElementById('products-count-display'),
    pagination: document.getElementById('prod-pagination'),
    pageSize: document.getElementById('prod-page-size'),
    pageButtons: document.getElementById('prod-page-buttons'),
    template: document.getElementById('product-row-template'),
    restockViewAll: document.getElementById('restock-view-all'),
    inventoryTitle: document.getElementById('dash-inventory-title'),
    kpis: Array.prototype.slice.call(document.querySelectorAll('[data-kpi-filter]'))
  };

  if (!els.list || !els.search || !els.viewMode || !els.template) {
    return;
  }

  var state = {
    page: 1,
    pages: 1,
    total: 0,
    limit: parseInt((els.pageSize && els.pageSize.value) || DEFAULT_LIMIT, 10),
    seq: 0
  };

  function buildParams(page) {
    var params = new URLSearchParams({
      page: String(page),
      limit: String(state.limit),
      view_mode: els.viewMode.value
    });
    var search = (els.search.value || '').trim();
    if (search) {
      params.set('search', search);
    }
    return params;
  }

  function showOnly(name) {
    els.loading.hidden = name !== 'loading';
    els.error.hidden = name !== 'error';
    els.empty.hidden = name !== 'empty';
  }

  function clearRows() {
    Array.prototype.slice.call(els.list.querySelectorAll('.dash-row')).forEach(function (row) {
      row.remove();
    });
  }

  function renderRow(product) {
    var fragment = els.template.content.cloneNode(true);
    var row = fragment.querySelector('.dash-row');
    var link = fragment.querySelector('.dash-row__main');
    var stateCell = fragment.querySelector('.dash-row__state');

    link.href = '/products/' + encodeURIComponent(product.id);
    fragment.querySelector('.dash-row__name').textContent = product.name || '';
    fragment.querySelector('.dash-row__sku').textContent = product.barcode || 'Sin SKU';
    fragment.querySelector('.dash-row__qty').textContent = format.formatQuantity(product.stock, product.sale_unit);
    fragment.querySelector('.dash-row__price').textContent = format.formatPrice(product.price, product.sale_unit);
    fragment.querySelector('.dash-row__expiry').textContent = product.expiration_date
      ? format.formatDate(product.expiration_date)
      : '—';

    stateCell.textContent = product.inventory_state_label || '';
    stateCell.classList.add('dash-state-badge', 'dash-state-badge--' + (product.inventory_state || 'in_stock'));

    row.setAttribute('data-product-id', String(product.id));
    return fragment;
  }

  function renderRows(items) {
    var fragment = document.createDocumentFragment();
    items.forEach(function (product) {
      fragment.appendChild(renderRow(product));
    });
    els.list.insertBefore(fragment, els.error);
  }

  function pageButton(label, page, options) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('data-pg', String(page));
    if (options && options.ariaLabel) {
      button.setAttribute('aria-label', options.ariaLabel);
    }
    if (options && options.current) {
      button.setAttribute('aria-current', 'page');
      button.classList.add('is-active');
    }
    if (options && options.disabled) {
      button.disabled = true;
    }
    return button;
  }

  function pageNumbers(current, total) {
    if (total <= 7) {
      return Array.from({ length: total }, function (_, i) { return i + 1; });
    }
    var pages = [1];
    if (current > 3) {
      pages.push('...');
    }
    for (var i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i += 1) {
      pages.push(i);
    }
    if (current < total - 2) {
      pages.push('...');
    }
    pages.push(total);
    return pages;
  }

  function renderPager() {
    els.pageButtons.replaceChildren();
    var current = state.page;
    var total = state.pages;

    els.pageButtons.appendChild(pageButton('‹', current - 1, {
      ariaLabel: 'Anterior',
      disabled: current <= 1
    }));

    pageNumbers(current, total).forEach(function (entry) {
      if (entry === '...') {
        var gap = document.createElement('span');
        gap.className = 'dash-pager__gap';
        gap.textContent = '…';
        els.pageButtons.appendChild(gap);
        return;
      }
      els.pageButtons.appendChild(pageButton(String(entry), entry, {
        ariaLabel: 'Página ' + entry,
        current: entry === current
      }));
    });

    els.pageButtons.appendChild(pageButton('›', current + 1, {
      ariaLabel: 'Siguiente',
      disabled: current >= total
    }));
  }

  function renderPage(items) {
    clearRows();

    if (!items.length) {
      showOnly('empty');
      els.infoTop.hidden = true;
      els.pagination.hidden = true;
      return;
    }

    showOnly(null);
    var start = (state.page - 1) * state.limit;
    els.from.textContent = String(start + 1);
    els.to.textContent = String(start + items.length);
    els.total.textContent = String(state.total);
    els.infoTop.hidden = false;

    renderRows(items);

    els.pagination.hidden = state.pages <= 1;
    renderPager();
  }

  function showError() {
    clearRows();
    showOnly('error');
    els.infoTop.hidden = true;
    els.pagination.hidden = true;
  }

  function load(page) {
    var seq = state.seq + 1;
    state.seq = seq;
    clearRows();
    showOnly('loading');
    els.infoTop.hidden = true;
    els.pagination.hidden = true;

    return http.get('/api/products?' + buildParams(page))
      .then(function (json) {
        if (seq !== state.seq) {
          return;
        }
        state.page = json.page || 1;
        state.pages = json.pages || 1;
        state.total = json.total || 0;
        els.countDisplay.textContent = String(state.total);
        renderPage(json.data || []);
      })
      .catch(function (error) {
        if (seq !== state.seq) {
          return;
        }
        if (error && error.status === 401) {
          window.location.href = '/login';
          return;
        }
        console.error('Error cargando productos:', error);
        showError();
      });
  }

  function syncKpis() {
    els.kpis.forEach(function (kpi) {
      kpi.setAttribute('aria-pressed', kpi.getAttribute('data-kpi-filter') === els.viewMode.value ? 'true' : 'false');
    });
  }

  function setFilter(value) {
    var hasOption = Array.prototype.some.call(els.viewMode.options, function (option) {
      return option.value === value;
    });
    if (!hasOption) {
      return;
    }
    els.viewMode.value = value;
    syncKpis();
    load(1);
  }

  var debouncedSearch = debounce(function () {
    load(1);
  }, SEARCH_DEBOUNCE_MS);

  els.search.addEventListener('input', debouncedSearch);

  els.viewMode.addEventListener('change', function () {
    syncKpis();
    load(1);
  });

  els.kpis.forEach(function (kpi) {
    kpi.addEventListener('click', function () {
      setFilter(kpi.getAttribute('data-kpi-filter'));
    });
  });

  if (els.pageSize) {
    els.pageSize.addEventListener('change', function () {
      state.limit = parseInt(els.pageSize.value, 10) || DEFAULT_LIMIT;
      load(1);
    });
  }

  els.pageButtons.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-pg]');
    if (!button || button.disabled) {
      return;
    }
    var page = parseInt(button.getAttribute('data-pg'), 10);
    if (page >= 1 && page <= state.pages) {
      load(page);
      if (els.inventoryTitle) {
        els.inventoryTitle.scrollIntoView({ block: 'start' });
      }
    }
  });

  if (els.retry) {
    els.retry.addEventListener('click', function () {
      load(state.page);
    });
  }

  if (els.restockViewAll) {
    els.restockViewAll.addEventListener('click', function () {
      setFilter('needs_restock');
      if (els.inventoryTitle) {
        els.inventoryTitle.scrollIntoView({ block: 'start' });
      }
    });
  }

  syncKpis();
  load(1);
})();
