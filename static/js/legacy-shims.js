/* Shims de compatibilidad para los globals históricos de Stockly.
 * Se carga después de utils.js y de los módulos de core/: reemplaza los
 * helpers globales por delegadores en tiempo de ejecución hacia
 * window.Stockly.core, preservando firmas y nombres. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};
  Stockly.ui = Stockly.ui || {};
  Stockly.pages = Stockly.pages || {};

  /* Guarda las implementaciones previas (utils.js) como respaldo. */
  var legacy = {
    escapeHtml: global.escapeHtml,
    escHtml: global.escHtml,
    formatDate: global.formatDate,
    formatQuantity: global.formatQuantity,
    formatPrice: global.formatPrice,
    formatCurrency: global.formatCurrency,
    debounce: global.debounce,
    copyToClipboard: global.copyToClipboard,
    validateEmail: global.validateEmail,
    checkSaleQuantity: global.checkSaleQuantity,
    confirmAction: global.confirmAction,
    showToastModal: global.showToastModal
  };

  /* Preserva los globals de sesión/roles definidos por base.html. */
  if (typeof global.ROLES === 'undefined') {
    global.ROLES = { ADMIN: 'admin', VENDOR: 'vendedor', ROOT: 'root' };
  }
  if (typeof global.CURRENT_USER === 'undefined') {
    global.CURRENT_USER = '';
  }
  if (typeof global.CURRENT_ROLE === 'undefined') {
    global.CURRENT_ROLE = '';
  }

  function callFormat(name, args, fallbackName) {
    var api = Stockly.core && Stockly.core.format;
    if (api && typeof api[name] === 'function') {
      return api[name].apply(api, args);
    }
    var fallback = legacy[fallbackName || name];
    if (typeof fallback === 'function') {
      return fallback.apply(global, args);
    }
    return undefined;
  }

  function callValidator(name, args, fallbackName) {
    var api = Stockly.core && Stockly.core.validator;
    if (api && typeof api[name] === 'function') {
      return api[name].apply(api, args);
    }
    var fallback = legacy[fallbackName || name];
    if (typeof fallback === 'function') {
      return fallback.apply(global, args);
    }
    return undefined;
  }

  /* Helpers no puros: viven en Stockly.core para que también puedan
   * reemplazarse desde un módulo futuro sin tocar las plantillas. */
  if (typeof Stockly.core.debounce !== 'function') {
    Stockly.core.debounce = typeof legacy.debounce === 'function'
      ? legacy.debounce
      : function debounce(func, wait) {
          var timeout;
          return function () {
            var args = arguments;
            var context = this;
            clearTimeout(timeout);
            timeout = setTimeout(function () {
              func.apply(context, args);
            }, wait);
          };
        };
  }

  if (typeof Stockly.core.copyToClipboard !== 'function') {
    Stockly.core.copyToClipboard = typeof legacy.copyToClipboard === 'function'
      ? legacy.copyToClipboard
      : async function copyToClipboard(text) {
          try {
            await navigator.clipboard.writeText(text);
            return true;
          } catch (err) {
            return false;
          }
        };
  }

  if (typeof Stockly.core.confirmAction !== 'function') {
    Stockly.core.confirmAction = typeof legacy.confirmAction === 'function'
      ? legacy.confirmAction
      : function confirmAction(message = '¿Estás seguro?') {
          return typeof global.confirm === 'function' ? global.confirm(message) : false;
        };
  }

  if (typeof Stockly.core.showToastModal !== 'function') {
    Stockly.core.showToastModal = typeof legacy.showToastModal === 'function'
      ? legacy.showToastModal
      : function showToastModal(msg, type = 'success') {
          if (global.NotificationManager && typeof global.NotificationManager.toast === 'function') {
            global.NotificationManager.toast(msg, { type: type === 'danger' ? 'error' : type });
          }
        };
  }

  /* ── Formateadores ─────────────────────────────────── */
  global.escapeHtml = function escapeHtml(text) {
    return callFormat('escapeHtml', arguments, 'escapeHtml');
  };

  global.escHtml = function escHtml(str) {
    var api = Stockly.core && Stockly.core.format;
    if (api && typeof api.escapeHtml === 'function') {
      return api.escapeHtml(str);
    }
    if (typeof legacy.escHtml === 'function') {
      return legacy.escHtml(str);
    }
    return typeof legacy.escapeHtml === 'function'
      ? legacy.escapeHtml(str)
      : String(str === null || str === undefined ? '' : str);
  };

  global.formatDate = function formatDate(dateStr) {
    return callFormat('formatDate', arguments, 'formatDate');
  };

  global.formatQuantity = function formatQuantity(value, saleUnit) {
    return callFormat('formatQuantity', arguments, 'formatQuantity');
  };

  global.formatPrice = function formatPrice(value, saleUnit) {
    return callFormat('formatPrice', arguments, 'formatPrice');
  };

  global.formatCurrency = function formatCurrency(value, currency = 'ARS') {
    return callFormat('formatCurrency', arguments, 'formatCurrency');
  };

  /* ── Utilidades de texto/tiempo ────────────────────── */
  global.debounce = function debounce(func, wait) {
    var core = Stockly.core;
    if (core && typeof core.debounce === 'function') {
      return core.debounce(func, wait);
    }
    return typeof legacy.debounce === 'function'
      ? legacy.debounce(func, wait)
      : function () {};
  };

  global.copyToClipboard = function copyToClipboard(text) {
    var core = Stockly.core;
    if (core && typeof core.copyToClipboard === 'function') {
      return core.copyToClipboard(text);
    }
    return typeof legacy.copyToClipboard === 'function'
      ? legacy.copyToClipboard(text)
      : Promise.resolve(false);
  };

  /* ── Validadores ───────────────────────────────────── */
  global.validateEmail = function validateEmail(email) {
    var result = callValidator('validateEmail', arguments, 'validateEmail');
    if (typeof result === 'boolean') {
      return result;
    }
    if (typeof result === 'string') {
      return !result;
    }
    if (result && typeof result.valid === 'boolean') {
      return result.valid;
    }
    return !(result && result.error);
  };

  global.checkSaleQuantity = function checkSaleQuantity(value, saleUnit) {
    var result = callValidator('validateQuantity', arguments, 'checkSaleQuantity');
    if (result && (Object.prototype.hasOwnProperty.call(result, 'value') ||
                   Object.prototype.hasOwnProperty.call(result, 'error'))) {
      return result;
    }
    return result
      ? { value: value }
      : { error: 'La cantidad debe ser un número' };
  };

  /* ── Acciones de UI heredadas ──────────────────────── */
  global.confirmAction = function confirmAction(message = '¿Estás seguro?') {
    var core = Stockly.core;
    if (core && typeof core.confirmAction === 'function') {
      return core.confirmAction.apply(core, arguments);
    }
    if (typeof legacy.confirmAction === 'function') {
      return legacy.confirmAction.apply(global, arguments);
    }
    return typeof global.confirm === 'function' ? global.confirm(message) : false;
  };

  global.showToastModal = function showToastModal(msg, type = 'success') {
    var core = Stockly.core;
    if (core && typeof core.showToastModal === 'function') {
      return core.showToastModal.apply(core, arguments);
    }
    if (typeof legacy.showToastModal === 'function') {
      return legacy.showToastModal.apply(global, arguments);
    }
    return undefined;
  };
})(window);
