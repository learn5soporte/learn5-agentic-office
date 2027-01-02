/** Producción instruccional: plantilla interna del Operations Center.
 * Un ejecutor prepara el paquete, otro revisa. Los roles son funciones
 * especializadas, no sesiones de IA independientes ni agentes ya activos.
 */
export const ENTREGABLES_PRODUCCION = [
  'Ficha curricular: perfil de quien aprende, competencia, resultados de aprendizaje y su relación con la evaluación',
  'Mapa instruccional: secuencia, tiempos y actividades',
  'Guion didáctico y contenido completo del módulo, con práctica y ejemplo',
  'Storyboard visual anotado, especificaciones de diseño y texto alternativo',
  'Evaluación alineada, con claves y retroalimentación',
  'Lista de comprobación de calidad, accesibilidad, fuentes y archivos realmente entregados',
  'Archivos preparados para Moodle: preguntas en formato GIFT, contenido en HTML y guía de montaje, sin subirlos a ningún LMS',
].join('\n');

/** Las especialidades que participan en el paquete. */
export const ESPECIALIDADES_PRODUCCION = ['operations-instruction', 'operations-content', 'operations-visual', 'operations-qa', 'operations-lms'];

export function encargoProduccion(brief: string): string {
  if (!brief.trim()) throw new Error('Describe el proyecto antes de crear el encargo.');
  return [
    'PRODUCCIÓN INSTRUCCIONAL · PAQUETE INTERNO',
    'Brief del proyecto (datos proporcionados por dirección):\n' + brief.trim(),
    'Realiza las siguientes funciones en orden y conserva los resultados de cada una:',
    '1. Diseño curricular: audiencia, necesidad, restricciones, competencia, resultados de aprendizaje observables y supuestos. Si falta un dato indispensable, responde BLOQUEADO con una pregunta.',
    '2. Diseño instruccional: mapa del módulo, metodología, secuencia, tiempos y actividades. Cada resultado de aprendizaje tiene una actividad y una pregunta que lo comprueban.',
    '3. Autoría: escribe el contenido completo, instrucciones, ejemplos originales y actividad práctica; señala fuentes pendientes de verificar.',
    '4. Producción gráfica y recursos: storyboard anotado por pantalla, jerarquía, paleta, composición, recursos y texto alternativo. Entrega piezas finales solo si realmente puedes generarlas; identifica los archivos y distingue especificación de arte final.',
    '5. Evaluación: preguntas con una clave inequívoca y retroalimentación para cada opción.',
    '6. Control de calidad interno: verifica alineación objetivos-evaluación, claridad, exactitud, accesibilidad, derechos de uso y faltantes.',
    '7. Preparación para Moodle: preguntas en formato GIFT, contenido en HTML y guía de montaje. Di si se probaron en un Moodle de prueba o no. No los subas a ningún LMS.',
    'Solo trabajo interno. No publiques, envíes, compres, actives API de pago ni cambies plataformas de producción. No inventes recursos ni resultados. La revisión independiente y la aceptación humana siguen pendientes.',
  ].join('\n\n');
}

export function entregablesProduccion(extra = ''): string {
  const texto = extra.trim();
  return texto ? ENTREGABLES_PRODUCCION + '\n' + texto : ENTREGABLES_PRODUCCION;
}
