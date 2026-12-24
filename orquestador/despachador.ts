import type { Almacen, Ejecutor, Orden, Resultado } from './contrato';

export interface Opciones {
  /** Tiempo máximo de una ejecución. */
  limiteMs?: number;
  /** Cada cuánto se consulta si alguien pidió parar. */
  vigilarMs?: number;
}

export interface Resumen {
  ejecutadas: { ejecucionId: string; agente: string; accion: string; estado: Resultado['estado'] }[];
  omitidos: { clave: string; motivo: string }[];
  vencidas: number;
  /** Presente si la organización está detenida o en modo manual. */
  detenido?: { motivo: string | null };
  /** Presente si se cortó una ejecución: no se lanza ninguna más. */
  interrumpido?: string;
}

/* Procesa los eventos pendientes y termina. No es un proceso permanente: quien
   lo invoque decide cuándo. Las reglas (permisos, presupuesto, idempotencia,
   parada) las impone la base; aquí solo se ejecuta lo que ella autoriza. */
export async function drenar(
  almacen: Almacen, ejecutores: Ejecutor[], opciones: Opciones = {},
): Promise<Resumen> {
  const { limiteMs = 120_000, vigilarMs = 2_000 } = opciones;
  const porAgente = new Map(ejecutores.map((e) => [e.agente, e]));
  // Margen sobre el límite: una ejecución viva nunca se da por vencida.
  const vencidas = await almacen.vencer(limiteMs + 60_000);
  const resumen: Resumen = { ejecutadas: [], omitidos: [], vencidas };

  for (;;) {
    const toma = await almacen.tomar();
    if (toma.tipo === 'vacio') return resumen;
    if (toma.tipo === 'detenido') return { ...resumen, detenido: { motivo: toma.motivo } };
    if (toma.tipo === 'omitido') {
      resumen.omitidos.push({ clave: toma.clave, motivo: toma.motivo });
      continue;
    }
    const { orden } = toma;
    const ejecutor = porAgente.get(orden.agente);
    const { resultado, cortada }: Desenlace = ejecutor?.modelos.includes(orden.modelo)
      ? await ejecutarVigilado(almacen, ejecutor, orden, limiteMs, vigilarMs)
      : { resultado: fallo(`No hay ejecutor de ${orden.agente} para el modelo ${orden.modelo}.`, 0) };
    await almacen.cerrar(orden.ejecucionId, resultado);
    resumen.ejecutadas.push({
      ejecucionId: orden.ejecucionId, agente: orden.agente,
      accion: orden.accion, estado: resultado.estado,
    });
    // Cortar la espera no garantiza que el proveedor deje de cobrar. Mientras
    // no se sepa, no se gasta más en esta pasada.
    if (cortada) return { ...resumen, interrumpido: resultado.motivo };
  }
}

interface Desenlace { resultado: Resultado; cortada?: boolean }

const fallo = (motivo: string, costoUsd: number | null): Resultado =>
  ({ estado: 'fallida', salida: null, costoUsd, motivo });

async function ejecutarVigilado(
  almacen: Almacen, ejecutor: Ejecutor, orden: Orden & { ejecucionId: string },
  limiteMs: number, vigilarMs: number,
): Promise<Desenlace> {
  const control = new AbortController();
  const abortada = new Promise<never>((_, rechazar) => {
    control.signal.addEventListener('abort', () => rechazar(control.signal.reason));
  });
  const limite = setTimeout(
    () => control.abort(new Error('La ejecución superó su tiempo máximo.')), limiteMs);
  const vigia = setInterval(() => {
    almacen.debeParar(orden.ejecucionId).then(
      (parar) => { if (parar) control.abort(new Error('Parada pedida durante la ejecución.')); },
      // Sin poder comprobar la parada no se sigue gastando.
      () => control.abort(new Error('No se pudo comprobar la señal de parada.')),
    );
  }, vigilarMs);

  try {
    // La carrera cubre al ejecutor que ignora la señal.
    const resultado = await Promise.race([ejecutor.ejecutar(orden, control.signal), abortada]);
    return { resultado: validar(resultado) };
  } catch (error) {
    // Costo desconocido: el modelo pudo llegar a responder.
    return {
      resultado: fallo(error instanceof Error ? error.message : String(error), null),
      cortada: control.signal.aborted,
    };
  } finally {
    clearTimeout(limite);
    clearInterval(vigia);
  }
}

function validar(r: Resultado): Resultado {
  if (!['completada', 'revision', 'fallida'].includes(r?.estado)) {
    throw new Error('El ejecutor devolvió un estado desconocido.');
  }
  if (r.costoUsd !== null && !(Number.isFinite(r.costoUsd) && r.costoUsd >= 0)) {
    throw new Error('El ejecutor devolvió un costo inválido.');
  }
  return r;
}
