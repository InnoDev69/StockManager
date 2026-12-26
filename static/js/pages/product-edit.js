/**
 * product-edit.js — Edición de producto.
 * Detecta cambios sin guardar, valida el formulario, guarda con PUT
 * /api/products/:id y gestiona el código de barras (regenerar / editar).
 */
(function () {
  'use strict';

  const http = Stockly.core.http;
  const toast = Stockly.ui.toast;
  const confirmDialog = Stockly.ui.confirm;
  const modal = Stockly.ui.modal;

  const form = document.getElementById('product-form');
  const unsavedAlert = document.getElementById('unsaved-changes');
  const inputs = form.querySelectorAll('input, select');
  const initialValues = {};
  let pendingNavigation = null;

  function inputValue(inp) {
    return inp.type === 'checkbox' ? String(inp.checked) : inp.value;
  }

  // ===== Tipo de producto (sin control de stock / precio libre) =====
  function syncProductTypeFields() {
    const stockFields = document.getElementById('stock-fields');
    const priceField = document.getElementById('price-field');
    // Los valores guardados no se tocan: solo se ocultan los campos que no aplican.
    if (stockFields) stockFields.hidden = form.no_track_stock.checked;
    if (priceField) priceField.hidden = form.allow_custom_price.checked;
    const quantityStep = form.sale_unit && form.sale_unit.value === 'kg' ? '0.001' : '1';
    if (form.quantity) form.quantity.step = quantityStep;
    if (form.min_quantity) form.min_quantity.step = quantityStep;
  }
  form.no_track_stock.addEventListener('change', syncProductTypeFields);
  form.allow_custom_price.addEventListener('change', syncProductTypeFields);
  if (form.sale_unit) form.sale_unit.addEventListener('change', syncProductTypeFields);
  syncProductTypeFields();

  // Guardar valores iniciales
  inputs.forEach(input => {
    initialValues[input.name] = inputValue(input);
  });

  function hasUnsavedChanges() {
    return Array.from(inputs).some(
      inp => inputValue(inp) !== initialValues[inp.name]
    );
  }

  // Detectar cambios
  inputs.forEach(input => {
    input.addEventListener('change', () => {
      unsavedAlert.hidden = !hasUnsavedChanges();
    });
  });

  function showUnsavedChangesModal(onLeave) {
    confirmDialog('Tienes cambios sin guardar. ¿Deseas abandonar la página sin guardarlos?', {
      title: 'Cambios sin guardar',
      confirmText: 'Abandonar',
      cancelText: 'Continuar editando',
      variant: 'danger'
    }).then((leave) => {
      if (leave) onLeave();
    });
  }

  // Detectar navegación en links
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (link && !link.target && hasUnsavedChanges()) {
      e.preventDefault();
      pendingNavigation = link.href;
      showUnsavedChangesModal(() => {
        window.location.href = pendingNavigation;
      });
    }
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();

    const productId = document.getElementById('product-id').value;
    const form = this;

    document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
    document.getElementById('form-validation-error').hidden = true;

    const errors = validateProductForm(form);
    if (errors.length > 0) {
      const errorDiv = document.getElementById('form-validation-error');
      const message = document.createElement('strong');
      message.textContent = 'Por favor, corrige los siguientes errores:';
      const list = document.createElement('ul');
      list.className = 'pf-error-list';
      errors.forEach(text => {
        const item = document.createElement('li');
        item.textContent = text;
        list.appendChild(item);
      });
      errorDiv.replaceChildren(message, list);
      errorDiv.hidden = false;
      return;
    }

    const data = {
      name: form.name.value.trim(),
      description: form.description.value.trim(),
      quantity: form.sale_unit.value === 'unit' ? parseInt(form.quantity.value) : parseFloat(form.quantity.value.toString().replace(',', '.')),
      min_quantity: form.sale_unit.value === 'unit' ? parseInt(form.min_quantity.value) : parseFloat(form.min_quantity.value.toString().replace(',', '.')),
      price: parseFloat(form.price.value),
      track_stock: !form.no_track_stock.checked,
      allow_custom_price: form.allow_custom_price.checked,
      sale_unit: form.sale_unit.value,
      status: parseInt(form.status.value),
      expiration_date: form.expiration_date.value.trim() ? convertDateFormat(form.expiration_date.value) : null
    };

    try {
      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Guardando...';

      await http.put(`/api/products/${productId}`, data);

      toast.success('Producto actualizado exitosamente', { duration: 3000 });
      Array.from(inputs).forEach(input => {
        initialValues[input.name] = inputValue(input);
      });
      unsavedAlert.hidden = true;

      setTimeout(() => {
        window.location.href = form.dataset.detailUrl;
      }, 1500);
    } catch (error) {
      if (error && error.status) {
        toast.error((error.data && error.data.error) || 'Error al actualizar producto');
      } else {
        console.error('Error:', error);
        toast.error('Error de conexión al servidor');
      }
    } finally {
      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Guardar Cambios';
    }
  });

  function validateProductForm(form) {
    const errors = [];
    const name = form.name.value.trim();
    const saleUnit = form.sale_unit?.value || 'unit';
    const quantity = parseFloat(form.quantity.value.toString().replace(',', '.')) || 0;
    const min_quantity = parseFloat(form.min_quantity.value.toString().replace(',', '.')) || 0;
    const price = parseFloat(form.price.value) || 0;

    if (!name) errors.push('El nombre del producto es obligatorio');
    if (!form.no_track_stock.checked) {
      if (quantity < 0) errors.push('El stock no puede ser negativo');
      if (min_quantity < 0) errors.push('El stock mínimo no puede ser negativo');
      if (quantity < min_quantity) errors.push('El stock actual no puede ser menor que el stock mínimo');
    }
    if (price < 0) errors.push('El precio no puede ser negativo');
    if (saleUnit === 'unit' && (!Number.isInteger(quantity) || !Number.isInteger(min_quantity))) {
      errors.push('Los productos por unidad requieren cantidades enteras');
    }
    if (saleUnit === 'kg') {
      for (const [label, value] of [['stock', form.quantity.value], ['stock mínimo', form.min_quantity.value]]) {
        const text = String(value).trim().replace(',', '.');
        const decimals = text.includes('.') ? text.split('.')[1].length : 0;
        if (decimals > 3) errors.push(`El ${label} admite como máximo tres decimales`);
      }
    }

    return errors;
  }

  function convertDateFormat(dateStr) {
    if (!dateStr) return null;
    const [d, m, y] = dateStr.split('/');
    return `${y}-${m}-${d}`;
  }

  function formatDateForDisplay(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }

  function showInputModal(title, label, placeholder, defaultValue, onSubmit) {
    const field = document.createElement('div');
    field.className = 'pe-modal-field';

    const labelEl = document.createElement('label');
    labelEl.className = 'pe-modal-label';
    labelEl.htmlFor = 'modal-input';
    labelEl.textContent = label;

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'modal-input';
    input.placeholder = placeholder;
    input.className = 'pe-modal-input';
    input.value = defaultValue;

    const hint = document.createElement('small');
    hint.className = 'pe-modal-hint';
    hint.textContent = 'Deja vacío para generar automáticamente un código PRD######';

    field.append(labelEl, input, hint);

    const controller = modal({
      title: title,
      content: field,
      actions: [
        { label: 'Cancelar', variant: 'ghost' },
        {
          id: 'modal-submit',
          label: 'Guardar',
          variant: 'primary',
          onClick: () => onSubmit(input.value.trim())
        }
      ],
      onOpen: () => {
        input.focus();
        input.select();
      }
    });

    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const value = input.value.trim();
        controller.close();
        onSubmit(value);
      }
    });
  }

  async function regeneratorBarcode(productId) {
    confirmDialog('¿Deseas generar un código automático PRD###### para este producto?', {
      title: 'Generar Código de Barras',
      confirmText: 'Confirmar',
      cancelText: 'Cancelar'
    }).then(async (ok) => {
      if (!ok) return;
      try {
        const data = await http.post(`/products/${productId}/barcode/regenerate`);
        document.getElementById('barrs_code').value = data.barrs_code;
        toast.success(`Código generado: ${data.barrs_code}`);
      } catch (error) {
        console.error(error);
        toast.error(error.message || 'Error inesperado');
      }
    });
  }

  function editarBarcode(productId) {
    const currentValue = document.getElementById('barrs_code').value;
    showInputModal(
      'Editar Código de Barras',
      'Código de Barras',
      'EAN / UPC / Code128',
      currentValue,
      async function (newCode) {
        if (newCode === '') {
          regeneratorBarcode(productId);
          return;
        }

        try {
          const data = await http.put(`/products/${productId}/barcode/update`, { barrs_code: newCode });
          document.getElementById('barrs_code').value = data.barrs_code;
          toast.success(`Código actualizado: ${data.barrs_code}`);
        } catch (error) {
          console.error(error);
          toast.error(error.message || 'Error inesperado');
        }
      }
    );
  }

  window.regeneratorBarcode = regeneratorBarcode;
  window.editarBarcode = editarBarcode;

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;
    const productId = trigger.dataset.productId;
    if (trigger.dataset.action === 'regenerate-barcode') {
      regeneratorBarcode(productId);
    } else if (trigger.dataset.action === 'edit-barcode') {
      editarBarcode(productId);
    }
  });

  // Initialize CalendarPicker for expiration date field
  document.addEventListener('DOMContentLoaded', function () {
    if (typeof CalendarPicker !== 'undefined') {
      const input = document.querySelector('input[name="expiration_date"]');
      if (input) {
        // Convertir fecha del backend (YYYY-MM-DD) a formato de display (DD/MM/YYYY)
        if (input.value) {
          input.value = formatDateForDisplay(input.value);
        }

        const minYear = parseInt(input.dataset.calendarMinYear) || 2020;
        const maxYear = parseInt(input.dataset.calendarMaxYear) || 2030;
        new CalendarPicker('input[name="expiration_date"]', {
          minYear: minYear,
          maxYear: maxYear
        });
      }
    }
  });
})();
