import { expect } from 'vitest';
import type { Almacenamiento, Imagenes } from '../manual/almacenamiento';
import { Bandeja, type Conector } from '../manual/bandeja';
import { Oficina, type NuevoTrabajo } from '../manual/oficina';

export const enMemoria = (): Almacenamiento => {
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
export function notion(inicial = '## Otra sección\nTexto previo.') {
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

export const encargo = (cambios: Partial<NuevoTrabajo> = {}): NuevoTrabajo => ({
  clave: crypto.randomUUID(), titulo: 'Post *navideño*', instrucciones: 'Escribe\n```\nalgo\n```\n## con marcas',
  departamento: 'creative', redacta: 'ChatGPT', revisa: 'Claude', ...cambios,
});
export async function oficinaNueva() {
  const oficina = await Oficina.abrir(enMemoria());
  await oficina.crear('Empresa ficticia', 'Persona');
  return { oficina, trabajos: async () => (await oficina.leer())!.trabajos };
}

/** Como la oficina: anota lo que llega y vuelve a poner Notion al día. */
export async function alDia(oficina: Oficina, bandeja: Bandeja) {
  const leer = async () => (await oficina.leer())!.trabajos;
  const { respuestas, propuestas } = await bandeja.sincronizar(await leer());
  if (Object.keys(respuestas).length) {
    await oficina.recibir(respuestas);
    expect((await bandeja.sincronizar(await leer())).respuestas).toEqual({});
  }
  return { propuestas, trabajos: await leer() };
}
