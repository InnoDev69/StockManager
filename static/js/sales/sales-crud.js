/**
 * Sales CRUD - Gestión de carrito y ventas POS
 * Maneja toda la lógica de carrito, búsqueda y procesamiento de ventas
 */
(function () {
  'use strict';

  const http = Stockly.core.http;
  const format = Stockly.core.format;
  const validator = Stockly.core.validator;
  const toast = Stockly.ui.toast;
  const confirmDialog = Stockly.ui.confirm;
  const openModal = Stockly.ui.modal;

  const escapeHtml = format.escapeHtml;
  const formatQuantity = format.formatQuantity;
  const formatPrice = format.formatPrice;
  const checkSaleQuantity = validator.validateQuantity;

  // ===== ESTADO GLOBAL =====
  const cart = new Map();
  let searchTimer;
  let changeCalcOpen = false;
  let selectedPaymentMethod = 'Efectivo';

  // ===== ESTADO DE CUENTA CORRIENTE (fiado) =====
  let selectedCustomerId = null;
  let selectedCustomerName = null;
  let selectedCustomerBalance = 0;
  let selectedCustomerLimit = null; // null = sin limite configurado
  let customerSearchTimer;
  let pendingForceCredit = false; // se activa tras un rechazo por limite, para el reintento

  // ===== PRODUCTOS DE PRECIO LIBRE =====
  let pendingPriceFocusId = null; // id del producto cuyo campo de precio hay que enfocar tras renderizar

  // ===== MODAL DE CONFIRMACION (contenido en staging) =====
  let activeConfirmModal = null;

  function isConfirmModalOpen() {
    return !!activeConfirmModal;
  }

  function restoreConfirmModalNodes() {
    const staging = document.getElementById('confirmModalStaging');
    if (!staging) return;
    const body = document.getElementById('confirmModalBody');
    const footer = document.getElementById('confirmModalFooter');
    if (body) staging.appendChild(body);
    if (footer) staging.appendChild(footer);
  }

  function openConfirmModal() {
    if (activeConfirmModal) return;
    const body = document.getElementById('confirmModalBody');
    const footer = document.getElementById('confirmModalFooter');
    activeConfirmModal = openModal({
      id: 'confirmModal',
      className: 'sale-confirm-modal',
      showClose: false,
      content: body,
      footer: footer,
      onClose: function (result, reason) {
        activeConfirmModal = null;
        restoreConfirmModalNodes();
        if (reason === 'backdrop') focusSearch();
      }
    });
  }

  function closeConfirmModal() {
    if (activeConfirmModal) activeConfirmModal.close();
  }

  // ===== RELOJ =====
  function updateClock() {
    const el = document.getElementById('currentTime');
    if (!el) return;
    el.textContent = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }

  // ===== API CALLS =====
  async function searchItems(term) {
    if (!term) return [];
    try {
      return await http.get('/api/items?q=' + encodeURIComponent(term));
    } catch (error) {
      return [];
    }
  }

  async function searchCustomers(term) {
    if (!term) return [];
    try {
      const json = await http.get('/api/customers?q=' + encodeURIComponent(term));
      return json.data || [];
    } catch (error) {
      return [];
    }
  }

  async function fetchCustomerBalance(customerId) {
    try {
      return await http.get('/api/customers/' + customerId + '/balance');
    } catch (error) {
      return null;
    }
  }

  async function submitSale(payload) {
    const response = await http.raw('/api/sales/bulk', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { response: response, data: await response.json() };
  }

  async function fetchTodaysSalesCount() {
    const today = new Date().toISOString().split('T')[0];
    try {
      const json = await http.get('/api/sales?from=' + today + '&to=' + today);
      const data = Array.isArray(json) ? json : (json.data || []);
      return data.length;
    } catch (error) {
      return 0;
    }
  }

  function isCreditMethod(method) {
    return method === 'Fiado' || method === 'Mixto';
  }

  function currentUserIsAdmin() {
    const el = document.getElementById('userRole');
    if (!el) return false;
    return el.value === 'admin' || el.value === 'root';
  }

  // ===== PARSER DE TERMINOS =====
  function parseTerm(raw) {
    const t = raw.trim();
    const m = t.match(/^(.*?)(?:[*xX\-]\s*([0-9]+(?:[.,][0-9]{1,3})?))$/);
    if (m) return { code: m[1].trim(), qty: m[2].replace(',', '.') };
    return { code: t, qty: 1 };
  }

  // ===== SUGERENCIAS DE PRODUCTOS =====
  function renderSuggestions(items) {
    const box = document.getElementById('suggestions');
    box.innerHTML = '';
    if (!items.length) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    items.slice(0, 8).forEach(function (it) {
      const div = document.createElement('div');
      div.className = 'suggestion-item';
      // track_stock === false: producto sin control de stock (servicios, "Varios"), siempre disponible
      const tracksStock = it.track_stock !== false;
      const available = !tracksStock || it.stock > 0;
      const stockClass = !tracksStock ? 'none' : (it.stock > 0 ? 'available' : 'out');
      const stockText = !tracksStock ? 'Sin control' : (it.stock > 0 ? formatQuantity(it.stock, it.sale_unit || 'unit') + ' disp.' : 'Agotado');
      const priceText = it.allow_custom_price === true ? 'Precio libre' : formatPrice(it.price, it.sale_unit);
      div.innerHTML =
        '<div class="suggestion-row">' +
          '<div class="suggestion-info">' +
            '<div class="suggestion-name">' + escapeHtml(it.name) + '</div>' +
            '<div class="suggestion-code">' + escapeHtml(it.barrs_code || '') + '</div>' +
          '</div>' +
          '<div class="suggestion-meta">' +
            '<span class="suggestion-stock suggestion-stock--' + stockClass + '">' + escapeHtml(stockText) + '</span>' +
            '<span class="suggestion-price">' + escapeHtml(priceText) + '</span>' +
          '</div>' +
        '</div>';
      if (available) {
        div.addEventListener('click', function () {
          addToCart(it, 1);
          hideSuggestions();
          focusSearch();
        });
      }
      box.appendChild(div);
    });
  }

  function hideSuggestions() {
    document.getElementById('suggestions').classList.add('hidden');
  }

  function cleanSearchInput() {
    const s = document.getElementById('search');
    s.value = '';
    hideSuggestions();
  }

  // ===== CARRITO =====
  function addToCart(item, qty) {
    qty = qty || 1;
    const saleUnit = item.sale_unit || 'unit';
    const check = checkSaleQuantity(qty, saleUnit);
    if (check.error) {
      toast.warning(check.error);
      return;
    }
    qty = check.value;

    const tracksStock = item.track_stock !== false;       // false = sin control de stock
    const customPrice = item.allow_custom_price === true; // true = el precio se carga en cada venta
    const existing = cart.get(item.id);
    let newQty = existing ? existing.quantity + qty : qty;
    // Sin control de stock no hay tope de cantidad
    const maxStock = tracksStock ? (item.stock || 999) : Infinity;

    if (tracksStock && newQty > maxStock) {
      toast.warning('Stock insuficiente. Disponible: ' + formatQuantity(maxStock, saleUnit));
      newQty = maxStock;
    }

    // En precio libre se conserva el precio ya cargado si el producto estaba en el carrito
    const unitPrice = customPrice ? (existing ? existing.unit_price : 0) : item.price;

    cart.set(item.id, {
      id: item.id,
      name: item.name,
      unit_price: unitPrice,
      quantity: newQty,
      max_stock: maxStock,
      custom_price: customPrice,
      sale_unit: saleUnit
    });

    // Si falta el precio, tras renderizar se enfoca su campo
    if (customPrice && !(unitPrice > 0)) pendingPriceFocusId = item.id;

    cleanSearchInput();
    showLastAdded(item.name, newQty, unitPrice, saleUnit);
    renderCart();
  }

  function showLastAdded(name, qty, price, saleUnit) {
    const bar = document.getElementById('lastAdded');
    const text = document.getElementById('lastAddedText');
    const quantityText = formatQuantity(qty, saleUnit || 'unit');
    text.textContent = name + ' x' + quantityText + (price > 0 ? ' — $' + (qty * price).toFixed(2) : ' — definir precio');
    bar.classList.remove('hidden');
    bar.classList.remove('last-added-bar--animate');
    bar.offsetHeight;
    bar.classList.add('last-added-bar--animate');
  }

  function clearCart() {
    cart.clear();
    document.getElementById('lastAdded').classList.add('hidden');
    document.getElementById('cashReceived').value = '';
    renderCart();
    focusSearch();
  }

  function renderCart() {
    const container = document.getElementById('cartItems');
    container.innerHTML = '';
    let total = 0, itemCount = 0, typeCount = 0;

    if (!cart.size) {
      document.getElementById('emptyCart').classList.remove('hidden');
      document.getElementById('confirmSale').disabled = true;
      document.getElementById('cartSummaryLine').classList.add('hidden');
      document.getElementById('changeCalcWrapper').classList.add('hidden');
    } else {
      document.getElementById('emptyCart').classList.add('hidden');
      document.getElementById('confirmSale').disabled = false;
      document.getElementById('cartSummaryLine').classList.remove('hidden');
      document.getElementById('changeCalcWrapper').classList.remove('hidden');
    }

    cart.forEach(function (row) {
      const lineTotal = row.quantity * row.unit_price;
      total += lineTotal;
      itemCount += row.quantity;
      typeCount++;

      const div = document.createElement('div');
      div.className = 'cart-item';
      div.dataset.itemId = row.id;
      div.dataset.quantity = row.quantity;
      div.innerHTML =
        '<div class="cart-item-info">' +
          '<div class="cart-item-name" title="' + escapeHtml(row.name) + '">' + escapeHtml(row.name) + '</div>' +
          '<div class="cart-item-price">' + (row.custom_price
            ? '<input type="number" class="price-input" min="0.01" step="0.01" placeholder="Precio" value="' + (row.unit_price > 0 ? row.unit_price : '') + '" data-id="' + row.id + '"> ' + (row.sale_unit === 'kg' ? 'por kg' : 'c/u')
            : formatPrice(row.unit_price, row.sale_unit)) + '</div>' +
        '</div>' +
        '<div class="qty-controls">' +
          '<button type="button" class="qty-btn qty-dec" data-id="' + row.id + '">-</button>' +
          (row.sale_unit === 'kg'
            ? '<input type="text" inputmode="decimal" autocomplete="off" class="qty-value" value="' + row.quantity + '" data-id="' + row.id + '">'
            : '<input type="number" class="qty-value" value="' + row.quantity + '" min="1" step="1"' + (isFinite(row.max_stock) ? ' max="' + row.max_stock + '"' : '') + ' data-id="' + row.id + '">') +
          '<button type="button" class="qty-btn qty-inc" data-id="' + row.id + '">+</button>' +
        '</div>' +
        '<div class="cart-item-subtotal">$' + lineTotal.toFixed(2) + '</div>' +
        '<button type="button" class="cart-remove-btn" data-id="' + row.id + '" title="Quitar">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        '</button>';

      div.querySelector('.qty-dec').addEventListener('click', function () {
        const step = row.sale_unit === 'kg' ? 0.001 : 1;
        const minimum = row.sale_unit === 'kg' ? 0.001 : 1;
        row.quantity = Math.max(minimum, Math.round((row.quantity - step) * 1000) / 1000);
        renderCart();
      });
      div.querySelector('.qty-inc').addEventListener('click', function () {
        const step = row.sale_unit === 'kg' ? 0.001 : 1;
        const next = Math.round((row.quantity + step) * 1000) / 1000;
        if (next <= row.max_stock) {
          row.quantity = next;
          renderCart();
        } else {
          toast.warning('Stock maximo alcanzado: ' + row.max_stock);
        }
      });
      div.querySelector('.qty-value').addEventListener('change', function (e) {
        const check = checkSaleQuantity(e.target.value, row.sale_unit);
        if (check.error) {
          toast.warning(check.error);
          renderCart();
        } else if (check.value <= row.max_stock) {
          row.quantity = check.value;
          renderCart();
        } else {
          row.quantity = row.max_stock;
          renderCart();
          toast.warning('Stock maximo: ' + formatQuantity(row.max_stock, row.sale_unit));
        }
      });
      div.querySelector('.cart-remove-btn').addEventListener('click', function () {
        const contentSpanName = document.getElementById('lastAdded').textContent;
        const productName = contentSpanName.substring(0, contentSpanName.lastIndexOf(" x")).trim();

        if (productName === row.name.trim()) {
          document.getElementById('lastAdded').classList.add('hidden');
        }
        cart.delete(row.id);
        renderCart();
        focusSearch();
      });

      const priceInput = div.querySelector('.price-input');
      if (priceInput) {
        priceInput.addEventListener('change', function (e) {
          const v = parseFloat(e.target.value);
          row.unit_price = (isFinite(v) && v > 0) ? Math.round(v * 100) / 100 : 0;
          if (e.target.value !== '' && row.unit_price <= 0) {
            toast.warning('El precio debe ser mayor a 0');
          }
          renderCart();
        });
        priceInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.target.blur();               // dispara 'change' y vuelve a renderizar
            setTimeout(focusSearch, 0);
          }
        });
      }

      container.appendChild(div);
    });

    // No se puede confirmar mientras falte el precio de algún producto de precio libre
    if (cart.size) {
      document.getElementById('confirmSale').disabled = !!getRowMissingPrice();
    }

    // Llevar el cursor al campo de precio del producto recién agregado
    if (pendingPriceFocusId !== null) {
      const pendingInput = container.querySelector('.price-input[data-id="' + pendingPriceFocusId + '"]');
      if (pendingInput) pendingInput.focus();
      pendingPriceFocusId = null;
    }

    document.getElementById('cartCount').textContent = itemCount;
    const hasKg = Array.from(cart.values()).some(row => row.sale_unit === 'kg');
    document.getElementById('cartItemTypes').textContent = typeCount + (typeCount === 1 ? ' producto' : ' productos');
    document.getElementById('cartTotalUnits').textContent = hasKg ? '' : formatQuantity(itemCount, 'unit');
    document.getElementById('cartGrandDisplay').textContent = '$' + total.toFixed(2);

    updateChangeCalc();
    generateQuickCashButtons(total);
    updateProjectedBalance();
  }

  // ===== CALCULADORA DE CAMBIO =====
  function updateChangeCalc() {
    const cash = parseFloat(document.getElementById('cashReceived').value);
    const total = getCartTotal();
    const resultDiv = document.getElementById('changeResult');

    if (isNaN(cash) || cash === 0 || total === 0) {
      resultDiv.classList.add('hidden');
      return;
    }

    resultDiv.classList.remove('hidden');
    const change = cash - total;

    if (change >= 0) {
      resultDiv.className = 'change-result positive';
      document.getElementById('changeLabel').textContent = 'Cambio';
      document.getElementById('changeAmount').textContent = '$' + change.toFixed(2);
    } else {
      resultDiv.className = 'change-result negative';
      document.getElementById('changeLabel').textContent = 'Falta';
      document.getElementById('changeAmount').textContent = '$' + Math.abs(change).toFixed(2);
    }
  }

  function generateQuickCashButtons(total) {
    const container = document.getElementById('quickCashButtons');
    container.innerHTML = '';
    if (total <= 0) return;

    let amounts = [];
    const rounded = Math.ceil(total);
    amounts.push(rounded);
    [10, 50, 100, 200, 500].forEach(function (d) {
      const n = Math.ceil(total / d) * d;
      if (n > (amounts[amounts.length - 1] || 0) && amounts.length < 6) amounts.push(n);
    });
    amounts = amounts.filter(function (v, i, a) {
      return a.indexOf(v) === i;
    }).slice(0, 6);

    amounts.forEach(function (amt) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-cash-btn';
      btn.textContent = '$' + amt;
      btn.addEventListener('click', function () {
        document.getElementById('cashReceived').value = amt;
        updateChangeCalc();
      });
      container.appendChild(btn);
    });

    const exactBtn = document.createElement('button');
    exactBtn.type = 'button';
    exactBtn.className = 'quick-cash-btn quick-cash-btn--exact';
    exactBtn.textContent = 'Exacto';
    exactBtn.addEventListener('click', function () {
      document.getElementById('cashReceived').value = total.toFixed(2);
      updateChangeCalc();
    });
    container.appendChild(exactBtn);
  }

  // Devuelve la primera línea de precio libre sin precio cargado (o null si están todas completas)
  function getRowMissingPrice() {
    for (const row of cart.values()) {
      if (row.custom_price && !(row.unit_price > 0)) return row;
    }
    return null;
  }

  function getCartTotal() {
    let total = 0;
    cart.forEach(function (row) {
      total += row.quantity * row.unit_price;
    });
    return total;
  }

  // ===== BUSQUEDA DE PRODUCTOS =====
  function focusSearch() {
    const s = document.getElementById('search');
    s.focus();
    s.select();
  }

  function clearSearch() {
    document.getElementById('search').value = '';
    hideSuggestions();
  }

  // ===== CUENTA CORRIENTE (FIADO) =====

  function resetCreditState() {
    selectedCustomerId = null;
    selectedCustomerName = null;
    selectedCustomerBalance = 0;
    selectedCustomerLimit = null;
    pendingForceCredit = false;

    const customerInput = document.getElementById('customerInput');
    const customerIdInput = document.getElementById('customerIdInput');
    const amountPaidInput = document.getElementById('amountPaidInput');
    if (customerInput) customerInput.value = '';
    if (customerIdInput) customerIdInput.value = '';
    if (amountPaidInput) amountPaidInput.value = '';

    const balanceInfo = document.getElementById('customerBalanceInfo');
    const warning = document.getElementById('creditLimitWarning');
    if (balanceInfo) balanceInfo.classList.add('hidden');
    if (warning) warning.classList.add('hidden');
  }

  function updateCreditSectionVisibility() {
    const creditSection = document.getElementById('creditSection');
    const amountPaidWrapper = document.getElementById('amountPaidWrapper');
    if (!creditSection) return;

    const isCredit = isCreditMethod(selectedPaymentMethod);
    creditSection.classList.toggle('hidden', !isCredit);

    if (amountPaidWrapper) {
      amountPaidWrapper.classList.toggle('hidden', selectedPaymentMethod !== 'Mixto');
    }

    if (!isCredit) {
      resetCreditState();
    }

    updateProjectedBalance();
  }

  function updateProjectedBalance() {
    if (!isCreditMethod(selectedPaymentMethod) || !selectedCustomerId) return;

    const total = getCartTotal();
    let amountPaidNow = 0;

    if (selectedPaymentMethod === 'Mixto') {
      const input = document.getElementById('amountPaidInput');
      amountPaidNow = parseFloat(input && input.value) || 0;
    }

    const pending = Math.max(0, total - amountPaidNow);
    const projected = selectedCustomerBalance + pending;

    const projectedEl = document.getElementById('customerProjectedBalance');
    if (projectedEl) projectedEl.textContent = '$' + projected.toFixed(2);

    const warning = document.getElementById('creditLimitWarning');
    const warningText = document.getElementById('creditLimitWarningText');
    const forceBtn = document.getElementById('forceCreditBtn');

    if (selectedCustomerLimit !== null && projected > selectedCustomerLimit) {
      warning.classList.remove('hidden');
      warningText.textContent = 'Esta venta supera el límite de crédito del cliente ($' + selectedCustomerLimit.toFixed(2) + ').';
      if (forceBtn) forceBtn.classList.toggle('hidden', !currentUserIsAdmin());
    } else {
      warning.classList.add('hidden');
    }
  }

  async function selectCustomer(customer) {
    selectedCustomerId = customer.id;
    selectedCustomerName = customer.name;
    pendingForceCredit = false;

    document.getElementById('customerInput').value = customer.name;
    document.getElementById('customerIdInput').value = customer.id;
    hideCustomerSuggestions();

    const balanceData = await fetchCustomerBalance(customer.id);
    if (balanceData) {
      selectedCustomerBalance = balanceData.balance || 0;
      selectedCustomerLimit = (balanceData.credit_limit === null || balanceData.credit_limit === undefined)
        ? null
        : balanceData.credit_limit;
    } else {
      selectedCustomerBalance = 0;
      selectedCustomerLimit = null;
    }

    const balanceInfo = document.getElementById('customerBalanceInfo');
    const limitRow = document.getElementById('customerLimitRow');
    document.getElementById('customerCurrentBalance').textContent = '$' + selectedCustomerBalance.toFixed(2);

    if (selectedCustomerLimit !== null) {
      limitRow.classList.remove('hidden');
      document.getElementById('customerCreditLimit').textContent = '$' + selectedCustomerLimit.toFixed(2);
    } else {
      limitRow.classList.add('hidden');
    }

    balanceInfo.classList.remove('hidden');
    updateProjectedBalance();
  }

  function hideCustomerSuggestions() {
    const dropdown = document.getElementById('customerSuggestionsDropdown');
    if (dropdown) dropdown.classList.add('hidden');
  }

  function renderCustomerSuggestions(customers) {
    const dropdown = document.getElementById('customerSuggestionsDropdown');
    const container = document.getElementById('customerSuggestionsContainer');
    if (!dropdown || !container) return;

    if (!customers.length) {
      container.innerHTML = '<div class="customer-suggestion-empty">Sin resultados</div>';
      dropdown.classList.remove('hidden');
      return;
    }

    container.innerHTML = '';
    customers.forEach(function (c) {
      const div = document.createElement('div');
      div.className = 'customer-suggestion';
      div.textContent = c.name + (c.phone ? ' — ' + c.phone : '');
      div.addEventListener('click', function () {
        selectCustomer(c);
      });
      container.appendChild(div);
    });
    dropdown.classList.remove('hidden');
  }

  function validateCreditRequirements() {
    if (!isCreditMethod(selectedPaymentMethod)) return true;

    if (!selectedCustomerId) {
      toast.error('Selecciona un cliente para la venta fiada');
      return false;
    }

    if (selectedPaymentMethod === 'Mixto') {
      const total = getCartTotal();
      const amountPaid = parseFloat(document.getElementById('amountPaidInput').value);
      if (isNaN(amountPaid) || amountPaid <= 0) {
        toast.error('Ingresa el monto abonado');
        return false;
      }
      if (amountPaid >= total) {
        toast.error('El monto abonado debe ser menor al total (usa Efectivo si paga todo)');
        return false;
      }
    }

    return true;
  }

  // ===== CONFIRMAR VENTA =====
  function showConfirmModal() {
    const summary = document.getElementById('modalCartSummary');
    let total = 0;
    summary.innerHTML = '';
    cart.forEach(function (row) {
      const lineTotal = row.quantity * row.unit_price;
      total += lineTotal;
      const div = document.createElement('div');
      div.className = 'modal-summary-item';
      div.innerHTML =
        '<div class="modal-summary-item__info"><span class="modal-summary-item__name">' + escapeHtml(row.name) + '</span><span class="modal-summary-item__qty">x' + formatQuantity(row.quantity, row.sale_unit) + '</span></div>' +
        '<span class="modal-summary-item__price">$' + lineTotal.toFixed(2) + '</span>';
      summary.appendChild(div);
    });
    document.getElementById('modalTotal').textContent = '$' + total.toFixed(2);
    openConfirmModal();
    updateCreditSectionVisibility();
  }

  // ===== ULTIMO TICKET =====
  function showLastTicket(cartData, total, paymentMethod, pending) {
    const container = document.getElementById('lastTicketContent');
    const items = [];
    cartData.forEach(function (row) {
      items.push(escapeHtml(row.name) + ' x' + formatQuantity(row.quantity, row.sale_unit));
    });

    let pendingBadge = '';
    if (pending && pending > 0) {
      pendingBadge = '<span class="last-ticket-badge last-ticket-badge--pending">Pendiente $' + pending.toFixed(2) + '</span>';
    }

    container.innerHTML =
      '<div class="last-ticket-items">' +
        '<span class="last-ticket-items-text">' + items.join(' · ') + '</span>' +
      '</div>' +
      '<span class="last-ticket-badge last-ticket-badge--payment">' + escapeHtml(paymentMethod || 'Efectivo') + '</span>' +
      pendingBadge +
      '<div class="last-ticket-total">$' + total.toFixed(2) + '</div>';

    document.getElementById('lastTicket').classList.remove('hidden');
  }

  // ===== INICIALIZACION =====
  function initSalesForm() {
    // Reloj
    setInterval(updateClock, 1000);
    updateClock();

    // Contador de ventas hoy
    updateTodaySalesCount();

    // Búsqueda de productos
    const searchEl = document.getElementById('search');
    if (searchEl) {

      // ── SCANNER: Anti-doble-disparo (CR+LF) ──────────────────────────────
      let lastEnterTime = 0;
      searchEl.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        const now = Date.now();
        if (now - lastEnterTime < 50) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        lastEnterTime = now;
      }, true);

      searchEl.addEventListener('keydown', async function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const raw = e.target.value;
        if (!raw.trim()) return;
        const parsed = parseTerm(raw);
        const results = await searchItems(parsed.code);
        if (!results.length) {
          e.target.value = '';
          hideSuggestions();
          return;
        }
        const exact = results.find(function (r) {
          return r.barrs_code === parsed.code;
        });
        if (exact) {
          addToCart(exact, parsed.qty);
          e.target.value = '';
          hideSuggestions();
          return;
        }
        if (results.length === 1) {
          addToCart(results[0], parsed.qty);
          e.target.value = '';
          hideSuggestions();
          return;
        }
        const sugBox = document.getElementById('suggestions');
        if (!sugBox.classList.contains('hidden')) {
          addToCart(results[0], parsed.qty);
          e.target.value = '';
          hideSuggestions();
        } else {
          renderSuggestions(results);
        }
      });

      searchEl.addEventListener('input', function (e) {
        clearTimeout(searchTimer);
        const val = e.target.value.trim();
        if (!val) {
          hideSuggestions();
          return;
        }
        searchTimer = setTimeout(async function () {
          renderSuggestions(await searchItems(parseTerm(val).code));
        }, 180);
      });
    }

    // ── Búsqueda de cliente (fiado) ──────────────────────────────────────
    const customerInputEl = document.getElementById('customerInput');
    if (customerInputEl) {
      customerInputEl.addEventListener('input', function (e) {
        const val = e.target.value.trim();

        // Si el usuario edita el texto manualmente, invalida la seleccion previa
        if (val !== selectedCustomerName) {
          selectedCustomerId = null;
          document.getElementById('customerIdInput').value = '';
          document.getElementById('customerBalanceInfo').classList.add('hidden');
        }

        clearTimeout(customerSearchTimer);
        if (!val) {
          hideCustomerSuggestions();
          return;
        }
        customerSearchTimer = setTimeout(async function () {
          renderCustomerSuggestions(await searchCustomers(val));
        }, 220);
      });

      document.addEventListener('click', function (e) {
        if (!e.target.closest('#customerInput') && !e.target.closest('#customerSuggestionsDropdown')) {
          hideCustomerSuggestions();
        }
      });
    }

    // Monto abonado (Mixto) recalcula saldo proyectado en vivo
    const amountPaidInputEl = document.getElementById('amountPaidInput');
    if (amountPaidInputEl) {
      amountPaidInputEl.addEventListener('input', updateProjectedBalance);
    }

    // Boton "Forzar" tras superar el limite de credito
    const forceCreditBtn = document.getElementById('forceCreditBtn');
    if (forceCreditBtn) {
      forceCreditBtn.addEventListener('click', function () {
        pendingForceCredit = true;
        toast.warning('Se forzará el límite de crédito al procesar la venta');
        document.getElementById('creditLimitWarning').classList.add('hidden');
      });
    }

    // ── SCANNER: Focus trap global ────────────────────────────────────────
    document.addEventListener('keydown', function (e) {
      const tag = document.activeElement && document.activeElement.tagName;
      const isEditable = (
        tag === 'INPUT' || tag === 'TEXTAREA' ||
        (document.activeElement && document.activeElement.isContentEditable)
      );
      const modalOpen = isConfirmModalOpen();
      if (isEditable || modalOpen) return;

      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        searchEl.focus();
      }
    });

    // Vaciar carrito
    const clearCartBtn = document.getElementById('clearCart');
    if (clearCartBtn) {
      clearCartBtn.addEventListener('click', async function () {
        if (cart.size && await confirmDialog('Vaciar todo el carrito?')) {
          cart.clear();
          document.getElementById('lastAdded').classList.add('hidden');
          document.getElementById('cashReceived').value = '';
          renderCart();
          focusSearch();
        }
      });
    }

    // Confirmar venta
    const confirmBtn = document.getElementById('confirmSale');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        if (!cart.size) return;
        const missing = getRowMissingPrice();
        if (missing) {
          toast.warning('Definí el precio de "' + missing.name + '"');
          return;
        }
        showConfirmModal();
      });
    }

    // Cancelar modal
    const modalCancelBtn = document.getElementById('modalCancel');
    if (modalCancelBtn) {
      modalCancelBtn.addEventListener('click', function () {
        closeConfirmModal();
        focusSearch();
      });
    }

    // Cash received input
    const cashInput = document.getElementById('cashReceived');
    if (cashInput) {
      cashInput.addEventListener('input', updateChangeCalc);
    }

    // Toggle calculadora
    const toggleBtn = document.getElementById('toggleChangeCalc');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        changeCalcOpen = !changeCalcOpen;
        document.getElementById('changeCalcBody').classList.toggle('hidden', !changeCalcOpen);
        document.getElementById('changeCalcArrow').classList.toggle('change-calc-arrow--open', changeCalcOpen);
      });
    }

    // Payment method selection
    const paymentGroup = document.getElementById('paymentMethodGroup');
    if (paymentGroup) {
      paymentGroup.addEventListener('click', function (e) {
        const btn = e.target.closest('.payment-method-btn');
        if (!btn) return;
        selectedPaymentMethod = btn.dataset.method;
        document.querySelectorAll('.payment-method-btn').forEach(function (b) {
          b.classList.remove('active');
        });
        btn.classList.add('active');
        updateCreditSectionVisibility();
      });
    }

    // Modal confirm button
    const modalConfirmBtn = document.getElementById('modalConfirm');
    if (modalConfirmBtn) {
      modalConfirmBtn.addEventListener('click', async function () {
        if (getRowMissingPrice()) {
          toast.warning('Falta definir el precio de un producto');
          return;
        }
        if (!validateCreditRequirements()) return;

        const btn = this;
        btn.disabled = true;
        btn.innerHTML = '<svg class="confirm-spinner-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10"/></svg>Procesando...';

        const payload = Array.from(cart.values()).map(function (r) {
          const line = { item_id: r.id, quantity: r.quantity };
          // El precio solo se envía en productos de precio libre; para el resto manda el de la base
          if (r.custom_price) line.price = r.unit_price;
          return line;
        });

        const requestBody = {
          items: payload,
          payment_method: selectedPaymentMethod
        };

        if (isCreditMethod(selectedPaymentMethod)) {
          requestBody.customer_id = selectedCustomerId;
          if (selectedPaymentMethod === 'Mixto') {
            requestBody.amount_paid = parseFloat(document.getElementById('amountPaidInput').value);
          }
          if (pendingForceCredit) {
            requestBody.force_credit = true;
          }
        }

        const result = await submitSale(requestBody);

        if (result.response.ok) {
          const total = getCartTotal();
          let paidNow = total;
          if (selectedPaymentMethod === 'Fiado') paidNow = 0;
          if (selectedPaymentMethod === 'Mixto') paidNow = parseFloat(document.getElementById('amountPaidInput').value) || 0;
          const pending = Math.max(0, total - paidNow);

          showLastTicket(cart, total, selectedPaymentMethod, pending);

          selectedPaymentMethod = 'Efectivo';
          document.querySelectorAll('.payment-method-btn').forEach(function (b) {
            b.classList.toggle('active', b.dataset.method === 'Efectivo');
          });
          resetCreditState();
          updateCreditSectionVisibility();

          updateTodaySalesCount();
          document.getElementById('lastAdded').classList.add('hidden');
          document.getElementById('cashReceived').value = '';
          focusSearch();
          clearCart();
          clearSearch();
          toast.success('Venta registrada exitosamente');
        } else if (result.data && result.data.code === 'credit_limit_exceeded') {
          toast.error((result.data && result.data.error) || 'El cliente supera el límite de crédito');
          const warning = document.getElementById('creditLimitWarning');
          const warningText = document.getElementById('creditLimitWarningText');
          const forceBtn = document.getElementById('forceCreditBtn');
          if (warning && warningText) {
            warning.classList.remove('hidden');
            warningText.textContent = (result.data && result.data.error) || 'El cliente supera el límite de crédito';
            if (forceBtn) forceBtn.classList.toggle('hidden', !currentUserIsAdmin());
          }
        } else {
          toast.error((result.data && result.data.error) || 'Error al registrar venta');
        }

        closeConfirmModal();
        btn.disabled = false;
        btn.innerHTML = '<svg class="confirm-submit-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>Procesar Venta';
      });
    }

    // Cerrar último ticket
    const closeLastTicketBtn = document.getElementById('closeLastTicket');
    if (closeLastTicketBtn) {
      closeLastTicketBtn.addEventListener('click', function () {
        document.getElementById('lastTicket').classList.add('hidden');
      });
    }

    // Cerrar sugerencias al hacer click afuera
    document.addEventListener('click', function (e) {
      if (!e.target.closest('#search') && !e.target.closest('#suggestions')) {
        hideSuggestions();
      }
    });

    // Atajos de teclado
    document.addEventListener('keydown', async function (e) {
      const modalOpen = isConfirmModalOpen();

      // ── Alt+F: foco al buscador ──────────────────────────────────────────
      if (e.altKey && e.key === 'f') {
        e.preventDefault();
        focusSearch();
      }

      // ── Alt+V: abre modal de confirmación (si hay items) ────────────────
      if (e.altKey && e.key === 'v') {
        e.preventDefault();
        if (!modalOpen && cart.size) showConfirmModal();
      }

      // ── Alt+C: toggle calculadora de cambio ──────────────────────────────
      if (e.altKey && e.key === 'c') {
        e.preventDefault();
        document.getElementById('toggleChangeCalc').click();
        if (changeCalcOpen) {
          setTimeout(function () {
            document.getElementById('cashReceived').focus();
          }, 100);
        }
      }

      // ── Ctrl+Supr: vacia el carrito ────────────────────────────────────────
      if (e.ctrlKey && e.key === 'Delete') {
        e.preventDefault();
        if (cart.size && await confirmDialog('Vaciar todo el carrito?')) {
          cart.clear();
          document.getElementById('lastAdded').classList.add('hidden');
          document.getElementById('cashReceived').value = '';
          renderCart();
          focusSearch();
        }
      }

      // ── Escape: cierra modal / sugerencias ───────────────────────────────
      if (e.key === 'Escape') {
        if (modalOpen) {
          closeConfirmModal();
          focusSearch();
        } else {
          hideSuggestions();
        }
      }

      // ── Atajos exclusivos del modal de confirmación ──────────────────────
      if (modalOpen) {

        // Enter: procesa venta (salvo foco en Cancelar, cliente o monto)
        const activeId = document.activeElement && document.activeElement.id;
        const isTypingField = activeId === 'customerInput' || activeId === 'amountPaidInput';
        if (e.key === 'Enter' && document.activeElement !== document.getElementById('modalCancel') && !isTypingField) {
          e.preventDefault();
          const confirmBtn = document.getElementById('modalConfirm');
          if (confirmBtn && !confirmBtn.disabled) confirmBtn.click();
        }

        // Alt+E / Alt+T / Alt+R: Efectivo / Tarjeta / Transferencia
        // Alt+O / Alt+M: Fiado ("dObe") / Mixto
        if (e.altKey && (e.key === 'e' || e.key === 't' || e.key === 'r' || e.key === 'o' || e.key === 'm')) {
          e.preventDefault();
          const map = { e: 'Efectivo', t: 'Tarjeta', r: 'Transferencia', o: 'Fiado', m: 'Mixto' };
          const btn = document.querySelector('.payment-method-btn[data-method="' + map[e.key] + '"]');
          if (btn) btn.click();
        }

        // Tab / Shift+Tab: cicla los métodos de pago (solo si el foco no está en un campo de texto del modal)
        if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !isTypingField) {
          const methods = Array.from(document.querySelectorAll('.payment-method-btn'));
          const activeIdx = methods.findIndex(function (b) { return b.classList.contains('active'); });
          if (activeIdx !== -1) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const next = e.shiftKey
              ? (activeIdx - 1 + methods.length) % methods.length
              : (activeIdx + 1) % methods.length;
            methods[next].click();
          }
        }
      }
    });

    // Inicial render
    focusSearch();
    renderCart();
  }

  // ===== ACTUALIZAR CONTADOR VENTAS HOY =====
  async function updateTodaySalesCount() {
    const count = await fetchTodaysSalesCount();
    const el = document.getElementById('todaySalesCount');
    if (el) el.textContent = count + ' venta' + (count !== 1 ? 's' : '') + ' hoy';
  }

  // ===== INICIAR AL CARGAR EL DOM =====
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSalesForm);
  } else {
    initSalesForm();
  }
})();
