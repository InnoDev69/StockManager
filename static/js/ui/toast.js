/* Sistema de toasts compartido de Stockly.
 * Script clásico: se adjunta a Stockly.ui.toast sin usar módulos ES. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.ui = Stockly.ui || {};

  if (typeof Stockly.ui.toast === 'function' && Stockly.ui.toast.__stocklyUiToast) {
    return;
  }

  var ROOT_ID = 'ui-toast-root';
  var DEFAULTS = {
    duration: 4000,
    maxVisible: 5,
    position: 'bottom-right'
  };
  var POSITIONS = [
    'bottom-right',
    'bottom-left',
    'top-right',
    'top-left',
    'top-center',
    'bottom-center'
  ];
  var ICONS = {
    primary: 'ℹ',
    ghost: 'ℹ',
    success: '✓',
    warning: '⚠',
    danger: '✕'
  };
  var config = {
    duration: DEFAULTS.duration,
    maxVisible: DEFAULTS.maxVisible,
    position: DEFAULTS.position
  };
  var sequence = 0;
  var active = [];
  var byKey = Object.create(null);

  function documentRef() {
    return global.document || null;
  }

  function normalizeVariant(variant) {
    switch (variant) {
      case 'success': return 'success';
      case 'warning': return 'warning';
      case 'danger':
      case 'error': return 'danger';
      case 'ghost': return 'ghost';
      case 'primary':
      case 'info':
      case 'confirm':
      default: return 'primary';
    }
  }

  function normalizeSize(size) {
    switch (size) {
      case 'sm':
      case 'small': return 'sm';
      case 'lg':
      case 'large': return 'lg';
      case 'md':
      case 'medium':
      default: return 'md';
    }
  }

  function normalizePosition(position) {
    return POSITIONS.indexOf(position) >= 0 ? position : null;
  }

  function applyStyleVars(element, styleVars) {
    if (!element || !styleVars || typeof styleVars !== 'object') {
      return;
    }
    Object.keys(styleVars).forEach(function (key) {
      if (styleVars[key] !== undefined && styleVars[key] !== null) {
        element.style.setProperty(key, String(styleVars[key]));
      }
    });
  }

  function ensureRoot() {
    var doc = documentRef();
    if (!doc) {
      return null;
    }
    var root = doc.getElementById(ROOT_ID);
    if (!root) {
      root = doc.createElement('div');
      root.id = ROOT_ID;
      (doc.body || doc.documentElement).appendChild(root);
    }
    if (root.className.indexOf('ui-toast-container') === -1) {
      root.className = (root.className ? root.className + ' ' : '') + 'ui-toast-container';
    }
    if (!root.getAttribute('data-position')) {
      root.setAttribute('data-position', config.position);
    }
    if (!root.getAttribute('aria-live')) {
      root.setAttribute('aria-live', 'polite');
    }
    if (!root.getAttribute('aria-atomic')) {
      root.setAttribute('aria-atomic', 'false');
    }
    return root;
  }

  function removeFromActive(element) {
    var record = null;
    for (var i = 0; i < active.length; i += 1) {
      if (active[i].element === element) {
        record = active[i];
        active.splice(i, 1);
        break;
      }
    }
    if (record && byKey[record.key] === record) {
      delete byKey[record.key];
    }
    return record;
  }

  function resolveElement(target) {
    if (!target) {
      return null;
    }
    if (target.element && target.element.nodeType === 1) {
      return target.element;
    }
    if (target.nodeType === 1) {
      return target;
    }
    if (typeof target === 'string') {
      var doc = documentRef();
      return doc ? doc.getElementById(target.replace(/^#/, '')) : null;
    }
    return null;
  }

  function dismiss(target, immediate) {
    var element = resolveElement(target);
    if (!element || element._dismissing) {
      return false;
    }
    element._dismissing = true;
    var record = removeFromActive(element);
    if (element._timeout) {
      global.clearTimeout(element._timeout);
      element._timeout = null;
    }
    element.classList.remove('ui-toast--visible');
    element.classList.add('ui-toast--leaving');

    function finish() {
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
      if (record && record.options && typeof record.options.onDismiss === 'function') {
        try {
          record.options.onDismiss(element);
        } catch (error) {
          /* Un callback de la página no debe romper la cola de toasts. */
        }
      }
    }

    if (immediate) {
      finish();
    } else {
      var timer = global.setTimeout(finish, 300);
      element._removeTimeout = timer;
    }
    return true;
  }

  function normalizeActions(options) {
    var raw = Array.isArray(options.actions) ? options.actions :
      (options.action ? (Array.isArray(options.action) ? options.action : [options.action]) : []);
    return raw.map(function (action) {
      if (typeof action === 'string') {
        return { label: action };
      }
      if (typeof action === 'function') {
        return { label: 'Aceptar', onClick: action };
      }
      return action;
    });
  }

  function applyIcon(element, icon) {
    if (icon && typeof icon === 'object' && icon.nodeType) {
      element.appendChild(icon);
      return;
    }
    if (typeof icon === 'string' && /^\s*<svg[\s>]/i.test(icon)) {
      element.innerHTML = icon;
      return;
    }
    element.textContent = icon === undefined || icon === null ? '' : String(icon);
  }

  function createToast(message, options) {
    var doc = documentRef();
    if (!doc) {
      return null;
    }

    var root = ensureRoot();
    var variant = normalizeVariant(options.variant || options.type || 'info');
    var size = normalizeSize(options.size || 'md');
    var title = options.title === undefined || options.title === null
      ? ''
      : String(options.title);
    var text = message === undefined || message === null ? '' : String(message);
    if (message === undefined && options.message !== undefined && options.message !== null) {
      text = String(options.message);
    }

    var position = normalizePosition(options.position);
    if (position) {
      root.setAttribute('data-position', position);
    }

    var key = options.dedupeKey;
    if (key === undefined || key === null) {
      key = [variant, size, title, text].join('\u0000');
    }
    if (options.dedupe !== false && byKey[key]) {
      var existing = byKey[key];
      if (existing && existing.element && !existing.element._dismissing &&
          (existing.element.parentNode || existing.element.isConnected)) {
        return existing.element;
      }
      delete byKey[key];
    }

    var maxVisible = typeof options.maxVisible === 'number' && options.maxVisible > 0
      ? Math.floor(options.maxVisible)
      : config.maxVisible;
    while (active.length >= maxVisible) {
      dismiss(active[0].element, true);
    }

    var duration = options.duration === undefined || options.duration === null
      ? config.duration
      : Number(options.duration);
    if (!isFinite(duration)) {
      duration = config.duration;
    }
    if (duration < 0) {
      duration = 0;
    }

    var dismissible = options.dismissible !== false;
    var actions = normalizeActions(options);

    var toastEl = doc.createElement('div');
    toastEl.id = options.id || ('ui-toast-' + (++sequence));
    toastEl.className = 'ui-toast ui-toast--' + variant + ' ui-toast--' + size;
    toastEl.setAttribute('role', variant === 'danger' ? 'alert' : 'status');
    toastEl.setAttribute('aria-live', variant === 'danger' ? 'assertive' : 'polite');
    toastEl.setAttribute('data-variant', variant);
    toastEl.setAttribute('data-size', size);
    applyStyleVars(toastEl, options.styleVars);

    var iconEl = doc.createElement('div');
    iconEl.className = 'ui-toast__icon';
    iconEl.setAttribute('aria-hidden', 'true');
    applyIcon(iconEl, options.icon || ICONS[variant]);
    toastEl.appendChild(iconEl);

    var contentEl = doc.createElement('div');
    contentEl.className = 'ui-toast__content';

    if (title) {
      var titleEl = doc.createElement('div');
      titleEl.className = 'ui-toast__title';
      titleEl.textContent = title;
      contentEl.appendChild(titleEl);
    }

    var messageEl = doc.createElement('div');
    messageEl.className = 'ui-toast__message';
    if (options.content && options.content.nodeType) {
      messageEl.appendChild(options.content);
    } else {
      messageEl.textContent = text;
    }
    contentEl.appendChild(messageEl);

    if (actions.length) {
      var actionsEl = doc.createElement('div');
      actionsEl.className = 'ui-toast__actions';
      actions.forEach(function (action, index) {
        if (!action) {
          return;
        }
        if (typeof action === 'string') {
          action = { label: action };
        }
        var button = doc.createElement('button');
        button.type = 'button';
        button.className = 'ui-button ui-button--' +
          normalizeButtonVariant(action.variant || action.style || 'ghost') +
          ' ui-button--sm ui-toast__action';
        button.textContent = action.label || action.text || 'Aceptar';
        button.setAttribute('data-action-index', String(index));
        if (action.id) {
          button.id = action.id;
        }
        if (action.disabled) {
          button.disabled = true;
        }
        applyStyleVars(button, action.styleVars);
        button.addEventListener('click', function (event) {
          event.stopPropagation();
          var result;
          if (typeof action.onClick === 'function') {
            result = action.onClick(event, toastEl);
          }
          if (result && typeof result.then === 'function') {
            result.then(function (resolved) {
              if (resolved !== false && action.dismissOnClick !== false &&
                  action.close !== false && action.dismiss !== false) {
                dismiss(toastEl);
              }
            }, function () {});
            return;
          }
          if (result !== false && action.dismissOnClick !== false &&
              action.close !== false && action.dismiss !== false) {
            dismiss(toastEl);
          }
        });
        actionsEl.appendChild(button);
      });
      contentEl.appendChild(actionsEl);
    }

    toastEl.appendChild(contentEl);

    if (dismissible) {
      var closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ui-toast__close';
      closeBtn.setAttribute('aria-label', options.closeLabel || 'Cerrar');
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        dismiss(toastEl);
      });
      toastEl.appendChild(closeBtn);
    }

    if (typeof options.onClick === 'function') {
      toastEl.addEventListener('click', function (event) {
        options.onClick(event, toastEl);
      });
    }

    toastEl._dismiss = function () {
      return dismiss(toastEl);
    };
    toastEl.close = toastEl._dismiss;
    toastEl.dismiss = toastEl._dismiss;

    root.appendChild(toastEl);
    /* Forzar un layout para que la clase visible dispare la transición. */
    if (typeof toastEl.offsetWidth === 'number') {
      void toastEl.offsetWidth;
    }
    toastEl.classList.add('ui-toast--visible');

    var record = { element: toastEl, key: key, options: options };
    active.push(record);
    byKey[key] = record;

    if (duration > 0) {
      toastEl._timeout = global.setTimeout(function () {
        dismiss(toastEl);
      }, duration);
    }

    return toastEl;
  }

  function normalizeButtonVariant(variant) {
    switch (variant) {
      case 'primary': return 'primary';
      case 'success': return 'success';
      case 'warning': return 'warning';
      case 'danger':
      case 'error': return 'danger';
      case 'ghost':
      case 'secondary':
      default: return 'ghost';
    }
  }

  function toast(message, options) {
    if (message && typeof message === 'object' && !message.nodeType) {
      options = message;
      message = options.message;
    }
    options = options && typeof options === 'object' ? options : {};
    return createToast(message, options);
  }

  function shortcut(variant) {
    return function (message, options) {
      var opts = {};
      if (options && typeof options === 'object') {
        Object.keys(options).forEach(function (key) {
          opts[key] = options[key];
        });
      }
      opts.variant = variant;
      delete opts.type;
      return toast(message, opts);
    };
  }

  function clear(immediate) {
    active.slice().forEach(function (record) {
      dismiss(record.element, immediate !== false);
    });
    if (immediate !== false) {
      var doc = documentRef();
      var root = doc ? doc.getElementById(ROOT_ID) : null;
      if (root && typeof root.querySelectorAll === 'function') {
        var nodes = root.querySelectorAll('.ui-toast');
        for (var i = nodes.length - 1; i >= 0; i -= 1) {
          if (nodes[i].parentNode) {
            nodes[i].parentNode.removeChild(nodes[i]);
          }
        }
      }
    }
  }

  function configure(options) {
    if (!options || typeof options !== 'object') {
      return;
    }
    if (options.duration !== undefined && isFinite(Number(options.duration))) {
      config.duration = Math.max(0, Number(options.duration));
    }
    if (options.maxVisible !== undefined && Number(options.maxVisible) > 0) {
      config.maxVisible = Math.floor(Number(options.maxVisible));
    }
    var position = normalizePosition(options.position);
    if (position) {
      config.position = position;
      var root = ensureRoot();
      if (root) {
        root.setAttribute('data-position', position);
      }
    }
  }

  toast.__stocklyUiToast = true;
  toast.show = toast;
  toast.success = shortcut('success');
  toast.error = shortcut('danger');
  toast.warning = shortcut('warning');
  toast.info = shortcut('primary');
  toast.dismiss = dismiss;
  toast.dismissToast = dismiss;
  toast.remove = dismiss;
  toast.clear = clear;
  toast.configure = configure;
  toast.root = ensureRoot;
  toast.POSITIONS = POSITIONS.slice();

  Stockly.ui.toast = toast;

  /* El contenedor único puede existir desde ya; si el body aún no está,
   * se crea en cuanto el DOM esté listo. */
  var doc = documentRef();
  if (doc) {
    if (doc.body) {
      ensureRoot();
    } else {
      doc.addEventListener('DOMContentLoaded', ensureRoot, { once: true });
    }
  }
})(window);
