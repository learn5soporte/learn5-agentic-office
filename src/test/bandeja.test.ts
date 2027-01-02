import { afterEach, expect, it, vi } from 'vitest';
import { crearInstantanea } from '../data/instantanea';
import { Bandeja, idDePagina, type Conector } from '../manual/bandeja';
import type { Almacenamiento, Imagenes } from '../manual/almacenamiento';
import { Oficina, type NuevoTrabajo } from '../manual/oficina';
import { leerPropuesta } from '../manual/propuestas';
import { codigo, conVersionNueva, entregablesDe, evidencias, faltaEvidencia, leerEnlaces, porDecidir, situacion } from '../manual/trabajos';

afterEach(() => vi.unstubAllGlobals());

const enMemoria = (): Almacenamiento => {
  let copia: string | null = null;
  let imagenes: Imagenes = {};
  return {
    donde: 'en la prueba',
    leer: async () => copia,
    guardar: async (c) => { copia = c; },
    cambio: async () => false,
    bandeja: async () => null,
    fijarBandeja: async () => {},
    imagenes: async () => imagenes,
    fijarImagenes: async (todas) => { imagenes = todas; },
  };
};

/** Lo que hace Notion con las dos herramientas que se usan. */
function notion(inicial = '## Otra sección\nTexto previo.') {
  const estado = { texto: inicial, escrituras: 0, truncada: false, ignora: false };
  const conector: Conector = {
    async callTool(_servidor, herramienta, entrada: any) {
      if (herramienta === 'notion-fetch') {
        return { payload: { text: `<content>\n${estado.texto}\n</content>`, truncated: estado.truncada } };
      }
      estado.escrituras += 1;
      if (estado.ignora) return {};
      if (entrada.command === 'update_content') {
        for (const { old_str, new_str } of entrada.content_updates) {
          expect(estado.texto.split(old_str)).toHaveLength(2);
          estado.texto = estado.texto.split(old_str).join(new_str);
        }
      } else if (entrada.position.type === 'end') {
        estado.texto += `\n${entrada.content}`;
      } else {
        expect(estado.texto.split(entrada.position.anchor)).toHaveLength(2);
        const i = estado.texto.indexOf('\n', estado.texto.indexOf(entrada.position.anchor));
        estado.texto = `${estado.texto.slice(0, i)}\n${entrada.content}${estado.texto.slice(i)}`;
      }
      return {};
    },
  };
  return { estado, bandeja: new Bandeja(conector, 'pagina') };
}

const encargo = (cambios: Partial<NuevoTrabajo> = {}): NuevoTrabajo => ({
  clave: crypto.randomUUID(), titulo: 'Post *navideño*', instrucciones: 'Escribe\n```\nalgo\n```\n## con marcas',
  departamento: 'creative', redacta: 'ChatGPT', revisa: 'Claude', ...cambios,
});
async function oficinaNueva() {
  const oficina = await Oficina.abrir(enMemoria());
  await oficina.crear('Empresa ficticia', 'Persona');
  return { oficina, trabajos: async () => (await oficina.leer())!.trabajos };
}

it('lleva los encargos a Notion una sola vez y trae la respuesta de cada agente', async () => {
  const { oficina, trabajos } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo(), true);
  let [t] = await trabajos();
  const id = codigo(t);

  expect((await bandeja.sincronizar([t])).respuestas).toEqual({});
  expect(estado.texto).toContain('## Otra sección\nTexto previo.');
  expect(estado.texto).toContain(`${id} · Estado: En curso · Responsable: ChatGPT · Departamento: Creative Studio`);
  expect(estado.texto).toContain('````plain text\nEscribe\n```\nalgo\n```\n## con marcas\n````');
  expect(estado.escrituras).toBe(1);
  await bandeja.sincronizar([t]);
  expect(estado.escrituras).toBe(1);

  // ChatGPT responde en su hueco; la persona lo acepta en la oficina.
  estado.texto = estado.texto.replace(`PENDIENTE ${id}/1`, 'Feliz Navidad.\n\n¡A todos!');
  const { respuestas } = await bandeja.sincronizar([t]);
  expect(respuestas).toEqual({ [t.pasos[0].tarea]: 'Feliz Navidad.\n\n¡A todos!' });
  await oficina.recibir(respuestas);
  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'completada', 'Feliz Navidad a todos.', null);
  [t] = await trabajos();
  await bandeja.sincronizar([t]);
  expect(estado.texto).toContain('Responsable: Claude');
  expect(estado.texto).toContain('Feliz Navidad a todos.');
  expect(estado.texto).not.toContain('¡A todos!');

  // Claude contesta sin conservar el bloque de código: también se entiende.
  estado.texto = estado.texto.replace(/```plain text\nPENDIENTE ENC-\w+\/2\n[\s\S]*?\n```/, 'Aprobado \\*sin\\* cambios.');
  expect((await bandeja.sincronizar([t])).respuestas).toEqual({ [t.pasos[1].tarea]: 'Aprobado *sin* cambios.' });

  // Un segundo encargo entra en la misma bandeja, sin repetir la cabecera.
  await oficina.proponer(encargo({ titulo: 'Otro', revisa: null }), true);
  await bandeja.sincronizar(await trabajos());
  expect(estado.texto.match(/## Bandeja de encargos/g)).toHaveLength(1);
  expect(estado.texto.match(/### ENC-/g)).toHaveLength(2);
}, 30_000);

it('no publica lo que nadie autorizó, y una corrección lleva los cambios pedidos', async () => {
  const { oficina, trabajos } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo({ revisa: null }), false);
  await bandeja.sincronizar(await trabajos());
  expect(estado.escrituras).toBe(0);

  const [t] = await trabajos();
  await oficina.autorizar(t.id);
  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'revision', 'v1', 'Pediste cambios.');
  await bandeja.sincronizar(await trabajos());
  expect(estado.texto).toContain('Estado: Necesita cambios · Responsable: la persona');
  await oficina.proponer(encargo({ clave: `correccion:${t.id}:1`, revisa: null,
    correccion: { version_anterior: 'v1', observaciones: 'Más corto.' } }), true);
  await bandeja.sincronizar(await trabajos());
  expect(estado.texto).toContain(`Cambios pedidos sobre ${codigo(t)}:\nMás corto.`);
  expect(estado.texto).toContain(`${codigo(t)} · Estado: Cerrado · Responsable: nadie`);
}, 30_000);

it('no da por guardado lo que Notion no confirma, ni escribe sobre una lectura a medias', async () => {
  const { oficina, trabajos } = await oficinaNueva();
  await oficina.proponer(encargo(), true);
  const { estado, bandeja } = notion();
  estado.truncada = true;
  await expect(bandeja.sincronizar(await trabajos())).rejects.toThrow('no se ha escrito nada');
  expect(estado.escrituras).toBe(0);
  estado.truncada = false;
  estado.ignora = true;
  await expect(bandeja.sincronizar(await trabajos())).rejects.toThrow('todavía todos los cambios');
  const sinPermiso = new Bandeja({ callTool: () => Promise.reject({ code: 'consent_required' }) }, 'pagina');
  await expect(sinPermiso.sincronizar([])).rejects.toThrow('no tiene tu permiso');
}, 30_000);

it('los indicadores salen de los encargos', async () => {
  const vacia = crearInstantanea(null, '');
  expect([vacia.tareas, vacia.eventos, vacia.agentes, vacia.aprobaciones]).toEqual([[], [], [], []]);
  expect(Object.values(vacia.indicadores).flat()).toEqual([]);

  const { oficina, trabajos } = await oficinaNueva();
  await oficina.proponer(encargo(), true);
  await oficina.proponer(encargo({ departamento: 'tech' }), false);
  const [t] = (await trabajos()).filter((x) => x.departamento === 'creative');
  await oficina.empezar(t.pasos[0].tarea);
  const ver = async () => crearInstantanea(await oficina.leer(), 'aquí');
  const valores = (d: Awaited<ReturnType<typeof ver>>, s: string) => d.indicadores[s].map((i) => i.valor);

  let d = await ver();
  expect(valores(d, 'creative')).toEqual([2, 1, 0]);
  expect(valores(d, 'finance')).toEqual([0, 0, 0]);
  expect(valores(d, 'global')).toEqual([4, 1, 0, 1, 0]);
  expect(d.agentes.find((a) => a.id === 'ChatGPT:creative')!.estado).toBe('assigned');
  expect(d.eventos[0]).toMatchObject({ actor: 'Persona', departamento: 'creative', modo: 'real' });

  // Fallido es cerrado: ni sigue abierto, ni deja tareas a las que no se llegó.
  await oficina.entregar(t.pasos[0].tarea, 'fallida', '', 'No respondió.');
  d = await ver();
  expect(valores(d, 'creative')).toEqual([0, 0, 0]);
  expect(d.tareas.filter((x) => x.departamento === 'creative').map((x) => x.estado)).toEqual(['failed']);
}, 30_000);

it('aprobar el resultado no cierra el encargo: sigue abierto hasta que la persona dice que se publicó', async () => {
  const { oficina, trabajos } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo({ revisa: null }), true);
  let [t] = await trabajos();
  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'completada', 'Feliz Navidad.', null);
  const ver = async () => {
    [t] = await trabajos();
    await bandeja.sincronizar([t]);
    const d = crearInstantanea(await oficina.leer(), 'aquí');
    return {
      situacion: situacion(t), tarea: d.tareas[0].estado, abiertas: d.indicadores.global[0].valor,
      decidir: d.aprobaciones.map((a) => a.tipo), agentes: d.agentes.length,
      notion: /Estado: (.*?) · Departamento/.exec(estado.texto)![1],
    };
  };
  expect(await ver()).toEqual({
    situacion: 'Texto aprobado, sin publicar', tarea: 'approved', abiertas: 1, decidir: ['Texto aprobado, sin publicar'], agentes: 0,
    notion: 'Texto aprobado, sin publicar · Responsable: la persona',
  });

  const borrados: string[] = [];
  vi.stubGlobal('claude', { use: async () => ({ upload: async () => ({ id: 'img1' }), delete: async (id: string) => { borrados.push(id); } }) });
  await oficina.agregarImagen(t.id, new File(['x'], 'navidad.png', { type: 'image/png' }));
  // Guardarla no la aprueba.
  expect(await ver()).toMatchObject({ situacion: 'Imágenes por aprobar', decidir: ['Imágenes por aprobar'], abiertas: 1 });
  await oficina.aprobarImagenes(t.id, ['img1']);
  expect(await ver()).toMatchObject({ situacion: 'Listo para publicar', abiertas: 1 });
  expect(t.imagenes).toEqual([{ id: 'img1', nombre: 'navidad.png' }]);

  // Decirlo sin enseñar dónde no lo cierra: ni ahora, ni si ya estaba anotado así.
  await expect(oficina.anotarEvidencia(t.id, 'publicacion', 'ya está')).rejects.toThrow('Pega el enlace completo');
  const copia = JSON.parse(await oficina.exportar());
  const eventos = copia.tablas['core.eventos'];
  eventos.push({ ...eventos.at(-1), id: crypto.randomUUID(), accion: 'publicar', detalle: {}, cuando: '2099-01-01T00:00:00Z' });
  const otra = await Oficina.abrir(enMemoria());
  await otra.importar(JSON.stringify(copia));
  expect(situacion((await otra.leer())!.trabajos[0])).toBe('Texto aprobado, sin publicar');

  await oficina.anotarEvidencia(t.id, 'publicacion', 'https://example.com/post\nhttps://example.com/otro');
  expect(await ver()).toMatchObject({ situacion: 'Publicado', tarea: 'completed', abiertas: 0, decidir: [], notion: 'Publicado · Responsable: nadie' });
  expect(estado.texto).toContain('```plain text\nPublicación: https://example.com/post https://example.com/otro\n```');
  const escrituras = estado.escrituras;
  await ver();
  expect(estado.escrituras).toBe(escrituras);
  await oficina.reabrir(t.id);
  await oficina.quitarImagen(t.id, 'img1');
  expect(borrados).toEqual(['img1']);
  expect(await ver()).toMatchObject({ situacion: 'Texto aprobado, sin publicar', abiertas: 1 });
  expect(estado.texto).toContain('Ninguna vigente.');
  await expect(oficina.descartarEntregable(t.id, 'publicacion', ' ')).rejects.toThrow('por qué');
  await oficina.descartarEntregable(t.id, 'publicacion', 'Pasó la fecha.');
  expect(await ver()).toMatchObject({ situacion: 'Cerrado sin entrega', abiertas: 0 });
  expect(estado.texto).toContain('Publicación: no se hará. Pasó la fecha.');
}, 30_000);

/** Como la oficina: anota lo que llega y vuelve a poner Notion al día. */
async function alDia(oficina: Oficina, bandeja: Bandeja) {
  const leer = async () => (await oficina.leer())!.trabajos;
  const { respuestas, propuestas } = await bandeja.sincronizar(await leer());
  if (Object.keys(respuestas).length) {
    await oficina.recibir(respuestas);
    expect((await bandeja.sincronizar(await leer())).respuestas).toEqual({});
  }
  return { propuestas, trabajos: await leer() };
}

it('lo que responde un agente cambia el estado antes de aceptarlo, y dos respuestas seguidas no se pierden', async () => {
  const REVISION = 'CAMBIOS\nVersión revisada: 1\nNo vale como total.';
  const { oficina } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo({ departamento: 'growth', redacta: 'Claude', revisa: 'ChatGPT' }), true);
  let { trabajos: [t] } = await alDia(oficina, bandeja);
  const id = codigo(t);
  // Los dos agentes contestan sin que la persona haya abierto la oficina.
  estado.texto = estado.texto.replace(`PENDIENTE ${id}/1`, 'Hay 8.').replace(`PENDIENTE ${id}/2`, REVISION);
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(estado.texto).toContain(`${id} · Estado: Respuesta por aceptar · Responsable: la persona · Departamento: Growth Hub · Siguiente: leer la respuesta`);
  const d = crearInstantanea(await oficina.leer(), 'aquí');
  expect(d.tareas.map((x) => x.estado)).toEqual(['review', 'review']);
  expect(d.aprobaciones.map((a) => a.tipo)).toEqual(['Respuesta por aceptar']);
  expect(d.eventos.find((e) => e.accion.startsWith('Llegó de Notion'))!.actor).toMatch(/Claude|ChatGPT/);

  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'completada', 'Hay 8.', null);
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(situacion(t)).toBe('Revisión por aceptar');
  expect(porDecidir(t, t.pasos[1])).toBe(REVISION);

  // Claude amplía después lo que ya estaba aceptado: no se pisa, se pregunta.
  estado.texto = estado.texto.replace('Hay 8.', 'Hay 16.');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(estado.texto).toContain('Hay 16.');
  expect(situacion(t)).toBe('Versión nueva por revisar');
  await oficina.resolverVersion(t, t.pasos[0], 'adoptar');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect([t.pasos[0].salida, t.pasos[1].previa]).toEqual([{ texto: 'Hay 16.' }, { texto: 'Hay 16.' }]);
  // La revisión era de la versión 1: queda guardada, pero hay que repetirla.
  expect(situacion(t)).toBe('En curso');
  expect(porDecidir(t, t.pasos[1])).toBeNull();
  expect(estado.texto).toContain(`PENDIENTE ${id}/2\n\nVersión para revisar: 2.`);
  expect(estado.texto).toContain('Revisión anterior, de la versión 1. Ya no vale para la actual:\nCAMBIOS');
  await oficina.empezar(t.pasos[1].tarea);
  await expect(oficina.entregar(t.pasos[1].tarea, 'completada', REVISION, null)).rejects.toThrow('es de la versión 1');
  expect(t.historial.filter((s) => s.accion === 'recibir').map((s) => s.detalle.texto)).toContain('Hay 8.');

  // Y si prefiere la suya, Notion vuelve a decir lo aceptado.
  estado.texto = estado.texto.replace('Hay 16.', 'Hay 99.');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  await oficina.resolverVersion(t, t.pasos[0], 'conservar');
  await alDia(oficina, bandeja);
  expect(estado.texto).toContain('Hay 16.');
  expect(estado.texto).not.toContain('Hay 99.');
}, 30_000);

it('un bloqueo se registra, la persona responde y el agente lo encuentra en su hueco', async () => {
  const { oficina } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo({ revisa: null }), true);
  let { trabajos: [t] } = await alDia(oficina, bandeja);
  estado.texto = estado.texto.replace(`PENDIENTE ${codigo(t)}/1`, 'BLOQUEADO: falta el logo.');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(estado.texto).toContain('Estado: Bloqueado · Responsable: la persona');
  expect(crearInstantanea(await oficina.leer(), '').tareas[0].estado).toBe('blocked');
  await oficina.desbloquear(t, t.pasos[0], 'Está en Drive.');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(estado.texto).toContain(`PENDIENTE ${codigo(t)}/1\n\nBloqueo anterior: BLOQUEADO: falta el logo.\nRespuesta de la persona: Está en Drive.`);
  expect(estado.texto).toContain('Estado: En curso · Responsable: ChatGPT');
  expect(situacion(t)).toBe('En curso');
}, 30_000);

it('un encargo propuesto en Notion solo existe cuando la persona lo registra, y no se repite', async () => {
  const { oficina } = await oficinaNueva();
  const propuesta = (id: string, extra = '') => `Propuesta ${id}:\n\`\`\`txt\nTítulo: Seguimiento\nDepartamento: Growth Hub\nResponsable: La persona\nRevisor: Claude\n${extra}\nObjetivo: retomar el contacto.\n\`\`\``;
  const { estado, bandeja } = notion([propuesta('COM-9', 'Entregables: un borrador'), propuesta('COM-10'), propuesta('COM-11', 'Entregables: otro')].join('\n\n'));
  let { propuestas, trabajos } = await alDia(oficina, bandeja);
  expect([trabajos, estado.escrituras]).toEqual([[], 0]);
  expect(propuestas.map((p) => [p.codigo, p.problemas])).toEqual([['COM-9', []], ['COM-10', ['faltan los entregables']], ['COM-11', []]]);
  expect(propuestas[0].trabajo).toMatchObject({ titulo: 'Seguimiento', departamento: 'growth', revisa: 'Claude', entregables: 'un borrador', instrucciones: 'Objetivo: retomar el contacto.' });

  // Sin conocer a la persona, el responsable humano es quien lleva la oficina.
  await oficina.registrar({ ...propuestas[0], trabajo: { ...propuestas[0].trabajo, redacta: 'Persona' } }, 'autorizar');
  await oficina.registrar(propuestas[2], 'descartar');
  ({ propuestas, trabajos } = await alDia(oficina, bandeja));
  expect(propuestas.map((p) => p.codigo)).toEqual(['COM-10']);
  expect(trabajos.map((t) => t.estado).sort()).toEqual(['activo', 'cancelado']);
  expect(estado.texto).toContain('Entregables:\n1. un borrador\n\nOrigen: propuesta COM-9');
  expect(estado.texto).toMatch(/Estado: En curso · Responsable: Persona · .*Siguiente: Persona redacta/);
  expect(estado.texto).toContain('Estado: Cancelado · Responsable: nadie');
  const activo = trabajos.find((t) => t.estado === 'activo')!;
  expect(await oficina.empezar(activo.pasos[0].tarea)).toBeNull();
}, 30_000);

it('si cambia lo ya revisado y aceptado, el encargo se reabre hasta que se revise esa versión', async () => {
  const { oficina } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo({ departamento: 'growth', redacta: 'Claude', revisa: 'ChatGPT' }), true);
  let { trabajos: [t] } = await alDia(oficina, bandeja);
  const id = codigo(t);
  estado.texto = estado.texto.replace(`PENDIENTE ${id}/1`, 'Hay 8.').replace(/PENDIENTE [^\n]*\/2[^`]*/, 'APROBADO\nVersión revisada: 1\n');
  await alDia(oficina, bandeja);
  for (const [i, texto] of ['Hay 8.', 'APROBADO\nVersión revisada: 1'].entries()) {
    await oficina.empezar(t.pasos[i].tarea);
    await oficina.entregar(t.pasos[i].tarea, 'completada', texto, null);
  }
  await oficina.anotarEvidencia(t.id, 'entregable:1', 'Enviado al equipo.');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(situacion(t)).toBe('Entregado');

  estado.texto = estado.texto.replace('Hay 8.', 'Hay 16.');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  await oficina.resolverVersion(t, conVersionNueva(t)!, 'adoptar');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect([t.estado, situacion(t), t.pasos[1].reabierta, evidencias(t)]).toEqual(['activo', 'En curso', true, []]);
  expect(estado.texto).toMatch(/Siguiente: ChatGPT revisa la versión nueva · Versión del resultado: 2/);
  await expect(oficina.anotarEvidencia(t.id, 'entregable:1', 'Otra vez.')).rejects.toThrow('no está pendiente');

  // Una revisión que dice ser de la versión anterior no sirve; la de esta, sí.
  const responder = (texto: string) => { estado.texto = estado.texto.replace(/(Resultado [^\n]*\/2 [^\n]*\n+```[^\n]*\n)[\s\S]*?\n```/, `$1${texto}\n\`\`\``); };
  responder('CAMBIOS\nVersión revisada: 1');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(porDecidir(t, t.pasos[1])).toBeNull();
  responder('APROBADO\nVersión revisada: 2');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(situacion(t)).toBe('Revisión por aceptar');
  await oficina.entregar(t.pasos[1].tarea, 'completada', 'APROBADO\nVersión revisada: 2', null);
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  // Lo que se entregó era la versión anterior: esta necesita su evidencia.
  expect([t.estado, situacion(t)]).toEqual(['completado', 'Aprobado, sin entregar']);
  expect(t.historial.filter((s) => s.accion === 'recibir')).toHaveLength(5);
  expect((await bandeja.sincronizar([t])).respuestas).toEqual({});
}, 30_000);

it('un nombre mal escrito en una propuesta se dice y no se sustituye por nadie', () => {
  const leer = (responsable: string, revisor: string) => leerPropuesta('COM-1',
    `Título: T\nDepartamento: Growth Hub\nResponsable: ${responsable}\n${revisor}\nEntregables:\n- uno\n- dos\nHaz esto.`, 'Gelkin');
  expect(leer('ChatGPT', 'Revisor: claude')).toMatchObject({ problemas: [], trabajo: { redacta: 'ChatGPT', revisa: 'Claude', entregables: '- uno\n- dos', instrucciones: 'Haz esto.' } });
  // La persona como revisora es la aprobación final, que siempre es suya.
  expect(leer('ChatGPT', 'Revisor: Gelkin')).toMatchObject({ problemas: [], trabajo: { revisa: null } });
  expect(leer('la persona', 'Revisor: ninguno')).toMatchObject({ problemas: [], trabajo: { redacta: 'Gelkin', revisa: null } });
  expect(leer('ChatGTP', 'Revisor: Claude').problemas).toEqual([expect.stringContaining('«ChatGTP» no es un responsable')]);
  expect(leer('ChatGPT', 'Revisor: Cloude').problemas).toEqual([expect.stringContaining('«Cloude» no es un revisor')]);
  expect(leer('ChatGPT', '').problemas).toEqual([expect.stringContaining('falta el revisor')]);
  expect(leer('ChatGPT y Claude', 'Revisor: ChatGPT').problemas).toHaveLength(1);
  expect(leer('Claude', 'Revisor: Claude').problemas).toEqual(['nadie revisa su propio trabajo']);
});

it('con varios canales no se cierra hasta tener el enlace de cada publicación', async () => {
  const { oficina } = await oficinaNueva();
  const leer = async () => (await oficina.leer())!.trabajos[0];
  await oficina.proponer(encargo({ departamento: 'creative', revisa: null, entregables: '- Informe interno', publicarEn: ['LinkedIn', 'Instagram'] }), true);
  let t = await leer();
  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'completada', 'Texto.', null);
  await oficina.anotarEvidencia(t.id, 'entregable:1', 'En Drive.');
  expect(situacion(await leer())).toBe('Entrega parcial, 1 de 3');
  const linkedin = 'https://www.linkedin.com/posts/learn5-1';
  await expect(oficina.anotarEvidencia(t.id, 'canal:linkedin', 'publicado')).rejects.toThrow('enlace completo');
  await expect(oficina.anotarEvidencia(t.id, 'canal:linkedin', 'https://www.linkedin.com/')).rejects.toThrow('portada');
  await expect(oficina.anotarEvidencia(t.id, 'canal:instagram', linkedin)).rejects.toThrow('no es de Instagram');
  await expect(oficina.anotarEvidencia(t.id, 'canal:linkedin', 'https://linkedin.com.example.com/x')).rejects.toThrow('no es de LinkedIn');
  await oficina.anotarEvidencia(t.id, 'canal:linkedin', linkedin);
  t = await leer();
  expect(situacion(t)).toBe('Entrega parcial, 2 de 3');

  // El tríptico son tres publicaciones: con dos enlaces falta una.
  const piezas = [1, 2, 3].map((turno) => ({ id: `i${turno}`, nombre: `${turno}.png`, uso: 'Instagram', turno }));
  const e = entregablesDe({ ...t, imagenes: piezas }).at(-1)!;
  const url = (n: number) => `https://www.instagram.com/p/${n}/`;
  expect(faltaEvidencia(e, [1, 2].map(url).join('\n'))).toBe('Son 3 publicaciones y hay 2 enlaces.');
  expect(faltaEvidencia(e, [1, 2, 2].map(url).join('\n'))).toContain('enlace repetido');
  expect(faltaEvidencia(e, [1, 2, 3].map(url).join('\n'))).toBeNull();

  await oficina.anotarEvidencia(t.id, 'canal:instagram', url(1));
  t = await leer();
  expect(situacion(t)).toBe('Publicado');
  // Si después se añaden las otras piezas, un solo enlace deja de bastar.
  expect(situacion({ ...t, imagenes: piezas })).not.toBe('Publicado');
}, 30_000);

it('una revisión sin versión, de otra o con dos no vale, tampoco pegada a mano', async () => {
  const { oficina, trabajos } = await oficinaNueva();
  const { estado, bandeja } = notion();
  await oficina.proponer(encargo({ departamento: 'growth', redacta: 'Claude', revisa: 'ChatGPT' }), true);
  let { trabajos: [t] } = await alDia(oficina, bandeja);
  const id = codigo(t);
  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'completada', 'Hay 8.', null);
  await alDia(oficina, bandeja);
  estado.texto = estado.texto.replace(`PENDIENTE ${id}/2`, 'APROBADO');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  // Se conserva, se dice por qué no cuenta y el hueco vuelve a pedirla.
  expect([porDecidir(t, t.pasos[1]), situacion(t)]).toEqual([null, 'En curso']);
  expect(estado.texto).toContain(`PENDIENTE ${id}/2\n\nVersión para revisar: 1.`);
  expect(estado.texto).toContain('no dice qué versión revisó. No vale hasta que lo diga:\nAPROBADO');
  const { escrituras } = estado;
  await alDia(oficina, bandeja);
  expect(estado.escrituras).toBe(escrituras);

  const revisa = t.pasos[1].tarea;
  await oficina.empezar(revisa);
  for (const [texto, dice] of [
    ['APROBADO', 'no dice qué versión'], ['APROBADO\nVersión revisada: 2', 'es de la versión 2'],
    ['APROBADO\nVersión revisada: 1\nVersión revisada: 2', 'no dice qué versión'],
  ]) {
    await expect(oficina.entregar(revisa, 'completada', texto, null)).rejects.toThrow(dice);
    await expect(oficina.entregar(revisa, 'revision', texto, 'Cambios.')).rejects.toThrow(dice);
  }
  expect((await trabajos())[0].estado).toBe('activo');
  // Un bloqueo no es una revisión: llega aunque no diga versión.
  estado.texto = estado.texto.replace(new RegExp(`PENDIENTE ${id}/2[^\`]*`), 'BLOQUEADO: falta la hoja.\n');
  ({ trabajos: [t] } = await alDia(oficina, bandeja));
  expect(situacion(t)).toBe('Bloqueado');
  await oficina.entregar(revisa, 'completada', 'APROBADO\nVersión revisada: 1', null);
  expect((await trabajos())[0].estado).toBe('completado');
}, 30_000);

it('una revisión guardada antes de exigir la versión sigue valiendo', async () => {
  const { oficina } = await oficinaNueva();
  await oficina.proponer(encargo({ departamento: 'growth' }), true);
  let [t] = (await oficina.leer())!.trabajos;
  await oficina.recibir({ [t.pasos[0].tarea]: 'Hay 8.' });
  await oficina.recibir({ [t.pasos[1].tarea]: 'Está bien.' });
  const copia = JSON.parse(await oficina.exportar());
  for (const e of copia.tablas['core.eventos']) if (e.detalle?.declarada === false) { delete e.detalle.sobre; delete e.detalle.declarada; }
  await oficina.importar(JSON.stringify(copia));
  for (const [i, texto] of ['Hay 8.', 'Está bien.'].entries()) {
    await oficina.empezar(t.pasos[i].tarea);
    await oficina.entregar(t.pasos[i].tarea, 'completada', texto, null);
  }
  [t] = (await oficina.leer())!.trabajos;
  expect(t.estado).toBe('completado');
}, 30_000);

it('registrar rechaza por sí mismo lo que no vale, aunque la pantalla lo dejara pasar', async () => {
  const { oficina, trabajos } = await oficinaNueva();
  for (const [malo, dice] of [
    [{ departamento: 'otro' }, 'no es un departamento'], [{ redacta: 'Cloude' }, 'responsable'], [{ revisa: 'Persona' }, 'revisor'],
    [{ revisa: 'ChatGPT' }, 'su propio trabajo'], [{ titulo: ' ' }, 'título'], [{ instrucciones: '' }, 'encargo'],
  ] as [Partial<NuevoTrabajo>, string][]) {
    await expect(oficina.proponer(encargo(malo), true)).rejects.toThrow(dice);
    // Una propuesta que dice no tener problemas tampoco pasa.
    await expect(oficina.registrar({ codigo: 'X-1', trabajo: encargo({ entregables: 'uno', ...malo }), problemas: [] }, 'autorizar')).rejects.toThrow(dice);
  }
  await expect(oficina.registrar({ codigo: 'X-1', trabajo: encargo(), problemas: [] }, 'autorizar')).rejects.toThrow('entregables');
  await expect(oficina.registrar({ codigo: 'X-1', trabajo: encargo({ entregables: 'uno' }), problemas: ['falta algo'] }, 'autorizar')).rejects.toThrow('falta algo');
  expect(await trabajos()).toEqual([]);
}, 30_000);

it('reconoce la misma publicación aunque el enlace esté escrito de otra forma', () => {
  const pedir = (canal: string, piezas: number, ...enlaces: string[]) => faltaEvidencia({ clave: 'c', texto: '', canal, piezas }, enlaces.join('\n'));
  const ig = 'https://www.instagram.com/p/AbC_1/';
  for (const igual of ['https://instagram.com/p/AbC_1', `${ig}?igsh=xyz`, 'https://m.instagram.com/learn5/p/AbC_1/?utm_source=x&img_index=2', 'https://www.instagram.com/reel/AbC_1/']) {
    expect(pedir('Instagram', 3, ig, igual, 'https://www.instagram.com/p/otro/')).toContain('misma publicación');
  }
  expect(pedir('Instagram', 3, ig, 'https://www.instagram.com/p/abc_1/', 'https://www.instagram.com/p/otro/')).toBeNull();
  expect(pedir('Instagram', 1, 'https://www.instagram.com/learn5/')).toContain('no es de una publicación');
  expect(pedir('LinkedIn', 2, 'https://www.linkedin.com/posts/learn5_hola-activity-7012345678901234567-aB1c?rcm=1',
    'https://www.linkedin.com/feed/update/urn:li:activity:7012345678901234567/')).toContain('misma publicación');
  expect(pedir('YouTube', 2, 'https://youtu.be/abc123?si=9', 'https://www.youtube.com/watch?v=abc123&t=4')).toContain('misma publicación');
  expect(pedir('Blog', 2, 'https://a.com/n/1/?utm_campaign=x', 'https://www.a.com/n/1')).toContain('misma publicación');
  expect(pedir('Blog', 2, 'https://a.com/n?id=1', 'https://a.com/n?id=2')).toBeNull();
});

it('solo acepta como evidencia enlaces completos', () => {
  expect(leerEnlaces(' https://a.com/1\nhttps://b.com/2 ')).toEqual(['https://a.com/1', 'https://b.com/2']);
  for (const malo of ['', 'ya está', 'https://a.com ok', 'javascript:alert(1)', 'https://x']) expect(leerEnlaces(malo)).toBeNull();
});

it('reconoce los enlaces de Notion', () => {
  const id = '0123456789abcdef0123456789abcdef';
  expect(idDePagina(`https://www.notion.so/equipo/Mi-pagina-${id}?pvs=4`)).toBe(id);
  expect(idDePagina(`https://app.notion.com/p/${id}`)).toBe(id);
  expect(idDePagina('https://example.com/pagina')).toBeNull();
});
