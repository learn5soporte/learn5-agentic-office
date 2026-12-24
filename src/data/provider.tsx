import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Adaptador } from './adaptador';
import { crearAdaptadorDemo } from './demo';
import { crearAdaptadorReal } from './real';
import type { EstadoTarea, Instantanea, Modo, Tarea } from '../domain/types';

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
  modo: Modo;
  setModo: (m: Modo) => void;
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
const CLAVE = 'learn5.hq.modo';
const CLAVE_MOV = 'learn5.hq.movimiento';

function leerReducido(): boolean {
  try {
    const g = localStorage.getItem(CLAVE_MOV);
    if (g === 'reducido') return true;
    if (g === 'normal') return false;
  } catch { /* sin almacenamiento */ }
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function leerModo(): Modo {
  try { return localStorage.getItem(CLAVE) === 'real' ? 'real' : 'demo'; } catch { return 'demo'; }
}

/* `fabrica` existe para poder probar el proveedor en su frontera real: un
   adaptador cuyo `crearTarea` rechaza, con el proveedor de React de verdad.
   Simular `useDatos` escondería justamente el error que se quiere evitar. */
export function ProveedorDatos(
  { children, fabrica }: { children: React.ReactNode; fabrica?: (m: Modo) => Adaptador },
) {
  const [modo, setModoEstado] = useState<Modo>(leerModo);
  const [datos, setDatos] = useState<Instantanea | null>(null);
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState<string | null>(null);
  const [tic, setTic] = useState(0);
  const [reducido, setReducidoEstado] = useState<boolean>(leerReducido);

  useEffect(() => {
    document.body.classList.toggle('movimiento-reducido', reducido);
  }, [reducido]);

  const adaptador: Adaptador = useMemo(
    () => (fabrica ? fabrica(modo) : modo === 'demo' ? crearAdaptadorDemo() : crearAdaptadorReal()),
    [modo, fabrica],
  );

  useEffect(() => {
    let vivo = true;
    /* Al cambiar de modo se vacía la instantánea anterior ANTES de pedir la
       nueva: si no, la pantalla seguiría mostrando datos de demostración
       mientras carga el modo real, que es exactamente lo que la separación
       estricta prohíbe. */
    setDatos(null);
    setCargando(true);
    setFallo(null);
    adaptador.cargar().then(
      (d) => {
        if (!vivo) return;
        if (d.modo !== adaptador.modo) {
          setFallo('La fuente devolvió datos de otro modo. No se muestran.');
          setCargando(false);
          return;
        }
        setDatos(d);
        setCargando(false);
      },
      (e: unknown) => {
        if (!vivo) return;
        setFallo(mensaje(e, 'No se pudo cargar la información de este modo.'));
        setCargando(false);
      },
    );
    return () => { vivo = false; };
  }, [adaptador, tic]);

  const setModo = useCallback((m: Modo) => {
    setModoEstado(m);
    try { localStorage.setItem(CLAVE, m); } catch { /* sin almacenamiento: el modo no se recuerda */ }
  }, []);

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
    modo, setModo, cargando, reducido, setReducido, fallo,
    /* Nunca se entrega una instantánea de un modo que ya no es el activo. */
    datos: datos && datos.modo === modo ? datos : null,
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
