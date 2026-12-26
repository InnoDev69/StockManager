// Si se entra con un ancla (#dashboard, #creditos...) se abre esa sección automáticamente.
(function () {
  function openFromHash() {
    var id = window.location.hash.replace('#', '');
    if (!id) return;
    var el = document.getElementById(id);
    if (el && el.tagName === 'DETAILS') {
      el.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  // Los enlaces del índice y los enlaces internos también abren la sección.
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var el = document.getElementById(a.getAttribute('href').slice(1));
    if (el && el.tagName === 'DETAILS') { el.open = true; }
  });
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
})();
