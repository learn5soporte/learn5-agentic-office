/* Cómo se lee un trabajo. Lo comparten la pantalla de trabajo, los
   indicadores de la oficina y la bandeja de Notion. */
import type { Paso, Suceso, Trabajo } from './oficina';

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
  aprobar_imagenes: 'Imágenes aprobadas', publicar: 'Publicado', no_publicar: 'Cerrado: no había nada que publicar', reabrir: 'Vuelve a estar sin publicar',
};

export const CIERRES = ['publicar', 'no_publicar', 'reabrir'] as const;
export type Cierre = typeof CIERRES[number];

export const correcciones = (t: Trabajo, todos: Trabajo[]) =>
  todos.filter((otro) => otro.clave.startsWith(`correccion:${t.id}`));

/** Ni hay una corrección en marcha o terminada, ni se dio por cerrado. */
export const esperaCambios = (t: Trabajo, todos: Trabajo[]) => t.estado === 'en_revision'
  && correcciones(t, todos).every((c) => ['cancelado', 'fallido', 'bloqueado'].includes(c.estado))
  && !t.historial.some((s) => s.accion === 'archivar');

/** Lo último que la persona dijo sobre publicarlo. Decir que se publicó sin
    enseñar dónde no cuenta: queda en el historial, pero no cierra nada. */
const cierre = (t: Trabajo) => t.historial
  .filter((s) => CIERRES.includes(s.accion as Cierre)).at(-1);

/** Dónde quedó publicado. Vacío si no está publicado o no hay evidencia. */
export const enlacesPublicados = (t: Trabajo): string[] => {
  const ultimo = cierre(t);
  return t.estado === 'completado' && ultimo?.accion === 'publicar' ? ultimo.detalle.enlaces ?? [] : [];
};

/** El resultado está aprobado, pero falta publicarlo o demostrar que se hizo.
    La oficina no publica nada. */
export const esperaPublicar = (t: Trabajo) => t.estado === 'completado'
  && cierre(t)?.accion !== 'no_publicar' && enlacesPublicados(t).length === 0;

/** Imágenes que la persona todavía no ha aprobado. Guardarlas no las aprueba. */
export const porAprobar = (t: Trabajo) => {
  const aprobadas = t.historial.filter((s) => s.accion === 'aprobar_imagenes').flatMap((s) => s.detalle.imagenes);
  return t.imagenes.filter((i) => !aprobadas.includes(i.id));
};

/** El estado del trabajo, dicho para una persona. */
export function situacion(t: Trabajo): string {
  if (t.estado !== 'completado') return ESTADOS[t.estado];
  if (!esperaPublicar(t)) return enlacesPublicados(t).length ? 'Publicado' : 'Terminado';
  if (porAprobar(t).length) return 'Imágenes por aprobar';
  return t.imagenes.length ? 'Listo para publicar' : 'Texto aprobado, sin publicar';
}

/** Un suceso del historial. Los dichos sin evidencia se leen como lo que son. */
export const suceso = (s: Suceso) => (s.accion === 'publicar' && !s.detalle.enlaces?.length
  ? 'Marcado como publicado, sin evidencia' : SUCESOS[s.accion] ?? s.accion);

/** Los enlaces que hay en un texto, uno por línea. Nulo si alguno no lo es. */
export function leerEnlaces(texto: string): string[] | null {
  const lineas = texto.split(/\s+/).filter(Boolean);
  const validos = lineas.every((l) => {
    try { return /^https?:$/.test(new URL(l).protocol) && new URL(l).hostname.includes('.'); } catch { return false; }
  });
  return lineas.length && validos ? lineas : null;
}

/** El paso que toca ahora, si el trabajo está en curso. */
export const turnoDe = (t: Trabajo): Paso | undefined => (t.estado === 'activo'
  ? t.pasos.find((p) => p.estado === 'running') ?? t.pasos.find((p) => ['queued', 'blocked'].includes(p.estado))
  : undefined);

/** Identificador corto y estable, para nombrar el encargo fuera de la oficina. */
export const codigo = (t: Pick<Trabajo, 'id'>) => `ENC-${t.id.slice(0, 8)}`;
