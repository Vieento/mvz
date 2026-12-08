import { CLINIC_TZ } from "./time";

const tz = { timeZone: CLINIC_TZ } as const;
const dt = new Intl.DateTimeFormat("es-MX", { ...tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const d = new Intl.DateTimeFormat("es-MX", { ...tz, day: "numeric", month: "short", year: "numeric" });
const t = new Intl.DateTimeFormat("es-MX", { ...tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const long = new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

export const fmtDateTime = (iso: string | Date) => dt.format(new Date(iso));
export const fmtDate = (iso: string | Date) => d.format(new Date(iso));
export const fmtTime = (iso: string | Date) => t.format(new Date(iso));
/** Para fechas sin hora (YYYY-MM-DD): se formatean en UTC para no recorrer el día. */
export const fmtDay = (day: string) => long.format(new Date(`${day}T00:00:00Z`));
export const fmtDayShort = (day: string) => new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${day}T00:00:00Z`));

export function age(birth: string | null): string {
  if (!birth) return "";
  const b = new Date(`${birth}T00:00:00Z`);
  const now = new Date();
  let months = (now.getUTCFullYear() - b.getUTCFullYear()) * 12 + now.getUTCMonth() - b.getUTCMonth();
  if (now.getUTCDate() < b.getUTCDate()) months--;
  if (months < 1) return "< 1 mes";
  if (months < 12) return `${months} ${months === 1 ? "mes" : "meses"}`;
  const y = Math.floor(months / 12);
  return `${y} ${y === 1 ? "año" : "años"}`;
}

export function waited(iso: string, now = new Date()): string {
  const min = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

export function doseText(o: { dose: number | null; unit: string | null; route: string | null; frequency: string }): string {
  return [o.dose != null ? `${o.dose} ${o.unit ?? ""}`.trim() : null, o.route, o.frequency === "continua" ? "continua" : o.frequency === "dosis_unica" ? "dosis única" : o.frequency]
    .filter(Boolean).join(" · ");
}

export function sexText(p: { sex: string; neutered?: boolean }): string {
  if (!p.neutered) return p.sex;
  return `${p.sex} (${p.sex === "Hembra" ? "esterilizada" : "esterilizado"})`;
}
