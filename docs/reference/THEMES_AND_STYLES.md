# Temas, Estilos y Seguridad DOM — Markleaf

Referencia técnica del sistema visual en [`app/src/styles/`](../../app/src/styles/), [`app/src/theme.ts`](../../app/src/theme.ts) y [`app/index.html`](../../app/index.html).

---

## Temas soportados (`ThemeMode`)

| Valor (`data-theme`) | `<meta name="color-scheme">` | Descripción |
|---|---|---|
| `system` (sin atributo) | `light dark` | Sigue automáticamente la preferencia del sistema operativo. |
| `light` | `light` | Tema claro sólido estilo GitHub Light (`#ffffff` / `#f6f8fa`). |
| `dark` | `dark` | Tema oscuro sólido estilo GitHub Dark (`#0d1117` / `#161b22`). |
| `glass-dark` | `light` (raíz) / `dark` (`.app-shell`) | Fondo translúcido oscuro (`rgba(14, 18, 26, var(--glass-alpha))`) con opacidad ajustable (`35–95%`). La raíz conserva `color-scheme: light` para que WebKitGTK mantenga el lienzo transparente. |
| `glass-light` | `light` | Fondo translúcido claro (`rgba(249, 251, 254, var(--glass-alpha))`) con opacidad ajustable (`35–95%`). |

### Prevención de FOUC y persistencia
- Claves en `localStorage`: `markleaf-theme`, `color-scheme`, `markleaf-font-family`, `markleaf-font-size`, `markleaf-doc-width`, `markleaf-glass-opacity`.
- Un script inline síncrono inmediatamente después de `<meta name="color-scheme">` aplica el estado guardado antes del primer renderizado.
- Al volver a `system`, se eliminan `markleaf-theme` y `color-scheme` de `localStorage`; los eventos `storage` y `prefers-color-scheme` (`change`) mantienen sincronizadas las preferencias sin borrar valores explícitos cuando coinciden con el SO.

---

## Tipografía y layout

- **Fuentes (`FontFamily`):** `sans` (`--font-sans`), `serif` (`--font-serif`), `mono` (`--font-mono`).
- **Tamaño de texto:** rango `13–22 px` (`--doc-font-size`, por defecto `16px`).
- **Ancho de lectura (`--doc-max-width`):** barra deslizante continua `580–1280 px` (paso `20 px`, por defecto `760px`).
- **Opacidad (`--glass-alpha`):** barra deslizante `35–95%` (visible en temas `glass-dark` y `glass-light`, por defecto `62%`).
- **Scrollbars (`.scroller`):** usa `scrollbar-color` y `scrollbar-width: thin`, con fallback WebKit en `@supports not (scrollbar-color: auto)`.
- **Popover de apariencia (`#appearance-popover`):** controlado declarativamente mediante `commandfor` / `command="toggle-popover"` con fallback CSS `[popover]:is(:popover-open, .\:popover-open)`.

---

## Sanitización en Modo Lectura (`safeSetHTML`)

1. Intenta usar `Element.prototype.setHTML` nativo con lista blanca estricta de elementos (`SAFE_ELEMENTS`) y atributos (`SAFE_ATTRIBUTES`).
2. Si el WebView no soporta `setHTML`, carga `dompurify` de forma diferida con `ALLOW_ARIA_ATTR: false`, `ALLOW_DATA_ATTR: false`, `KEEP_CONTENT: false` y `#text`.
3. `renderMarkdownToHtml` restringe esquemas `href` a `https:`, `http:`, `mailto:`, `#`, `/` o `.`, reemplazando cualquier otro esquema (como `javascript:`) por `#`.
4. Los botones **Copiar** en bloques de código se crean vía `document.createElement` después de sanitizar el HTML.
