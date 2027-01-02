// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Conflicto, enArtefacto, type Almacenamiento, type BaseArtefacto } from '../manual/almacenamiento';
import { Oficina, type NuevoTrabajo } from '../manual/oficina';

/* Una base de artefacto de mentira, con el límite de tamaño de la real. */
function nube() {
  const documentos = new Map<string, any>();
  const control = { caida: false };
  const db: BaseArtefacto = {
    doc: (ruta) => ({
      async get() {
        const datos = documentos.get(ruta);
        return { exists: datos !== undefined, data: () => datos, metadata: { fromCache: false } };
      },
      async set(datos) {
        if (control.caida) throw new Error('sin conexión');
        if (Buffer.byteLength(JSON.stringify(datos)) > 256 * 1024) throw new Error('documento demasiado grande');
        documentos.set(ruta, structuredClone(datos));
      },
      async delete() { documentos.delete(ruta); },
    }),
  };
  return { documentos, control, almacen: () => enArtefacto(db) };
}

const TRABAJO: NuevoTrabajo = {
  clave: 'c1', titulo: 'Guion', instrucciones: 'Escribe un guion.', departamento: 'creative',
  redacta: 'ChatGPT', revisa: 'Claude',
};

async function nueva(almacen: Almacenamiento = nube().almacen()) {
  const oficina = await Oficina.abrir(almacen);
  if (!await oficina.leer()) await oficina.crear('Empresa ficticia', 'Persona');
  return oficina;
}
const trabajos = async (o: Oficina) => (await o.leer())!.trabajos;

describe('modo manual en el navegador', () => {
  it('nace en manual, sin gasto, y lleva un trabajo de un agente a otro', async () => {
    const o = await nueva();
    expect(await o.leer()).toMatchObject({ modo: 'manual', detenido: false, costoUsd: 0, trabajos: [] });

    await o.proponer(TRABAJO, true);
    const [redactar, revisar] = (await trabajos(o))[0].pasos;
    expect(await o.empezar(revisar.tarea)).toMatch(/depende/);
    expect(await o.empezar(redactar.tarea)).toBeNull();
    await o.entregar(redactar.tarea, 'completada', 'Guion v1', null);
    expect(await o.empezar(revisar.tarea)).toBeNull();
    expect((await trabajos(o))[0].pasos[1].previa).toEqual({ texto: 'Guion v1' });
    await o.entregar(revisar.tarea, 'completada', 'APROBADO\nVersión revisada: 1', null);

    const [t] = await trabajos(o);
    expect(t.estado).toBe('completado');
    expect(t.historial.map((s) => s.accion)).toEqual(
      ['proponer', 'autorizar', 'iniciar', 'cerrar', 'iniciar', 'cerrar', 'completado', 'revisar_version']);
    expect((await o.leer())!.costoUsd).toBe(0);
  });

  it('no deja empezar sin autorización ni en pausa', async () => {
    const o = await nueva();
    await o.proponer(TRABAJO, false);
    const [{ id, pasos }] = await trabajos(o);
    expect(await o.empezar(pasos[0].tarea)).toMatch(/propuesto/);
    await o.autorizar(id);
    await o.pausar();
    expect(await o.empezar(pasos[0].tarea)).toMatch(/pausa/);
    await o.reanudar();
    expect(await o.empezar(pasos[0].tarea)).toBeNull();
  });

  it('repetir la misma propuesta no crea otro trabajo', async () => {
    const o = await nueva();
    await o.proponer(TRABAJO, false);
    await o.proponer(TRABAJO, false);
    expect(await trabajos(o)).toHaveLength(1);
  });

  it('recupera todo al volver a abrir, también textos largos con emojis', async () => {
    const { almacen, documentos } = nube();
    const antes = await nueva(almacen());
    await antes.proponer(TRABAJO, true);
    const largo = '«ñ» 😀\n"comillas" '.repeat(20_000);
    const [{ pasos: [paso] }] = await trabajos(antes);
    await antes.empezar(paso.tarea);
    await antes.entregar(paso.tarea, 'completada', largo, null);

    const despues = await Oficina.abrir(almacen());
    expect(await despues.leer()).toEqual(await antes.leer());
    expect((await trabajos(despues))[0].pasos[0].salida!.texto).toBe(largo);
    // y se puede seguir trabajando
    expect(await despues.empezar((await trabajos(despues))[0].pasos[1].tarea)).toBeNull();
    // sin dejar atrás copias viejas
    await new Promise((r) => setTimeout(r));
    expect(documentos.size).toBe(documentos.get('oficina/indice').trozos + 1);
  });

  it('si no se puede guardar, la pantalla no enseña el cambio', async () => {
    const { almacen, control } = nube();
    const o = await nueva(almacen());
    control.caida = true;
    await expect(o.proponer(TRABAJO, true)).rejects.toThrow('sin conexión');
    expect(await trabajos(o)).toHaveLength(0);
    control.caida = false;
    await o.proponer(TRABAJO, true);
    expect(await trabajos(o)).toHaveLength(1);
  });

  it('dos dispositivos no se pisan', async () => {
    const { almacen } = nube();
    const uno = await nueva(almacen());
    const otro = await nueva(almacen());
    await uno.proponer(TRABAJO, true);
    await expect(otro.proponer({ ...TRABAJO, clave: 'c2' }, true)).rejects.toThrow(Conflicto);
    expect((await trabajos(otro)).map((t) => t.clave)).toEqual(['c1']);
    await otro.proponer({ ...TRABAJO, clave: 'c2' }, true);
    expect(await uno.actualizar()).toBe(true);
    expect(await trabajos(uno)).toHaveLength(2);
    expect(await uno.actualizar()).toBe(false);
  });

  it('la copia de seguridad se carga en otra oficina, y un archivo ajeno no estropea nada', async () => {
    const o = await nueva();
    await o.proponer(TRABAJO, true);
    const copia = await o.exportar();
    const vacia = await Oficina.abrir(nube().almacen());
    await vacia.importar(copia);
    expect(await vacia.leer()).toEqual(await o.leer());

    for (const mala of ['hola', '{}', '{"version":1,"tablas":{}}', '{"version":2,"tablas":{}}']) {
      await expect(o.importar(mala)).rejects.toThrow(/copia/);
    }
    expect(await trabajos(o)).toHaveLength(1);
  });
});
