/* Wrapper seguro de localStorage para Stockly.
 * Si localStorage no está disponible o falla, usa un respaldo en memoria
 * durante la vida de la página. Nunca lanza excepciones. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};

  if (Stockly.core.storage) {
    return;
  }

  var memory = Object.create(null);
  var local = null;

  try {
    local = global.localStorage || null;
  } catch (e) {
    local = null;
  }

  function keyOf(key) {
    return String(key);
  }

  function memoryHas(key) {
    return Object.prototype.hasOwnProperty.call(memory, key);
  }

  function read(key) {
    var name = keyOf(key);
    /* Si un setItem anterior falló, la memoria tiene el valor más reciente. */
    if (memoryHas(name)) {
      return memory[name];
    }
    if (local) {
      try {
        var value = local.getItem(name);
        if (value !== null && value !== undefined) {
          return value;
        }
      } catch (e) {
        /* localStorage bloqueado o no disponible: seguimos con memoria. */
      }
    }
    return null;
  }

  function write(key, value) {
    var name = keyOf(key);
    var raw = String(value);
    if (local) {
      try {
        local.setItem(name, raw);
        if (memoryHas(name)) {
          delete memory[name];
        }
        return true;
      } catch (e) {
        /* Cuota llena o almacenamiento bloqueado: usamos memoria. */
      }
    }
    memory[name] = raw;
    return true;
  }

  function get(key, fallback) {
    var value = read(key);
    if (value !== null) {
      return value;
    }
    return arguments.length > 1 ? fallback : null;
  }

  function set(key, value) {
    return write(key, value);
  }

  function remove(key) {
    var name = keyOf(key);
    if (local) {
      try {
        local.removeItem(name);
      } catch (e) {
        /* No hay nada más que hacer: igual limpiamos el respaldo. */
      }
    }
    if (memoryHas(name)) {
      delete memory[name];
    }
    return true;
  }

  function clear() {
    if (local) {
      try {
        local.clear();
      } catch (e) {
        /* Seguimos limpiando el respaldo en memoria. */
      }
    }
    memory = Object.create(null);
    return true;
  }

  function has(key) {
    return read(key) !== null;
  }

  function getJSON(key, fallback) {
    var raw = read(key);
    if (raw === null) {
      return arguments.length > 1 ? fallback : null;
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      return arguments.length > 1 ? fallback : null;
    }
  }

  function setJSON(key, value) {
    if (typeof value === 'undefined') {
      remove(key);
      return true;
    }
    var raw;
    try {
      raw = JSON.stringify(value);
    } catch (e) {
      return false;
    }
    if (typeof raw === 'undefined') {
      remove(key);
      return true;
    }
    return write(key, raw);
  }

  var api = {
    get: get,
    set: set,
    remove: remove,
    clear: clear,
    has: has,
    getJSON: getJSON,
    setJSON: setJSON
  };

  /* Alias con nombres familiares de la API de Storage. */
  api.getItem = get;
  api.setItem = set;
  api.removeItem = remove;

  Stockly.core.storage = api;
})(window);
