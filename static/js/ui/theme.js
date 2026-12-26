/* Controlador de tema, densidad y tokens runtime (--ui-*) de Stockly.
 * Script clásico: se adjunta a Stockly.ui.theme sin usar módulos ES.
 * El tema por defecto es `system`: no escribe `data-theme` y deja que CSS
 * siga `prefers-color-scheme`. No crea ni muestra ningún botón/toggle. */
(function (global) {
  'use strict';

  var Stockly = global.Stockly = global.Stockly || {};
  Stockly.ui = Stockly.ui || {};

  if (Stockly.ui.theme && Stockly.ui.theme.__stocklyUiTheme) {
    return;
  }

  var THEMES = ['system', 'light', 'dark'];
  var DENSITIES = ['compact', 'comfortable', 'spacious'];
  var DEFAULT_THEME = 'system';
  var DEFAULT_DENSITY = 'comfortable';
  var STORAGE_KEYS = {
    theme: 'stockly_theme',
    density: 'stockly_density'
  };
  var THEME_ATTR = 'data-theme';
  var DENSITY_ATTR = 'data-ui-density';

  var state = {
    theme: DEFAULT_THEME,
    density: DEFAULT_DENSITY,
    tokens: Object.create(null),
    media: null,
    mediaListenerAttached: false,
    storageListenerAttached: false,
    initialized: false
  };

  function documentRef() {
    return global.document || null;
  }

  function rootEl() {
    var doc = documentRef();
    return doc ? (doc.documentElement || null) : null;
  }

  function normalizeTheme(value) {
    if (typeof value !== 'string') {
      return null;
    }
    var normalized = value.trim().toLowerCase();
    return THEMES.indexOf(normalized) >= 0 ? normalized : null;
  }

  function normalizeDensity(value) {
    if (typeof value !== 'string') {
      return null;
    }
    var normalized = value.trim().toLowerCase();
    return DENSITIES.indexOf(normalized) >= 0 ? normalized : null;
  }

  function normalizeTokenName(name) {
    if (typeof name !== 'string') {
      return '';
    }
    var token = name.trim();
    return token.indexOf('--ui-') === 0 ? token : '';
  }

  function readStorage(key) {
    try {
      return global.localStorage ? global.localStorage.getItem(key) : null;
    } catch (error) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, value);
      }
    } catch (error) {
      /* localStorage bloqueado o lleno: el estado sigue en memoria. */
    }
  }

  function emit(name, detail) {
    var doc = documentRef();
    if (!doc || typeof global.CustomEvent !== 'function') {
      return;
    }
    try {
      doc.dispatchEvent(new global.CustomEvent(name, { detail: detail }));
    } catch (error) {
      /* Navegadores antiguos sin CustomEvent: no es crítico. */
    }
  }

  function systemPrefersDark() {
    if (typeof global.matchMedia !== 'function') {
      return false;
    }
    try {
      return !!global.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (error) {
      return false;
    }
  }

  function resolveTheme() {
    if (state.theme === 'light' || state.theme === 'dark') {
      return state.theme;
    }
    return systemPrefersDark() ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    var normalized = normalizeTheme(theme);
    if (!normalized) {
      return null;
    }
    state.theme = normalized;

    var root = rootEl();
    if (root) {
      if (normalized === 'system') {
        root.removeAttribute(THEME_ATTR);
      } else {
        root.setAttribute(THEME_ATTR, normalized);
      }
    }

    if (persist) {
      writeStorage(STORAGE_KEYS.theme, normalized);
    }

    emit('stockly:themechange', {
      theme: normalized,
      resolved: resolveTheme()
    });
    return normalized;
  }

  function applyDensity(density, persist) {
    var normalized = normalizeDensity(density);
    if (!normalized) {
      return null;
    }
    state.density = normalized;

    var root = rootEl();
    if (root) {
      root.setAttribute(DENSITY_ATTR, normalized);
    }

    if (persist) {
      writeStorage(STORAGE_KEYS.density, normalized);
    }

    emit('stockly:densitychange', {
      density: normalized
    });
    return normalized;
  }

  function setTheme(theme) {
    var normalized = normalizeTheme(theme);
    if (!normalized) {
      return null;
    }
    return applyTheme(normalized, true);
  }

  function setDensity(density) {
    var normalized = normalizeDensity(density);
    if (!normalized) {
      return null;
    }
    return applyDensity(normalized, true);
  }

  function getTheme() {
    return state.theme;
  }

  function getDensity() {
    return state.density;
  }

  function getResolvedTheme() {
    return resolveTheme();
  }

  function setTokens(tokens) {
    var root = rootEl();
    if (!root || !root.style || !tokens || typeof tokens !== 'object') {
      return null;
    }

    var applied = {};
    var changed = false;
    var keys = Object.keys(tokens);

    for (var i = 0; i < keys.length; i += 1) {
      var key = normalizeTokenName(keys[i]);
      if (!key) {
        continue;
      }
      var raw = tokens[keys[i]];
      if (raw === undefined || raw === null || raw === false) {
        root.style.removeProperty(key);
        if (key in state.tokens) {
          delete state.tokens[key];
        }
        applied[key] = '';
        changed = true;
        continue;
      }
      var value = String(raw).trim();
      if (!value) {
        root.style.removeProperty(key);
        if (key in state.tokens) {
          delete state.tokens[key];
        }
        applied[key] = '';
        changed = true;
        continue;
      }
      root.style.setProperty(key, value);
      state.tokens[key] = value;
      applied[key] = value;
      changed = true;
    }

    if (changed) {
      emit('stockly:tokenschange', {
        tokens: getTokens()
      });
    }
    return applied;
  }

  function getTokens() {
    var copy = {};
    Object.keys(state.tokens).forEach(function (key) {
      copy[key] = state.tokens[key];
    });
    return copy;
  }

  function getToken(name) {
    var key = normalizeTokenName(name);
    var root = rootEl();
    if (!key || !root || !root.style) {
      return '';
    }
    var value = root.style.getPropertyValue(key);
    if (value) {
      return value.trim();
    }
    return state.tokens[key] || '';
  }

  function clearTokens() {
    var root = rootEl();
    var keys = Object.keys(state.tokens);
    if (keys.length === 0) {
      return 0;
    }
    for (var i = 0; i < keys.length; i += 1) {
      if (root && root.style) {
        root.style.removeProperty(keys[i]);
      }
      delete state.tokens[keys[i]];
    }
    emit('stockly:tokenschange', { tokens: {} });
    return keys.length;
  }

  function attachSystemListener() {
    if (state.mediaListenerAttached || typeof global.matchMedia !== 'function') {
      return;
    }
    try {
      var media = global.matchMedia('(prefers-color-scheme: dark)');
      if (!media) {
        return;
      }
      state.media = media;
      state.mediaListenerAttached = true;
      var onChange = function () {
        if (state.theme === 'system') {
          emit('stockly:themechange', {
            theme: 'system',
            resolved: resolveTheme()
          });
        }
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onChange);
      } else if (typeof media.addListener === 'function') {
        media.addListener(onChange);
      }
    } catch (error) {
      /* Sin media query: el fallback CSS sigue funcionando. */
    }
  }

  function attachStorageListener() {
    if (state.storageListenerAttached || typeof global.addEventListener !== 'function') {
      return;
    }
    state.storageListenerAttached = true;
    global.addEventListener('storage', function (event) {
      if (!event || !event.key) {
        return;
      }
      if (event.key === STORAGE_KEYS.theme) {
        var incomingTheme = normalizeTheme(event.newValue);
        applyTheme(incomingTheme || DEFAULT_THEME, false);
      } else if (event.key === STORAGE_KEYS.density) {
        var incomingDensity = normalizeDensity(event.newValue);
        applyDensity(incomingDensity || DEFAULT_DENSITY, false);
      }
    });
  }

  function init() {
    if (state.initialized) {
      return api;
    }
    state.initialized = true;

    var root = rootEl();
    var storedTheme = normalizeTheme(readStorage(STORAGE_KEYS.theme));
    var currentAttrTheme = root ? normalizeTheme(root.getAttribute(THEME_ATTR)) : null;
    applyTheme(storedTheme || currentAttrTheme || DEFAULT_THEME, false);

    var storedDensity = normalizeDensity(readStorage(STORAGE_KEYS.density));
    var currentAttrDensity = root ? normalizeDensity(root.getAttribute(DENSITY_ATTR)) : null;
    applyDensity(storedDensity || currentAttrDensity || DEFAULT_DENSITY, false);

    attachSystemListener();
    attachStorageListener();
    return api;
  }

  var api = {
    init: init,
    setTheme: setTheme,
    setDensity: setDensity,
    setTokens: setTokens,
    getTheme: getTheme,
    getDensity: getDensity,
    getResolvedTheme: getResolvedTheme,
    getTokens: getTokens,
    getToken: getToken,
    clearTokens: clearTokens,
    THEMES: THEMES.slice(),
    DENSITIES: DENSITIES.slice(),
    STORAGE_KEYS: {
      theme: STORAGE_KEYS.theme,
      density: STORAGE_KEYS.density
    }
  };

  api.__stocklyUiTheme = true;
  Stockly.ui.theme = api;

  /* Auto-boot seguro: en <head> ya existe documentElement; si no, esperar DOM. */
  var doc = documentRef();
  if (doc) {
    if (doc.documentElement) {
      init();
    } else if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      init();
    }
  }
})(window);
