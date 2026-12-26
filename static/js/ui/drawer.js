/* Controlador del sidebar de la app shell de Stockly.
 * Script clásico: se adjunta a Stockly.ui.drawer sin usar módulos ES.
 * Escritorio (>= 1101px): sidebar fijo y siempre visible, sin toggle.
 * Tablet/móvil (<= 1100px): sidebar overlay con toggle, backdrop, Escape,
 * bloqueo de scroll por clase y cierre al navegar. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.ui = Stockly.ui || {};

  if (Stockly.ui.drawer && Stockly.ui.drawer.__stocklyUiDrawer) {
    return;
  }

  var DESKTOP_BREAKPOINT = 1101;
  var NARROW_MAX = 870;
  var SCROLL_LOCK_CLASS = 'sb-scroll-locked';

  var SELECTORS = {
    sidebar: '#sidebar',
    backdrop: '#sb-backdrop',
    toggle: '#sb-toggle',
    userMenuTrigger: '#user-menu-trigger',
    userMenu: '#user-menu'
  };

  var state = {
    initialized: false,
    sidebar: null,
    backdrop: null,
    toggle: null,
    userMenuTrigger: null,
    userMenu: null,
    body: null,
    root: null,
    activeLink: null,
    cleanups: []
  };

  function documentRef() {
    return global.document || null;
  }

  function getElement(doc, selector, id) {
    if (!doc) {
      return null;
    }
    if (typeof doc.getElementById === 'function') {
      var byId = doc.getElementById(id);
      if (byId) {
        return byId;
      }
    }
    if (typeof doc.querySelector === 'function') {
      try {
        return doc.querySelector(selector);
      } catch (error) {
        return null;
      }
    }
    return null;
  }

  function viewportWidth() {
    if (typeof global.innerWidth === 'number' && isFinite(global.innerWidth) && global.innerWidth > 0) {
      return global.innerWidth;
    }
    var doc = documentRef();
    var root = doc && doc.documentElement;
    return root && typeof root.clientWidth === 'number' && root.clientWidth > 0
      ? root.clientWidth
      : DESKTOP_BREAKPOINT;
  }

  function isDesktop() {
    return viewportWidth() >= DESKTOP_BREAKPOINT;
  }

  function isNarrow() {
    return viewportWidth() <= NARROW_MAX;
  }

  function addListener(target, type, handler, options) {
    if (!target || typeof target.addEventListener !== 'function') {
      return;
    }
    target.addEventListener(type, handler, options);
    state.cleanups.push(function () {
      try {
        target.removeEventListener(type, handler, options);
      } catch (error) {
        /* El nodo pudo haber sido eliminado. */
      }
    });
  }

  function ensureRefs() {
    if (!state.initialized) {
      var doc = documentRef();
      if (!doc) {
        return false;
      }
      state.sidebar = getElement(doc, SELECTORS.sidebar, 'sidebar');
      state.backdrop = getElement(doc, SELECTORS.backdrop, 'sb-backdrop');
      state.toggle = getElement(doc, SELECTORS.toggle, 'sb-toggle');
      state.body = doc.body || null;
      state.root = doc.documentElement || null;
      if (!state.sidebar || !state.backdrop || !state.toggle || !state.body) {
        return false;
      }
    }
    return !!(state.sidebar && state.backdrop && state.toggle && state.body);
  }

  function isOpen() {
    return !!(state.body && state.body.classList.contains('sb-open'));
  }

  function isVisible() {
    return isDesktop() || isOpen();
  }

  function lockScroll(locked) {
    if (!state.root) {
      return;
    }
    state.root.classList[locked ? 'add' : 'remove'](SCROLL_LOCK_CLASS);
  }

  function syncAria() {
    var visible = isVisible();
    if (state.sidebar) {
      state.sidebar.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }
    if (state.toggle) {
      state.toggle.setAttribute('aria-expanded', isOpen() ? 'true' : 'false');
      state.toggle.setAttribute('aria-label', isOpen() ? 'Cerrar menú' : 'Abrir menú');
      if (!state.toggle.getAttribute('aria-controls')) {
        state.toggle.setAttribute('aria-controls', 'sidebar');
      }
    }
    if (state.backdrop) {
      state.backdrop.setAttribute('aria-hidden', 'true');
    }
  }

  /* En escritorio el sidebar siempre está visible: el estado overlay no aplica. */
  function setOpen(shouldOpen) {
    var next = !!shouldOpen && !isDesktop();
    state.body.classList[next ? 'add' : 'remove']('sb-open');
    lockScroll(next);
    syncAria();
  }

  function open() {
    if (!ensureRefs()) {
      return false;
    }
    setOpen(true);
    return true;
  }

  function close() {
    if (!ensureRefs()) {
      return false;
    }
    setOpen(false);
    return true;
  }

  function toggleDrawer() {
    if (!ensureRefs()) {
      return false;
    }
    if (isOpen()) {
      close();
    } else {
      open();
    }
    return isOpen();
  }

  function normalizePath(pathname) {
    var value = typeof pathname === 'string' && pathname
      ? pathname
      : (global.location && global.location.pathname) || '/';
    value = value.split('#')[0].split('?')[0] || '/';
    if (value.charAt(0) !== '/') {
      value = '/' + value;
    }
    if (value.length > 1) {
      value = value.replace(/\/+$/, '') || '/';
    }
    return value;
  }

  function normalizePattern(pattern) {
    if (typeof pattern !== 'string') {
      return '';
    }
    var value = pattern.trim();
    if (!value) {
      return '';
    }
    value = value.split('#')[0].split('?')[0];
    if (value.charAt(0) !== '/') {
      value = '/' + value;
    }
    if (value.length > 2 && value.slice(-2) === '/*') {
      value = value.slice(0, -2);
    }
    if (value.length > 1) {
      value = value.replace(/\/+$/, '') || '/';
    }
    return value;
  }

  /* `/` es match exacto. El resto de rutas usa prefijo por segmento:
   * `/products` y `/products/...` coinciden, pero `/productsx` no. */
  function matchPath(pathname, pattern) {
    var path = normalizePath(pathname);
    var expected = normalizePattern(pattern);
    if (!expected) {
      return false;
    }
    if (expected === '/') {
      return path === '/';
    }
    return path === expected || path.indexOf(expected + '/') === 0;
  }

  function matchesPatternList(pathname, spec) {
    if (!spec) {
      return false;
    }
    var tokens = String(spec).split(',');
    var best = -1;
    for (var i = 0; i < tokens.length; i += 1) {
      var token = tokens[i].trim();
      if (!token || !matchPath(pathname, token)) {
        continue;
      }
      var length = normalizePattern(token).length;
      if (length > best) {
        best = length;
      }
    }
    return best >= 0;
  }

  /* Puntaje de un patrón: -1 si no coincide; coincidencia exacta gana siempre
   * (y luego el prefijo más largo). */
  function matchScore(pathname, token) {
    if (!token || !matchPath(pathname, token)) {
      return -1;
    }
    var expected = normalizePattern(token);
    var exact = normalizePath(pathname) === expected ? 1 : 0;
    return exact * 100000 + expected.length;
  }

  function clearActive(link) {
    link.classList.remove('sb__item--active');
    if (link.getAttribute('aria-current') === 'page') {
      link.removeAttribute('aria-current');
    }
  }

  function refreshActive() {
    if (!state.sidebar) {
      return null;
    }

    var links = state.sidebar.querySelectorAll('a[data-match]');
    var pathname = normalizePath();
    var best = null;
    var bestScore = -1;

    for (var i = 0; i < links.length; i += 1) {
      var link = links[i];
      if (state.activeLink !== link) {
        clearActive(link);
      }
      var tokens = (link.getAttribute('data-match') || '').split(',');
      var itemScore = -1;
      for (var j = 0; j < tokens.length; j += 1) {
        var score = matchScore(pathname, tokens[j].trim());
        if (score > itemScore) {
          itemScore = score;
        }
      }
      if (itemScore > bestScore) {
        best = link;
        bestScore = itemScore;
      }
    }

    if (state.activeLink && state.activeLink !== best) {
      clearActive(state.activeLink);
    }

    state.activeLink = best || null;
    if (best) {
      best.classList.add('sb__item--active');
      best.setAttribute('aria-current', 'page');
    }
    return best;
  }

  function restoreState() {
    /* El estado del sidebar no se persiste: en escritorio siempre visible,
     * en overlay arranca cerrado en cada navegación. */
    setOpen(false);
  }

  function onToggleClick(event) {
    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    toggleDrawer();
  }

  function onBackdropClick() {
    if (isOpen()) {
      close();
    }
  }

  function findAnchor(target, root) {
    var node = target;
    while (node && node !== root) {
      if (node.nodeType === 1) {
        if (node.tagName && node.tagName.toLowerCase() === 'a' && node.getAttribute('href')) {
          return node;
        }
      }
      node = node.parentElement || null;
    }
    return null;
  }

  function onSidebarClick(event) {
    if (isDesktop()) {
      return;
    }
    var target = event && event.target;
    if (!target) {
      return;
    }
    if (target.nodeType !== 1) {
      target = target.parentElement || null;
    }
    if (findAnchor(target, state.sidebar)) {
      close();
    }
  }

  function onDocumentKeydown(event) {
    if (!event || event.defaultPrevented) {
      return;
    }
    if ((event.key === 'Escape' || event.key === 'Esc') && isOpen()) {
      var doc = documentRef();
      var active = doc && doc.activeElement;
      var focusWasInside = !!(state.sidebar && active && state.sidebar.contains(active));
      close();
      if (focusWasInside && state.toggle && typeof state.toggle.focus === 'function') {
        try {
          state.toggle.focus();
        } catch (error) {
          /* El foco es una mejora progresiva. */
        }
      }
    }
  }

  function onResize() {
    if (!state.initialized) {
      return;
    }
    if (isDesktop()) {
      setOpen(false);
    } else if (isOpen()) {
      setOpen(false);
    } else {
      syncAria();
    }
  }

  function onRouteNavigation() {
    if (state.initialized && !isDesktop() && isOpen()) {
      close();
    }
  }

  /* ── User menu (sidebar footer dropdown) ───────────────────────── */
  function setUserMenuOpen(open) {
    if (state.userMenuTrigger) {
      state.userMenuTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (state.userMenu) {
      state.userMenu.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
  }

  function closeUserMenu() {
    setUserMenuOpen(false);
  }

  function onUserMenuTriggerClick(event) {
    if (event && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
    if (!state.userMenuTrigger) {
      return;
    }
    var expanded = state.userMenuTrigger.getAttribute('aria-expanded') === 'true';
    setUserMenuOpen(!expanded);
  }

  function onUserMenuDocumentClick() {
    closeUserMenu();
  }

  function onUserMenuKeydown(event) {
    if (event && event.key === 'Escape') {
      closeUserMenu();
    }
  }

  function setupUserMenu() {
    var doc = documentRef();
    if (!doc) {
      return;
    }
    var trigger = getElement(doc, SELECTORS.userMenuTrigger, 'user-menu-trigger');
    var menu = getElement(doc, SELECTORS.userMenu, 'user-menu');
    state.userMenuTrigger = trigger || null;
    state.userMenu = menu || null;
    if (!trigger || !menu) {
      return;
    }

    addListener(trigger, 'click', onUserMenuTriggerClick);
    addListener(doc, 'click', onUserMenuDocumentClick);
    addListener(doc, 'keydown', onUserMenuKeydown);

    var items = menu.querySelectorAll('a');
    for (var i = 0; i < items.length; i += 1) {
      addListener(items[i], 'click', closeUserMenu);
    }
  }

  function onPageShow() {
    if (!state.initialized) {
      return;
    }
    setOpen(false);
  }

  function destroy() {
    while (state.cleanups.length) {
      var cleanup = state.cleanups.pop();
      try {
        cleanup();
      } catch (error) {
        /* No interrumpir la limpieza por un listener ya removido. */
      }
    }
    lockScroll(false);
    state.initialized = false;
    state.sidebar = null;
    state.backdrop = null;
    state.toggle = null;
    state.userMenuTrigger = null;
    state.userMenu = null;
    state.body = null;
    state.root = null;
    state.activeLink = null;
  }

  function init() {
    if (state.initialized) {
      refreshActive();
      return api;
    }

    var doc = documentRef();
    if (!doc) {
      return api;
    }

    /* Si el script se cargó antes de que exista el shell, esperar al DOM. */
    if (!doc.body ||
        !getElement(doc, SELECTORS.sidebar, 'sidebar') ||
        !getElement(doc, SELECTORS.backdrop, 'sb-backdrop') ||
        !getElement(doc, SELECTORS.toggle, 'sb-toggle')) {
      return api;
    }

    if (!ensureRefs()) {
      return api;
    }

    state.initialized = true;
    addListener(state.toggle, 'click', onToggleClick);
    addListener(state.backdrop, 'click', onBackdropClick);
    addListener(state.sidebar, 'click', onSidebarClick);
    addListener(doc, 'keydown', onDocumentKeydown);
    addListener(global, 'resize', onResize);
    addListener(global, 'popstate', onRouteNavigation);
    addListener(global, 'hashchange', onRouteNavigation);
    addListener(global, 'pageshow', onPageShow);
    setupUserMenu();
    restoreState();
    refreshActive();

    return api;
  }

  var api = {
    init: init,
    open: open,
    close: close,
    toggle: toggleDrawer,
    isOpen: isOpen,
    isDesktop: isDesktop,
    isNarrow: isNarrow,
    refresh: refreshActive,
    refreshActive: refreshActive,
    matchPath: matchPath,
    matches: matchesPatternList,
    destroy: destroy,
    BREAKPOINT: DESKTOP_BREAKPOINT,
    NARROW_MAX: NARROW_MAX
  };

  api.__stocklyUiDrawer = true;
  Stockly.ui.drawer = api;

  /* Auto-boot seguro: el script puede cargarse en <head> o al final del body. */
  var doc = documentRef();
  if (doc) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', function onReady() {
        init();
      }, { once: true });
    } else {
      init();
    }
  }
})(window);
