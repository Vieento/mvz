/** Zona horaria de la clínica. México central no usa horario de verano desde 2022. */
export const CLINIC_TZ = "America/Mexico_City";

export const HOUR_MS = 3_600_000;

/** El día clínico empieza a las 08:00, igual que la primera columna de la hoja de papel. */
export const CLINICAL_DAY_START_HOUR = 8;
export const SLOT_HOURS = 2;

/** Columnas de la hoja: 8, 10, ... 22, 24, 2, 4, 6. */
export const GRID_SLOTS: readonly number[] = Array.from(
  { length: 24 / SLOT_HOURS },
  (_, i) => (CLINICAL_DAY_START_HOUR + i * SLOT_HOURS) % 24,
);

export function slotLabel(hour: number): string {
  return hour === 0 ? "24" : String(hour);
}

type Parts = { year: number; month: number; day: number; hour: number; minute: number };

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function localParts(at: Date, tz = CLINIC_TZ): Parts {
  const p: Record<string, number> = {};
  for (const part of fmt(tz).formatToParts(at)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return { year: p.year!, month: p.month!, day: p.day!, hour: p.hour!, minute: p.minute! };
}

/** Convierte una hora local de la clínica a un instante. */
export function fromLocal(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  tz = CLINIC_TZ,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const p = localParts(new Date(guess), tz);
  const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return new Date(guess - (shown - guess));
}

/** Fecha (YYYY-MM-DD) del día clínico al que pertenece un instante: antes de las 08:00 cuenta para el día anterior. */
export function clinicalDayOf(at: Date, tz = CLINIC_TZ): string {
  const p = localParts(new Date(at.getTime() - CLINICAL_DAY_START_HOUR * HOUR_MS), tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Rango [inicio, fin) del día clínico: 08:00 de ese día a 08:00 del siguiente. */
export function clinicalDayRange(day: string, tz = CLINIC_TZ): { start: Date; end: Date } {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const start = fromLocal(y, m, d, CLINICAL_DAY_START_HOUR, 0, tz);
  return { start, end: new Date(start.getTime() + 24 * HOUR_MS) };
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Índice de columna (0..11) dentro del día clínico de `at`. */
export function slotIndexOf(at: Date, tz = CLINIC_TZ): number {
  const { start } = clinicalDayRange(clinicalDayOf(at, tz), tz);
  return Math.floor((at.getTime() - start.getTime()) / (SLOT_HOURS * HOUR_MS));
}

/** Redondea hacia arriba al siguiente inicio de columna (hora par en punto). */
export function nextSlotStart(at: Date, tz = CLINIC_TZ): Date {
  const { start } = clinicalDayRange(clinicalDayOf(at, tz), tz);
  const step = SLOT_HOURS * HOUR_MS;
  const n = Math.ceil((at.getTime() - start.getTime()) / step);
  return new Date(start.getTime() + n * step);
}
