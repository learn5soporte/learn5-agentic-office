import type { Slug, Tarea } from './types';

export interface RolOperativo {
  departamento: Exclude<Slug, 'lobby'>;
  id: string;
  nombre: string;
  entregable: string;
}

/** Catálogo funcional: cada rol se asigna a un ejecutor existente.
 * No representa modelos independientes ni indica que estén conectados.
 */
const definiciones: [RolOperativo['departamento'], string, string, string][] = [
  [
    "strategy",
    "strategy-planning",
    "Planeación estratégica",
    "Objetivos, prioridades y plan de acción con criterios medibles."
  ],
  [
    "strategy",
    "strategy-research",
    "Análisis estratégico",
    "Informe de oportunidades, riesgos y evidencia; hipótesis separadas de hechos."
  ],
  [
    "strategy",
    "strategy-coordination",
    "Coordinación de proyectos",
    "Plan de dependencias, responsables, decisiones y próximos pasos."
  ],
  [
    "growth",
    "growth-research",
    "Investigación comercial",
    "Ficha de oportunidad y encaje, fuentes verificables, sin contactar."
  ],
  [
    "growth",
    "growth-proposals",
    "Propuestas y soluciones",
    "Borrador de propuesta comercial con alcance, supuestos y entregables."
  ],
  [
    "growth",
    "growth-followup",
    "Seguimiento comercial",
    "Borrador de seguimiento contextualizado, listo para aprobación."
  ],
  [
    "creative",
    "creative-brand",
    "Dirección de arte y branding",
    "Dirección de arte y lineamientos coherentes con la identidad de marca."
  ],
  [
    "creative",
    "creative-design",
    "Diseño gráfico",
    "Piezas visuales o storyboard, formatos y archivos reales cuando existan."
  ],
  [
    "creative",
    "creative-copy",
    "Copywriting",
    "Textos finales, calendario y variantes para los canales indicados."
  ],
  ["creative","creative-social","Gestión de redes sociales","Calendario por canal, piezas y textos listos para aprobación; sin publicar."],
  ["creative","creative-analytics","Analítica de marketing","Informe de métricas verificadas y experimentos recomendados, sin inventar resultados."],
  [
    "operations",
    "operations-project",
    "Project Management",
    "Plan de entregas, dependencias, incidencias y registro de avance."
  ],
  [
    "operations",
    "operations-instruction",
    "Diseño instruccional",
    "Mapa de aprendizaje con objetivos, secuencia, actividades y evaluación."
  ],
  [
    "operations",
    "operations-content",
    "Autoría e-learning",
    "Guion y contenido didáctico completo con ejemplos, recursos y retroalimentación."
  ],
  [
    "operations",
    "operations-visual",
    "Diseño visual educativo",
    "Storyboard anotado y recursos gráficos con accesibilidad y evidencia."
  ],
  [
    "operations",
    "operations-qa",
    "Calidad pedagógica",
    "Lista de comprobación sobre objetivos, evaluación, exactitud y accesibilidad."
  ],
  ["operations","operations-media","Producción multimedia","Guion técnico, recursos audiovisuales originales o autorizados y archivos verificables cuando existan."],
  ["operations","operations-lms","Integración e-learning y Moodle","Paquete de recursos, estructura para Moodle, instrucciones de carga y comprobación; sin publicar ni modificar el LMS."],
  [
    "innovation",
    "innovation-product",
    "Diseño de producto",
    "Propuesta de producto con problema, público, alcance y criterios de validación."
  ],
  [
    "innovation",
    "innovation-research",
    "Investigación e innovación",
    "Informe comparativo con fuentes y recomendaciones accionables."
  ],
  [
    "innovation",
    "innovation-academy",
    "Desarrollo de la oferta formativa",
    "Mapa de oferta formativa y prototipo de itinerario; sin modificar LMS."
  ],
  [
    "finance",
    "finance-costs",
    "Costos y márgenes",
    "Análisis de costos y escenarios con datos disponibles y supuestos explícitos."
  ],
  [
    "finance",
    "finance-admin",
    "Administración y control",
    "Registro de pagos pendientes y evidencias, sin ejecutar transacciones."
  ],
  [
    "tech",
    "tech-engineering",
    "Desarrollo de software",
    "Cambio aislado con pruebas, evidencia y limitaciones; sin despliegue."
  ],
  [
    "tech",
    "tech-integrations",
    "Integraciones y automatización",
    "Diseño o prototipo de integración, permisos mínimos y pruebas sin costos."
  ],
  [
    "tech",
    "tech-quality",
    "Calidad y seguridad técnica",
    "Informe de revisión con riesgos, pruebas reproducibles y correcciones sugeridas."
  ]
];
export const ROLES: RolOperativo[] = definiciones.map(([departamento,id,nombre,entregable]) => ({ departamento,id,nombre,entregable }));
export const porRol = (id: string | null | undefined) => ROLES.find(r => r.id === id);
export const rolesDe = (departamento: string) => ROLES.filter(r => r.departamento === departamento);
export function rolDeEncargo(instrucciones: string, departamento: string) {
  const id = /^Rol operativo: ([a-z-]+)(?:\r?\n|$)/.exec(instrucciones)?.[1];
  const rol = porRol(id);
  return rol?.departamento === departamento ? rol : undefined;
}
export function encargoDeRol(rol: RolOperativo, brief: string) {
  if (!brief.trim()) throw new Error('Describe el resultado que necesitas.');
  return [
    'Rol operativo: ' + rol.id,
    'Función: ' + rol.nombre,
    'Entregable mínimo: ' + rol.entregable,
    'Brief autorizado por dirección:\n' + brief.trim(),
    'Entrega resultados verificables; si falta información indispensable, responde BLOQUEADO con una pregunta. Distingue hechos, supuestos, borradores y archivos realmente creados. No publiques, envíes, gastes ni cambies producción. Revisión independiente y aprobación humana pendientes.',
  ].join('\n\n');
}
export function entregablesDeRol(rol: RolOperativo, extra: string) {
  return [rol.entregable, extra.trim()].filter(Boolean).join('\n');
}
export function tareasDeRol(rol: RolOperativo, tareas: Tarea[]) {
  return tareas.filter(t => t.especialidades?.includes(rol.id) || rolDeEncargo(t.objetivo,t.departamento)?.id === rol.id);
}
