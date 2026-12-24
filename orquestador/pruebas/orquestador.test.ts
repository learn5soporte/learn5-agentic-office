import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Ejecutor } from '../contrato';
import { entregarManual, tomarManual } from '../almacen-postgres';
import { drenar } from '../despachador';
import { encargoParaPegar } from '../encargo';
import { COSTO_SIMULADO_USD, MODELO_SIMULADO, redactorSimulado, revisorSimulado } from '../ejecutores/simulados';
import {
  AGENTES, crearOrganizacion, levantarBase, paso, revision, type Base, type Organizacion,
} from './entorno';

let base: Base;
let org: Organizacion;
const EJECUTORES = [redactorSimulado(), revisorSimulado()];

beforeAll(async () => { base = await levantarBase(); }, 60_000);
afterAll(() => base?.cerrar());
beforeEach(async () => { org = await crearOrganizacion(base.pool); });

const redactorQue = (ejecutar: Ejecutor['ejecutar']): Ejecutor => ({
  agente: AGENTES.redactor, modelos: [MODELO_SIMULADO], ejecutar,
});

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

  it('una clave repetida con otro contenido se rechaza', async () => {
    const flujo = await org.proponer([paso(), revision()], { clave: 'k' });
    await expect(org.proponer([paso({ titulo: 'Otro' }), revision()], { clave: 'k' }))
      .rejects.toThrow('otro contenido');
    await expect(org.proponer([paso(), revision()], { clave: 'k', presupuesto: 0.09 }))
      .rejects.toThrow('otro contenido');
    const [a, b] = (await org.estado(flujo)).pasos;
    const publicar = (tarea: string) =>
      org.como('proponente', "select core.orq_publicar('e', $1)", [tarea]);
    await publicar(a.tarea_id);
    await expect(publicar(b.tarea_id)).rejects.toThrow('ya se usó para otra tarea');
  });

  it('un evento adelantado no salta la dependencia ni rompe la cadena', async () => {
    const flujo = await org.proponer([paso(), revision()]);
    const { tarea_id } = (await org.estado(flujo)).pasos[1];
    await org.como('proponente', 'select core.orq_publicar($1, $2)', ['antes', tarea_id]);
    await org.autorizar(flujo);
    const { omitidos } = await drenar(org.almacen, EJECUTORES);
    expect(omitidos).toEqual([{ clave: 'ext:antes', motivo: 'La tarea de la que depende no está completada.' }]);
    expect((await org.estado(flujo)).flujo).toBe('completado');
  });

  it('un evento externo no puede ocupar las claves internas', async () => {
    const flujo = await org.proponer([paso(), revision()]);
    const [a, b] = (await org.estado(flujo)).pasos.map((p) => p.tarea_id);
    const publicar = (clave: string, tarea: string) =>
      org.como('proponente', 'select core.orq_publicar($1, $2)', [clave, tarea]);
    await publicar(`inicio:${a}`, b);
    await publicar(`sucesor:${a}:${b}`, b);
    await org.autorizar(flujo);
    await drenar(org.almacen, EJECUTORES);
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

  it('tras un corte no hay más llamadas, ni en esa pasada ni por el resultado tardío', async () => {
    const lento = await org.lanzar([paso(), revision()]);
    const otro = await org.lanzar([paso()]);
    let llamadas = 0;
    let terminar = () => {};
    const tardio = redactorQue((orden, senal) => {
      llamadas += 1;
      return new Promise((resolver) => {
        terminar = () => resolver(redactorSimulado().ejecutar(orden, senal));
      });
    });
    const resumen = await drenar(org.almacen, [tardio, revisorSimulado()], { limiteMs: 50 });
    expect(resumen.interrumpido).toContain('tiempo máximo');
    terminar();
    await new Promise((r) => setTimeout(r, 20));
    expect(llamadas).toBe(1);
    expect((await org.estado(lento)).estados).toEqual(['failed', 'queued']);
    expect((await org.estado(otro)).estados).toEqual(['queued']);
    expect((await org.consumo())[0]).toMatchObject({ costo: 0.01, por_conciliar: true });
  });

  it.each([
    ['falla', async () => { throw new Error('caído'); }],
    ['no sabe cuánto costó', async () => ({ estado: 'completada', salida: {}, costoUsd: null }) as const],
  ])('si el ejecutor %s, no se hace otra llamada en esa pasada', async (_, ejecutar) => {
    for (let i = 0; i < 3; i += 1) await org.lanzar([paso()]);
    const resumen = await drenar(org.almacen, [redactorQue(ejecutar)]);
    expect(resumen.interrumpido).toBeTruthy();
    expect(await org.ejecuciones()).toHaveLength(1);
  });

  it.each([
    ['sin ejecutor registrado', {}, []],
    ['con un modelo que el ejecutor no admite', { modelo: 'otro' }, EJECUTORES],
  ])('%s falla sin costo', async (_, cambios, ejecutores) => {
    const flujo = await org.lanzar([paso(cambios)]);
    await drenar(org.almacen, ejecutores);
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

  it('no supera el tope de la organización, ni con agentes distintos a la vez', async () => {
    await org.como('persona', 'select core.orq_configurar($1, 2, 0.01)', [org.usuarios.despachador]);
    const reservar = (agente: string) => org.como('proponente',
      "insert into core.ejecuciones (agente, modelo, costo_usd) values ($1, 'm', 0.006)", [agente]);
    const intentos = await Promise.allSettled(
      [AGENTES.redactor, AGENTES.revisor, AGENTES.redactor, AGENTES.revisor].map(reservar));
    expect(intentos.filter((i) => i.status === 'fulfilled')).toHaveLength(1);
    const flujo = await org.lanzar([paso()]);
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(flujo)).motivo).toContain('tope mensual de la organización');
  });

  it('un costo superior a la reserva detiene la organización hasta que se concilia', async () => {
    const caro = redactorQue(async () => ({ estado: 'completada', salida: {}, costoUsd: 0.05 }));
    const flujo = await org.lanzar([paso(), revision()], { presupuesto: 1 });
    const otro = await org.lanzar([paso()]);
    const resumen = await drenar(org.almacen, [caro, revisorSimulado()]);
    expect(resumen.detenido?.motivo).toContain('más de lo reservado');
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'en_revision', ejecuciones: 1, estados: ['review', 'queued'] });
    expect((await org.estado(otro)).estados).toEqual(['queued']);
    const [ejecucion] = await org.ejecuciones();
    expect(ejecucion).toMatchObject({ resultado: 'excedida', costo: 0.05 });

    const reanudar = () => org.como('persona', 'select core.orq_reanudar()');
    const conciliar = (quien: 'persona' | 'despachador') => org.como(quien,
      `select core.orq_conciliar(ejecucion_id, 0.05, 'factura revisada')
       from core.orq_pasos where por_conciliar`);
    await expect(reanudar()).rejects.toThrow('concílialas');
    await expect(conciliar('despachador')).rejects.toThrow('Solo una persona');
    await conciliar('persona');
    await reanudar();
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(otro)).flujo).toBe('completado');
  });

  it('conciliar corrige el gasto que miden los topes, y nada más', async () => {
    const flujo = await org.lanzar([paso()], { presupuesto: 1 });
    await drenar(org.almacen, [redactorQue(async () => { throw new Error('caído'); })]);
    const conciliar = (costo: number | null) => org.como('persona',
      "select core.orq_conciliar(ejecucion_id, $2, 'factura') from core.orq_pasos where flujo_id = $1",
      [flujo, costo]);
    await expect(conciliar(null)).rejects.toThrow('costo');
    await expect(conciliar(-1)).rejects.toThrow('costo');
    await conciliar(0.995);
    expect((await org.consumo())[0]).toMatchObject({ costo: 0.995, por_conciliar: false });
    await expect(conciliar(0)).rejects.toThrow('no está pendiente');

    // Los topes del agente y de la organización son de 1 USD.
    const otro = await org.lanzar([paso()]);
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(otro)).motivo).toContain('tope mensual de la organización');
    await org.como('persona', 'select core.orq_configurar($1, 2, 5)', [org.usuarios.despachador]);
    const tercero = await org.lanzar([paso()]);
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(tercero)).motivo).toContain('Presupuesto mensual agotado');

    // Ni el servidor cambia el costo de una ejecución ya conciliada.
    await expect(base.pool.query('update core.ejecuciones set costo_usd = 0 where org_id = $1', [org.org]))
      .rejects.toThrow('ya está cerrada');
  });

  it('mientras se concilia solo se puede cambiar el costo', async () => {
    await org.lanzar([paso()]);
    await drenar(org.almacen, [redactorQue(async () => { throw new Error('caído'); })]);
    await expect(base.pool.query("update core.ejecuciones set costo_usd = 0, resultado = 'x' where org_id = $1", [org.org]))
      .rejects.toThrow('ya está cerrada');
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

  it('rechazada: no se ejecuta', async () => {
    const { flujo, id } = await hastaLaEspera();
    await decidir('persona', id, 'rechazada');
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'bloqueado', ejecuciones: 1, motivo: 'La aprobación fue rechazada.' });
  });

  it('un agente no decide; y si una decisión suya llegara a la base, tampoco se ejecuta', async () => {
    const { flujo, id } = await hastaLaEspera();
    await decidir('agenteAprobador', id, 'aprobada');
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject({ flujo: 'activo', ejecuciones: 1 });

    await base.pool.query("update core.aprobaciones set decision = 'aprobada', decidida_por = $2 where id = $1",
      [id, org.usuarios.agenteAprobador]);
    await drenar(org.almacen, EJECUTORES);
    expect(await org.estado(flujo)).toMatchObject(
      { flujo: 'bloqueado', ejecuciones: 1, motivo: 'La aprobación no la dio una persona autorizada.' });
  });
});

describe('modo manual', () => {
  beforeEach(async () => { org = await crearOrganizacion(base.pool, 'manual'); });
  const tareas = async (flujo: string) => (await org.estado(flujo)).pasos.map((p) => p.tarea_id as string);
  const tomar = (tarea: string) => tomarManual(base.pool, org.usuarios.persona, tarea);
  const entregar = (tarea: string, quien = org.usuarios.persona) =>
    entregarManual(base.pool, quien, tarea, { estado: 'completada', salida: { texto: 'hecho a mano' } });

  it('es el de partida: el autónomo no ejecuta y el tope es 0', async () => {
    const [control] = await org.como('lector',
      'select modo, limite_mes_usd::float as limite from core.orq_control');
    expect(control).toEqual({ modo: 'manual', limite: 0 });
    await expect(org.como('persona', "select core.orq_cambiar_modo('autonomo')")).rejects.toThrow('check');

    // Incluso activado, con un tope de 0 no se ejecuta nada.
    await org.como('persona', 'select core.orq_configurar($1)', [org.usuarios.despachador]);
    const flujo = await org.lanzar([paso()]);
    expect((await drenar(org.almacen, EJECUTORES)).detenido?.motivo).toBe('El modo autónomo está desactivado.');
    await org.como('persona', "select core.orq_cambiar_modo('autonomo')");
    await drenar(org.almacen, EJECUTORES);
    expect((await org.estado(flujo)).motivo).toContain('tope mensual de la organización');
    expect(await org.ejecuciones()).toHaveLength(0);
  });

  it('completa el flujo sin ejecuciones de pago y pasa el trabajo de una tarea a otra', async () => {
    const flujo = await org.lanzar([paso(), revision()]);
    const [una, dos] = await tareas(flujo);
    expect(await tomar(dos)).toEqual({ motivo: 'La tarea de la que depende no está completada.' });
    expect(await tomar(una)).toHaveProperty('orden');
    await entregar(una);
    const toma = await tomar(dos);
    if (!('orden' in toma)) throw new Error('se esperaba una orden');
    expect(encargoParaPegar(toma.orden)).toContain('hecho a mano');
    await entregar(dos);
    expect((await org.estado(flujo)).flujo).toBe('completado');
    expect(await org.ejecuciones()).toHaveLength(0);
    expect((await org.consumo()).map((c) => [c.modo, c.reserva, c.costo]))
      .toEqual([['manual', 0, 0], ['manual', 0, 0]]);
  });

  it('una tarea la toma uno, la entrega quien la tomó, y una vez', async () => {
    const [una] = await tareas(await org.lanzar([paso()]));
    const tomas = await Promise.all([tomar(una), tomar(una), tomar(una)]);
    expect(tomas.filter((t) => 'orden' in t)).toHaveLength(1);
    await expect(entregar(una, org.usuarios.proponente)).rejects.toThrow('No tienes esa tarea');
    await entregar(una);
    await expect(entregar(una)).rejects.toThrow('No tienes esa tarea');
  });

  it('respeta la parada, los permisos, las aprobaciones y el máximo de pasos', async () => {
    const [una] = await tareas(await org.lanzar([paso()]));
    await org.como('persona', "select core.orq_detener('pausa')");
    expect(await tomar(una)).toEqual({ motivo: 'pausa' });
    await org.como('persona', 'select core.orq_reanudar()');
    const casos: [Parameters<typeof paso>[0], string][] = [
      [{ agente: 'desconocido' }, 'no tiene permiso'],
      [{ requiere_aprobacion: true }, 'Espera aprobación humana'],
    ];
    for (const [cambios, motivo] of casos) {
      const [tarea] = await tareas(await org.lanzar([paso(cambios)]));
      expect(await tomar(tarea)).toEqual({ motivo: expect.stringContaining(motivo) });
    }
    const largo = await tareas(await org.lanzar(
      [paso(), revision(), paso({ depende_de: 2 })], { maximo: 3 }));
    for (const tarea of largo.slice(0, 2)) { await tomar(tarea); await entregar(tarea); }
    expect(await tomar(largo[2])).toEqual({ motivo: 'El flujo agotó su máximo de ejecuciones.' });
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

  it('volver a modo manual aborta lo que está en curso', async () => {
    const flujo = await org.lanzar([paso()]);
    const lento = redactorQue(async () => {
      await org.como('persona', "select core.orq_cambiar_modo('manual')");
      return new Promise(() => {});
    });
    await drenar(org.almacen, [lento], { vigilarMs: 20 });
    expect((await org.estado(flujo)).flujo).toBe('fallido');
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

it('un flujo bloqueado se puede cancelar', async () => {
  const flujo = await org.lanzar([paso({ agente: 'desconocido' })]);
  await drenar(org.almacen, EJECUTORES);
  expect((await org.estado(flujo)).flujo).toBe('bloqueado');
  await org.como('proponente', "select core.orq_cancelar($1, 'ya no')", [flujo]);
  expect(await org.estado(flujo)).toMatchObject({ flujo: 'cancelado', estados: ['cancelled'] });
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
        ["select core.orq_cambiar_modo('autonomo')", []],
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
