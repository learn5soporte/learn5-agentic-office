/* Los archivos de imagen. Dentro de Claude se guardan con el propio artefacto,
   privados como él; en otro sitio no hay dónde dejarlos. */

interface Archivos {
  upload(archivo: Blob): Promise<{ id: string }>;
  delete(id: string): Promise<void>;
}

export async function elegirArchivos(): Promise<Archivos | null> {
  return (await (window as any).claude?.use?.('assets')) ?? null;
}

export const direccion = (id: string) => `/_blob/${encodeURIComponent(id)}`;

async function archivos(): Promise<Archivos> {
  const disponibles = await elegirArchivos();
  if (!disponibles) throw new Error('Las imágenes solo se pueden guardar con la oficina abierta en Claude.');
  return disponibles;
}

export async function subir(archivo: Blob): Promise<string> {
  return (await (await archivos()).upload(archivo)).id;
}
export async function borrar(id: string): Promise<void> {
  await (await archivos()).delete(id);
}
export async function traer(id: string): Promise<Blob> {
  const respuesta = await fetch(direccion(id));
  if (!respuesta.ok) throw new Error('No se pudo abrir la imagen.');
  return respuesta.blob();
}
