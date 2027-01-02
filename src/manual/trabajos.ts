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
  recibir: 'Llegó de Notion', senal: 'Avisó de que empezó', liberar_parte: 'Le llegó el turno en su mandato', adoptar: 'Se usa la versión nueva', conservar: 'Se conserva la versión aceptada',
  desbloquear: 'Bloqueo respondido', revisar_version: 'Revisión anotada', aceptar_revision: 'Revisión aceptada',
  mandato_reservar: 'Cubierto por el mandato interno', mandato_revisar: 'Pasado a revisión por el mandato interno',
  rechazar_revision: 'La revisión pide cambios', evidencia: 'Evidencia anotada', descartar_entregable: 'Entregable descartado',
};

type Encargo = { instrucciones: string; entregables?: string; publicar_en?: string[] };

const lineasDe = (texto = '') => texto.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);

/** El encargo completo, como lo lee quien lo hace. */
export const textoEncargo = (e: Encargo) => [
  e.instrucciones,
  ...(e.entregables ? [`Entregables:\n${lineasDe(e.entregables).map((l, i) => `${i + 1}. ${l}`).join('\n')}`] : []),
  ...(e.publicar_en?.length ? [`Se publicará en: ${e.publicar_en.join(', ')}. Lo publica la persona.`] : []),
].join('\n\n');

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
  const revisado = revisadoPor(t, p);
  const sobre = revisado && versionRevisada(t, revisado, suyos[i]);
  // Una revisión de otra versión, o que no dice de cuál es, no vale para esta.
  if (revisado && sobre !== versionActual(t, revisado) && !esBloqueo(texto)) return null;
  return texto === p.salida?.texto ? null : texto;
}

/** Sobre qué versión se hizo una revisión recibida. Las de antes de anotarlo
    son de la última que había llegado entonces; cero es que no lo dijo. */
export const versionRevisada = (t: Trabajo, revisado: Paso, s: Suceso): number => s.detalle.sobre
  ?? Math.max(1, new Set(t.historial.slice(0, t.historial.indexOf(s))
    .filter((x) => x.accion === 'recibir' && x.detalle.tarea === revisado.tarea && !esBloqueo(x.detalle.texto))
    .map((x) => x.detalle.texto)).size);

/** El paso que se revisa en este. */
export const revisadoPor = (t: Trabajo, p: Paso): Paso | undefined =>
  (p.accion === 'revisar' ? t.pasos[t.pasos.findIndex((x) => x.tarea === p.tarea) - 1] : undefined);

/** El número de la versión que vale, o de la que espera decisión. */
export function versionActual(t: Trabajo, p: Paso): number | null {
  if (p.version) return p.version;
  const texto = porDecidir(t, p);
  return texto === null || esBloqueo(texto) ? null : p.versiones.indexOf(texto) + 1;
}

/** La versión que una revisión dice haber revisado. Si nombra dos, ninguna. */
export function versionDeclarada(texto: string): number | null {
  const dichas = new Set([...texto.matchAll(/versi[oó]n revisada:?\s*v?(\d+)/gi)].map((m) => Number(m[1])));
  return (dichas.size === 1 && [...dichas][0]) || null;
}

/** Lo que tiene que llevar toda revisión nueva. */
export const notaVersion = (n: number) =>
  `Versión para revisar: ${n}. Empieza tu respuesta con APROBADO o CAMBIOS y añade dos líneas: «Versión revisada:» y su número, y «Cambios pendientes:» con la palabra ninguno o la lista.`;

/** Por qué una revisión no vale para la versión actual, o nulo si vale.
    Se mira el texto que se guarda, venga de Notion o pegado a mano. Las que
    llegaron antes de exigir la versión valen para la que había entonces. */
export function faltaVersion(t: Trabajo, p: Paso, texto: string): string | null {
  const revisado = revisadoPor(t, p);
  if (!revisado) return null;
  const actual = versionActual(t, revisado) ?? 1;
  const recibida = deTarea(t, p).filter((s) => s.accion === 'recibir' && s.detalle.texto === texto).at(-1);
  const sobre = versionDeclarada(texto) ?? (recibida && versionRevisada(t, revisado, recibida));
  if (!sobre) return `La revisión no dice qué versión revisó. Añade una línea que diga «Versión revisada: ${actual}», si es la que se revisó.`;
  return sobre === actual ? null : `Esa revisión es de la versión ${sobre}, y ahora vale la ${actual}. Hay que volver a revisar.`;
}

/** Revisiones que se quedaron sin valor porque el resultado cambió después. */
export function revisionesCaducadas(t: Trabajo, p: Paso): { texto: string; sobre: number }[] {
  const revisado = revisadoPor(t, p);
  const actual = revisado && versionActual(t, revisado);
  if (!actual) return [];
  return deTarea(t, p).filter((s) => s.accion === 'recibir' && !esBloqueo(s.detalle.texto))
    .map((s) => ({ texto: s.detalle.texto as string, sobre: versionRevisada(t, revisado, s) }))
    .filter((r) => r.sobre !== actual);
}

/* Lo que se lee de la base es lo que se cerró allí. Encima va lo que la persona
   decidió después: qué versión vale y, si cambió, que hay que volver a revisar.
   Nada de lo anterior se borra: sigue en la base y en el historial. */
export function conVersiones(t: Trabajo): Trabajo {
  let estado = t.estado;
  const pasos: Paso[] = [];
  t.pasos.forEach((p, i) => {
    const suyos = t.historial.filter((s) => s.detalle.tarea === p.tarea || s.entidad === p.tarea);
    const versiones: string[] = [];
    const sumar = (texto?: string) => { if (texto && !versiones.includes(texto)) versiones.push(texto); };
    for (const s of suyos) {
      if (s.accion === 'recibir' && !esBloqueo(s.detalle.texto)) sumar(s.detalle.texto);
      if (s.accion === 'cerrar') sumar(p.salida?.texto);
    }
    sumar(p.salida?.texto);
    const elegida = suyos.filter((s) => ['adoptar', 'aceptar_revision', 'rechazar_revision'].includes(s.accion)).at(-1);
    if (elegida) sumar(elegida.detalle.texto);
    const salida = p.salida && elegida ? { texto: elegida.detalle.texto as string } : p.salida;
    const previo = pasos[i - 1];
    const nuevo: Paso = {
      ...p, salida, versiones, version: salida && versiones.indexOf(salida.texto) + 1,
      previa: p.previa && (previo?.salida ?? p.previa), reabierta: false,
    };
    if (p.accion === 'revisar' && previo && salida) {
      const sobre = suyos.filter((s) => ['revisar_version', 'aceptar_revision', 'rechazar_revision'].includes(s.accion)).at(-1)?.detalle.sobre ?? 1;
      if (sobre !== previo.version && estado === 'completado') {
        Object.assign(nuevo, { salida: null, version: null, estado: 'running', reabierta: true });
        estado = 'activo';
      } else if (elegida?.accion === 'rechazar_revision') {
        previo.estado = 'review';
        estado = 'en_revision';
      }
    }
    pasos.push(nuevo);
  });
  return { ...t, estado, pasos };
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
/** Quien empieza lo dice en su hueco. Es lo único que demuestra que trabaja. */
export const esSenal = (texto: string | null): boolean => /^EN CURSO\b/i.test(texto ?? '');
/** El último aviso de que alguien empezó un paso, si desde entonces no respondió. */
export function senalDe(t: Trabajo, p: Paso): Suceso | undefined {
  const suyos = deTarea(t, p);
  const i = suyos.map((s) => s.accion).lastIndexOf('senal');
  return i >= 0 && !suyos.slice(i + 1).some((s) => ['recibir', 'cerrar'].includes(s.accion)) ? suyos[i] : undefined;
}

/** Quien no puede seguir empieza su respuesta con BLOQUEADO y explica por qué. */
export const esBloqueo = (texto: string | null): texto is string => /^BLOQUEAD[OA]\b/i.test(texto ?? '');

export const correcciones = (t: Trabajo, todos: Trabajo[]) =>
  todos.filter((otro) => otro.clave.startsWith(`correccion:${t.id}`));

/** Ni hay una corrección en marcha o terminada, ni se dio por cerrado. */
export const esperaCambios = (t: Trabajo, todos: Trabajo[]) => t.estado === 'en_revision'
  && correcciones(t, todos).every((c) => ['cancelado', 'fallido', 'bloqueado'].includes(c.estado))
  && !t.historial.some((s) => s.accion === 'archivar');

/** Algo que hay que entregar, y con qué se demuestra. */
export interface Entregable {
  clave: string;
  texto: string;
  /** Dónde se publica. Vacío si no se dijo; sin él, es una entrega interna. */
  canal?: string;
  /** Cuántas publicaciones son: un tríptico son tres. */
  piezas: number;
}

export function entregablesDe(t: Trabajo): Entregable[] {
  const { entregables, publicar_en } = t.pasos[0].entrada as Encargo;
  const canales = publicar_en ?? [...new Set(t.imagenes.flatMap((i) => i.uso ?? []))];
  const lista = [
    ...lineasDe(entregables).map((texto, i): Entregable => ({ clave: `entregable:${i + 1}`, texto, piezas: 1 })),
    ...canales.map((canal): Entregable => ({
      clave: `canal:${canal.toLowerCase()}`, texto: `Publicación en ${canal}`, canal,
      piezas: Math.max(1, t.imagenes.filter((i) => i.turno && i.uso?.toLowerCase() === canal.toLowerCase()).length),
    })),
  ];
  if (lista.length) return lista;
  return [t.departamento === 'creative'
    ? { clave: 'publicacion', texto: 'Publicación', canal: '', piezas: 1 }
    : { clave: 'entregable:1', texto: 'Resultado entregado', piezas: 1 }];
}

const DOMINIOS: Record<string, string[]> = {
  linkedin: ['linkedin.com', 'lnkd.in'], instagram: ['instagram.com'], facebook: ['facebook.com', 'fb.watch'],
  x: ['x.com', 'twitter.com'], youtube: ['youtube.com', 'youtu.be'], tiktok: ['tiktok.com'],
};

/* Dónde va el identificador de una publicación en cada red. El mismo post se
   copia con otro dominio, otra barra final o parámetros de seguimiento. */
const PUBLICACION: Record<string, RegExp[]> = {
  linkedin: [/(?:activity|share|ugcpost)[:-](\d+)/i, /\/(posts|pulse)\/([^/]+)/i, /^lnkd\.in\/([\w-]+)/i],
  instagram: [/\/(?:p|reels?|tv)\/([\w-]+)/i],
  facebook: [/[?&](?:story_fbid|fbid|v)=([\w-]+)/i, /\/(?:posts|videos|reel|permalink)\/(?:[^/]+\/)*([\w-]+)/i,
    /\/share\/(?:[a-z]\/)?([\w-]+)/i, /^fb\.watch\/([\w-]+)/i],
  x: [/\/status(?:es)?\/(\d+)/i],
  youtube: [/[?&]v=([\w-]+)/i, /^youtu\.be\/([\w-]+)/i, /\/(?:shorts|live|embed)\/([\w-]+)/i],
  tiktok: [/\/(?:video|photo)\/(\d+)/i, /^(?:vm|vt)\.tiktok\.com\/([\w-]+)/i, /\/t\/([\w-]+)/i],
};
const SEGUIMIENTO = /^(?:utm_.*|igsh|igshid|img_index|fbclid|gclid|mibextid|rcm|trk|trackingid|si|ref|ref_src|ref_url|hl|lang)$/i;

/** Qué publicación es, aunque el enlace venga escrito de otra forma. Nulo si en
    una red conocida no lleva a ninguna. Que exista de verdad no se comprueba. */
export function publicacion(canal: string, u: URL): string | null {
  const sitio = u.hostname.toLowerCase().replace(/^(?:www|m|mobile|web)\./, '');
  const ruta = u.pathname.replace(/%3A/gi, ':').replace(/\/+$/, '');
  const red = PUBLICACION[canal.toLowerCase()];
  if (red) {
    const hallado = red.map((r) => r.exec(sitio + ruta + u.search)).find(Boolean);
    return hallado ? `${canal.toLowerCase()}:${hallado.at(-1)}` : null;
  }
  const resto = [...u.searchParams].filter(([k]) => !SEGUIMIENTO.test(k)).sort().map((p) => p.join('=')).join('&');
  return `${sitio}${ruta}?${resto}`;
}

/** Por qué un texto no demuestra la entrega, o nulo si la demuestra. */
export function faltaEvidencia(e: Entregable, texto: string): string | null {
  if (e.canal === undefined) return texto.trim() ? null : 'Di dónde quedó, a quién le llegó o qué resultado tuvo.';
  const enlaces = leerEnlaces(texto);
  if (!enlaces) return 'Pega el enlace completo de cada publicación, empezando por https://.';
  const urls = enlaces.map((l) => new URL(l));
  if (urls.some((u) => u.pathname.length < 2)) return 'Ese enlace es de la portada, no de una publicación.';
  const dominios = DOMINIOS[e.canal.toLowerCase()];
  if (dominios && !urls.every((u) => dominios.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`)))) {
    return `Hay un enlace que no es de ${e.canal}.`;
  }
  const publicaciones = urls.map((u) => publicacion(e.canal!, u));
  if (publicaciones.includes(null)) return `Hay un enlace de ${e.canal} que no es de una publicación concreta.`;
  const distintos = new Set(publicaciones).size;
  if (distintos < enlaces.length) return 'Hay un enlace repetido: dos llevan a la misma publicación.';
  return distintos < e.piezas ? `Son ${e.piezas} publicaciones y hay ${distintos === 1 ? 'un enlace' : `${distintos} enlaces`}.` : null;
}

/** Lo último que se dijo de un entregable: su evidencia, o por qué no se hará. */
export function constancia(t: Trabajo, e: Entregable): { evidencia?: string; motivo?: string } | null {
  // Lo entregado antes de cambiar de versión no demuestra que se entregó esta.
  const acciones = t.historial.map((s) => s.accion);
  const desde = Math.max(acciones.lastIndexOf('reabrir'), acciones.lastIndexOf('adoptar')) + 1;
  const ultimo = t.historial.slice(desde)
    .filter((s) => ['evidencia', 'descartar_entregable'].includes(s.accion) && s.detalle.entregable === e.clave).at(-1);
  if (!ultimo) return null;
  if (ultimo.accion === 'descartar_entregable') return { motivo: ultimo.detalle.motivo };
  // Si después se añadieron piezas, lo que había ya no alcanza.
  return faltaEvidencia(e, ultimo.detalle.evidencia) ? null : { evidencia: ultimo.detalle.evidencia };
}

/** Lo que demuestra cada entrega, para enseñarlo. Vacío si no hay nada. */
export const evidencias = (t: Trabajo): string[] => (t.estado !== 'completado' ? [] : entregablesDe(t).flatMap((e) => {
  const c = constancia(t, e);
  return c ? [`${e.texto}: ${c.evidencia ? c.evidencia.trim().replace(/\n+/g, ' ') : `no se hará. ${c.motivo}`}`] : [];
}));

/** El resultado está aprobado, pero falta entregar algo o demostrar que se hizo.
    La oficina no publica ni envía nada. */
export const porEntregar = (t: Trabajo): Entregable[] =>
  (t.estado === 'completado' ? entregablesDe(t).filter((e) => !constancia(t, e)) : []);
export const esperaEntrega = (t: Trabajo) => porEntregar(t).length > 0;

/** Si algo de lo que hay que entregar es una publicación. */
export const sePublica = (t: Trabajo) => entregablesDe(t).some((e) => e.canal !== undefined);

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
  if (t.estado === 'propuesto' && t.enMandato) return t.espera.length ? `Espera a ${t.espera.join(', ')}` : 'Por empezar';
  // «En curso» es solo lo que alguien dijo que empezó, no lo que está a la espera.
  const turno = turnoDe(t);
  if (turno && (turno.estado !== 'running' || turno.reabierta) && !senalDe(t, turno)) return 'Encargado';
  if (t.estado !== 'completado') return ESTADOS[t.estado];
  const todos = entregablesDe(t);
  const hechos = todos.filter((e) => constancia(t, e)?.evidencia);
  const faltan = porEntregar(t).length;
  if (!faltan) return hechos.some((e) => e.canal !== undefined) ? 'Publicado' : hechos.length ? 'Entregado' : 'Cerrado sin entrega';
  if (porAprobar(t).length) return 'Imágenes por aprobar';
  if (faltan < todos.length) return `Entrega parcial, ${todos.length - faltan} de ${todos.length}`;
  if (!sePublica(t)) return 'Aprobado, sin entregar';
  return t.imagenes.length ? 'Listo para publicar' : 'Texto aprobado, sin publicar';
}

/** Si lo siguiente lo tiene que hacer la persona que lleva la oficina. */
export const decidePersona = (t: Trabajo, todos: Trabajo[]) => (t.estado === 'propuesto' && !t.enMandato)
  || !!conVersionNueva(t) || respuestaPorAceptar(t) !== null || esperaCambios(t, todos) || esperaEntrega(t);

/** La siguiente acción, para quien lea el encargo sin conocerlo. */
export function siguiente(t: Trabajo, todos: Trabajo[]): string {
  if (t.estado === 'propuesto') return t.enMandato ? 'esperar a lo que necesita' : 'autorizar el encargo';
  if (conVersionNueva(t)) return 'elegir entre la versión nueva y la aceptada';
  const respuesta = respuestaPorAceptar(t);
  if (esBloqueo(respuesta)) return 'responder al bloqueo';
  if (respuesta) return 'leer la respuesta y aceptarla o pedir cambios';
  const turno = turnoDe(t);
  if (turno) return `${turno.agente} ${VERBO[turno.accion] ?? turno.accion}${turno.reabierta ? ' la versión nueva' : ''}`;
  if (esperaCambios(t, todos)) return 'pedir la corrección o cerrar';
  if (!esperaEntrega(t)) return 'ninguna';
  if (porAprobar(t).length) return 'aprobar las imágenes';
  return `entregar y anotar la evidencia de ${porEntregar(t).map((e) => e.texto.replace(/\.$/, '')).join('; ')}`;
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
