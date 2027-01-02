/* La oficina abierta en una pantalla: su estado, al día, y cómo pedirle cambios. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Estado, Oficina } from '../manual/oficina';
import { abrirOficina } from '../manual/sesion';

/** Hace algo en la oficina y refresca la pantalla. Falso si falló. */
export type Hacer = (tarea: (o: Oficina) => Promise<unknown>) => Promise<boolean>;
export const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useOficina() {
  const oficina = useRef<Oficina | null>(null);
  const [estado, fijarEstado] = useState<Estado | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Sin cambios se conserva el objeto: así la bandeja no se revisa de más.
  const setEstado = useCallback((nuevo: Estado | null) => fijarEstado((previo) =>
    (JSON.stringify(previo) === JSON.stringify(nuevo) ? previo : nuevo)), []);

  useEffect(() => {
    let vigente = true;
    let soltar: (() => void) | undefined;
    abrirOficina().then(async (o) => {
      const refrescar = async () => { const leido = await o.leer(); if (vigente) setEstado(leido); };
      if (!vigente) return;
      oficina.current = o;
      soltar = o.escuchar(() => void refrescar());
      await refrescar();
    }).catch((e) => { if (vigente) setError(`No se pudo abrir la oficina. ${mensaje(e)}`); });
    return () => { vigente = false; soltar?.(); };
  }, []);

  const hacer = useCallback<Hacer>(async (tarea) => {
    const o = oficina.current!;
    setOcupado(true);
    setError(null);
    let bien = true;
    try {
      await tarea(o);
    } catch (e) {
      bien = false;
      setError(mensaje(e));
    }
    setEstado(await o.leer());
    setOcupado(false);
    return bien;
  }, []);

  return { estado, error, ocupado, hacer, oficina };
}
