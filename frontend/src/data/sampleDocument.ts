export const SAMPLE_DOCUMENT = `\\documentclass[11pt,a4paper]{article}
\\usepackage{amsmath, amssymb}

\\title{Documento de Prueba en LaTeX}
\\author{LaTeX Studio}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{Introducción}
Este documento de ejemplo se compila directamente con Tectonic y se visualiza en tiempo real en el panel derecho. Puedes modificar el código fuente en el editor y pulsar \\texttt{Ctrl+Enter} para recompilar.

\\section{Expresiones Matemáticas}
La identidad de Euler relaciona cinco constantes fundamentales de las matemáticas:
\\[
  e^{i\\pi} + 1 = 0
\\]

Asimismo, la integral gaussiana clásica tiene un valor exacto bien conocido:
\\[
  \\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}
\\]

\\section{Características Principales}
\\begin{itemize}
  \\item Edición fluida con números de línea y resaltado de línea activa.
  \\item Compilación rápida mediante atajo de teclado o botón superior.
  \\item Visor PDF integrado con control de zoom y renderizado nítido.
\\end{itemize}

\\end{document}
`;
