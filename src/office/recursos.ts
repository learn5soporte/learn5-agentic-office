/* Los renders de la oficina (los genera `arte/`) y dónde va cada cosa en ellos. */
import type { Slug } from '../domain/types';
import planos from './planos.json';

type Punto = [number, number];
const porNombre = (archivos: Record<string, string>): Record<string, string> => Object.fromEntries(
  Object.entries(archivos).map(([ruta, url]) => [ruta.replace(/^.*\/|\.webp$/g, ''), url]));

export const SALA = porNombre(import.meta.glob('../assets/hq/salas/*.webp', { eager: true, query: '?url', import: 'default' }));
export const FIGURA = porNombre(import.meta.glob('../assets/hq/figuras/*.webp', { eager: true, query: '?url', import: 'default' }));
export const GESTO = porNombre(import.meta.glob('../assets/hq/gestos/*.webp', { eager: true, query: '?url', import: 'default' }));
export const RETRATO = porNombre(import.meta.glob('../assets/hq/retratos/*.webp', { eager: true, query: '?url', import: 'default' }));

/** Todo en porcentaje del encuadre, salvo `metros`, que es su ancho. */
export const SEDE = planos.sede as unknown as {
  metros: number; figura: number; nucleo: Punto; radio: number;
  puestos: Record<string, Punto>; trazas: Record<Slug, [Punto, Punto]>; suelos: Record<Slug, Punto[]>;
};
export const PLANO = planos.salas as unknown as Record<Slug, { proporcion: number; metros: number; puestos: Record<string, Punto> }>;
export const MEDIDA = planos.figura as unknown as { ancho: number; alto: number; pies: Punto; momentos: number };
/** En las salas los personajes son un poco mayores que el mobiliario, para leerlos bien. */
export const ESCALA_SALA = 1.2;
