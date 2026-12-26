/**
 * product-detail.js — Vista de detalle de producto.
 * Acciones: [data-action="history-back"] vuelve a la página anterior.
 */
(function () {
  'use strict';

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action="history-back"]');
    if (!trigger) return;
    history.back();
  });
})();
