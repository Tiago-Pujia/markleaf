# Operación Local y Build — Markleaf

Guía para levantar, probar y compilar Markleaf en desarrollo local desde [`../../app`](../../app).

## Prerrequisitos del sistema

Verificados en el entorno Linux actual:
- **Node.js** (`v24.22.3` o compatible LTS) y `npm`
- **Rust / Cargo** (`1.99.1`)
- **Dependencias nativas Linux para Tauri v2:** `webkit2gtk-4.1` (`2.54.3` / compatible `2.52+`), `gtk+-3.0` (`3.24.52`) y `pkg-config`

En Windows se requiere WebView2 y MSVC Build Tools; en macOS, Xcode Command Line Tools.

---

## Comandos principales (desde `app/`)

```bash
cd app

# Instalar dependencias JS
npm install

# Ejecutar aplicación de escritorio en modo desarrollo (Vite + Tauri)
npm run tauri dev

# Ejecutar solo la interfaz web en navegador (sin shell nativo)
npm run dev
```

---

## Pruebas y verificación

```bash
# Pruebas unitarias frontend (Vitest + jsdom)
cd app
npm test

# Verificación de tipos TypeScript y bundle de producción Vite
npm run build

# Pruebas unitarias del backend Rust
cd src-tauri
cargo test
```

### Resultado de línea base actual (2026-11-26)
- `npm test`: 5/5 pruebas aprobadas (`src/markdown-utils.test.ts`).
- `npm run build`: `tsc && vite build` sin errores.
- `cargo test`: 3/3 pruebas aprobadas (`src/lib.rs`).

---

## Compilación de binario / instalador

```bash
cd app
npm run tauri build
# Solo binario release sin instaladores (asegura custom-protocol y assets embebidos):
npx tauri build --no-bundle
```

> **Importante:** No compilar el binario final con `cargo build --release` sin `tauri/custom-protocol` (o fuera de `tauri build`), ya que Tauri v2 quedaría apuntando a `devUrl` (`http://localhost:1420`) en lugar de embeber `app/dist`.

Los artefactos compilados quedan bajo `app/src-tauri/target/release/` (incluyendo `bundle/` según plataforma).

## Release multiplataforma automático (GitHub Actions)

El workflow [`.github/workflows/release.yml`](../../.github/workflows/release.yml) compila al publicar un tag `v*` (o mediante `workflow_dispatch`) y adjunta instaladores para:
- **Windows:** `.msi` y `.exe` (NSIS)
- **macOS:** `.dmg` y `.app.tar.gz` (`aarch64` Apple Silicon + `x86_64` Intel)
- **Debian / Ubuntu:** `.deb`
- **Fedora / RHEL:** `.rpm`
- **Linux universal:** `.AppImage`
- **Arch Linux:** `.pkg.tar.zst` (compilado en contenedor `archlinux:latest` con `makepkg`)
