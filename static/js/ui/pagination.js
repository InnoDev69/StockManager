/* Paginación numerada única para todas las tablas.
 * Stockly.ui.pagination(contenedor, paginaActual, totalPaginas, alElegir)
 * Sin `alElegir`, la página escucha sus propios clics sobre [data-page]. */
(function () {
  'use strict';

  function numbers(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const list = [1];
    if (current > 3) list.push('…');
    for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i += 1) list.push(i);
    if (current < total - 2) list.push('…');
    list.push(total);
    return list;
  }

  function button(text, page, label, disabled, current) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'ui-pager__btn';
    node.textContent = text;
    node.dataset.page = node.dataset.pg = String(page);
    node.setAttribute('aria-label', label);
    node.disabled = disabled;
    if (current) node.setAttribute('aria-current', 'page');
    return node;
  }

  window.Stockly = window.Stockly || {};
  window.Stockly.ui = window.Stockly.ui || {};
  window.Stockly.ui.pagination = function (container, current, total, onPage) {
    if (!container) return;
    container.classList.add('ui-pager');
    container.replaceChildren();
    if (total <= 1) return;

    container.append(button('‹', current - 1, 'Página anterior', current <= 1));
    numbers(current, total).forEach(entry => {
      if (entry === '…') {
        const gap = document.createElement('span');
        gap.className = 'ui-pager__gap';
        gap.textContent = entry;
        container.append(gap);
      } else {
        container.append(button(String(entry), entry, 'Página ' + entry, false, entry === current));
      }
    });
    container.append(button('›', current + 1, 'Página siguiente', current >= total));

    if (onPage) {
      container.onclick = event => {
        const target = event.target.closest('.ui-pager__btn');
        if (target && !target.disabled) onPage(Number(target.dataset.page));
      };
    }
  };
})();
