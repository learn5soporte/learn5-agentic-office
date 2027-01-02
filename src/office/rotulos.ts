import type { Slug } from '../domain/types';

/** El centro de cada rótulo, en porcentaje del encuadre: junto a su sala y sin
    tapar a nadie. */
export const ROTULOS: Record<Slug, { x: number; y: number }> = {
  strategy: { x: 50, y: 5 },
  growth: { x: 17.5, y: 17 },
  creative: { x: 82.5, y: 17 },
  operations: { x: 12.5, y: 34 },
  innovation: { x: 87.5, y: 34 },
  finance: { x: 13.5, y: 77 },
  tech: { x: 86.5, y: 77 },
  lobby: { x: 50, y: 89 },
};
