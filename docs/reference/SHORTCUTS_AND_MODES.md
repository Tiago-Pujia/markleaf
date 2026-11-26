# Modos, Capacidades Markdown y Atajos — Markleaf

Referencia de uso de [`app/src/main.ts`](../../app/src/main.ts), [`app/src/reader-view.ts`](../../app/src/reader-view.ts) y [`app/src/live-editor.ts`](../../app/src/live-editor.ts).

---

## Modos de visualización (`ViewMode`)

| Modo | Motor | Cuándo se usa por defecto | Capacidades clave |
|---|---|---|---|
| **Lectura** (`reader`) | `marked` + `highlight.js/lib/common` + `safeSetHTML` | Al abrir un archivo existente | Tipografía GitHub, tablas, alertas (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), botón **Copiar** en código y checkboxes interactivos (`toggleTaskAtIndex`). |
| **Editor en vivo** (`live`) | `@milkdown/kit` (`commonmark` + `gfm`) | Al iniciar o crear pestaña nueva | Escritura WYSIWYG estilo MarkText (reglas de entrada `#`, `**`, `- [ ]`, tablas) + barra rápida (`H1–H3`, negrita, cursiva, tachado, código, listas, cita, bloque de código, tabla, separador). |
| **Fuente** (`source`) | CodeMirror 6 (lazy-loaded) | Al cambiar a `Fuente` | Markdown plano con resaltado de sintaxis, lenguajes dentro de bloques cercados, números de línea y línea activa. |

---

## Atajos de teclado

| Atajo (`Ctrl` / `Cmd`) | Acción |
|---|---|
| `Ctrl+1` | Cambiar a modo **Lectura** |
| `Ctrl+2` | Cambiar a modo **Editor en vivo** |
| `Ctrl+3` | Cambiar a modo **Fuente** |
| `Ctrl+N` | Nueva pestaña |
| `Ctrl+O` | Abrir archivo(s) Markdown |
| `Ctrl+Shift+O` | Abrir carpeta en el panel lateral |
| `Ctrl+S` | Guardar documento actual |
| `Ctrl+Shift+S` | Guardar como... |
| `Ctrl+W` | Cerrar pestaña actual |
| `Ctrl+\` | Mostrar u ocultar panel lateral (**Archivos** / **Esquema**) |
| `Ctrl+Shift+Z` | Alternar **Modo Zen** (`Esc` para salir) |
| `Flecha Izq / Der` (sobre pestañas) | Navegar entre pestañas abiertas |

*(Nota: dentro del modo **Editor en vivo**, `Ctrl+B` queda reservado para Negrita en Milkdown; por eso el atajo principal del panel lateral es `Ctrl+\`.)*
