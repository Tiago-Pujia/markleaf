# Markleaf

Lector y editor Markdown multiplataforma, liviano y sin distracciones, construido con **Tauri v2**, **TypeScript**, **Milkdown (GFM)**, **Marked + Highlight.js** y **CodeMirror 6**.

El código fuente de la aplicación vive en [`./app`](./app) y la documentación del proyecto en [`./docs`](./docs/README.md).

## Características principales

- **Tres modos combinados**:
  - **Lectura (`Ctrl+1`)**: renderizado limpio estilo GitHub (GFM), tablas, alertas (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), bloques de código con botón de copia y listas de tareas interactivas.
  - **Editor en vivo (`Ctrl+2`)**: edición WYSIWYG fluida estilo MarkText con atajos Markdown en tiempo real y barra rápida de formato.
  - **Fuente (`Ctrl+3`)**: editor Markdown puro con CodeMirror 6, resaltado de sintaxis y números de línea.
- **Estética personalizable**:
  - Temas **Sistema**, **Claro**, **Oscuro**, **Transparente Oscuro** y **Transparente Claro**.
  - Tipografía **Sans**, **Serif** o **Mono**, tamaño ajustable (`13–22 px`), ancho cómodo/ancho y **Modo Zen (`Ctrl+Shift+Z`)**.
- **Navegación simple**:
  - Pestañas múltiples en la barra superior.
  - Panel lateral opcional (`Ctrl+\`) con árbol de archivos de carpeta y esquema de encabezados en vivo.
  - Arrastrar y soltar archivos `.md` y apertura desde línea de comandos.

## Desarrollo

```bash
cd app
npm install
npm run tauri dev
```

## Pruebas y compilación

```bash
cd app
npm test
npm run build
cd src-tauri && cargo test
```

Para generar el instalador / binario nativo:

```bash
cd app
npm run tauri build
```
