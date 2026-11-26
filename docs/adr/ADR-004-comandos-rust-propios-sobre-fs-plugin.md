# ADR-004 — Comandos Rust propios para sistema de archivos y CLI

- Estado: Aceptada e implementada
- Fecha: 2026-11-26
- Alcance: Backend Tauri IPC (`app/src-tauri/src/lib.rs`, `app/src/tauri-bridge.ts`)

## Contexto

El usuario puede abrir archivos individuales desde cualquier ruta del sistema, arrastrar `.md` a la ventana, pasar rutas por línea de comandos ("Abrir con...") o explorar una carpeta arbitraria en el panel lateral.

## Decisiones

1. Usar `tauri-plugin-dialog` únicamente para mostrar selectores nativos del sistema operativo (donde el usuario elige explícitamente qué archivo o carpeta abrir/guardar) y `tauri-plugin-opener` para enlaces externos.
2. Implementar comandos Rust propios y acotados en [`lib.rs`](../../app/src-tauri/src/lib.rs): `read_markdown_file`, `write_markdown_file`, `create_markdown_file`, `list_folder_tree` y `get_cli_startup`, en lugar de habilitar permisos amplios del plugin `fs` genérico.
3. Limitar `list_folder_tree` a una profundidad máxima de `6` (`MAX_TREE_DEPTH`), omitir directorios ocultos y carpetas pesadas (`.git`, `node_modules`, `target`, `dist`, `.next`, `.venv`) y conservar únicamente directorios que contengan archivos `.md`, `.markdown`, `.mdx` o `.txt`.

## Consecuencias

- Exploración instantánea de carpetas grandes en el panel lateral sin bloquear la interfaz ni indexar binarios o dependencias.
- `create_markdown_file` falla explícitamente si el destino ya existe, evitando sobrescrituras accidentales.
- `tauri-bridge.ts` protege las llamadas de ventana/diálogo con `isTauriRuntime()` para permitir pruebas y vista previa web en Vite sin errores.
