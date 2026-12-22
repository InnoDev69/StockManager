/* Helpers DOM null-safe para Stockly.
 * Ninguna función lanza excepciones si el nodo o el selector no existen. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};

  if (Stockly.core.dom) {
    return;
  }

  function noop() {}

  function documentRoot() {
    return global.document || null;
  }

  function resolveRoot(root) {
    if (root === undefined || root === null) {
      return documentRoot();
    }
    if (typeof root === 'string') {
      var doc = documentRoot();
      if (!doc) {
        return null;
      }
      try {
        return doc.querySelector(root);
      } catch (e) {
        return null;
      }
    }
    return root;
  }

  function resolveTarget(target) {
    if (typeof target === 'string') {
      return qs(target);
    }
    return target || null;
  }

  function qs(selector, root) {
    if (typeof selector !== 'string' || !selector) {
      return null;
    }
    var scope = resolveRoot(root);
    if (!scope || typeof scope.querySelector !== 'function') {
      return null;
    }
    try {
      return scope.querySelector(selector);
    } catch (e) {
      return null;
    }
  }

  function qsa(selector, root) {
    if (typeof selector !== 'string' || !selector) {
      return [];
    }
    var scope = resolveRoot(root);
    if (!scope || typeof scope.querySelectorAll !== 'function') {
      return [];
    }
    try {
      return Array.prototype.slice.call(scope.querySelectorAll(selector));
    } catch (e) {
      return [];
    }
  }

  function on(target, type, handler, options) {
    var node = resolveTarget(target);
    if (!node || typeof node.addEventListener !== 'function' || typeof handler !== 'function' || !type) {
      return noop;
    }
    try {
      node.addEventListener(type, handler, options);
    } catch (e) {
      return noop;
    }
    return function off() {
      try {
        node.removeEventListener(type, handler, options);
      } catch (e) {
        /* El nodo pudo haber sido eliminado; no hay nada más que hacer. */
      }
    };
  }

  function closestFrom(node, selector, scope) {
    while (node) {
      if (node.nodeType === 1) {
        if (typeof node.closest === 'function') {
          try {
            var match = node.closest(selector);
            if (match) {
              return match;
            }
          } catch (e) {
            return null;
          }
        } else if (typeof node.matches === 'function') {
          try {
            if (node.matches(selector)) {
              return node;
            }
          } catch (e) {
            return null;
          }
        }
      }
      if (node === scope) {
        break;
      }
      node = node.parentElement || null;
    }
    return null;
  }

  var COMMON_EVENTS = {
    click: true,
    dblclick: true,
    change: true,
    input: true,
    submit: true,
    reset: true,
    keydown: true,
    keyup: true,
    keypress: true,
    focus: true,
    blur: true,
    focusin: true,
    focusout: true,
    mousedown: true,
    mouseup: true,
    mousemove: true,
    mouseenter: true,
    mouseleave: true,
    mouseover: true,
    mouseout: true,
    contextmenu: true,
    wheel: true,
    scroll: true,
    touchstart: true,
    touchend: true,
    touchmove: true,
    pointerdown: true,
    pointerup: true,
    pointermove: true,
    dragstart: true,
    dragend: true,
    drop: true
  };

  function looksLikeSelector(value) {
    return typeof value === 'string' && (/^[.#\[]/.test(value) || /[\s>+~:]/.test(value));
  }

  /* Permite tanto delegate(root, 'click', '.item', fn) como
   * delegate(root, '.item', 'click', fn). */
  function shouldSwapArguments(scope, type, selector) {
    if (typeof type !== 'string' || typeof selector !== 'string') {
      return false;
    }
    if (looksLikeSelector(type) && !looksLikeSelector(selector)) {
      return true;
    }
    if (COMMON_EVENTS[selector] && !COMMON_EVENTS[type]) {
      return true;
    }
    if (typeof scope.querySelector === 'function') {
      var typeIsElement = false;
      var selectorIsElement = false;
      try {
        typeIsElement = !!scope.querySelector(type);
      } catch (e) {
        typeIsElement = false;
      }
      try {
        selectorIsElement = !!scope.querySelector(selector);
      } catch (e) {
        selectorIsElement = false;
      }
      if (typeIsElement && !selectorIsElement) {
        return true;
      }
    }
    return false;
  }

  function delegate(root, type, selector, handler, options) {
    var scope = resolveTarget(root);
    if (!scope || typeof scope.addEventListener !== 'function') {
      return noop;
    }
    if (shouldSwapArguments(scope, type, selector)) {
      var swap = type;
      type = selector;
      selector = swap;
    }
    if (typeof selector !== 'string' || !selector ||
        typeof handler !== 'function' || !type) {
      return noop;
    }

    function listener(event) {
      var target = event.target;
      if (target && target.nodeType !== 1) {
        target = target.parentElement || null;
      }
      if (!target) {
        return;
      }
      var match = closestFrom(target, selector, scope);
      if (!match) {
        return;
      }
      if (scope !== match && typeof scope.contains === 'function' && !scope.contains(match)) {
        return;
      }
      handler.call(match, event, match);
    }

    try {
      scope.addEventListener(type, listener, options);
    } catch (e) {
      return noop;
    }
    return function off() {
      try {
        scope.removeEventListener(type, listener, options);
      } catch (e) {
        /* El contenedor pudo haber sido eliminado; no hay nada más que hacer. */
      }
    };
  }

  Stockly.core.dom = {
    qs: qs,
    qsa: qsa,
    on: on,
    delegate: delegate
  };
})(window);
