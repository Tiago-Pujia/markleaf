# Guía de Documentación — Markleaf

Bienvenido a la carpeta de documentación (`/docs`) de **Markleaf**, el lector y editor Markdown multiplataforma y liviano. Este documento funciona como mapa y guía rápida para entender cómo está organizada la documentación, qué propósito tiene cada archivo y cuándo actualizarlo.

---

## Mapa Rápido de la Documentación

```text
docs/
├── README.md            <- Esta guía de navegación
├── AGENTS.md            <- Reglas canónicas obligatorias (arquitectura, DoD, agentes)
├── GIT_WORKFLOW.md      <- Estrategia de ramas (main / dev / feat/*) y reglas para IA
├── PRODUCT_MASTER.md    <- Visión funcional, UX y alcance del producto
├── ARCHITECTURE.md      <- Arquitectura técnica de app/ (Tauri v2 + TypeScript)
├── STATUS.md            <- Estado actual, entorno, decisiones vigentes y siguiente paso
├── TASKS.md             <- Backlog técnico único (TODO / READY / IN_PROGRESS / BLOCKED / DONE)
├── ROADMAP.md           <- Plan de olas y dependencias
├── CHANGELOG.md         <- Historial cronológico de cambios
├── adr/                 <- Architecture Decision Records (decisiones inmutables)
├── ops/                 <- Runbooks operativos (entorno local, build, rendimiento)
└── reference/           <- Contratos Tauri, temas CSS, atajos y modos
```

---

## Archivos Principales (en la raíz de `/docs`)

| Archivo | ¿De qué trata? | ¿Cuándo consultarlo o actualizarlo? |
|---|---|---|
| [`AGENTS.md`](AGENTS.md) | **Fuente canónica de reglas** para desarrolladores y agentes de IA. Define estructura documental, reglas de arquitectura, prohibiciones y Definition of Done. | Al iniciar cualquier tarea o cuando cambie una regla o convención del repositorio. |
| [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md) | **Estrategia oficial de Git.** Establece el uso de ramas `main`, `dev` y ramas de trabajo `<tipo>/<descripcion>`, más Conventional Commits. | Al crear ramas, preparar commits o integrar cambios. |
| [`PRODUCT_MASTER.md`](PRODUCT_MASTER.md) | **Visión y alcance del producto.** Define principios de simplicidad, modos combinados (Lectura / Editor en vivo / Fuente), estética y qué queda fuera de alcance. | Al diseñar o evaluar nuevas funcionalidades de producto. |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | **Arquitectura técnica.** Explica las piezas de `./app` (backend Rust Tauri v2, módulos TypeScript, sanitización HTML, carga diferida) e enlaza a los ADRs. | Al modificar módulos, comandos Rust, seguridad o dependencias principales. |
| [`STATUS.md`](STATUS.md) | **Situación actual.** Resume el presente del proyecto, aprobaciones vigentes y siguiente acción recomendada (máx. 80 líneas). | Al comenzar o cerrar una sesión de trabajo. |
| [`TASKS.md`](TASKS.md) | **Backlog único.** Catálogo de tareas técnicas y funcionales con su estado y criterios de aceptación. | Al tomar, actualizar o completar una tarea. |
| [`ROADMAP.md`](ROADMAP.md) | **Plan de olas.** Secuencia de hitos desde el MVP hasta el empaquetado multiplataforma. | Al planificar nuevas iteraciones o dependencias entre hitos. |
| [`CHANGELOG.md`](CHANGELOG.md) | **Registro de cambios.** Historial cronológico con una línea por cada cambio relevante. | En cada cambio o merge que modifique el comportamiento o estructura del proyecto. |

---

## Carpetas y Subdirectorios

### 1. [`adr/`](adr/) — Architecture Decision Records
Registro numerado de decisiones técnicas clave del proyecto:
- [`ADR-001`](adr/ADR-001-tauri-v2-y-frontend-sin-framework.md): Tauri v2 + TypeScript Vanilla sin framework UI pesado.
- [`ADR-002`](adr/ADR-002-motor-combinado-lectura-editor-y-fuente.md): Motor combinado de Lectura (`marked`), Editor en vivo (`@milkdown/kit`) y Fuente (`CodeMirror 6` bajo demanda).
- [`ADR-003`](adr/ADR-003-temas-claro-oscuro-y-transparente.md): Ventana sin bordes transparente + temas `system`, `light`, `dark`, `glass-dark` y `glass-light` sin FOUC.
- [`ADR-004`](adr/ADR-004-comandos-rust-propios-sobre-fs-plugin.md): Comandos Rust nativos propios para lectura/escritura/árbol de carpetas y argumentos CLI.

### 2. [`ops/`](ops/) — Guías Operativas y Runbooks
- [`LOCAL.md`](ops/LOCAL.md): Requisitos del sistema, ejecución en desarrollo, pruebas unitarias y compilación de binarios.
- [`PERFORMANCE.md`](ops/PERFORMANCE.md): Presupuestos de peso y optimizaciones aplicadas (code-splitting, carga diferida, `highlight.js/lib/common`).

### 3. [`reference/`](reference/) — Contratos y Referencia Técnica
- [`TAURI_COMMANDS.md`](reference/TAURI_COMMANDS.md): Contratos IPC entre `app/src-tauri/src/lib.rs` y `app/src/tauri-bridge.ts`.
- [`THEMES_AND_STYLES.md`](reference/THEMES_AND_STYLES.md): Sistema de tokens CSS, scrollbars, popovers accesibles y sanitización HTML.
- [`SHORTCUTS_AND_MODES.md`](reference/SHORTCUTS_AND_MODES.md): Atajos de teclado, modos de visualización y soporte GFM/GitHub Alerts.

---

## Reglas de Mantenimiento de la Documentación

1. **Raíz limpia:** No dejar notas sueltas, reportes temporales ni código en la raíz del repositorio; la aplicación vive en [`../app`](../app) y toda documentación vive en `/docs`.
2. **Actualización continua:** Todo cambio de comportamiento, arquitectura o contrato actualiza en el mismo commit el documento afectado y suma una entrada en [`CHANGELOG.md`](CHANGELOG.md).
3. **Fuente única:** No duplicar backlogs, estados ni changelogs fuera de sus archivos canónicos.
