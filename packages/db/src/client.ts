import { createClient, type SupabaseClient, type SupabaseClientOptions } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { MvzError } from "./errors";

export type Db = SupabaseClient<Database>;
export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Inserts<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];

export function createDb(url: string, anonKey: string, options?: SupabaseClientOptions<"public">): Db {
  return createClient<Database>(url, anonKey, options);
}

/** Firma de quien realiza la acción en un dispositivo compartido. */
export type Signature = { staffId: string; pin: string };

export function sig(s?: Signature | null): { p_staff?: string; p_pin?: string } {
  return s ? { p_staff: s.staffId, p_pin: s.pin } : {};
}

type Result<T> = { data: T; error: { message: string; code?: string } | null };

/** Como `q`, para consultas que pueden no encontrar fila (maybeSingle). */
export function qMaybe<T>(p: PromiseLike<Result<T>>): Promise<T> {
  return unwrap(p);
}

/** Desenvuelve una consulta; convierte fallas de red y de permisos en errores legibles. */
export function q<T>(p: PromiseLike<Result<T>>): Promise<NonNullable<T>> {
  return unwrap(p) as Promise<NonNullable<T>>;
}

async function unwrap<T>(p: PromiseLike<Result<T>>): Promise<T> {
  let res: Result<T>;
  try {
    res = await p;
  } catch (e) {
    throw new MvzError("red", "Sin conexión. Revisa el WiFi e intenta de nuevo.");
  }
  if (res.error) {
    const m = res.error.message ?? "";
    if (/fetch|network/i.test(m)) throw new MvzError("red", "Sin conexión. Revisa el WiFi e intenta de nuevo.");
    if (res.error.code === "42501") throw new MvzError("rol_no_permitido");
    if (res.error.code === "23505") throw new MvzError("duplicado", "Ya existe un registro igual.");
    if (res.error.code === "23503") throw new MvzError("en_uso", "No se puede borrar: tiene registros relacionados.");
    throw new MvzError("db", undefined);
  }
  return res.data;
}

/** Llama una función firmada del servidor: devuelve {ok, id} o lanza MvzError con el código. */
export async function call(p: PromiseLike<Result<unknown>>): Promise<{ ok: true; id?: string; created?: number }> {
  const data = (await q(p)) as { ok: boolean; error?: string; id?: string; created?: number } | null;
  if (!data || !data.ok) throw new MvzError(data?.error ?? "db");
  return data as { ok: true; id?: string; created?: number };
}
