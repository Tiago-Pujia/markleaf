# Changelog

Una línea por cambio relevante, ordenado por fecha.

## 2026-12-07

- **Copia en texto plano (`Ctrl+C` / `Ctrl+X` sin estilos):** añadida utilidad `writePlainTextClipboard` en [`markdown-utils.ts`](../app/src/markdown-utils.ts) e intercepción de `copy`/`cut` en [`ReaderView`](../app/src/reader-view.ts) y [`LiveEditor`](../app/src/live-editor.ts) para escribir únicamente `text/plain` en el portapapeles (sin `text/html` ni estilos CSS), junto con `user-select: none` en `.code-block-header` en [`markdown.css`](../app/src/styles/markdown.css).

## 2026-12-02

- **Visualización y recarga en tiempo real de archivos y carpetas (`FEAT-LIVE-RELOAD-001`):** añadido módulo Rust [`app/src-tauri/src/watcher.rs`](../app/src-tauri/src/watcher.rs) con `notify` (observación por directorio padre para soportar guardados atómicos, exclusión de `SKIP_DIRS`/ocultos y debounce de 120–350 ms), comandos `set_watched_files`, `set_watched_folder` y `file_exists` en [`lib.rs`](../app/src-tauri/src/lib.rs), evento `fs-watch-event` hacia [`tauri-bridge.ts`](../app/src/tauri-bridge.ts), lógica pura en [`file-sync.ts`](../app/src/file-sync.ts), recarga automática con preservación de scroll (y seguimiento al final en archivos en crecimiento), invalidación de caché de imágenes locales modificadas, actualización en vivo del árbol de carpeta lateral y banner de conflicto/eliminación cuando hay cambios sin guardar.

## 2026-12-01

- **Navegación por esquema y anclas `#` en Modo Editor:** configurado `headingIdGenerator` de Milkdown con `slugifyHeading`, agregado fallback por índice/slug y scroll directo sobre el contenedor en [`LiveEditor`](../app/src/live-editor.ts) y [`ReaderView`](../app/src/reader-view.ts), más soporte de clic en enlaces internos `#seccion` (`Ctrl/Cmd+clic` para URLs externas) dentro del editor en vivo.
- **Bienvenida renovada y release `v0.1.2`:** rediseñada [`app/src/welcome.ts`](../app/src/welcome.ts) con secciones completas de formato GitHub, imágenes, notas al pie, bloque desplegable, atajos con `<kbd>` y sincronización de shortcodes `:emoji:` en [`extractHeadings`](../app/src/markdown-utils.ts).
- **Paridad con sintaxis de GitHub en Lectura:** añadidas notas al pie (`[^1]` / `[^nota]: ...` con backlinks), apertura en pestaña de enlaces relativos entre archivos Markdown (`[guía](./guia.md#seccion)` mediante comando `resolve_local_markdown_path`), soporte de shortcodes `:emoji:` comunes fuera de código y estilos GitHub para `<details>`/`<summary>`, `<sup>`/`<sub>`, `<mark>` y `.footnotes`.
- **Soporte completo de imágenes `![alt](ruta)` (`FEAT-IMAGES-001`):** añadido comando Rust `read_local_image` (resolución de rutas relativas al `.md`, absolutas, `~/` y `file://` con límite de 25 MB), módulo [`app/src/image-utils.ts`](../app/src/image-utils.ts), renderizado seguro de `<img>` en **Lectura** y NodeView en **Editor en vivo** (`@milkdown/kit`), botón y diálogo **Imagen** en la barra de formato, inserción por drag-and-drop y ejemplo visual en [`app/src/welcome.ts`](../app/src/welcome.ts) usando [`app/public/icon.svg`](../app/public/icon.svg).

## 2026-11-27

- **Fix arranque en Linux (`v0.1.1`, Arch package + WebKitGTK 2.54.3):** corregido el job `build-arch` en [`.github/workflows/release.yml`](../.github/workflows/release.yml) para compilar con `npx tauri build --no-bundle` (habilitando `tauri/custom-protocol` y embebiendo `app/dist` en lugar de apuntar a `http://localhost:1420`) y eliminada la variable forzada `WEBKIT_DISABLE_DMABUF_RENDERER=1` en [`app/src-tauri/src/main.rs`](../app/src-tauri/src/main.rs) que volvía completamente invisible la ventana transparente con contenedores desplazables en WebKitGTK `2.54.3`.

## 2026-11-26

- **Inicio rápido en Modo Lectura, transparencia `glass-dark` real y paquete `.deb`:** cambiada apertura inicial a **Lectura** con carga diferida de `LiveEditor` (`@milkdown/kit` + CSS de ProseMirror, bajando el chunk inicial a ~254 kB / ~82 kB gzip), corregida la especificidad CSS de `@media (prefers-color-scheme: dark)` en `tokens.css` (`:root:not([data-theme])`) que bloqueaba la transparencia en `glass-dark`, añadidos estilos críticos inline en `index.html` para evitar el destello del icono al abrir y compilado `Markleaf_0.1.0_amd64.deb` (3.19 MiB).
- **Transparencia, layout en modo Lectura, icono y Release CI multiplataforma:** corregida la transparencia en `glass-dark` sobre WebKitGTK/Wayland (`WEBKIT_DISABLE_DMABUF_RENDERER=1`, `color-scheme: light` en `:root` con `color-scheme: dark` en `.app-shell` y `set_window_glass`), reemplazada la grilla principal por Flexbox para evitar que `.statusbar` suba al ocultar `.format-bar`, corregida la detección de GitHub Alerts tras edición en Milkdown, añadido slider de ancho de lectura (`580–1280 px`) y opacidad (`35–95%`), generado icono propio de Markleaf y configurado `.github/workflows/release.yml` para Windows, macOS, Debian, Fedora, AppImage y Arch Linux.
- **Documentación canónica en `/docs` (`DOCS-INIT-001`):** creada la estructura documental en `/docs` (`README.md`, `AGENTS.md`, `GIT_WORKFLOW.md`, `PRODUCT_MASTER.md`, `ARCHITECTURE.md`, `STATUS.md`, `TASKS.md`, `ROADMAP.md`, `CHANGELOG.md`, `adr/`, `ops/` y `reference/`).
- **Reorganización del proyecto en `./app` (`REPO-CLEAN-001`):** movido todo el código fuente, configuración y dependencias de la aplicación a `./app`, eliminados SVG sin uso de plantilla, actualizado `.gitignore`/`README.md` y dejada la raíz mínima (commit `7a6fce9`).
- **Implementación inicial de Markleaf (`CORE-MVP-001`):** creada aplicación Tauri v2 + TypeScript Vanilla con modos combinados (Lectura estilo GitHub con alertas y sanitización, Editor en vivo con `@milkdown/kit` y Fuente con CodeMirror 6 bajo demanda), temas `system`/`light`/`dark`/`glass-dark`/`glass-light`, pestañas múltiples, panel lateral opcional (**Archivos** y **Esquema**), Modo Zen y comandos Rust nativos (commit `83fb734`).
