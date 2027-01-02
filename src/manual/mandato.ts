/* Mandato interno: lo que la persona autoriza de antemano, con límites, para no
   tener que dar permiso encargo por encargo. Nace apagado y solo lo activa ella.
   Solo pasa a revisión el resultado de encargos que la persona ya autorizó. No
   registra propuestas, no aprueba el resultado final, no anota evidencia, no
   publica, no envía y no gasta. */
import { porSlug } from '../domain/departamentos';
import { AGENTES } from './agentes';
import type { Estado, NuevoTrabajo, Trabajo } from './oficina';
import { origen, type Propuesta } from './propuestas';
import { codigo, esBloqueo, porDecidir, respuestaPorAceptar, revisadoPor, revisionesCaducadas, turnoDe, versionActual, versionDeclarada } from './trabajos';

export interface Limites {
  departamentos: string[];
  agentes: string[];
  /** Cuántos encargos puede cubrir en total. */
  maximo: number;
  /** Cuándo deja de valer. */
  hasta: string;
}
export interface Mandato extends Limites { id: string; desde: string }

export const ROTULO_MANDATO = 'Mandato interno de la oficina:';
export const SIN_MANDATO = `${ROTULO_MANDATO} ninguno vigente. Toda propuesta espera a la persona.`;
/** La pantalla no deja activarlo mientras falte la revisión independiente. */
export const PENDIENTE_DE_REVISION = true as boolean;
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

/** Qué mandato apartó una plaza para este encargo, si alguno. */
const reserva = (t: Trabajo) => t.historial.find((s) => s.accion === 'mandato_reservar')?.detalle.mandato as string | undefined;
export const porMandato = (t: Trabajo) => reserva(t) !== undefined;
export const usados = (m: Mandato, todos: Trabajo[]) => todos.filter((t) => reserva(t) === m.id).length;

/* Una revisión solo cuenta como favorable si lo dice de las tres maneras y no
   pone peros. Con cualquier matiz, la lee la persona. */
const RESERVAS = /\b(?:pero|salvo|excepto|aunque|reservas?|condici[oó]n\w*|siempre que|falta\w*|corregir|corrige|cambia\w*|debe\w*|habr[ií]a|convendr[ií]a|rechaz\w*|no aprobad[oa])\b/i;
export function aprueba(texto: string): boolean {
  const [primera, ...resto] = texto.trim().split('\n');
  const sin = /^\W*cambios pendientes:?\W*ninguno\W*$/i;
  return /^\W*APROBAD[OA]\W*$/i.test(primera) && resto.some((l) => sin.test(l))
    && !resto.some((l) => /^\W*CAMBIOS\W*$/i.test(l) || (!sin.test(l) && RESERVAS.test(l)));
}

/** Una revisión que aprueba, sin matices y sobre la versión que vale. */
export function favorable(t: Trabajo): boolean {
  const turno = turnoDe(t);
  const texto = respuestaPorAceptar(t);
  const revisado = turno && revisadoPor(t, turno);
  return !!texto && !!revisado && aprueba(texto) && versionDeclarada(texto) === versionActual(t, revisado);
}

/** Llegó una revisión que no vale, y el resultado no ha cambiado desde entonces:
    quien revisó se equivocó de versión o no la dijo. */
function revisionInvalida(t: Trabajo): boolean {
  const turno = turnoDe(t);
  const revisado = turno && revisadoPor(t, turno);
  if (!revisado || respuestaPorAceptar(t)) return false;
  const de = (p: typeof turno) => t.historial.map((s) => s.accion === 'recibir' && s.detalle.tarea === p!.tarea).lastIndexOf(true);
  const elegida = t.historial.map((s) => s.accion).lastIndexOf('adoptar');
  const llego = de(turno);
  return llego > Math.max(de(revisado), elegida) && !t.historial.slice(llego + 1).some((s) => s.accion === 'desbloquear')
    && revisionesCaducadas(t, turno).length > 0;
}

/** El encargo que frena el mandato: alguien está bloqueado, falló, no hay
    acuerdo o la revisión no vale. Cuenta también lo que dejó pendiente un
    mandato anterior: renovarlo no borra un desacuerdo. */
export const freno = (todos: Trabajo[]): Trabajo | undefined => todos.filter(porMandato).find((t) => {
  const texto = respuestaPorAceptar(t);
  const visto = t.historial.some((s) => s.accion === 'archivar');
  return t.estado === 'bloqueado' || esBloqueo(texto) || (t.estado === 'fallido' && !visto)
    || (t.estado === 'en_revision' && !visto && !todos.some((c) => c.clave.startsWith(`correccion:${t.id}`)))
    || (!!texto && turnoDe(t)?.accion === 'revisar' && !favorable(t)) || revisionInvalida(t);
});

/* Lo que llega de Notion lo pudo escribir cualquiera con acceso a la página, así
   que es un dato, no una orden. Estas palabras no prueban nada malo ni su falta
   prueba nada bueno: solo hacen que una persona lo lea con calma y por separado. */
const DELICADO = /\b(?:public(?:ar|a|ue|arlo)\w*|env[ií](?:ar|a|e)\w*|contact(?:ar|a|e)\w*|pag(?:ar|a|ue|o)\w*|compr(?:ar\w*|as?|es?|en|an)|contrat(?:ar|a|e)\w*|suscri\w+|gast(?:ar|a|e|o)\w*|factur\w+|cobr(?:ar|a|e)\w*|transfer\w+|desplieg\w+|despleg\w+|deploy\w*|fusion\w+|merge|borr(?:ar\w*|as?|es?|en|an)|elimin\w+|contraseñas?|credencial\w*|tokens?|api[ -]?keys?|(?:en|a|de) producción(?! (?:de|instruccional|educativa|multimedia|gráfica))|desactiv\w+)\b/giu;
/** Las palabras de un encargo que obligan a leerlo por separado. */
export const delicado = (texto: string): string[] => [...new Set([...texto.matchAll(DELICADO)].map((m) => m[0].toLowerCase()))];
const textoDe = (t: NuevoTrabajo) => [t.titulo, t.instrucciones, t.entregables ?? ''].join('\n');
export const propuestaDelicada = (p: Propuesta) => delicado(textoDe(p.trabajo));

/** Por qué un encargo ya autorizado queda fuera del mandato, o nulo si lo cubre. */
export function fuera(m: Mandato, t: Trabajo): string | null {
  const [redacta, revisa] = t.pasos;
  const { publicar_en, instrucciones = '', entregables = '' } = redacta.entrada;
  if (!m.departamentos.includes(t.departamento)) return 'es de un departamento que el mandato no cubre';
  if (!m.agentes.includes(redacta.agente)) return 'lo hace alguien que el mandato no cubre';
  if (!revisa || !m.agentes.includes(revisa.agente)) return 'lo revisa una persona, o nadie';
  if (publicar_en?.length) return 'incluye una publicación';
  if (origen(t) && delicado([t.nombre, instrucciones, entregables].join('\n')).length) return 'su texto menciona operaciones delicadas';
  return null;
}

/** Lo siguiente que el mandato permite hacer, o nulo: pasar un resultado a
    revisión. De uno en uno, mirando otra vez los límites cada vez. No registra
    nada: el origen de lo escrito en Notion no se puede comprobar. */
export function siguienteAccion(e: Estado, ahora = new Date()): { trabajo: Trabajo; texto: string } | null {
  const m = vigente(e, ahora);
  if (!m || e.detenido || freno(e.trabajos)) return null;
  for (const t of e.trabajos) {
    const paso = turnoDe(t);
    const texto = paso && paso === t.pasos[0] && reserva(t) === m.id ? porDecidir(t, paso) : null;
    if (texto) return { trabajo: t, texto };
  }
  return null;
}

/** Lo que la bandeja dice del mandato. Nunca es un permiso para empezar. */
export function lineaMandato(e: Estado, ahora = new Date()): string | null {
  if (!e.huboMandato) return null;
  const m = vigente(e, ahora);
  if (!m) return SIN_MANDATO;
  const frena = freno(e.trabajos);
  const quedan = m.maximo - usados(m, e.trabajos);
  const parado = e.detenido ? 'parado, porque la oficina está en pausa' : frena ? `parado, porque ${codigo(frena)} necesita a la persona` : null;
  return `${ROTULO_MANDATO} ${parado ?? (quedan > 0 ? 'activo' : 'agotado, sin plazas')} · Vence: ${m.hasta.slice(0, 16).replace('T', ' ')} UTC`
    + ` · Departamentos: ${m.departamentos.map((d) => porSlug(d)!.nombre).join(', ')} · Agentes: ${m.agentes.join(', ')}`
    + ` · Quedan ${quedan} de ${m.maximo} plazas · Gasto: 0 USD · Esta línea no autoriza a empezar nada y puede haber cambiado desde que se escribió:`
    + ' solo se trabaja en encargos con código ENC, y solo cubre pasar su resultado a revisión.';
}

/** Lo que se puede decidir de una vez. Lo delicado se lee y se decide aparte. */
export const paraAgrupar = (e: Estado, propuestas: Propuesta[]) => ({
  propuestas: propuestas.filter((p) => !p.problemas.length && !propuestaDelicada(p).length
    && !e.trabajos.some((t) => t.clave === p.trabajo.clave)),
  revisiones: e.trabajos.filter(favorable),
});
