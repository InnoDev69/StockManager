# Stockly UI System

Single reference for Stockly's frontend architecture: CSS layers and tokens, the `Stockly` JavaScript runtime, UI components, Jinja macros, the shell/sidebar contract, and the remaining legacy compatibility layer.

This complements `docs/design_rules.md` and `docs/constitucion/07_frontend_y_ui.md` (which define the rules); this document describes how the implemented system actually works and where each piece lives.

---

## 1. Source map and load order

### Base layout (`templates/base.html`)

`base.html` loads, in order:

1. CSS in `<head>`:
   - `static/css/stockly.css` — layered design system entry point
   - `static/css/style.css` — legacy/unlayered stylesheet (still loaded for compatibility)
   - `static/css/modules/feature-highlights.css` — unlayered "NUEVO" highlight visuals
2. `static/js/core/feature-highlights.js` in `<head>`, plus inline session globals (`ROLES`, `CURRENT_USER`, `CURRENT_ROLE`)
3. Core scripts at the end of `<body>`, before the page scripts (classic scripts run in this order):
   - `js/stockly.js` (global namespace + ready boot)
   - `js/core/dom.js`, `event-bus.js`, `storage.js`, `http.js`, `format.js`, `validator.js`
   - `js/ui/toast.js`, `modal.js`, `confirm.js`, `theme.js`, `drawer.js`
   - `js/utils.js` (historical helpers, intentionally kept)
   - `js/legacy-shims.js` (delegates active legacy globals to `Stockly`)
   - `js/debug-panel.js`
4. Shell markup: `#sidebar` (`.sb`), `#sb-backdrop`, `header.app-header.shell-topbar`, `main` (`block main_class`), chat widget, modal roots. Blocks: `topbar_title` (default `Stockly`), `topbar_actions`, `main_class`, `content`, `scripts`.
5. After the shell: `js/ui/notif-panel.js`, `js/app.js`, page `{% block scripts %}`, `js/core/file-downloader.js`, `js/core/csv-exporter.js`. Page scripts that touch `Stockly` must live in `{% block scripts %}`, not inside `content`.

Page-specific CSS lives in `static/css/pages/*.css` and is linked by each template. CSS module files under `static/css/modules/` now only contain `feature-highlights.css`; the unused `changelog.css` and `notif.css` were removed.

### Standalone pages

- **Auth** (`templates/auth/login.html`, `reset_password.html`) do not load `base.html` or `stockly.css`. They link `static/css/pages/auth.css` and set `body` classes:
  - `.auth-page.auth-page--login`
  - `.auth-page.auth-page--reset`
  Shared dark palette/scene/card/field/button styles are in `auth.css`; page-only differences are scoped under the matching body class.
- **Error pages** (`errors/403.html`, `404.html`, `500.html`, `under_development.html`) are standalone and link `pages/errors.css` / `pages/under-development.css` with body classes such as `.error-page.error-page--404`.
- The remaining inline `<style>` blocks in `auth/users.html`, `home/dashboard.html`, `home/metrics.html`, and `system/credit.html` contain used classes and are intentionally kept.

---

## 2. CSS architecture

### Layer order

`static/css/stockly.css` declares a single global layer order:

```css
@layer primitives, semantic, component-tokens, base, components, pages, utilities;
```

It then imports, in that order:

| Layer | Files |
| --- | --- |
| `primitives` | `tokens/primitives.css` |
| `semantic` | `tokens/semantic.css` |
| `component-tokens` | `tokens/components.css` |
| `base` | `base/reset.css`, `base/typography.css`, `base/layout.css`, `base/utilities.css` |
| `components` | `components/button.css`, `form.css`, `card.css`, `badge.css`, `table.css`, `modal.css`, `toast.css`, `drawer.css` |
| `pages` | `pages/*.css` that opt into `@layer pages` |
| `utilities` | reserved |

Important cascade notes:

- **Unlayered CSS wins over layered CSS** for normal declarations. `style.css` is unlayered and its `@import`s of `base/_variables.css`, `base/_typography.css`, `components/_components.css`, `base/_utilities.css`, `base/_layout.css`, and `base/_responsive.css` are therefore legacy compatibility overrides. `feature-highlights.css` is also unlayered.
- `components/drawer.css` holds only the layered `.ui-drawer*` component. The app shell (sidebar, topbar, user menu) lives in `components/shell.css`, imported unlayered by `stockly.css`, so it keeps its cascade position above the legacy `style.css`.
- The dashboard (`pages/dashboard.css`) is unlayered and scoped under `.dash-page`, for the same reason: `style.css` styles bare `section`, `.card` and `main.container`.
- Page styles in `pages/products.css`, `sales.css`, `inventory.css`, etc. are written as `@layer pages` and use `!important` only where they must beat unlayered legacy rules.
- `pages/auth.css` is a standalone unlayered file used only by the auth pages (it does not rely on `stockly.css`).

### Tokens

#### Primitives (`tokens/primitives.css`, `@layer primitives`)

Raw scales and palette values on `:root`:

- Typography: `--font-sans`, `--font-mono`
- Spacing: `--spacing-xs` 4px through `--spacing-4xl` 40px
- Radius: `--radius-sm` 8px, `--radius-md` 12px, `--radius-lg` 16px
- Shadows: `--shadow-sm`, `--shadow-md`, `--shadow-lg`
- Base z-index scale: `--z-header` 50, `--z-drawer` 60, `--z-toast` 70, `--z-modal` 80
- Raw palette `--palette-*-base`, `--palette-*-light`, `--palette-*-dark`

#### Semantic (`tokens/semantic.css`, `@layer semantic`)

Meaningful theme-aware variables consumed by components and pages:

- Surfaces: `--bg`, `--panel`, `--panel-2`, `--card`
- Content: `--text`, `--text-muted`
- Borders: `--border`, `--border-strong`
- Brand/status: `--brand`, `--brand-2`, `--success`, `--warning`, `--danger`, `--info`
- Derived: `--brand-soft`, `--success-soft`, `--warning-soft`, `--danger-soft`, `--focus-ring`
- Metrics: `--control-height` (42px), `--content-max` (1280px), `--section-gap`
- Effective stacking tokens:
  - `--z-sidebar-backdrop` 54, `--z-sidebar` 55, `--z-sidebar-dropdown` 100
  - `--z-page-modal` 9999, `--z-toast-notification` 9999, `--z-notification-modal` 10000
  - `--z-legacy-toast-modal` 1001

Theme resolution:

- No `data-theme` attribute = system preference (`@media (prefers-color-scheme: light|dark)` on `:root:not([data-theme])`).
- `[data-theme="light"]` and `[data-theme="dark"]` explicitly override on the root element.
- `Stockly.ui.theme` defaults to `system` and therefore removes `data-theme`.

#### Component tokens (`tokens/components.css`, `@layer component-tokens`)

Namespaced `--ui-*` tokens default every UI primitive and component:

- Shared: `--ui-font-family`, `--ui-transition-fast/base`, `--ui-focus-ring`, `--ui-radius-sm/md/lg`, `--ui-z-*`, intent palette (`--ui-intent-primary|ghost|success|warning|danger`)
- Density scale (see below): `--ui-density-control-height`, `--ui-density-gap`, `--ui-density-*-padding`, `--ui-density-table-cell-*`, etc.
- Reusable size scale: `--ui-size-{sm|md|lg}-*`
- Component groups: `--ui-button-*`, `--ui-input-*`/`--ui-field-*`/`--ui-label-*`/`--ui-help-*`/`--ui-error-*`, `--ui-card-*`, `--ui-badge-*`, `--ui-table-*`, `--ui-modal-*`, `--ui-toast-*`, `--ui-drawer-*`

Token precedence inside components is designed as:

1. **Runtime/custom hook** set inline or from a macro `style_vars` (highest)
2. **Size modifier** class (`--sm`, `--md`, `--lg`)
3. **Density token** from `[data-ui-density]`
4. **Component-token default** in `tokens/components.css`

Only `--ui-*` keys are accepted by `style_vars` and `Stockly.ui.theme.setTokens()`.

#### Density

`ui/theme.js` sets `data-ui-density` on `<html>`. Supported values:

- `compact`
- `comfortable` (default)
- `spacious`

`tokens/components.css` overrides the `--ui-density-*` group for each attribute value. Use `[data-ui-density]` selectors only for density-specific adjustments; prefer consuming the existing density tokens.

---

## 3. JavaScript runtime

All runtime files are classic scripts sharing `window.Stockly`. They are idempotent and safe to load more than once.

```text
window.Stockly = {
  core: { dom, events, eventBus, storage, http, format, validator, ... },
  ui:   { toast, modal, confirm, prompt, theme, drawer },
  pages: {},
  init(), _initialized
}
```

### Boot and events

`static/js/stockly.js` creates the namespace and auto-initializes:

- `Stockly.init()` is idempotent; it emits `stockly:ready` on `Stockly.core.events` with `Stockly` as payload and dispatches `document` `CustomEvent('stockly:ready', { detail: Stockly })`.
- It runs immediately if the document is already parsed, otherwise on `DOMContentLoaded` (`{ once: true }`).

```js
Stockly.core.events.on('stockly:ready', () => { /* ... */ });
document.addEventListener('stockly:ready', (event) => { /* event.detail === Stockly */ });
```

### Core APIs

#### `Stockly.core.dom` — null-safe DOM helpers

| Method | Behavior |
| --- | --- |
| `qs(selector, root?)` | First match or `null`; invalid selector returns `null` |
| `qsa(selector, root?)` | Array of matches or `[]` |
| `on(target, type, handler, options?)` | Adds listener (accepts element or selector); returns an `off()` function |
| `delegate(root, type, selector, handler, options?)` | Delegated listener; also accepts swapped argument order `(root, selector, type, handler)`; handler is called with `this = matched element` and `(event, matchedElement)`; returns `off()` |

No helper throws on missing nodes or invalid selectors.

#### `Stockly.core.events` (alias `Stockly.core.eventBus`)

- `on(name, handler)` → returns unsubscribe function
- `off(name, handler?)` (without handler removes all listeners for that event), returns the API
- `emit(name, payload)` → number of listeners called; listener exceptions are caught and logged, other listeners still run

#### `Stockly.core.storage`

Safe `localStorage` wrapper with in-memory fallback (also when localStorage is blocked/quota-full):

- `get(key, fallback?)`, `set(key, value)`, `remove(key)`, `clear()`, `has(key)`
- `getJSON(key, fallback?)`, `setJSON(key, value)` (`undefined` removes)
- Aliases: `getItem`, `setItem`, `removeItem`

#### `Stockly.core.http`

Central fetch wrapper. Defaults: `credentials: 'same-origin'`, `Accept: application/json, text/plain, */*`.

- `request(url, options)` (alias `fetch`): builds request, parses response, throws `HttpError` on non-2xx/network issues
  - Plain objects/arrays in `body` (or `options.json`) are JSON-stringified and `Content-Type: application/json` added if absent
  - `FormData` is left untouched (browser sets boundary)
  - `204`/`205`/`HEAD` resolve `null`
  - Parses JSON when `responseType: 'json'`, JSON content type, or body starts with `{`/`[`; `responseType: 'text'` forces text
  - Error message extraction understands `{ error, message }`, machine error codes paired with readable `message`, plain text; otherwise status-based Spanish fallback
- `raw(url, options)` (aliases `requestRaw`, or `request` with `raw: true` / `responseType: 'raw'`): returns native `Response` for SSE/downloads/streams
- Convenience: `get(url, options?)`, `post(url, body?, options?)`, `put`, `patch`, `del`, `delete`
- `HttpError` (also `Stockly.core.HttpError`): `message`, `status`, `statusText`, `url`, `data`, `errorCode`, `response`, `cause`, `isHttpError`
- `http.defaults` exposes mutable defaults

#### `Stockly.core.format`

Pure formatting helpers, delegated by active global shims where applicable:

- HTML escaping: `escapeHtml`, `escHtml`
- Dates/times: `formatDate`/`formatDateTime`, `formatRelative`/`formatRelativeTime`, `getTimeAgo`/`formatTimeAgo`
- Quantities: `formatQuantity`/`formatQuantityByUnit`/`formatStockQty`
- Prices/currency: `formatPrice`, `formatCurrency`, `formatCurrencyShort`/`formatCurrencyCompact`, `formatCurrencyAuto`, `formatCompactNumber`, `trimTrailingZero`, `formatNumber`

`formatCurrency(value, currency = 'ARS')` also accepts `true` or `{ short: true }` (short mode) and `{ auto: true }` (metrics mode).

#### `Stockly.core.validator`

Validators return `{ value }` when valid or `{ error }` when invalid, plus non-enumerable `valid` and `ok` booleans. Methods include:

- Quantities: `validateQuantity`/`checkSaleQuantity`/`validateSaleQuantity`, `isValidQuantity`, `validateStockQuantity`, `validateSaleUnit`
- Email: `validateEmail`, `validateEmailFormat`, `isValidEmail`, `emailError`/`validateEmailError`/`validateEmailField`
- Password: `validatePassword`/`checkPassword`, `isValidPassword`, `validatePasswordMatch`, `passwordError`
- Phone: `validatePhone`/`validatePhoneNumber`, `validatePhoneOrEmpty`, `isValidPhone`, `phoneError`
- Dates: `validateDateRange`/`validateDates`, `isValidDateRange`, `dateRangeError`, `validateDate`, `parseDateTimestamp`

---

## 4. UI APIs (`Stockly.ui`)

### `Stockly.ui.theme`

Runtime controller for theme, density, and root `--ui-*` tokens. It auto-initializes on load; it does not render a toggle button.

| Method | Description |
| --- | --- |
| `init()` | Applies stored/attribute/default theme + density, attaches system + cross-tab listeners; idempotent |
| `setTheme('system' \| 'light' \| 'dark')` | Updates state/root attribute (`system` removes `data-theme`) and persists (`stockly_theme`) |
| `setDensity('compact' \| 'comfortable' \| 'spacious')` | Sets `data-ui-density` on `<html>` and persists (`stockly_density`) |
| `getTheme()`, `getDensity()` | Current stored selections |
| `getResolvedTheme()` | `'light'` or `'dark'`, resolving `system` through `matchMedia` |
| `setTokens({ '--ui-...': value })` | Sets root inline custom properties; `null`/`false`/empty removes; emits `stockly:tokenschange`; returns applied map |
| `getTokens()`, `getToken('--ui-...')` | Read current runtime tokens |
| `clearTokens()` | Removes all runtime tokens, returns count |
| `THEMES`, `DENSITIES`, `STORAGE_KEYS` | Constants/maps (`stockly_theme`, `stockly_density`) |

Behavior details:

- Default theme `system`; default density `comfortable`.
- Init precedence for each: stored value → existing root attribute → default.
- Non-`--ui-` token names are ignored.
- Document events: `stockly:themechange` (`{ theme, resolved }`), `stockly:densitychange` (`{ density }`), `stockly:tokenschange` (`{ tokens }`).
- Listens to `prefers-color-scheme` changes while theme is `system` and emits `stockly:themechange`.
- Listens to `storage` events from other tabs and reapplies `stockly_theme` / `stockly_density` without writing back.

### `Stockly.ui.toast`

`Stockly.ui.toast(message, options?)` creates and returns a toast element (auto-created in `#ui-toast-root`, class `.ui-toast-container`).

Options: `variant`/`type` (`primary`/`info`, `success`, `warning`, `danger`/`error`, `ghost`; default `primary`), `size` (`sm`/`md`/`lg`), `position` (`bottom-right` default, `bottom-left`, `top-right`, `top-left`, `top-center`, `bottom-center`), `duration` (ms, default 4000; `0` = sticky), `maxVisible` (default 5), `title`, `icon` (text/SVG string/node), `content` (node; overrides message body), `actions`/`action` (string, function, or `{ label, variant, id, disabled, styleVars, onClick, dismissOnClick, close }`), `dismissible` (default true), `closeLabel`, `onClick`, `onDismiss`, `styleVars`, `id`, `dedupe`/`dedupeKey`.

- Deduplicates identical `(variant, size, title, message)` toasts unless `dedupe: false`.
- Evicts oldest active toast when over `maxVisible`.
- Variant `danger` uses `role="alert"` + `aria-live="assertive"`; others `role="status"` + `aria-live="polite"`.
- Returned element exposes `close()`, `dismiss()`.
- Helpers: `toast.show = toast`, `toast.success`, `toast.error`, `toast.warning`, `toast.info`, `toast.dismiss(target, immediate?)` (aliases `dismissToast`, `remove`; accepts element, record, or id), `toast.clear(immediate?)`, `toast.configure({ duration, maxVisible, position })`, `toast.root()`, `toast.POSITIONS`.

### `Stockly.ui.modal`

`Stockly.ui.modal(options)` (aliases `.open`, `.create`) creates an accessible, stackable modal and returns a controller.

Options:

- Content: `title`, `message`, `content` (node, string, or array; strings containing `<` are parsed as HTML, so pass user data as text nodes or use `message`), `actions`/`action` (array or single string/function/object), `footer` (array/actions, node, or `{ content, actions }`; `footer: false` suppresses footer)
- Action object: `label`/`text`/`title`, `variant`/`style`, `size`, `id`, `disabled`, `ariaLabel`, `autofocus`, `styleVars`, `className`, `type`, `onClick(event, controller)`, `value`, `close`/`dismiss`/`dismissOnClick` (return `false` to keep open; async promise supported)
- Layout/style: `id`, `size` (`sm`/`md`/`lg`), `width` (number or CSS string, sets `--ui-modal-width`), `className`, `variant`/`type` (`primary`/`info`/`ghost`/`success`/`warning`/`danger`), `notification` (boolean) or `layer: 'notification'`, `zIndex`, `styleVars`, `ariaLabel`/`label`
- Behavior: `showClose` (default true), `closeLabel`, `closeOnBackdrop`/`closeOnOverlay` (default true), `closeOnEscape` (default true), `initialFocus` (node/selector/function), `onOpen(controller)`, `onClose(result, reason, controller)`

Behavior:

- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` (title) or `aria-label`, `aria-describedby` (body id), overlay `aria-hidden="true"`.
- Stacked modals; focus trap (Tab/Shift+Tab + `focusin` recovery), focus restored on close, body scroll locked while any modal is open.
- Default z-index uses `--ui-z-page-modal` (9999); notification modals/layers default to `10000` (`ui-modal--notification`).
- Escape closes top modal when allowed; backdrop click closes when allowed.
- Close reasons passed to `onClose`: e.g. `'close-button'`, `'backdrop'`, `'escape'`, `'action'`, `'api'`, `'replace'`, `'destroy'`, `'closeAll'`.
- Controller: `id`, `element`, `dialog`, `body`, `footer`, `options`, `open`, `focus()`, `setContent(value)`, `setTitle(value)`, `close(result?)`, `destroy()`.
- Statics: `modal.open`, `modal.create`, `modal.closeTop(result?)`, `modal.close(target?, result?, reason?)`, `modal.closeAll(result?, reason?)`, `modal.getTop()`, `modal.stack()`, `modal.isOpen()`, `modal.configure({ closeOnBackdrop, closeOnEscape, closeOnOverlay })`.

### `Stockly.ui.confirm` and `Stockly.ui.prompt`

`Stockly.ui.confirm(message, options?)` returns `Promise<boolean>` and is also exposed as `confirm.confirm`. Options may also be passed as the first object argument (`{ message, ... }`).

- Message/options: `message`, `title` (default `Confirmar`), `content`, `confirmText`/`acceptText` (default `Aceptar`), `cancelText` (default `Cancelar`), `variant`/`type`, `danger: true` → danger button, `onConfirm`, `onCancel`, `onClose(result, reason, controller)`
- Accepted modal options: `id`, `size`, `width`, `closeOnBackdrop`, `closeOnEscape`, `zIndex`, `notification`, `layer`, `styleVars`, `ariaLabel`/`label`, `initialFocus`, `closeLabel`/`closeText`
- Resolves `true` on confirm; `false` on cancel, close button, backdrop, Escape, or unavailable modal.
- `confirm.defaults` = `{ accept: 'Aceptar', cancel: 'Cancelar', close: 'Cerrar' }`.

`Stockly.ui.prompt(message, options?)` returns `Promise<string | null>`.

- Options: `title` (default `Ingresar valor`), `label`/`inputLabel`, `value`, `type`/`inputType`, `placeholder`, `name`, `required`, `minLength`/`maxLength`, `min`/`max`/`step`, `pattern`, `validate(text)` (return error string or `false`), custom messages (`requiredMessage`, `minLengthMessage`, `maxLengthMessage`, `errorMessage`, `patternMessage`), `confirmText`/`acceptText`, `cancelText`, `variant`/`type`/`danger`, `id`/`inputId`, `ariaLabel`, `autocomplete`, `inputMode`, `onClose`, `onOpen`, plus modal options copied by confirm.
- Shows an inline error (`role="alert"`, `aria-describedby`, `aria-invalid`) and keeps the modal open when validation fails.
- Resolves the raw input string on accept, `null` on cancel/close.

### `Stockly.ui.drawer`

Controls the application shell sidebar and the sidebar footer user menu.

- Selectors: `#sidebar`, `#sb-backdrop`, `#sb-toggle`, `#user-menu-trigger`, `#user-menu`
- Constants: `BREAKPOINT` 1101 (desktop `>= 1101px`), `NARROW_MAX` 870 (one-column layout)
- Methods: `init()`, `open(persist?)`, `close(persist?)`, `toggle()`, `isOpen()`, `isDesktop()`, `isNarrow()`, `refresh()`/`refreshActive()`, `matchPath(pathname, pattern)`, `matches(pathname, patterns)`, `destroy()`
- State: body class `sb-open`; `#sidebar[aria-hidden]`, `#sb-toggle[aria-expanded]`, toggle `aria-label` (`Abrir menú`/`Cerrar menú`), `aria-controls="sidebar"`.
- Desktop (`>= 1101px`): sidebar is always visible and fixed; the toggle is hidden; the open state is not persisted.
- Tablet/mobile (`<= 1100px`): overlay sidebar, root scroll lock while open (class `sb-scroll-locked` on `<html>`, no inline styles); auto-closes on resize across the breakpoint, `popstate`/`hashchange` navigation, and clicking a sidebar anchor; Escape closes and returns focus to the toggle if focus was inside; backdrop closes.
- Active navigation: links with `data-match` are marked active from path segments (`/` exact, other paths prefix-by-segment; comma-separated tokens supported).
- User menu: trigger toggles `aria-expanded` and menu `aria-hidden`, stops document click propagation; outside click, menu link click, and Escape close it. Listeners are registered through the controller's cleanup list and removed by `destroy()`.

---

## 5. Jinja UI macros

Macro implementations live in `templates/macros/ui/*.html`:

- `icons.html`, `button.html`, `form.html`, `feedback.html`, `layout.html`, `modal.html`, `table.html`, `_helpers.html`

`templates/core/components.html` re-exports the same API for existing `{% import ... as comp %}` call sites without signature changes. Use `comp.*` or import the module directly:

```jinja2
{% import "core/components.html" as comp %}
{{ comp.btn('Guardar', type='submit') }}
{{ comp.page_header('Productos', 'Gestión de inventario') }}
```

Exported macros:

| Macro | Key arguments |
| --- | --- |
| `icon(name, size='24', variant='primary', class_name='', style_vars={})` | names: `cart`, `plus`, `file`, `settings`, `download`, `search`, `chart`, `close`; `size` accepts px or `sm`/`md`/`lg` |
| `btn(label, href='', type='button', variant='primary', disabled=false, icon='', icon_size='16', size='md', class_name='', style_vars={})` | renders `<a class="btn btn-... ui-button ...">` or `<button>` |
| `form_field(label, name, type='text', value='', required=false, placeholder='', maxlength='', min='', max='', options=[], size='md', variant='primary', class_name='', style_vars={})` | |
| `form_group(label, name, type='text', value='', help_text='', error='', required=false, placeholder='', size='md', variant='primary', class_name='', style_vars={})` | |
| `form_actions(cancel_text='Cancelar', submit_text='Guardar', cancel_id='', size='md', variant='primary', class_name='', style_vars={})` | |
| `form_footer(submit='Guardar', secondary='Cancelar', size='md', variant='primary', class_name='', style_vars={})` | |
| `page_header(title, subtitle='', size='md', variant='primary', class_name='', style_vars={})` | |
| `card(content, class='', size='md', variant='primary', class_name='', style_vars={})` | |
| `section_header(title, subtitle='', action_href='', action_label='', size='md', variant='primary', class_name='', style_vars={})` | |
| `toolbar(search_id='', search_placeholder='Buscar...', filters=[], size='md', variant='primary', class_name='', style_vars={})` | |
| `nav_link(href, label, icon_name='', active_match='', badge='', size='md', variant='primary', class_name='', style_vars={})` | |
| `stats_grid(stats, size='md', variant='primary', class_name='', style_vars={})` | |
| `quick_access_item(title, subtitle, href, icon_name='', accent_color='', size='md', variant='primary', class_name='', style_vars={})` | |
| `kpi_card(label, value, note='', status='neutral', id='', size='md', variant='', class_name='', style_vars={})` | |
| `quick_action(title, subtitle, href, icon_name='plus', tone='brand', badge='', size='md', variant='', class_name='', style_vars={})` | |
| `meta_label(label, value, mono=false, size='md', variant='primary', class_name='', style_vars={})` | |
| `modal_header(title, close_id='', size='md', variant='primary', class_name='', style_vars={})` | |
| `alert(message, variant='info', size='md', class_name='', style_vars={})` | |
| `badge(label, variant='default', size='md', class_name='', style_vars={})` | |
| `status_badge(label, status='neutral', size='md', variant='', class_name='', style_vars={})` | |
| `empty_state(title='No hay resultados', message='Prueba a cambiar los filtros o crea un nuevo registro.', action_href='', action_label='', icon_name='file', size='md', variant='primary', class_name='', style_vars={})` | |
| `table_shell(title='', subtitle='', size='md', variant='primary', class_name='', style_vars={})` | call block for body; wraps `ui-table` |
| `table_pagination(current_page, total_pages, base_url, size='md', variant='primary', class_name='', style_vars={})` | |

### Normalization and `style_vars`

- Sizes normalize to `sm` / `md` / `lg`; anything else falls back to `md`.
- Variants normalize to `primary` / `ghost` / `success` / `warning` / `danger`:
  - `info`, `brand`, `secondary` → `primary`
  - `default`, `neutral` → `ghost`
  - `error`, `critical` → `danger`
  - unknown → the macro default (or `primary`)
- `style_vars` is sanitized by `_helpers.style_attr()` before rendering a `style="..."` attribute:
  - Keys must start with `--ui-` and contain only `a-z0-9-_`
  - Values may contain only `a-z A-Z 0-9 # % . , ( ) + - * / _` and spaces
  - Values are rejected if they contain `url(`, `expression(`, `javascript:`, `@import`, `/*`, or `*/`
  - `style_vars` accepts a mapping or a `key: value; ...` string; `style_attr` also takes an `extra` mapping
  - Invalid entries are silently dropped; if no declarations survive, no `style` attribute is emitted.

Example:

```jinja2
{{ comp.btn('Guardar', style_vars={'--ui-button-radius': '12px'}) }}
{{ comp.card(content, style_vars={'--ui-card-accent': 'var(--success)'}) }}
```

---

## 6. Shell, ARIA, and feature highlights

### Base globals and shell hooks

`base.html` defines inline before scripts:

```js
window.ROLES = { ADMIN, VENDOR, ROOT };
window.CURRENT_USER = "{{ session.get('username', '') }}";
window.CURRENT_ROLE = "{{ role or '' }}";
```

`legacy-shims.js` provides defaults only when those are undefined.

Shell contract:

- `#sidebar` (`.sb`), `#sb-backdrop`, `#sb-toggle` — sidebar drawer hooks
- `#user-menu-trigger` (`aria-controls="user-menu"`, `aria-expanded`) + `#user-menu[role="menu"]` (`aria-hidden`) — user dropdown hooks
- Sidebar items use `data-match="/path"` (comma-separated supported) for active highlighting
- Header notification hooks in `base.html`: `#notifications-btn`, `#notifications-container`, `#notifications-panel`, badge/panel rendering, and the notification SSE stream; `window.markAsRead(id)` is defined inline there.

### Feature highlights (`feature-highlights.js` + `.css`)

Declarative attributes scanned on load:

```html
<span data-feature-id="cloud-backup-v1_9_0"
      data-feature-text="Backup automático en la nube"
      data-feature-glow="rainbow">
  <button class="ui-button ui-button--primary ui-button--md">Backup en la nube</button>
</span>
```

- `data-feature-id` (required, unique, stable; recommended format `<slug>-v<version>`)
- `data-feature-text` (optional tooltip, truncated beyond 50 chars)
- `data-feature-glow` (optional): `rainbow` (default), `random`, or any CSS color; emitted as `--fh-glow-color`

Programmatic API: `FeatureHighlights.highlight(elementOrSelector, { featureId, text, glow })`, `FeatureHighlights.clear(elementOrSelector)`, `FeatureHighlights.refresh()`.

Seen state is stored through `GET/POST /api/ui/seen-highlights`; once seen/interacted, the badge is not shown again for that id. The script warns via `console.warn` (not `console.error`) if state loading/saving fails.

### Reduced motion

Both `static/css/base/layout.css` and the legacy `base/_responsive.css` neutralize animations/transitions under `@media (prefers-reduced-motion: reduce)` (`animation-duration: 0.01ms`, single iteration, `transition-duration: 0.01ms`, `scroll-behavior: auto`).

---

## 6.1 Dashboard (`/`)

- Template: `templates/home/dashboard.html` (`block topbar_title` = `Resumen`, `main_class` = `sb-main shell-main shell-main--dashboard`). Styles: `static/css/pages/dashboard.css`. Script: `static/js/pages/dashboard.js`.
- Layout: five KPI buttons over a 65/35 split. Left: inventory with search, a state filter, a server-paginated list (12/24/48/96) and loading/error/empty states. Right: "Reposición prioritaria" from `restock_items` (server-computed forecast).
- KPIs filter the inventory: Productos (`all`), Expiran pronto (`expiring_soon`), Stock bajo (`low_stock`), Agotados (`out_of_stock`). Ventas hoy links to `/sales` only with `SALES_VIEW_ALL`.
- The list only renders what `/api/products` returns: `inventory_state_label` for the badge, `formatQuantity`/`formatPrice`/`formatDate` for values. Text is inserted with `textContent`. The browser never decides stock or expiry state.
- Search uses `Stockly.core.debounce` with 400 ms. Load failures show `#errorMessage` with a retry button; `#emptyMessage` is only for empty results.
- Breakpoints: KPIs 3 columns at `<= 600px`; inventory rows become cards at `<= 600px`; single column at `<= 870px`.

## 7. Legacy compatibility layer

`static/js/utils.js` is intentionally loaded and untouched. It still defines the historical global helpers (`escapeHtml`, `escHtml`, `formatDate`, `formatQuantity`, `formatPrice`, `formatCurrency`, `debounce`, `copyToClipboard`, `validateEmail`, `checkSaleQuantity`, `confirmAction`, `showToastModal`).

`static/js/legacy-shims.js` loads after `utils.js` and `core/*` and overrides only the **active** compatibility globals with live delegates to `Stockly`:

| Legacy global | Delegates to |
| --- | --- |
| `escapeHtml`, `escHtml` | `Stockly.core.format.escapeHtml` |
| `formatDate` | `Stockly.core.format.formatDate` |
| `formatQuantity` | `Stockly.core.format.formatQuantity` |
| `formatCurrency` | `Stockly.core.format.formatCurrency` |
| `debounce` | `Stockly.core.debounce` (fallback implementation installed by shims) |
| `showToastModal` | `Stockly.core.showToastModal` (uses `NotificationManager.toast` fallback) |
| `NotificationManager` / `Notify` | `Stockly.ui.toast`, `Stockly.ui.modal`, `Stockly.ui.confirm` |

`NotificationManager`/`Notify` support: `toast`, `success`, `error`, `warning`, `info`, `dismissToast`, `modal`, `alert`, `confirm`, `successModal`, `errorModal`, `warningModal`, `closeAllModals`, `createInlineAlert`, `configure`. Confirmation/modals default to notification layer (`zIndex: 10000`, `notification: true`).

Phase 6 removed the unused delegating globals `formatPrice`, `copyToClipboard`, `validateEmail`, `checkSaleQuantity`, `confirmAction`, the internal `callValidator` helper, and their `Stockly.core.copyToClipboard` / `Stockly.core.confirmAction` initializers. Note that `utils.js` still defines raw versions of those functions because the file is kept intact for compatibility; new code must not rely on those globals — use `Stockly.core.format`, `Stockly.core.validator`, or `Stockly.ui.*` directly.

Active shims/globals intentionally kept:

- `escapeHtml`, `escHtml`, `formatDate` (used by `static/js/auth/users-management.js`), `formatQuantity`, `formatCurrency`, `debounce`, `showToastModal`
- `NotificationManager` / `Notify`
- Fallback definitions for `ROLES`, `CURRENT_USER`, `CURRENT_ROLE` when `base.html` globals are absent

---

## 8. Conventions and new-page checklist

When adding or migrating UI:

1. **Use tokens, not raw values.** Prefer semantic tokens (`--bg`, `--text`, `--brand`), spacing tokens (`--spacing-*`), or component `--ui-*` tokens. New colors/spacing/radii belong in `static/css/tokens/*` (or the appropriate legacy file if unavoidable) rather than inline `style` or magic values.
2. **Use macros for common markup.** Buttons, fields, alerts, badges, cards, page/section headers, toolbars, tables, and icons should come from `templates/core/components.html` (or `templates/macros/ui/*`).
3. **New component CSS** goes in `static/css/components/*.css` under `@layer components`, namespaced with a new prefix (`.ui-*` for shared UI components), and consumes `--ui-*` tokens. Do not modify legacy `.btn`/`.card` foundations unless explicitly migrating them.
4. **Page CSS** goes in `static/css/pages/<page>.css` under `@layer pages` and is linked from the template. Standalone pages (auth/errors) use their own unlayered CSS file and a scoped body class.
5. **No new inline `<style>` or `style="..."`** except sanitized `style_vars` / runtime CSS custom properties (`--ui-*`). Existing inline `<style>` blocks that still own live classes should only be removed after migrating their rules into a page CSS file.
6. **Accessibility**: semantic landmarks (`header`, `main`, `nav`, `section`), explicit `aria-*` on modals/menus/toggles, visible `:focus-visible` styling, Escape/backdrop handling, focus restoration, and `aria-live` for notifications. Prefer the provided `Stockly.ui.modal`, `toast`, `confirm`, and `drawer` controllers rather than hand-rolling behavior.
7. **HTML safety**: escape dynamic strings with Jinja autoescaping / `Stockly.core.format.escapeHtml`; do not pass untrusted text as HTML to `modal({ content })` (it parses `<` strings as markup).
8. **Runtime state**: use `Stockly.core.storage` (safe fallback), `Stockly.ui.theme` for theme/density/tokens, and `Stockly.ui.theme.setTokens` or macro `style_vars` for component token overrides.
9. **Legacy interactions**: if touching `utils.js`, `legacy-shims.js`, `style.css`, or `drawer.css` `.sb*` rules, verify both `tests/ui_smoke.py` (console/page errors, routes, viewports `1280x800` and `800x550`) and the shell behavior (sidebar open/close on desktop and narrow widths, user menu toggle/outside-click/Escape).

### Verification commands

```bash
# Python test suite (isolated temp data)
venv/bin/python -m pytest -q

# Playwright UI smoke (requires a running Stockly server and test credentials)
venv/bin/python tests/ui_smoke.py \
  --base-url http://127.0.0.1:5000 \
  --tag final --user <user> --password <password>
```

The smoke suite checks all main routes at `1280x800` and `800x550`, records `console.error`, `pageerror`, and same-origin `>= 500` responses, and writes full-page screenshots to `tests/snapshots/<tag>/<viewport>/`.
