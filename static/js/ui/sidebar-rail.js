/* Contraer y expandir el menú lateral.
 * Escritorio (>= 1101px): alterna entre menú completo y columna de iconos, y recuerda la elección.
 * Pantallas chicas: el mismo botón cierra el menú superpuesto (lo abre el de la barra superior).
 * Se carga al inicio de <body> para aplicar el estado antes de pintar. */
(function () {
  'use strict';

  var KEY = 'stockly.sidebar.collapsed';
  var desktop = window.matchMedia('(min-width: 1101px)');

  function read() {
    try { return localStorage.getItem(KEY) === '1'; } catch (error) { return false; }
  }

  function save(collapsed) {
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch (error) { /* sin almacenamiento */ }
  }

  document.body.classList.toggle('sb-rail', read());

  document.addEventListener('DOMContentLoaded', function () {
    var button = document.getElementById('sb-collapse');
    if (!button) return;

    // En modo columna, el nombre de cada opción aparece al pasar el mouse
    var links = document.querySelectorAll('#sidebar .sb__item, #sidebar .sb__action');
    links.forEach(function (link) {
      var clone = link.cloneNode(true);
      clone.querySelectorAll('.fh-badge, .fh-tooltip, .sb__item-badge').forEach(function (n) { n.remove(); });
      link.dataset.label = clone.textContent.trim();
    });

    function sync() {
      var collapsed = desktop.matches && document.body.classList.contains('sb-rail');
      var label = !desktop.matches ? 'Cerrar menú' : collapsed ? 'Expandir menú' : 'Contraer menú';
      button.setAttribute('aria-label', label);
      button.title = label;
      button.setAttribute('aria-expanded', String(!collapsed));
      links.forEach(function (link) {
        if (collapsed) link.title = link.dataset.label;
        else link.removeAttribute('title');
      });
    }

    button.addEventListener('click', function () {
      if (desktop.matches) {
        save(document.body.classList.toggle('sb-rail'));
        sync();
      } else {
        window.Stockly.ui.drawer.close();
        var opener = document.getElementById('sb-toggle');
        if (opener) opener.focus();
      }
    });

    desktop.addEventListener('change', sync);
    sync();
  });
})();
