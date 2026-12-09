-- Accesos (inicios y cierres de sesión) para la pantalla de Auditoría.
-- Los registra el propio servidor de Auth en auth.audit_log_entries (en la nube requiere activar
-- Authentication → Audit Logs → "Write audit logs to the database"). La app no los escribe: no se pueden falsear.
-- Solo administración puede leerlos.

create or replace function public.access_log(p_limit int default 200)
returns table (at timestamptz, action text, email text, staff_id uuid, ip text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.session_role() is distinct from 'admin' then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  return query
    select e.created_at, e.payload->>'action', e.payload->>'actor_username', s.id, nullif(e.ip_address, '')::text
    from auth.audit_log_entries e
    left join public.staff s on s.user_id::text = e.payload->>'actor_id'
    where e.payload->>'action' in ('login', 'logout', 'user_updated_password', 'user_recovery_requested')
    order by e.created_at desc
    limit least(greatest(coalesce(p_limit, 200), 1), 500);
end $$;

revoke execute on function public.access_log(int) from public, anon;
grant execute on function public.access_log(int) to authenticated;
