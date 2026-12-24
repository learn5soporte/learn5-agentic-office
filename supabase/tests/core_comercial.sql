-- Datos ficticios. Organización A: a1 opera, a2 aprueba, a3 lee y a4 es un
-- agente con rol de aprobación. B: b1 opera.
\set a1 '00000000-0000-0000-0000-0000000000a1'
\set a2 '00000000-0000-0000-0000-0000000000a2'

create function pg_temp.falla(consulta text, patron text) returns void
language plpgsql as $$
begin
  begin
    execute consulta;
  exception when others then
    if sqlerrm !~ patron then
      raise exception 'Falló por otro motivo: % — %', sqlerrm, consulta;
    end if;
    return;
  end;
  raise exception 'Debía fallar y no falló: %', consulta;
end $$;

create function pg_temp.igual(consulta text, esperado bigint) returns void
language plpgsql as $$
declare n bigint;
begin
  execute consulta into n;
  if n is distinct from esperado then
    raise exception 'Se esperaba % y salió %: %', esperado, n, consulta;
  end if;
end $$;

create function pg_temp.afecta(consulta text, esperado bigint) returns void
language plpgsql as $$
declare n bigint;
begin
  execute consulta;
  get diagnostics n = row_count;
  if n <> esperado then
    raise exception 'Se esperaban % filas y fueron %: %', esperado, n, consulta;
  end if;
end $$;

\o /dev/null
insert into auth.users select ('00000000-0000-0000-0000-0000000000' || s)::uuid
  from unnest(array['a1','a2','a3','a4','b1','c1']) s;
insert into core.organizaciones (id, nombre) values
  ('00000000-0000-0000-0000-00000000000a', 'A'),
  ('00000000-0000-0000-0000-00000000000b', 'B');
insert into core.miembros (usuario_id, org_id, nombre, rol) values
  (:'a1', '00000000-0000-0000-0000-00000000000a', 'a1', 'operacion'),
  (:'a2', '00000000-0000-0000-0000-00000000000a', 'a2', 'aprobacion'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'a3', 'lectura'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'b1', 'operacion');
insert into core.miembros (usuario_id, org_id, nombre, rol, es_agente) values
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000a', 'a4', 'aprobacion', true);
insert into core.presupuestos values
  ('00000000-0000-0000-0000-00000000000a', 'comercial', 10),
  ('00000000-0000-0000-0000-00000000000a', 'paralelo', 10),
  ('00000000-0000-0000-0000-00000000000b', 'comercial', 10);

-- ── Anónimo y usuario sin fila de miembro ──
set role anon;
select pg_temp.falla('select * from core.cuentas', 'permission denied');
select pg_temp.falla('select * from core.gasto_mes', 'permission denied');
reset role;
set role authenticated;
set app.uid = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.igual('select count(*) from core.miembros', 0);
select pg_temp.falla($$insert into core.documentos (titulo, tipo) values ('x', 'x')$$, 'row-level security|null value');

-- ── Aprobaciones: quien opera pide, no decide ──
set app.uid = :'a1';
insert into core.aprobaciones (asunto, borrador) values ('correo', 'texto original');
select pg_temp.falla($$insert into core.aprobaciones (asunto, decision, decidida_por, decidida)
  values ('colada', 'aprobada', '00000000-0000-0000-0000-0000000000a2', now())$$, 'row-level security');
select pg_temp.afecta($$update core.aprobaciones set decision = 'aprobada'$$, 0);

set app.uid = '00000000-0000-0000-0000-0000000000a4';
select pg_temp.afecta($$update core.aprobaciones set decision = 'aprobada', decidida_por = auth.uid()$$, 0);
select pg_temp.afecta($$update core.presupuestos set limite_usd = 999$$, 0);
select pg_temp.falla($$insert into core.presupuestos (agente, limite_usd) values ('propio', 999)$$, 'row-level security');

set app.uid = :'a2';
select pg_temp.falla($$update core.aprobaciones set decision = 'aprobada',
  decidida_por = '00000000-0000-0000-0000-0000000000a1'$$, 'row-level security');
select pg_temp.falla($$update core.aprobaciones set decision = 'aprobada',
  decidida_por = auth.uid(), borrador = 'otro texto'$$, 'contenido');
select pg_temp.afecta($$update core.aprobaciones set decision = 'aprobada',
  decidida_por = auth.uid(), decidida = '2000-01-01'$$, 1);
select pg_temp.igual($$select count(*) from core.aprobaciones where decidida > now() - interval '1 hour'$$, 1);
select pg_temp.afecta($$update core.aprobaciones set decision = 'rechazada'$$, 0);

-- ── Presupuesto ──
set app.uid = :'a1';
select pg_temp.falla($$insert into core.ejecuciones (agente, modelo, costo_usd) values ('desconocido', 'm', 1)$$, 'no tiene presupuesto');
select pg_temp.falla($$insert into core.ejecuciones (agente, modelo, costo_usd) values ('comercial', 'm', 0)$$, 'mayor que cero');
select pg_temp.afecta($$update core.presupuestos set limite_usd = 999$$, 0);
select pg_temp.falla($$insert into core.presupuestos (agente, limite_usd) values ('propio', 999)$$, 'row-level security');
insert into core.ejecuciones (agente, modelo, costo_usd, inicio) values ('comercial', 'm', 8, '2000-01-01');
select pg_temp.igual($$select usd::bigint from core.gasto_mes where agente = 'comercial'$$, 8);
select pg_temp.falla($$insert into core.ejecuciones (agente, modelo, costo_usd) values ('comercial', 'm', 3)$$, 'agotado');
select pg_temp.falla($$update core.ejecuciones set costo_usd = 0, fin = now()$$, 'permission denied');
set role service_role;
select pg_temp.falla($$update core.ejecuciones set costo_usd = 1$$, 'solo baja al cerrar');
select pg_temp.afecta($$update core.ejecuciones set costo_usd = 5, fin = now()$$, 1);
select pg_temp.falla($$update core.ejecuciones set costo_usd = 0$$, 'cerrada');
set role authenticated;
select pg_temp.afecta($$insert into core.ejecuciones (agente, modelo, costo_usd) values ('comercial', 'm', 5)$$, 1);
set role service_role;
select pg_temp.afecta($$update core.ejecuciones set costo_usd = 7, fin = now() where fin is null$$, 1);
set role authenticated;
select pg_temp.falla($$insert into core.ejecuciones (agente, modelo, costo_usd) values ('comercial', 'm', 0.01)$$, 'agotado');

-- ── Reglas comerciales que ya existían ──
insert into core.cuentas (id, nombre, dominio, segmento, fuente) values
  ('00000000-0000-0000-0000-0000000000f1', 'Cuenta A', 'ejemplo.test', 'pyme', 'prueba');
select pg_temp.falla($$insert into core.oportunidades (cuenta_id, titulo, segmento, capacidad, etapa, responsable)
  values ('00000000-0000-0000-0000-0000000000f1', 'o', 'pyme', 'formacion_desarrollo', 'calificado', 'r')$$, 'fuente comprobable');
insert into core.eventos (actor, entidad, accion) values ('a1', 'cuenta', 'crear');
select pg_temp.falla($$update core.eventos set actor = 'otro'$$, 'permission denied');
select pg_temp.falla($$delete from core.cuentas$$, 'permission denied');

-- ── Aislamiento: B no ve, no toca ni enlaza lo de A ──
set app.uid = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.igual('select count(*) from core.' || t, 0)
  from unnest(array['cuentas','aprobaciones','ejecuciones','eventos','gasto_mes']) t;
select pg_temp.igual('select count(*) from core.organizaciones', 1);
select pg_temp.igual('select count(*) from core.presupuestos', 1);
select pg_temp.afecta($$update core.cuentas set nombre = 'x'$$, 0);
select pg_temp.falla($$insert into core.documentos (org_id, titulo, tipo)
  values ('00000000-0000-0000-0000-00000000000a', 'x', 'x')$$, 'row-level security');
select pg_temp.falla($$insert into core.contactos (cuenta_id, nombre)
  values ('00000000-0000-0000-0000-0000000000f1', 'x')$$, 'foreign key');
insert into core.cuentas (nombre, dominio, segmento, fuente) values ('Cuenta B', 'ejemplo.test', 'pyme', 'prueba');

-- ── Rol de lectura: ve su organización, no escribe ──
set app.uid = '00000000-0000-0000-0000-0000000000a3';
select pg_temp.igual('select count(*) from core.cuentas', 1);
select pg_temp.falla($$insert into core.documentos (titulo, tipo) values ('x', 'x')$$, 'row-level security');

-- ── Borrar una tarea no rompe la bitácora de gasto ──
reset role;
insert into core.tareas (id, org_id, titulo, departamento, responsable) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000b', 't', 'd', 'r');
insert into core.ejecuciones (org_id, agente, modelo, costo_usd, tarea_id) values
  ('00000000-0000-0000-0000-00000000000b', 'comercial', 'm', 1, '00000000-0000-0000-0000-0000000000e1');
update core.ejecuciones set fin = now() where org_id = '00000000-0000-0000-0000-00000000000b';
delete from core.tareas;
select pg_temp.igual($$select count(*) from core.ejecuciones where org_id = '00000000-0000-0000-0000-00000000000b' and tarea_id is null$$, 1);
\o
