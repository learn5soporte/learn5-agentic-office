import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chownSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { AlmacenPostgres, comoMiembro } from '../almacen-postgres';
import { MODELO_SIMULADO, type Encargo } from '../ejecutores/simulados';

const RAIZ = fileURLToPath(new URL('../../supabase/', import.meta.url));

export interface Base { pool: pg.Pool; cerrar(): Promise<void> }

/** Postgres desechable, accesible solo por un socket local. No admite que se le
    pase otra base: así las pruebas no pueden tocar una real. */
export async function levantarBase(): Promise<Base> {
  const bin = process.env.PG_BIN ?? execFileSync('pg_config', ['--bindir']).toString().trim();
  const dir = mkdtempSync(join(tmpdir(), 'orq-'));
  // Postgres se niega a arrancar como root; en ese caso se usa su usuario.
  const esRoot = process.getuid?.() === 0;
  const correr = (orden: string, ...args: string[]) => esRoot
    ? execFileSync('runuser', ['-u', 'postgres', '--', join(bin, orden), ...args], { stdio: 'ignore' })
    : execFileSync(join(bin, orden), args, { stdio: 'ignore' });
  if (esRoot) {
    const id = (opcion: string) => Number(execFileSync('id', [opcion, 'postgres']).toString());
    chownSync(dir, id('-u'), id('-g'));
  }
  correr('initdb', '-D', join(dir, 'datos'), '-U', 'postgres', '-A', 'trust');
  correr('pg_ctl', '-D', join(dir, 'datos'), '-o', `-c listen_addresses='' -k ${dir}`,
    '-l', join(dir, 'log'), '-w', 'start');

  const pool = new pg.Pool({ host: dir, user: 'postgres', database: 'postgres' });
  for (const archivo of ['tests/entorno_supabase.sql', 'migrations/0001_core_comercial.sql',
    'migrations/0002_orquestador.sql']) {
    await pool.query(readFileSync(RAIZ + archivo, 'utf8'));
  }
  // La identidad llega como en Supabase: en los claims del token.
  await pool.query(`create or replace function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$`);

  return {
    pool,
    async cerrar() {
      await pool.end();
      correr('pg_ctl', '-D', join(dir, 'datos'), '-m', 'immediate', 'stop');
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export const AGENTES = { redactor: 'claude-simulado', revisor: 'chatgpt-simulado' };

export const ENCARGO: Encargo = {
  tema: 'Taller de prueba',
  puntos: ['Dura dos horas', 'Es presencial'],
  maximoCaracteres: 200,
};

export interface Paso {
  titulo: string; departamento: string; agente: string; accion: string; modelo: string;
  entrada: unknown; costo_max_usd: number; depende_de?: number; requiere_aprobacion?: boolean;
}

export const paso = (cambios: Partial<Paso> = {}): Paso => ({
  titulo: 'Redactar', departamento: 'strategy', agente: AGENTES.redactor, accion: 'redactar',
  modelo: MODELO_SIMULADO, entrada: ENCARGO, costo_max_usd: 0.01, ...cambios,
});

export const revision = (cambios: Partial<Paso> = {}): Paso => paso({
  titulo: 'Revisar', agente: AGENTES.revisor, accion: 'revisar', depende_de: 1, ...cambios,
});

/** Una organización ficticia nueva, en marcha. En modo manual queda con los
    valores de partida: autónomo desactivado y tope de 0 USD. */
export async function crearOrganizacion(pool: pg.Pool, modo: 'manual' | 'autonomo' = 'autonomo') {
  const org = randomUUID();
  const usuarios = {
    persona: randomUUID(), despachador: randomUUID(), proponente: randomUUID(),
    agenteAprobador: randomUUID(), lector: randomUUID(),
  };
  await pool.query('insert into core.organizaciones (id, nombre) values ($1, $2)', [org, 'Ficticia']);
  for (const [nombre, rol, esAgente] of [
    ['persona', 'aprobacion', false], ['despachador', 'operacion', true],
    ['proponente', 'operacion', true], ['agenteAprobador', 'aprobacion', true],
    ['lector', 'lectura', false],
  ] as const) {
    await pool.query('insert into auth.users values ($1)', [usuarios[nombre]]);
    await pool.query(`insert into core.miembros (usuario_id, org_id, nombre, rol, es_agente)
      values ($1, $2, $3, $4, $5)`, [usuarios[nombre], org, nombre, rol, esAgente]);
  }

  const como = <T = any>(quien: keyof typeof usuarios, sql: string, valores: unknown[] = []) =>
    comoMiembro<T>(pool, usuarios[quien], sql, valores);
  const persona = (sql: string, valores?: unknown[]) => como('persona', sql, valores);

  for (const agente of Object.values(AGENTES)) {
    await persona('insert into core.presupuestos (agente, limite_usd) values ($1, 1)', [agente]);
  }
  await persona('select core.orq_permitir($1, $2, true)', [AGENTES.redactor, 'redactar']);
  await persona('select core.orq_permitir($1, $2, true)', [AGENTES.revisor, 'revisar']);
  if (modo === 'manual') {
    await persona('select core.orq_configurar()');
  } else {
    await persona('select core.orq_configurar($1, 2, 1)', [usuarios.despachador]);
    await persona("select core.orq_cambiar_modo('autonomo')");
  }
  await persona('select core.orq_reanudar()');

  return {
    org, usuarios, como,
    almacen: new AlmacenPostgres(pool, usuarios.despachador),

    /** El agente propone; no autoriza. */
    async proponer(pasos: Paso[], { maximo = 2, presupuesto = 0.1, clave = randomUUID() as string } = {}) {
      const [{ id }] = await como('proponente',
        'select core.orq_proponer($1, $2, $3, $4, $5) as id',
        [clave, 'Flujo de prueba', maximo, presupuesto, JSON.stringify(pasos)]);
      return id as string;
    },
    autorizar: (flujo: string) => persona('select core.orq_autorizar($1)', [flujo]),
    async lanzar(pasos: Paso[], opciones?: { maximo?: number; presupuesto?: number }) {
      const flujo = await this.proponer(pasos, opciones);
      await this.autorizar(flujo);
      return flujo;
    },

    async estado(flujo: string) {
      const [f] = await como('lector',
        'select estado, motivo, ejecuciones from core.orq_flujos where id = $1', [flujo]);
      const pasos = await como('lector', `select p.tarea_id, p.estado, t.estado as reflejo, p.salida,
          p.aprobacion_id, p.ejecucion_id
        from core.orq_pasos p join core.tareas t on t.id = p.tarea_id
        where p.flujo_id = $1 order by p.orden`, [flujo]);
      return { flujo: f.estado as string, motivo: f.motivo as string | null,
        ejecuciones: f.ejecuciones as number, pasos,
        estados: pasos.map((p) => p.estado as string) };
    },
    ejecuciones: () => como('lector', `select agente, tarea_id, resultado, fin is not null as cerrada,
      costo_usd::float as costo, inicio, fin from core.ejecuciones order by inicio`),
    consumo: () => como('lector', `select agente, modo, reserva_usd::float as reserva,
      costo_usd::float as costo, por_conciliar from core.orq_consumo order by orden`),
    bitacora: () => como('lector', `select actor, entidad, accion, detalle, cuando
      from core.eventos where origen = 'orquestador' order by cuando`),
  };
}

export type Organizacion = Awaited<ReturnType<typeof crearOrganizacion>>;
