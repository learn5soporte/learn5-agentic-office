import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Ejecutor } from '../contrato';
import { drenar } from '../despachador';
import { COSTO_SIMULADO_USD, redactorSimulado, revisorSimulado } from '../ejecutores/simulados';
import {
  AGENTES, crearOrganizacion, levantarBase, paso, revision, type Base, type Organizacion,
} from './entorno';

let base: Base;
let org: Organizacion;
const EJECUTORES = [redactorSimulado(), revisorSimulado()];

beforeAll(async () => { base = await levantarBase(); }, 60_000);
afterAll(() => base?.cerrar());
beforeEach(async () => { org = await crearOrganizacion(base.pool); });

const redactorQue = (ejecutar: Ejecutor['ejecutar']): Ejecutor => ({ agente: AGENTES.redactor, ejecutar });

describe('cadena de dos agentes', () => {
  it('ejecuta y revisa sin intervención humana entre tareas', async () => {
    const flujo = await org.lanzar([paso(), revision()]);
    const resumen = await drenar(org.almacen, EJECUTORES);

    expect(resumen.ejecutadas.map((e) => [e.agente, e.estado])).toEqual([
      [AGENTES.redactor, 'completada'], [AGENTES.revisor, 'completada']]);
    const e = await org.estado(flujo);
    expect(e.flujo).toBe('completado');
    expect(e.pasos.map((p) => p.reflejo)).toEqual(['completed', 'completed']);
    expect(e.pasos[1].salida).toEqual({ aprobado: true, hallazgos: [] });

    const ejecuciones = await org.ejecuciones();
    expect(ejecuciones.map((x) => x.costo)).toEqual([COSTO_SIMULADO_USD, COSTO_SIMULADO_USD]);
    expect(ejecuciones.every((x) => x.cerrada)).toBe(true);

    // Desde la primera ejecución, la persona no vuelve a aparecer.
    const bitacora = await org.bitacora();
    const desde = bitacora.findIndex((b) => b.accion === 'iniciar');
    expect(new Set(bitacora.slice(desde).map((b) => b.actor))).toEqual(new Set([org.usuarios.despachador]));
  });

  it('si el revisor encuentra un fallo, el trabajo queda en revisión y la cadena se detiene', async () => {
    const incompleto = redactorQue(async () =>
      ({ estado: 'completada', salida: { texto: 'Nada útil' }, costoUsd: 0 }));
    const flujo = await org.lanzar(
      [paso(), revision(), paso({ depende_de: 2 })], { maximo: 3 });
    await drenar(org.almacen, [incompleto, revisorSimulado()]);
    const e = await org.estado(flujo);
    expect(e.flujo).toBe('en_revision');
    expect(e.estados).toEqual(['review', 'completed', 'queued']);
    expect(e.motivo).toContain('Falta: Dura dos horas');
  });

  it('un agente no revisa su propio trabajo', async () => {
    await org.como('persona', 'select core.orq_permitir($1, $2, true)', [AGENTES.redactor, 'revisar']);
    const flujo = await org.lanzar([paso(), revision({ agente: AGENTES.redactor })]);
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'bloqueado', ejecuciones: 1, motivo: 'Nadie revisa su propio trabajo.' });
  });
});

describe('idempotencia', () => {
  it('el mismo evento repetido se ejecuta una vez', async () => {
    const flujo = await org.lanzar([paso()]);
    const { tarea_id } = (await org.estado(flujo)).pasos[0];
    const publicar = () => org.como('proponente', 'select core.orq_publicar($1, $2) as nuevo', ['web:1', tarea_id]);
    expect((await publicar())[0].nuevo).toBe(true);
    expect((await publicar())[0].nuevo).toBe(false);
    await drenar(org.almacen, EJECUTORES);
    expect((await publicar())[0].nuevo).toBe(false);
    await drenar(org.almacen, EJECUTORES);
    expect(await org.ejecuciones()).toHaveLength(1);
    expect((await org.bitacora()).filter((b) => b.accion === 'evento_duplicado')).toHaveLength(2);
  });

  it('con eventos y despachadores simultáneos, cada paso se ejecuta una vez', async () => {
    const flujo = await org.lanzar([paso(), revision()]);
    const { tarea_id } = (await org.estado(flujo)).pasos[0];
    const nuevos = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      org.como('proponente', 'select core.orq_publicar($1, $2) as nuevo', [`web:${i % 4}`, tarea_id])));
    expect(nuevos.filter(([f]) => f.nuevo)).toHaveLength(4);
    await Promise.all(Array.from({ length: 5 }, () => drenar(org.almacen, EJECUTORES)));
    expect(await org.ejecuciones()).toHaveLength(2);
    expect((await org.estado(flujo)).flujo).toBe('completado');
  });

  it('proponer dos veces con la misma clave no duplica el flujo', async () => {
    const uno = await org.proponer([paso()], { clave: 'k' });
    expect(await org.proponer([paso()], { clave: 'k' })).toBe(uno);
    expect(await org.como('lector', 'select id from core.tareas')).toHaveLength(1);
  });

  it('un evento adelantado no salta la dependencia ni rompe la cadena', async () => {
    const flujo = await org.proponer([paso(), revision()]);
    const { tarea_id } = (await org.estado(flujo)).pasos[1];
    await org.como('proponente', 'select core.orq_publicar($1, $2)', ['antes', tarea_id]);
    await org.autorizar(flujo);
    const { omitidos } = await drenar(org.almacen, EJECUTORES);
    expect(omitidos).toEqual([{ clave: 'antes', motivo: 'La tarea de la que depende no está completada.' }]);
    expect((await org.estado(flujo)).flujo).toBe('completado');
  });
});

describe('fallos', () => {
  it.each([
    ['lanza un error', async () => { throw new Error('caído'); }, 'caído'],
    ['devuelve un resultado inválido', async () => ({ estado: 'listo' }) as any, 'estado desconocido'],
    ['devuelve un costo negativo',
      async () => ({ estado: 'completada', salida: 1, costoUsd: -1 }) as any, 'costo inválido'],
  ])('si el ejecutor %s, se detiene sin reintentar y carga la reserva', async (_, ejecutar, motivo) => {
    const flujo = await org.lanzar([paso(), revision()]);
    await drenar(org.almacen, [redactorQue(ejecutar), revisorSimulado()]);
    await drenar(org.almacen, EJECUTORES);
    const e = await org.estado(flujo);
    expect(e).toMatchObject({ flujo: 'fallido', ejecuciones: 1, estados: ['failed', 'queued'] });
    expect(e.motivo).toContain(motivo);
    expect((await org.ejecuciones()).map((x) => x.costo)).toEqual([0.01]);
  });

  it('corta a un ejecutor que no responde', async () => {
    const flujo = await org.lanzar([paso()]);
    await drenar(org.almacen, [redactorQue(() => new Promise(() => {}))], { limiteMs: 50 });
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'fallido', motivo: 'La ejecución superó su tiempo máximo.' });
  });

  it('si el despachador muere, la ejecución vence y el resultado tardío se descarta', async () => {
    const flujo = await org.lanzar([paso(), revision()]);
    const toma = await org.almacen.tomar();
    if (toma.tipo !== 'ejecutar') throw new Error('se esperaba una orden');
    expect(await org.almacen.vencer(60_000)).toBe(0);
    expect(await org.almacen.vencer(0)).toBe(1);
    await expect(org.almacen.cerrar(toma.orden.ejecucionId,
      { estado: 'completada', salida: {}, costoUsd: 0 })).rejects.toThrow('tardío');
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject({ flujo: 'fallido', ejecuciones: 1 });
  });

  it('sin ejecutor registrado falla sin costo', async () => {
    const flujo = await org.lanzar([paso()]);
    await drenar(org.almacen, []);
    expect((await org.estado(flujo)).flujo).toBe('fallido');
    expect((await org.ejecuciones())[0].costo).toBe(0);
  });
});

describe('presupuesto', () => {
  it('no ejecuta si no cabe en el tope mensual del agente', async () => {
    await org.como('persona', 'update core.presupuestos set limite_usd = 0 where agente = $1', [AGENTES.revisor]);
    const flujo = await org.lanzar([paso(), revision()]);
    await drenar(org.almacen, EJECUTORES);
    const e = await org.estado(flujo);
    expect(e).toMatchObject({ flujo: 'bloqueado', ejecuciones: 1, estados: ['completed', 'blocked'] });
    expect(e.motivo).toContain('Presupuesto mensual agotado');
    expect(await org.ejecuciones()).toHaveLength(1);
  });

  it('no ejecuta a un agente sin presupuesto', async () => {
    await org.como('persona', 'select core.orq_permitir($1, $2, true)', ['nuevo', 'redactar']);
    const flujo = await org.lanzar([paso({ agente: 'nuevo' })]);
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(flujo)).motivo).toContain('no tiene presupuesto');
    expect(await org.ejecuciones()).toHaveLength(0);
  });

  it('suma el gasto real anterior al tope del flujo', async () => {
    // 0,002 gastados + 0,010 de reserva no caben en 0,011.
    const flujo = await org.lanzar([paso(), revision()], { presupuesto: 0.011 });
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject(
      { ejecuciones: 1, motivo: 'La ejecución no cabe en el presupuesto del flujo.' });
  });

  it('un flujo no supera el máximo de ejecuciones de la organización', async () => {
    const flujo = await org.lanzar([paso(), revision(), paso({ depende_de: 2 })], { maximo: 50 });
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'bloqueado', ejecuciones: 2, motivo: 'El flujo agotó su máximo de ejecuciones.' });
  });
});

describe('aprobación humana', () => {
  const decidir = (quien: 'persona' | 'agenteAprobador', id: string, decision: string) =>
    org.como(quien, `update core.aprobaciones set decision = $2, decidida_por = auth.uid()
      where id = $1`, [id, decision]);
  async function hastaLaEspera() {
    const flujo = await org.lanzar([paso(), revision({ requiere_aprobacion: true })]);
    await drenar(org.almacen, EJECUTORES);
    const e = await org.estado(flujo);
    expect(e).toMatchObject({ flujo: 'activo', ejecuciones: 1, estados: ['completed', 'blocked'] });
    return { flujo, id: e.pasos[1].aprobacion_id as string, tarea: e.pasos[1].tarea_id as string };
  }

  it('pendiente detiene; aprobada reanuda sola', async () => {
    const { flujo, id, tarea } = await hastaLaEspera();
    await org.como('proponente', 'select core.orq_publicar($1, $2)', ['insistir', tarea]);
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(flujo)).ejecuciones).toBe(1);
    await decidir('persona', id, 'aprobada');
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject({ flujo: 'completado', ejecuciones: 2 });
  });

  it.each([
    ['rechazada', 'persona', 'rechazada', 'La aprobación fue rechazada.'],
    ['la da un agente', 'agenteAprobador', 'aprobada', 'La aprobación no la dio una persona autorizada.'],
  ] as const)('%s: no se ejecuta', async (_, quien, decision, motivo) => {
    const { flujo, id } = await hastaLaEspera();
    await decidir(quien, id, decision);
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject({ flujo: 'bloqueado', ejecuciones: 1, motivo });
  });
});

describe('parada', () => {
  const detener = () => org.como('proponente', "select core.orq_detener('prueba')");

  it('nace detenido', async () => {
    const [{ detenido }] = (await base.pool.query(`select column_default as detenido
      from information_schema.columns where table_schema = 'core'
        and table_name = 'orq_control' and column_name = 'detenido'`)).rows;
    expect(detenido).toBe('true');
  });

  it('entre tareas: la sucesora espera y continúa al reanudar', async () => {
    const flujo = await org.lanzar([paso(), revision()]);
    const paraAlTerminar = redactorQue(async (orden, senal) => {
      await detener();
      return redactorSimulado().ejecutar(orden, senal);
    });
    const resumen = await drenar(org.almacen, [paraAlTerminar, revisorSimulado()]);
    expect(resumen.detenido).toEqual({ motivo: 'prueba' });
    expect(await org.estado(flujo)).toMatchObject({ flujo: 'activo', estados: ['completed', 'queued'] });
    await org.como('persona', 'select core.orq_reanudar()');
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(flujo)).flujo).toBe('completado');
  });

  it('durante una ejecución: la aborta y carga la reserva', async () => {
    const flujo = await org.lanzar([paso(), revision()]);
    let senalVista: AbortSignal | undefined;
    const lento = redactorQue(async (_, senal) => {
      senalVista = senal;
      await detener();
      return new Promise(() => {});
    });
    await drenar(org.almacen, [lento, revisorSimulado()], { vigilarMs: 20 });
    expect(senalVista?.aborted).toBe(true);
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'fallido', motivo: 'Parada pedida durante la ejecución.' });
    expect((await org.ejecuciones())[0].costo).toBe(0.01);
  });

  it.each([
    ['no activa a la sucesora', [paso(), revision()], ['completed', 'cancelled']],
    ['no pasa a completado', [paso()], ['completed']],
  ])('un flujo cancelado mientras se ejecuta %s', async (_, pasos, estados) => {
    const flujo = await org.lanzar(pasos);
    const cancela = redactorQue(async (orden, senal) => {
      await org.como('proponente', "select core.orq_cancelar($1, 'ya no hace falta')", [flujo]);
      return redactorSimulado().ejecutar(orden, senal);
    });
    await drenar(org.almacen, [cancela, revisorSimulado()]);
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'cancelado', ejecuciones: 1, estados });
  });
});

describe('permisos', () => {
  it('una acción no concedida bloquea antes de reservar gasto', async () => {
    await org.como('persona', 'select core.orq_permitir($1, $2, false)', [AGENTES.redactor, 'redactar']);
    const flujo = await org.lanzar([paso()]);
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(flujo)).motivo).toContain('no tiene permiso');
    expect(await org.ejecuciones()).toHaveLength(0);
  });

  it('sin autorización humana el flujo no empieza', async () => {
    const flujo = await org.proponer([paso()]);
    const { tarea_id } = (await org.estado(flujo)).pasos[0];
    await org.como('proponente', 'select core.orq_publicar($1, $2)', ['colado', tarea_id]);
    await drenar(org.almacen, EJECUTORES);
    expect(await org.ejecuciones()).toHaveLength(0);
  });

  it('ningún agente autoriza, reanuda, configura ni concede, ni con rol de aprobación', async () => {
    const flujo = await org.proponer([paso()]);
    for (const quien of ['despachador', 'proponente', 'agenteAprobador', 'lector'] as const) {
      for (const [sql, valores] of [
        ['select core.orq_autorizar($1)', [flujo]],
        ['select core.orq_reanudar()', []],
        ['select core.orq_configurar($1, 99)', [org.usuarios.despachador]],
        ["select core.orq_permitir('x', 'y', true)", []],
      ] as [string, unknown[]][]) {
        await expect(org.como(quien, sql, valores)).rejects.toThrow('Solo una persona');
      }
    }
  });

  it('solo el despachador designado toma y cierra; quien lee no hace nada', async () => {
    await org.lanzar([paso()]);
    for (const quien of ['proponente', 'persona', 'lector'] as const) {
      await expect(org.como(quien, 'select core.orq_tomar()')).rejects.toThrow('no es el despachador');
    }
    await expect(org.como('lector', "select core.orq_detener('x')")).rejects.toThrow('rol de operación');
    await expect(org.como('persona', 'select core.orq_configurar($1)', [org.usuarios.agenteAprobador]))
      .rejects.toThrow('rol de operación');
  });

  it('nadie escribe las tablas ni llama a las piezas internas, y el origen no se suplanta', async () => {
    for (const sql of [
      'update core.orq_flujos set presupuesto_usd = 999',
      'update core.orq_control set detenido = false',
      "insert into core.orq_permisos values (core.org_actual(), 'x', 'y')",
      'delete from core.orq_eventos',
      "select core.orq_marcar(gen_random_uuid(), 'completed')",
      "select core.orq_encolar(core.org_actual(), 'x', gen_random_uuid())",
    ]) {
      await expect(org.como('persona', sql)).rejects.toThrow('permission denied');
    }
    await expect(org.como('proponente', `insert into core.eventos (actor, entidad, accion, origen)
      values ('x', 'x', 'x', 'orquestador')`)).rejects.toThrow('row-level security');
    const { rows } = await base.pool.query(`select p.proname from pg_proc p
      where p.pronamespace = 'core'::regnamespace and p.proname like 'orq%'
        and has_function_privilege('anon', p.oid, 'execute')`);
    expect(rows).toEqual([]);
  });

  it('nadie cierra ni mueve a mano lo que lleva el orquestador', async () => {
    const flujo = await org.lanzar([paso()]);
    await org.almacen.tomar();
    for (const quien of ['proponente', 'persona', 'despachador'] as const) {
      await expect(org.como(quien, 'update core.ejecuciones set fin = now(), costo_usd = 0'))
        .rejects.toThrow('permission denied');
      expect(await org.como(quien,
        "update core.tareas set estado = 'completed' returning id")).toEqual([]);
    }
    expect((await org.estado(flujo)).estados).toEqual(['running']);
  });

  it('otra organización no ve ni toca nada', async () => {
    const flujo = await org.lanzar([paso()]);
    const { tarea_id } = (await org.estado(flujo)).pasos[0];
    const otra = await crearOrganizacion(base.pool);
    expect(await otra.como('persona', 'select * from core.orq_flujos')).toEqual([]);
    expect(await otra.almacen.tomar()).toEqual({ tipo: 'vacio' });
    await expect(otra.como('persona', 'select core.orq_autorizar($1)', [flujo])).rejects.toThrow('no existe');
    await expect(otra.como('proponente', "select core.orq_cancelar($1, 'x')", [flujo])).rejects.toThrow('no existe');
    await expect(otra.como('proponente', "select core.orq_publicar('x', $1)", [tarea_id]))
      .rejects.toThrow('foreign key');
  });
});
