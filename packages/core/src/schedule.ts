import { HOUR_MS } from "./time";

/** Frecuencias que usa la clínica. `continua` = infusión; `prn` = por razón necesaria (sin horario). */
export const FREQUENCIES = ["SID", "BID", "TID", "QID", "c/2h", "c/4h", "c/6h", "c/8h", "c/12h", "c/24h", "continua", "dosis_unica", "PRN"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  SID: "SID (cada 24 h)",
  BID: "BID (cada 12 h)",
  TID: "TID (cada 8 h)",
  QID: "QID (cada 6 h)",
  "c/2h": "Cada 2 h",
  "c/4h": "Cada 4 h",
  "c/6h": "Cada 6 h",
  "c/8h": "Cada 8 h",
  "c/12h": "Cada 12 h",
  "c/24h": "Cada 24 h",
  continua: "Infusión continua",
  dosis_unica: "Dosis única",
  PRN: "PRN (por razón necesaria)",
};

/** Horas entre aplicaciones; `null` si la frecuencia no genera horario. */
export function intervalHours(f: Frequency): number | null {
  switch (f) {
    case "SID":
    case "c/24h":
      return 24;
    case "BID":
    case "c/12h":
      return 12;
    case "TID":
    case "c/8h":
      return 8;
    case "QID":
    case "c/6h":
      return 6;
    case "c/4h":
      return 4;
    case "c/2h":
      return 2;
    case "continua":
      // Las infusiones se revisan en cada columna de la hoja.
      return 2;
    case "dosis_unica":
    case "PRN":
      return null;
  }
}

/**
 * Horarios de una indicación en el rango [from, to).
 * La serie queda anclada a `firstAt`, así que pedir días distintos nunca desfasa las dosis.
 */
export function generateSchedule(
  frequency: Frequency,
  firstAt: Date,
  from: Date,
  to: Date,
  endAt?: Date | null,
): Date[] {
  const limit = endAt && endAt < to ? endAt : to;
  if (frequency === "PRN") return [];
  if (frequency === "dosis_unica") {
    return firstAt >= from && firstAt < limit ? [firstAt] : [];
  }
  const step = intervalHours(frequency)! * HOUR_MS;
  const first = firstAt.getTime();
  const k = Math.max(0, Math.ceil((from.getTime() - first) / step));
  const out: Date[] = [];
  for (let t = first + k * step; t < limit.getTime(); t += step) out.push(new Date(t));
  return out;
}

export type AdministrationStatus = "pendiente" | "aplicada" | "omitida" | "no_aplica";
export type TaskUrgency = "hecha" | "atrasada" | "ahora" | "proxima" | "futura";

/** Tolerancia antes de marcar una tarea como atrasada. */
export const LATE_AFTER_MIN = 30;
/** Ventana previa en la que una tarea ya se puede aplicar. */
export const DUE_BEFORE_MIN = 30;
export const UPCOMING_WITHIN_MIN = 120;

export function taskUrgency(status: AdministrationStatus, scheduledAt: Date, now: Date): TaskUrgency {
  if (status !== "pendiente") return "hecha";
  const diffMin = (scheduledAt.getTime() - now.getTime()) / 60_000;
  if (diffMin < -LATE_AFTER_MIN) return "atrasada";
  if (diffMin <= DUE_BEFORE_MIN) return "ahora";
  if (diffMin <= UPCOMING_WITHIN_MIN) return "proxima";
  return "futura";
}

const URGENCY_RANK: Record<TaskUrgency, number> = { atrasada: 0, ahora: 1, proxima: 2, futura: 3, hecha: 4 };

/** Estado de un paciente en el pizarrón = su tarea más urgente. */
export function worstUrgency(list: TaskUrgency[]): TaskUrgency {
  return list.reduce<TaskUrgency>((w, u) => (URGENCY_RANK[u] < URGENCY_RANK[w] ? u : w), "hecha");
}
