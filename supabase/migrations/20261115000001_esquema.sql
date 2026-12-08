-- Esquema base: personal, tutores, pacientes, visitas, hospitalización y catálogos.

create type public.staff_role as enum ('admin', 'mvz', 'tecnico', 'recepcion', 'dispositivo');
create type public.visit_status as enum ('recepcion', 'triage', 'consulta', 'hospitalizado', 'alta', 'cancelada');
create type public.triage_level as enum ('rojo', 'naranja', 'amarillo', 'verde');
create type public.order_kind as enum ('medicamento', 'fluido', 'procedimiento', 'monitoreo');
create type public.order_status as enum ('activa', 'suspendida', 'terminada');
create type public.admin_status as enum ('pendiente', 'aplicada', 'omitida', 'no_aplica');
create type public.followup_status as enum ('pendiente', 'hecho', 'sin_respuesta', 'cancelado');
create type public.consent_kind as enum ('privacidad', 'hospitalizacion', 'anestesia', 'cirugia', 'eutanasia', 'otro');
create type public.discharge_outcome as enum ('alta', 'alta_voluntaria', 'referido', 'fallecido', 'eutanasia');

-- ───────────────────────── Personal ─────────────────────────
-- Una persona puede existir sin cuenta (solo PIN en la tablet) o con cuenta para el backoffice.
-- El rol `dispositivo` es la cuenta compartida de la tablet: lee todo, pero las acciones clínicas
-- exigen el PIN de una persona real.
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) > 0),
  initials text not null check (length(initials) between 1 and 4),
  role public.staff_role not null,
  cedula text,
  active boolean not null default true,
  has_pin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Los PIN viven aparte, sin ninguna política de lectura: solo las funciones del servidor los ven.
create table public.staff_pins (
  staff_id uuid primary key references public.staff (id) on delete cascade,
  pin_hash text not null,
  failed int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── Catálogos ─────────────────────────
create table public.catalog_medications (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  concentration_mg_ml numeric check (concentration_mg_ml > 0),
  default_unit text,
  default_route text,
  -- Rango opcional que captura la clínica; la app solo advierte.
  min_mg_kg numeric check (min_mg_kg >= 0),
  max_mg_kg numeric check (max_mg_kg >= 0),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.catalog_supplies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort int not null default 0,
  active boolean not null default true
);

create table public.catalog_cages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  area text,
  sort int not null default 0,
  active boolean not null default true
);

create table public.consent_templates (
  id uuid primary key default gen_random_uuid(),
  kind public.consent_kind not null,
  title text not null,
  body text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Tutores y pacientes ─────────────────────────
create table public.owners (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  phone text not null,
  phone_alt text,
  email text,
  address text,
  privacy_accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index owners_phone_idx on public.owners (phone);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (id) on delete restrict,
  name text not null check (length(trim(name)) > 0),
  species text not null,
  breed text,
  sex text not null,
  neutered boolean not null default false,
  birth_date date,
  color text,
  microchip text,
  allergies text,
  deceased boolean not null default false,
  created_at timestamptz not null default now()
);
create index patients_owner_idx on public.patients (owner_id);

-- ───────────────────────── Visitas ─────────────────────────
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete restrict,
  status public.visit_status not null default 'recepcion',
  reason text not null,
  triage_level public.triage_level,
  attending_mvz uuid references public.staff (id),
  arrived_at timestamptz not null default now(),
  triage_at timestamptz,
  consult_at timestamptz,
  admitted_at timestamptz,
  closed_at timestamptz,
  created_by uuid references public.staff (id)
);
create index visits_status_idx on public.visits (status, arrived_at);
create index visits_patient_idx on public.visits (patient_id, arrived_at desc);

create table public.triage (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id) on delete cascade,
  level public.triage_level not null,
  weight_kg numeric check (weight_kg > 0),
  fc numeric,
  fr numeric,
  temp numeric,
  mucosas text,
  tllc numeric,
  dolor numeric check (dolor between 0 and 10),
  notes text,
  staff_id uuid references public.staff (id),
  created_at timestamptz not null default now()
);
create index triage_visit_idx on public.triage (visit_id, created_at desc);

create table public.soap_notes (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id) on delete cascade,
  subjective text,
  objective text,
  assessment text,
  plan text,
  dx_presuntivo text,
  dx_definitivo text,
  author_id uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);
create index soap_visit_idx on public.soap_notes (visit_id, created_at desc);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid references public.visits (id) on delete cascade,
  owner_id uuid not null references public.owners (id) on delete restrict,
  patient_id uuid references public.patients (id) on delete restrict,
  kind public.consent_kind not null,
  title text not null,
  -- Copia del texto firmado: la plantilla puede cambiar después.
  body text not null,
  signer_name text not null,
  signature_path text,
  staff_id uuid references public.staff (id),
  signed_at timestamptz not null default now()
);

-- ───────────────────────── Hospitalización ─────────────────────────
create table public.hospitalizations (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null unique references public.visits (id) on delete restrict,
  patient_id uuid not null references public.patients (id) on delete restrict,
  cage_id uuid references public.catalog_cages (id),
  mvz_id uuid not null references public.staff (id),
  dx_presuntivo text,
  observations text,
  weight_kg numeric check (weight_kg > 0),
  admitted_at timestamptz not null default now(),
  ended_at timestamptz
);
create index hosp_active_idx on public.hospitalizations (admitted_at) where ended_at is null;

-- Una indicación de la orden terapéutica. Nunca se edita: se suspende y se crea otra.
create table public.treatment_orders (
  id uuid primary key default gen_random_uuid(),
  hospitalization_id uuid not null references public.hospitalizations (id) on delete cascade,
  kind public.order_kind not null,
  name text not null check (length(trim(name)) > 0),
  medication_id uuid references public.catalog_medications (id),
  dose numeric check (dose > 0),
  unit text,
  concentration_mg_ml numeric check (concentration_mg_ml > 0),
  route text,
  frequency text not null,
  -- Solo para `monitoreo`: fc, fr, temp, glicemia…
  param text,
  first_at timestamptz not null,
  end_at timestamptz,
  status public.order_status not null default 'activa',
  notes text,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  stopped_by uuid references public.staff (id),
  stopped_at timestamptz,
  stop_reason text,
  check (kind <> 'monitoreo' or param is not null)
);
create index orders_hosp_idx on public.treatment_orders (hospitalization_id, created_at);

-- Cada celda de la cuadrícula: una aplicación programada (o un registro fuera de horario).
create table public.administrations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.treatment_orders (id) on delete cascade,
  hospitalization_id uuid not null references public.hospitalizations (id) on delete cascade,
  scheduled_at timestamptz not null,
  status public.admin_status not null default 'pendiente',
  done_at timestamptz,
  done_by uuid references public.staff (id),
  value numeric,
  note text,
  unscheduled boolean not null default false,
  unique (order_id, scheduled_at)
);
create index adm_hosp_idx on public.administrations (hospitalization_id, scheduled_at);
create index adm_pending_idx on public.administrations (scheduled_at) where status = 'pendiente';

create table public.supplies_used (
  id uuid primary key default gen_random_uuid(),
  hospitalization_id uuid not null references public.hospitalizations (id) on delete cascade,
  day date not null,
  supply_id uuid not null references public.catalog_supplies (id),
  quantity int not null default 0 check (quantity >= 0),
  updated_by uuid references public.staff (id),
  updated_at timestamptz not null default now(),
  unique (hospitalization_id, day, supply_id)
);

-- ───────────────────────── Alta y seguimiento ─────────────────────────
create table public.discharges (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null unique references public.visits (id) on delete restrict,
  outcome public.discharge_outcome not null default 'alta',
  summary text,
  home_instructions text,
  medications text,
  recheck_date date,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);

create table public.followups (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  kind text not null default 'llamada' check (kind in ('llamada', 'revision')),
  due_date date not null,
  status public.followup_status not null default 'pendiente',
  reason text,
  result_note text,
  done_by uuid references public.staff (id),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index followups_due_idx on public.followups (due_date) where status = 'pendiente';

-- ───────────────────────── Auditoría ─────────────────────────
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  table_name text not null,
  row_id text,
  action text not null,
  actor_staff uuid,
  auth_user uuid,
  old_data jsonb,
  new_data jsonb
);
create index audit_at_idx on public.audit_log (at desc);
create index audit_row_idx on public.audit_log (table_name, row_id);

-- Material que ya aparece en la hoja de papel de la clínica.
insert into public.catalog_supplies (name, sort) values
  ('Catéter', 1), ('Venoclisis', 2), ('Jeringa 1 ml', 3), ('Jeringa 3 ml', 4),
  ('Jeringa 5 ml', 5), ('Jeringa 10 ml', 6), ('Agujas', 7), ('Glucosa (ml)', 8);
