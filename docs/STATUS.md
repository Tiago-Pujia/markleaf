# Estado

Actualizado: 2026-11-26 · Rama actual: `main` (`7a6fce9`) · Fase: MVP base completado y documentado

Solo el presente. Lo terminado vive en [CHANGELOG](CHANGELOG.md) y lo pendiente en [TASKS](TASKS.md).

## Ahora

- **Aplicación base implementada en [`./app`](../app):** lector y editor Markdown multiplataforma con **Tauri v2** (Rust) y **TypeScript Vanilla + Vite**, con icono propio (`app/src-tauri/icons/` y `app/public/icon.svg`), apertura inicial en **Lectura** y estilos críticos inline sin destello de arranque.
- **Tres modos combinados operativos:**
  - **Lectura (GitHub, modo inicial):** renderizado GFM con alertas (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), tablas, bloques de código copiables (`highlight.js/lib/common`), tareas interactivas y sanitización segura (`setHTML` + fallback `DOMPurify`).
  - **Editor en vivo (MarkText):** WYSIWYG sobre `@milkdown/kit` cargado bajo demanda (`import('./live-editor')`) con barra de formato rápido y normalización de alertas.
  - **Fuente:** CodeMirror 6 cargado bajo demanda (`import('./source-editor')`).
- **Estética e interfaz:** 5 variantes de tema (`system`, `light`, `dark`, `glass-dark`, `glass-light`), corregida la especificidad CSS en `tokens.css` para transparencia real en `glass-dark`, tipografía Sans/Serif/Mono, barras deslizantes de tamaño (`13–22 px`), ancho (`580–1280 px`) y opacidad (`35–95%`), Modo Zen, pestañas múltiples y panel lateral opcional.
- **Paquete `.deb` y Release CI:** compilado `app/src-tauri/target/release/bundle/deb/Markleaf_0.1.0_amd64.deb` (3.19 MiB); workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) listo para Windows, macOS, Debian, Fedora, AppImage y Arch Linux.
- **Verificación local:** `npm test` (5/5 PASS), `npx tauri build --bundles deb` (PASS, 3.19 MiB) y `cargo test` (3/3 PASS) dentro de `./app`. Pendiente: instalación del `.deb` con `sudo` y validación visual interactiva.

## Entornos

| Entorno | Comando | Notas |
|---|---|---|
| Desarrollo escritorio | `cd app && npm run tauri dev` | Usa WebKitGTK 4.1 (`2.52.6`) en Linux |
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
