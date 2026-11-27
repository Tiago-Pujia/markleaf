# ADR-003 — Temas claro, oscuro y transparente sin FOUC

- Estado: Aceptada e implementada
- Fecha: 2026-11-26
- Alcance: Estética, ventana nativa y sistema CSS (`app/index.html`, `app/src/theme.ts`, `app/src/styles/`)

## Contexto

La estética debe ser limpia y moderna, soportando tema claro, tema oscuro, seguimiento automático del sistema operativo y variantes transparentes translúcidas, sin destellos de color incorrecto al abrir la ventana.

## Decisiones

1. Configurar la ventana principal en [`tauri.conf.json`](../../app/src-tauri/tauri.conf.json) con `transparent: true`, `decorations: false` y `macOSPrivateApi: true`, aplicando `set_background_color(Some(Color(0, 0, 0, 0)))` + `set_window_glass` en Rust (`Acrylic` en Windows, `HudWindow` en macOS) y manteniendo el renderizador DMABUF por defecto en Linux (sin forzar `WEBKIT_DISABLE_DMABUF_RENDERER=1`, ya que en WebKitGTK 2.54.3 vuelve invisibles las ventanas transparentes con áreas con `overflow-y: auto`).
2. Declarar `<meta name="color-scheme" content="light dark">` en [`index.html`](../../app/index.html) seguido inmediatamente de un script inline bloqueante mínimo que sincroniza `localStorage` (`markleaf-theme`, `color-scheme`, `markleaf-font-family`) antes del primer pintado.
3. Soportar cinco modos en `ThemeMode`: `system`, `light`, `dark`, `glass-dark` y `glass-light` (con opacidad configurable `35–95%`). En `glass-dark`, mantener `:root` y `<meta name="color-scheme">` en `light` para que WebKitGTK no pinte un lienzo opaco oscuro detrás de `html`, aplicando `color-scheme: dark` en `.app-shell` y `#appearance-popover`.
4. Definir fallbacks `@media (prefers-color-scheme: dark)` junto a `:root:has(> head > meta[name="color-scheme"][content="dark|light"])` para asegurar compatibilidad total en WebKitGTK.

## Consecuencias

- El cambio de tema actualiza instantáneamente los tokens CSS, `<meta name="color-scheme">` y el tema de CodeMirror 6 (si está instanciado).
- En entornos Linux sin compositor de ventanas activo, los modos `light`, `dark` y `system` mantienen contraste sólido completo; los modos `glass-*` dependen del compositor del escritorio para mostrar transparencia real detrás de la ventana.
