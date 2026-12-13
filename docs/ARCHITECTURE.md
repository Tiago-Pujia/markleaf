# Arquitectura — Markleaf

Resumen técnico de la arquitectura de [`./app`](../app) y mapa de responsabilidades entre el shell nativo Tauri v2 (Rust) y el frontend TypeScript Vanilla. Las decisiones de diseño inmutables viven en [`adr/`](adr/).

---

## Vista general

```text
+-----------------------------------------------------------------------+
|  Tauri v2 Window (decorations: false, transparent: true)              |
|                                                                       |
|  Frontend (app/src/) — TypeScript Vanilla + Vite                      |
|  ├── main.ts (MarkleafApp: tabs, sidebar, mode sync, shortcuts)       |
|  ├── reader-view.ts (marked + highlight.js/common + safeSetHTML)      |
|  ├── live-editor.ts (@milkdown/kit WYSIWYG + GFM + format bar)        |
|  ├── source-editor.ts (CodeMirror 6 — carga diferida import())        |
|  └── theme.ts + styles/ (system, light, dark, glass-dark, glass-light)|
|                                  ▲                                    |
|                                  │ Tauri IPC (invoke / plugin-dialog) |
|                                  ▼                                    |
|  Backend Nativo (app/src-tauri/src/lib.rs) — Rust                     |
|  └── read_markdown_file / write_markdown_file / create_markdown_file  |
|      list_folder_tree / get_cli_startup + opener + dialog +          |
|      single-instance                                                  |
+-----------------------------------------------------------------------+
```

---

## Piezas y módulos principales

### Backend Nativo (`app/src-tauri/`)

| Archivo | Responsabilidad |
|---|---|
| [`app/src-tauri/src/lib.rs`](../app/src-tauri/src/lib.rs) | Comandos IPC de archivos (`read_markdown_file`, `file_exists`, `write_markdown_file`, `create_markdown_file`), escaneo filtrado de carpetas (`list_folder_tree`), vigilancia (`set_watched_files`, `set_watched_folder`), lectura/cola CLI (`get_cli_startup`, `parse_startup_args`) y `tauri-plugin-single-instance` (`single-instance-open`). |
| [`app/src-tauri/src/watcher.rs`](../app/src-tauri/src/watcher.rs) | Monitor nativo con `notify` sobre directorios padre (compatible con guardados atómicos), filtrado de `SKIP_DIRS`/ocultos, debounce (120–350 ms) y emisión de `fs-watch-event`. |
| [`app/src-tauri/src/main.rs`](../app/src-tauri/src/main.rs) | Punto de entrada binario desktop delegando en `tauri_app_lib::run()`. |
| [`app/src-tauri/tauri.conf.json`](../app/src-tauri/tauri.conf.json) | Configuración de ventana (`transparent: true`, `decorations: false`, `1140x760`), rutas de build (`../dist`) e íconos. |
| [`app/src-tauri/capabilities/default.json`](../app/src-tauri/capabilities/default.json) | Permisos mínimos de ventana (drag, minimize, toggle-maximize, close), `dialog:default` y `opener:default`. |

### Frontend (`app/src/`)

| Archivo | Responsabilidad |
|---|---|
| [`app/src/main.ts`](../app/src/main.ts) | Orquestador `MarkleafApp`: ciclo de vida de pestañas, sincronización entre los 3 modos, barra lateral (**Archivos** / **Esquema**), atajos de teclado y drag-and-drop. |
| [`app/src/markdown-utils.ts`](../app/src/markdown-utils.ts) | Funciones puras: `extractHeadings`, `computeStats`, `toggleTaskAtIndex`, `renderMarkdownToHtml` (GFM + GitHub Alerts + `highlight.js/lib/common`) y `safeSetHTML`. |
| [`app/src/file-sync.ts`](../app/src/file-sync.ts) | Funciones puras de conciliación ante cambios externos en disco (`reconcileDiskUpdate`), resguardo contra lecturas vacías transitorias y eco de auto-escritura (`isTransientEmptyDiskRead`, `shouldIgnoreRecentSelfWrite`), y preservación/seguimiento de scroll (`captureScrollSnapshot`, `computeRestoredScrollTop`). |
| [`app/src/reader-view.ts`](../app/src/reader-view.ts) | Vista Lectura (`ReaderView`): renderizado sanitizado, botones de copia en bloques de código, checkboxes interactivos y enlaces externos vía `openExternalUrl`. |
| [`app/src/live-editor.ts`](../app/src/live-editor.ts) | Editor WYSIWYG (`LiveEditor`) sobre `@milkdown/kit` (`commonmark`, `gfm`, `history`, `clipboard`, `cursor`, `indent`, `trailing`), plugin ProseMirror de seguimiento de cambios (`getMarkdownSync` / `docEpoch`) y comandos de formato (`FormatAction`). |
| [`app/src/source-editor.ts`](../app/src/source-editor.ts) | Editor de código fuente (`SourceEditor`) sobre CodeMirror 6 con resaltado Markdown + lenguajes incrustados y cambio dinámico de tema claro/oscuro. Se importa de forma diferida al entrar en modo `source`. |
| [`app/src/tauri-bridge.ts`](../app/src/tauri-bridge.ts) | Capa de abstracción sobre `@tauri-apps/api`, eventos (`onFsWatchEvent`, `onSingleInstanceOpen`) y plugins con guardas `isTauriRuntime()` para degradar con seguridad en navegador/tests. |
| [`app/src/theme.ts`](../app/src/theme.ts) | Gestión de temas (`ThemeMode`), tipografía (`FontFamily`, tamaño, ancho), persistencia en `localStorage` y sincronización con `<meta name="color-scheme">`. |
| [`app/src/types.ts`](../app/src/types.ts) | Contratos TypeScript compartidos (`TabDocument`, `TreeNode`, `HeadingItem`, `AppSettings`, etc.). |
| [`app/src/styles/`](../app/src/styles/) | Tokens de diseño ([`tokens.css`](../app/src/styles/tokens.css)), layout shell ([`app.css`](../app/src/styles/app.css)) y tipografía unificada GFM/ProseMirror ([`markdown.css`](../app/src/styles/markdown.css)). |

---

## Invariantes técnicas

1. **Sanitización obligatoria en Lectura:** `renderMarkdownToHtml` escapa atributos/enlaces inseguros (bloqueando `javascript:`) y `safeSetHTML` aplica `Element.prototype.setHTML` o `DOMPurify` estricto (`ALLOW_ARIA_ATTR: false`, `ALLOW_DATA_ATTR: false`, `KEEP_CONTENT: false`). Los botones interactivos se agregan vía DOM seguro después de sanitizar.
2. **Sincronización sin falsos sucios ni reversiones:** `LiveEditor` y `SourceEditor` aíslan cargas programáticas (`programmaticDepth` / `docEpoch` y `suppressChange`), `activateTab` / `closeTab` / `saveActiveTab` vuelcan cambios pendientes síncronamente antes de conmutar o escribir, y `syncTabWithDisk` valida `tabSyncEpochs`, ventanas de auto-escritura y lecturas vacías transitorias.
3. **Sin bloqueo por arranque pesado:** `SourceEditor` y `DOMPurify` (más polyfills condicionales de Popover/Invoker) se cargan únicamente cuando son necesarios.

## Decisiones registradas

- [ADR-001](adr/ADR-001-tauri-v2-y-frontend-sin-framework.md) · Tauri v2 + TypeScript Vanilla sin framework UI
- [ADR-002](adr/ADR-002-motor-combinado-lectura-editor-y-fuente.md) · Motor combinado (Lectura + Live WYSIWYG + Fuente)
- [ADR-003](adr/ADR-003-temas-claro-oscuro-y-transparente.md) · Temas claro, oscuro y transparente sin FOUC
- [ADR-004](adr/ADR-004-comandos-rust-propios-sobre-fs-plugin.md) · Comandos Rust propios sobre filesystem
