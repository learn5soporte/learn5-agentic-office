import type { EstadoFicha } from './types';

/* Cómo se dice y se ve cada estado. `viva` es la única que se anima: hay un
   aviso reciente de que alguien está en ello. */
export const ESTADO_FICHA: Record<EstadoFicha, { nombre: string; tono: 'reposo' | 'cola' | 'curso' | 'espera' | 'alerta' | 'hecho'; viva?: true }> = {
  configurada: { nombre: 'Sin encargos', tono: 'reposo' },
  por_autorizar: { nombre: 'Por autorizar', tono: 'espera' },
  encargada: { nombre: 'Con encargo', tono: 'cola' },
  trabajando: { nombre: 'Trabajando', tono: 'curso', viva: true },
  en_revision: { nombre: 'En revisión', tono: 'cola' },
  espera_decision: { nombre: 'Espera tu decisión', tono: 'espera' },
  bloqueada: { nombre: 'Bloqueada', tono: 'alerta' },
  entregada: { nombre: 'Entregado', tono: 'hecho' },
};
