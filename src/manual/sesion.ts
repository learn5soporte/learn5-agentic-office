/* Una sola oficina abierta para todas las pantallas. */
import { elegirAlmacenamiento } from './almacenamiento';
import type { Oficina } from './oficina';

let abierta: Promise<Oficina> | null = null;

export function abrirOficina(): Promise<Oficina> {
  abierta ??= (async () => {
    const [{ Oficina }, almacen] = await Promise.all([import('./oficina'), elegirAlmacenamiento()]);
    return Oficina.abrir(almacen);
  })().catch((error) => {
    abierta = null; // el siguiente intento empieza de cero
    throw error;
  });
  return abierta;
}

// Al volver a la pestaña, se trae lo que se haya hecho en otro sitio.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  abierta?.then((o) => o.actualizar()).catch(() => { /* lo dirá el siguiente cambio */ });
});

/** Para las pruebas: como recargar la página. */
export function cerrarOficina() { abierta = null; }
