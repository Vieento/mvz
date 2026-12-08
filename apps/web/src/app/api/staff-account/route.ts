import { createClient } from "@supabase/supabase-js";

/**
 * Crea (o restablece) la cuenta de acceso de una persona del personal.
 * Usa la llave de servicio, así que primero comprueba que quien llama sea administración.
 */
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return Response.json({ error: "Falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor." }, { status: 500 });

  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return Response.json({ error: "Sin sesión." }, { status: 401 });

  const caller = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: role, error: roleError } = await caller.rpc("session_role");
  if (roleError || role !== "admin") return Response.json({ error: "Solo administración puede crear cuentas." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { staffId?: string; email?: string; password?: string } | null;
  const email = body?.email?.trim().toLowerCase();
  const password = body?.password ?? "";
  if (!body?.staffId || !email || !/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "Correo no válido." }, { status: 400 });
  if (password.length < 10) return Response.json({ error: "La contraseña debe tener al menos 10 caracteres." }, { status: 400 });

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: staff } = await admin.from("staff").select("id, user_id").eq("id", body.staffId).maybeSingle();
  if (!staff) return Response.json({ error: "No se encontró a esa persona." }, { status: 404 });

  if (staff.user_id) {
    const { error } = await admin.auth.admin.updateUserById(staff.user_id, { email, password, email_confirm: true });
    if (error) return Response.json({ error: "No se pudo actualizar la cuenta. ¿El correo ya está en uso?" }, { status: 400 });
    return Response.json({ ok: true });
  }

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) return Response.json({ error: "No se pudo crear la cuenta. ¿El correo ya está en uso?" }, { status: 400 });
  const link = await admin.from("staff").update({ user_id: data.user.id }).eq("id", staff.id);
  if (link.error) {
    await admin.auth.admin.deleteUser(data.user.id);
    return Response.json({ error: "No se pudo vincular la cuenta." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
