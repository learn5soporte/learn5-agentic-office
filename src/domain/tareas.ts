import type { EstadoTarea, Tarea } from './types';

const CERRADAS: EstadoTarea[] = ['completed', 'failed', 'cancelled'];

/** Todavía espera algo de alguien. Aprobada no es cerrada: falta publicarla. */
export const abierta = (t: Tarea) => !CERRADAS.includes(t.estado);
