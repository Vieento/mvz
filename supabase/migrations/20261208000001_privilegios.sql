-- Privilegios de tabla explícitos.
-- En local, Supabase otorga por defecto todos los privilegios a anon/authenticated/service_role sobre las
-- tablas nuevas; los proyectos nuevos en la nube ya no lo hacen, y sin estos GRANT la API responde 403
-- aunque RLS lo permita. RLS sigue decidiendo qué filas ve o cambia cada quien; aquí solo se abre la puerta
-- mínima que cada política necesita.

-- Lectura para el personal (RLS: "personal lee" / "admin lee auditoria").
grant select on
  public.staff, public.catalog_medications, public.catalog_supplies, public.catalog_cages,
  public.consent_templates, public.owners, public.patients, public.visits, public.triage,
  public.soap_notes, public.consents, public.hospitalizations, public.treatment_orders,
  public.administrations, public.supplies_used, public.discharges, public.followups, public.audit_log
to authenticated;

-- Escritura solo donde existe política (registro diario, catálogos y personal).
grant insert, update, delete on
  public.staff, public.catalog_medications, public.catalog_supplies, public.catalog_cages,
  public.consent_templates, public.owners, public.patients, public.visits, public.followups,
  public.supplies_used
to authenticated;
grant insert on public.triage, public.consents to authenticated;

-- Notas, hospitalizaciones, indicaciones, aplicaciones y altas: sin escritura directa (solo funciones
-- firmadas). staff_pins: sin ningún privilegio. anon: nada (ya revocado en 20261115000003).

-- La llave de servicio (ruta /api/staff-account) administra cuentas de personal.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
