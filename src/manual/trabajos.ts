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
  cerrar: 'Respuesta entregada', completado: 'Resultado aprobado', en_revision: 'Quedó pendiente de cambios',
  fallido: 'Cerrado sin resultado', bloquear: 'Bloqueado', omitir: 'No se pudo empezar', cancelar: 'Cancelado',
  archivar: 'Cerrado sin pedir la corrección',
  publicar: 'Publicado', no_publicar: 'Cerrado: no había nada que publicar', reabrir: 'Vuelve a estar sin publicar',
};

export const CIERRES = ['publicar', 'no_publicar', 'reabrir'] as const;
export type Cierre = typeof CIERRES[number];

export const correcciones = (t: Trabajo, todos: Trabajo[]) =>
  todos.filter((otro) => otro.clave.startsWith(`correccion:${t.id}`));

/** Ni hay una corrección en marcha o terminada, ni se dio por cerrado. */
export const esperaCambios = (t: Trabajo, todos: Trabajo[]) => t.estado === 'en_revision'
  && correcciones(t, todos).every((c) => ['cancelado', 'fallido', 'bloqueado'].includes(c.estado))
  && !t.historial.some((s) => s.accion === 'archivar');

/** Lo último que la persona dijo sobre publicarlo. */
const cierre = (t: Trabajo) => t.historial.filter((s) => CIERRES.includes(s.accion as Cierre)).at(-1);

/** El resultado está aprobado, pero nadie ha dicho todavía que se usara. La
    oficina no publica nada: solo una persona puede darlo por hecho. */
export const esperaPublicar = (t: Trabajo) =>
  t.estado === 'completado' && !['publicar', 'no_publicar'].includes(cierre(t)?.accion ?? '');

/** Dónde quedó publicado, si se dijo. */
export const enlacePublicado = (t: Trabajo): string | null => {
  const ultimo = cierre(t);
  return ultimo?.accion === 'publicar' ? ultimo.detalle.enlace ?? null : null;
};

/** El estado del trabajo, dicho para una persona. */
export function situacion(t: Trabajo): string {
  if (t.estado !== 'completado') return ESTADOS[t.estado];
  if (esperaPublicar(t)) return t.imagenes.length ? 'Listo para publicar' : 'Aprobado, sin publicar';
  return cierre(t)!.accion === 'publicar' ? 'Publicado' : 'Terminado';
}

/** El paso que toca ahora, si el trabajo está en curso. */
export const turnoDe = (t: Trabajo): Paso | undefined => (t.estado === 'activo'
  ? t.pasos.find((p) => p.estado === 'running') ?? t.pasos.find((p) => ['queued', 'blocked'].includes(p.estado))
  : undefined);

/** Identificador corto y estable, para nombrar el encargo fuera de la oficina. */
export const codigo = (t: Pick<Trabajo, 'id'>) => `ENC-${t.id.slice(0, 8)}`;
