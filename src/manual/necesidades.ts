/* Mandatos de trabajo: la persona describe una necesidad, la oficina propone
   cómo repartirla entre especialidades y, cuando ella autoriza el reparto, cada
   parte se vuelve un encargo. El reparto lo sugieren reglas fijas, no un modelo:
   es un borrador que se corrige antes de autorizar. */
import { porSlug } from '../domain/departamentos';
import { ESPECIALIDADES, especialidad, type Ejecutor } from '../domain/especialidades';
import { AGENTES } from './agentes';
import type { NuevoTrabajo, Trabajo } from './oficina';
import { codigo, correcciones, esperaEntrega, evidencias, situacion } from './trabajos';

export interface Parte {
  n: number;
  especialidad: string;
  titulo: string;
  encargo: string;
  /** Uno por línea. */
  entregables: string;
  ejecutor: string;
  revisor: string | null;
  /** Las partes anteriores cuyo resultado necesita. */
  depende: number[];
}

export interface Necesidad {
  id: string;
  titulo: string;
  texto: string;
  creada: string;
  partes: Parte[];
  autorizada: string | null;
  cancelada: string | null;
  cerrada: { cuando: string; nota: string } | null;
  /** Partes de las que se decidió prescindir, y por qué. */
  omitidas: Record<number, string>;
}

export interface SucesoNecesidad { id: string; accion: string; cuando: string; detalle: Record<string, any> }

export const codigoNecesidad = (n: Pick<Necesidad, 'id'>) => `MT-${n.id.slice(0, 8)}`;
export const claveParte = (id: string, n: number) => `necesidad:${id}:${n}`;

/** Las necesidades tal como quedan después de todo lo que se anotó de ellas. */
export function leerNecesidades(sucesos: SucesoNecesidad[]): Necesidad[] {
  const todas = new Map<string, Necesidad>();
  for (const { id, accion, cuando, detalle: d } of sucesos) {
    if (accion === 'registrar') {
      todas.set(id, { id, titulo: d.titulo, texto: d.texto, partes: d.partes, creada: cuando, autorizada: null, cancelada: null, cerrada: null, omitidas: {} });
    }
    const n = todas.get(id);
    if (!n) continue;
    if (accion === 'repartir') n.partes = d.partes;
    if (accion === 'autorizar') n.autorizada = cuando;
    if (accion === 'cancelar') n.cancelada = cuando;
    if (accion === 'omitir') n.omitidas[d.parte] = d.motivo;
    if (accion === 'cerrar') n.cerrada = { cuando, nota: d.nota };
  }
  return [...todas.values()].reverse();
}

const llano = (texto: string) => ` ${texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ')} `;
export const nombreDe = (e: Ejecutor, persona: string) => (e === 'humano' ? persona : e);

/** Una parte nueva, con lo que la ficha de la especialidad trae de partida. */
export function parteDe(id: string, titulo: string, persona: string): Omit<Parte, 'n' | 'depende'> {
  const e = especialidad(id)!;
  return {
    especialidad: id, titulo: `${e.nombre}: ${titulo}`.slice(0, 120), encargo: e.funcion, entregables: e.entregables.join('\n'),
    ejecutor: nombreDe(e.ejecutor, persona), revisor: nombreDe(e.revisor, persona),
  };
}

/** Pone cada parte después de las que necesita, y las numera desde 1. */
export function ordenar(partes: Omit<Parte, 'n' | 'depende'>[]): Parte[] {
  const ids = new Set(partes.map((p) => p.especialidad));
  const puestas: typeof partes = [];
  const poner = (p: (typeof partes)[number]) => {
    if (puestas.includes(p)) return;
    especialidad(p.especialidad)!.depende.filter((d) => ids.has(d)).forEach((d) => poner(partes.find((x) => x.especialidad === d)!));
    puestas.push(p);
  };
  partes.forEach(poner);
  return puestas.map((p, i) => ({
    ...p, n: i + 1,
    depende: puestas.slice(0, i).flatMap((x, j) => (especialidad(p.especialidad)!.depende.includes(x.especialidad) ? [j + 1] : [])),
  }));
}

/** Qué especialidades parece pedir un texto. Vacío si ninguna palabra lo dice. */
export function sugerir(texto: string, titulo: string, persona: string): Parte[] {
  const t = llano(`${titulo} ${texto}`);
  return ordenar(ESPECIALIDADES.filter((e) => e.pistas.some((p) => t.includes(llano(p)))).map((e) => parteDe(e.id, titulo, persona)));
}

/** Por qué un reparto no se puede autorizar. Vacío si se puede. */
export function problemasReparto(partes: Parte[], persona: string): string[] {
  const nombres = [...AGENTES.map((a) => a.nombre), persona];
  if (!partes.length) return ['elige al menos una especialidad'];
  return partes.flatMap((p, i) => [
    ...(p.n === i + 1 ? [] : ['las partes no están numeradas en orden']),
    ...(especialidad(p.especialidad) ? [] : [`«${p.especialidad}» no es una especialidad`]),
    ...(p.titulo.trim() && p.encargo.trim() ? [] : [`la parte ${p.n} no dice qué hay que hacer`]),
    ...(p.entregables.trim() ? [] : [`la parte ${p.n} no tiene entregables`]),
    ...(nombres.includes(p.ejecutor) ? [] : [`la parte ${p.n} no tiene un responsable conocido`]),
    ...(p.revisor === null || nombres.includes(p.revisor) ? [] : [`la parte ${p.n} no tiene un revisor conocido`]),
    ...(p.revisor !== null && p.revisor === p.ejecutor && p.ejecutor !== persona ? [`en la parte ${p.n}, nadie revisa su propio trabajo`] : []),
    ...(p.depende.every((d) => Number.isInteger(d) && d >= 1 && d < p.n) ? [] : [`la parte ${p.n} depende de una que no va antes`]),
  ]);
}

/** El encargo que nace de una parte. */
export function trabajoDe(n: Necesidad, p: Parte, persona: string): NuevoTrabajo {
  const e = especialidad(p.especialidad)!;
  return {
    clave: claveParte(n.id, p.n), titulo: p.titulo.trim(), departamento: e.departamento, redacta: p.ejecutor,
    // La persona siempre decide al final: como revisora no es un paso aparte.
    revisa: p.revisor === persona ? null : p.revisor,
    entregables: p.entregables.trim(), especialidades: [p.especialidad], dependeDe: p.depende.map((d) => claveParte(n.id, d)),
    instrucciones: [
      `Parte ${p.n} de ${n.partes.length} del mandato ${codigoNecesidad(n)} · ${porSlug(e.departamento)!.nombre} · ${e.nombre}`,
      `Necesidad completa:\n${n.texto.trim()}`,
      `Tu parte:\n${p.encargo.trim()}`,
      `Cómo se trabaja en esta especialidad:\n${e.instrucciones.map((i) => `- ${i}`).join('\n')}`,
      'Si falta información indispensable, responde BLOQUEADO con una pregunta. Distingue hechos, supuestos y borradores. Nombra solo archivos que existan. No publiques, envíes, gastes ni cambies producción.',
    ].join('\n\n'),
  };
}

/** El encargo que vale ahora: el original o su última corrección. */
export function vigenteDe(t: Trabajo, todos: Trabajo[]): Trabajo {
  const sigue = correcciones(t, todos).filter((c) => !['cancelado', 'fallido'].includes(c.estado))
    .sort((a, b) => a.creado.localeCompare(b.creado)).at(-1);
  return sigue ? vigenteDe(sigue, todos) : t;
}

export type EstadoNecesidad = 'por_autorizar' | 'en_marcha' | 'por_cerrar' | 'cerrado' | 'cancelado';
export const ESTADO_NECESIDAD: Record<EstadoNecesidad, string> = {
  por_autorizar: 'Por autorizar', en_marcha: 'En marcha', por_cerrar: 'Todo entregado, falta cerrar', cerrado: 'Cerrado', cancelado: 'Cancelado',
};

export interface Avance { parte: Parte; trabajo: Trabajo | null; terminada: boolean; texto: string }

/** Cómo va cada parte, según los encargos reales. */
export const avances = (n: Necesidad, todos: Trabajo[]): Avance[] => n.partes.map((parte) => {
  const primero = todos.find((t) => t.clave === claveParte(n.id, parte.n));
  const trabajo = primero ? vigenteDe(primero, todos) : null;
  const omitida = n.omitidas[parte.n];
  return {
    parte, trabajo, terminada: omitida !== undefined || (trabajo?.estado === 'completado' && !esperaEntrega(trabajo)),
    texto: omitida !== undefined ? `No se hará. ${omitida}` : trabajo ? situacion(trabajo) : 'Sin autorizar',
  };
});

export function estadoNecesidad(n: Necesidad, todos: Trabajo[]): EstadoNecesidad {
  if (n.cancelada) return 'cancelado';
  if (n.cerrada) return 'cerrado';
  if (!n.autorizada) return 'por_autorizar';
  return avances(n, todos).every((a) => a.terminada) ? 'por_cerrar' : 'en_marcha';
}

/** Por qué no se puede cerrar, o nulo. Cerrar exige haber entregado algo. */
export function faltaCerrar(n: Necesidad, todos: Trabajo[]): string | null {
  if (estadoNecesidad(n, todos) !== 'por_cerrar') return 'Todavía hay partes sin entregar.';
  return avances(n, todos).some((a) => a.trabajo && evidencias(a.trabajo).length) ? null
    : 'No hay evidencia de ninguna entrega. Si ya no hace falta, cancélalo.';
}

/** El reparto, como lo lee cualquiera de los agentes en la bandeja. */
export const textoReparto = (n: Necesidad, todos: Trabajo[]) => [
  `Necesidad:\n${n.texto.trim()}`,
  `Reparto:\n${avances(n, todos).map(({ parte: p, trabajo, texto }) => {
    const e = especialidad(p.especialidad)!;
    return `${p.n}. ${porSlug(e.departamento)!.nombre}, ${e.nombre}. Lo hace ${p.ejecutor}${p.revisor ? ` y lo revisa ${p.revisor}` : ''}.`
      + ` ${p.depende.length ? `Necesita antes: ${p.depende.join(', ')}.` : 'No espera a nadie.'} ${trabajo ? `${codigo(trabajo)}: ` : ''}${texto}`;
  }).join('\n')}`,
  ...(n.cerrada ? [`Cierre:\n${n.cerrada.nota}`] : []),
].join('\n\n');
