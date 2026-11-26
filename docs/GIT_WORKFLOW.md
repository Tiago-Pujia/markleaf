# Flujo de Trabajo en Git (Git Workflow) — Markleaf

Este documento define el estándar de ramas y flujo de trabajo con Git para el repositorio de Markleaf, aplicable tanto a desarrolladores humanos como a asistentes de Inteligencia Artificial.

---

## 1. Estrategia de Ramas

```text
  main (Estable / Releases)  ------------------------------● (Merge Release)
                                                          /
  dev (Desarrollo)           ---●-------------------●----●-----------------
                                 \                 /
  feature/fix branch              ●---●---●-------● (Merge a dev)
```

### Rama `main` (Estable / Releases)
- Representa el estado probado, compilable y listo para empaquetar de la aplicación.
- Evitar desarrollo directo prolongado sobre `main` una vez creada `dev`; `main` recibe integraciones probadas desde `dev` (o hotfixes puntuales).

### Rama `dev` (Desarrollo)
- Rama troncal para integrar nuevas funcionalidades, correcciones y mejoras entre sesiones.
- Las ramas de tareas nacen desde `dev` y vuelven a `dev` tras pasar las verificaciones (`npm test`, `npm run build`, `cargo test`).

### Ramas de Tareas / Features
- Nomenclatura: `<tipo>/<descripcion-corta>`
  - `feat/`: Nueva funcionalidad (ej. `feat/in-doc-search`, `feat/recent-files`)
  - `fix/`: Corrección de errores (ej. `fix/milkdown-dirty-state`)
  - `docs/`: Cambios en la documentación (ej. `docs/actualizar-atajos`)
  - `refactor/`: Refactorización sin cambio de comportamiento
  - `test/`: Incorporación o mejora de pruebas
  - `chore/`: Mantenimiento, dependencias o configuración

---

## 2. Reglas para Agentes de IA

1. **Verificar rama y estado al iniciar:**
   ```bash
   git branch --show-current
   git status
   ```
   Si existe la rama `dev` en el repositorio y la rama actual es `main`, pasarse a `dev` antes de comenzar cambios nuevos (salvo que el usuario pida explícitamente trabajar sobre la rama actual).
2. **Commits atómicos y convencionales:**
   Usar [Conventional Commits](https://www.conventionalcommits.org/es/):
   `tipo(alcance opcional): descripción breve en imperativo`
   - Ejemplos: `feat(reader): add keyboard copy feedback`, `fix(tauri): preserve line endings on save`, `docs: add initial docs structure`.
3. **Verificar antes de commitear:**
   ```bash
   cd app
   npm test
   npm run build
   cd src-tauri && cargo test
   ```
4. **No commitear artefactos generados:**
   Verificar con `git status` que `app/node_modules`, `app/dist` y `app/src-tauri/target` sigan ignorados.
