import type { Slug } from '../domain/types';

/* CALIBRACIÓN sobre office-base.webp (1536 × 1024, proporción 3:2).
   Todo en porcentaje del encuadre: cambiar el render por otro con el mismo
   encuadre no obliga a tocar una línea de código.
   Punto de partida: hotspots.json del kit, verificado sobre el arte real. */
export interface Caja { x: number; y: number; w: number; h: number }

export const SALAS: Record<Slug, Caja> = {
  strategy:   { x: 21, y: 8,  w: 58, h: 18 },
  growth:     { x: 12, y: 28, w: 28, h: 14 },
  creative:   { x: 60, y: 28, w: 28, h: 14 },
  operations: { x: 9,  y: 44, w: 31, h: 14 },
  innovation: { x: 60, y: 44, w: 31, h: 14 },
  finance:    { x: 9,  y: 59, w: 28, h: 13 },
  tech:       { x: 63, y: 59, w: 28, h: 13 },
  lobby:      { x: 35, y: 75, w: 30, h: 15 },
};

/* Esquina superior izquierda de cada rótulo: pegado al techo de su sala, para
   que se vea el mobiliario. */
export const ROTULOS: Record<Slug, { x: number; y: number }> = {
  strategy:   { x: 41.5, y: 9.6 },
  growth:     { x: 13.2, y: 28.4 },
  creative:   { x: 61,   y: 28.4 },
  operations: { x: 10,   y: 44.2 },
  innovation: { x: 61,   y: 44.2 },
  finance:    { x: 9.5,  y: 60.2 },
  tech:       { x: 61,   y: 60.2 },
  lobby:      { x: 42,   y: 75.2 },
};

/* Centro y diámetro del núcleo, en el atrio. */
export const NUCLEO = { x: 49.8, y: 50.1, ancho: 19.6 };

/* Del núcleo a cada sala por el canto de los forjados, en píxeles del arte. */
export const TRAZAS: Record<Slug, string> = {
  strategy:   'M765 370 V268 H330 M765 268 H1200',
  growth:     'M645 437 H105',
  creative:   'M885 437 H1420',
  operations: 'M645 595 H80',
  innovation: 'M885 595 H1445',
  finance:    'M765 660 V712 Q620 712 540 741 H115',
  tech:       'M765 660 V712 Q910 712 990 741 H1405',
  lobby:      'M765 660 V770',
};

/* Dónde se para cada personaje: los pies sobre el suelo de su planta.
   `alto` es la altura del personaje en porcentaje del encuadre, ajustada al
   mobiliario de esa planta (la recepción está más cerca de cámara). */
export const PUESTOS: Record<Slug, { x: number; y: number }[]> = {
  strategy:   [{ x: 26, y: 26.5 }, { x: 33, y: 26.5 }, { x: 65, y: 26.5 }],
  growth:     [{ x: 15, y: 42.5 }, { x: 23, y: 42.5 }, { x: 31, y: 42.5 }],
  creative:   [{ x: 63, y: 42.5 }, { x: 71, y: 42.5 }, { x: 79, y: 42.5 }],
  operations: [{ x: 13, y: 58.3 }, { x: 21, y: 58.3 }, { x: 29, y: 58.3 }],
  innovation: [{ x: 64, y: 58.3 }, { x: 72, y: 58.3 }, { x: 80, y: 58.3 }],
  finance:    [{ x: 13, y: 72.5 }, { x: 21, y: 72.5 }, { x: 29, y: 72.5 }],
  tech:       [{ x: 65, y: 72.5 }, { x: 73, y: 72.5 }, { x: 81, y: 72.5 }],
  lobby:      [{ x: 38, y: 92 },   { x: 62, y: 92 }],
};

export const ALTO_PERSONAJE: Record<Slug, number> = {
  strategy: 8, growth: 8.5, creative: 8.5, operations: 8.5,
  innovation: 8.5, finance: 9, tech: 9, lobby: 12,
};

export const estilo = (c: Caja) => ({
  left: `${c.x}%`, top: `${c.y}%`, width: `${c.w}%`, height: `${c.h}%`,
});
