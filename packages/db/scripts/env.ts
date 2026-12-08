import { execSync } from "node:child_process";

export type LocalEnv = { url: string; anonKey: string; serviceKey: string };

/** Lee las credenciales del Supabase local (`supabase status`). Nunca apunta a producción. */
export function localEnv(): LocalEnv {
  const raw = execSync("pnpm exec supabase status -o json", { cwd: new URL("../../..", import.meta.url), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const j = JSON.parse(raw.slice(raw.indexOf("{")));
  const url: string = j.API_URL;
  if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Este script solo corre contra Supabase local.");
  return { url, anonKey: j.ANON_KEY, serviceKey: j.SERVICE_ROLE_KEY };
}
