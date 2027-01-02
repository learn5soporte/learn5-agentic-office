/* Bandeja compartida: una sección de una página de Notion donde ChatGPT y
   Claude leen los encargos y dejan su resultado. La oficina la escribe con el
   conector de quien la usa; aquí no hay claves. Lo que manda es la oficina: la
   bandeja se puede reconstruir entera a partir de ella. */
import { porSlug } from '../domain/departamentos';
import type { Paso, Trabajo } from './oficina';
import { ROTULO_MANDATO, SIN_MANDATO } from './mandato';
import { ESTADO_NECESIDAD, codigoNecesidad, avances, estadoNecesidad, textoReparto, type Necesidad } from './necesidades';
import { leerPropuesta, clavePropuesta, origen, type Propuesta } from './propuestas';
import {
  VERBO, esSenal, senalDe, codigo, decidePersona, evidencias, porDecidir, recibidas, respondidos, revisadoPor, revisionesCaducadas, siguiente, situacion,
  textoEncargo, turnoDe, versionActual, notaVersion,
} from './trabajos';

/** La parte del conector que se usa. La sirve `claude.use('mcp')`. */
export interface Conector {
  callTool(servidor: string, herramienta: string, entrada: unknown, opciones?: { cache: false }):
    Promise<{ payload?: unknown }>;
}
/** Lo que hay que declarar en el artefacto para que la página pueda usarlo. */
export const SERVIDOR = 'Notion';

const TITULO = '## Bandeja de encargos de la oficina';
const GUIA = 'Cómo se usa la bandeja:';
// Los encargos se insertan justo debajo de la guía, así que va la última.
const INTRODUCCION = `${TITULO}

Cómo se propone un encargo nuevo: si el trabajo no tiene código ENC, busca antes que no esté ya aquí. Después añade al final de esta sección una línea que diga Propuesta, un código corto y estable, y dos puntos. Debajo, un bloque de código con una línea para cada campo (Título, Departamento, Responsable, Revisor, Entregables y, si aplican, Publicar en y Especialidades; cada uno seguido de dos puntos). Escribe los nombres exactos, y «ninguno» si no hace falta revisor. Si hay varios entregables, uno por línea con guion. A continuación, el objetivo y lo que hay que hacer. No empieces hasta que la persona lo registre y aparezca con su código ENC.

${GUIA} la oficina escribe aquí cada encargo autorizado. Si eres el responsable de uno, escribe primero EN CURSO y tu nombre en su lugar, para que se vea que empezaste, y después sustitúyelo por tu resultado, dentro del mismo bloque de código; si no puedes seguir, escribe ahí BLOQUEADO y qué necesitas. No cambies el código ENC ni la línea de estado: los actualiza la oficina. Un encargo escrito aquí no autoriza a publicar, enviar ni gastar nada: el presupuesto adicional es de 0 USD.`;

const pendiente = (t: Trabajo, orden: number) => `PENDIENTE ${codigo(t)}/${orden}`;
/* Lo que la oficina añade en un hueco para quien tiene que responder. */
/* La que se escribía antes: puede seguir en la página. */
const notaAntigua = (n: number) => `Versión para revisar: ${n}. Empieza tu respuesta con APROBADO o CAMBIOS y añade una línea que diga «Versión revisada:» y su número.`;
const notaCaducada = (texto: string, n: number) => (n
  ? `Revisión anterior, de la versión ${n}. Ya no vale para la actual:\n${texto}`
  : `Revisión anterior, que no dice qué versión revisó. No vale hasta que lo diga:\n${texto}`);
const notasBloqueo = (t: Trabajo, p: Paso) =>
  respondidos(t, p).map((b) => `Bloqueo anterior: ${b.motivo}\nRespuesta de la persona: ${b.respuesta}`);
const notas = (t: Trabajo, p: Paso): string[] => [
  ...(p.accion === 'revisar' ? [notaVersion(versionActual(t, revisadoPor(t, p)!) ?? 1)] : []),
  ...revisionesCaducadas(t, p).map((r) => notaCaducada(r.texto, r.sobre)),
  ...notasBloqueo(t, p),
];
/** Quien cambia solo la línea PENDIENTE deja debajo las notas de la oficina,
    quizá de una versión anterior. No son parte de su respuesta. */
function sinNotas(t: Trabajo, p: Paso, texto: string): string {
  if (p.accion !== 'revisar') return notasBloqueo(t, p).reduce((resto, n) => resto.replace(`\n\n${n}`, ''), texto).trim();
  const versiones = Array.from({ length: Math.max(1, revisadoPor(t, p)!.versiones.length) }, (_, i) => i + 1);
  return [
    ...versiones.map(notaVersion), ...versiones.map(notaAntigua),
    ...recibidas(t, p).flatMap((r) => [0, ...versiones].map((n) => notaCaducada(r, n))),
    ...notasBloqueo(t, p),
  ].reduce((resto, n) => resto.replace(`\n\n${n}`, ''), texto).trim();
}
/** Lo que la oficina pone en el hueco de un paso. */
const contenido = (t: Trabajo, p: Paso, orden: number) =>
  p.salida?.texto ?? [pendiente(t, orden), ...notas(t, p)].join('\n\n');
const rotulo = (t: Trabajo, p: Paso, orden: number) =>
  `Resultado ${codigo(t)}/${orden} · ${p.agente} ${VERBO[p.accion] ?? p.accion}:`;

/** Un texto ajeno va dentro de un bloque de código, que Notion no interpreta. */
function bloque(texto: string): string {
  const cercas = texto.match(/`{3,}/g) ?? [];
  const cerca = '`'.repeat(Math.max(3, ...cercas.map((c) => c.length + 1)));
  return `${cerca}plain text\n${texto}\n${cerca}`;
}
const enLinea = (texto: string) => texto.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#|~$^]/g, '\\$&');

function lineaEstado(t: Trabajo, todos: Trabajo[]): string {
  const decide = decidePersona(t, todos);
  const estado = t.estado === 'en_revision' && !decide ? 'Cerrado' : situacion(t);
  const responsable = decide ? 'la persona' : turnoDe(t)?.agente ?? 'nadie';
  return `${codigo(t)} · Estado: ${estado} · Responsable: ${responsable}`
    + ` · Departamento: ${porSlug(t.departamento)?.nombre ?? t.departamento} · Siguiente: ${siguiente(t, todos)}`
    + (t.pasos.length > 1 && versionActual(t, t.pasos[0]) ? ` · Versión del resultado: ${versionActual(t, t.pasos[0])}` : '');
}

function encargo(t: Trabajo): string {
  const { instrucciones, entregables, publicar_en, observaciones } = t.pasos[0].entrada;
  const anterior = /^correccion:([0-9a-f-]{36})/.exec(t.clave)?.[1];
  return [
    textoEncargo({ instrucciones, entregables, publicar_en }),
    ...(origen(t) ? [`Origen: propuesta ${origen(t)}`] : []),
    ...(t.apoyos.length ? [`Parte de estos resultados ya aceptados, que están en esta página: ${t.apoyos.map((a) => a.codigo).join(', ')}.`] : []),
    ...(observaciones ? [`Cambios pedidos sobre ${codigo({ id: anterior ?? '' })}:\n${observaciones}`] : []),
  ].join('\n\n');
}

export function seccion(t: Trabajo, todos: Trabajo[]): string {
  return [
    `### ${codigo(t)} · ${enLinea(t.nombre)}`,
    lineaEstado(t, todos),
    'Encargo:',
    bloque(encargo(t)),
    ...t.pasos.flatMap((p, i) => [
      ...(p.accion === 'revisar' ? ['La revisión comprueba si el resultado anterior cumple el encargo. Di primero si lo apruebas; si no, enumera los cambios.'] : []),
      rotulo(t, p, i + 1),
      bloque(porDecidir(t, p) ?? contenido(t, p, i + 1)),
    ]),
    ...(evidencias(t).length ? [evidencia(t)] : []),
  ].join('\n\n');
}

/** Un mandato de trabajo: la necesidad completa, quién hace cada parte y cómo va.
    Lo escribe solo la oficina; el trabajo se entrega en el hueco de cada encargo. */
function lineaNecesidad(n: Necesidad, todos: Trabajo[]): string {
  const partes = avances(n, todos);
  return `${codigoNecesidad(n)} · Mandato: ${ESTADO_NECESIDAD[estadoNecesidad(n, todos)]} · Partes terminadas: ${partes.filter((a) => a.terminada).length} de ${partes.length}`;
}
const reparto = (n: Necesidad, todos: Trabajo[]) => `Reparto ${codigoNecesidad(n)}, solo para consultar:\n${bloque(textoReparto(n, todos))}`;
export const seccionNecesidad = (n: Necesidad, todos: Trabajo[]) =>
  [`### ${codigoNecesidad(n)} · ${enLinea(n.titulo)}`, lineaNecesidad(n, todos), reparto(n, todos)].join('\n\n');

/** Lo mismo que `diferencias`, para los mandatos autorizados. */
export function diferenciasNecesidades(pagina: string, necesidades: Necesidad[], todos: Trabajo[]) {
  const nuevas: Necesidad[] = [];
  const cambios: { old_str: string; new_str: string }[] = [];
  for (const n of necesidades.filter((x) => x.autorizada)) {
    const estado = new RegExp(`${codigoNecesidad(n)} · Mandato: [^\\n]*`).exec(pagina)?.[0];
    if (!estado) { nuevas.push(n); continue; }
    if (estado.trim() !== lineaNecesidad(n, todos)) cambios.push({ old_str: estado, new_str: lineaNecesidad(n, todos) });
    const escrito = bloqueDe(pagina, `Reparto ${codigoNecesidad(n)}`);
    if (escrito && juntar(escrito.texto) !== juntar(textoReparto(n, todos))) cambios.push({ old_str: escrito.entero, new_str: reparto(n, todos) });
  }
  return { nuevas, cambios };
}

const literal = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** El bloque de código que sigue a un rótulo, o nulo si no está. */
function bloqueDe(pagina: string, rotulo: string): { entero: string; texto: string } | null {
  const caso = new RegExp(`${rotulo}[^\\n]*\\n+(\`{3,})[^\\n]*\\n([\\s\\S]*?)\\n\\1(?!\`)`).exec(pagina);
  return caso && { entero: caso[0], texto: caso[2] };
}
/** Lo escrito en el hueco de un paso, o nulo si el hueco no está. */
const hueco = (pagina: string, t: Trabajo, orden: number) => bloqueDe(pagina, `Resultado ${codigo(t)}/${orden} · `);

const textoEvidencia = (t: Trabajo) => evidencias(t).join('\n') || 'Ninguna vigente.';
const evidencia = (t: Trabajo) => `Evidencia ${codigo(t)}, dónde está lo entregado:
${bloque(textoEvidencia(t))}`;

/** Como `hueco`, pero también si quien respondió quitó el bloque de código. */
function respuesta(pagina: string, t: Trabajo, orden: number): string | null {
  const suelto = () => new RegExp(`Resultado ${codigo(t)}/${orden} · [^\\n]*\\n`
    + '([\\s\\S]*?)(?=\\n(?:Resultado ENC-|Evidencia ENC-|Propuesta [\\w-]+:|La revisión comprueba|#{2,3} (?:ENC|MT)-|Reparto MT-|## )|</content>)').exec(pagina)?.[1]
    .replace(/<br ?\/?>/g, '\n').replace(/\\([\\`*_{}[\]()#+\-.!|<>~$])/g, '$1');
  const texto = sinNotas(t, t.pasos[orden - 1], (hueco(pagina, t, orden)?.texto ?? suelto() ?? '').trim());
  return texto && !esSenal(texto) && !texto.includes(pendiente(t, orden)) ? texto : null;
}
/** El aviso de que alguien empezó, sin lo que la oficina puso debajo. */
function senal(pagina: string, t: Trabajo, orden: number): string | null {
  const texto = hueco(pagina, t, orden)?.texto.trim() ?? null;
  return esSenal(texto) ? texto!.split('\n')[0].trim() : null;
}

export interface Sincronizado {
  cuando: string;
  /** Resultados escritos en Notion que la oficina todavía no tiene, por tarea. */
  respuestas: Record<string, string>;
  /** Avisos de que alguien empezó, por tarea. */
  senales: Record<string, string>;
  /** Encargos que alguien propuso en Notion y la oficina no ha registrado. */
  propuestas: Propuesta[];
  /** Códigos ENC escritos en la página que esta oficina nunca autorizó. */
  ajenos: string[];
  /** Encargos cuyo texto en Notion ya no es el que la persona autorizó. */
  alterados: string[];
}

/* La página la puede editar cualquiera con acceso. La oficina no sabe quién
   escribió qué, pero sí lo que ella autorizó: lo que no coincide, se dice. */
const juntar = (texto: string) => texto.replace(/\s+/g, ' ').trim();
export function sospechas(pagina: string, todos: Trabajo[]): Pick<Sincronizado, 'ajenos' | 'alterados'> {
  const propios = publicables(todos);
  const escritos = new Set([...pagina.matchAll(/(ENC-[0-9a-f]{8}) · Estado: /g)].map((m) => m[1]));
  return {
    ajenos: [...escritos].filter((c) => !propios.some((t) => codigo(t) === c)),
    alterados: propios.filter((t) => {
      const escrito = encargoEscrito(pagina, t);
      return escrito && juntar(escrito.texto) !== juntar(encargo(t));
    }).map(codigo),
  };
}
/** El bloque «Encargo:» de un encargo, tal como está ahora en la página. */
function encargoEscrito(pagina: string, t: Trabajo) {
  const desde = pagina.indexOf(`${codigo(t)} · Estado: `);
  if (desde < 0) return null;
  const resto = pagina.slice(desde);
  return bloqueDe(resto.slice(0, resto.indexOf(`Resultado ${codigo(t)}/1 · `)), 'Encargo:');
}

function propuestas(pagina: string, todos: Trabajo[], persona: string): Propuesta[] {
  const vistas = new Map<string, Propuesta>();
  for (const [, id] of pagina.matchAll(/(?:^|\n)[ \t]*Propuesta ([A-Za-z0-9][\w-]{1,60})\b[^\n]*\n+`{3}/g)) {
    const clave = clavePropuesta(id);
    const texto = bloqueDe(pagina, `Propuesta ${literal(id)}\\b`)?.texto;
    if (texto && !vistas.has(clave) && !todos.some((t) => t.clave === clave)) {
      vistas.set(clave, leerPropuesta(id, texto, persona));
    }
  }
  return [...vistas.values()];
}

/** Un encargo sin autorizar no sale de la oficina, salvo para decir que una
    propuesta se descartó. */
const publicables = (todos: Trabajo[]) =>
  todos.filter((t) => t.historial.some((s) => s.accion === 'autorizar')
    || (origen(t) !== null && t.estado === 'cancelado'));

/** Los cambios que faltan para que la página diga lo mismo que la oficina. */
export function diferencias(pagina: string, todos: Trabajo[]): {
  nuevas: Trabajo[]; sinEvidencia: Trabajo[]; cambios: { old_str: string; new_str: string }[];
} {
  const nuevas: Trabajo[] = [];
  const sinEvidencia: Trabajo[] = [];
  const cambios: { old_str: string; new_str: string }[] = [];
  for (const t of publicables(todos)) {
    const estado = new RegExp(`${literal(codigo(t))} · Estado: [^\\n]*`).exec(pagina)?.[0];
    if (!estado) { nuevas.push(t); continue; }
    const debe = lineaEstado(t, todos);
    if (estado.trim() !== debe) cambios.push({ old_str: estado, new_str: debe });
    const escrita = bloqueDe(pagina, `Evidencia ${codigo(t)}`);
    if (!escrita && evidencias(t).length) sinEvidencia.push(t);
    else if (escrita && escrita.texto.trim() !== textoEvidencia(t)) {
      cambios.push({ old_str: escrita.entero, new_str: evidencia(t) });
    }
    t.pasos.forEach((p, i) => {
      const actual = hueco(pagina, t, i + 1);
      const escrito = actual && (respuesta(pagina, t, i + 1) ?? actual.texto.trim());
      const debe = contenido(t, p, i + 1);
      // Solo se sustituye lo que la oficina ya guardó y la persona ya decidió:
      // una versión que nadie ha visto no se pisa.
      // Quien avisó de que empezó está escribiendo ahí: no se toca.
      if (!p.salida && esSenal(escrito ?? null)) return;
      const decidido = !!escrito?.includes(pendiente(t, i + 1))
        || ([...recibidas(t, p), ...p.versiones].includes(escrito!) && porDecidir(t, p) !== escrito);
      if (actual && escrito !== debe.trim() && decidido) {
        cambios.push({ old_str: actual.entero, new_str: `${rotulo(t, p, i + 1)}\n${bloque(debe)}` });
      }
    });
  }
  return { nuevas, sinEvidencia, cambios };
}

export class Bandeja {
  constructor(private conector: Conector, readonly pagina: string, private persona = 'la persona') {}

  /** Lleva a Notion lo que falte, lo vuelve a leer para comprobar que quedó
      guardado y trae los resultados nuevos. Repetirlo no duplica nada. */
  async sincronizar(todos: Trabajo[], mandato: string | null = null, necesidades: Necesidad[] = []): Promise<Sincronizado> {
    let pagina = await this.leer();
    const { nuevas, sinEvidencia, cambios } = diferencias(pagina, todos);
    const mandatos = diferenciasNecesidades(pagina, necesidades, todos);
    cambios.push(...mandatos.cambios);
    const dicho = new RegExp(`${literal(ROTULO_MANDATO)}[^\\n]*`).exec(pagina)?.[0];
    // Una línea que diga que hay mandato sin que la oficina lo tenga se corrige.
    const debe = mandato ?? (dicho && SIN_MANDATO);
    if (dicho && debe && dicho.trim() !== debe) cambios.push({ old_str: dicho, new_str: debe });
    if (cambios.length) {
      await this.escribir({ command: 'update_content', content_updates: cambios });
    }
    // Tras los cambios, la línea de estado ya es la de ahora: sirve de ancla.
    for (const t of sinEvidencia) {
      await this.escribir({ command: 'insert_content', content: evidencia(t),
        position: { type: 'after_content', anchor: lineaEstado(t, todos) } });
    }
    if (nuevas.length || mandatos.nuevas.length) {
      const textos = [...mandatos.nuevas.map((n) => seccionNecesidad(n, todos)), ...nuevas.map((t) => seccion(t, todos))].join('\n\n');
      await this.escribir(pagina.includes(TITULO)
        ? { command: 'insert_content', content: textos, position: { type: 'after_content', anchor: GUIA } }
        : { command: 'insert_content', content: `${INTRODUCCION}\n\n${textos}`, position: { type: 'end' } });
    }
    const falta = !!debe && !dicho && pagina.includes(TITULO);
    if (falta) {
      await this.escribir({ command: 'insert_content', content: debe, position: { type: 'after_content', anchor: TITULO } });
    }
    if (cambios.length || nuevas.length || mandatos.nuevas.length || sinEvidencia.length || falta) {
      pagina = await this.leer();
      const faltan = diferencias(pagina, todos);
      const otras = diferenciasNecesidades(pagina, necesidades, todos);
      if (otras.nuevas.length || otras.cambios.length || faltan.nuevas.length || faltan.cambios.length || faltan.sinEvidencia.length || (debe && !pagina.includes(debe) && pagina.includes(TITULO) && (falta || dicho))) {
        throw new Error('Notion no muestra todavía todos los cambios. En la oficina sí están guardados.');
      }
    }
    const respuestas: Record<string, string> = {};
    const senales: Record<string, string> = {};
    for (const t of publicables(todos)) {
      if (['cancelado', 'fallido'].includes(t.estado)) continue;
      t.pasos.forEach((p, i) => {
        const texto = respuesta(pagina, t, i + 1);
        const aviso = p.salida ? null : senal(pagina, t, i + 1);
        if (aviso && senalDe(t, p)?.detalle.texto !== aviso) senales[p.tarea] = aviso;
        if (texto && texto !== p.salida?.texto.trim() && texto !== recibidas(t, p).at(-1)) respuestas[p.tarea] = texto;
      });
    }
    return { cuando: new Date().toISOString(), respuestas, senales, propuestas: propuestas(pagina, todos, this.persona), ...sospechas(pagina, todos) };
  }

  /** Vuelve a escribir el encargo que la persona autorizó, si alguien lo cambió. */
  async restaurar(t: Trabajo) {
    const escrito = encargoEscrito(await this.leer(), t);
    if (escrito) {
      await this.escribir({ command: 'update_content', content_updates: [{ old_str: escrito.entero, new_str: `Encargo:\n${bloque(encargo(t))}` }] });
    }
  }

  private async leer(): Promise<string> {
    const { payload } = await this.llamar('notion-fetch', { id: this.pagina });
    const datos = typeof payload === 'string' ? JSON.parse(payload) : payload;
    const texto = datos?.text;
    // A medias, un encargo que ya está parecería nuevo y se duplicaría.
    if (typeof texto !== 'string' || !texto.includes('</content>') || datos.truncated || datos.metadata?.truncated) {
      throw new Error('Notion no devolvió la página completa, así que no se ha escrito nada.');
    }
    return texto;
  }

  private escribir(orden: Record<string, unknown>) {
    return this.llamar('notion-update-page', { page_id: this.pagina, ...orden });
  }

  private async llamar(herramienta: string, entrada: unknown) {
    try {
      return await this.conector.callTool(SERVIDOR, herramienta, entrada, { cache: false });
    } catch (error) {
      throw new Error(explicar(error));
    }
  }
}

function explicar(error: unknown): string {
  const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string };
  if (['needs_reauth', 'server_not_connected', 'server_not_found', 'selection_required'].includes(code)) {
    return 'Notion no está conectado. Revísalo en claude.ai, en Ajustes, Conectores.';
  }
  if (['not_in_manifest', 'consent_required', 'approval_required', 'blocked_by_policy', 'not_granted'].includes(code)) {
    return 'La oficina no tiene tu permiso para usar Notion. Vuelve a intentarlo y acéptalo cuando Claude lo pregunte.';
  }
  return `Notion no respondió bien. ${message}`.trim();
}

/** El conector del artefacto, o nulo si la oficina está abierta en otro sitio. */
export async function elegirConector(): Promise<Conector | null> {
  return (await (window as any).claude?.use?.('mcp')) ?? null;
}

/** El identificador que hay dentro de un enlace de Notion, o nulo. */
export function idDePagina(enlace: string): string | null {
  const sinConsulta = enlace.trim().split(/[?#]/)[0].replace(/-/g, '');
  return /([0-9a-f]{32})$/i.exec(sinConsulta)?.[1].toLowerCase() ?? null;
}
