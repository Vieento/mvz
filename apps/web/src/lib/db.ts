import { createDb, type Db } from "@mvz/db";

let client: Db | null = null;

/** Cliente único del navegador; la sesión se guarda en el propio navegador. */
export function db(): Db {
  if (!client) {
    client = createDb(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "mvz-backoffice" },
    });
  }
  return client;
}
