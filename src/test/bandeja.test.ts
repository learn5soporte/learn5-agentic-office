import { afterEach, expect, it, vi } from 'vitest';
import { crearInstantanea } from '../data/instantanea';
import { Bandeja, idDePagina, type Conector } from '../manual/bandeja';
import type { Almacenamiento, Imagenes } from '../manual/almacenamiento';
import { Oficina, type NuevoTrabajo } from '../manual/oficina';
import { codigo, enlacesPublicados, leerEnlaces, situacion } from '../manual/trabajos';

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
  await oficina.empezar(t.pasos[0].tarea);
  await oficina.entregar(t.pasos[0].tarea, 'completada', 'Feliz Navidad a todos.', null);
  [t] = await trabajos();
  await bandeja.sincronizar([t]);
  expect(estado.texto).toContain('Responsable: Claude');
  expect(estado.texto).toContain('Feliz Navidad a todos.');
  expect(estado.texto).not.toContain('¡A todos!');

  // Claude contesta sin conservar el bloque de código: también se entiende.
  estado.texto = estado.texto.replace(/```plain text\nPENDIENTE ENC-\w+\/2\n```/, 'Aprobado \\*sin\\* cambios.');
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
  await expect(oficina.cerrar(t.id, 'publicar')).rejects.toThrow('hace falta el enlace');
  const copia = JSON.parse(await oficina.exportar());
  const eventos = copia.tablas['core.eventos'];
  eventos.push({ ...eventos.at(-1), id: crypto.randomUUID(), accion: 'publicar', detalle: {}, cuando: '2099-01-01T00:00:00Z' });
  const otra = await Oficina.abrir(enMemoria());
  await otra.importar(JSON.stringify(copia));
  expect(situacion((await otra.leer())!.trabajos[0])).toBe('Texto aprobado, sin publicar');

  await oficina.cerrar(t.id, 'publicar', ['https://example.com/post', 'https://example.com/otro']);
  expect(await ver()).toMatchObject({ situacion: 'Publicado', tarea: 'completed', abiertas: 0, decidir: [], notion: 'Publicado · Responsable: nadie' });
  expect(enlacesPublicados(t)).toHaveLength(2);
  expect(estado.texto).toContain('```plain text\nhttps://example.com/post\nhttps://example.com/otro\n```');
  const escrituras = estado.escrituras;
  await ver();
  expect(estado.escrituras).toBe(escrituras);
  await oficina.cerrar(t.id, 'reabrir');
  await oficina.quitarImagen(t.id, 'img1');
  expect(borrados).toEqual(['img1']);
  expect(await ver()).toMatchObject({ situacion: 'Texto aprobado, sin publicar', abiertas: 1 });
  expect(estado.texto).toContain('Ninguna vigente.');
  await oficina.cerrar(t.id, 'no_publicar');
  expect(await ver()).toMatchObject({ situacion: 'Terminado', abiertas: 0 });
}, 30_000);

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
