/* Mandato interno: lo que la persona autoriza de antemano, con límites, para no
   tener que dar permiso encargo por encargo. Nace apagado y solo lo activa ella.
   Registra propuestas y pasa resultados a revisión. No aprueba el resultado
   final, no anota evidencia, no publica, no envía y no gasta. */
import { porSlug } from '../domain/departamentos';
import { AGENTES } from './agentes';
import type { Estado, Trabajo } from './oficina';
import type { Propuesta } from './propuestas';
import { codigo, esBloqueo, porDecidir, respuestaPorAceptar, revisadoPor, turnoDe, versionActual, versionDeclarada } from './trabajos';

export interface Limites {
  departamentos: string[];
  agentes: string[];
  /** Cuántos encargos puede registrar en total. */
  maximo: number;
  /** Cuándo deja de valer. */
  hasta: string;
}
export interface Mandato extends Limites { id: string; desde: string }

export const ROTULO_MANDATO = 'Mandato interno de la oficina:';
export const SIN_MANDATO = `${ROTULO_MANDATO} ninguno vigente. Toda propuesta espera a la persona.`;
export const DIAS_MAXIMOS = 30;
export const ENCARGOS_MAXIMOS = 50;

/** Por qué unos límites no valen, o nulo. */
export function faltaLimites(l: Limites, ahora = new Date()): string | null {
  const dias = (Date.parse(l.hasta) - ahora.getTime()) / 86_400_000;
  if (!l.departamentos.length || l.departamentos.some((d) => !porSlug(d))) return 'Elige al menos un departamento.';
  // Uno hace y otro revisa: con un solo agente no hay revisión.
  if (l.agentes.length < 2 || l.agentes.some((a) => !AGENTES.some((x) => x.nombre === a))) return 'Hacen falta al menos dos agentes: uno hace y otro revisa.';
  if (!Number.isInteger(l.maximo) || l.maximo < 1 || l.maximo > ENCARGOS_MAXIMOS) return `Los encargos van de 1 a ${ENCARGOS_MAXIMOS}.`;
  if (!(dias > 0 && dias <= DIAS_MAXIMOS)) return `La duración va de 1 a ${DIAS_MAXIMOS} días.`;
  return null;
}

export const vigente = (e: Estado, ahora = new Date()): Mandato | null =>
  (e.mandato && Date.parse(e.mandato.hasta) > ahora.getTime() ? e.mandato : null);

const registro = (t: Trabajo) => t.historial.find((s) => s.accion === 'mandato_registrar')?.detalle.mandato as string | undefined;
export const usados = (m: Mandato, todos: Trabajo[]) => todos.filter((t) => registro(t) === m.id).length;

/** El primer renglón dice APROBADO, y nada más. Con matices, decide la persona. */
export const aprueba = (texto: string) => /^\W*APROBAD[OA]\W*$/i.test(texto.trim().split('\n')[0]);

/** Una revisión que aprueba, sin matices y sobre la versión que vale. */
export function favorable(t: Trabajo): boolean {
  const turno = turnoDe(t);
  const texto = respuestaPorAceptar(t);
  const revisado = turno && revisadoPor(t, turno);
  return !!texto && !!revisado && aprueba(texto) && versionDeclarada(texto) === versionActual(t, revisado);
}

/** El encargo que frena el mandato: alguien está bloqueado o no hay acuerdo. */
export const freno = (m: Mandato, todos: Trabajo[]): Trabajo | undefined => todos.filter((t) => registro(t) === m.id).find((t) => {
  const texto = respuestaPorAceptar(t);
  return t.estado === 'bloqueado' || esBloqueo(texto)
    || (t.estado === 'en_revision' && !t.historial.some((s) => s.accion === 'archivar')
      && !todos.some((c) => c.clave.startsWith(`correccion:${t.id}`)))
    || (!!texto && turnoDe(t)?.accion === 'revisar' && !favorable(t));
});

/** Por qué una propuesta necesita a la persona, o nulo si el mandato la cubre. */
export function fuera(m: Mandato, p: Propuesta): string | null {
  const { departamento, redacta, revisa, publicarEn } = p.trabajo;
  if (p.problemas.length) return 'hay que corregirla';
  if (!m.departamentos.includes(departamento)) return 'es de un departamento que el mandato no cubre';
  if (!m.agentes.includes(redacta)) return 'la hace alguien que el mandato no cubre';
  if (!revisa || !m.agentes.includes(revisa)) return 'pide que la revise una persona, o nadie';
  if (publicarEn?.length) return 'incluye una publicación';
  return null;
}

export type Accion = { tipo: 'registrar'; propuesta: Propuesta } | { tipo: 'revisar'; trabajo: Trabajo; texto: string };

/** Lo siguiente que el mandato permite hacer, o nulo. De una en una: cada paso
    vuelve a mirar los límites con lo que ya se hizo. */
export function siguienteAccion(e: Estado, propuestas: Propuesta[], ahora = new Date()): Accion | null {
  const m = vigente(e, ahora);
  if (!m || e.detenido || freno(m, e.trabajos)) return null;
  for (const t of e.trabajos) {
    const paso = turnoDe(t);
    const texto = paso && paso === t.pasos[0] && registro(t) === m.id ? porDecidir(t, paso) : null;
    if (texto) return { tipo: 'revisar', trabajo: t, texto };
  }
  if (usados(m, e.trabajos) >= m.maximo) return null;
  const propuesta = propuestas.find((p) => !fuera(m, p) && !e.trabajos.some((t) => t.clave === p.trabajo.clave));
  return propuesta ? { tipo: 'registrar', propuesta } : null;
}

/** Lo que la bandeja dice del mandato, para que los agentes sepan qué pueden empezar. */
export function lineaMandato(e: Estado, ahora = new Date()): string | null {
  if (!e.huboMandato) return null;
  const m = vigente(e, ahora);
  if (!m) return SIN_MANDATO;
  const parado = e.detenido ? 'la oficina está en pausa' : freno(m, e.trabajos) && `${codigo(freno(m, e.trabajos)!)} necesita a la persona`;
  const quedan = m.maximo - usados(m, e.trabajos);
  const limites = `Departamentos: ${m.departamentos.map((d) => porSlug(d)!.nombre).join(', ')} · Agentes: ${m.agentes.join(', ')}`
    + ` · Quedan ${quedan} de ${m.maximo} encargos · Gasto: 0 USD`;
  if (parado) return `${ROTULO_MANDATO} parado, porque ${parado}. No empieces nada nuevo · ${limites}`;
  return `${ROTULO_MANDATO} vigente hasta ${m.hasta.slice(0, 16).replace('T', ' ')} UTC · ${limites}`
    + ' · Solo trabajo interno, hecho por un agente y revisado por otro. No cubre publicar, enviar, gastar, fusionar ni tocar producción.'
    + ' Una propuesta completa dentro de estos límites se puede empezar sin esperar el código ENC: deja debajo de ella el resultado, y después la revisión, cada uno en su bloque de código, con las líneas «Resultado CÓDIGO/1:» y «Resultado CÓDIGO/2:».';
}

/** Lo que se puede decidir de una vez: nada de aquí tiene dudas pendientes. */
export const paraAgrupar = (e: Estado, propuestas: Propuesta[]) => ({
  propuestas: propuestas.filter((p) => !p.problemas.length && !e.trabajos.some((t) => t.clave === p.trabajo.clave)),
  revisiones: e.trabajos.filter(favorable),
});

export const porMandato = (t: Trabajo) => registro(t) !== undefined;
