export const WELCOME_MARKDOWN = `# Bienvenido a Markleaf

Un lector y editor Markdown **liviano, limpio y multiplataforma**, pensado para escribir sin fricción como en **MarkText** y leer con la claridad de **GitHub**.

## Tres modos combinados

Podés cambiar al instante desde la barra superior o con atajos:

- **Lectura** (\`Ctrl+1\`): vista limpia estilo GitHub con alertas, bloques de código copiables y listas interactivas.
- **Editor** (\`Ctrl+2\`): edición en vivo estilo MarkText (escribís \`#\`, \`**negrita**\`, \`- [ ]\` o tablas y se renderizan al instante).
- **Fuente** (\`Ctrl+3\`): editor Markdown puro con resaltado de sintaxis y números de línea.

> [!TIP]
> Tocá el ícono de sol en la esquina superior derecha para alternar entre tema **Claro**, **Oscuro**, **Transparente Oscuro** o **Transparente Claro**, además de tipografía Sans / Serif / Mono.

## Lista de tareas (GFM)

- [x] Pestañas múltiples en la barra superior
- [x] Panel lateral opcional con archivos de carpeta y esquema del documento (\`Ctrl+\\\`)
- [x] Soporte para arrastrar y soltar archivos \`.md\`
- [ ] Escribí tus propias notas o abrí una carpeta existente

## Ejemplo de código y tabla

\`\`\`typescript
function saludar(nombre: string): string {
  return \`Hola, \${nombre}. Listo para escribir.\`;
}
\`\`\`

| Atajo | Acción |
| :--- | :--- |
| \`Ctrl+N\` | Nueva pestaña |
| \`Ctrl+O\` | Abrir archivo |
| \`Ctrl+Shift+O\` | Abrir carpeta en panel lateral |
| \`Ctrl+S\` | Guardar documento |
| \`Ctrl+\\\` | Mostrar u ocultar panel lateral |
| \`Ctrl+Shift+Z\` | Modo Zen (sin distracciones) |
`;
