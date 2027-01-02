/** Producción instruccional: plantilla interna del Operations Center.
 * Un ejecutor prepara el paquete, otro revisa. Los roles son funciones
 * especializadas, no sesiones de IA independientes ni agentes ya activos.
 */
export const ENTREGABLES_PRODUCCION = [
  'Mapa instruccional: audiencia, objetivos medibles y secuencia',
  'Guion didáctico y contenido completo del módulo',
  'Storyboard visual anotado y especificaciones de diseño',
  'Actividad práctica, evaluación alineada y retroalimentación',
  'Checklist de calidad, accesibilidad, fuentes y archivos realmente entregados',
].join('\n');

export function encargoProduccion(brief: string): string {
  if (!brief.trim()) throw new Error('Describe el proyecto antes de crear el encargo.');
  return [
    'PRODUCCIÓN INSTRUCCIONAL · PAQUETE INTERNO',
    'Brief del proyecto (datos proporcionados por dirección):\n' + brief.trim(),
    'Realiza las siguientes funciones en orden y conserva los resultados de cada una:',
    '1. Análisis: audiencia, necesidad, restricciones, objetivos medibles y supuestos. Si falta un dato indispensable, responde BLOQUEADO con una pregunta.',
    '2. Diseño instruccional: mapa del módulo, metodología, secuencia, tiempos tentativos, actividad y evaluación alineada.',
    '3. Autoría: escribe el contenido completo, instrucciones, ejemplos originales, preguntas y retroalimentación; señala fuentes pendientes de verificar.',
    '4. Diseño gráfico: storyboard anotado por pantalla, jerarquía, paleta, composición, recursos y texto alternativo. Entrega piezas finales solo si realmente puedes generarlas; identifica los archivos y distingue especificación de arte final.',
    '5. Control de calidad interno: verifica alineación objetivos-evaluación, claridad, exactitud, accesibilidad, derechos de uso y faltantes. Entrega el paquete con versiones y enlaces a archivos reales.',
    'Solo trabajo interno. No publiques, envíes, compres, actives API de pago ni cambies plataformas de producción. No inventes recursos ni resultados. La revisión independiente y la aceptación humana siguen pendientes.',
  ].join('\n\n');
}

export function entregablesProduccion(extra = ''): string {
  const texto = extra.trim();
  return texto ? ENTREGABLES_PRODUCCION + '\n' + texto : ENTREGABLES_PRODUCCION;
}
