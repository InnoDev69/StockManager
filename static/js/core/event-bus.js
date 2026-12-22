/* Bus de eventos ligero para Stockly.
 * API canónica: Stockly.core.events (alias: Stockly.core.eventBus). */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.core = Stockly.core || {};

  if (Stockly.core.events) {
    Stockly.core.eventBus = Stockly.core.eventBus || Stockly.core.events;
    return;
  }

  var listeners = Object.create(null);

  function normalize(name) {
    return typeof name === 'string' ? name.trim() : '';
  }

  function removeListener(event, handler) {
    var list = listeners[event];
    if (!list) {
      return;
    }
    if (typeof handler !== 'function') {
      delete listeners[event];
      return;
    }
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] === handler) {
        list.splice(i, 1);
      }
    }
    if (!list.length) {
      delete listeners[event];
    }
  }

  function on(name, handler) {
    var event = normalize(name);
    if (!event || typeof handler !== 'function') {
      return function () {};
    }
    var list = listeners[event] || (listeners[event] = []);
    list.push(handler);

    var active = true;
    return function off() {
      if (!active) {
        return;
      }
      active = false;
      removeListener(event, handler);
    };
  }

  function off(name, handler) {
    var event = normalize(name);
    if (event) {
      removeListener(event, handler);
    }
    return api;
  }

  function emit(name, payload) {
    var event = normalize(name);
    if (!event) {
      return 0;
    }
    var list = listeners[event];
    if (!list || !list.length) {
      return 0;
    }

    var snapshot = list.slice();
    var called = 0;
    for (var i = 0; i < snapshot.length; i++) {
      var handler = snapshot[i];
      if (typeof handler !== 'function') {
        continue;
      }
      called++;
      try {
        handler(payload, event);
      } catch (err) {
        if (global.console && typeof global.console.error === 'function') {
          global.console.error('[Stockly.events] Error en listener de "' + event + '":', err);
        }
      }
    }
    return called;
  }

  var api = {
    on: on,
    off: off,
    emit: emit
  };

  Stockly.core.events = api;
  Stockly.core.eventBus = api;
})(window);
