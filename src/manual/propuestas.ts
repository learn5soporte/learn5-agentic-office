/* Un encargo también puede nacer fuera de la oficina: un agente lo propone en
   la bandeja con un código propio, y la persona decide si se registra. */
import { DEPTOS_SIN_LOBBY } from '../domain/departamentos';
import { AGENTES } from './agentes';
import type { NuevoTrabajo, Trabajo } from './oficina';

export interface Propuesta {
  codigo: string;
  trabajo: NuevoTrabajo;
  /** Lo que no trae y hace falta para registrarla. */
  faltan: string[];
}

export const clavePropuesta = (codigo: string) => `propuesta:${codigo.toUpperCase()}`;
/** El código con el que se propuso un encargo, si nació así. */
export const origen = (t: Pick<Trabajo, 'clave'>) => /^propuesta:(.+)$/.exec(t.clave)?.[1] ?? null;

const CAMPO = /^(Título|Departamento|Responsable|Revisor|Entregables):[ \t]*(.*)$/i;
const igual = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

/** `persona`: quien lleva la oficina; se encarga de lo que no es de un agente. */
export function leerPropuesta(codigo: string, texto: string, persona: string): Propuesta {
  const campos: Record<string, string> = {};
  const lineas = texto.trim().split('\n');
  while (lineas.length) {
    const campo = CAMPO.exec(lineas[0].trim());
    if (!campo && lineas[0].trim()) break;
    if (campo) campos[campo[1].toLowerCase()] = campo[2].trim();
    lineas.shift();
  }
  const agente = (nombre = '') => AGENTES.find((a) => igual(a.nombre, nombre))?.nombre;
  const dep = DEPTOS_SIN_LOBBY.find((d) => [d.nombre, d.rotulo, d.slug].some((n) => igual(n, campos.departamento ?? '')));
  const redacta = agente(campos.responsable) ?? persona;
  const revisa = agente(campos.revisor) ?? null;
  const instrucciones = lineas.join('\n').trim();
  return {
    codigo,
    trabajo: {
      clave: clavePropuesta(codigo), titulo: campos['título'] ?? '', instrucciones, entregables: campos.entregables,
      departamento: dep?.slug ?? '', redacta, revisa: revisa === redacta ? null : revisa,
    },
    faltan: [
      ...(campos['título'] ? [] : ['Título']), ...(dep ? [] : ['Departamento']), ...(campos.responsable ? [] : ['Responsable']),
      ...(campos.entregables ? [] : ['Entregables']), ...(instrucciones ? [] : ['el encargo']),
    ],
  };
}
