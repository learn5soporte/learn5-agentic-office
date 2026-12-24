/* Orquestador · contrato entre el despachador, la base y los ejecutores.
   Espejo de supabase/migrations/0002_orquestador.sql. */

/** Lo que recibe un ejecutor. El gasto máximo ya está reservado. */
export interface Orden {
  ejecucionId: string;
  flujoId: string;
  tareaId: string;
  agente: string;
  accion: string;
  modelo: string;
  entrada: Record<string, unknown>;
  /** Salida de la tarea anterior, si la hay. */
  previa: unknown;
  costoMaxUsd: number;
}

export interface Uso {
  tokensEntrada: number;
  tokensSalida: number;
  tokensCache: number;
}

export type EstadoResultado = 'completada' | 'revision' | 'fallida';

export interface Resultado {
  estado: EstadoResultado;
  salida: unknown;
  /** `null` si no se sabe: se carga la reserva entera. */
  costoUsd: number | null;
  uso?: Uso;
  /** Por qué falla o por qué pide revisión. */
  motivo?: string;
}

/** Un ejecutor solo devuelve datos. No envía, no publica y no llama a nadie más.
    Debe acotar su propio consumo a `costoMaxUsd` y atender a `senal`. */
export interface Ejecutor {
  agente: string;
  ejecutar(orden: Orden, senal: AbortSignal): Promise<Resultado>;
}

export type Toma =
  | { tipo: 'vacio' }
  | { tipo: 'detenido'; motivo: string | null }
  | { tipo: 'omitido'; clave: string; motivo: string }
  | { tipo: 'ejecutar'; orden: Orden };

/** Las cuatro operaciones que el despachador necesita de la base. */
export interface Almacen {
  tomar(): Promise<Toma>;
  debeParar(ejecucionId: string): Promise<boolean>;
  cerrar(ejecucionId: string, resultado: Resultado): Promise<void>;
  vencer(plazoMs: number): Promise<number>;
}
