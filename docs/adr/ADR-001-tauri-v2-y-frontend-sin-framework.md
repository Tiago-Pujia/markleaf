# ADR-001 — Tauri v2 y frontend TypeScript Vanilla sin framework UI

- Estado: Aceptada e implementada
- Fecha: 2026-11-26
- Alcance: Stack principal de escritorio y frontend (`./app`)

## Contexto

Markleaf busca ser un lector y editor Markdown multiplataforma significativamente más liviano y rápido que aplicaciones basadas en Electron (como Obsidian o MarkText), manteniendo una interfaz limpia con pestañas, panel lateral opcional y modos combinados.

## Decisiones

1. Usar **Tauri v2** (Rust + WebView nativo del sistema operativo: WebKitGTK en Linux, WebView2 en Windows, WKWebView en macOS) en lugar de Electron.
2. Implementar el frontend en **TypeScript Vanilla + Vite** manipulando el DOM directamente en [`MarkleafApp`](../../app/src/main.ts), sin agregar React, Vue, Svelte ni runtime adicional de componentes.
3. Mantener el proyecto libre de bases de datos locales (SQLite/IndexedDB) o grafos de notas; las preferencias visuales ligeras persisten en `localStorage` y el disco guarda únicamente archivos Markdown planos.

## Consecuencias

- Menor tamaño de paquete y menor uso de memoria RAM al evitar empaquetar Chromium y runtimes de UI.
- Compatibilidad entre motores WebView requiere especial cuidado con WebKitGTK (p. ej. fallback de `Element.prototype.setHTML` a `DOMPurify`, `@supports not (scrollbar-color: auto)` y polyfills condicionales de Popover/Invoker).
- El código de UI queda desacoplado de frameworks y es simple de mantener en módulos pequeños.
