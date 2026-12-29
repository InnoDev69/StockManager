# Stockly: guía de identidad estructural

Complementa a `docs/UI_SYSTEM.md`, `docs/design_rules.md` y `docs/constitucion/07_frontend_y_ui.md`. Esos definen las reglas; este describe **cómo armar una pantalla para que se vea como las demás**. Si hay conflicto, manda la constitución.

## 1. Principios

1. **Lo urgente primero.** Arriba los números y filtros; abajo el detalle.
2. **Una acción, un lugar visible.** No repetir botones ni entradas de menú que hagan lo mismo.
3. **No quitar contenido al rediseñar.** Se reorganiza; cualquier eliminación se acuerda antes.
4. **El estado se lee con texto**, nunca solo con color.
5. **Todo entra en su contenedor**, en cualquier ancho.

## 2. Esqueleto de una pantalla

```
┌ Menú ┬ Barra superior: título · acciones · notificaciones ┐
│      ├──────────────────────────────────────────────────── ┤
│      │ Resumen o filtros rápidos (opcional)               │
│      │ Panel: buscador y filtros → tabla → paginación     │
└──────┴─────────────────────────────────────────────────────┘
```

```jinja
{% extends "base.html" %}
{% import View.COMPONENTS.value as comp %}

{% block title %}Nombre - Stockly{% endblock %}
{% block topbar_title %}Nombre{% endblock %}
{% block main_class %}sb-main shell-main shell-main--nombre{% endblock %}

{% block topbar_actions %}
  {% if has_permission(PERMS.ALGO) %}
    {{ comp.btn('Nuevo…', href=url_for('…'), variant='primary', icon='plus', size='sm') }}
  {% endif %}
{% endblock %}

{% block content %}
<link rel="stylesheet" href="{{ url_for('static', filename='css/pages/nombre.css') }}">
<div class="xx-page">…</div>
{% endblock %}

{% block scripts %}
<script src="{{ url_for('static', filename='js/pages/nombre.js') }}"></script>
{% endblock %}
```

- El título va **solo en la barra superior**: sin subtítulo y sin repetir "Stockly". Métricas conserva su encabezado original como excepción.
- Cada página usa un prefijo de clase propio (`pm-` inventario, `sx-` ventas, `us-` usuarios, `mx-` métricas).

```css
main.shell-main.shell-main--nombre {
  width: min(100% - 2rem, 1400px);
  max-width: none;
  margin-inline: auto;
  padding-top: var(--spacing-xl);
}
.xx-page { display: flex; flex-direction: column; gap: var(--section-gap); min-width: 0; container-type: inline-size; }
```

## 3. Variables

Usar siempre la variable, nunca el valor. Fuente: `static/css/base/_variables.css` y el bloque oscuro de `style.css`.

| Variable | Uso | Oscuro |
|---|---|---|
| `--bg` | Fondo de la página | `#10141c` |
| `--panel` | Tarjetas y menú | `#171c26` |
| `--panel-2` | Fondo secundario | `#1d2430` |
| `--border` | Bordes y divisores | `#2a3443` |
| `--text` / `--text-muted` | Texto principal / secundario | `#eef2f7` / `#a3afbf` |
| `--brand` | Acción principal, selección | según tema |
| `--success` | En stock, correcto | según tema |
| `--warning` | Stock bajo, por vencer | según tema |
| `--danger` | Sin stock, borrar, error | según tema |
| `--expired` | **Solo vencido** | `#c084fc` |

- Fondos suaves: `--brand-soft`, `--success-soft`, `--warning-soft`, `--danger-soft`.
- Espaciado: `--spacing-xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 20, `2xl` 24, `3xl` 32, `4xl` 40 px. Entre secciones, `--section-gap`.
- Radios: `--radius-sm` 8 (botones, etiquetas), `--radius-md` 12 (tarjetas, filtros), `--radius-lg` 16.
- Tipografía: `--font-sans` para texto; `--font-mono` para cifras, precios y códigos.

## 4. Componentes

### Menú lateral
No se modifica desde una página. Mide 252 px y se contrae a 68 px con su botón interno (desde 1101 px); en pantallas menores se abre encima del contenido.

### Indicadores
Fila de tarjetas con etiqueta pequeña en `--text-muted` y cifra grande en mono. Si filtran la tabla, son botones.

```css
.xx-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--spacing-md); }
```

Si llevan icono, la tarjeta usa `grid-template-columns: minmax(0, 1fr) auto` para que no se salga.

### Filtros rápidos (chips)
Para los estados o períodos más usados, cada uno con su contador.

```html
<div class="xx-chips" role="group" aria-label="Filtrar por estado">
  <button type="button" class="xx-chip" aria-pressed="true">Todos <b>128</b></button>
</div>
```

El activo lleva borde `--brand` y fondo `--brand-soft`. Los contadores salen de la misma consulta que la lista.

### Panel con tabla
- Una sola tarjeta: filtros arriba, tabla, paginación abajo.
- Encabezados en mayúsculas pequeñas y `--text-muted`; filas separadas por `--border`.
- Columnas de dos niveles para ahorrar ancho: nombre en negrita y código debajo.
- Texto a la izquierda, importes a la derecha.
- Sin columnas fijas que tapen a otras.
- Filtrar y paginar sobre **todos** los datos, no solo la página visible.

### Estados

| Situación | Color | Dónde |
|---|---|---|
| En stock / Activo | `--success` | Columna de estado |
| Stock bajo | `--warning` | Columna de estado |
| Sin stock / Inactivo | `--danger` | Columna de estado |
| Vence en 7 días o menos | `--warning` | Columna de vencimiento |
| Vencido | `--expired` | Columna de vencimiento y borde de la fila |

Stock y vencimiento son datos distintos: un producto puede mostrar ambos.

### Botones e iconos
- Una sola acción principal por zona (`variant='primary'`); el resto, `ghost`.
- Acciones de fila: iconos con `title` y `aria-label`. Lo destructivo, en `--danger`.
- Iconos de línea, trazo 2, con `comp.icon()` cuando exista. No usar emojis.

### Paginación
Única para todo el sistema. No escribir "Anterior / Siguiente" a mano.

```js
Stockly.ui.pagination(contenedor, paginaActual, totalPaginas, pagina => cargar(pagina));
```

En plantillas: `comp.table_pagination(page, total_pages, base_url)`.

### Selección múltiple
Las casillas no se ven por defecto. Un botón **Seleccionar** activa el modo: círculos en las filas, clic en cualquier parte de la fila y barra con la cantidad y las acciones.

### Ventanas y avisos
`Stockly.ui.modal`, `Stockly.ui.confirm` y `Stockly.ui.toast`. Toda acción que borre o desactive pide confirmación.

### Vacío, carga y error
Son tres mensajes distintos. El de error dice qué hacer; un fallo nunca se muestra como "sin resultados".

## 5. Adaptación al ancho

- Preferir `repeat(auto-fit, minmax(min(100%, 440px), 1fr))`.
- Para reorganizar según el espacio útil (cambia al plegar el menú), usar `@container`.
- Hijos de grid y flex con `min-width: 0`.
- Tablas anchas: `overflow-x: auto` en su contenedor, o filas como tarjetas por debajo de 640–700 px.
- Comprobar 1920, 1366, 1150, 1024, 768, 390 y 320 px: sin desplazamiento lateral de la página.

## 6. Código

- Sin `style="…"` en plantillas ni en JavaScript. Para datos variables, `<progress>` o una clase.
- CSS en `static/css/pages/`, JavaScript en `static/js/pages/` (o la carpeta del módulo).
- Texto del servidor o del usuario: `textContent` o `escapeHtml`, nunca `innerHTML` directo.
- Los permisos se validan en el servidor; ocultar un botón no alcanza.

## 7. Antes de dar una pantalla por terminada

- [ ] Título en la barra superior y ninguna acción repetida.
- [ ] Están todo el contenido y las funciones anteriores.
- [ ] Solo variables del sistema.
- [ ] Paginación común.
- [ ] Tema claro y oscuro revisados.
- [ ] Anchos de la sección 5 sin desbordes.
- [ ] Se puede usar con teclado y el foco se ve.
- [ ] `pytest` pasa.

## 8. Deudas conocidas

No copiar estos casos como ejemplo.

- Chips e indicadores están repetidos con prefijos `pm-`, `sx-` y `us-`. Conviene unificarlos en `static/css/components/`.
- `metrics.css` conserva colores y medidas fijas, y `metrics.js` usa un ayudante `data-css` para estilos variables.
- El tema claro redefine `--brand` como índigo (`#4f46e5`), distinto del azul base. Falta decidir cuál es el color de marca.