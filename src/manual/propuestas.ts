/* Un encargo también puede nacer fuera de la oficina: un agente lo propone en
   la bandeja con un código propio, y la persona decide si se registra. */
import { DEPTOS_SIN_LOBBY } from '../domain/departamentos';
import { ESPECIALIDADES } from '../domain/especialidades';
import { AGENTES } from './agentes';
import type { NuevoTrabajo, Trabajo } from './oficina';

export interface Propuesta {
  codigo: string;
  trabajo: NuevoTrabajo;
  /** Lo que hay que arreglar en Notion antes de registrarla. */
  problemas: string[];
}

export const clavePropuesta = (codigo: string) => `propuesta:${codigo.toUpperCase()}`;
/** El código con el que se propuso un encargo, si nació así. */
export const origen = (t: Pick<Trabajo, 'clave'>) => /^propuesta:(.+)$/.exec(t.clave)?.[1] ?? null;

const CAMPO = /^(Título|Departamento|Responsable|Revisor|Entregables|Publicar en|Especialidades):[ \t]*(.*)$/i;
/** Los sitios donde se publica, separados por comas y sin repetir. */
export const canales = (texto: string) => texto.split(',').map((c) => c.trim())
  .filter((c, i, todos) => c && todos.findIndex((o) => igual(o, c)) === i);
const igual = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

/** Por qué un trabajo no se puede registrar tal como está. Es la última puerta:
    vale para lo que llega de Notion y para lo que se escribe en la oficina. */
export function problemasTrabajo(t: NuevoTrabajo, persona?: string): string[] {
  const agente = (nombre: string) => AGENTES.some((a) => a.nombre === nombre);
  return [
    ...(t.titulo.trim() ? [] : ['falta el título']),
    ...(t.instrucciones.trim() ? [] : ['falta el encargo']),
    ...(DEPTOS_SIN_LOBBY.some((d) => d.slug === t.departamento) ? [] : [`«${t.departamento}» no es un departamento`]),
    ...(agente(t.redacta) || (!!persona && t.redacta === persona) ? [] : [`«${t.redacta}» no es un responsable conocido`]),
    ...(t.revisa === null || agente(t.revisa) ? [] : [`«${t.revisa}» no es un revisor conocido`]),
    ...(t.revisa !== null && t.revisa === t.redacta ? ['nadie revisa su propio trabajo'] : []),
  ];
}

/** `persona`: quien lleva la oficina. Un nombre que no se reconoce no se
    adivina: se dice, y la propuesta no se puede registrar hasta corregirlo. */
export function leerPropuesta(codigo: string, texto: string, persona: string): Propuesta {
  const campos: Record<string, string> = {};
  const lineas = texto.trim().split('\n');
  let ultimo = '';
  while (lineas.length) {
    const linea = lineas[0].trim();
    const campo = CAMPO.exec(linea);
    if (campo) campos[ultimo = campo[1].toLowerCase()] = campo[2].trim();
    // Los entregables pueden ir en varias líneas, cada una con su guion.
    else if (ultimo === 'entregables' && /^(?:[-*•]|\d+[.)])\s/.test(linea)) campos.entregables = `${campos.entregables}\n${linea}`.trim();
    else if (linea) break;
    lineas.shift();
  }
  const { título = '', responsable = '', revisor = '', entregables = '' } = campos;
  const quien = (nombre: string) => (igual(nombre, persona) || igual(nombre, 'la persona')
    ? persona : AGENTES.find((a) => igual(a.nombre, nombre))?.nombre);
  // Por su nombre o por su identificador, separadas por comas.
  const pedidas = canales(campos.especialidades ?? '').map((e) => ({ e, id: ESPECIALIDADES.find((x) => igual(x.nombre, e) || x.id === e)?.id }));
  const nombres = [...AGENTES.map((a) => a.nombre), persona].join(', ');
  const dep = DEPTOS_SIN_LOBBY.find((d) => [d.nombre, d.rotulo, d.slug].some((n) => igual(n, campos.departamento ?? '')));
  const redacta = quien(responsable);
  const nadie = igual(revisor, 'ninguno');
  const revisa = quien(revisor);
  const instrucciones = lineas.join('\n').trim();
  return {
    codigo,
    trabajo: {
      clave: clavePropuesta(codigo), titulo: título, instrucciones, entregables,
      publicarEn: canales(campos['publicar en'] ?? ''), especialidades: pedidas.flatMap((p) => p.id ?? []),
      departamento: dep?.slug ?? '', redacta: redacta ?? responsable,
      // La persona siempre decide al final: como revisora no es un paso aparte.
      revisa: revisa && revisa !== persona ? revisa : null,
    },
    problemas: [
      ...(título ? [] : ['falta el título']),
      ...(dep ? [] : [campos.departamento ? `«${campos.departamento}» no es un departamento` : 'falta el departamento']),
      ...(redacta ? [] : [responsable ? `«${responsable}» no es un responsable conocido (${nombres})` : 'falta el responsable']),
      ...(revisa || nadie ? [] : [revisor ? `«${revisor}» no es un revisor conocido (${nombres} o ninguno)` : 'falta el revisor, o la palabra ninguno']),
      ...(revisa && revisa === redacta && revisa !== persona ? ['nadie revisa su propio trabajo'] : []),
      ...pedidas.filter((p) => !p.id).map((p) => `«${p.e}» no es una especialidad`),
      ...(entregables ? [] : ['faltan los entregables']), ...(instrucciones ? [] : ['falta el encargo']),
    ],
  };
}
