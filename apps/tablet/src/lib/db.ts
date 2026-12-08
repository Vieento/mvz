import AsyncStorage from "@react-native-async-storage/async-storage";
import { createDb, type Db } from "@mvz/db";

let client: Db | null = null;

/** Cliente único de la app; la sesión de la tablet se guarda en el dispositivo. */
export function db(): Db {
  if (!client) {
    client = createDb(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "mvz-tablet" },
    });
  }
  return client;
}
