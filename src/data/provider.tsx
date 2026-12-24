import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Adaptador } from './adaptador';
import { crearAdaptadorReal } from './real';
import type { EstadoTarea, Instantanea, Tarea } from '../domain/types';

/* Resultado explícito de una escritura.

   Antes, el proveedor capturaba el rechazo del adaptador y resolvía la promesa
   igual que en el caso de éxito. Quien llamaba no tenía forma de distinguir
   una cosa de la otra, y el formulario confirmaba «Tarea creada» mientras el
   aviso global decía que había fallado. Devolver el resultado es lo que
   permite a cada pantalla decidir qué hacer; es contrato, no detalle. */
export type ResultadoEscritura =
  | { ok: true }
  | { ok: false; mensaje: string };

interface Ctx {
  reducido: boolean;
  setReducido: (v: boolean) => void;
  datos: Instantanea | null;
  cargando: boolean;
  /** Texto del último fallo de carga o escritura, o null. */
  fallo: string | null;
  reintentar: () => void;
  escribible: boolean;
  crearTarea: (t: Omit<Tarea, 'id' | 'creada' | 'estado'>) => Promise<ResultadoEscritura>;
  moverTarea: (id: string, e: EstadoTarea) => Promise<ResultadoEscritura>;
  resolverAprobacion: (id: string, d: 'aprobada' | 'rechazada') => Promise<ResultadoEscritura>;
}

const DatosCtx = createContext<Ctx | null>(null);

function mensaje(e: unknown, porDefecto: string): string {
  const m = e instanceof Error ? e.message : '';
  return m ? `${porDefecto} ${m}` : porDefecto;
}
const CLAVE_MOV = 'learn5.hq.movimiento';

function leerReducido(): boolean {
  try {
    const g = localStorage.getItem(CLAVE_MOV);
    if (g === 'reducido') return true;
    if (g === 'normal') return false;
  } catch { /* sin almacenamiento */ }
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/* `fabrica` existe para poder probar el proveedor en su frontera real: un
   adaptador cuyo `crearTarea` rechaza, con el proveedor de React de verdad.
   Simular `useDatos` escondería justamente el error que se quiere evitar. */
export function ProveedorDatos(
  { children, fabrica = crearAdaptadorReal }: { children: React.ReactNode; fabrica?: () => Adaptador },
) {
  const [datos, setDatos] = useState<Instantanea | null>(null);
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState<string | null>(null);
  const [tic, setTic] = useState(0);
  const [reducido, setReducidoEstado] = useState<boolean>(leerReducido);

  useEffect(() => {
    document.body.classList.toggle('movimiento-reducido', reducido);
  }, [reducido]);

  const adaptador = useMemo(fabrica, [fabrica]);

  useEffect(() => {
    let vivo = true;
    setFallo(null);
    adaptador.cargar().then(
      (d) => {
        if (!vivo) return;
        setDatos(d);
        setCargando(false);
      },
      (e: unknown) => {
        if (!vivo) return;
        setFallo(mensaje(e, 'No se pudo abrir la oficina.'));
        setCargando(false);
      },
    );
    return () => { vivo = false; };
  }, [adaptador, tic]);

  useEffect(() => adaptador.escuchar?.(() => setTic((t) => t + 1)), [adaptador]);

  const setReducido = useCallback((v: boolean) => {
    setReducidoEstado(v);
    try { localStorage.setItem(CLAVE_MOV, v ? 'reducido' : 'normal'); } catch { /* sin almacenamiento */ }
  }, []);

  const refrescar = () => setTic((t) => t + 1);

  /* Una escritura que falla no puede quedarse en silencio: el operador tiene
     que saber que su cambio no se guardó. */
  const escribir = async (
    accion: () => Promise<unknown>,
    siFalla: string,
  ): Promise<ResultadoEscritura> => {
    try {
      setFallo(null);
      await accion();
      /* Solo se refresca y se declara éxito DESPUÉS de que el adaptador
         resuelva. */
      refrescar();
      return { ok: true };
    } catch (e) {
      const texto = mensaje(e, siFalla);
      setFallo(texto);
      return { ok: false, mensaje: texto };
    }
  };

  const valor: Ctx = {
    cargando, reducido, setReducido, fallo,
    datos,
    reintentar: refrescar,
    escribible: adaptador.escribible,
    crearTarea: (t) => escribir(() => adaptador.crearTarea(t), 'No se pudo crear la tarea.'),
    moverTarea: (id, e) => escribir(() => adaptador.moverTarea(id, e), 'No se pudo cambiar el estado de la tarea.'),
    resolverAprobacion: (id, d) => escribir(() => adaptador.resolverAprobacion(id, d), 'No se pudo registrar la decisión.'),
  };

  return <DatosCtx.Provider value={valor}>{children}</DatosCtx.Provider>;
}

export function useDatos(): Ctx {
  const c = useContext(DatosCtx);
  if (!c) throw new Error('useDatos fuera del proveedor');
  return c;
}
