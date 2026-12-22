/* Cliente HTTP centralizado para Stockly.
 *
 * Uso normal:
 *   Stockly.core.http.get('/api/items')
 *   Stockly.core.http.post('/api/items', { name: 'Producto' })
 *   Stockly.core.http.post('/api/upload', formData)
 *
 * Para respuestas que no deben consumirse (SSE, descargas binarias, etc.)
 * usar Stockly.core.http.raw(url, options), que devuelve el Response nativo.
 */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};

  if (Stockly.core.http) {
    return;
  }

  var defaults = {
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json, text/plain, */*'
    }
  };

  var FALLBACK_MESSAGES = {
    400: 'La solicitud no es válida.',
    401: 'Tu sesión expiró. Iniciá sesión nuevamente.',
    403: 'No tenés permiso para realizar esta acción.',
    404: 'No se encontró el recurso solicitado.',
    405: 'El método de la solicitud no está permitido.',
    408: 'La solicitud tardó demasiado. Intentá de nuevo.',
    409: 'La operación no se pudo completar por un conflicto con los datos actuales.',
    413: 'El contenido enviado es demasiado grande.',
    422: 'Los datos enviados no son válidos.',
    429: 'Demasiadas solicitudes. Esperá un momento e intentá de nuevo.',
    500: 'Error interno del servidor.',
    501: 'El servidor no admite esta operación.',
    502: 'El servidor no está disponible en este momento.',
    503: 'El servicio no está disponible. Intentá de nuevo en unos instantes.',
    504: 'El servidor tardó demasiado en responder.'
  };

  function HttpError(message, info) {
    info = info || {};
    this.name = 'HttpError';
    this.message = message || 'Error de comunicación.';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, HttpError);
    } else {
      this.stack = new Error(this.message).stack;
    }
    this.status = info.status || 0;
    this.statusText = info.statusText || '';
    this.url = info.url || '';
    this.data = info.data;
    this.errorCode = info.errorCode || null;
    this.response = info.response || null;
    this.cause = info.cause;
    this.isHttpError = true;
  }

  HttpError.prototype = Object.create(Error.prototype);
  HttpError.prototype.constructor = HttpError;

  function tagOf(value) {
    return Object.prototype.toString.call(value);
  }

  function isFormData(value) {
    return !!value && (tagOf(value) === '[object FormData]' ||
      (typeof global.FormData === 'function' && value instanceof global.FormData));
  }

  function isJSONBody(value) {
    if (!value || typeof value !== 'object') {
      return false;
    }
    var tag = tagOf(value);
    return tag === '[object Object]' || tag === '[object Array]';
  }

  function copyOptions(options) {
    var copy = {};
    options = options || {};
    Object.keys(options).forEach(function (key) {
      copy[key] = options[key];
    });
    return copy;
  }

  function withMethod(options, method) {
    var copy = copyOptions(options);
    copy.method = method;
    return copy;
  }

  function withBody(options, method, body) {
    var copy = withMethod(options, method);
    if (body !== undefined) {
      copy.body = body;
    }
    return copy;
  }

  function buildInit(options) {
    options = options || {};
    var init = {};

    Object.keys(options).forEach(function (key) {
      if (key === 'raw' || key === 'responseType' || key === 'json') {
        return;
      }
      init[key] = options[key];
    });

    init.method = init.method ? String(init.method).toUpperCase() : 'GET';

    if (init.credentials === undefined || init.credentials === null) {
      init.credentials = defaults.credentials;
    }

    var headers = new global.Headers(init.headers || {});
    if (!headers.has('Accept')) {
      headers.set('Accept', defaults.headers.Accept);
    }

    var body = init.body;
    var hasJSONOption = Object.prototype.hasOwnProperty.call(options, 'json');
    if (hasJSONOption && body === undefined) {
      body = options.json;
      init.body = body;
    }

    if (body !== undefined && body !== null) {
      if (isFormData(body)) {
        /* No tocamos Content-Type: el navegador debe agregar el boundary. */
      } else if (isJSONBody(body)) {
        init.body = JSON.stringify(body);
        if (!headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
      } else {
        init.body = body;
      }
    } else if (body === null && hasJSONOption) {
      init.body = 'null';
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
    }

    init.headers = headers;
    return init;
  }

  function fallbackFor(status) {
    return FALLBACK_MESSAGES[status] || 'Error de comunicación (' + status + ').';
  }

  function networkError(url, cause) {
    var message = 'No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.';
    if (cause && (cause.name === 'AbortError' || cause.code === 20)) {
      message = 'La solicitud fue cancelada.';
    } else if (cause && cause.name === 'TimeoutError') {
      message = 'La solicitud tardó demasiado. Intentá de nuevo.';
    }
    return new HttpError(message, {
      url: url,
      cause: cause
    });
  }

  function getFetch() {
    return typeof global.fetch === 'function' ? global.fetch : null;
  }

  function raw(url, options) {
    var fetchFn = getFetch();
    if (!fetchFn) {
      return Promise.reject(new HttpError('Tu navegador no admite solicitudes HTTP modernas.', {
        url: url
      }));
    }

    var init;
    try {
      init = buildInit(options);
    } catch (cause) {
      return Promise.reject(new HttpError('No se pudo preparar la solicitud.', {
        url: url,
        cause: cause
      }));
    }

    try {
      return Promise.resolve(fetchFn(url, init)).catch(function (cause) {
        throw networkError(url, cause);
      });
    } catch (cause) {
      return Promise.reject(networkError(url, cause));
    }
  }

  function parseResponse(response, options) {
    if (response.status === 204 || response.status === 205) {
      return Promise.resolve(null);
    }

    var method = String((options && options.method) || 'GET').toUpperCase();
    if (method === 'HEAD') {
      return Promise.resolve(null);
    }

    /* Los mocks de fetch a veces solo exponen json(); los Response reales
     * siempre tienen text(), que es lo que usamos para distinguir JSON/texto. */
    if (typeof response.text !== 'function') {
      if (typeof response.json === 'function') {
        return Promise.resolve(response.json()).then(function (data) {
          return data;
        }, function () {
          return null;
        });
      }
      return Promise.resolve(null);
    }

    return Promise.resolve(response.text()).then(function (text) {
      if (!text) {
        return null;
      }

      var contentType = '';
      if (response.headers && typeof response.headers.get === 'function') {
        try {
          contentType = response.headers.get('content-type') || '';
        } catch (e) {
          contentType = '';
        }
      } else if (response.headers) {
        contentType = response.headers['content-type'] || response.headers['Content-Type'] || '';
      }

      var responseType = options && options.responseType;
      if (responseType === 'text') {
        return text;
      }

      var looksLikeJSON = /^\s*[\[{]/.test(text);
      if (responseType === 'json' || /json/i.test(contentType) || looksLikeJSON) {
        try {
          return JSON.parse(text);
        } catch (e) {
          return text;
        }
      }

      return text;
    });
  }

  function normalizeErrorData(data) {
    if (typeof data === 'string') {
      var text = data.trim();
      if (text.charAt(0) === '{' || text.charAt(0) === '[') {
        try {
          return JSON.parse(text);
        } catch (e) {
          return data;
        }
      }
    }
    return data;
  }

  function messageFromData(data, status) {
    var value = normalizeErrorData(data);

    if (value && typeof value === 'object') {
      var error = value.error;
      var message = value.message;

      if (error && typeof error === 'object' && typeof error.message === 'string' && error.message.trim()) {
        error = error.message;
      }

      if (typeof error === 'string' && error.trim()) {
        var cleanError = error.trim();
        /* Algunos endpoints devuelven un código máquina en error y el texto
         * legible en message (p. ej. support_expired + "Renová el soporte."). */
        var isCode = /^[a-z][a-z0-9]*_[a-z0-9_]+$/i.test(cleanError);
        if (isCode && typeof message === 'string' && message.trim()) {
          return message.trim();
        }
        return cleanError;
      }

      if (typeof message === 'string' && message.trim()) {
        return message.trim();
      }

      if (typeof error === 'number') {
        return String(error);
      }
      if (typeof message === 'number') {
        return String(message);
      }
    }

    if (typeof value === 'string') {
      var text = value.trim();
      if (text && text.length <= 300 && !/<[a-z][\s\S]*>/i.test(text)) {
        return text;
      }
    }

    return fallbackFor(status);
  }

  function request(url, options) {
    options = options || {};

    if (options.raw === true || options.responseType === 'raw') {
      return raw(url, options);
    }

    return raw(url, options).then(function (response) {
      var parseError = null;
      var parsed = null;

      return Promise.resolve().then(function () {
        return parseResponse(response, options);
      }).then(function (data) {
        parsed = data;
      }, function (cause) {
        parseError = cause;
      }).then(function () {
        var data = normalizeErrorData(parsed);
        var ok = typeof response.ok === 'boolean'
          ? response.ok
          : response.status >= 200 && response.status < 300;

        if (!ok) {
          var errorCode = data && typeof data === 'object' && typeof data.error === 'string'
            ? data.error
            : null;
          throw new HttpError(messageFromData(data, response.status), {
            status: response.status,
            statusText: response.statusText,
            url: response.url || String(url),
            data: data,
            errorCode: errorCode,
            response: response,
            cause: parseError
          });
        }

        if (parseError) {
          throw new HttpError('No se pudo leer la respuesta del servidor.', {
            status: response.status,
            statusText: response.statusText,
            url: response.url || String(url),
            data: null,
            response: response,
            cause: parseError
          });
        }

        return data;
      });
    });
  }

  function get(url, options) {
    return request(url, withMethod(options, 'GET'));
  }

  function post(url, body, options) {
    return request(url, withBody(options, 'POST', body));
  }

  function put(url, body, options) {
    return request(url, withBody(options, 'PUT', body));
  }

  function patch(url, body, options) {
    return request(url, withBody(options, 'PATCH', body));
  }

  function del(url, body, options) {
    return request(url, withBody(options, 'DELETE', body));
  }

  var api = {
    request: request,
    fetch: request,
    raw: raw,
    requestRaw: raw,
    get: get,
    post: post,
    put: put,
    patch: patch,
    del: del,
    'delete': del,
    HttpError: HttpError,
    defaults: defaults
  };

  Stockly.core.http = api;
  Stockly.core.HttpError = Stockly.core.HttpError || HttpError;
})(window);
