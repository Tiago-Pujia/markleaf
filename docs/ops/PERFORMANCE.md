# Rendimiento y Peso de Bundle — Markleaf

Criterios y optimizaciones aplicadas para mantener a Markleaf rápido al iniciar y liviano en memoria.

## Optimizaciones implementadas

1. **Apertura por defecto en Modo Lectura:** al iniciar se renderiza inmediatamente [`ReaderView`](../../app/src/reader-view.ts) sin instanciar ningún editor complejo.
2. **Carga diferida de ambos editores:**
   - [`live-editor.ts`](../../app/src/live-editor.ts) (`@milkdown/kit` + hojas CSS de ProseMirror) se importa dinámicamente (`import('./live-editor')`) solo al entrar en **Editor en vivo** o crear un documento nuevo.
   - [`source-editor.ts`](../../app/src/source-editor.ts) (CodeMirror 6) se importa dinámicamente (`import('./source-editor')`) solo al activar **Fuente**.
3. **Sin framework UI en tiempo de ejecución:** TypeScript Vanilla manipula el DOM directamente y usa SVG inline para la marca en `index.html`, eliminando saltos visuales y peticiones extra al abrir.
4. **Resaltado selectivo (`highlight.js/lib/common`):** empaqueta ~35 lenguajes comunes en lugar de ~190.
5. **Carga condicional de sanitizador y polyfills:** `DOMPurify`, `invokers-polyfill` y `@oddbird/popover-polyfill` solo se cargan si el WebView carece de soporte nativo.
6. **Escaneo acotado de carpetas (`list_folder_tree`):** omite `.git`, `node_modules`, `target`, `dist`, `.next`, `.venv`, ocultos y limita profundidad a 6 niveles (`MAX_TREE_DEPTH`).

---

## Medición de build frontend (`npm run build`)

Resultados observados tras las optimizaciones (Vite):
- Chunk inicial (`index`): **~254.29 kB** minificado (**~82.18 kB** gzip), reducido desde ~2,034.57 kB (~666.38 kB gzip) al inicio.
- Chunk diferido `live-editor` (`@milkdown/kit`, solo modo Editor): **~475.91 kB** (**~144.68 kB** gzip).
- Chunk diferido `source-editor` (CodeMirror 6, solo modo Fuente): **~538.29 kB** (**~185.04 kB** gzip).
- Fallback `dompurify`: **~30.01 kB** (**~11.98 kB** gzip).
- Polyfills condicionales: `popover` **~10.94 kB** y `invokers-polyfill` **~5.32 kB**.
