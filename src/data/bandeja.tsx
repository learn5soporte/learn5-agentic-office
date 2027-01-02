/* La bandeja de Notion, al día desde cualquier pantalla: al abrir la oficina,
   tras cada cambio guardado y al volver a la pestaña. Va aparte de los cambios:
   si Notion falla, lo hecho en la oficina sigue en pie. */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Conflicto } from '../manual/almacenamiento';
import { Bandeja, elegirConector, type Sincronizado } from '../manual/bandeja';
import { lineaMandato } from '../manual/mandato';
import { abrirOficina } from '../manual/sesion';
import { codigo } from '../manual/trabajos';

export interface EstadoBandeja {
  /** Falso donde no hay conector, por ejemplo fuera de Claude. */
  disponible: boolean;
  pagina: string | null;
  ocupada: boolean;
  fallo: string | null;
  ultima: Sincronizado | null;
  sincronizar: () => void;
  /** Devuelve a la página el texto que se autorizó. */
  restaurar: (codigo: string) => Promise<void>;
  elegir: (pagina: string | null) => Promise<void>;
}
const NADA: EstadoBandeja = {
  disponible: false, pagina: null, ocupada: false, fallo: null, ultima: null, sincronizar: () => {}, restaurar: async () => {}, elegir: async () => {},
};
const Ctx = createContext<EstadoBandeja>(NADA);
export const useBandeja = () => useContext(Ctx);

const ESPERA_AL_VOLVER = 30_000;
const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function ProveedorBandeja({ children }: { children: React.ReactNode }) {
  const [pagina, setPagina] = useState<string | null>(null);
  const [disponible, setDisponible] = useState(false);
  const [ocupada, setOcupada] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [ultima, setUltima] = useState<Sincronizado | null>(null);
  const cola = useRef<Promise<unknown>>(Promise.resolve());
  const esperando = useRef(false);
  const cuando = useRef(0);

  /* De una en una: dos a la vez podrían escribir el mismo encargo dos veces.
     Si ya hay otra esperando, esa leerá también este cambio. */
  const sincronizar = useCallback(() => {
    if (esperando.current) return;
    esperando.current = true;
    cola.current = cola.current.then(async () => {
      esperando.current = false;
      try {
        const [conector, oficina] = await Promise.all([elegirConector(), abrirOficina()]);
        const elegida = conector && await oficina.bandeja();
        setDisponible(!!conector);
        setPagina(elegida);
        const estado = await oficina.leer();
        if (!conector || !elegida || !estado) return;
        setOcupada(true);
        cuando.current = Date.now();
        const leido = await new Bandeja(conector, elegida, estado.persona).sincronizar(estado.trabajos, lineaMandato(estado), estado.necesidades);
        // Anotarlo avisa del cambio, y la vuelta siguiente actualiza el estado en Notion.
        if (Object.keys({ ...leido.respuestas, ...leido.senales }).length) await oficina.recibir(leido.respuestas, leido.senales);
        // Solo hace algo si la persona activó un mandato y sigue vigente.
        await oficina.aplicarMandato();
        setUltima(leido);
        setFallo(null);
      } catch (e) {
        // Otra pestaña guardó antes: ya está cargado lo suyo, se repite con eso.
        if (e instanceof Conflicto) sincronizar(); else setFallo(mensaje(e));
      } finally {
        setOcupada(false);
      }
    });
  }, []);

  useEffect(() => {
    let vivo = true;
    let soltar: (() => void) | undefined;
    abrirOficina().then((o) => {
      if (!vivo) return;
      soltar = o.escuchar(sincronizar);
      sincronizar();
    }, () => { /* lo cuenta la pantalla que la abre */ });
    const alVolver = () => {
      if (document.visibilityState === 'visible' && Date.now() - cuando.current > ESPERA_AL_VOLVER) sincronizar();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => { vivo = false; soltar?.(); document.removeEventListener('visibilitychange', alVolver); };
  }, [sincronizar]);

  const elegir = useCallback(async (nueva: string | null) => {
    await (await abrirOficina()).fijarBandeja(nueva);
    setUltima(null);
    setFallo(null);
    setPagina(nueva);
    sincronizar();
  }, [sincronizar]);

  const restaurar = useCallback(async (cual: string) => {
    const [conector, oficina] = await Promise.all([elegirConector(), abrirOficina()]);
    const [elegida, estado] = [await oficina.bandeja(), await oficina.leer()];
    const t = estado?.trabajos.find((x) => codigo(x) === cual);
    if (conector && elegida && t) await new Bandeja(conector, elegida, estado!.persona).restaurar(t);
    sincronizar();
  }, [sincronizar]);

  return <Ctx.Provider value={{ disponible, pagina, ocupada, fallo, ultima, sincronizar, restaurar, elegir }}>{children}</Ctx.Provider>;
}
