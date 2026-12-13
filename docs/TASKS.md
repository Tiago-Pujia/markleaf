# Tareas — Markleaf

Backlog único del proyecto.

## Reglas

- **Estados:**
  - `TODO`: pendiente de definición o diseño de detalle.
  - `READY`: definida y desbloqueada para implementar.
  - `IN_PROGRESS`: en ejecución.
  - `BLOCKED`: indica explícitamente qué la destraba.
  - `DONE`: terminada, con evidencia verificada.
- **Limpieza:** las tareas `DONE` recientes conservan una línea de evidencia; las históricas quedan resumidas en [CHANGELOG](CHANGELOG.md).

---

## Ola 1 — MVP y Estructura

| ID | Tarea | Estado | Depende de | Evidencia / Criterio de aceptación |
|---|---|---|---|---|
| `CORE-MVP-001` | Base Tauri v2 + 3 modos (Lectura, Live, Fuente) + temas claro/oscuro/transparente + pestañas y panel lateral | `DONE` | — | Commit `83fb734`: `npm test` (5/5 PASS), `npm run build` PASS, `cargo test` (3/3 PASS). |
| `REPO-CLEAN-001` | Organizar aplicación en `./app` y mantener raíz limpia | `DONE` | `CORE-MVP-001` | Commit `7a6fce9`: tests y build verificados dentro de `./app`; raíz solo conserva `app/`, `.gitignore`, `README.md` y `.git/`. |
| `DOCS-INIT-001` | Crear estructura documental canónica en `/docs` | `DONE` | `REPO-CLEAN-001` | Carpeta `/docs` creada con guías, ADRs, runbooks y referencias técnicas alineadas con `./app`. |

---

## Ola 2 — Validación Nativa y UX Diario

| ID | Tarea | Estado | Depende de | Criterio de aceptación |
|---|---|---|---|---|
| `E2E-TAURI-001` | Verificación visual interactiva en ventana nativa (`npm run tauri dev`) | `READY` | `CORE-MVP-001` | Validar en Linux (`webkit2gtk-4.1`) transparencia en `glass-dark`/`glass-light`, arrastre de `.titlebar`, maximizar/minimizar/cerrar, abrir archivo/carpeta y guardado. |
| `FEAT-FIND-001` | Búsqueda dentro del documento (`Ctrl+F`) | `READY` | `CORE-MVP-001` | Buscador compacto flotante en Lectura, Live y Fuente con navegación siguiente/anterior y cierre con `Esc`. |
| `FEAT-RECENT-001` | Lista de archivos y carpetas recientes | `READY` | `CORE-MVP-001` | Persistir últimas rutas abiertas (sin contenido en DB) accesibles desde estado inicial o paleta rápida. |
| `FEAT-CLOSE-GUARD-001` | Confirmación al cerrar ventana con pestañas sin guardar | `READY` | `CORE-MVP-001` | Interceptar `onCloseRequested` en Tauri si alguna pestaña tiene `dirty === true`. |
| `FEAT-PRINT-001` | Impresión y exportación limpia a HTML / PDF del sistema | `TODO` | `E2E-TAURI-001` | Estilos `@media print` para imprimir desde modo Lectura sin barras ni controles. |
| `FEAT-LIVE-RELOAD-001` | Visualización y recarga en tiempo real ante cambios externos en disco | `DONE` | `CORE-MVP-001` | Implementado en `watcher.rs` (`notify`), `lib.rs`, `tauri-bridge.ts`, `file-sync.ts`, `main.ts` y `app.css`; verificado con `npm test` (22/22 PASS), `npm run build` PASS y `cargo test` (7/7 PASS). |
| `FEAT-SINGLE-INSTANCE-001` | Instancia única con apertura de nuevos archivos/carpetas en pestañas de la ventana existente | `DONE` | `CORE-MVP-001` | Implementado con `tauri-plugin-single-instance` en `Cargo.toml`, `lib.rs` (`parse_startup_args` + cola + enfoque), `tauri-bridge.ts` (`onSingleInstanceOpen`) y `main.ts`; verificado junto al fix de guardado en Editor con `npm test` (28/28 PASS), `npm run build` PASS y `cargo test` (8/8 PASS). |

---

## Ola 3 — Empaquetado y Extensiones Opcionales

| ID | Tarea | Estado | Depende de | Criterio de aceptación |
|---|---|---|---|---|
| `PKG-BUILD-001` | Generar y medir binario de producción (`npm run tauri build`) | `READY` | `E2E-TAURI-001` | Medir tamaño final de binario/AppImage/.deb y consumo de RAM en reposo. |
| `FEAT-IMAGES-001` | Resolución de imágenes locales relativas al archivo `.md` abierto | `IN_PROGRESS` | `E2E-TAURI-001` | Implementado en `lib.rs` (`read_local_image`), `image-utils.ts`, `ReaderView`, `LiveEditor`, diálogo **Imagen**, drag-and-drop y `Bienvenida.md`; `npm test` (11/11 PASS), `npm run build` PASS, `cargo test` (4/4 PASS) y `npx tauri build --no-bundle` PASS; pendiente validación interactiva en ventana nativa. |
| `FEAT-MATH-MERMAID-001` | Evaluar soporte opt-in/lazy para fórmulas KaTeX y diagramas Mermaid | `TODO` | `PKG-BUILD-001` | Cargar librerías de renderizado únicamente cuando el documento contenga bloques `$$` o ` ```mermaid ` para no penalizar arranque. |
