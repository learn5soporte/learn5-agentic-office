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
  aprobar_imagenes: 'Imágenes aprobadas', publicar: 'Publicado', entregar: 'Entregado', reabrir: 'Vuelve a estar sin entregar',
  recibir: 'Llegó de Notion', adoptar: 'Se usa la versión nueva', conservar: 'Se conserva la versión aceptada',
  desbloquear: 'Bloqueo respondido',
};

const CIERRES = ['publicar', 'entregar', 'reabrir'];

/** El encargo completo, como lo lee quien lo hace. */
export const textoEncargo = (e: { instrucciones: string; entregables?: string }) =>
  [e.instrucciones, ...(e.entregables ? [`Entregables:\n${e.entregables}`] : [])].join('\n\n');

/* Lo que llega por Notion queda anotado (`recibir`) antes de que la persona
   decida. Así lo ven todas las pantallas y no se pierde ninguna versión. */
const deTarea = (t: Trabajo, p: Paso) =>
  t.historial.filter((s) => s.detalle.tarea === p.tarea || s.entidad === p.tarea);
const DECISIONES = ['cerrar', 'adoptar', 'conservar', 'desbloquear'];

/** Todo lo que se ha recibido para un paso, de lo más antiguo a lo último. */
export const recibidas = (t: Trabajo, p: Paso): string[] =>
  deTarea(t, p).filter((s) => s.accion === 'recibir').map((s) => s.detalle.texto);

/** Lo último que llegó para un paso, si la persona todavía no decidió sobre ello. */
export function porDecidir(t: Trabajo, p: Paso): string | null {
  const suyos = deTarea(t, p);
  const i = suyos.map((s) => s.accion).lastIndexOf('recibir');
  if (i < 0 || suyos.slice(i + 1).some((s) => DECISIONES.includes(s.accion))) return null;
  const { texto } = suyos[i].detalle;
  return texto === p.salida?.texto ? null : texto;
}

/** Los bloqueos ya respondidos de un paso. */
export const respondidos = (t: Trabajo, p: Paso): { motivo: string; respuesta: string }[] =>
  deTarea(t, p).filter((s) => s.accion === 'desbloquear').map((s) => s.detalle as { motivo: string; respuesta: string });

/** El paso ya aceptado para el que llegó otra versión después. */
export const conVersionNueva = (t: Trabajo): Paso | undefined => (['activo', 'completado'].includes(t.estado)
  ? t.pasos.find((p) => p.salida && porDecidir(t, p) !== null) : undefined);

/** Lo que respondió quien tiene el turno, si nadie lo ha aceptado aún. */
export const respuestaPorAceptar = (t: Trabajo): string | null => {
  const turno = turnoDe(t);
  return turno ? porDecidir(t, turno) : null;
};
/** Quien no puede seguir empieza su respuesta con BLOQUEADO y explica por qué. */
export const esBloqueo = (texto: string | null): texto is string => /^BLOQUEAD[OA]\b/i.test(texto ?? '');

export const correcciones = (t: Trabajo, todos: Trabajo[]) =>
  todos.filter((otro) => otro.clave.startsWith(`correccion:${t.id}`));

/** Ni hay una corrección en marcha o terminada, ni se dio por cerrado. */
export const esperaCambios = (t: Trabajo, todos: Trabajo[]) => t.estado === 'en_revision'
  && correcciones(t, todos).every((c) => ['cancelado', 'fallido', 'bloqueado'].includes(c.estado))
  && !t.historial.some((s) => s.accion === 'archivar');

/** Lo último que la persona dijo sobre la entrega. Decir que se hizo sin
    enseñar la evidencia no cuenta: queda en el historial, pero no cierra nada. */
const cierre = (t: Trabajo) => t.historial.filter((s) => CIERRES.includes(s.accion)).at(-1);

/** Dónde quedó publicado, o vacío. */
export const enlacesPublicados = (t: Trabajo): string[] => {
  const ultimo = cierre(t);
  return t.estado === 'completado' && ultimo?.accion === 'publicar' ? ultimo.detalle.enlaces ?? [] : [];
};
/** Lo que demuestra que se publicó o se entregó. Vacío si no hay nada. */
export const evidencias = (t: Trabajo): string[] => {
  const ultimo = cierre(t);
  if (t.estado === 'completado' && ultimo?.accion === 'entregar') return ultimo.detalle.evidencia ? [ultimo.detalle.evidencia] : [];
  return enlacesPublicados(t);
};

/** El resultado está aprobado, pero falta entregarlo o demostrar que se hizo.
    La oficina no publica ni envía nada. */
export const esperaEntrega = (t: Trabajo) => t.estado === 'completado' && evidencias(t).length === 0;

/** Lo normal en ese encargo es publicarlo, no entregarlo de otra forma. */
export const sePublica = (t: Trabajo) => t.departamento === 'creative' || t.imagenes.length > 0;

/** Imágenes que la persona todavía no ha aprobado. Guardarlas no las aprueba. */
export const porAprobar = (t: Trabajo) => {
  const aprobadas = t.historial.filter((s) => s.accion === 'aprobar_imagenes').flatMap((s) => s.detalle.imagenes);
  return t.imagenes.filter((i) => !aprobadas.includes(i.id));
};

/** El estado del trabajo, dicho para una persona. */
export function situacion(t: Trabajo): string {
  if (conVersionNueva(t)) return 'Versión nueva por revisar';
  const respuesta = respuestaPorAceptar(t);
  if (esBloqueo(respuesta)) return 'Bloqueado';
  if (respuesta) return turnoDe(t)!.accion === 'revisar' ? 'Revisión por aceptar' : 'Respuesta por aceptar';
  if (t.estado !== 'completado') return ESTADOS[t.estado];
  if (!esperaEntrega(t)) return enlacesPublicados(t).length ? 'Publicado' : 'Entregado';
  if (porAprobar(t).length) return 'Imágenes por aprobar';
  if (!sePublica(t)) return 'Aprobado, sin entregar';
  return t.imagenes.length ? 'Listo para publicar' : 'Texto aprobado, sin publicar';
}

/** Si lo siguiente lo tiene que hacer la persona que lleva la oficina. */
export const decidePersona = (t: Trabajo, todos: Trabajo[]) => t.estado === 'propuesto'
  || !!conVersionNueva(t) || respuestaPorAceptar(t) !== null || esperaCambios(t, todos) || esperaEntrega(t);

/** La siguiente acción, para quien lea el encargo sin conocerlo. */
export function siguiente(t: Trabajo, todos: Trabajo[]): string {
  if (t.estado === 'propuesto') return 'autorizar el encargo';
  if (conVersionNueva(t)) return 'elegir entre la versión nueva y la aceptada';
  const respuesta = respuestaPorAceptar(t);
  if (esBloqueo(respuesta)) return 'responder al bloqueo';
  if (respuesta) return 'leer la respuesta y aceptarla o pedir cambios';
  const turno = turnoDe(t);
  if (turno) return `${turno.agente} ${VERBO[turno.accion] ?? turno.accion}`;
  if (esperaCambios(t, todos)) return 'pedir la corrección o cerrar';
  if (!esperaEntrega(t)) return 'ninguna';
  if (porAprobar(t).length) return 'aprobar las imágenes';
  return sePublica(t) ? 'publicar y anotar los enlaces' : 'entregar y anotar la evidencia';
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
