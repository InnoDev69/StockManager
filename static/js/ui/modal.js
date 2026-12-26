/* Gestor de modales accesibles y apilables de Stockly.
 * Script clásico: se adjunta a Stockly.ui.modal sin usar módulos ES. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.ui = Stockly.ui || {};

  if (typeof Stockly.ui.modal === 'function' && Stockly.ui.modal.__stocklyUiModal) {
    return;
  }

  var stack = [];
  var byId = Object.create(null);
  var sequence = 0;
  var listenersAttached = false;
  var lockedBody = null;
  var previousBodyOverflow = '';

  var defaults = {
    closeOnBackdrop: true,
    closeOnEscape: true
  };

  var FOCUSABLE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'object',
    'embed',
    '[contenteditable]',
    '[tabindex]:not([tabindex="-1"])'
  ].join(',');

  function documentRef() {
    return global.document || null;
  }

  function applyStyleVars(element, styleVars) {
    if (!element || !element.style || !styleVars || typeof styleVars !== 'object') {
      return;
    }
    Object.keys(styleVars).forEach(function (key) {
      if (styleVars[key] !== undefined && styleVars[key] !== null) {
        element.style.setProperty(key, String(styleVars[key]));
      }
    });
  }

  function normalizeSize(size) {
    switch (size) {
      case 'sm':
      case 'small':
        return 'sm';
      case 'lg':
      case 'large':
        return 'lg';
      case 'md':
      case 'medium':
      default:
        return 'md';
    }
  }

  function normalizeVariant(variant) {
    switch (variant) {
      case 'success':
        return 'success';
      case 'warning':
        return 'warning';
      case 'error':
      case 'danger':
        return 'danger';
      case 'ghost':
      case 'secondary':
        return 'ghost';
      case 'primary':
      case 'info':
      case 'confirm':
      case 'default':
      default:
        return 'primary';
    }
  }

  function normalizeWidth(width) {
    if (typeof width === 'number' && isFinite(width)) {
      return width + 'px';
    }
    if (typeof width === 'string') {
      var trimmed = width.trim();
      if (/^\d+(\.\d+)?$/.test(trimmed)) {
        return trimmed + 'px';
      }
      return trimmed;
    }
    return null;
  }

  function setTextOrNode(doc, element, value) {
    if (value === undefined || value === null) {
      return;
    }
    if (value && typeof value === 'object' && value.nodeType) {
      element.appendChild(value);
    } else {
      element.textContent = String(value);
    }
  }

  function appendContent(container, value) {
    var doc = documentRef();
    if (!doc || !container || value === undefined || value === null || value === false) {
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(function (item) {
        appendContent(container, item);
      });
      return;
    }
    if (typeof value === 'object' && value.nodeType) {
      container.appendChild(value);
      return;
    }
    if (typeof value === 'string' && value.indexOf('<') !== -1) {
      var holder = doc.createElement('div');
      holder.innerHTML = value;
      while (holder.firstChild) {
        container.appendChild(holder.firstChild);
      }
      return;
    }
    container.appendChild(doc.createTextNode(String(value)));
  }

  function normalizeActions(input) {
    if (input === undefined || input === null) {
      return [];
    }
    var list = Array.isArray(input) ? input : [input];
    return list.filter(function (item) {
      return item !== undefined && item !== null && item !== false;
    }).map(function (item) {
      if (typeof item === 'string') {
        return { label: item };
      }
      if (typeof item === 'function') {
        return { label: 'Aceptar', onClick: item };
      }
      if (typeof item === 'object') {
        return item;
      }
      return { label: String(item) };
    });
  }

  function getFocusable(root) {
    if (!root || typeof root.querySelectorAll !== 'function') {
      return [];
    }
    var nodes;
    try {
      nodes = root.querySelectorAll(FOCUSABLE_SELECTOR);
    } catch (error) {
      return [];
    }
    return Array.prototype.slice.call(nodes || []).filter(function (node) {
      if (!node || node.disabled || node.hidden) {
        return false;
      }
      if (node.getAttribute && node.getAttribute('aria-hidden') === 'true') {
        return false;
      }
      if (node.getAttribute && node.getAttribute('tabindex') === '-1') {
        return false;
      }
      return true;
    });
  }

  function resolveInitialFocus(record) {
    var doc = documentRef();
    var dialog = record.dialog;
    var option = record.options.initialFocus;
    var candidate = null;

    if (option && typeof option === 'object' && option.nodeType) {
      candidate = option;
    } else if (typeof option === 'function') {
      try {
        candidate = option(record.controller);
      } catch (error) {
        candidate = null;
      }
    } else if (typeof option === 'string' && typeof dialog.querySelector === 'function') {
      try {
        candidate = dialog.querySelector(option);
      } catch (error) {
        candidate = null;
      }
    }

    if (!candidate && typeof dialog.querySelector === 'function') {
      try {
        candidate = dialog.querySelector('[data-ui-modal-autofocus], [autofocus]');
      } catch (error) {
        candidate = null;
      }
    }

    if (!candidate && record.body) {
      var bodyFocusable = getFocusable(record.body);
      if (bodyFocusable.length) {
        candidate = bodyFocusable[0];
      }
    }

    if (!candidate && record.actions) {
      var actionFocusable = getFocusable(record.actions);
      if (actionFocusable.length) {
        candidate = actionFocusable[0];
      }
    }

    if (!candidate) {
      var all = getFocusable(dialog).filter(function (node) {
        return !node.classList || !node.classList.contains('ui-modal__close');
      });
      if (all.length) {
        candidate = all[0];
      }
    }

    if (!candidate) {
      candidate = dialog;
    }

    if (candidate && typeof candidate.focus === 'function') {
      try {
        candidate.focus();
      } catch (error) {
        /* Algunos nodos no son enfocables en ciertos entornos. */
      }
    }
    return candidate;
  }

  function lockBody() {
    var doc = documentRef();
    if (!doc || lockedBody) {
      return;
    }
    var body = doc.body;
    if (!body || !body.style) {
      return;
    }
    lockedBody = body;
    previousBodyOverflow = body.style.overflow || '';
    body.style.overflow = 'hidden';
  }

  function unlockBody() {
    if (!lockedBody) {
      return;
    }
    if (lockedBody.style) {
      lockedBody.style.overflow = previousBodyOverflow;
    }
    lockedBody = null;
    previousBodyOverflow = '';
  }

  function restoreFocus(record) {
    var previous = record.previousFocus;
    if (!previous || previous === record.root || typeof previous.focus !== 'function') {
      return;
    }
    if (previous.isConnected === false) {
      return;
    }
    try {
      previous.focus();
    } catch (error) {
      /* El elemento pudo haber sido eliminado del DOM. */
    }
  }

  function finishRemove(record) {
    if (record.removeTimer) {
      global.clearTimeout(record.removeTimer);
      record.removeTimer = null;
    }
    if (record.root && record.root.parentNode) {
      record.root.parentNode.removeChild(record.root);
    }
  }

  function closeRecord(record, result, reason) {
    if (!record || record.closed) {
      return false;
    }
    record.closed = true;
    record.closedResult = result;
    record.closedReason = reason || 'api';
    record.controller.open = false;

    var index = stack.indexOf(record);
    var wasTop = index === stack.length - 1;
    if (index >= 0) {
      stack.splice(index, 1);
    }
    if (byId[record.id] === record) {
      delete byId[record.id];
    }

    if (record.root) {
      record.root.classList.remove('ui-modal--open', 'ui-modal--visible');
      record.root.classList.add('ui-modal--leaving');
      record.root.setAttribute('aria-hidden', 'true');
    }

    if (!stack.length) {
      unlockBody();
    }

    if (wasTop) {
      restoreFocus(record);
    }

    if (typeof record.options.onClose === 'function') {
      try {
        record.options.onClose(result, record.closedReason, record.controller);
      } catch (error) {
        if (global.console && typeof global.console.error === 'function') {
          global.console.error('[Stockly.ui.modal] Error en onClose:', error);
        }
      }
    }

    record.removeTimer = global.setTimeout(function () {
      finishRemove(record);
    }, 200);

    return true;
  }

  function getTopRecord() {
    return stack.length ? stack[stack.length - 1] : null;
  }

  function findRecord(target) {
    if (!target) {
      return getTopRecord();
    }
    if (typeof target === 'string') {
      var id = target.charAt(0) === '#' ? target.slice(1) : target;
      return byId[id] || null;
    }
    if (target.element && byId[target.id] && byId[target.id].controller === target) {
      return byId[target.id];
    }
    if (target.id && byId[target.id]) {
      return byId[target.id];
    }
    for (var i = stack.length - 1; i >= 0; i -= 1) {
      var record = stack[i];
      if (record.controller === target || record.root === target || record.dialog === target) {
        return record;
      }
    }
    return null;
  }

  function trapFocus(event, record) {
    var focusables = getFocusable(record.dialog);
    if (!focusables.length) {
      event.preventDefault();
      try {
        record.dialog.focus();
      } catch (error) {
        /* Sin foco disponible. */
      }
      return;
    }

    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    var active = documentRef() ? documentRef().activeElement : null;
    var inside = active && record.dialog.contains(active);

    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        try { last.focus(); } catch (error) {}
      }
    } else if (!inside || active === last) {
      event.preventDefault();
      try { first.focus(); } catch (error) {}
    }
  }

  function ensureListeners() {
    var doc = documentRef();
    if (listenersAttached || !doc || typeof doc.addEventListener !== 'function') {
      return;
    }
    listenersAttached = true;

    doc.addEventListener('keydown', function (event) {
      if (!stack.length) {
        return;
      }
      var top = getTopRecord();
      if (event.key === 'Escape' || event.key === 'Esc') {
        if (top.options.closeOnEscape === false) {
          return;
        }
        event.preventDefault();
        if (typeof event.stopPropagation === 'function') {
          event.stopPropagation();
        }
        closeRecord(top, undefined, 'escape');
        return;
      }
      if (event.key === 'Tab') {
        trapFocus(event, top);
      }
    });

    doc.addEventListener('focusin', function (event) {
      if (!stack.length) {
        return;
      }
      var top = getTopRecord();
      if (!top || top.dialog.contains(event.target)) {
        return;
      }
      var focusables = getFocusable(top.dialog);
      var target = focusables.length ? focusables[0] : top.dialog;
      try {
        target.focus();
      } catch (error) {
        /* Nada más que hacer. */
      }
    });
  }

  function buildActionButton(doc, action, index, record) {
    var button = doc.createElement('button');
    var variant = normalizeVariant(action.variant || action.style || 'primary');
    var size = normalizeSize(action.size || 'md');
    button.type = action.type || 'button';
    button.className = 'ui-button ui-button--' + variant + ' ui-button--' + size;
    if (action.className) {
      button.className += ' ' + String(action.className);
    }
    button.textContent = action.label || action.text || action.title || 'Aceptar';
    button.setAttribute('data-ui-modal-action', String(index));
    if (action.id) {
      button.id = action.id;
    }
    if (action.disabled) {
      button.disabled = true;
    }
    if (action.ariaLabel) {
      button.setAttribute('aria-label', String(action.ariaLabel));
    }
    if (action.autofocus) {
      button.setAttribute('data-ui-modal-autofocus', 'true');
    }
    applyStyleVars(button, action.styleVars);

    button.addEventListener('click', function (event) {
      var result;
      if (typeof action.onClick === 'function') {
        result = action.onClick(event, record.controller);
      }

      var shouldClose = action.close !== false &&
        action.dismiss !== false &&
        action.dismissOnClick !== false;

      if (result && typeof result.then === 'function') {
        result.then(function (resolved) {
          if (resolved !== false && shouldClose) {
            var value = action.value !== undefined ? action.value : resolved;
            closeRecord(record, value, 'action');
          }
        }, function () {});
        return;
      }

      if (result === false) {
        return;
      }
      if (shouldClose) {
        var closeValue = action.value !== undefined ? action.value : result;
        closeRecord(record, closeValue, 'action');
      }
    });

    return button;
  }

  function openModal(options) {
    var doc = documentRef();
    if (!doc) {
      return null;
    }
    options = options && typeof options === 'object' ? options : {};
    ensureListeners();

    var id = options.id ? String(options.id) : ('ui-modal-' + (++sequence));
    if (byId[id]) {
      closeRecord(byId[id], undefined, 'replace');
    }
    if (typeof doc.getElementById === 'function') {
      var stale = doc.getElementById(id);
      if (stale && stale.parentNode) {
        stale.parentNode.removeChild(stale);
      }
    }

    var variant = normalizeVariant(options.variant || options.type || 'primary');
    var size = normalizeSize(options.size || 'md');
    var isNotification = options.notification === true ||
      options.layer === 'notification' ||
      Number(options.zIndex) >= 10000;
    var zIndex = options.zIndex;
    if ((zIndex === undefined || zIndex === null || zIndex === '') && isNotification) {
      zIndex = 10000;
    }

    var root = doc.createElement('div');
    root.id = id;
    root.className = 'ui-modal ui-modal--' + variant + ' ui-modal--' + size;
    if (isNotification) {
      root.className += ' ui-modal--notification';
    }
    if (options.className) {
      root.className += ' ' + String(options.className);
    }
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('data-ui-modal', id);
    root.setAttribute('data-variant', variant);
    root.setAttribute('data-size', size);

    if (options.width !== undefined && options.width !== null) {
      var width = normalizeWidth(options.width);
      if (width) {
        root.style.setProperty('--ui-modal-width', width);
      }
    }
    if (zIndex !== undefined && zIndex !== null && zIndex !== '') {
      root.style.setProperty('--ui-modal-z', String(zIndex));
      root.style.zIndex = String(zIndex);
    }
    applyStyleVars(root, options.styleVars);

    var overlay = doc.createElement('div');
    overlay.className = 'ui-modal__overlay';
    overlay.setAttribute('aria-hidden', 'true');
    root.appendChild(overlay);

    var dialog = doc.createElement('div');
    dialog.className = 'ui-modal__dialog';
    dialog.tabIndex = -1;
    applyStyleVars(dialog, options.styleVars);
    root.appendChild(dialog);

    var titleId = id + '-title';
    var bodyId = id + '-body';
    var header = doc.createElement('div');
    header.className = 'ui-modal__header';
    dialog.appendChild(header);

    var titleEl = null;
    if (options.title !== undefined && options.title !== null && options.title !== '') {
      titleEl = doc.createElement('h3');
      titleEl.className = 'ui-modal__title';
      titleEl.id = titleId;
      setTextOrNode(doc, titleEl, options.title);
      header.appendChild(titleEl);
      root.setAttribute('aria-labelledby', titleId);
    } else if (options.ariaLabel || options.label) {
      root.setAttribute('aria-label', String(options.ariaLabel || options.label));
    } else {
      root.setAttribute('aria-label', 'Diálogo');
    }

    var closeBtn = null;
    if (options.showClose !== false) {
      closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ui-modal__close';
      closeBtn.setAttribute('aria-label', options.closeLabel || 'Cerrar');
      closeBtn.textContent = '✕';
      header.appendChild(closeBtn);
    }

    var body = doc.createElement('div');
    body.className = 'ui-modal__body';
    body.id = bodyId;
    root.setAttribute('aria-describedby', bodyId);
    if (options.message !== undefined && options.message !== null && options.message !== false) {
      var messageEl = doc.createElement('p');
      messageEl.className = 'ui-modal__message';
      setTextOrNode(doc, messageEl, options.message);
      body.appendChild(messageEl);
    }
    if (options.content !== undefined && options.content !== null) {
      appendContent(body, options.content);
    }
    dialog.appendChild(body);

    var actionsInput = options.actions !== undefined ? options.actions : options.action;
    var customFooter = null;
    if (Array.isArray(options.footer)) {
      if (actionsInput === undefined) {
        actionsInput = options.footer;
      }
    } else if (options.footer && typeof options.footer === 'object' && !options.footer.nodeType) {
      if (options.footer.content !== undefined) {
        customFooter = options.footer.content;
      }
      if (actionsInput === undefined && options.footer.actions !== undefined) {
        actionsInput = options.footer.actions;
      }
    } else if (options.footer !== undefined && options.footer !== null && options.footer !== false) {
      customFooter = options.footer;
    }

    var actions = normalizeActions(actionsInput);
    var footer = null;
    var actionsEl = null;
    if (options.footer !== false && (actions.length || customFooter !== null)) {
      footer = doc.createElement('div');
      footer.className = 'ui-modal__footer';
      if (customFooter !== null && customFooter !== false) {
        appendContent(footer, customFooter);
      }
      if (actions.length) {
        actionsEl = doc.createElement('div');
        actionsEl.className = 'ui-modal__actions';
        footer.appendChild(actionsEl);
      }
      dialog.appendChild(footer);
    }

    var record = {
      id: id,
      root: root,
      dialog: dialog,
      overlay: overlay,
      body: body,
      footer: footer,
      header: header,
      titleEl: titleEl,
      actions: actionsEl,
      options: options,
      previousFocus: doc.activeElement || null,
      closed: false,
      closedResult: undefined,
      removeTimer: null,
      closeOnBackdrop: options.closeOnBackdrop !== undefined
        ? options.closeOnBackdrop !== false
        : defaults.closeOnBackdrop !== false,
      closeOnEscape: options.closeOnEscape !== undefined
        ? options.closeOnEscape !== false
        : defaults.closeOnEscape !== false,
      controller: null
    };

    var controller = {
      id: id,
      element: root,
      dialog: dialog,
      body: body,
      footer: footer,
      options: options,
      open: true,
      focus: function () {
        return resolveInitialFocus(record);
      },
      setContent: function (value) {
        if (record.closed) {
          return controller;
        }
        if (body) {
          while (body.firstChild) {
            body.removeChild(body.firstChild);
          }
        }
        appendContent(body, value);
        return controller;
      },
      setTitle: function (value) {
        if (record.closed) {
          return controller;
        }
        if (!record.titleEl && value) {
          record.titleEl = doc.createElement('h3');
          record.titleEl.className = 'ui-modal__title';
          record.titleEl.id = titleId;
          header.insertBefore(record.titleEl, header.firstChild);
        }
        if (record.titleEl) {
          record.titleEl.textContent = '';
          if (value) {
            setTextOrNode(doc, record.titleEl, value);
            root.setAttribute('aria-labelledby', titleId);
          }
        }
        return controller;
      },
      close: function (result) {
        return closeRecord(record, result, 'api');
      },
      destroy: function () {
        var removed = closeRecord(record, undefined, 'destroy');
        finishRemove(record);
        return removed;
      }
    };

    record.controller = controller;

    if (actionsEl && actions.length) {
      actions.forEach(function (action, index) {
        actionsEl.appendChild(buildActionButton(doc, action, index, record));
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', function (event) {
        if (typeof event.stopPropagation === 'function') {
          event.stopPropagation();
        }
        closeRecord(record, undefined, 'close-button');
      });
    }

    if (record.closeOnBackdrop) {
      overlay.addEventListener('click', function () {
        closeRecord(record, undefined, 'backdrop');
      });
      root.addEventListener('click', function (event) {
        if (event.target === root) {
          closeRecord(record, undefined, 'backdrop');
        }
      });
    } else {
      overlay.style.cursor = 'default';
    }

    stack.push(record);
    byId[id] = record;
    if (stack.length === 1) {
      lockBody();
    }

    var parent = doc.getElementById('ui-modal-root') || doc.body || doc.documentElement;
    if (parent) {
      parent.appendChild(root);
    }

    if (typeof root.offsetWidth === 'number') {
      void root.offsetWidth;
    }
    root.classList.add('ui-modal--open');
    root.classList.add('ui-modal--visible');

    resolveInitialFocus(record);

    if (typeof options.onOpen === 'function') {
      try {
        options.onOpen(controller);
      } catch (error) {
        if (global.console && typeof global.console.error === 'function') {
          global.console.error('[Stockly.ui.modal] Error en onOpen:', error);
        }
      }
    }

    return controller;
  }

  function closeAll(result, reason) {
    var snapshot = stack.slice();
    for (var i = snapshot.length - 1; i >= 0; i -= 1) {
      closeRecord(snapshot[i], result, reason || 'closeAll');
    }
    return snapshot.length;
  }

  function modal(options) {
    return openModal(options);
  }

  modal.__stocklyUiModal = true;
  modal.open = openModal;
  modal.create = openModal;
  modal.closeTop = function (result) {
    var top = getTopRecord();
    return top ? closeRecord(top, result, 'closeTop') : false;
  };
  modal.close = function (target, result, reason) {
    if (arguments.length === 0) {
      var top = getTopRecord();
      return top ? closeRecord(top, undefined, 'api') : false;
    }
    var record = findRecord(target);
    return record ? closeRecord(record, result, reason || 'api') : false;
  };
  modal.closeAll = closeAll;
  modal.getTop = function () {
    var top = getTopRecord();
    return top ? top.controller : null;
  };
  modal.stack = function () {
    return stack.map(function (record) {
      return record.controller;
    });
  };
  modal.isOpen = function () {
    return stack.length > 0;
  };
  modal.configure = function (options) {
    if (!options || typeof options !== 'object') {
      return;
    }
    if (options.closeOnBackdrop !== undefined) {
      defaults.closeOnBackdrop = options.closeOnBackdrop !== false;
    }
    if (options.closeOnEscape !== undefined) {
      defaults.closeOnEscape = options.closeOnEscape !== false;
    }
    if (options.closeOnOverlay !== undefined) {
      defaults.closeOnBackdrop = options.closeOnOverlay !== false;
    }
  };

  Stockly.ui.modal = modal;
})(window);
