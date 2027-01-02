/* Contratos de datos · Learn5 Agentic Office (documento maestro, §11) */

export type Modo = 'demo' | 'real';

export type EstadoTarea =
  | 'queued' | 'running' | 'blocked' | 'review'
  | 'approved' | 'completed' | 'failed' | 'cancelled';

export type EstadoAgente =
  | 'idle' | 'assigned'         // asignado: tomó un encargo y nadie informa de si sigue en ello
  | 'working' | 'waiting_approval' | 'offline' | 'error' | 'unknown';

export type Slug =
  | 'lobby' | 'strategy' | 'growth' | 'creative'
  | 'operations' | 'innovation' | 'tech' | 'finance';

export interface Departamento {
  slug: Slug;
  nombre: string;
  rotulo: string;          // nombre funcional en español
  proposito: string;
  color: string;           // token CSS
  nivel: number;           // 0 = lobby, 1 = superior
  vistas: string[];
  kpis: string[];
}

export interface Agente {
  id: string;
  nombre: string;
  rol: string;
  departamento: Slug;
  proveedor: string;
  estado: EstadoAgente;
  ultimoLatido: string | null;   // ISO; sin latido vigente nunca se muestra «working»
  capacidades: string[];
}

export interface Tarea {
  id: string;
  departamento: Slug;
  titulo: string;
  objetivo: string;
  criterioAceptacion: string;
  estado: EstadoTarea;
  prioridad: 'alta' | 'media' | 'baja' | null;   // null = nadie la fijó
  responsable: string;
  agenteId?: string;
  vence: string | null;          // ISO corto
  evidencia?: string;
  /** Los ids de las especialidades que participan. */
  especialidades?: string[];
  creada: string;
}

export interface Evento {
  id: string;
  actor: string;
  entidad: string;
  accion: string;
  cuando: string;                // ISO
  departamento: Slug;
  fuente: string;
  modo: Modo;
}

export interface Indicador {
  clave: string;
  etiqueta: string;
  valor: number | string | null; // null = sin datos
  unidad?: string;
  fuente: string;
  calculado: string | null;
  definicion: string;
}

export interface Aprobacion {
  id: string;
  tipo: string;
  resumen: string;
  solicitante: string;
  departamento: Slug;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  creada: string;
}

export interface Oportunidad {
  id: string;
  cuenta: string;
  segmento: string;
  capacidad: string;
  etapa: 'identificado' | 'calificado' | 'contacto_aprobado' | 'contactado'
       | 'reunion' | 'propuesta' | 'negociacion' | 'ganado' | 'perdido';
  valor: number | null;
  moneda: string;
  fuente: string;
  verificado: string | null;
  responsable: string;
}

/** Lo que consta de una especialidad. `configurada` no es una sesión conectada. */
export type EstadoFicha =
  | 'configurada'      // nadie le ha encargado nada
  | 'por_autorizar'    // propuesta, sin tu permiso todavía
  | 'encargada'        // autorizada; nadie ha avisado de que la esté haciendo
  | 'trabajando'       // su ejecutor escribió EN CURSO hace poco
  | 'en_revision'
  | 'espera_decision'
  | 'bloqueada'
  | 'entregada';

export interface Ficha {
  /** El id de la especialidad. */
  id: string;
  ejecutor: string;
  /** De dónde sale el ejecutor: del encargo en curso o de la configuración. */
  asignado: 'encargo' | 'configuracion';
  estado: EstadoFicha;
  /** El estado, dicho para una persona. */
  motivo: string;
  /** Cuándo pasó lo último, o nulo si nunca pasó nada. */
  desde: string | null;
  tareas: Tarea[];
  historial: Evento[];
  /** Lo que se aceptó, con su versión. */
  resultados: { encargo: string; titulo: string; texto: string; version: number; cuando: string | null }[];
  evidencias: { encargo: string; texto: string; enlaces: string[]; cuando: string }[];
}

/** Una necesidad de la empresa y cómo va. */
export interface Mandato {
  id: string;
  codigo: string;
  titulo: string;
  estado: 'por_autorizar' | 'en_marcha' | 'por_cerrar' | 'cerrado' | 'cancelado';
  departamentos: Slug[];
  partes: number;
  entregadas: number;
  creado: string;
}

export interface EstadoConexion {
  conectado: boolean;
  detalle: string;
}

export interface Instantanea {
  /** Versión del contrato de datos que produjo esta instantánea (semver). */
  contrato: string;
  modo: Modo;
  conexion: EstadoConexion;
  departamentos: Departamento[];
  agentes: Agente[];
  tareas: Tarea[];
  eventos: Evento[];
  indicadores: Record<string, Indicador[]>;   // por slug, más 'global'
  aprobaciones: Aprobacion[];
  oportunidades: Oportunidad[];
  /** Una por especialidad, por id. */
  fichas: Record<string, Ficha>;
  mandatos: Mandato[];
}
