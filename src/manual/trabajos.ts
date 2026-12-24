/* Cómo se lee un trabajo. Lo comparten la pantalla de trabajo, los
   indicadores de la oficina y la bandeja de Notion. */
import type { Paso, Trabajo } from './oficina';

export const ESTADOS: Record<Trabajo['estado'], string> = {
  propuesto: 'Sin autorizar', activo: 'En curso', completado: 'Terminado',
  en_revision: 'Necesita cambios', bloqueado: 'Bloqueado', fallido: 'No salió', cancelado: 'Cancelado',
};
export const VERBO: Record<string, string> = { redactar: 'redacta', revisar: 'revisa' };
export const SUCESOS: Record<string, string> = {
  proponer: 'Trabajo creado', autorizar: 'Trabajo autorizado', iniciar: 'Tarea empezada',
  cerrar: 'Respuesta entregada', completado: 'Trabajo terminado', en_revision: 'Quedó pendiente de cambios',
  fallido: 'Cerrado sin resultado', bloquear: 'Bloqueado', omitir: 'No se pudo empezar', cancelar: 'Cancelado',
  archivar: 'Cerrado sin pedir la corrección',
};

export const correcciones = (t: Trabajo, todos: Trabajo[]) =>
  todos.filter((otro) => otro.clave.startsWith(`correccion:${t.id}`));

/** Ni hay una corrección en marcha o terminada, ni se dio por cerrado. */
export const esperaCambios = (t: Trabajo, todos: Trabajo[]) => t.estado === 'en_revision'
  && correcciones(t, todos).every((c) => ['cancelado', 'fallido', 'bloqueado'].includes(c.estado))
  && !t.historial.some((s) => s.accion === 'archivar');

/** El paso que toca ahora, si el trabajo está en curso. */
export const turnoDe = (t: Trabajo): Paso | undefined => (t.estado === 'activo'
  ? t.pasos.find((p) => p.estado === 'running') ?? t.pasos.find((p) => ['queued', 'blocked'].includes(p.estado))
  : undefined);

/** Identificador corto y estable, para nombrar el encargo fuera de la oficina. */
export const codigo = (t: Pick<Trabajo, 'id'>) => `ENC-${t.id.slice(0, 8)}`;
