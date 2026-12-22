/* Formateadores puros compartidos para Stockly.
 * Script clásico: se adjunta a Stockly.core.format sin depender del DOM. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};

  if (Stockly.core.format) {
    return;
  }

  /* Escapa caracteres HTML para prevenir XSS sin usar el DOM. */
  function escapeHtml(text) {
    if (text === null || text === undefined) {
      return '';
    }
    return String(text).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      }[character];
    });
  }

  /* Formatea una fecha ISO ("2026-12-17 00:45:33") a "DD/MM/YYYY HH:MM"
   * o "DD/MM/YYYY" cuando no incluye hora. Fechas inválidas se devuelven tal cual. */
  function formatDate(dateStr) {
    if (!dateStr) {
      return '—';
    }

    function pad(number) {
      return String(number).padStart(2, '0');
    }

    var iso = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (iso) {
      return iso[3] + '/' + iso[2] + '/' + iso[1] +
        (iso[4] ? ' ' + iso[4] + ':' + iso[5] : '');
    }

    var date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return String(dateStr);
    }
    return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' +
      date.getFullYear() + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  /* Tiempo relativo usado en notificaciones ("Ahora mismo", "Hace 5 min"...). */
  function formatRelative(dateStr) {
    if (!dateStr) {
      return '';
    }
    var date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return '';
    }
    var diff = Date.now() - date.getTime();
    var mins = Math.floor(diff / 60000);
    var hours = Math.floor(diff / 3600000);
    var days = Math.floor(diff / 86400000);

    if (mins < 1) return 'Ahora mismo';
    if (mins < 60) return 'Hace ' + mins + ' min';
    if (hours < 24) return 'Hace ' + hours + ' h';
    if (days < 7) return 'Hace ' + days + ' día' + (days > 1 ? 's' : '');
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* Tiempo relativo usado en administración de usuarios. */
  function getTimeAgo(dateStr) {
    if (!dateStr) {
      return 'recientemente';
    }
    var date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return 'recientemente';
    }
    var diffMs = Date.now() - date.getTime();
    var diffSecs = Math.floor(diffMs / 1000);
    var diffMins = Math.floor(diffSecs / 60);
    var diffHours = Math.floor(diffMins / 60);
    var diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'hace unos segundos';
    if (diffMins < 60) return 'hace ' + diffMins + 'm';
    if (diffHours < 24) return 'hace ' + diffHours + 'h';
    if (diffDays < 7) return 'hace ' + diffDays + 'd';
    return date.toLocaleDateString('es-AR');
  }

  /* Cantidad con unidad:
   * - unit: entero con "unidad"/"unidades".
   * - kg: hasta 3 decimales (redondeo, nunca truncado), coma decimal y " kg". */
  function formatQuantity(value, saleUnit) {
    var number = Number(value) || 0;
    if (saleUnit === 'kg') {
      return String(Math.round(number * 1000) / 1000).replace('.', ',') + ' kg';
    }
    var integer = Math.trunc(number);
    return integer + (integer === 1 ? ' unidad' : ' unidades');
  }

  /* Precio de venta: "$5000.00 por kg" o "$5000.00 c/u". */
  function formatPrice(value, saleUnit) {
    var price = '$' + (Number(value) || 0).toFixed(2);
    return price + (saleUnit === 'kg' ? ' por kg' : ' c/u');
  }

  /* Moneda estándar ARS (o la moneda indicada) con Intl. */
  function formatCurrencyStandard(value, currency) {
    var code = typeof currency === 'string' && currency ? currency : 'ARS';
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: code
    }).format(value);
  }

  function trimTrailingZero(number) {
    return number % 1 === 0 ? number.toFixed(0) : number.toFixed(1);
  }

  /* Números compactos usados en métricas: "1,5k", "2M". */
  function formatCompactNumber(value) {
    var abs = Math.abs(value);
    var sign = value < 0 ? '-' : '';
    if (abs >= 1000000) return sign + trimTrailingZero(abs / 1000000) + 'M';
    if (abs >= 1000) return sign + trimTrailingZero(abs / 1000) + 'k';
    return sign + abs.toFixed(2);
  }

  /* Moneda en modo corto (gráficos/KPIs): "$ 1,5k". */
  function formatCurrencyShort(value) {
    return '$\u00A0' + formatCompactNumber(value);
  }

  /* Moneda como la usa metrics.html por defecto: compacta desde 1000. */
  function formatCurrencyAuto(value) {
    if (Math.abs(value) >= 1000) {
      return formatCurrencyShort(value);
    }
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 2
    }).format(value);
  }

  /* formatCurrency(value, currency = 'ARS') conserva la firma histórica.
   * También acepta:
   *   formatCurrency(value, true)              -> modo corto
   *   formatCurrency(value, { short: true })   -> modo corto
   *   formatCurrency(value, { auto: true })    -> modo métricas (compacta desde 1000)
   *   formatCurrency(value, 'USD', true)       -> modo corto */
  function formatCurrency(value, currency, options) {
    if (currency === true) {
      return formatCurrencyShort(value);
    }
    if (currency && typeof currency === 'object') {
      options = currency;
      currency = options.currency;
    }
    if (options && typeof options === 'object') {
      if (options.short === true || options.compact === true) {
        return formatCurrencyShort(value);
      }
      if (options.auto === true) {
        return formatCurrencyAuto(value);
      }
      if (!currency && options.currency) {
        currency = options.currency;
      }
    }
    if (currency === false) {
      currency = 'ARS';
    }
    return formatCurrencyStandard(value, currency);
  }

  /* Números para tablas/KPIs de métricas. */
  function formatNumber(value) {
    var useCompact = Math.abs(value) >= 1000000;
    return new Intl.NumberFormat('es-AR', {
      notation: useCompact ? 'compact' : 'standard',
      maximumFractionDigits: useCompact ? 1 : 0
    }).format(value);
  }

  var api = {
    escapeHtml: escapeHtml,
    escHtml: escapeHtml,
    formatDate: formatDate,
    formatDateTime: formatDate,
    formatRelative: formatRelative,
    formatRelativeTime: formatRelative,
    getTimeAgo: getTimeAgo,
    formatTimeAgo: getTimeAgo,
    formatQuantity: formatQuantity,
    formatQuantityByUnit: formatQuantity,
    formatStockQty: formatQuantity,
    formatPrice: formatPrice,
    formatCurrency: formatCurrency,
    formatCurrencyShort: formatCurrencyShort,
    formatCurrencyCompact: formatCurrencyShort,
    formatCurrencyAuto: formatCurrencyAuto,
    formatCompactNumber: formatCompactNumber,
    trimTrailingZero: trimTrailingZero,
    formatNumber: formatNumber
  };

  Stockly.core.format = api;
})(window);
