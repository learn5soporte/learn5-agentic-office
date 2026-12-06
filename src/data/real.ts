import type { Adaptador } from './adaptador';
import { CONTRATO_DATOS } from './adaptador';
import type { Instantanea } from '../domain/types';
import { DEPARTAMENTOS } from '../domain/departamentos';

/* MODO REAL · sin backend conectado todavía.
   Regla del documento maestro: en modo real no se muestran métricas ficticias.
   Mientras no haya infraestructura verificada, este adaptador devuelve el
   esqueleto vacío y el estado «desconectado». Nunca rellena huecos con demo. */
export function crearAdaptadorReal(): Adaptador {
  const indicadores: Record<string, any[]> = { global: [] };
  DEPARTAMENTOS.forEach((d) => { indicadores[d.slug] = []; });

  return {
    modo: 'real',
    escribible: false,
    async cargar(): Promise<Instantanea> {
      return {
        contrato: CONTRATO_DATOS,
        modo: 'real',
        conexion: {
          conectado: false,
          detalle: 'Sin backend conectado. Persistencia, autenticación y ejecuciones llegan en el Sprint 2.',
        },
        departamentos: DEPARTAMENTOS,
        agentes: [],
        tareas: [],
        eventos: [],
        indicadores,
        aprobaciones: [],
        oportunidades: [],
      };
    },
    async crearTarea() { throw new Error('Modo real sin backend: no se puede escribir.'); },
    async moverTarea() { throw new Error('Modo real sin backend: no se puede escribir.'); },
    async resolverAprobacion() { throw new Error('Modo real sin backend: no se puede escribir.'); },
  };
}
