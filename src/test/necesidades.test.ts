import { expect, it } from 'vitest';
import { crearInstantanea } from '../data/instantanea';
import { ESPECIALIDADES } from '../domain/especialidades';
import { EQUIPOS } from '../domain/equipos';
import type { Bandeja } from '../manual/bandeja';
import { avances, codigoNecesidad, estadoNecesidad, ordenar, parteDe, problemasReparto, sugerir, type Parte } from '../manual/necesidades';
import type { Oficina } from '../manual/oficina';
import { leerPropuesta } from '../manual/propuestas';
import { codigo, situacion } from '../manual/trabajos';
import { encargo, notion, oficinaNueva } from './utiles';

const leer = async (o: Oficina) => (await o.leer())!;
async function vuelta(oficina: Oficina, bandeja: Bandeja) {
  for (let i = 0; i < 4; i += 1) {
    const e = await leer(oficina);
    const { respuestas, senales, alterados } = await bandeja.sincronizar(e.trabajos, null, e.necesidades);
    if (!Object.keys({ ...respuestas, ...senales }).length) return { e, alterados };
    await oficina.recibir(respuestas, senales);
  }
  throw new Error('No se detiene.');
}
const rellenar = (texto: string, id: string, n: number, por: string) =>
  texto.replace(new RegExp(`(Resultado ${id}/${n} [^\\n]*\\n+\`\`\`[^\\n]*\\n)[\\s\\S]*?\\n\`\`\``), (_, a) => `${a}${por}\n\`\`\``);
const reparto = (...ids: string[]): Parte[] => ordenar(ids.map((id) => ({ ...parteDe(id, 'Prueba', 'Persona'), entregables: 'uno' })));

it('las 26 especialidades tienen ficha completa, equipo y dependencias que existen y no dan vueltas', () => {
  expect([ESPECIALIDADES.length, EQUIPOS.length, new Set(ESPECIALIDADES.map((e) => e.departamento)).size]).toEqual([26, 11, 7]);
  for (const e of ESPECIALIDADES) {
    expect(e.funcion && e.capacidades.length && e.instrucciones.length && e.entregables.length && e.pistas.length).toBeTruthy();
    expect(e.revisor).not.toBe(e.ejecutor);
    expect(e.depende.every((d) => ESPECIALIDADES.some((x) => x.id === d))).toBe(true);
  }
  const todas = ordenar(ESPECIALIDADES.map((e) => parteDe(e.id, 'x', 'Persona')));
  for (const p of todas) {
    expect(p.depende.map((d) => todas[d - 1].especialidad).sort()).toEqual([...ESPECIALIDADES.find((e) => e.id === p.especialidad)!.depende].sort());
  }
});

it('sugiere quién participa y en qué orden, y no adivina cuando no lo sabe', () => {
  const curso = sugerir('Necesito un curso de IA para docentes, listo para Moodle.', 'Curso', 'Persona').map((p) => p.especialidad);
  expect(curso).toEqual(['operations-instruction', 'operations-content', 'operations-visual', 'operations-qa', 'operations-lms']);
  const propuesta = sugerir('Una propuesta con sus costos para un cliente.', 'Propuesta', 'Persona');
  expect(propuesta.map((p) => p.especialidad)).toEqual(['growth-proposals', 'finance-costs']);
  expect(sugerir('Algo.', 'Nada claro', 'Persona')).toEqual([]);
  // Las palabras cuentan enteras: «composta» no es un post.
  expect(sugerir('Hacer composta.', 'Jardín', 'Persona')).toEqual([]);
});

it('un reparto mal hecho no se autoriza', async () => {
  const [a, b] = reparto('creative-copy', 'creative-design');
  for (const [malo, dice] of [
    [[], 'al menos una'], [[{ ...a, depende: [2] }, b], 'no va antes'], [[{ ...a, ejecutor: 'Cloude' }], 'responsable'],
    [[{ ...a, revisor: a.ejecutor }], 'su propio trabajo'], [[{ ...a, entregables: ' ' }], 'entregables'], [[{ ...a, especialidad: 'otra' }], 'no es una especialidad'],
  ] as [Parte[], string][]) expect(problemasReparto(malo, 'Persona').join()).toContain(dice);
  const { oficina } = await oficinaNueva();
  await expect(oficina.registrarNecesidad('', 'x')).rejects.toThrow('título');
  const id = await oficina.registrarNecesidad('Prueba', 'Textos.', [a]);
  await expect(oficina.autorizarNecesidad(id, [{ ...a, revisor: a.ejecutor }])).rejects.toThrow('su propio trabajo');
  expect((await leer(oficina)).trabajos).toEqual([]);
}, 30_000);

it('recorre un mandato entero: reparto, autorización, dependencias, revisión, corrección, evidencia y cierre', async () => {
  const { oficina } = await oficinaNueva();
  const { estado, bandeja } = notion();
  const id = await oficina.registrarNecesidad('Anuncio', 'Un texto y su imagen.', reparto('creative-copy', 'creative-design'));
  let { e } = await vuelta(oficina, bandeja);
  const MT = codigoNecesidad(e.necesidades[0]);
  // Sin autorizar no hay encargos ni sale nada de la oficina.
  expect([e.trabajos.length, estadoNecesidad(e.necesidades[0], e.trabajos), estado.escrituras]).toEqual([0, 'por_autorizar', 0]);
  expect(crearInstantanea(e, '').aprobaciones.map((a) => a.tipo)).toEqual(['Autorizar el reparto']);

  await oficina.autorizarNecesidad(id, e.necesidades[0].partes);
  await expect(oficina.autorizarNecesidad(id, e.necesidades[0].partes)).rejects.toThrow('ya no está por autorizar');
  ({ e } = await vuelta(oficina, bandeja));
  const parte = (n: number) => avances(e.necesidades[0], e.trabajos)[n - 1].trabajo!;
  const copy = codigo(parte(1));
  const diseno = codigo(parte(2));
  expect([situacion(parte(1)), situacion(parte(2))]).toEqual(['Encargado', `Espera a ${copy}`]);
  expect(estado.texto).toContain(`${MT} · Mandato: En marcha · Partes terminadas: 0 de 2`);
  expect(estado.texto).toContain('2. Creative Studio, Diseño gráfico. Lo hace Claude y lo revisa ChatGPT. Necesita antes: 1.');
  // La segunda parte no aparece como encargo hasta que le toca, ni pide otro permiso.
  expect(estado.texto).not.toContain(`### ${diseno}`);
  expect(crearInstantanea(e, '').aprobaciones).toEqual([]);

  // Empezar se dice en el hueco: es lo único que pone a alguien a trabajar en la oficina.
  const ficha = () => crearInstantanea(e, '').fichas['creative-copy'];
  expect(ficha()).toMatchObject({ estado: 'encargada', asignado: 'encargo', ejecutor: 'ChatGPT' });
  expect(crearInstantanea(e, '').fichas['creative-design'].estado).toBe('por_autorizar');
  expect(crearInstantanea(e, '').fichas['tech-quality']).toMatchObject({ estado: 'configurada', asignado: 'configuracion', tareas: [], historial: [], desde: null });
  estado.texto = rellenar(estado.texto, copy, 1, 'EN CURSO · ChatGPT');
  ({ e } = await vuelta(oficina, bandeja));
  expect([ficha().estado, parte(1).pasos[0].versiones]).toEqual(['trabajando', []]);
  expect(estado.texto).toContain('EN CURSO · ChatGPT');
  expect(situacion(parte(1))).toBe('En curso');

  const entregar = async (n: number, paso: 1 | 2, texto: string, como: 'completada' | 'revision' = 'completada') => {
    estado.texto = rellenar(estado.texto, codigo(parte(n)), paso, texto);
    ({ e } = await vuelta(oficina, bandeja));
    const { tarea } = parte(n).pasos[paso - 1];
    await oficina.empezar(tarea);
    await oficina.entregar(tarea, como, texto, como === 'revision' ? 'Cambios.' : null);
    ({ e } = await vuelta(oficina, bandeja));
  };
  await entregar(1, 1, 'Texto uno.');
  expect(ficha().estado).toBe('en_revision');
  // La revisión pide cambios: la parte dos sigue esperando, ahora a la corrección.
  await entregar(1, 2, 'CAMBIOS\nVersión revisada: 1', 'revision');
  const primera = parte(1);
  await oficina.proponer(encargo({ clave: `correccion:${primera.id}:1`, titulo: 'Anuncio (vuelta 2)', especialidades: ['creative-copy'],
    entregables: 'uno', correccion: { version_anterior: 'Texto uno.', observaciones: 'Más corto.' } }), true);
  ({ e } = await vuelta(oficina, bandeja));
  expect([parte(1).id === primera.id, parte(2).espera]).toEqual([false, [codigo(parte(1))]]);
  await entregar(1, 1, 'Texto dos.');
  expect(parte(2).estado).toBe('propuesto');
  await entregar(1, 2, 'APROBADO\nVersión revisada: 1');

  // Al aceptarla, la segunda sale sola a la bandeja y dice de qué partir.
  expect([parte(2).estado, parte(2).apoyos]).toEqual(['activo', [{ codigo: codigo(parte(1)), texto: 'Texto dos.' }]]);
  expect(estado.texto).toContain(`### ${diseno}`);
  expect(estado.texto).toContain(`ya aceptados, que están en esta página: ${codigo(parte(1))}.`);
  await entregar(2, 1, 'imagen.png');
  await entregar(2, 2, 'APROBADO\nVersión revisada: 1');

  await expect(oficina.cerrarNecesidad(id, 'Listo.')).rejects.toThrow('sin entregar');
  for (const n of [1, 2]) await oficina.anotarEvidencia(parte(n).id, 'entregable:1', 'En Drive: https://example.com/a');
  ({ e } = await vuelta(oficina, bandeja));
  expect(estadoNecesidad(e.necesidades[0], e.trabajos)).toBe('por_cerrar');
  expect(ficha()).toMatchObject({ estado: 'entregada', resultados: [{ texto: 'Texto dos.' }, { texto: 'Texto uno.' }], evidencias: [{ encargo: codigo(parte(1)) }] });
  await expect(oficina.cerrarNecesidad(id, ' ')).rejects.toThrow('se consiguió');
  await oficina.cerrarNecesidad(id, 'Anuncio listo para publicar.');
  const fin = await vuelta(oficina, bandeja);
  ({ e } = fin);
  expect([estadoNecesidad(e.necesidades[0], e.trabajos), fin.alterados]).toEqual(['cerrado', []]);
  expect(estado.texto).toContain(`${MT} · Mandato: Cerrado · Partes terminadas: 2 de 2`);
  expect(estado.texto).toContain('Anuncio listo para publicar.');
  const { escrituras } = estado;
  await vuelta(oficina, bandeja);
  expect(estado.escrituras).toBe(escrituras);

  // Una copia conserva el mandato entero.
  const otra = (await oficinaNueva()).oficina;
  await otra.importar(await oficina.exportar());
  expect((await leer(otra)).necesidades).toEqual(e.necesidades);
}, 90_000);

it('se puede prescindir de una parte, y cancelar el mandato cancela lo que siga abierto', async () => {
  const { oficina } = await oficinaNueva();
  const id = await oficina.registrarNecesidad('Uno', 'x', reparto('creative-copy', 'creative-design'));
  await oficina.autorizarNecesidad(id, (await leer(oficina)).necesidades[0].partes);
  await expect(oficina.omitirParte(id, 1, '')).rejects.toThrow('por qué');
  await oficina.omitirParte(id, 1, 'Ya existe.');
  let e = await leer(oficina);
  let estados = avances(e.necesidades[0], e.trabajos);
  expect(estados.map((a) => [a.terminada, a.trabajo!.estado])).toEqual([[true, 'cancelado'], [false, 'activo']]);
  await oficina.omitirParte(id, 2, 'Tampoco.');
  await expect(oficina.cerrarNecesidad(id, 'Nada.')).rejects.toThrow('No hay evidencia');

  const dos = await oficina.registrarNecesidad('Dos', 'x', reparto('creative-copy', 'creative-design'));
  await oficina.pausar();
  await oficina.autorizarNecesidad(dos, (await leer(oficina)).necesidades[0].partes);
  e = await leer(oficina);
  expect(avances(e.necesidades[0], e.trabajos).map((a) => a.trabajo!.estado)).toEqual(['propuesto', 'propuesto']);
  await oficina.reanudar();
  await oficina.cancelarNecesidad(dos);
  e = await leer(oficina);
  estados = avances(e.necesidades[0], e.trabajos);
  expect([estadoNecesidad(e.necesidades[0], e.trabajos), ...estados.map((a) => a.trabajo!.estado)]).toEqual(['cancelado', 'cancelado', 'cancelado']);
}, 60_000);

it('una propuesta de Notion puede decir qué especialidades participan', () => {
  const texto = (e: string) => `Título: Piloto\nDepartamento: Operations Center\nResponsable: ChatGPT\nRevisor: Claude\nEspecialidades: ${e}\nEntregables:\n- uno\nObjetivo: probar.`;
  const bien = leerPropuesta('P-1', texto('diseño instruccional, operations-qa'), 'Persona');
  expect([bien.problemas, bien.trabajo.especialidades]).toEqual([[], ['operations-instruction', 'operations-qa']]);
  expect(leerPropuesta('P-1', texto('Magia'), 'Persona').problemas).toEqual(['«Magia» no es una especialidad']);
});
