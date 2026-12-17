# 07. Frontend y UI

Complementa a `docs/design_rules.md` y `docs/design_doc.md`, que definen el sistema visual.

**UI-01 — Sin estilos inline.** Ningún `style="..."` nuevo en plantillas o JavaScript. Los estilos van en `static/css/` con variables de `_variables.css`. Las existentes se migran al tocar el archivo.

**UI-02 — Sin valores mágicos de color, espaciado o tamaño.** Se usan los tokens de `_variables.css`.

**UI-03 — Componentes por macro.** Botones, encabezados, campos y pies de formulario se generan con los macros de `templates/core/components.html`. No se repite su HTML.

**UI-04 — Semántica y ARIA.** Las regiones usan `<header>`, `<main>`, `<nav>`, `<section>`. Un modal, menú o elemento desplegable declara `role`, `aria-*` y gestiona el foco.

**UI-05 — Foco visible y uniforme.** Todo elemento interactivo tiene el mismo estilo de `:focus`.

**UI-06 — Estados como clases.** Deshabilitado, cargando o error se expresan con clases (`is-disabled`, `is-loading`) aplicadas desde JavaScript o el servidor, no solo con CSS.

**UI-07 — Cantidades y dinero.** Toda cantidad se muestra según `CAN-06`. Los importes se muestran con dos decimales y el símbolo de moneda.

**UI-08 — Lectura de inputs numéricos.**
- Una cantidad de producto `unit` se lee como entero y se rechaza si tiene fracción.
- Una cantidad `kg` acepta punto o coma y hasta tres decimales.
- `parseInt` no se usa sobre un campo que pueda ser `kg`. Ver `CAN-05`.
- La validación del cliente es una ayuda. El servidor repite la validación (`API-09`).

**UI-09 — Sin lógica de negocio en el navegador.** El cliente no decide si hay stock, si el precio es válido o si el crédito alcanza. Puede anticipar el error para mostrarlo antes, pero la decisión la toma el servidor.

**UI-10 — Un solo formateador de cantidad en el frontend.** Ver `CAN-07`. Cada módulo importa o reutiliza la función compartida; no redefine su propia versión.

**UI-11 — Scripts inline.** Un script inline dentro de una plantilla es una excepción. Si supera unas pocas líneas, se mueve a `static/js/`.

**UI-12 — Carga diferida.** Secciones fuera del viewport inicial no cargan sus recursos hasta necesitarse (`design_rules.md`, II.3).

**UI-13 — Mensajes al usuario en español, claros y con la acción posible.** Un error indica qué pasó y qué puede hacer el usuario.

## Excepciones conocidas

- Existen estilos inline heredados en varias plantillas. Se corrigen al tocar cada archivo; no se agregan nuevos.
- Algunos scripts de `templates/` superan el tamaño de `UI-11`.
