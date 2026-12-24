/* Piloto ORQ-001 sobre un Postgres desechable, con datos ficticios: el mismo
   flujo en modo manual, sin costo, y en autónomo con dos agentes SIMULADOS.
   Imprime el recorrido en JSON. `npm run piloto:orquestador` */
import { entregarManual, tomarManual } from './almacen-postgres';
import { drenar } from './despachador';
import { redactorSimulado, revisorSimulado } from './ejecutores/simulados';
import { encargoParaPegar } from './encargo';
import { crearOrganizacion, levantarBase, paso, revision, type Organizacion } from './pruebas/entorno';

const base = await levantarBase();

async function registro(org: Organizacion, flujo: string) {
  const nombres = Object.fromEntries(Object.entries(org.usuarios).map(([n, id]) => [id, n]));
  return {
    flujo: await org.estado(flujo),
    consumo: await org.consumo(),
    ejecuciones: await org.ejecuciones(),
    bitacora: (await org.bitacora()).map((b) => ({ ...b, actor: nombres[b.actor] ?? b.actor })),
  };
}

async function manual() {
  const org = await crearOrganizacion(base.pool, 'manual');
  const flujo = await org.lanzar([paso(), revision()]);
  const encargos: string[] = [];
  const respuestas = [
    { texto: 'Taller de prueba. Dura dos horas. Es presencial.' }, { aprobado: true, hallazgos: [] }];
  for (const [i, { tarea_id }] of (await org.estado(flujo)).pasos.entries()) {
    const toma = await tomarManual(base.pool, org.usuarios.persona, tarea_id);
    if (!('orden' in toma)) throw new Error(toma.motivo ?? 'detenido');
    encargos.push(encargoParaPegar(toma.orden));
    await entregarManual(base.pool, org.usuarios.persona, tarea_id,
      { estado: 'completada', salida: respuestas[i] });
  }
  return { encargos, ...await registro(org, flujo) };
}

async function autonomo() {
  const org = await crearOrganizacion(base.pool);
  const flujo = await org.lanzar([paso(), revision()]);
  const resumen = await drenar(org.almacen, [redactorSimulado(), revisorSimulado()]);
  return { resumen, ...await registro(org, flujo) };
}

try {
  console.log(JSON.stringify({
    aviso: 'Agentes, datos, respuestas y costos simulados. Ningún modelo fue invocado.',
    manual: await manual(),
    autonomo: await autonomo(),
  }, null, 2));
} finally {
  await base.cerrar();
}
