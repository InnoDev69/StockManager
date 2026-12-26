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
    formatCurrency: global.formatCurrency,
    debounce: global.debounce,
    showToastModal: global.showToastModal,
    notificationManager: global.NotificationManager || null
  };

  var notificationDefaults = {
    toast: {
      duration: 4000,
      position: 'bottom-right',
      maxVisible: 5
    },
    modal: {
      closeOnOverlay: true,
      closeOnEscape: true
    }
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

  /* ── Acciones de UI heredadas ──────────────────────── */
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

  /* ── NotificationManager / Notify respaldados por Stockly.ui ── */
  function copyObject(source) {
    var target = {};
    if (!source || typeof source !== 'object') {
      return target;
    }
    Object.keys(source).forEach(function (key) {
      target[key] = source[key];
    });
    return target;
  }

  function toastApi() {
    return Stockly.ui && typeof Stockly.ui.toast === 'function'
      ? Stockly.ui.toast
      : null;
  }

  function modalOpenApi() {
    var api = Stockly.ui && Stockly.ui.modal;
    if (typeof api === 'function') {
      return api;
    }
    if (api && typeof api.open === 'function') {
      return api.open;
    }
    return null;
  }

  function normalizeToastOptions(options) {
    if (typeof options === 'string') {
      return { type: options };
    }
    return copyObject(options);
  }

  function compatToast(message, options) {
    var opts = normalizeToastOptions(options);
    var toast = toastApi();
    if (toast) {
      return toast(message, opts);
    }
    if (legacy.notificationManager &&
        typeof legacy.notificationManager.toast === 'function') {
      return legacy.notificationManager.toast(message, opts);
    }
    return null;
  }

  function toastShortcut(method, fallbackType) {
    return function (message, options) {
      var opts = normalizeToastOptions(options);
      var toast = toastApi();
      if (toast && typeof toast[method] === 'function') {
        return toast[method](message, opts);
      }
      if (toast) {
        if (method === 'error') {
          opts.type = 'error';
        } else if (method === 'info') {
          opts.type = 'info';
        } else {
          opts.type = fallbackType;
        }
        return toast(message, opts);
      }
      if (legacy.notificationManager &&
          typeof legacy.notificationManager[method] === 'function') {
        return legacy.notificationManager[method](message, opts);
      }
      return compatToast(message, opts);
    };
  }

  function compatDismissToast(toastEl) {
    var toast = toastApi();
    if (toast && typeof toast.dismiss === 'function') {
      return toast.dismiss(toastEl);
    }
    if (legacy.notificationManager &&
        typeof legacy.notificationManager.dismissToast === 'function') {
      return legacy.notificationManager.dismissToast(toastEl);
    }
    return false;
  }

  function callNotificationCallback(callback, args) {
    if (typeof callback !== 'function') {
      return;
    }
    try {
      callback.apply(global, args || []);
    } catch (error) {
      if (global.console && typeof global.console.error === 'function') {
        global.console.error('[NotificationManager] Error en callback:', error);
      }
    }
  }

  function compatModal(options) {
    options = options && typeof options === 'object' ? options : {};
    var open = modalOpenApi();
    if (!open) {
      if (legacy.notificationManager &&
          typeof legacy.notificationManager.modal === 'function') {
        return legacy.notificationManager.modal(options);
      }
      return { close: function () {}, element: null };
    }

    var type = options.type || 'info';
    var variant = type === 'success' ? 'success' :
      (type === 'error' || type === 'danger') ? 'danger' :
      type === 'warning' ? 'warning' : 'primary';
    var showCancel = options.showCancel !== undefined
      ? options.showCancel !== false
      : type === 'confirm';
    var confirmText = options.confirmText || 'Aceptar';
    var cancelText = options.cancelText || 'Cancelar';
    var handled = false;

    function runConfirm() {
      if (handled) {
        return;
      }
      handled = true;
      callNotificationCallback(options.onConfirm);
    }

    function runCancel() {
      if (handled) {
        return;
      }
      handled = true;
      callNotificationCallback(options.onCancel);
    }

    var actions = [];
    if (showCancel) {
      actions.push({
        label: cancelText,
        variant: 'ghost',
        value: false,
        onClick: function () {
          runCancel();
          return true;
        }
      });
    }
    actions.push({
      label: confirmText,
      variant: variant,
      value: true,
      autofocus: true,
      onClick: function () {
        runConfirm();
        return true;
      }
    });

    var closeOnBackdrop = options.closeOnBackdrop !== undefined
      ? options.closeOnBackdrop !== false
      : (options.closeOnOverlay !== undefined
        ? options.closeOnOverlay !== false
        : notificationDefaults.modal.closeOnOverlay !== false);
    var closeOnEscape = options.closeOnEscape !== undefined
      ? options.closeOnEscape !== false
      : notificationDefaults.modal.closeOnEscape !== false;

    var modalOptions = {
      id: options.id,
      title: options.title || '',
      message: options.message,
      content: options.content,
      size: options.size,
      width: options.width,
      variant: variant,
      closeOnBackdrop: closeOnBackdrop,
      closeOnEscape: closeOnEscape,
      closeLabel: 'Cerrar',
      showClose: false,
      zIndex: options.zIndex !== undefined ? options.zIndex : 10000,
      notification: options.notification !== undefined ? options.notification !== false : true,
      styleVars: options.styleVars,
      actions: actions,
      onClose: function (result, reason, controller) {
        if (!handled) {
          handled = true;
          if (result === true) {
            callNotificationCallback(options.onConfirm);
          } else {
            callNotificationCallback(options.onCancel);
          }
        }
        callNotificationCallback(options.onClose, [result, reason, controller]);
      }
    };

    var controller = open(modalOptions);
    if (!controller) {
      return { close: function () {}, element: null };
    }

    var legacyController = {
      id: controller.id,
      element: controller.element,
      dialog: controller.dialog,
      body: controller.body,
      footer: controller.footer,
      options: controller.options,
      close: function (confirmed) {
        if (confirmed === true) {
          runConfirm();
        } else {
          runCancel();
        }
        return controller.close(confirmed);
      },
      focus: function () {
        return typeof controller.focus === 'function' ? controller.focus() : undefined;
      },
      setContent: function (value) {
        return typeof controller.setContent === 'function'
          ? controller.setContent(value)
          : legacyController;
      },
      setTitle: function (value) {
        return typeof controller.setTitle === 'function'
          ? controller.setTitle(value)
          : legacyController;
      },
      destroy: function () {
        return typeof controller.destroy === 'function'
          ? controller.destroy()
          : undefined;
      }
    };
    return legacyController;
  }

  function compatConfirm(message, options) {
    var opts = copyObject(options);
    if (opts.zIndex === undefined) {
      opts.zIndex = 10000;
    }
    if (opts.notification === undefined) {
      opts.notification = true;
    }
    if (opts.closeOnBackdrop === undefined) {
      opts.closeOnBackdrop = notificationDefaults.modal.closeOnOverlay !== false;
    }
    if (opts.closeOnEscape === undefined) {
      opts.closeOnEscape = notificationDefaults.modal.closeOnEscape !== false;
    }
    var uiConfirm = Stockly.ui && Stockly.ui.confirm;
    if (typeof uiConfirm === 'function') {
      return uiConfirm(message, opts);
    }
    if (legacy.notificationManager &&
        typeof legacy.notificationManager.confirm === 'function') {
      return legacy.notificationManager.confirm(message, opts);
    }
    return Promise.resolve(false);
  }

  function compatCloseAllModals() {
    var api = Stockly.ui && Stockly.ui.modal;
    if (api && typeof api.closeAll === 'function') {
      return api.closeAll();
    }
    if (legacy.notificationManager &&
        typeof legacy.notificationManager.closeAllModals === 'function') {
      return legacy.notificationManager.closeAllModals();
    }
    return 0;
  }

  function compatInlineAlert(message, options) {
    options = options && typeof options === 'object' ? options : {};
    var doc = global.document;
    if (!doc || typeof doc.createElement !== 'function') {
      return null;
    }
    var type = options.type || 'info';
    var icons = {
      success: '✓',
      error: '✕',
      warning: '⚠',
      info: 'ℹ'
    };
    var alertEl = doc.createElement('div');
    alertEl.className = 'notification-inline notification-inline--' + type;
    alertEl.setAttribute('role', 'alert');

    var iconEl = doc.createElement('span');
    iconEl.className = 'notification-inline__icon';
    iconEl.textContent = options.icon || icons[type] || icons.info;
    alertEl.appendChild(iconEl);

    var messageEl = doc.createElement('span');
    messageEl.className = 'notification-inline__message';
    messageEl.textContent = message === undefined || message === null ? '' : String(message);
    alertEl.appendChild(messageEl);

    if (options.dismissible !== false) {
      var closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'notification-inline__close';
      closeBtn.setAttribute('aria-label', 'Cerrar');
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', function () {
        alertEl.classList.add('notification-inline--leaving');
        global.setTimeout(function () {
          if (alertEl.parentNode) {
            alertEl.parentNode.removeChild(alertEl);
          }
        }, 200);
      });
      alertEl.appendChild(closeBtn);
    }
    return alertEl;
  }

  function compatConfigure(options) {
    if (!options || typeof options !== 'object') {
      return;
    }
    if (options.toast && typeof options.toast === 'object') {
      if (options.toast.duration !== undefined) {
        notificationDefaults.toast.duration = Number(options.toast.duration);
      }
      if (options.toast.position !== undefined) {
        notificationDefaults.toast.position = options.toast.position;
      }
      if (options.toast.maxVisible !== undefined) {
        notificationDefaults.toast.maxVisible = Number(options.toast.maxVisible);
      }
      var toast = toastApi();
      if (toast && typeof toast.configure === 'function') {
        toast.configure(options.toast);
      }
    }
    if (options.modal && typeof options.modal === 'object') {
      if (options.modal.closeOnOverlay !== undefined) {
        notificationDefaults.modal.closeOnOverlay = options.modal.closeOnOverlay !== false;
      }
      if (options.modal.closeOnEscape !== undefined) {
        notificationDefaults.modal.closeOnEscape = options.modal.closeOnEscape !== false;
      }
      var modal = Stockly.ui && Stockly.ui.modal;
      if (modal && typeof modal.configure === 'function') {
        modal.configure({
          closeOnBackdrop: notificationDefaults.modal.closeOnOverlay,
          closeOnEscape: notificationDefaults.modal.closeOnEscape
        });
      }
    }
  }

  var notificationManager = {
    toast: compatToast,
    success: toastShortcut('success', 'success'),
    error: toastShortcut('error', 'error'),
    warning: toastShortcut('warning', 'warning'),
    info: toastShortcut('info', 'info'),
    dismissToast: compatDismissToast,
    modal: compatModal,
    alert: function (message, title) {
      return compatModal({ message: message, title: title || '', type: 'info' });
    },
    confirm: compatConfirm,
    successModal: function (message, title) {
      return compatModal({ message: message, title: title || '¡Éxito!', type: 'success' });
    },
    errorModal: function (message, title) {
      return compatModal({ message: message, title: title || 'Error', type: 'error' });
    },
    warningModal: function (message, title) {
      return compatModal({ message: message, title: title || 'Advertencia', type: 'warning' });
    },
    closeAllModals: compatCloseAllModals,
    createInlineAlert: compatInlineAlert,
    configure: compatConfigure
  };

  global.NotificationManager = notificationManager;
  global.Notify = notificationManager;
})(window);
