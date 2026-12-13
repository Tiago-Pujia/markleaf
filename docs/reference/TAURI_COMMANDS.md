# Contratos IPC Tauri — Markleaf

Referencia de los comandos expuestos por [`app/src-tauri/src/lib.rs`](../../app/src-tauri/src/lib.rs) y consumidos desde [`app/src/tauri-bridge.ts`](../../app/src/tauri-bridge.ts).

---

## Comandos Rust (`invoke_handler`)

| Comando | Entrada | Salida (`Result` / JSON) | Comportamiento |
|---|---|---|---|
| `read_markdown_file` | `{ path: string }` | `string` (UTF-8) | Lee el archivo indicado o devuelve error legible si falla la lectura. |
| `file_exists` | `{ path: string }` | `bool` | Indica si `path` existe actualmente como archivo regular en disco. |
| `set_watched_files` | `{ paths: string[] }` | `void` | Sincroniza la lista de archivos abiertos vigilados mediante sus directorios padre (soporta guardados atómicos por renombre). |
| `set_watched_folder` | `{ root: string \| null }` | `void` | Vigila la carpeta abierta en el panel lateral hasta `MAX_TREE_DEPTH = 6`, omitiendo ocultos y `SKIP_DIRS`. |
| `resolve_local_markdown_path` | `{ target: string, basePath: string \| null }` | `string` | Resuelve enlaces locales relativos o absolutos hacia archivos `.md`/`.markdown`/`.mdx`/`.txt` existentes para abrirlos en pestaña desde Lectura. |
| `read_local_image` | `{ src: string, basePath: string \| null }` | `Response` (`ArrayBuffer` binario) | Resuelve rutas locales relativas a `basePath`, absolutas, `~/` y `file://` (con decodificación `%XX`), valida extensión de imagen soportada y tamaño máximo (`25 MB`) y devuelve los bytes crudos. |
| `write_markdown_file` | `{ path: string, content: string }` | `void` | Crea directorios padre si faltan y escribe el contenido completo al archivo. |
| `create_markdown_file` | `{ path: string }` | `void` | Crea un archivo vacío; falla si `path` ya existe para evitar sobrescrituras. |
| `list_folder_tree` | `{ root: string }` | `TreeNode[]` | Valida que `root` sea directorio y escanea recursivamente hasta `MAX_TREE_DEPTH = 6`, omitiendo ocultos y `SKIP_DIRS`, filtrando extensiones `md`, `markdown`, `mdx`, `txt`. |
| `get_cli_startup` | `()` | `CliStartup` | Parsea argumentos CLI iniciales (soportando URIs `file://` y canonización) y vacía cualquier payload de segunda instancia recibido antes de quedar listo el frontend. |
| `set_window_glass` | `{ mode: string }` | `void` | Garantiza fondo RGBA transparente en el WebView y aplica o limpia efectos nativos de desenfoque (`Acrylic` en Windows, `HudWindow` en macOS) según el tema elegido. |

---

## Estructuras serializadas (`camelCase`)

```ts
export interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
}

export interface CliStartup {
  files: string[];
  folder: string | null;
}

export interface FsWatchEvent {
  changedFiles: string[];
  changedImages: string[];
  folderChanged: boolean;
}
```

---

## Eventos emitidos (Rust → Frontend)

- `fs-watch-event`: emite `FsWatchEvent` debounced (120 ms inactivo / 350 ms máx.) cuando cambian archivos vigilados, imágenes locales en directorios vigilados o la estructura de `folderRoot`.
- `single-instance-open`: emitido por `tauri-plugin-single-instance` con `CliStartup` (archivos resueltos contra `cwd` del segundo proceso o `file://`, más primera carpeta) mientras enfoca la ventana `"main"` existente. Si llega antes de `get_cli_startup`, se encola hasta ese llamado.

---

## Permisos configurados (`capabilities/default.json`)

- `core:default`, `opener:default`, `dialog:default`
- Controles de ventana sin bordes: `core:window:allow-start-dragging`, `core:window:allow-minimize`, `core:window:allow-toggle-maximize`, `core:window:allow-close`, `core:window:allow-is-maximized`
