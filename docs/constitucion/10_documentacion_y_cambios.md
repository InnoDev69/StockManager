# 10. Documentación y convenciones de cambios

**DOC-01 — La documentación acompaña al código.** Un cambio de comportamiento actualiza el documento técnico correspondiente en `docs/` en el mismo cambio.

**DOC-02 — Cada módulo Python tiene su documento técnico** en `docs/<modulo>_docs.md` con: visión general, dependencias, API pública, consideraciones y ejemplo de uso. Los módulos nuevos siguen esa plantilla.

**DOC-03 — Cada macro o componente de plantilla está documentado** con sus parámetros obligatorios, opcionales y su comportamiento por defecto (`design_rules.md`, III.2).

**DOC-04 — Un documento no contradice a la constitución.** Si un documento describe un comportamiento que la constitución prohíbe, el documento se corrige o se registra como excepción.

**DOC-05 — Los cambios de contrato se registran.** Un cambio en estados HTTP, mensajes de error con `code`, o formato de exportación se anota en el changelog y en `docs/api_reference.md`.

**DOC-06 — Mensajes de commit.** Un commit describe el cambio y su motivo en una línea de asunto, en modo imperativo. No se mezclan cambios no relacionados en un mismo commit.

**DOC-07 — Sin cambios cosméticos masivos.** Un cambio de formato o de nombres que afecta muchos archivos se hace en un commit aparte y se explica.

**DOC-08 — Versiones de dependencias fijadas.** `requirements.txt` fija versiones. Una actualización de dependencia se registra con su motivo.

**DOC-09 — Un mismo registro de idioma por archivo.** Un archivo no mezcla voseo y tuteo ni español e inglés, salvo los términos técnicos ya establecidos.

**DOC-10 — Enlaces relativos.** Una referencia entre documentos usa rutas relativas dentro de `docs/`.

## Excepciones conocidas

- Algunos documentos técnicos mezclan español e inglés (`api_reference.md`). Se unifican al auditar.
