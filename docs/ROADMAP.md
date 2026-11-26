# Roadmap — Markleaf

Qué falta construir, en qué orden y por qué. El detalle de cada ítem vive en [TASKS.md](TASKS.md) y la definición de producto en [PRODUCT_MASTER.md](PRODUCT_MASTER.md).

## Dónde estamos (2026-11-26)

- **Núcleo funcional listo en `./app`:** lector GFM estilo GitHub, editor WYSIWYG en vivo estilo MarkText y editor de código fuente con CodeMirror 6 bajo demanda.
- **Shell nativo Tauri v2:** ventana sin bordes con soporte transparente, comandos Rust para lectura/escritura/árbol de carpeta/CLI y diálogos nativos.
- **Estética personalizable:** temas `system`, `light`, `dark`, `glass-dark` y `glass-light`, tipografía ajustable, Modo Zen, pestañas múltiples y panel lateral colapsable.
- **Documentación y repo ordenados:** código aislado en `./app`, raíz limpia y documentación estructurada en `./docs`.

## Olas de entrega

```text
Ola 1: MVP & Estructura (HECHA) ──► Ola 2: Validación Nativa & UX Diario ──► Ola 3: Distribución Multiplataforma
```

| Ola | Objetivo | Tareas clave | Sale cuando |
|---|---|---|---|
| **Ola 1 — MVP & Estructura** | Base liviana funcional, 3 modos, temas y docs | `CORE-MVP-001`, `REPO-CLEAN-001`, `DOCS-INIT-001` (DONE) | Compilación limpia, tests frontend/Rust en verde y repo ordenado |
| **Ola 2 — Validación Nativa & UX Diario** | Experiencia diaria pulida sin fricciones | `E2E-TAURI-001`, `FEAT-FIND-001`, `FEAT-RECENT-001`, `FEAT-CLOSE-GUARD-001` | Probado en `tauri dev` con búsqueda `Ctrl+F`, recientes y aviso al cerrar con cambios |
| **Ola 3 — Distribución Multiplataforma** | Binarios livianos instalables | `PKG-BUILD-001`, `FEAT-IMAGES-001`, `FEAT-EXPORT-001` | Releases generados y verificados (AppImage/deb, exe/msi o dmg) dentro del presupuesto liviano |
