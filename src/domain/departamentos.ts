import type { Departamento } from './types';

/* Los siete departamentos y el Lobby son definitivos (documento maestro, §04). */
export const DEPARTAMENTOS: Departamento[] = [
  {
    slug: 'lobby', nombre: 'Learn5 Lobby', rotulo: 'Centro de operaciones', nivel: 0,
    color: 'var(--lobby)',
    proposito: 'Entrada de la oficina: resumen ejecutivo, actividad reciente, tareas de hoy, aprobaciones y alertas.',
    vistas: ['Resumen', 'Actividad', 'Tareas de hoy', 'Aprobaciones'],
    kpis: ['tareas_abiertas', 'aprobaciones_pendientes', 'agentes_activos', 'bloqueos'],
  },
  {
    slug: 'strategy', nombre: 'Strategy Hub', rotulo: 'Dirección y estrategia', nivel: 1,
    color: 'var(--strategy)',
    proposito: 'Objetivos, prioridades, decisiones, riesgos, briefing ejecutivo y registro de agentes y conocimiento.',
    vistas: ['Objetivos', 'Decisiones', 'Riesgos', 'Briefing', 'Agentes'],
    kpis: ['objetivos_cumplidos', 'decisiones_pendientes', 'antiguedad_bloqueos'],
  },
  {
    slug: 'growth', nombre: 'Growth Hub', rotulo: 'Comercial y ventas', nivel: 2,
    color: 'var(--growth)',
    proposito: 'CRM, cuentas, contactos, oportunidades, pipeline, propuestas, alianzas y seguimiento.',
    vistas: ['Pipeline', 'Cuentas', 'Propuestas', 'Alianzas'],
    kpis: ['oportunidades_calificadas', 'reuniones', 'valor_pipeline', 'ventas_confirmadas'],
  },
  {
    slug: 'creative', nombre: 'Creative Studio', rotulo: 'Marketing y comunicación', nivel: 2,
    color: 'var(--creative)',
    proposito: 'Calendario editorial, campañas, biblioteca de activos, borradores y aprobaciones.',
    vistas: ['Calendario', 'Campañas', 'Activos', 'Aprobaciones'],
    kpis: ['publicaciones_verificadas', 'leads_atribuibles', 'trafico', 'conversiones'],
  },
  {
    slug: 'operations', nombre: 'Operations Center', rotulo: 'Operaciones y clientes', nivel: 3,
    color: 'var(--operations)',
    proposito: 'Proyectos, tareas, cronogramas, entregables, incidencias y clientes.',
    vistas: ['Proyectos', 'Entregables', 'Incidencias', 'Clientes'],
    kpis: ['cumplimiento', 'bloqueos', 'entregables_aceptados'],
  },
  {
    slug: 'innovation', nombre: 'Innovation Lab', rotulo: 'Producto e innovación', nivel: 3,
    color: 'var(--innovation)',
    proposito: 'Catálogo, backlog, prototipos, experimentos, Learn5 Academy y roadmap.',
    vistas: ['Catálogo', 'Backlog', 'Experimentos', 'Roadmap'],
    kpis: ['productos_validados', 'tiempo_desarrollo', 'adopcion'],
  },
  {
    slug: 'finance', nombre: 'Finance Center', rotulo: 'Finanzas y administración', nivel: 4,
    color: 'var(--finance)',
    proposito: 'Presupuestos, ingresos, gastos, cuentas por cobrar, costos de proyectos, margen y contratos.',
    vistas: ['Ingresos', 'Gastos', 'Por cobrar', 'Contratos'],
    kpis: ['ingresos_confirmados', 'margen', 'liquidez'],
  },
  {
    slug: 'tech', nombre: 'Tech Lab', rotulo: 'Tecnología e IA', nivel: 4,
    color: 'var(--tech)',
    proposito: 'Integraciones, automatizaciones, ejecuciones, incidentes, repositorio y costos técnicos.',
    vistas: ['Integraciones', 'Ejecuciones', 'Incidentes', 'Costos'],
    kpis: ['exito_ejecuciones', 'latencia', 'errores', 'costo'],
  },
];

export const porSlug = (slug: string) => DEPARTAMENTOS.find((d) => d.slug === slug);
export const DEPTOS_SIN_LOBBY = DEPARTAMENTOS.filter((d) => d.slug !== 'lobby');
