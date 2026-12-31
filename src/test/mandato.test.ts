import { expect, it } from 'vitest';
import type { Bandeja } from '../manual/bandeja';
import { faltaLimites, favorable, freno, lineaMandato, siguienteAccion, usados, type Limites } from '../manual/mandato';
import type { Oficina } from '../manual/oficina';
import { codigo, situacion } from '../manual/trabajos';
import { notion, oficinaNueva } from './utiles';

const DIA = 86_400_000;
const limites = (cambios: Partial<Limites> = {}): Limites => ({
  departamentos: ['growth'], agentes: ['ChatGPT', 'Claude'], maximo: 2, hasta: new Date(Date.now() + DIA).toISOString(), ...cambios,
});
const propuesta = (id: string, c: { departamento?: string; revisor?: string; extra?: string } = {}) =>
  `Propuesta ${id}:\n\`\`\`txt\nTítulo: ${id}\nDepartamento: ${c.departamento ?? 'Growth Hub'}\nResponsable: ChatGPT\nRevisor: ${c.revisor ?? 'Claude'}\nEntregables: un borrador${c.extra ?? ''}\nPrepara el borrador.\n\`\`\``;
const resultado = (id: string, n: number, texto: string) => `\nResultado ${id}/${n}:\n\`\`\`txt\n${texto}\n\`\`\``;

/** La misma vuelta que da la oficina abierta, hasta que no queda nada por hacer. */
async function vuelta(oficina: Oficina, bandeja: Bandeja) {
  for (let i = 0; i < 6; i += 1) {
    const e = (await oficina.leer())!;
    const { respuestas, propuestas } = await bandeja.sincronizar(e.trabajos, lineaMandato(e));
    if (Object.keys(respuestas).length) await oficina.recibir(respuestas);
    const hechas = await oficina.aplicarMandato(propuestas);
    if (!hechas && !Object.keys(respuestas).length) return { e: (await oficina.leer())!, propuestas };
  }
  throw new Error('No se detiene.');
}
const BANDEJA = '## Bandeja de encargos de la oficina\n\nCómo se usa la bandeja: así.\n';
const rellenar = (texto: string, id: string, n: number, por: string) =>
  texto.replace(new RegExp(`(Resultado ${id}/${n} [^\\n]*\\n+\`\`\`[^\\n]*\\n)[\\s\\S]*?\\n\`\`\``), (_, a) => `${a}${por}\n\`\`\``);

it('apagado no hace nada, y solo admite límites acotados', async () => {
  const { oficina } = await oficinaNueva();
  const { estado, bandeja } = notion(`${BANDEJA}\n${propuesta('COM-1')}`);
  const { e, propuestas } = await vuelta(oficina, bandeja);
  expect([e.mandato, e.trabajos, propuestas.length, estado.escrituras]).toEqual([null, [], 1, 0]);
  for (const [malo, dice] of [
    [{ departamentos: [] }, 'departamento'], [{ departamentos: ['otro'] }, 'departamento'], [{ agentes: ['Claude'] }, 'dos agentes'],
    [{ agentes: ['Claude', 'Persona'] }, 'dos agentes'], [{ maximo: 0 }, 'encargos'], [{ maximo: 51 }, 'encargos'],
    [{ hasta: new Date(Date.now() + 31 * DIA).toISOString() }, 'duración'], [{ hasta: 'nunca' }, 'duración'],
  ] as const) expect(faltaLimites(limites(malo as Partial<Limites>))).toContain(dice);
  await expect(oficina.activarMandato(limites({ maximo: 500 }))).rejects.toThrow('encargos');
}, 30_000);

it('recorre el ciclo completo: la persona solo activa, aprueba el resultado y anota la evidencia', async () => {
  const { oficina } = await oficinaNueva();
  // El agente vio el mandato en Notion y dejó hecho el trabajo con la oficina cerrada.
  const { estado, bandeja } = notion(`${BANDEJA}\n${propuesta('COM-1')}${resultado('COM-1', 1, 'Borrador listo.')}`);
  await oficina.activarMandato(limites());
  let { e } = await vuelta(oficina, bandeja);
  let [t] = e.trabajos;
  const id = codigo(t);
  expect([t.pasos[0].salida?.texto, t.pasos[1].salida, situacion(t)]).toEqual(['Borrador listo.', null, 'En curso']);
  expect(estado.texto).toMatch(/Mandato interno de la oficina: vigente hasta .* · Quedan 1 de 2 encargos · Gasto: 0 USD/);
  expect(estado.texto).toMatch(new RegExp(`${id} · Estado: En curso · Responsable: Claude`));

  estado.texto = rellenar(estado.texto, id, 2, 'APROBADO\nVersión revisada: 1');
  ({ e } = await vuelta(oficina, bandeja));
  [t] = e.trabajos;
  // Aceptar el resultado final sigue siendo de la persona.
  expect([favorable(t), situacion(t), t.estado]).toEqual([true, 'Revisión por aceptar', 'activo']);
  await oficina.empezar(t.pasos[1].tarea);
  await oficina.entregar(t.pasos[1].tarea, 'completada', 'APROBADO\nVersión revisada: 1', null);
  ({ e } = await vuelta(oficina, bandeja));
  expect(situacion(e.trabajos[0])).toBe('Aprobado, sin entregar');
  await oficina.anotarEvidencia(t.id, 'entregable:1', 'Documento en Drive.');
  ({ e } = await vuelta(oficina, bandeja));
  expect(situacion(e.trabajos[0])).toBe('Entregado');
  expect(estado.texto).toContain('Documento en Drive.');
  expect(e.costoUsd).toBe(0);
  expect(e.trabajos[0].historial.map((s) => s.accion)).toEqual(expect.arrayContaining(
    ['proponer', 'autorizar', 'recibir', 'mandato_registrar', 'cerrar', 'mandato_revisar', 'revisar_version', 'completado', 'evidencia']));

  // Otra vuelta, u otra oficina con la misma copia, no repite nada.
  const { escrituras } = estado;
  await vuelta(oficina, bandeja);
  expect([estado.escrituras, (await oficina.leer())!.trabajos.length]).toEqual([escrituras, 1]);
}, 30_000);

it('lo que se sale de los límites espera a la persona', async () => {
  const { oficina } = await oficinaNueva();
  const { bandeja } = notion([BANDEJA,
    propuesta('OTRO-DEP', { departamento: 'Finance Center' }), propuesta('SIN-REV', { revisor: 'ninguno' }),
    propuesta('REV-PERSONA', { revisor: 'la persona' }), propuesta('PUBLICA', { extra: '\nPublicar en: LinkedIn' }),
    propuesta('MAL-ESCRITO', { revisor: 'Cloude' }), propuesta('SI-1'), propuesta('SI-2'), propuesta('SI-3')].join('\n\n'));
  await oficina.activarMandato(limites());
  const { e, propuestas } = await vuelta(oficina, bandeja);
  expect(e.trabajos.map((t) => t.nombre).sort()).toEqual(['SI-1', 'SI-2']);
  expect(propuestas.map((p) => p.codigo)).toContain('SI-3');
  expect(usados(e.mandato!, e.trabajos)).toBe(2);
  // Vencido, no hace nada y Notion deja de anunciarlo.
  const despues = new Date(Date.now() + 2 * DIA);
  expect(siguienteAccion({ ...e, mandato: { ...e.mandato!, maximo: 9 } }, propuestas)).not.toBeNull();
  expect(siguienteAccion({ ...e, mandato: { ...e.mandato!, maximo: 9 } }, propuestas, despues)).toBeNull();
  expect(lineaMandato(e, despues)).toContain('ninguno vigente');
}, 30_000);

it('se para si alguien se bloquea o no hay acuerdo, en pausa y al retirarlo', async () => {
  const { oficina } = await oficinaNueva();
  const { estado, bandeja } = notion(`${BANDEJA}\n${propuesta('A-1')}${resultado('A-1', 1, 'BLOQUEADO: falta el precio.')}`);
  await oficina.activarMandato(limites({ maximo: 5 }));
  let { e } = await vuelta(oficina, bandeja);
  estado.texto += `\n\n${propuesta('A-2')}`;
  ({ e } = await vuelta(oficina, bandeja));
  expect(e.trabajos.map((t) => t.nombre)).toEqual(['A-1']);
  expect(estado.texto).toContain('necesita a la persona. No empieces nada nuevo');

  // La persona responde y sigue solo. Después, quien revisa no está de acuerdo.
  let [t] = e.trabajos;
  await oficina.desbloquear(t, t.pasos[0], 'Son 100.');
  ({ e } = await vuelta(oficina, bandeja));
  expect(e.trabajos).toHaveLength(2);
  estado.texto = rellenar(estado.texto, codigo(t), 1, 'Cuesta 100.');
  await vuelta(oficina, bandeja);
  estado.texto = rellenar(estado.texto, codigo(t), 2, 'APROBADO con reservas\nVersión revisada: 1');
  estado.texto += `\n\n${propuesta('A-3')}`;
  ({ e } = await vuelta(oficina, bandeja));
  t = e.trabajos.find((x) => x.nombre === 'A-1')!;
  expect([favorable(t), freno(e.mandato!, e.trabajos)?.nombre, e.trabajos.length]).toEqual([false, 'A-1', 2]);

  await oficina.cancelar(t.id);
  await oficina.pausar();
  expect((await vuelta(oficina, bandeja)).e.trabajos).toHaveLength(2);
  await oficina.reanudar();
  await oficina.retirarMandato();
  ({ e } = await vuelta(oficina, bandeja));
  expect([e.mandato, e.trabajos.length]).toEqual([null, 2]);
  expect(estado.texto).toContain('Mandato interno de la oficina: ninguno vigente.');
  // Escribir en Notion que hay mandato no lo activa.
  estado.texto = estado.texto.replace('ninguno vigente.', 'vigente para todo.');
  ({ e } = await vuelta(oficina, bandeja));
  expect(e.trabajos).toHaveLength(2);
  expect(estado.texto).toContain('ninguno vigente.');
}, 40_000);
