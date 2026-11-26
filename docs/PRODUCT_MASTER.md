# Producto — Markleaf

> **Qué es este documento.** Define la visión, alcance vigente y principios de diseño de **Markleaf**. Las tareas viven en [TASKS](TASKS.md) y la arquitectura técnica en [ARCHITECTURE](ARCHITECTURE.md).

## Visión y North Star

Un lector y editor Markdown multiplataforma **liviano, rápido y sencillo**: abrir cualquier archivo o carpeta `.md` en milisegundos, leer con la claridad tipográfica de **GitHub** y editar en vivo de forma fluida como **MarkText**, sin la complejidad ni sobrecarga de bóvedas, grafos de conocimiento ni tiendas de plugins estilo Obsidian.

**Principio rector:** abrir, leer y escribir desde el primer segundo, con estética limpia (clara, oscura y transparente) y foco total en el documento.

---

## Alcance vigente (2026-11-26)

| Capacidad | Estado actual | Detalle |
|---|---|---|
| **Tres modos combinados** | Implementado | **Lectura** (GFM estilo GitHub), **Editor en vivo** (WYSIWYG estilo MarkText) y **Fuente** (CodeMirror 6), con sincronización instantánea entre modos. |
| **Estética y temas** | Implementado | Temas **Sistema**, **Claro**, **Oscuro**, **Transparente Oscuro** y **Transparente Claro** (`backdrop-filter: blur` sobre ventana transparente), tipografía Sans/Serif/Mono, tamaño (`13–22 px`), ancho cómodo/ancho y **Modo Zen**. |
| **Pestañas múltiples** | Implementado | Barra superior integrada con pestañas horizontales en una sola fila, indicador de cambios sin guardar y atajos de cierre/creación. |
| **Panel lateral opcional** | Implementado | Colapsable (`Ctrl+\`), con dos vistas: **Archivos** (explorador de carpeta filtrando `.md`/`.markdown`/`.mdx`/`.txt` + alta de archivos) y **Esquema** (Tabla de Contenidos en vivo con salto directo en los 3 modos). |
| **Markdown GFM completo** | Implementado | Tablas, listas de tareas interactivas, citas, separadores, resaltado de sintaxis en bloques de código con botón **Copiar** y **GitHub Alerts** (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`). |
| **Integración de escritorio** | Implementado | Diálogos nativos Abrir/Guardar/Carpeta, arrastrar y soltar archivos `.md`, argumentos CLI (`get_cli_startup`) y apertura de enlaces externos en navegador del sistema. |

### Fuera de alcance (por diseño)

Para preservar ligereza, simplicidad y bajo consumo de recursos, Markleaf **no** busca convertirse en:
- un gestor de bases de conocimiento con grafo de nodos o backlinks tipo Obsidian;
- un ecosistema de plugins de terceros ni scripting arbitrario;
- una base de datos indexada o servicio de sincronización en la nube propio.

---

## Principios UX

1. **Simple por defecto:** Al iniciar sin argumentos abre una guía breve editable sin pedir crear proyectos ni bóvedas.
2. **Estética limpia y adaptable:** Controles discretos en barra superior y popover de apariencia; Modo Zen oculta paneles y barra de estado.
3. **Respeto al archivo plano:** El `.md` en disco es la única fuente de verdad; sin archivos ocultos de metadatos dentro de las carpetas del usuario.
