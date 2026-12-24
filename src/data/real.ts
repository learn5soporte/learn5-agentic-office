import type { Adaptador } from './adaptador';
import { abrirOficina } from '../manual/sesion';
import { crearInstantanea } from './instantanea';

/* La oficina de verdad. De solo lectura: los encargos se crean y avanzan en
   una única pantalla, #/trabajo, que es donde se aplican las reglas. */
const SOLO_LECTURA = 'Los cambios se hacen en la pantalla de encargos.';

export function crearAdaptadorReal(): Adaptador {
  return {
    modo: 'real',
    escribible: false,
    async cargar() {
      const oficina = await abrirOficina();
      return crearInstantanea(await oficina.leer(), oficina.donde);
    },
    escuchar(avisar) {
      let soltar: (() => void) | undefined;
      let vivo = true;
      abrirOficina().then((o) => { if (vivo) soltar = o.escuchar(avisar); }, () => { /* lo cuenta cargar() */ });
      return () => { vivo = false; soltar?.(); };
    },
    async crearTarea() { throw new Error(SOLO_LECTURA); },
    async moverTarea() { throw new Error(SOLO_LECTURA); },
    async resolverAprobacion() { throw new Error(SOLO_LECTURA); },
  };
}
