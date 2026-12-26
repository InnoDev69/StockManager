/**
 * barcode-management.js — Gestión de códigos de barras.
 * Página: templates/inventory/barcode_management.html.
 *
 * Acciones de fila vía data-action:
 *   generate-barcode (data-product-id)
 *   edit-barcode     (data-product-id, data-barcode)
 *   download-barcode (data-product-id, data-barcode)
 *   print-barcode    (data-barcode)
 */
(function () {
  'use strict';

  const http = Stockly.core.http;
  const escapeHtml = Stockly.core.format.escapeHtml;
  const toast = Stockly.ui.toast;
  const confirmDialog = Stockly.ui.confirm;
  const modal = Stockly.ui.modal;

  function bindImageFallback(img) {
    img.addEventListener('error', () => { img.hidden = true; });
  }

  // Modal de confirmación genérico (mantiene la firma histórica).
  function showConfirmModal(title, message, onConfirm, onCancel = null) {
    return confirmDialog(message, {
      title: title,
      confirmText: 'Confirmar',
      cancelText: 'Cancelar'
    }).then((ok) => {
      if (ok) {
        onConfirm();
      } else if (onCancel) {
        onCancel();
      }
    });
  }

  // Modal genérico de input (mantiene la firma histórica).
  function showInputModal(title, label, placeholder, defaultValue = '', onSubmit, onCancel = null, onRegenerate = null) {
    const field = document.createElement('div');
    field.className = 'barcode-input-field';

    const labelEl = document.createElement('label');
    labelEl.className = 'barcode-input-label';
    labelEl.htmlFor = 'modal-input';
    labelEl.textContent = label;

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'modal-input';
    input.placeholder = placeholder;
    input.className = 'barcode-input-control';
    input.value = defaultValue || '';

    const hint = document.createElement('small');
    hint.className = 'barcode-input-hint';
    hint.textContent = defaultValue
      ? 'Si lo dejas vacío se conservará el código actual.'
      : 'Este producto aún no tiene código; si lo dejas vacío, seguirá sin código.';

    field.append(labelEl, input, hint);

    const actions = [
      {
        label: 'Cancelar',
        variant: 'ghost',
        onClick: () => { if (onCancel) onCancel(); }
      }
    ];
    if (onRegenerate) {
      actions.push({
        label: 'Regenerar',
        variant: 'ghost',
        onClick: () => onRegenerate()
      });
    }
    actions.push({
      id: 'modal-submit',
      label: 'Guardar',
      variant: 'primary',
      onClick: () => onSubmit(input.value.trim())
    });

    const controller = modal({
      title: title,
      content: field,
      actions: actions,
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

  function reloadSoon() {
    setTimeout(() => location.reload(), 1200);
  }

  async function generateBarcode(productId) {
    showConfirmModal(
      'Generar Código',
      '¿Deseas generar un código automático PRD###### para este producto?',
      async function () {
        try {
          const data = await http.post(`/products/${productId}/barcode/regenerate`);
          toast.success(`Código generado: ${data.barrs_code}`);
          reloadSoon();
        } catch (error) {
          console.error(error);
          toast.error(error.message || 'Error al generar');
        }
      }
    );
  }

  async function editBarcode(productId, currentCode = '') {
    showInputModal(
      'Editar Código de Barras',
      'Código de Barras',
      'EAN / UPC / Code128',
      currentCode,
      async function (newCode) {
        if (newCode === '') return;

        try {
          const data = await http.put(`/products/${productId}/barcode/update`, { barrs_code: newCode });
          toast.success(`Código actualizado: ${data.barrs_code}`);
          reloadSoon();
        } catch (error) {
          console.error(error);
          toast.error(error.message || 'Error al actualizar');
        }
      },
      null,
      () => generateBarcode(productId)
    );
  }

  // Detectar sistema operativo
  function isWindows() {
    return /Win/.test(navigator.platform) || /windows/i.test(navigator.userAgent);
  }

  function printBarcode(code) {
    const codeElement = Array.from(document.querySelectorAll('code')).find(el => el.textContent === code);
    if (!codeElement) {
      console.error('Código no encontrado');
      return;
    }

    const productRow = codeElement.closest('tr');
    const productId = productRow?.dataset.productId || '0';
    const productName = productRow?.cells[2]?.textContent || 'Producto';

    const printWindow = window.open('', '', 'width=400,height=350');
    const stylesheet = `${window.location.origin}/static/css/pages/inventory.css`;
    printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Código: ${escapeHtml(code)}</title>
        <link rel="stylesheet" href="${stylesheet}">
      </head>
      <body class="barcode-print-body">
        <div class="barcode-print-container">
          <h2>Código de Barras</h2>
          <img src="/products/${escapeHtml(productId)}/barcode/image" alt="Barcode">
          <span class="barcode-print-code">${escapeHtml(code)}</span>
          <div class="barcode-print-product">${escapeHtml(productName)}</div>
        </div>
      </body>
    </html>
  `);
    printWindow.document.close();
    const printImg = printWindow.document.querySelector('img');
    if (printImg) bindImageFallback(printImg);
    setTimeout(() => printWindow.print(), 800);
  }

  // ========== DESCARGAS SIMPLES (USAN FILE DOWNLOADER MODULAR) ==========

  function downloadSingleBarcode(productId, barcodeText) {
    const url = `/products/${productId}/barcode/image`;
    const fileName = `barcode_${barcodeText}.png`;
    if (window.FileDownloader) {
      window.FileDownloader.download(url, fileName);
    } else {
      console.error('FileDownloader no disponible');
    }
  }

  function downloadBarcodesPDF(selectedIds) {
    const timestamp = new Date().getTime();
    const fileName = `barcodes_${timestamp}.pdf`;
    const url = `/products/barcodes/pdf?ids=${selectedIds.join(',')}`;
    if (window.FileDownloader) {
      window.FileDownloader.download(url, fileName);
    } else {
      console.error('FileDownloader no disponible');
    }
  }

  window.showConfirmModal = showConfirmModal;
  window.showInputModal = showInputModal;
  window.generateBarcode = generateBarcode;
  window.editBarcode = editBarcode;
  window.printBarcode = printBarcode;
  window.downloadSingleBarcode = downloadSingleBarcode;
  window.downloadBarcodesPDF = downloadBarcodesPDF;
  window.isWindows = isWindows;

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;
    const productId = trigger.dataset.productId;
    const barcode = trigger.dataset.barcode || '';
    switch (trigger.dataset.action) {
      case 'generate-barcode':
        generateBarcode(productId);
        break;
      case 'edit-barcode':
        editBarcode(productId, barcode);
        break;
      case 'download-barcode':
        downloadSingleBarcode(productId, barcode);
        break;
      case 'print-barcode':
        printBarcode(barcode);
        break;
    }
  });

  document.querySelectorAll('img[data-hide-on-error]').forEach(bindImageFallback);

  // Manejo de selección de checkboxes y descarga en lote
  document.addEventListener('DOMContentLoaded', function () {
    const selectAllCheckbox = document.getElementById('select-all-checkbox');
    const productCheckboxes = document.querySelectorAll('.product-checkbox');
    const downloadPdfBtn = document.getElementById('download-pdf-btn');

    selectAllCheckbox.addEventListener('change', function () {
      productCheckboxes.forEach(cb => {
        cb.checked = this.checked;
      });
      updatePdfButton();
    });

    productCheckboxes.forEach(cb => {
      cb.addEventListener('change', function () {
        if (!this.checked) {
          selectAllCheckbox.checked = false;
        }
        const allChecked = Array.from(productCheckboxes).every(c => c.checked);
        if (allChecked) {
          selectAllCheckbox.checked = true;
        }
        updatePdfButton();
      });
    });

    function updatePdfButton() {
      const selectedCount = Array.from(productCheckboxes).filter(cb => cb.checked).length;
      downloadPdfBtn.hidden = selectedCount === 0;
    }

    downloadPdfBtn.addEventListener('click', async function () {
      const selectedIds = Array.from(productCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.dataset.productId);

      if (selectedIds.length === 0) {
        toast.error('Selecciona al menos un producto');
        return;
      }

      downloadBarcodesPDF(selectedIds);
    });
  });
})();
