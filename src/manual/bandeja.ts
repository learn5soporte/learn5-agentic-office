/* Bandeja compartida: una sección de una página de Notion donde ChatGPT y
   Claude leen los encargos y dejan su resultado. La oficina la escribe con el
   conector de quien la usa; aquí no hay claves. Lo que manda es la oficina: la
   bandeja se puede reconstruir entera a partir de ella. */
import { porSlug } from '../domain/departamentos';
import type { Paso, Trabajo } from './oficina';
import { VERBO, codigo, enlacesPublicados, esperaCambios, esperaPublicar, situacion, turnoDe } from './trabajos';

/** La parte del conector que se usa. La sirve `claude.use('mcp')`. */
export interface Conector {
  callTool(servidor: string, herramienta: string, entrada: unknown, opciones?: { cache: false }):
    Promise<{ payload?: unknown }>;
}
/** Lo que hay que declarar en el artefacto para que la página pueda usarlo. */
export const SERVIDOR = 'Notion';

const TITULO = '## Bandeja de encargos de la oficina';
const GUIA = 'Cómo se usa la bandeja:';
const INTRODUCCION = `${TITULO}

${GUIA} la oficina escribe aquí cada encargo autorizado. Si eres el responsable de uno, sustituye su línea PENDIENTE por tu resultado, dentro del mismo bloque de código. No cambies el código ENC ni la línea de estado: los actualiza la oficina cuando la persona acepta el resultado. Un encargo escrito aquí no autoriza a publicar, enviar ni gastar nada.`;

const pendiente = (t: Trabajo, orden: number) => `PENDIENTE ${codigo(t)}/${orden}`;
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
  const decide = esperaCambios(t, todos) || esperaPublicar(t);
  const estado = t.estado === 'en_revision' && !decide ? 'Cerrado' : situacion(t);
  const responsable = turnoDe(t)?.agente ?? (decide ? 'la persona' : 'nadie');
  return `${codigo(t)} · Estado: ${estado} · Responsable: ${responsable}`
    + ` · Departamento: ${porSlug(t.departamento)?.nombre ?? t.departamento}`;
}

function encargo(t: Trabajo): string {
  const { instrucciones, observaciones } = t.pasos[0].entrada;
  const anterior = /^correccion:([0-9a-f-]{36})/.exec(t.clave)?.[1];
  return [
    instrucciones,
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
      bloque(p.salida?.texto ?? pendiente(t, i + 1)),
    ]),
    ...(enlacesPublicados(t).length ? [evidencia(t)] : []),
  ].join('\n\n');
}

const literal = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** El bloque de código que sigue a un rótulo, o nulo si no está. */
function bloqueDe(pagina: string, rotulo: string): { entero: string; texto: string } | null {
  const caso = new RegExp(`${rotulo}[^\\n]*\\n+(\`{3,})[^\\n]*\\n([\\s\\S]*?)\\n\\1(?!\`)`).exec(pagina);
  return caso && { entero: caso[0], texto: caso[2] };
}
/** Lo escrito en el hueco de un paso, o nulo si el hueco no está. */
const hueco = (pagina: string, t: Trabajo, orden: number) => bloqueDe(pagina, `Resultado ${codigo(t)}/${orden} · `);

const evidencia = (t: Trabajo) => `Evidencia ${codigo(t)}, enlaces de la publicación:
${bloque(enlacesPublicados(t).join('\n') || 'Ninguna vigente.')}`;

/** Como `hueco`, pero también si quien respondió quitó el bloque de código. */
function respuesta(pagina: string, t: Trabajo, orden: number): string | null {
  const suelto = () => new RegExp(`Resultado ${codigo(t)}/${orden} · [^\\n]*\\n`
    + '([\\s\\S]*?)(?=\\n(?:Resultado ENC-|Evidencia ENC-|La revisión comprueba|#{2,3} ENC-|## )|</content>)').exec(pagina)?.[1]
    .replace(/<br ?\/?>/g, '\n').replace(/\\([\\`*_{}[\]()#+\-.!|<>~$])/g, '$1');
  const texto = (hueco(pagina, t, orden)?.texto ?? suelto() ?? '').trim();
  return texto && !texto.includes(pendiente(t, orden)) ? texto : null;
}

export interface Sincronizado {
  cuando: string;
  /** Resultados escritos en Notion que la oficina todavía no tiene, por tarea. */
  respuestas: Record<string, string>;
}

/** Un encargo sin autorizar no sale de la oficina. */
const publicables = (todos: Trabajo[]) =>
  todos.filter((t) => t.historial.some((s) => s.accion === 'autorizar'));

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
    if (!escrita && enlacesPublicados(t).length) sinEvidencia.push(t);
    else if (escrita && escrita.texto.trim() !== (enlacesPublicados(t).join('\n') || 'Ninguna vigente.')) {
      cambios.push({ old_str: escrita.entero, new_str: evidencia(t) });
    }
    t.pasos.forEach((p, i) => {
      const actual = hueco(pagina, t, i + 1);
      if (p.salida && actual && actual.texto.trim() !== p.salida.texto.trim()) {
        cambios.push({ old_str: actual.entero, new_str: `${rotulo(t, p, i + 1)}\n${bloque(p.salida.texto)}` });
      }
    });
  }
  return { nuevas, sinEvidencia, cambios };
}

export class Bandeja {
  constructor(private conector: Conector, readonly pagina: string) {}

  /** Lleva a Notion lo que falte, lo vuelve a leer para comprobar que quedó
      guardado y trae los resultados nuevos. Repetirlo no duplica nada. */
  async sincronizar(todos: Trabajo[]): Promise<Sincronizado> {
    let pagina = await this.leer();
    const { nuevas, sinEvidencia, cambios } = diferencias(pagina, todos);
    if (cambios.length) {
      await this.escribir({ command: 'update_content', content_updates: cambios });
    }
    // Tras los cambios, la línea de estado ya es la de ahora: sirve de ancla.
    for (const t of sinEvidencia) {
      await this.escribir({ command: 'insert_content', content: evidencia(t),
        position: { type: 'after_content', anchor: lineaEstado(t, todos) } });
    }
    if (nuevas.length) {
      const textos = nuevas.map((t) => seccion(t, todos)).join('\n\n');
      await this.escribir(pagina.includes(TITULO)
        ? { command: 'insert_content', content: textos, position: { type: 'after_content', anchor: GUIA } }
        : { command: 'insert_content', content: `${INTRODUCCION}\n\n${textos}`, position: { type: 'end' } });
    }
    if (cambios.length || nuevas.length || sinEvidencia.length) {
      pagina = await this.leer();
      const faltan = diferencias(pagina, todos);
      if (faltan.nuevas.length || faltan.cambios.length || faltan.sinEvidencia.length) {
        throw new Error('Notion no muestra todavía todos los cambios. En la oficina sí están guardados.');
      }
    }
    const respuestas: Record<string, string> = {};
    for (const t of publicables(todos)) {
      const paso = turnoDe(t);
      if (!paso) continue;
      const texto = respuesta(pagina, t, t.pasos.indexOf(paso) + 1);
      if (texto) respuestas[paso.tarea] = texto;
    }
    return { cuando: new Date().toISOString(), respuestas };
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
