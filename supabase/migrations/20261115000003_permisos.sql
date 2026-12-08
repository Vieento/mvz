-- Permisos. Regla general: todo el personal activo puede leer el expediente; escribir depende del rol.
-- Las tablas clínicas críticas (notas, hospitalización, indicaciones, aplicaciones, altas) no tienen
-- políticas de escritura: solo se modifican mediante las funciones firmadas.

do $$
declare t text;
begin
  foreach t in array array[
    'staff', 'staff_pins', 'catalog_medications', 'catalog_supplies', 'catalog_cages', 'consent_templates',
    'owners', 'patients', 'visits', 'triage', 'soap_notes', 'consents', 'hospitalizations',
    'treatment_orders', 'administrations', 'supplies_used', 'discharges', 'followups', 'audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;

  -- Lectura para todo el personal (excepto PIN y auditoría).
  foreach t in array array[
    'staff', 'catalog_medications', 'catalog_supplies', 'catalog_cages', 'consent_templates',
    'owners', 'patients', 'visits', 'triage', 'soap_notes', 'consents', 'hospitalizations',
    'treatment_orders', 'administrations', 'supplies_used', 'discharges', 'followups'
  ] loop
    execute format('create policy "personal lee" on public.%I for select to authenticated using ((select public.is_staff()))', t);
  end loop;

  -- Registro del día a día: cualquier persona del equipo.
  foreach t in array array['owners', 'patients', 'visits', 'triage', 'consents', 'followups', 'supplies_used'] loop
    execute format('create policy "personal crea" on public.%I for insert to authenticated with check ((select public.is_staff()))', t);
  end loop;
  foreach t in array array['owners', 'patients', 'visits', 'followups', 'supplies_used'] loop
    execute format('create policy "personal edita" on public.%I for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  end loop;

  -- Borrar expedientes: solo administración.
  foreach t in array array['owners', 'patients', 'visits', 'followups'] loop
    execute format('create policy "admin borra" on public.%I for delete to authenticated using ((select public.session_role()) = ''admin'')', t);
  end loop;

  -- Catálogos y personal: administración.
  foreach t in array array['staff', 'catalog_supplies', 'catalog_cages', 'consent_templates'] loop
    execute format('create policy "admin administra" on public.%I for all to authenticated using ((select public.session_role()) = ''admin'') with check ((select public.session_role()) = ''admin'')', t);
  end loop;
end $$;

create policy "admin y mvz administran" on public.catalog_medications for all to authenticated
  using ((select public.session_role()) in ('admin', 'mvz'))
  with check ((select public.session_role()) in ('admin', 'mvz'));

create policy "admin lee auditoria" on public.audit_log for select to authenticated
  using ((select public.session_role()) = 'admin');

-- Funciones: nada para anónimos; las internas no se exponen.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.resolve_actor(uuid, text, public.staff_role[]) from authenticated;
revoke execute on function public.generate_administrations(uuid, timestamptz, timestamptz) from authenticated;
revoke execute on function public.audit() from authenticated;
revoke execute on function public.on_triage_insert() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- Firmas de consentimiento: archivo privado.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('firmas', 'firmas', false, 1048576, array['image/png', 'image/svg+xml'])
on conflict (id) do nothing;

create policy "personal sube firmas" on storage.objects for insert to authenticated
  with check (bucket_id = 'firmas' and (select public.is_staff()));
create policy "personal ve firmas" on storage.objects for select to authenticated
  using (bucket_id = 'firmas' and (select public.is_staff()));

-- Tiempo real para el pizarrón y las colas.
alter publication supabase_realtime add table
  public.administrations, public.treatment_orders, public.hospitalizations, public.visits, public.supplies_used;
