import { describe, expect, it } from 'vitest';
import { encargoProduccion, entregablesProduccion, ENTREGABLES_PRODUCCION } from '../manual/produccion';

describe('plantilla de producción instruccional', () => {
  it('conserva el brief y encadena siete funciones', () => {
    const texto = encargoProduccion('  Curso de inducción para nuevos docentes  ');
    expect(texto).toContain('Curso de inducción para nuevos docentes');
    expect(texto.match(/^[1-7]\. /gm)).toHaveLength(7);
    expect(texto).toContain('BLOQUEADO');
    expect(texto).toContain('No publiques');
    expect(texto).toContain('revisión independiente');
  });
  it('rechaza un brief vacío', () => {
    expect(() => encargoProduccion('   ')).toThrow();
  });
  it('añade entregables extra sin borrar los siete estándar', () => {
    expect(entregablesProduccion()).toBe(ENTREGABLES_PRODUCCION);
    expect(entregablesProduccion('  Ficha imprimible  ')).toBe(ENTREGABLES_PRODUCCION + '\nFicha imprimible');
  });
});
