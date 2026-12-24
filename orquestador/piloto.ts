/* Piloto ORQ-001: dos agentes SIMULADOS sobre un Postgres desechable. Imprime
   el recorrido completo en JSON. `npm run piloto:orquestador` */
import { drenar } from './despachador';
import { redactorSimulado, revisorSimulado } from './ejecutores/simulados';
import { crearOrganizacion, levantarBase, paso, revision } from './pruebas/entorno';

const base = await levantarBase();
try {
  const org = await crearOrganizacion(base.pool);
  const flujo = await org.lanzar([paso(), revision()]);
  const resumen = await drenar(org.almacen, [redactorSimulado(), revisorSimulado()]);
  const nombres = Object.fromEntries(Object.entries(org.usuarios).map(([n, id]) => [id, n]));
  console.log(JSON.stringify({
    aviso: 'Agentes, datos y costos simulados. Ningún modelo fue invocado.',
    resumen,
    flujo: await org.estado(flujo),
    ejecuciones: await org.ejecuciones(),
    bitacora: (await org.bitacora()).map((b) => ({ ...b, actor: nombres[b.actor] ?? b.actor })),
  }, null, 2));
} finally {
  await base.cerrar();
}
