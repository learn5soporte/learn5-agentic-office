/* Business Core · los tipos del esquema comercial, espejo de
   supabase/migrations/0001_core_comercial.sql.

   Esto es el contrato que verán la oficina, ChatGPT y cualquier otro agente.
   Si cambia aquí, cambia allá, y sube la versión de CONTRATO_DATOS. */

export const CONTRATO_CORE = '2.0.0';

export type Segmento =
  | 'gobierno' | 'empresa' | 'pyme' | 'institucion_educativa';

export type Capacidad =
  | 'consultoria_transformacion' | 'formacion_desarrollo'
  | 'tecnologia_innovacion' | 'contenidos_experiencias';

export type EtapaMetodo =
  | 'explorar' | 'definir' | 'disenar'
  | 'implementar' | 'evaluar' | 'evolucionar';

export type EtapaOportunidad =
  | 'identificado' | 'calificado' | 'contacto_aprobado' | 'contactado'
  | 'reunion' | 'propuesta' | 'negociacion' | 'ganado' | 'perdido';

export type RolMiembro = 'lectura' | 'operacion' | 'aprobacion';

/* Etiquetas en español, tomadas de learn5.pro/soluciones. */
export const SEGMENTOS: Record<Segmento, string> = {
  gobierno: 'Gobiernos y entidades públicas',
  empresa: 'Empresas y corporaciones',
  pyme: 'Pymes y startups',
  institucion_educativa: 'Instituciones educativas',
};

export const CAPACIDADES: Record<Capacidad, string> = {
  consultoria_transformacion: 'Consultoría y transformación',
  formacion_desarrollo: 'Formación y desarrollo',
  tecnologia_innovacion: 'Tecnología e innovación',
  contenidos_experiencias: 'Contenidos y experiencias',
};

export const ETAPAS_METODO: Record<EtapaMetodo, string> = {
  explorar: 'Explorar y comprender',
  definir: 'Definir la estrategia',
  disenar: 'Diseñar la solución',
  implementar: 'Implementar y acompañar',
  evaluar: 'Evaluar y optimizar',
  evolucionar: 'Evolucionar y escalar',
};

export interface Cuenta {
  id: string;
  orgId: string;
  nombre: string;
  dominio: string | null;
  segmento: Segmento;
  pais: string | null;
  fuente: string;
  /** Sin esto una oportunidad no pasa de «identificado». */
  fuenteUrl: string | null;
  verificado: string | null;
  creado: string;
}

export interface Contacto {
  id: string;
  orgId: string;
  cuentaId: string;
  nombre: string;
  cargo: string | null;
  email: string | null;
  telefono: string | null;
  fuenteUrl: string | null;
}

export interface OportunidadCore {
  id: string;
  orgId: string;
  cuentaId: string;
  contactoId: string | null;
  titulo: string;
  segmento: Segmento;
  capacidad: Capacidad;
  etapaMetodo: EtapaMetodo;
  etapa: EtapaOportunidad;
  valor: number | null;
  moneda: string;
  responsable: string;
  /** La pone quien escribe; un reintento con la misma clave no duplica. */
  idemKey: string | null;
  creado: string;
  actualizado: string;
}

export interface Aprobacion {
  id: string;
  orgId: string;
  tareaId: string | null;
  asunto: string;
  detalle: string | null;
  /** Lo que el agente quiere enviar. Nunca sale sin decisión humana. */
  borrador: string | null;
  decision: 'aprobada' | 'rechazada' | null;
  decididaPor: string | null;
  decidida: string | null;
}

export interface Documento {
  id: string;
  orgId: string;
  titulo: string;
  tipo: string;
  cuerpo: string | null;
  url: string | null;
  capacidad: Capacidad | null;
}

/** Una fila por ejecución de agente. Es lo que hace auditable el gasto. */
export interface Ejecucion {
  id: string;
  orgId: string;
  agente: string;
  tareaId: string | null;
  modelo: string;
  tokensEntrada: number;
  tokensSalida: number;
  tokensCache: number;
  reintentos: number;
  herramientas: string[];
  /** Al insertar, el máximo estimado (reserva). Al cerrar, el costo real. */
  costoUsd: number;
  resultado: string | null;
  inicio: string;
  fin: string | null;
}

/** Tope mensual. Un agente sin presupuesto no puede ejecutar. */
export interface Presupuesto {
  orgId: string;
  agente: string;
  limiteUsd: number;
}

export interface GastoAgente {
  orgId: string;
  agente: string;
  usd: number;
  ejecuciones: number;
}

/* Costo de una ejecución, en USD. Las tarifas se pasan desde fuera para que
   un cambio de precios no obligue a tocar código. */
export function costoEjecucion(
  e: Pick<Ejecucion, 'tokensEntrada' | 'tokensSalida' | 'tokensCache'>,
  tarifa: { entrada: number; salida: number; cache: number },
): number {
  const porMillon = (n: number, precio: number) => (n / 1_000_000) * precio;
  return Number(
    (porMillon(e.tokensEntrada, tarifa.entrada)
      + porMillon(e.tokensSalida, tarifa.salida)
      + porMillon(e.tokensCache, tarifa.cache)
    ).toFixed(4),
  );
}

/** Tarifas de Claude Sonnet 5.5, en USD por millón de tokens (dic 2026). */
export const TARIFA_SONNET_5_5 = { entrada: 2, salida: 10, cache: 0.1 };
