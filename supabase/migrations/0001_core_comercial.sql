-- ═══════════════════════════════════════════════════════════════════════════
-- Business Core · esquema comercial de la Oficina Agéntica Learn5
--
-- PROPUESTA. No se ha aplicado a ninguna base real. Va en un esquema propio
-- (`core`) para convivir con las tablas que ya existen en el proyecto de
-- Supabase de Learn5 (`diagnosticos`, `web_eventos`) sin tocarlas.
--
-- Tres reglas que atraviesan todo el archivo:
--   1. Nada es legible por anónimos. Ni una tabla.
--   2. Todo lo que un agente crea lleva clave de idempotencia y fuente.
--   3. Cada oportunidad se ata a segmento, capacidad y etapa del Método
--      Learn5, tomados de learn5.pro/soluciones.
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

create table core.miembros (
  usuario_id  uuid primary key references auth.users (id) on delete cascade,
  nombre      text not null,
  rol         core.rol not null default 'lectura',
  es_agente   boolean not null default false,
  creado      timestamptz not null default now()
);

create or replace function core.rol_actual() returns core.rol
language sql stable security definer set search_path = core, public as $$
  select rol from core.miembros where usuario_id = auth.uid();
$$;

create or replace function core.puede_operar() returns boolean
language sql stable as $$
  select core.rol_actual() in ('operacion', 'aprobacion');
$$;

create or replace function core.puede_aprobar() returns boolean
language sql stable as $$
  select core.rol_actual() = 'aprobacion';
$$;

-- ── Cuentas y contactos ────────────────────────────────────────────────────

create table core.cuentas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  dominio     text,
  segmento    core.segmento not null,
  pais        text,
  fuente      text not null,              -- de dónde salió el dato
  fuente_url  text,                       -- enlace comprobable, o nulo
  verificado  timestamptz,                -- nulo = sin verificar
  creado      timestamptz not null default now(),
  creado_por  uuid references core.miembros (usuario_id)
);

-- Deduplicación: dos agentes investigando a la vez no crean la misma cuenta.
create unique index cuentas_dominio_unico
  on core.cuentas (lower(dominio)) where dominio is not null;

create table core.contactos (
  id          uuid primary key default gen_random_uuid(),
  cuenta_id   uuid not null references core.cuentas (id) on delete cascade,
  nombre      text not null,
  cargo       text,
  email       text,
  telefono    text,
  fuente_url  text,
  creado      timestamptz not null default now()
);

create unique index contactos_email_unico
  on core.contactos (lower(email)) where email is not null;

-- ── Oportunidades ──────────────────────────────────────────────────────────

create table core.oportunidades (
  id          uuid primary key default gen_random_uuid(),
  cuenta_id   uuid not null references core.cuentas (id) on delete restrict,
  contacto_id uuid references core.contactos (id) on delete set null,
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
  actualizado timestamptz not null default now()
);

create unique index oportunidades_idem on core.oportunidades (idem_key)
  where idem_key is not null;

-- Una oportunidad sin fuente comprobable no pasa de «identificado». Esto no
-- cabe en un CHECK: mira otra tabla, y Postgres no admite subconsultas ahí.
create or replace function core.exigir_fuente() returns trigger
language plpgsql as $$
begin
  if new.etapa <> 'identificado' then
    if not exists (
      select 1 from core.cuentas c
      where c.id = new.cuenta_id and c.fuente_url is not null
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
  titulo        text not null,
  departamento  text not null,
  responsable   text not null,
  estado        core.estado_tarea not null default 'queued',
  oportunidad_id uuid references core.oportunidades (id) on delete set null,
  vence         date,
  prioridad     text,
  idem_key      text,
  creada        timestamptz not null default now()
);

create unique index tareas_idem on core.tareas (idem_key)
  where idem_key is not null;

create table core.aprobaciones (
  id          uuid primary key default gen_random_uuid(),
  tarea_id    uuid references core.tareas (id) on delete cascade,
  asunto      text not null,
  detalle     text,
  borrador    text,                       -- lo que el agente quiere enviar
  decision    text check (decision in ('aprobada', 'rechazada')),
  decidida_por uuid references core.miembros (usuario_id),
  decidida    timestamptz,
  creada      timestamptz not null default now()
);

-- ── Documentos y conocimiento ──────────────────────────────────────────────

create table core.documentos (
  id          uuid primary key default gen_random_uuid(),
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
  agente          text not null,
  tarea_id        uuid references core.tareas (id) on delete set null,
  modelo          text not null,
  tokens_entrada  integer not null default 0,
  tokens_salida   integer not null default 0,
  tokens_cache    integer not null default 0,
  reintentos      integer not null default 0,
  herramientas    jsonb not null default '[]'::jsonb,
  costo_usd       numeric(10,4) not null default 0,
  resultado       text,
  inicio          timestamptz not null default now(),
  fin             timestamptz
);

create index ejecuciones_por_agente on core.ejecuciones (agente, inicio desc);

-- Gasto del mes en curso, para el corte por presupuesto.
create or replace view core.gasto_mes as
  select agente,
         sum(costo_usd) as usd,
         count(*)       as ejecuciones
  from core.ejecuciones
  where inicio >= date_trunc('month', now())
  group by agente;

-- ── Eventos: quién hizo qué ────────────────────────────────────────────────

create table core.eventos (
  id          uuid primary key default gen_random_uuid(),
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

do $$
declare t text;
begin
  foreach t in array array['cuentas','contactos','oportunidades','tareas',
                           'documentos','ejecuciones','eventos']
  loop
    execute format(
      'create policy "%1$s: lee quien es miembro" on core.%1$s
         for select to authenticated using (core.rol_actual() is not null);', t);
    execute format(
      'create policy "%1$s: escribe quien opera" on core.%1$s
         for insert to authenticated with check (core.puede_operar());', t);
    execute format(
      'create policy "%1$s: actualiza quien opera" on core.%1$s
         for update to authenticated using (core.puede_operar());', t);
  end loop;
end $$;

-- Las aprobaciones son el único sitio donde el rol importa de verdad.
create policy "aprobaciones: las ve quien es miembro" on core.aprobaciones
  for select to authenticated using (core.rol_actual() is not null);

create policy "aprobaciones: las pide quien opera" on core.aprobaciones
  for insert to authenticated with check (core.puede_operar());

create policy "aprobaciones: solo las decide quien aprueba" on core.aprobaciones
  for update to authenticated using (core.puede_aprobar());

-- Nadie borra nada desde el cliente. Las correcciones se hacen por estado.
