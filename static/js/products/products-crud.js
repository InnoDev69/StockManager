/**
 * Products CRUD - Gestión de productos
 * Maneja formularios de creación, edición y eliminación de productos
 */

const productsHttp = Stockly.core.http;
const productsToast = Stockly.ui.toast;
const productsModal = Stockly.ui.modal;

// ===== INICIALIZACION =====
function initProductsForm() {
  initProductFormSubmit();
  initNumberInputLimits();
  initSaleUnitFields();
  initDatePicker();
  initBarcodeAutofill();
  initProductTypeToggles();
}

// ===== TIPO DE PRODUCTO (sin control de stock / precio libre) =====
function initProductTypeToggles() {
  const form = document.getElementById('product-form');
  if (!form || !form.no_track_stock) return;
  const sync = () => syncProductTypeFields(form);
  form.no_track_stock.addEventListener('change', sync);
  form.allow_custom_price.addEventListener('change', sync);
  sync();
}

function syncProductTypeFields(form) {
  const noStock = form.no_track_stock.checked;
  const customPrice = form.allow_custom_price.checked;
  const stockFields = document.getElementById('stock-fields');
  const priceField = document.getElementById('price-field');
  if (stockFields) stockFields.hidden = noStock;
  if (priceField) priceField.hidden = customPrice;
  // Los campos ocultos quedan en 0 para no arrastrar valores escritos antes
  if (noStock) { form.quantity.value = 0; form.min_quantity.value = 0; }
  if (customPrice) form.price.value = 0;
}

// ===== LIMITAR INPUTS NUMÉRICOS =====
function initNumberInputLimits() {
  document.querySelectorAll('input[type="number"][max]').forEach(input => {
    input.addEventListener('input', function() {
      const max = parseFloat(this.max);
      const min = parseFloat(this.min) || 0;
      let value = parseFloat(this.value);

      if (value > max) this.value = max;
      if (value < min) this.value = min;
    });
  });
}

// ===== DATE PICKER =====
function initDatePicker() {
  const expirationInput = document.querySelector('input[name="expiration_date"]');
  if (expirationInput && typeof CalendarPicker !== 'undefined') {
    const minYear = parseInt(expirationInput.dataset.calendarMinYear) || 2020;
    const maxYear = parseInt(expirationInput.dataset.calendarMaxYear) || 2030;
    new CalendarPicker('input[name="expiration_date"]', {
      minYear: minYear,
      maxYear: maxYear
    });
  }
}

// ===== VALIDAR FORMULARIO CLIENTE =====
function validateProductForm(form) {
  const errors = [];
  const barrs_code = form.barrs_code.value.trim();
  const name = form.name.value.trim();
  const saleUnit = form.sale_unit?.value || 'unit';
  const quantity = parseProductStock(form.quantity.value) ?? 0;
  const min_quantity = parseProductStock(form.min_quantity.value) ?? 0;
  const price = parseFloat(form.price.value) || 0;
  const noStock = !!(form.no_track_stock && form.no_track_stock.checked);
  const customPrice = !!(form.allow_custom_price && form.allow_custom_price.checked);

  if (barrs_code && barrs_code.length < 3) errors.push('El código de barras debe tener al menos 3 caracteres');
  if (!name) errors.push('El nombre del producto es obligatorio');
  if (name.length < 2) errors.push('El nombre debe tener al menos 2 caracteres');
  if (!noStock) {
    if (quantity < 0) errors.push('El stock no puede ser negativo');
    if (min_quantity < 0) errors.push('El stock mínimo no puede ser negativo');
    if (quantity < min_quantity) errors.push('El stock inicial no puede ser menor que el stock mínimo');
    if (saleUnit === 'unit') {
      if (!validateStockDecimals(form.quantity.value, 'unit')) errors.push('El stock debe ser un número entero');
      if (!validateStockDecimals(form.min_quantity.value, 'unit')) errors.push('El stock mínimo debe ser un número entero');
    } else if (saleUnit === 'kg') {
      if (!validateStockDecimals(form.quantity.value, 'kg')) errors.push('El stock admite como máximo tres decimales');
      if (!validateStockDecimals(form.min_quantity.value, 'kg')) errors.push('El stock mínimo admite como máximo tres decimales');
    }
  }
  if (price < 0) errors.push('El precio no puede ser negativo');

  return errors;
}

// ===== SUBMIT FORM PRODUCTO =====
function initProductFormSubmit() {
  const form = document.getElementById('product-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Limpiar errores previos
    document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
    document.querySelectorAll('input').forEach(el => el.classList.remove('input-error'));
    const globalError = document.getElementById('form-validation-error');
    if (globalError) globalError.hidden = true;
    const successMessage = document.getElementById('product-form-success');
    if (successMessage) successMessage.hidden = true;

    const warning = document.getElementById('form-validation-warning');
    if (warning) warning.hidden = !(Number(form.price.value) === 0 && !(form.allow_custom_price && form.allow_custom_price.checked));

    // Validar en cliente
    const errors = validateProductForm(form);
    if (errors.length > 0) {
      if (globalError) {
        const message = document.createElement('strong');
        message.textContent = 'Por favor, corrige los siguientes errores:';

        const list = document.createElement('ul');
        list.className = 'pf-error-list';
        errors.forEach(errorText => {
          const item = document.createElement('li');
          item.textContent = errorText;
          list.appendChild(item);
        });

        globalError.replaceChildren(message, list);
        globalError.hidden = false;
      }
      return;
    }

    const data = getProductFormData(form);

    try {
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Guardando...';
      }

      await productsHttp.post('/api/products', data);

      if (successMessage) successMessage.hidden = false;
      productsToast.success('Producto agregado exitosamente', { duration: 3000 });
      clearProductForm(form);
    } catch (error) {
      if (error && error.status) {
        handleProductFormError(error.data || {});
      } else {
        console.error('Error:', error);
        productsToast.error('Error de conexión al servidor');
      }
    } finally {
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Agregar Producto';
      }
    }
  });
}

// ===== OBTENER DATOS DEL FORMULARIO =====
function getProductFormData(form) {
  return {
    barcode: form.barrs_code.value.trim(),
    name: form.name.value.trim(),
    description: form.description.value.trim(),
    quantity: parseProductStock(form.quantity.value) ?? 0,
    min_quantity: parseProductStock(form.min_quantity.value) ?? 0,
    price: parseFloat(form.price.value) || 0,
    track_stock: !(form.no_track_stock && form.no_track_stock.checked),
    allow_custom_price: !!(form.allow_custom_price && form.allow_custom_price.checked),
    sale_unit: form.sale_unit?.value || 'unit',
    expiration_date: form.expiration_date?.value ? convertDateFormat(form.expiration_date.value) : null
  };
}

// ===== CONVERTIR FORMATO DE FECHA =====
function convertDateFormat(dateStr) {
  // Convierte DD/MM/YYYY a YYYY-MM-DD
  const [d, m, y] = dateStr.split('/');
  return `${y}-${m}-${d}`;
}

// ===== MANEJAR ERRORES DEL FORMULARIO =====
function handleProductFormError(result) {
  if (result.error) {
    const globalError = document.getElementById('form-validation-error');
    if (globalError) {
      globalError.textContent = result.error;
      globalError.hidden = false;
    }
    productsToast.error(result.error);
  } else {
    productsToast.error('Error al agregar producto');
  }
}

// ===== LIMPIAR FORMULARIO =====
function clearProductForm(form) {
  document.querySelectorAll('input:not([type="checkbox"])').forEach(input => input.value = '');
  if (form.sale_unit) {
    form.sale_unit.value = 'unit';
    form.sale_unit.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const warning = document.getElementById('form-validation-warning');
  if (warning) warning.hidden = true;
  if (form.no_track_stock) {
    form.no_track_stock.checked = false;
    form.allow_custom_price.checked = false;
    syncProductTypeFields(form);
  }
  document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
  resetBarcodeAutofillState();
}

// ======================================================================
// AUTOCOMPLETAR DESDE OPENFOODFACTS (GET /api/products/info/<barcode>)
// ======================================================================
// Al salir del campo de código de barras, se consulta la API. Si hay
// datos disponibles, se le pregunta al usuario (modal) si quiere
// completar el formulario con esa información antes de tocar nada.
// Solo se sobrescriben campos que el usuario todavía no completó.
// ======================================================================

let lastCheckedBarcode = null;
let autofillRequestToken = 0;

function initBarcodeAutofill() {
  const barcodeInput = document.getElementById('barrs_code');
  if (!barcodeInput) return;

  barcodeInput.addEventListener('blur', function() {
    const barcode = barcodeInput.value.trim();
    handleBarcodeBlur(barcode);
  });
}

function resetBarcodeAutofillState() {
  lastCheckedBarcode = null;
  const statusEl = document.getElementById('barcode-info-status');
  if (statusEl) statusEl.remove();
}

function handleBarcodeBlur(barcode) {
  if (!barcode || barcode.length < 3) return;
  if (barcode === lastCheckedBarcode) return;
  // Códigos autogenerados por "Generar" (PRD######) no existen en OpenFoodFacts
  if (/^PRD\d+$/i.test(barcode)) return;

  lastCheckedBarcode = barcode;
  fetchProductInfo(barcode);
}

function getBarcodeStatusEl() {
  let el = document.getElementById('barcode-info-status');
  if (!el) {
    el = document.createElement('small');
    el.id = 'barcode-info-status';
    el.className = 'pf-barcode-status';
    const barcodeInput = document.getElementById('barrs_code');
    if (barcodeInput && barcodeInput.parentElement) {
      barcodeInput.parentElement.appendChild(el);
    }
  }
  el.classList.remove('is-faded');
  return el;
}

function setBarcodeStatus(text, autoFade) {
  const el = getBarcodeStatusEl();
  el.textContent = text;
  if (autoFade) {
    setTimeout(() => { el.classList.add('is-faded'); }, 2500);
  }
}

async function fetchProductInfo(barcode) {
  const requestToken = ++autofillRequestToken;
  setBarcodeStatus('Buscando información del producto...', false);

  try {
    const res = await productsHttp.raw(`/api/products/info/${encodeURIComponent(barcode)}`, {
      credentials: 'same-origin'
    });

    if (requestToken !== autofillRequestToken) return;

    if (res.status === 404) {
      setBarcodeStatus('No se encontró información externa para este código.', true);
      return;
    }

    if (!res.ok) {
      setBarcodeStatus('', false);
      return;
    }

    const data = await res.json();
    setBarcodeStatus('', false);

    if (!data.name && !data.description) return;

    showAutofillConfirmModal(data);

  } catch (error) {
    if (requestToken !== autofillRequestToken) return;
    console.error('Error consultando información del producto:', error);
    setBarcodeStatus('', false);
  }
}

function showAutofillConfirmModal(data) {
  const existing = document.getElementById('autofillModal');
  if (existing) existing.remove();

  const form = document.getElementById('product-form');
  if (!form) return;

  const canFillName = !!data.name && !form.name.value.trim();
  const canFillDescription = !!data.description && !form.description.value.trim();

  if (!canFillName && !canFillDescription) return;

  const extraInfo = [data.brands, data.categories].filter(Boolean).join(' · ');
  const someFieldsSkipped = (!!data.name && !canFillName) || (!!data.description && !canFillDescription);

  const content = document.createElement('div');
  content.className = 'pc-autofill';

  const header = document.createElement('div');
  header.className = 'pc-autofill__header';

  if (data.image_url) {
    const image = document.createElement('img');
    image.src = data.image_url;
    image.alt = '';
    image.width = 48;
    image.height = 48;
    image.className = 'pc-autofill__image';
    image.addEventListener('error', () => {
      image.hidden = true;
    });
    header.appendChild(image);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'pc-autofill__placeholder';
    const svgNs = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(svgNs, 'svg');
    icon.setAttribute('width', '22');
    icon.setAttribute('height', '22');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '2');
    icon.setAttribute('viewBox', '0 0 24 24');

    const circle = document.createElementNS(svgNs, 'circle');
    circle.setAttribute('cx', '11');
    circle.setAttribute('cy', '11');
    circle.setAttribute('r', '8');

    const line = document.createElementNS(svgNs, 'line');
    line.setAttribute('x1', '21');
    line.setAttribute('y1', '21');
    line.setAttribute('x2', '16.65');
    line.setAttribute('y2', '16.65');

    icon.appendChild(circle);
    icon.appendChild(line);
    placeholder.appendChild(icon);
    header.appendChild(placeholder);
  }

  const titleWrap = document.createElement('div');
  titleWrap.className = 'pc-autofill__title-wrap';
  const subtitle = document.createElement('p');
  subtitle.className = 'pc-autofill__subtitle';
  subtitle.textContent = 'vía OpenFoodFacts';
  titleWrap.appendChild(subtitle);
  header.appendChild(titleWrap);

  const prompt = document.createElement('p');
  prompt.className = 'pc-autofill__prompt';
  prompt.textContent = 'Encontramos datos para este código de barras. ¿Querés completar el formulario con esta información?';

  const summary = document.createElement('div');
  summary.className = 'pc-autofill__summary';

  if (data.name) {
    const line = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = 'Nombre:';
    line.appendChild(strong);
    line.appendChild(document.createTextNode(' ' + data.name));
    summary.appendChild(line);
  }

  if (data.description) {
    const line = document.createElement('div');
    line.className = 'pc-autofill__line';
    const strong = document.createElement('strong');
    strong.textContent = 'Descripción:';
    line.appendChild(strong);
    line.appendChild(document.createTextNode(' ' + data.description));
    summary.appendChild(line);
  }

  if (extraInfo) {
    const line = document.createElement('div');
    line.className = 'pc-autofill__line pc-autofill__line--muted';
    line.textContent = extraInfo;
    summary.appendChild(line);
  }

  content.append(header, prompt, summary);

  if (someFieldsSkipped) {
    const note = document.createElement('p');
    note.className = 'pc-autofill__note';
    note.textContent = 'Solo se completarán los campos que todavía estén vacíos.';
    content.appendChild(note);
  }

  const modalController = productsModal({
    id: 'autofillModal',
    title: 'Información encontrada',
    content: content,
    actions: [
      {
        id: 'autofillRejectBtn',
        label: 'No, gracias',
        variant: 'ghost'
      },
      {
        id: 'autofillAcceptBtn',
        label: 'Completar campos',
        variant: 'primary',
        onClick: () => applyAutofill(data, { canFillName, canFillDescription })
      }
    ]
  });
  const modalEl = modalController.element;
  modalEl.dataset.featureId = 'product-autofill';
  modalEl.dataset.featureText = 'Caracteristica de autocompletado';
  modalEl.setAttribute('data-feature-glow', '');
}

function applyAutofill(data, flags) {
  const form = document.getElementById('product-form');
  if (!form) return;

  let filledCount = 0;

  if (flags.canFillName && data.name) {
    form.name.value = data.name;
    filledCount++;
  }
  if (flags.canFillDescription && data.description) {
    form.description.value = data.description;
    filledCount++;
  }

  if (filledCount > 0) {
    productsToast.success('Formulario completado con la información encontrada.');
  }
}

// ===== PARSEO Y VALIDACION DE CAMPOS NUMÉRICOS =====
function parseProductStock(value) {
  if (typeof value !== 'string') value = String(value ?? '');
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function validateStockDecimals(value, saleUnit) {
  const number = parseProductStock(value);
  if (number === null || number < 0) return false;
  if (saleUnit === 'unit') return Number.isInteger(number);
  const text = String(value).trim().replace(',', '.');
  const decimals = text.includes('.') ? text.split('.')[1].length : 0;
  return decimals <= 3;
}

// ===== CAMPOS SEGÚN UNIDAD DE VENTA =====
function initSaleUnitFields() {
  const form = document.getElementById('product-form');
  if (!form || !form.sale_unit) return;

  const sync = () => {
    const saleUnit = form.sale_unit.value;
    ['quantity', 'min_quantity'].forEach(name => {
      const input = form.elements[name];
      if (!input) return;
      input.step = saleUnit === 'kg' ? '0.001' : '1';
    });
  };

  form.sale_unit.addEventListener('change', sync);
  sync();
}

// ===== INICIAR AL CARGAR EL DOM =====
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initProductsForm);
} else {
  initProductsForm();
}
