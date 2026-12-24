import type { Slug, Tarea } from '../domain/types';

/* Lo que la escena enseña de cada departamento sale solo de sus tareas.
   Sin tareas, reposo: aquí no se rellena nada. */
export type Situacion = 'reposo' | 'cola' | 'curso' | 'espera' | 'alerta';

export interface Actividad {
  situacion: Situacion;
  abiertas: number;
  /** La tarea que explica la situación. */
  tarea: Tarea | null;
  /** La situación, dicha para una persona. */
  texto: string;
}

const CERRADAS = ['approved', 'completed', 'cancelled'];

/* Manda lo que más atención pide. `running` es un encargo tomado que aún no
   tiene respuesta: no significa que alguien esté escribiendo ahora mismo. */
const PRIORIDAD: [Situacion, Tarea['estado'][], (t: Tarea) => string][] = [
  ['alerta', ['blocked', 'failed'], (t) => (t.estado === 'failed' ? 'No salió' : 'Bloqueado')],
  ['espera', ['review'], () => 'Espera tu decisión'],
  ['curso', ['running'], (t) => `En manos de ${t.responsable}`],
  ['cola', ['queued'], () => 'En cola'],
];

export function actividadDe(tareas: Tarea[], slug: Slug): Actividad {
  const suyas = tareas
    .filter((t) => t.departamento === slug && !CERRADAS.includes(t.estado))
    .sort((a, b) => b.creada.localeCompare(a.creada));
  for (const [situacion, estados, decir] of PRIORIDAD) {
    const tarea = suyas.find((t) => estados.includes(t.estado));
    if (tarea) return { situacion, abiertas: suyas.length, tarea, texto: decir(tarea) };
  }
  return { situacion: 'reposo', abiertas: 0, tarea: null, texto: 'En reposo' };
}
