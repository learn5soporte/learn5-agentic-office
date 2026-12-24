import type { Pool } from 'pg';
import type { Almacen, EstadoResultado, Orden, Resultado, Toma } from './contrato';

/* Llama a las funciones core.orq_* como un miembro concreto, con el rol
   `authenticated` y las políticas RLS activas. Nunca como service_role, que
   se las saltaría. */
export async function comoMiembro<T = unknown>(
  pool: Pool, usuarioId: string, consulta: string, valores: unknown[] = [],
): Promise<T[]> {
  const cliente = await pool.connect();
  try {
    await cliente.query('begin');
    await cliente.query('set local role authenticated');
    await cliente.query("select set_config('request.jwt.claims', $1, true)",
      [JSON.stringify({ sub: usuarioId, role: 'authenticated' })]);
    const { rows } = await cliente.query(consulta, valores);
    await cliente.query('commit');
    return rows as T[];
  } catch (error) {
    await cliente.query('rollback').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}

const aOrden = (r: any): Orden => ({
  ejecucionId: r.ejecucion_id, flujoId: r.flujo_id, tareaId: r.tarea_id,
  agente: r.agente, accion: r.accion, modelo: r.modelo,
  entrada: r.entrada, previa: r.previa, costoMaxUsd: Number(r.costo_max_usd),
});

/* Modo manual: una persona, o un agente en su propia conversación, toma la
   tarea y entrega el resultado. No interviene ninguna API. */
export async function tomarManual(
  pool: Pool, usuarioId: string, tareaId: string,
): Promise<{ orden: Orden } | { motivo: string | null }> {
  const [{ r }] = await comoMiembro<{ r: any }>(
    pool, usuarioId, 'select core.orq_tomar_manual($1) as r', [tareaId]);
  return r.tipo === 'ejecutar' ? { orden: aOrden(r) } : { motivo: r.motivo };
}

export async function entregarManual(
  pool: Pool, usuarioId: string, tareaId: string,
  resultado: { estado: EstadoResultado; salida: unknown; motivo?: string },
): Promise<void> {
  await comoMiembro(pool, usuarioId, 'select core.orq_entregar($1, $2, $3, $4)',
    [tareaId, resultado.estado, JSON.stringify(resultado.salida ?? null), resultado.motivo ?? null]);
}

export class AlmacenPostgres implements Almacen {
  constructor(private pool: Pool, private despachadorId: string) {}

  private async llamar<T>(consulta: string, valores: unknown[] = []): Promise<T> {
    const [fila] = await comoMiembro<{ r: T }>(this.pool, this.despachadorId, consulta, valores);
    return fila.r;
  }

  async tomar(): Promise<Toma> {
    const r = await this.llamar<any>('select core.orq_tomar() as r');
    if (r.tipo !== 'ejecutar') return r;
    return { tipo: 'ejecutar', orden: { ...aOrden(r), ejecucionId: r.ejecucion_id } };
  }

  debeParar(ejecucionId: string) {
    return this.llamar<boolean>('select core.orq_debe_parar($1) as r', [ejecucionId]);
  }

  async cerrar(ejecucionId: string, r: Resultado) {
    await this.llamar('select core.orq_cerrar($1, $2, $3, $4, $5, $6) as r', [
      ejecucionId, r.estado, r.costoUsd,
      r.uso && JSON.stringify({
        tokens_entrada: r.uso.tokensEntrada,
        tokens_salida: r.uso.tokensSalida,
        tokens_cache: r.uso.tokensCache,
      }),
      JSON.stringify(r.salida ?? null), r.motivo ?? null,
    ]);
  }

  vencer(plazoMs: number) {
    return this.llamar<number>(
      "select core.orq_vencer($1 * interval '1 millisecond') as r", [plazoMs]);
  }
}
