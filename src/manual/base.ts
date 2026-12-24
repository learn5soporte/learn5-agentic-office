/* La base de la oficina, dentro del navegador. Es un Postgres de verdad
   (PGlite) con las mismas migraciones que irían a Supabase, así que las reglas
   del orquestador no se reescriben aquí: se ejecutan. Sin servidor y sin costo. */
import { PGlite, type Transaction } from '@electric-sql/pglite';
import motorUrl from '../../node_modules/@electric-sql/pglite/dist/pglite.wasm?url';
import inicioUrl from '../../node_modules/@electric-sql/pglite/dist/initdb.wasm?url';
import comercial from '../../supabase/migrations/0001_core_comercial.sql?raw';
import orquestador from '../../supabase/migrations/0002_orquestador.sql?raw';

/** Sube con cada migración: una copia solo se carga en el esquema que la hizo. */
export const VERSION = 2;

/* Lo mínimo de Supabase que las migraciones dan por hecho. */
const ENTORNO = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;`;

const TABLAS = [
  'auth.users', 'core.organizaciones', 'core.miembros', 'core.cuentas', 'core.contactos',
  'core.oportunidades', 'core.tareas', 'core.aprobaciones', 'core.documentos',
  'core.ejecuciones', 'core.presupuestos', 'core.eventos', 'core.orq_control',
  'core.orq_permisos', 'core.orq_flujos', 'core.orq_pasos', 'core.orq_eventos',
];

/* PGlite sabe buscar sus propios archivos, pero si una descarga falla se queda
   esperando para siempre. Trayéndolos aquí, el fallo se puede contar. */
async function compilar(url: string): Promise<WebAssembly.Module> {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error('No se pudo descargar la base de datos. Recarga la página.');
  return WebAssembly.compile(await respuesta.arrayBuffer());
}
async function archivos(): Promise<Blob> {
  const { default: base64 } = await import('virtual:archivos-de-postgres');
  const comprimido = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]);
  return new Response(comprimido.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
}
async function piezas() {
  if (typeof process === 'object') return {}; // en Node, las pruebas, las lee del disco
  const [pgliteWasmModule, initdbWasmModule, fsBundle] =
    await Promise.all([compilar(motorUrl), compilar(inicioUrl), archivos()]);
  return { pgliteWasmModule, initdbWasmModule, fsBundle };
}

export class Base {
  private constructor(private db: PGlite) {}

  static async abrir(): Promise<Base> {
    const db = new PGlite(await piezas());
    await db.exec(ENTORNO + comercial + orquestador);
    return new Base(db);
  }

  /** Como el dueño de la base. Solo para dar de alta la organización. */
  administrar<T>(tarea: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.transaction(tarea);
  }

  /** Como un miembro, con las políticas RLS activas. */
  como<T>(usuarioId: string, consulta: string, valores: unknown[] = []): Promise<T[]> {
    return this.db.transaction(async (tx) => {
      await tx.exec('set local role authenticated');
      await tx.query("select set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: usuarioId, role: 'authenticated' })]);
      return (await tx.query<T>(consulta, valores)).rows;
    });
  }

  async volcar(): Promise<string> {
    const tablas: Record<string, unknown> = {};
    for (const tabla of TABLAS) {
      const { rows } = await this.db.query<{ filas: unknown }>(
        `select coalesce(json_agg(t), '[]') as filas from ${tabla} t`);
      tablas[tabla] = rows[0].filas;
    }
    return JSON.stringify({ version: VERSION, tablas });
  }

  /** Sustituye todo el contenido por el de la copia; sin copia, lo vacía. */
  async restaurar(copia: string | null): Promise<void> {
    const { version, tablas } = copia === null
      ? { version: VERSION, tablas: {} as Record<string, unknown> } : leerCopia(copia);
    if (version !== VERSION) {
      throw new Error('La copia es de otra versión de la oficina y no se puede cargar aquí.');
    }
    await this.db.transaction(async (tx) => {
      // La copia ya pasó por las reglas al crearse: se carga tal cual.
      await tx.exec('set local session_replication_role = replica');
      await tx.exec(`truncate ${TABLAS.join(', ')}`);
      for (const tabla of TABLAS) {
        await tx.query(`insert into ${tabla} overriding system value
          select * from json_populate_recordset(null::${tabla}, $1::json)`,
          [JSON.stringify(tablas[tabla] ?? [])]);
      }
      await tx.exec(`select setval(pg_get_serial_sequence('core.orq_eventos', 'numero'),
        (select coalesce(max(numero), 0) + 1 from core.orq_eventos), false)`);
    });
  }
}

function leerCopia(copia: string): { version: number; tablas: Record<string, unknown> } {
  try {
    const datos = JSON.parse(copia);
    if (typeof datos?.version === 'number' && datos.tablas) return datos;
  } catch { /* se responde lo mismo que a cualquier otro archivo */ }
  throw new Error('Ese archivo no es una copia de la oficina.');
}
