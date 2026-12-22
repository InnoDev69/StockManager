/* Validadores puros compartidos para Stockly.
 * Script clásico: se adjunta a Stockly.core.validator.
 * Los validadores devuelven { value } cuando el dato es válido o { error } con
 * un mensaje en español cuando no lo es. "valid"/"ok" son alias no enumerables. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};

  if (Stockly.core.validator) {
    return;
  }

  function makeResult(error, value) {
    var result;
    if (error) {
      result = { error: error };
    } else {
      result = { value: value };
    }
    try {
      Object.defineProperty(result, 'valid', {
        value: !error,
        enumerable: false,
        configurable: true
      });
      Object.defineProperty(result, 'ok', {
        value: !error,
        enumerable: false,
        configurable: true
      });
    } catch (e) {
      /* Navegadores muy antiguos: los campos enumerables alcanzan. */
    }
    return result;
  }

  function isResultValid(result) {
    return !!(result && !result.error);
  }

  /* Cantidades de venta:
   * - acepta punto o coma decimal;
   * - rechaza texto no numérico, cero y negativos;
   * - unit exige entero;
   * - kg admite como máximo 3 decimales. */
  function validateQuantity(value, saleUnit) {
    var raw = value === null || value === undefined ? '' : value;
    var text = String(raw).trim().replace(',', '.');
    var number = Number(text);

    if (!text || !Number.isFinite(number)) {
      return makeResult('La cantidad debe ser un número');
    }
    if (number <= 0) {
      return makeResult('La cantidad debe ser mayor a 0');
    }
    if (saleUnit === 'unit') {
      if (!Number.isInteger(number)) {
        return makeResult('Este producto se vende por unidad: la cantidad debe ser entera');
      }
      return makeResult(null, number);
    }

    var rounded = Math.round(number * 1000) / 1000;
    if (Math.abs(rounded - number) > 1e-9) {
      return makeResult('La cantidad admite como máximo 3 decimales');
    }
    return makeResult(null, rounded);
  }

  /* Stock: igual que venta pero permite cero y usa mensaje de negativos propio. */
  function validateStockQuantity(value, saleUnit) {
    var raw = value === null || value === undefined ? '' : value;
    var text = String(raw).trim().replace(',', '.');
    var number = Number(text);

    if (!text || !Number.isFinite(number)) {
      return makeResult('La cantidad debe ser un número');
    }
    if (number < 0) {
      return makeResult('La cantidad no puede ser negativa');
    }
    if (saleUnit === 'unit') {
      if (!Number.isInteger(number)) {
        return makeResult('Este producto se vende por unidad: la cantidad debe ser entera');
      }
      return makeResult(null, number);
    }

    var rounded = Math.round(number * 1000) / 1000;
    if (Math.abs(rounded - number) > 1e-9) {
      return makeResult('La cantidad admite como máximo 3 decimales');
    }
    return makeResult(null, rounded);
  }

  function isValidQuantity(value, saleUnit) {
    return isResultValid(validateQuantity(value, saleUnit));
  }

  function validateSaleUnit(saleUnit) {
    if (saleUnit !== 'unit' && saleUnit !== 'kg') {
      return makeResult('Unidad de venta inválida: ' + saleUnit);
    }
    return makeResult(null, saleUnit);
  }

  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validateEmail(email) {
    var text = email === null || email === undefined ? '' : String(email).trim();
    if (!text) {
      return makeResult('El email es obligatorio');
    }
    if (text.length > 100) {
      return makeResult('El email no puede superar los 100 caracteres');
    }
    if (!EMAIL_PATTERN.test(text)) {
      return makeResult('Formato de email inválido');
    }
    return makeResult(null, text);
  }

  function isValidEmail(email) {
    return isResultValid(validateEmail(email));
  }

  function validatePassword(password, options) {
    var confirmation = null;
    if (typeof options === 'string') {
      confirmation = options;
      options = {};
    }
    options = options || {};

    var minLength = typeof options.minLength === 'number'
      ? options.minLength
      : (typeof options.min === 'number' ? options.min : 6);
    var maxLength = typeof options.maxLength === 'number'
      ? options.maxLength
      : (typeof options.max === 'number' ? options.max : 128);
    var required = options.required !== false;
    var value = password === null || password === undefined ? '' : String(password);

    if (!value) {
      return required
        ? makeResult('La contraseña es obligatoria')
        : makeResult(null, value);
    }
    if (value.length < minLength) {
      return makeResult('La contraseña debe tener al menos ' + minLength + ' caracteres');
    }
    if (value.length > maxLength) {
      return makeResult('La contraseña no puede superar los ' + maxLength + ' caracteres');
    }
    if (confirmation !== null && value !== confirmation) {
      return makeResult('Las contraseñas no coinciden');
    }
    return makeResult(null, value);
  }

  function validatePasswordMatch(password, confirmation) {
    var first = password === null || password === undefined ? '' : String(password);
    var second = confirmation === null || confirmation === undefined ? '' : String(confirmation);
    if (first !== second) {
      return makeResult('Las contraseñas no coinciden');
    }
    return makeResult(null, true);
  }

  function isValidPassword(password, options) {
    return isResultValid(validatePassword(password, options));
  }

  var PHONE_PATTERN = /^[0-9+\-\s()]*$/;

  function validatePhone(phone, options) {
    if (typeof options === 'number') {
      options = { maxLength: options };
    }
    options = options || {};

    var maxLength = typeof options.maxLength === 'number' ? options.maxLength : 30;
    var required = options.required === true;
    var value = phone === null || phone === undefined ? '' : String(phone).trim();

    if (!value) {
      return required
        ? makeResult('El teléfono es obligatorio')
        : makeResult(null, value);
    }
    if (value.length > maxLength) {
      return makeResult('Máximo ' + maxLength + ' caracteres');
    }
    if (!PHONE_PATTERN.test(value)) {
      return makeResult('Solo números, espacios, +, - y paréntesis');
    }
    return makeResult(null, value);
  }

  function isValidPhone(phone, options) {
    return isResultValid(validatePhone(phone, options));
  }

  function parseDateTimestamp(value) {
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : value.getTime();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (value === null || value === undefined) {
      return null;
    }
    var text = String(value).trim();
    if (!text) {
      return null;
    }

    var iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (iso) {
      var year = Number(iso[1]);
      var month = Number(iso[2]);
      var day = Number(iso[3]);
      var hours = Number(iso[4] || 0);
      var minutes = Number(iso[5] || 0);
      var seconds = Number(iso[6] || 0);
      var utc = Date.UTC(year, month - 1, day, hours, minutes, seconds);
      var check = new Date(utc);
      if (check.getUTCFullYear() !== year ||
          check.getUTCMonth() !== month - 1 ||
          check.getUTCDate() !== day) {
        return null;
      }
      return utc;
    }

    var dmy = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmy) {
      var d = Number(dmy[1]);
      var m = Number(dmy[2]);
      var y = Number(dmy[3]);
      var dmyUtc = Date.UTC(y, m - 1, d);
      var dmyCheck = new Date(dmyUtc);
      if (dmyCheck.getUTCFullYear() !== y ||
          dmyCheck.getUTCMonth() !== m - 1 ||
          dmyCheck.getUTCDate() !== d) {
        return null;
      }
      return dmyUtc;
    }

    var parsed = new Date(text);
    return isNaN(parsed.getTime()) ? null : parsed.getTime();
  }

  /* Rango de fechas inclusivo: desde debe ser menor o igual a hasta.
   * Ambas fechas son opcionales por separado (filtros). */
  function validateDateRange(from, to) {
    if (from && typeof from === 'object' && !(from instanceof Date) && to === undefined) {
      var range = from;
      from = range.from !== undefined ? range.from : range.desde;
      to = range.to !== undefined ? range.to : range.hasta;
    }

    var fromEmpty = from === null || from === undefined || String(from).trim() === '';
    var toEmpty = to === null || to === undefined || String(to).trim() === '';

    var fromTs = null;
    var toTs = null;

    if (!fromEmpty) {
      fromTs = parseDateTimestamp(from);
      if (fromTs === null) {
        return makeResult('La fecha "desde" no es válida');
      }
    }
    if (!toEmpty) {
      toTs = parseDateTimestamp(to);
      if (toTs === null) {
        return makeResult('La fecha "hasta" no es válida');
      }
    }
    if (fromTs !== null && toTs !== null && fromTs > toTs) {
      return makeResult('La fecha "desde" no puede ser posterior a la fecha "hasta"');
    }
    return makeResult(null, {
      from: fromEmpty ? null : from,
      to: toEmpty ? null : to
    });
  }

  function isValidDateRange(from, to) {
    return isResultValid(validateDateRange(from, to));
  }

  function validateDate(value) {
    var text = value === null || value === undefined ? '' : value;
    if (String(text).trim() === '') {
      return makeResult('La fecha es obligatoria');
    }
    if (parseDateTimestamp(value) === null) {
      return makeResult('La fecha no es válida');
    }
    return makeResult(null, value);
  }

  function validatePhoneOrEmpty(phone) {
    return validatePhone(phone, { required: false });
  }

  function errorOf(result) {
    return result && result.error ? result.error : null;
  }

  var api = {
    validateQuantity: validateQuantity,
    checkSaleQuantity: validateQuantity,
    validateSaleQuantity: validateQuantity,
    isValidQuantity: isValidQuantity,
    validateStockQuantity: validateStockQuantity,
    validateSaleUnit: validateSaleUnit,
    validateEmail: validateEmail,
    validateEmailFormat: isValidEmail,
    isValidEmail: isValidEmail,
    emailError: function (email) { return errorOf(validateEmail(email)); },
    validateEmailError: function (email) { return validateEmail(email); },
    validateEmailField: function (email) { return validateEmail(email); },
    validatePassword: validatePassword,
    checkPassword: validatePassword,
    isValidPassword: isValidPassword,
    validatePasswordMatch: validatePasswordMatch,
    passwordError: function (password, options) { return errorOf(validatePassword(password, options)); },
    validatePhone: validatePhone,
    validatePhoneNumber: validatePhone,
    validatePhoneOrEmpty: validatePhoneOrEmpty,
    isValidPhone: isValidPhone,
    phoneError: function (phone, options) { return errorOf(validatePhone(phone, options)); },
    validateDateRange: validateDateRange,
    validateDates: validateDateRange,
    isValidDateRange: isValidDateRange,
    dateRangeError: function (from, to) { return errorOf(validateDateRange(from, to)); },
    validateDate: validateDate,
    parseDateTimestamp: parseDateTimestamp
  };

  Stockly.core.validator = api;
})(window);
