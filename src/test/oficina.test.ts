import { describe, expect, it } from 'vitest';
import { DEPARTAMENTOS, porSlug, DEPTOS_SIN_LOBBY } from '../domain/departamentos';
import { CONTRATO_DATOS, nuevoId } from '../data/adaptador';
import { CAPACIDADES, ETAPAS_METODO, SEGMENTOS, TARIFA_SONNET_5_5, costoEjecucion } from '../domain/core';
import { crearAdaptadorDemo } from '../data/demo';
import { crearAdaptadorReal } from '../data/real';
import { estadoVisible } from '../components/TarjetaAgente';

describe('arquitectura de la oficina', () => {
  it('tiene los ocho espacios definitivos', () => {
    expect(DEPARTAMENTOS).toHaveLength(8);
    expect(DEPTOS_SIN_LOBBY).toHaveLength(7);
    expect(DEPARTAMENTOS.map((d) => d.slug).sort()).toEqual(
      ['creative', 'finance', 'growth', 'innovation', 'lobby', 'operations', 'strategy', 'tech'],
    );
  });

  it('respeta los niveles del documento maestro', () => {
    expect(porSlug('strategy')!.nivel).toBe(1);
    expect([porSlug('growth')!.nivel, porSlug('creative')!.nivel]).toEqual([2, 2]);
    expect([porSlug('operations')!.nivel, porSlug('innovation')!.nivel]).toEqual([3, 3]);
    expect([porSlug('finance')!.nivel, porSlug('tech')!.nivel]).toEqual([4, 4]);
    expect(porSlug('lobby')!.nivel).toBe(0);
  });

  it('no usa la palabra prohibida «Cerebro» en ningún nombre o propósito', () => {
    const texto = JSON.stringify(DEPARTAMENTOS).toLowerCase();
    expect(texto).not.toContain('cerebro');
  });

  it('cada departamento declara propósito, vistas y KPIs', () => {
    DEPARTAMENTOS.forEach((d) => {
      expect(d.proposito.length).toBeGreaterThan(20);
      if (d.slug !== 'lobby') expect(d.kpis.length).toBeGreaterThan(0);
      expect(d.vistas.length).toBeGreaterThan(0);
    });
  });
});

describe('adaptador demo', () => {
  it('es determinista entre cargas, salvo el latido de los agentes', async () => {
    const sinLatido = (d: unknown) =>
      JSON.stringify(d, (k, v) => (k === 'ultimoLatido' ? null : v));
    const a = await crearAdaptadorDemo().cargar();
    const b = await crearAdaptadorDemo().cargar();
    expect(sinLatido(a)).toEqual(sinLatido(b));
  });

  it('mantiene vigente el latido de quien ejecuta, para que el estado sea observable', async () => {
    const d = await crearAdaptadorDemo().cargar();
    const vivos = d.agentes.filter((a) => a.estado === 'working');
    expect(vivos.length).toBeGreaterThan(0);
    vivos.forEach((a) => {
      const edad = Date.now() - new Date(a.ultimoLatido!).getTime();
      expect(edad).toBeLessThan(30 * 60 * 1000);
    });
    /* los que no ejecutan conservan su latido fijo del conjunto */
    expect(d.agentes.find((a) => a.estado === 'error')!.ultimoLatido).toMatch(/^2026-12-05T/);
  });

  it('etiqueta todo evento como demostración', async () => {
    const d = await crearAdaptadorDemo().cargar();
    expect(d.eventos.every((e) => e.modo === 'demo')).toBe(true);
    expect(d.modo).toBe('demo');
  });

  it('no inventa cifras donde no hay fuente', async () => {
    const d = await crearAdaptadorDemo().cargar();
    const pipeline = d.indicadores.growth.find((i) => i.clave === 'valor_pipeline');
    expect(pipeline!.valor).toBe('Sin datos');
    expect(d.oportunidades.every((o) => o.valor === null)).toBe(true);
  });

  it('crea una tarea en cola y la mueve por el flujo', async () => {
    const ad = crearAdaptadorDemo();
    const t = await ad.crearTarea({
      departamento: 'tech', titulo: 'Probar el conector', objetivo: 'x',
      criterioAceptacion: 'sin duplicados', prioridad: 'media', responsable: 'Gelkin', vence: null,
    });
    expect(t.estado).toBe('queued');
    let d = await ad.cargar();
    expect(d.tareas.find((x) => x.id === t.id)!.estado).toBe('queued');
    expect(d.eventos[0].accion).toContain('Probar el conector');

    await ad.moverTarea(t.id, 'running');
    d = await ad.cargar();
    expect(d.tareas.find((x) => x.id === t.id)!.estado).toBe('running');
  });

  it('resuelve aprobaciones', async () => {
    const ad = crearAdaptadorDemo();
    let d = await ad.cargar();
    const ap = d.aprobaciones[0];
    expect(ap.estado).toBe('pendiente');
    await ad.resolverAprobacion(ap.id, 'aprobada');
    d = await ad.cargar();
    expect(d.aprobaciones.find((a) => a.id === ap.id)!.estado).toBe('aprobada');
  });
});

describe('adaptador real', () => {
  it('no muestra métricas ficticias ni datos de demo', async () => {
    const d = await crearAdaptadorReal().cargar();
    expect(d.modo).toBe('real');
    expect(d.conexion.conectado).toBe(false);
    expect(d.tareas).toHaveLength(0);
    expect(d.eventos).toHaveLength(0);
    expect(d.agentes).toHaveLength(0);
    expect(Object.values(d.indicadores).every((v) => v.length === 0)).toBe(true);
  });

  it('conserva los ocho espacios navegables', async () => {
    const d = await crearAdaptadorReal().cargar();
    expect(d.departamentos).toHaveLength(8);
  });

  it('rechaza escrituras mientras no haya backend', async () => {
    const ad = crearAdaptadorReal();
    expect(ad.escribible).toBe(false);
    await expect(ad.moverTarea('x', 'running')).rejects.toThrow();
  });
});

describe('estado de agente', () => {
  const ahora = new Date('2026-12-05T10:00:00-05:00').getTime();
  it('muestra «working» solo con latido vigente', () => {
    expect(estadoVisible('working', '2026-12-05T09:50:00-05:00', ahora)).toBe('working');
  });
  it('degrada a «unknown» si el latido caducó', () => {
    expect(estadoVisible('working', '2026-12-05T08:00:00-05:00', ahora)).toBe('unknown');
    expect(estadoVisible('working', null, ahora)).toBe('unknown');
  });
  it('no toca los demás estados', () => {
    expect(estadoVisible('idle', null, ahora)).toBe('idle');
    expect(estadoVisible('error', null, ahora)).toBe('error');
  });
});


describe('contrato de datos', () => {
  it('cada instantánea declara su versión de contrato', async () => {
    const d = await crearAdaptadorDemo().cargar();
    expect(d.contrato).toBe(CONTRATO_DATOS);
    expect(CONTRATO_DATOS).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('los identificadores nuevos no colisionan', () => {
    const vistos = new Set(Array.from({ length: 500 }, () => nuevoId('tarea')));
    expect(vistos.size).toBe(500);
    expect([...vistos][0].startsWith('tarea_')).toBe(true);
  });

  it('una creación reintentada con la misma clave no duplica la tarea', async () => {
    const a = crearAdaptadorDemo();
    const base = { titulo: 'Prospecto ACME', departamento: 'growth' as const, responsable: 'Agente comercial' };
    const t1 = await a.crearTarea(base as never, 'idem-001');
    const t2 = await a.crearTarea(base as never, 'idem-001');
    expect(t2.id).toBe(t1.id);
    const d = await a.cargar();
    expect(d.tareas.filter((t) => t.id === t1.id)).toHaveLength(1);
  });

  it('sin clave de idempotencia sí crea dos tareas distintas', async () => {
    const a = crearAdaptadorDemo();
    const base = { titulo: 'Llamada de seguimiento', departamento: 'growth' as const, responsable: 'Gelkin' };
    const t1 = await a.crearTarea(base as never);
    const t2 = await a.crearTarea(base as never);
    expect(t2.id).not.toBe(t1.id);
  });

  it('el modo real no escribe y lo dice', async () => {
    const r = crearAdaptadorReal();
    expect(r.escribible).toBe(false);
    await expect(r.crearTarea({} as never)).rejects.toThrow();
  });
});

describe('Business Core · contrato comercial', () => {
  it('el costo de una ejecución sale de los tokens y la tarifa', () => {
    const c = costoEjecucion(
      { tokensEntrada: 60000, tokensSalida: 3000, tokensCache: 0 },
      TARIFA_SONNET_5_5,
    );
    /* 60k × 2/M + 3k × 10/M = 0,12 + 0,03 */
    expect(c).toBeCloseTo(0.15, 4);
  });

  it('la caché abarata la entrada, no la encarece', () => {
    const sinCache = costoEjecucion(
      { tokensEntrada: 60000, tokensSalida: 3000, tokensCache: 0 }, TARIFA_SONNET_5_5);
    const conCache = costoEjecucion(
      { tokensEntrada: 10000, tokensSalida: 3000, tokensCache: 50000 }, TARIFA_SONNET_5_5);
    expect(conCache).toBeLessThan(sinCache);
  });

  it('un tope de 30 USD alcanza para al menos 150 prospecciones', () => {
    const porTarea = costoEjecucion(
      { tokensEntrada: 60000, tokensSalida: 3000, tokensCache: 0 }, TARIFA_SONNET_5_5);
    expect(Math.floor(30 / porTarea)).toBeGreaterThanOrEqual(150);
  });

  it('las etiquetas cubren todo el vocabulario del esquema', () => {
    expect(Object.keys(SEGMENTOS)).toHaveLength(4);
    expect(Object.keys(CAPACIDADES)).toHaveLength(4);
    expect(Object.keys(ETAPAS_METODO)).toHaveLength(6);
  });
});
