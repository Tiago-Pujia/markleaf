# ADR-002 — Motor combinado de Lectura, Editor en vivo y Código fuente

- Estado: Aceptada e implementada
- Fecha: 2026-11-26
- Alcance: Motores de renderizado y edición Markdown (`app/src/`)

## Contexto

Se requiere combinar la experiencia de lectura fiel a GitHub (GFM, alertas, tablas, bloques de código copiables) con la edición fluida sin etiquetas visibles estilo MarkText y acceso directo al Markdown crudo cuando sea necesario.

## Decisiones

1. **Modo Lectura ([`ReaderView`](../../app/src/reader-view.ts)):** usar `marked` (GFM) con renderer dedicado para encabezados con slug único, GitHub Alerts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), checkboxes interactivos y bloques de código resaltados con `highlight.js/lib/common`. Todo HTML resultante se inserta únicamente mediante `safeSetHTML`.
2. **Modo Editor en vivo ([`LiveEditor`](../../app/src/live-editor.ts)):** usar `@milkdown/kit` (`commonmark` + `gfm` + plugins de historial, portapapeles, listener, cursor, indentación y trailing) sin `@milkdown/crepe` para evitar arrastrar `vue` y `lodash-es`.
3. **Modo Fuente ([`SourceEditor`](../../app/src/source-editor.ts)):** usar CodeMirror 6 (`@codemirror/lang-markdown` + `@codemirror/language-data`) cargado de forma diferida (`import('./source-editor')`) únicamente cuando el usuario cambia al modo `source`.
4. **Fuente única de verdad en memoria:** cada `TabDocument` conserva `content` y `savedContent` como texto Markdown plano; al cambiar de modo se extrae el Markdown actualizado del motor saliente y se inyecta en el entrante sin marcar el documento como `dirty`.

## Consecuencias

- Al abrir un archivo existente desde el árbol o diálogo, inicia en modo **Lectura** limpio; al crear una pestaña nueva inicia en **Editor en vivo**.
- CodeMirror 6 (~538 kB minificados) no penaliza el arranque inicial si el usuario permanece en Lectura o Editor en vivo.
- Las alertas GitHub (`[!NOTE]`, etc.) se renderizan en Lectura y se conservan como blockquotes estándar en `@milkdown/kit` para no corromper su sintaxis en disco.
