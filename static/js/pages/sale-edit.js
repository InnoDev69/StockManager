/**
 * sale-edit.js — Edición de venta.
 * Carga la venta, edita carrito, vendedor y método de pago.
 */
(function () {
  'use strict';

  const http = Stockly.core.http;
  const format = Stockly.core.format;
  const validator = Stockly.core.validator;
  const toast = Stockly.ui.toast;
  const openModal = Stockly.ui.modal;

  const formatQuantity = format.formatQuantity;
  const formatPrice = format.formatPrice;
  const checkSaleQuantity = validator.validateQuantity;

  const cart = new Map();
  let currentSaleId = null;
  let selectedPaymentMethod = 'Efectivo';

  let activeEmptyCartModal = null;
  let activeConfirmModal = null;

  // Obtener ID de venta de la URL
  function getSaleIdFromURL() {
    const match = window.location.pathname.match(/\/sales\/(\d+)\/edit/);
    return match ? parseInt(match[1], 10) : null;
  }

  function restoreEmptyCartModalNodes() {
    const staging = document.getElementById('emptyCartModalStaging');
    if (!staging) return;
    const body = document.getElementById('emptyCartModalBody');
    if (body) staging.appendChild(body);
  }

  function openEmptyCartModal() {
    if (activeEmptyCartModal) return;
    const body = document.getElementById('emptyCartModalBody');
    activeEmptyCartModal = openModal({
      id: 'emptyCartModal',
      className: 'sale-confirm-modal sale-edit-confirm-modal',
      showClose: false,
      content: body,
      onClose: function () {
        activeEmptyCartModal = null;
        restoreEmptyCartModalNodes();
      }
    });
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
      className: 'sale-confirm-modal sale-edit-confirm-modal',
      showClose: false,
      content: body,
      footer: footer,
      onClose: function () {
        activeConfirmModal = null;
        restoreConfirmModalNodes();
      }
    });
  }

  function closeConfirmModal() {
    if (activeConfirmModal) activeConfirmModal.close();
  }

  // Cargar datos de la venta
  async function loadSaleData() {
    currentSaleId = getSaleIdFromURL();
    if (!currentSaleId) {
      toast.error('ID de venta inválido');
      return;
    }

    try {
      const sale = await http.get('/api/sales/' + currentSaleId + '/edit');

      // Llenar info original
      document.getElementById('pageTitle').textContent = 'Editar Venta #' + sale.id;
      document.getElementById('originalDate').textContent = format.formatDate(sale.date);
      document.getElementById('originalVendedor').textContent = sale.vendedor || '-';
      document.getElementById('originalPayment').textContent = sale.payment_method || '-';

      // Precargar carrito
      sale.items.forEach(function (item) {
        cart.set(item.item_id, {
          id: item.item_id,
          name: item.name,
          unit_price: item.price,
          quantity: item.quantity,
          max_stock: item.quantity + 1000, // permitir edición
          custom_price: item.allow_custom_price === true,
          sale_unit: item.sale_unit || 'unit'
        });
      });

      // Cargar vendedor y método
      document.getElementById('vendedorInput').value = sale.vendedor || '';
      document.getElementById('vendorIdInput').value = sale.vendor_id || '';
      selectedPaymentMethod = sale.payment_method || 'Efectivo';
      activatePaymentMethod(selectedPaymentMethod);

      renderCart();
      document.getElementById('emptyCart').classList.add('hidden');
      document.getElementById('cartSummaryLine').classList.remove('hidden');
    } catch (error) {
      logger.error('Error cargando venta:', error);
      toast.error('Error al cargar la venta');
    }
  }

  function activatePaymentMethod(method) {
    document.querySelectorAll('.payment-method-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.method === method);
    });
    selectedPaymentMethod = method;
  }

  function renderCart() {
    const container = document.getElementById('cartItems');
    container.innerHTML = '';
    let total = 0, itemCount = 0, typeCount = 0;

    if (!cart.size) {
      document.getElementById('emptyCart').classList.remove('hidden');
      document.getElementById('cartSummaryLine').classList.add('hidden');
      document.getElementById('updateSaleBtn').disabled = true;
    } else {
      document.getElementById('emptyCart').classList.add('hidden');
      document.getElementById('cartSummaryLine').classList.remove('hidden');
      document.getElementById('updateSaleBtn').disabled = !!getMissingPrice();

      cart.forEach(function (item, item_id) {
        const itemSubtotal = item.unit_price * item.quantity;
        total += itemSubtotal;
        typeCount++;
        itemCount += item.quantity;

        const div = document.createElement('div');
        div.className = 'cart-item';
        div.innerHTML = `
          <div class="cart-item-info">
            <div class="cart-item-name">${item.name}</div>
            <div class="cart-item-price">${item.custom_price
              ? '<input type="number" class="price-input" min="0.01" step="0.01" placeholder="Precio" value="' + (item.unit_price > 0 ? item.unit_price : '') + '" data-id="' + item_id + '"> ' + (item.sale_unit === 'kg' ? 'por kg' : 'c/u')
              : formatPrice(item.unit_price, item.sale_unit)}</div>
          </div>
          <div class="qty-controls">
            <button type="button" class="qty-btn qty-dec" data-id="${item_id}">−</button>
            ${item.sale_unit === 'kg'
              ? `<input type="text" inputmode="decimal" autocomplete="off" class="qty-value" value="${item.quantity}" data-id="${item_id}">`
              : `<input type="number" class="qty-value" value="${item.quantity}" min="1" step="1" data-id="${item_id}">`}
            <button type="button" class="qty-btn qty-inc" data-id="${item_id}">+</button>
          </div>
          <div class="cart-item-subtotal">$${itemSubtotal.toFixed(2)}</div>
          <button type="button" class="cart-remove-btn" data-id="${item_id}" title="Eliminar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        `;
        container.appendChild(div);
      });
    }

    document.getElementById('cartCount').textContent = typeCount;
    const hasKg = Array.from(cart.values()).some(function (item) { return item.sale_unit === 'kg'; });
    document.getElementById('cartItemTypes').textContent = typeCount + (typeCount === 1 ? ' producto' : ' productos');
    document.getElementById('cartTotalUnits').textContent = hasKg ? '' : formatQuantity(itemCount, 'unit');
    document.getElementById('cartGrandDisplay').textContent = '$' + total.toFixed(2);
  }

  function changeQty(item_id, delta) {
    const item = cart.get(item_id);
    if (item) {
      const step = item.sale_unit === 'kg' ? 0.001 : 1;
      const next = Math.round((item.quantity + (delta * step)) * 1000) / 1000;
      item.quantity = item.sale_unit === 'kg'
        ? Math.max(0.001, next)
        : Math.max(1, next);
      renderCart();
    }
  }

  function setQty(item_id, value) {
    const item = cart.get(item_id);
    if (!item) return;
    const check = checkSaleQuantity(value, item.sale_unit);
    if (check.error) {
      toast.warning(check.error);
      return;
    }
    item.quantity = check.value;
    renderCart();
  }

  function removeFromCart(item_id) {
    if (cart.size === 1) {
      showEmptyCartConfirmModal(item_id);
    } else {
      cart.delete(item_id);
      renderCart();
    }
  }

  // Devuelve la primera línea de precio libre sin precio válido (o null si están todas completas)
  function getMissingPrice() {
    for (const item of cart.values()) {
      if (item.custom_price && !(item.unit_price > 0)) return item;
    }
    return null;
  }

  function setPrice(item_id, value) {
    const item = cart.get(item_id);
    if (!item) return;
    const v = parseFloat(value);
    item.unit_price = (isFinite(v) && v > 0) ? Math.round(v * 100) / 100 : 0;
    if (value !== '' && item.unit_price <= 0) {
      toast.warning('El precio debe ser mayor a 0');
    }
    renderCart();
  }

  function prepareUpdatePayload() {
    if (!cart.size) {
      toast.error(' El carrito está vacío. Debe haber al menos un producto para guardar la venta.');
      return null;
    }

    const vendor_id = parseInt(document.getElementById('vendorIdInput').value.trim());
    if (!vendor_id || isNaN(vendor_id)) {
      toast.error('Selecciona un vendedor válido');
      return null;
    }

    const missing = getMissingPrice();
    if (missing) {
      toast.error(`Definí el precio de "${missing.name}"`);
      return null;
    }

    const items = Array.from(cart.values()).map(function (item) {
      const line = { item_id: item.id, quantity: item.quantity };
      // El precio solo se envía en productos de precio libre; para el resto manda el de la base
      if (item.custom_price) line.price = item.unit_price;
      return line;
    });

    return {
      items: items,
      vendor_id: vendor_id,
      payment_method: selectedPaymentMethod
    };
  }

  function showEmptyCartConfirmModal(item_id) {
    document.getElementById('emptyCartKeep').onclick = function () {
      if (activeEmptyCartModal) activeEmptyCartModal.close();
    };

    document.getElementById('emptyCartDelete').onclick = function () {
      if (activeEmptyCartModal) activeEmptyCartModal.close();
      window.location.href = '/sales';
    };

    openEmptyCartModal();
  }

  function showConfirmModal() {
    const payload = prepareUpdatePayload();
    if (!payload) return;

    const cartSummaryHTML = Array.from(cart.values())
      .map(function (item) {
        return `
          <div class="modal-summary-item">
            <div class="modal-summary-item__info">
              <span class="modal-summary-item__name">${item.name}</span>
              <span class="modal-summary-item__qty">x${formatQuantity(item.quantity, item.sale_unit)}</span>
            </div>
            <span class="modal-summary-item__price">$${(item.unit_price * item.quantity).toFixed(2)}</span>
          </div>
        `;
      }).join('');

    document.getElementById('modalCartSummary').innerHTML = cartSummaryHTML;

    const total = Array.from(cart.values()).reduce(function (sum, item) {
      return sum + (item.unit_price * item.quantity);
    }, 0);
    document.getElementById('modalTotal').textContent = '$' + total.toFixed(2);

    openConfirmModal();
  }

  // Cerrar modal
  document.getElementById('modalCancel')?.addEventListener('click', function () {
    closeConfirmModal();
  });

  // Confirmar actualización
  document.getElementById('modalConfirm')?.addEventListener('click', async function () {
    const payload = prepareUpdatePayload();
    if (!payload) return;

    try {
      await http.put('/api/sales/' + currentSaleId, payload);

      toast.success('Venta actualizada exitosamente');
      closeConfirmModal();

      setTimeout(function () {
        window.location.href = '/sales';
      }, 1500);
    } catch (error) {
      if (error && error.isHttpError && error.status >= 400) {
        toast.error((error.data && error.data.error) || 'Error al actualizar venta');
        return;
      }
      logger.error('Error:', error);
      toast.error('Error inesperado');
    }
  });

  // Event listeners
  document.getElementById('updateSaleBtn')?.addEventListener('click', showConfirmModal);

  document.querySelectorAll('.payment-method-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      activatePaymentMethod(btn.dataset.method);
    });
  });

  // Delegación de eventos del carrito renderizado
  const cartItems = document.getElementById('cartItems');
  if (cartItems) {
    cartItems.addEventListener('change', function (e) {
      const priceInput = e.target.closest('.price-input');
      if (priceInput) {
        setPrice(parseInt(priceInput.dataset.id, 10), priceInput.value);
        return;
      }
      const qtyInput = e.target.closest('.qty-value');
      if (qtyInput) {
        setQty(parseInt(qtyInput.dataset.id, 10), qtyInput.value);
      }
    });

    cartItems.addEventListener('click', function (e) {
      const decBtn = e.target.closest('.qty-dec');
      if (decBtn) {
        changeQty(parseInt(decBtn.dataset.id, 10), -1);
        return;
      }
      const incBtn = e.target.closest('.qty-inc');
      if (incBtn) {
        changeQty(parseInt(incBtn.dataset.id, 10), 1);
        return;
      }
      const removeBtn = e.target.closest('.cart-remove-btn');
      if (removeBtn) {
        removeFromCart(parseInt(removeBtn.dataset.id, 10));
      }
    });
  }

  // ===== SUGERENCIAS DE VENDEDOR =====
  let vendorSuggestionsTimeout;

  function hideVendorSuggestions() {
    const dropdown = document.getElementById('vendorSuggestionsDropdown');
    if (dropdown) dropdown.classList.add('hidden');
  }

  const vendorSuggestionsContainer = document.getElementById('vendorSuggestionsContainer');
  if (vendorSuggestionsContainer) {
    vendorSuggestionsContainer.addEventListener('click', function (e) {
      const el = e.target.closest('[data-vendor-id]');
      if (!el) return;
      const vendorId = el.getAttribute('data-vendor-id');
      const vendorName = el.getAttribute('data-vendor-name');
      document.getElementById('vendedorInput').value = vendorName;
      document.getElementById('vendorIdInput').value = vendorId;
      document.getElementById('vendorIdInput').dataset.lastUsername = vendorName;
      hideVendorSuggestions();
    });
  }

  document.getElementById('vendedorInput')?.addEventListener('input', function (e) {
    const query = e.target.value.trim();
    clearTimeout(vendorSuggestionsTimeout);

    // Limpiar ID si el input cambió
    if (query !== document.getElementById('vendorIdInput').dataset.lastUsername) {
      document.getElementById('vendorIdInput').value = '';
    }

    if (!query) {
      hideVendorSuggestions();
      return;
    }

    const dropdown = document.getElementById('vendorSuggestionsDropdown');
    const suggestionContainer = document.getElementById('vendorSuggestionsContainer');

    // Mostrar indicador de carga
    dropdown.classList.remove('hidden');
    suggestionContainer.innerHTML = '<div class="suggestion-status suggestion-status--loading">Buscando vendedores...</div>';

    vendorSuggestionsTimeout = setTimeout(async function () {
      try {
        const data = await http.get('/api/suggest/vendors?q=' + encodeURIComponent(query));
        const suggestions = data.data || [];

        if (suggestions.length === 0) {
          suggestionContainer.innerHTML = '<div class="suggestion-status">No se encontraron vendedores</div>';
          return;
        }

        suggestionContainer.innerHTML = suggestions.map(function (vendor, idx) {
          return `
            <div class="vendor-suggestion" data-vendor-id="${vendor.id}" data-vendor-name="${vendor.username}" data-index="${idx}">
              <div class="vendor-suggestion__name">${vendor.username}</div>
              <div class="vendor-suggestion__email">${vendor.email || ''}</div>
            </div>
          `;
        }).join('');
      } catch (error) {
        console.error('Error fetching suggestions:', error);
        suggestionContainer.innerHTML = '<div class="suggestion-status suggestion-status--error">Error buscando vendedores</div>';
      }
    }, 300);
  });

  // Cerrar dropdown al hacer click fuera
  document.addEventListener('click', function (e) {
    if (!e.target.closest('[id="vendedorInput"]') &&
        !e.target.closest('[id="vendorSuggestionsDropdown"]')) {
      hideVendorSuggestions();
    }
  });

  // Cargar datos cuando la página se carga
  document.addEventListener('DOMContentLoaded', loadSaleData);
})();
