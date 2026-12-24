-- ═══════════════════════════════════════════════════════════════════════════
-- Business Core · esquema comercial de la Oficina Agéntica Learn5
--
-- PROPUESTA. No se ha aplicado a ninguna base real. Va en un esquema propio
-- (`core`) para convivir con las tablas que ya existen en el proyecto de
-- Supabase de Learn5 (`diagnosticos`, `web_eventos`) sin tocarlas.
--
-- Cuatro reglas que atraviesan todo el archivo:
--   1. Nada es legible por anónimos. Ni una tabla.
--   2. Todo lo que un agente crea lleva clave de idempotencia y fuente.
--   3. Cada oportunidad se ata a segmento, capacidad y etapa del Método
--      Learn5, tomados de learn5.pro/soluciones.
--   4. Cada fila pertenece a una organización y no se ve desde otra.
--
-- Pruebas: supabase/tests/probar.sh, contra un Postgres desechable.
-- ═══════════════════════════════════════════════════════════════════════════

create schema if not exists core;

-- ── Vocabulario del negocio ────────────────────────────────────────────────

create type core.segmento as enum (
  'gobierno', 'empresa', 'pyme', 'institucion_educativa');

create type core.capacidad as enum (
  'consultoria_transformacion', 'formacion_desarrollo',
  'tecnologia_innovacion', 'contenidos_experiencias');

create type core.etapa_metodo as enum (
  'explorar', 'definir', 'disenar', 'implementar', 'evaluar', 'evolucionar');

create type core.etapa_oportunidad as enum (
  'identificado', 'calificado', 'contacto_aprobado', 'contactado',
  'reunion', 'propuesta', 'negociacion', 'ganado', 'perdido');

create type core.estado_tarea as enum (
  'queued', 'running', 'blocked', 'review',
  'approved', 'completed', 'failed', 'cancelled');

create type core.rol as enum ('lectura', 'operacion', 'aprobacion');

-- ── Quién puede qué ────────────────────────────────────────────────────────
-- El rol no se deduce del correo ni de un claim del token: se concede aquí,
-- a mano, y se revoca aquí. Un agente que actúa en nombre de alguien usa su
-- propia fila, nunca la de una persona.

create table core.organizaciones (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null,
  creada  timestamptz not null default now()
);

create table core.miembros (
  usuario_id  uuid primary key references auth.users (id) on delete cascade,
  org_id      uuid not null references core.organizaciones (id) on delete restrict,
  nombre      text not null,
  rol         core.rol not null default 'lectura',
  es_agente   boolean not null default false,
  creado      timestamptz not null default now(),
  unique (org_id, usuario_id)
);

-- La organización sale de la fila de miembro, nunca de lo que envíe el cliente.
create or replace function core.org_actual() returns uuid
language sql stable security definer set search_path = '' as $$
  select org_id from core.miembros where usuario_id = auth.uid();
$$;

create or replace function core.rol_actual() returns core.rol
language sql stable security definer set search_path = '' as $$
  select rol from core.miembros where usuario_id = auth.uid();
$$;

create or replace function core.puede_operar() returns boolean
language sql stable set search_path = '' as $$
  select core.rol_actual() in ('operacion', 'aprobacion');
$$;

-- Aprobar es de personas. Un agente con rol `aprobacion` opera, pero ni decide
-- aprobaciones ni cambia presupuestos, tampoco el suyo.
create or replace function core.puede_aprobar() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from core.miembros
    where usuario_id = auth.uid() and rol = 'aprobacion' and not es_agente);
$$;

-- ── Cuentas y contactos ────────────────────────────────────────────────────

create table core.cuentas (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  nombre      text not null,
  dominio     text,
  segmento    core.segmento not null,
  pais        text,
  fuente      text not null,              -- de dónde salió el dato
  fuente_url  text,                       -- enlace comprobable, o nulo
  verificado  timestamptz,                -- nulo = sin verificar
  creado      timestamptz not null default now(),
  creado_por  uuid,
  unique (org_id, id),
  foreign key (org_id, creado_por) references core.miembros (org_id, usuario_id)
);

-- Deduplicación: dos agentes investigando a la vez no crean la misma cuenta.
create unique index cuentas_dominio_unico
  on core.cuentas (org_id, lower(dominio)) where dominio is not null;

create table core.contactos (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  cuenta_id   uuid not null,
  nombre      text not null,
  cargo       text,
  email       text,
  telefono    text,
  fuente_url  text,
  creado      timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, cuenta_id) references core.cuentas (org_id, id) on delete cascade
);

create unique index contactos_email_unico
  on core.contactos (org_id, lower(email)) where email is not null;

-- ── Oportunidades ──────────────────────────────────────────────────────────

create table core.oportunidades (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  cuenta_id   uuid not null,
  contacto_id uuid,
  titulo      text not null,
  segmento    core.segmento not null,
  capacidad   core.capacidad not null,
  etapa_metodo core.etapa_metodo not null default 'explorar',
  etapa       core.etapa_oportunidad not null default 'identificado',
  valor       numeric(12,2),
  moneda      char(3) not null default 'USD',
  responsable text not null,
  idem_key    text,                       -- el agente la pone; evita duplicar
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, cuenta_id) references core.cuentas (org_id, id) on delete restrict,
  foreign key (org_id, contacto_id) references core.contactos (org_id, id)
    on delete set null (contacto_id)
);

create unique index oportunidades_idem on core.oportunidades (org_id, idem_key)
  where idem_key is not null;

-- Una oportunidad sin fuente comprobable no pasa de «identificado». Esto no
-- cabe en un CHECK: mira otra tabla, y Postgres no admite subconsultas ahí.
create or replace function core.exigir_fuente() returns trigger
language plpgsql as $$
begin
  if new.etapa <> 'identificado' then
    if not exists (
      select 1 from core.cuentas c
      where c.org_id = new.org_id and c.id = new.cuenta_id and c.fuente_url is not null
    ) then
      raise exception
        'La cuenta no tiene fuente comprobable: no puede pasar de identificado.';
    end if;
  end if;
  new.actualizado := now();
  return new;
end $$;

create trigger oportunidades_fuente
  before insert or update on core.oportunidades
  for each row execute function core.exigir_fuente();

-- ── Tareas y aprobaciones ──────────────────────────────────────────────────

create table core.tareas (
  id            uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  titulo        text not null,
  departamento  text not null,
  responsable   text not null,
  estado        core.estado_tarea not null default 'queued',
  oportunidad_id uuid,
  vence         date,
  prioridad     text,
  idem_key      text,
  creada        timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, oportunidad_id) references core.oportunidades (org_id, id)
    on delete set null (oportunidad_id)
);

create unique index tareas_idem on core.tareas (org_id, idem_key)
  where idem_key is not null;

create table core.aprobaciones (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  tarea_id    uuid,
  asunto      text not null,
  detalle     text,
  borrador    text,                       -- lo que el agente quiere enviar
  decision    text check (decision in ('aprobada', 'rechazada')),
  decidida_por uuid,
  decidida    timestamptz,
  creada      timestamptz not null default now(),
  foreign key (org_id, tarea_id) references core.tareas (org_id, id) on delete cascade,
  foreign key (org_id, decidida_por) references core.miembros (org_id, usuario_id),
  -- O está pendiente, o consta qué se decidió, quién y cuándo.
  check ((decision is null) = (decidida_por is null)
     and (decision is null) = (decidida is null))
);

-- Decidir es lo único que se puede hacer sobre una aprobación. El contenido
-- queda congelado: si no, se aprobaría un texto distinto del que se pidió.
create or replace function core.sellar_decision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.decision is not null then
    raise exception 'La aprobación ya está decidida: no se modifica.';
  end if;
  if (new.id, new.org_id, new.tarea_id, new.asunto, new.detalle, new.borrador, new.creada)
     is distinct from
     (old.id, old.org_id, old.tarea_id, old.asunto, old.detalle, old.borrador, old.creada) then
    raise exception 'Al decidir no se cambia el contenido de la aprobación.';
  end if;
  new.decidida := case when new.decision is null then null else now() end;
  return new;
end $$;

create trigger aprobaciones_sellar
  before update on core.aprobaciones
  for each row execute function core.sellar_decision();

-- ── Documentos y conocimiento ──────────────────────────────────────────────

create table core.documentos (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  titulo      text not null,
  tipo        text not null,              -- propuesta, plantilla, política…
  cuerpo      text,
  url         text,                       -- si vive en Drive u otro sitio
  capacidad   core.capacidad,
  creado      timestamptz not null default now()
);

-- ── Bitácora de ejecuciones y costo ────────────────────────────────────────
-- Sin esta tabla, cualquier presupuesto de IA es una promesa.

create table core.ejecuciones (
  id              uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  agente          text not null,
  tarea_id        uuid,
  modelo          text not null,
  tokens_entrada  integer not null default 0,
  tokens_salida   integer not null default 0,
  tokens_cache    integer not null default 0,
  reintentos      integer not null default 0,
  herramientas    jsonb not null default '[]'::jsonb,
  costo_usd       numeric(10,4) not null check (costo_usd >= 0),
  resultado       text,
  inicio          timestamptz not null default now(),
  fin             timestamptz,
  foreign key (org_id, tarea_id) references core.tareas (org_id, id)
    on delete set null (tarea_id)
);

create index ejecuciones_por_agente on core.ejecuciones (org_id, agente, inicio desc);

-- Tope mensual por agente. Un agente sin fila aquí no puede ejecutar.
create table core.presupuestos (
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  agente      text not null,
  limite_usd  numeric(10,2) not null check (limite_usd >= 0),
  primary key (org_id, agente)
);

-- El corte. Quien va a ejecutar inserta la fila ANTES de llamar al modelo, con
-- el costo máximo estimado en `costo_usd`: es una reserva. Si no cabe, la
-- inserción falla y no se llama. Al terminar se pone `fin` y el costo real.
-- El bloqueo de la fila de presupuesto pone en cola las reservas simultáneas,
-- para que dos no gasten el mismo saldo.
-- `security definer`: quien opera no puede bloquear ni editar presupuestos.
create or replace function core.reservar_gasto() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  limite numeric;
  gastado numeric;
begin
  if new.costo_usd <= 0 then
    raise exception 'La ejecución debe reservar un costo estimado mayor que cero.';
  end if;

  select p.limite_usd into limite from core.presupuestos p
  where p.org_id = new.org_id and p.agente = new.agente
  for update;
  if not found then
    raise exception 'El agente no tiene presupuesto asignado.';
  end if;

  -- Hora del reloj, tomada tras el bloqueo: ni el cliente la elige, ni una
  -- transacción abierta desde el mes pasado carga el gasto a aquel mes.
  new.inicio := clock_timestamp();
  new.fin := null;

  select coalesce(sum(e.costo_usd), 0) into gastado from core.ejecuciones e
  where e.org_id = new.org_id and e.agente = new.agente
    and e.inicio >= date_trunc('month', new.inicio);
  if gastado + new.costo_usd > limite then
    raise exception 'Presupuesto mensual agotado: la ejecución no cabe en el tope.';
  end if;
  return new;
end $$;

create trigger ejecuciones_reservar
  before insert on core.ejecuciones
  for each row execute function core.reservar_gasto();

-- El costo real se acepta aunque supere la reserva, porque ya se gastó: lo que
-- frena es la siguiente ejecución. Una vez cerrada, la fila no se toca.
create or replace function core.cerrar_ejecucion() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Borrar una tarea suelta su referencia; eso no altera el gasto.
  if to_jsonb(new) - 'tarea_id' = to_jsonb(old) - 'tarea_id'
     and new.tarea_id is null then
    return new;
  end if;
  if old.fin is not null then
    raise exception 'La ejecución ya está cerrada: no se modifica.';
  end if;
  if (new.id, new.org_id, new.agente, new.modelo, new.inicio)
     is distinct from (old.id, old.org_id, old.agente, old.modelo, old.inicio) then
    raise exception 'No se cambia la identidad de una ejecución.';
  end if;
  if new.fin is null and new.costo_usd < old.costo_usd then
    raise exception 'La reserva solo baja al cerrar la ejecución.';
  end if;
  if new.fin is not null then
    new.fin := clock_timestamp();
  end if;
  return new;
end $$;

create trigger ejecuciones_cerrar
  before update on core.ejecuciones
  for each row execute function core.cerrar_ejecucion();

-- Gasto del mes en curso, reservas incluidas. `security_invoker` hace que la
-- vista respete las políticas de quien consulta y no las de su propietario.
create or replace view core.gasto_mes with (security_invoker = true) as
  select org_id,
         agente,
         sum(costo_usd) as usd,
         count(*)       as ejecuciones
  from core.ejecuciones
  where inicio >= date_trunc('month', now())
  group by org_id, agente;

-- ── Eventos: quién hizo qué ────────────────────────────────────────────────

create table core.eventos (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default core.org_actual() references core.organizaciones (id),
  actor       text not null,
  entidad     text not null,
  entidad_id  uuid,
  accion      text not null,
  origen      text not null default 'oficina',  -- oficina, chatgpt, claude…
  cuando      timestamptz not null default now()
);

create index eventos_recientes on core.eventos (cuando desc);

-- ── Acceso ─────────────────────────────────────────────────────────────────
-- Por defecto nadie lee nada. Las políticas abren lo justo, y solo a quien
-- tiene fila en core.miembros. El rol anónimo no aparece en ninguna.

alter table core.organizaciones enable row level security;
alter table core.presupuestos  enable row level security;
alter table core.miembros      enable row level security;
alter table core.cuentas       enable row level security;
alter table core.contactos     enable row level security;
alter table core.oportunidades enable row level security;
alter table core.tareas        enable row level security;
alter table core.aprobaciones  enable row level security;
alter table core.documentos    enable row level security;
alter table core.ejecuciones   enable row level security;
alter table core.eventos       enable row level security;

create policy "miembros: cada quien se ve" on core.miembros
  for select to authenticated using (usuario_id = auth.uid());

create policy "organizaciones: cada quien ve la suya" on core.organizaciones
  for select to authenticated using (id = core.org_actual());

create policy "presupuestos: los ve quien es miembro" on core.presupuestos
  for select to authenticated using (org_id = core.org_actual());
create policy "presupuestos: los fija quien aprueba" on core.presupuestos
  for insert to authenticated
  with check (org_id = core.org_actual() and core.puede_aprobar());
create policy "presupuestos: los cambia quien aprueba" on core.presupuestos
  for update to authenticated
  using (org_id = core.org_actual() and core.puede_aprobar())
  with check (org_id = core.org_actual() and core.puede_aprobar());

do $$
declare t text;
begin
  foreach t in array array['cuentas','contactos','oportunidades','tareas',
                           'documentos']
  loop
    execute format(
      'create policy "%1$s: lee quien es miembro" on core.%1$s
         for select to authenticated using (org_id = core.org_actual());', t);
    execute format(
      'create policy "%1$s: escribe quien opera" on core.%1$s
         for insert to authenticated
         with check (org_id = core.org_actual() and core.puede_operar());', t);
    execute format(
      'create policy "%1$s: actualiza quien opera" on core.%1$s
         for update to authenticated
         using (org_id = core.org_actual() and core.puede_operar())
         with check (org_id = core.org_actual() and core.puede_operar());', t);
  end loop;
end $$;

-- Quien opera reserva gasto, pero no cierra ejecuciones: si pudiera, declararía
-- costo cero y recuperaría el presupuesto. El cierre es del servidor que llamó
-- al modelo, que es quien conoce el costo real.
create policy "ejecuciones: lee quien es miembro" on core.ejecuciones
  for select to authenticated using (org_id = core.org_actual());
create policy "ejecuciones: reserva quien opera" on core.ejecuciones
  for insert to authenticated
  with check (org_id = core.org_actual() and core.puede_operar());

-- Los eventos son bitácora: se añaden, no se corrigen.
create policy "eventos: lee quien es miembro" on core.eventos
  for select to authenticated using (org_id = core.org_actual());
create policy "eventos: escribe quien opera" on core.eventos
  for insert to authenticated
  with check (org_id = core.org_actual() and core.puede_operar());

-- Las aprobaciones son el único sitio donde el rol importa de verdad. Se piden
-- siempre pendientes, y quien decide firma con su propia identidad.
create policy "aprobaciones: las ve quien es miembro" on core.aprobaciones
  for select to authenticated using (org_id = core.org_actual());

create policy "aprobaciones: las pide quien opera" on core.aprobaciones
  for insert to authenticated
  with check (org_id = core.org_actual() and core.puede_operar()
    and decision is null and decidida_por is null and decidida is null);

create policy "aprobaciones: solo las decide quien aprueba" on core.aprobaciones
  for update to authenticated
  using (org_id = core.org_actual() and core.puede_aprobar() and decision is null)
  with check (org_id = core.org_actual() and core.puede_aprobar()
    and decision is not null and decidida_por = auth.uid());

-- ── Privilegios ────────────────────────────────────────────────────────────
-- Explícitos, sin depender de los que el proyecto conceda por defecto. Las
-- organizaciones y los miembros solo los administra `service_role`.

revoke all on schema core from public, anon;
revoke all on all tables in schema core from public, anon, authenticated;
revoke all on all functions in schema core from public, anon, authenticated;

grant usage on schema core to authenticated, service_role;
grant select on all tables in schema core to authenticated;
grant insert, update on
  core.cuentas, core.contactos, core.oportunidades, core.tareas,
  core.aprobaciones, core.documentos, core.presupuestos
  to authenticated;
grant insert on core.eventos, core.ejecuciones to authenticated;
grant execute on function
  core.org_actual(), core.rol_actual(), core.puede_operar(), core.puede_aprobar()
  to authenticated, service_role;
grant all on all tables in schema core to service_role;

-- Nadie borra nada desde el cliente. Las correcciones se hacen por estado.
