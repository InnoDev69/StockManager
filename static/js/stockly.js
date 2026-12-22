/* Punto de entrada global de Stockly.
 * Script clásico: no usa módulos ES ni depende de librerías externas.
 * Los archivos de core/ pueden cargarse antes o después de este archivo. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};

  /* Evita duplicar el boot si el script se incluye más de una vez. */
  if (Stockly.__booted) {
    return;
  }
  Stockly.__booted = true;

  Stockly.core = Stockly.core || {};
  Stockly.ui = Stockly.ui || {};
  Stockly.pages = Stockly.pages || {};
  Stockly._initialized = Stockly._initialized === true;

  function announceReady() {
    if (Stockly.core.events && typeof Stockly.core.events.emit === 'function') {
      try {
        Stockly.core.events.emit('stockly:ready', Stockly);
      } catch (e) {
        /* El bus ya protege a sus listeners; esto es una defensa extra. */
      }
    }

    if (global.document && typeof global.CustomEvent === 'function') {
      try {
        global.document.dispatchEvent(new global.CustomEvent('stockly:ready', {
          detail: Stockly
        }));
      } catch (e) {
        /* Navegadores muy antiguos sin CustomEvent: el bus sigue disponible. */
      }
    }
  }

  Stockly.init = function init() {
    if (Stockly._initialized) {
      return Stockly;
    }
    Stockly._initialized = true;
    announceReady();
    return Stockly;
  };

  function boot() {
    Stockly.init();
  }

  if (!global.document) {
    boot();
    return;
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})(window);
