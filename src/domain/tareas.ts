import type { EstadoTarea, Tarea } from './types';

const CERRADAS: EstadoTarea[] = ['approved', 'completed', 'failed', 'cancelled'];

/** Todavía espera algo de alguien. */
export const abierta = (t: Tarea) => !CERRADAS.includes(t.estado);
