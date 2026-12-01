export const WELCOME_MARKDOWN = `# Bienvenido a Markleaf :sparkles:

![Logo de Markleaf](/icon.svg)

Un lector y editor Markdown **liviano, limpio y multiplataforma**, pensado para escribir sin fricción como en **MarkText** y leer con la fidelidad visual de **GitHub**[^1].

> [!NOTE]
> Abrí archivos individuales o carpetas completas en segundos: sin bóvedas obligatorias, sin bases de datos ocultas y guardando directamente tus \`.md\` en disco.

## Tres modos de trabajo

Podés cambiar al instante desde la barra superior o con el teclado:

- **Lectura** (<kbd>Ctrl</kbd>+<kbd>1</kbd>): vista limpia estilo GitHub con alertas, notas al pie, bloques de código copiables, enlaces entre documentos y listas interactivas.
- **Editor** (<kbd>Ctrl</kbd>+<kbd>2</kbd>): edición visual en vivo estilo MarkText (escribís \`#\`, \`**negrita**\`, \`- [ ]\`, \`![alt](ruta)\` o tablas y toman formato al instante).
- **Fuente** (<kbd>Ctrl</kbd>+<kbd>3</kbd>): editor Markdown puro con resaltado de sintaxis y números de línea.

> [!TIP]
> Tocá el ícono de sol en la esquina superior derecha para alternar entre tema **Claro**, **Oscuro**, **Transparente Oscuro** o **Transparente Claro** (con control de opacidad), además de elegir tipografía **Sans / Serif / Mono**, tamaño y ancho de lectura.

## Sintaxis estilo GitHub en acción

### Formato de texto y tipografía

Podés combinar **negrita**, *cursiva*, ***negrita y cursiva***, ~~tachado~~, \`código en línea\`, <mark>texto resaltado</mark>, subíndices y superíndices como H<sub>2</sub>O o 2<sup>10</sup> = 1024, combinaciones de teclas como <kbd>Ctrl</kbd>+<kbd>S</kbd> y emojis por shortcode como :rocket:, :bulb:, :white_check_mark: o :tada:.

### Imágenes locales y remotas

Usá la sintaxis estándar \`![alt](ruta)\` tanto en **Lectura** como en **Editor**:

- **Rutas relativas al documento abierto:** \`./imagenes/captura.png\` o \`../assets/diagrama.svg\`
- **Rutas del sistema o URI:** \`/ruta/absoluta/foto.jpg\`, \`~/Imágenes/foto.png\` o \`file:///...\`
- **Imágenes en línea:** cualquier URL \`https://...\`
- **Inserción rápida:** usá el botón **Imagen** en la barra del modo **Editor** o arrastrá archivos de imagen directo a la ventana.

\`\`\`markdown
![Logo de Markleaf](/icon.svg)
![Captura del proyecto](./imagenes/captura.png)
\`\`\`

### Enlaces, navegación y notas al pie

- **Saltos dentro del documento:** un enlace como [Ir a los atajos de teclado](#atajos-de-teclado) te lleva directo a esa sección.
- **Enlaces entre archivos:** una referencia relativa como \`[Ver guía](./guia.md#instalacion)\` abre el archivo destino en una pestaña nueva y salta al encabezado indicado.
- **Notas al pie automáticas:** agregá referencias numeradas en el texto[^2] y definilas al final para navegar entre el contenido y el pie con \`↩\`.

### Citas y bloques desplegables

> «La simplicidad es la máxima sofisticación.» — *Un buen documento Markdown se lee igual de bien en texto plano que renderizado.*

<details>
<summary>Flujo recomendado para trabajar con carpetas de documentación</summary>

1. Presioná <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> para abrir la carpeta raíz de tu proyecto en el panel lateral.
2. Usá la pestaña **Archivos** para navegar entre documentos \`.md\` y la pestaña **Esquema** para saltar por sus encabezados.
3. Guardá tus imágenes en una subcarpeta (por ejemplo \`./imagenes/\`) para que los enlaces relativos sigan funcionando al compartir el repositorio en GitHub.

</details>

## Lista de tareas interactiva

Podés tildar o destildar cada ítem directamente desde el modo **Lectura**:

- [x] Pestañas múltiples y apertura por línea de comandos o arrastrando archivos
- [x] Panel lateral con árbol de carpetas y esquema en vivo (<kbd>Ctrl</kbd>+<kbd>\\</kbd>)
- [x] Imágenes locales y remotas en Lectura y Editor
- [x] Notas al pie, bloques desplegables, shortcodes \`:emoji:\` y enlaces entre \`.md\`
- [ ] Escribí tus propias notas o abrí una carpeta existente para empezar

## Código con resaltado y copia rápida

\`\`\`typescript
interface Nota {
  titulo: string;
  etiquetas: string[];
}

export function resumir(nota: Nota): string {
  return \`\${nota.titulo} (\${nota.etiquetas.join(', ')})\`;
}
\`\`\`

## Atajos de teclado

| Atajo | Acción |
| :--- | :--- |
| <kbd>Ctrl</kbd> + <kbd>N</kbd> | Nueva pestaña en blanco |
| <kbd>Ctrl</kbd> + <kbd>O</kbd> | Abrir archivo Markdown |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>O</kbd> | Abrir carpeta en el panel lateral |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Guardar documento |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> | Guardar como… |
| <kbd>Ctrl</kbd> + <kbd>W</kbd> | Cerrar pestaña activa |
| <kbd>Ctrl</kbd> + <kbd>1</kbd> / <kbd>2</kbd> / <kbd>3</kbd> | Cambiar entre Lectura, Editor y Fuente |
| <kbd>Ctrl</kbd> + <kbd>\\</kbd> | Mostrar u ocultar panel lateral |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> | Activar o salir del Modo Zen (también <kbd>Esc</kbd>) |

[^1]: El modo **Lectura** sigue la sintaxis de *GitHub Flavored Markdown* (tablas, tareas, alertas, notas al pie y HTML seguro).
[^2]: Podés usar identificadores numéricos (\`[^1]\`) o con nombre (\`[^nota]\`); Markleaf los numera automáticamente según su orden de aparición.
`;
