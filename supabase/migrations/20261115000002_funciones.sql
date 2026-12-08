-- Funciones del servidor. Las acciones clínicas pasan por aquí para que el rol y la firma (PIN)
-- se verifiquen en la base de datos y no en la app.
--
-- Todas devuelven jsonb {ok, error?, id?} en lugar de lanzar excepción: un PIN incorrecto debe
-- dejar registrado el intento fallido, y una excepción revertiría ese registro.

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── Sesión ─────────────────────────
create or replace function public.session_staff_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.staff where user_id = (select auth.uid()) and active limit 1
$$;

create or replace function public.session_role() returns public.staff_role
language sql stable security definer set search_path = '' as $$
  select role from public.staff where user_id = (select auth.uid()) and active limit 1
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and active)
$$;

create or replace function public.fail(p_error text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ok', false, 'error', p_error)
$$;

-- ───────────────────────── Firma ─────────────────────────
-- Determina quién realiza la acción:
--  · cuenta personal sin p_staff → la propia persona, sin PIN.
--  · cuenta de dispositivo, o actuar a nombre de otra persona → p_staff + PIN.
-- Cinco PIN incorrectos bloquean a esa persona 5 minutos.
create or replace function public.resolve_actor(
  p_staff uuid, p_pin text, p_roles public.staff_role[],
  out actor uuid, out error text
) language plpgsql security definer set search_path = '' as $$
declare
  v_sess public.staff;
  v_target public.staff;
  v_pin public.staff_pins;
begin
  select * into v_sess from public.staff where user_id = (select auth.uid()) and active;
  if not found then error := 'no_autorizado'; return; end if;

  if p_staff is null or (p_staff = v_sess.id and v_sess.role <> 'dispositivo') then
    if v_sess.role = 'dispositivo' then error := 'pin_requerido'; return; end if;
    v_target := v_sess;
  else
    select * into v_target from public.staff where id = p_staff and active;
    if not found or v_target.role = 'dispositivo' then error := 'personal_no_encontrado'; return; end if;

    select * into v_pin from public.staff_pins where staff_id = p_staff for update;
    if not found then error := 'sin_pin'; return; end if;
    if v_pin.locked_until is not null and v_pin.locked_until > now() then
      error := 'pin_bloqueado'; return;
    end if;
    if p_pin is null or v_pin.pin_hash <> extensions.crypt(p_pin, v_pin.pin_hash) then
      update public.staff_pins
         set failed = case when failed + 1 >= 5 then 0 else failed + 1 end,
             locked_until = case when failed + 1 >= 5 then now() + interval '5 minutes' else null end
       where staff_id = p_staff;
      error := 'pin_invalido'; return;
    end if;
    if v_pin.failed <> 0 or v_pin.locked_until is not null then
      update public.staff_pins set failed = 0, locked_until = null where staff_id = p_staff;
    end if;
  end if;

  if not (v_target.role = any (p_roles)) then error := 'rol_no_permitido'; return; end if;
  actor := v_target.id;
  perform set_config('app.actor', actor::text, true);
end $$;

-- Identifica a la persona en la tablet (para acciones que no requieren rol específico).
create or replace function public.verify_pin(p_staff uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, enum_range(null::public.staff_role));
  if r.error is not null then return public.fail(r.error); end if;
  return jsonb_build_object('ok', true, 'id', r.actor);
end $$;

-- Asigna PIN: administración a cualquiera, o cada quien el suyo desde su cuenta personal.
create or replace function public.set_pin(p_staff uuid, p_new_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_role public.staff_role := public.session_role(); v_me uuid := public.session_staff_id();
begin
  if v_role is null or v_role = 'dispositivo' then return public.fail('no_autorizado'); end if;
  if v_role <> 'admin' and p_staff <> v_me then return public.fail('rol_no_permitido'); end if;
  if p_new_pin !~ '^\d{4}$' then return public.fail('pin_formato'); end if;
  if not exists (select 1 from public.staff where id = p_staff) then return public.fail('personal_no_encontrado'); end if;
  insert into public.staff_pins (staff_id, pin_hash)
  values (p_staff, extensions.crypt(p_new_pin, extensions.gen_salt('bf', 8)))
  on conflict (staff_id) do update
    set pin_hash = excluded.pin_hash, failed = 0, locked_until = null, updated_at = now();
  update public.staff set has_pin = true where id = p_staff;
  return jsonb_build_object('ok', true, 'id', p_staff);
end $$;

-- ───────────────────────── Horarios ─────────────────────────
create or replace function public.frequency_interval(p_frequency text) returns interval
language sql immutable set search_path = '' as $$
  select case p_frequency
    when 'SID' then interval '24 hours' when 'c/24h' then interval '24 hours'
    when 'BID' then interval '12 hours' when 'c/12h' then interval '12 hours'
    when 'TID' then interval '8 hours'  when 'c/8h' then interval '8 hours'
    when 'QID' then interval '6 hours'  when 'c/6h' then interval '6 hours'
    when 'c/4h' then interval '4 hours'
    when 'c/2h' then interval '2 hours'
    when 'continua' then interval '2 hours'
  end
$$;

-- Crea las aplicaciones pendientes de una indicación en [p_from, p_to). Misma regla que
-- generateSchedule en packages/core: la serie queda anclada a first_at. Es idempotente.
create or replace function public.generate_administrations(p_order uuid, p_from timestamptz, p_to timestamptz)
returns int language plpgsql security definer set search_path = '' as $$
declare
  o public.treatment_orders;
  v_step interval;
  v_limit timestamptz;
  v_k bigint;
  n int := 0;
begin
  select * into o from public.treatment_orders where id = p_order;
  if not found or o.status <> 'activa' or o.frequency = 'PRN' then return 0; end if;
  v_limit := least(p_to, coalesce(o.end_at, p_to));

  if o.frequency = 'dosis_unica' then
    if o.first_at >= p_from and o.first_at < v_limit then
      insert into public.administrations (order_id, hospitalization_id, scheduled_at)
      values (o.id, o.hospitalization_id, o.first_at)
      on conflict (order_id, scheduled_at) do nothing;
      get diagnostics n = row_count;
    end if;
    return n;
  end if;

  v_step := public.frequency_interval(o.frequency);
  if v_step is null then return 0; end if;
  v_k := greatest(0, ceil(extract(epoch from (p_from - o.first_at)) / extract(epoch from v_step)))::bigint;

  insert into public.administrations (order_id, hospitalization_id, scheduled_at)
  select o.id, o.hospitalization_id, t
    from generate_series(o.first_at + v_k * v_step, v_limit - interval '1 microsecond', v_step) as t
  on conflict (order_id, scheduled_at) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- La app llama esto al abrir una hoja o el pizarrón para asegurar que existan las celdas del rango.
create or replace function public.ensure_administrations(p_hospitalization uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order uuid; n int := 0;
begin
  if not public.is_staff() then return public.fail('no_autorizado'); end if;
  if p_to - p_from > interval '8 days' then return public.fail('rango_demasiado_grande'); end if;
  for v_order in
    select o.id from public.treatment_orders o
      join public.hospitalizations h on h.id = o.hospitalization_id
     where o.status = 'activa' and h.ended_at is null
       and (p_hospitalization is null or h.id = p_hospitalization)
  loop
    n := n + public.generate_administrations(v_order, p_from, p_to);
  end loop;
  return jsonb_build_object('ok', true, 'created', n);
end $$;

-- ───────────────────────── Consulta ─────────────────────────
create or replace function public.save_soap(p_visit uuid, p_data jsonb, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_id uuid; v_status public.visit_status;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  select status into v_status from public.visits where id = p_visit;
  if not found then return public.fail('visita_no_encontrada'); end if;
  if v_status in ('alta', 'cancelada') then return public.fail('visita_cerrada'); end if;

  insert into public.soap_notes (visit_id, subjective, objective, assessment, plan, dx_presuntivo, dx_definitivo, author_id)
  values (p_visit, p_data ->> 'subjective', p_data ->> 'objective', p_data ->> 'assessment', p_data ->> 'plan',
          p_data ->> 'dx_presuntivo', p_data ->> 'dx_definitivo', r.actor)
  returning id into v_id;

  update public.visits
     set status = case when status in ('recepcion', 'triage') then 'consulta' else status end,
         consult_at = coalesce(consult_at, now()),
         attending_mvz = coalesce(attending_mvz, r.actor)
   where id = p_visit;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────────────────────── Hospitalización ─────────────────────────
create or replace function public.admit_patient(p_visit uuid, p_data jsonb, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v public.visits; v_id uuid; v_cage uuid := nullif(p_data ->> 'cage_id', '')::uuid;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  select * into v from public.visits where id = p_visit for update;
  if not found then return public.fail('visita_no_encontrada'); end if;
  if v.status in ('alta', 'cancelada') then return public.fail('visita_cerrada'); end if;
  if v.status = 'hospitalizado' then return public.fail('ya_hospitalizado'); end if;
  if v_cage is not null and exists (
    select 1 from public.hospitalizations where cage_id = v_cage and ended_at is null
  ) then return public.fail('jaula_ocupada'); end if;

  insert into public.hospitalizations (visit_id, patient_id, cage_id, mvz_id, dx_presuntivo, observations, weight_kg)
  values (p_visit, v.patient_id, v_cage, r.actor, p_data ->> 'dx_presuntivo', p_data ->> 'observations',
          nullif(p_data ->> 'weight_kg', '')::numeric)
  returning id into v_id;

  update public.visits
     set status = 'hospitalizado', admitted_at = now(),
         consult_at = coalesce(consult_at, now()), attending_mvz = coalesce(attending_mvz, r.actor)
   where id = p_visit;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Peso, jaula y observaciones cambian durante la estancia; lo puede actualizar MVZ o técnico.
create or replace function public.update_hospitalization(p_hospitalization uuid, p_data jsonb, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_cage uuid;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz', 'tecnico', 'admin']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  if not exists (select 1 from public.hospitalizations where id = p_hospitalization and ended_at is null) then
    return public.fail('hospitalizacion_no_activa');
  end if;
  if p_data ? 'cage_id' then
    v_cage := nullif(p_data ->> 'cage_id', '')::uuid;
    if v_cage is not null and exists (
      select 1 from public.hospitalizations where cage_id = v_cage and ended_at is null and id <> p_hospitalization
    ) then return public.fail('jaula_ocupada'); end if;
  end if;
  update public.hospitalizations set
    weight_kg = case when p_data ? 'weight_kg' then nullif(p_data ->> 'weight_kg', '')::numeric else weight_kg end,
    observations = case when p_data ? 'observations' then p_data ->> 'observations' else observations end,
    dx_presuntivo = case when p_data ? 'dx_presuntivo' then p_data ->> 'dx_presuntivo' else dx_presuntivo end,
    cage_id = case when p_data ? 'cage_id' then v_cage else cage_id end
  where id = p_hospitalization;
  return jsonb_build_object('ok', true, 'id', p_hospitalization);
end $$;

create or replace function public.create_order(p_hospitalization uuid, p_data jsonb, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r record; v_id uuid;
  v_kind public.order_kind := (p_data ->> 'kind')::public.order_kind;
  v_freq text := p_data ->> 'frequency';
  v_first timestamptz := (p_data ->> 'first_at')::timestamptz;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  if not exists (select 1 from public.hospitalizations where id = p_hospitalization and ended_at is null) then
    return public.fail('hospitalizacion_no_activa');
  end if;
  if v_freq not in ('PRN', 'dosis_unica') and public.frequency_interval(v_freq) is null then
    return public.fail('frecuencia_invalida');
  end if;
  if v_first is null or coalesce(trim(p_data ->> 'name'), '') = '' then return public.fail('datos_incompletos'); end if;
  if v_kind = 'monitoreo' and coalesce(p_data ->> 'param', '') = '' then return public.fail('datos_incompletos'); end if;

  insert into public.treatment_orders
    (hospitalization_id, kind, name, medication_id, dose, unit, concentration_mg_ml, route, frequency, param,
     first_at, end_at, notes, created_by)
  values
    (p_hospitalization, v_kind, trim(p_data ->> 'name'), nullif(p_data ->> 'medication_id', '')::uuid,
     nullif(p_data ->> 'dose', '')::numeric, nullif(p_data ->> 'unit', ''),
     nullif(p_data ->> 'concentration_mg_ml', '')::numeric, nullif(p_data ->> 'route', ''), v_freq,
     nullif(p_data ->> 'param', ''), v_first, nullif(p_data ->> 'end_at', '')::timestamptz,
     nullif(p_data ->> 'notes', ''), r.actor)
  returning id into v_id;

  perform public.generate_administrations(v_id, v_first, greatest(v_first, now()) + interval '48 hours');
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Suspender conserva lo ya aplicado y elimina solo las celdas futuras pendientes.
create or replace function public.stop_order(p_order uuid, p_reason text, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  update public.treatment_orders
     set status = 'suspendida', end_at = now(), stopped_by = r.actor, stopped_at = now(), stop_reason = nullif(trim(p_reason), '')
   where id = p_order and status = 'activa';
  if not found then return public.fail('indicacion_no_activa'); end if;
  delete from public.administrations where order_id = p_order and status = 'pendiente' and scheduled_at > now();
  return jsonb_build_object('ok', true, 'id', p_order);
end $$;

-- Palomear una celda. `omitida` exige motivo; el monitoreo exige valor.
create or replace function public.record_administration(
  p_administration uuid, p_status public.admin_status, p_value numeric default null, p_note text default null,
  p_staff uuid default null, p_pin text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; a public.administrations; o public.treatment_orders;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz', 'tecnico']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  select * into a from public.administrations where id = p_administration for update;
  if not found then return public.fail('aplicacion_no_encontrada'); end if;
  if a.status <> 'pendiente' then return public.fail('ya_registrada'); end if;
  if p_status = 'pendiente' then return public.fail('estado_invalido'); end if;
  -- Evita palomear por error una dosis futura; lo adelantado se registra como aplicación extra.
  if p_status = 'aplicada' and a.scheduled_at > now() + interval '60 minutes' then return public.fail('aun_no_toca'); end if;
  select * into o from public.treatment_orders where id = a.order_id;
  if exists (select 1 from public.hospitalizations where id = a.hospitalization_id and ended_at is not null) then
    return public.fail('hospitalizacion_no_activa');
  end if;
  if p_status in ('omitida', 'no_aplica') and coalesce(trim(p_note), '') = '' then return public.fail('motivo_requerido'); end if;
  if p_status = 'aplicada' and o.kind = 'monitoreo' and p_value is null then return public.fail('valor_requerido'); end if;

  update public.administrations
     set status = p_status, done_at = now(), done_by = r.actor, value = p_value, note = nullif(trim(p_note), '')
   where id = p_administration;
  return jsonb_build_object('ok', true, 'id', p_administration);
end $$;

-- Registro fuera de horario: dosis PRN o una medición extra.
create or replace function public.record_unscheduled(
  p_order uuid, p_value numeric default null, p_note text default null,
  p_staff uuid default null, p_pin text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; o public.treatment_orders; v_id uuid;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz', 'tecnico']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  select * into o from public.treatment_orders where id = p_order;
  if not found or o.status <> 'activa' then return public.fail('indicacion_no_activa'); end if;
  if o.kind = 'monitoreo' and p_value is null then return public.fail('valor_requerido'); end if;
  insert into public.administrations (order_id, hospitalization_id, scheduled_at, status, done_at, done_by, value, note, unscheduled)
  values (o.id, o.hospitalization_id, clock_timestamp(), 'aplicada', now(), r.actor, p_value, nullif(trim(p_note), ''), true)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Corregir un registro equivocado: quien lo hizo, o un MVZ. Queda en auditoría.
create or replace function public.undo_administration(p_administration uuid, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; a public.administrations; v_role public.staff_role;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz', 'tecnico']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  select * into a from public.administrations where id = p_administration for update;
  if not found then return public.fail('aplicacion_no_encontrada'); end if;
  if a.status = 'pendiente' then return public.fail('sin_registro'); end if;
  select role into v_role from public.staff where id = r.actor;
  if a.done_by is distinct from r.actor and v_role <> 'mvz' then return public.fail('rol_no_permitido'); end if;
  if exists (select 1 from public.hospitalizations where id = a.hospitalization_id and ended_at is not null) then
    return public.fail('hospitalizacion_no_activa');
  end if;
  if a.unscheduled then
    delete from public.administrations where id = p_administration;
  else
    update public.administrations
       set status = 'pendiente', done_at = null, done_by = null, value = null, note = null
     where id = p_administration;
  end if;
  return jsonb_build_object('ok', true, 'id', p_administration);
end $$;

-- ───────────────────────── Alta ─────────────────────────
-- Sirve para alta ambulatoria (desde consulta) y para egreso de hospitalización.
create or replace function public.discharge_patient(p_visit uuid, p_data jsonb, p_staff uuid default null, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r record; v public.visits; v_id uuid; v_hosp uuid;
  v_outcome public.discharge_outcome := coalesce(nullif(p_data ->> 'outcome', ''), 'alta')::public.discharge_outcome;
  v_recheck date := nullif(p_data ->> 'recheck_date', '')::date;
  v_call date := nullif(p_data ->> 'followup_call_date', '')::date;
begin
  select * into r from public.resolve_actor(p_staff, p_pin, array['mvz']::public.staff_role[]);
  if r.error is not null then return public.fail(r.error); end if;
  select * into v from public.visits where id = p_visit for update;
  if not found then return public.fail('visita_no_encontrada'); end if;
  if v.status in ('alta', 'cancelada') then return public.fail('visita_cerrada'); end if;

  insert into public.discharges (visit_id, outcome, summary, home_instructions, medications, recheck_date, created_by)
  values (p_visit, v_outcome, p_data ->> 'summary', p_data ->> 'home_instructions', p_data ->> 'medications', v_recheck, r.actor)
  returning id into v_id;

  select id into v_hosp from public.hospitalizations where visit_id = p_visit and ended_at is null;
  if v_hosp is not null then
    update public.treatment_orders
       set status = 'terminada', end_at = now(), stopped_by = r.actor, stopped_at = now(), stop_reason = 'Alta'
     where hospitalization_id = v_hosp and status = 'activa';
    delete from public.administrations where hospitalization_id = v_hosp and status = 'pendiente' and scheduled_at > now();
    update public.hospitalizations set ended_at = now() where id = v_hosp;
  end if;

  update public.visits set status = 'alta', closed_at = now(), attending_mvz = coalesce(attending_mvz, r.actor) where id = p_visit;

  if v_outcome in ('fallecido', 'eutanasia') then
    update public.patients set deceased = true where id = v.patient_id;
    update public.followups set status = 'cancelado' where patient_id = v.patient_id and status = 'pendiente';
  else
    if v_recheck is not null then
      insert into public.followups (patient_id, visit_id, kind, due_date, reason)
      values (v.patient_id, p_visit, 'revision', v_recheck, 'Revisión posterior al alta');
    end if;
    if v_call is not null then
      insert into public.followups (patient_id, visit_id, kind, due_date, reason)
      values (v.patient_id, p_visit, 'llamada', v_call, 'Llamada de seguimiento');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────────────────────── Disparadores ─────────────────────────
-- El triage mueve la visita a la cola de consulta y fija su nivel de urgencia.
create or replace function public.on_triage_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.visits
     set triage_level = new.level,
         triage_at = coalesce(triage_at, new.created_at),
         status = case when status = 'recepcion' then 'triage' else status end
   where id = new.visit_id;
  return new;
end $$;
create trigger triage_after_insert after insert on public.triage
  for each row execute function public.on_triage_insert();

create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_new jsonb;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  insert into public.audit_log (table_name, row_id, action, actor_staff, auth_user, old_data, new_data)
  values (
    tg_table_name, coalesce(v_new, v_old) ->> 'id', tg_op,
    coalesce(nullif(current_setting('app.actor', true), '')::uuid, public.session_staff_id()),
    (select auth.uid()), v_old, v_new
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'staff', 'owners', 'patients', 'visits', 'triage', 'soap_notes', 'consents', 'hospitalizations',
    'treatment_orders', 'supplies_used', 'discharges', 'followups', 'catalog_medications'
  ] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.audit()', t);
  end loop;
end $$;

-- En aplicaciones solo se audita lo que alguien firmó, no la generación masiva de celdas pendientes.
create trigger audit_administrations after update or delete on public.administrations
  for each row execute function public.audit();
create trigger audit_administrations_unscheduled after insert on public.administrations
  for each row when (new.unscheduled) execute function public.audit();
