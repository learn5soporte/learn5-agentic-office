-- ═══════════════════════════════════════════════════════════════════════════
-- Orquestador · ORQ-001
--
-- PROPUESTA. No se ha aplicado a ninguna base real. Se apoya en 0001: las
-- tareas, las ejecuciones con su reserva de gasto, las aprobaciones y la
-- bitácora son las de `core`. Aquí solo está lo que faltaba para encadenarlas.
--
-- Dos modos. El manual, que es el de partida, no llama a ninguna API: una
-- persona toma cada tarea, la hace donde quiera y entrega el resultado. El
-- autónomo es opcional y lo activa una persona.
--
-- Cinco reglas:
--   1. Nace detenido, en modo manual y con un tope de gasto de 0 USD.
--   2. Un evento se procesa una vez, y un paso se ejecuta una vez.
--   3. La reserva de gasto se hace antes de devolver la orden de ejecutar.
--   4. Cualquier duda detiene la cadena. No hay reintentos automáticos.
--   5. Las tablas orq_* no se escriben desde el cliente: solo por funciones.
--
-- Pruebas: npm run test:orquestador, contra un Postgres desechable.
-- ═══════════════════════════════════════════════════════════════════════════

create type core.estado_flujo as enum (
  'propuesto', 'activo', 'completado', 'en_revision',
  'bloqueado', 'fallido', 'cancelado');

-- Una fila por organización. Sin fila no se ejecuta nada.
create table core.orq_control (
  org_id        uuid primary key references core.organizaciones (id),
  modo          text not null default 'manual' check (modo in ('manual', 'autonomo')),
  despachador   uuid,                     -- el único que toma órdenes en autónomo
  limite_mes_usd numeric(10,2) not null default 0 check (limite_mes_usd >= 0),
  max_ejecuciones integer not null default 2 check (max_ejecuciones > 0),
  detenido      boolean not null default true,
  motivo        text,
  cambiado_por  uuid not null,
  cambiado      timestamptz not null default now(),
  foreign key (org_id, despachador) references core.miembros (org_id, usuario_id),
  check (modo = 'manual' or despachador is not null)
);

-- Qué acción puede ejecutar cada agente. Lo que no está aquí, está prohibido.
create table core.orq_permisos (
  org_id  uuid not null references core.organizaciones (id),
  agente  text not null,
  accion  text not null,
  primary key (org_id, agente, accion)
);

create table core.orq_flujos (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references core.organizaciones (id),
  clave           text not null,          -- idempotencia de quien lo propone
  huella          text not null,          -- de lo propuesto, para detectar una clave reusada
  nombre          text not null,
  estado          core.estado_flujo not null default 'propuesto',
  motivo          text,                   -- por qué se detuvo, si se detuvo
  max_ejecuciones integer not null check (max_ejecuciones > 0),
  presupuesto_usd numeric(10,4) not null check (presupuesto_usd > 0),
  ejecuciones     integer not null default 0,
  creado_por      uuid not null,
  autorizado_por  uuid,
  creado          timestamptz not null default clock_timestamp(),
  unique (org_id, id),
  unique (org_id, clave)
);

-- Lo que una tarea necesita para ejecutarse sola. El estado que manda es el de
-- aquí; el de core.tareas es su reflejo para la oficina.
create table core.orq_pasos (
  tarea_id      uuid primary key,
  org_id        uuid not null,
  flujo_id      uuid not null,
  orden         integer not null,
  agente        text not null,
  accion        text not null,
  modelo        text not null,
  entrada       jsonb not null,
  costo_max_usd numeric(10,4) not null check (costo_max_usd > 0),
  depende_de    uuid,
  requiere_aprobacion boolean not null default false,
  estado        core.estado_tarea not null default 'queued',
  aprobacion_id uuid references core.aprobaciones (id),
  ejecucion_id  uuid unique references core.ejecuciones (id),
  salida        jsonb,
  modo          text check (modo in ('manual', 'autonomo')),  -- cómo se hizo
  atendido_por  uuid,                     -- quién la tomó en modo manual
  por_conciliar boolean not null default false,  -- costo desconocido o excedido
  unique (org_id, tarea_id),
  unique (org_id, flujo_id, orden),
  unique (org_id, flujo_id, tarea_id),
  foreign key (org_id, tarea_id) references core.tareas (org_id, id),
  foreign key (org_id, flujo_id) references core.orq_flujos (org_id, id),
  foreign key (org_id, flujo_id, depende_de)
    references core.orq_pasos (org_id, flujo_id, tarea_id)
);

-- Bandeja de eventos. La clave primaria es la idempotencia.
create table core.orq_eventos (
  org_id    uuid not null,
  clave     text not null,
  tarea_id  uuid not null,
  numero    bigint generated always as identity,
  estado    text not null default 'pendiente'
    check (estado in ('pendiente', 'ejecutado', 'en_espera', 'rechazado')),
  motivo    text,
  creado    timestamptz not null default clock_timestamp(),
  resuelto  timestamptz,
  primary key (org_id, clave),
  foreign key (org_id, tarea_id) references core.orq_pasos (org_id, tarea_id)
);

create index orq_eventos_pendientes on core.orq_eventos (org_id, numero)
  where estado = 'pendiente';

-- La bitácora de 0001 dice quién hizo qué; el orquestador necesita además por
-- qué. Nadie más puede firmar con su origen.
alter table core.eventos add column detalle jsonb not null default '{}'::jsonb;
create policy "eventos: el origen orquestador no se suplanta" on core.eventos
  as restrictive for insert to authenticated with check (origen <> 'orquestador');

-- ── Piezas internas: nadie las llama desde fuera ───────────────────────────

create function core.orq_anotar(p_org uuid, p_entidad text, p_id uuid,
                                p_accion text, p_detalle jsonb) returns void
language sql set search_path = '' as $$
  insert into core.eventos (org_id, actor, entidad, entidad_id, accion, origen, cuando, detalle)
  values (p_org, coalesce(auth.uid()::text, 'sistema'), p_entidad, p_id, p_accion,
          'orquestador', clock_timestamp(), jsonb_strip_nulls(p_detalle));
$$;

create function core.orq_marcar(p_tarea uuid, p_estado core.estado_tarea) returns void
language sql set search_path = '' as $$
  update core.orq_pasos set estado = p_estado where tarea_id = p_tarea;
  update core.tareas set estado = p_estado where id = p_tarea;
$$;

create function core.orq_es_persona_aprobadora(p_usuario uuid, p_org uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from core.miembros m
    where m.usuario_id = p_usuario and m.org_id = p_org
      and m.rol = 'aprobacion' and not m.es_agente);
$$;

create function core.orq_exigir_persona() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if not core.orq_es_persona_aprobadora(auth.uid(), core.org_actual()) then
    raise exception 'Solo una persona con rol de aprobación puede hacer esto.';
  end if;
  return core.org_actual();
end $$;

create function core.orq_exigir_operacion() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if core.puede_operar() is not true then
    raise exception 'Hace falta rol de operación.';
  end if;
  return core.org_actual();
end $$;

create function core.orq_exigir_despachador() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if core.puede_operar() is not true or not exists (select 1 from core.orq_control c
      where c.org_id = core.org_actual() and c.despachador = auth.uid()) then
    raise exception 'Este usuario no es el despachador de la organización.';
  end if;
  return core.org_actual();
end $$;

create function core.orq_encolar(p_org uuid, p_clave text, p_tarea uuid) returns boolean
language plpgsql set search_path = '' as $$
declare v_nuevo boolean;
begin
  insert into core.orq_eventos (org_id, clave, tarea_id)
  values (p_org, p_clave, p_tarea) on conflict do nothing;
  v_nuevo := found;
  if not v_nuevo and not exists (select 1 from core.orq_eventos
      where org_id = p_org and clave = p_clave and tarea_id = p_tarea) then
    raise exception 'La clave % ya se usó para otra tarea.', p_clave;
  end if;
  if v_nuevo then
    perform core.orq_anotar(p_org, 'orq_evento', p_tarea, 'evento_recibido',
      jsonb_build_object('clave', p_clave));
  else
    perform core.orq_anotar(p_org, 'orq_evento', p_tarea, 'evento_duplicado',
      jsonb_build_object('clave', p_clave));
  end if;
  return v_nuevo;
end $$;

-- ── Lo que hace una persona ────────────────────────────────────────────────

create function core.orq_configurar(p_despachador uuid default null,
  p_max_ejecuciones integer default 2, p_limite_mes_usd numeric default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_persona();
begin
  -- El despachador es un agente que opera: no puede ser quien autoriza.
  if p_despachador is not null and not exists (select 1 from core.miembros m
      where m.usuario_id = p_despachador and m.org_id = v_org
        and m.es_agente and m.rol = 'operacion') then
    raise exception 'El despachador debe ser un agente de la organización con rol de operación.';
  end if;
  insert into core.orq_control
    (org_id, despachador, max_ejecuciones, limite_mes_usd, motivo, cambiado_por)
  values (v_org, p_despachador, p_max_ejecuciones, p_limite_mes_usd,
          'recién configurado', auth.uid())
  on conflict (org_id) do update set despachador = excluded.despachador,
    max_ejecuciones = excluded.max_ejecuciones, limite_mes_usd = excluded.limite_mes_usd,
    cambiado_por = excluded.cambiado_por, cambiado = clock_timestamp();
  perform core.orq_anotar(v_org, 'orq_control', v_org, 'configurar',
    jsonb_build_object('despachador', p_despachador, 'max_ejecuciones', p_max_ejecuciones,
      'limite_mes_usd', p_limite_mes_usd));
end $$;

create function core.orq_cambiar_modo(p_modo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_persona();
begin
  update core.orq_control set modo = p_modo,
    cambiado_por = auth.uid(), cambiado = clock_timestamp() where org_id = v_org;
  if not found then raise exception 'El orquestador no está configurado.'; end if;
  perform core.orq_anotar(v_org, 'orq_control', v_org, 'cambiar_modo',
    jsonb_build_object('modo', p_modo));
end $$;

create function core.orq_permitir(p_agente text, p_accion text, p_permitido boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_persona();
begin
  if p_permitido then
    insert into core.orq_permisos values (v_org, p_agente, p_accion) on conflict do nothing;
  else
    delete from core.orq_permisos
    where org_id = v_org and agente = p_agente and accion = p_accion;
  end if;
  perform core.orq_anotar(v_org, 'orq_permiso', null,
    case when p_permitido then 'permitir' else 'prohibir' end,
    jsonb_build_object('agente', p_agente, 'accion', p_accion));
end $$;

create function core.orq_reanudar() returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_persona();
begin
  update core.orq_control set detenido = false, motivo = null,
    cambiado_por = auth.uid(), cambiado = clock_timestamp() where org_id = v_org;
  if not found then raise exception 'El orquestador no está configurado.'; end if;
  if exists (select 1 from core.orq_pasos p join core.ejecuciones e on e.id = p.ejecucion_id
      where p.org_id = v_org and p.por_conciliar and e.costo_usd > p.costo_max_usd) then
    raise exception 'Hay ejecuciones que costaron más de lo reservado: concílialas antes.';
  end if;
  perform core.orq_anotar(v_org, 'orq_control', v_org, 'reanudar', '{}');
end $$;

-- 0001 no deja tocar una ejecución cerrada. Única excepción: el costo de la que
-- está por conciliar, para que los topes midan lo que cobró el proveedor.
create function core.orq_corrige_costo(p_antes core.ejecuciones, p_despues core.ejecuciones)
returns boolean language sql stable set search_path = '' as $$
  select p_antes.fin is not null
    and to_jsonb(p_antes) - 'costo_usd' = to_jsonb(p_despues) - 'costo_usd'
    and exists (select 1 from core.orq_pasos where ejecucion_id = p_antes.id and por_conciliar);
$$;
drop trigger ejecuciones_cerrar on core.ejecuciones;
create trigger ejecuciones_cerrar before update on core.ejecuciones
  for each row when (not core.orq_corrige_costo(old, new))
  execute function core.cerrar_ejecucion();

-- Una persona contrasta el cargo con la factura del proveedor, que pasa a ser
-- el gasto que cuenta.
create function core.orq_conciliar(p_ejecucion uuid, p_costo_proveedor numeric, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_persona();
  v_anterior numeric;
begin
  if p_costo_proveedor is null or p_costo_proveedor < 0 then
    raise exception 'Hace falta el costo que cobró el proveedor.';
  end if;
  -- Mismo bloqueo que orq_tomar: nadie reserva con el gasto a medio corregir.
  perform 1 from core.orq_control where org_id = v_org for update;
  select e.costo_usd into v_anterior
  from core.orq_pasos p join core.ejecuciones e on e.id = p.ejecucion_id
  where p.ejecucion_id = p_ejecucion and p.org_id = v_org and p.por_conciliar for update of p;
  if not found then raise exception 'Esa ejecución no está pendiente de conciliar.'; end if;
  update core.ejecuciones set costo_usd = p_costo_proveedor where id = p_ejecucion;
  update core.orq_pasos set por_conciliar = false where ejecucion_id = p_ejecucion;
  perform core.orq_anotar(v_org, 'orq_ejecucion', p_ejecucion, 'conciliar',
    jsonb_build_object('costo_anterior_usd', v_anterior,
      'costo_proveedor_usd', p_costo_proveedor, 'nota', p_nota));
end $$;

create function core.orq_autorizar(p_flujo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_persona();
begin
  update core.orq_flujos set estado = 'activo', autorizado_por = auth.uid()
  where id = p_flujo and org_id = v_org and estado = 'propuesto';
  if not found then raise exception 'El flujo no existe o ya no está propuesto.'; end if;
  perform core.orq_anotar(v_org, 'orq_flujo', p_flujo, 'autorizar', '{}');
  perform core.orq_encolar(v_org, 'inicio:' || p.tarea_id, p.tarea_id)
  from core.orq_pasos p where p.flujo_id = p_flujo and p.depende_de is null
  order by p.orden;
end $$;

-- ── Lo que hace quien opera, persona o agente ──────────────────────────────

-- Parar está al alcance de cualquiera que opere; reanudar, no.
create function core.orq_detener(p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_operacion();
begin
  update core.orq_control set detenido = true, motivo = p_motivo,
    cambiado_por = auth.uid(), cambiado = clock_timestamp() where org_id = v_org;
  perform core.orq_anotar(v_org, 'orq_control', v_org, 'detener',
    jsonb_build_object('motivo', p_motivo));
end $$;

-- Propone un flujo completo. Repetir la clave con lo mismo devuelve el que ya
-- existe; con otro contenido, falla.
-- Cada paso: {titulo, departamento, agente, accion, modelo, entrada,
--             costo_max_usd, depende_de?, requiere_aprobacion?}
-- `depende_de` es el orden (desde 1) de un paso anterior.
create function core.orq_proponer(p_clave text, p_nombre text, p_max_ejecuciones integer,
                                  p_presupuesto_usd numeric, p_pasos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_operacion();
  v_flujo uuid;
  v_paso jsonb;
  v_orden integer := 0;
  v_tarea uuid;
  v_previa uuid;
  v_huella text := md5(jsonb_build_array(p_nombre, p_max_ejecuciones, p_presupuesto_usd, p_pasos)::text);
begin
  insert into core.orq_flujos
    (org_id, clave, huella, nombre, max_ejecuciones, presupuesto_usd, creado_por)
  values (v_org, p_clave, v_huella, p_nombre, p_max_ejecuciones, p_presupuesto_usd, auth.uid())
  on conflict (org_id, clave) do nothing returning id into v_flujo;
  if v_flujo is null then
    select id into v_flujo from core.orq_flujos
    where org_id = v_org and clave = p_clave and huella = v_huella;
    if not found then
      raise exception 'La clave % ya se usó para un flujo con otro contenido.', p_clave;
    end if;
    return v_flujo;
  end if;

  for v_paso in select * from jsonb_array_elements(p_pasos) loop
    v_orden := v_orden + 1;
    v_previa := null;
    if v_paso ->> 'depende_de' is not null then
      select tarea_id into v_previa from core.orq_pasos
      where flujo_id = v_flujo and orden = (v_paso ->> 'depende_de')::integer;
      if not found then raise exception 'El paso % depende de uno que no es anterior.', v_orden; end if;
    end if;
    insert into core.tareas (org_id, titulo, departamento, responsable, idem_key)
    values (v_org, v_paso ->> 'titulo', v_paso ->> 'departamento', v_paso ->> 'agente',
            'orq:' || v_flujo || ':' || v_orden)
    returning id into v_tarea;
    insert into core.orq_pasos (tarea_id, org_id, flujo_id, orden, agente, accion, modelo,
                                entrada, costo_max_usd, depende_de, requiere_aprobacion)
    values (v_tarea, v_org, v_flujo, v_orden, v_paso ->> 'agente', v_paso ->> 'accion',
            v_paso ->> 'modelo', coalesce(v_paso -> 'entrada', '{}'),
            (v_paso ->> 'costo_max_usd')::numeric, v_previa,
            coalesce((v_paso ->> 'requiere_aprobacion')::boolean, false));
  end loop;
  if v_orden = 0 then raise exception 'Un flujo necesita al menos un paso.'; end if;
  perform core.orq_anotar(v_org, 'orq_flujo', v_flujo, 'proponer',
    jsonb_build_object('clave', p_clave, 'pasos', v_orden));
  return v_flujo;
end $$;

-- Recibe un evento externo. Devuelve falso si ya se conocía esa clave. Lleva
-- prefijo propio: si no, podría ocupar la clave con la que se encadenan las tareas.
create function core.orq_publicar(p_clave text, p_tarea uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  return core.orq_encolar(core.orq_exigir_operacion(), 'ext:' || p_clave, p_tarea);
end $$;

create function core.orq_cancelar(p_flujo uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := core.orq_exigir_operacion();
begin
  update core.orq_flujos set estado = 'cancelado', motivo = p_motivo
  where id = p_flujo and org_id = v_org and estado in ('propuesto', 'activo', 'bloqueado');
  if not found then raise exception 'El flujo no existe o ya terminó.'; end if;
  perform core.orq_marcar(tarea_id, 'cancelled') from core.orq_pasos
  where flujo_id = p_flujo and estado in ('queued', 'blocked');
  perform core.orq_anotar(v_org, 'orq_flujo', p_flujo, 'cancelar',
    jsonb_build_object('motivo', p_motivo));
end $$;

-- Decidir una aprobación despierta a la tarea que la esperaba.
create function core.orq_aprobacion_decidida() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform core.orq_encolar(new.org_id, 'aprobacion:' || new.id, p.tarea_id)
  from core.orq_pasos p where p.aprobacion_id = new.id;
  return null;
end $$;

create trigger aprobaciones_despiertan
  after update on core.aprobaciones for each row
  when (old.decision is null and new.decision is not null)
  execute function core.orq_aprobacion_decidida();

-- ── Decidir y avanzar: común a los dos modos ───────────────────────────────

-- ¿Puede hacerse ya esta tarea? Nulo si puede; si no, {motivo, estado}, donde
-- estado es 'rechazado', 'bloquea' (detiene el flujo) o 'en_espera'.
-- Quien llama ya tiene bloqueados el control y el flujo.
create function core.orq_evaluar(p_control core.orq_control, p_flujo core.orq_flujos,
                                 p_paso core.orq_pasos) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_previo core.orq_pasos;
  v_aprobacion core.aprobaciones;
  v_estado text := 'rechazado';
  v_motivo text;
begin
  select * into v_previo from core.orq_pasos where tarea_id = p_paso.depende_de;
  select * into v_aprobacion from core.aprobaciones where id = p_paso.aprobacion_id;

  if p_flujo.estado <> 'activo' then
    v_motivo := 'El flujo está ' || p_flujo.estado || '.';
  elsif p_paso.estado not in ('queued', 'blocked') then
    v_motivo := 'La tarea ya se ejecutó.';
  elsif p_paso.depende_de is not null and v_previo.estado <> 'completed' then
    v_motivo := 'La tarea de la que depende no está completada.';
  elsif not exists (select 1 from core.orq_permisos where org_id = p_paso.org_id
      and agente = p_paso.agente and accion = p_paso.accion) then
    v_motivo := 'El agente no tiene permiso para esta acción.'; v_estado := 'bloquea';
  elsif p_paso.accion = 'revisar' and v_previo.agente is not distinct from p_paso.agente then
    v_motivo := 'Nadie revisa su propio trabajo.'; v_estado := 'bloquea';
  elsif p_paso.requiere_aprobacion and p_paso.aprobacion_id is null then
    insert into core.aprobaciones (org_id, tarea_id, asunto, detalle, borrador)
    select p_paso.org_id, t.id, t.titulo,
           'Agente ' || p_paso.agente || ' · acción ' || p_paso.accion
             || ' · hasta ' || p_paso.costo_max_usd || ' USD',
           p_paso.entrada::text
    from core.tareas t where t.id = p_paso.tarea_id
    returning * into v_aprobacion;
    update core.orq_pasos set aprobacion_id = v_aprobacion.id where tarea_id = p_paso.tarea_id;
    v_motivo := 'Espera aprobación humana.'; v_estado := 'en_espera';
  elsif p_paso.requiere_aprobacion and v_aprobacion.decision is null then
    v_motivo := 'La aprobación sigue pendiente.';
  elsif p_paso.requiere_aprobacion and v_aprobacion.decision = 'rechazada' then
    v_motivo := 'La aprobación fue rechazada.'; v_estado := 'bloquea';
  elsif p_paso.requiere_aprobacion
      and not core.orq_es_persona_aprobadora(v_aprobacion.decidida_por, p_paso.org_id) then
    v_motivo := 'La aprobación no la dio una persona autorizada.'; v_estado := 'bloquea';
  elsif p_flujo.ejecuciones >= least(p_flujo.max_ejecuciones, p_control.max_ejecuciones) then
    v_motivo := 'El flujo agotó su máximo de ejecuciones.'; v_estado := 'bloquea';
  end if;
  if v_motivo is null then return null; end if;
  return jsonb_build_object('motivo', v_motivo, 'estado', v_estado);
end $$;

-- Anota que la tarea no se hace, y detiene el flujo si toca.
create function core.orq_omitir(p_paso core.orq_pasos, p_veredicto jsonb, p_clave text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if p_veredicto ->> 'estado' <> 'rechazado' then
    perform core.orq_marcar(p_paso.tarea_id, 'blocked');
  end if;
  if p_veredicto ->> 'estado' = 'bloquea' then
    update core.orq_flujos set estado = 'bloqueado', motivo = p_veredicto ->> 'motivo'
    where id = p_paso.flujo_id;
  end if;
  perform core.orq_anotar(p_paso.org_id, 'orq_evento', p_paso.tarea_id,
    case p_veredicto ->> 'estado' when 'bloquea' then 'bloquear'
      when 'en_espera' then 'espera_aprobacion' else 'omitir' end,
    jsonb_build_object('clave', p_clave, 'motivo', p_veredicto ->> 'motivo'));
  return jsonb_build_object('tipo', 'omitido', 'clave', p_clave,
    'motivo', p_veredicto ->> 'motivo');
end $$;

-- Pone la tarea en marcha y devuelve la orden.
create function core.orq_iniciar(p_paso core.orq_pasos, p_modo text, p_ejecucion uuid,
                                 p_clave text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  update core.orq_pasos set modo = p_modo, ejecucion_id = p_ejecucion,
    atendido_por = case when p_modo = 'manual' then auth.uid() end
  where tarea_id = p_paso.tarea_id;
  update core.orq_flujos set ejecuciones = ejecuciones + 1 where id = p_paso.flujo_id;
  perform core.orq_marcar(p_paso.tarea_id, 'running');
  perform core.orq_anotar(p_paso.org_id, 'orq_paso', p_paso.tarea_id, 'iniciar',
    jsonb_build_object('modo', p_modo, 'clave', p_clave, 'ejecucion_id', p_ejecucion,
      'flujo_id', p_paso.flujo_id, 'agente', p_paso.agente, 'accion', p_paso.accion,
      'reserva_usd', case when p_modo = 'manual' then 0 else p_paso.costo_max_usd end));
  return jsonb_build_object('tipo', 'ejecutar', 'ejecucion_id', p_ejecucion,
    'flujo_id', p_paso.flujo_id, 'tarea_id', p_paso.tarea_id, 'agente', p_paso.agente,
    'accion', p_paso.accion, 'modelo', p_paso.modelo, 'entrada', p_paso.entrada,
    'previa', (select salida from core.orq_pasos where tarea_id = p_paso.depende_de),
    'costo_max_usd', p_paso.costo_max_usd);
end $$;

-- Cierra una tarea en marcha y, solo si todo fue bien, despierta a las sucesoras.
-- p_estado: 'completada', 'revision' (pide una persona) o 'fallida'.
create function core.orq_avanzar(p_flujo core.orq_flujos, p_paso core.orq_pasos,
  p_estado text, p_salida jsonb, p_motivo text, p_costo numeric) returns void
language plpgsql set search_path = '' as $$
declare v_nuevo core.estado_flujo;
begin
  update core.orq_pasos set salida = p_salida where tarea_id = p_paso.tarea_id;
  perform core.orq_anotar(p_paso.org_id, 'orq_paso', p_paso.tarea_id, 'cerrar',
    jsonb_build_object('modo', p_paso.modo, 'ejecucion_id', p_paso.ejecucion_id,
      'flujo_id', p_flujo.id, 'estado', p_estado, 'costo_usd', p_costo, 'motivo', p_motivo));

  if p_estado = 'fallida' then
    perform core.orq_marcar(p_paso.tarea_id, 'failed');
    v_nuevo := 'fallido';
  elsif p_estado = 'revision' then
    -- Si quien pide revisión es el revisor, lo que queda en revisión es el
    -- trabajo revisado; su propia tarea está hecha.
    if p_paso.accion = 'revisar' and p_paso.depende_de is not null then
      perform core.orq_marcar(p_paso.tarea_id, 'completed');
      perform core.orq_marcar(p_paso.depende_de, 'review');
    else
      perform core.orq_marcar(p_paso.tarea_id, 'review');
    end if;
    v_nuevo := 'en_revision';
  else
    perform core.orq_marcar(p_paso.tarea_id, 'completed');
    if not exists (select 1 from core.orq_pasos
        where flujo_id = p_flujo.id and estado <> 'completed') then
      v_nuevo := 'completado';
    end if;
  end if;

  -- Un flujo cancelado mientras se ejecutaba sigue cancelado: se anota el
  -- gasto y no se activa a nadie.
  if p_flujo.estado <> 'activo' then return; end if;
  if v_nuevo is not null then
    update core.orq_flujos set estado = v_nuevo, motivo = p_motivo where id = p_flujo.id;
    perform core.orq_anotar(p_paso.org_id, 'orq_flujo', p_flujo.id, v_nuevo::text,
      jsonb_build_object('motivo', p_motivo));
  end if;
  if p_estado = 'completada' then
    perform core.orq_encolar(p_paso.org_id, 'sucesor:' || p_paso.tarea_id || ':' || s.tarea_id, s.tarea_id)
    from core.orq_pasos s where s.depende_de = p_paso.tarea_id order by s.orden;
  end if;
end $$;

-- ── Modo manual: sin API y sin costo ───────────────────────────────────────

-- Quien opera toma una tarea y recibe la misma orden que recibiría un ejecutor.
-- Se aplican las mismas reglas; no hay reserva porque no hay gasto.
create function core.orq_tomar_manual(p_tarea uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_operacion();
  v_control core.orq_control;
  v_flujo core.orq_flujos;
  v_paso core.orq_pasos;
  v_veredicto jsonb;
begin
  select * into v_control from core.orq_control where org_id = v_org for update;
  if not found or v_control.detenido then
    return jsonb_build_object('tipo', 'detenido', 'motivo', v_control.motivo);
  end if;
  select f.* into v_flujo from core.orq_flujos f join core.orq_pasos p on p.flujo_id = f.id
  where p.tarea_id = p_tarea and p.org_id = v_org for update of f;
  select * into v_paso from core.orq_pasos where tarea_id = p_tarea and org_id = v_org;
  if not found then raise exception 'Esa tarea no es del orquestador.'; end if;

  v_veredicto := core.orq_evaluar(v_control, v_flujo, v_paso);
  if v_veredicto is not null then return core.orq_omitir(v_paso, v_veredicto, 'manual'); end if;
  return core.orq_iniciar(v_paso, 'manual', null, 'manual');
end $$;

create function core.orq_entregar(p_tarea uuid, p_estado text, p_salida jsonb, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_operacion();
  v_flujo core.orq_flujos;
  v_paso core.orq_pasos;
begin
  if p_estado is null or p_estado not in ('completada', 'revision', 'fallida') then
    raise exception 'Estado de cierre desconocido: %', p_estado;
  end if;
  select f.* into v_flujo from core.orq_flujos f join core.orq_pasos p on p.flujo_id = f.id
  where p.tarea_id = p_tarea and p.org_id = v_org for update of f;
  select * into v_paso from core.orq_pasos where tarea_id = p_tarea and org_id = v_org
    and estado = 'running' and modo = 'manual' and atendido_por = auth.uid();
  if not found then raise exception 'No tienes esa tarea tomada.'; end if;
  perform core.orq_avanzar(v_flujo, v_paso, p_estado, p_salida, p_motivo, 0);
end $$;

-- ── Modo autónomo: lo que hace el despachador ──────────────────────────────

-- Toma un evento y decide, en una sola transacción, si se ejecuta. Devuelve:
--   {tipo: 'vacio'} · {tipo: 'detenido', motivo}
--   {tipo: 'omitido', clave, motivo}        el evento se consumió sin ejecutar
--   {tipo: 'ejecutar', ejecucion_id, …}     con el gasto ya reservado
create function core.orq_tomar() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_despachador();
  v_control core.orq_control;
  v_evento core.orq_eventos;
  v_flujo core.orq_flujos;
  v_paso core.orq_pasos;
  v_ejecucion uuid;
  v_gastado numeric;
  v_veredicto jsonb;
begin
  -- Todos bloquean en el mismo orden: control, flujo, paso. Así las reservas
  -- de una organización van de una en una y una parada se ve en la siguiente.
  select * into v_control from core.orq_control where org_id = v_org for update;
  if v_control.detenido then
    return jsonb_build_object('tipo', 'detenido', 'motivo', v_control.motivo);
  elsif v_control.modo <> 'autonomo' then
    return jsonb_build_object('tipo', 'detenido', 'motivo', 'El modo autónomo está desactivado.');
  end if;

  select * into v_evento from core.orq_eventos
  where org_id = v_org and estado = 'pendiente' order by numero limit 1 for update;
  if not found then return jsonb_build_object('tipo', 'vacio'); end if;

  select f.* into v_flujo from core.orq_flujos f
  join core.orq_pasos p on p.flujo_id = f.id
  where p.tarea_id = v_evento.tarea_id for update of f;
  select * into v_paso from core.orq_pasos where tarea_id = v_evento.tarea_id;

  v_veredicto := core.orq_evaluar(v_control, v_flujo, v_paso);
  if v_veredicto is null then
    select coalesce(sum(e.costo_usd), 0) into v_gastado
    from core.orq_pasos p join core.ejecuciones e on e.id = p.ejecucion_id
    where p.flujo_id = v_flujo.id;
    if v_gastado + v_paso.costo_max_usd > v_flujo.presupuesto_usd then
      v_veredicto := jsonb_build_object('estado', 'bloquea',
        'motivo', 'La ejecución no cabe en el presupuesto del flujo.');
    else
      begin
        insert into core.ejecuciones (org_id, agente, tarea_id, modelo, costo_usd)
        values (v_org, v_paso.agente, v_paso.tarea_id, v_paso.modelo, v_paso.costo_max_usd)
        returning id into v_ejecucion;
      exception when raise_exception then   -- los topes de organización y agente
        v_veredicto := jsonb_build_object('estado', 'bloquea', 'motivo', sqlerrm);
      end;
    end if;
  end if;

  update core.orq_eventos set resuelto = clock_timestamp(), motivo = v_veredicto ->> 'motivo',
    estado = case when v_veredicto is null then 'ejecutado'
      when v_veredicto ->> 'estado' = 'en_espera' then 'en_espera' else 'rechazado' end
  where org_id = v_org and clave = v_evento.clave;
  if v_veredicto is not null then
    return core.orq_omitir(v_paso, v_veredicto, v_evento.clave);
  end if;
  return core.orq_iniciar(v_paso, 'autonomo', v_ejecucion, v_evento.clave);
end $$;

-- ¿Hay que abortar lo que está en curso?
create function core.orq_debe_parar(p_ejecucion uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.detenido or c.modo <> 'autonomo' or f.estado <> 'activo'
    from core.orq_pasos p
    join core.orq_flujos f on f.id = p.flujo_id
    join core.orq_control c on c.org_id = p.org_id
    where p.ejecucion_id = p_ejecucion and p.org_id = core.org_actual()), true);
$$;

-- Cierra una ejecución con su costo.
--   Costo nulo: no se sabe. Se carga la reserva y queda por conciliar.
--   Costo superior a la reserva: el cálculo previo falló, así que ningún tope
--   es fiable. Se anota, no se avanza y se detiene toda la organización.
create function core.orq_cerrar(p_ejecucion uuid, p_estado text, p_costo numeric,
                                p_uso jsonb, p_salida jsonb, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_despachador();
  v_flujo core.orq_flujos;
  v_paso core.orq_pasos;
  v_excedido boolean;
  v_costo numeric;
begin
  if p_estado is null or p_estado not in ('completada', 'revision', 'fallida') then
    raise exception 'Estado de cierre desconocido: %', p_estado;
  end if;
  perform 1 from core.orq_control where org_id = v_org for update;
  select f.* into v_flujo from core.orq_flujos f join core.orq_pasos p on p.flujo_id = f.id
  where p.ejecucion_id = p_ejecucion and p.org_id = v_org for update of f;
  select * into v_paso from core.orq_pasos where ejecucion_id = p_ejecucion and org_id = v_org;
  if not found then raise exception 'Esa ejecución no es del orquestador.'; end if;
  if v_paso.estado <> 'running' then
    raise exception 'La ejecución ya está cerrada: el resultado tardío se descarta.';
  end if;
  v_excedido := coalesce(p_costo > v_paso.costo_max_usd, false);

  update core.ejecuciones set fin = clock_timestamp(),
    resultado = case when v_excedido then 'excedida' else p_estado end,
    costo_usd = coalesce(p_costo, costo_usd),
    tokens_entrada = coalesce((p_uso ->> 'tokens_entrada')::integer, 0),
    tokens_salida  = coalesce((p_uso ->> 'tokens_salida')::integer, 0),
    tokens_cache   = coalesce((p_uso ->> 'tokens_cache')::integer, 0)
  where id = p_ejecucion returning costo_usd into v_costo;
  update core.orq_pasos set por_conciliar = v_excedido or p_costo is null
  where tarea_id = v_paso.tarea_id;

  if not v_excedido then
    perform core.orq_avanzar(v_flujo, v_paso, p_estado, p_salida, p_error, v_costo);
    return;
  end if;
  perform core.orq_avanzar(v_flujo, v_paso, 'revision', p_salida,
    'Costó más de lo reservado: hay que conciliarlo.', v_costo);
  update core.orq_control set detenido = true, cambiado_por = auth.uid(),
    cambiado = clock_timestamp(), motivo = 'Una ejecución costó más de lo reservado.'
  where org_id = v_org;
  perform core.orq_anotar(v_org, 'orq_control', v_org, 'detener', jsonb_build_object(
    'motivo', 'Una ejecución costó más de lo reservado.', 'ejecucion_id', p_ejecucion,
    'reserva_usd', v_paso.costo_max_usd, 'costo_usd', v_costo));
end $$;

-- Si el despachador muere a mitad, la tarea no queda en marcha para siempre.
-- No se reintenta: no se sabe si el modelo llegó a responder.
create function core.orq_vencer(p_plazo interval) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := core.orq_exigir_despachador();
  v_id uuid;
  v_total integer := 0;
begin
  for v_id in select e.id from core.orq_pasos p join core.ejecuciones e on e.id = p.ejecucion_id
    where p.org_id = v_org and p.estado = 'running' and e.inicio < clock_timestamp() - p_plazo
  loop
    begin
      perform core.orq_cerrar(v_id, 'fallida', null, null, null,
        'Venció sin respuesta del despachador.');
      v_total := v_total + 1;
    exception when raise_exception then
      null;   -- se cerró entre la consulta y ahora: no hay nada que vencer
    end;
  end loop;
  return v_total;
end $$;

-- ── Acceso ─────────────────────────────────────────────────────────────────

-- Tope de la organización. Vale para cualquier ejecución, venga o no del
-- orquestador. Su nombre la hace saltar antes que `ejecuciones_reservar`, para
-- bloquear siempre en el mismo orden: organización y después agente.
create function core.orq_tope_organizacion() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limite numeric;
  v_gastado numeric;
begin
  select limite_mes_usd into v_limite from core.orq_control
  where org_id = new.org_id for update;
  select coalesce(sum(costo_usd), 0) into v_gastado from core.ejecuciones
  where org_id = new.org_id and inicio >= date_trunc('month', clock_timestamp());
  if v_gastado + new.costo_usd > coalesce(v_limite, 0) then
    raise exception 'La ejecución no cabe en el tope mensual de la organización.';
  end if;
  return new;
end $$;

create trigger ejecuciones_organizacion before insert on core.ejecuciones
  for each row execute function core.orq_tope_organizacion();

-- Qué costó cada tarea, y qué queda por contrastar con el proveedor.
create view core.orq_consumo with (security_invoker = true) as
  select p.org_id, p.flujo_id, p.tarea_id, p.orden, p.agente, p.modelo, p.modo,
         case p.modo when 'manual' then 0 else p.costo_max_usd end as reserva_usd, coalesce(e.costo_usd, 0) as costo_usd,
         p.por_conciliar, e.tokens_entrada, e.tokens_salida, e.inicio, e.fin
  from core.orq_pasos p left join core.ejecuciones e on e.id = p.ejecucion_id
  where p.modo is not null;
revoke all on core.orq_consumo from public, anon, authenticated;
grant select on core.orq_consumo to authenticated, service_role;

alter table core.orq_control  enable row level security;
alter table core.orq_permisos enable row level security;
alter table core.orq_flujos   enable row level security;
alter table core.orq_pasos    enable row level security;
alter table core.orq_eventos  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['orq_control','orq_permisos','orq_flujos','orq_pasos','orq_eventos']
  loop
    execute format('create policy "%1$s: lee quien es miembro" on core.%1$s
      for select to authenticated using (org_id = core.org_actual());', t);
    execute format('revoke all on core.%s from public, anon, authenticated;', t);
    execute format('grant select on core.%s to authenticated;', t);
    execute format('grant all on core.%s to service_role;', t);
  end loop;
end $$;

-- 0001 deja que quien opera mueva tareas. Las del orquestador, no: su estado
-- es el reflejo de orq_pasos.
create policy "tareas: las del orquestador las mueve él" on core.tareas
  as restrictive for update to authenticated using (not exists (
    select 1 from core.orq_pasos p where p.tarea_id = tareas.id));

-- En Postgres toda función nueva es ejecutable por cualquiera: se cierra todo
-- y se abre solo la interfaz.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'core'::regnamespace and p.proname like 'orq\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated;', f);
  end loop;
end $$;

-- La evalúa el trigger con los permisos de quien actualiza.
grant execute on function core.orq_corrige_costo(core.ejecuciones, core.ejecuciones) to service_role;
grant execute on function
  core.orq_configurar(uuid, integer, numeric), core.orq_cambiar_modo(text),
  core.orq_reanudar(), core.orq_conciliar(uuid, numeric, text), core.orq_autorizar(uuid),
  core.orq_permitir(text, text, boolean), core.orq_detener(text),
  core.orq_proponer(text, text, integer, numeric, jsonb),
  core.orq_publicar(text, uuid), core.orq_cancelar(uuid, text),
  core.orq_tomar_manual(uuid), core.orq_entregar(uuid, text, jsonb, text),
  core.orq_tomar(), core.orq_debe_parar(uuid),
  core.orq_cerrar(uuid, text, numeric, jsonb, jsonb, text), core.orq_vencer(interval)
  to authenticated;
