# Estado

Actualizado: 2026-12-13 · Rama actual: `main` · Fase: `v0.1.5` (estabilidad de guardado en Editor en vivo + instancia única con pestañas)

Solo el presente. Lo terminado vive en [CHANGELOG](CHANGELOG.md) y lo pendiente en [TASKS](TASKS.md).

## Ahora

- **Aplicación base implementada en [`./app`](../app):** lector y editor Markdown multiplataforma con **Tauri v2** (Rust) y **TypeScript Vanilla + Vite**, con icono propio (`app/src-tauri/icons/` y `app/public/icon.svg`), apertura inicial en **Lectura** y estilos críticos inline sin destello de arranque.
- **Tres modos combinados operativos:**
  - **Lectura (GitHub, modo inicial):** renderizado GFM con alertas (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), tablas, bloques de código copiables (`highlight.js/lib/common`), tareas interactivas y sanitización segura (`setHTML` + fallback `DOMPurify`).
  - **Editor en vivo (MarkText):** WYSIWYG sobre `@milkdown/kit` cargado bajo demanda (`import('./live-editor')`) con barra de formato rápido y normalización de alertas.
  - **Fuente:** CodeMirror 6 cargado bajo demanda (`import('./source-editor')`).
- **Estética e interfaz:** 5 variantes de tema (`system`, `light`, `dark`, `glass-dark`, `glass-light`), corregida la especificidad CSS en `tokens.css` para transparencia real en `glass-dark`, tipografía Sans/Serif/Mono, barras deslizantes de tamaño (`13–22 px`), ancho (`580–1280 px`) y opacidad (`35–95%`), Modo Zen, pestañas múltiples y panel lateral opcional.
- **Paquete `.deb` / Arch y Release CI:** workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) corregido para que `build-arch` compile mediante `npx tauri build --no-bundle` (con `tauri/custom-protocol` embebiendo `app/dist`), junto con el fix en `app/src-tauri/src/main.rs` (sin forzar `WEBKIT_DISABLE_DMABUF_RENDERER=1`) para renderizado visible en WebKitGTK `2.54.3` (Wayland/NVIDIA).
- **Imágenes (`![alt](ruta)`):** soporte en **Lectura** (`ReaderView` + `markdown-utils.ts`) y **Editor en vivo** (`LiveEditor` NodeView sin mutar el Markdown), botón/diálogo **Imagen**, inserción por drag-and-drop, comando Rust `read_local_image` para rutas locales y ejemplo en `Bienvenida.md` (`/icon.svg`).
- **Fidelidad GitHub en Lectura:** notas al pie (`[^1]`), navegación entre archivos `.md` por enlaces relativos (`resolve_local_markdown_path`), shortcodes `:emoji:` comunes, `<details>`/`<summary>`, `<sup>`/`<sub>` y `<mark>`.
- **Recarga en tiempo real (`FEAT-LIVE-RELOAD-001`):** vigilancia nativa con `notify` (`watcher.rs`) sobre archivos abiertos y carpeta lateral (compatible con guardados atómicos), recarga automática con preservación/seguimiento de scroll, refresco de imágenes locales modificadas y banner de conflicto/eliminación cuando hay cambios sin guardar.
- **Copia en texto plano (`Ctrl+C` / `Ctrl+X`):** al copiar o cortar en **Lectura** y **Editor en vivo**, se escribe únicamente `text/plain` en el portapapeles sin arrastrar HTML ni estilos CSS (con `user-select: none` en `.code-block-header`).
- **Guardado sin reversiones e instancia única:** sincronización determinista del documento en [`LiveEditor`](../app/src/live-editor.ts) (`docEpoch` + `getMarkdownSync()`), guardado/sync protegidos contra carreras de disco en [`main.ts`](../app/src/main.ts) y [`file-sync.ts`](../app/src/file-sync.ts), más `tauri-plugin-single-instance` para abrir archivos/carpetas entrantes como nuevas pestañas en la ventana abierta.
- **Verificación local:** validados `npm test` (28/28), `npm run build` y `cargo test` (8/8); pendiente validación interactiva en ventana nativa (`E2E-TAURI-001`).

## Entornos

| Entorno | Comando | Notas |
|---|---|---|
| Desarrollo escritorio | `cd app && npm run tauri dev` | Verificado con WebKitGTK 4.1 (`2.54.3`) en Linux Wayland |
| Frontend web preview | `cd app && npm run dev` | Guardas `isTauriRuntime()` degradan diálogos nativos sin romper la UI |
| Tests frontend / Rust | `cd app && npm test` · `cd app/src-tauri && cargo test` | Vitest (`jsdom`) + unitarios Rust |
| Release binario | `cd app && npm run tauri build` | Genera binario nativo e instaladores |

## Decisiones vigentes del usuario

| Fecha | Qué definió el usuario |
|---|---|
| 2026-11-26 | Estética limpia y moderna con temas claro, oscuro y transparente (`glass-dark`, `glass-light`) |
| 2026-11-26 | Modo combinado: Lectura estilo GitHub + Editor en vivo estilo MarkText + Fuente |
| 2026-11-26 | Interfaz con pestañas múltiples y panel lateral opcional (archivos + esquema) |
| 2026-11-26 | Stack rápido y liviano para ejecutar (Tauri v2 + TypeScript Vanilla sin framework pesado) |
| 2026-11-26 | Aplicación alojada en `./app` con raíz limpia y documentación estructurada en `./docs` |

## Esperando validación / siguiente paso

- **Prueba visual interactiva (`E2E-TAURI-001`):** ejecutar `cd app && npm run tauri dev` para validar en pantalla la ventana transparente, bordes, arrastre de barra superior y apertura/guardado con diálogos nativos.
- **Siguiente iteración recomendada:** crear rama `dev` según [GIT_WORKFLOW.md](GIT_WORKFLOW.md) y priorizar búsqueda en documento (`Ctrl+F`) y lista de archivos recientes en [TASKS.md](TASKS.md).

## Reanudar

1. Leer [AGENTS.md](AGENTS.md) y [TASKS.md](TASKS.md).
2. Revisar `git status` y `git branch --show-current`.
3. Correr `cd app && npm test && npm run build` para confirmar línea base limpia.
