import type { Instantanea, Modo, Tarea, EstadoTarea } from '../domain/types';

/* Versión del contrato de datos. Cambia de MAYOR cuando un campo deja de
   existir o cambia de significado, de MENOR cuando se añade algo opcional.
   Todo cliente externo (la oficina, ChatGPT, otro agente) debe poder leerla
   antes de interpretar una instantánea. */
export const CONTRATO_DATOS = '1.1.0';

/** Identificador único, estable y sin colisiones entre clientes. */
export function nuevoId(prefijo: string): string {
  try {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === 'function') return `${prefijo}_${c.randomUUID()}`;
  } catch { /* entorno sin crypto */ }
  return `${prefijo}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/* Contrato único: los datos reales y los de ejemplo de las pruebas lo implementan igual, para migrar sin
   reescribir la UI (documento maestro, §10 «Adaptadores»). */
export interface Adaptador {
  modo: Modo;
  cargar(): Promise<Instantanea>;
  /** `idemKey`: si se repite la misma clave, devuelve la tarea ya creada en
      vez de duplicarla. Obligatorio para cualquier agente que pueda reintentar. */
  crearTarea(t: Omit<Tarea, 'id' | 'creada' | 'estado'>, idemKey?: string): Promise<Tarea>;
  moverTarea(id: string, estado: EstadoTarea): Promise<void>;
  resolverAprobacion(id: string, decision: 'aprobada' | 'rechazada'): Promise<void>;
  /** Avisa cuando los datos cambian por otro camino. Devuelve cómo dejar de escuchar. */
  escuchar?(avisar: () => void): () => void;
  /** false cuando la vista es de solo lectura. */
  escribible: boolean;
}
