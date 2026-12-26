/* Diálogos Promise de confirmación e ingreso de datos (Stockly).
 * Script clásico: se apoya en Stockly.ui.modal y se adjunta a Stockly.ui. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.ui = Stockly.ui || {};

  if (typeof Stockly.ui.confirm === 'function' && Stockly.ui.confirm.__stocklyUiConfirm) {
    return;
  }

  var promptSequence = 0;

  function documentRef() {
    return global.document || null;
  }

  function modalApi() {
    return Stockly.ui && Stockly.ui.modal ?
      (typeof Stockly.ui.modal === 'function' ? Stockly.ui.modal : Stockly.ui.modal.open) :
      null;
  }

  function normalizeArgs(message, options) {
    if (message && typeof message === 'object' && !message.nodeType) {
      options = message;
      message = options.message;
    }
    options = options && typeof options === 'object' ? options : {};
    if (message === undefined || message === null) {
      message = options.message;
    }
    return { message: message, options: options };
  }

  function buttonVariant(options) {
    var variant = options.variant || options.type;
    if (options.danger === true && !variant) {
      variant = 'danger';
    }
    return variant || 'primary';
  }

  function closeLabel(options) {
    return options.closeLabel || options.closeText || 'Cerrar';
  }

  function copyModalOptions(options) {
    var out = {};
    [
      'id', 'size', 'width', 'closeOnBackdrop', 'closeOnEscape',
      'zIndex', 'notification', 'layer', 'styleVars', 'ariaLabel', 'label'
    ].forEach(function (key) {
      if (options[key] !== undefined) {
        out[key] = options[key];
      }
    });
    return out;
  }

  function confirmDialog(message, options) {
    var args = normalizeArgs(message, options);
    message = args.message;
    options = args.options;

    return new Promise(function (resolve) {
      var open = modalApi();
      if (typeof open !== 'function') {
        resolve(false);
        return;
      }

      var settled = false;
      function settle(value) {
        if (settled) {
          return;
        }
        settled = true;
        resolve(value);
      }

      var acceptText = options.confirmText || options.acceptText || 'Aceptar';
      var cancelText = options.cancelText || 'Cancelar';
      var variant = buttonVariant(options);
      var modalOptions = copyModalOptions(options);

      modalOptions.title = options.title !== undefined ? options.title : 'Confirmar';
      modalOptions.message = message;
      modalOptions.content = options.content;
      modalOptions.variant = variant;
      modalOptions.closeLabel = closeLabel(options);
      if (modalOptions.closeOnBackdrop === undefined) {
        modalOptions.closeOnBackdrop = options.closeOnBackdrop !== false;
      }
      modalOptions.actions = [
        {
          label: cancelText,
          variant: 'ghost',
          value: false,
          onClick: function () {
            settle(false);
            if (typeof options.onCancel === 'function') {
              options.onCancel();
            }
            return true;
          }
        },
        {
          label: acceptText,
          variant: variant,
          value: true,
          autofocus: true,
          onClick: function () {
            settle(true);
            if (typeof options.onConfirm === 'function') {
              options.onConfirm();
            }
            return true;
          }
        }
      ];
      modalOptions.initialFocus = options.initialFocus;
      modalOptions.onClose = function (result, reason, controller) {
        settle(false);
        if (typeof options.onClose === 'function') {
          options.onClose(result, reason, controller);
        }
      };

      var controller = open(modalOptions);
      if (!controller) {
        settle(false);
      }
    });
  }

  function promptDialog(message, options) {
    var args = normalizeArgs(message, options);
    message = args.message;
    options = args.options;

    return new Promise(function (resolve) {
      var open = modalApi();
      var doc = documentRef();
      if (typeof open !== 'function' || !doc) {
        resolve(null);
        return;
      }

      var settled = false;
      var controller = null;
      function settle(value) {
        if (settled) {
          return;
        }
        settled = true;
        resolve(value);
      }

      var inputId = options.inputId || options.id && (String(options.id) + '-input') ||
        ('ui-prompt-input-' + (++promptSequence));
      var errorId = inputId + '-error';
      var acceptText = options.confirmText || options.acceptText || 'Aceptar';
      var cancelText = options.cancelText || 'Cancelar';
      var variant = buttonVariant(options);
      var labelText = options.label || options.inputLabel || '';
      var inputType = options.type || options.inputType || 'text';
      var initialValue = options.value !== undefined && options.value !== null
        ? String(options.value)
        : '';

      var form = doc.createElement('form');
      form.className = 'ui-modal__form';
      form.setAttribute('novalidate', 'novalidate');

      var field = doc.createElement('div');
      field.className = 'field';
      form.appendChild(field);

      if (labelText) {
        var labelEl = doc.createElement('label');
        labelEl.className = 'label';
        labelEl.htmlFor = inputId;
        labelEl.textContent = String(labelText);
        field.appendChild(labelEl);
      }

      var input = doc.createElement('input');
      input.id = inputId;
      input.name = options.name || 'value';
      input.type = inputType;
      input.value = initialValue;
      if (options.placeholder !== undefined) {
        input.placeholder = String(options.placeholder);
      }
      if (options.autocomplete) {
        input.setAttribute('autocomplete', String(options.autocomplete));
      }
      if (options.inputMode) {
        input.setAttribute('inputmode', String(options.inputMode));
      }
      if (options.minLength !== undefined) {
        input.setAttribute('minlength', String(options.minLength));
      }
      if (options.maxLength !== undefined) {
        input.setAttribute('maxlength', String(options.maxLength));
      }
      if (options.min !== undefined) {
        input.setAttribute('min', String(options.min));
      }
      if (options.max !== undefined) {
        input.setAttribute('max', String(options.max));
      }
      if (options.step !== undefined) {
        input.setAttribute('step', String(options.step));
      }
      if (options.pattern !== undefined) {
        input.setAttribute('pattern', String(options.pattern));
      }
      if (options.required) {
        input.setAttribute('aria-required', 'true');
      }
      if (!labelText) {
        input.setAttribute('aria-label',
          options.ariaLabel || (typeof message === 'string' && message) || 'Valor');
      }
      input.setAttribute('aria-describedby', errorId);
      field.appendChild(input);

      var errorEl = doc.createElement('div');
      errorEl.className = 'field__error';
      errorEl.id = errorId;
      errorEl.setAttribute('role', 'alert');
      errorEl.hidden = true;
      field.appendChild(errorEl);

      function showError(text) {
        errorEl.textContent = text || '';
        errorEl.hidden = !text;
        if (text) {
          input.setAttribute('aria-invalid', 'true');
        } else {
          input.removeAttribute('aria-invalid');
        }
      }

      function validateValue(value) {
        var text = String(value === undefined || value === null ? '' : value);
        if (options.required && !text.trim()) {
          return options.requiredMessage || 'Este campo es obligatorio';
        }
        if (options.minLength !== undefined && text.length < Number(options.minLength)) {
          return options.minLengthMessage ||
            ('Ingresá al menos ' + options.minLength + ' caracteres');
        }
        if (options.maxLength !== undefined && text.length > Number(options.maxLength)) {
          return options.maxLengthMessage ||
            ('Ingresá como máximo ' + options.maxLength + ' caracteres');
        }
        if (options.type === 'number' && text !== '') {
          var num = Number(text);
          if (!isFinite(num)) {
            return options.errorMessage || 'Ingresá un número válido';
          }
          if (options.min !== undefined && num < Number(options.min)) {
            return options.errorMessage || ('El valor mínimo es ' + options.min);
          }
          if (options.max !== undefined && num > Number(options.max)) {
            return options.errorMessage || ('El valor máximo es ' + options.max);
          }
        }
        if (options.pattern && text !== '') {
          try {
            if (!(new RegExp(options.pattern)).test(text)) {
              return options.patternMessage || options.errorMessage || 'El formato no es válido';
            }
          } catch (error) {
            /* Patrón inválido: no bloquea el diálogo. */
          }
        }
        if (typeof options.validate === 'function') {
          var result = options.validate(text);
          if (typeof result === 'string' && result) {
            return result;
          }
          if (result === false) {
            return options.errorMessage || 'Valor inválido';
          }
        }
        return '';
      }

      input.addEventListener('input', function () {
        if (!errorEl.hidden) {
          showError('');
        }
      });

      function accept() {
        var value = input.value;
        var error = validateValue(value);
        if (error) {
          showError(error);
          try { input.focus(); } catch (e) {}
          return false;
        }
        showError('');
        settle(value);
        return true;
      }

      form.addEventListener('submit', function (event) {
        if (typeof event.preventDefault === 'function') {
          event.preventDefault();
        }
        if (accept() && controller) {
          controller.close(input.value);
        }
      });

      var modalOptions = copyModalOptions(options);
      modalOptions.title = options.title !== undefined ? options.title : 'Ingresar valor';
      modalOptions.message = message;
      modalOptions.content = form;
      modalOptions.variant = variant;
      modalOptions.closeLabel = closeLabel(options);
      if (modalOptions.closeOnBackdrop === undefined) {
        modalOptions.closeOnBackdrop = options.closeOnBackdrop !== false;
      }
      modalOptions.actions = [
        {
          label: cancelText,
          variant: 'ghost',
          value: null,
          onClick: function () {
            settle(null);
            return true;
          }
        },
        {
          label: acceptText,
          variant: variant,
          onClick: function () {
            return accept();
          }
        }
      ];
      modalOptions.initialFocus = options.initialFocus || input;
      modalOptions.onClose = function (result, reason, modalController) {
        settle(null);
        if (typeof options.onClose === 'function') {
          options.onClose(result, reason, modalController);
        }
      };
      if (typeof options.onOpen === 'function') {
        modalOptions.onOpen = options.onOpen;
      }

      controller = open(modalOptions);
      if (!controller) {
        settle(null);
        return;
      }
      try {
        input.focus();
      } catch (error) {
        /* El modal ya enfoca el campo como respaldo. */
      }
    });
  }

  confirmDialog.__stocklyUiConfirm = true;
  confirmDialog.confirm = confirmDialog;
  confirmDialog.prompt = promptDialog;
  confirmDialog.defaults = {
    accept: 'Aceptar',
    cancel: 'Cancelar',
    close: 'Cerrar'
  };

  Stockly.ui.confirm = confirmDialog;
  Stockly.ui.prompt = promptDialog;
})(window);
