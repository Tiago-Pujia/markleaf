# AGENTS.md — Markleaf

Reglas canónicas para cualquier persona o agente de IA (Claude, Codex, Gemini, Copilot) que trabaje en este repositorio.

## Al empezar o retomar

1. Leer [STATUS.md](STATUS.md) y [TASKS.md](TASKS.md).
2. Revisar [ARCHITECTURE.md](ARCHITECTURE.md) y los ADRs aplicables en [adr/](adr/).
3. Verificar rama activa (`git branch --show-current`) y estado (`git status`) antes de editar, siguiendo [GIT_WORKFLOW.md](GIT_WORKFLOW.md).
4. Antes de implementar, delimitar:
   - qué capa toca el cambio (`app/src/` frontend vs `app/src-tauri/` Rust);
   - qué contratos IPC o tokens CSS afecta;
   - cómo se verifica (`npm test`, `npm run build`, `cargo test` o prueba interactiva).

## Estructura de documentos (obligatoria)

Solo existen estos documentos. Crear un documento fuera de esta tabla requiere aprobación explícita del usuario.

| Archivo | Contenido | Se actualiza cuando |
|---|---|---|
| `README.md` | Qué es Markleaf y cómo ejecutarlo desde `./app` | Cambia el arranque o estructura raíz |
| `docs/README.md` | Índice y mapa de navegación de `/docs` | Cambia la estructura documental |
| `docs/AGENTS.md` | Estas reglas (máximo 150 líneas) | Cambia una regla o convención |
| `docs/GIT_WORKFLOW.md` | Flujo de Git, ramas y Conventional Commits | Cambia la estrategia de Git |
| `docs/CHANGELOG.md` | Una línea por cambio importante, ordenado por fecha | En cada cambio que altera comportamiento o estructura |
| `docs/PRODUCT_MASTER.md` | Visión, principios UX, alcance vigente y fuera de alcance | Cambia el producto o sus capacidades |
| `docs/ARCHITECTURE.md` | Arquitectura técnica de `./app` y mapa de módulos | Cambia la arquitectura o módulos |
| `docs/adr/ADR-NNN-*.md` | Una decisión arquitectónica importante por archivo | Hay una decisión técnica nueva |
| `docs/ROADMAP.md` | Olas de entrega y dependencias | Cambia el plan o las fases |
| `docs/TASKS.md` | El único backlog de tareas del proyecto | Al crear, avanzar o cerrar una tarea |
| `docs/STATUS.md` | Estado presente, entorno, aprobaciones vigentes y siguiente paso (máx. 80 líneas) | En cada sesión de trabajo |
| `docs/ops/<tema>.md` | Runbooks operativos (`LOCAL.md`, `PERFORMANCE.md`) | Cambia la operación, build o métricas |
| `docs/reference/<tema>.md` | Referencia viva (`TAURI_COMMANDS.md`, `THEMES_AND_STYLES.md`, `SHORTCUTS_AND_MODES.md`) | Cambia un contrato, tema o atajo |

**Prohibido:**

- reportes de implementación sueltos en la raíz o en `/docs`;
- un archivo por tarea;
- un segundo backlog, status, roadmap o changelog;
- copias o resúmenes redundantes de otro documento;
- carpetas `archive/` (el historial vive en Git).

## Arquitectura y principios obligatorios

- **Raíz limpia:** El código de la aplicación vive exclusivamente dentro de [`../app`](../app). La raíz conserva únicamente `app/`, `docs/`, `README.md`, `.gitignore` y `.git/`.
- **Ligereza primero:** Mantener el frontend en TypeScript Vanilla sin agregar frameworks pesados (React/Vue/Angular) ni bases de datos/grafos locales tipo Obsidian.
- **Carga diferida:** Editores secundarios pesados (como CodeMirror 6 en `source-editor.ts`) y fallbacks opcionales (`dompurify`, polyfills) deben cargarse bajo demanda o por detección de características.
- **Seguridad en lectura HTML:** Todo HTML renderizado desde Markdown pasa por `safeSetHTML` (`Element.prototype.setHTML` cuando existe nativamente, o `DOMPurify` con `ALLOW_ARIA_ATTR: false`, `ALLOW_DATA_ATTR: false`, `KEEP_CONTENT: false`) y nunca se inyecta con `innerHTML` sin sanitizar. Enlaces externos solo permiten esquemas seguros y se abren vía `openExternalUrl`.
- **Temas sin FOUC:** Respetar `<meta name="color-scheme">` y `localStorage` en el script inline inicial de `app/index.html`, con soporte para `system`, `light`, `dark`, `glass-dark` y `glass-light`.
- **Acceso a archivos:** Toda operación sobre el sistema de archivos pasa por los comandos Rust en `app/src-tauri/src/lib.rs`, evitando sobrescrituras accidentales en creación de archivos.

## Prohibiciones

- Usar `innerHTML` directo con contenido derivado de Markdown sin pasar por `safeSetHTML`.
- Agregar dependencias que incrementen innecesariamente el bundle inicial o requieran runtime de otro framework.
- Romper el funcionamiento en navegador estándar: `app/src/tauri-bridge.ts` debe mantener guardas `isTauriRuntime()`.
- Commitear `node_modules`, `dist`, `target` o archivos generados.

## Definition of Done

- Funcionalidad acotada y sin código duplicado ni dependencias innecesarias.
- `npm test` y `npm run build` en verde dentro de `app/`.
- `cargo test` en verde dentro de `app/src-tauri/` si se modificó Rust.
- Documentos afectados de `/docs` actualizados (`CHANGELOG.md`, `TASKS.md`, `STATUS.md` y referencia/ADR si aplica).
- Nada fuera de alcance.

## UX

- Simplicidad ante todo: abrir y escribir en segundos, sin bóvedas ni configuración obligatoria.
- Barra superior limpia con pestañas, selector rápido de los 3 modos y controles discretos.
- Panel lateral y barra de formato visibles solo cuando aportan valor al modo activo.
